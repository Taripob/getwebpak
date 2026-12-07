/* ชั้นเก็บข้อมูลบน Cloudflare: ทุกอย่างอยู่ใน D1 (ฟรี ไม่ต้องใส่บัตร) ข้อความ/JSON อยู่ตาราง kv, ไฟล์ (รูป สลิป แพ็กเกจ) แบ่งเป็นก้อนละ ~700KB อยู่ตาราง files
   หน้าตาเหมือน @netlify/blobs (get/set/setJSON/delete/list) เพื่อให้ api.mjs ใช้ต่อได้โดยไม่ต้องเขียนตรรกะใหม่ */
import { env } from "cloudflare:workers";

const FILE_PREFIX = { "webstore-images": "img/", "webstore-slips": "slip/", "webstore-packages": "pkg/" };
const CHUNK = 90; // D1 จำกัดตัวแปรต่อคำสั่ง 100

let ready = null;
const ensure = (db) => (ready ||= db.exec("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID; CREATE TABLE IF NOT EXISTS files (k TEXT NOT NULL, n INTEGER NOT NULL, d TEXT NOT NULL, PRIMARY KEY (k, n)) WITHOUT ROWID;").catch((e) => { ready = null; throw e; }));

function dataStore() {
  const raw = env.DB;
  // สร้างตารางอัตโนมัติครั้งแรกที่ใช้งาน ไม่ต้องรันคำสั่งเอง
  const db = { prepare: (sql) => { const st = raw.prepare(sql); const wrap = (f) => async (...a) => { await ensure(raw); return f.apply(st, a); }; return { bind: (...v) => { const b = st.bind(...v); return { first: async (...a) => { await ensure(raw); return b.first(...a); }, all: async () => { await ensure(raw); return b.all(); }, run: async () => { await ensure(raw); return b.run(); } }; } }; } };
  const parse = (v) => { try { return JSON.parse(v); } catch { return null; } };
  return {
    async get(key, o = {}) {
      const r = await db.prepare("SELECT v FROM kv WHERE k = ?1").bind(key).first();
      if (!r) return null;
      if (o.type === "json") return parse(r.v);
      return r.v;
    },
    async getMany(keys) {
      const out = new Map();
      for (let i = 0; i < keys.length; i += CHUNK) {
        const part = keys.slice(i, i + CHUNK);
        if (!part.length) continue;
        const { results } = await db.prepare(`SELECT k, v FROM kv WHERE k IN (${part.map((_, j) => "?" + (j + 1)).join(",")})`).bind(...part).all();
        results.forEach((r) => out.set(r.k, parse(r.v)));
      }
      return keys.map((k) => (out.has(k) ? out.get(k) : null));
    },
    async setJSON(key, obj) { await db.prepare("INSERT INTO kv (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(key, JSON.stringify(obj)).run(); },
    async set(key, data) { await db.prepare("INSERT INTO kv (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(key, typeof data === "string" ? data : JSON.stringify(data)).run(); },
    async delete(key) { await db.prepare("DELETE FROM kv WHERE k = ?1").bind(key).run(); },
    async dumpAll(skip = []) {
      const out = []; let last = "";
      for (;;) {
        const { results } = await db.prepare("SELECT k, v FROM kv WHERE k > ?1 ORDER BY k LIMIT 1000").bind(last).all();
        if (!results.length) break;
        for (const r of results) if (!skip.some((p) => r.k.startsWith(p))) { try { out.push([r.k, JSON.parse(r.v)]); } catch { /* ข้ามค่าที่ไม่ใช่ JSON */ } }
        last = results[results.length - 1].k;
        if (results.length < 1000) break;
      }
      return out;
    },
    async setMany(entries) {
      await ensure(raw);
      for (let i = 0; i < entries.length; i += 50) {
        await raw.batch(entries.slice(i, i + 50).map(([k, v]) => raw.prepare("INSERT INTO kv (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, JSON.stringify(v))));
      }
    },
    async list({ prefix = "" } = {}) {
      const { results } = await db.prepare("SELECT k FROM kv WHERE k >= ?1 AND k < ?2 ORDER BY k").bind(prefix, prefix + "￿").all();
      return { blobs: results.map((r) => ({ key: r.k, etag: "" })), directories: [] };
    },
  };
}

const PART = 700 * 1024; // ขนาดต่อก้อน (ไบต์) base64 แล้วราว 933KB ต่ำกว่าเพดานแถวละ 2MB ของ D1
function fileStore(prefix) {
  const raw = env.DB;
  return {
    async get(key, o = {}) {
      await ensure(raw);
      const { results } = await raw.prepare("SELECT d FROM files WHERE k = ?1 ORDER BY n").bind(prefix + key).all();
      if (!results.length) return null;
      const buf = Buffer.concat(results.map((r) => Buffer.from(r.d, "base64")));
      if (o.type === "arrayBuffer") return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      return buf.toString("utf8");
    },
    async set(key, data) {
      await ensure(raw);
      const buf = typeof data === "string" ? Buffer.from(data) : Buffer.from(data);
      const k = prefix + key, stmts = [raw.prepare("DELETE FROM files WHERE k = ?1").bind(k)];
      for (let n = 0, off = 0; off < buf.length || n === 0; n++, off += PART) {
        stmts.push(raw.prepare("INSERT INTO files (k, n, d) VALUES (?1, ?2, ?3)").bind(k, n, buf.subarray(off, off + PART).toString("base64")));
      }
      await raw.batch(stmts);
    },
    async delete(key) { await ensure(raw); await raw.prepare("DELETE FROM files WHERE k = ?1").bind(prefix + key).run(); },
  };
}

export function getStore(opts) {
  const name = typeof opts === "string" ? opts : opts.name;
  return FILE_PREFIX[name] ? fileStore(FILE_PREFIX[name]) : dataStore();
}

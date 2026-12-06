/* ชั้นเก็บข้อมูลบน Cloudflare: ข้อความ/JSON อยู่ใน D1 (ตาราง kv), ไฟล์ (รูป สลิป แพ็กเกจ) อยู่ใน R2
   หน้าตาเหมือน @netlify/blobs (get/set/setJSON/delete/list) เพื่อให้ api.mjs ใช้ต่อได้โดยไม่ต้องเขียนตรรกะใหม่ */
import { env } from "cloudflare:workers";

const FILE_PREFIX = { "webstore-images": "img/", "webstore-slips": "slip/", "webstore-packages": "pkg/" };
const CHUNK = 90; // D1 จำกัดตัวแปรต่อคำสั่ง 100

let ready = null;
const ensure = (db) => (ready ||= db.exec("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID").catch((e) => { ready = null; throw e; }));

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
    async list({ prefix = "" } = {}) {
      const { results } = await db.prepare("SELECT k FROM kv WHERE k >= ?1 AND k < ?2 ORDER BY k").bind(prefix, prefix + "￿").all();
      return { blobs: results.map((r) => ({ key: r.k, etag: "" })), directories: [] };
    },
  };
}

function fileStore(prefix) {
  const bucket = env.FILES;
  return {
    async get(key, o = {}) {
      const obj = await bucket.get(prefix + key);
      if (!obj) return null;
      if (o.type === "arrayBuffer") return obj.arrayBuffer();
      return obj.text();
    },
    async set(key, data) { await bucket.put(prefix + key, data); },
    async delete(key) { await bucket.delete(prefix + key); },
  };
}

export function getStore(opts) {
  const name = typeof opts === "string" ? opts : opts.name;
  return FILE_PREFIX[name] ? fileStore(FILE_PREFIX[name]) : dataStore();
}

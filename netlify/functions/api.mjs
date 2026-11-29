import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

/* =====================================================================
   ค่าคงที่
   ===================================================================== */
const DAY = 86400000;
const HOUR = 3600000;
const MIN = 60000;
const LIMITS = { img: 3 * 1024 * 1024, slip: 2 * 1024 * 1024, pkg: 4 * 1024 * 1024 };
const ADMIN_TTL = 12 * HOUR;
const MEMBER_TTL = 30 * DAY;
const MAX_IMAGES = 6;
const MAX_PENDING = 5;

const DEFAULT_SETTINGS = {
  siteName: "getwebpak",
  heroTitle: "เว็บพร้อมใช้ ซื้อแล้วโหลดไปใช้ได้เลย",
  heroSub: "รวมระบบและเว็บแอปสำเร็จรูป ดูหน้าตาและการทำงานจริงก่อนตัดสินใจ ซื้อแยกชิ้น หรือสมัครสมาชิกเพื่อโหลดได้ไม่อั้น",
  phone: "096-1450496",
  email: "taripobwork@gmail.com",
  lineId: "@138xfjpp",
  footer: "สงวนลิขสิทธิ์ © getwebpak",
  promptpayId: "0961450496",
  accountName: "",
  bankInfo: "",
  shield: "on",
  defaultLang: "th",
};
const LANGS = ["th", "en", "zh", "zh-TW", "zh-HK", "ko", "ja", "lo", "vi", "my", "ms", "en-SG", "de", "pl"];
const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);

const DEFAULT_PLANS = [
  {
    id: "monthly", name: "รายเดือน", price: 299, days: 30, level: 1, badge: "",
    perks: ["โหลดแพ็กเกจในคลังสมาชิกได้ไม่จำกัด", "อัปเดตเวอร์ชันใหม่ฟรีตลอดอายุสมาชิก", "ถามวิธีติดตั้งผ่าน LINE"],
  },
  {
    id: "yearly", name: "รายปี", price: 1299, days: 365, level: 1, badge: "คุ้มที่สุด",
    perks: ["ทุกอย่างของแพ็กเกจรายเดือน", "จ่ายครั้งเดียวใช้ได้ทั้งปี", "ประหยัดกว่าจ่ายรายเดือน"],
  },
  {
    id: "vip", name: "VIP", price: 1999, days: 0, level: 2, badge: "ตลอดชีพ",
    perks: ["ปลดล็อกแพ็กเกจ VIP ทั้งหมด", "ใช้ได้ตลอดชีพ ไม่ต้องต่ออายุ", "ซัพพอร์ตด่วนผ่าน LINE"],
  },
];

/* =====================================================================
   Blobs
   ===================================================================== */
const D = () => getStore({ name: "webstore-data", consistency: "strong" });
const IMG = () => getStore({ name: "webstore-images" });
const SLIP = () => getStore({ name: "webstore-slips" });
const PKG = () => getStore({ name: "webstore-packages" });

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra },
  });

const toAB = (buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();
const hex = (s) => sha(s).toString("hex");
const safeEqual = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
const rid = () => Date.now().toString(36).padStart(9, "0") + crypto.randomBytes(3).toString("hex");
function parseBirth(v) {
  const t = String(v == null ? "" : v).trim();
  if (!t) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  const d = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
  if (!d || d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) throw new HttpError(400, "วันเกิดไม่ถูกต้อง");
  if (+m[1] < 1900 || d.getTime() > Date.now() + 14 * 3600 * 1000) throw new HttpError(400, "วันเกิดไม่ถูกต้อง");
  return t;
}
const clean = (v, n) => String(v == null ? "" : v).trim().slice(0, n);

async function getMany(store, keys, type = "json") {
  const out = [];
  for (let i = 0; i < keys.length; i += 20) {
    const part = await Promise.all(keys.slice(i, i + 20).map((k) => store.get(k, { type }).catch(() => null)));
    out.push(...part);
  }
  return out;
}

/* =====================================================================
   Auth (โทเค็นเซ็นด้วย HMAC)
   ===================================================================== */
const b64u = (buf) => Buffer.from(buf).toString("base64url");

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new HttpError(500, "ยังไม่ได้ตั้งค่า AUTH_SECRET (อย่างน้อย 16 ตัวอักษร) ใน Netlify");
  return s;
}
function adminEmail() {
  const e = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  if (!e) throw new HttpError(500, "ยังไม่ได้ตั้งค่า ADMIN_EMAIL ใน Netlify");
  return e;
}
function sign(payload) {
  const body = b64u(JSON.stringify(payload));
  return body + "." + b64u(crypto.createHmac("sha256", secret()).update(body).digest());
}
function verifyToken(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 2) return null;
  const expect = b64u(crypto.createHmac("sha256", secret()).update(parts[0]).digest());
  if (!safeEqual(parts[1], expect)) return null;
  try {
    const p = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    return p.exp && p.exp > Date.now() ? p : null;
  } catch { return null; }
}
const bearer = (req) => {
  const h = req.headers.get("authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
};
function requireAdmin(req) {
  const p = verifyToken(bearer(req));
  if (!p || p.r !== "a" || p.email !== adminEmail()) throw new HttpError(401, "หมดเวลาการเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่");
  return p.email;
}

const scrypt = (pw, salt) => crypto.scryptSync(String(pw), salt, 32).toString("hex");
const newSalt = () => crypto.randomBytes(16).toString("hex");

async function verifyAdminPassword(pw) {
  const cred = await D().get("credential", { type: "json" });
  if (cred && cred.salt && cred.hash) return safeEqual(scrypt(pw, cred.salt), cred.hash);
  const envPw = process.env.ADMIN_PASSWORD;
  if (!envPw) throw new HttpError(500, "ยังไม่ได้ตั้งค่า ADMIN_PASSWORD ใน Netlify");
  return safeEqual(pw, envPw);
}

/* จำกัดการลองซ้ำ (ต่อ IP) */
const clientIp = (req, ctx) =>
  String(req.headers.get("x-nf-client-connection-ip") || (ctx && ctx.ip) || "unknown").replace(/[^\w.:-]/g, "_").slice(0, 60);

async function throttleCheck(ip, name, max, windowMs) {
  const rec = await D().get(`rl/${name}/${ip}`, { type: "json" });
  if (rec && rec.n >= max && Date.now() - rec.t < windowMs) {
    throw new HttpError(429, "ลองหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่");
  }
}
async function throttleHit(ip, name, windowMs) {
  const k = `rl/${name}/${ip}`;
  const rec = await D().get(k, { type: "json" });
  const now = Date.now();
  const within = rec && now - rec.t < windowMs;
  await D().setJSON(k, { n: within ? rec.n + 1 : 1, t: within ? rec.t : now });
}
const throttleClear = (ip, name) => D().delete(`rl/${name}/${ip}`).catch(() => {});

/* =====================================================================
   ข้อมูลสินค้า / แพ็กเกจสมาชิก / ตั้งค่า
   ===================================================================== */
const hasPkg = (p) => (p.pkgType === "file" && !!p.pkgFile) || (p.pkgType === "link" && !!p.pkgLink);

function normProduct(p) {
  const lvl = Number(p.minLevel);
  return {
    id: String(p.id),
    title: String(p.title || ""),
    category: String(p.category || ""),
    price: String(p.price || ""),
    priceNum: Math.max(0, Number(p.priceNum) || 0),
    description: String(p.description || ""),
    features: String(p.features || ""),
    images: Array.isArray(p.images) ? p.images : [],
    demo_url: String(p.demo_url || ""),
    status: p.status === "published" ? "published" : "draft",
    sort_order: Number(p.sort_order) || 0,
    created_at: Number(p.created_at) || 0,
    updated_at: Number(p.updated_at) || 0,
    minLevel: lvl === 1 || lvl === 2 ? lvl : 0,
    version: String(p.version || ""),
    pkgType: p.pkgType === "file" || p.pkgType === "link" ? p.pkgType : "none",
    pkgFile: String(p.pkgFile || ""),
    pkgName: String(p.pkgName || ""),
    pkgSize: Number(p.pkgSize) || 0,
    pkgLink: String(p.pkgLink || ""),
  };
}

function seedProducts() {
  const now = Date.now();
  const rows = [
    ["ระบบ POS หน้าร้าน", "ระบบร้านค้า", "ซื้อแยก 4,900 บาท", 4900, 1,
      "ระบบขายหน้าร้านบนเว็บ ใช้ได้ทั้งคอมและแท็บเล็ต เก็บยอดขาย สต็อก และสรุปรายวันอัตโนมัติ",
      "คิดเงินและพิมพ์ใบเสร็จ\nตัดสต็อกอัตโนมัติ\nสรุปยอดขายรายวัน/รายเดือน\nแยกสิทธิ์พนักงาน/เจ้าของ"],
    ["ระบบเช็คชื่อและลางาน", "ระบบองค์กร", "ซื้อแยก 3,500 บาท", 3500, 1,
      "เช็คอินประจำวัน ยื่นใบลา อนุมัติออนไลน์ และดูรายงานการเข้างานรวมในหน้าเดียว",
      "เช็คอิน/เช็คเอาท์ผ่านมือถือ\nยื่นลาและอนุมัติออนไลน์\nรายงานสรุปรายบุคคล\nส่งออกเป็น Excel"],
    ["ระบบสั่งอาหารผ่าน QR", "ร้านอาหาร", "ซื้อแยก 5,900 บาท", 5900, 2,
      "ลูกค้าสแกน QR สั่งอาหารเอง ส่งออเดอร์เข้าครัวทันที พร้อมหน้าจอแคชเชียร์และแอดมิน",
      "สแกน QR สั่งอาหารที่โต๊ะ\nหน้าจอครัวแบบเรียลไทม์\nแคชเชียร์และปิดบิล\nจัดการเมนูและราคาเอง"],
  ];
  return rows.map((r, i) => normProduct({
    id: crypto.randomUUID(), title: r[0], category: r[1], price: r[2], priceNum: r[3], minLevel: r[4],
    description: r[5], features: r[6], status: "published", sort_order: i + 1, created_at: now, updated_at: now,
  }));
}

async function loadProducts() {
  let p = await D().get("products", { type: "json" });
  if (!Array.isArray(p)) {
    p = seedProducts();
    await D().setJSON("products", p);
  }
  return p.map(normProduct).sort((a, b) => (a.sort_order - b.sort_order) || (a.created_at - b.created_at));
}
const saveProducts = (list) => D().setJSON("products", list);

function publicProduct(p) {
  const { pkgFile, pkgLink, ...rest } = p;
  const has = hasPkg(p);
  return { ...rest, hasPackage: has, canBuy: p.priceNum > 0 && has };
}

async function loadSettings() {
  const stored = (await D().get("settings", { type: "json" })) || {};
  const out = {};
  SETTING_KEYS.forEach((k) => { out[k] = stored[k] != null && String(stored[k]) !== "" ? String(stored[k]) : DEFAULT_SETTINGS[k]; });
  if (stored.shield === "off") out.shield = "off";
  return out;
}

async function loadPlans() {
  const p = await D().get("plans", { type: "json" });
  return Array.isArray(p) && p.length ? p : DEFAULT_PLANS;
}

function sanitizePlans(arr) {
  if (!Array.isArray(arr) || arr.length < 1 || arr.length > 6) throw new HttpError(400, "ต้องมีแพ็กเกจ 1–6 รายการ");
  const seen = new Set();
  return arr.map((x) => {
    const id = clean(x.id, 20).toLowerCase();
    if (!/^[a-z0-9_-]{1,20}$/.test(id)) throw new HttpError(400, "รหัสแพ็กเกจใช้ได้เฉพาะ a-z 0-9 - _");
    if (seen.has(id)) throw new HttpError(400, "รหัสแพ็กเกจซ้ำกัน: " + id);
    seen.add(id);
    const name = clean(x.name, 40);
    if (!name) throw new HttpError(400, "กรุณากรอกชื่อแพ็กเกจ");
    const price = Number(x.price);
    const days = Number(x.days);
    const level = Number(x.level);
    if (!(price >= 0) || price > 1000000) throw new HttpError(400, "ราคาไม่ถูกต้อง");
    if (!Number.isInteger(days) || days < 0 || days > 36500) throw new HttpError(400, "จำนวนวันไม่ถูกต้อง (0 = ตลอดชีพ)");
    if (level !== 1 && level !== 2) throw new HttpError(400, "ระดับต้องเป็น 1 (สมาชิก) หรือ 2 (VIP)");
    const perks = (Array.isArray(x.perks) ? x.perks : String(x.perks || "").split("\n")).map((s) => clean(s, 120)).filter(Boolean).slice(0, 8);
    return { id, name, price, days, level, badge: clean(x.badge, 20), perks };
  });
}

const IMG_URL = /^\/api\/img\/[\w-]+\.jpg$/;

function sanitizeProduct(p) {
  p = p || {};
  const title = clean(p.title, 150);
  if (!title) throw new HttpError(400, "กรุณากรอกชื่อเว็บไซต์/ระบบ");
  const demo = clean(p.demo_url, 500);
  if (demo && !/^https?:\/\//i.test(demo)) throw new HttpError(400, "ลิงก์ตัวอย่างต้องขึ้นต้นด้วย http:// หรือ https://");
  const link = clean(p.pkgLink, 600);
  if (p.pkgType === "link" && !/^https?:\/\//i.test(link)) throw new HttpError(400, "ลิงก์ดาวน์โหลดต้องขึ้นต้นด้วย http:// หรือ https://");
  const priceNum = Number(p.priceNum) || 0;
  if (priceNum < 0 || priceNum > 1000000) throw new HttpError(400, "ราคาขายไม่ถูกต้อง");
  return {
    id: clean(p.id, 60),
    title,
    category: clean(p.category, 60),
    price: clean(p.price, 100),
    priceNum,
    description: clean(p.description, 3000),
    features: clean(p.features, 3000),
    images: (Array.isArray(p.images) ? p.images : []).filter((u) => typeof u === "string" && IMG_URL.test(u)).slice(0, MAX_IMAGES),
    demo_url: demo,
    status: p.status === "published" ? "published" : "draft",
    minLevel: [0, 1, 2].includes(Number(p.minLevel)) ? Number(p.minLevel) : 0,
    version: clean(p.version, 20),
    pkgType: p.pkgType === "file" || p.pkgType === "link" ? p.pkgType : "none",
    pkgLink: link,
  };
}

async function readJson(req) {
  const text = await req.text();
  if (text.length > 300000) throw new HttpError(413, "ข้อมูลใหญ่เกินไป");
  try { return text ? JSON.parse(text) : {}; } catch { throw new HttpError(400, "รูปแบบข้อมูลไม่ถูกต้อง"); }
}

async function readBinary(req, max, label) {
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length < 50) throw new HttpError(400, "ไม่พบไฟล์");
  if (buf.length > max) throw new HttpError(413, `${label}ใหญ่เกิน ${(max / 1048576).toFixed(0)} MB`);
  return buf;
}
const isJpeg = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

/* =====================================================================
   สมาชิก / สิทธิ์
   ===================================================================== */
const normEmail = (e) => String(e || "").trim().toLowerCase();
const emailKey = (e) => "e/" + hex(normEmail(e)).slice(0, 40);
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;

const activeLevel = (u, now = Date.now()) =>
  u.level > 0 && (u.expiresAt === 0 || u.expiresAt > now) ? u.level : 0;

function applyPlan(u, plan, now = Date.now()) {
  const cur = activeLevel(u, now);
  const lifetime = cur > 0 && u.expiresAt === 0;
  const base = cur > 0 ? u.expiresAt : 0;
  if (plan.level >= cur) u.planId = plan.id;
  u.level = Math.max(cur, plan.level);
  u.expiresAt = plan.days === 0 || lifetime ? 0 : Math.max(now, base) + plan.days * DAY;
}

const entitled = (u, p, now = Date.now()) =>
  hasPkg(p) && ((u.owned || []).includes(p.id) || (p.minLevel > 0 && activeLevel(u, now) >= p.minLevel));

const pubUser = (u) => ({
  id: u.id, email: u.email, name: u.name, phone: u.phone || "", line: u.line || "", birth: u.birth || "",
  level: activeLevel(u), expiresAt: u.expiresAt || 0, planId: u.planId || "",
  owned: u.owned || [], banned: !!u.banned, createdAt: u.createdAt || 0,
});

async function memberAuth(req) {
  const p = verifyToken(bearer(req));
  if (!p || p.r !== "m") throw new HttpError(401, "กรุณาเข้าสู่ระบบ");
  const u = await D().get("u/" + p.uid, { type: "json" });
  if (!u) throw new HttpError(401, "กรุณาเข้าสู่ระบบ");
  if (u.banned) throw new HttpError(403, "บัญชีนี้ถูกระงับ กรุณาติดต่อผู้ดูแล");
  return u;
}

const memberToken = (u) => sign({ r: "m", uid: u.id, exp: Date.now() + MEMBER_TTL });

async function ordersOf(uid) {
  const { blobs } = await D().list({ prefix: `o/${uid}/` });
  const rows = (await getMany(D(), blobs.map((b) => b.key))).filter(Boolean);
  return rows.sort((a, b) => b.id.localeCompare(a.id));
}

async function recentOrders(limit = 200) {
  const { blobs } = await D().list({ prefix: "o/" });
  const keys = blobs.map((b) => b.key).sort((a, b) => b.split("/")[2].localeCompare(a.split("/")[2])).slice(0, limit);
  return (await getMany(D(), keys)).filter(Boolean);
}

const orderView = (o) => ({
  id: o.id, code: o.id.slice(-6).toUpperCase(), uid: o.uid, email: o.email, name: o.name,
  type: o.type, refId: o.refId, title: o.title, amount: o.amount, status: o.status,
  createdAt: o.createdAt, slipAt: o.slipAt || 0, hasSlip: !!o.slip, decidedAt: o.decidedAt || 0, note: o.note || "",
});

function dlView(p, via) {
  return { id: p.id, title: p.title, category: p.category, version: p.version, pkgType: p.pkgType, pkgName: p.pkgName, pkgSize: p.pkgSize, via };
}

function fileResponse(ab, name) {
  const safe = String(name || "package.zip").replace(/[\r\n"]/g, "_");
  return new Response(ab, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="download"; filename*=UTF-8''${encodeURIComponent(safe)}`,
      "Cache-Control": "no-store",
    },
  });
}

const monthKey = (ts) => new Date(ts + 7 * HOUR).toISOString().slice(0, 7);

/* =====================================================================
   Handler
   ===================================================================== */
export default async (req, context) => {
  try {
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/api/, "") || "/";
    const m = req.method;
    const q = url.searchParams;
    const ip = clientIp(req, context);
    const now = Date.now();

    /* ---------- สาธารณะ ---------- */
    if (m === "GET" && path === "/public") {
      const [settings, plans, products] = await Promise.all([loadSettings(), loadPlans(), loadProducts()]);
      return json(
        { settings, plans, products: products.filter((p) => p.status === "published").map(publicProduct) },
        200, { "Cache-Control": "public, max-age=0, must-revalidate" },
      );
    }

    if (m === "GET" && path.startsWith("/img/")) {
      const key = path.slice(5);
      if (!/^[\w-]+\.jpg$/.test(key)) throw new HttpError(404, "ไม่พบรูป");
      const ab = await IMG().get(key, { type: "arrayBuffer" });
      if (!ab) throw new HttpError(404, "ไม่พบรูป");
      return new Response(ab, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" } });
    }

    /* ---------- แอดมิน: เข้าสู่ระบบ ---------- */
    if (m === "POST" && path === "/login") {
      await throttleCheck(ip, "alogin", 5, 10 * MIN);
      const b = await readJson(req);
      const emailOk = normEmail(b.email) === adminEmail();
      const passOk = await verifyAdminPassword(String(b.password || ""));
      if (!emailOk || !passOk) {
        await throttleHit(ip, "alogin", 10 * MIN);
        throw new HttpError(401, "อีเมลหรือรหัสผ่านไม่ถูกต้อง");
      }
      await throttleClear(ip, "alogin");
      const email = adminEmail();
      return json({ token: sign({ r: "a", email, exp: now + ADMIN_TTL }), email });
    }

    /* ---------- สมาชิก ---------- */
    if (path.startsWith("/member/")) {
      if (m === "POST" && path === "/member/register") {
        await throttleCheck(ip, "reg", 10, HOUR);
        const b = await readJson(req);
        const email = normEmail(b.email);
        const name = clean(b.name, 80);
        const password = String(b.password || "");
        if (!name) throw new HttpError(400, "กรุณากรอกชื่อ");
        if (!EMAIL_RE.test(email) || email.length > 120) throw new HttpError(400, "รูปแบบอีเมลไม่ถูกต้อง");
        if (password.length < 8) throw new HttpError(400, "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร");
        if (await D().get(emailKey(email), { type: "json" })) throw new HttpError(409, "อีเมลนี้มีบัญชีอยู่แล้ว กรุณาเข้าสู่ระบบ");
        const id = crypto.randomUUID();
        const salt = newSalt();
        const u = {
          id, email, name, phone: clean(b.phone, 20), line: clean(b.line, 40), birth: parseBirth(b.birth),
          salt, hash: scrypt(password, salt), createdAt: now, level: 0, expiresAt: 0, planId: "", owned: [], banned: false,
        };
        await D().setJSON("u/" + id, u);
        await D().setJSON(emailKey(email), { id });
        await throttleHit(ip, "reg", HOUR);
        return json({ token: memberToken(u), user: pubUser(u) });
      }

      if (m === "POST" && path === "/member/login") {
        await throttleCheck(ip, "mlogin", 8, 10 * MIN);
        const b = await readJson(req);
        const email = normEmail(b.email);
        const idx = EMAIL_RE.test(email) ? await D().get(emailKey(email), { type: "json" }) : null;
        const u = idx ? await D().get("u/" + idx.id, { type: "json" }) : null;
        // คำนวณแฮชเสมอ เพื่อไม่ให้เวลาตอบสนองบอกว่าอีเมลมีอยู่หรือไม่
        const ok = safeEqual(scrypt(String(b.password || ""), u ? u.salt : "0".repeat(32)), u ? u.hash : "x") && !!u;
        if (!ok) {
          await throttleHit(ip, "mlogin", 10 * MIN);
          throw new HttpError(401, "อีเมลหรือรหัสผ่านไม่ถูกต้อง");
        }
        if (u.banned) throw new HttpError(403, "บัญชีนี้ถูกระงับ กรุณาติดต่อผู้ดูแล");
        await throttleClear(ip, "mlogin");
        return json({ token: memberToken(u), user: pubUser(u) });
      }

      const u = await memberAuth(req);

      if (m === "GET" && path === "/member/me") {
        const [orders, products] = await Promise.all([ordersOf(u.id), loadProducts()]);
        const downloads = products
          .filter((p) => entitled(u, p))
          .map((p) => dlView(p, (u.owned || []).includes(p.id) ? "owned" : "member"));
        return json({ user: pubUser(u), orders: orders.slice(0, 50).map(orderView), downloads });
      }

      if (m === "POST" && path === "/member/order") {
        const b = await readJson(req);
        const orders = await ordersOf(u.id);
        const pending = orders.filter((o) => o.status === "pending");
        let title, amount, refId, snap = null;
        if (b.type === "plan") {
          const plan = (await loadPlans()).find((x) => x.id === b.refId);
          if (!plan) throw new HttpError(404, "ไม่พบแพ็กเกจนี้");
          title = "สมาชิก" + plan.name; amount = plan.price; refId = plan.id;
          snap = { id: plan.id, level: plan.level, days: plan.days };
        } else if (b.type === "product") {
          const p = (await loadProducts()).find((x) => x.id === b.refId && x.status === "published");
          if (!p || !(p.priceNum > 0) || !hasPkg(p)) throw new HttpError(404, "สินค้านี้ยังไม่เปิดให้ซื้อ กรุณาติดต่อผ่าน LINE");
          if ((u.owned || []).includes(p.id)) throw new HttpError(409, "คุณซื้อแพ็กเกจนี้แล้ว ไปที่หน้าสมาชิกเพื่อดาวน์โหลด");
          title = p.title; amount = p.priceNum; refId = p.id;
        } else {
          throw new HttpError(400, "ประเภทรายการไม่ถูกต้อง");
        }
        const dup = pending.find((o) => o.type === b.type && o.refId === refId);
        if (dup) return json({ order: orderView(dup) });
        if (pending.length >= MAX_PENDING) throw new HttpError(429, "มีออเดอร์ค้างชำระหลายรายการ กรุณาชำระหรือยกเลิกรายการเดิมก่อน");
        const id = rid();
        const order = { id, uid: u.id, email: u.email, name: u.name, type: b.type, refId, title, amount, snap, status: "pending", createdAt: now, slip: "", slipAt: 0, decidedAt: 0, note: "" };
        await D().setJSON(`o/${u.id}/${id}`, order);
        return json({ order: orderView(order) });
      }

      if (m === "POST" && path === "/member/order/slip") {
        const oid = clean(q.get("oid"), 40);
        const order = await D().get(`o/${u.id}/${oid}`, { type: "json" });
        if (!order) throw new HttpError(404, "ไม่พบออเดอร์");
        if (order.status !== "pending") throw new HttpError(409, "ออเดอร์นี้ดำเนินการแล้ว");
        const buf = await readBinary(req, LIMITS.slip, "รูปสลิป");
        if (!isJpeg(buf)) throw new HttpError(400, "รองรับเฉพาะรูป JPEG");
        const key = `${u.id}/${oid}.jpg`;
        await SLIP().set(key, toAB(buf));
        order.slip = key; order.slipAt = now;
        await D().setJSON(`o/${u.id}/${oid}`, order);
        return json({ order: orderView(order) });
      }

      if (m === "POST" && path === "/member/order/cancel") {
        const b = await readJson(req);
        const order = await D().get(`o/${u.id}/${clean(b.oid, 40)}`, { type: "json" });
        if (!order) throw new HttpError(404, "ไม่พบออเดอร์");
        if (order.status !== "pending") throw new HttpError(409, "ยกเลิกได้เฉพาะออเดอร์ที่รออนุมัติ");
        order.status = "cancelled"; order.decidedAt = now;
        await D().setJSON(`o/${u.id}/${order.id}`, order);
        if (order.slip) await SLIP().delete(order.slip).catch(() => {});
        return json({ ok: true });
      }

      if (m === "GET" && path === "/member/download") {
        const p = (await loadProducts()).find((x) => x.id === q.get("pid"));
        if (!p || !entitled(u, p)) throw new HttpError(403, "ยังไม่มีสิทธิ์ดาวน์โหลดแพ็กเกจนี้ กรุณาซื้อหรือสมัครสมาชิกก่อน");
        if (p.pkgType === "link") return json({ link: p.pkgLink });
        const ab = await PKG().get(p.pkgFile, { type: "arrayBuffer" });
        if (!ab) throw new HttpError(404, "ไม่พบไฟล์แพ็กเกจ กรุณาติดต่อผู้ดูแล");
        return fileResponse(ab, p.pkgName);
      }

      if (m === "POST" && path === "/member/profile") {
        const b = await readJson(req);
        const name = clean(b.name, 80);
        if (!name) throw new HttpError(400, "กรุณากรอกชื่อ");
        u.name = name; u.phone = clean(b.phone, 20); u.line = clean(b.line, 40); u.birth = parseBirth(b.birth);
        await D().setJSON("u/" + u.id, u);
        return json({ ok: true, user: pubUser(u) });
      }

      if (m === "POST" && path === "/member/password") {
        const b = await readJson(req);
        const next = String(b.newPassword || "");
        if (next.length < 8) throw new HttpError(400, "รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร");
        if (!safeEqual(scrypt(String(b.oldPassword || ""), u.salt), u.hash)) throw new HttpError(400, "รหัสผ่านเดิมไม่ถูกต้อง");
        u.salt = newSalt(); u.hash = scrypt(next, u.salt);
        await D().setJSON("u/" + u.id, u);
        return json({ ok: true });
      }
    }

    /* ---------- แอดมิน (หลังร้าน) ---------- */
    if (path.startsWith("/admin/")) {
      const email = requireAdmin(req);

      if (m === "GET" && path === "/admin/data") {
        const [settings, plans, products] = await Promise.all([loadSettings(), loadPlans(), loadProducts()]);
        return json({ email, settings, plans, products });
      }

      if (m === "GET" && path === "/admin/dashboard") {
        const [users, orders, stats] = await Promise.all([
          D().list({ prefix: "u/" }),
          recentOrders(200),
          D().get("stats", { type: "json" }),
        ]);
        const st = stats || { total: 0, count: 0, months: {} };
        const pending = orders.filter((o) => o.status === "pending");
        return json({
          users: users.blobs.length,
          pending: pending.length,
          pendingOrders: pending.slice(0, 8).map(orderView),
          revenueTotal: st.total, revenueMonth: st.months[monthKey(now)] || 0, ordersApproved: st.count,
        });
      }

      if (m === "GET" && path === "/admin/orders") {
        const status = q.get("status") || "all";
        let rows = await recentOrders(300);
        if (status !== "all") rows = rows.filter((o) => o.status === status);
        return json({ orders: rows.map(orderView) });
      }

      if (m === "GET" && path === "/admin/slip") {
        const uid = clean(q.get("uid"), 60), oid = clean(q.get("oid"), 40);
        const order = await D().get(`o/${uid}/${oid}`, { type: "json" });
        if (!order || !order.slip) throw new HttpError(404, "ไม่พบสลิป");
        const ab = await SLIP().get(order.slip, { type: "arrayBuffer" });
        if (!ab) throw new HttpError(404, "ไม่พบสลิป");
        return new Response(ab, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" } });
      }

      if (m === "POST" && path === "/admin/order/decide") {
        const b = await readJson(req);
        const key = `o/${clean(b.uid, 60)}/${clean(b.oid, 40)}`;
        const order = await D().get(key, { type: "json" });
        if (!order) throw new HttpError(404, "ไม่พบออเดอร์");
        if (order.status !== "pending") throw new HttpError(409, "ออเดอร์นี้ถูกดำเนินการไปแล้ว");
        order.note = clean(b.note, 200);
        if (b.action === "approve") {
          const u = await D().get("u/" + order.uid, { type: "json" });
          if (!u) throw new HttpError(404, "ไม่พบสมาชิกของออเดอร์นี้");
          if (order.type === "plan") {
            const plan = order.snap || (await loadPlans()).find((x) => x.id === order.refId);
            if (!plan) throw new HttpError(404, "ไม่พบแพ็กเกจของออเดอร์นี้");
            applyPlan(u, plan, now);
          } else {
            u.owned = Array.from(new Set([...(u.owned || []), order.refId]));
          }
          await D().setJSON("u/" + u.id, u);
          order.status = "approved"; order.decidedAt = now;
          await D().setJSON(key, order);
          const st = (await D().get("stats", { type: "json" })) || { total: 0, count: 0, months: {} };
          st.total += order.amount; st.count += 1;
          const mk = monthKey(now);
          st.months[mk] = (st.months[mk] || 0) + order.amount;
          await D().setJSON("stats", st);
        } else if (b.action === "reject") {
          order.status = "rejected"; order.decidedAt = now;
          await D().setJSON(key, order);
        } else {
          throw new HttpError(400, "คำสั่งไม่ถูกต้อง");
        }
        return json({ ok: true, order: orderView(order) });
      }

      if (m === "GET" && path === "/admin/users") {
        const { blobs } = await D().list({ prefix: "u/" });
        const rows = (await getMany(D(), blobs.map((x) => x.key).slice(0, 800))).filter(Boolean);
        rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        return json({ users: rows.map(pubUser) });
      }

      if (m === "POST" && path === "/admin/user") {
        const b = await readJson(req);
        const u = await D().get("u/" + clean(b.id, 60), { type: "json" });
        if (!u) throw new HttpError(404, "ไม่พบสมาชิก");
        let extra = {};
        switch (b.action) {
          case "grant": {
            const plan = (await loadPlans()).find((x) => x.id === b.planId);
            if (!plan) throw new HttpError(404, "ไม่พบแพ็กเกจ");
            applyPlan(u, plan, now);
            break;
          }
          case "revoke": u.level = 0; u.expiresAt = 0; u.planId = ""; break;
          case "giveProduct": u.owned = Array.from(new Set([...(u.owned || []), clean(b.productId, 60)])); break;
          case "takeProduct": u.owned = (u.owned || []).filter((x) => x !== b.productId); break;
          case "ban": u.banned = true; break;
          case "unban": u.banned = false; break;
          case "reset": {
            const temp = crypto.randomBytes(6).toString("base64url").slice(0, 10);
            u.salt = newSalt(); u.hash = scrypt(temp, u.salt);
            extra = { tempPassword: temp };
            break;
          }
          default: throw new HttpError(400, "คำสั่งไม่ถูกต้อง");
        }
        await D().setJSON("u/" + u.id, u);
        return json({ ok: true, user: pubUser(u), ...extra });
      }

      if (m === "POST" && path === "/admin/product") {
        const c = sanitizeProduct(await readJson(req));
        const list = await loadProducts();
        const idx = c.id ? list.findIndex((x) => x.id === c.id) : -1;
        const old = idx >= 0 ? list[idx] : null;
        const out = { ...c, pkgFile: "", pkgName: "", pkgSize: 0 };
        if (c.pkgType === "file") {
          if (old && old.pkgType === "file" && old.pkgFile) {
            out.pkgFile = old.pkgFile; out.pkgName = old.pkgName; out.pkgSize = old.pkgSize;
          } else out.pkgType = "none";
        }
        if (old && old.pkgType === "file" && old.pkgFile && out.pkgFile !== old.pkgFile) await PKG().delete(old.pkgFile).catch(() => {});
        if (old) await Promise.all(old.images.filter((u2) => !c.images.includes(u2)).map((u2) => IMG().delete(u2.replace("/api/img/", "")).catch(() => {})));
        if (old) list[idx] = normProduct({ ...old, ...out, sort_order: old.sort_order, created_at: old.created_at, updated_at: now });
        else {
          const max = list.reduce((mx, x) => Math.max(mx, x.sort_order || 0), 0);
          out.id = crypto.randomUUID();
          list.push(normProduct({ ...out, sort_order: max + 1, created_at: now, updated_at: now }));
        }
        await saveProducts(list);
        return json({ ok: true, id: out.id || c.id });
      }

      if (m === "POST" && path === "/admin/product/delete") {
        const { id } = await readJson(req);
        const list = await loadProducts();
        const idx = list.findIndex((x) => x.id === id);
        if (idx < 0) throw new HttpError(404, "ไม่พบรายการนี้");
        const [gone] = list.splice(idx, 1);
        await saveProducts(list);
        await Promise.all([
          ...gone.images.map((u2) => IMG().delete(u2.replace("/api/img/", "")).catch(() => {})),
          gone.pkgFile ? PKG().delete(gone.pkgFile).catch(() => {}) : null,
        ]);
        return json({ ok: true });
      }

      if (m === "POST" && path === "/admin/reorder") {
        const { ids } = await readJson(req);
        if (!Array.isArray(ids)) throw new HttpError(400, "ข้อมูลไม่ถูกต้อง");
        const list = await loadProducts();
        const pos = new Map(ids.map((id, i) => [String(id), i + 1]));
        list.forEach((p) => { p.sort_order = pos.get(p.id) || 9999; });
        await saveProducts(list);
        return json({ ok: true });
      }

      if (m === "POST" && path === "/admin/plans") {
        const plans = sanitizePlans((await readJson(req)).plans);
        await D().setJSON("plans", plans);
        return json({ ok: true, plans });
      }

      if (m === "POST" && path === "/admin/settings") {
        const b = await readJson(req);
        const out = {};
        SETTING_KEYS.forEach((k) => { out[k] = clean(b[k], 1000) || (k === "accountName" || k === "bankInfo" ? "" : DEFAULT_SETTINGS[k]); });
        out.shield = b.shield === "off" ? "off" : "on";
        out.defaultLang = LANGS.includes(b.defaultLang) ? b.defaultLang : "th";
        out.promptpayId = String(out.promptpayId).replace(/[^\d]/g, "");
        await D().setJSON("settings", out);
        return json({ ok: true, settings: out });
      }

      if (m === "POST" && path === "/admin/upload") {
        const buf = await readBinary(req, LIMITS.img, "รูป");
        if (!isJpeg(buf)) throw new HttpError(400, "รองรับเฉพาะไฟล์ JPEG");
        const key = crypto.randomUUID() + ".jpg";
        await IMG().set(key, toAB(buf));
        return json({ url: "/api/img/" + key });
      }

      if (m === "POST" && path === "/admin/package") {
        const pid = clean(q.get("pid"), 60);
        const list = await loadProducts();
        const idx = list.findIndex((x) => x.id === pid);
        if (idx < 0) throw new HttpError(404, "ไม่พบสินค้า กรุณาบันทึกสินค้าก่อนอัปโหลดไฟล์");
        const buf = await readBinary(req, LIMITS.pkg, "ไฟล์แพ็กเกจ");
        const name = clean(q.get("name"), 120).replace(/[\\/:*?"<>|\r\n]/g, "_") || "package.zip";
        const key = `${pid}/${rid()}`;
        await PKG().set(key, toAB(buf));
        const old = list[idx];
        if (old.pkgType === "file" && old.pkgFile) await PKG().delete(old.pkgFile).catch(() => {});
        list[idx] = normProduct({ ...old, pkgType: "file", pkgFile: key, pkgName: name, pkgSize: buf.length, pkgLink: "", updated_at: now });
        await saveProducts(list);
        return json({ ok: true, pkgName: name, pkgSize: buf.length });
      }

      if (m === "GET" && path === "/admin/package") {
        const p = (await loadProducts()).find((x) => x.id === q.get("pid"));
        if (!p || p.pkgType !== "file") throw new HttpError(404, "ไม่พบไฟล์แพ็กเกจ");
        const ab = await PKG().get(p.pkgFile, { type: "arrayBuffer" });
        if (!ab) throw new HttpError(404, "ไม่พบไฟล์แพ็กเกจ");
        return fileResponse(ab, p.pkgName);
      }

      if (m === "POST" && path === "/admin/password") {
        const b = await readJson(req);
        const next = String(b.newPassword || "");
        if (next.length < 8) throw new HttpError(400, "รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร");
        if (!(await verifyAdminPassword(String(b.oldPassword || "")))) throw new HttpError(400, "รหัสผ่านเดิมไม่ถูกต้อง");
        const salt = newSalt();
        await D().setJSON("credential", { salt, hash: scrypt(next, salt) });
        return json({ ok: true });
      }
    }

    throw new HttpError(404, "ไม่พบเส้นทางนี้");
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "เกิดข้อผิดพลาดภายในระบบ" }, 500);
  }
};

export const config = { path: "/api/*" };

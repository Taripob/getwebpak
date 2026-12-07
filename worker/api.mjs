import { getStore } from "./store.mjs";
import crypto from "node:crypto";

/* =====================================================================
   ค่าคงที่
   ===================================================================== */
const DAY = 86400000;
const HOUR = 3600000;
const MIN = 60000;
const LIMITS = { img: 3 * 1024 * 1024, slip: 2 * 1024 * 1024, pkg: 4 * 1024 * 1024 };
const ADMIN_TTL = 4 * HOUR;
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
  feeFree: "10",
  feeL1: "8",
  feeL2: "5",
  freePosts: "2",
  freeBuys: "2",
  lockDays: "15",
  seasonMode: "auto",
  sellerVerify: "on",
  popupOn: "on",
  popupFreq: "session",
  popupTag: "",
  popupTitle: "สวัสดี ยินดีต้อนรับ",
  popupText: "getwebpak คือร้านเว็บสำเร็จรูป และตลาดสำหรับคนขายเว็บ",
  popupImg: "",
  popupBtn: "เข้าชมเว็บ",
  popupLink: "#works",
  legalName: "",
  legalAddress: "",
};
const TERMS_VERSION = "2026-12-07";
const LANGS = ["th", "en", "zh", "zh-TW", "zh-HK", "ko", "ja", "lo", "vi", "my", "ms", "en-SG", "de", "pl"];
const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);

const DEFAULT_PLANS = [
  {
    id: "monthly", name: "รายเดือน", price: 299, days: 30, level: 1, badge: "", postLimit: 6, buyLimit: 6,
    perks: ["โพสขายเว็บได้ 6 โพสต่อเดือน", "ซื้อ/ดาวน์โหลดได้ 6 รายการต่อเดือน", "โหลดฟรีระบบระดับสมาชิก", "ค่าธรรมเนียมผู้ขายต่ำลง"],
  },
  {
    id: "vip-year", name: "VIP รายปี", price: 2199, days: 365, level: 2, badge: "คุ้มที่สุด", postLimit: 0, buyLimit: 0,
    perks: ["โพสขายเว็บได้ไม่จำกัด", "ซื้อ/ดาวน์โหลดได้ไม่จำกัด", "ค่าธรรมเนียมผู้ขายต่ำสุด", "ซัพพอร์ตด่วนผ่าน LINE"],
  },
  {
    id: "vip-life", name: "VIP ตลอดชีพ", price: 3499, days: 0, level: 2, badge: "ตลอดชีพ", postLimit: 0, buyLimit: 0,
    perks: ["ทุกอย่างของ VIP รายปี", "จ่ายครั้งเดียว ใช้ตลอดชีพ ไม่ต้องต่ออายุ", "ซัพพอร์ตด่วนผ่าน LINE"],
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

/* สำรอง/กู้คืน: ใช้คำสั่งแบบรวมชุดถ้าที่เก็บรองรับ (บน Cloudflare ลดจำนวนคำขอย่อย) */
async function dumpAll(store, skip = []) {
  if (store.dumpAll) return store.dumpAll(skip);
  const { blobs } = await store.list({});
  const keys = blobs.map((x) => x.key).filter((k) => !skip.some((p) => k.startsWith(p)));
  const vals = await getMany(store, keys);
  return keys.map((k, i) => [k, vals[i]]).filter((e) => e[1] != null);
}
async function setMany(store, entries) {
  if (store.setMany) return store.setMany(entries);
  for (const [k, v] of entries) await store.setJSON(k, v);
}
async function getMany(store, keys, type = "json") {
  if (store.getMany && type === "json") return store.getMany(keys);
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
  if (!s || s.length < 16) throw new HttpError(500, "ยังไม่ได้ตั้งค่า AUTH_SECRET (อย่างน้อย 16 ตัวอักษร) ในการตั้งค่าเซิร์ฟเวอร์ (Cloudflare)");
  return s;
}
function adminEmail() {
  const e = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  if (!e) throw new HttpError(500, "ยังไม่ได้ตั้งค่า ADMIN_EMAIL ในการตั้งค่าเซิร์ฟเวอร์ (Cloudflare)");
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
async function requireAdmin(req) {
  const p = verifyToken(bearer(req));
  if (!p || p.r !== "a" || p.email !== adminEmail()) throw new HttpError(401, "หมดเวลาการเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่");
  const sec = await getSec();
  if ((p.ep || 0) !== (sec.epoch || 0)) throw new HttpError(401, "เซสชันนี้ถูกยกเลิกแล้ว กรุณาเข้าสู่ระบบใหม่");
  return p.email;
}

/* ---------- ความปลอดภัยแอดมิน: ล็อกรวม, 2FA (TOTP), ยกเลิกเซสชัน, บันทึกเหตุการณ์ ---------- */
const getSec = async () => (await D().get("adminSec", { type: "json" })) || { epoch: 0, totp: null, pending: "", fails: [], lockUntil: 0, lastStep: 0 };
const putSec = (sec) => D().setJSON("adminSec", sec);

async function audit(action, detail, ip, now = Date.now()) {
  try { await D().setJSON(`audit/${String(now).padStart(14, "0")}-${rid().slice(0, 6)}`, { t: now, a: action, d: String(detail || "").slice(0, 200), ip: String(ip || "") }); } catch { /* บันทึกไม่ได้ก็ไม่ขัดการทำงาน */ }
}

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function b32enc(buf) {
  let bits = 0, val = 0, out = "";
  for (const byte of buf) { val = (val << 8) | byte; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
function b32dec(str) {
  let bits = 0, val = 0; const out = [];
  for (const ch of String(str).toUpperCase().replace(/[^A-Z2-7]/g, "")) { val = (val << 5) | B32.indexOf(ch); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}
function totpAt(secretB32, step) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac("sha1", b32dec(secretB32)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1000000).padStart(6, "0");
}
/* คืนเลข step ที่ตรง (ใช้กันรหัสเดิมถูกใช้ซ้ำ) หรือ 0 ถ้าไม่ตรง */
function totpCheck(secretB32, code, now = Date.now()) {
  const c = String(code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return 0;
  const cur = Math.floor(now / 30000);
  for (const d of [0, -1, 1]) if (safeEqual(totpAt(secretB32, cur + d), c)) return cur + d;
  return 0;
}
const twoFaOn = (sec) => !!(sec.totp && sec.totp.secret) && process.env.ADMIN_DISABLE_2FA !== "1";

const scrypt = (pw, salt) => crypto.scryptSync(String(pw), salt, 32).toString("hex");
const newSalt = () => crypto.randomBytes(16).toString("hex");

async function verifyAdminPassword(pw) {
  const cred = await D().get("credential", { type: "json" });
  if (cred && cred.salt && cred.hash) return safeEqual(scrypt(pw, cred.salt), cred.hash);
  const envPw = process.env.ADMIN_PASSWORD;
  if (!envPw) throw new HttpError(500, "ยังไม่ได้ตั้งค่า ADMIN_PASSWORD ในการตั้งค่าเซิร์ฟเวอร์ (Cloudflare)");
  return safeEqual(pw, envPw);
}

/* จำกัดการลองซ้ำ (ต่อ IP) */
const clientIp = (req, ctx) =>
  String(req.headers.get("cf-connecting-ip") || req.headers.get("x-nf-client-connection-ip") || (ctx && ctx.ip) || "unknown").replace(/[^\w.:-]/g, "_").slice(0, 60);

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
    ownerId: String(p.ownerId || ""),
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
  const { pkgFile, pkgLink, ownerId, ...rest } = p;
  const has = hasPkg(p);
  return { ...rest, hasPackage: has, canBuy: p.priceNum > 0 && has, isFree: isFreeItem(p) && has, isSeller: !!ownerId };
}

async function loadSellerProducts() {
  const { blobs } = await D().list({ prefix: "sp/" });
  const rows = (await getMany(D(), blobs.map((b) => b.key).slice(0, 400))).filter(Boolean);
  return rows.map(normProduct);
}

/* รายการหน้าเว็บ: ผู้ขายที่จ่ายแพ็กเกจสูงกว่าจะอยู่ก่อน และ 6 อันดับแรกขึ้นส่วน "แนะนำ" หน้าแรก */
async function buildListing(plans, adminP, sellerP, now) {
  const stg = await loadSettings();
  const houseRank = plans.reduce((mx, p) => Math.max(mx, Number(p.price) || 0), 0);
  const ids = [...new Set(sellerP.map((p) => p.ownerId))];
  const owners = new Map();
  (await getMany(D(), ids.map((i) => "u/" + i))).forEach((o) => { if (o) owners.set(o.id, o); });
  const rows = [];
  for (const p of adminP) {
    if (p.status !== "published") continue;
    rows.push({ ...publicProduct(p), sellerName: "", rank: houseRank, badgeLevel: 2, house: true });
  }
  for (const p of sellerP) {
    if (p.status !== "published") continue;
    const o = owners.get(p.ownerId);
    if (!o || o.banned || !o.seller || !o.seller.on || o.seller.locked) continue;
    const lv = activeLevel(o, now);
    const rank = lv > 0 ? (Number(o.planPrice) || (lv === 2 ? 2199 : 299)) : 0;
    const pu = publicProduct(p);
    pu.canBuy = pu.canBuy && sellerPayOk(o.seller) && kycOk(o.seller, stg);
    rows.push({ ...pu, sellerName: o.name, rank, badgeLevel: lv, house: false });
  }
  rows.sort((a, b) => (b.rank - a.rank) || (a.house && b.house ? a.sort_order - b.sort_order : b.created_at - a.created_at));
  return { products: rows, featured: rows.slice(0, 6).map((r) => r.id) };
}

/* ---------- บิลค่าธรรมเนียมผู้ขาย ---------- */
const nextMonthStart = (key) => { const [y, mo] = key.split("-").map(Number); return Date.UTC(y, mo, 1) - 7 * HOUR; };

async function addLedger(sellerId, amount, fee, now) {
  const k = `sl/${sellerId}/${monthKey(now)}`;
  const d = (await D().get(k, { type: "json" })) || { uid: sellerId, month: monthKey(now), sales: 0, count: 0, fee: 0 };
  d.sales += amount; d.count += 1; d.fee = Math.round((d.fee + fee) * 100) / 100;
  await D().setJSON(k, d);
}

async function runBilling(now = Date.now(), uid = "") {
  const S = await loadSettings();
  const lockDays = Math.min(60, Math.max(7, num(S.lockDays, 15)));
  let issued = 0, locked = 0;
  const { blobs } = await D().list({ prefix: uid ? `sl/${uid}/` : "sl/" });
  for (const l of (await getMany(D(), blobs.map((b) => b.key))).filter(Boolean)) {
    if (l.month >= monthKey(now) || !(l.fee > 0)) continue;
    const k = `inv/${l.uid}/${l.month}`;
    if (await D().get(k, { type: "json" })) continue;
    const at = nextMonthStart(l.month);
    await D().setJSON(k, { key: k, uid: l.uid, month: l.month, sales: l.sales, count: l.count, fee: l.fee, status: "open", issuedAt: at, dueAt: at + lockDays * DAY });
    issued++;
  }
  const inv = await D().list({ prefix: uid ? `inv/${uid}/` : "inv/" });
  for (const v of (await getMany(D(), inv.blobs.map((b) => b.key))).filter(Boolean)) {
    if (v.status !== "open" || now <= v.dueAt) continue;
    const u = await D().get("u/" + v.uid, { type: "json" });
    if (u && u.seller && u.seller.on && !u.seller.locked) {
      u.seller.locked = true; u.seller.lockReason = "unpaid"; u.seller.lockedAt = now;
      await D().setJSON("u/" + u.id, u); locked++;
    }
  }
  return { issued, locked };
}

async function maybeUnlock(u, now) {
  const inv = await D().list({ prefix: `inv/${u.id}/` });
  const rows = (await getMany(D(), inv.blobs.map((b) => b.key))).filter(Boolean);
  const overdue = rows.some((v) => v.status === "open" && now > v.dueAt);
  if (!overdue && u.seller && u.seller.locked && u.seller.lockReason === "unpaid") { u.seller.locked = false; u.seller.lockReason = ""; }
}

async function finalizeApprove(order, now, S) {
  const buyer = await D().get("u/" + order.uid, { type: "json" });
  if (!buyer) throw new HttpError(404, "ไม่พบสมาชิกของออเดอร์นี้");
  let platform = true;
  if (order.type === "plan") {
    const plan = order.snap || (await loadPlans()).find((x) => x.id === order.refId);
    if (!plan) throw new HttpError(404, "ไม่พบแพ็กเกจของออเดอร์นี้");
    applyPlan(buyer, plan, now);
  } else if (order.type === "product") {
    buyer.owned = Array.from(new Set([...(buyer.owned || []), order.refId]));
    const qd = await getQuota(buyer.id, now);
    if (!qd.acq.includes(order.refId)) { qd.acq.push(order.refId); await saveQuota(qd); }
    if (order.sellerId) {
      platform = false;
      const seller = await D().get("u/" + order.sellerId, { type: "json" });
      const pct = seller ? feePct(seller, S, now) : num(S.feeFree, 10);
      order.fee = Math.round(order.amount * pct) / 100; order.feePct = pct;
      await addLedger(order.sellerId, order.amount, order.fee, now);
    }
  } else if (order.type === "invoice") {
    const k = `inv/${buyer.id}/${order.refId}`;
    const inv = await D().get(k, { type: "json" });
    if (inv) { inv.status = "paid"; inv.paidAt = now; await D().setJSON(k, inv); }
    await maybeUnlock(buyer, now);
  }
  await D().setJSON("u/" + buyer.id, buyer);
  order.status = "approved"; order.decidedAt = now;
  await D().setJSON(`o/${order.uid}/${order.id}`, order);
  if (platform) {
    const st = (await D().get("stats", { type: "json" })) || { total: 0, count: 0, months: {} };
    st.total += order.amount; st.count += 1;
    const mk = monthKey(now);
    st.months[mk] = (st.months[mk] || 0) + order.amount;
    await D().setJSON("stats", st);
  }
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
    const lim = (v, d) => { const n = v === undefined || v === "" ? d : Number(v); if (!Number.isInteger(n) || n < 0 || n > 99999) throw new HttpError(400, "จำนวนโพส/ซื้อต้องเป็นเลขจำนวนเต็ม 0 ขึ้นไป (0 = ไม่จำกัด)"); return n; };
    return { id, name, price, days, level, badge: clean(x.badge, 20), postLimit: lim(x.postLimit, level === 2 ? 0 : 6), buyLimit: lim(x.buyLimit, level === 2 ? 0 : 6), perks };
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

const planLim = (plan, k) => (plan[k] === undefined ? (plan.level === 2 ? 0 : 6) : Number(plan[k]) || 0);
const bestLim = (a, b) => (a === 0 || b === 0 ? 0 : Math.max(a, b)); /* 0 = ไม่จำกัด */

function applyPlan(u, plan, now = Date.now()) {
  const cur = activeLevel(u, now);
  const lifetime = cur > 0 && u.expiresAt === 0;
  const base = cur > 0 ? u.expiresAt : 0;
  if (plan.level >= cur) u.planId = plan.id;
  u.planPrice = Math.max(cur > 0 ? Number(u.planPrice) || 0 : 0, Number(plan.price) || 0);
  u.postLimit = cur > 0 && u.postLimit != null ? bestLim(u.postLimit, planLim(plan, "postLimit")) : planLim(plan, "postLimit");
  u.buyLimit = cur > 0 && u.buyLimit != null ? bestLim(u.buyLimit, planLim(plan, "buyLimit")) : planLim(plan, "buyLimit");
  u.level = Math.max(cur, plan.level);
  u.expiresAt = plan.days === 0 || lifetime ? 0 : Math.max(now, base) + plan.days * DAY;
}

const isFreeItem = (p) => !!p.ownerId && p.priceNum === 0;
const viaOf = (u, p, now = Date.now()) =>
  (u.owned || []).includes(p.id) ? "owned"
    : (p.minLevel > 0 && activeLevel(u, now) >= p.minLevel) ? "member"
      : isFreeItem(p) ? "free" : "";
const entitled = (u, p, now = Date.now()) => hasPkg(p) && !!viaOf(u, p, now);

/* โควตาต่อเดือน (เวลาไทย): โพส และ การซื้อ/ดาวน์โหลด */
const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
function limitsOf(u, S, now = Date.now()) {
  const lv = activeLevel(u, now);
  if (lv > 0) {
    const pl = u.postLimit != null ? u.postLimit : (lv === 2 ? 0 : 6);
    const bl = u.buyLimit != null ? u.buyLimit : (lv === 2 ? 0 : 6);
    return { posts: pl === 0 ? null : pl, buys: bl === 0 ? null : bl };
  }
  return { posts: Math.max(0, num(S.freePosts, 2)), buys: Math.max(0, num(S.freeBuys, 2)) };
}
const feePct = (u, S, now = Date.now()) => {
  const lv = activeLevel(u, now);
  return Math.min(100, Math.max(0, num(lv === 2 ? S.feeL2 : lv === 1 ? S.feeL1 : S.feeFree, 10)));
};
async function getQuota(uid, now = Date.now()) {
  const key = `q/${uid}/${monthKey(now)}`;
  const d = await D().get(key, { type: "json" });
  return { key, posts: (d && d.posts) || 0, acq: (d && d.acq) || [] };
}
const saveQuota = (q) => D().setJSON(q.key, { posts: q.posts, acq: q.acq });
const quotaView = (u, S, q, now = Date.now()) => {
  const l = limitsOf(u, S, now);
  return { posts: { used: q.posts, limit: l.posts }, buys: { used: q.acq.length, limit: l.buys } };
};


/* ---------- รหัสยืนยันทางอีเมล (OTP 6 หลัก หมดอายุ 3 นาที) ---------- */
const OTP_TTL = 3 * MIN;
async function sendMail(to, subject, html, text) {
  if (typeof globalThis.__mailHook === "function") return globalThis.__mailHook({ to, subject, html, text });
  const hook = String(process.env.MAIL_WEBHOOK_URL || "");
  if (hook) {
    let ok = false;
    try {
      const r = await fetch(hook, { method: "POST", headers: { "content-type": "text/plain;charset=utf-8" }, body: JSON.stringify({ secret: String(process.env.MAIL_WEBHOOK_SECRET || ""), to, subject, html, text }) });
      const d = r.ok ? await r.json().catch(() => null) : null;
      ok = !!(d && d.ok);
    } catch { ok = false; }
    if (!ok) throw new HttpError(502, "ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่อีกครั้งในอีกสักครู่");
    return;
  }
  const host = String(process.env.SMTP_HOST || "");
  const user = String(host ? process.env.SMTP_USER || "" : process.env.GMAIL_USER || ""), pass = String(host ? process.env.SMTP_PASS || "" : process.env.GMAIL_APP_PASSWORD || "");
  if (!user || !pass) throw new HttpError(400, "ยังไม่ได้ตั้งค่าการส่งอีเมล กรุณาติดต่อผู้ดูแล");
  const from = String(process.env.MAIL_FROM || process.env.GMAIL_USER || user);
  const nm = await import("nodemailer");
  const tr = (nm.default || nm).createTransport(host ? { host, port: Number(process.env.SMTP_PORT || 587), secure: Number(process.env.SMTP_PORT || 587) === 465, auth: { user, pass } } : { service: "gmail", auth: { user, pass } });
  await tr.sendMail({ from: `"getwebpak" <${from}>`, to, subject, html, text });
}
const otpHash = (uid, purpose, code) => crypto.createHmac("sha256", secret()).update(`otp|${uid}|${purpose}|${code}`).digest("hex");
async function otpIssue(u, purpose, now) {
  const k = `otp/${u.id}`;
  const old = await D().get(k, { type: "json" });
  if (old && now - old.sent < 60000) throw new HttpError(429, "ส่งรหัสไปแล้ว กรุณารอ 1 นาทีก่อนขอรหัสใหม่");
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
  await D().setJSON(k, { h: otpHash(u.id, purpose, code), p: purpose, exp: now + OTP_TTL, tries: 0, sent: now });
  const what = purpose === "reset" ? "รีเซ็ตรหัสผ่าน" : purpose === "del" ? "ลบบัญชี" : "เปลี่ยนรหัสผ่าน";
  const text = `รหัสยืนยันสำหรับ${what}: ${code}\nรหัสนี้ใช้ได้ภายใน 3 นาที เป็นความลับเฉพาะตัว ห้ามเปิดเผยให้ผู้ใด รวมถึงผู้ที่อ้างว่าเป็นทีมงาน getwebpak\nหากท่านไม่ได้เป็นผู้ขอ โปรดละเว้นอีเมลนี้`;
  const html = `<div style="font-family:Arial,'Noto Sans Thai',sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:14px">
<h2 style="margin:0 0 8px">getwebpak</h2><p style="margin:0 0 14px;color:#475569">รหัสยืนยันสำหรับ${what}</p>
<div style="font-size:34px;letter-spacing:10px;font-weight:700;background:#f1f5f9;border-radius:10px;padding:14px;text-align:center">${code}</div>
<p style="margin:16px 0 6px"><b>รหัสนี้ใช้ได้ภายใน 3 นาที</b> นับจากเวลาที่ได้รับอีเมลนี้</p>
<p style="margin:0 0 6px;color:#b91c1c"><b>ข้อมูลลับเฉพาะตัว ห้ามเปิดเผยรหัสนี้ให้ผู้ใด</b> รวมถึงผู้ที่อ้างว่าเป็นทีมงาน getwebpak ทีมงานจะไม่ขอรหัสนี้จากท่านทุกกรณี</p>
<p style="margin:0;color:#64748b;font-size:13px">หากท่านไม่ได้เป็นผู้ขอรหัสนี้ โปรดละเว้นอีเมลนี้ รหัสผ่านของท่านจะไม่ถูกเปลี่ยนแปลง</p></div>`;
  try { await sendMail(u.email, `รหัสยืนยัน getwebpak: ${code}`, html, text); }
  catch (e) { await D().delete(k).catch(() => {}); throw e; }
}
async function otpCheck(u, purpose, code, now) {
  const k = `otp/${u.id}`;
  const r = await D().get(k, { type: "json" });
  const fail = () => new HttpError(400, "รหัสยืนยันไม่ถูกต้องหรือหมดอายุ กรุณาขอรหัสใหม่");
  if (!r || r.p !== purpose || r.exp < now) { if (r) await D().delete(k).catch(() => {}); throw fail(); }
  if (r.tries >= 5) { await D().delete(k).catch(() => {}); throw fail(); }
  if (!/^\d{6}$/.test(String(code || "")) || !safeEqual(otpHash(u.id, purpose, String(code)), r.h)) {
    await D().setJSON(k, { ...r, tries: r.tries + 1 });
    throw fail();
  }
  await D().delete(k).catch(() => {});
}

/* ยืนยันตัวผู้ขาย (KYC): ผู้ขายที่ยังไม่ผ่านการอนุมัติ ขายไม่ได้ (แอดมินปิดเงื่อนนี้ได้ในตั้งค่า) */
const kycStatus = (x) => (x && x.kyc && x.kyc.status) || "none";
const kycOk = (x, stg) => (stg && stg.sellerVerify === "off") || kycStatus(x) === "approved";
const sellerPayOk = (x) => !!(x && (x.pp || (x.bankNo && x.bankName)));
const pubUser = (u) => ({
  id: u.id, email: u.email, name: u.name, phone: u.phone || "", line: u.line || "", birth: u.birth || "",
  level: activeLevel(u), expiresAt: u.expiresAt || 0, planId: u.planId || "",
  owned: u.owned || [], banned: !!u.banned, createdAt: u.createdAt || 0,
  consentOk: !!(u.consent && u.consent.v === TERMS_VERSION), consentV: (u.consent && u.consent.v) || "", consentAt: (u.consent && u.consent.at) || 0, mkt: !!(u.consent && u.consent.mkt),
  seller: u.seller ? { on: !!u.seller.on, pp: u.seller.pp || "", bankName: u.seller.bankName || "", bankNo: u.seller.bankNo || "", accName: u.seller.accName || "", locked: !!u.seller.locked, lockReason: u.seller.lockReason || "", kyc: { status: kycStatus(u.seller), note: (u.seller.kyc && u.seller.kyc.note) || "", fullName: (u.seller.kyc && u.seller.kyc.fullName) || "", hasId: !!(u.seller.kyc && u.seller.kyc.files && u.seller.kyc.files.id), hasBank: !!(u.seller.kyc && u.seller.kyc.files && u.seller.kyc.files.bank) } } : { on: false, pp: "", bankName: "", bankNo: "", accName: "", locked: false, lockReason: "", kyc: { status: "none", note: "", fullName: "", hasId: false, hasBank: false } },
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
  sellerId: o.sellerId || "", sellerName: o.sellerName || "", payTo: o.payTo || null, fee: o.fee || 0,
});

async function findProduct(pid) {
  const p = (await loadProducts()).find((x) => x.id === pid);
  if (p) return p;
  if (!/^[\w-]{8,60}$/.test(String(pid))) return null;
  const sp = await D().get("sp/" + pid, { type: "json" });
  return sp ? normProduct(sp) : null;
}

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
      const [settings, plans, adminP, sellerP] = await Promise.all([loadSettings(), loadPlans(), loadProducts(), loadSellerProducts()]);
      const list = await buildListing(plans, adminP, sellerP, now);
      return json({ settings, plans, ...list, googleClientId: process.env.GOOGLE_CLIENT_ID || "", lineOn: !!(process.env.LINE_CHANNEL_ID && process.env.LINE_CHANNEL_SECRET) }, 200, { "Cache-Control": "public, max-age=0, must-revalidate" });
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
      const sec = await getSec();
      if (sec.lockUntil > now) {
        throw new HttpError(429, `ระบบล็อกการเข้าสู่ระบบชั่วคราว กรุณารออีก ${Math.ceil((sec.lockUntil - now) / 60000)} นาที`);
      }
      const fail = async (why) => {
        await throttleHit(ip, "alogin", 10 * MIN);
        sec.fails = (sec.fails || []).filter((t) => now - t < 15 * MIN).concat(now);
        if (sec.fails.length >= 6) { sec.lockUntil = now + 15 * MIN; sec.fails = []; await audit("login_locked", "ล็อก 15 นาที หลังกรอกผิดหลายครั้ง", ip, now); }
        await putSec(sec);
        await audit("login_fail", why, ip, now);
        throw new HttpError(401, "อีเมลหรือรหัสผ่านไม่ถูกต้อง");
      };
      const emailOk = normEmail(b.email) === adminEmail();
      const passOk = await verifyAdminPassword(String(b.password || ""));
      if (!emailOk || !passOk) await fail("อีเมลหรือรหัสผ่านผิด");
      if (twoFaOn(sec)) {
        if (!b.code) return json({ need2fa: true });
        const step = totpCheck(sec.totp.secret, b.code, now);
        if (!step || step <= (sec.lastStep || 0)) {
          await throttleHit(ip, "alogin", 10 * MIN);
          sec.fails = (sec.fails || []).filter((t) => now - t < 15 * MIN).concat(now);
          if (sec.fails.length >= 6) { sec.lockUntil = now + 15 * MIN; sec.fails = []; }
          await putSec(sec); await audit("login_fail", "รหัส 2FA ผิด", ip, now);
          throw new HttpError(401, "รหัสยืนยัน 6 หลักไม่ถูกต้องหรือหมดอายุ");
        }
        sec.lastStep = step;
      }
      sec.fails = []; sec.lockUntil = 0;
      await putSec(sec);
      await throttleClear(ip, "alogin");
      await audit("login_ok", twoFaOn(sec) ? "เข้าสู่ระบบ (ผ่าน 2FA)" : "เข้าสู่ระบบ", ip, now);
      return json({ token: sign({ r: "a", email: adminEmail(), ep: sec.epoch || 0, exp: now + ADMIN_TTL }), email: adminEmail() });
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
        if (b.acceptTerms !== true && b.acceptTerms !== "1" && b.acceptTerms !== "on") throw new HttpError(400, "กรุณาอ่านและกดยอมรับข้อกำหนดและนโยบายความเป็นส่วนตัวก่อนสมัคร");
        if (await D().get(emailKey(email), { type: "json" })) throw new HttpError(409, "อีเมลนี้มีบัญชีอยู่แล้ว กรุณาเข้าสู่ระบบ");
        const id = crypto.randomUUID();
        const salt = newSalt();
        const u = {
          consent: { v: TERMS_VERSION, at: now, ip, mkt: b.mkt === true || b.mkt === "1" || b.mkt === "on" },
          id, email, name, phone: clean(b.phone, 20), line: clean(b.line, 40), birth: parseBirth(b.birth),
          salt, hash: scrypt(password, salt), createdAt: now, level: 0, expiresAt: 0, planId: "", owned: [], banned: false,
        };
        await D().setJSON("u/" + id, u);
        await D().setJSON(emailKey(email), { id });
        await throttleHit(ip, "reg", HOUR);
        return json({ token: memberToken(u), user: pubUser(u) });
      }

      /* สมัคร/เข้าสู่ระบบด้วยบัญชี Google (ตรวจ ID token กับ Google แล้วใช้อีเมลที่ Google ยืนยันแล้ว) */
      if (m === "POST" && path === "/member/google") {
        const cid = String(process.env.GOOGLE_CLIENT_ID || "");
        if (!cid) throw new HttpError(400, "ยังไม่เปิดใช้การเข้าสู่ระบบด้วย Google");
        await throttleCheck(ip, "goog", 20, 10 * MIN);
        const b = await readJson(req);
        const cred = String(b.credential || "");
        const bad = async () => { await throttleHit(ip, "goog", 10 * MIN); throw new HttpError(401, "ยืนยันบัญชี Google ไม่สำเร็จ กรุณาลองใหม่"); };
        if (cred.length < 20 || cred.length > 4000) await bad();
        let t = null;
        try {
          const r = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(cred));
          if (r.ok) t = await r.json();
        } catch { t = null; }
        const verified = t && (t.email_verified === true || t.email_verified === "true");
        const issOk = t && (t.iss === "accounts.google.com" || t.iss === "https://accounts.google.com");
        if (!t || t.aud !== cid || !issOk || !verified || !(Number(t.exp) * 1000 > now) || !EMAIL_RE.test(normEmail(t.email))) await bad();
        const email = normEmail(t.email);
        const idx = await D().get(emailKey(email), { type: "json" });
        let u = idx ? await D().get("u/" + idx.id, { type: "json" }) : null;
        if (u) {
          if (u.banned) throw new HttpError(403, "บัญชีนี้ถูกระงับ กรุณาติดต่อผู้ดูแล");
          if (u.google && u.google !== t.sub) await bad();
          if (!u.google) { u.google = String(t.sub); await D().setJSON("u/" + u.id, u); }
        } else {
          const id = crypto.randomUUID();
          const salt = newSalt();
          u = {
            id, email, name: clean(t.name, 80) || email.split("@")[0], phone: "", line: "", birth: "", google: String(t.sub),
            salt, hash: scrypt(crypto.randomBytes(24).toString("hex"), salt), createdAt: now, level: 0, expiresAt: 0, planId: "", owned: [], banned: false,
          };
          await D().setJSON("u/" + id, u);
          await D().setJSON(emailKey(email), { id });
        }
        return json({ token: memberToken(u), user: pubUser(u), created: !idx });
      }

      /* LINE Login (OAuth code flow): start → ผู้ใช้ไปอนุญาตที่ LINE → /line-callback ส่ง code มาแลก */
      if (path === "/member/line/start" && m === "GET") {
        const cid = String(process.env.LINE_CHANNEL_ID || "");
        if (!cid || !process.env.LINE_CHANNEL_SECRET) throw new HttpError(400, "ยังไม่เปิดใช้การเข้าสู่ระบบด้วย LINE");
        const nonce = crypto.randomBytes(16).toString("hex");
        const state = sign({ r: "ls", n: nonce, exp: now + 10 * MIN });
        const ru = new URL(req.url).origin + "/line-callback";
        const url = "https://access.line.me/oauth2/v2.1/authorize?" + new URLSearchParams({ response_type: "code", client_id: cid, redirect_uri: ru, state, scope: "profile openid email" }).toString();
        return json({ url, state, nonce });
      }
      if (path === "/member/line" && m === "POST") {
        const cid = String(process.env.LINE_CHANNEL_ID || ""), sec = String(process.env.LINE_CHANNEL_SECRET || "");
        if (!cid || !sec) throw new HttpError(400, "ยังไม่เปิดใช้การเข้าสู่ระบบด้วย LINE");
        await throttleCheck(ip, "line", 20, 10 * MIN);
        const b = await readJson(req);
        const code = String(b.code || ""), st = verifyToken(String(b.state || ""));
        const bad = async () => { await throttleHit(ip, "line", 10 * MIN); throw new HttpError(401, "ยืนยันบัญชี LINE ไม่สำเร็จ กรุณาลองใหม่"); };
        if (!code || code.length > 500 || !st || st.r !== "ls" || !st.n || String(b.nonce || "") !== st.n) await bad();
        let prof = null;
        try {
          const ru = new URL(req.url).origin + "/line-callback";
          const tr = await fetch("https://api.line.me/oauth2/v2.1/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: ru, client_id: cid, client_secret: sec }).toString() });
          const tk = tr.ok ? await tr.json() : null;
          if (tk && tk.id_token) {
            const vr = await fetch("https://api.line.me/oauth2/v2.1/verify", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ id_token: tk.id_token, client_id: cid }).toString() });
            if (vr.ok) prof = await vr.json();
          }
        } catch { prof = null; }
        if (!prof || !prof.sub || prof.aud !== cid || !(Number(prof.exp) * 1000 > now)) await bad();
        const sub = String(prof.sub);
        const ix = await D().get("ls/" + sub, { type: "json" });
        let u = ix ? await D().get("u/" + ix.id, { type: "json" }) : null;
        let created = false;
        if (u) {
          if (u.banned) throw new HttpError(403, "บัญชีนี้ถูกระงับ กรุณาติดต่อผู้ดูแล");
        } else {
          let email = normEmail(prof.email);
          if (!EMAIL_RE.test(email) || (await D().get(emailKey(email), { type: "json" }))) email = "line-" + sub.toLowerCase() + "@line.invalid";
          const id = crypto.randomUUID();
          const salt = newSalt();
          u = {
            id, email, name: clean(prof.name, 80) || "LINE user", phone: "", line: "", birth: "", lineSub: sub,
            salt, hash: scrypt(crypto.randomBytes(24).toString("hex"), salt), createdAt: now, level: 0, expiresAt: 0, planId: "", owned: [], banned: false,
          };
          await D().setJSON("u/" + id, u);
          await D().setJSON(emailKey(email), { id });
          await D().setJSON("ls/" + sub, { id });
          created = true;
        }
        return json({ token: memberToken(u), user: pubUser(u), created });
      }

      /* ลืมรหัสผ่าน: ขอรหัสทางอีเมล → ยืนยันรหัส + ตั้งรหัสใหม่ (ตอบเหมือนกันเสมอ ไม่บอกว่าอีเมลมีอยู่หรือไม่) */
      if (m === "POST" && path === "/member/reset/request") {
        await throttleCheck(ip, "rsreq", 5, HOUR);
        const b = await readJson(req);
        const email = normEmail(b.email);
        await throttleHit(ip, "rsreq", HOUR);
        if (!EMAIL_RE.test(email)) throw new HttpError(400, "รูปแบบอีเมลไม่ถูกต้อง");
        const idx = await D().get(emailKey(email), { type: "json" });
        const u = idx ? await D().get("u/" + idx.id, { type: "json" }) : null;
        if (u && !u.banned && !u.email.endsWith(".invalid")) {
          try { await otpIssue(u, "reset", now); }
          catch (e) { if (!(e instanceof HttpError) || e.status === 400) throw e; }
        }
        return json({ ok: true });
      }
      if (m === "POST" && path === "/member/reset/confirm") {
        await throttleCheck(ip, "rscf", 10, HOUR);
        const b = await readJson(req);
        const email = normEmail(b.email);
        const next = String(b.newPassword || "");
        if (next.length < 8) throw new HttpError(400, "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร");
        const idx = EMAIL_RE.test(email) ? await D().get(emailKey(email), { type: "json" }) : null;
        const u = idx ? await D().get("u/" + idx.id, { type: "json" }) : null;
        try {
          if (!u || u.banned) throw new HttpError(400, "รหัสยืนยันไม่ถูกต้องหรือหมดอายุ กรุณาขอรหัสใหม่");
          await otpCheck(u, "reset", b.code, now);
        } catch (e) { await throttleHit(ip, "rscf", HOUR); throw e; }
        u.salt = newSalt(); u.hash = scrypt(next, u.salt);
        await D().setJSON("u/" + u.id, u);
        await throttleClear(ip, "mlogin");
        return json({ ok: true });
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

      /* บันทึกการยอมรับข้อกำหนด/นโยบาย (PDPA) พร้อมการเลือกรับข่าวสารแยกต่างหาก */
      if (m === "POST" && path === "/member/consent") {
        const b = await readJson(req);
        const yes = (x) => x === true || x === "1" || x === "on";
        const mkt = yes(b.mkt);
        if (yes(b.accept)) {
          u.consent = { v: TERMS_VERSION, at: now, ip, mkt };
        } else if (u.consent && u.consent.v === TERMS_VERSION) {
          u.consent = { ...u.consent, mkt, mktAt: now };
        } else throw new HttpError(400, "กรุณายอมรับข้อกำหนดและนโยบายก่อน");
        await D().setJSON("u/" + u.id, u);
        return json({ ok: true, user: pubUser(u) });
      }

      if (!(u.consent && u.consent.v === TERMS_VERSION) && !(m === "GET" && path === "/member/me") && path !== "/member/profile" && path !== "/member/export" && !path.startsWith("/member/delete")) {
        throw new HttpError(403, "กรุณายอมรับข้อกำหนดและนโยบายความเป็นส่วนตัวฉบับล่าสุดก่อนใช้งานต่อ");
      }

      if (m === "GET" && path === "/member/me") {
        const [orders, products, S, qd] = await Promise.all([ordersOf(u.id), loadProducts(), loadSettings(), getQuota(u.id, now)]);
        const extraIds = (u.owned || []).filter((id) => !products.some((p) => p.id === id));
        const extra = (await getMany(D(), extraIds.map((id) => "sp/" + id))).filter(Boolean).map(normProduct);
        const freeSp = (await loadSellerProducts()).filter((p) => p.status === "published" && isFreeItem(p) && !(u.owned || []).includes(p.id));
        const downloads = products.concat(extra, freeSp)
          .filter((p) => entitled(u, p, now))
          .map((p) => dlView(p, viaOf(u, p, now)));
        return json({ user: pubUser(u), orders: orders.slice(0, 50).map(orderView), downloads, quota: quotaView(u, S, qd, now), feePct: feePct(u, S, now) });
      }

      if (m === "POST" && path === "/member/order") {
        const b = await readJson(req);
        const [orders, S] = await Promise.all([ordersOf(u.id), loadSettings()]);
        const pending = orders.filter((o) => o.status === "pending");
        let title, amount, refId, snap = null, seller = null;
        if (b.type === "plan") {
          const plan = (await loadPlans()).find((x) => x.id === b.refId);
          if (!plan) throw new HttpError(404, "ไม่พบแพ็กเกจนี้");
          title = "สมาชิก" + plan.name; amount = plan.price; refId = plan.id;
          snap = { id: plan.id, level: plan.level, days: plan.days, price: plan.price, postLimit: planLim(plan, "postLimit"), buyLimit: planLim(plan, "buyLimit") };
        } else if (b.type === "product") {
          const p = await findProduct(String(b.refId || ""));
          if (!p || p.status !== "published" || !hasPkg(p)) throw new HttpError(404, "สินค้านี้ยังไม่เปิดให้ซื้อ กรุณาติดต่อผ่าน LINE");
          if (p.ownerId) {
            if (p.priceNum === 0) throw new HttpError(400, "รายการนี้ดาวน์โหลดฟรี ไม่ต้องซื้อ");
            const o = await D().get("u/" + p.ownerId, { type: "json" });
            if (!o || o.banned || !o.seller || !o.seller.on || o.seller.locked || !sellerPayOk(o.seller)) throw new HttpError(404, "ผู้ขายรายนี้ยังไม่พร้อมรับออเดอร์");
            if (!kycOk(o.seller, await loadSettings())) throw new HttpError(409, "ผู้ขายรายนี้ยังไม่ผ่านการยืนยันตัวตน จึงยังไม่เปิดรับออเดอร์");
            if (o.id === u.id) throw new HttpError(400, "ซื้อโพสของตัวเองไม่ได้");
            seller = { sellerId: o.id, sellerName: o.name, payTo: { pp: o.seller.pp || "", accName: o.seller.accName || "", bankName: o.seller.bankName || "", bankNo: o.seller.bankNo || "" } };
          } else if (!(p.priceNum > 0)) throw new HttpError(404, "สินค้านี้ยังไม่เปิดให้ซื้อ กรุณาติดต่อผ่าน LINE");
          if ((u.owned || []).includes(p.id)) throw new HttpError(409, "คุณซื้อแพ็กเกจนี้แล้ว ไปที่หน้าสมาชิกเพื่อดาวน์โหลด");
          const qd = await getQuota(u.id, now);
          const lim = limitsOf(u, S, now).buys;
          const used = qd.acq.length + pending.filter((o) => o.type === "product" && o.refId !== p.id).length;
          if (lim !== null && !qd.acq.includes(p.id) && used >= lim) throw new HttpError(429, `ซื้อ/ดาวน์โหลดครบโควตาเดือนนี้แล้ว (${used}/${lim}) อัปเกรดแพ็กเกจเพื่อซื้อเพิ่ม`);
          title = p.title; amount = p.priceNum; refId = p.id;
        } else if (b.type === "invoice") {
          const inv = await D().get(`inv/${u.id}/${clean(b.refId, 10)}`, { type: "json" });
          if (!inv || inv.status !== "open") throw new HttpError(404, "ไม่พบบิลที่ค้างชำระ");
          title = "ค่าธรรมเนียมผู้ขาย " + inv.month; amount = inv.fee; refId = inv.month;
        } else {
          throw new HttpError(400, "ประเภทรายการไม่ถูกต้อง");
        }
        const dup = pending.find((o) => o.type === b.type && o.refId === refId);
        if (dup) return json({ order: orderView(dup) });
        if (pending.length >= MAX_PENDING) throw new HttpError(429, "มีออเดอร์ค้างชำระหลายรายการ กรุณาชำระหรือยกเลิกรายการเดิมก่อน");
        const id = rid();
        const order = { id, uid: u.id, email: u.email, name: u.name, type: b.type, refId, title, amount, snap, status: "pending", createdAt: now, slip: "", slipAt: 0, decidedAt: 0, note: "", ...(seller || {}) };
        await D().setJSON(`o/${u.id}/${id}`, order);
        if (seller) await D().setJSON(`so/${seller.sellerId}/${id}`, { uid: u.id });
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
        const p = await findProduct(String(q.get("pid") || ""));
        if (!p || !entitled(u, p, now)) throw new HttpError(403, "ยังไม่มีสิทธิ์ดาวน์โหลดแพ็กเกจนี้ กรุณาซื้อหรือสมัครสมาชิกก่อน");
        if (p.ownerId && p.status !== "published" && !(u.owned || []).includes(p.id)) throw new HttpError(404, "โพสนี้ถูกซ่อนอยู่");
        if (viaOf(u, p, now) !== "owned") {
          const [S, qd] = await Promise.all([loadSettings(), getQuota(u.id, now)]);
          if (!qd.acq.includes(p.id)) {
            const lim = limitsOf(u, S, now).buys;
            if (lim !== null && qd.acq.length >= lim) throw new HttpError(403, `ซื้อ/ดาวน์โหลดครบโควตาเดือนนี้แล้ว (${qd.acq.length}/${lim}) อัปเกรดแพ็กเกจเพื่อเพิ่ม`);
            qd.acq.push(p.id); await saveQuota(qd);
          }
        }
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

      /* ---------- ผู้ขาย (สมาชิกลงขายเอง) ---------- */
      if (path.startsWith("/member/seller") || path === "/member/report") {
        const S = await loadSettings();
        const sellerOn = () => { if (!u.seller || !u.seller.on) throw new HttpError(403, "กรุณาเปิดใช้งานบัญชีผู้ขายก่อน"); };
        const canPost = () => {
          sellerOn();
          if (u.seller.locked) throw new HttpError(403, "บัญชีผู้ขายถูกล็อก กรุณาชำระบิลค่าธรรมเนียมที่ค้าง หรือติดต่อผู้ดูแล");
        };

        if (m === "POST" && path === "/member/report") {
          const b = await readJson(req);
          const pid = clean(b.pid, 60);
          if (!/^[\w-]{8,60}$/.test(pid)) throw new HttpError(400, "ข้อมูลไม่ถูกต้อง");
          await D().setJSON(`rp/${pid}/${u.id}`, { reason: clean(b.reason, 300), at: now });
          return json({ ok: true });
        }

        if (m === "POST" && path === "/member/seller") {
          const b = await readJson(req);
          const pp = String(b.promptpayId || "").replace(/\D/g, "");
          const bankNo = String(b.bankNo || "").replace(/\D/g, "");
          const bankName = clean(b.bankName, 40);
          const accName = clean(b.accountName, 80);
          if (pp && ![10, 13, 15].includes(pp.length)) throw new HttpError(400, "เลขพร้อมเพย์ต้องเป็นเบอร์มือถือ 10 หลัก หรือเลขบัตร/เลขนิติบุคคล 13 หลัก");
          if (bankNo && (bankNo.length < 10 || bankNo.length > 15)) throw new HttpError(400, "เลขบัญชีธนาคารต้องมี 10-15 หลัก");
          if (bankNo && !bankName) throw new HttpError(400, "กรุณาระบุชื่อธนาคาร");
          if (!pp && !bankNo) throw new HttpError(400, "กรุณากรอกพร้อมเพย์ หรือเลขบัญชีธนาคาร อย่างน้อยหนึ่งช่องทาง");
          if (bankNo && !accName) throw new HttpError(400, "กรุณากรอกชื่อบัญชี (ต้องตรงกับเจ้าของบัญชีที่รับเงิน)");
          if (!(u.seller && u.seller.on) && b.accept !== true) throw new HttpError(400, "กรุณายอมรับเงื่อนไขการเป็นผู้ขาย");
          const prev = u.seller || {};
          const changed = !!prev.on && ((prev.pp || "") !== pp || (prev.bankNo || "") !== bankNo || (prev.accName || "") !== accName);
          u.seller = { ...prev, on: true, pp, bankName: bankNo ? bankName : "", bankNo, accName, termsAt: prev.termsAt || now };
          // เปลี่ยนบัญชีรับเงินหลังผ่านการยืนยัน ต้องยืนยันใหม่ (กันสลับเป็นบัญชีอื่นหลังได้ป้ายผ่าน)
          if (prev.on && changed && kycStatus(prev) === "approved") u.seller.kyc = { status: "none", files: {}, note: "เปลี่ยนบัญชีรับเงิน กรุณายืนยันตัวตนใหม่", fullName: (prev.kyc && prev.kyc.fullName) || "" };
          await D().setJSON("u/" + u.id, u);
          return json({ user: pubUser(u) });
        }

        if (m === "POST" && path === "/member/seller/kyc/file") {
          sellerOn();
          await throttleCheck(ip, "kycup", 12, HOUR); await throttleHit(ip, "kycup", HOUR);
          const kind = q.get("kind");
          if (!["id", "bank"].includes(kind)) throw new HttpError(400, "ชนิดไฟล์ไม่ถูกต้อง");
          const cur = kycStatus(u.seller);
          if (cur === "pending" || cur === "approved") throw new HttpError(409, cur === "pending" ? "กำลังรอตรวจสอบ ไม่ต้องส่งเพิ่ม" : "ยืนยันตัวตนแล้ว");
          const buf = await readBinary(req, LIMITS.slip, "รูป");
          if (!isJpeg(buf)) throw new HttpError(400, "รองรับเฉพาะไฟล์ JPEG");
          await SLIP().set(`kyc-${u.id}-${kind}`, toAB(buf));
          const k = { ...(u.seller.kyc || {}), status: "draft", files: { ...((u.seller.kyc && u.seller.kyc.files) || {}), [kind]: true } };
          u.seller = { ...u.seller, kyc: k };
          await D().setJSON("u/" + u.id, u);
          return json({ user: pubUser(u) });
        }

        if (m === "POST" && path === "/member/seller/kyc") {
          sellerOn();
          const b = await readJson(req);
          const cur = kycStatus(u.seller);
          if (cur === "pending" || cur === "approved") throw new HttpError(409, cur === "pending" ? "กำลังรอตรวจสอบ" : "ยืนยันตัวตนแล้ว");
          const fullName = clean(b.fullName, 100);
          if (fullName.length < 3) throw new HttpError(400, "กรุณากรอกชื่อ-นามสกุลจริง");
          const files = (u.seller.kyc && u.seller.kyc.files) || {};
          if (!files.id || !files.bank) throw new HttpError(400, "กรุณาแนบรูปบัตรประชาชนและหลักฐานบัญชีรับเงินให้ครบ");
          if (b.consent !== true) throw new HttpError(400, "กรุณากดยินยอมให้ตรวจสอบเอกสาร");
          u.seller = { ...u.seller, kyc: { status: "pending", files, fullName, note: "", submittedAt: now } };
          await D().setJSON("u/" + u.id, u);
          await audit("kyc_submit", u.email, ip, now);
          return json({ user: pubUser(u) });
        }

        if (m === "GET" && path === "/member/seller/overview") {
          sellerOn();
          await runBilling(now, u.id);
          const fresh = await D().get("u/" + u.id, { type: "json" });
          const [qd, own, so, inv, led] = await Promise.all([
            getQuota(u.id, now),
            loadSellerProducts().then((l) => l.filter((p) => p.ownerId === u.id)),
            D().list({ prefix: `so/${u.id}/` }),
            D().list({ prefix: `inv/${u.id}/` }),
            D().get(`sl/${u.id}/${monthKey(now)}`, { type: "json" }),
          ]);
          const ptrs = so.blobs.map((b) => b.key).sort((a, c) => c.split("/")[2].localeCompare(a.split("/")[2])).slice(0, 100);
          const ords = [];
          for (const k of ptrs) {
            const pt = await D().get(k, { type: "json" });
            const o = pt ? await D().get(`o/${pt.uid}/${k.split("/")[2]}`, { type: "json" }) : null;
            if (o) ords.push({ ...orderView(o), email: "" });
          }
          const invoices = (await getMany(D(), inv.blobs.map((b) => b.key))).filter(Boolean).sort((a, c) => c.month.localeCompare(a.month));
          return json({
            user: pubUser(fresh), quota: quotaView(fresh, S, qd, now), feePct: feePct(fresh, S, now),
            lockDays: num(S.lockDays, 15), posts: own.map((p) => ({ ...p, pkgFile: undefined })).sort((a, c) => c.created_at - a.created_at),
            orders: ords, invoices, month: { key: monthKey(now), sales: led ? led.sales : 0, count: led ? led.count : 0, fee: led ? led.fee : 0 },
          });
        }

        if (m === "POST" && path === "/member/seller/upload") {
          canPost();
          const buf = await readBinary(req, LIMITS.img, "รูป");
          if (!isJpeg(buf)) throw new HttpError(400, "รองรับเฉพาะไฟล์ JPEG");
          const key = crypto.randomUUID() + ".jpg";
          await IMG().set(key, toAB(buf));
          return json({ url: "/api/img/" + key });
        }

        if (m === "POST" && path === "/member/seller/product") {
          canPost();
          const c = sanitizeProduct(await readJson(req));
          const old = c.id ? await D().get("sp/" + c.id, { type: "json" }) : null;
          if (c.id && (!old || old.ownerId !== u.id)) throw new HttpError(404, "ไม่พบโพสนี้");
          if (c.priceNum > 0 && !sellerPayOk(u.seller)) throw new HttpError(400, "กรุณาตั้งค่าช่องทางรับเงิน (พร้อมเพย์หรือบัญชีธนาคาร) ก่อนตั้งราคา");
          let qd = null;
          if (!old) {
            qd = await getQuota(u.id, now);
            const lim = limitsOf(u, S, now).posts;
            if (lim !== null && qd.posts >= lim) throw new HttpError(429, `โพสครบโควตาเดือนนี้แล้ว (${qd.posts}/${lim}) อัปเกรดแพ็กเกจเพื่อโพสเพิ่ม`);
          }
          const id = old ? old.id : crypto.randomUUID();
          let pkg = { pkgFile: "", pkgName: "", pkgSize: 0 }, type = c.pkgType;
          if (type === "file") {
            if (old && old.pkgType === "file" && old.pkgFile) pkg = { pkgFile: old.pkgFile, pkgName: old.pkgName, pkgSize: old.pkgSize };
            else type = "none";
          }
          if (old && old.pkgType === "file" && old.pkgFile && pkg.pkgFile !== old.pkgFile) await PKG().delete(old.pkgFile).catch(() => {});
          if (old) await Promise.all(normProduct(old).images.filter((x) => !c.images.includes(x)).map((x) => IMG().delete(x.replace("/api/img/", "")).catch(() => {})));
          const rec = normProduct({ ...c, ...pkg, pkgType: type, id, ownerId: u.id, minLevel: 0, sort_order: 0, created_at: old ? old.created_at : now, updated_at: now });
          await D().setJSON("sp/" + id, rec);
          if (qd) { qd.posts += 1; await saveQuota(qd); }
          return json({ ok: true, id });
        }

        if (m === "POST" && path === "/member/seller/product/delete") {
          sellerOn();
          const { id } = await readJson(req);
          const old = await D().get("sp/" + clean(id, 60), { type: "json" });
          if (!old || old.ownerId !== u.id) throw new HttpError(404, "ไม่พบโพสนี้");
          await D().delete("sp/" + old.id);
          await Promise.all([
            ...normProduct(old).images.map((x) => IMG().delete(x.replace("/api/img/", "")).catch(() => {})),
            old.pkgFile ? PKG().delete(old.pkgFile).catch(() => {}) : null,
          ]);
          return json({ ok: true });
        }

        if (m === "POST" && path === "/member/seller/package") {
          canPost();
          const pid = clean(q.get("pid"), 60);
          const old = await D().get("sp/" + pid, { type: "json" });
          if (!old || old.ownerId !== u.id) throw new HttpError(404, "ไม่พบโพสนี้ กรุณาบันทึกโพสก่อนอัปโหลดไฟล์");
          const buf = await readBinary(req, LIMITS.pkg, "ไฟล์แพ็กเกจ");
          const name = clean(q.get("name"), 120).replace(/[\\/:*?"<>|\r\n]/g, "_") || "package.zip";
          const key = `${pid}/${rid()}`;
          await PKG().set(key, toAB(buf));
          if (old.pkgType === "file" && old.pkgFile) await PKG().delete(old.pkgFile).catch(() => {});
          await D().setJSON("sp/" + pid, normProduct({ ...old, pkgType: "file", pkgFile: key, pkgName: name, pkgSize: buf.length, pkgLink: "", updated_at: now }));
          return json({ ok: true, pkgName: name, pkgSize: buf.length });
        }

        if (m === "GET" && path === "/member/seller/slip") {
          sellerOn();
          const uid = clean(q.get("uid"), 60), oid = clean(q.get("oid"), 40);
          const order = await D().get(`o/${uid}/${oid}`, { type: "json" });
          if (!order || order.sellerId !== u.id || !order.slip) throw new HttpError(404, "ไม่พบสลิป");
          const ab = await SLIP().get(order.slip, { type: "arrayBuffer" });
          if (!ab) throw new HttpError(404, "ไม่พบสลิป");
          return new Response(ab, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" } });
        }

        if (m === "POST" && path === "/member/seller/order/decide") {
          sellerOn();
          const b = await readJson(req);
          const key = `o/${clean(b.uid, 60)}/${clean(b.oid, 40)}`;
          const order = await D().get(key, { type: "json" });
          if (!order || order.sellerId !== u.id) throw new HttpError(404, "ไม่พบออเดอร์");
          if (order.status !== "pending") throw new HttpError(409, "ออเดอร์นี้ถูกดำเนินการไปแล้ว");
          order.note = clean(b.note, 200);
          if (b.action === "approve") {
            if (!order.slip) throw new HttpError(400, "ผู้ซื้อยังไม่ได้แนบสลิป");
            await finalizeApprove(order, now, S);
          } else if (b.action === "reject") {
            order.status = "rejected"; order.decidedAt = now;
            await D().setJSON(key, order);
          } else throw new HttpError(400, "คำสั่งไม่ถูกต้อง");
          return json({ ok: true, order: orderView(order) });
        }
      }

      /* สิทธิ์ตาม PDPA: ดาวน์โหลดข้อมูลของตัวเอง / ลบบัญชี */
      if (m === "GET" && path === "/member/export") {
        const [orders, posts, invs] = await Promise.all([ordersOf(u.id), loadSellerProducts(), D().list({ prefix: `inv/${u.id}/` })]);
        const invoices = (await getMany(D(), invs.blobs.map((b) => b.key))).filter(Boolean);
        const { salt, hash, ...safe } = u;
        return json({ exportedAt: new Date(now).toISOString(), account: safe, orders: orders.map(orderView), sellerPosts: posts.filter((x) => x.ownerId === u.id), feeInvoices: invoices });
      }
      if (m === "POST" && path === "/member/delete/code") {
        if (u.email.endsWith(".invalid")) return json({ ok: true, to: "" });
        await throttleCheck(ip, "delcode", 6, HOUR); await throttleHit(ip, "delcode", HOUR);
        await otpIssue(u, "del", now);
        return json({ ok: true, to: u.email.replace(/^(.).*(@.*)$/, "$1***$2") });
      }
      if (m === "POST" && path === "/member/delete") {
        const b = await readJson(req);
        if (String(b.confirm || "").trim() !== "ลบบัญชี") throw new HttpError(400, 'กรุณาพิมพ์คำว่า "ลบบัญชี" เพื่อยืนยัน');
        await throttleCheck(ip, "delacc", 10, HOUR);
        if (!u.email.endsWith(".invalid")) { try { await otpCheck(u, "del", b.code, now); } catch (e) { await throttleHit(ip, "delacc", HOUR); throw e; } }
        const invs = await D().list({ prefix: `inv/${u.id}/` });
        if ((await getMany(D(), invs.blobs.map((x) => x.key))).some((v) => v && v.status === "open")) throw new HttpError(400, "ยังมีบิลค่าธรรมเนียมผู้ขายค้างชำระ กรุณาชำระก่อนลบบัญชี");
        for (const sp of (await loadSellerProducts()).filter((x) => x.ownerId === u.id)) await D().delete("sp/" + sp.id).catch(() => {});
        await D().delete(emailKey(u.email)).catch(() => {});
        if (u.lineSub) await D().delete("ls/" + u.lineSub).catch(() => {});
        await D().delete(`otp/${u.id}`).catch(() => {});
        await D().delete("u/" + u.id);
        return json({ ok: true });
      }

      if (m === "POST" && path === "/member/password/code") {
        if (u.email.endsWith(".invalid")) throw new HttpError(400, "บัญชีนี้ไม่มีอีเมล จึงส่งรหัสยืนยันไม่ได้");
        await throttleCheck(ip, "pwcode", 6, HOUR); await throttleHit(ip, "pwcode", HOUR);
        await otpIssue(u, "chg", now);
        return json({ ok: true, to: u.email.replace(/^(.).*(@.*)$/, "$1***$2") });
      }
      if (m === "POST" && path === "/member/password") {
        const b = await readJson(req);
        const next = String(b.newPassword || "");
        if (next.length < 8) throw new HttpError(400, "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร");
        await throttleCheck(ip, "pwchg", 10, HOUR);
        try { await otpCheck(u, "chg", b.code, now); } catch (e) { await throttleHit(ip, "pwchg", HOUR); throw e; }
        u.salt = newSalt(); u.hash = scrypt(next, u.salt);
        await D().setJSON("u/" + u.id, u);
        return json({ ok: true });
      }
    }

    /* ---------- แอดมิน (หลังร้าน) ---------- */
    if (path.startsWith("/admin/")) {
      const email = await requireAdmin(req);
      const audited = (action, detail) => audit(action, detail, ip, now);
      if (m !== "GET" && !/^\/admin\/(2fa|logout-all|password)/.test(path)) {
        let det = path;
        if ((req.headers.get("content-type") || "").includes("json")) {
          try {
            const bb = await req.clone().json();
            det += " " + ["action", "id", "uid", "oid", "planId", "productId"].map((k) => (bb[k] ? k + "=" + String(bb[k]).slice(0, 40) : "")).filter(Boolean).join(" ");
          } catch { /* ไม่ใช่ JSON */ }
        }
        await audited("admin", det);
      }

      /* --- ความปลอดภัยของแอดมิน --- */
      if (m === "GET" && path === "/admin/security") {
        const sec = await getSec();
        const { blobs } = await D().list({ prefix: "audit/" });
        const keys = blobs.map((x) => x.key).sort().reverse().slice(0, 60);
        const log = (await getMany(D(), keys)).filter(Boolean);
        return json({ twoFa: !!(sec.totp && sec.totp.secret), twoFaBypass: process.env.ADMIN_DISABLE_2FA === "1", locked: sec.lockUntil > now, log });
      }

      if (m === "POST" && path === "/admin/2fa/setup") {
        const sec = await getSec();
        if (sec.totp && sec.totp.secret) throw new HttpError(409, "เปิดใช้ 2FA อยู่แล้ว ต้องปิดก่อนจึงจะตั้งค่าใหม่ได้");
        sec.pending = b32enc(crypto.randomBytes(20));
        await putSec(sec);
        const name = String((await loadSettings()).siteName || "getwebpak").replace(/[^\w .-]/g, "");
        return json({ secret: sec.pending, uri: `otpauth://totp/${encodeURIComponent(name)}:${encodeURIComponent(email)}?secret=${sec.pending}&issuer=${encodeURIComponent(name)}&digits=6&period=30` });
      }

      if (m === "POST" && path === "/admin/2fa/enable") {
        const b = await readJson(req);
        const sec = await getSec();
        if (!sec.pending) throw new HttpError(400, "กรุณากดเริ่มตั้งค่า 2FA ก่อน");
        const step = totpCheck(sec.pending, b.code, now);
        if (!step) throw new HttpError(400, "รหัส 6 หลักไม่ถูกต้อง ตรวจว่าเวลาในมือถือตรง แล้วลองใหม่");
        sec.totp = { secret: sec.pending, at: now }; sec.pending = ""; sec.lastStep = step;
        sec.epoch = (sec.epoch || 0) + 1;
        await putSec(sec); await audited("2fa_on", "เปิดใช้ 2FA");
        return json({ ok: true, token: sign({ r: "a", email, ep: sec.epoch, exp: now + ADMIN_TTL }) });
      }

      if (m === "POST" && path === "/admin/2fa/disable") {
        const b = await readJson(req);
        const sec = await getSec();
        if (!(await verifyAdminPassword(String(b.password || "")))) throw new HttpError(400, "รหัสผ่านไม่ถูกต้อง");
        const step = sec.totp ? totpCheck(sec.totp.secret, b.code, now) : 0;
        if (!step || step <= (sec.lastStep || 0)) throw new HttpError(400, "รหัส 6 หลักไม่ถูกต้อง");
        sec.totp = null; sec.pending = ""; sec.epoch = (sec.epoch || 0) + 1;
        await putSec(sec); await audited("2fa_off", "ปิด 2FA");
        return json({ ok: true, token: sign({ r: "a", email, ep: sec.epoch, exp: now + ADMIN_TTL }) });
      }

      if (m === "POST" && path === "/admin/logout-all") {
        const sec = await getSec();
        sec.epoch = (sec.epoch || 0) + 1;
        await putSec(sec); await audited("logout_all", "ออกจากระบบทุกอุปกรณ์");
        return json({ ok: true, token: sign({ r: "a", email, ep: sec.epoch, exp: now + ADMIN_TTL }) });
      }

      if (m === "GET" && path === "/admin/data") {
        const [settings, plans, products] = await Promise.all([loadSettings(), loadPlans(), loadProducts()]);
        return json({ email, settings, plans, products });
      }

      if (m === "GET" && path === "/admin/dashboard") {
        await runBilling(now).catch(() => {});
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
          openInvoices: (await getMany(D(), (await D().list({ prefix: "inv/" })).blobs.map((b) => b.key))).filter((v) => v && v.status === "open").length,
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
          await finalizeApprove(order, now, await loadSettings());
        } else if (b.action === "reject") {
          order.status = "rejected"; order.decidedAt = now;
          await D().setJSON(key, order);
        } else {
          throw new HttpError(400, "คำสั่งไม่ถูกต้อง");
        }
        return json({ ok: true, order: orderView(order) });
      }

      if (m === "GET" && path === "/admin/kyc") {
        const { blobs } = await D().list({ prefix: "u/" });
        const rows = (await getMany(D(), blobs.map((x) => x.key).slice(0, 800))).filter((x) => x && x.seller && kycStatus(x.seller) === "pending");
        rows.sort((a, b) => ((a.seller.kyc && a.seller.kyc.submittedAt) || 0) - ((b.seller.kyc && b.seller.kyc.submittedAt) || 0));
        return json({ items: rows.map((x) => ({ id: x.id, name: x.name, email: x.email, fullName: x.seller.kyc.fullName, accName: x.seller.accName || "", pp: x.seller.pp || "", bankName: x.seller.bankName || "", bankNo: x.seller.bankNo || "", submittedAt: x.seller.kyc.submittedAt || 0 })) });
      }

      if (m === "GET" && path === "/admin/kyc/file") {
        const uid = clean(q.get("uid"), 60), kind = q.get("kind");
        if (!["id", "bank"].includes(kind)) throw new HttpError(400, "ชนิดไฟล์ไม่ถูกต้อง");
        const ab = await SLIP().get(`kyc-${uid}-${kind}`, { type: "arrayBuffer" });
        if (!ab) throw new HttpError(404, "ไม่พบไฟล์");
        await audit("kyc_view", uid + ":" + kind, ip, now);
        return new Response(ab, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" } });
      }

      if (m === "POST" && path === "/admin/kyc/decide") {
        const b = await readJson(req);
        const t = await D().get("u/" + clean(b.uid, 60), { type: "json" });
        if (!t || !t.seller || kycStatus(t.seller) !== "pending") throw new HttpError(404, "ไม่พบคำขอยืนยันตัวตนที่รอตรวจ");
        const ok = b.approve === true;
        const note = clean(b.note, 200);
        if (!ok && !note) throw new HttpError(400, "กรุณาระบุเหตุผลที่ไม่อนุมัติ เพื่อให้ผู้ขายแก้ไขได้");
        t.seller = { ...t.seller, kyc: { status: ok ? "approved" : "rejected", files: {}, fullName: t.seller.kyc.fullName, note: ok ? "" : note, decidedAt: now } };
        await D().setJSON("u/" + t.id, t);
        // ลบรูปเอกสารทันทีหลังตัดสินใจ (เก็บเฉพาะชื่อและผลการตรวจ) ตามหลักลดข้อมูลส่วนบุคคลให้น้อยที่สุด
        await Promise.all(["id", "bank"].map((kd) => SLIP().delete(`kyc-${t.id}-${kd}`).catch(() => {})));
        await audit(ok ? "kyc_approve" : "kyc_reject", t.email, ip, now);
        return json({ ok: true });
      }

      if (m === "GET" && path === "/admin/backup") {
        const entries = await dumpAll(D(), ["rl/", "otp/"]);
        await audit("backup", "ดาวน์โหลดสำรอง " + entries.length + " รายการ", ip, now);
        return new Response(JSON.stringify({ app: "getwebpak", v: 1, at: now, count: entries.length, entries }), {
          headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="getwebpak-backup-${new Date(now + 7 * HOUR).toISOString().slice(0, 10)}.json"`, "Cache-Control": "no-store" },
        });
      }

      if (m === "POST" && path === "/admin/restore") {
        const text = await req.text();
        if (text.length > 12 * 1024 * 1024) throw new HttpError(413, "ไฟล์สำรองใหญ่เกินไป");
        let b; try { b = JSON.parse(text); } catch { throw new HttpError(400, "ไฟล์สำรองไม่ถูกต้อง"); }
        if (!b || b.app !== "getwebpak" || !Array.isArray(b.entries)) throw new HttpError(400, "ไม่ใช่ไฟล์สำรองของระบบนี้");
        if (b.confirm !== "RESTORE") throw new HttpError(400, "ต้องพิมพ์ RESTORE เพื่อยืนยัน");
        const ok = b.entries.filter((e) => Array.isArray(e) && typeof e[0] === "string" && e[0].length < 200 && !e[0].startsWith("rl/") && !e[0].startsWith("otp/"));
        await setMany(D(), ok);
        await audit("restore", "กู้คืน " + ok.length + " รายการ", ip, now);
        return json({ ok: true, restored: ok.length });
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
          case "lockSeller": u.seller = { ...(u.seller || { on: false }), locked: true, lockReason: "admin", lockedAt: now }; break;
          case "unlockSeller": if (u.seller) { u.seller.locked = false; u.seller.lockReason = ""; } break;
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

      if (m === "GET" && path === "/admin/invoices") {
        const { blobs } = await D().list({ prefix: "inv/" });
        const rows = (await getMany(D(), blobs.map((b) => b.key))).filter(Boolean).sort((a, b) => b.month.localeCompare(a.month));
        const names = new Map();
        (await getMany(D(), [...new Set(rows.map((r) => r.uid))].map((id) => "u/" + id))).forEach((x) => { if (x) names.set(x.id, x); });
        return json({ invoices: rows.map((r) => ({ ...r, name: (names.get(r.uid) || {}).name || "", email: (names.get(r.uid) || {}).email || "", locked: !!((names.get(r.uid) || {}).seller || {}).locked })) });
      }

      if (m === "POST" && path === "/admin/billing/run") {
        return json({ ok: true, ...(await runBilling(now)) });
      }

      if (m === "GET" && path === "/admin/sellerposts") {
        const posts = await loadSellerProducts();
        const rp = await D().list({ prefix: "rp/" });
        const counts = {};
        rp.blobs.forEach((b) => { const pid = b.key.split("/")[1]; counts[pid] = (counts[pid] || 0) + 1; });
        const names = new Map();
        (await getMany(D(), [...new Set(posts.map((p) => p.ownerId))].map((id) => "u/" + id))).forEach((x) => { if (x) names.set(x.id, x); });
        return json({ posts: posts.sort((a, b) => b.created_at - a.created_at).map((p) => ({ id: p.id, title: p.title, status: p.status, priceNum: p.priceNum, created_at: p.created_at, ownerId: p.ownerId, ownerName: (names.get(p.ownerId) || {}).name || "", ownerEmail: (names.get(p.ownerId) || {}).email || "", reports: counts[p.id] || 0 })) });
      }

      if (m === "POST" && path === "/admin/sellerpost") {
        const b = await readJson(req);
        const id = clean(b.id, 60);
        const p = await D().get("sp/" + id, { type: "json" });
        if (!p) throw new HttpError(404, "ไม่พบโพส");
        if (b.action === "delete") {
          await D().delete("sp/" + id);
          await Promise.all([...normProduct(p).images.map((x) => IMG().delete(x.replace("/api/img/", "")).catch(() => {})), p.pkgFile ? PKG().delete(p.pkgFile).catch(() => {}) : null]);
        } else if (b.action === "hide" || b.action === "show") {
          p.status = b.action === "show" ? "published" : "draft";
          await D().setJSON("sp/" + id, p);
        } else throw new HttpError(400, "คำสั่งไม่ถูกต้อง");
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
        const clamp = (k, lo, hi, d, step) => { const n = Number(b[k]); out[k] = String(Number.isFinite(n) && String(b[k]).trim() !== "" ? Math.min(hi, Math.max(lo, Math.round(n / step) * step)) : d); };
        clamp("feeFree", 0, 30, 10, 0.5); clamp("feeL1", 0, 30, 8, 0.5); clamp("feeL2", 0, 30, 5, 0.5);
        clamp("freePosts", 0, 999, 2, 1); clamp("freeBuys", 0, 999, 2, 1); clamp("lockDays", 7, 60, 15, 1);
        out.promptpayId = String(out.promptpayId).replace(/[^\d]/g, "");
        out.seasonMode = ["on", "off"].includes(b.seasonMode) ? b.seasonMode : "auto";
        out.sellerVerify = b.sellerVerify === "off" ? "off" : "on";
        out.popupOn = b.popupOn === "off" ? "off" : "on";
        out.popupFreq = ["session", "day", "always"].includes(b.popupFreq) ? b.popupFreq : "session";
        out.popupImg = IMG_URL.test(String(b.popupImg || "")) ? String(b.popupImg) : "";
        out.popupTag = clean(b.popupTag, 40);
        const lk = clean(b.popupLink, 500);
        if (lk && !/^(#[\w-]*|\/[^\s]*|https?:\/\/\S+)$/.test(lk)) throw new HttpError(400, "ลิงก์ปุ่มป๊อปอัพต้องขึ้นต้นด้วย #, / หรือ https://");
        out.popupLink = lk || "#works";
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
        const sec = await getSec();
        sec.epoch = (sec.epoch || 0) + 1;
        await putSec(sec); await audited("password", "เปลี่ยนรหัสผ่านแอดมิน (ออกจากระบบทุกอุปกรณ์)");
        return json({ ok: true, token: sign({ r: "a", email, ep: sec.epoch, exp: now + ADMIN_TTL }) });
      }
    }

    throw new HttpError(404, "ไม่พบเส้นทางนี้");
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "เกิดข้อผิดพลาดภายในระบบ" }, 500);
  }
};

export { runBilling };

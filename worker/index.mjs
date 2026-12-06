/* จุดเริ่มของ Cloudflare Worker: /api/* ไปที่ api.mjs, ไฟล์หน้าเว็บให้ระบบ assets จัดการเอง, cron ออกบิลทุกวัน */
import handler, { runBilling } from "./api.mjs";

const SEC = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
};

export default {
  async fetch(req, env, ctx) {
    const res = await handler(req, { ip: req.headers.get("cf-connecting-ip") || "" });
    const h = new Headers(res.headers);
    for (const [k, v] of Object.entries(SEC)) if (!h.has(k)) h.set(k, v);
    if (new URL(req.url).pathname.startsWith("/api/admin/")) h.set("Cache-Control", "no-store");
    return new Response(res.body, { status: res.status, headers: h });
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runBilling().then((r) => console.log("billing", JSON.stringify(r))));
  },
};

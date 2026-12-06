/* Cloudflare Workers ต่อ SMTP ตรงๆ ไม่ได้ ให้ส่งอีเมลผ่าน MAIL_WEBHOOK_URL (Google Apps Script) แทน */
export default {
  createTransport() {
    return { sendMail() { throw new Error("SMTP ใช้บน Cloudflare ไม่ได้ ให้ตั้ง MAIL_WEBHOOK_URL และ MAIL_WEBHOOK_SECRET"); } };
  },
};

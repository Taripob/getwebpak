/* สร้าง PromptPay QR (EMVCo) พร้อมยอดเงิน — ใช้ร่วมกับ qrcode.js */
window.PromptPay = (() => {
  'use strict';
  const crc16 = (str) => {
    let c = 0xFFFF;
    for (let i = 0; i < str.length; i++) {
      c ^= str.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) c = (c & 0x8000) ? (((c << 1) ^ 0x1021) & 0xFFFF) : ((c << 1) & 0xFFFF);
    }
    return c.toString(16).toUpperCase().padStart(4, '0');
  };
  const f = (id, v) => id + String(v.length).padStart(2, '0') + v;

  function payload(target, amount) {
    let t = String(target || '').replace(/\D/g, '');
    if (!t) throw new Error('ไม่มีเลขพร้อมเพย์');
    let tag;
    if (t.length >= 15) tag = '03';
    else if (t.length >= 13) tag = '02';
    else { tag = '01'; t = ('0000000000000' + t.replace(/^0/, '66')).slice(-13); }
    const amt = Number(amount) > 0 ? Number(amount).toFixed(2) : '';
    const data =
      f('00', '01') +
      f('01', amt ? '12' : '11') +
      f('29', f('00', 'A000000677010111') + f(tag, t)) +
      f('58', 'TH') +
      f('53', '764') +
      (amt ? f('54', amt) : '') +
      '6304';
    return data + crc16(data);
  }

  function svg(text) {
    const qr = window.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }

  const pretty = (id) => {
    const d = String(id || '').replace(/\D/g, '');
    return d.length === 10 ? d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6) : d;
  };

  return { payload, svg, crc16, pretty };
})();

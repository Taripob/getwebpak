(() => {
  'use strict';
  const { $, esc, money, fmtDate, fmtDT, fmtSize, api, toast } = U;
  const app = $('#app');
  let settings = {};
  let me = null;

  const STATUS = {
    pending: ['tag-warn', 'รอตรวจสอบ'],
    approved: ['tag-ok', 'อนุมัติแล้ว'],
    rejected: ['tag-bad', 'ไม่อนุมัติ'],
    cancelled: ['tag-mute', 'ยกเลิก'],
  };

  function planInfo(u) {
    if (!u.level) return { name: 'ยังไม่ได้สมัครสมาชิก', sub: 'สมัครแพ็กเกจเพื่อโหลดระบบที่เปิดให้สมาชิกได้ฟรี', vip: false };
    const name = u.level === 2 ? 'VIP' : 'สมาชิก';
    const sub = u.expiresAt ? 'ใช้ได้ถึง ' + fmtDate(u.expiresAt) : 'ใช้ได้ตลอดชีพ';
    return { name, sub, vip: u.level === 2 };
  }

  function loginView() {
    $('#logout').hidden = true;
    app.innerHTML = `<div class="panel center" style="max-width:480px;margin:40px auto">
      <h1>บัญชีของฉัน</h1>
      <p class="muted" style="margin:10px 0 22px">เข้าสู่ระบบเพื่อดูแพ็กเกจ ออเดอร์ และดาวน์โหลดระบบที่ซื้อไว้</p>
      <div class="stack"><button class="btn btn-primary btn-block" type="button" data-auth="login">เข้าสู่ระบบ</button>
      <button class="btn btn-ghost btn-block" type="button" data-auth="reg">สร้างบัญชีใหม่</button></div></div>`;
  }

  function dlRow(d) {
    const meta = [d.category, d.version ? 'เวอร์ชัน ' + d.version : '', d.pkgType === 'file' ? d.pkgName + ' (' + fmtSize(d.pkgSize) + ')' : 'ลิงก์ดาวน์โหลด'].filter(Boolean).join(' • ');
    return `<div class="li"><div class="grow"><div class="t">${esc(d.title)} <span class="tag ${d.via === 'owned' ? 'tag-ok' : ''}">${d.via === 'owned' ? 'ซื้อแล้ว' : 'สิทธิ์สมาชิก'}</span></div><div class="s wb">${esc(meta)}</div></div>
      <div class="acts"><button class="btn btn-primary btn-sm" type="button" data-dl="${esc(d.id)}">ดาวน์โหลด</button></div></div>`;
  }

  function orderRow(o) {
    const [cls, txt] = STATUS[o.status] || ['', o.status];
    const acts = [];
    if (o.status === 'pending') {
      acts.push(`<button class="btn btn-soft btn-sm" type="button" data-pay="${esc(o.id)}">${o.hasSlip ? 'ส่งสลิปใหม่' : 'ชำระเงิน / แนบสลิป'}</button>`);
      acts.push(`<button class="btn btn-danger btn-sm" type="button" data-cancel="${esc(o.id)}">ยกเลิก</button>`);
    }
    return `<div class="li"><div class="grow"><div class="t">${esc(o.title)}</div>
      <div class="s">฿${money(o.amount)} • ${esc(fmtDT(o.createdAt))} • อ้างอิง ${esc(o.code)}${o.note ? ' • ' + esc(o.note) : ''}</div></div>
      <span class="tag ${cls}">${txt}${o.status === 'pending' && o.hasSlip ? ' (ส่งสลิปแล้ว)' : ''}</span>
      ${acts.length ? `<div class="acts">${acts.join('')}</div>` : ''}</div>`;
  }

  function view() {
    const u = me.user, pi = planInfo(u);
    $('#logout').hidden = false;
    U.watermark(u.email);
    app.innerHTML = `
      <h1>สวัสดี ${esc(u.name)}</h1>
      <p class="muted wb">${esc(u.email)}</p>
      <div class="me-top">
        <div class="panel status ${pi.vip ? 'vip' : ''}"><span class="muted">สถานะ</span><div class="lv">${esc(pi.name)}</div><span class="muted">${esc(pi.sub)}</span></div>
        <div class="panel stack"><div><b>ต้องการแพ็กเกจเพิ่ม?</b><p class="muted sm">ต่ออายุหรืออัปเกรดเป็น VIP ได้ทุกเมื่อ</p></div>
          <a class="btn btn-primary" href="/#plans">ดูแพ็กเกจสมาชิก</a></div>
      </div>
      <section class="panel" id="dl"><h2>ดาวน์โหลดของฉัน</h2>
        ${me.downloads.length ? `<div class="list">${me.downloads.map(dlRow).join('')}</div>` : '<div class="empty">ยังไม่มีรายการให้ดาวน์โหลด สมัครสมาชิกหรือซื้อระบบจากหน้าผลงานได้เลย</div>'}
        <details style="margin-top:16px"><summary class="sm" style="cursor:pointer;font-weight:600">วิธีนำไปใช้กับโดเมน .com ของคุณ</summary>
          <ol class="sm muted" style="margin:10px 0 0 20px;display:grid;gap:4px">
            <li>แตกไฟล์ .zip ที่ดาวน์โหลดมา อ่านไฟล์ README ในแพ็กเกจ</li>
            <li>สมัครหรือเข้า Netlify แล้วลากโฟลเดอร์ที่แตกไฟล์ไปวางที่ Netlify Drop</li>
            <li>ที่ Domain management เลือก Add a domain แล้วใส่โดเมน .com ของคุณ</li>
            <li>ไปที่ผู้ให้บริการโดเมน ตั้งค่า DNS ตามที่ Netlify แจ้ง รอสูงสุด 48 ชั่วโมง</li>
          </ol><p class="hint" style="margin-top:8px">ติดปัญหาตรงไหน แอดไลน์ <b>${esc(U.lineId(settings))}</b> ได้เลย</p></details>
      </section>
      <section class="panel"><h2>ออเดอร์ของฉัน</h2>
        ${me.orders.length ? `<div class="list">${me.orders.map(orderRow).join('')}</div>` : '<div class="empty">ยังไม่มีออเดอร์</div>'}
      </section>
      <section class="panel"><h2>เปลี่ยนรหัสผ่าน</h2>
        <form id="pwF" class="stack" style="max-width:380px">
          <label class="field">รหัสผ่านเดิม<input type="password" name="oldPassword" autocomplete="current-password" required></label>
          <label class="field">รหัสผ่านใหม่ (อย่างน้อย 8 ตัว)<input type="password" name="newPassword" autocomplete="new-password" minlength="8" required></label>
          <p class="err" role="alert"></p>
          <button class="btn btn-ghost" type="submit">บันทึกรหัสผ่านใหม่</button>
        </form></section>`;
  }

  async function load() {
    me = await Shop.getMe(true);
    if (!me) { loginView(); return; }
    view();
  }

  async function download(pid, btn) {
    btn.disabled = true;
    const old = btn.textContent;
    btn.textContent = 'กำลังเตรียมไฟล์…';
    try {
      const res = await api('/member/download?pid=' + encodeURIComponent(pid), { auth: 'member', raw: true });
      const ct = res.headers.get('Content-Type') || '';
      if (ct.includes('application/json')) {
        const d = await res.json();
        window.open(d.link, '_blank', 'noopener');
      } else {
        const cd = res.headers.get('Content-Disposition') || '';
        let name = 'package.zip';
        const m1 = /filename\*=UTF-8''([^;]+)/i.exec(cd), m2 = /filename="?([^";]+)"?/i.exec(cd);
        try { if (m1) name = decodeURIComponent(m1[1]); else if (m2) name = m2[1]; } catch (e) { /* ใช้ชื่อเริ่มต้น */ }
        const url = URL.createObjectURL(await res.blob());
        const a = document.createElement('a');
        a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
    } catch (e) { toast(e.message, true); }
    btn.disabled = false; btn.textContent = old;
  }

  document.addEventListener('click', async (e) => {
    const dl = e.target.closest('[data-dl]');
    if (dl) { download(dl.dataset.dl, dl); return; }
    const pay = e.target.closest('[data-pay]');
    if (pay) { const o = me.orders.find((x) => x.id === pay.dataset.pay); if (o) Shop.pay(o); return; }
    const c = e.target.closest('[data-cancel]');
    if (c) {
      if (!confirm('ยกเลิกออเดอร์นี้ใช่ไหม?')) return;
      try { await api('/member/order/cancel', { method: 'POST', auth: 'member', json: { oid: c.dataset.cancel } }); toast('ยกเลิกออเดอร์แล้ว'); load(); }
      catch (ex) { toast(ex.message, true); }
      return;
    }
    if (e.target.closest('#logout')) { Shop.logout(); }
  });

  document.addEventListener('submit', async (e) => {
    if (e.target.id !== 'pwF') return;
    e.preventDefault();
    const f = e.target, err = f.querySelector('.err');
    err.textContent = '';
    try {
      await api('/member/password', { method: 'POST', auth: 'member', json: Object.fromEntries(new FormData(f).entries()) });
      f.reset(); toast('เปลี่ยนรหัสผ่านแล้ว');
    } catch (ex) { err.textContent = ex.message; }
  });

  document.addEventListener('shop:change', load);

  (async () => {
    try {
      const d = await U.pub();
      settings = d.settings;
      $('#brandName').textContent = settings.siteName;
      Shield.set(settings.shield !== 'off');
    } catch (e) { /* ใช้ค่าเริ่มต้น */ }
    if (location.hash === '#dl') setTimeout(() => { const s = $('#dl'); if (s) s.scrollIntoView(); }, 300);
    load();
  })();
})();

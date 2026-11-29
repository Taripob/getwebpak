/* ระบบสมัคร/เข้าสู่ระบบ + ชำระเงิน (PromptPay) ใช้ร่วมกันทุกหน้า */
(() => {
  'use strict';
  const { $, esc, money, fmtDT, api, toast, openM, closeM, resizeImage } = U;
  let cache = null;
  let authCb = null;

  const emit = () => document.dispatchEvent(new CustomEvent('shop:change'));

  async function getMe(force) {
    if (!U.token('member')) { cache = null; return null; }
    if (cache && !force) return cache;
    try { cache = await api('/member/me', { auth: 'member' }); }
    catch (e) { cache = null; }
    return cache;
  }

  /* ---------- เข้าสู่ระบบ / สร้างบัญชี ---------- */
  function authModal() {
    let m = $('#authM');
    if (m) return m;
    m = document.createElement('div');
    m.className = 'modal';
    m.id = 'authM';
    m.hidden = true;
    m.innerHTML = `
      <div class="sheet sm" role="dialog" aria-modal="true" aria-label="เข้าสู่ระบบ">
        <button class="x" data-close type="button" aria-label="ปิด">✕</button>
        <div class="seg">
          <button type="button" data-m="login" class="on">เข้าสู่ระบบ</button>
          <button type="button" data-m="reg">สร้างบัญชีใหม่</button>
        </div>
        <form id="loginF" class="stack">
          <label class="field">อีเมล<input type="email" name="email" autocomplete="username" required></label>
          <label class="field">รหัสผ่าน<input type="password" name="password" autocomplete="current-password" required></label>
          <p class="err" role="alert"></p>
          <button class="btn btn-primary btn-block" type="submit">เข้าสู่ระบบ</button>
          <p class="hint center">ลืมรหัสผ่าน? ติดต่อผู้ดูแลทาง LINE เพื่อรีเซ็ตให้</p>
        </form>
        <form id="regF" class="stack" hidden>
          <label class="field">ชื่อ-นามสกุล<input name="name" autocomplete="name" maxlength="80" required></label>
          <label class="field">อีเมล<input type="email" name="email" autocomplete="username" required></label>
          <label class="field">รหัสผ่าน (อย่างน้อย 8 ตัว)<input type="password" name="password" autocomplete="new-password" minlength="8" required></label>
          <div class="two">
            <label class="field">เบอร์โทร (ไม่บังคับ)<input name="phone" inputmode="tel" maxlength="20" autocomplete="tel"></label>
            <label class="field">LINE ID (ไม่บังคับ)<input name="line" maxlength="40"></label>
          </div>
          <p class="err" role="alert"></p>
          <button class="btn btn-primary btn-block" type="submit">สร้างบัญชี</button>
          <p class="hint center">สร้างบัญชีฟรี จ่ายเงินเมื่อเลือกซื้อหรือสมัครแพ็กเกจเท่านั้น</p>
        </form>
      </div>`;
    document.body.appendChild(m);

    const settle = (v) => { if (authCb) { const cb = authCb; authCb = null; cb(v); } };
    m.addEventListener('click', () => setTimeout(() => { if (m.hidden) settle(false); }, 0));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setTimeout(() => { if (m.hidden) settle(false); }, 0); });

    m.querySelector('.seg').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-m]');
      if (b) setMode(b.dataset.m);
    });
    const submit = (form, path) => form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = form.querySelector('.err');
      const btn = form.querySelector('button[type=submit]');
      err.textContent = '';
      btn.disabled = true;
      try {
        const body = Object.fromEntries(new FormData(form).entries());
        const r = await api(path, { method: 'POST', json: body });
        U.setToken('member', r.token);
        form.reset();
        cache = null;
        closeM(m);
        emit();
        settle(true);
        toast('ยินดีต้อนรับ ' + r.user.name);
      } catch (ex) { err.textContent = ex.message; }
      btn.disabled = false;
    });
    submit(m.querySelector('#loginF'), '/member/login');
    submit(m.querySelector('#regF'), '/member/register');
    return m;
  }

  function setMode(mode) {
    const m = authModal();
    m.querySelectorAll('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.m === mode));
    m.querySelector('#loginF').hidden = mode !== 'login';
    m.querySelector('#regF').hidden = mode !== 'reg';
  }

  function openAuth(mode) {
    const m = authModal();
    setMode(mode || 'login');
    openM(m);
    setTimeout(() => { const i = m.querySelector('form:not([hidden]) input'); if (i) i.focus(); }, 60);
  }

  async function ensureLogin() {
    if (await getMe()) return true;
    return new Promise((res) => { authCb = res; openAuth('login'); });
  }

  function logout() {
    U.setToken('member', null);
    cache = null;
    emit();
  }

  /* ---------- ชำระเงิน ---------- */
  function payModal() {
    let m = $('#payM');
    if (m) return m;
    m = document.createElement('div');
    m.className = 'modal';
    m.id = 'payM';
    m.hidden = true;
    m.dataset.sticky = '1';
    m.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-label="ชำระเงิน"><button class="x" data-close type="button" aria-label="ปิด">✕</button><div id="payBody"></div></div>';
    document.body.appendChild(m);
    return m;
  }

  async function pay(order) {
    const m = payModal();
    let s;
    try { s = (await U.pub()).settings; } catch (e) { toast(e.message, true); return; }
    let qr = '';
    if (s.promptpayId) {
      try { qr = PromptPay.svg(PromptPay.payload(s.promptpayId, order.amount)); } catch (e) { qr = ''; }
    }
    const body = $('#payBody', m);
    const rows = [];
    if (s.promptpayId) rows.push(['พร้อมเพย์', PromptPay.pretty(s.promptpayId)]);
    if (s.accountName) rows.push(['ชื่อบัญชี', s.accountName]);
    if (s.bankInfo) rows.push(['โอนผ่านบัญชี', s.bankInfo]);
    rows.push(['เลขอ้างอิง', order.code]);
    body.innerHTML = `
      <h3 class="mh">ชำระเงิน</h3>
      <div class="pay-sum">
        <div><small class="muted">รายการ</small><div class="pt">${esc(order.title)}</div></div>
        <div class="amt">฿${money(order.amount)}</div>
      </div>
      ${qr ? `<div class="qr">${qr}</div><p class="center muted sm">สแกนจ่ายผ่านแอปธนาคาร ยอดเงินจะถูกใส่ให้อัตโนมัติ</p>` : '<p class="muted" style="margin-top:12px">ยังไม่ได้ตั้งค่าบัญชีรับเงิน กรุณาติดต่อผู้ดูแลทาง LINE</p>'}
      <dl class="kv sel">${rows.map((r) => `<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`).join('')}</dl>
      <div class="sep" style="height:1px;background:var(--line);margin:14px 0"></div>
      <h4 style="margin-bottom:10px">แนบสลิปหลังโอนเงิน</h4>
      ${order.hasSlip ? `<p class="tag tag-ok" style="margin-bottom:10px">ส่งสลิปแล้วเมื่อ ${esc(fmtDT(order.slipAt))} ส่งใหม่ได้ถ้าส่งผิด</p>` : ''}
      <label class="drop"><input type="file" id="slipF" accept="image/*"><span id="slipTxt">แตะเพื่อเลือกรูปสลิป</span></label>
      <img id="slipPrev" alt="ตัวอย่างสลิป" hidden>
      <p class="err" id="slipErr" role="alert" style="margin-top:8px"></p>
      <button class="btn btn-primary btn-block" id="slipGo" type="button" disabled style="margin-top:10px">ส่งสลิป</button>
      <p class="hint" style="margin-top:10px">ทีมงานตรวจสอบแล้วจะอนุมัติให้ ปุ่มดาวน์โหลดจะขึ้นที่หน้าสมาชิก ถ้าสะดวกส่งสลิปทาง LINE ก็ได้ โดยแจ้งเลขอ้างอิง ${esc(order.code)}</p>`;

    let file = null;
    const go = $('#slipGo', body), inp = $('#slipF', body), prev = $('#slipPrev', body), err = $('#slipErr', body);
    inp.addEventListener('change', () => {
      file = inp.files && inp.files[0];
      err.textContent = '';
      if (!file) return;
      prev.src = URL.createObjectURL(file);
      prev.hidden = false;
      $('#slipTxt', body).textContent = 'เปลี่ยนรูป: ' + file.name;
      go.disabled = false;
    });
    go.addEventListener('click', async () => {
      if (!file) return;
      go.disabled = true; go.textContent = 'กำลังส่ง…'; err.textContent = '';
      try {
        const blob = await resizeImage(file, 1100, 0.8);
        await api('/member/order/slip?oid=' + encodeURIComponent(order.id), { method: 'POST', auth: 'member', body: blob, contentType: 'image/jpeg' });
        cache = null;
        emit();
        body.innerHTML = `
          <div class="center" style="padding:10px 0 4px">
            <div class="done-ic"></div>
            <h3>ส่งสลิปเรียบร้อย</h3>
            <p class="muted" style="margin:8px 0 18px">รอทีมงานตรวจสอบ เมื่ออนุมัติแล้วจะดาวน์โหลดได้ที่หน้าสมาชิก<br>เลขอ้างอิง <b>${esc(order.code)}</b></p>
            <div class="stack"><a class="btn btn-primary btn-block" href="/member">ไปหน้าสมาชิก</a><button class="btn btn-ghost btn-block" data-close type="button">ปิด</button></div>
          </div>`;
      } catch (ex) {
        err.textContent = ex.message;
        go.disabled = false; go.textContent = 'ส่งสลิป';
      }
    });
    openM(m);
  }

  async function buy(type, refId) {
    if (!(await ensureLogin())) return;
    try {
      const r = await api('/member/order', { method: 'POST', auth: 'member', json: { type, refId } });
      cache = null;
      emit();
      await pay(r.order);
    } catch (e) { toast(e.message, true); }
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-buy]');
    if (b) { e.preventDefault(); const [t, id] = b.dataset.buy.split(':'); closeAllExcept(); buy(t, id); return; }
    const a = e.target.closest('[data-auth]');
    if (a) { e.preventDefault(); openAuth(a.dataset.auth); }
  });
  function closeAllExcept() { document.querySelectorAll('#pm').forEach((m) => closeM(m)); }

  window.Shop = { getMe, ensureLogin, openAuth, buy, pay, logout };
})();

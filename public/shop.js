/* ระบบสมัคร/เข้าสู่ระบบ + ชำระเงิน (PromptPay) ใช้ร่วมกันทุกหน้า */
(() => {
  'use strict';
  const { $, esc, money, fmtDT, api, toast, openM, closeM, resizeImage } = U;
  const T = (k, v) => I18n.t(k, v);
  let cache = null;
  let authCb = null;

  const emit = () => document.dispatchEvent(new CustomEvent('shop:change'));

  async function getMe(force) {
    if (!U.token('member')) { cache = null; return null; }
    if (cache && !force) return cache;
    try { cache = await api('/member/me', { auth: 'member' }); }
    catch (e) { cache = null; }
    if (cache && cache.user && !cache.user.consentOk) gate();
    return cache;
  }

  /* ผู้ใช้ที่ยังไม่ยอมรับข้อกำหนดฉบับล่าสุด (สมัครด้วย Google / ข้อกำหนดอัปเดต) */
  let gating = false;
  async function gate() {
    if (gating || !window.Legal) return;
    gating = true;
    try {
      const r = await Legal.accept({ intro: 'ข้อกำหนดและนโยบายความเป็นส่วนตัวมีการอัปเดต กรุณาอ่านให้ครบและยอมรับก่อนใช้งานต่อ', declineLabel: 'ไม่ยอมรับ (ออกจากระบบ)' });
      if (r.accepted) {
        try { await api('/member/consent', { method: 'POST', auth: 'member', json: { accept: true, mkt: r.mkt } }); cache = null; emit(); toast('บันทึกการยอมรับแล้ว'); }
        catch (ex) { toast(ex.message, true); }
      } else { logout(); }
    } finally { gating = false; }
  }

  /* ---------- เข้าสู่ระบบ / สร้างบัญชี ---------- */
  function authModal() {
    let m = $('#authM');
    if (m) return m;
    m = document.createElement('div');
    m.className = 'modal';
    m.id = 'authM';
    m.hidden = true;
    const today = new Date().toISOString().slice(0, 10);
    m.innerHTML = `
      <div class="sheet sm" role="dialog" aria-modal="true">
        <button class="x" data-close type="button" data-i18n-aria="p.x" aria-label="${esc(T('p.x'))}">✕</button>
        <div class="seg">
          <button type="button" data-m="login" class="on" data-i18n="a.in"></button>
          <button type="button" data-m="reg" data-i18n="a.reg"></button>
        </div>
        <form id="loginF" class="stack">
          <label class="field"><span data-i18n="a.em"></span><input type="email" name="email" autocomplete="username" required></label>
          <label class="field"><span data-i18n="a.pw"></span><input type="password" name="password" autocomplete="current-password" required></label>
          <p class="err" role="alert"></p>
          <button class="btn btn-primary btn-block" type="submit" data-i18n="a.in"></button>
          <p class="hint center"><button type="button" class="link-btn" id="fgBtn">ลืมรหัสผ่าน? รับรหัสยืนยันทางอีเมล</button></p>
        </form>
        <form id="rsF" class="stack" hidden>
          <p class="sm muted">กรอกอีเมลที่สมัครไว้ ระบบจะส่งรหัส 6 หลักไปที่อีเมล รหัสใช้ได้ภายใน 3 นาที และห้ามบอกใคร</p>
          <label class="field"><span data-i18n="a.em"></span><input type="email" name="email" autocomplete="username" required></label>
          <button class="btn btn-soft btn-block" type="button" id="rsSend">ส่งรหัสไปที่อีเมล</button>
          <div id="rsStep2" class="stack" hidden>
            <label class="field"><span>รหัสยืนยัน 6 หลัก</span><input name="code" inputmode="numeric" pattern="\\d{6}" maxlength="6" autocomplete="one-time-code"></label>
            <label class="field"><span>รหัสผ่านใหม่ (อย่างน้อย 8 ตัว)</span><input type="password" name="newPassword" autocomplete="new-password" minlength="8"></label>
            <button class="btn btn-primary btn-block" type="submit">ตั้งรหัสผ่านใหม่</button>
          </div>
          <p class="err" role="alert"></p>
          <button type="button" class="link-btn" id="rsBack">กลับไปเข้าสู่ระบบ</button>
        </form>
        <form id="regF" class="stack" hidden>
          <label class="field"><span data-i18n="a.nm"></span><input name="name" autocomplete="name" maxlength="80" required></label>
          <label class="field"><span data-i18n="a.em"></span><input type="email" name="email" autocomplete="username" required></label>
          <label class="field"><span data-i18n="a.pw8"></span><input type="password" name="password" autocomplete="new-password" minlength="8" required></label>
          <label class="field"><span data-i18n="a.bd"></span><input type="date" name="birth" min="1900-01-01" max="${today}" autocomplete="bday"><small class="hint" data-i18n="a.bdh"></small></label>
          <div class="two">
            <label class="field"><span data-i18n="a.ph"></span><input name="phone" inputmode="tel" maxlength="20" autocomplete="tel"></label>
            <label class="field"><span data-i18n="a.ln"></span><input name="line" maxlength="40"></label>
          </div>
          <div class="rgc"><div class="st"><span id="rgSt">ยังไม่ได้ยอมรับข้อกำหนดและนโยบายความเป็นส่วนตัว</span><button class="btn btn-soft btn-sm" type="button" id="rgRead">อ่านและยอมรับ</button></div></div>
          <p class="err" role="alert"></p>
          <button class="btn btn-primary btn-block" type="submit" data-i18n="a.cr"></button>
          <p class="hint center" data-i18n="a.fr"></p>
        </form>
        <div class="gbox" id="gBox" hidden><div class="gor"><span data-i18n="a.or"></span></div><div id="gBtn" class="gbtn"></div><button type="button" class="btn btn-line btn-block" id="lnBtn" hidden>เข้าสู่ระบบด้วย LINE</button></div>
      </div>`;
    document.body.appendChild(m);
    I18n.apply(m);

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
        if (form.id === 'regF' && rg) { body.acceptTerms = true; body.mkt = !!rg.mkt; }
        const r = await api(path, { method: 'POST', json: body });
        U.setToken('member', r.token);
        form.reset(); rg = null; rgDraw();
        cache = null;
        closeM(m);
        emit();
        settle(true);
        toast(T('a.hi', { n: r.user.name }));
      } catch (ex) { err.textContent = ex.message; }
      btn.disabled = false;
    });
    let rg = null;
    const rgSt = m.querySelector('#rgSt'), rgBtn = m.querySelector('#rgRead');
    const rgDraw = () => { rgSt.innerHTML = rg ? '<span class="ok">✓ ยอมรับข้อกำหนดและนโยบายแล้ว</span>' : 'ยังไม่ได้ยอมรับข้อกำหนดและนโยบายความเป็นส่วนตัว'; rgBtn.textContent = rg ? 'อ่านอีกครั้ง' : 'อ่านและยอมรับ'; };
    rgBtn.addEventListener('click', async () => {
      if (!window.Legal) return;
      const r = await Legal.accept({ declineLabel: 'ปิด' });
      rg = r.accepted ? { mkt: r.mkt } : null; rgDraw();
    });
    m.querySelector('#regF').addEventListener('submit', (e) => {
      if (!rg) { e.preventDefault(); e.stopImmediatePropagation(); m.querySelector('#regF .err').textContent = 'กรุณากด "อ่านและยอมรับ" แล้วเลื่อนอ่านข้อกำหนดให้สุดก่อนสมัคร'; }
    }, true);
    const rsF = m.querySelector('#rsF'), rsErr = rsF.querySelector('.err');
    m.querySelector('#fgBtn').addEventListener('click', () => setMode('rs'));
    m.querySelector('#rsBack').addEventListener('click', () => setMode('login'));
    let rsT = 0;
    m.querySelector('#rsSend').addEventListener('click', async (e) => {
      const b = e.currentTarget; rsErr.textContent = '';
      b.disabled = true;
      try {
        await api('/member/reset/request', { method: 'POST', json: { email: rsF.email.value } });
        rsF.querySelector('#rsStep2').hidden = false; rsF.code.required = true; rsF.newPassword.required = true; rsF.code.focus();
        toast('ถ้ามีอีเมลนี้ในระบบ เราส่งรหัสให้แล้ว (หมดอายุใน 3 นาที)');
        let n = 60; clearInterval(rsT);
        rsT = setInterval(() => { n--; b.textContent = n > 0 ? 'ส่งรหัสอีกครั้งได้ใน ' + n + ' วิ' : 'ส่งรหัสอีกครั้ง'; if (n <= 0) { clearInterval(rsT); b.disabled = false; } }, 1000);
        b.textContent = 'ส่งรหัสอีกครั้งได้ใน 60 วิ';
      } catch (ex) { rsErr.textContent = ex.message; b.disabled = false; }
    });
    rsF.addEventListener('submit', async (e) => {
      e.preventDefault(); rsErr.textContent = '';
      try {
        await api('/member/reset/confirm', { method: 'POST', json: { email: rsF.email.value, code: rsF.code.value, newPassword: rsF.newPassword.value } });
        toast('ตั้งรหัสผ่านใหม่แล้ว กรุณาเข้าสู่ระบบ');
        const em = rsF.email.value; rsF.reset(); rsF.querySelector('#rsStep2').hidden = true; setMode('login'); m.querySelector('#loginF').email.value = em;
      } catch (ex) { rsErr.textContent = ex.message; }
    });
    submit(m.querySelector('#loginF'), '/member/login');
    submit(m.querySelector('#regF'), '/member/register');
    initGoogle(m, settle);
    return m;
  }

  /* ปุ่ม Google (แสดงเมื่อแอดมินตั้งค่า GOOGLE_CLIENT_ID ใน Netlify แล้วเท่านั้น) */
  let gsiP = null;
  const loadGsi = () => gsiP || (gsiP = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = res; s.onerror = () => { gsiP = null; rej(new Error('gsi')); };
    document.head.appendChild(s);
  }));
  async function initGoogle(m, settle) {
    let id = '', lineOn = false;
    try { const pb = await U.pub(); id = pb.googleClientId || ''; lineOn = !!pb.lineOn; } catch (e) { return; }
    if (lineOn) {
      const lb = m.querySelector('#lnBtn');
      lb.hidden = false; m.querySelector('#gBox').hidden = false;
      lb.addEventListener('click', async () => {
        lb.disabled = true;
        try {
          const r = await api('/member/line/start');
          try { sessionStorage.setItem('ws_line', JSON.stringify({ n: r.nonce, s: r.state })); } catch (e) { /* ไม่รองรับ */ }
          location.href = r.url;
        } catch (ex) { toast(ex.message, true); lb.disabled = false; }
      });
    }
    if (!id) return;
    try { await loadGsi(); } catch (e) { return; }
    const box = m.querySelector('#gBox');
    google.accounts.id.initialize({
      client_id: id,
      callback: async (resp) => {
        try {
          const r = await api('/member/google', { method: 'POST', json: { credential: resp.credential } });
          U.setToken('member', r.token);
          cache = null; closeM(m); emit(); settle(true);
          toast(T('a.hi', { n: r.user.name }));
        } catch (ex) { toast(ex.message, true); }
      },
    });
    google.accounts.id.renderButton(m.querySelector('#gBtn'), { theme: 'outline', size: 'large', width: 300, text: 'continue_with', shape: 'pill', locale: document.documentElement.lang || 'th' });
    box.hidden = false;
  }

  function setMode(mode) {
    const m = authModal();
    m.querySelectorAll('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.m === mode));
    m.querySelector('#loginF').hidden = mode !== 'login';
    m.querySelector('#regF').hidden = mode !== 'reg';
    m.querySelector('#rsF').hidden = mode !== 'rs';
    m.querySelector('.seg').hidden = mode === 'rs';
    const gb = m.querySelector('#gBox'); if (gb) gb.dataset.hide = mode === 'rs' ? '1' : '';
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
    m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><button class="x" data-close type="button" aria-label="${esc(T('p.x'))}">✕</button><div id="payBody"></div></div>`;
    document.body.appendChild(m);
    return m;
  }

  async function pay(order) {
    const m = payModal();
    let s;
    try { s = (await U.pub()).settings; } catch (e) { toast(e.message, true); return; }
    if (order.payTo) s = { promptpayId: order.payTo.pp || '', accountName: order.payTo.accName || order.sellerName, bankInfo: order.payTo.bankNo ? ((order.payTo.bankName || '') + ' ' + order.payTo.bankNo).trim() : '', bankNo: order.payTo.bankNo || '' };
    let qr = '';
    if (s.promptpayId) {
      try { qr = PromptPay.svg(PromptPay.payload(s.promptpayId, order.amount)); } catch (e) { qr = ''; }
    }
    const body = $('#payBody', m);
    const rows = [];
    if (s.promptpayId) rows.push([T('p.pp'), PromptPay.pretty(s.promptpayId)]);
    if (s.accountName) rows.push([T('p.ac'), s.accountName]);
    if (s.bankInfo) rows.push([T('p.bk'), s.bankInfo, s.bankNo || String(s.bankInfo).replace(/\D/g, '')]);
    rows.push([T('p.rf'), order.code]);
    body.innerHTML = `
      <h3 class="mh">${esc(T('p.t'))}</h3>
      <div class="pay-sum">
        <div><small class="muted">${esc(T('p.it'))}</small><div class="pt">${esc(order.title)}</div></div>
        <div class="amt">฿${money(order.amount)}</div>
      </div>
      ${qr ? `<div class="qr">${qr}</div><p class="center muted sm">${esc(T('p.sc'))}</p>` : s.bankInfo ? `<p class="center muted sm" style="margin-top:12px">${esc(T('p.bt'))}</p>` : `<p class="muted" style="margin-top:12px">${esc(T('p.na'))}</p>`}
      <dl class="kv sel">${rows.map((r) => `<dt>${esc(r[0])}</dt><dd>${esc(r[1])}${r[2] ? ` <button type="button" class="btn btn-soft btn-sm cpy" data-cp="${esc(r[2])}">${esc(T('p.cp'))}</button>` : ''}</dd>`).join('')}</dl>
      <div class="sep" style="height:1px;background:var(--line);margin:14px 0"></div>
      <h4 style="margin-bottom:10px">${esc(T('p.sl'))}</h4>
      ${order.hasSlip ? `<p class="tag tag-ok" style="margin-bottom:10px;white-space:normal">${esc(T('p.st', { d: fmtDT(order.slipAt) }))}</p>` : ''}
      <label class="drop"><input type="file" id="slipF" accept="image/*"><span id="slipTxt">${esc(T('p.pk'))}</span></label>
      <img id="slipPrev" alt="" hidden>
      <p class="err" id="slipErr" role="alert" style="margin-top:8px"></p>
      <button class="btn btn-primary btn-block" id="slipGo" type="button" disabled style="margin-top:10px">${esc(T('p.sd'))}</button>
      <p class="hint" style="margin-top:10px">${esc(T('p.wt', { c: order.code }))}</p>`;

    body.querySelectorAll('.cpy').forEach((b) => b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(b.dataset.cp); b.textContent = T('p.cd'); setTimeout(() => { b.textContent = T('p.cp'); }, 1500); } catch (e) { /* ไม่รองรับ */ } }));
    let file = null;
    const go = $('#slipGo', body), inp = $('#slipF', body), prev = $('#slipPrev', body), err = $('#slipErr', body);
    inp.addEventListener('change', () => {
      file = inp.files && inp.files[0];
      err.textContent = '';
      if (!file) return;
      prev.src = URL.createObjectURL(file);
      prev.hidden = false;
      $('#slipTxt', body).textContent = T('p.ch', { f: file.name });
      go.disabled = false;
    });
    go.addEventListener('click', async () => {
      if (!file) return;
      go.disabled = true; go.textContent = T('p.sg'); err.textContent = '';
      try {
        const blob = await resizeImage(file, 1100, 0.8);
        await api('/member/order/slip?oid=' + encodeURIComponent(order.id), { method: 'POST', auth: 'member', body: blob, contentType: 'image/jpeg' });
        cache = null;
        emit();
        body.innerHTML = `
          <div class="center" style="padding:10px 0 4px">
            <div class="done-ic"></div>
            <h3>${esc(T('p.ok'))}</h3>
            <p class="muted" style="margin:8px 0 18px">${esc(T('p.ok2'))}<br>${esc(T('p.rf'))} <b>${esc(order.code)}</b></p>
            <div class="stack"><a class="btn btn-primary btn-block" href="/member">${esc(T('p.go'))}</a><button class="btn btn-ghost btn-block" data-close type="button">${esc(T('p.x'))}</button></div>
          </div>`;
      } catch (ex) {
        err.textContent = ex.message;
        go.disabled = false; go.textContent = T('p.sd');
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
    if (b) { e.preventDefault(); const [t, id] = b.dataset.buy.split(':'); document.querySelectorAll('#pm').forEach((m) => closeM(m)); buy(t, id); return; }
    const a = e.target.closest('[data-auth]');
    if (a) { e.preventDefault(); openAuth(a.dataset.auth); }
  });

  /* เปลี่ยนภาษา: ล้างหน้าต่างที่สร้างไว้ เพื่อสร้างใหม่เป็นภาษาใหม่เมื่อเปิดครั้งถัดไป */
  document.addEventListener('lang:change', () => {
    ['authM', 'payM'].forEach((id) => { const el = $('#' + id); if (el) el.remove(); });
    if (!document.querySelector('.modal:not([hidden])')) document.body.classList.remove('lock');
  });

  window.Shop = { getMe, ensureLogin, openAuth, buy, pay, logout };
})();

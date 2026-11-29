(() => {
  'use strict';
  const { $, esc, money, fmtDate, fmtDT, fmtSize, api, toast } = U;
  const T = (k, v) => I18n.t(k, v);
  const app = $('#app');
  let settings = {};
  let me = null;
  let lastGreet = '';

  const STATUS = { pending: ['tag-warn', 'st.p'], approved: ['tag-ok', 'st.a'], rejected: ['tag-bad', 'st.r'], cancelled: ['tag-mute', 'st.c'] };

  const greetKey = (h) => (h >= 5 && h < 11 ? 'g.m' : h >= 11 && h < 13 ? 'g.n' : h >= 13 && h < 17 ? 'g.a' : 'g.e');
  function isBirthday(u) {
    if (!u.birth) return false;
    const n = new Date();
    return u.birth.slice(5) === String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
  }
  function planInfo(u) {
    if (!u.level) return { name: T('m.s0'), sub: T('m.s0s'), vip: false };
    return { name: T('s.' + u.level), sub: u.expiresAt ? T('s.until', { d: fmtDate(u.expiresAt) }) : T('s.life'), vip: u.level === 2 };
  }

  function loginView() {
    $('#logout').hidden = true;
    U.watermark('');
    app.innerHTML = `<div class="panel center" style="max-width:480px;margin:40px auto">
      <h1>${esc(T('m.t'))}</h1>
      <p class="muted" style="margin:10px 0 22px">${esc(T('m.lg'))}</p>
      <div class="stack"><button class="btn btn-primary btn-block" type="button" data-auth="login">${esc(T('a.in'))}</button>
      <button class="btn btn-ghost btn-block" type="button" data-auth="reg">${esc(T('a.reg'))}</button></div></div>`;
  }

  function dlRow(d) {
    const meta = [d.category, d.version ? T('d.ver', { v: d.version }) : '', d.pkgType === 'file' ? d.pkgName + ' (' + fmtSize(d.pkgSize) + ')' : T('m.link')].filter(Boolean).join(' • ');
    return `<div class="li"><div class="grow"><div class="t">${esc(d.title)} <span class="tag ${d.via === 'owned' ? 'tag-ok' : ''}">${esc(T(d.via === 'owned' ? 'm.via0' : 'm.via1'))}</span></div><div class="s wb">${esc(meta)}</div></div>
      <div class="acts"><button class="btn btn-primary btn-sm" type="button" data-dl="${esc(d.id)}">${esc(T('m.dlb'))}</button></div></div>`;
  }

  function orderRow(o) {
    const [cls, key] = STATUS[o.status] || ['', ''];
    const acts = [];
    if (o.status === 'pending') {
      acts.push(`<button class="btn btn-soft btn-sm" type="button" data-pay="${esc(o.id)}">${esc(T(o.hasSlip ? 'm.rs' : 'm.pay'))}</button>`);
      acts.push(`<button class="btn btn-danger btn-sm" type="button" data-cancel="${esc(o.id)}">${esc(T('m.cx'))}</button>`);
    }
    return `<div class="li"><div class="grow"><div class="t">${esc(o.title)}</div>
      <div class="s">฿${money(o.amount)} • ${esc(fmtDT(o.createdAt))} • ${esc(T('m.ref'))} ${esc(o.code)}${o.note ? ' • ' + esc(o.note) : ''}</div></div>
      <span class="tag ${cls}">${esc(key ? T(key) : o.status)}${o.status === 'pending' && o.hasSlip ? ' (' + esc(T('st.hs')) + ')' : ''}</span>
      ${acts.length ? `<div class="acts">${acts.join('')}</div>` : ''}</div>`;
  }

  function view() {
    const u = me.user, pi = planInfo(u);
    const g = T('g.f', { g: T(greetKey(new Date().getHours())), n: u.name });
    $('#logout').hidden = false;
    U.watermark(u.email.endsWith('.invalid') ? u.name : u.email);
    document.title = u.name + ' — ' + T('m.t');
    const today = new Date().toISOString().slice(0, 10);
    app.innerHTML = `
      <div class="hw-box"><h1 id="memHi"></h1></div>
      <p class="muted wb">${esc(u.email.endsWith('.invalid') ? 'LINE' : u.email)}</p>
      ${isBirthday(u) ? `<p class="birthday">${esc(T('g.b'))}</p>` : ''}
      <div class="me-top">
        <div class="panel status ${pi.vip ? 'vip' : ''}"><span class="muted">${esc(T('m.st'))}</span><div class="lv">${esc(pi.name)}</div><span class="muted">${esc(pi.sub)}</span></div>
        <div class="panel stack"><div><b>${esc(T('m.more'))}</b><p class="muted sm">${esc(T('m.more2'))}</p></div>
          <a class="btn btn-primary" href="/#plans">${esc(T('n.p'))}</a></div>
      </div>
      ${me.quota ? `<section class="panel"><h2>${esc(T('q.t'))}</h2><p>${esc(T('q.buy', { u: me.quota.buys.used, l: me.quota.buys.limit === null ? T('q.unl') : me.quota.buys.limit }))}</p>
        <p>${esc(T('q.post', { u: me.quota.posts.used, l: me.quota.posts.limit === null ? T('q.unl') : me.quota.posts.limit }))}</p>
        <a class="btn btn-soft btn-sm" style="margin-top:10px" href="/sell">${esc(T('q.sell'))}</a></section>` : ''}
      <section class="panel" id="cns"><h2>ข้อตกลงและความเป็นส่วนตัว</h2>
        <p class="sm muted">ยอมรับข้อกำหนดเวอร์ชัน ${esc(u.consentV || '-')} เมื่อ ${esc(U.fmtDT(u.consentAt))}</p>
        <label class="lgm"><input type="checkbox" id="mktCk" ${u.mkt ? 'checked' : ''}> <span>รับข่าวสาร โปรโมชัน และข้อเสนอพิเศษ รวมถึงข้อเสนอวันเกิด (เปลี่ยนได้ทุกเมื่อ)</span></label>
        <div class="row" style="gap:10px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" type="button" data-legal="terms">ข้อกำหนดการใช้งาน</button><button class="btn btn-ghost btn-sm" type="button" data-legal="privacy">นโยบายความเป็นส่วนตัว</button></div>
        <div class="row" style="gap:10px;flex-wrap:wrap;margin-top:8px"><button class="btn btn-soft btn-sm" type="button" id="exBtn">ดาวน์โหลดข้อมูลของฉัน</button><button class="btn btn-danger btn-sm" type="button" id="delBtn">ลบบัญชี</button></div>
        <form id="delF" class="stack" style="max-width:380px;margin-top:12px" hidden>
          <p class="sm muted">การลบบัญชีย้อนกลับไม่ได้ สิทธิ์สมาชิก สินค้าที่ซื้อ และโพสขายจะหายไป (ประวัติออเดอร์เก็บไว้ตามกฎหมายบัญชี/ภาษี ตามนโยบายความเป็นส่วนตัว)</p>
          ${u.email.endsWith('.invalid') ? '' : '<div class="row" style="gap:10px;align-items:center"><button class="btn btn-soft btn-sm" type="button" id="delSend">ส่งรหัสไปที่อีเมล</button><span class="sm muted" id="delTo"></span></div><label class="field">รหัสยืนยัน 6 หลัก<input name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code"></label>'}
          <label class="field">พิมพ์คำว่า ลบบัญชี<input name="confirm" autocomplete="off"></label>
          <p class="err" role="alert"></p><button class="btn btn-danger" type="submit">ยืนยันลบบัญชีถาวร</button></form>
        <p class="hint">ขอแก้ไขหรือใช้สิทธิ์อื่นตาม PDPA ได้ที่ช่องทางติดต่อของเว็บ</p></section>
      <section class="panel" id="dl"><h2>${esc(T('m.dl'))}</h2>
        ${me.downloads.length ? `<div class="list">${me.downloads.map(dlRow).join('')}</div>` : `<div class="empty">${esc(T('m.nodl'))}</div>`}
        <details style="margin-top:16px"><summary class="sm" style="cursor:pointer;font-weight:600">${esc(T('m.gt'))}</summary>
          <ol class="sm muted" style="margin:10px 0 0 20px;display:grid;gap:4px">
            <li>${esc(T('m.g1'))}</li><li>${esc(T('m.g2'))}</li><li>${esc(T('m.g3'))}</li><li>${esc(T('m.g4'))}</li>
          </ol><p class="hint" style="margin-top:8px">${esc(T('m.gh', { n: U.lineId(settings) }))}</p></details>
      </section>
      <section class="panel"><h2>${esc(T('m.od'))}</h2>
        ${me.orders.length ? `<div class="list">${me.orders.map(orderRow).join('')}</div>` : `<div class="empty">${esc(T('m.noord'))}</div>`}
      </section>
      <section class="panel"><h2>${esc(T('m.pft'))}</h2>
        <form id="pfF" class="stack" style="max-width:480px">
          <label class="field">${esc(T('a.nm'))}<input name="name" maxlength="80" required value="${esc(u.name)}"></label>
          <label class="field">${esc(T('a.bd'))}<input type="date" name="birth" min="1900-01-01" max="${today}" value="${esc(u.birth || '')}"><small class="hint">${esc(T('a.bdh'))}</small></label>
          <div class="two"><label class="field">${esc(T('a.ph'))}<input name="phone" inputmode="tel" maxlength="20" value="${esc(u.phone || '')}"></label>
          <label class="field">${esc(T('a.ln'))}<input name="line" maxlength="40" value="${esc(u.line || '')}"></label></div>
          <p class="err" role="alert"></p>
          <button class="btn btn-ghost" type="submit">${esc(T('m.pfs'))}</button>
        </form></section>
      <section class="panel"><h2>${esc(T('m.pwt'))}</h2>
        <form id="pwF" class="stack" style="max-width:380px">
          <p class="sm muted">เพื่อความปลอดภัย ระบบจะส่งรหัส 6 หลักไปที่อีเมลของคุณ (ใช้ได้ภายใน 3 นาที ห้ามบอกใคร)</p>
          <div class="row" style="gap:10px;align-items:center"><button class="btn btn-soft btn-sm" type="button" id="pwSend">ส่งรหัสไปที่อีเมล</button><span class="sm muted" id="pwTo"></span></div>
          <label class="field">รหัสยืนยัน 6 หลัก<input name="code" inputmode="numeric" pattern="\\d{6}" maxlength="6" autocomplete="one-time-code" required></label>
          <label class="field">${esc(T('m.pwn'))}<input type="password" name="newPassword" autocomplete="new-password" minlength="8" required></label>
          <p class="err" role="alert"></p>
          <button class="btn btn-ghost" type="submit">${esc(T('m.pws'))}</button>
        </form></section>`;
    U.handwrite($('#memHi'), g, g === lastGreet);
    lastGreet = g;
  }

  async function load() {
    me = await Shop.getMe(true);
    if (!me) { loginView(); return; }
    view();
  }

  async function download(pid, btn) {
    btn.disabled = true;
    const old = btn.textContent;
    btn.textContent = T('m.dlw');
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

  document.addEventListener('change', async (e) => {
    if (e.target.id !== 'mktCk') return;
    try { await api('/member/consent', { method: 'POST', auth: 'member', json: { mkt: e.target.checked } }); toast('บันทึกแล้ว'); }
    catch (ex) { e.target.checked = !e.target.checked; toast(ex.message, true); }
  });

  document.addEventListener('click', async (e) => {
    const dl = e.target.closest('[data-dl]');
    if (dl) { download(dl.dataset.dl, dl); return; }
    const pay = e.target.closest('[data-pay]');
    if (pay) { const o = me.orders.find((x) => x.id === pay.dataset.pay); if (o) Shop.pay(o); return; }
    const c = e.target.closest('[data-cancel]');
    if (c) {
      if (!confirm(T('m.cxq'))) return;
      try { await api('/member/order/cancel', { method: 'POST', auth: 'member', json: { oid: c.dataset.cancel } }); toast(T('m.cxd')); load(); }
      catch (ex) { toast(ex.message, true); }
      return;
    }
    if (e.target.closest('#logout')) { Shop.logout(); return; }
    if (e.target.closest('#delBtn')) { const f = $('#delF'); f.hidden = !f.hidden; return; }
    if (e.target.closest('#exBtn')) {
      try {
        const d = await api('/member/export', { auth: 'member' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));
        a.download = 'my-data.json'; document.body.appendChild(a); a.click(); a.remove();
      } catch (ex) { toast(ex.message, true); }
      return;
    }
    const ds = e.target.closest('#delSend');
    if (ds) {
      ds.disabled = true;
      try { const r = await api('/member/delete/code', { method: 'POST', auth: 'member', json: {} }); $('#delTo').textContent = 'ส่งไปที่ ' + r.to; toast('ส่งรหัสแล้ว'); setTimeout(() => { ds.disabled = false; }, 60000); }
      catch (ex) { toast(ex.message, true); ds.disabled = false; }
      return;
    }
    const ps = e.target.closest('#pwSend');
    if (ps) {
      ps.disabled = true;
      try { const r = await api('/member/password/code', { method: 'POST', auth: 'member', json: {} }); $('#pwTo').textContent = 'ส่งไปที่ ' + r.to; toast('ส่งรหัสแล้ว'); setTimeout(() => { ps.disabled = false; }, 60000); }
      catch (ex) { toast(ex.message, true); ps.disabled = false; }
    }
  });

  document.addEventListener('submit', async (e) => {
    const f = e.target;
    if (f.id === 'delF') {
      e.preventDefault();
      const er = f.querySelector('.err'); er.textContent = '';
      try { await api('/member/delete', { method: 'POST', auth: 'member', json: Object.fromEntries(new FormData(f).entries()) }); Shop.logout(); toast('ลบบัญชีแล้ว'); }
      catch (ex) { er.textContent = ex.message; }
      return;
    }
    if (f.id !== 'pwF' && f.id !== 'pfF') return;
    e.preventDefault();
    const err = f.querySelector('.err');
    err.textContent = '';
    try {
      const body = Object.fromEntries(new FormData(f).entries());
      if (f.id === 'pwF') { await api('/member/password', { method: 'POST', auth: 'member', json: body }); f.reset(); toast(T('m.pwd')); }
      else { await api('/member/profile', { method: 'POST', auth: 'member', json: body }); toast(T('m.pfd')); load(); }
    } catch (ex) { err.textContent = ex.message; }
  });

  document.addEventListener('shop:change', load);
  document.addEventListener('lang:change', () => { if (me) view(); else loginView(); });

  (async () => {
    try {
      const d = await U.pub();
      settings = d.settings;
      Shield.set(settings.shield !== 'off');
      I18n.useDefault(settings.defaultLang);
    } catch (e) { /* ใช้ค่าเริ่มต้น */ }
    if (location.hash === '#dl') setTimeout(() => { const s = $('#dl'); if (s) s.scrollIntoView(); }, 400);
    load();
  })();
})();

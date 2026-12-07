(() => {
  'use strict';
  const { $, $$, esc, money, fmtDate, fmtDT, fmtSize, api, toast, resizeImage } = U;
  const root = $('#root');
  const A = (path, o = {}) => api(path, Object.assign({ auth: 'admin' }, o));
  const st = { tab: 'dash', data: null, orders: [], users: [], filter: 'pending', q: '', dash: null };
  const TABS = [['dash', 'ภาพรวม'], ['orders', 'ออเดอร์'], ['users', 'สมาชิก'], ['products', 'เว็บที่ขาย'], ['market', 'ตลาดผู้ขาย'], ['plans', 'แพ็กเกจสมาชิก'], ['settings', 'ตั้งค่า'], ['account', 'บัญชี'], ['security', 'ความปลอดภัย']];
  const OST = { pending: ['tag-warn', 'รอตรวจสอบ'], approved: ['tag-ok', 'อนุมัติแล้ว'], rejected: ['tag-bad', 'ไม่อนุมัติ'], cancelled: ['tag-mute', 'ยกเลิก'] };

  const modal = (html, cls) => {
    const b = $('#modBox');
    b.className = 'sheet ' + (cls || 'xl');
    b.innerHTML = '<button class="x" data-close type="button" aria-label="ปิด">✕</button>' + html;
    U.openM($('#mod'));
    b.scrollTop = 0;
    return b;
  };
  const closeMod = () => U.closeM($('#mod'));
  const busy = async (btn, fn) => {
    const t = btn.textContent; btn.disabled = true;
    try { await fn(); } catch (e) { toast(e.message, true); }
    btn.disabled = false; btn.textContent = t;
  };

  /* ---------- เข้าสู่ระบบ ---------- */
  function loginView() {
    $('#logout').hidden = true;
    root.innerHTML = `<form class="box login" id="loginF">
      <h1 style="font-size:28px">เข้าสู่ระบบหลังร้าน</h1>
      <label class="field">อีเมลแอดมิน<input type="email" name="email" autocomplete="username" required></label>
      <label class="field">รหัสผ่าน<input type="password" name="password" autocomplete="current-password" required></label>
      <p class="err" role="alert"></p>
      <button class="btn btn-primary btn-block" type="submit">เข้าสู่ระบบ</button></form>`;
    $('#loginF').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target, err = $('.err', f), btn = $('button', f);
      err.textContent = ''; btn.disabled = true;
      try {
        const body = Object.fromEntries(new FormData(f).entries());
        const r = await api('/login', { method: 'POST', json: body });
        if (r.need2fa) { codeStep(body); return; }
        U.setToken('admin', r.token);
        start();
      } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
    });
  }

  function codeStep(body) {
    root.innerHTML = `<form class="box login" id="codeF">
      <h1 style="font-size:26px">ยืนยันตัวตน 2 ขั้นตอน</h1>
      <p class="muted sm">เปิดแอป Authenticator (Google/Microsoft Authenticator, Authy) แล้วกรอกรหัส 6 หลักของเว็บนี้</p>
      <label class="field">รหัส 6 หลัก<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="\\d{6}" required autofocus style="letter-spacing:.4em;font-size:22px;text-align:center"></label>
      <p class="err" role="alert"></p>
      <div class="row"><button class="btn btn-primary grow" type="submit">ยืนยัน</button><button class="btn btn-ghost" type="button" id="codeBack">ย้อนกลับ</button></div></form>`;
    $('#codeBack').addEventListener('click', loginView);
    $('#codeF').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target, err = $('.err', f), btn = $('button[type=submit]', f);
      err.textContent = ''; btn.disabled = true;
      try {
        const r = await api('/login', { method: 'POST', json: Object.assign({}, body, { code: f.code.value }) });
        U.setToken('admin', r.token);
        start();
      } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
    });
  }

  /* ---------- โครงหน้า ---------- */
  function shell() {
    $('#logout').hidden = false;
    const pend = st.dash ? st.dash.pending : 0;
    root.innerHTML = `<div class="tabs" role="tablist">${TABS.map(([k, n]) => `<button type="button" role="tab" data-tab="${k}" class="${k === st.tab ? 'on' : ''}">${n}${k === 'orders' && pend ? `<span class="n">${pend}</span>` : ''}</button>`).join('')}</div><div class="tabpane" id="pane"></div>`;
    render();
  }
  async function render() {
    const pane = $('#pane');
    pane.innerHTML = '<p class="muted">กำลังโหลด…</p>';
    try {
      await ({ dash: tDash, orders: tOrders, users: tUsers, products: tProducts, market: tMarket, plans: tPlans, settings: tSettings, account: tAccount, security: tSecurity })[st.tab](pane);
    } catch (e) {
      if (e.status === 401) { loginView(); toast('หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่', true); return; }
      pane.innerHTML = `<p class="err">${esc(e.message)}</p>`;
    }
  }
  async function refreshDash() { try { st.dash = await A('/admin/dashboard'); const n = $('[data-tab=orders]'); if (n) n.innerHTML = 'ออเดอร์' + (st.dash.pending ? `<span class="n">${st.dash.pending}</span>` : ''); } catch (e) { /* ไม่สำคัญ */ } }

  /* ---------- ภาพรวม ---------- */
  async function tDash(pane) {
    await refreshDash();
    const d = st.dash;
    pane.innerHTML = `<div class="stats">
      <div class="stat${d.pending ? ' hot' : ''}"><small>รอตรวจสลิป</small><b>${d.pending}</b></div>
      <div class="stat"><small>รายได้เดือนนี้</small><b>฿${money(d.revenueMonth)}</b></div>
      <div class="stat"><small>รายได้รวม</small><b>฿${money(d.revenueTotal)}</b></div>
      <div class="stat"><small>สมาชิกทั้งหมด</small><b>${money(d.users)}</b></div>
      <div class="stat"><small>ออเดอร์ที่อนุมัติ</small><b>${money(d.ordersApproved)}</b></div></div>
      <section class="panel"><h2>ออเดอร์ที่รอตรวจสอบ</h2>${d.pendingOrders.length ? `<div class="list">${d.pendingOrders.map(orderRow).join('')}</div>` : '<div class="empty">ไม่มีออเดอร์ค้าง</div>'}</section>`;
    st.orders = d.pendingOrders;
  }

  /* ---------- ออเดอร์ ---------- */
  function orderRow(o) {
    const [cls, txt] = OST[o.status] || ['', o.status];
    return `<div class="li"><div class="grow"><div class="t">${esc(o.title)} — ฿${money(o.amount)}</div>
      <div class="s wb">${esc(o.name)} • ${esc(o.email)} • ${esc(fmtDT(o.createdAt))} • อ้างอิง ${esc(o.code)}${o.note ? ' • ' + esc(o.note) : ''}</div></div>
      <span class="tag ${cls}">${txt}</span><span class="tag ${o.hasSlip ? 'tag-ok' : 'tag-mute'}">${o.hasSlip ? 'มีสลิป' : 'ยังไม่มีสลิป'}</span>
      <div class="acts"><button class="btn btn-soft btn-sm" type="button" data-order="${esc(o.uid)}|${esc(o.id)}">${o.status === 'pending' ? 'ตรวจสอบ' : 'ดูรายละเอียด'}</button></div></div>`;
  }
  async function tOrders(pane) {
    const r = await A('/admin/orders?status=' + st.filter);
    st.orders = r.orders;
    pane.innerHTML = `<div class="toolbar"><div class="chips" style="margin:0">${[['pending', 'รอตรวจสอบ'], ['approved', 'อนุมัติแล้ว'], ['rejected', 'ไม่อนุมัติ'], ['cancelled', 'ยกเลิก'], ['all', 'ทั้งหมด']].map(([k, n]) => `<button type="button" class="chip${k === st.filter ? ' on' : ''}" data-filter="${k}">${n}</button>`).join('')}</div>
      <button class="btn btn-ghost btn-sm" type="button" data-act="reload">รีเฟรช</button></div>
      ${r.orders.length ? `<div class="list">${r.orders.map(orderRow).join('')}</div>` : '<div class="empty">ไม่มีรายการ</div>'}`;
  }
  async function openOrder(uid, oid) {
    const o = st.orders.find((x) => x.id === oid && x.uid === uid);
    if (!o) return;
    const [cls, txt] = OST[o.status] || ['', o.status];
    const b = modal(`<h3 class="mh">ตรวจสอบออเดอร์ ${esc(o.code)}</h3>
      <dl class="kv"><dt>รายการ</dt><dd>${esc(o.title)}</dd><dt>ยอดที่ต้องได้รับ</dt><dd><b>฿${money(o.amount)}</b></dd><dt>สมาชิก</dt><dd>${esc(o.name)} (${esc(o.email)})</dd><dt>สั่งเมื่อ</dt><dd>${esc(fmtDT(o.createdAt))}</dd><dt>สถานะ</dt><dd><span class="tag ${cls}">${txt}</span></dd></dl>
      <div id="slipBox" class="muted">${o.hasSlip ? 'กำลังโหลดสลิป…' : 'สมาชิกยังไม่ได้แนบสลิป'}</div>
      ${o.status === 'pending' ? `<label class="field" style="margin-top:14px">หมายเหตุ (ถ้ามี จะแสดงให้สมาชิกเห็น)<input id="ordNote" maxlength="200"></label>
      <div class="row" style="margin-top:14px"><button class="btn btn-primary grow" type="button" id="okBtn">อนุมัติและเปิดสิทธิ์</button><button class="btn btn-danger grow" type="button" id="noBtn">ไม่อนุมัติ</button></div>` : ''}`, 'xl');
    if (o.hasSlip) {
      try {
        const res = await A('/admin/slip?uid=' + encodeURIComponent(uid) + '&oid=' + encodeURIComponent(oid), { raw: true });
        const url = URL.createObjectURL(await res.blob());
        $('#slipBox', b).innerHTML = `<img class="slip-img" src="${url}" alt="สลิปโอนเงิน">`;
      } catch (e) { $('#slipBox', b).textContent = e.message; }
    }
    const decide = (action) => async function () {
      if (action === 'reject' && !confirm('ยืนยันไม่อนุมัติออเดอร์นี้?')) return;
      if (action === 'approve' && !confirm('ตรวจยอดโอน ฿' + money(o.amount) + ' แล้วใช่ไหม? ระบบจะเปิดสิทธิ์ให้สมาชิกทันที')) return;
      await busy(this, async () => {
        await A('/admin/order/decide', { method: 'POST', json: { uid, oid, action, note: ($('#ordNote') || {}).value || '' } });
        toast(action === 'approve' ? 'อนุมัติแล้ว เปิดสิทธิ์ให้สมาชิกเรียบร้อย' : 'บันทึกว่าไม่อนุมัติแล้ว');
        closeMod(); await refreshDash(); render();
      });
    };
    const ok = $('#okBtn', b), no = $('#noBtn', b);
    if (ok) { ok.addEventListener('click', decide('approve')); no.addEventListener('click', decide('reject')); }
  }

  /* ---------- สมาชิก ---------- */
  async function tUsers(pane) {
    const r = await A('/admin/users');
    st.users = r.users;
    pane.innerHTML = `<div class="toolbar"><input class="inp grow" id="uq" type="search" placeholder="ค้นหาชื่อหรืออีเมล" value="${esc(st.q)}" style="max-width:340px"><button type="button" class="chip${st.bm ? ' on' : ''}" id="bmBtn">เกิดเดือนนี้</button><span class="muted sm">สมาชิก ${st.users.length} คน</span></div><div class="list" id="uList"></div>`;
    drawUsers();
    $('#uq').addEventListener('input', (e) => { st.q = e.target.value; drawUsers(); });
    $('#bmBtn').addEventListener('click', (e) => { st.bm = !st.bm; e.currentTarget.classList.toggle('on', st.bm); drawUsers(); });
  }
  function userRow(u) {
    const lv = u.level === 2 ? '<span class="tag tag-pop">VIP</span>' : u.level === 1 ? '<span class="tag tag-ok">สมาชิก</span>' : '<span class="tag tag-mute">ทั่วไป</span>';
    return `<div class="li"><div class="grow"><div class="t">${esc(u.name)} ${lv}${u.banned ? ' <span class="tag tag-bad">ถูกระงับ</span>' : ''}</div>
      <div class="s wb">${esc(u.email)}${u.level ? ' • ' + (u.expiresAt ? 'ถึง ' + fmtDate(u.expiresAt) : 'ตลอดชีพ') : ''} • ซื้อแยก ${u.owned.length} รายการ${u.birth ? ' • เกิด ' + esc(u.birth.slice(8) + '/' + u.birth.slice(5, 7)) : ''}</div></div>
      <div class="acts"><button class="btn btn-soft btn-sm" type="button" data-user="${esc(u.id)}">จัดการ</button></div></div>`;
  }
  function drawUsers() {
    const q = st.q.trim().toLowerCase();
    const mon = String(new Date().getMonth() + 1).padStart(2, '0');
    const rows = st.users.filter((u) => (!q || (u.name + ' ' + u.email).toLowerCase().includes(q)) && (!st.bm || (u.birth && u.birth.slice(5, 7) === mon)));
    $('#uList').innerHTML = rows.length ? rows.map(userRow).join('') : '<div class="empty">ไม่พบสมาชิก</div>';
  }
  async function openUser(id) {
    const u = st.users.find((x) => x.id === id);
    if (!u) return;
    if (!st.data) st.data = await A('/admin/data');
    const { plans, products } = st.data;
    const ownedNames = u.owned.map((pid) => { const p = products.find((x) => x.id === pid); return p ? { id: pid, t: p.title } : { id: pid, t: '(รายการที่ลบแล้ว)' }; });
    const b = modal(`<h3 class="mh">${esc(u.name)}</h3>
      <dl class="kv"><dt>อีเมล</dt><dd class="sel">${esc(u.email)}</dd><dt>โทร</dt><dd>${esc(u.phone || '-')}</dd><dt>LINE</dt><dd>${esc(u.line || '-')}</dd><dt>วันเกิด</dt><dd>${esc(u.birth ? fmtDate(new Date(u.birth + 'T00:00:00').getTime()) : '-')}</dd><dt>สมัครเมื่อ</dt><dd>${esc(fmtDate(u.createdAt))}</dd><dt>ยอมรับข้อกำหนด</dt><dd>${u.consentV ? esc(u.consentV) + ' • ' + esc(fmtDT(u.consentAt)) + (u.mkt ? ' • รับข่าวสาร' : ' • ไม่รับข่าวสาร') : 'ยังไม่ยอมรับ'}</dd>
      <dt>สถานะ</dt><dd>${u.level === 2 ? 'VIP' : u.level === 1 ? 'สมาชิก' : 'ทั่วไป'}${u.level ? ' • ' + (u.expiresAt ? 'ถึง ' + fmtDate(u.expiresAt) : 'ตลอดชีพ') : ''}</dd></dl>
      <div class="sep"></div><h4>เปิดสิทธิ์สมาชิกให้</h4>
      <div class="row" style="margin:8px 0 14px"><select class="inp grow" id="gPlan">${plans.map((p) => `<option value="${esc(p.id)}">${esc(p.name)} (฿${money(p.price)})</option>`).join('')}</select>
      <button class="btn btn-primary" type="button" id="gBtn">เปิดสิทธิ์</button><button class="btn btn-danger" type="button" id="rvBtn">ยกเลิกสิทธิ์สมาชิก</button></div>
      <h4>ระบบที่ซื้อแยก</h4>
      <div style="margin:8px 0">${ownedNames.length ? ownedNames.map((x) => `<span class="tag" style="margin:0 6px 6px 0">${esc(x.t)} <button type="button" class="linkbtn" data-take="${esc(x.id)}" aria-label="ถอนสิทธิ์">✕</button></span>`).join('') : '<span class="muted sm">ยังไม่มี</span>'}</div>
      <div class="row" style="margin-bottom:14px"><select class="inp grow" id="gProd">${products.map((p) => `<option value="${esc(p.id)}">${esc(p.title)}</option>`).join('')}</select><button class="btn btn-soft" type="button" id="gpBtn">มอบให้</button></div>
      <div class="sep"></div>
      <div class="row" style="margin-top:12px"><button class="btn btn-ghost" type="button" id="rsBtn">รีเซ็ตรหัสผ่าน</button>
      ${u.seller && u.seller.on ? `<button class="btn ${u.seller.locked ? 'btn-soft' : 'btn-danger'}" type="button" id="slBtn">${u.seller.locked ? 'ปลดล็อกผู้ขาย' : 'ล็อกผู้ขาย'}</button>` : ''}
      <button class="btn ${u.banned ? 'btn-soft' : 'btn-danger'}" type="button" id="bnBtn">${u.banned ? 'ปลดระงับบัญชี' : 'ระงับบัญชี'}</button></div><div id="uMsg" style="margin-top:12px"></div>`);
    const send = (body, after) => async function () {
      await busy(this, async () => {
        const r = await A('/admin/user', { method: 'POST', json: Object.assign({ id: u.id }, body()) });
        const i = st.users.findIndex((x) => x.id === u.id);
        if (i >= 0) st.users[i] = r.user;
        if (r.tempPassword) { $('#uMsg', b).innerHTML = `<div class="panel" style="background:var(--warn-soft)">รหัสผ่านชั่วคราว: <b class="sel">${esc(r.tempPassword)}</b><br><span class="sm">ส่งให้สมาชิกทาง LINE แล้วให้เปลี่ยนรหัสในหน้าสมาชิก (แสดงครั้งเดียว)</span></div>`; toast('รีเซ็ตรหัสผ่านแล้ว'); return; }
        toast('บันทึกแล้ว');
        if (after) after();
        openUser(u.id);
      });
    };
    $('#gBtn', b).addEventListener('click', send(() => ({ action: 'grant', planId: $('#gPlan', b).value })));
    $('#rvBtn', b).addEventListener('click', function () { if (confirm('ยกเลิกสิทธิ์สมาชิกของคนนี้?')) send(() => ({ action: 'revoke' })).call(this); });
    $('#gpBtn', b).addEventListener('click', send(() => ({ action: 'giveProduct', productId: $('#gProd', b).value })));
    $('#rsBtn', b).addEventListener('click', function () { if (confirm('สร้างรหัสผ่านชั่วคราวใหม่ให้สมาชิกคนนี้? รหัสเดิมจะใช้ไม่ได้')) send(() => ({ action: 'reset' })).call(this); });
    $('#bnBtn', b).addEventListener('click', send(() => ({ action: u.banned ? 'unban' : 'ban' })));
    const slb = $('#slBtn', b); if (slb) slb.addEventListener('click', send(() => ({ action: u.seller.locked ? 'unlockSeller' : 'lockSeller' })));
    $$('[data-take]', b).forEach((t) => t.addEventListener('click', send(() => ({ action: 'takeProduct', productId: t.dataset.take }))));
  }

  /* ---------- เว็บที่ขาย ---------- */
  async function tProducts(pane) {
    st.data = await A('/admin/data');
    const list = st.data.products;
    pane.innerHTML = `<div class="toolbar"><span class="muted">${list.length} รายการ</span><button class="btn btn-primary" type="button" data-act="newProd">+ เพิ่มเว็บ/ระบบ</button></div>
      ${list.length ? `<div class="list">${list.map((p, i) => `<div class="li">
        ${p.images[0] ? `<img class="thumb-sm" src="${esc(p.images[0])}" alt="">` : '<span class="thumb-sm"></span>'}
        <div class="grow"><div class="t">${esc(p.title)} <span class="tag ${p.status === 'published' ? 'tag-ok' : 'tag-mute'}">${p.status === 'published' ? 'เผยแพร่' : 'ฉบับร่าง'}</span></div>
        <div class="s">${esc(p.category || '-')} • ${p.images.length} ภาพ • ${p.pkgType === 'none' ? 'ยังไม่มีแพ็กเกจ' : p.pkgType === 'file' ? 'ไฟล์ ' + esc(p.pkgName) : 'ลิงก์ดาวน์โหลด'} • ${['ซื้อแยกเท่านั้น', 'สมาชิกโหลดฟรี', 'VIP โหลดฟรี'][p.minLevel]}${p.priceNum ? ' • ฿' + money(p.priceNum) : ''}</div></div>
        <div class="acts"><button class="btn btn-ghost btn-sm" type="button" data-mv="${esc(p.id)}|-1" ${i === 0 ? 'disabled' : ''} aria-label="เลื่อนขึ้น">↑</button><button class="btn btn-ghost btn-sm" type="button" data-mv="${esc(p.id)}|1" ${i === list.length - 1 ? 'disabled' : ''} aria-label="เลื่อนลง">↓</button>
        <button class="btn btn-soft btn-sm" type="button" data-edit="${esc(p.id)}">แก้ไข</button></div></div>`).join('')}</div>` : '<div class="empty">ยังไม่มีรายการ กด “เพิ่มเว็บ/ระบบ” เพื่อเริ่มต้น</div>'}`;
  }

  function prodForm(p) {
    const isNew = !p;
    p = p || { title: '', category: '', price: '', priceNum: 0, description: '', features: '', images: [], demo_url: '', status: 'published', minLevel: 1, version: '1.0', pkgType: 'none', pkgLink: '', pkgName: '', pkgSize: 0 };
    let imgs = p.images.slice();
    const b = modal(`<h3 class="mh">${isNew ? 'เพิ่มเว็บ/ระบบใหม่' : 'แก้ไข: ' + esc(p.title)}</h3>
      <form id="pF" class="stack">
        <label class="field">ชื่อเว็บ/ระบบ<input name="title" maxlength="150" required value="${esc(p.title)}"></label>
        <div class="two"><label class="field">หมวดหมู่<input name="category" maxlength="60" placeholder="เช่น ร้านค้า, จองห้อง" value="${esc(p.category)}"></label>
        <label class="field">เวอร์ชัน<input name="version" maxlength="20" value="${esc(p.version)}"></label></div>
        <label class="field">คำอธิบาย<textarea name="description" maxlength="3000">${esc(p.description)}</textarea></label>
        <label class="field">จุดเด่น (1 บรรทัด = 1 ข้อ)<textarea name="features" maxlength="3000">${esc(p.features)}</textarea></label>
        <div><div class="muted sm" style="font-weight:500;margin-bottom:6px">ภาพตัวอย่างการทำงาน (แนะนำ 4–6 ภาพ เรียงจากบนลงล่าง)</div>
        <div class="thumbs" id="thumbs"></div>
        <label class="drop"><input type="file" id="imgIn" accept="image/*" multiple><span>+ เลือกรูป (เลือกได้หลายรูป)</span></label></div>
        <div class="sep"></div>
        <div class="two"><label class="field">ข้อความราคาที่แสดง<input name="price" maxlength="100" placeholder="เช่น เริ่มต้น 4,900 บาท" value="${esc(p.price)}"></label>
        <label class="field">ราคาขายแยก (บาท, 0 = ไม่ขายแยก)<input name="priceNum" type="number" min="0" step="1" inputmode="numeric" value="${esc(p.priceNum)}"></label></div>
        <label class="field">ใครดาวน์โหลดได้ฟรี<select name="minLevel"><option value="0">ไม่มี (ต้องซื้อแยกเท่านั้น)</option><option value="1">สมาชิกทุกแพ็กเกจ</option><option value="2">เฉพาะ VIP</option></select></label>
        <label class="field">ลิงก์เว็บตัวอย่างจริง (ถ้ามี)<input name="demo_url" type="url" maxlength="500" placeholder="https://" value="${esc(p.demo_url)}"></label>
        <div class="sep"></div>
        <label class="field">แพ็กเกจให้ดาวน์โหลด<select name="pkgType" id="pkgType"><option value="none">ยังไม่มี</option><option value="file">อัปโหลดไฟล์ (.zip ไม่เกิน 4 MB)</option><option value="link">ใช้ลิงก์ (Google Drive, Dropbox ฯลฯ)</option></select></label>
        <div id="pkgFile" hidden class="stack">${p.pkgType === 'file' && p.pkgName ? `<p class="sm">ไฟล์ปัจจุบัน: <b>${esc(p.pkgName)}</b> (${fmtSize(p.pkgSize)}) เลือกไฟล์ใหม่เพื่อแทนที่</p>` : ''}
          <label class="drop"><input type="file" id="pkgIn"><span id="pkgTxt">เลือกไฟล์แพ็กเกจ</span></label></div>
        <label class="field" id="pkgLinkF" hidden>ลิงก์ดาวน์โหลด<input name="pkgLink" maxlength="600" placeholder="https://" value="${esc(p.pkgLink)}"></label>
        <p class="hint">ลิงก์/ไฟล์จะเปิดให้เฉพาะคนที่มีสิทธิ์เท่านั้น ไม่แสดงบนหน้าสาธารณะ</p>
        <label class="field">สถานะ<select name="status"><option value="published">เผยแพร่บนหน้าเว็บ</option><option value="draft">ฉบับร่าง (ซ่อนไว้)</option></select></label>
        <p class="err" id="pErr" role="alert"></p>
        <div class="row"><button class="btn btn-primary grow" type="submit">บันทึก</button>${isNew ? '' : '<button class="btn btn-danger" type="button" id="delBtn">ลบรายการนี้</button>'}</div>
      </form>`);
    const f = $('#pF', b);
    f.minLevel.value = String(p.minLevel); f.pkgType.value = p.pkgType; f.status.value = p.status;
    const syncPkg = () => { $('#pkgFile', b).hidden = f.pkgType.value !== 'file'; $('#pkgLinkF', b).hidden = f.pkgType.value !== 'link'; };
    f.pkgType.addEventListener('change', syncPkg); syncPkg();
    $('#pkgIn', b).addEventListener('change', (e) => { const x = e.target.files[0]; $('#pkgTxt', b).textContent = x ? x.name + ' (' + fmtSize(x.size) + ')' : 'เลือกไฟล์แพ็กเกจ'; });

    const drawThumbs = () => {
      $('#thumbs', b).innerHTML = imgs.map((u, i) => `<div class="thumb"><span class="no">${i + 1}</span><img src="${esc(u)}" alt=""><div class="tb"><button type="button" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="ย้ายซ้าย">←</button><button type="button" data-i="${i}" data-d="1" ${i === imgs.length - 1 ? 'disabled' : ''} aria-label="ย้ายขวา">→</button><button type="button" data-i="${i}" data-d="x" aria-label="ลบรูป">✕</button></div></div>`).join('');
    };
    drawThumbs();
    $('#thumbs', b).addEventListener('click', (e) => {
      const t = e.target.closest('button[data-i]'); if (!t) return;
      const i = +t.dataset.i;
      if (t.dataset.d === 'x') imgs.splice(i, 1);
      else { const j = i + +t.dataset.d; [imgs[i], imgs[j]] = [imgs[j], imgs[i]]; }
      drawThumbs();
    });
    $('#imgIn', b).addEventListener('change', async (e) => {
      const files = Array.from(e.target.files).slice(0, 12 - imgs.length);
      const err = $('#pErr', b); err.textContent = '';
      for (const file of files) {
        try {
          if (imgs.length >= 12) { err.textContent = 'ใส่ได้สูงสุด 12 ภาพ'; break; }
          const blob = await resizeImage(file, 1200, 0.82);
          const r = await A('/admin/upload', { method: 'POST', body: blob, contentType: 'image/jpeg' });
          imgs.push(r.url); drawThumbs();
        } catch (ex) { err.textContent = ex.message; }
      }
      e.target.value = '';
    });
    const del = $('#delBtn', b);
    if (del) del.addEventListener('click', function () {
      if (!confirm('ลบ “' + p.title + '” ถาวร รวมรูปและไฟล์แพ็กเกจ?')) return;
      busy(this, async () => { await A('/admin/product/delete', { method: 'POST', json: { id: p.id } }); toast('ลบแล้ว'); closeMod(); render(); });
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('button[type=submit]', f), err = $('#pErr', b);
      err.textContent = '';
      const fd = Object.fromEntries(new FormData(f).entries());
      const file = $('#pkgIn', b).files[0];
      if (fd.pkgType === 'file' && file && file.size > 4 * 1024 * 1024) { err.textContent = 'ไฟล์ใหญ่เกิน 4 MB กรุณาใช้ตัวเลือก “ใช้ลิงก์” แทน'; return; }
      if (fd.pkgType === 'file' && !file && !(p.pkgType === 'file' && p.pkgName)) { err.textContent = 'กรุณาเลือกไฟล์แพ็กเกจ หรือเปลี่ยนเป็น “ยังไม่มี”'; return; }
      btn.disabled = true; btn.textContent = 'กำลังบันทึก…';
      try {
        const r = await A('/admin/product', { method: 'POST', json: Object.assign({}, fd, { id: p.id || '', images: imgs, priceNum: Number(fd.priceNum) || 0, minLevel: Number(fd.minLevel) }) });
        if (fd.pkgType === 'file' && file) {
          btn.textContent = 'กำลังอัปโหลดไฟล์…';
          await A('/admin/package?pid=' + encodeURIComponent(r.id) + '&name=' + encodeURIComponent(file.name), { method: 'POST', body: file, contentType: 'application/octet-stream' });
        }
        toast('บันทึกแล้ว'); closeMod(); render();
      } catch (ex) { err.textContent = ex.message; btn.disabled = false; btn.textContent = 'บันทึก'; }
    });
  }

  async function moveProd(id, d) {
    const ids = st.data.products.map((p) => p.id);
    const i = ids.indexOf(id), j = i + d;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await A('/admin/reorder', { method: 'POST', json: { ids } });
    render();
  }

  /* ---------- แพ็กเกจสมาชิก ---------- */
  async function tPlans(pane) {
    st.data = await A('/admin/data');
    const plans = st.data.plans;
    pane.innerHTML = `<p class="muted">แก้ไขราคาและสิทธิ์ของแพ็กเกจที่แสดงบนหน้าแรก จำนวนวัน 0 = ตลอดชีพ ราคาที่สมาชิกจ่ายคำนวณจากที่นี่เท่านั้น</p>
      <form id="plF" class="stack">${plans.map(planEd).join('')}
      <p class="err" id="plErr" role="alert"></p>
      <div class="row"><button class="btn btn-ghost" type="button" data-act="addPlan">+ เพิ่มแพ็กเกจ</button><button class="btn btn-primary" type="submit">บันทึกแพ็กเกจ</button></div></form>`;
  }
  function planEd(p, i) {
    return `<div class="plan-ed" data-plan>
      <div class="two"><label class="field">รหัส (a-z, 0-9, -)<input data-k="id" value="${esc(p.id)}" maxlength="20" required></label><label class="field">ชื่อแพ็กเกจ<input data-k="name" value="${esc(p.name)}" maxlength="40" required></label></div>
      <div class="two"><label class="field">ราคา (บาท)<input data-k="price" type="number" min="0" value="${esc(p.price)}" required></label><label class="field">จำนวนวัน (0 = ตลอดชีพ)<input data-k="days" type="number" min="0" step="1" value="${esc(p.days)}" required></label></div>
      <div class="two"><label class="field">ระดับสิทธิ์<select data-k="level"><option value="1" ${p.level === 1 ? 'selected' : ''}>สมาชิก (โหลดระบบระดับสมาชิก)</option><option value="2" ${p.level === 2 ? 'selected' : ''}>VIP (โหลดได้ทุกระบบ)</option></select></label><label class="field">ป้ายกำกับ (เช่น คุ้มที่สุด)<input data-k="badge" value="${esc(p.badge)}" maxlength="20"></label></div>
      <div class="two"><label class="field">โพสขายได้ต่อเดือน (0 = ไม่จำกัด)<input data-k="postLimit" type="number" min="0" value="${esc(p.postLimit == null ? (p.level === 2 ? 0 : 6) : p.postLimit)}"></label><label class="field">ซื้อ/ดาวน์โหลดได้ต่อเดือน (0 = ไม่จำกัด)<input data-k="buyLimit" type="number" min="0" value="${esc(p.buyLimit == null ? (p.level === 2 ? 0 : 6) : p.buyLimit)}"></label></div>
      <label class="field">สิทธิ์ที่ได้ (1 บรรทัด = 1 ข้อ)<textarea data-k="perks">${esc((p.perks || []).join('\n'))}</textarea></label>
      <div><button class="btn btn-danger btn-sm" type="button" data-rmplan>ลบแพ็กเกจนี้</button></div></div>`;
  }
  function readPlans() {
    return $$('[data-plan]').map((el) => {
      const g = (k) => el.querySelector('[data-k=' + k + ']').value;
      return { id: g('id'), name: g('name'), price: Number(g('price')), days: Number(g('days')), level: Number(g('level')), badge: g('badge'), postLimit: Number(g('postLimit')), buyLimit: Number(g('buyLimit')), perks: g('perks').split('\n') };
    });
  }

  /* ---------- ตลาดผู้ขาย ---------- */
  async function tMarket(pane) {
    const [iv, sp, kc] = await Promise.all([A('/admin/invoices'), A('/admin/sellerposts'), A('/admin/kyc')]);
    st.kyc = kc.items;
    pane.innerHTML = `<div class="box" style="margin-bottom:20px"><h2>ยืนยันตัวผู้ขาย (รอตรวจ ${kc.items.length})</h2>
      ${kc.items.length ? `<div class="list">${kc.items.map((x) => `<div class="li"><div class="grow"><div class="t">${esc(x.fullName)}</div><div class="s">${esc(x.email)} • ส่งเมื่อ ${esc(fmtDT(x.submittedAt))}</div></div><div class="acts"><button class="btn btn-primary btn-sm" type="button" data-kyc="${esc(x.id)}">ตรวจสอบ</button></div></div>`).join('')}</div>` : '<div class="empty">ไม่มีคำขอที่รอตรวจ</div>'}
      <p class="hint">รูปเอกสารจะถูกลบอัตโนมัติทันทีที่คุณกดอนุมัติหรือไม่อนุมัติ ผู้ขายที่ยังไม่ผ่านจะเปิดรับออเดอร์ไม่ได้ (ปิดเงื่อนไขได้ที่ตั้งค่า)</p></div>
    <div class="box"><h2>บิลค่าธรรมเนียมผู้ขาย</h2>
      <div class="row" style="margin-bottom:10px"><button class="btn btn-soft btn-sm" type="button" data-mk="bill">ออกบิล/ตรวจค้างชำระตอนนี้</button></div>
      ${iv.invoices.length ? `<div class="list">${iv.invoices.map((v) => `<div class="li"><div class="grow"><div class="t">${esc(v.name)} • ${esc(v.month)}</div><div class="s">${esc(v.email)} • ยอดขาย ฿${money(v.sales)} (${v.count}) • ค่าธรรมเนียม ฿${money(v.fee)} • ครบกำหนด ${esc(fmtDate(v.dueAt))}</div></div>
        <span class="tag ${v.status === 'paid' ? 'tag-ok' : 'tag-bad'}">${v.status === 'paid' ? 'ชำระแล้ว' : 'ค้างชำระ'}</span>${v.locked ? '<span class="tag tag-bad">ถูกล็อก</span>' : ''}</div>`).join('')}</div>` : '<div class="empty">ยังไม่มีบิล</div>'}
      <p class="hint">ผู้ขายชำระบิลผ่านออเดอร์ประเภท "ค่าธรรมเนียมผู้ขาย" ในแท็บออเดอร์ เมื่ออนุมัติ ระบบจะปลดล็อกให้อัตโนมัติ</p></div>
      <div class="box" style="margin-top:20px"><h2>โพสของผู้ขาย (${sp.posts.length})</h2>
      ${sp.posts.length ? `<div class="list">${sp.posts.map((p) => `<div class="li"><div class="grow"><div class="t">${esc(p.title)} <span class="tag ${p.status === 'published' ? 'tag-ok' : 'tag-mute'}">${p.status === 'published' ? 'แสดงอยู่' : 'ซ่อน'}</span>${p.reports ? ` <span class="tag tag-bad">ถูกรายงาน ${p.reports}</span>` : ''}</div>
        <div class="s">${esc(p.ownerName)} • ${esc(p.ownerEmail)} • ${p.priceNum ? '฿' + money(p.priceNum) : 'ฟรี'} • ${esc(fmtDate(p.created_at))}</div></div>
        <div class="acts"><button class="btn btn-ghost btn-sm" type="button" data-mk="${p.status === 'published' ? 'hide' : 'show'}:${esc(p.id)}">${p.status === 'published' ? 'ซ่อน' : 'แสดง'}</button><button class="btn btn-danger btn-sm" type="button" data-mk="delete:${esc(p.id)}">ลบ</button></div></div>`).join('')}</div>` : '<div class="empty">ยังไม่มีโพสจากผู้ขาย</div>'}</div>`;
  }

  /* ---------- ตั้งค่า ---------- */
  async function tSettings(pane) {
    await tSettings0(pane);
    pane.insertAdjacentHTML('beforeend', `<div class="box" style="margin-top:20px"><h2>สำรองและกู้คืนข้อมูล</h2>
      <p class="hint">ไฟล์สำรองรวมสมาชิก ออเดอร์ สินค้า การตั้งค่า (ไม่รวมรูป สลิป และไฟล์แพ็กเกจ) <b>มีข้อมูลส่วนบุคคลและรหัสที่เข้ารหัสแล้ว เก็บเป็นความลับ</b> แนะนำให้ดาวน์โหลดทุกสัปดาห์และเก็บไว้ในที่ปลอดภัย</p>
      <div class="row" style="margin:10px 0"><button class="btn btn-soft btn-sm" type="button" id="bkBtn">ดาวน์โหลดไฟล์สำรอง</button></div>
      <div class="sep"></div><h3>กู้คืนจากไฟล์สำรอง</h3>
      <p class="hint">เขียนทับข้อมูลที่มีคีย์ตรงกัน ไม่ลบข้อมูลที่ไม่อยู่ในไฟล์ ใช้เมื่อข้อมูลเสียหายเท่านั้น</p>
      <div class="two"><label class="field">ไฟล์สำรอง (.json)<input type="file" id="rsFile" accept="application/json,.json"></label>
      <label class="field">พิมพ์ RESTORE เพื่อยืนยัน<input id="rsConf" autocomplete="off" placeholder="RESTORE"></label></div>
      <button class="btn btn-danger btn-sm" type="button" id="rsBtn">กู้คืนข้อมูล</button></div>`);
  }
  async function tSettings0(pane) {
    st.data = await A('/admin/data');
    const s = st.data.settings;
    const row = (k, label, extra) => `<label class="field">${label}<input name="${k}" value="${esc(s[k])}" maxlength="1000" ${extra || ''}></label>`;
    pane.innerHTML = `<form id="sF" class="box">
      <h2>ข้อมูลหน้าเว็บ</h2>
      <div class="two">${row('siteName', 'ชื่อเว็บ/แบรนด์')}${row('footer', 'ข้อความท้ายเว็บ')}</div>
      ${row('heroTitle', 'หัวข้อใหญ่หน้าแรก')}${row('heroSub', 'คำอธิบายใต้หัวข้อ')}
      <div class="two">${row('phone', 'เบอร์โทร')}${row('email', 'อีเมลติดต่อ')}</div>
      ${row('lineId', 'LINE ID (ขึ้นต้นด้วย @)')}
      <div class="two">${row('legalName', 'ชื่อผู้ให้บริการตามกฎหมาย (ชื่อ-สกุล/ชื่อบริษัท) ใช้ในข้อกำหนด/PDPA')}${row('legalAddress', 'ที่อยู่ผู้ให้บริการ (แสดงในข้อกำหนด/PDPA)')}</div>
      <div class="sep"></div><h2>บัญชีรับเงิน</h2>
      ${row('promptpayId', 'เลขพร้อมเพย์ (เบอร์มือถือ 10 หลัก หรือเลขบัตรประชาชน/เลขนิติบุคคล 13 หลัก)', 'inputmode="numeric"')}
      <div class="two">${row('accountName', 'ชื่อบัญชี (แสดงให้ผู้โอนตรวจสอบ)')}${row('bankInfo', 'บัญชีธนาคารสำรอง (ถ้ามี)')}</div>
      <p class="hint">ตรวจเลขพร้อมเพย์ให้ถูกต้อง เพราะเงินจากลูกค้าจะเข้าบัญชีนี้ทันที</p>
      <div class="sep"></div><h2>ตลาดผู้ขาย: ค่าธรรมเนียมและโควตา</h2>
      <div class="two">${row('feeFree', 'ค่าธรรมเนียมผู้ขาย ไม่สมัครสมาชิก (% ของยอดขาย)', 'type="number" min="0" max="30" step="0.5"')}${row('feeL1', 'ค่าธรรมเนียม สมาชิกรายเดือน (%)', 'type="number" min="0" max="30" step="0.5"')}</div>
      <div class="two">${row('feeL2', 'ค่าธรรมเนียม VIP (%)', 'type="number" min="0" max="30" step="0.5"')}${row('lockDays', 'ล็อกบัญชีผู้ขายเมื่อบิลค้างเกิน (วัน, 7–60)', 'type="number" min="7" max="60"')}</div>
      <div class="two">${row('freePosts', 'ผู้ไม่สมัคร: โพสขายได้ต่อเดือน', 'type="number" min="0"')}${row('freeBuys', 'ผู้ไม่สมัคร: ซื้อ/ดาวน์โหลดได้ต่อเดือน', 'type="number" min="0"')}</div>
      <p class="hint">ผู้ซื้อจ่ายเงินตรงถึงผู้ขาย ระบบคิดค่าธรรมเนียมจากยอดที่ผู้ขายกดยืนยันว่าได้รับเงิน และออกบิลวันที่ 1 ของเดือนถัดไป</p>
      <div class="sep"></div><h2>ธีมเทศกาล คริสต์มาส &amp; ปีใหม่ 2027</h2>
      <label class="field">หิมะตก ไฟประดับกะพริบ ซานตาครอส กวางเรนเดียร์ ต้นคริสต์มาสและนับถอยหลังปีใหม่บนหน้าแรก<select name="seasonMode">${[['auto', 'อัตโนมัติ (เปิดเอง 1 ธ.ค. 2026 ถึงสิ้นวันที่ 1 ม.ค. 2027)'], ['on', 'เปิดตลอด'], ['off', 'ปิด']].map(([v, n]) => `<option value="${v}" ${(s.seasonMode || 'auto') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <p class="hint">ดูตัวอย่างโดยเปิดหน้าแรกด้วย ?season=on ผู้ที่เปิดโหมดลดการเคลื่อนไหวในเครื่องจะไม่เห็นหิมะ</p>
      <div class="sep"></div><h2>ความปลอดภัยของตลาดผู้ขาย</h2>
      <label class="field">ผู้ขายต้องยืนยันตัวตนก่อนเปิดรับออเดอร์<select name="sellerVerify">${[['on', 'เปิด (แนะนำ)'], ['off', 'ปิด (ผู้ขายขายได้ทันทีโดยไม่ตรวจ)']].map(([v, n]) => `<option value="${v}" ${(s.sellerVerify || 'on') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <div class="sep"></div><h2>ป๊อปอัพหน้าแรก (โปรโมชั่น/ทักทาย)</h2>
      <div class="two"><label class="field">สถานะ<select name="popupOn"><option value="on" ${s.popupOn !== 'off' ? 'selected' : ''}>เปิดใช้งาน</option><option value="off" ${s.popupOn === 'off' ? 'selected' : ''}>ปิด</option></select></label>
      <label class="field">แสดงบ่อยแค่ไหน<select name="popupFreq">${[['session', 'ครั้งเดียวต่อการเปิดเบราว์เซอร์'], ['day', 'วันละครั้ง'], ['always', 'ทุกครั้งที่เข้าหน้าแรก']].map(([v, n]) => `<option value="${v}" ${(s.popupFreq || 'session') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
      <div class="two">${row('popupTag', 'ป้ายเล็กด้านบน (เช่น โปรโมชั่น ลด 20% ถึงสิ้นเดือน) เว้นว่างได้')}${row('popupTitle', 'หัวข้อใหญ่ (เขียนลายมือ)')}</div>
      ${row('popupText', 'ข้อความรายละเอียด')}
      <div class="two">${row('popupBtn', 'ข้อความบนปุ่ม')}${row('popupLink', 'ลิงก์ของปุ่ม (#works, #plans, /sell หรือ https://...)')}</div>
      <div class="field">รูปโปรโมชั่น (ไม่ใส่ก็ได้ ถ้าใส่จะแสดงแทนโลโก้ที่ส่วนบนของป๊อปอัพ)
        <input type="hidden" name="popupImg" id="popImgV" value="${esc(s.popupImg || '')}">
        <div class="row" style="margin-top:8px;align-items:center"><div id="popImgP">${s.popupImg ? `<img src="${esc(s.popupImg)}" alt="" style="width:120px;height:68px;object-fit:cover;border-radius:10px;border:1px solid var(--line)">` : '<span class="muted sm">ยังไม่มีรูป</span>'}</div>
        <label class="btn btn-soft btn-sm" style="cursor:pointer">เลือกรูป<input type="file" id="popImgF" accept="image/*" hidden></label><button class="btn btn-ghost btn-sm" type="button" id="popImgX">ลบรูป</button>
        <a class="btn btn-ghost btn-sm" href="/?popup=preview" target="_blank" rel="noopener">ดูตัวอย่างป๊อปอัพ</a></div></div>
      <p class="hint">กดบันทึกการตั้งค่าก่อน แล้วกด "ดูตัวอย่างป๊อปอัพ" ถ้าแก้ข้อความ ผู้เข้าชมที่เคยปิดไปแล้วจะเห็นป๊อปอัพใหม่อีกครั้ง ถ้าไม่แก้หัวข้อ/ข้อความ ระบบจะแปลข้อความเริ่มต้นตามภาษาของผู้เข้าชม</p>
      <div class="sep"></div><h2>ภาษา</h2>
      <label class="field">ภาษาตั้งต้นของเว็บ<select name="defaultLang">${[['th','ไทย'],['en','English'],['zh','简体中文'],['zh-TW','繁體中文 (台灣)'],['zh-HK','繁體中文 (香港)'],['ko','한국어'],['ja','日本語'],['lo','ລາວ'],['vi','Tiếng Việt'],['my','မြန်မာ'],['ms','Bahasa Melayu (Malaysia)'],['en-SG','English (Singapore)'],['de','Deutsch'],['pl','Polski']].map(([v, n]) => `<option value="${v}" ${(s.defaultLang || 'th') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <p class="hint">ลูกค้าเลือกภาษาเองได้ที่มุมซ้ายบน ถ้าเบราว์เซอร์ของลูกค้าใช้ภาษาที่เรารองรับ เว็บจะเปิดเป็นภาษานั้นก่อน ภาษาตั้งต้นนี้ใช้กับคนที่เบราว์เซอร์ใช้ภาษาอื่น ข้อความที่คุณพิมพ์เอง (ชื่อสินค้า คำอธิบาย แพ็กเกจ) จะแสดงตามที่พิมพ์ ไม่ถูกแปลอัตโนมัติ</p>
      <div class="sep"></div><h2>ระบบกันแคปหน้าจอ</h2>
      <label class="field">สถานะ<select name="shield"><option value="on" ${s.shield !== 'off' ? 'selected' : ''}>เปิด (หน้าจอจะดำเมื่อมีการแคปบนคอมพิวเตอร์)</option><option value="off" ${s.shield === 'off' ? 'selected' : ''}>ปิด</option></select></label>
      <p class="hint">ทำงานได้บนคอมพิวเตอร์เป็นหลัก ส่วนมือถือและการถ่ายรูปหน้าจอด้วยกล้องเว็บไม่สามารถป้องกันได้ จึงมีลายน้ำอีเมลสมาชิกช่วยตามรอย</p>
      <p class="err" id="sErr" role="alert"></p>
      <div><button class="btn btn-primary" type="submit">บันทึกการตั้งค่า</button></div></form>`;
    const pf = $('#popImgF', pane);
    pf.addEventListener('change', async () => {
      const file = pf.files[0]; if (!file) return;
      try {
        const blob = await resizeImage(file, 1000, 0.82);
        const r = await A('/admin/upload', { method: 'POST', body: blob, contentType: 'image/jpeg' });
        $('#popImgV', pane).value = r.url;
        $('#popImgP', pane).innerHTML = `<img src="${esc(r.url)}" alt="" style="width:120px;height:68px;object-fit:cover;border-radius:10px;border:1px solid var(--line)">`;
      } catch (ex) { toast(ex.message, true); }
      pf.value = '';
    });
    $('#popImgX', pane).addEventListener('click', () => { $('#popImgV', pane).value = ''; $('#popImgP', pane).innerHTML = '<span class="muted sm">ยังไม่มีรูป</span>'; });
  }

  /* ---------- บัญชี ---------- */
  const AUD = { login_ok: ['tag-ok', 'เข้าสู่ระบบ'], login_fail: ['tag-bad', 'เข้าสู่ระบบไม่สำเร็จ'], login_locked: ['tag-bad', 'ล็อกการเข้าสู่ระบบ'], '2fa_on': ['tag-ok', 'เปิด 2FA'], '2fa_off': ['tag-warn', 'ปิด 2FA'], logout_all: ['tag-warn', 'ออกทุกอุปกรณ์'], password: ['tag-warn', 'เปลี่ยนรหัสผ่าน'], admin: ['', 'การจัดการ'] };
  async function tSecurity(pane) {
    const d = await A('/admin/security');
    pane.innerHTML = `<div class="box"><h2>ยืนยันตัวตน 2 ขั้นตอน (2FA)</h2>
        <p>สถานะ: <span class="tag ${d.twoFa ? 'tag-ok' : 'tag-warn'}">${d.twoFa ? 'เปิดอยู่' : 'ยังไม่เปิด'}</span>${d.twoFaBypass ? ' <span class="tag tag-bad">ถูกปิดชั่วคราวด้วย ADMIN_DISABLE_2FA</span>' : ''}</p>
        <p class="muted sm">เมื่อเปิด ต่อให้มีคนรู้รหัสผ่านก็เข้าหลังร้านไม่ได้ ถ้าไม่มีรหัส 6 หลักจากมือถือของคุณ แนะนำให้เปิดทันที</p>
        <div id="tfa"></div>
        <div class="row">${d.twoFa ? '<button class="btn btn-danger btn-sm" type="button" id="tfaOff">ปิด 2FA</button>' : '<button class="btn btn-primary btn-sm" type="button" id="tfaOn">เริ่มตั้งค่า 2FA</button>'}
        <button class="btn btn-ghost btn-sm" type="button" id="outAll">ออกจากระบบทุกอุปกรณ์</button></div>
        <p class="hint">ถ้าทำมือถือหาย: ใน Netlify เพิ่มตัวแปร ADMIN_DISABLE_2FA = 1 แล้ว Deploy ใหม่ เพื่อเข้าหลังร้านแล้วตั้ง 2FA ใหม่ จากนั้นลบตัวแปรนี้ออก</p></div>
      <div class="box" style="margin-top:20px"><h2>บันทึกเหตุการณ์ล่าสุด</h2>
        ${d.log.length ? `<div class="list">${d.log.map((x) => { const [c, n] = AUD[x.a] || ['', x.a]; return `<div class="li"><div class="grow"><div class="t"><span class="tag ${c}">${esc(n)}</span> ${esc(x.d)}</div><div class="s">${esc(fmtDT(x.t))} • IP ${esc(x.ip)}</div></div></div>`; }).join('')}</div>` : '<div class="empty">ยังไม่มีบันทึก</div>'}
        <p class="hint">ถ้าเห็น "เข้าสู่ระบบไม่สำเร็จ" จาก IP ที่ไม่ใช่ของคุณซ้ำ ๆ ให้เปลี่ยนรหัสผ่านและเปิด 2FA</p></div>`;
    const swap = (r) => { if (r.token) U.setToken('admin', r.token); };
    const on = $('#tfaOn', pane);
    if (on) on.addEventListener('click', () => busy(on, async () => {
      const r = await A('/admin/2fa/setup', { method: 'POST', json: {} });
      let qr = ''; try { qr = PromptPay.svg(r.uri); } catch (e) { qr = ''; }
      $('#tfa', pane).innerHTML = `<div class="stack" style="max-width:360px;margin:12px 0">${qr ? `<div class="qr">${qr}</div>` : ''}
        <p class="sm">1) สแกน QR ด้วยแอป Authenticator หรือพิมพ์รหัสนี้เอง:<br><b class="sel wb">${esc(r.secret)}</b></p>
        <label class="field">2) กรอกรหัส 6 หลักที่แอปแสดง<input id="tfaCode" inputmode="numeric" maxlength="6" style="letter-spacing:.3em;text-align:center"></label>
        <button class="btn btn-primary" type="button" id="tfaGo">ยืนยันและเปิดใช้</button></div>`;
      $('#tfaGo', pane).addEventListener('click', function () { busy(this, async () => { swap(await A('/admin/2fa/enable', { method: 'POST', json: { code: $('#tfaCode', pane).value } })); toast('เปิด 2FA แล้ว'); render(); }); });
    }));
    const off = $('#tfaOff', pane);
    if (off) off.addEventListener('click', () => {
      $('#tfa', pane).innerHTML = `<div class="stack" style="max-width:360px;margin:12px 0"><label class="field">รหัสผ่านแอดมิน<input type="password" id="offPw" autocomplete="current-password"></label>
        <label class="field">รหัส 6 หลักปัจจุบัน<input id="offCode" inputmode="numeric" maxlength="6"></label><button class="btn btn-danger" type="button" id="offGo">ยืนยันปิด 2FA</button></div>`;
      $('#offGo', pane).addEventListener('click', function () { busy(this, async () => { swap(await A('/admin/2fa/disable', { method: 'POST', json: { password: $('#offPw', pane).value, code: $('#offCode', pane).value } })); toast('ปิด 2FA แล้ว'); render(); }); });
    });
    $('#outAll', pane).addEventListener('click', function () { if (confirm('ออกจากระบบทุกอุปกรณ์ (รวมถึงเครื่องอื่นที่เปิดหลังร้านอยู่)? เครื่องนี้จะยังอยู่ในระบบ')) busy(this, async () => { swap(await A('/admin/logout-all', { method: 'POST', json: {} })); toast('ออกจากระบบทุกอุปกรณ์แล้ว'); render(); }); });
  }

  async function tAccount(pane) {
    st.data = await A('/admin/data');
    pane.innerHTML = `<form id="aF" class="box" style="max-width:480px"><h2>เปลี่ยนรหัสผ่านแอดมิน</h2>
      <p class="muted sm">อีเมลแอดมิน: ${esc(st.data.email)} — ควรเปลี่ยนรหัสผ่านเริ่มต้นทันที</p>
      <label class="field">รหัสผ่านเดิม<input type="password" name="oldPassword" autocomplete="current-password" required></label>
      <label class="field">รหัสผ่านใหม่ (อย่างน้อย 10 ตัว ควรยาวและไม่ซ้ำกับที่อื่น)<input type="password" name="newPassword" autocomplete="new-password" minlength="10" required></label>
      <p class="err" role="alert"></p><button class="btn btn-primary" type="submit">เปลี่ยนรหัสผ่าน</button></form>`;
  }

  /* ---------- events ---------- */
  async function openKyc(id) {
    const x = (st.kyc || []).find((y) => y.id === id);
    if (!x) return;
    const b = modal(`<h3 class="mh">ตรวจสอบตัวตนผู้ขาย</h3>
      <dl class="kv"><dt>ชื่อที่ผู้ขายกรอก</dt><dd><b>${esc(x.fullName)}</b></dd><dt>ชื่อบัญชีรับเงิน</dt><dd><b>${esc(x.accName || '-')}</b></dd><dt>พร้อมเพย์</dt><dd>${esc(x.pp || '-')}</dd><dt>ธนาคาร</dt><dd>${esc(x.bankName ? x.bankName + ' ' + x.bankNo : '-')}</dd><dt>บัญชีสมาชิก</dt><dd>${esc(x.name)} • ${esc(x.email)}</dd></dl>
      <p class="hint">ตรวจให้ครบ: 1) ชื่อบนบัตร = ชื่อที่กรอก = ชื่อบัญชีรับเงิน 2) บัตรชัดเจน ไม่ตัดต่อ ไม่หมดอายุ 3) หลักฐานบัญชีมีเลขบัญชี/พร้อมเพย์ตรงกับที่ผู้ขายตั้งไว้</p>
      <div class="muted" id="kyId">กำลังโหลดรูปบัตร…</div><div class="muted" id="kyBk" style="margin-top:10px">กำลังโหลดหลักฐานบัญชี…</div>
      <label class="field" style="margin-top:14px">เหตุผล (จำเป็นเมื่อไม่อนุมัติ จะแสดงให้ผู้ขายเห็น)<input id="kyNote" maxlength="200"></label>
      <div class="row" style="margin-top:14px"><button class="btn btn-primary grow" type="button" id="kyOk">อนุมัติ</button><button class="btn btn-danger grow" type="button" id="kyNo">ไม่อนุมัติ</button></div>`);
    for (const [kind, box] of [['id', 'kyId'], ['bank', 'kyBk']]) {
      try {
        const res = await A('/admin/kyc/file?uid=' + encodeURIComponent(id) + '&kind=' + kind, { raw: true });
        $('#' + box, b).innerHTML = `<img class="slip-img" src="${URL.createObjectURL(await res.blob())}" alt="">`;
      } catch (e) { $('#' + box, b).textContent = e.message; }
    }
    const decide = (approve) => async function () {
      const note = $('#kyNote', b).value.trim();
      if (!approve && !note) { toast('กรุณาใส่เหตุผลที่ไม่อนุมัติ', true); return; }
      this.disabled = true;
      try { await A('/admin/kyc/decide', { method: 'POST', json: { uid: id, approve, note } }); toast(approve ? 'อนุมัติแล้ว' : 'ปฏิเสธแล้ว'); closeMod(); render(); }
      catch (e) { toast(e.message, true); this.disabled = false; }
    };
    $('#kyOk', b).addEventListener('click', decide(true));
    $('#kyNo', b).addEventListener('click', decide(false));
  }

  document.addEventListener('click', async (e) => {
    const k = e.target.closest('[data-kyc]');
    if (k) { openKyc(k.dataset.kyc); return; }
    if (e.target.id === 'bkBtn') {
      e.target.disabled = true;
      try {
        const res = await A('/admin/backup', { raw: true });
        const blob = await res.blob(), a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'getwebpak-backup-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(a); a.click(); a.remove(); toast('ดาวน์โหลดไฟล์สำรองแล้ว เก็บไว้ในที่ปลอดภัย');
      } catch (ex) { toast(ex.message, true); }
      e.target.disabled = false; return;
    }
    if (e.target.id === 'rsBtn') {
      const f = $('#rsFile').files[0];
      if (!f) { toast('กรุณาเลือกไฟล์สำรอง', true); return; }
      if ($('#rsConf').value.trim() !== 'RESTORE') { toast('พิมพ์ RESTORE เพื่อยืนยัน', true); return; }
      if (!confirm('ยืนยันกู้คืนข้อมูลจากไฟล์นี้? ข้อมูลที่ตรงกันจะถูกเขียนทับ')) return;
      e.target.disabled = true;
      try {
        const data = JSON.parse(await f.text()); data.confirm = 'RESTORE';
        const r = await A('/admin/restore', { method: 'POST', json: data });
        toast('กู้คืนแล้ว ' + r.restored + ' รายการ');
      } catch (ex) { toast(ex.message, true); }
      e.target.disabled = false;
    }
  });

  document.addEventListener('click', (e) => {
    const t = e.target;
    const tab = t.closest('[data-tab]');
    if (tab) { st.tab = tab.dataset.tab; $$('[data-tab]').forEach((x) => x.classList.toggle('on', x === tab)); render(); return; }
    const fl = t.closest('[data-filter]');
    if (fl) { st.filter = fl.dataset.filter; render(); return; }
    const od = t.closest('[data-order]');
    if (od) { const [uid, oid] = od.dataset.order.split('|'); openOrder(uid, oid); return; }
    const us = t.closest('[data-user]');
    if (us) { openUser(us.dataset.user); return; }
    const ed = t.closest('[data-edit]');
    if (ed) { prodForm(st.data.products.find((p) => p.id === ed.dataset.edit)); return; }
    const mv = t.closest('[data-mv]');
    if (mv) { const [id, d] = mv.dataset.mv.split('|'); moveProd(id, +d).catch((x) => toast(x.message, true)); return; }
    const mk = t.closest('[data-mk]');
    if (mk) {
      const [a, id] = mk.dataset.mk.split(':');
      (async () => {
        try {
          if (a === 'bill') { const r = await A('/admin/billing/run', { method: 'POST', json: {} }); toast(`ออกบิลใหม่ ${r.issued} ใบ • ล็อกบัญชี ${r.locked} ราย`); }
          else { if (a === 'delete' && !confirm('ลบโพสนี้ถาวร?')) return; await A('/admin/sellerpost', { method: 'POST', json: { id, action: a } }); }
          render();
        } catch (ex) { toast(ex.message, true); }
      })();
      return;
    }
    const act = t.closest('[data-act]');
    if (act) {
      if (act.dataset.act === 'reload') render();
      if (act.dataset.act === 'newProd') prodForm(null);
      if (act.dataset.act === 'addPlan') {
        const f = $('#plF'); const wrap = document.createElement('div');
        wrap.innerHTML = planEd({ id: 'plan' + (Date.now() % 10000), name: '', price: 0, days: 30, level: 1, badge: '', perks: [] });
        f.insertBefore(wrap.firstElementChild, f.querySelector('#plErr'));
      }
      return;
    }
    if (t.closest('[data-rmplan]')) { const el = t.closest('[data-plan]'); if ($$('[data-plan]').length > 1) el.remove(); else toast('ต้องมีอย่างน้อย 1 แพ็กเกจ', true); return; }
    if (t.closest('#logout')) { U.setToken('admin', null); st.data = null; loginView(); }
  });

  document.addEventListener('submit', async (e) => {
    const f = e.target;
    if (f.id === 'plF') {
      e.preventDefault();
      const err = $('#plErr'); err.textContent = '';
      try { const r = await A('/admin/plans', { method: 'POST', json: { plans: readPlans() } }); st.data.plans = r.plans; toast('บันทึกแพ็กเกจแล้ว'); render(); }
      catch (ex) { err.textContent = ex.message; }
    } else if (f.id === 'sF') {
      e.preventDefault();
      const err = $('#sErr'); err.textContent = '';
      try { await A('/admin/settings', { method: 'POST', json: Object.fromEntries(new FormData(f).entries()) }); toast('บันทึกการตั้งค่าแล้ว'); st.data = null; }
      catch (ex) { err.textContent = ex.message; }
    } else if (f.id === 'aF') {
      e.preventDefault();
      const err = $('.err', f); err.textContent = '';
      try { const r = await A('/admin/password', { method: 'POST', json: Object.fromEntries(new FormData(f).entries()) }); if (r.token) U.setToken('admin', r.token); f.reset(); toast('เปลี่ยนรหัสผ่านแล้ว อุปกรณ์อื่นถูกออกจากระบบ'); }
      catch (ex) { err.textContent = ex.message; }
    }
  });

  async function start() {
    if (!U.token('admin')) { loginView(); return; }
    await refreshDash();
    if (!U.token('admin')) { loginView(); return; }
    shell();
  }
  start();
})();

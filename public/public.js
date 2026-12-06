(() => {
  'use strict';
  const { $, esc, money } = U;
  const T = (k, v) => I18n.t(k, v);
  const st = { settings: {}, plans: [], products: [], featured: [], cat: 'all', q: '', me: null, openId: null };
  const TH = I18n.D.th;

  /* ข้อความที่แอดมินไม่ได้แก้ (ยังเป็นค่าเริ่มต้น) จะแปลตามภาษาที่เลือก ถ้าแก้เองจะแสดงตามที่พิมพ์ */
  const setting = (val, key) => (val === TH[key] ? T(key) : val);

  function renderSettings() {
    const s = st.settings;
    $('#heroTitle').textContent = setting(s.heroTitle, 'h.t');
    $('#heroSub').textContent = setting(s.heroSub, 'h.s');
    const m = /^สงวนลิขสิทธิ์ © (.*)$/.exec(s.footer || '');
    $('#footText').textContent = m ? T('f.rt', { n: m[1] }) : s.footer;
    $('#ctPhone').href = 'tel:' + String(s.phone).replace(/[^\d+]/g, '');
    $('#ctPhoneT').textContent = s.phone;
    $('#ctMail').href = 'mailto:' + s.email;
    $('#ctMailT').textContent = s.email;
    $('#ctLineT').textContent = U.lineId(s);
    document.title = s.siteName + ' — ' + T('h.t');
    Shield.set(s.shield !== 'off');
  }

  /* ข้อความต้อนรับลายเส้น: วาดเส้นขอบทีละตัวอักษร แล้วเติมสี */
  let hiT = 0;
  function renderHi() {
    const svg = $('#heroHi');
    if (!svg) return;
    const text = svg.querySelector('text');
    const str = T('hi.w');
    svg.setAttribute('aria-label', str);
    const seg = window.Intl && Intl.Segmenter
      ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(str), (x) => x.segment)
      : Array.from(str);
    text.innerHTML = seg.map((g, i) => (g.trim() === ''
      ? '<tspan>\u00a0</tspan>'
      : `<tspan style="animation-delay:${(i * 0.22).toFixed(2)}s,${(i * 0.22 + 1.5).toFixed(2)}s,${(i * 0.22 + 2.6).toFixed(2)}s">${esc(g)}</tspan>`)).join('');
    svg.classList.toggle('still', !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches));
    clearTimeout(hiT);
    if (!svg.classList.contains('still')) hiT = setTimeout(renderHi, (seg.length * 0.22 + 2.6 + 4.5) * 1000);
    svg.setAttribute('viewBox', '0 0 600 110');
    try {
      const bb = text.getBBox();
      const w = Math.max(300, bb.width + 40);
      svg.setAttribute('viewBox', `${300 - w / 2} 0 ${w} 110`);
    } catch (e) { /* ใช้ค่าเริ่มต้น */ }
  }

  /* ---------- เมนูป๊อปอัพด้านซ้าย ---------- */
  function drawer(open) {
    $('#navLinks').classList.toggle('open', open);
    $('#drawerBg').classList.toggle('open', open);
    $('#burger').setAttribute('aria-expanded', open);
    document.body.classList.toggle('lock', open);
    if (open) setTimeout(() => { const a = $('#navLinks a'); if (a) a.focus(); }, 60); else if (document.activeElement && $('#navLinks').contains(document.activeElement)) $('#burger').focus();
  }

  /* ---------- คำทักทาย ---------- */
  function greetKey(h) { return h >= 5 && h < 11 ? 'g.m' : h < 13 && h >= 11 ? 'g.n' : h >= 13 && h < 17 ? 'g.a' : 'g.e'; }
  function isBirthday(u) {
    if (!u || !u.birth) return false;
    const n = new Date();
    return u.birth.slice(5) === String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
  }
  function statusLine(u) {
    const base = T('s.' + u.level);
    if (!u.level) return base;
    return base + ' · ' + (u.expiresAt ? T('s.until', { d: U.fmtDate(u.expiresAt) }) : T('s.life'));
  }
  window.Greet = { greetKey, isBirthday, statusLine };

  function renderGreet() {
    const box = $('#greet');
    if (!st.me) { box.hidden = true; return; }
    const u = st.me.user;
    U.handwrite($('#greetT'), T('g.f', { g: T(greetKey(new Date().getHours())), n: u.name }));
    $('#greetS').textContent = statusLine(u);
    const b = $('#greetB');
    b.hidden = !isBirthday(u);
    b.textContent = T('g.b');
    box.hidden = false;
  }

  /* ---------- ผลงาน ---------- */
  function accessTags(p) {
    const t = [];
    if (p.minLevel === 1) t.push(`<span class="tag tag-ok">${esc(T('t.mem'))}</span>`);
    if (p.minLevel === 2) t.push(`<span class="tag tag-pop">${esc(T('t.vip'))}</span>`);
    return t.join('');
  }
  const priceText = (p) => (p.isFree ? T('sel.free') : p.isSeller ? (p.canBuy ? '฿' + money(p.priceNum) : '') : (p.price || (p.canBuy ? T('pr.sep', { p: money(p.priceNum) }) : '')));

  function card(p) {
    const n = p.images.length;
    const cover = n
      ? `<img loading="lazy" src="${esc(p.images[0])}" alt="${esc(p.title)}" draggable="false">`
      : `<div class="cover-fb">${esc((p.title || '?').charAt(0))}</div>`;
    return `<article class="card" tabindex="0" role="button" data-id="${esc(p.id)}" aria-label="${esc(p.title)}">
      <div class="cover">${cover}${n ? `<span class="cnt">${esc(T('w.imgs', { n }))}</span>` : ''}</div>
      <div class="card-b">
        <div class="tags">${p.category ? `<span class="tag tag-mute">${esc(p.category)}</span>` : ''}${accessTags(p)}</div>
        <h3>${esc(p.title)}</h3>
        ${p.isSeller ? `<div class="by">${esc(T('sel.by', { n: p.sellerName }))}</div>` : ''}
        <p class="muted clamp">${esc(p.description)}</p>
        <div class="card-f"><b>${esc(priceText(p))}</b><span>${esc(T('w.view'))}</span></div>
      </div></article>`;
  }

  function renderChips() {
    const cats = [];
    st.products.forEach((p) => { const c = p.category || ''; if (c && !cats.includes(c)) cats.push(c); });
    if (st.cat !== 'all' && !cats.includes(st.cat)) st.cat = 'all';
    $('#chips').innerHTML = cats.length < 2 ? '' : [['all', T('w.all')]].concat(cats.map((c) => [c, c])).map(([v, n]) => `<button type="button" class="chip${v === st.cat ? ' on' : ''}" data-cat="${esc(v)}">${esc(n)}</button>`).join('');
  }

  const hay = (p) => [p.title, p.category, p.description, p.features, p.sellerName].join(' ').toLowerCase();
  function matches() {
    const words = st.q.toLowerCase().split(/\s+/).filter(Boolean);
    return st.products.filter((p) => (st.cat === 'all' || p.category === st.cat) && words.every((w) => hay(p).includes(w)));
  }

  function renderIdeas() {
    $('#ideas').innerHTML = [1, 2, 3, 4, 5, 6].map((i) => `<button type="button" class="chip idea" data-idea="${esc(T('sr.i' + i))}">${esc(T('sr.i' + i))}</button>`).join('');
  }

  function renderGrid() {
    const list = matches();
    const searching = !!st.q.trim();
    const feat = st.featured.map((id) => st.products.find((p) => p.id === id)).filter(Boolean);
    $('#featBox').hidden = searching || st.cat !== 'all' || feat.length === 0 || st.products.length <= feat.length;
    $('#featGrid').innerHTML = feat.map(card).join('');
    $('#grid').innerHTML = list.map(card).join('');
    const rm = $('#resMsg');
    rm.hidden = !searching;
    if (searching) rm.textContent = T(list.length ? 'sr.res' : 'sr.none', { n: list.length, q: st.q.trim() });
    $('#emptyMsg').textContent = st.products.length ? (searching ? '' : T('w.cat')) : T('w.none');
    $('#emptyMsg').hidden = list.length > 0 || searching;
  }

  /* ---------- แพ็กเกจสมาชิก ---------- */
  function renderPlans() {
    const s = st.settings;
    $('#planFree').textContent = T('pl.free', { b: s.freeBuys, p: s.freePosts });
    $('#planFee').textContent = T('pl.fee', { a: s.feeFree, b: s.feeL1, c: s.feeL2 });
    const monthly = st.plans.find((p) => p.days === 30);
    const cur = st.me && st.me.user;
    $('#planGrid').innerHTML = st.plans.map((p) => {
      const cls = p.level === 2 ? 'is-vip' : (p.badge ? 'is-feat' : '');
      const per = p.days === 0 ? T('pl.once') : p.days === 30 ? T('pl.mo') : p.days === 365 ? T('pl.yr') : T('pl.d', { n: p.days });
      let save = '';
      if (monthly && p.days === 365 && monthly.price * 12 > p.price) save = `<div class="save">${esc(T('pl.save', { n: money(monthly.price * 12 - p.price) }))}</div>`;
      const active = cur && cur.level >= p.level && cur.planId === p.id;
      const btnCls = cls === 'is-feat' ? 'btn btn-white' : cls === 'is-vip' ? 'btn btn-primary' : 'btn btn-soft';
      return `<div class="plan ${cls}">
        ${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ''}
        <div class="nm">${esc(p.name)}</div>
        <div class="pr">฿${money(p.price)}<small>${esc(per)}</small></div>
        ${save}
        <ul>${p.perks.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <button class="${btnCls} btn-block" type="button" data-buy="plan:${esc(p.id)}">${esc(T(active ? 'pl.renew' : 'pl.join', { n: p.name }))}</button>
      </div>`;
    }).join('');
  }

  /* ---------- รายละเอียดสินค้า ---------- */
  function ctas(p) {
    const dl = st.me && st.me.downloads.some((d) => d.id === p.id);
    const demo = /^https?:\/\//i.test(p.demo_url) ? p.demo_url : '';
    const out = [];
    if (!dl && p.isFree) out.push(`<button class="btn btn-primary btn-block" type="button" data-free="${esc(p.id)}">${esc(T('sel.free'))}</button>`);
    if (dl) out.push(`<a class="btn btn-primary btn-block" href="/member#dl">${esc(T('d.dl'))}</a>`);
    else {
      if (p.canBuy) out.push(`<button class="btn btn-primary btn-block" type="button" data-buy="product:${esc(p.id)}">${esc(T('d.buy', { p: money(p.priceNum) }))}</button>`);
      if (p.hasPackage && p.minLevel > 0) out.push(`<a class="btn btn-soft btn-block" href="#plans" data-close>${esc(T(p.minLevel === 2 ? 'd.jv' : 'd.jm'))}</a>`);
    }
    out.push(`<button class="btn btn-line btn-block" type="button" data-line="${esc(T('d.try'))}: ${esc(p.title)}">${esc(T('d.try'))}</button>`);
    if (demo) out.push(`<a class="btn btn-ghost btn-block" href="${esc(demo)}" target="_blank" rel="noopener">${esc(T('d.demo'))}</a>`);
    return out.join('');
  }

  function fillProduct(p) {
    const imgs = p.images;
    $('#pmCount').textContent = imgs.length ? T('d.shots', { n: imgs.length }) : '';
    $('#pmShots').innerHTML = imgs.length
      ? imgs.map((u, i) => `<img loading="lazy" src="${esc(u)}" alt="${esc(p.title)} ${i + 1}" draggable="false">`).join('')
      : `<div class="frame-note">${esc(T('d.pre'))}</div>`;
    const feats = String(p.features || '').split('\n').map((x) => x.trim()).filter(Boolean);
    $('#pmInfo').innerHTML = `
      <div class="tags">${p.category ? `<span class="tag tag-mute">${esc(p.category)}</span>` : ''}${accessTags(p)}${p.version ? `<span class="tag">${esc(T('d.ver', { v: p.version }))}</span>` : ''}</div>
      <h2>${esc(p.title)}</h2>
      ${p.isSeller ? `<div class="by">${esc(T('sel.by', { n: p.sellerName }))}</div>` : ''}
      ${priceText(p) ? `<div class="price">${esc(priceText(p))}</div>` : ''}
      ${p.description ? `<p class="muted">${esc(p.description).replace(/\n/g, '<br>')}</p>` : ''}
      ${feats.length ? `<ul class="feat">${feats.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
      <div class="cta">${ctas(p)}</div>
      <p class="hint">${esc(p.isSeller ? T('sel.pay') : T('d.hint'))}</p>
      ${p.isSeller ? `<button class="link-btn" type="button" data-report="${esc(p.id)}">${esc(T('sel.rep'))}</button>` : ''}`;
  }

  function openProduct(id) {
    const p = st.products.find((x) => x.id === id);
    if (!p) return;
    st.openId = id;
    fillProduct(p);
    $('#pmShots').scrollTop = 0;
    U.watermark(st.me ? st.me.user.email : '');
    U.openM($('#pm'));
    $('#pm .sheet').scrollTop = 0;
  }

  /* ---------- เมนูบน: ชื่อและสถานะลูกค้ามุมขวา ---------- */
  function renderNav() {
    const a = $('#navAcc');
    U.watermark(st.me ? 'on' : '');
    if (st.me) {
      const u = st.me.user;
      a.className = 'usr' + (u.level === 2 ? ' vip' : '');
      a.href = '/member';
      a.removeAttribute('data-auth');
      a.removeAttribute('data-i18n');
      a.innerHTML = `<span class="usr-i" aria-hidden="true">${esc((String(u.name).trim().replace(/^[เแโใไ]+/, "").charAt(0) || "?").toUpperCase())}</span><span class="usr-n">${esc(u.name)}</span><span class="usr-s">${esc(T('s.' + u.level))}</span>`;
      a.title = statusLine(u);
    } else {
      a.className = 'btn btn-soft btn-sm';
      a.href = '/member';
      a.dataset.auth = 'login';
      a.dataset.i18n = 'n.in';
      a.removeAttribute('title');
      a.textContent = T('n.in');
    }
  }

  function renderAll() {
    renderSettings();
    renderIdeas();
    renderChips();
    renderGrid();
    renderPlans();
    renderNav();
    renderGreet();
    const p = st.openId && st.products.find((x) => x.id === st.openId);
    if (p && !$('#pm').hidden) fillProduct(p);
  }

  async function refreshMe() {
    st.me = await Shop.getMe(true);
    renderNav();
    renderPlans();
    renderGreet();
  }

  /* ---------- events ---------- */
  document.addEventListener('click', (e) => {
    const line = e.target.closest('[data-line]');
    if (line) { e.preventDefault(); U.openLine(st.settings, line.dataset.line); return; }
    const idea = e.target.closest('[data-idea]');
    if (idea) { $('#q').value = idea.dataset.idea; st.q = idea.dataset.idea; renderGrid(); $('#works').scrollIntoView(); return; }
    const fr = e.target.closest('[data-free]');
    if (fr) { document.querySelectorAll('#pm').forEach((m) => U.closeM(m)); if (Shop.ensureLogin) Shop.ensureLogin().then((ok) => { if (ok) location.href = '/member#dl'; }); return; }
    const rp = e.target.closest('[data-report]');
    if (rp) {
      Shop.ensureLogin().then(async (ok) => {
        if (!ok) return;
        const reason = prompt(T('sel.repq'));
        if (reason === null) return;
        try { await U.api('/member/report', { method: 'POST', auth: 'member', json: { pid: rp.dataset.report, reason } }); U.toast(T('sel.repd')); } catch (ex) { U.toast(ex.message, true); }
      });
      return;
    }
    const chip = e.target.closest('.chip:not(.idea)');
    if (chip) { st.cat = chip.dataset.cat; renderChips(); renderGrid(); return; }
    const c = e.target.closest('.card');
    if (c) { openProduct(c.dataset.id); return; }
    if (e.target.closest('#burger')) { drawer(true); return; }
    if (e.target.closest('#drawerX') || e.target.closest('#drawerBg') || e.target.closest('#navLinks a')) drawer(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#navLinks').classList.contains('open')) drawer(false);
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('card')) {
      e.preventDefault();
      openProduct(e.target.dataset.id);
    }
  });
  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'searchF') return;
    e.preventDefault();
    st.q = $('#q').value; renderGrid(); $('#works').scrollIntoView();
  });
  document.addEventListener('input', (e) => { if (e.target.id === 'q') { st.q = e.target.value; renderGrid(); } });
  document.addEventListener('shop:change', refreshMe);
  document.addEventListener('lang:change', () => { renderHi(); if (st.settings.siteName) renderAll(); });

  /* ---------- เริ่มทำงาน ---------- */
  (async () => {
    try {
      const d = await U.pub();
      st.settings = d.settings; st.plans = d.plans; st.products = d.products; st.featured = d.featured || [];
    } catch (e) {
      $('#grid').innerHTML = '';
      $('#emptyMsg').textContent = T('w.err') + ': ' + e.message;
      $('#emptyMsg').hidden = false;
      return;
    }
    I18n.useDefault(st.settings.defaultLang);
    if (window.Season) Season.set(st.settings.seasonMode);
    renderHi();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(renderHi);
    st.me = await Shop.getMe();
    renderAll();
    document.dispatchEvent(new Event('site:ready'));
  })();
})();

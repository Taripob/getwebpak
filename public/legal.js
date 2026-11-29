/* ข้อกำหนดการใช้งาน + นโยบายความเป็นส่วนตัว: อ่านจนสุดก่อนจึงกดยอมรับได้ */
(() => {
  'use strict';
  const { esc } = U;
  const L = window.LEGAL;
  let vars = null;

  async function getVars() {
    if (vars) return vars;
    let s = {};
    try { s = (await U.pub()).settings || {}; } catch (e) { s = {}; }
    const name = s.legalName || (s.siteName || 'getwebpak') + ' (ผู้ให้บริการ)';
    vars = {
      operator: name, site: s.siteName || 'getwebpak',
      addressLine: s.legalAddress ? 'ที่อยู่: ' + s.legalAddress : 'ที่อยู่: ตามที่แจ้งผ่านช่องทางติดต่อด้านล่าง',
      email: s.email || '-', phone: s.phone || '-', line: s.lineId || '-', version: L.v,
      feeFree: s.feeFree, feeL1: s.feeL1, feeL2: s.feeL2, lockDays: s.lockDays, freeBuys: s.freeBuys, freePosts: s.freePosts,
    };
    return vars;
  }
  const fill = (t, v) => t.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m));
  const dateTh = () => new Date(L.v + 'T00:00:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });

  function docHtml(kind, v) {
    const secs = kind === 'terms' ? L.terms : L.priv;
    const title = kind === 'terms' ? 'ข้อกำหนดและเงื่อนไขการใช้บริการ' : 'นโยบายความเป็นส่วนตัว (PDPA)';
    return `<section class="lgd" id="lg-${kind}"><h2>${esc(title)}</h2><p class="muted sm">เวอร์ชัน ${esc(L.v)} • ปรับปรุงล่าสุด ${esc(dateTh())}</p>` +
      secs.map(([h, ps]) => `<h3>${esc(h)}</h3>` + ps.map((p) => `<p>${esc(fill(p, v))}</p>`).join('')).join('') + '</section>';
  }

  function modal(id) {
    let m = document.getElementById(id);
    if (m) m.remove();
    m = document.createElement('div');
    m.className = 'modal'; m.id = id; m.hidden = true;
    document.body.appendChild(m);
    return m;
  }

  /* อ่านอย่างเดียว */
  async function view(kind) {
    const v = await getVars();
    const m = modal('lgView');
    m.innerHTML = `<div class="sheet lgs" role="dialog" aria-modal="true"><button class="x" data-close type="button" aria-label="×">✕</button>
      <div class="lgbody lgread">${docHtml(kind, v)}</div>
      <div class="row lgf"><a class="btn btn-ghost" href="/${kind}" target="_blank" rel="noopener">เปิดเป็นหน้าเต็ม</a><button class="btn btn-primary" type="button" data-close>ปิด</button></div></div>`;
    U.openM(m);
  }

  /* บังคับเลื่อนอ่านจนสุดก่อนกดยอมรับ → resolve({accepted, mkt}) */
  async function accept(opts = {}) {
    const v = await getVars();
    const m = modal('lgAcc');
    m.dataset.sticky = '1';
    const decline = opts.declineLabel || 'ไม่ยอมรับ';
    m.innerHTML = `<div class="sheet lgs" role="dialog" aria-modal="true" aria-labelledby="lgT">
      <h2 id="lgT" class="lgt">ข้อตกลงและความยินยอม</h2>
      <p class="muted sm lgi">${esc(opts.intro || 'กรุณาอ่านข้อกำหนดการใช้บริการและนโยบายความเป็นส่วนตัวด้านล่างให้ครบ แล้วเลื่อนลงจนสุดเพื่อกดยอมรับ')}</p>
      <div class="lgbar" aria-hidden="true"><i id="lgP"></i></div>
      <div class="lgbody" id="lgS" tabindex="0">${docHtml('terms', v)}${docHtml('priv', v)}<p class="lgend" id="lgE">— จบเอกสาร —</p></div>
      <p class="hint center" id="lgH">เลื่อนอ่านให้สุดก่อน ปุ่มยอมรับจึงจะกดได้ (0%)</p>
      <label class="lgm"><input type="checkbox" id="lgMk"> <span>ฉันยินยอมรับข่าวสาร โปรโมชัน และข้อเสนอพิเศษ รวมถึงข้อเสนอวันเกิด จาก ${esc(v.site)} (ไม่บังคับ ไม่ติ๊กก็ใช้บริการได้ เพิกถอนได้ทุกเมื่อ)</span></label>
      <div class="row lgf"><button class="btn btn-ghost" type="button" id="lgNo">${esc(decline)}</button><button class="btn btn-primary" type="button" id="lgOk" disabled>ฉันได้อ่านและยอมรับ</button></div></div>`;
    U.openM(m);
    const sc = m.querySelector('#lgS'), ok = m.querySelector('#lgOk'), bar = m.querySelector('#lgP'), hint = m.querySelector('#lgH');
    let done = false;
    const check = () => {
      const max = sc.scrollHeight - sc.clientHeight;
      const pct = max <= 4 ? 100 : Math.min(100, Math.round((sc.scrollTop / max) * 100));
      bar.style.width = pct + '%';
      if (pct >= 99 || sc.scrollTop >= max - 6) { done = true; }
      if (done) { ok.disabled = false; hint.textContent = 'อ่านครบแล้ว กดยอมรับได้'; bar.style.width = '100%'; }
      else hint.textContent = 'เลื่อนอ่านให้สุดก่อน ปุ่มยอมรับจึงจะกดได้ (' + pct + '%)';
    };
    sc.addEventListener('scroll', check, { passive: true });
    setTimeout(check, 50);
    sc.focus();
    return new Promise((res) => {
      const end = (r) => { U.closeM(m); m.remove(); res(r); };
      ok.addEventListener('click', () => { if (!ok.disabled) end({ accepted: true, mkt: m.querySelector('#lgMk').checked }); });
      m.querySelector('#lgNo').addEventListener('click', () => end({ accepted: false, mkt: false }));
      m.addEventListener('keydown', (e) => { if (e.key === 'Escape') end({ accepted: false, mkt: false }); });
    });
  }

  /* หน้าเต็ม /terms /privacy */
  async function page() {
    const host = document.getElementById('lgPage');
    if (!host) return;
    const kind = host.dataset.kind;
    const v = await getVars();
    host.innerHTML = docHtml(kind, v) + `<div class="row" style="margin-top:20px"><a class="btn btn-ghost" href="/${kind === 'terms' ? 'privacy' : 'terms'}">${kind === 'terms' ? 'นโยบายความเป็นส่วนตัว' : 'ข้อกำหนดการใช้บริการ'}</a><a class="btn btn-primary" href="/">กลับหน้าแรก</a></div>`;
  }

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-legal]');
    if (t) { e.preventDefault(); const d = document.getElementById('navLinks'); if (d) d.classList.remove('open'); const bg = document.getElementById('drawerBg'); if (bg) bg.classList.remove('open'); view(t.dataset.legal); }
  });
  window.Legal = { view, accept, version: L.v };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', page); else page();
})();

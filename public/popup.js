/* ป๊อปอัพหน้าแรก (โปรโมชั่น/ทักทาย): แอดมินแก้ข้อความ รูป ปุ่ม และความถี่ได้ที่ หลังร้าน > ตั้งค่า
   ดูตัวอย่างโดยเปิดหน้าแรกด้วย ?popup=preview */
(() => {
  'use strict';
  if (location.pathname !== '/' && location.pathname !== '/index.html') return;
  const T = (k) => I18n.t(k);
  const esc = U.esc;
  const preview = /[?&]popup=preview\b/.test(location.search);
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  const hash = (str) => { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ไม่รองรับ */ } } };
  const ss = { get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* ไม่รองรับ */ } } };
  let el = null, key = '';
  const done = () => document.dispatchEvent(new Event('popup:done'));

  function content(s) {
    const D = I18n.D.th;
    const pick = (val, k) => (val === D[k] ? T(k) : val);
    return { title: pick(s.popupTitle, 'hi.w'), text: pick(s.popupText, 'in.t'), btn: pick(s.popupBtn, 'in.go'), link: s.popupLink || '#works', img: s.popupImg || '', tag: s.popupTag || '' };
  }

  function shouldShow(s) {
    if (preview) return true;
    if (s.popupOn === 'off') return false;
    if (ls.get('ws_pop_off_' + key) === today()) return false;
    const f = s.popupFreq || 'session';
    if (f === 'session') return !ss.get('ws_pop_' + key);
    if (f === 'day') return ls.get('ws_pop_d_' + key) !== today();
    return true;
  }

  function hiMarkup(str) {
    const seg = window.Intl && Intl.Segmenter ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(str), (x) => x.segment) : Array.from(str);
    return seg.map((g, i) => (g.trim() === '' ? '<tspan>\u00a0</tspan>' : `<tspan style="animation-delay:${(0.9 + i * 0.12).toFixed(2)}s,${(2.0 + i * 0.12).toFixed(2)}s">${esc(g)}</tspan>`)).join('');
  }

  function build(c) {
    const sq = Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2 + Math.random() * 0.6, d = 170 + Math.random() * 120;
      const colors = ['#1E8CFF', '#12B5FF', '#2F6BFF', '#7FD3FF'];
      return `<i class="pop-sq" style="--sx:${(Math.cos(a) * d).toFixed(0)}px;--sy:${(Math.sin(a) * d * 0.6).toFixed(0)}px;--sz:${5 + Math.round(Math.random() * 9)}px;--c:${colors[i % 4]};--dl:${(Math.random() * 0.4).toFixed(2)}s"></i>`;
    }).join('');
    const head = c.img
      ? `<div class="pop-hd img"><img src="${esc(c.img)}" alt="" draggable="false"></div>`
      : `<div class="pop-hd" aria-hidden="true"><i class="pop-glow"></i>${sq}<div class="pop-logo"><div class="brand"><span class="lg"><img class="lg-g" src="/logo-g.png" alt="" width="34" height="33"><i class="lg-s s1"></i><i class="lg-s s2"></i><i class="lg-s s3"></i><i class="lg-s s4"></i></span><span class="lg-w"><span class="lg-n"><b>getweb</b><b class="pk">pak</b></span><em class="lg-c">BUILD • LAUNCH • GROW</em></span></div></div></div>`;
    const o = document.createElement('div');
    o.id = 'popup'; o.className = 'pop-bg';
    o.innerHTML = `<div class="pop" role="dialog" aria-modal="true" aria-label="${esc(c.title)}">
      ${c.tag ? `<span class="pop-tag">${esc(c.tag)}</span>` : ''}
      <button class="pop-x" type="button" data-pop-close aria-label="×">✕</button>
      ${head}
      <div class="pop-b">
        <svg class="pop-hi" viewBox="0 0 600 110" role="img" aria-label="${esc(c.title)}"><text x="300" y="78" text-anchor="middle">${hiMarkup(c.title)}</text></svg>
        <p class="pop-t">${esc(c.text)}</p>
        <div class="pop-cta"><a class="btn btn-primary" href="${esc(c.link)}" data-pop-close ${/^https?:/i.test(c.link) ? 'target="_blank" rel="noopener"' : ''}>${esc(c.btn)}</a></div>
        <label class="pop-no"><input type="checkbox" id="popNo"> ${esc(T('pop.no'))}</label>
      </div></div>`;
    return o;
  }

  function close() {
    if (!el) return;
    const o = el; el = null;
    const no = o.querySelector('#popNo');
    if (no && no.checked) ls.set('ws_pop_off_' + key, today());
    document.body.classList.remove('lock');
    o.classList.add('out');
    setTimeout(() => { o.remove(); done(); }, reduced() ? 0 : 320);
  }

  let started = false;
  async function start() {
    if (started) return;
    started = true;
    let s;
    try { s = (await U.pub()).settings; } catch (e) { done(); return; }
    const c = content(s);
    key = hash([s.popupTitle, s.popupText, s.popupImg, s.popupTag, s.popupBtn, s.popupLink].join('|'));
    if (!shouldShow(s)) { done(); return; }
    ss.set('ws_pop_' + key, '1'); ls.set('ws_pop_d_' + key, today());
    el = build(c);
    document.body.appendChild(el);
    document.body.classList.add('lock');
    const card = el.querySelector('.pop');
    if (reduced()) { el.classList.add('still'); card.classList.add('still'); }
    try {
      const hi = el.querySelector('.pop-hi'), bb = hi.querySelector('text').getBBox(), w = Math.max(300, bb.width + 40);
      hi.setAttribute('viewBox', `${300 - w / 2} 0 ${w} 110`);
    } catch (e) { /* ค่าเริ่มต้น */ }
    const first = card.querySelector('.pop-cta a'); if (first) setTimeout(() => first.focus({ preventScroll: true }), reduced() ? 50 : 2300);
  }

  document.addEventListener('click', (e) => { if (e.target.closest('[data-pop-close]') || (e.target.classList && e.target.classList.contains('pop-bg'))) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && el) close(); });
  document.addEventListener('site:ready', start, { once: true });
  setTimeout(start, 4000);
})();

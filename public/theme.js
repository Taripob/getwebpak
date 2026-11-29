/* โหมดกลางวัน/กลางคืน: จำค่าที่ลูกค้าเลือก ถ้าไม่เคยเลือกจะตามการตั้งค่าของเครื่อง */
(() => {
  'use strict';
  const K = 'ws_theme';
  const get = () => { try { return localStorage.getItem(K); } catch (e) { return null; } };
  const set = (v) => { try { localStorage.setItem(K, v); } catch (e) { /* ไม่รองรับ */ } };
  const sys = () => (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  let cur = get() === 'dark' || get() === 'light' ? get() : sys();

  function apply() {
    document.documentElement.setAttribute('data-theme', cur);
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.setAttribute('content', cur === 'dark' ? '#131C2F' : '#ffffff');
    const b = document.getElementById('themeBtn');
    if (b) {
      const lbl = (window.I18n && I18n.t(cur === 'dark' ? 'th.l' : 'th.d')) || (cur === 'dark' ? 'Light mode' : 'Dark mode');
      b.setAttribute('aria-label', lbl); b.title = lbl;
      b.setAttribute('aria-pressed', cur === 'dark');
    }
  }
  apply();

  function build() {
    const host = document.querySelector('.nav-r');
    if (!host || document.getElementById('themeBtn')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'themeBtn'; b.className = 'theme-btn';
    b.innerHTML = '<svg class="i-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><svg class="i-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
    b.addEventListener('click', () => { cur = cur === 'dark' ? 'light' : 'dark'; set(cur); apply(); });
    host.insertBefore(b, host.firstChild);
    apply();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
  document.addEventListener('lang:change', apply);
})();

/* กันแคปหน้าจอ (เท่าที่เว็บทำได้): เมื่อเจอสัญญาณการแคป หน้าเว็บจะกลายเป็นสีดำ
   ข้อจำกัด: เว็บบนมือถือ (iOS/Android) ตรวจจับการกดแคปไม่ได้ และกันการถ่ายรูปหน้าจอด้วยกล้องอื่นไม่ได้ */
(() => {
  'use strict';
  const veil = document.createElement('div');
  veil.id = 'veil';
  veil.setAttribute('aria-hidden', 'true');
  document.body.appendChild(veil);

  let enabled = true;
  let hold = null;
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  const show = () => { if (!document.hidden) veil.classList.remove('on'); };
  const hide = (ms) => {
    if (!enabled) return;
    veil.classList.add('on');
    clearTimeout(hold);
    if (ms) hold = setTimeout(show, ms);
  };

  window.addEventListener('blur', () => { if (!coarse) hide(0); });
  window.addEventListener('focus', () => { clearTimeout(hold); show(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(0); else show(); });

  const printScreen = (e) => e.key === 'PrintScreen' || e.code === 'PrintScreen' || e.keyCode === 44;
  document.addEventListener('keydown', (e) => {
    if (printScreen(e)) hide(3500);
    // Win+Shift+S, Cmd+Shift+3/4/5 (เครื่องมือแคปของ Windows / macOS)
    if (e.shiftKey && (e.metaKey || e.key === 'Meta')) hide(4500);
    // Ctrl+P (พิมพ์/บันทึก PDF)
    if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) { e.preventDefault(); hide(2000); }
  }, true);
  document.addEventListener('keyup', (e) => {
    if (printScreen(e)) {
      hide(3500);
      try { navigator.clipboard.writeText(' '); } catch (err) { /* ไม่มีสิทธิ์ clipboard */ }
    }
  }, true);
  window.addEventListener('beforeprint', () => hide(3000));

  const inField = (t) => t && t.closest && t.closest('input,textarea,.sel');
  document.addEventListener('contextmenu', (e) => { if (enabled && !inField(e.target)) e.preventDefault(); });
  document.addEventListener('dragstart', (e) => { if (enabled && e.target && e.target.tagName === 'IMG') e.preventDefault(); });
  document.addEventListener('copy', (e) => { if (enabled && !inField(e.target)) e.preventDefault(); });

  window.Shield = {
    set(on) {
      enabled = !!on;
      document.body.classList.toggle('protect', enabled);
      if (!enabled) veil.classList.remove('on');
    },
  };
  document.body.classList.add('protect');
})();

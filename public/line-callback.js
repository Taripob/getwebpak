(async () => {
  'use strict';
  const m = document.getElementById('m'), b = document.getElementById('b');
  const fail = (t) => { m.textContent = t; b.hidden = false; };
  const q = new URLSearchParams(location.search);
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem('ws_line') || 'null'); sessionStorage.removeItem('ws_line'); } catch (e) { saved = null; }
  const code = q.get('code'), state = q.get('state');
  if (q.get('error') || !code || !state || !saved || saved.s !== state) { fail('เข้าสู่ระบบด้วย LINE ไม่สำเร็จ กรุณาลองใหม่'); return; }
  try {
    const r = await U.api('/member/line', { method: 'POST', json: { code, state, nonce: saved.n } });
    U.setToken('member', r.token);
    location.replace('/member');
  } catch (e) { fail(e.message); }
})();

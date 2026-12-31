// 兩個分頁聯機實測：各自載入後呼叫 play()，亂數操作並記錄統計於 window.__duel
export function play(sec = 60, fast = 1) {
  const g = window.__g, R = window.__duel = { errs: [], n: 0, jump: 0, gap: 0, done: false }; let lx, lz, last = performance.now(), st = 1000; const t0 = last, el = document.querySelector('#gl');
  addEventListener('error', e => R.errs.push(e.message)); const E = (t, id, x, y, w = el) => w.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: id, clientX: x, clientY: y, pointerType: 'touch' }));
  E('pointerdown', ++st, 150, 250); let nextT = 0;
  const iv = setInterval(() => { const n = performance.now(), s = g.sim, me = g.me; if (!s || !me || n - t0 > sec * 1000 || s.winner >= 0) { clearInterval(iv); E('pointerup', st, 150, 250, window); R.done = true; R.end = { t: s?.time, win: s?.winner, kills: s?.kills, lv: s?.heroes.map(h => h.level), err: g.err }; return; }
    if (n > nextT) { nextT = n + 400; const a = Math.atan2(-me.z, 6 - me.x) + (Math.random() - .5) * 1.6; E('pointermove', st, 150 + Math.cos(a) * 50, 250 + Math.sin(a) * 50, window); const b = document.querySelector('[data-atk=any]'), k = 9000 + R.n; E('pointerdown', k, 780, 330, b); setTimeout(() => E('pointerup', k, 780, 330, window), 300); const q = document.querySelector(`[data-s="${Math.random() * 4 | 0}"]`); if (q) { E('pointerdown', k + 1e5, 700, 300, q); E('pointerup', k + 1e5, 700, 300, window); } }
    R.n++; R.gap = Math.max(R.gap, n - last); last = n; if (lx != null && me.alive && !me.dash) R.jump = Math.max(R.jump, Math.hypot(me.x - lx, me.z - lz)); lx = me.x; lz = me.z; }, 50);
}

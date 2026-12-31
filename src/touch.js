// 觸控操作：左手搖桿、右手普攻與技能。每根手指以 pointerId 分開追蹤。
import { S, pt } from './screen.js';
import { dist, clamp } from './map.js';
import { DT } from './sim.js';
const $ = id => document.getElementById(id);

export function createTouch(api) {
  const T = { aim: null, skill: -1, target: null }, { live, sim, me, castNow, play } = api;
  let stick = null, atk = null, cast = null; const cap = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch {} };
  const st = $('stick'), knob = st.firstElementChild, cancel = $('cancel');

  // 放開的訊號可能遺失（系統手勢、來電、通知）。只要確定螢幕上沒有其他手指，就清掉殘留的按住狀態，避免操作鎖死
  const fresh = e => { if (e.isPrimary && (stick || atk || cast)) T.reset(); };
  const none = e => { if (e.touches.length === 0) setTimeout(() => { if (!T.fingers) T.reset(); }, 60); T.fingers = e.touches.length; };
  for (const t of ['touchstart', 'touchend', 'touchcancel']) addEventListener(t, none, { passive: true, capture: true });
  // 搖桿：手指落在左半邊哪裡，中心就在哪裡
  const gl = $('gl');
  gl.addEventListener('pointerdown', e => { if (!S.touch || !live()) return; fresh(e); const p = pt(e); if (p.x > S.w * .46) return; e.preventDefault(); if (stick) endStick(); cap(gl, e); stick = { id: e.pointerId, x: p.x, y: p.y }; st.style.left = p.x + 'px'; st.style.top = p.y - $('hud').offsetTop + 'px'; st.classList.add('on'); });
  const moveStick = p => { let dx = p.x - stick.x, dy = p.y - stick.y, l = Math.hypot(dx, dy), m = 48; if (l > m) { stick.x += dx * (1 - m / l) * .25; stick.y += dy * (1 - m / l) * .25; dx *= m / l; dy *= m / l; } knob.style.transform = `translate(${dx}px,${dy}px)`; const u = me(); if (!u) return; if (l < 8) u.stick = null; else { if (!u.stick) { u.order = null; u.path = null; u.recall = 0; } u.stick = { x: dx / Math.hypot(dx, dy), z: dy / Math.hypot(dx, dy) }; } };
  const endStick = () => { stick = null; st.classList.remove('on'); st.style.left = st.style.top = ''; knob.style.transform = ''; if (me()) me().stick = null; };

  // 普攻：英雄優先；另有只打小兵、只打塔的按鍵
  const find = (mode, far) => { const s = sim(), u = me(), R = u.st.range + far; let b = null, bs = 1e9; for (const t of s.units) { if (t.team === 0 || !t.vis[0] || !s.canHit(u, t)) continue; const tower = t.type === 'tower' || t.type === 'core', d = dist(u, t) - t.r * .8; if (d > R || (mode === 'tower' && !tower) || (mode === 'minion' && (tower || t.type === 'hero'))) continue; const v = mode === 'minion' ? t.hp / 40 + d : t.type === 'hero' ? -60 + d + t.hp / t.maxHp * 6 : tower ? 12 + d : d + t.hp / t.maxHp * 3 + (t.type === 'monster' && !t.target ? 6 : 0); if (v < bs) { bs = v; b = t; } } return b; };
  for (const b of document.querySelectorAll('[data-atk]')) b.addEventListener('pointerdown', e => { if (!S.touch || !live()) return; fresh(e); e.preventDefault(); atk?.el.classList.remove('down'); cap(b, e); atk = { id: e.pointerId, mode: b.dataset.atk, el: b, t: 0 }; b.classList.add('down'); me().recall = 0; me().atkEnd = undefined; atk.at = sim().time; T.update(); });

  // 技能：拖曳瞄準，輕點自動瞄準，拖到「取消」放開則不施放
  const auto = i => {
    const s = sim(), u = me(), k = u.def.skills[i], face = r => ({ x: u.x + Math.cos(u.ang) * r, z: u.z + Math.sin(u.ang) * r }); if (k.aim === 'self') return u;
    if (k.ai === 'kite' || k.ai === 'move') return u.stick ? { x: u.x + u.stick.x * k.range, z: u.z + u.stick.z * k.range } : face(k.range);
    const R = Math.min(k.range, 24), ts = s.units.filter(t => t.team !== 0 && t.vis[0] && s.canHit(u, t) && t.type !== 'tower' && t.type !== 'core' && dist(t, u) < R + 1), hs = ts.filter(t => t.type === 'hero').sort((a, b) => a.hp / a.maxHp * 12 + dist(a, u) - b.hp / b.maxHp * 12 - dist(b, u)), t = hs[0] || ts.sort((a, b) => dist(a, u) - dist(b, u))[0]; if (!t) return face(R * .7);
    const f = (k.speed ? dist(t, u) / k.speed : k.aim === 'point' ? .4 : .1) / DT; return { x: t.x + (t.x - t.px) * f, z: t.z + (t.z - t.pz) * f };
  };
  $('skills').addEventListener('pointerdown', e => {
    if (!S.touch || !live()) return; fresh(e); const b = e.target.closest('[data-s],[data-u]'); if (!b) return; e.preventDefault(); const u = b.dataset.u, p = pt(e), i = b.dataset.s != null ? +b.dataset.s : u === '0' ? 9 : -1;
    if (u === '1') { if (!sim().mend(me())) play('no'); return; } if (u === '2') { me().stick = null; sim().startRecall(me()); return; } if (cast) return;
    if (i < 9 && !sim().skillReady(me(), i)) { castNow(i, me()); return; } if (i === 9 && me().sumCd[0] > 0) return play('no'); cap(b, e); cast = { id: e.pointerId, i, x: p.x, y: p.y, drag: false, el: b }; b.classList.add('down'); cancel.classList.add('on'); aimAt(p);
  });
  const aimAt = p => { const u = me(), c = cast, dx = p.x - c.x, dy = p.y - c.y, l = Math.hypot(dx, dy), k = c.i === 9 ? { range: 7.5, aim: 'point' } : u.def.skills[c.i]; if (l > 14) c.drag = true; c.off = c.drag && over(p); cancel.classList.toggle('hot', c.off); c.dir = c.drag && l > 6 ? { a: Math.atan2(dy, dx), r: clamp(l / 62, .12, 1) * k.range } : c.dir; };
  const over = p => Math.hypot(p.x - (cancel.offsetLeft + cancel.offsetWidth / 2), p.y - ($('hud').offsetTop + cancel.offsetTop + cancel.offsetHeight / 2)) < cancel.offsetWidth * .75;
  const point = () => { const u = me(), c = cast; if (c.drag && c.dir) return { x: u.x + Math.cos(c.dir.a) * c.dir.r, z: u.z + Math.sin(c.dir.a) * c.dir.r }; if (c.i === 9) { const d = u.stick || { x: Math.cos(u.ang), z: Math.sin(u.ang) }; return { x: u.x + d.x * 7.5, z: u.z + d.z * 7.5 }; } return auto(c.i); };
  const endCast = ok => { const c = cast; if (!c) return; const go = ok && !c.off && live() && me().alive, p = go && point(); cast = null; c.el.classList.remove('down'); cancel.classList.remove('on', 'hot'); if (go) { if (c.i === 9) { if (!sim().flash(me(), p.x, p.z)) play('no'); } else castNow(c.i, p); } };

  addEventListener('pointermove', e => { const p = pt(e); if (stick?.id === e.pointerId) moveStick(p); if (cast?.id === e.pointerId) aimAt(p); });
  const up = ok => e => { if (stick?.id === e.pointerId) endStick(); if (atk?.id === e.pointerId) { atk.el.classList.remove('down'); const u = me(); if (u) { if (u.atkT && sim().time - atk.at < .25) u.atkEnd = sim().time + .6; else u.atkT = null; } atk = null; } if (cast?.id === e.pointerId) endCast(ok); };
  addEventListener('pointerup', up(true)); addEventListener('pointercancel', up(false)); addEventListener('lostpointercapture', up(false));
  T.reset = () => { if (stick) endStick(); if (atk) atk.el.classList.remove('down'); atk = null; endCast(false); if (me()) { me().stick = null; me().atkT = null; } T.aim = T.target = null; T.skill = -1; };
  T.update = () => {
    const u = me(); T.aim = null; T.skill = -1; T.target = null; if (!u || !S.touch) return;
    if (cast) { if (!u.alive) endCast(false); else { T.aim = point(); T.skill = cast.i; } }
    if (atk && u.alive) { const keep = u.atkT && sim().canHit(u, u.atkT) && u.atkT.vis[0] && sim().inRange(u, u.atkT, 1) && !(atk.mode === 'any' && u.atkT.type !== 'hero' && find('any', 0)?.type === 'hero'); if (!keep) u.atkT = find(atk.mode, u.stick ? 0 : 6); T.target = u.atkT; if (!u.atkT) { u.swingAt = sim().time; if (u.order) sim().command(u, null); } if (!u.stick && u.atkT && !(u.order?.type === 'attack' && u.order.target === u.atkT)) sim().command(u, { type: 'attack', target: u.atkT }); }
    else if (u.order?.type === 'attack') T.target = u.order.target;
  };
  return T;
}

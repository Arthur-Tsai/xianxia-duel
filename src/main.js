import { Sim, DT, xpNeed, MAX_LEVEL, realm, PICKUP, SKILL_LV } from './sim.js';
import { HostLink, GuestSim, VERSION, validHero } from './net.js';
import { openRoom, newCode } from './room.js';
import { skillIcon, utilIcon } from './icons.js';
import { HEROES, HERO_IDS } from './heroes.js';
import { ITEMS, itemCost, statText } from './items.js';
import { HW, HH, clamp, dist } from './map.js';
import { View, paintGround } from './view.js';
import { S, layout, pt } from './screen.js';
import { createTouch } from './touch.js';
import { play, unlock, toggleMute } from './audio.js';

const $ = id => document.getElementById(id), hex = c => '#' + c.toString(16).padStart(6, '0'), KEYS = ['Q', 'W', 'R', 'E'], KAI = '"LXGW WenKai TC","DFKai-SB","BiauKai","標楷體","Kaiti TC","STKaiti","KaiTi",sans-serif';
layout(); const view = new View($('gl')), ov = $('ov'), oc = ov.getContext('2d'), mini = $('mini'), mc = mini.getContext('2d');
let sim = null, me = null, picked = 'yan', diff = 1, mode = 'online', room = null, link = null, foeHid = null, again = [false, false], paused = false, acc = 0, lastT = 0, over = false, miniBg = null;
let mouse = { x: S.w / 2, y: S.h / 2, in: false }, lockCam = true, cam = { x: 0, z: 0 }, aiming = -1, amove = false, texts = [], bars = new Map(), held = false, spaceHeld = false;
const resize = () => { layout(); view.resize(); const d = Math.min(devicePixelRatio, 2); ov.width = S.w * d; ov.height = S.h * d; oc.setTransform(d, 0, 0, d, 0, 0); }; addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 200)); resize();

const ART = Object.fromEntries(Object.entries(import.meta.glob('./art/*.webp', { eager: true, query: '?inline', import: 'default' })).map(([k, v]) => [k.slice(6, -5), v]));
const PORT = view.portraits(HERO_IDS), PURL = Object.fromEntries(HERO_IDS.map(id => [id, PORT[id].toDataURL('image/jpeg', .9)])), face = id => `background-image:url(${PURL[id]})`;

// ---------- 選角 ----------
const skillText = (s, u) => s.d.replace('{d}', s.dmg ? Math.round(s.dmg(u)) : '');
const dummy = id => { const b = HEROES[id].base; return { level: 1, maxHp: b.hp, st: { atk: b.atk, ap: 0 } }; };
function drawMenu() {
  if ($('hero2d').dataset.id !== picked) { const a = $('hero2d'); a.dataset.id = picked; a.src = ART[picked]; a.alt = HEROES[picked].n + '立繪'; a.style.setProperty('--c', hex(HEROES[picked].c2)); a.getAnimations?.().forEach(x => { x.cancel(); x.play(); }); }
  $('cards').innerHTML = HERO_IDS.map(id => { const h = HEROES[id]; return `<button class="card" data-h="${id}" aria-pressed="${id === picked}" style="--c:${hex(h.c)}"><i class="pt art" style="background-image:url(${ART[id]}),radial-gradient(circle at 50% 30%,${hex(h.c)},#0b1a38 95%)"></i><span><b>${h.n}</b><small>${h.roleN}・${['', '容易上手', '需要練習', '進階'][h.diff]}</small></span></button>`; }).join('');
  $('mode').innerHTML = [['online', '雙人聯機'], ['duel', '單人切磋'], ['five', '五人論道']].map(([k, n]) => `<button role="radio" aria-checked="${k === mode}" data-m="${k}">${n}</button>`).join(''); $('diff').hidden = mode === 'online'; $('joinbox').hidden = mode !== 'online'; $('start').textContent = mode === 'online' ? '開設房間' : '踏入此局';
  $('diff').innerHTML = ['問道', '歷劫', '逆天'].map((n, i) => `<button role="radio" aria-checked="${i === diff}" data-d="${i}">${n}</button>`).join('');
  const h = HEROES[picked], u = dummy(picked); $('detail').innerHTML = `<h2>${h.n}</h2><p class="sub">${h.title}・${h.roleN}</p><ul><li><i class="ic pv">心</i><b>${h.passive.n}</b><p>${h.passive.d}</p></li>${h.skills.map((s, i) => `<li><i class="ic">${skillIcon(picked, i)}</i><b>${s.n}<small>${S.touch ? ['一式', '二式', '絕學', '身法'][i] : KEYS[i]}</small></b><p>${skillText(s, u)}</p></li>`).join('')}</ul>`;
}
$('cards').onclick = e => { const b = e.target.closest('[data-h]'); if (b) { picked = b.dataset.h; drawMenu(); view.showHero(HEROES[picked].c2); unlock(); play('cast', .5); } };
$('diff').onclick = e => { const b = e.target.closest('[data-d]'); if (b) { diff = +b.dataset.d; drawMenu(); } };
$('start').onclick = () => { unlock(); if (S.touch) document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); mode === 'online' ? host() : begin(); };
$('mode').onclick = e => { const b = e.target.closest('[data-m]'); if (b) { mode = b.dataset.m; drawMenu(); } };
$('join').onclick = () => { unlock(); const c = $('code').value.replace(/\D/g, ''); if (c.length !== 6) return netBox('房號是六位數字', '請向開房的一方索取房號。', [['cancel', '知道了']]); if (S.touch) document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); join(c); };
$('code').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') $('join').click(); };

// ---------- 聯機 ----------
const invite = code => `${location.origin}${location.pathname}?room=${code}`;
function netBox(title, text, acts, code) { $('modal').hidden = false; $('modal').innerHTML = `<div class="net"><h2>${title}</h2>${code ? `<div class="code">${code}</div>` : ''}<p id="nets"></p><div class="acts">${acts.map(([a, n], i) => `<button ${i ? '' : 'class="primary"'} data-act="${a}">${n}</button>`).join('')}</div></div>`; $('nets').textContent = text; }
function leave() { room?.close(); room = link = null; again = [false, false]; }
const handlers = first => ({
  ready: code => netBox('等待對手', '把房號或邀請連結傳給對方，對方加入後會自動開始。請保持這個畫面開著。', [...(location.protocol.startsWith('http') ? [['invite', navigator.share && S.touch ? '分享邀請' : '複製連結']] : []), ['cancel', '取消']], code),
  open: () => room.send({ t: 'hello', v: VERSION, hid: picked }), message: onNet,
  error: t => { leave(); netBox('無法聯機', t, [['cancel', '返回']]); }, lost: () => gone(),
});
function host() { leave(); netBox('開設房間', '正在連接配對伺服器…', [['cancel', '取消']]); room = openRoom({ code: newCode(), host: true, on: handlers() }); }
function join(code) { leave(); netBox('加入房間', '正在尋找對手的裝置…', [['cancel', '取消']]); room = openRoom({ code, host: false, on: handlers() }); }
function gone() { if (!room) return; const playing = sim && !over; leave(); if (playing) over = true; pad.reset(); netBox('對手已離線', playing ? '連線中斷，這一局到此結束。' : '對方已離開房間。', [['menu', '返回']]); }
function onNet(m) {
  if (m.t === 'full') { leave(); return netBox('房間已滿', '這個房間已經有兩個人了。', [['cancel', '返回']]); }
  if (m.t === 'hello') { if (m.v !== VERSION) { leave(); return netBox('版本不同', '兩邊的遊戲版本不一致，請雙方都重新整理頁面後再試。', [['cancel', '返回']]); } if (room.role === 'host' && !sim && validHero(m.hid)) { foeHid = m.hid; hostStart(); } return; }
  if (m.t === 'go' && room.role === 'guest' && validHero(m.foe) && validHero(m.you)) { picked = m.you; again = [false, false]; return enter(new GuestSim({ mine: m.you, foe: m.foe, send: o => room?.send(o) })); }
  if (m.t === 's' && sim instanceof GuestSim) return sim.receive(m);
  if ((m.t === 'i' || m.t === 'c') && link) return link.input(m);
  if (m.t === 'again') { again[1] = true; rematch(); if (room && !again[0] && over) { const e = $('modal').querySelector('[data-act=again]'); if (e) e.textContent = '對手想再戰，接受'; } }
}
function hostStart() { again = [false, false]; room.send({ t: 'go', foe: picked, you: foeHid }); const s = new Sim({ blue: [picked], red: [foeHid], player: 0, mode: 'duel', humans: [0, 1] }); link = new HostLink(s, o => room?.send(o)); enter(s); }
function rematch() { if (room?.role === 'host' && over && again[0] && again[1]) hostStart(); }

function team(first) {
  const by = r => HERO_IDS.filter(h => r.includes(HEROES[h].role)), out = first ? [first] : [], used = new Set(out.map(h => HEROES[h].role === 'tank' ? 'fighter' : HEROES[h].role)), rnd = a => a[Math.floor(Math.random() * a.length)];
  for (const r of ['fighter', 'assassin', 'mage', 'marksman', 'support']) { if (out.length >= 5 || used.has(r)) continue; const pool = by(r === 'fighter' ? ['fighter', 'tank'] : [r]).filter(h => !out.includes(h)); if (pool.length) out.push(rnd(pool)); }
  while (out.length < 5) out.push(rnd(HERO_IDS.filter(h => !out.includes(h)))); return out;
}
const pickOne = a => a[Math.floor(Math.random() * a.length)];
function begin() { leave(); enter(mode === 'five' ? new Sim({ blue: team(picked), red: team(), player: 0, difficulty: diff }) : new Sim({ blue: [picked], red: [pickOne(HERO_IDS.filter(h => h !== picked))], player: 0, difficulty: diff, mode: 'duel' })); }
function enter(s) {
  sim = s; me = sim.player; over = paused = false; acc = 0; texts = []; bars.clear(); lockCam = true; aiming = -1; amove = false; held = false; pad.reset(); view.zoom = S.touch ? .86 : 1; slowT = 0;
  view.start(sim); view.warm(); lastT = 0; miniBg = paintGround(600); $('menu').hidden = true; $('hud').hidden = false; $('modal').hidden = $('shop').hidden = $('board').hidden = true; $('feed').innerHTML = ''; cam = { x: me.x, z: me.z }; buildBar(); say(sim.mode === 'duel' ? '沿中路推進，擊碎敵方劍碑與靈脈' : `鎮守${ROLE[me.role]}，擊碎沿途敵方劍碑`, 0, 5);
}
const ROLE = { 0: '北路', 1: '中路', 2: '南路', jungle: '靈獸林' };

// ---------- HUD ----------
function buildBar() {
  $('pic').style.cssText = face(me.hid); $('app').style.setProperty('--hc', hex(me.def.c2));
  $('skills').innerHTML = me.def.skills.map((s, i) => `<button class="sk ${i === 2 ? 'ult' : ''}" data-s="${i}" aria-label="${s.n}">${skillIcon(me.hid, i)}<span class="key">${KEYS[i]}</span><span class="cd"></span></button>`).join('') + [['瞬', 'F'], ['癒', 'D'], ['歸', 'B']].map(([n, k], i) => `<button class="sk sm" data-u="${i}" aria-label="${n}">${utilIcon(i)}<span class="key">${k}</span><span class="cd"></span></button>`).join('');
  $('heads').innerHTML = sim.heroes.map(h => `<div class="hd ${h.team ? 'e' : ''}" style="${face(h.hid)}"><em></em></div>`).join('');
}
const cdStyle = (el, v, max) => { const c = el.querySelector('.cd'); c.textContent = v > 0 ? (v < 1 ? v.toFixed(1) : Math.ceil(v)) : ''; c.style.background = v > 0 ? `conic-gradient(transparent ${(1 - v / max) * 360}deg,#0a1215c8 0)` : ''; };
let hudT = 0;
function hud(dt) {
  if ((hudT -= dt) > 0) return; hudT = .08; const m = Math.floor(sim.time / 60), s = Math.floor(sim.time % 60); $('clock').textContent = `${m}:${String(s).padStart(2, '0')}`; $('kb').textContent = sim.kills[0]; $('kr').textContent = sim.kills[1];
  const sh = sim.shieldOf(me), tot = Math.max(me.maxHp, me.hp + sh); $('hpf').style.width = me.hp / tot * 100 + '%'; $('shf').style.left = me.hp / tot * 100 + '%'; $('shf').style.width = sh / tot * 100 + '%'; $('hpt').textContent = `${Math.ceil(me.hp)} / ${Math.round(me.maxHp)}`; $('mpf').style.width = me.mp / me.maxMp * 100 + '%'; $('mpt').textContent = `${Math.floor(me.mp)} / ${Math.round(me.maxMp)}`; $('xpf').style.width = (me.level >= MAX_LEVEL ? 100 : me.xp / xpNeed(me.level) * 100) + '%'; $('lvl').textContent = me.level; $('gold').textContent = `${Math.floor(me.gold)} 靈石${S.touch ? '・閣' : '　P'}`;
  const els = $('skills').children; me.def.skills.forEach((k, i) => { const e = els[i], L = me.level < SKILL_LV[i]; e.classList.toggle('lock', L); e.classList.toggle('nomp', !L && me.mp < k.mp); e.classList.toggle('on', aiming === i); cdStyle(e, me.cds[i], k.cd * (1 - me.st.cdr)); }); cdStyle(els[4], me.sumCd[0], 100); cdStyle(els[5], me.sumCd[1], 75); cdStyle(els[6], me.recall, 5);
  $('slots').innerHTML = Array.from({ length: 6 }, (_, i) => { const id = me.items[i]; return id ? `<div class="it f" data-it="${i}">${ITEMS[id].i}</div>` : '<div class="it"></div>'; }).join('');
  sim.heroes.forEach((h, i) => { const e = $('heads').children[i]; e.classList.toggle('x', !h.alive); e.lastChild.textContent = h.alive ? '' : Math.ceil(h.respawn - sim.time); });
  const t = me.st; $('stats').innerHTML = [['劍勢', t.atk], ['靈力', t.ap], ['護甲', t.armor], ['法抗', t.mr], ['攻速', t.as.toFixed(2)], ['移速', t.ms.toFixed(1)], ['戰績', `${me.k}/${me.d}/${me.a}`], ['斬妖', me.cs]].map(([a, b]) => `<span>${a}</span><b>${typeof b === 'number' ? Math.round(b) : b}</b>`).join('');
  $('dead').hidden = me.alive || over; if (!me.alive) $('dead').innerHTML = `<b>${Math.max(0, Math.ceil(me.respawn - sim.time))}</b>息後重塑肉身，可趁現在挑選法寶`;
  $('tip').textContent = room && performance.now() - room.last > 2500 ? '連線不穩，等待對手回應…' : !me.alive ? '' : me.recall ? `歸宗中 ${me.recall.toFixed(1)}` : amove ? '攻擊移動：左鍵點選目的地' : !lockCam && !S.touch ? '自由鏡頭（Y 鎖定，空白鍵回到修士）' : '';
  if (!$('shop').hidden) shop(); if (!$('board').hidden) $('board').innerHTML = table(); drawMini();
}
let annT; function say(t, tm, sec = 3) { const a = $('ann'); a.textContent = t; a.style.color = tm === 1 ? 'var(--red)' : tm === 0 ? '#b9dcff' : '#e2efff'; a.classList.add('on'); clearTimeout(annT); annT = setTimeout(() => a.classList.remove('on'), sec * 1000); }
function feed(h) { const d = document.createElement('div'); d.innerHTML = h; $('feed').append(d); while ($('feed').children.length > 5) $('feed').firstChild.remove(); setTimeout(() => d.remove(), 7000); }
const nm = h => `<b class="${h.team ? 'r' : 'b'}">${h.def.n}</b>`;
function table() {
  return [0, 1].map(t => `<table><tr><th style="width:26%"><span class="${t ? 'r' : 'b'}">${t ? '赤淵教' : '霜霄宗'}</span></th><th>境界</th><th>誅敵/隕落/助戰</th><th>斬妖</th><th>威能</th><th style="width:26%">法寶</th></tr>${sim.heroes.filter(h => h.team === t).map(h => `<tr class="${h.isPlayer ? 'me' : ''}"><td><i class="pt s" style="${face(h.hid)}"></i>${h.def.n}${h.isPlayer ? '（你）' : ''}</td><td>${realm(h.level)}</td><td>${h.k} / ${h.d} / ${h.a}</td><td>${h.cs}</td><td>${Math.round(h.dealt)}</td><td>${h.items.map(i => `<span class="ic">${ITEMS[i].i}</span>`).join('')}</td></tr>`).join('')}</table>`).join('<br>');
}
let shopKey = '', sellK = -1; function shop() {
  const rec = sim.nextItem(me), key = [Object.keys(ITEMS).map(i => +(me.gold >= itemCost(i, me.items))).join(''), me.items, rec, me.autoBuy, sellK].join('|'); if (key === shopKey && $('shop').innerHTML) return; shopKey = key; const sc = $('shop').scrollTop;
  const card = id => { const i = ITEMS[id], c = itemCost(id, me.items); return `<button class="good ${id === rec ? 'rec' : ''}" data-buy="${id}" ${me.gold < c ? 'disabled' : ''}><b>${i.n}<i>${c}</i></b><span>${statText(i.s)}${i.t ? '<br>' + i.t : ''}</span></button>`; }, ids = Object.keys(ITEMS);
  $('shop').innerHTML = `<header><h2>萬寶閣</h2><label><input type="checkbox" id="auto" ${me.autoBuy ? 'checked' : ''}> 自動換取推薦法寶</label><button class="close" data-close>關閉</button></header><h3>隨時可買。亮框為推薦。</h3>${me.items.length ? `<h3>身上法寶，點兩下以六成價賣出</h3><div class="own">${me.items.map((i, k) => `<button data-sell="${k}">${sellK === k ? `賣出 +${Math.round(ITEMS[i].g * .6)}` : ITEMS[i].n}</button>`).join('')}</div>` : ''}<h3>下品</h3><div class="goods">${ids.filter(i => !ITEMS[i].from).map(card).join('')}</div><h3>上品法寶（已有材料會自動折抵）</h3><div class="goods">${ids.filter(i => ITEMS[i].from).map(card).join('')}</div>`; $('shop').scrollTop = sc;
}
$('shop').onclick = e => { if (e.target.id === 'auto') { me.autoBuy = e.target.checked; return; } if (e.target.closest('[data-close]')) return void ($('shop').hidden = true); const q = e.target.closest('[data-sell]'); if (q) { const k = +q.dataset.sell; if (sellK === k) { me.autoBuy = false; sim.sell(me, k); play('gold'); sellK = -1; } else sellK = k; return shop(); } sellK = -1; const b = e.target.closest('[data-buy]'); if (b) { if (sim.buy(me, b.dataset.buy)) play('buy'); else { play('no'); say('儲物袋已滿，或已擁有這件法寶', 2, 1.5); } shopKey = ''; shop(); } };
$('gold').onclick = () => toggleShop(); const toggleShop = () => { shopKey = ''; $('shop').hidden = !$('shop').hidden; if (!$('shop').hidden) shop(); };
$('slots').oncontextmenu = e => { e.preventDefault(); const b = e.target.closest('[data-it]'); if (b) { me.autoBuy = false; sim.sell(me, +b.dataset.it); play('gold'); } };

// 提示框
const tt = document.createElement('div'); tt.id = 'tt'; tt.hidden = true; $('app').append(tt);
addEventListener('mouseover', e => { if (S.touch) return void (tt.hidden = true); const s = e.target.closest?.('[data-s]'), u = e.target.closest?.('[data-u]'), i = e.target.closest?.('[data-it]'); if (!me || !(s || u || i)) return void (tt.hidden = true); let h = ''; if (s) { const k = me.def.skills[s.dataset.s]; h = `<b>${k.n}</b><small>冷卻 ${(k.cd * (1 - me.st.cdr)).toFixed(1)} 秒・耗真元 ${k.mp}${me.level < SKILL_LV[s.dataset.s] ? `・${SKILL_LV[s.dataset.s]} 層解鎖` : ''}</small>${skillText(k, me)}`; } else if (u) h = [['縮地', '瞬間挪移一小段距離，可穿越山壁。冷卻 100 秒。'], ['回春丹', '回復 22% 最大氣血並短暫加速。冷卻 75 秒。'], ['歸宗', '原地施法 5 秒後返回宗門。受傷或移動會中斷。']][u.dataset.u].map((x, j) => (j ? x : `<b>${x}</b><br>`)).join(''); else { const q = ITEMS[me.items[i.dataset.it]]; if (!q) return; h = `<b>${q.n}</b><br>${statText(q.s)}${q.t ? '<br>' + q.t : ''}<small>右鍵賣出</small>`; } tt.innerHTML = h; tt.hidden = false; const r = (s || u || i).getBoundingClientRect(); tt.style.left = clamp(r.left - 60, 8, S.w - 300) + 'px'; tt.style.bottom = S.h - r.top + 8 + 'px'; });

function drawMini() {
  const w = mini.width, h = mini.height, X = x => (x + HW) / (2 * HW) * w, Z = z => (z + HH) / (2 * HH) * h; mc.drawImage(miniBg, 0, 0, w, h); mc.fillStyle = '#16232a55'; mc.fillRect(0, 0, w, h);
  mc.globalAlpha = .45; mc.drawImage(view.fogC, 0, 0, w, h); mc.globalAlpha = 1; const C = ['#6fb4ff', '#ff6d50', '#e9cf83'];
  for (const c of sim.camps) if (c.unit && c.unit.vis[0]) { mc.fillStyle = C[2]; mc.beginPath(); mc.arc(X(c.x), Z(c.z), c.kind === 'beast' ? 5 : 2.2, 0, 7); mc.fill(); } for (const p of sim.picks) if (p.ready && view.lit(p.x, p.z)) { mc.fillStyle = hex(PICKUP[p.kind].c); mc.fillRect(X(p.x) - 1.6, Z(p.z) - 1.6, 3.2, 3.2); } if (sim.bell.ready) { mc.strokeStyle = '#ffd36b'; mc.lineWidth = 2; mc.beginPath(); mc.arc(X(sim.bell.x), Z(sim.bell.z), 5, 0, 7); mc.stroke(); }
  for (const u of sim.units) { if (!u.alive || !u.vis[0] || u.type === 'hero' || u.type === 'monster') continue; mc.fillStyle = C[u.team]; const s = u.type === 'minion' ? 2.6 : u.type === 'tower' ? 7 : 11; mc.fillRect(X(u.x) - s / 2, Z(u.z) - s / 2, s, s); }
  for (const u of sim.heroes) { if (!u.alive || !u.vis[0]) continue; mc.strokeStyle = u === me ? '#ffd86b' : C[u.team]; mc.lineWidth = 2.5; mc.beginPath(); mc.arc(X(u.x), Z(u.z), 8.5, 0, 7); mc.save(); mc.clip(); mc.drawImage(PORT[u.hid], X(u.x) - 9, Z(u.z) - 9, 18, 18); mc.restore(); mc.stroke(); mc.fillStyle = u.hid === 'zhi' ? '#222' : '#fff'; mc.font = '700 9px sans-serif'; mc.textAlign = 'center';  }
  const a = view.pick(0, 0), b = view.pick(S.w, S.h), c = view.pick(S.w, 0), d = view.pick(0, S.h); mc.strokeStyle = '#fff9'; mc.lineWidth = 1; mc.beginPath(); for (const p of [a, c, b, d]) mc.lineTo(X(p.x), Z(p.z)); mc.closePath(); mc.stroke();
}

// ---------- 血條與傷害數字 ----------
function overlay(al, dt) {
  oc.clearRect(0, 0, S.w, S.h); const L = (a, b) => a + (b - a) * al;
  const heads = []; for (const u of sim.heroes) if (u.alive && u.vis[0]) { const X = L(u.px, u.x), Z = L(u.pz, u.z), a = view.project(X, 3.9, Z), b = view.project(X, 0, Z); if (a[2]) heads.push([u, a[0] - 20, a[1], a[0] + 20, b[1] + 4]); }
  for (const u of sim.units) {
    if (!u.alive || !u.vis[0] || u.buffs.some(b => b.untarget)) continue; if (u.type === 'monster' && u.hp >= u.maxHp && dist(u, me) > 14) continue; const q = S.touch ? .78 : 1, top = u.type === 'hero' ? (TOP[u.hid] || 4) : u.type === 'tower' ? 8.6 : u.type === 'core' ? 8 : u.kind === 'beast' ? 7 : u.kind === 'elite' || u.type === 'monster' ? 3.4 : 2.1; const [x, y, ok] = view.project(L(u.px, u.x), top, L(u.pz, u.z)); if (!ok || x < -80 || y < -30 || x > S.w + 80 || y > S.h + 30) continue;
    const H = u.type === 'hero', w = q * (H ? 78 : u.type === 'minion' ? 38 : u.kind === 'beast' || u.type === 'core' ? 150 : 84), h = H ? (S.touch ? 6 : 7) : u.type === 'minion' ? 4 : 6, col = u === me ? '#6fd36f' : u.team === 0 ? '#4f9dff' : u.team === 1 ? '#e8573c' : '#e0b04a', X = Math.round(x - w / 2), Y = Math.round(y - h - (H ? 9 : 4)), sh = H ? sim.shieldOf(u) : 0, tot = Math.max(u.maxHp, u.hp + sh);
    let bh = bars.get(u.id) ?? u.hp; bh = bh > u.hp ? Math.max(u.hp, bh - u.maxHp * dt * .6) : u.hp; bars.set(u.id, bh);
    oc.globalAlpha = heads.some(([o, a, b, c, d]) => o !== u && X < c && X + w > a && Y < d && Y + h > b) ? (H ? .5 : .22) : .92;
    oc.fillStyle = '#0c1518e0'; oc.fillRect(X - 1.5, Y - 1.5, w + 3, h + (H ? 6 : 3)); oc.fillStyle = '#f5e3b4'; oc.fillRect(X, Y, w * bh / tot, h); oc.fillStyle = col; oc.fillRect(X, Y, w * u.hp / tot, h); if (sh) { oc.fillStyle = '#e9edf0'; oc.fillRect(X + w * u.hp / tot, Y, w * sh / tot, h); }
    if (H) { oc.fillStyle = '#0c151890'; for (let q = 250; q < tot; q += 250) oc.fillRect(X + w * q / tot, Y, 1, h * .6); oc.fillStyle = '#5b9ee0'; oc.fillRect(X, Y + h + 1, w * u.mp / u.maxMp, 2); oc.fillStyle = '#0c1518'; oc.fillRect(X - 17, Y - 1.5, 15.5, h + 6); oc.fillStyle = '#d5e6ff'; oc.font = '700 11px ' + KAI; oc.textAlign = 'center'; oc.fillText(u.level, X - 9.5, Y + h / 2 + 5); txt(u === me ? '你' : u.def.n, x, Y - 5, S.touch ? 11 : 13, u === me ? '#a8d4ff' : '#f0f4fc'); const st = u.buffs.find(b => b.stun) ? '暈眩' : u.buffs.find(b => b.root) ? '定身' : ''; if (st) txt(st, x, Y - 19, 14, '#ffd24d'); } else if (u.kind === 'beast') txt('玄淵蛟', x, Y - 5, 14, '#ffd98a'); else if ((u.type === 'tower' || u.type === 'core') && u.team === 1 && sim.immune(u) && dist(u, me) < 20) txt('需先破前方劍碑', x, Y - 5, 12, '#ddd'); oc.globalAlpha = 1;
  }
  if (bars.size > 400) bars.clear();
  for (const t of texts) { t.t += dt; const k = t.t / t.life, [x, y, ok] = view.project(t.x, 2.2 + k * 2, t.z); if (ok) { oc.globalAlpha = Math.min(1, (1 - k) * 2.5); txt(t.s, x + 52 + t.o * .6, y, t.size * (k < .12 ? 1 + (.12 - k) * 4 : 1), t.c); oc.globalAlpha = 1; } } texts = texts.filter(t => t.t < t.life);
}
const TOP = { pan: 4.6 };
function txt(s, x, y, size, c) { oc.font = `700 ${size}px ${KAI}`; oc.textAlign = 'center'; oc.lineWidth = 3; oc.lineJoin = 'round'; oc.strokeStyle = '#0c1518d0'; oc.strokeText(s, x, y); oc.fillStyle = c; oc.fillText(s, x, y); }
const pop = (s, x, z, c, size = 17, life = .8) => { if (texts.length < 70) texts.push({ s, x, z, c, size, life, t: 0, o: (Math.random() - .5) * 34 }); };

function events() {
  const vol = o => o.x == null ? 1 : clamp(1.1 - Math.hypot(o.x - view.focus.x, o.z - view.focus.z) / 30, 0, 1);
  for (const e of sim.events) {
    if (!(e.t === 'fx' && e.x != null && !view.lit(e.x, e.z))) view.event(e);
    if (e.t === 'hit') { if (e.src === me && e.tgt !== me) pop(e.crit ? e.amt + '!' : e.amt, e.x, e.z, e.type === 'm' ? '#c9b2ff' : e.crit ? '#ffb13d' : '#eaf6ff', e.crit ? 25 : 17); else if (e.tgt === me && e.amt > 3) pop('-' + e.amt, e.x, e.z, '#ff8269', 17); }
    else if (e.t === 'heal') { if (e.tgt === me || e.src === me) pop('+' + e.amt, e.x, e.z, '#9df08a', 16); } else if (e.t === 'pick') { if (e.u === me) { const c = PICKUP[e.kind]; pop(c.n, e.x, e.z, hex(c.c), 16, 1.2); play('gold'); } if (e.u.vis[0]) view.fxEvent({ kind: 'ring', x: e.x, z: e.z, r: 2.2, c: PICKUP[e.kind].c }); } else if (e.t === 'gold') { if (e.u === me && e.amt >= 20) { pop('+' + e.amt + ' 靈石', e.x, e.z, '#ffd86b', 14, 1.1); play('gold'); } }
    else if (e.t === 'attack') { if (e.u.vis[0] && e.u.type === 'hero') play(e.u.st.range > 5 ? 'shot' : 'swing', vol(e.u) * (e.u === me ? 1 : .5)); } else if (e.t === 'cast') { if (e.u.vis[0]) play('cast', vol(e.u) * (e.u === me ? 1 : .6)); }
    else if (e.t === 'fx') { if (e.kind === 'burst' && e.r > 2.5 || e.kind === 'beam') play('boom', vol(e) * .6); else if (e.kind === 'thunder' || e.kind === 'bolt') play('thunder', vol(e) * .5); else if (e.kind === 'heal') play('heal', vol(e.u) * .7); }
    else if (e.t === 'level') { if (e.u === me) { play('level'); const n = { 2: '，領悟二式', 4: '，領悟絕學' }[me.level] || ''; if (n || me.level % 3 === 1) say(`${me.level % 3 === 1 ? '突破・' : ''}${realm(me.level)}${n}`, 2, 2.4); } }
    else if (e.t === 'announce') { say(e.alt && e.team !== 0 ? e.alt : e.text, e.team, e.big ? 4 : 3); if (/鐘/.test(e.text)) play('bell'); else play('boom'); }
    else if (e.t === 'kill') { feed(`${e.killer ? nm(e.killer) : '劍碑'} 誅敗 ${nm(e.victim)}`); play(e.victim === me ? 'dead' : 'kill'); const k = e.killer; if (e.victim === me) say('你已隕落', 1, 2); else if (e.first) say(`${k.def.n} 一劍見血，首開殺戒`, k.team); else if (e.multi >= 2) say(`${k === me ? '你' : k.def.n} ${['', '', '連斬二修', '連斬三修', '連斬四修', '一人滅宗'][Math.min(5, e.multi)]}！`, k.team); else if (k === me) say(`你誅敗了${e.victim.def.n}`, 0, 2); }
    else if (e.t === 'spawn' && e.u === me) { lockCam = true; } else if (e.t === 'end') finish();
  }
  sim.events.length = 0;
}
function finish() { over = true; const w = sim.winner === 0; play(w ? 'win' : 'dead'); cam = { x: w ? 87 : -87, z: 0 }; lockCam = false; aiming = -1; const S0 = sim; setTimeout(() => { if (sim !== S0 || !over || !$('modal').hidden) return; $('shop').hidden = $('board').hidden = true; $('modal').hidden = false; $('modal').innerHTML = `<div><h2 class="${w ? 'b' : 'r'}">${w ? '霄雲獨照' : '道途未盡'}</h2><p>${w ? '勝利。赤淵教靈脈已碎，霜霄宗威震一方。' : '落敗。宗門靈脈失守，來日再戰。'}　歷時 ${$('clock').textContent}</p>${table()}<div class="acts"><button class="primary" data-act="again">再戰一場</button><button data-act="menu">另擇修士</button></div></div>`; }, 2600); }
function pause(on) {
  if (over || !sim) return; paused = on && !room; pad.reset(); $('board').hidden = true; $('modal').hidden = !on; if (!on) return; const k = [['右鍵', '移動／攻擊目標（可按住）'], ['E', '身法：每位修士專屬的位移'], ['Q W R', '技能：按住瞄準，放開施放'], ['A＋左鍵', '攻擊移動，沿路自動攻擊'], ['F', '縮地（可穿越山壁）'], ['D', '回春丹：回復氣血'], ['B', '歸宗'], ['P', '萬寶閣'], ['Tab', '戰績'], ['Y', '鎖定／自由鏡頭'], ['空白鍵', '按住看自己的修士'], ['滾輪', '縮放'], ['S', '停止動作'], ['M', '靜音'], ['Esc', '暫停／取消瞄準']];
  if (S.touch) k.splice(0, 99, ['左手', '在左半邊按住拖動即可移動'], ['攻擊', '按住持續普攻，優先打修士'], ['兵／碑', '只打符兵，或只打劍碑'], ['技能', '輕點自動瞄準；按住拖曳手動瞄準'], ['取消', '拖到取消圈放開就不施放'], ['身法', '每位修士專屬的位移，輕點朝移動方向施放'], ['縮地', '瞬間挪移，可穿越山壁'], ['丹／歸', '回復氣血／返回宗門'], ['小地圖', '按住查看別處']);
  $('modal').innerHTML = `<div><h2>${room ? '對戰說明' : '入定'}</h2>${room ? '<p>聯機對戰不會暫停，看完請盡快返回。</p>' : ''}${lastErr ? `<p class="r">曾發生錯誤：${lastErr}</p>` : ''}<p>隨己方符兵推進，讓它們替你承受劍碑攻擊。附近沒有符兵時，劍碑受到的傷害大減。野怪與地上的靈物能加快突破：朝露草回復氣血真元，聚靈珠給大量修為，靈石簇給靈石。北側問心鐘能強化符兵並顯露敵蹤，南側玄淵蛟能提升全隊威能。</p><div class="keys">${k.map(([a, b]) => `<kbd>${a}</kbd><span>${b}</span>`).join('')}</div><ul class="sks">${me.def.skills.map((s, i) => `<li><b>${s.n}</b>${skillText(s, me)}</li>`).join('')}</ul><div class="acts"><button class="primary" data-act="resume">繼續</button><button data-act="quality">畫質：${view.q ? '高' : '低'}</button><button data-act="input">操作：${S.touch ? '觸控' : '鍵盤滑鼠'}</button><button data-act="mute">音效開關</button><button data-act="menu">離開</button></div></div>`;
}
$('help').onclick = () => pause(true); $('bd').onclick = () => { $('board').hidden = !$('board').hidden; $('board').innerHTML = table(); }; $('board').onclick = () => { $('board').hidden = true; };
$('modal').onclick = e => { const a = e.target.closest('[data-act]')?.dataset.act; if (a === 'resume') pause(false); else if (a === 'again') { if (!room) return begin(); again[0] = true; e.target.textContent = '等待對手…'; e.target.disabled = true; room.send({ t: 'again' }); rematch(); } else if (a === 'cancel') { leave(); $('modal').hidden = true; } else if (a === 'reload') location.reload(); else if (a === 'invite') { const u = invite(room.code), b = e.target; if (navigator.share && S.touch) navigator.share({ title: '仙霞對決', text: `來一局一對一，房號 ${room.code}`, url: u }).catch(() => {}); else navigator.clipboard.writeText(u).then(() => (b.textContent = '已複製'), () => { $('nets').textContent = u; }); } else if (a === 'quality') { view.quality(view.q ? 0 : 1); view.resize(); pause(true); } else if (a === 'input') { S.touch = !S.touch; resize(); view.zoom = S.touch ? .86 : 1; lockCam = true; drawMenu(); pause(true); } else if (a === 'mute') { e.target.textContent = toggleMute() ? '音效：關' : '音效：開'; } else if (a === 'menu') { pad.reset(); leave(); sim = me = null; paused = false; $('hud').hidden = $('modal').hidden = true; $('menu').hidden = false; } };

// ---------- 操作 ----------
const live = () => sim && !paused && !over, ground = () => view.pick(mouse.x, mouse.y);
function hoverUnit(p) { let b = null, bd = 9; for (const u of sim.units) if (u.alive && u.team !== 0 && u.vis[0] && sim.canHit(me, u)) { const d = Math.min(Math.hypot(u.x - p.x, u.z - p.z), Math.hypot(u.x - p.x, u.z - 1.2 - p.z)) - u.r - (u.type === 'hero' ? 1.1 : .5); if (d < 0 && d - (u.type === 'hero' ? 5 : 0) < bd) { bd = d - (u.type === 'hero' ? 5 : 0); b = u; } } return b; }
function order(fresh) { const p = ground(), t = hoverUnit(p); if (t && fresh) { sim.command(me, { type: 'attack', target: t }); view.clickAt(t.x, t.z, 0xff6547); } else if (!t || !fresh) { if (me.order?.type === 'attack' && !fresh) return; const x = clamp(p.x, -HW + 2, HW - 2), z = clamp(p.z, -HH + 2, HH - 2); sim.command(me, { type: 'move', x, z }); if (fresh) view.clickAt(x, z, 0x9bd0ff); } }
const gl = $('gl'); addEventListener('contextmenu', e => e.preventDefault());
gl.addEventListener('mousedown', e => { if (!live() || S.touch) return; ({ x: mouse.x, y: mouse.y } = pt(e)); if (e.button === 2) { if (aiming >= 0) { aiming = -1; return; } amove = false; held = true; heldT = .2; order(true); } else if (e.button === 0 && amove) { const p = ground(), t = hoverUnit(p); sim.command(me, t ? { type: 'attack', target: t } : { type: 'amove', x: p.x, z: p.z }); view.clickAt(p.x, p.z, 0xff6547); amove = false; } }); let heldT = 0;
addEventListener('mouseup', e => { if (e.button === 2) held = false; if (e.button === 0) miniDrag = false; }); addEventListener('mousemove', e => { ({ x: mouse.x, y: mouse.y } = pt(e)); mouse.in = true; if (miniDrag) miniGo(e); }); document.addEventListener('mouseleave', () => (mouse.in = false)); addEventListener('blur', () => { held = false; aiming = -1; spaceHeld = false; if (live() && !room) pause(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { pad.reset(); if (live() && !room) pause(true); } else { lastT = 0; if (room) room.last = performance.now(); } });
let miniDrag = false; const miniPos = e => { const p = pt(e); return { x: (p.x - mini.offsetLeft) / mini.offsetWidth * 2 * HW - HW, z: (p.y - $('hud').offsetTop - mini.offsetTop) / mini.offsetHeight * 2 * HH - HH }; }, miniGo = e => { const p = miniPos(e); cam = { x: clamp(p.x, -HW, HW), z: clamp(p.z, -HH, HH) }; lockCam = false; };
mini.addEventListener('pointerdown', e => { if (!S.touch || !live()) return; e.preventDefault(); const id = e.pointerId, mv = q => { if (q.pointerId === id) miniGo(q); }, up = q => { if (q.pointerId !== id) return; lockCam = true; removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); }; miniGo(e); addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up); });
mini.addEventListener('mousedown', e => { if (!live() || S.touch) return; if (e.button === 2) sim.command(me, { type: 'move', ...miniPos(e) }); else { miniDrag = true; miniGo(e); } });
gl.addEventListener('wheel', e => { view.zoom = clamp(view.zoom + Math.sign(e.deltaY) * .08, .65, 1.35); }, { passive: true });
function castNow(i, at) {
  if (!me.alive) return; const s = me.def.skills[i], p = at || ground(); if (me.level < SKILL_LV[i]) return say(`${SKILL_LV[i]} 層解鎖`, 2, 1.2); if (me.cds[i] > 0) return play('no'); if (me.mp < s.mp) { play('no'); return say('真元不足', 2, 1.2); }
  if (!sim.cast(me, i, p.x, p.z)) { play('no'); if (s.aim === 'unit') say('附近沒有目標', 2, 1); }
}
$('skills').onclick = e => { if (!live() || S.touch) return; const s = e.target.closest('[data-s]'), u = e.target.closest('[data-u]'); if (s && me.def.skills[s.dataset.s].aim === 'self') castNow(+s.dataset.s); if (u?.dataset.u === '1') sim.mend(me); if (u?.dataset.u === '2') sim.startRecall(me); };
addEventListener('keydown', e => {
  if (!sim || e.target.tagName === 'INPUT') return; const k = e.code; if (['Tab', 'Space'].includes(k)) e.preventDefault(); if (e.repeat || e.ctrlKey || e.metaKey) return; if (k === 'Escape') { if (aiming >= 0 || amove) { aiming = -1; amove = false; } else if (!$('shop').hidden) $('shop').hidden = true; else pause($('modal').hidden); return; } if (k === 'KeyM') { say(toggleMute() ? '已靜音' : '已開啟音效', 2, 1); return; } if (!live()) return;
  const i = ['KeyQ', 'KeyW', 'KeyR', 'KeyE'].indexOf(k); if (i >= 0) { if (me.alive) aiming = i; } else if (k === 'KeyA') { amove = true; if (me.alive && !sim.acquire(me, me.st.range + 1)) me.swingAt = sim.time; } else if (k === 'KeyS') { sim.command(me, null); } else if (k === 'KeyF') { const p = ground(); if (!sim.flash(me, p.x, p.z)) play('no'); } else if (k === 'KeyD') { if (!sim.mend(me)) play('no'); } else if (k === 'KeyB') sim.startRecall(me); else if (k === 'KeyP') toggleShop(); else if (k === 'KeyY') { lockCam = !lockCam; cam = { x: me.x, z: me.z }; } else if (k === 'Space') { spaceHeld = true; } else if (k === 'Tab') { $('board').hidden = false; $('board').innerHTML = table(); }
});
addEventListener('keyup', e => { const i = ['KeyQ', 'KeyW', 'KeyR', 'KeyE'].indexOf(e.code); if (e.code === 'Tab') $('board').hidden = true; if (e.code === 'Space') { spaceHeld = false; if (me && !lockCam) cam = { x: me.x, z: me.z }; } if (i >= 0 && aiming === i) { aiming = -1; if (live()) castNow(i); } });

// ---------- 主迴圈 ----------
function step(dt) {
  if (!sim) return view.frameMenu(dt); if (paused) return; pad.update(); watchSpeed(dt); if (!over) { acc += dt; while (acc >= DT) { sim.tick(); acc -= DT; if (sim.winner >= 0) break; } } if (link) { link.capture(); link.update(over ? 1 : dt, room.busy); } events();
  if (held && (heldT -= dt) <= 0 && live()) { heldT = .15; order(false); }
  if (!lockCam && !S.touch && live() && mouse.in && !miniDrag) { const s = 42 * dt, m = 14; if (mouse.x < m) cam.x -= s; if (mouse.x > S.w - m) cam.x += s; if (mouse.y < m) cam.z -= s; if (mouse.y > S.h - m) cam.z += s; cam.x = clamp(cam.x, -HW, HW); cam.z = clamp(cam.z, -HH, HH); }
  const al = over ? 1 : acc / DT, p = pad.aim || ground(), hv = !live() ? null : S.touch ? pad.target : hoverUnit(p); gl.style.cursor = amove ? 'crosshair' : hv ? 'pointer' : 'default'; const t = lockCam || spaceHeld ? { x: me.x, z: me.z - 1 } : cam; view.aim(me, S.touch ? pad.skill : aiming, p); view.frame(al, dt, t, hv); overlay(al, dt); hud(dt);
}
// 連續偏慢時自動降低畫質
let slowT = 0, autoLow = false; function watchSpeed(dt) { if (!S.touch || autoLow || !view.q || document.hidden) return; slowT = dt > .034 ? slowT + dt : Math.max(0, slowT - dt * 2); if (slowT > 3) { autoLow = true; view.quality(0); view.resize(); say('已自動降低畫質以保持順暢', 2, 2); } }
const pad = createTouch({ live, sim: () => sim, me: () => me, castNow, play });
addEventListener('touchstart', () => { if (!S.touch) { S.touch = true; resize(); drawMenu(); } }, { passive: true }); $('gl').addEventListener('touchstart', e => e.preventDefault(), { passive: false });
// 單一畫格出錯時記錄下來並繼續，不讓整場對戰停住
let lastErr = '', errN = 0; function guard(fn) { try { fn(); errN = 0; } catch (e) { console.error(e); lastErr = String(e?.message || e).replace(/[<>&]/g, ' ').slice(0, 120); if (sim) sim.events.length = 0; if (++errN === 90) { paused = !room; netBox('遊戲發生錯誤', lastErr, [['reload', '重新載入'], ['menu', '返回選單']]); } } }
function loop(t) { requestAnimationFrame(loop); rafT = performance.now(); const dt = lastT ? Math.min(.1, (t - lastT) / 1000 || 0) : 0; lastT = t; if (!lost) guard(() => step(dt)); netWatch(); }
// 聯機時分頁被切到背景，仍以計時器推進，避免對手的畫面停住
let bgT = performance.now(), rafT = bgT; setInterval(() => { const n = performance.now(), dt = Math.min(1.5, (n - bgT) / 1000); bgT = n; if (n - rafT < 300 || !room || !sim || over) return; guard(() => { for (acc += dt; acc >= DT; acc -= DT) { sim.tick(); if (sim.winner >= 0) break; } if (link) { link.capture(); link.update(1, room.busy); } events(); }); netWatch(); }, 100);
function netWatch() { if (room?.last && sim && performance.now() - room.last > 20000) gone(); }
// 顯示環境中斷（手機切換程式或記憶體不足時會發生）
let lost = false, lostT; gl.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; pad.reset(); if (live() && !room) paused = true; lostT = setTimeout(() => netBox('畫面中斷', '顯示資源被系統收回，請重新載入。', [['reload', '重新載入']]), 5000); });
gl.addEventListener('webglcontextrestored', () => { clearTimeout(lostT); lost = false; lastT = 0; view.restore(); if (sim && !over && !room) { paused = false; pause(true); } });
const asked = new URLSearchParams(location.search).get('room'); if (/^\d{6}$/.test(asked || '')) { mode = 'online'; $('code').value = asked; $('join').classList.add('primary'); }
drawMenu(); view.showHero(HEROES[picked].c2); requestAnimationFrame(loop);
if (import.meta.env?.DEV) window.__g = { get sim() { return sim; }, get me() { return me; }, get room() { return room; }, get err() { return lastErr; }, view, step, pause: v => (paused = v) };

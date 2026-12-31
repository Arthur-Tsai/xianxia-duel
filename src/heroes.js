// 八位原創修士。技能 fn(sim, 施放者, x, z)；ai 描述電腦何時使用。
const lv = (u, b, g) => b + g * (u.level - 1);
const ang = (u, x, z) => Math.atan2(z - u.z, x - u.x);
const phys = (b, g, r) => u => lv(u, b, g) + r * u.st.atk;
const magi = (b, g, r) => u => lv(u, b, g) + r * u.st.ap;

// 位移時留下的殘光
const trail = (s, u, a, len, c) => s.fx('dash', { x: u.x, z: u.z, a, len, c });

export const HEROES = {
  yan: {
    n: '陸斷川', title: '孤峰劍修', role: 'fighter', roleN: '劍修', c: 0x3d6796, c2: 0x9fd4ff, diff: 1,
    base: { hp: 680, hpL: 98, atk: 64, atkL: 4.2, armor: 26, armorL: 3.4, mr: 24, mrL: 2, as: .72, ms: 6.4, range: 2.7, mp: 320, mpL: 30 },
    passive: { n: '三疊劍意', d: '每第三次普攻追加傷害並回復氣血。' },
    skills: [
      { n: '裂雲斬', d: '向前突進並橫斬前方敵人，造成 {d} 物理傷害。', cd: 7, mp: 35, range: 6, aim: 'dir', ai: 'gap', dmg: phys(60, 14, .7),
        fn(s, u, x, z) { const a = ang(u, x, z), d = this.dmg(u); s.dash(u, u.x + Math.cos(a) * 5, u.z + Math.sin(a) * 5, 24, () => { s.fx('slash', { x: u.x, z: u.z, a, r: 5, c: 0x7fc8ff }); s.cone(u, a, 5, 1.9, t => s.damage(u, t, d, 'p', { skill: 1 })); }); } },
      { n: '周天劍罡', d: '獲得可吸收 {d} 傷害的護盾，並減速周圍敵人。', cd: 12, mp: 50, range: 0, aim: 'self', ai: 'shield', dmg: u => lv(u, 90, 20) + .06 * u.maxHp,
        fn(s, u) { s.shield(u, u, this.dmg(u), 3.5); s.fx('ring', { x: u.x, z: u.z, r: 5, c: 0x8fd0ff }); s.around(u, u.x, u.z, 5, t => s.slow(t, .3, 2)); } },
      { n: '一線天光', d: '凝勢後斬出貫穿長空的劍光，造成 {d} 物理傷害並暈眩 1 秒。', cd: 50, mp: 100, range: 18, aim: 'dir', ai: 'burst', w: 3, dmg: phys(180, 32, 1.2),
        fn(s, u, x, z) { const d = this.dmg(u); s.lock(u, .45); s.line(u, ang(u, x, z), 18, 3, .5, 0x7fc8ff, t => { s.damage(u, t, d, 'p', { skill: 1 }); s.stun(t, 1); }); } },
      { n: '御劍行', d: '乘劍疾行，可越過山壁，並提升 25% 攻速 3 秒。', cd: 11, mp: 30, range: 7, aim: 'dir', ai: 'move',
        fn(s, u, x, z) { const a = ang(u, x, z); trail(s, u, a, 7, 0x7fc8ff); s.buff(u, { id: 'ride', dur: 3, mods: { as: .25 } }); s.dash(u, u.x + Math.cos(a) * 7, u.z + Math.sin(a) * 7, 26); } },
    ],
  },
  zhu: {
    n: '葉緋螢', title: '焚丹女修', role: 'mage', roleN: '術修', c: 0xb5442e, c2: 0xffc861, diff: 2,
    base: { hp: 530, hpL: 74, atk: 50, atkL: 2.4, armor: 18, armorL: 2.6, mr: 22, mrL: 1.6, as: .65, ms: 6.1, range: 9, mp: 480, mpL: 48 },
    passive: { n: '丹火餘毒', d: '技能命中使敵人持續燃燒 3 秒。' },
    skills: [
      { n: '流螢火', d: '擲出一團丹火，命中後爆開，造成 {d} 法術傷害。', cd: 5, mp: 45, range: 14, aim: 'dir', ai: 'poke', w: 1, speed: 20, dmg: magi(75, 17, .65),
        fn(s, u, x, z) { const d = this.dmg(u); s.shoot(u, ang(u, x, z), { kind: 'fire', c: 0xff8a3c, speed: 20, range: 14, r: 1, end: p => { s.fx('burst', { x: p.x, z: p.z, r: 3, c: 0xff8a3c }); s.around(u, p.x, p.z, 3, t => s.damage(u, t, d, 'm', { skill: 1 })); } }); } },
      { n: '地火牢', d: '引地火成牢 3 秒，每半秒造成 {d} 法術傷害並減速。', cd: 11, mp: 70, range: 12, aim: 'point', ai: 'zone', r: 4, dmg: magi(22, 5, .16),
        fn(s, u, x, z) { const d = this.dmg(u); s.zone(u, { x, z, r: 4, delay: .35, dur: 3, every: .5, c: 0xffb04a, kind: 'candles', hit: t => { s.damage(u, t, d, 'm', { skill: 1 }); s.slow(t, .3, .8); } }); } },
      { n: '九曜墜火', d: '九團天火依序墜落，每團造成 {d} 法術傷害。', cd: 55, mp: 120, range: 15, aim: 'point', ai: 'burst', r: 7, dmg: magi(75, 14, .34),
        fn(s, u, x, z) { const d = this.dmg(u); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i ? 1.4 + i * .45 : 0; s.zone(u, { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, r: 3, delay: .4 + i * .15, dur: 0, c: 0xff7a2e, kind: 'meteor', hit: t => s.damage(u, t, d, 'm', { skill: 1 }) }); } } },
      { n: '焰蝶步', d: '化作焰蝶掠開，原地留下烈焰 1.5 秒，每半秒造成 {d} 法術傷害並減速。', cd: 13, mp: 45, range: 6.5, aim: 'dir', ai: 'move', dmg: magi(18, 4, .12),
        fn(s, u, x, z) { const a = ang(u, x, z), d = this.dmg(u); trail(s, u, a, 6.5, 0xff8a3c); s.zone(u, { x: u.x, z: u.z, r: 2.8, delay: .1, dur: 1.5, every: .5, c: 0xff8a3c, kind: 'fire', hit: t => { s.damage(u, t, d, 'm', { skill: 1 }); s.slow(t, .25, .7); } }); s.dash(u, u.x + Math.cos(a) * 6.5, u.z + Math.sin(a) * 6.5, 23); } },
    ],
  },
  pan: {
    n: '石敢岳', title: '荒山體修', role: 'tank', roleN: '體修', c: 0x8a6a3e, c2: 0xffb765, diff: 1,
    base: { hp: 810, hpL: 122, atk: 61, atkL: 3, armor: 32, armorL: 4.2, mr: 28, mrL: 2.6, as: .62, ms: 6.1, range: 2.7, mp: 340, mpL: 30 },
    passive: { n: '玄岩體', d: '脫離戰鬥 6 秒後獲得護盾。' },
    skills: [
      { n: '震嶽步', d: '一步踏碎山石，造成 {d} 法術傷害並減速 35%。', cd: 6, mp: 40, range: 4.5, aim: 'self', ai: 'near', r: 4.8, dmg: u => lv(u, 65, 14) + .04 * u.maxHp,
        fn(s, u) { const d = this.dmg(u); s.fx('burst', { x: u.x, z: u.z, r: 4.8, c: 0xffb765 }); s.around(u, u.x, u.z, 4.8, t => { s.damage(u, t, d, 'm', { skill: 1 }); s.slow(t, .35, 1.8); }); } },
      { n: '崩山撞', d: '以身撞向前方，撞上修士時停下並暈眩 1.1 秒，造成 {d} 法術傷害。', cd: 13, mp: 60, range: 11, aim: 'dir', ai: 'gap', dmg: magi(70, 16, .4),
        fn(s, u, x, z) { const a = ang(u, x, z), d = this.dmg(u), hit = new Set(); s.dash(u, u.x + Math.cos(a) * 11, u.z + Math.sin(a) * 11, 20, null, () => { let stop = false; s.around(u, u.x, u.z, 2, t => { if (hit.has(t.id)) return; hit.add(t.id); s.damage(u, t, d, 'm', { skill: 1 }); s.stun(t, 1.1); if (t.type === 'hero') stop = true; }); return stop; }); } },
      { n: '群山歸寂', d: '將周圍敵人拉向自己並暈眩 1.3 秒，造成 {d} 法術傷害；自身減傷 30%。', cd: 60, mp: 100, range: 6, aim: 'self', ai: 'multi', r: 8, dmg: u => lv(u, 140, 26) + .05 * u.maxHp,
        fn(s, u) { const d = this.dmg(u); s.lock(u, .4); s.buff(u, { id: 'pan', dur: 4, mods: { reduce: .3 } }); s.zone(u, { x: u.x, z: u.z, r: 8, delay: .4, dur: 0, c: 0xffa84f, hit: t => { if (t.type !== 'tower' && t.type !== 'core') { const a = ang(u, t.x, t.z); if (!t.big) s.dash(t, u.x + Math.cos(a) * 2, u.z + Math.sin(a) * 2, 26); } s.damage(u, t, d, 'm', { skill: 1 }); s.stun(t, 1.3); } }); } },
      { n: '踏嶽', d: '縱身躍出，落地時獲得可吸收 {d} 傷害的護盾，並減速周圍敵人。', cd: 14, mp: 40, range: 6, aim: 'dir', ai: 'move', dmg: u => lv(u, 60, 14) + .04 * u.maxHp,
        fn(s, u, x, z) { const a = ang(u, x, z), v = this.dmg(u); s.dash(u, u.x + Math.cos(a) * 6, u.z + Math.sin(a) * 6, 19, () => { s.shield(u, u, v, 3); s.fx('burst', { x: u.x, z: u.z, r: 3.6, c: 0xffb765 }); s.around(u, u.x, u.z, 3.6, t => s.slow(t, .3, 1.2)); }); } },
    ],
  },
  ling: {
    n: '聞疏羽', title: '御風箭修', role: 'marksman', roleN: '遠攻', c: 0x4d8076, c2: 0xe8e2c8, diff: 1,
    base: { hp: 540, hpL: 78, atk: 60, atkL: 4.3, armor: 18, armorL: 2.7, mr: 20, mrL: 1.4, as: .76, ms: 6.2, range: 9.8, mp: 340, mpL: 32 },
    passive: { n: '風痕', d: '連續普攻同一目標時攻速遞增，最多 5 層，每層 6%。' },
    skills: [
      { n: '三翎破風', d: '射出三支羽箭，每支造成 {d} 物理傷害。', cd: 7, mp: 40, range: 12, aim: 'dir', ai: 'poke', speed: 28, dmg: phys(50, 11, .6),
        fn(s, u, x, z) { const d = this.dmg(u), a = ang(u, x, z), seen = new Set(); for (const o of [-.17, 0, .17]) s.shoot(u, a + o, { kind: 'feather', c: 0xbfe8d8, speed: 28, range: 12, r: .8, hit: t => { s.damage(u, t, seen.has(t.id) ? d * .4 : d, 'p', { skill: 1 }); seen.add(t.id); } }); } },
      { n: '踏風訣', d: '向目標方向滑步，並提升 30% 移速與攻速 3 秒。', cd: 13, mp: 45, range: 5.5, aim: 'dir', ai: 'kite', 
        fn(s, u, x, z) { const a = ang(u, x, z); s.dash(u, u.x + Math.cos(a) * 5.5, u.z + Math.sin(a) * 5.5, 22); s.buff(u, { id: 'wind', dur: 3, mods: { msPct: .3, as: .3 } }); } },
      { n: '百羽回天', d: '放出貫穿戰場的靈羽，去程與回程各造成 {d} 物理傷害。', cd: 50, mp: 100, range: 22, aim: 'dir', ai: 'burst', speed: 24, dmg: phys(120, 24, .75),
        fn(s, u, x, z) { const d = this.dmg(u), a = ang(u, x, z), h = t => { s.damage(u, t, d, 'p', { skill: 1 }); s.slow(t, .25, 1); }; s.lock(u, .25); s.shoot(u, a, { kind: 'flock', c: 0xd6f5ea, speed: 24, range: 22, r: 1.8, pierce: 1, hit: h, end: p => s.shoot(u, a + Math.PI, { kind: 'flock', c: 0xd6f5ea, speed: 24, range: 22, r: 1.8, pierce: 1, hit: h, x: p.x, z: p.z }) }); } },
      { n: '迴風躍', d: '借風躍開，可越過山壁，接下來 3 秒攻擊提升 15。', cd: 12, mp: 35, range: 6.5, aim: 'dir', ai: 'move',
        fn(s, u, x, z) { const a = ang(u, x, z); trail(s, u, a, 6.5, 0xbfe0ff); s.buff(u, { id: 'leap', dur: 3, mods: { atk: 15 } }); s.dash(u, u.x + Math.cos(a) * 6.5, u.z + Math.sin(a) * 6.5, 25); } },
    ],
  },
  zhi: {
    n: '夜無棲', title: '無影刺修', role: 'assassin', roleN: '刺修', c: 0x7a2546, c2: 0xff5a7e, diff: 3,
    base: { hp: 600, hpL: 84, atk: 65, atkL: 4.5, armor: 22, armorL: 2.9, mr: 22, mrL: 1.6, as: .74, ms: 6.6, range: 2.7, mp: 320, mpL: 30 },
    passive: { n: '斬虛', d: '對氣血低於 40% 的敵人多造成 18% 傷害。' },
    skills: [
      { n: '影刃', d: '擲出貫穿敵人的影刃，造成 {d} 物理傷害。', cd: 5, mp: 30, range: 11, aim: 'dir', ai: 'poke', speed: 26, dmg: phys(60, 14, .75),
        fn(s, u, x, z) { const d = this.dmg(u); s.shoot(u, ang(u, x, z), { kind: 'blade', c: 0xff5a7e, speed: 26, range: 11, r: 1, pierce: 1, hit: t => s.damage(u, t, d, 'p', { skill: 1 }) }); } },
      { n: '移形換影', d: '閃到指定位置並傷害附近敵人 {d}。參與誅敗修士後立即重置。', cd: 12, mp: 45, range: 7.5, aim: 'point', ai: 'gap', reset: 1, dmg: phys(50, 13, .6),
        fn(s, u, x, z) { const d = this.dmg(u); s.fx('burst', { x: u.x, z: u.z, r: 1.6, c: 0xff5a7e }); s.blink(u, x, z); s.fx('slash', { x: u.x, z: u.z, a: u.ang, r: 3.2, c: 0xff3f68, full: 1 }); s.around(u, u.x, u.z, 3.2, t => s.damage(u, t, d, 'p', { skill: 1 })); } },
      { n: '千影絕殺', d: '散作萬千殘影 1.2 秒無法被選取，對周圍敵人造成 4 次 {d} 物理傷害。', cd: 50, mp: 90, range: 4, aim: 'self', ai: 'multi', r: 5.5, solo: 1, dmg: phys(55, 11, .42),
        fn(s, u) { const d = this.dmg(u); s.buff(u, { id: 'paper', dur: 1.2, untarget: 1, mods: { msPct: .4 } }); s.zone(u, { x: u.x, z: u.z, r: 5.5, delay: .1, dur: 1.15, every: .3, follow: u, c: 0xe0406c, kind: 'papers', hit: t => s.damage(u, t, d, 'p', { skill: 1 }) }); } },
      { n: '掠影', d: '化影穿身而過，對沿途敵人造成 {d} 物理傷害。', cd: 9, mp: 30, range: 7, aim: 'dir', ai: 'move', dmg: phys(35, 9, .4),
        fn(s, u, x, z) { const a = ang(u, x, z), d = this.dmg(u), hit = new Set(); trail(s, u, a, 7, 0xff5a7e); s.dash(u, u.x + Math.cos(a) * 7, u.z + Math.sin(a) * 7, 28, null, () => { s.around(u, u.x, u.z, 1.6, t => { if (hit.has(t.id)) return; hit.add(t.id); s.damage(u, t, d, 'p', { skill: 1 }); }); return false; }); } },
    ],
  },
  heng: {
    n: '白芷寧', title: '靈藥谷醫修', role: 'support', roleN: '醫修', c: 0x5d8f58, c2: 0xb6ff9a, diff: 1,
    base: { hp: 580, hpL: 82, atk: 48, atkL: 2.4, armor: 20, armorL: 2.8, mr: 24, mrL: 1.8, as: .64, ms: 6.2, range: 8.5, mp: 460, mpL: 46 },
    passive: { n: '藥靈護體', d: '附近同門緩慢回復氣血。' },
    skills: [
      { n: '青藤縛', d: '催生靈藤，造成 {d} 法術傷害並定身 1.3 秒。', cd: 9, mp: 50, range: 13, aim: 'dir', ai: 'poke', bind: 1, speed: 19, dmg: magi(65, 14, .45),
        fn(s, u, x, z) { const d = this.dmg(u); s.shoot(u, ang(u, x, z), { kind: 'vine', c: 0x9ed36a, speed: 19, range: 13, r: 1, hit: t => { s.damage(u, t, d, 'm', { skill: 1 }); s.root(t, 1.3); } }); } },
      { n: '甘霖術', d: '治療自己和附近最虛弱的同門，回復 {d} 氣血。', cd: 9, mp: 70, range: 11, aim: 'self', ai: 'heal', dmg: magi(75, 15, .4),
        fn(s, u) { const h = this.dmg(u), a = s.heroes.filter(o => o.alive && o.team === u.team && o !== u && Math.hypot(o.x - u.x, o.z - u.z) < 11).sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0]; s.heal(u, u, h * .7); if (a) { s.heal(u, a, h); s.fx('bolt', { x: u.x, z: u.z, x2: a.x, z2: a.z, c: 0xa8e08a }); } } },
      { n: '長生靈陣', d: '布下靈陣 5 秒，同門每秒回復 {d} 氣血並提升雙抗。', cd: 60, mp: 120, range: 10, aim: 'point', ai: 'ally', r: 7, dmg: magi(65, 12, .25),
        fn(s, u, x, z) { const h = this.dmg(u); s.zone(u, { x, z, r: 7, delay: .2, dur: 5, every: .5, ally: 1, c: 0x8fd06a, kind: 'herbs', hit: t => { if (t.type === 'hero') { s.heal(u, t, h / 2); s.buff(t, { id: 'herb', dur: .8, mods: { armor: 35, mr: 35 } }); } } }); } },
      { n: '乘葉渡', d: '乘靈葉飄離，回復自身 {d} 氣血，並提升 20% 移速 2 秒。', cd: 13, mp: 45, range: 6.5, aim: 'dir', ai: 'move', dmg: magi(35, 8, .2),
        fn(s, u, x, z) { const a = ang(u, x, z); trail(s, u, a, 6.5, 0xa8e08a); s.heal(u, u, this.dmg(u)); s.buff(u, { id: 'leaf', dur: 2, mods: { msPct: .2 } }); s.dash(u, u.x + Math.cos(a) * 6.5, u.z + Math.sin(a) * 6.5, 21); } },
    ],
  },
  lei: {
    n: '駱驚霆', title: '引雷符修', role: 'mage', roleN: '術修', c: 0x5b4a9c, c2: 0xf2d45c, diff: 2,
    base: { hp: 550, hpL: 78, atk: 50, atkL: 2.4, armor: 20, armorL: 2.7, mr: 22, mrL: 1.6, as: .66, ms: 6.2, range: 8.5, mp: 470, mpL: 46 },
    passive: { n: '引雷', d: '每第四次普攻落雷，對目標周圍造成法術傷害。' },
    skills: [
      { n: '連環雷符', d: '雷符在最多 4 名敵人間彈跳，造成 {d} 法術傷害。', cd: 6, mp: 50, range: 10, aim: 'unit', ai: 'unit', dmg: magi(70, 15, .55),
        fn(s, u, x, z) { const d = this.dmg(u), hit = new Set(); let from = u, t = s.nearestEnemy(u, x, z, 4, e => Math.hypot(e.x - u.x, e.z - u.z) < 11.5); if (!t) return false; for (let i = 0; i < 4 && t; i++) { hit.add(t.id); s.fx('bolt', { x: from.x, z: from.z, x2: t.x, z2: t.z, c: 0xf7e27a }); s.damage(u, t, d * (1 - i * .15), 'm', { skill: 1 }); from = t; t = s.nearestEnemy(u, from.x, from.z, 6, e => !hit.has(e.id)); } } },
      { n: '落雷咒', d: '短暫延遲後落雷，造成 {d} 法術傷害並暈眩 1 秒。', cd: 11, mp: 70, range: 12, aim: 'point', ai: 'zone', r: 3.2, dmg: magi(85, 17, .55),
        fn(s, u, x, z) { const d = this.dmg(u); s.zone(u, { x, z, r: 3.2, delay: .65, dur: 0, c: 0xf2d45c, kind: 'thunder', hit: t => { s.damage(u, t, d, 'm', { skill: 1 }); s.stun(t, 1); } }); } },
      { n: '雷雲法身', d: '召雷雲護身 5 秒，每半秒造成 {d} 法術傷害並加速自身。', cd: 55, mp: 120, range: 6, aim: 'self', ai: 'multi', r: 6.5, solo: 1, dmg: magi(38, 7, .2),
        fn(s, u) { const d = this.dmg(u); s.buff(u, { id: 'storm', dur: 5, mods: { msPct: .2, armor: 25, mr: 25 } }); s.zone(u, { x: u.x, z: u.z, r: 6.5, delay: .2, dur: 5, every: .5, follow: u, c: 0x8d7be0, kind: 'storm', hit: t => s.damage(u, t, d, 'm', { skill: 1 }) }); } },
      { n: '電遁', d: '化作電光瞬移，並在離開處落下雷光，造成 {d} 法術傷害。', cd: 14, mp: 50, range: 6.5, aim: 'dir', ai: 'move', dmg: magi(45, 10, .3),
        fn(s, u, x, z) { const a = ang(u, x, z), d = this.dmg(u), ox = u.x, oz = u.z; s.fx('thunder', { x: ox, z: oz, c: 0xbfb2ff }); s.around(u, ox, oz, 3, t => s.damage(u, t, d, 'm', { skill: 1 })); s.blink(u, ox + Math.cos(a) * 6.5, oz + Math.sin(a) * 6.5); s.fx('bolt', { x: ox, z: oz, x2: u.x, z2: u.z, c: 0xbfb2ff }); } },
    ],
  },
  shuang: {
    n: '寒笙', title: '雪原音修', role: 'marksman', roleN: '遠攻', c: 0x7fb3d1, c2: 0xf2f7fa, diff: 2,
    base: { hp: 560, hpL: 82, atk: 62, atkL: 4.5, armor: 19, armorL: 2.7, mr: 20, mrL: 1.4, as: .72, ms: 6.1, range: 9.4, mp: 360, mpL: 34 },
    passive: { n: '寒魄音', d: '普攻使敵人減速 12%。' },
    skills: [
      { n: '冰心調', d: '4 秒內攻速提升 45%，普攻附加 {d} 法術傷害。', cd: 12, mp: 50, range: 9, aim: 'self', ai: 'steroid', dmg: u => lv(u, 12, 3.5) + .1 * u.st.atk,
        fn(s, u) { s.buff(u, { id: 'tune', dur: 4, mods: { as: .45, onHit: this.dmg(u) } }); s.fx('ring', { x: u.x, z: u.z, r: 2.5, c: 0xbfe6fa }); } },
      { n: '寒魄環', d: '震開周圍敵人並減速 40%，造成 {d} 法術傷害。', cd: 13, mp: 55, range: 4, aim: 'self', ai: 'peel', r: 5, dmg: phys(60, 13, .4),
        fn(s, u) { const d = this.dmg(u); s.fx('burst', { x: u.x, z: u.z, r: 5, c: 0xbfe6fa }); s.around(u, u.x, u.z, 5, t => { s.damage(u, t, d, 'm', { skill: 1 }); s.slow(t, .4, 2); if (!t.big && t.type !== 'tower' && t.type !== 'core') { const a = ang(u, t.x, t.z); s.dash(t, u.x + Math.cos(a) * 7, u.z + Math.sin(a) * 7, 20); } }); } },
      { n: '萬里霜音', d: '送出穿越戰場的寒波，命中第一名修士造成 {d} 物理傷害並暈眩 1.5 秒。', cd: 60, mp: 100, range: 45, aim: 'dir', ai: 'snipe', speed: 27, dmg: phys(200, 40, 1.2),
        fn(s, u, x, z) { const d = this.dmg(u); s.lock(u, .35); s.shoot(u, ang(u, x, z), { kind: 'frostwave', c: 0xa6dcf5, speed: 27, range: 45, r: 1.6, heroOnly: 1, hit: t => { s.damage(u, t, d, 'p', { skill: 1 }); s.stun(t, 1.5); s.fx('burst', { x: t.x, z: t.z, r: 3.5, c: 0xbfe6fa }); } }); } },
      { n: '踏雪無痕', d: '踏雪滑行，原地凝出寒霜，造成 {d} 法術傷害並減速 35%。', cd: 13, mp: 40, range: 6.5, aim: 'dir', ai: 'move', dmg: phys(30, 8, .25),
        fn(s, u, x, z) { const a = ang(u, x, z), d = this.dmg(u); trail(s, u, a, 6.5, 0xbfe6fa); s.fx('burst', { x: u.x, z: u.z, r: 3.2, c: 0xbfe6fa }); s.around(u, u.x, u.z, 3.2, t => { s.damage(u, t, d, 'm', { skill: 1 }); s.slow(t, .35, 1.5); }); s.dash(u, u.x + Math.cos(a) * 6.5, u.z + Math.sin(a) * 6.5, 24); } },
    ],
  },
};
export const HERO_IDS = Object.keys(HEROES);

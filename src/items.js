// 裝備：from 為合成材料，擁有時會折抵價格
export const ITEMS = {
  blade: { n: '青銅短刃', g: 300, s: { atk: 14 }, i: '刃' },
  slip: { n: '舊竹簡', g: 320, s: { ap: 24 }, i: '簡' },
  cloth: { n: '麻布甲', g: 300, s: { armor: 16 }, i: '甲' },
  charm: { n: '護身符', g: 300, s: { mr: 16 }, i: '符' },
  bead: { n: '暖玉珠', g: 350, s: { hp: 180 }, i: '玉' },
  tassel: { n: '疾風穗', g: 350, s: { as: .12 }, i: '穗' },
  boots: { n: '踏雲履', g: 700, s: { ms: .8, cdr: .05 }, i: '履', t: '移動速度大幅提升' },
  cleave: { n: '裂石刀', g: 2100, from: ['blade'], s: { atk: 60, apen: .3 }, i: '裂', t: '無視 30% 護甲' },
  sunset: { n: '落霞弓', g: 2000, from: ['tassel'], s: { as: .35, crit: .2, atk: 15 }, i: '霞' },
  blood: { n: '血玉鉤', g: 2000, from: ['blade'], s: { atk: 50, ls: .18 }, i: '血', t: '普攻吸血 18%' },
  swan: { n: '驚翎墜', g: 2300, from: ['blade'], s: { atk: 45, crit: .3, critDmg: .3 }, i: '翎', t: '暴擊傷害 +30%' },
  scroll: { n: '墨魂卷', g: 2400, from: ['slip'], s: { ap: 90, apPct: .2 }, i: '卷', t: '法術強度再提升 20%' },
  frost: { n: '凝霜珮', g: 1900, from: ['slip'], s: { ap: 60, hp: 280 }, u: 'frost', i: '霜', t: '技能命中附帶 20% 減速' },
  chime: { n: '破障鈴', g: 2100, from: ['slip'], s: { ap: 70, mpen: .35 }, i: '鈴', t: '無視 35% 魔抗' },
  turtle: { n: '玄紋甲', g: 1900, from: ['cloth'], s: { armor: 55, hp: 300 }, u: 'thorn', i: '玄', t: '反彈 15% 普攻傷害' },
  veil: { n: '鎮魂帔', g: 1900, from: ['charm'], s: { mr: 55, hp: 350, regen: 6 }, i: '帔' },
  cauldron: { n: '山神鼎', g: 2200, from: ['bead'], s: { hp: 850, regen: 10 }, i: '鼎' },
  gourd: { n: '濟世葫蘆', g: 1700, from: ['bead'], s: { hp: 250, ap: 45, cdr: .15, healPct: .2 }, i: '葫', t: '治療與護盾 +20%' },
  jade: { n: '流光佩', g: 1800, from: ['blade'], s: { atk: 38, hp: 250, cdr: .15 }, i: '流' },
};
export const BUILDS = {
  fighter: ['blade', 'boots', 'jade', 'turtle', 'cleave', 'veil', 'blood'],
  mage: ['slip', 'boots', 'scroll', 'chime', 'frost', 'gourd', 'veil'],
  tank: ['cloth', 'boots', 'turtle', 'veil', 'cauldron', 'gourd', 'frost'],
  marksman: ['tassel', 'boots', 'sunset', 'swan', 'blood', 'cleave', 'veil'],
  assassin: ['blade', 'boots', 'jade', 'cleave', 'swan', 'blood', 'veil'],
  support: ['bead', 'boots', 'gourd', 'frost', 'veil', 'turtle', 'scroll'],
};
export const itemCost = (id, owned) => { let c = ITEMS[id].g; const o = [...owned]; for (const f of ITEMS[id].from || []) { const k = o.indexOf(f); if (k >= 0) { c -= ITEMS[f].g; o.splice(k, 1); } } return c; };
export const STAT_NAMES = { atk: '物攻', ap: '法強', armor: '護甲', mr: '魔抗', hp: '生命', as: '攻速', ms: '移速', cdr: '冷卻縮減', crit: '暴擊率', critDmg: '暴擊傷害', ls: '吸血', apen: '護甲穿透', mpen: '魔抗穿透', regen: '回血/秒', healPct: '治療加成', apPct: '法強加成' };
export const statText = s => Object.entries(s).map(([k, v]) => `${STAT_NAMES[k]} +${v < 1 && k !== 'ms' ? Math.round(v * 100) + '%' : v}`).join('　');

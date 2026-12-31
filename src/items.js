// 法寶：from 為合成材料，擁有時會折抵價格
export const ITEMS = {
  blade: { n: '寒鐵短劍', g: 300, s: { atk: 14 }, i: '劍' },
  slip: { n: '殘缺玉簡', g: 320, s: { ap: 24 }, i: '簡' },
  cloth: { n: '粗布道袍', g: 300, s: { armor: 16 }, i: '袍' },
  charm: { n: '護身黃符', g: 300, s: { mr: 16 }, i: '符' },
  bead: { n: '養氣丹', g: 350, s: { hp: 180 }, i: '丹' },
  tassel: { n: '疾行符', g: 350, s: { as: .12 }, i: '疾' },
  boots: { n: '踏虛靴', g: 700, s: { ms: .8, cdr: .05 }, i: '靴', t: '移動速度大幅提升' },
  cleave: { n: '裂嶽古劍', g: 2100, from: ['blade'], s: { atk: 60, apen: .3 }, i: '嶽', t: '無視 30% 護甲' },
  sunset: { n: '流霞靈弓', g: 2000, from: ['tassel'], s: { as: .35, crit: .2, atk: 15 }, i: '霞' },
  blood: { n: '飲血魂鉤', g: 2000, from: ['blade'], s: { atk: 50, ls: .18 }, i: '血', t: '普攻吸取氣血 18%' },
  swan: { n: '驚鴻劍穗', g: 2300, from: ['blade'], s: { atk: 45, crit: .3, critDmg: .3 }, i: '鴻', t: '暴擊傷害 +30%' },
  scroll: { n: '太虛殘卷', g: 2400, from: ['slip'], s: { ap: 90, apPct: .2 }, i: '卷', t: '靈力再提升 20%' },
  frost: { n: '玄冰魄', g: 1900, from: ['slip'], s: { ap: 60, hp: 280 }, u: 'frost', i: '冰', t: '技能命中附帶 20% 減速' },
  chime: { n: '碎障魂鈴', g: 2100, from: ['slip'], s: { ap: 70, mpen: .35 }, i: '鈴', t: '無視 35% 法抗' },
  turtle: { n: '玄甲陣衣', g: 1900, from: ['cloth'], s: { armor: 55, hp: 300 }, u: 'thorn', i: '甲', t: '反彈 15% 普攻傷害' },
  veil: { n: '鎮魂法衣', g: 1900, from: ['charm'], s: { mr: 55, hp: 350, regen: 6 }, i: '衣' },
  cauldron: { n: '山河寶鼎', g: 2200, from: ['bead'], s: { hp: 850, regen: 10 }, i: '鼎' },
  gourd: { n: '九轉葫蘆', g: 1700, from: ['bead'], s: { hp: 250, ap: 45, cdr: .15, healPct: .2 }, i: '葫', t: '治療與護盾 +20%' },
  jade: { n: '流光劍佩', g: 1800, from: ['blade'], s: { atk: 38, hp: 250, cdr: .15 }, i: '流' },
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
export const STAT_NAMES = { atk: '劍勢', ap: '靈力', armor: '護甲', mr: '法抗', hp: '氣血', as: '攻速', ms: '移速', cdr: '冷卻縮減', crit: '暴擊率', critDmg: '暴擊傷害', ls: '吸血', apen: '破甲', mpen: '破法', regen: '回血/秒', healPct: '治療加成', apPct: '靈力加成' };
export const statText = s => Object.entries(s).map(([k, v]) => `${STAT_NAMES[k]} +${v < 1 && k !== 'ms' ? Math.round(v * 100) + '%' : v}`).join('　');

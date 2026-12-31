// 無畫面跑一場完整對戰，輸出一行 JSON
import { Sim } from '../src/sim.js';
import { HERO_IDS } from '../src/heroes.js';
export function runMatch(seed, diff = 1, limit = 40 * 60) {
  let q = seed * 7919 + 13; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  const pick = () => { const by = [['yan', 'pan'], ['zhi'], ['zhu', 'lei'], ['ling', 'shuang'], ['heng']]; const l = by.map(a => a[Math.floor(r() * a.length)]); if (r() < .4) l[1] = HERO_IDS.find(h => !l.includes(h) && ['yan', 'pan'].includes(h)) || l[1]; return l; };
  const s = new Sim({ blue: pick(), red: pick(), difficulty: diff, seed }); const tl = [];
  while (s.winner < 0 && s.time < limit) { s.tick(); for (const e of s.events) if (e.t === 'announce' && /劍碑/.test(e.text)) tl.push(+(s.time / 60).toFixed(1)); s.events.length = 0; }
  return { seed, win: s.winner, min: +(s.time / 60).toFixed(1), kills: s.kills, firstTower: tl[0], sim: s };
}

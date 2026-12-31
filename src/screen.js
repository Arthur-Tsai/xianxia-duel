// 邏輯畫面：手機直拿時把整個遊戲轉 90 度，永遠以橫向座標運作
export const S = { w: innerWidth, h: innerHeight, rot: false, touch: matchMedia('(pointer:coarse)').matches };
export function layout() {
  const app = document.getElementById('app'); S.rot = S.touch && innerHeight > innerWidth;
  S.w = S.rot ? innerHeight : innerWidth; S.h = S.rot ? innerWidth : innerHeight;
  app.style.width = S.w + 'px'; app.style.height = S.h + 'px'; app.style.transform = S.rot ? `translateX(${innerWidth}px) rotate(90deg)` : 'none';
  app.classList.toggle('rot', S.rot); app.classList.toggle('touch', S.touch);
  app.style.setProperty('--k', Math.max(.72, Math.min(1.35, S.h / 390, S.w / 740)));
}
export const pt = e => (S.rot ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY });

// 開發用：把八位修士的近照與全身照排成一張圖
import * as THREE from 'three'; import { heroModel } from '../src/models.js'; import { studio } from '../src/heroMat.js'; import { HERO_IDS } from '../src/heroes.js';
window.faceSheet = (full = false, yaw = -1.05) => {
  const W = 320, H = full ? 380 : 340, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W, H); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.35; const V = __g.view; const o = document.createElement('canvas'); o.width = W * 4; o.height = H * 2; const g = o.getContext('2d'); studio(r);
  HERO_IDS.forEach((id, i) => { const s = new THREE.Scene(), m = heroModel(id), c = new THREE.PerspectiveCamera(26, W / H, .1, 40); s.background = new THREE.Color(0x6a7f97); V.softLight(s); s.add(m); m.rotation.y = yaw; m.userData.arm.rotation.z = -.9; if (m.userData.orb) m.userData.orb.visible = full; if (full) { c.position.set(0, 2, 9); c.lookAt(0, 1.6, 0); } else { c.position.set(.1, 2.75, 2.6); c.lookAt(.04, 2.62, 0); } r.render(s, c); g.drawImage(r.domElement, i % 4 * W, (i >> 2) * H); });
  document.getElementById('sheet')?.remove(); o.id = 'sheet'; o.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:auto;max-width:none;z-index:9999;background:#000'; document.body.append(o); r.dispose(); studio(V.r);
};

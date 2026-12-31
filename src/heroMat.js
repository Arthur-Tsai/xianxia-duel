// 修士專用材質：依零件種類切換緞面、金屬、皮膚、髮絲、漆甲（aKind 0–4）
import * as THREE from 'three';
const HEAD = `
attribute float aGlow; attribute float aKind; varying float vGlow; varying float vKind; varying vec3 vP; varying vec2 vH;`;
const FN = `
varying float vGlow; varying float vKind; varying vec3 vP; varying vec2 vH; float gLine, gH, gRough, gMetal;
float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.), f * f * (3. - 2. * f)); }
// 原創流雲紋：兩組互相扭曲的等值線，遠看會自動淡出
float cloud(vec2 p, float w) { float n = sin(p.x * 2. + sin(p.y * 2.3) * 1.7) + sin(p.y * 2.9 + sin(p.x * 1.6 + 1.) * 1.5), f = fwidth(n), k = max(w, f * 2.2), d = abs(abs(n) - .55) / k; return exp(-d * d * 1.6) * clamp(w * 1.3 / k, 0., 1.); }`;
const COLOR = `#include <color_fragment>
{ float K = floor(vKind + .5); vec2 q = vec2(atan(vP.z, vP.x) * 2.6, vP.y * 4.2); gLine = 0.; gH = 0.; gRough = .6; gMetal = 0.;
  if (K < .5) { gLine = cloud(q, .1); float soft = n1(vP.y * 9. + n1(vP.x * 7. + vP.z * 8.) * 3.); diffuseColor.rgb *= .74 + .16 * soft; float lum = dot(diffuseColor.rgb, vec3(.3, .6, .1)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 1.5 + .06, diffuseColor.rgb * .62, smoothstep(.2, .45, lum)), gLine * .55); gRough = .58 - gLine * .22; gMetal = gLine * .3; gH = gLine * .0035; }
  else if (K < 1.5) { float e = cloud(q * 2.6 + vP.xz * 5., .2); diffuseColor.rgb *= 1. - e * .5; gRough = .26 + e * .22; gMetal = 1.; gH = -e * .003; }
  else if (K < 2.5) { gRough = .5; }
  else if (K < 3.5) { float x = vH.x * 210., f = clamp(1.4 - fwidth(x), 0., 1.), s = n1(x) * .65 + n1(x * 2.7 + 9.) * .35; s = mix(.5, s, f); diffuseColor.rgb *= .5 + 1.05 * s; gRough = .36 + .2 * s; gH = s * .002 * f; }
  else { gLine = cloud(q * 1.7 + vP.xz * 3., .14); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .66, .72), gLine * .8); gRough = .3; gMetal = .25 + gLine * .7; gH = gLine * .004; } }`;
const BUMP = `#include <normal_fragment_maps>
{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float d = dot(sx, r1); vec3 gr = sign(d) * (dFdx(gH) * r1 + dFdy(gH) * r2); normal = normalize(abs(d) * normal - gr); }`;
const LIT = `#include <emissivemap_fragment>
{ float fr = pow(1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.), 3.5), sk = step(1.5, vKind) * step(vKind, 2.5); totalEmissiveRadiance += diffuseColor.rgb * (vGlow + .05) + vec3(.5, .6, .74) * fr * .12 + sk * diffuseColor.rgb * vec3(.12, .05, .04); }`;
export const heroMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, envMapIntensity: .62 });
heroMat.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow; vKind = aKind; vP = position; vH = uv;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + FN).replace('#include <color_fragment>', COLOR).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;').replace('#include <normal_fragment_maps>', BUMP).replace('#include <emissivemap_fragment>', LIT);
};
export const skinMats = [];
// 攝影棚式柔光環境：大面柔光箱與冷色地平線，金屬才有東西可反射
export function studio(renderer) {
  const s = new THREE.Scene(), box = (c, i, p, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m); };
  s.background = new THREE.Color(0x222b38); box(0xfff4e6, 7, [6, 5, 5], 5, 6); box(0xbfd4f2, 4, [-7, 3, 1], 3, 8); box(0xdde8f8, 3.5, [0, 8, -2], 9, 4); box(0x8fa6c6, 2, [1, 1, -8], 12, 3); box(0x59626e, .8, [0, -7, 0], 14, 14);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, .035).texture; p.dispose(); heroMat.envMap = t; for (const m of skinMats) m.envMap = t; return t;
}

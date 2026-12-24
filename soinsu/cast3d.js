// cast3d.js（2026-12-24 作成）: 素因数バトルの 3D の人・落ちているアイテム・当たったときの粉と紙くず。
// 人 = 体操服と紅白帽の小学生（服と帽子がその人の色）。体は 1 つの形にまとめ、手足はシェーダーで動かす（1 人 = 体 1 回 + 札 1 回で描ける）
import * as THREE from "three";
import { U, FCOM, rng } from "./school3d.js?v=1";

// ================= 形を作る道具 =================
class Geo {
  constructor() { this.p = []; this.n = []; this.t = []; this.q = []; this.u = []; this.i = []; this.c = 0; }
  add(x, y, z, nx, ny, nz, c, k, u = 0, v = 0) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.t.push(c[0] * 255, c[1] * 255, c[2] * 255, 255); this.q.push(k); this.u.push(u, v); return this.c++; }
  // かどの丸い箱。m = 1 辺の分け方（かどの細かさ）
  box(cx, cy, cz, w, h, d, r, col, part = 0, fine = false, shade = 0) {
    const ax = (L) => { const a = L / 2, k = fine ? [0, r * .35, r] : [0, r]; return [...k.map(v => -a + v), ...k.slice().reverse().map(v => a - v)]; }, X = ax(w), Y = ax(h), Z = ax(d), c = hex(col);
    const face = (A, B, f) => { const base = this.c; for (const b of B) for (const a of A) { const [x, y, z] = f(a, b), qx = Math.max(-w / 2 + r, Math.min(w / 2 - r, x)), qy = Math.max(-h / 2 + r, Math.min(h / 2 - r, y)), qz = Math.max(-d / 2 + r, Math.min(d / 2 - r, z)); let nx = x - qx, ny = y - qy, nz = z - qz; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; const k = 1 - shade * (.5 - (y + h / 2) / h); this.add(cx + qx + nx * r, cy + qy + ny * r, cz + qz + nz * r, nx, ny, nz, [c[0] * k, c[1] * k, c[2] * k], part); }
      const n = A.length; for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < n - 1; i++) { const p = base + j * n + i; this.i.push(p, p + 1, p + n + 1, p, p + n + 1, p + n); } };
    const rv = a => a.slice().reverse(); face(X, Y, (a, b) => [a, b, d / 2]); face(rv(X), Y, (a, b) => [a, b, -d / 2]); face(rv(Z), Y, (a, b) => [w / 2, b, a]); face(Z, Y, (a, b) => [-w / 2, b, a]); face(X, rv(Z), (a, b) => [a, h / 2, b]); face(X, Z, (a, b) => [a, -h / 2, b]); return this;
  }
  // 顔の前（-z を向く）に貼る楕円
  dot(x, y, z, rx, ry, col, seg = 12) { const c = hex(col), o = this.add(x, y, z, 0, 0, -1, c, 0); for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; this.add(x + Math.cos(a) * rx, y + Math.sin(a) * ry, z, 0, 0, -1, c, 0); } for (let i = 1; i <= seg; i++) this.i.push(o, o + i + 1, o + i); return this; }
  // 筒（軸 = x / y / z）
  cyl(cx, cy, cz, r0, r1, h, col, ax = "y", seg = 14, cap = true, part = 0) {
    const c = hex(col), P = (a, b, l) => ax === "y" ? [cx + a, cy + l, cz + b] : ax === "x" ? [cx + l, cy + b, cz + a] : [cx + b, cy + a, cz + l], D = (a, b, l) => ax === "y" ? [a, l, b] : ax === "x" ? [l, b, a] : [b, a, l], base = this.c, sl = (r0 - r1) / h;
    for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, s = Math.sin(t), k = Math.cos(t), n = D(s, k, sl), l = Math.hypot(...n); this.add(...P(s * r0, k * r0, -h / 2), n[0] / l, n[1] / l, n[2] / l, c, part); this.add(...P(s * r1, k * r1, h / 2), n[0] / l, n[1] / l, n[2] / l, c, part); }
    for (let i = 0; i < seg; i++) { const p = base + i * 2; this.i.push(p, p + 2, p + 3, p, p + 3, p + 1); }
    if (cap) for (const e of [0, 1]) { const r = e ? r1 : r0; if (r < .004) continue; const n = D(0, 0, e ? 1 : -1), o = this.add(...P(0, 0, e ? h / 2 : -h / 2), ...n, c, part); for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2; this.add(...P(Math.sin(t) * r, Math.cos(t) * r, e ? h / 2 : -h / 2), ...n, c, part); } for (let i = 1; i <= seg; i++) e ? this.i.push(o, o + i, o + i + 1) : this.i.push(o, o + i + 1, o + i); }
    return this;
  }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("aTint", new THREE.BufferAttribute(new Uint8Array(this.t.map(v => Math.max(0, Math.min(255, v)))), 4, true)); g.setAttribute("aPart", new THREE.Float32BufferAttribute(this.q, 1)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); return g; }
}
const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];

// ================= シェーダー =================
const LIMB = `attribute float aPart; uniform vec4 uL;
void limb(inout vec3 p, inout vec3 n){ if (aPart < .5) return; float a = aPart < 1.5 ? uL.x : aPart < 2.5 ? uL.y : aPart < 3.5 ? uL.z : uL.w, y0 = aPart < 2.5 ? .8 : 1.55, c = cos(a), s = sin(a); p.y -= y0; p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c); p.y += y0; n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c); }`;
const CVS = `attribute vec4 aTint; varying vec3 vT; varying vec3 vNo; varying vec3 vP; varying vec2 vUv; uniform mat4 uShM; uniform vec3 uDir; uniform float uShN; varying vec3 vSh; varying float vD; varying float vN; ${LIMB}
void main(){ vec3 p = position, n = normal; limb(p, n); vec4 w = modelMatrix * vec4(p, 1.); vUv = uv; vT = aTint.rgb * aTint.rgb; vNo = normalize(mat3(modelMatrix) * n); vP = w.xyz; vN = max(0., (dot(vNo, uDir) + .2) / 1.2); vSh = (uShM * vec4(w.xyz + vNo * uShN, 1.)).xyz; vec4 mv = viewMatrix * w; vD = length(mv.xyz); gl_Position = projectionMatrix * mv; }`;
const CFS = `varying vec3 vT; varying vec3 vNo; varying vec3 vP; varying vec2 vUv; uniform vec3 uAmb; uniform vec4 uHit; ${FCOM}
#ifdef MAP
uniform sampler2D map;
#endif
void main(){ vec3 n = normalize(vNo), v = normalize(cameraPosition - vP); vec3 al = vT;
#ifdef MAP
  al *= texture2D(map, vUv).rgb;
#endif
  float rim = pow(1. - max(dot(n, v), 0.), 3.); vec3 c = al * (uAmb * (.78 + .3 * n.y) + uSun * sunAt() * .92) + uAmb * rim * .28; c = mix(c, uHit.rgb, uHit.a);
  gl_FragColor = vec4(soft(fogged(c)), 1.);
  #include <colorspace_fragment>
}`;
let GL2 = true, castM = null, outM = null;
const col = () => ({ value: new THREE.Vector3(.5, .45, .4) });
function castMat(own, map) { const d = {}; if (GL2) d.SH = 1; if (map) d.MAP = 1; return new THREE.ShaderMaterial({ defines: d, vertexShader: CVS, fragmentShader: CFS, side: own.two ? THREE.DoubleSide : THREE.FrontSide, uniforms: { ...U, uL: own.uL || { value: new THREE.Vector4(0, 0, 0, 0) }, uAmb: own.uAmb, uHit: own.uHit || { value: new THREE.Vector4(0, 0, 0, 0) }, map: { value: map || null } } }); }
export const outColor = { value: new THREE.Color(1, .1, .08) };

// ================= 人 =================
const HAIR = [0x3b2a22, 0x241c1c, 0x6a432a, 0x4a3324, 0x8a5a34], SKIN = [0xffd9b8, 0xf6c49c, 0xffe2c8, 0xe6ae84], BAG = [0xb0302a, 0x2a2c36, 0x8a5530, 0x2f4a78, 0xc8607a, 0x3f6a50];
function kidGeo(color, s) {
  const R = rng(s * 7919 + 13), hair = HAIR[Math.floor(R() * 5)], skin = SKIN[Math.floor(R() * 4)], bag = BAG[Math.floor(R() * 6)], girl = R() < .5, g = new Geo(), dark = m(color, .72), navy = 0x2b3658;
  [-.17, .17].forEach((x, i) => { const p = i + 1; g.box(x, .66, 0, .3, .36, .32, .07, navy, p, false, .25); g.box(x, .37, 0, .21, .36, .22, .07, skin, p); g.box(x, .17, 0, .23, .16, .24, .05, 0xf6f2e8, p); g.box(x, .075, -.04, .25, .15, .36, .06, 0xf4efe2, p); g.box(x, .035, -.04, .265, .06, .375, .025, dark, p); });
  g.box(0, 1.17, 0, .62, .8, .36, .11, color, 0, true, .22); g.box(0, 1.52, 0, .34, .08, .3, .035, 0xf8f4ea, 0);   // 体操服（その人の色）と白いえり
  g.box(0, 1.24, -.178, .28, .17, .02, .008, 0xfbf8ef, 0); g.box(-.02, 1.26, -.19, .17, .02, .006, .002, 0x5a5650, 0); g.box(0, 1.21, -.19, .21, .02, .006, .002, 0x5a5650, 0);   // 胸の名札
  [-.43, .43].forEach((x, i) => { const p = i + 3; g.box(x, 1.41, 0, .25, .32, .27, .09, color, p, false, .2); g.box(x, 1.25, 0, .262, .05, .282, .022, 0xf8f4ea, p); g.box(x, 1.05, 0, .18, .38, .19, .07, skin, p); g.box(x, .85, -.01, .19, .15, .2, .075, skin, p); });
  // ランドセル（背中 = +z）と肩ひも
  g.box(0, 1.24, .29, .48, .54, .22, .07, bag, 0, true, .2); g.box(0, 1.31, .41, .44, .38, .03, .014, m(bag, 1.18), 0); g.box(0, 1.13, .425, .06, .07, .02, .008, 0xe0c878, 0); for (const x of [-.19, .19]) g.box(x, 1.34, -.176, .075, .4, .03, .012, bag, 0);
  // 頭・髪・紅白帽
  g.box(0, 1.9, 0, .64, .62, .6, .17, skin, 0, true); for (const x of [-.325, .325]) g.box(x, 1.84, .02, .07, .13, .12, .034, skin, 0);
  g.box(0, 2.0, .06, .685, .4, .62, .16, hair, 0, true); if (girl) for (const x of [-.36, .36]) { g.box(x, 1.72, .12, .15, .36, .17, .07, hair, 0); g.box(x, 1.9, .12, .1, .06, .12, .028, color, 0); } else g.box(0, 1.78, .22, .6, .3, .2, .09, hair, 0);
  g.box(0, 2.29, .01, .7, .24, .68, .115, color, 0, true, .15); g.box(0, 2.2, .01, .715, .05, .695, .024, dark, 0); g.box(0, 2.42, .01, .1, .04, .1, .019, dark, 0);
  // 顔
  const z = -.303; for (const x of [-.125, .125]) { g.dot(x, 1.785, z, .046, .07, 0x2a1c18); g.dot(x + .014, 1.812, z - .002, .016, .02, 0xffffff, 8); g.dot(x * 1.65, 1.69, z + .012, .045, .028, 0xf49a86, 10); }
  for (let i = -3; i <= 3; i++) g.dot(i * .017, 1.664 + i * i * .0028, -.304, .0125, .0115, 0xa8483c, 7);   // にっこり
  return g.done();
}
function m(h, k) { const c = hex(h).map(v => Math.min(1, v * k)); return Math.round(c[0] * 255) << 16 | Math.round(c[1] * 255) << 8 | Math.round(c[2] * 255); }
function bandGeo() { const g = new Geo(); g.box(0, 2.22, 0, .77, .15, .77, .05, 0xfaf7ee, 0, true); g.dot(0, 2.22, -.392, .058, .058, 0xd8262b, 16); g.box(.1, 2.02, .42, .1, .36, .02, .009, 0xfaf7ee, 0); g.box(-.06, 2.04, .42, .1, .3, .02, .009, 0xf0ebdc, 0); g.box(.02, 2.22, .4, .12, .13, .05, .02, 0xfaf7ee, 0); return g.done(); }
// 相手をえらんだ目印: 頭の上のえんぴつと、足もとの赤ペンの丸
function pencilGeo() { const g = new Geo(); g.cyl(0, .36, 0, .1, .1, .46, 0xf2b52a, "y", 6); g.cyl(0, .62, 0, .104, .104, .07, 0xb8b8b4, "y", 12); g.cyl(0, .7, 0, .098, .092, .1, 0xe87a80, "y", 12); g.cyl(0, .06, 0, .035, .1, .14, 0xf0d2a4, "y", 6); g.cyl(0, -.045, 0, .002, .035, .07, 0x2a2622, "y", 6); return g.done(); }
function circleTex(w, h, colr, twice) { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"), R = rng(3); g.strokeStyle = colr; g.lineCap = "round"; for (let q = 0; q < (twice ? 2 : 1); q++) for (let i = 0; i < 70; i++) { const a = -.5 + i / 70 * 6.55 + q * .5, b = a + .12, r = w * .42 + q * w * .03 - i * w * .0004, k = r / w * h; g.globalAlpha = .75 + R() * .25; g.lineWidth = w * (.034 + .016 * Math.sin(i * .11)); g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * k); g.lineTo(w / 2 + Math.cos(b) * r, h / 2 + Math.sin(b) * k); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// ================= アイテムの形 =================
function cubeTex() { const c = document.createElement("canvas"); c.width = 384; c.height = 256; const g = c.getContext("2d"), R = rng(8); ["2", "3", "5", "7", "11", "13"].forEach((s, i) => { const x = (i % 3) * 128, y = Math.floor(i / 3) * 128; g.fillStyle = "#e6bd84"; g.fillRect(x, y, 128, 128); for (let k = 0; k < 14; k++) { g.strokeStyle = "rgba(120,70,24,.22)"; g.lineWidth = 1 + R() * 1.5; g.beginPath(); const yy = y + R() * 128; g.moveTo(x, yy); g.bezierCurveTo(x + 40, yy + R() * 8, x + 80, yy - R() * 8, x + 128, yy); g.stroke(); } g.fillStyle = ["#c8322a", "#2b62a8", "#2f8a4e", "#d07a1e", "#7a4aa0", "#c8407a"][i]; g.beginPath(); g.roundRect(x + 14, y + 14, 100, 100, 16); g.fill(); g.fillStyle = "#fffaf0"; g.font = `900 ${s.length > 1 ? 66 : 84}px "M PLUS Rounded 1c",sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(s, x + 64, y + 69); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function itemGeo(k) {
  const g = new Geo();
  if (k === "num") { const a = .21, W = [1, 1, 1]; [[[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]]].forEach(([n, r, t], i) => { const b = g.c, u0 = (i % 3) / 3, v0 = i < 3 ? .5 : 0; for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.add((n[0] + r[0] * p + t[0] * q) * a, (n[1] + r[1] * p + t[1] * q) * a, (n[2] + r[2] * p + t[2] * q) * a, ...n, W, 0, u0 + (p + 1) / 6, v0 + (q + 1) / 4); g.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }); }
  else if (k === "scope") { g.cyl(-.2, 0, 0, .13, .13, .26, 0x7a3a24, "x", 18); g.cyl(-.34, 0, 0, .145, .145, .05, 0xe0b04a, "x", 18); g.cyl(-.07, 0, 0, .14, .14, .03, 0xe0b04a, "x", 18); g.cyl(.04, 0, 0, .1, .1, .22, 0xf0ce78, "x", 18); g.cyl(.15, 0, 0, .108, .108, .03, 0xc08a2c, "x", 18); g.cyl(.26, 0, 0, .072, .072, .22, 0xf0ce78, "x", 18); g.cyl(.38, 0, 0, .095, .08, .05, 0x3a2a20, "x", 18); g.cyl(-.366, 0, 0, .115, .115, .008, 0x9fd0e6, "x", 18); }
  else if (k === "cam") { g.box(0, 0, 0, .52, .32, .2, .045, 0x33302e, 0, true); g.box(0, .13, 0, .525, .1, .205, .035, 0xd9d5ca, 0); g.box(0, .21, 0, .2, .09, .16, .03, 0xd9d5ca, 0); g.box(0, .215, -.085, .13, .05, .01, .004, 0xfff4c0, 0); g.cyl(0, -.02, -.13, .125, .13, .1, 0xc9c5ba, "z", 20); g.cyl(0, -.02, -.19, .1, .115, .06, 0x24221f, "z", 20); g.cyl(0, -.02, -.222, .078, .078, .012, 0x5f8fb8, "z", 20); g.cyl(.18, .2, 0, .035, .035, .05, 0xd8362c, "y", 12); g.box(-.18, .06, -.105, .07, .05, .01, .004, 0x9fc8dc, 0); }
  else { g.cyl(0, 0, 0, .25, .25, .15, 0xfaf7ee, "y", 24, false); g.cyl(0, 0, 0, .235, .235, .15, 0xe2dccb, "y", 24, false); g.dot(0, 0, -.256, .058, .058, 0xd8262b, 16); g.box(.05, -.1, .28, .1, .3, .02, .009, 0xfaf7ee, 0); g.box(-.07, -.08, .28, .1, .24, .02, .009, 0xf0ebdc, 0); g.box(0, 0, .265, .12, .12, .05, .02, 0xfaf7ee, 0); }
  return g.done();
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
const PCOL = { hit: [0xd8322a, 0xf6f2e6, 0xf6f2e6, 0xf0a0a0], kill: [0xffffff, 0xf8f2dc, 0xf2c22a, 0xd8322a, 0x3f86c8, 0x58b060], miss: [0x8a8478, 0xc8c0ac, 0xe08a3a], heal: [0x58b060, 0x9fe08a, 0xffffff] };
const NP = 160, ND = 40;
export class Cast {
  constructor(renderer, scene, school) {
    this.scene = scene; this.school = school; GL2 = renderer.capabilities.isWebGL2; this.geos = {}; this.itemG = {}; this.itemM = {}; this.t = 0; this.avs = new Set();
    this.plateG = new THREE.PlaneGeometry(.74, .36); this.pencilG = pencilGeo(); this.bandG = bandGeo(); this.ringG = new THREE.PlaneGeometry(1.75, 1.75); this.ringG.rotateX(-Math.PI / 2);
    this.ringM = new THREE.MeshBasicMaterial({ map: circleTex(256, 256, "#e0281e", true), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); this.chalkT = circleTex(128, 128, "#ffffff"); this.itemRG = new THREE.PlaneGeometry(1.1, 1.1); this.itemRG.rotateX(-Math.PI / 2);
    // 足もとの丸い影（全員ぶんを 1 回で）
    const bc = document.createElement("canvas"); bc.width = bc.height = 64; const b = bc.getContext("2d"), gr = b.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, "rgba(24,14,10,.62)"); gr.addColorStop(.55, "rgba(24,14,10,.34)"); gr.addColorStop(1, "rgba(24,14,10,0)"); b.fillStyle = gr; b.fillRect(0, 0, 64, 64);
    const bg = new THREE.PlaneGeometry(1.15, .95); bg.rotateX(-Math.PI / 2); this.blob = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 24); this.blob.count = 0; this.blob.frustumCulled = false; this.blob.renderOrder = 6; scene.add(this.blob);
    // 紙くず・チョークのかけら
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(.1, .1, .1), new THREE.MeshBasicMaterial(), NP); this.bits.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NP * 3), 3); this.bits.count = 0; this.bits.visible = false; this.bits.frustumCulled = false; scene.add(this.bits); this.pt = [];
    // チョークの粉
    const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(ND * 3), 3)); dg.setAttribute("d", new THREE.BufferAttribute(new Float32Array(ND * 4), 4)); this.dg = dg; this.dc = new Float32Array(ND * 3);
    this.dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 400 } }, vertexShader: "attribute vec4 d; varying float a; varying vec2 k; uniform float uH; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); a = d.y; k = d.zw; gl_Position = projectionMatrix * mv; gl_PointSize = d.x * uH / -mv.z; }", fragmentShader: "varying float a; varying vec2 k; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (r > 1.) discard; vec3 c = k.x < .5 ? vec3(1., .97, .9) : k.x < 1.5 ? vec3(1., .62, .56) : k.x < 2.5 ? vec3(.66, .92, .58) : vec3(1., .86, .4); gl_FragColor = vec4(c, a * (1. - r) * (1. - r)); }" })); this.dust.frustumCulled = false; this.dust.visible = false; this.dust.renderOrder = 8; scene.add(this.dust); this.ds = [];
    if (!outM) outM = 1;
  }
  avatar(v) {
    const g = new THREE.Group(), key = v.color + "|" + (Math.abs(v.id) % 97), geo = this.geos[key] || (this.geos[key] = kidGeo(v.color, (Math.abs(v.id) % 97) + 3));
    const uL = { value: new THREE.Vector4(0, 0, 0, 0) }, uAmb = col(), uHit = { value: new THREE.Vector4(0, 0, 0, 0) }; const body = new THREE.Mesh(geo, castMat({ uL, uAmb, uHit })); g.add(body);
    const out = new THREE.Mesh(geo, new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uL, uC: outColor }, vertexShader: LIMB + "void main(){ vec3 p = position, n = normal; limb(p, n); vec4 m = modelViewMatrix * vec4(p + n * .05, 1.); gl_Position = projectionMatrix * m; vec4 q = projectionMatrix * vec4(m.xy, m.z - .45, 1.); gl_Position.z = q.z / q.w * gl_Position.w; }", fragmentShader: "uniform vec3 uC; void main(){ gl_FragColor = vec4(uC, 1.);\n#include <colorspace_fragment>\n}" })); out.visible = false; out.renderOrder = -1; g.add(out);
    const band = new THREE.Mesh(this.bandG, castMat({ uL: { value: new THREE.Vector4(0, 0, 0, 0) }, uAmb })); band.visible = false; g.add(band);
    const mark = new THREE.Group(), pencil = new THREE.Mesh(this.pencilG, castMat({ uAmb: { value: new THREE.Vector3(.9, .86, .8) } })), ring = new THREE.Mesh(this.ringG, this.ringM); ring.position.y = .05; ring.renderOrder = 7; mark.add(pencil, ring); mark.visible = false; g.add(mark);
    const cv = document.createElement("canvas"); cv.width = 512; cv.height = 256; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const plate = new THREE.Mesh(this.plateG, new THREE.MeshBasicMaterial({ map: tex, transparent: true })); plate.position.set(0, 2.06, -.365); plate.rotation.y = Math.PI; plate.renderOrder = 9; g.add(plate);
    this.scene.add(g); const av = { g, body, out, band, mark, pencil, ring, plate, ctx: cv.getContext("2d"), tex, key: "", uL: uL.value, uAmb: uAmb.value, uHit: uHit.value, tick: Math.floor(Math.random() * 10), lit: false, hitAt: -1e9, hitKind: "", walk: 0 }; this.avs.add(av); return av;
  }
  drop(av) { this.avs.delete(av); this.scene.remove(av.g); av.tex.dispose(); av.plate.material.dispose(); av.body.material.dispose(); av.out.material.dispose(); av.band.material.dispose(); av.pencil.material.dispose(); }
  // まわりの明るさ（10 コマに 1 回だけ調べて、なめらかに変える）
  shade(av, x, y, z) { if (av.lit && ++av.tick % 10) return; const o = this.school.light(x, y + 1, z, this._l || (this._l = [0, 0, 0])), k = av.lit ? .4 : 1; av.lit = true; av.uAmb.x += (o[0] * o[0] * 1.7 * 1.08 - av.uAmb.x) * k; av.uAmb.y += (o[1] * o[1] * 1.7 * 1.08 - av.uAmb.y) * k; av.uAmb.z += (o[2] * o[2] * 1.7 * 1.08 - av.uAmb.z) * k; }
  blobs(list) { let n = 0; for (const [x, y, z, s, ry] of list) { if (n >= 24) break; _m.compose(_p.set(x, y + .03, z), _q.setFromEuler(_e.set(0, ry || 0, 0)), _s.set(s, 1, s)); this.blob.setMatrixAt(n++, _m); } this.blob.count = n; this.blob.visible = n > 0; this.blob.instanceMatrix.needsUpdate = true; }
  item(kind, colr) {
    const g = new THREE.Group(); if (!this.itemG[kind]) { this.itemG[kind] = itemGeo(kind); this.itemM[kind] = kind === "num" ? cubeTex() : null; }
    const uAmb = { value: new THREE.Vector3(.8, .74, .66) }, mesh = new THREE.Mesh(this.itemG[kind], castMat({ uAmb }, this.itemM[kind])); mesh.position.y = .75; mesh.scale.setScalar(1.25); if (kind === "scope") mesh.rotation.z = .35; g.add(mesh);
    const ring = new THREE.Mesh(this.itemRG, new THREE.MeshBasicMaterial({ map: this.chalkT, color: colr, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); ring.position.y = .035; ring.renderOrder = 7; g.add(ring); g.userData = { mesh, ring, ph: Math.random() * 6 }; this.scene.add(g); return g;
  }
  dropItem(g) { this.scene.remove(g); g.userData.mesh.material.dispose(); g.userData.ring.material.dispose(); }
  // 当たったとき: 粉とかけら。倒したとき: 答案の紙ふぶき
  burst(x, y, z, kind) {
    const n = kind === "kill" ? 46 : 16, C = PCOL[kind] || PCOL.hit; for (let i = 0; i < n && this.pt.length < NP; i++) { const a = Math.random() * 6.283, s = (kind === "kill" ? 1.5 : 1.2) + Math.random() * (kind === "kill" ? 4.2 : 2.6), pap = kind === "kill" || kind === "heal" && i % 2; this.pt.push({ x, y, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 2 + Math.random() * (kind === "kill" ? 5 : 3), rx: Math.random() * 6, ry: Math.random() * 6, rz: 0, w: Math.random() * 14 - 7, t: 0, life: pap ? 1.5 + Math.random() * .7 : .6 + Math.random() * .3, pap, sx: pap ? 1.1 + Math.random() * .9 : .28 + Math.random() * .3, sy: pap ? .06 : .28 + Math.random() * .3, sz: pap ? .9 + Math.random() * 1.1 : .6 + Math.random() * 1.1, c: C[i % C.length] }); }
    const dk = kind === "hit" ? 1 : kind === "heal" ? 2 : kind === "kill" ? 3 : 0; for (let i = 0; i < (kind === "kill" ? 14 : 7) && this.ds.length < ND; i++) { const a = Math.random() * 6.283, s = .4 + Math.random() * 1.5; this.ds.push({ x: x + Math.cos(a) * .2, y: y + (Math.random() - .3) * .5, z: z + Math.sin(a) * .2, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: .3 + Math.random() * .9, t: 0, life: .7 + Math.random() * .5, s: .5 + Math.random() * .6, k: i % 3 ? 0 : dk }); }
  }
  clearFx() { this.pt.length = 0; this.ds.length = 0; this.bits.visible = this.dust.visible = false; this.blob.count = 0; }
  step(dt, H) {
    const P = this.pt; if (P.length || this.bits.visible) {
      for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; if (p.t > p.life) { P[i] = P[P.length - 1]; P.pop(); continue; } p.vy -= (p.pap ? 5.5 : 13) * dt; if (p.pap) { const k = Math.exp(-dt * 2.4); p.vx *= k; p.vz *= k; if (p.vy < -1.5) p.vy = -1.5; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.w * dt; p.ry += p.w * .7 * dt; }
      P.forEach((p, i) => { const k = Math.min(1, (p.life - p.t) * 5); _m.compose(_p.set(p.x, p.y, p.z), _q.setFromEuler(_e.set(p.rx, p.ry, p.rz)), _s.set(p.sx * k, p.sy * k, p.sz * k)); this.bits.setMatrixAt(i, _m); this.bits.setColorAt(i, _c.setHex(p.c)); }); this.bits.count = P.length; this.bits.visible = P.length > 0; if (P.length) { this.bits.instanceMatrix.needsUpdate = true; this.bits.instanceColor.needsUpdate = true; }
    }
    const D = this.ds; if (D.length || this.dust.visible) {
      for (let i = D.length - 1; i >= 0; i--) { const p = D[i]; p.t += dt; if (p.t > p.life) { D[i] = D[D.length - 1]; D.pop(); continue; } const k = Math.exp(-dt * 2.6); p.vx *= k; p.vz *= k; p.vy *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
      const a = this.dg.attributes.position, d = this.dg.attributes.d; D.forEach((p, i) => { const u = p.t / p.life; a.setXYZ(i, p.x, p.y, p.z); d.setXYZW(i, p.s * (.5 + u), .6 * (1 - u) * Math.min(1, u * 12), p.k, 0); }); this.dg.setDrawRange(0, D.length); a.needsUpdate = d.needsUpdate = true; this.dust.visible = D.length > 0; this.dust.material.uniforms.uH.value = H;
    }
  }
}

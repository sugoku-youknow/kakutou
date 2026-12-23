// ハンマー坂の見た目: ふくらんだおもちゃの坂、ピコピコハンマー、しましまの回る棒、空と雲
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { HAMMER, hammerAngle, spinAngle, rgt, fwd, pathAt } from "./sim.js";
export const INK = 0x3b3029, CREAM = 0xfff6e2, RED = 0xf0503c, YEL = 0xffcf33, BLUE = 0x3f9fe0, TAU = Math.PI * 2;
export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
// 形をまとめて1つにする（色は頂点に持たせる）
export class Bag {
  constructor() { this.l = []; this.n = 0; }
  add(g, c, m) { if (m) g.applyMatrix4(m); if (g.index) g = g.toNonIndexed(); this.l.push([g, new THREE.Color(c)]); this.n += g.attributes.position.count; return this; }
  geo() { const p = new Float32Array(this.n * 3), n = new Float32Array(this.n * 3), c = new Float32Array(this.n * 3); let o = 0; for (const [g, k] of this.l) { p.set(g.attributes.position.array, o * 3); n.set(g.attributes.normal.array, o * 3); const q = g.attributes.position.count; for (let i = 0; i < q; i++) { c[(o + i) * 3] = k.r; c[(o + i) * 3 + 1] = k.g; c[(o + i) * 3 + 2] = k.b; } o += q; } const G = new THREE.BufferGeometry(); G.setAttribute("position", new THREE.BufferAttribute(p, 3)); G.setAttribute("normal", new THREE.BufferAttribute(n, 3)); G.setAttribute("color", new THREE.BufferAttribute(c, 3)); return G; }
}
// 大きな形を、場所ごとのかたまりに分ける（見えない所を描かないため）
function chunks(G, size = 32) { const p = G.attributes.position.array, map = new Map(); for (let i = 0; i < p.length; i += 9) { const k = Math.floor((p[i] + p[i + 3] + p[i + 6]) / 3 / size) + "," + Math.floor((p[i + 2] + p[i + 5] + p[i + 8]) / 3 / size); let l = map.get(k); if (!l) map.set(k, l = []); l.push(i); } return [...map.values()].map(l => { const g = new THREE.BufferGeometry(); for (const n of ["position", "normal", "color"]) { const s = G.attributes[n].array, a = new Float32Array(l.length * 9); l.forEach((i, j) => a.set(s.subarray(i, i + 9), j * 9)); g.setAttribute(n, new THREE.BufferAttribute(a, 3)); } g.computeBoundingSphere(); return g; }); }
// 自分のキャラの手前に来たハンマー・門・アーチは、キャラのまわりだけ網目に透かす
export const SEE = { value: new THREE.Vector4(0, 0, 0, 1) };
const seeThrough = m => { const f0 = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { if (f0) f0.call(m, s, r); s.uniforms.uSee = SEE; s.vertexShader = "varying vec4 vCP;\n" + s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vCP = gl_Position;"); s.fragmentShader = "varying vec4 vCP; uniform vec4 uSee;\n" + s.fragmentShader.replace("void main() {", "void main() {\n vec2 sp = vCP.xy / vCP.w; sp.x *= uSee.w; float sd = distance(sp, uSee.xy); if (vCP.w < uSee.z && sd < 0.75) { vec2 q = mod(floor(gl_FragCoord.xy / 2.0), 2.0); float b = (q.x * 2.0 + q.y * 3.0 - 4.0 * q.x * q.y + 0.5) / 4.0; if (b < (1.0 - smoothstep(0.4, 0.75, sd)) * 0.8) discard; }"); }; m.customProgramCacheKey = () => "see" + m.type; return m; };
// 影用の材質: まとめ描き（InstancedMesh）は専用のものを使う（ほかと共用すると毎コマ作り直しになって重い）
export const depthI = side => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side });
export const mat = o => new THREE.MeshLambertMaterial(Object.assign({ vertexColors: true }, o));
export const lineMat = w => { const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `vec3 transformed = position + normalize(normal) * ${w.toFixed(3)};`); }; return m; };
export const M4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(v3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), v3(1, 1, 1));
export const cyl = (r0, r1, h, s = 14, open) => new THREE.CylinderGeometry(r1, r0, h, s, 1, !!open), sph = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
export const lathe = (pts, s = 20) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), s);
// 2点を結ぶ棒
export const rod = (a, b, r, s = 12) => { const A = v3(...a), B = v3(...b), g = cyl(r, r, A.distanceTo(B), s); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), B.clone().sub(A).normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return g; };

export class Stage {
  constructor(C, scene, o = {}) {
    this.C = C; this.g = new THREE.Group(); scene.add(this.g); this.scene = scene; const bag = new Bag(), flat = new Bag(); this.bag = bag;
    const put = (g, q) => g.applyMatrix4(M4(q.x, q.y, q.z, 0, q.a, 0)), shear = (g, q) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + q.dy * p.getZ(i) / q.len); return g; };
    // 床の上の平らな絵（u は右が正。x = -u）
    const quad = (q, pts, c, h = 0.02) => { const g = new THREE.BufferGeometry(), P = []; for (let i = 1; i < pts.length - 1; i++) for (const k of [0, i, i + 1]) P.push(-pts[k][0], h, pts[k][1]); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); shear(g, q); g.computeVertexNormals(); const n = g.attributes.normal; if (n.getY(0) < 0) { const a = g.attributes.position.array; for (let i = 0; i < a.length; i += 9) for (let j = 0; j < 3; j++) { const t = a[i + 3 + j]; a[i + 3 + j] = a[i + 6 + j]; a[i + 6 + j] = t; } g.computeVertexNormals(); } flat.add(put(g, q), c); };
    const TOP = { flat: 0x8fdcc4, slope: 0xb9a8f2, stone: 0xffb27d }, SIDE = { flat: 0x3fa58e, slope: 0x7f6bd0, stone: 0xe07a4a }, ALT = { flat: 0xa5e6d2, slope: 0xcabdf8, stone: 0xffc79f };
    for (const q of C.pieces) {
      if (q.kind === "rail") { const n = Math.round(q.len / 2), L = q.len / n; for (let i = 0; i < n; i++) { const g = new RoundedBoxGeometry(0.42, 0.62, L - 0.02, 2, 0.17); g.translate(0, -0.31, L * (i + 0.5)); bag.add(put(shear(g, q), q), i % 2 ? CREAM : BLUE); } continue; }
      const goal = !!C.goal && q === C.goal.q, t = new RoundedBoxGeometry(q.w, 0.7, q.len, 3, 0.2); t.translate(0, -0.35, q.len / 2); bag.add(put(shear(t, q), q), goal ? 0xffd968 : TOP[q.kind]);
      const b = new RoundedBoxGeometry(q.w - 0.5, 1.1, q.len - 0.4, 2, 0.25); b.translate(0, -1.0, q.len / 2); bag.add(put(shear(b, q), q), goal ? 0xe79a2d : SIDE[q.kind]);
      const hw = q.w / 2 - 0.35;
      if (q.kind === "slope") for (let v = 3; v < q.len - 1.5; v += 4) { if (C.marks.some(m => m.q === q && Math.abs(m.v - v - 0.4) < m.len / 2 + 0.7)) continue; for (const s of [-1, 1]) quad(q, [[0, v + 0.9], [s * 1.6, v - 0.5], [s * 1.6, v + 0.25], [0, v + 1.65]], ALT.slope); }
      else if (!goal) { const k = q.kind === "stone" ? 1.25 : 2; for (let i = 0, u = -hw; u < hw - 0.1; i++, u += k) for (let j = 0, v = 0.35; v < q.len - 0.45; j++, v += k) if ((i + j) % 2) { const u1 = Math.min(hw, u + k), v1 = Math.min(q.len - 0.35, v + k); quad(q, [[u, v], [u1, v], [u1, v1], [u, v1]], ALT[q.kind]); } }
      if (goal) for (let i = 0; i < 2; i++) for (let u = -hw, j = 0; u < hw - 0.05; u += 0.8, j++) quad(q, [[u, C.goal.v + i * 0.8], [Math.min(hw, u + 0.8), C.goal.v + i * 0.8], [Math.min(hw, u + 0.8), C.goal.v + 0.8 + i * 0.8], [u, C.goal.v + 0.8 + i * 0.8]], (i + j) % 2 ? 0x3b3029 : 0xffffff, 0.03);
      if (C.start && q === C.start.q) for (let u = -hw, j = 0; u < hw - 0.05; u += 0.9, j++) quad(q, [[u, C.startLine - 0.2], [Math.min(hw, u + 0.9), C.startLine - 0.2], [Math.min(hw, u + 0.9), C.startLine + 0.3], [u, C.startLine + 0.3]], j % 2 ? RED : 0xffffff, 0.03);
    }
    // ハンマーが通る所の床のしるし（ここにいると危ない）
    for (const m of C.marks) { const q = m.q, w = m.w / 2 - 0.12, n = Math.max(2, Math.round(m.w / 0.75)), L = m.len / 2; for (let i = 0; i < n; i++) { const a = m.u - w + 2 * w * i / n, b = m.u - w + 2 * w * (i + 1) / n; quad(q, [[a, m.v - L], [b, m.v - L], [b, m.v + L], [a, m.v + L]], i % 2 ? 0xfff1d6 : 0xff8f7a, 0.03); } }
    // 門: 横ふりは道の両わきに柱、縦ふり3連は1つの大きな門
    const doneAlong = new Set(), gate = new Bag();
    for (const h of C.hammers) {
      const q = h.road, f = fwd(q.a), r = rgt(q.a), post = q.w / 2 + 0.85; let bv = 1.6, P = h.p;
      if (h.along) { if (doneAlong.has(q)) continue; doneAlong.add(q); bv = 0; P = (C.hammers.find(k => k.road === q && k.along && k.u === 0) || { p: C.pos(q, h.v, 0, h.p[1] - q.y) }).p; }
      const at = (u, y, v) => [P[0] + r[0] * u + f[0] * v, y, P[2] + r[1] * u + f[1] * v], low = P[1] - HAMMER.L - 3.4;
      for (const s of [-1, 1]) { const n = 6, y1 = P[1] + 0.1, H = (y1 - low) / n; for (let i = 0; i < n; i++) gate.add(rod(at(s * post, low + H * i, bv), at(s * post, low + H * (i + 1), bv), 0.27, 10), i % 2 ? CREAM : BLUE); gate.add(sph(0.42, 12, 8), YEL, M4(...at(s * post, y1 + 0.25, bv))); }
      gate.add(rod(at(-post, P[1], bv), at(post, P[1], bv), 0.24, 10), BLUE);
      for (const k of h.along ? C.hammers.filter(k => k.road === q && k.along) : [h]) gate.add(rod([k.p[0], k.p[1], k.p[2]], [k.p[0] + f[0] * bv, k.p[1], k.p[2] + f[1] * bv], 0.2, 10), YEL).add(sph(0.38, 12, 8), YEL, M4(...k.p));
    }
    for (const s of C.spins) bag.add(lathe([[0, 0], [1.0, 0], [1.0, 0.1], [0.5, 0.22], [0.42, 0.5], [0.42, 1.85], [0.5, 2.0], [0.42, 2.25], [0, 2.4]], 18), YEL, M4(s.p[0], s.p[1] + 0.01, s.p[2]));
    if (C.goal) { this.arch(gate, C.start.q, C.startLine + 0.2, 5.4, [RED, CREAM], "START", 4.6); this.arch(gate, C.goal.q, C.goal.v + 0.8, 6.4, [0x3b3029, 0xffffff], "GOAL", 5.2);
    { const q = C.goal.q, g = new RoundedBoxGeometry(q.w - 1, 2.6, 1.4, 4, 0.5); g.translate(0, 1.3, q.len - 1); bag.add(put(g, q), 0xff8fb0); for (const u of [-4.2, 0, 4.2]) bag.add(sph(0.62, 14, 10), CREAM, M4(...C.pos(q, q.len - 1.62, u, 1.5)).scale(v3(1, 1, 0.35))); } }
    // 遠くにうかぶ、おもちゃの積み木（コースのわきと下）
    const toys = new Bag(), T = [0xff8f7a, 0xffd968, 0x8fdcc4, 0x9cc9f5, 0xb9a8f2, 0xffb3c7]; for (let i = 0; i < 26; i++) { const s = (i + 0.5) / 26 * C.total, g = pathAt(C, s), r = rgt(g.a), side = i % 2 ? 1 : -1, d = side * ((C.toyD || 17) + (i * 7.3) % 15), y = g.p[1] - 9 + (i * 5.7) % 13, z = 1.5 + (i * 1.7) % 2.2, p = [g.p[0] + r[0] * d, y, g.p[2] + r[1] * d], c = T[i % 6], c2 = T[(i + 2) % 6]; if (C.pieces.some(q => Math.hypot(q.x + Math.sin(q.a) * q.len / 2 - p[0], q.z + Math.cos(q.a) * q.len / 2 - p[2]) < q.len / 2 + 7)) continue;
      if (i % 3 === 0) toys.add(new RoundedBoxGeometry(z * 1.7, z * 1.7, z * 1.7, 2, z * 0.28), c, M4(...p, 0.2, i, 0.15)); else if (i % 3 === 1) toys.add(sph(z, 18, 12), c, M4(...p)).add(new THREE.TorusGeometry(z * 1.01, z * 0.13, 8, 30), c2, M4(...p, 1.2, i, 0)); else for (let k = 0; k < 4; k++) toys.add(new THREE.TorusGeometry(z * (1.15 - k * 0.2), z * 0.34, 10, 22), T[(i + k) % 6], M4(p[0], p[1] + k * z * 0.6, p[2], Math.PI / 2)); }
    const rm = mat(); for (const g of chunks(bag.geo())) { const m = new THREE.Mesh(g, rm); m.receiveShadow = m.castShadow = true; this.g.add(m); } if (gate.n) { const sm = seeThrough(mat()); for (const g of chunks(gate.geo(), 64)) { const m = new THREE.Mesh(g, sm); m.receiveShadow = m.castShadow = true; this.g.add(m); } } { const m = new THREE.Mesh(toys.geo(), rm); this.g.add(m); }
    const am = mat({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); for (const g of chunks(flat.geo())) { const m = new THREE.Mesh(g, am); m.receiveShadow = true; this.g.add(m); }
    this.makeHammers(); this.makeSpins(); if (C.start) this.makeGate(); this.makeCoins(); this.makeFlags(); this.makeClouds();
  }
  arch(bag, q, v, w, cs, label, h) {
    const N = 13, K = 5, pt = a => { const p = this.C.pos(q, v, Math.cos(a) * w); return v3(p[0], q.y + Math.sin(a) * h + 0.1, p[2]); }; for (let i = 0; i < N; i++) { const c = new THREE.CatmullRomCurve3(Array.from({ length: K + 1 }, (_, j) => pt(Math.PI * (i + j / K) / N))); bag.add(new THREE.TubeGeometry(c, K, 0.42, 14), cs[i % 2]); }
    const c = document.createElement("canvas"); c.width = 512; c.height = 128; const x = c.getContext("2d"); x.fillStyle = "#fff6e2"; x.strokeStyle = "#3b3029"; x.lineWidth = 12; x.beginPath(); x.roundRect(8, 8, 496, 112, 40); x.fill(); x.stroke(); x.fillStyle = "#f0503c"; x.font = '92px "Dela Gothic One", sans-serif'; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(label, 256, 70);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.2), seeThrough(new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, forceSinglePass: true }))); const p = this.C.pos(q, v - 0.5, 0); m.position.set(p[0], q.y + h, p[2]); m.rotation.y = q.a + Math.PI; this.g.add(m);
  }
  makeHammers() {
    const n = this.C.hammers.length, L = HAMMER.L, bar = new Bag(), hd = new Bag();
    // 柄（黄色）。持ち手がわが上の軸につく
    bar.add(cyl(0.17, 0.17, L - 0.9, 12), YEL, M4(0, -(L - 0.9) / 2 - 0.1, 0)).add(cyl(0.25, 0.25, 1.5, 12), RED, M4(0, -1.2, 0)).add(cyl(0.27, 0.27, 0.16, 12), CREAM, M4(0, -2.0, 0)).add(cyl(0.27, 0.27, 0.16, 12), CREAM, M4(0, -0.45, 0));
    // 頭: まん中が黄色、両側が赤いじゃばら、ぶつかる面はクリーム色（軸 = x）
    hd.add(lathe([[0, -0.36], [0.72, -0.36], [0.8, -0.28], [0.8, 0.28], [0.72, 0.36], [0, 0.36]], 22), YEL, M4(0, 0, 0, 0, 0, Math.PI / 2)).add(cyl(0.3, 0.24, 0.35, 14), YEL, M4(0, 0.85, 0));
    for (const s of [-1, 1]) { const p = [[0.72, 0.3]]; for (let i = 0; i < 4; i++) p.push([0.94, 0.38 + i * 0.2], [0.76, 0.48 + i * 0.2]); p.push([0.95, 1.16], [0.95, 1.26]); const g = lathe(p, 22); hd.add(g, RED, M4(0, 0, 0, 0, 0, -s * Math.PI / 2)); hd.add(lathe([[0.95, 1.24], [0.93, 1.32], [0.8, 1.36], [0, 1.38]], 22), CREAM, M4(0, 0, 0, 0, 0, -s * Math.PI / 2)); }
    const inst = (g, m) => { const k = new THREE.InstancedMesh(g, m, n); k.frustumCulled = false; k.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.g.add(k); return k; };
    const gb = bar.geo(), gh = hd.geo(), m = seeThrough(mat({ side: THREE.DoubleSide })); this.hb = inst(gb, m); this.hh = inst(gh, m); this.hb.castShadow = this.hh.castShadow = true; this.hb.customDepthMaterial = this.hh.customDepthMaterial = depthI(THREE.DoubleSide); const l = seeThrough(lineMat(0.035)); this.hb2 = inst(gb, l); this.hh2 = inst(gh, l); this.hb2.instanceMatrix = this.hb.instanceMatrix; this.hh2.instanceMatrix = this.hh.instanceMatrix; this.pico = new Float32Array(n);
  }
  makeSpins() {
    const l = lineMat(0.03), m = mat(); this.spins = this.C.spins.map(s => { const b = new Bag(), out = new Bag(); for (const a of s.arms) { const N = 7, r0 = 0.3, d = [Math.sin(a.a), Math.cos(a.a)], pt = k => [d[0] * k, a.h, d[1] * k]; for (let i = 0; i < N; i++) b.add(rod(pt(r0 + (s.R - r0) * i / N), pt(r0 + (s.R - r0) * (i + 1) / N), 0.22, 14), i % 2 ? CREAM : a.high ? 0x8a5cf0 : 0xff7a2f); b.add(sph(0.3, 14, 10), a.high ? 0x8a5cf0 : 0xff7a2f, M4(...pt(s.R))); out.add(rod(pt(0.3), pt(s.R), 0.22, 14), INK).add(sph(0.3, 14, 10), INK, M4(...pt(s.R))); } const g = new THREE.Group(), k = new THREE.Mesh(b.geo(), m); k.castShadow = true; g.add(k, new THREE.Mesh(out.geo(), l)); g.position.set(...s.p); this.g.add(g); return g; });
  }
  makeGate() { const q = this.C.start.q, b = new Bag(), W = 9.6, N = 9; for (let i = 0; i < N; i++) b.add(rod([-W / 2 + W * i / N, 0, 0], [-W / 2 + W * (i + 1) / N, 0, 0], 0.2, 12), i % 2 ? CREAM : RED); this.gate = new THREE.Mesh(b.geo(), mat()); this.gate.castShadow = true; const p = this.C.pos(q, this.C.startLine + 0.1, 0); this.gateY = p[1] + 0.75; this.gate.position.set(p[0], this.gateY, p[2]); this.gate.rotation.y = q.a; this.g.add(this.gate); this.gateT = 0; }
  makeCoins() {
    const b = new Bag(), z = Math.PI / 2; b.add(lathe([[0, -0.06], [0.24, -0.06], [0.26, -0.09], [0.34, -0.09], [0.36, -0.05], [0.36, 0.05], [0.34, 0.09], [0.26, 0.09], [0.24, 0.06], [0, 0.06]], 22), 0xffc928, M4(0, 0, 0, z)); const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? 0.085 : 0.19; st[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } for (const s of [1, -1]) b.add(new THREE.ExtrudeGeometry(st, { depth: 0.03, bevelEnabled: false }), 0xfff0a8, M4(0, 0, s > 0 ? 0.055 : -0.055, 0, s > 0 ? 0 : Math.PI, 0));
    const g = b.geo(), n = this.C.coins.length; this.coin = new THREE.InstancedMesh(g, mat({ emissive: 0x5a3a00 }), n); this.coin.castShadow = true; this.coin.customDepthMaterial = depthI(THREE.FrontSide); this.coin.frustumCulled = false; this.coin2 = new THREE.InstancedMesh(g, lineMat(0.03), n); this.coin2.instanceMatrix = this.coin.instanceMatrix; this.coin2.frustumCulled = false; this.g.add(this.coin, this.coin2); this.coinA = new Float32Array(n).fill(0);
  }
  makeFlags() { const m = mat({ side: THREE.DoubleSide }), pole = new Bag().add(cyl(0.07, 0.07, 2.6, 8), CREAM, M4(0, 1.3, 0)).add(sph(0.14, 10, 8), YEL, M4(0, 2.65, 0)).geo(); this.flags = this.C.cps.map((k, i) => { if (!i) return null; const r = rgt(k.a), u = k.w / 2 + 0.55, fl = []; for (const s of [-1, 1]) { const p = new THREE.Mesh(pole, m); p.position.set(k.p[0] + r[0] * u * s, k.p[1], k.p[2] + r[1] * u * s); p.castShadow = true; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, -0.85, 0, 1.15, -0.42, 0], 3)); g.computeVertexNormals(); const f = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xcfd6dc, side: THREE.DoubleSide })); f.position.y = 2.5; f.rotation.y = k.a + (s > 0 ? 0 : Math.PI); p.add(f); this.g.add(p); fl.push(f); } return { fl, on: false, t: 0 }; }); }
  makeClouds() {
    const R = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }, C = this.C, n = 46, per = 5, m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 9), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8fa6b8, emissiveIntensity: 0.55 }), n * per), M = new THREE.Matrix4(); m.frustumCulled = false; let c = 0;
    for (let i = 0; i < n; i++) { const g = pathAt(C, R(i, 1) * C.total), r = rgt(g.a), low = i % 3, d = low ? (R(i, 2) - 0.5) * 110 : (R(i, 2) < 0.5 ? -1 : 1) * (42 + R(i, 3) * 50), y = (C.skyDrop && low ? -C.skyDrop : 0) + (low ? g.p[1] - 15 - R(i, 4) * 12 : g.p[1] - 4 + R(i, 4) * 24), s = low ? 3 + R(i, 5) * 3.4 : 2.4 + R(i, 5) * 2.6, x = g.p[0] + r[0] * d, z = g.p[2] + r[1] * d; for (let k = 0; k < per; k++) { const e = s * (k ? 0.5 + R(i, k + 9) * 0.35 : 1); M.makeScale(e * 1.2, e * 0.72, e); M.setPosition(x + (k ? (k - 2.5) * s * 0.72 : 0), y - (k ? s * 0.2 : 0), z + (R(i, k + 20) - 0.5) * s); m.setMatrixAt(c++, M); } }
    this.g.add(m); this.cloud = m;
  }
  // もう1回: 形は毎回同じ（変わるのはハンマーと棒のタイミングだけ）なので、作り直さずに使い回す
  reuse(C) { this.C = C; this.coinA.fill(0); this.pico.fill(0); this.gateT = 0; this.noGate = false; this.setCp(0); }
  squeak(i) { this.pico[i] = 1; }
  // t = レースの時計、now = 見た目用の時計
  update(t, now, dt, got) {
    const X = v3(), Y = v3(), Z = v3(), M = this._m || (this._m = new THREE.Matrix4()), S = this._s || (this._s = new THREE.Matrix4());
    this.C.hammers.forEach((h, i) => { const q = hammerAngle(h, t), s = Math.sin(q), c = Math.cos(q); X.set(h.d[0] * c + h.n[0] * s, h.d[1] * c + h.n[1] * s, h.d[2] * c + h.n[2] * s); Y.set(-(h.d[0] * s - h.n[0] * c), -(h.d[1] * s - h.n[1] * c), -(h.d[2] * s - h.n[2] * c)); Z.crossVectors(X, Y); M.makeBasis(X, Y, Z); M.setPosition(...h.p); this.hb.setMatrixAt(i, M); const L = HAMMER.L, k = this.pico[i]; this.pico[i] = Math.max(0, k - dt * 3.2); const w = k > 0 ? Math.sin(k * Math.PI * 3) * k * 0.34 : 0; S.makeScale(1 - Math.abs(w), 1 + w * 0.35, 1 + w * 0.35); S.setPosition(0, -L, 0); M.multiply(S); this.hh.setMatrixAt(i, M); }); this.hb.instanceMatrix.needsUpdate = this.hh.instanceMatrix.needsUpdate = true;
    this.C.spins.forEach((s, i) => this.spins[i].rotation.y = spinAngle(s, t));
    if (this.gate) { this.gateT += ((t >= 0 ? 1 : 0) - this.gateT) * Math.min(1, dt * 9); this.gate.position.y = this.gateY + this.gateT * 5.6; this.gate.visible = !this.noGate && this.gateT < 0.98; }
    this.C.coins.forEach((k, i) => { const on = got && got.has(i); this.coinA[i] = on ? Math.min(1, this.coinA[i] + dt * 4) : 0; const a = this.coinA[i], s = (k.v > 1 ? 2.0 : 1) * (a ? Math.max(0, 1 - a) * (1 + a) : 1) || 0.0001; M.makeRotationY(now * 2.6 + i + a * 14); S.makeScale(s, s, s); M.multiply(S); M.setPosition(k.p[0], k.p[1] + Math.sin(now * 2.4 + i) * 0.07 + a * 1.5, k.p[2]); this.coin.setMatrixAt(i, M); }); this.coin.instanceMatrix.needsUpdate = true;
    this.flags.forEach((f, i) => { if (!f) return; f.t = Math.max(0, f.t - dt); f.fl.forEach((k, j) => { k.scale.setScalar(1 + f.t * 0.9); k.rotation.z = Math.sin(now * 5 + i + j) * 0.09; }); });
    this.cloud.position.x = Math.sin(now * 0.03) * 6;
  }
  setCp(n, pop) { this.flags.forEach((f, i) => { if (!f) return; const on = i <= n; if (on && !f.on && pop) f.t = 0.7; f.on = on; f.fl.forEach(k => k.material.color.set(on ? YEL : 0xcfd6dc)); }); }
  dispose() { this.scene.remove(this.g); this.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } if (o.isInstancedMesh) o.dispose(); }); }
}
// 空（上が青、地平線がクリーム色）
export function sky(scene, c0 = 0x5db8ee, c1 = 0xcfeafa, c2 = 0xfff0d8) { const g = new THREE.SphereGeometry(300, 24, 16), p = g.attributes.position, c = [], a = new THREE.Color(c0), b = new THREE.Color(c1), d = new THREE.Color(c2), k = new THREE.Color(); for (let i = 0; i < p.count; i++) { const h = p.getY(i) / 300; k.copy(b).lerp(h > 0 ? a : d, Math.min(1, Math.abs(h) * (h > 0 ? 1.7 : 3.2))); c.push(k.r, k.g, k.b); } g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); m.renderOrder = -10; m.frustumCulled = false; scene.add(m); return m; }
// 土けむり・星・紙ふぶき
export class Bits {
  constructor(scene, n = 150) { this.n = n; this.i = 0; this.a = Array.from({ length: n }, () => ({ l: 0 })); this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8 }), n); this.p = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.24), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), n); for (const m of [this.m, this.p]) { m.frustumCulled = false; scene.add(m); for (let i = 0; i < n; i++) m.setColorAt(i, new THREE.Color(1, 1, 1)); } this.M = new THREE.Matrix4(); this.S = new THREE.Matrix4(); this.C = new THREE.Color(); }
  add(x, y, z, vx, vy, vz, r, l, c, o = {}) { const i = this.i++ % this.n, a = this.a[i]; Object.assign(a, { x, y, z, vx, vy, vz, r, l, L: l, g: 0, dr: 2, paper: false, w: Math.random() * 6 }, o); (a.paper ? this.p : this.m).setColorAt(i, this.C.set(c)); (a.paper ? this.p : this.m).instanceColor.needsUpdate = true; }
  puff(x, y, z, n, s = 1) { for (let k = 0; k < n; k++) { const a = Math.random() * TAU, v = (0.8 + Math.random() * 1.6) * s; this.add(x + Math.sin(a) * 0.2, y + 0.12, z + Math.cos(a) * 0.2, Math.sin(a) * v, 0.5 + Math.random() * 0.8, Math.cos(a) * v, (0.07 + Math.random() * 0.09) * Math.max(0.7, s), 0.4, 0xfffaf0, { dr: 4 }); } }
  stars(x, y, z) { for (let k = 0; k < 12; k++) { const a = Math.random() * TAU, v = 3 + Math.random() * 4; this.add(x, y, z, Math.sin(a) * v, 1 + Math.random() * 5, Math.cos(a) * v, 0.09 + Math.random() * 0.09, 0.55, [0xffcf33, 0xffffff, 0xf0503c][k % 3], { g: 12, dr: 1 }); } }
  confetti(x, y, z, n = 90) { const c = [0xf0503c, 0xffcf33, 0x3f9fe0, 0x8fdcc4, 0xff8fb0, 0xb9a8f2]; for (let k = 0; k < n; k++) { const a = Math.random() * TAU, v = 1.5 + Math.random() * 4; this.add(x + Math.sin(a) * 3, y + Math.random() * 1.5, z + Math.cos(a) * 3, Math.sin(a) * v, 3 + Math.random() * 6, Math.cos(a) * v, 1, 2.6 + Math.random(), c[k % 6], { g: 6, dr: 1.4, paper: true }); } }
  update(dt) { const { M, S } = this; for (let i = 0; i < this.n; i++) { const a = this.a[i]; let r = 0; if (a.l > 0) { a.l -= dt; const d = Math.max(0, 1 - a.dr * dt); a.vx *= d; a.vz *= d; a.vy = a.vy * d - a.g * dt; a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt; r = a.r * (a.paper ? Math.min(1, a.l * 2) : Math.sqrt(Math.max(0, a.l / a.L))); } for (const [m, on] of [[this.m, !a.paper], [this.p, a.paper]]) { const s = on ? r : 0; if (a.paper && s) { a.w += dt * 7; M.makeRotationFromEuler(new THREE.Euler(a.w, a.w * 0.7, a.w * 0.4)); } else M.identity(); S.makeScale(s || 1e-5, s || 1e-5, s || 1e-5); M.multiply(S); M.setPosition(a.x || 0, a.y || -99, a.z || 0); m.setMatrixAt(i, M); } } this.m.instanceMatrix.needsUpdate = this.p.instanceMatrix.needsUpdate = true; }
}

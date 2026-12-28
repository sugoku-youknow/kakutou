// シールドファイト: 3D キャラの土台（形を作る道具・骨・動き・描画）。キャラごとの形は fighters3d.js
// 座標: 1 = ゲームの 1px。足もとの中心が原点、上が +y、前（顔の向き）が +z。当たり判定の 40×60 に合わせた大きさ
// 1 体 = 1 つの形（体）+ ふちどり。頂点ごとに骨の番号を持ち、骨の行列だけを毎フレーム送る（1 体につき描画 2 回）
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
export { THREE };
export const INK = 0x1b1a22;
const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- 形を作る道具 ----------
const segs = r => r > 9 ? 19 : r > 5 ? 13 : r > 2.6 ? 9 : r > 1.2 ? 7 : 5;
const rotG = (g, r) => { if (r) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r))); return g; };
export const ell = (x, y, z, rx, ry, rz, rot) => { const q = segs(Math.max(rx, ry, rz)), g = new THREE.SphereGeometry(1, q, Math.max(5, Math.round(q * 0.68))); g.scale(rx, ry, rz); rotG(g, rot); g.translate(x, y, z); return g; };
export const ball = (x, y, z, r) => ell(x, y, z, r, r, r);
// だ円体の表面にはりつく、丸い模様（dir = 向き、ang = 広がり）
export const cap = (x, y, z, rx, ry, rz, dir, ang, k = 1.02) => { const g = new THREE.SphereGeometry(1, 20, Math.max(3, Math.ceil(ang * 6)), 0, PI * 2, 0, ang); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(...dir).normalize())); g.scale(rx * k, ry * k, rz * k); g.translate(x, y, z); return g; };
const curve = pts => new THREE.CatmullRomCurve3(pts.map(p => V(...p)), false, "centripetal");
// 太さの変わるひも・とげ・毛束。rf = 太さ（数 または 0〜1 → 太さ）、sq = 平たさ
export function rope(pts, rf, n = 0, m = 0, sq = 1) {
  const C = pts.length > 1 ? curve(pts) : null, R = typeof rf === "function" ? rf : () => rf, big = Math.max(R(0), R(0.5), R(1));
  n = n || Math.max(3, pts.length * 3); m = m || (big > 2.5 ? 9 : big > 1 ? 7 : 5);
  const pos = [], idx = [], P = [], T = [];
  for (let i = 0; i <= n; i++) { P.push(C.getPoint(i / n)); T.push(C.getTangent(i / n)); }
  let N = Math.abs(T[0].y) > 0.9 ? V(0, 0, 1) : V(0, 1, 0); N.sub(T[0].clone().multiplyScalar(N.dot(T[0]))).normalize();
  for (let i = 0; i <= n; i++) {
    N.sub(T[i].clone().multiplyScalar(N.dot(T[i]))).normalize(); const B = V(0, 0, 0).crossVectors(T[i], N), r = Math.max(0.02, R(i / n));
    for (let j = 0; j < m; j++) { const a = j / m * PI * 2, c = Math.cos(a) * r * sq, s = Math.sin(a) * r; pos.push(P[i].x + N.x * c + B.x * s, P[i].y + N.y * c + B.y * s, P[i].z + N.z * c + B.z * s); }
  }
  const a0 = pos.length / 3; pos.push(P[0].x, P[0].y, P[0].z, P[n].x, P[n].y, P[n].z);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m, c = a + m, d = b + m; idx.push(a, b, c, b, d, c); }
  for (let j = 0; j < m; j++) { idx.push(a0, (j + 1) % m, j); idx.push(a0 + 1, n * m + j, n * m + (j + 1) % m); }
  return make(pos, idx);
}
function make(pos, idx) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
export const limb = (a, b, r1, r2 = r1) => { // 両端の丸い棒（太さが変わる）
  const A = V(...a), B = V(...b), L = A.distanceTo(B), pts = []; for (let i = 0; i <= 4; i++) { const t = -PI / 2 + i / 4 * PI / 2; pts.push(new THREE.Vector2(Math.max(0, Math.cos(t) * r1), Math.sin(t) * r1)); } for (let i = 0; i <= 4; i++) { const t = i / 4 * PI / 2; pts.push(new THREE.Vector2(Math.max(0, Math.cos(t) * r2), L + Math.sin(t) * r2)); }
  const g = new THREE.LatheGeometry(pts, Math.max(r1, r2) > 2.4 ? 12 : 7); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), B.clone().sub(A).normalize())); g.translate(...a); return g;
};
export const spike = (a, b, r, bend = [0, 0, 0], sq = 1) => { const m = [(a[0] + b[0]) / 2 + bend[0], (a[1] + b[1]) / 2 + bend[1], (a[2] + b[2]) / 2 + bend[2]]; return rope([a, m, b], t => r * Math.pow(1 - t, 0.72), 6, r > 2 ? 9 : 6, sq); };
// 回転体（pts は [半径, 高さ]、下から上へ）。zk = 前後のつぶれ、o.gap = 前を開ける角度、o.pleat = ひだ
export function lathe(pts, zk = 1, o = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], 0)), false, "centripetal"), P = o.hard ? pts.map(p => new THREE.Vector2(p[0], p[1])) : c.getPoints(o.n || pts.length * 2).map(p => new THREE.Vector2(Math.max(0, p.x), p.y));
  const gap = o.gap || 0, sg = o.seg || segs(Math.max(...pts.map(p => p[0]))), g = new THREE.LatheGeometry(P, sg, gap / 2, PI * 2 - gap);
  if (o.pleat) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(x, z), k = 1 + o.pleat * Math.cos(a * o.folds) * Math.min(1, Math.max(0, (o.top - p.getY(i)) / (o.fade || 8))); p.setX(i, x * k); p.setZ(i, z * k); } g.computeVertexNormals(); }
  g.scale(1, 1, zk); rotG(g, o.rot); if (o.at) g.translate(...o.at); return g;
}
export const cyl = (x, y, z, r1, r2, h, rot, sg) => lathe([[0, 0], [r1 * 0.94, 0], [r1, h * 0.06], [r2, h * 0.94], [r2 * 0.94, h], [0, h]].map(p => [p[0], p[1] - h / 2]), 1, { hard: 1, seg: sg || Math.max(10, segs(Math.max(r1, r2))), rot, at: [x, y, z] });
export const ring = (x, y, z, R, r, rot, sg) => { const g = new THREE.TorusGeometry(R, r, 7, sg || 20); rotG(g, rot); g.translate(x, y, z); return g; };
// 角の丸い箱
export function rbox(x, y, z, w, h, d, r = 1, rot) {
  const n = 3, g = new THREE.BoxGeometry(1, 1, 1, n, n, n), p = g.attributes.position, nn = g.attributes.normal, hx = w / 2, hy = h / 2, hz = d / 2; r = Math.min(r, hx, hy, hz);
  for (let i = 0; i < p.count; i++) {
    const f = v => Math.abs(v) > 0.49 ? Math.sign(v) : Math.sign(v) * 0.999, X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), e = (v, h2) => Math.abs(v) > 0.49 ? Math.sign(v) * h2 : Math.sign(v) * (h2 - r * 0.9);
    const qx = e(X, hx), qy = e(Y, hy), qz = e(Z, hz), ix = Math.sign(qx) * Math.min(Math.abs(qx), hx - r), iy = Math.sign(qy) * Math.min(Math.abs(qy), hy - r), iz = Math.sign(qz) * Math.min(Math.abs(qz), hz - r);
    const v = V(qx - ix, qy - iy, qz - iz); if (v.lengthSq() < 1e-9) v.set(nn.getX(i), nn.getY(i), nn.getZ(i)); v.normalize(); void f;
    p.setXYZ(i, ix + v.x * r, iy + v.y * r, iz + v.z * r); nn.setXYZ(i, v.x, v.y, v.z);
  }
  rotG(g, rot); g.translate(x, y, z); return g;
}
// 厚みのある布・板。fn(u, v) → [x, y, z]
export function slab(fn, nu, nv, th = 0.8) {
  const pos = [], idx = [], W = nu + 1, H = nv + 1, S = W * H, Q = []; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) Q.push(V(...fn(i / nu, j / nv)));
  const at = (i, j) => Q[Math.max(0, Math.min(nv, j)) * W + Math.max(0, Math.min(nu, i))];
  for (const s of [1, -1]) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const n = V(0, 0, 0).crossVectors(at(i + 1, j).clone().sub(at(i - 1, j)), at(i, j + 1).clone().sub(at(i, j - 1))).normalize(), edge = i === 0 || i === nu || j === 0 || j === nv ? 0.35 : 1, q = at(i, j); pos.push(q.x + n.x * th / 2 * s * edge, q.y + n.y * th / 2 * s * edge, q.z + n.z * th / 2 * s * edge); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c, S + a, S + c, S + b, S + b, S + c, S + d); }
  const side = (a, b) => idx.push(a, S + a, b, b, S + a, S + b);
  for (let i = 0; i < nu; i++) { side(i + 1, i); side(nv * W + i, nv * W + i + 1); } for (let j = 0; j < nv; j++) { side(j * W, (j + 1) * W); side((j + 1) * W + nu, j * W + nu); }
  return make(pos, idx);
}
// 平たい形（輪かくの点）に厚みをつける。at・rot で置く
export function plate(pts, th, at = [0, 0, 0], rot, bevel = 0.3) { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 }); g.translate(0, 0, -th / 2); rotG(g, rot); g.translate(...at); return g; }
export const both = f => { f(-1, "R"); f(1, "L"); };   // 右手・右足は −x がわ（右を向いたとき、手前に見える）

// ---------- 骨 ----------
export const BONE = ["hip", "torso", "head", "uaR", "faR", "uaL", "faL", "thR", "shR", "thL", "shL", "eyes", "eyesX", "mouth", "mouthO", "x1", "x2", "x3", "swH", "swB", "shd", "prop"];
const NB = BONE.length, BI = Object.fromEntries(BONE.map((n, i) => [n, i]));
const PIV = { hip: [0, 16, 0], torso: [0, 18, 0], head: [0, 33, 0], uaR: [-10.5, 30.5, 0], faR: [-12.6, 23, 0], uaL: [10.5, 30.5, 0], faL: [12.6, 23, 0], thR: [-5.4, 16, 0], shR: [-5.8, 9, 0], thL: [5.4, 16, 0], shL: [5.8, 9, 0], eyes: [0, 45, 0], eyesX: [0, 45, 0], mouth: [0, 38, 0], mouthO: [0, 38, 0], x1: [0, 31, -7], x2: [0, 31, -7], x3: [0, 31, -7], swH: [0, 0, 0], swB: [0, 0, 0], shd: [0, 0, 0], prop: [14, 14, 0] };
const PAR = { torso: "hip", head: "torso", uaR: "torso", faR: "uaR", uaL: "torso", faL: "uaL", thR: "hip", shR: "thR", thL: "hip", shL: "thL", eyes: "head", eyesX: "head", mouth: "head", mouthO: "head", x1: "torso", x2: "torso", x3: "torso", prop: "faL" };

// 色: 数 = 決まった色 / "m" = 体の色（色選びで変わる）、"m-0.3" 暗く、"m+0.3" 明るく / "s" = 盾の色 / "g" = 光る色（技の色）
function colOf4(c) {
  if (typeof c === "number") return [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255, 0];
  const k = parseFloat(c.slice(1)) || 0; return [0.5 + k / 2, 0, 0, c[0] === "m" ? 1 : c[0] === "s" ? 0.6 : 0.3];
}
export class Fighter {
  constructor(o = {}) { this.o = o; this.pv = Object.assign({}, PIV, o.piv || {}); this.par = Object.assign({}, PAR, o.par || {}); this.solid = []; this.thin = []; this.motion = o.motion || {}; }
  // o.line = false: ふちどりなし / o.gloss: つや（0〜1、2 = 光っている）
  add(bone, geo, color, o = {}) { (o.line === false ? this.thin : this.solid).push([geo, colOf4(color), BI[bone], o.gloss || 0]); return this; }
  done() {
    let nv = 0, ni = 0; const all = this.solid.concat(this.thin), nSolid = this.solid.reduce((s, [g]) => s + (g.index ? g.index.count : g.attributes.position.count), 0);
    for (const [g] of all) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Uint8Array(nv * 4), A = new Float32Array(nv * 2), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, k = 0;
    for (const [g, c, b, gl] of all) {
      const n = g.attributes.position.count; P.set(g.attributes.position.array.subarray(0, n * 3), v * 3); N.set(g.attributes.normal.array.subarray(0, n * 3), v * 3);
      for (let i = 0; i < n; i++) { for (let j = 0; j < 4; j++) C[(v + i) * 4 + j] = Math.round(c[j] * 255); A[(v + i) * 2] = b; A[(v + i) * 2 + 1] = gl; }
      if (g.index) for (let i = 0; i < g.index.count; i++) I[k++] = g.index.array[i] + v; else for (let i = 0; i < n; i++) I[k++] = i + v;
      v += n; g.dispose();
    }
    const mk = () => { const g = new THREE.BufferGeometry(); g.setAttribute("position", ap); g.setAttribute("normal", an); g.setAttribute("aC", ac); g.setAttribute("aA", aa); g.setIndex(ai); return g; };
    const ap = new THREE.BufferAttribute(P, 3), an = new THREE.BufferAttribute(N, 3), ac = new THREE.BufferAttribute(C, 4, true), aa = new THREE.BufferAttribute(A, 2), ai = new THREE.BufferAttribute(I, 1);
    const g1 = mk(), g2 = mk(); g2.setDrawRange(0, nSolid);
    this.mesh = new THREE.Mesh(g1, matBody); this.line = new THREE.Mesh(g2, matLine); this.aura = new THREE.Mesh(g2, matAura); this.mesh.frustumCulled = this.line.frustumCulled = this.aura.frustumCulled = false; this.tris = (ni + nSolid) / 3;
    this.solid = this.thin = null; this.skel = new Skel(this); return this;
  }
}

// ---------- 材質（自前の軽いシェーダー: やわらかいアニメ調の影・ふちの光・つや） ----------
const U = { uB: { value: new Float32Array(NB * 16) }, uMain: { value: new THREE.Vector3(1, 1, 1) }, uShd: { value: new THREE.Vector3(1, 1, 1) }, uGlow: { value: new THREE.Vector3(1, 1, 1) }, uFlash: { value: new THREE.Vector4(1, 1, 1, 0) }, uL: { value: new THREE.Vector3(-0.42, 0.72, 0.55) }, uW: { value: 1 }, uZ: { value: 0.6 }, uAura: { value: new THREE.Vector4(1, 1, 1, 1) }, uInk: { value: new THREE.Vector3(0.1, 0.1, 0.13) },
  uKey: { value: new THREE.Vector3() }, uAmb: { value: new THREE.Vector3() }, uGnd: { value: new THREE.Vector3() }, uRim: { value: new THREE.Vector3() }, uRd: { value: new THREE.Vector3() } };
// その場の光（2026-12-28）: key 日なたの色 / amb 影の色（空の色がまわりこむ） / gnd 下からの照り返し / rim ふちの光 / rd ふちの光が来る向き。renderAll の前に mood() で決める。一覧の絵はいつも DAY
const DAY = { key: [1.03, 1.01, 0.97], amb: [0.6, 0.58, 0.74], gnd: [0.72, 0.66, 0.68], rim: [0.42, 0.4, 0.36], rd: [-0.75, 0.55, 0] }; let mood0 = DAY;
export function mood(m) { mood0 = m || DAY; }
function setMood(m, mirror) { U.uKey.value.set(...m.key); U.uAmb.value.set(...m.amb); U.uGnd.value.set(...m.gnd); U.uRim.value.set(...m.rim); U.uRd.value.set(mirror ? -m.rd[0] : m.rd[0], m.rd[1], m.rd[2]).normalize(); }
const VS = `attribute vec4 aC; attribute vec2 aA; uniform mat4 uB[${NB}]; uniform vec3 uMain, uShd, uGlow; uniform float uW, uZ; varying vec3 vN, vC; varying float vG;
vec3 pick(vec4 c){ vec3 b = c.a > 0.8 ? uMain : c.a > 0.45 ? uShd : uGlow; float k = c.r * 2.0 - 1.0; return c.a < 0.1 ? c.rgb : k < 0.0 ? b * (1.0 + k) : mix(b, vec3(1.0), k); }
void main(){ mat4 B = uB[int(aA.x + 0.5)]; vC = pick(aC); vG = aA.y; vec3 bn = mat3(B) * normal; float bl = length(bn); vN = bn / max(bl, 1e-5); vec4 p = B * vec4(position, 1.0);
#ifdef LINE
 p.xyz += vN * uW * smoothstep(0.02, 0.4, bl); p.z -= uZ;
#endif
 gl_Position = projectionMatrix * viewMatrix * p; }`;
const matBody = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, side: THREE.DoubleSide, fragmentShader: `varying vec3 vN, vC; varying float vG; uniform vec3 uL, uKey, uAmb, uGnd, uRim, uRd; uniform vec4 uFlash;
void main(){ vec3 n = normalize(vN); if (n.z < 0.0 && !gl_FrontFacing) n = -n; vec3 L = normalize(uL); float d = dot(n, L); vec3 c = vC;
 if (vG < 1.5) { float t = smoothstep(-0.10, 0.26, d), w = 0.5 + 0.5 * d; c *= mix(mix(uAmb, uGnd, smoothstep(-0.1, 0.9, -n.y)), uKey, t); c *= 0.90 + 0.20 * w * w;
  float e = 1.0 - clamp(n.z, 0.0, 1.0); c += e * e * e * 0.10 * (0.35 + 0.65 * max(n.y, 0.0)); c += uRim * smoothstep(0.42, 0.78, e) * smoothstep(-0.05, 0.55, dot(n, uRd)) * (0.45 + 0.55 * c);
  float s = pow(max(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 26.0); c += smoothstep(0.35, 0.75, s) * 0.55 * vG; }
 gl_FragColor = vec4(mix(c, uFlash.rgb, uFlash.a), 1.0); }` });
const matLine = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, defines: { LINE: 1 }, side: THREE.BackSide, fragmentShader: `varying vec3 vN, vC; varying float vG; uniform vec3 uInk; uniform vec4 uFlash; void main(){ gl_FragColor = vec4(mix(mix(uInk, vC * 0.28, 0.45), uFlash.rgb, uFlash.a * 0.6), 1.0); }` });

const matAura = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, defines: { LINE: 1 }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, fragmentShader: `varying vec3 vN, vC; varying float vG; uniform vec4 uAura; void main(){ gl_FragColor = vec4(uAura.rgb, 1.0); }` });

// ---------- 骨の計算 ----------
const mT = new THREE.Matrix4(), mR = new THREE.Matrix4(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), eA = new THREE.Euler();
class Skel {
  constructor(f) {
    this.f = f; this.w = BONE.map(() => new THREE.Matrix4()); this.out = new Float32Array(NB * 16); this.q = BONE.map(() => new THREE.Quaternion()); this.s = BONE.map(() => V(1, 1, 1)); this.t = BONE.map(() => V(0, 0, 0)); this.base = new THREE.Matrix4();
    const d = (a, b) => V(...f.pv[b]).sub(V(...f.pv[a])), hR = V(-14, 14.4, 0.5), hL = V(14, 14.4, 0.5);
    this.arm = { R: { a: d("uaR", "faR"), b: hR.clone().sub(V(...f.pv.faR)) }, L: { a: d("uaL", "faL"), b: hL.clone().sub(V(...f.pv.faL)) } };
  }
  rot(n, x, y, z) { this.q[BI[n]].setFromEuler(eA.set(x, y, z)); }
  calc(i) {                                    // 骨 i の、体の中での行列
    const n = BONE[i], par = this.f.par[n], p = this.f.pv[n], pp = par ? this.f.pv[par] : null, W = this.w[i];
    mT.compose(V(p[0] - (pp ? pp[0] : 0) + this.t[i].x, p[1] - (pp ? pp[1] : 0) + this.t[i].y, p[2] - (pp ? pp[2] : 0) + this.t[i].z), this.q[i], this.s[i]);
    W.multiplyMatrices(par ? this.w[BI[par]] : this.base, mT);
  }
  // 手を目標（画面の座標）へ届かせる。届かないときは腕を少し伸ばす
  reach(sd, tx, ty, tz, k, pole) {
    const A = this.arm[sd], iu = BI["ua" + sd], ifa = BI["fa" + sd]; this.calc(iu); mR.copy(this.w[BI.torso]).invert();
    const T = V(tx, ty, tz).applyMatrix4(mR), S = V(...this.f.pv["ua" + sd]).sub(V(...this.f.pv.torso)), D = T.sub(S); let L = D.length(); const l1 = A.a.length(), l2 = A.b.length(), st = Math.min(1.45, Math.max(1, L / (l1 + l2) * 1.001)); L = Math.min(L, (l1 + l2) * st * 0.999); D.normalize();
    const a1 = l1 * st, a2 = l2 * st, ca = Math.max(-1, Math.min(1, (a1 * a1 + L * L - a2 * a2) / (2 * a1 * L))), h = a1 * Math.sqrt(1 - ca * ca), pl = V(...(pole || [sd === "R" ? -0.7 : 0.7, -0.8, -0.5])); pl.sub(D.clone().multiplyScalar(pl.dot(D))).normalize();
    const E = D.clone().multiplyScalar(a1 * ca).add(pl.multiplyScalar(h)), F = D.clone().multiplyScalar(L).sub(E);
    qA.setFromUnitVectors(A.a.clone().normalize(), E.clone().normalize()); this.q[iu].slerp(qA, k); qB.copy(this.q[iu]).invert(); qA.setFromUnitVectors(A.b.clone().normalize(), F.normalize().applyQuaternion(qB)); this.q[ifa].slerp(qA, k);
    this.t[ifa].copy(A.a).multiplyScalar((st - 1) * k);
  }
  flush() { for (let i = 0; i < NB; i++) { const p = this.f.pv[BONE[i]]; mT.makeTranslation(-p[0], -p[1], -p[2]); mR.multiplyMatrices(this.w[i], mT); mR.toArray(this.out, i * 16); } return this.out; }
}

// ---------- 動き ----------
// 角度の一覧（なめらかにつなぐ）。x: 前後（＋ = 前へ倒す）、z: 左右
const CH = ["ox", "oy", "roll", "lean", "yaw", "hy", "tx", "ty", "tz", "hx", "hyw", "hz", "aRx", "aRz", "eR", "aLx", "aLz", "eL", "lRx", "lRz", "kR", "lLx", "lLz", "kL", "sy", "gx", "gy", "ga", "gl", "ikR", "ikL", "sx2", "sh"], CI = Object.fromEntries(CH.map((n, i) => [n, i]));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = t => t * t * (3 - 2 * t);
// エモート（2026-12-27）: 種類・長さ・絵は ../ykg-emote.js と同じ番号。ここは、この骨の人形のための動き。返すのは角度の一覧（CH）と own（体の軸まわりの回転）。H = 頭のてっぺんの高さ
const EMO_REST = { ox: 0, oy: 0, roll: 0, lean: 0, yaw: 0.6, hy: 0, tx: 0, ty: 0, tz: 0, hx: 0, hyw: 0, hz: 0, aRx: 0, aRz: -0.1, eR: -0.2, aLx: 0, aLz: 0.1, eL: -0.2, lRx: 0, lRz: -0.06, kR: 0.1, lLx: 0, lLz: 0.06, kL: 0.1, sy: 1, gl: 0, ikR: 0, ikL: 0 };
const TAU = PI * 2, sm = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }, hopU = v => { v = clamp(v, 0, 1); return 4 * v * (1 - v); }, near0 = a => a - TAU * Math.round(a / TAU);
// 頭のてっぺん（帽子や髪もふくむ）の高さ。さかさになったとき、地面にめりこまないように使う
export function topOf(F) { if (F.topY) return F.topY; const k = F.o.scale || 1, p = F.mesh.geometry.attributes.position, a = F.mesh.geometry.attributes.aA; let y = 40; const up = new Set([BI.head, BI.torso, ...["x1", "x2", "x3"].filter(n => F.par[n] === "head").map(n => BI[n])]); for (let i = 0; i < p.count; i++) { if (up.has(a.getX(i))) y = Math.max(y, p.getY(i)); } return F.topY = clamp(y * k, 40, 96); }
function emoPose(k, t, T, H, g) {
  const S = Math.sin, C = Math.cos, io = d => sm(t / d) * (1 - sm((t - T + d) / d)), kick = d => S(PI * clamp(t / d, 0, 1)) + S(PI * clamp((t - T + d) / d, 0, 1)); Object.assign(g, EMO_REST); g.own = 0;
  const arms = (x, z, el) => { g.aRx = g.aLx = x; g.aRz = z; g.aLz = -z; g.eR = g.eL = el; }, legs = (x, z, kn) => { g.lRx = g.lLx = x; g.lRz = -z; g.lLz = z; g.kR = g.kL = kn; };   // z: 腕は ＋ で内へ、足は ＋ で外へ
  if (k === 1) { const s = S(t * 19); g.tx = -0.32 + s * 0.07; g.hx = -0.3 + s * 0.09; g.oy = Math.abs(s) * 2.2; arms(-0.75, 0.3 + s * 0.06, -1.25); legs(-0.12, 0.1, 0.25); }
  else if (k === 2) { const s = S(t * 9); g.tx = 0.34; g.hx = 0.4; g.hz = s * 0.08; g.tz = s * 0.05; g.hy = -1.2; arms(-2.0, 0.34, -1.15); legs(-0.2, 0.06, 0.45); }
  else if (k === 3) { const c = 0.5 + 0.5 * C(t * 17); g.oy = Math.abs(S(t * 8.5)) * 2.4; g.hz = S(t * 4.2) * 0.14; g.tz = S(t * 4.2) * 0.06; arms(-1.45, -0.35 + 0.95 * c, -0.25); }
  else if (k === 4) { const a = t * 14, q = t * 1.15, s = Math.floor(q) % 2 ? -1 : 1, i = q % 1, w = s * (sm(i / 0.3) * 2 - 1); g.ox = w * 7; g.oy = hopU(i / 0.3) * 7 + Math.abs(S(t * 7.2)) * 1.5; g.yaw = 0.35 + w * 0.6; g.tz = -w * 0.2; g.hz = w * 0.14; g.sy = 1 - 0.1 * Math.max(0, 1 - Math.abs(i - 0.36) * 9);
    g.aRx = -1.35 + S(a) * 0.75; g.aLx = -1.35 - S(a) * 0.75; g.aRz = 0.35 + C(a) * 0.3; g.aLz = -0.35 + C(a) * 0.3; g.eR = -0.9 + C(a) * 0.4; g.eL = -0.9 - C(a) * 0.4; g.lRz = w > 0 ? -0.08 : -0.55; g.lLz = w > 0 ? 0.55 : 0.08; }
  else if (k === 5) { const s = S(t * 9), h = Math.abs(s); g.hy = -6.5 + h * 1.5; g.oy = h * 7; g.tx = -0.18; g.tz = s * 0.12; g.hz = -s * 0.14; g.yaw = 0.7; g.aRx = -1.35; g.aLx = -1.2; g.aRz = 0.75; g.aLz = -0.75; g.eR = g.eL = -0.95; const f = (n, v) => { g["l" + n + "x"] = -1.75 + 0.2 * v; g["k" + n] = 2.15 * (1 - v); }; f("R", sm(s)); f("L", sm(-s)); }
  else if (k === 6) { const u = io(0.45), w = S(t * 6) * 0.25; g.roll = PI * u; g.oy = (H - 60) * u + 14 * kick(0.45); g.yaw = 0.6 + near0(TAU * 6 * t / T); arms(0, -1.9 * u, -0.1); g.lRx = w * u; g.lLx = -w * u; g.lRz = -1.05 * u; g.lLz = 1.05 * u; g.kR = g.kL = 0.1; }
  else if (k === 7) { const u = io(0.4), a = TAU * 5 * t / T, s = S(a), y = 0.6 + near0(-TAU * 4 * t / T); g.lean = -1.42 * u; g.yaw = y; g.own = near0(a) * u; g.ox = 29 * S(y) * u; g.oy = 14 * u + 8 * kick(0.4); arms(-0.4 * u, -1.15 * u, -0.1); g.lRx = -0.45 * s * u; g.lLx = 0.45 * s * u; g.lRz = -1.05 * u; g.lLz = 1.05 * u; g.kR = g.kL = 0.05; }
  else if (k === 8) { const u = t / 0.72 % 1, a = TAU * u; g.roll = -a; g.yaw = 0.95; g.oy = (H - 58) * (1 - C(a)) / 2 + 17 * Math.abs(S(a)); g.hx = -0.35 * S(PI * u); g.tx = -0.25 * S(PI * u); const w = sm(u / 0.15) * (1 - sm((u - 0.8) / 0.2)); g.aRx = g.aLx = -2.9 * w; g.eR = g.eL = -0.1; g.lRx = g.lLx = -0.45 * S(a); g.kR = g.kL = 0.35 * Math.abs(S(a)); }
  else if (k === 9) { const p = t % 1.65, v = clamp((p - 0.35) / 0.8, 0, 1), pre = sm(p / 0.26) * (1 - sm((p - 0.35) / 0.06)), land = sm((p - 1.15) / 0.05) * (1 - sm((p - 1.2) / 0.28)), e = sm(v) * 0.5 + v * 0.5, f = v > 0 && v < 1 ? sm(hopU(v) * 3) : 0;
    g.roll = -TAU * e; g.yaw = 0.6 + near0(TAU * 2 * e); g.oy = hopU(v) * 42; g.sy = 1 - 0.2 * pre - 0.17 * land; arms(0.9 * pre - 0.9 * f, -0.3 - 0.9 * land + 0.6 * f, -0.2 - 1.0 * f); g.hy = -3 * (pre + land); legs(-0.7 * (pre + land), 0.05 + 0.2 * land, 1.3 * (pre + land) + 0.1); }
  else { const p = t % 2.6, u = sm(p / 0.8) * (1 - sm((p - 1.9) / 0.45)), l = hopU((p - 2.35) / 0.25), b = p * 5; g.yaw = 0.6 + near0(TAU * 9 * sm(p / 2.4)); g.oy = 20 * u; g.ox = S(b) * 5 * u; g.roll = S(b) * 0.16 * u; arms(0, -0.1 - 1.5 * u, -0.05); g.lRx = -0.7 * u; g.kR = 1.1 * u; g.lLx = 0.2 * u; g.sy = 1 + 0.08 * u - 0.14 * l; }
  return g;
}
export class Anim {
  constructor() { this.v = new Float32Array(CH.length); this.init = false; this.ph = Math.random() * 6; this.f = 1; this.turn = 1; this.blink = 60 + Math.random() * 200; this.cast = 0; this.land = 0; this.flip = 0; this.spin = 0; this.vx = 0; this.vy = 0; this.sway = 0; this.swayV = 0; this.lift = 0; this.tip = [0, 0]; this.grip = [0, 0]; }
  // s: 試合の状態（下の stateOf が作る）。dt: 1 = 1/60 秒
  step(F, s, dt) {
    const g = {}; for (const n of CH) g[n] = 0; const mo = F.motion, t = this.ph += dt / 60, spd = Math.abs(s.vx); let k = 0.28;
    g.yaw = 0.82; g.sy = 1; g.gx = 14; g.gy = 23; g.ga = 0.16; g.gl = 1; g.ikR = s.sword ? 1 : 0; g.ikL = s.shield ? 1 : 0; g.sh = s.shield ? 1 : 0;
    if (s.f !== this.f) { this.f = s.f; this.turn = -1; } this.turn = Math.min(1, this.turn + dt * 0.2);
    // ふだん: 息をする
    const br = Math.sin(t * 3.1); g.hy = br * 0.35 - 0.4; g.tx = 0.04 + br * 0.015; g.hx = -0.02 - br * 0.02; g.aRx = -0.12; g.aRz = -0.16 - br * 0.03; g.aLx = 0.1; g.aLz = 0.16 + br * 0.03; g.eR = -0.35; g.eL = -0.35; g.lRx = -0.16; g.lLx = 0.14; g.kR = 0.18; g.kL = 0.12; g.lRz = -0.06; g.lLz = 0.06; g.ty = s.sword ? 0.42 : 0;
    if (!s.ground) {
      if (s.vy < 0) { g.lRx = -1.0; g.kR = 1.5; g.lLx = -0.1; g.kL = 0.9; g.aLx = -0.5; g.aLz = 0.9; g.aRz = -0.9; g.tx = -0.08; g.sy = 1.05; g.hx = -0.15; }
      else { g.lRx = -0.55; g.kR = 0.7; g.lLx = 0.35; g.kL = 0.6; g.aLx = -0.4; g.aLz = 1.5; g.aRz = -1.4; g.tx = 0.12; g.hx = 0.14; g.sy = 1.02; }
      if (mo.float) { g.lRx = g.lLx = 0.3; g.kR = g.kL = 0.5; }
    } else if (spd > 0.5) {                  // 走る
      const w = Math.min(1.6, 0.55 + spd * 0.12), a = Math.min(1.25, 0.45 + spd * 0.13); this.run = (this.run || 0) + dt * 0.19 * w; const q = this.run * 1.6, S = Math.sin(q), C = Math.cos(q);
      g.lRx = -S * a - 0.1; g.lLx = S * a - 0.1; g.kR = 0.25 + Math.max(0, C) * 1.25 * a; g.kL = 0.25 + Math.max(0, -C) * 1.25 * a; g.hy = Math.abs(C) * 2.2 - 1.2; g.tx = 0.16 + 0.12 * a; g.ty = S * 0.16 + (s.sword ? 0.42 : 0); g.aRx = S * a * 0.9; g.aLx = -S * a * 0.9; g.eR = -1.1; g.eL = -1.1; g.hx = -0.1; g.gy = 23 + Math.abs(C) * 1.5; g.ga = 0.28; k = 0.45;
    }
    if (mo.float) { g.oy += 2 + Math.sin(t * 2.6) * 1.6; }
    if (s.dash) { g.tx = 0.5; g.hx = -0.32; g.lRx = -1.15; g.kR = 0.5; g.lLx = 0.95; g.kL = 0.35; g.aLx = 0.9; g.aRx = 0.9; g.hy = -1.5; g.ga = -0.5; g.sy = 0.96; k = 0.6; if (s.back) { g.tx = -0.25; g.hx = 0.15; g.lRx = -0.7; g.lLx = -0.5; g.ga = 0.3; } }
    // 着地・二段ジャンプ
    if (s.ground && !this.wasG && this.vy > 5) this.land = Math.min(1, this.vy / 14); this.land = Math.max(0, this.land - dt * 0.09);
    if (this.land > 0 && s.ground) { g.sy -= 0.16 * this.land; g.hy -= 2.4 * this.land; g.kR += 0.8 * this.land; g.kL += 0.8 * this.land; g.lRx -= 0.45 * this.land; g.lLx -= 0.35 * this.land; g.tx += 0.2 * this.land; }
    if (!s.ground && !this.wasG && s.vy < -5 && this.vy > -4.5 && s.stun <= 0 && !s.atk) this.flip = 1; this.flip = s.ground || s.atk || s.stun > 0 ? 0 : Math.max(0, this.flip - dt / 20);
    this.wasG = s.ground; this.vx = s.vx; this.vy = s.vy;
    if (s.cast) this.cast = 16; if (this.cast > 0) { this.cast -= dt; if (!s.atk) { const c = Math.min(1, this.cast / 8); g.aLx = -1.55 * c + g.aLx * (1 - c); g.eL = -0.15; g.tx += 0.1 * c; g.ty -= 0.5 * c; g.ikL *= 1 - c; g.lRx -= 0.25 * c; k = 0.55; } }
    // ためている・構え
    if (s.hold) { const j = Math.sin(t * 40) * 0.02, p = s.hold; if (p === "bow") { g.ty = 0.5; g.ikL = 0; g.aLx = -1.55; g.eL = 0; g.aLz = 0; g.ikR = 0; g.aRx = -1.5; g.aRz = 0.3; g.eR = -2.0; g.gl = 0; g.hx = -0.08; } else if (p === "up") { g.ikL = 0; g.aLx = -2.8 + j; g.eL = -0.25; g.aLz = -0.2; g.ikR = 0; g.aRx = -2.8 - j; g.aRz = 0.2; g.eR = -0.25; g.gl = 0; g.hx = -0.3; } else if (p === "one") { g.ikL = 0; g.aLx = -2.6 + j; g.eL = -0.4; g.hx = -0.15; } else if (p === "book") { g.ikL = 0; g.aLx = -1.35; g.eL = -0.7; g.aLz = -0.25; g.hx = 0.12; } else { g.ikL = 0; g.aLx = -1.0; g.eL = -1.2; g.aLz = -0.35 + j; g.hy -= 1.5; g.kR += 0.35; g.kL += 0.35; g.lRx -= 0.25; g.lLx -= 0.2; g.tx += 0.12; } }
    if (s.guard) { g.gx = 13; g.gy = 28; g.ga = 0.0; g.hy = -2; g.kR = 0.5; g.kL = 0.45; g.lRx = -0.5; g.lLx = 0.2; g.tx = -0.06; g.ikL = 1; }
    // 攻撃（剣）: 構え = 手を引いて寝かせる → 突き出す → 戻す。刃先はいつも当たり判定のとおり
    if (s.atk && s.sword) {
      const a = s.atk; k = a.act ? 0.9 : 0.42; g.ikR = 1; g.gl = 1;
      const tip = 20 + a.ext, len = 44; let gx = Math.min(tip - len, 19); g.gx = gx; g.gy = a.h; g.ga = PI / 2; g.gl = Math.max(1, (tip - gx - 4) / 40);
      if (a.wind) { g.ty = 0.95 * a.k; g.ox = -2.5 * a.k; g.tx = -0.04; g.lRx = 0.25 * a.k; g.lLx = -0.35 * a.k; g.kR = 0.55 * a.k; g.kL = 0.3; g.hy = -1.6 * a.k; g.ikL = s.shield ? 1 : 0; g.aLx = -0.7; g.eL = -0.6; g.hyw = -0.35 * a.k; }
      else { const p = a.act ? 1 : a.k; g.ty = -0.35 * p; g.ox = 4.5 * p; g.tx = 0.32 * p; g.hx = -0.2 * p; g.lRx = -0.95 * p; g.kR = 0.75 * p; g.lLx = 0.75 * p; g.kL = 0.15; g.hy = -2.2 * p; g.aLx = 0.9 * p; g.eL = -0.5; g.sy = 1 - 0.03 * p; }
      if (!s.ground) { g.lRx = -0.7; g.kR = 1.1; g.lLx = 0.5; g.kL = 0.7; g.hy = 0; }
      if (a.back) { g.gx = -g.gx; g.ga = -PI / 2; g.ty = a.wind ? -0.5 : 1.5; g.ox = a.wind ? 0 : -3; g.tx = a.wind ? 0.1 : -0.25; g.hyw = a.wind ? 0 : 0.8; }
      if (a.charge) { g.ox += Math.sin(t * 70) * 0.5; }
    }
    if (s.guns && !s.kneel && s.stun <= 0) {   // 両手の銃（スパッタリー）: ふだんは前へ向けて下げ、撃つときに両手で構える
      g.eR = Math.min(g.eR, -1.15); g.eL = Math.min(g.eL, -1.15); if (s.atk) { const p = s.atk.wind ? s.atk.k : 1, kk = s.atk.act ? Math.sin(t * 60) * 0.12 : 0; k = 0.6; g.ikL = 0; g.aRx = -1.5 * p + kk; g.eR = -0.1; g.aRz = 0.12; g.aLx = -1.42 * p - kk; g.eL = -0.1; g.aLz = -0.1; g.ty = 0; g.tx = s.atk.act ? -0.06 : 0.1; g.lRx = 0.3; g.lLx = -0.4; g.kL = 0.4; }
    }
    if (s.tool) { g.ikR = 1; g.gx = s.tool[0]; g.gy = s.tool[1]; g.gl = 0; g.ty = -0.2; g.tx = 0.15; k = 0.6; }     // ハンマー・斧: 手を柄へ
    if (s.swing != null) { const c = s.swing; g.ikR = 1; g.gx = 9; g.gy = 30; g.ga = PI / 2 + c; g.gl = 1; g.ty = c < 0 ? 0.7 : -0.4; g.tx = c < 0 ? -0.12 : 0.3; g.ox = c < 0 ? -2 : 4; g.lRx = -0.7; g.kR = 0.5; g.lLx = 0.55; k = 0.85; }
    if (s.grab) { g.ikL = 0; g.ikR = 0; g.gl = 0; if (s.grab === 1) { g.aRx = g.aLx = -1.55; g.eR = g.eL = -0.05; g.tx = 0.35; g.ox = 4; } else if (s.grab === 3) { g.aRx = g.aLx = 0.7; g.eR = g.eL = -1.2; g.tx = 0.15; g.hy = -2.5; g.kR = g.kL = 0.7; g.lRx = g.lLx = -0.5; } else { g.aRx = g.aLx = -3.0; g.eR = g.eL = -0.15; g.tx = -0.08; g.hx = -0.25; } k = 0.5; }
    if (s.kneel) { g.oy = 0; g.hy = -9; g.lRx = -2.1; g.lLx = -2.1; g.kR = 2.5; g.kL = 2.5; g.tx = 1.15; g.hx = 0.15; g.ikL = 0; g.ikR = 0; g.gl = 0; g.sh = 0; g.aRx = g.aLx = -1.9; g.eR = g.eL = -0.5; }
    else if (s.held) { g.aRx = g.aLx = -2.6; g.aLz = 0.5; g.aRz = -0.5; g.lRx = -0.3; g.lLx = 0.3; g.kR = g.kL = 0.6; g.ikL = g.ikR = 0; g.gl = 0; g.tx = -0.2; }
    if (s.stun > 0) {                         // 吹っ飛び: のけぞる。速いときは回る
      const v = Math.hypot(s.vx, s.vy); k = 0.6; g.ikL = 0; g.ikR = 0; g.gl = s.sword ? 1 : 0; g.gx = 9; g.gy = 26; g.ga = 2.2; g.tx = -0.42; g.hx = -0.45; g.aRx = -1.4 + Math.sin(t * 22) * 0.4; g.aRz = -1.2; g.aLx = -1.4 - Math.sin(t * 22) * 0.4; g.aLz = 1.2; g.eR = g.eL = -0.4; g.lRx = -0.9; g.lLx = -0.3; g.kR = 0.6; g.kL = 0.9; g.ty = 0; g.ikR = s.sword ? 1 : 0;
      if (v > 9) this.spin += dt * Math.min(0.36, v * 0.02) * (Math.sign(s.vx) || 1) * s.f; else this.spin *= Math.pow(0.8, dt);
    } else { this.spin = Math.atan2(Math.sin(this.spin), Math.cos(this.spin)) * Math.pow(0.72, dt); }
    if (s.win) { const h = Math.abs(Math.sin(t * 6)); g.ikL = 0; g.sh = 0; g.aLx = -2.7; g.aLz = 0.35 + h * 0.2; g.eL = -0.3; g.oy = h * 5; g.gx = 11; g.gy = 40 + h * 2; g.ga = -0.1; g.kR = g.kL = 0.6 * (1 - h); g.lRx = -0.3; g.lLx = -0.2; g.hx = -0.15; g.yaw = 0.45; }
    if (s.shake) g.ox += Math.sin(t * 95) * 0.9;
    if (s.pose) { Object.assign(g, s.pose); if (s.pose.pk) k = s.pose.pk; }
    const v = this.v, q = this.init ? 1 - Math.pow(1 - k, dt) : 1; this.init = true;
    for (let i = 0; i < CH.length; i++) { const n = CH[i], fast = s.atk && s.atk.act && (n === "gx" || n === "gy" || n === "ga" || n === "gl") ? 1 : q; v[i] += (g[n] - v[i]) * fast; }
    // 布・髪・しっぽのゆれ
    const drag = clamp((spd * 0.09 + (s.ground ? 0 : 0.15)) - (s.vy > 0 && !s.ground ? 0 : 0), 0, 1.1), lf = clamp(s.ground ? 0 : s.vy * 0.07, -0.3, 1.1); this.swayV += ((drag - this.sway) * 0.16 - this.swayV * 0.3) * dt; this.sway += this.swayV * dt; if (!(Math.abs(this.sway) < 4)) this.sway = this.swayV = 0; this.lift += (lf - this.lift) * Math.min(1, 0.2 * dt);
    this.blink -= dt; if (this.blink < -7) this.blink = 90 + Math.random() * 220;
    // エモート: いつもの姿勢（v）はそのままにして、その上に重ねる。s.em = { k, t, T, u: 形の割合 0〜1, sh: 盾を出すか }
    const E = s.em; if (!E || !(E.u > 0)) { this.own = 0; this.apply(F, s, t); return; }
    const o = this.ev || (this.ev = { g: {}, v: new Float32Array(CH.length) }), G2 = emoPose(E.k, E.t, E.T, topOf(F), o.g); if (!E.sh) G2.sh = 0; else delete G2.sh; o.v.set(v); for (const n in G2) if (CI[n] !== undefined) { const i = CI[n]; o.v[i] += (G2[n] - o.v[i]) * E.u; }
    this.own = G2.own * E.u; this.v = o.v; try { this.apply(F, s, t); } finally { this.v = v; }
  }
  apply(F, s, t) {
    const S = F.skel, v = this.v, G = n => v[CI[n]], mo = F.motion, k = F.o.scale || 1, turn = ease(clamp((this.turn + 1) / 2, 0, 1)) * 2 - 1;
    for (let i = 0; i < NB; i++) { S.q[i].identity(); S.s[i].set(1, 1, 1); S.t[i].set(0, 0, 0); }
    // 体ごと: 足もと → 回転（宙返り・きりもみ）→ 向き
    const spin = this.spin + G("roll") + (this.flip > 0 ? -ease(1 - this.flip) * PI * 2 * 0.999 : 0), sy = G("sy"), sx = 1 / Math.sqrt(Math.max(0.5, sy)), c = 30;
    S.base.makeTranslation(G("ox"), G("oy") + c, 0); if (Math.abs(spin) > 0.001) S.base.multiply(mR.makeRotationZ(-spin)); S.base.multiply(mR.makeTranslation(0, -c, 0)); S.base.multiply(mR.makeRotationY(G("yaw") * turn + (s.yaw || 0))); S.base.multiply(mR.makeScale(sx * k, sy * k, sx * k)); if (G("lean")) S.base.multiply(mR.makeRotationX(G("lean"))); if (this.own) S.base.multiply(mR.makeRotationY(this.own));
    S.t[BI.hip].y = G("hy"); S.rot("torso", G("tx"), G("ty"), G("tz")); S.rot("head", G("hx") - G("tx") * 0.5, G("hyw") - G("ty") * 0.9 - 0.34 * turn, G("hz"));
    S.rot("uaR", G("aRx"), 0, G("aRz")); S.rot("faR", G("eR"), 0, 0); S.rot("uaL", G("aLx"), 0, G("aLz")); S.rot("faL", G("eL"), 0, 0);
    S.rot("thR", G("lRx"), 0, G("lRz")); S.rot("shR", G("kR"), 0, 0); S.rot("thL", G("lLx"), 0, G("lLz")); S.rot("shL", G("kL"), 0, 0);
    const X = s.hurt, FC = !X && s.em && (s.em.k === 1 || s.em.k === 2); S.s[BI.eyes].set(1, X ? 0.001 : (this.blink < 0 || FC) && !mo.noBlink ? 0.12 : 1, X ? 0.001 : 1); if (X) S.s[BI.eyes].x = 0.001; else S.s[BI.eyesX].setScalar(0.001); const O = X || s.shout || FC; S.s[BI.mouth].setScalar(O ? 0.001 : 1); S.s[BI.mouthO].setScalar(O ? 1 : 0.001);
    for (const n of ["x1", "x2", "x3"]) { const m = mo[n]; if (!m) continue; const w = Math.sin(t * (m.sp || 4) + (m.ph || 0)) * (m.wag || 0), a = this.sway, l = this.lift; S.rot(n, (m.rx || 0) + a * (m.drag || 0) + l * (m.lift || 0) + (m.ax ? w : 0), m.ax ? 0 : w * (m.ay === undefined ? 1 : m.ay), m.az ? w * m.az : 0); if (m.pop) S.s[BI[n]].setScalar(1 + Math.sin(t * 9) * m.pop); }
    if (s.prop) s.prop(S, BI, t);
    for (const n of ["hip", "torso", "head"]) S.calc(BI[n]);
    // 盾: 体の前のふち（x = 22〜30）に立てる。左手で持つ
    const sh = G("sh"), shx = 25 + (s.push || 0); if (G("ikL") > 0.02 && sh > 0.02) S.reach("L", shx - 5, 28 + Math.sin(t * 3.1) * 0.3, 4, G("ikL"));
    const gx = G("gx") + (s.atk ? 0 : G("ox") * 0.6), gy = G("gy") + (s.ground && !s.atk ? G("hy") * 0.6 : 0) + (s.atk ? 0 : G("oy")), ga = G("ga"), gl = G("gl"); if (G("ikR") > 0.02) S.reach("R", gx, gy, 11, G("ikR"), [-0.55, -0.9, -0.3]);
    for (let i = 3; i < NB; i++) if (BONE[i] !== "swH" && BONE[i] !== "swB" && BONE[i] !== "shd") S.calc(i);
    const on = s.sword && gl > 0.05, kk = on ? Math.min(1, gl) : 0.001; qA.setFromEuler(eA.set(0, 0, -ga)); mR.makeRotationY(-0.35 + (s.atk ? 0.35 : 0));
    S.w[BI.swH].compose(V(gx, gy, 12), qA, V(kk, kk, kk)).multiply(mR); S.w[BI.swB].copy(S.w[BI.swH]).multiply(mT.makeTranslation(0, 4, 0)).multiply(mT.makeScale(1, on ? Math.max(1, gl) : 1, 1));
    this.grip = [gx + Math.sin(ga) * 4, gy + Math.cos(ga) * 4]; const L = 4 + 40 * Math.max(1, gl); this.tip = [gx + Math.sin(ga) * L, gy + Math.cos(ga) * L];
    S.w[BI.shd].compose(V(shx, 30, 5), qA.setFromEuler(eA.set(0, 0.98, 0)), V(1, 1, 1).multiplyScalar(Math.max(0.001, sh)));
    S.flush();
  }
}

// ---------- 描画 ----------
let R = null, scene = null, camO = null, atlas = null, actx = null, AW = 0, AH = 0;
export function initGL() {
  const c = document.createElement("canvas"); R = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance" });
  R.setPixelRatio(1); R.autoClear = false; R.setClearColor(0, 0); scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = false; camO = new THREE.OrthographicCamera(-1, 1, 1, -1, -200, 200);
  atlas = document.createElement("canvas"); actx = atlas.getContext("2d"); size(1024, 512);
  c.addEventListener("webglcontextlost", e => { e.preventDefault(); lost = true; }); c.addEventListener("webglcontextrestored", () => { lost = false; });
}
export let lost = false;
// 描く準備（シェーダー）を、試合の前に裏で済ませておく。初めの 1 体で画面が止まらないように
export async function warm(F) {
  const g = new THREE.Group(); g.matrixWorldAutoUpdate = false; g.children.push(F.mesh, F.line, F.aura);
  try { await Promise.race([R.compileAsync(g, camO, scene), new Promise(r => setTimeout(r, 4000))]); } catch (e) { console.warn("3D warm", e); }
}
function size(w, h) { AW = w; AH = h; R.setSize(w, h, false); atlas.width = w; atlas.height = h; }
const hex3 = (v, h) => { const n = typeof h === "number" ? h : parseInt(String(h).slice(1), 16) || 0; v.set((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); return v; };
const lum = v => v.x * 0.299 + v.y * 0.587 + v.z * 0.114;
let M = DAY;
function drawOne(F, bones, look, x, y, w, h, box, px, mirror) {
  setMood(M, mirror);
  U.uB.value = bones; hex3(U.uMain.value, look.main); hex3(U.uShd.value, look.shield || 0xe2e8f0); hex3(U.uGlow.value, look.glow || 0x38bdf8);
  const fl = look.flash; if (fl) { hex3(U.uFlash.value, fl[0]); U.uFlash.value.w = fl[1]; } else U.uFlash.value.w = 0;
  U.uL.value.set(mirror ? 0.42 : -0.42, 0.72, 0.55); U.uW.value = clamp(1.0 / Math.max(0.6, Math.min(1.5, px * 0.6)), 0.72, 1.5) * (look.line || 1); const dk = lum(U.uMain.value) < 0.24; U.uInk.value.set(...(dk ? [0.52, 0.56, 0.66] : [0.09, 0.09, 0.12]));
  camO.left = -box.l; camO.right = box.r; camO.top = box.u; camO.bottom = -box.d; camO.updateProjectionMatrix(); camO.position.set(0, 0, 0); camO.rotation.set(-0.07, 0, 0); camO.updateMatrixWorld();
  R.setViewport(x, y, w, h); R.setScissor(x, y, w, h); matBody.uniformsNeedUpdate = matLine.uniformsNeedUpdate = matAura.uniformsNeedUpdate = true;
  F.line.parent = F.mesh.parent = F.aura.parent = scene;
  if (look.aura) { const w = U.uW.value; scene.children.length = 0; scene.children.push(F.aura); for (const [c, k] of look.aura) { hex3(U.uAura.value, c); U.uW.value = w + k; R.render(scene, camO); } U.uW.value = w; }
  scene.children.length = 0; scene.children.push(F.mesh, F.line); R.render(scene, camO);
}
// list: [{ F, A（Anim）, look, box: {l,r,u,d}, px（1px あたりの画素）, mirror }] → それぞれに sprite（canvas と切り出す範囲）を付ける
export function renderAll(list) {
  if (!R || lost || !list.length) return false; M = mood0;
  let k = 1, W, H;
  for (let tr = 0; tr < 12; tr++) {                 // 棚に並べて詰める。入らなければ、大きくするか、細かさを落とす
    let x = 0, y = 0, rowH = 0, mx = 0; W = AW; H = AH; let ok = true;
    for (const o of list) { const w = Math.ceil((o.box.l + o.box.r) * o.px * k), h = Math.ceil((o.box.u + o.box.d) * o.px * k); if (x + w > W) { x = 0; y += rowH + 1; rowH = 0; } if (w > W || y + h > H) { ok = false; break; } o.rc = [x, y, w, h]; x += w + 1; rowH = Math.max(rowH, h); mx = Math.max(mx, x); }
    if (ok) { H = y + rowH; W = mx; break; }
    if (AW < 2048) size(Math.min(2048, AW * 2), AH); else if (AH < 1536) size(AW, AH + 512); else k *= 0.85;
  }
  R.setScissorTest(false); R.setViewport(0, 0, AW, AH); R.clear(); R.setScissorTest(true);
  for (const o of list) { if (!o.rc) continue; const [x, y, w, h] = o.rc; drawOne(o.F, o.bones || o.F.skel.out, o.look, x, y, w, h, o.box, o.px, o.mirror); }
  actx.globalCompositeOperation = "copy"; const hh = Math.min(AH, H + 2), ww = Math.min(AW, W + 2); actx.drawImage(R.domElement, 0, AH - hh, ww, hh, 0, 0, ww, hh);
  for (const o of list) { if (!o.rc) { o.sprite = null; continue; } const [x, y, w, h] = o.rc; o.sprite = { cv: atlas, x, y: hh - y - h, w, h, box: o.box }; }
  return true;
}
// 一覧や選択画面の絵: 1 体だけ描いて、自分の canvas に写す
export function renderTo(ctx, F, bones, look, box, dw, dh) { if (!R || lost) return false; M = DAY; const s = Math.min(1, 1024 / Math.max(dw, dh)); const w = Math.round(dw * s), h = Math.round(dh * s); if (w > AW || h > AH) size(Math.max(AW, 1024), Math.max(AH, 1024)); R.setScissorTest(true); R.setScissor(0, 0, w, h); R.setViewport(0, 0, w, h); R.clear(); drawOne(F, bones, look, 0, 0, w, h, box, w / (box.l + box.r)); ctx.drawImage(R.domElement, 0, AH - h, w, h, 0, 0, dw, dh); return true; }
export function boneCopy(F) { return new Float32Array(F.skel.out); }

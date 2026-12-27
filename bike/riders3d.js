// バイクバトル: 3D のライダー（2026-12-22）
// キャラ 25 体は chars3d.js の形をそのまま使い、腕はグリップまで、足はステップまで曲げてのばす。CPU はレーシングスーツの人
import * as THREE from "three";
import { LIST } from "./chars3d.js";
import { face } from "./face3d.js";
import { PI, TAU, lerp, clamp, M, C, Bag, pack, sweep, surf, ball, bar, rod, tube, box, bikeMaterial, latX, lodify, useLod } from "./bikekit.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z), UN = 0.01;   // UN: chars3d.js の絵はりの縮尺
const KM = 0.0102;   // 1 目もり → m。体の高さがだいたい 1.3〜1.5 m になる（大きすぎるとバイクがかくれる）
// キャラごと: sit = シートに当たる高さ、hand = 手のまん中（右がわ +x）、lean = 前へかがむ角度、k = 大きさの倍率
const FIT = {
  15: { sit: 13, hand: [60, 29, 0], lean: 0.13 }, 16: { sit: 13, hand: [41, 32, 8], lean: 0.13, k: 1.1 }, 17: { sit: 13, hand: [57, 28, 2], lean: 0.12, k: 1.1 }, 18: { sit: 14, hand: [36, 28, 8], lean: 0.13, k: 1.12 },
  19: { sit: 5, hand: [41, 26, 27], lean: 0.08, arm: [7, 0xfff0f3], k: 1.12 }, 20: { sit: 5, hand: [39, 30, 27], lean: 0.1, arm: [6.5, 0xa07a59] }, 21: { sit: 34, hand: [40, 34, 20], lean: 0.1, k: 1.12 }, 22: { sit: 43, hand: [9.6, 4, 24], lean: 0.06, k: 1.15 },
  23: { sit: 13, hand: [39, 28, 8], lean: 0.13, k: 1.1 }, 24: { sit: 19, hand: [52, 42, 14], lean: 0.12, k: 1.08 }, 14: { sit: 22, hand: [51, 45, 11], lean: 0.14 },
};
const HOLD = [0, 1, 3, 6];
const SLV = [4, 5, 7, 8, 9, 11, 13]; for (let i = 0; i < 14; i++) FIT[i] = Object.assign({ sit: 22, hand: [SLV.includes(i) ? 53 : 47, 50, 9], lean: 0.15 }, FIT[i]);

const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }); bodyMat.userData.keep = true; bodyMat.userData.envK = 0.75;
// 夜のステージでもキャラの色が分かるように、自分で少し光る（k: 0 = 昼、setTod から）
const LIFT = { value: 0 }, faceMats = [];
export function setRiderLift(k) { LIFT.value = k; for (const m of faceMats) m.emissiveIntensity = k; }
bodyMat.onBeforeCompile = sh => { sh.uniforms.uLift = LIFT; sh.fragmentShader = ("uniform float uLift;\n" + sh.fragmentShader).replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uLift;").replace("#include <dithering_fragment>", "float rk = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);\n gl_FragColor.rgb += rk * 0.10;\n#include <dithering_fragment>"); };

// 部品 [形, 色] の一覧を 1 つの形に。f(位置, 向き, 形の番号) で好きに動かす
const _p = V(0, 0, 0), _n = V(0, 0, 0), _c = new THREE.Color();
function fuse(list, f, raw) {   // raw: このあと手を加えるので、粗い版はまだ作らない
  const L = list.map(([g, c]) => [g.index ? g.toNonIndexed() : g, c]); let n = 0; for (const [g] of L) n += g.attributes.position.count; if (!n) return null;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Float32Array(n * 3); let i = 0;
  L.forEach(([g, c], q) => { _c.set(c); const a = g.attributes.position, b = g.attributes.normal; for (let j = 0; j < a.count; j++, i += 3) { _p.fromBufferAttribute(a, j); _n.fromBufferAttribute(b, j); f(_p, _n, q); P[i] = _p.x; P[i + 1] = _p.y; P[i + 2] = _p.z; N[i] = _n.x; N[i + 1] = _n.y; N[i + 2] = _n.z; K[i] = _c.r; K[i + 1] = _c.g; K[i + 2] = _c.b; } });
  const G = new THREE.BufferGeometry(); G.setAttribute("position", new THREE.BufferAttribute(P, 3)); G.setAttribute("normal", new THREE.BufferAttribute(N, 3)); G.setAttribute("color", new THREE.BufferAttribute(K, 3)); G.computeBoundingSphere(); G.userData.keep = true; return raw ? G : lodify(G);
}
// 曲げても折れて見えないように、u の向きに長い三角形を細かく分ける（辺ごとに同じ場所で切るので、すき間はできない）
function dice(g, u, max) {
  const q = g.index ? g.toNonIndexed() : g, A = q.attributes.position, B = q.attributes.normal, P = [], N = []; const pt = i => [V(0, 0, 0).fromBufferAttribute(A, i), V(0, 0, 0).fromBufferAttribute(B, i)], mid = (a, b) => [a[0].clone().add(b[0]).multiplyScalar(0.5), a[1].clone().add(b[1]).normalize()], len = (a, b) => Math.abs(a[0].dot(u) - b[0].dot(u));
  const cut = (a, b, c, d) => { const e = [len(a, b), len(b, c), len(c, a)], m = Math.max(...e); if (m <= max || d > 9) { for (const x of [a, b, c]) { P.push(x[0].x, x[0].y, x[0].z); N.push(x[1].x, x[1].y, x[1].z); } return; } const k = e.indexOf(m), [p, r, s] = k === 0 ? [a, b, c] : k === 1 ? [b, c, a] : [c, a, b], h = mid(p, r); cut(p, h, s, d + 1); cut(h, r, s, d + 1); };
  for (let i = 0; i < A.count; i += 3) cut(pt(i), pt(i + 1), pt(i + 2), 0); const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); return o;
}
const midOf = g => { g.computeBoundingBox(); return g.boundingBox.getCenter(V(0, 0, 0)); };
// 手足: もとのまっすぐな形（A0 → B0、目もり）を、曲がった道（A → E → B、m）にそわせる。先の部品（手・くつ・持ち物）は形をくずさず動かすだけ
function limbGeo(list, A0, B0, A, E, B, k, o = {}) {
  const u = B0.clone().sub(A0), L = u.length(); u.normalize(); const curve = t => V(0, 0, 0).addScaledVector(A, (1 - t) * (1 - t)).addScaledVector(E, 2 * t * (1 - t)).addScaledVector(B, t * t), tan = t => V(0, 0, 0).addScaledVector(A, 2 * t - 2).addScaledVector(E, 2 - 4 * t).addScaledVector(B, 2 * t).normalize();
  const N = 24, Q = [], P = []; for (let i = 0; i <= N; i++) { Q.push(new THREE.Quaternion().setFromUnitVectors(u, tan(i / N))); P.push(curve(i / N)); } const rigid = list.map(([g], i) => o.rigid ? o.rigid(i, midOf(g), midOf(g).sub(A0).dot(u) / L) : midOf(g).sub(A0).dot(u) / L > 0.84), r = V(0, 0, 0), q = new THREE.Quaternion(), hq = o.turn || new THREE.Quaternion(), hk = o.handK || 1;
  return fuse(list.map(([g, c], i) => [rigid[i] ? g : dice(g, u, L / 7), c]), (p, n, i) => {
    if (rigid[i]) { p.sub(B0).multiplyScalar(k * hk).applyQuaternion(hq).add(B).sub(A); n.applyQuaternion(hq); return; }
    r.copy(p).sub(A0); const t = r.dot(u) / L, c = clamp(t, 0, 1), x = c * N, a = Math.min(N - 1, Math.floor(x)), f = x - a; r.addScaledVector(u, -c * L); q.copy(Q[a]).slerp(Q[a + 1], f);
    p.copy(P[a]).lerp(P[a + 1], f).add(r.multiplyScalar(k * (o.thin || 1)).applyQuaternion(q)).sub(A); n.applyQuaternion(q);
  }, o.raw);
}

// ---------- キャラの体（バイクによらない部分） ----------
const BODY = new Map();
function bodyOf(av) {
  if (BODY.has(av)) return BODY.get(av);
  const c = LIST.find(l => l[0] === av)[1](o => face(Object.assign({}, o), "n")), F = FIT[av], k = KM * (F.k || 1), P = c.parts, moving = ["head", "tail", "wingL", "wingR", "earL", "earR"], parts = {};
  for (const n in P) {
    if (/^(arm|leg)/.test(n) && !(av === 5 && n === "armR")) continue;   // 5: 左の空のそでは体といっしょに動かす
    const own = moving.includes(n) && !((n === "earL" || n === "earR") && P.head) ? n : (n === "earL" || n === "earR") ? "head" : "torso", list = [...P[n].a, ...P[n].b], T = parts[own] || (parts[own] = { list: [], decals: [], p: P[own].p }); T.list.push(...list);
    for (const m of P[n].g.children) if (m.isMesh && m.material.map) { m.material.userData.keep = true; m.material.userData.envK = 0.75; m.material.map.userData.keep = true; m.material.emissiveMap = m.material.map; m.material.emissive.set(0xffffff); m.material.emissiveIntensity = LIFT.value; faceMats.push(m.material); m.geometry.userData.keep = true; T.decals.push([m.geometry, m.material, P[n].p]); }
  }
  for (const n in parts) { const T = parts[n], p = V(...T.p); T.geo = fuse(T.list, q => q.sub(p).multiplyScalar(k)); }
  const R = { c, F, k, P, parts, flap: c.flap || 9 }; BODY.set(av, R); return R;
}
// ---------- 腕と足（バイクのグリップとステップに合わせる） ----------
const LIMB = new Map();
function limbsOf(av, T) {
  const key = av + "|" + T.meta.id; if (LIMB.has(key)) return LIMB.get(key);
  const R = bodyOf(av), { F, k, P } = R, seat = T.meta.seat, root = V(0, seat[0] - 0.012, seat[1] - 0.02), ln = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), F.lean), L = { root, arms: [], legs: null }, place = p => p.clone().sub(V(0, F.sit, 0)).multiplyScalar(k), legL = [];
  for (const s of [1, -1]) {
    const n = s > 0 ? "R" : "L", pa = P["arm" + n], g = V(s * T.grip[0], T.grip[1], T.grip[2]); let list = pa ? [...pa.a, ...pa.b] : [], A0 = pa ? V(...pa.p) : null; const B0 = V(s * F.hand[0], F.hand[1], F.hand[2]), o = {};
    if (av === 22) { list = P["leg" + n].a.slice(0, 2); A0 = V(s * 9.6, 48, 24); o.rigid = () => false; }   // クラゲ: 前の足 2 本でハンドルを持つ
    if (F.arm) { const g0 = new THREE.CapsuleGeometry(F.arm[0], A0.distanceTo(B0), 3, 10); g0.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), B0.clone().sub(A0).normalize())).translate(...A0.clone().add(B0).multiplyScalar(0.5).toArray()); const nn = list.length; list = [...list, [g0, F.arm[1]]]; o.rigid = i => i < nn; }
    if (av === 15 || av === 17) o.rigid = () => false;   // つばさの手は、そのままのばす
    if (HOLD.includes(av)) o.rigid = (i, m) => i > 0 && !(av === 6 && m.y > 56);   // 持ち物は手といっしょに、ひとかたまりで動かす
    if (av === 0 && s < 0) { const yaw = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, -0.75, 0)); list = list.map(([gg, cc], i) => i < 2 ? [gg, cc] : [(gg.index ? gg.toNonIndexed() : gg.clone()).translate(47, -50, -9).applyQuaternion(yaw).scale(0.62, 0.62, 0.62).translate(-47, 50, 9), cc]); }   // テントのかさ: 小さめにして、左前へ向けて持つ
    if (!(av === 5 && s > 0)) {
    const S = place(A0).applyQuaternion(ln), Gp = g.clone().sub(root).add(V(0, 0.012, -0.008)), mid = S.clone().add(Gp).multiplyScalar(0.5).add(V(s * 0.1, -0.05, -0.02));
    L.arms.push({ s, sh: place(A0), S0: S, G0: Gp, geo: limbGeo(list, A0, B0, S, mid, Gp, k, o) }); }
    const pl = P["leg" + n]; if (pl) {
      const peg = V(s * T.meta.peg[0], T.meta.peg[1], T.meta.peg[2]).sub(root);
      if (av === 22) { const ls = pl.a.slice(2).map(([gg, cc]) => { const m = midOf(gg), h = gg.clone(), push = s * Math.max(0, 21 - Math.abs(m.x)); h.translate(push, 0, m.z > 14 ? -8 : 0); return [h, cc]; }); legL.push(fuse(ls, p => place2(p, F, k), true)); continue; }
      const hip = V(s * Math.max(Math.abs(pl.p[0]) + 7, 22) * k, 0.07, 0.09), ank = peg.clone().add(V(s * 0.015, 0.075, -0.01)), fwd = peg.z > 0.35, A1 = V(...pl.p), B1 = V(pl.p[0] + s * 1, 10, 2), foot = (_, m, t) => t > 0.72 || m.y < 9;
      const kn = hip.clone().add(ank).multiplyScalar(0.5).add(fwd ? V(s * 0.13, 0.17, 0.03) : V(s * 0.13, 0.12, 0.3)), ge = limbGeo(av === 9 ? pl.a.slice(0, 2) : [...pl.a, ...pl.b], A1, B1, hip, kn, ank, k, { raw: true, rigid: foot, thin: 0.92, turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(fwd ? -0.35 : 0.12, s * 0.12, 0)) }); ge.translate(hip.x, hip.y, hip.z); legL.push(ge);
    }
  }
  if (legL.length) { const a = legL.map(g => [g, 0]); const G = fuse(a, () => {}, true), K2 = G.attributes.color.array; let o = 0; for (const g of legL) { K2.set(g.attributes.color.array, o); o += g.attributes.color.array.length; } L.legs = lodify(G); }
  LIMB.set(key, L); return L;
}
const place2 = (p, F, k) => { p.y = (p.y - F.sit) * k; p.x *= k; p.z *= k; };

// ---------- CPU: レーシングスーツの人 ----------
const SUIT = new Map();
function suitOf(id, T, hc) {
  if (SUIT.has(id)) return SUIT.get(id);
  const seat = T.meta.seat, root = V(0, seat[0], seat[1] + 0.02), K0 = 0x26252c, K1 = 0x34333c, AC = hc, WH = 0xf4f3f1, L = { root, arms: [], legs: null, suit: 1 }, G = V(T.grip[0], T.grip[1], T.grip[2]).sub(root);
  let phi = 0.08; for (; phi < 0.95; phi += 0.02) { const sh = V(0.17, 0.12 + Math.cos(phi) * 0.44, Math.sin(phi) * 0.44); if (sh.distanceTo(G) < 0.56) break; }
  const cs = Math.cos(phi), sn = Math.sin(phi), at = (t, f = 0) => [0, 0.12 + cs * t - sn * f, sn * t + cs * f], B = new Bag(), H = new Bag(), LG = new Bag();
  // 胴（腰 → 肩 → 首）
  B.add(sweep([[0, 0.0, -0.05, 0.13, 0.1, 0.1], [0, 0.07, -0.02, 0.17, 0.12, 0.12], [...at(0.1), 0.155, 0.11, 0.1], [...at(0.26), 0.175, 0.115, 0.12], [...at(0.39), 0.2, 0.1, 0.12], [...at(0.47), 0.15, 0.075, 0.09], [...at(0.52), 0.065, 0.06, 0.06]], { e: 2.5, seg: 26, n: 5 }), K0, M.LEA);
  B.add(sweep([[...at(0.5, -0.12), 0.05, 0.02, 0.03], [...at(0.42, -0.14), 0.075, 0.03, 0.05], [...at(0.28, -0.125), 0.06, 0.02, 0.04], [...at(0.16, -0.1), 0.02, 0.01, 0.02]], { seg: 16, n: 5 }), AC, M.SAT);   // 背中のこぶ
  B.both(() => sweep([[0.1, ...at(0.12, 0.0).slice(1), 0.062, 0.1, 0.09], [0.125, ...at(0.26, 0).slice(1), 0.06, 0.11, 0.1], [0.14, ...at(0.38, 0).slice(1), 0.062, 0.095, 0.1]], { seg: 16, n: 4, e: 2.4 }), AC, M.SAT); B.add(sweep([[...at(0.2, 0.108), 0.085, 0.014, 0.014], [...at(0.33, 0.12), 0.1, 0.014, 0.014], [...at(0.42, 0.095), 0.07, 0.014, 0.014]], { seg: 14, n: 4, e: 3 }), WH, M.SAT); B.add(tube([at(0.02, 0.125), at(0.2, 0.12), at(0.42, 0.112)], 0.004, 14, 5), C.steel, M.ALU);
  for (const s of [-1, 1]) B.add(ball(0.082, s * 0.185, at(0.4)[1], at(0.4)[2], 1, 0.9, 1.05, 18), AC, M.SAT);
  // ヘルメット（首の付け根が原点）: 帽体・あご・シールド・線・後ろの羽
  const N0 = V(...at(0.5)), h = (x, y, z) => [N0.x + x, N0.y + y, N0.z + z], hy = 0.135, hz = 0.055;
  H.add(new THREE.SphereGeometry(1, 34, 24).scale(0.134, 0.146, 0.162).translate(...h(0, hy, hz)), AC, M.GLO); H.add(new THREE.SphereGeometry(1, 28, 18).scale(0.119, 0.074, 0.146).translate(...h(0, hy - 0.074, hz + 0.028)), AC, M.GLO); H.add(sweep([[...h(-0.05, hy - 0.092, hz + 0.158), 0.004, 0.009, 0.006], [...h(0, hy - 0.092, hz + 0.17), 0.004, 0.011, 0.006], [...h(0.05, hy - 0.092, hz + 0.158), 0.004, 0.009, 0.006]], { bin: [0, 0, 1], seg: 8, n: 4 }), C.blk, M.PLA);
  H.add(surf(10, 20, (u, v) => { const a = (v - 0.5) * 2.5, b = lerp(0.42, -0.36, u); return h(Math.sin(a) * Math.cos(b) * 0.1395, hy + Math.sin(b) * 0.15 + 0.004, hz + Math.cos(a) * Math.cos(b) * 0.1705); }, 0.004), 0x14161d, [0.6, 0.06, 1, 0]);
  for (const s of [-1, 1]) { H.add(sweep([0, 1, 2, 3, 4, 5, 6].map(i => { const a = lerp(0.75, PI + 0.35, i / 6); return [...h(s * 0.04, hy + Math.sin(a) * 0.1435, hz + Math.cos(a) * 0.159), 0.013, 0.004, 0.004]; }), { seg: 8, n: 4, e: 4 }), WH, M.GLO); H.add(new THREE.CylinderGeometry(0.02, 0.02, 0.01, 14).rotateZ(PI / 2).translate(...h(s * 0.137, hy + 0.012, hz + 0.02)), C.blk, M.PLA); } H.add(sweep([[...h(0, hy + 0.085, hz - 0.2), 0.05, 0.005, 0.005], [...h(0, hy + 0.115, hz - 0.13), 0.065, 0.008, 0.02], [...h(0, hy + 0.13, hz - 0.06), 0.03, 0.006, 0.02]], { fix: 1, e: 3, n: 4 }), C.blk, M.GLO);
  for (const s of [1, -1]) {
    const S = V(s * 0.185, at(0.4)[1], at(0.4)[2]), Gp = V(s * G.x, G.y, G.z), d = Gp.distanceTo(S), eb = S.clone().add(Gp).multiplyScalar(0.5).add(V(s * 0.06, -Math.sqrt(Math.max(0.004, 0.085 - d * d / 4)), -0.05)), a = [S, S.clone().lerp(eb, 0.55), eb, eb.clone().lerp(Gp, 0.6), Gp.clone().add(V(0, 0.012, -0.05))].map(v => v.clone().sub(S)), R = [0.066, 0.06, 0.05, 0.043, 0.036], AB = new Bag();
    AB.add(sweep(a.map((v, i) => [v.x, v.y, v.z, R[i], R[i], R[i]]), { seg: 16, n: 5 }), K0, M.LEA); AB.add(ball(0.052, a[2].x, a[2].y - 0.004, a[2].z - 0.006, 1, 1, 1, 14), K1, M.PLA); AB.add(sweep([0.3, 0.55, 0.8].map((t, i) => { const p = a[0].clone().lerp(a[2], t); return [p.x + s * 0.016, p.y + 0.014, p.z, [0.03, 0.036, 0.026][i], [0.05, 0.046, 0.04][i], 0.02]; }), { seg: 12, n: 3 }), WH, M.SAT);
    const w = a[4], g = Gp.clone().sub(S); AB.add(sweep([[w.x, w.y, w.z - 0.05, 0.044, 0.044, 0.044], [w.x, w.y, w.z, 0.04, 0.038, 0.038]], { seg: 14, n: 2 }), AC, M.SAT); AB.add(sweep([[g.x - 0.05, g.y + 0.006, g.z, 0.034, 0.036, 0.034], [g.x, g.y + 0.008, g.z, 0.04, 0.04, 0.036], [g.x + 0.045, g.y + 0.006, g.z, 0.034, 0.036, 0.034]], { bin: [0, 0, 1], seg: 16, n: 3, e: 2.6 }), C.blk, M.LEA); for (let i = 0; i < 4; i++) AB.add(rod([g.x - 0.036 + i * 0.024, g.y + 0.026, g.z + 0.03], [g.x - 0.036 + i * 0.024, g.y - 0.016, g.z + 0.038], 0.0105, 8), C.blk, M.LEA); AB.add(box(0.075, 0.012, 0.03, 0.004, g.x, g.y + 0.046, g.z - 0.004), AC, M.SAT);
    L.arms.push({ s, sh: V(S.x, S.y, S.z), S0: S, G0: Gp, geo: pack(AB) });
    const peg = V(s * T.meta.peg[0], T.meta.peg[1], T.meta.peg[2]).sub(root), hip = V(s * 0.1, 0.05, 0.0), ank = peg.clone().add(V(s * 0.01, 0.1, -0.05)), dl = hip.distanceTo(ank), bend = Math.sqrt(Math.max(0.01, 0.195 - dl * dl / 4)), fwd = peg.z > 0.3, kn = hip.clone().add(ank).multiplyScalar(0.5).add(V(s * 0.1, bend * (fwd ? 0.85 : 0.35), bend * (fwd ? 0.3 : 0.92))), th = [hip, hip.clone().lerp(kn, 0.5), kn], sh = [kn, kn.clone().lerp(ank, 0.4), ank];
    LG.add(sweep(th.map((v, i) => [v.x, v.y, v.z, [0.09, 0.083, 0.062][i], [0.095, 0.088, 0.064][i], [0.095, 0.088, 0.064][i]]), { seg: 18, n: 5 }), K0, M.LEA); LG.add(sweep(sh.map((v, i) => [v.x, v.y, v.z, [0.06, 0.063, 0.045][i], [0.06, 0.068, 0.047][i], [0.06, 0.06, 0.047][i]]), { seg: 16, n: 5 }), K0, M.LEA);
    LG.add(ball(0.064, kn.x + s * 0.008, kn.y, kn.z, 1, 1, 1, 16), AC, M.SAT); LG.add(sweep([0.25, 0.5, 0.75].map((t, i) => { const p = hip.clone().lerp(kn, t); return [p.x + s * 0.022, p.y, p.z, [0.06, 0.07, 0.052][i], [0.05, 0.058, 0.044][i], [0.05, 0.058, 0.044][i]]; }), { seg: 14, n: 3 }), AC, M.SAT); LG.add(sweep([[sh[0].x, sh[0].y - 0.05, sh[0].z + 0.02, 0.03, 0.03, 0.03], [sh[1].x, sh[1].y, sh[1].z + 0.026, 0.036, 0.04, 0.03], [ank.x, ank.y + 0.05, ank.z + 0.018, 0.03, 0.034, 0.03]], { seg: 12, n: 4 }), K1, M.PLA);
    const f = peg.clone().add(V(s * 0.012, 0.052, 0)), tl = fwd ? 0.35 : -0.1, fb = new Bag(); LG.add(sweep([[f.x, f.y + 0.02, f.z - 0.1, 0.034, 0.045, 0.034], [f.x, f.y + 0.02, f.z - 0.05, 0.042, 0.06, 0.036], [f.x, f.y + 0.006, f.z + 0.04, 0.045, 0.036, 0.03], [f.x, f.y + tl * 0.1, f.z + 0.125, 0.04, 0.022, 0.022], [f.x, f.y + tl * 0.14, f.z + 0.155, 0.02, 0.012, 0.012]], { fix: 1, e: 2.8, seg: 18, n: 4 }), C.blk, M.PLA); LG.add(sweep([[f.x, f.y - 0.028, f.z - 0.1, 0.036, 0.007, 0.007], [f.x, f.y - 0.028, f.z + 0.02, 0.046, 0.007, 0.007], [f.x, f.y - 0.026 + tl * 0.1, f.z + 0.13, 0.036, 0.007, 0.007]], { fix: 1, e: 4, seg: 12, n: 3 }), WH, M.RUB); LG.add(sweep([[ank.x, ank.y + 0.1, ank.z, 0.052, 0.054, 0.054], [ank.x, ank.y + 0.02, ank.z - 0.002, 0.05, 0.053, 0.053], [ank.x, ank.y - 0.05, ank.z + 0.002, 0.046, 0.055, 0.05]], { seg: 16, n: 3 }), C.blk, M.LEA);
  }
  L.torso = pack(B); L.head = pack(H, N0.toArray()); L.neck = N0; L.legs = pack(LG); SUIT.set(id, L); return L;
}
let suitMat = null;

// ---------- バイクに乗せる ----------
const TOP = new Map();   // 頭のてっぺんの高さ（名前の札の位置）
const _q = new THREE.Quaternion(), _d = V(0, 0, 0), _g = V(0, 0, 0), _s = V(0, 0, 0), _e = new THREE.Euler();
export function makeRider(av, T, hc, env) {
  const g = new THREE.Group(), body = new THREE.Group(), mk = (geo, mat, par) => { const m = useLod(new THREE.Mesh(geo, mat)); m.castShadow = true; par.add(m); return m; }, R = { g, body, av, P: {}, arms: [], t: Math.random() * 9, st: 0, cr: 0, bob: 0 }; g.add(body); let L;
  if (av >= 0) {
    const B = bodyOf(av); L = limbsOf(av, T); R.lean = B.F.lean; R.flap = B.flap; const org = V(0, B.F.sit, 0);
    for (const n in B.parts) { const p = B.parts[n], q = new THREE.Group(); q.position.copy(V(...p.p)).sub(org).multiplyScalar(B.k); body.add(q); R.P[n] = q; if (p.geo) mk(p.geo, bodyMat, q); for (const [ge, ma, pv] of p.decals) { const m = new THREE.Mesh(ge, ma); m.scale.setScalar(B.k / UN); m.position.copy(V(...pv)).sub(V(...p.p)).multiplyScalar(B.k); m.renderOrder = 2; q.add(m); } }
    if (L.legs) mk(L.legs, bodyMat, g); for (const a of L.arms) { const m = mk(a.geo, bodyMat, g); R.arms.push(Object.assign({ m, len: 0, dir: null }, a)); }
  } else {
    L = suitOf(T.meta.id, T, hc); if (!suitMat) suitMat = bikeMaterial(null, env); R.lean = 0; mk(L.torso, suitMat, body); const h = new THREE.Group(); h.position.copy(L.neck); body.add(h); R.P.head = h; mk(L.head, suitMat, h); mk(L.legs, suitMat, g); for (const a of L.arms) R.arms.push(Object.assign({ m: mk(a.geo, suitMat, g) }, a));
  }
  g.position.copy(L.root); R.root = L.root; for (const a of R.arms) { a.dir = a.G0.clone().sub(a.S0); a.len = a.dir.length(); a.dir.normalize(); }
  if (!TOP.has(av + '|' + T.meta.id)) { g.updateMatrixWorld(true); TOP.set(av + '|' + T.meta.id, new THREE.Box3().setFromObject(g).max.y); } R.top = TOP.get(av + '|' + T.meta.id);
  R.T = T; R.grip = V(T.grip[0], T.grip[1], T.grip[2]).sub(V(...T.H)); poseRider(R, { dt: 0, steer: 0, slip: 0, boost: 0, air: 0, spd: 0, sus: 0 }, null); return R;
}
// 毎コマ: 曲がる方へ体をたおして顔を向け、手はハンドルについていく。sq: ハンドルの向き（steer グループの quaternion）
export function poseRider(R, o, sq) {
  if (R.em) { R.em = false; R.g.position.copy(R.root); R.g.quaternion.identity(); }   // エモートの形をもとにもどす
  R.t += o.dt; const k = Math.min(1, o.dt * 8), t = R.t, sp = clamp(o.spd / 25, 0, 1.4); R.st += (o.steer - R.st) * k; R.cr += ((o.boost ? 1 : 0) - (o.air ? 0.8 : 0) - R.cr) * k; R.bob += (o.sus - R.bob) * Math.min(1, o.dt * 20);
  const P = R.P, st = R.st; R.body.rotation.set(R.lean + R.cr * (R.av < 0 ? 0.08 : 0.11) + R.bob * 0.1, -st * 0.1, st * 0.16); R.body.position.set(-st * 0.035, -R.bob * 0.02 + Math.sin(t * 31) * 0.0025 * sp, R.cr * 0.02);
  const sq2 = R.av < 0 ? 0 : R.bob * 0.06; R.body.scale.set(1 + sq2 * 0.6, 1 - sq2, 1 + sq2 * 0.6);
  if (P.head) P.head.rotation.set(-R.lean * 0.8 - R.cr * 0.08 + R.bob * 0.08, -st * 0.42, -st * 0.1);
  if (P.tail) P.tail.rotation.set(-0.15 * sp + Math.sin(t * 9) * 0.05, Math.sin(t * 7) * 0.28, 0); for (const [n, d] of [["earL", -1], ["earR", 1]]) if (P[n]) P[n].rotation.set(-0.3 * sp + Math.sin(t * 17 + d) * 0.05 * sp - R.cr * 0.15, 0, -d * 0.05 + st * 0.08); if (P.wingL) { const w = Math.sin(t * R.flap) * 0.4; P.wingL.rotation.y = w; P.wingR.rotation.y = -w; }
  R.body.updateMatrix(); for (const a of R.arms) { _s.copy(a.sh).applyMatrix4(R.body.matrix); _g.copy(R.grip); _g.x *= a.s; if (sq) _g.applyQuaternion(sq); _g.add(_d.set(...R.T.H)).sub(R.root); if (R.av >= 0) _g.y += 0.012, _g.z -= 0.008; _d.copy(_g).sub(_s); const l = _d.length(); a.m.position.copy(_s); a.m.quaternion.copy(_q.setFromUnitVectors(a.dir, _d.multiplyScalar(1 / l))); a.m.scale.setScalar(l / a.len); }
}
// エモート（2026-12-27）: 種類・長さ・絵は ../ykg-emote.js と同じ番号。足はバイクに乗った形のままなので、体を起こす・手をはなす・体ごと跳んで回る動きにする。poseRider のあとに呼ぶ。u = 形の割合（0〜1）
const _g0 = V(0, 0, 0), _g1 = V(0, 0, 0), _a1 = V(0, 0, 0), _e1 = new THREE.Quaternion(), _e2 = new THREE.Quaternion(), _eu = new THREE.Euler(), AX = { x: V(1, 0, 0), y: V(0, 1, 0), z: V(0, 0, 1) };
export function emoteRider(R, k, t, T, u) {
  if (!(u > 0)) return; R.em = true; const S = Math.sin, TA = PI * 2, sm = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }, hop = v => { v = clamp(v, 0, 1); return 4 * v * (1 - v); }, io = d => sm(t / d) * (1 - sm((t - T + d) / d)), H = Math.max(0.7, R.top - R.root.y);
  let b = [0, 0, 0], h = [0, 0, 0], lift = 0, sq = 0, arm; const q = _e1.identity(), rot = (...a) => { for (let i = 0; i < a.length; i += 2) q.multiply(_e2.setFromAxisAngle(AX[a[i]], a[i + 1])); };
  if (k === 1) { const s = S(t * 19); b = [-0.28 + s * 0.06, 0, 0]; h = [-0.3 + s * 0.08, 0, 0]; lift = Math.abs(s) * 0.04; arm = s2 => [-s2 * 0.5, -0.3 + s * 0.1, 0.75]; }
  else if (k === 2) { const s = S(t * 9); b = [0.32, 0, s * 0.04]; h = [0.42, 0, s * 0.07]; arm = s2 => [-s2 * 0.25, 0.42, 0.6]; }
  else if (k === 3) { const c = 0.5 + 0.5 * Math.cos(t * 17); b = [-0.06, 0, S(t * 4.2) * 0.08]; h = [0, 0, S(t * 4.2) * 0.1]; lift = Math.abs(S(t * 8.5)) * 0.04; arm = s2 => [s2 * (-0.4 + 0.75 * c), 0.35, 0.85]; }
  else if (k === 4) { const a = t * 14, w = S(t * 3.6); b = [0.02, w * 0.6, -w * 0.18]; h = [0, -w * 0.3, 0]; lift = Math.abs(S(t * 7.2)) * 0.08; arm = s2 => [-s2 * 0.25, S(a + (s2 > 0 ? 0 : PI)) * 0.75, 0.75 + Math.cos(a + (s2 > 0 ? 0 : PI)) * 0.3]; }
  else if (k === 5) { const s = S(t * 9), a = Math.abs(s); b = [-0.2, 0, s * 0.16]; h = [0.05, 0, -s * 0.16]; lift = a * 0.26; sq = 0.12 * (1 - a); rot("z", s * 0.14); arm = s2 => [-s2 * 0.85, 0.02 + s2 * 0.06, 0.6]; }
  else if (k === 6) { const e = io(0.45); rot("x", PI * e, "y", t * 9 * sm(t / 0.45)); lift = e * 0.42 + 0.3 * (S(PI * clamp(t / 0.45, 0, 1)) + S(PI * clamp((t - T + 0.45) / 0.45, 0, 1))); arm = s2 => [s2 * 0.9, 0.5 * e, 0.15]; }
  else if (k === 7) { const e = io(0.4), a = t * 7.5; rot("y", -a * 0.9 * e, "x", -1.42 * e, "y", a * e); lift = e * 0.42; arm = s2 => [s2 * 0.85, 0.5 * e, -0.2]; }
  else if (k === 8) { const a = -TA * (t / 0.72 % 1), e = io(0.2); rot("x", a); lift = e * 0.35 + 0.4 * Math.abs(S(a)); arm = s2 => [s2 * 0.18, 1, 0.12]; }
  else if (k === 9) { const p = t % 1.65, v = clamp((p - 0.35) / 0.8, 0, 1), e = sm(v) * 0.5 + v * 0.5, f = v > 0 && v < 1 ? 1 : 0; rot("y", TA * 2 * e, "x", -TA * e); lift = hop(v) * 1.25; sq = 0.2 * sm(p / 0.26) * (1 - sm((p - 0.35) / 0.06)) + 0.16 * sm((p - 1.15) / 0.05) * (1 - sm((p - 1.2) / 0.28)); arm = s2 => f ? [-s2 * 0.4, 0.1, 0.6] : [s2 * 0.6, 0.6, 0.1]; }
  else { const p = t % 2.6, v = sm(p / 0.8) * (1 - sm((p - 1.9) / 0.45)); rot("y", TA * 9 * sm(p / 2.4)); lift = v * 0.62; arm = s2 => [s2, 0.12 + 0.3 * (1 - v), 0.05]; }
  const B = R.body, mix = (x, y) => x + (y - x) * u, bs = 1 - sq; B.rotation.set(mix(B.rotation.x, R.lean * 0.4 + b[0]), mix(B.rotation.y, b[1]), mix(B.rotation.z, b[2])); B.position.multiplyScalar(1 - u); B.scale.set(mix(B.scale.x, 1 + sq * 0.6), mix(B.scale.y, bs), mix(B.scale.z, 1 + sq * 0.6));
  if (R.P.head) R.P.head.rotation.set(mix(R.P.head.rotation.x, h[0] - R.lean * 0.3), mix(R.P.head.rotation.y, h[1]), mix(R.P.head.rotation.z, h[2]));
  B.updateMatrix(); for (const a of R.arms) { _s.copy(a.sh).applyMatrix4(B.matrix); a.m.position.lerp(_s, u); a.m.quaternion.slerp(_q.setFromUnitVectors(a.dir, _a1.set(...arm(a.s)).normalize()), u); a.m.scale.setScalar(mix(a.m.scale.x, 1)); }
  // 体のまん中を軸に、体ごと回す・持ち上げる
  _g0.set(0, H * 0.45, 0); _g1.copy(_g0).applyQuaternion(q); R.g.quaternion.identity().slerp(q, u); R.g.position.copy(R.root).addScaledVector(_g0.sub(_g1), u); R.g.position.y += lift * u;
}

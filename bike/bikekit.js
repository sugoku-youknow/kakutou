// バイクバトル: 本物に近いバイクを組み立てるための部品セット（2026-12-22）
// 座標 (m): +z が前、+y が上、+x がライダーの左。1 台ぶんの部品は 1 つの材質にまとめて描く（金属・塗装・ゴムの差は頂点ごとの mrc で持つ）
import * as THREE from "three";
export const PI = Math.PI, TAU = PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), _q = new THREE.Quaternion();

// 材質 [金属, ざらつき, クリア塗装, 模様] 模様: 1 革 2 カーボン 3 メタリック 4 車体の絵（ライン）を重ねる塗装
export const M = {
  PAINT: [0, 0.34, 1, 4], PLAIN: [0, 0.34, 1, 0], FLAKE: [0.45, 0.36, 1, 3], FLIV: [0.4, 0.36, 1, 5], CHR: [1, 0.07, 0, 0], ALU: [1, 0.3, 0, 0], CAST: [0.8, 0.5, 0, 0],
  BLK: [0.55, 0.42, 0, 0], PLA: [0, 0.58, 0, 0], RUB: [0, 0.9, 0, 0], LEA: [0, 0.6, 0, 1], CARB: [0.1, 0.35, 1, 2], SAT: [0, 0.55, 0, 0], GLO: [0, 0.12, 1, 0],
};
export const C = { chr: 0xfafbfc, alu: 0xd9dadd, steel: 0xb9bcc2, cast: 0x9a9da3, dark: 0x3a3c41, blk: 0x1b1c20, pla: 0x1c1d21, rub: 0x17181a, gold: 0xf0b84e, bronze: 0x9a6b3c, lea: 0x1f1c1e, red: 0xc81e2a };

// ---------- 部品ためる箱 ----------
export class Bag {
  constructor() { this.L = []; }
  add(g, col, m = M.PLAIN) { this.L.push([g, col, m]); return this; }
  both(f, col, m) { const g = f(1); this.add(g, col, m); this.add(mirror(g), col, m); return this; }   // f(1) は +x がわの形。反対がわは鏡うつし
}
export function mirror(g) {
  const n = g.index ? g.toNonIndexed() : g.clone(), P = n.attributes.position.array, N = n.attributes.normal.array;
  for (const [A, w] of [[P, 3], [N, 3]]) for (let i = 0; i < A.length; i += 9) { for (let k = 0; k < 9; k += 3) A[i + k] = -A[i + k]; for (let k = 0; k < w; k++) { const t = A[i + 3 + k]; A[i + 3 + k] = A[i + 6 + k]; A[i + 6 + k] = t; } }
  return n;
}
// ---------- 遠くのバイクと影を軽くする ----------
// 1 つの形の中に、細かい版と、近い点どうしをまとめた粗い版（3 cm・7 cm）の三角形の番号を続けて入れておき、
// 描く直前に画面での大きさを見て使う分だけを選ぶ（粗さが 1.6 px より小さくなる距離から。見た目は変わらない）
const LOD_C = [0.028, 0.07];
function intern(Q, w, n) {   // 同じ中身の行に同じ番号をつける。もどり値: [行 → 番号, 番号 → はじめの行, 番号の数]
  let cap = 16; while (cap < n * 2) cap *= 2; const tab = new Int32Array(cap).fill(-1), id = new Uint32Array(n), first = new Uint32Array(n), mask = cap - 1; let m = 0;
  for (let i = 0, b = 0; i < n; i++, b += w) {
    let h = 0; for (let k = 0; k < w; k++) h = Math.imul(h ^ Q[b + k], 0x5bd1e995) ^ (h >>> 13); h ^= h >>> 15; let p = h & mask;
    for (;;) { const e = tab[p]; if (e < 0) { tab[p] = m; id[i] = m; first[m++] = i; break; } const f = first[e] * w; let k = 0; while (k < w && Q[f + k] === Q[b + k]) k++; if (k === w) { id[i] = e; break; } p = (p + 1) & mask; }
  }
  return [id, first, m];
}
export function lodify(G) {
  const at = G.attributes; let idx;
  if (G.index) idx = G.index.array; else {   // 同じ点をまとめて、メモリと計算を減らす（luv は位置で決まるので見ない）
    const P = at.position.array, N = at.normal.array, K = at.color && at.color.array, R = at.mrc && at.mrc.array, n = P.length / 3, Q = new Int32Array(n * 6);
    for (let i = 0, a = 0, q = 0; i < n; i++, a += 3, q += 6) {
      Q[q] = Math.round(P[a] * 2e4); Q[q + 1] = Math.round(P[a + 1] * 2e4); Q[q + 2] = Math.round(P[a + 2] * 2e4); Q[q + 3] = Math.round(N[a] * 60 + 64) << 16 | Math.round(N[a + 1] * 60 + 64) << 8 | Math.round(N[a + 2] * 60 + 64);
      if (K) Q[q + 4] = (K[a] * 1000 & 1023) << 20 | (K[a + 1] * 1000 & 1023) << 10 | (K[a + 2] * 1000 & 1023); if (R) { const r = i * 4; Q[q + 5] = (R[r] * 100 & 255) << 24 | (R[r + 1] * 100 & 255) << 16 | (R[r + 2] * 100 & 255) << 8 | (R[r + 3] & 255); }
    }
    const [id, first, m] = intern(Q, 6, n); idx = id; for (const k in at) { const z = at[k].itemSize, src = at[k].array, A = new Float32Array(m * z); for (let i = 0, o = 0; i < m; i++) { const f = first[i] * z; for (let j = 0; j < z; j++) A[o++] = src[f + j]; } G.setAttribute(k, new THREE.BufferAttribute(A, z)); }
  }
  const P = at.position.array, N = at.normal.array, K = at.color && at.color.array, n = P.length / 3, T = idx.length, parts = [idx], rng = [[0, T]], one = new Int32Array(n), two = new Int32Array(n * 2); let len = T;
  for (const c of LOD_C) {
    for (let i = 0, a = 0; i < n; i++, a += 3) {
      const x = N[a], y = N[a + 1], z = N[a + 2], ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z), dir = ax > ay && ax > az ? (x > 0 ? 0 : 1) : ay > az ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5;
      two[i * 2] = one[i] = (Math.round(P[a] / c) + 512) << 20 | (Math.round(P[a + 1] / c) + 512) << 10 | (Math.round(P[a + 2] / c) + 512); two[i * 2 + 1] = dir << 15 | (K ? (K[a] * 30 | 0) << 10 | (K[a + 1] * 30 | 0) << 5 | (K[a + 2] * 30 | 0) : 0);
    }
    const [sid, sf] = intern(two, 2, n), out = new Uint32Array(T); let o = 0; for (let i = 0; i < T; i += 3) { const a = idx[i], b = idx[i + 1], d = idx[i + 2], A = one[a], B = one[b], D = one[d]; if (A !== B && B !== D && A !== D) { out[o++] = sf[sid[a]]; out[o++] = sf[sid[b]]; out[o++] = sf[sid[d]]; } }
    rng.push([len, o]); len += o; parts.push(out.subarray(0, o));
  }
  const I = n > 65535 ? new Uint32Array(len) : new Uint16Array(len); let o = 0; for (const q of parts) { I.set(q, o); o += q.length; } G.setIndex(new THREE.BufferAttribute(I, 1)); G.userData.lod = rng; G.setDrawRange(0, T); return G;
}
const lodAt = (R, cam, m, g, min) => { const L = g.userData.lod, a = m.matrixWorld.elements, b = cam.matrixWorld.elements, d = Math.hypot(a[12] - b[12], a[13] - b[13], a[14] - b[14]) || 0.01, k = R.domElement.height * 0.5 * cam.projectionMatrix.elements[5] / d; let l = min; for (let i = min; i < LOD_C.length; i++) if (LOD_C[i] * k < 1.6) l = i + 1; g.setDrawRange(L[l][0], L[l][1]); };
export function useLod(m) { if (m.geometry.userData.lod) { m.onBeforeRender = (R, s, cam, g) => lodAt(R, cam, m, g, 0); m.onBeforeShadow = (R, o, cam, sc, g) => lodAt(R, cam, m, g, 1); } return m; }
export const flat = g => { const n = g.index ? g.toNonIndexed() : g, L = g.userData.lod; if (L) for (const k in n.attributes) { const a = n.attributes[k]; n.setAttribute(k, new THREE.BufferAttribute(a.array.slice(0, L[0][1] * a.itemSize), a.itemSize)); } n.userData = {}; n.setDrawRange(0, Infinity); return n; };   // 細かい版だけを、ばらばらの三角形で
// 絵（ライン）の貼り位置: 横から見た (z, y)。z: -1.15〜1.15 m、y: 0.2〜1.35 m
export const LIV = { z0: -1.15, z1: 1.15, y0: 0.2, y1: 1.35 };
export function pack(bag, off) {   // 箱の中身を 1 つの形に。off: 置くグループの原点（そのぶん引く）
  const L = bag.L.map(([g, c, m]) => [g.index ? g.toNonIndexed() : g, c, m]); let n = 0; for (const [g] of L) n += g.attributes.position.count; if (!n) return null;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), mrc = new Float32Array(n * 4), luv = new Float32Array(n * 2), k = new THREE.Color(), o = off || [0, 0, 0]; let i = 0;
  for (const [g, c, m] of L) {
    const P = g.attributes.position, N = g.attributes.normal, fn = typeof c === "function"; if (!fn) k.set(c);
    for (let j = 0; j < P.count; j++, i++) {
      const x = P.getX(j), y = P.getY(j), z = P.getZ(j); if (fn) c(k, x, y, z);
      pos[i * 3] = x - o[0]; pos[i * 3 + 1] = y - o[1]; pos[i * 3 + 2] = z - o[2]; nor[i * 3] = N.getX(j); nor[i * 3 + 1] = N.getY(j); nor[i * 3 + 2] = N.getZ(j);
      col[i * 3] = k.r; col[i * 3 + 1] = k.g; col[i * 3 + 2] = k.b; mrc.set(m, i * 4); luv[i * 2] = (z - LIV.z0) / (LIV.z1 - LIV.z0); luv[i * 2 + 1] = (y - LIV.y0) / (LIV.y1 - LIV.y0);
    }
  }
  const G = new THREE.BufferGeometry(); for (const [nm, a, w] of [["position", pos, 3], ["normal", nor, 3], ["color", col, 3], ["mrc", mrc, 4], ["luv", luv, 2]]) G.setAttribute(nm, new THREE.BufferAttribute(a, w));
  G.computeBoundingSphere(); G.userData.keep = true; return lodify(G);
}

// ---------- 形 ----------
const cr = (P, t) => { const n = P.length - 1; if (n < 1) return P[0]; const i = clamp(Math.floor(t), 0, n - 1), f = t - i, b = P[i], c = P[i + 1], a = i ? P[i - 1] : 2 * b - c, d = i + 2 <= n ? P[i + 2] : 2 * c - b; return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); };
const geo = (pos, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
export const join = gs => { const L = gs.map(g => g.index ? g.toNonIndexed() : g); let n = 0; for (const g of L) n += g.attributes.position.array.length; const p = new Float32Array(n), q = new Float32Array(n); let o = 0; for (const g of L) { p.set(g.attributes.position.array, o); q.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; } const G = new THREE.BufferGeometry(); G.setAttribute("position", new THREE.BufferAttribute(p, 3)); G.setAttribute("normal", new THREE.BufferAttribute(q, 3)); return G; };
// 断面をすべらせて作る形。nodes: [x, y, z, 横の半分, 上, 下, 角ばり(2 = だ円, 4 = 角丸の四角)]
// fix: 断面をいつも真っすぐ立てる（タンク・カウル）。なし: 道の向きに合わせて曲げる（フレーム・パイプ。「上」は前へ進む道なら上、後ろへ進む道なら下）
export function sweep(nodes, o = {}) {
  if (o.fix && nodes[nodes.length - 1][2] < nodes[0][2]) nodes = [...nodes].reverse();   // 立てた断面は、後ろ → 前の順に
  const S = o.seg || 18, n = Math.max(1, (o.n || 5) * (nodes.length - 1)), K = [0, 1, 2, 3, 4, 5, 6].map(i => nodes.map(q => q[i] ?? (i === 5 ? q[4] : i === 6 ? o.e || 2 : 0))), pos = [], idx = [], C0 = [];
  const at = t => K.map((k, i) => o.lin ? lerp(k[Math.min(k.length - 1, Math.floor(t))], k[Math.min(k.length - 1, Math.floor(t) + 1)], t % 1) : cr(k, t)), T = V(0, 0, 1), B = V(1, 0, 0), N = V(0, 1, 0);
  for (let i = 0; i <= n; i++) {
    const t = i / n * (nodes.length - 1), q = at(t);
    if (!o.fix) { const a = at(Math.max(0, t - 0.02)), b = at(Math.min(nodes.length - 1 - 1e-6, t + 0.02)); T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); B.set(...(o.bin || [1, 0, 0])).addScaledVector(T, -T.dot(B)).normalize(); N.crossVectors(T, B); }
    C0.push([q[0], q[1], q[2], T.clone()]);
    for (let j = 0; j < S; j++) { const a = j / S * TAU, c = Math.cos(a), s = Math.sin(a), e = 2 / Math.max(0.6, q[6]), px = Math.max(1e-4, q[3]) * Math.sign(c) * Math.abs(c) ** e, py = Math.max(1e-4, s >= 0 ? q[4] : q[5]) * Math.sign(s) * Math.abs(s) ** e; pos.push(q[0] + B.x * px + N.x * py, q[1] + B.y * px + N.y * py, q[2] + B.z * px + N.z * py); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + (j + 1) % S; idx.push(a, b, a + S, b, b + S, a + S); }
  const g = geo(pos, idx); if (o.cap === 0) return g;
  const caps = []; for (const [i, d] of [[0, -1], [n, 1]]) { const p = [C0[i][0], C0[i][1], C0[i][2]], ix = []; for (let j = 0; j < S; j++) p.push(...pos.slice((i * S + j) * 3, (i * S + j) * 3 + 3)); for (let j = 0; j < S; j++) d > 0 ? ix.push(0, 1 + j, 1 + (j + 1) % S) : ix.push(0, 1 + (j + 1) % S, 1 + j); caps.push(geo(p, ix)); }
  return join([g, ...caps]);
}
// 面（u, v → 点）。th をつけると厚みのある板になる
export function surf(nu, nv, f, th = 0, flip = false) {
  const pos = [], idx = [], W = nv + 1; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) pos.push(...f(i / nu, j / nv));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * W + j, b = a + 1, c = a + W, d = c + 1; flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
  const g = geo(pos, idx); if (!th) return g;
  const N = g.attributes.normal, inn = pos.map((v, i) => v - N.array[i] * th), g2 = geo(inn, idx.map((_, i) => idx[i - i % 3 + [0, 2, 1][i % 3]]));
  const rimI = []; for (let j = 0; j < nv; j++) rimI.push([j, j + 1]); for (let i = 0; i < nu; i++) rimI.push([i * W + nv, (i + 1) * W + nv]); for (let j = nv; j > 0; j--) rimI.push([nu * W + j, nu * W + j - 1]); for (let i = nu; i > 0; i--) rimI.push([i * W, (i - 1) * W]);
  const rp = [], ri = []; for (const [a, b] of rimI) { const k = rp.length / 3; for (const [A, q] of [[pos, a], [pos, b], [inn, a], [inn, b]]) rp.push(A[q * 3], A[q * 3 + 1], A[q * 3 + 2]); flip ? ri.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) : ri.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  return join([g, g2, geo(rp, ri)]);
}
// 何本かの線（レール）の間をなめらかな面でつなぐ。rails: 上から下へ、それぞれ前から後ろへの点 [x, y, z]
export const rails = (R, o = {}) => { const X = R.map(r => t => [0, 1, 2].map(k => cr(r.map(p => p[k]), t * (r.length - 1)))); return surf(o.nu || 16, o.nv || 8, (u, v) => { const q = X.map(f => f(u)); return [0, 1, 2].map(k => o.lin ? cr2(q.map(p => p[k]), v * (q.length - 1)) : cr(q.map(p => p[k]), v * (q.length - 1))); }, o.th ?? 0.008, o.flip); };
const cr2 = (P, t) => { const i = Math.min(P.length - 2, Math.floor(t)); return lerp(P[i], P[i + 1], t - i); };
// 泥よけ: 車輪の中心 (cy, cz) のまわり、角度 a0〜a1（前 = 0、真上 = 90°）
export const fender = (R, w, cy, cz, a0, a1, o = {}) => surf(o.n || 20, 10, (u, v) => { const a = lerp(a0, a1, u) * PI / 180, s = v * 2 - 1, tp = o.taper ? 1 - o.taper * (2 * u - 1) ** 6 : 1, k = Math.abs(s) ** (o.p || 3), r = R - (o.drop ?? 0.05) * k; return [s * w * tp, cy + Math.sin(a) * r, cz + Math.cos(a) * r]; }, o.th || 0.007);
// x 軸のまわりの回転体。prof: なめらかにつなぐ組の配列 [[x, r], ...]。+x へ進むと外向き、-x へ進むと内向きの面
export function latX(groups, seg = 36, x = 0, y = 0, z = 0) {
  return join(groups.map(P => { const pos = [], idx = []; for (const [px, r] of P) for (let j = 0; j < seg; j++) { const a = j / seg * TAU; pos.push(x + px, y + Math.sin(a) * r, z + Math.cos(a) * r); } for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; idx.push(a, a + seg, b, b, a + seg, b + seg); } return geo(pos, idx); }));
}
export const aim = (g, a, b) => { const A = V(...a), B = V(...b); g.applyQuaternion(_q.setFromUnitVectors(UP, B.clone().sub(A).normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return g; };
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const bar = (a, b, r, r2 = r, seg = 12) => aim(new THREE.CylinderGeometry(r2, r, dist(a, b), seg), a, b);
export const rod = (a, b, r, seg = 10) => aim(new THREE.CapsuleGeometry(r, dist(a, b), 3, seg), a, b);
export const tube = (pts, r, seg = 24, rs = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(q => V(...q))), seg, r, rs);
export const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, seg = 16) => new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7))).scale(sx, sy, sz).translate(x, y, z);
export const disc = (x, y, z, r, t, seg = 20) => new THREE.CylinderGeometry(r, r, t, seg).rotateZ(PI / 2).translate(x, y, z);
export const dot = (x, y, z, r, s, seg = 8) => new THREE.CircleGeometry(r, seg).rotateY(s * PI / 2).translate(x, y, z);   // x の向きを向いた丸
export function box(w, h, d, c = 0.006, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {   // 角を落とした箱
  const s = new THREE.Shape(), a = w / 2 - c, b = h / 2 - c; s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * c), bevelEnabled: true, bevelThickness: c, bevelSize: c, bevelSegments: 1 }); g.translate(0, 0, -(d - 2 * c) / 2); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); return g.translate(x, y, z);
}
// 横から見た形 [[z, y], ...] の板（厚み th、中心 x）。holes: 丸い穴 [z, y, r]
export function plate(pts, x, th, o = {}) {
  const P = o.round ? new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], 0)), true, "centripetal").getPoints(pts.length * 5).slice(0, -1) : pts.map(p => V(p[0], p[1], 0)), c = o.c ?? Math.min(0.006, th * 0.3);
  const s = new THREE.Shape(P.map(p => new THREE.Vector2(p.x, p.y))); for (const [z, y, r] of o.holes || []) { const h = new THREE.Path(); h.absarc(z, y, r, 0, TAU, true); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.0005, th - 2 * c), bevelEnabled: c > 0, bevelThickness: c, bevelSize: c, bevelOffset: -c, bevelSegments: 1, curveSegments: 8 }); g.translate(0, 0, -(th - 2 * c) / 2); g.rotateY(-PI / 2); return g.translate(x, 0, 0);
}
export const hex = (x, y, z, r, t = 0.012) => new THREE.CylinderGeometry(r, r, t, 6).rotateZ(PI / 2).translate(x, y, z);
export const boltRing = (B, x, y, z, R, n, r = 0.008, a0 = 0.3) => { for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; B.add(hex(x, y + Math.sin(a) * R, z + Math.cos(a) * R, r), C.steel, M.ALU); } };

// ---------- 材質（まとめて 1 つ） ----------
export function bikeMaterial(liv, env) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.05, roughness: 1, metalness: 1, envMap: env || null }), T = { value: liv || null };
  m.onBeforeCompile = sh => {
    sh.uniforms.uLiv = T;
    sh.vertexShader = "attribute vec4 mrc; attribute vec2 luv; varying vec4 vMrc; varying vec2 vLuv; varying vec3 vObj;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vMrc = mrc; vLuv = luv; vObj = position;");
    sh.fragmentShader = "uniform sampler2D uLiv; varying vec4 vMrc; varying vec2 vLuv; varying vec3 vObj;\n" + sh.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
  float nearK = 1. - smoothstep(4., 11., length(vViewPosition)), texK = floor(vMrc.w + .5);
  if (texK > 3.5) { vec4 lv = texture2D(uLiv, vLuv); diffuseColor.rgb = mix(diffuseColor.rgb, lv.rgb, lv.a); }
  if (texK == 2.) { vec2 cq = floor(vObj.zy * 95.); diffuseColor.rgb *= mix(1., .5 + mod(cq.x + cq.y, 2.) * 1.1, nearK); }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vMrc.y;").replace("#include <metalnessmap_fragment>", "float metalnessFactor = vMrc.x;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  if (texK == 1.) { vec3 lq = vObj * 210.; normal = normalize(normal + .13 * nearK * vec3(sin(lq.x + 2. * sin(lq.z * .7)), sin(lq.y + 2. * sin(lq.x * .8)), sin(lq.z + 2. * sin(lq.y * .9)))); }
  if (texK == 3. || texK == 5.) { vec3 fq = floor(vObj * 480.); normal = normalize(normal + .06 * nearK * (fract(sin(vec3(dot(fq, vec3(12.99, 78.23, 37.72)), dot(fq, vec3(39.35, 11.13, 83.15)), dot(fq, vec3(73.16, 52.24, 9.15)))) * 43758.5) - .5)); }`)
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\n material.clearcoat = vMrc.z;");
  };
  m.customProgramCacheKey = () => "bikekit1"; m.userData.keep = true; return m;
}
// 映りこみ用の部屋: 空・地面・細長いライト（塗装やメッキに本物らしい光の筋が出る）
export function studioEnv(renderer) {
  const s = new THREE.Scene(), g = new THREE.SphereGeometry(50, 32, 24), c = [], k = new THREE.Color(), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const h = P.getY(i) / 50; if (h > 0) k.set(0xffffff).lerp(new THREE.Color(0x9dbbe2), Math.min(1, h * 1.5)); else k.set(0xb9b4b2).lerp(new THREE.Color(0x4a474d), Math.min(1, -h * 1.8)); if (h < 0.02 && h > -0.1) k.multiplyScalar(0.42); c.push(k.r, k.g, k.b); }
  g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const L = (w, h, x, y, z, v) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v * 1.02), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  L(34, 7, 0, 34, 10, 7); L(34, 4, 0, 32, -16, 5); L(6, 30, 38, 14, 6, 3); L(6, 30, -38, 14, 6, 3); L(16, 8, 0, 14, -40, 2.5); L(10, 14, 10, 12, 40, 2.5);
  for (const a of [0.6, 1.9, 2.7, 4.2, 5.3]) L(9, 11, Math.sin(a) * 44, 3, Math.cos(a) * 44, 0.18);
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, 0.015); pm.dispose(); s.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); return rt.texture;
}

// ---------- タイヤ ----------
const tyreT = new Map();
function tyreTex(kind, side, crown) {   // 横: まわる向き（1/4 周ぶん）、たて: 左の耳 → 接地面 → 右の耳
  const key = kind + side + crown; if (tyreT.has(key)) return tyreT.get(key);
  const mk = () => { const c = document.createElement("canvas"); c.width = 512; c.height = 256; return c; }, a = mk(), b = mk(), A = a.getContext("2d"), B = b.getContext("2d"), css = h => "#" + new THREE.Color(h).getHexString();
  A.fillStyle = css(side || 0x1b1c1f); A.fillRect(0, 0, 512, 256); A.fillStyle = css(crown || 0x232427); A.fillRect(0, 62, 512, 132); B.fillStyle = "#999"; B.fillRect(0, 0, 512, 256);
  const line = (g, pts, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); }, groove = (pts, w) => { for (const dx of [-512, 0, 512]) { const q = pts.map(p => [p[0] + dx, p[1]]); line(A, q, w, "#0b0b0c"); line(B, q, w + 1, "#000"); } };
  if (kind === "sport") for (let i = 0; i < 2; i++) { const x = i * 256; groove([[x + 20, 84], [x + 70, 100], [x + 118, 124]], 7); groove([[x + 148, 172], [x + 198, 156], [x + 246, 132]], 7); groove([[x + 130, 78], [x + 172, 92]], 5); groove([[x + 2, 178], [x + 44, 164]], 5); }
  else if (kind === "rib") { for (const y of [104, 128, 152]) { const q = []; for (let x = 0; x <= 512; x += 16) q.push([x, y + ((x / 16) % 2 ? 3 : -3)]); groove(q, 5); } for (let x = 0; x < 512; x += 32) { groove([[x, 72], [x + 14, 92]], 4); groove([[x + 14, 164], [x, 184]], 4); } }
  else for (let x = 0; x < 512; x += 64) { groove([[x, 66], [x, 190]], 12); groove([[x + 32, 66], [x + 32, 108]], 10); groove([[x + 32, 148], [x + 32, 190]], 10); }
  A.font = "italic 900 25px Arial, sans-serif"; A.textBaseline = "middle"; B.font = A.font; B.textBaseline = "middle"; const lt = side && new THREE.Color(side).getHSL({}).l > 0.45 ? "rgba(40,36,40,.75)" : "rgba(235,235,238,.8)";
  for (const [y, f] of [[33, -1], [223, 1]]) { for (const g of [A, B]) { g.save(); g.translate(150, y); g.scale(f, f); g.fillStyle = g === A ? lt : "#eee"; g.fillText("YOU KNOW", f > 0 ? 0 : -130, 0); g.restore(); } for (const g of [A, B]) { g.fillStyle = g === A ? "rgba(0,0,0,.35)" : "#666"; g.fillRect(0, y - 24, 512, 2.5); g.fillRect(0, y + 21, 512, 2.5); } }
  const T = [a, b].map((c, i) => { const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.repeat.x = 4; t.anisotropy = 4; if (!i) t.colorSpace = THREE.SRGBColorSpace; t.userData.keep = true; return t; }); tyreT.set(key, T); return T;
}
const tyreM = new Map();
export function tyreMat(kind, side, crown, env) { const key = kind + side + crown; if (!tyreM.has(key)) { const [map, bumpMap] = tyreTex(kind, side, crown), m = new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 1.6, roughness: 0.86, metalness: 0, envMap: env }); m.userData.keep = true; m.userData.envK = 0.6; tyreM.set(key, m); } return tyreM.get(key); }
export function tyreGeo(r, w, rim, seg = 56, sq = 1) {   // sq: 1 = 丸い（スポーツ）、2 = 平たい（クルーザー・太いタイヤ）
  const h = r - rim, rc = rim + h * 0.4, P = []; for (let i = 0; i <= 6; i++) { const t = i / 6, a = t * PI / 2; P.push([lerp(-w * 0.36, -w / 2, Math.sin(a)), lerp(rim - 0.004, rc, t)]); }
  for (let i = 1; i < 14; i++) { const a = -PI / 2 + i / 14 * PI, s = Math.sin(a), c = Math.cos(a), e = 1 / (sq * 0.35 + 0.65); P.push([w / 2 * Math.sign(s) * Math.abs(s) ** e, rc + (r - rc) * Math.abs(c) ** e]); }
  for (let i = 6; i >= 0; i--) { const t = i / 6, a = t * PI / 2; P.push([lerp(w * 0.36, w / 2, Math.sin(a)), lerp(rim - 0.004, rc, t)]); }
  let L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const pos = [], uv = [], idx = [], W = seg + 1; P.forEach(([x, q], i) => { for (let j = 0; j <= seg; j++) { const a = j / seg * TAU; pos.push(x, Math.sin(a) * q, Math.cos(a) * q); uv.push(1 - j / seg, L[i] / L[L.length - 1]); } });
  for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * W + j; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  const g = geo(pos, idx); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); { const N = g.attributes.normal; for (let i = 0; i < P.length; i++) { const a = i * W, b = a + seg, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } } g.userData.keep = true; return lodify(g);
}

// ---------- ホイール（回る部分。原点が車軸） ----------
// o: r, w, rim, style (cast5 / cast10 / wire / dish / tri), col, lip, disc: {R, x, both}, spr: チェーンのギアの x
export function wheel(o) {
  const B = new Bag(), { r, w, col } = o, R = o.rim || r - 0.1, hw = w * 0.36 + 0.008, lip = o.lip ?? col, lm = o.lipM || M.ALU, cm = o.colM || M.PLAIN, hubW = o.hubW || 0.075;
  B.add(latX([[[-hw, R + 0.016], [-hw - 0.004, R + 0.004], [-hw + 0.002, R - 0.012]].reverse(), [[hw, R + 0.016], [hw + 0.004, R + 0.004], [hw - 0.002, R - 0.012]]], 56), lip, lm);
  B.add(latX([[[hw - 0.002, R - 0.012], [hw * 0.55, R - 0.03], [0, R - 0.036], [-hw * 0.55, R - 0.03], [-hw + 0.002, R - 0.012]]], 56), o.style === "wire" ? lip : col, o.style === "wire" ? lm : cm);
  B.add(latX([[[-hw, R + 0.016], [-hw * 0.7, R], [hw * 0.7, R], [hw, R + 0.016]]], 40), C.blk, M.PLA);
  if (o.style === "wire") {
    const n = o.n || 36; for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, a = i / n * TAU, b = a + (i % 4 < 2 ? 0.34 : -0.34), h = 0.045; B.add(new THREE.CylinderGeometry(0.0034, 0.0034, 1, 5, 1, true).scale(1, dist([s * hubW * 0.8, Math.sin(b) * h, Math.cos(b) * h], [s * 0.006, Math.sin(a) * (R - 0.03), Math.cos(a) * (R - 0.03)]), 1).applyQuaternion(_q.setFromUnitVectors(UP, V(s * 0.006 - s * hubW * 0.8, Math.sin(a) * (R - 0.03) - Math.sin(b) * h, Math.cos(a) * (R - 0.03) - Math.cos(b) * h).normalize())).translate((s * 0.006 + s * hubW * 0.8) / 2, (Math.sin(a) * (R - 0.03) + Math.sin(b) * h) / 2, (Math.cos(a) * (R - 0.03) + Math.cos(b) * h) / 2), C.chr, M.CHR); }
    B.add(latX([[[-hubW, 0.03], [-hubW, 0.056]], [[-hubW, 0.056], [-hubW * 0.7, 0.056], [-hubW * 0.6, 0.034], [hubW * 0.6, 0.034], [hubW * 0.7, 0.056], [hubW, 0.056]], [[hubW, 0.056], [hubW, 0.02]]], 24), C.alu, M.ALU);
  } else if (o.style === "dish") {   // 一枚の皿のようなホイール
    const d = o.dish ?? 0.02; for (const s of [-1, 1]) { const P = [[hw - 0.004, R - 0.012], [hw - 0.004 + d * 0.5, R * 0.8], [hw - 0.004 + d, R * 0.52], [hw - 0.004 + d * 0.7, R * 0.24], [hw + d * 0.7, 0.045]]; B.add(latX([s > 0 ? P : P.map(([x, q]) => [-x, q]).reverse()], 48), o.dishCol || col, cm); }
    if (o.deco) o.deco(B, R, hw + d);
  } else {
    const n = o.style === "cast10" ? 10 : o.style === "tri" ? 3 : 5, k = o.style === "cast10" ? 0.6 : o.style === "tri" ? 1.7 : 1;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + 0.2, P = (q, da = 0) => [0, Math.sin(a + da) * q, Math.cos(a + da) * q];
      if (o.style === "cast5") { B.add(sweep([[...P(0.035), 0.026, 0.026, 0.026], [...P(R * 0.45), 0.02, 0.019, 0.019], [...P(R * 0.62), 0.018, 0.02, 0.02]], { e: 3.4, seg: 10, n: 3 }), col, cm); for (const d of [-1, 1]) B.add(sweep([[...P(R * 0.52), 0.018, 0.012, 0.012], [...P(R * 0.75, d * 0.13), 0.016, 0.011, 0.011], [...P(R - 0.022, d * 0.25), 0.02, 0.014, 0.014]], { e: 3.4, seg: 8, n: 3 }), col, cm); }
      else B.add(sweep([[...P(0.035), 0.026, 0.024 * k, 0.024 * k], [...P(R * 0.5), 0.017, 0.015 * k, 0.015 * k], [...P(R - 0.024), 0.022, 0.02 * k, 0.02 * k]], { e: 3.4, seg: 10, n: 3 }), col, cm);
    }
    B.add(latX([[[-hubW, 0.026], [-hubW, 0.044]], [[-hubW, 0.044], [-hubW * 0.6, 0.056], [hubW * 0.6, 0.056], [hubW, 0.044]], [[hubW, 0.044], [hubW, 0.02]]], 24), col, cm);
  }
  B.add(disc(0, 0, 0, 0.014, hubW * 2 + 0.03, 12), C.steel, M.ALU);
  if (o.disc) for (const s of o.disc.both ? [-1, 1] : [Math.sign(o.disc.x) || 1]) rotor(B, o.disc.R, s * Math.abs(o.disc.x), o.disc.car || C.blk);
  if (o.spr) { const x = o.spr, T = 40, q = 0.125; B.add(latX([[[-0.004, q], [0.004, q]], [[0.004, q], [0.004, 0.085]], [[-0.004, 0.085], [-0.004, q]], [[0.004, 0.085], [-0.004, 0.085]]], 40, x), o.sprCol || C.gold, M.ALU); for (let i = 0; i < T; i++) { const a = i / T * TAU; B.add(new THREE.BoxGeometry(0.007, 0.014, 0.011).translate(x, q + 0.004, 0).rotateX(-a), o.sprCol || C.gold, M.ALU); } for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; B.add(sweep([[x, Math.sin(a) * 0.03, Math.cos(a) * 0.03, 0.004, 0.018, 0.018], [x, Math.sin(a) * 0.09, Math.cos(a) * 0.09, 0.004, 0.012, 0.012]], { e: 4, seg: 8, n: 1 }), o.sprCol || C.gold, M.ALU); } B.add(disc(x * 0.7, 0, 0, 0.036, Math.abs(x) * 0.7, 16), C.cast, M.CAST); }
  return B;
}
function rotor(B, R, x, car) {   // 穴あきのブレーキ円板と、色つきの台座
  const t = 0.004, r0 = R * 0.7; B.add(latX([[[-t, R], [t, R]], [[t, R], [t, r0]], [[t, r0], [-t, r0]], [[-t, r0], [-t, R]]], 44, x), 0x9da1a8, [1, 0.24, 0, 0]);
  for (let k = 0; k < 2; k++) for (let i = 0; i < 18; i++) { const a = (i + k * 0.5) / 18 * TAU, q = R * (0.8 + k * 0.1); for (const s of [-1, 1]) B.add(dot(x + s * (t + 0.0012), Math.sin(a) * q, Math.cos(a) * q, 0.0065, s, 6), C.blk, M.PLA); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; B.add(sweep([[x, Math.sin(a) * 0.04, Math.cos(a) * 0.04, 0.005, 0.016, 0.016], [x, Math.sin(a + 0.12) * (r0 + 0.004), Math.cos(a + 0.12) * (r0 + 0.004), 0.005, 0.01, 0.01]], { e: 4, seg: 8, n: 1 }), car, M.BLK); B.add(disc(x, Math.sin(a + 0.12) * (r0 + 0.003), Math.cos(a + 0.12) * (r0 + 0.003), 0.009, 0.013, 8), C.steel, M.ALU); }
  B.add(disc(x * 0.93, 0, 0, 0.05, Math.abs(x) * 0.16 + 0.008, 20), car, M.BLK);
}
// ブレーキのキャリパー（円板の中心 cy, cz、角度 a = 前 0・上 90°）
export function caliper(B, x, cy, cz, R, a, col, k = 1) {
  const s = Math.sign(x) || 1, y = cy + Math.sin(a) * R * 0.86, z = cz + Math.cos(a) * R * 0.86, T = g => g.scale(k, k, k).rotateX(-a).translate(x, y, z);
  B.add(T(box(0.034, 0.15, 0.052, 0.012, s * 0.03, 0, 0)), col, M.PLAIN); B.add(T(box(0.022, 0.15, 0.052, 0.008, -s * 0.026, 0, 0)), col, M.PLAIN); B.add(T(box(0.07, 0.035, 0.024, 0.006, 0, 0, 0.03)), col, M.PLAIN);
  for (const q of [-0.036, 0.036]) { B.add(T(disc(s * 0.049, q, 0, 0.021, 0.008, 16)), C.steel, M.ALU); B.add(T(hex(s * 0.054, q, 0, 0.009, 0.008)), C.blk, M.BLK); }
}
// ---------- 前まわり ----------
// G: { rF, zF, H: [y, z] } → フォークの向き。kind: usd（倒立）/ std（正立）
export function fork(ST, FR, G, o = {}) {
  const A = [G.rF, G.zF], L = Math.hypot(G.H[0] - A[0], G.H[1] - A[1]), fd = [(G.H[0] - A[0]) / L, (G.H[1] - A[1]) / L], P = (s, x, f = 0) => [x, A[0] + fd[0] * s - fd[1] * f, A[1] + fd[1] * s + fd[0] * f], fx = o.x || 0.105, off = o.off ?? 0.03, ph = Math.atan2(fd[1], fd[0]);
  for (const s of [-1, 1]) {
    const x = s * fx;
    if (o.kind === "std") { FR.add(bar(P(0.02, x, -off), P(L * 0.42, x, -off), 0.034, 0.031, 16), o.low || C.alu, o.lowM || M.ALU); FR.add(bar(P(L * 0.42, x, -off), P(L * 0.45, x, -off), 0.036, 0.036, 16), C.blk, M.RUB); ST.add(bar(P(L * 0.3, x, -off), P(L + 0.02, x, -off), 0.024, 0.024, 14), o.up || C.chr, M.CHR); if (o.boot) for (let i = 0; i < 7; i++) ST.add(bar(P(L * (0.46 + i * 0.028), x, -off), P(L * (0.476 + i * 0.028), x, -off), 0.04, 0.03, 14), C.rub, M.RUB); }
    else { FR.add(bar(P(0.04, x, -off), P(L * 0.52, x, -off), 0.025, 0.025, 16), o.low || C.chr, M.CHR); ST.add(bar(P(L * 0.4, x, -off), P(L + 0.02, x, -off), 0.036, 0.034, 18), o.up || C.gold, o.upM || M.ALU); ST.add(bar(P(L * 0.385, x, -off), P(L * 0.42, x, -off), 0.039, 0.039, 18), C.blk, M.BLK); }
    ST.add(bar(P(L + 0.02, x, -off), P(L + 0.036, x, -off), 0.026, 0.02, 12), o.capC || C.blk, M.ALU);
    FR.add(sweep([[...P(0.1, x, -off), 0.028, 0.034, 0.03], [...P(0.03, x, -off * 0.5), 0.026, 0.04, 0.03], [...P(-0.03, x, 0), 0.022, 0.03, 0.03]], { e: 3, seg: 12, n: 3 }), o.foot || C.cast, M.CAST); FR.add(disc(s * (fx + 0.022), A[0], A[1], 0.024, 0.02, 6), C.steel, M.ALU);
  }
  FR.add(disc(0, A[0], A[1], 0.013, fx * 2 + 0.04, 12), C.steel, M.ALU);
  for (const [k, w] of [[L - 0.03, 0.024], [L - 0.2, 0.032]]) { const c = P(k, 0, -off * 0.5); ST.add(box(fx * 2 + 0.09, w, 0.085, 0.01, 0, 0, 0, ph).translate(...c), o.clamp || C.dark, M.BLK); } ST.add(bar(P(L - 0.22, 0, -0.005), P(L, 0, -0.005), 0.022, 0.022, 12), C.steel, M.ALU); ST.add(new THREE.CylinderGeometry(0.02, 0.02, 0.014, 6).rotateX(ph).translate(...P(L - 0.008, 0, -0.01)), C.steel, M.ALU);
  return { fd, L, P, ph };
}
// ハンドル: pts は +x がわの線（中心 → グリップの付け根）。最後の 2 点の向きにグリップがのびる
export function bars(ST, pts, o = {}) {
  const e = pts[pts.length - 1], p = pts[pts.length - 2], d = V(e[0] - p[0], e[1] - p[1], e[2] - p[2]).normalize(), at = t => [e[0] + d.x * t, e[1] + d.y * t, e[2] + d.z * t], gl = 0.125, bc = o.col || C.blk, bm = o.m || M.BLK;
  const J = (f, c, m) => ST.both(() => f, c, m);
  J(tube(pts, o.r || 0.013, 20, 8), bc, bm); J(bar(at(0), at(gl), 0.019, 0.019, 14), C.rub, M.RUB); for (let i = 0; i < 6; i++) J(bar(at(0.012 + i * 0.019), at(0.02 + i * 0.019), 0.0205, 0.0205, 12), C.rub, M.RUB);
  J(bar(at(gl), at(gl + 0.022), 0.02, 0.017, 12), o.end || C.alu, M.ALU); J(box(0.045, 0.036, 0.034, 0.007).translate(...at(-0.03)), C.pla, M.PLA); J(dot(0, 0, 0, 0.006, 1).rotateY(PI / 2).translate(at(-0.03)[0], at(-0.03)[1] + 0.004, at(-0.03)[2] - 0.0185), C.red, M.PLAIN);
  const q = at(-0.065); J(box(0.03, 0.03, 0.04, 0.006).translate(q[0], q[1], q[2] + 0.014), bc, bm); J(sweep([[q[0], q[1] - 0.004, q[2] + 0.034, 0.008, 0.005, 0.005], [q[0] + d.x * 0.05, q[1] + d.y * 0.05 - 0.01, q[2] + d.z * 0.05 + 0.062, 0.008, 0.004, 0.004], [q[0] + d.x * 0.2, q[1] + d.y * 0.2 - 0.016, q[2] + d.z * 0.2 + 0.052, 0.009, 0.004, 0.004]], { bin: [0, 0, 1], seg: 8, n: 5 }), o.lever || C.alu, M.ALU);
  if (o.pot !== 0) { ST.add(new THREE.CylinderGeometry(0.02, 0.018, 0.036, 12).translate(-q[0], q[1] + 0.034, q[2] + 0.02), 0xd9c79a, M.SAT); ST.add(new THREE.CylinderGeometry(0.0215, 0.0215, 0.01, 12).translate(-q[0], q[1] + 0.056, q[2] + 0.02), C.blk, M.PLA); }
  if (o.mir) { const [mx, my, mz, kind] = o.mir, b = at(-0.05); J(tube([b, [lerp(b[0], mx, 0.55), lerp(b[1], my, 0.62), lerp(b[2], mz, 0.45)], [mx, my, mz]], 0.0055, 10, 6), o.mirC || C.blk, o.mirM || M.BLK); mirrorHead(J, mx, my, mz, kind, o.mirC || C.blk, o.mirM || M.PLA); }
  return at(gl * 0.5);
}
export function mirrorHead(J, x, y, z, kind, c, m) {
  if (kind === "round") { J(new THREE.CylinderGeometry(0.05, 0.036, 0.018, 24).rotateX(PI / 2).translate(x, y + 0.03, z), c, m); J(new THREE.CircleGeometry(0.044, 24).rotateY(PI).translate(x, y + 0.03, z - 0.0102), C.chr, [1, 0.02, 0, 0]); }
  else { J(sweep([[x, y + 0.02, z + 0.03, 0.02, 0.012, 0.012], [x, y + 0.02, z + 0.014, 0.05, 0.028, 0.026], [x, y + 0.02, z - 0.006, 0.058, 0.033, 0.03]], { fix: 1, e: 2.8, n: 3 }), c, m); J(sweep([[x, y + 0.02, z - 0.0055, 0.052, 0.028, 0.025], [x, y + 0.02, z - 0.0075, 0.052, 0.028, 0.025]], { fix: 1, e: 2.8, n: 1 }), C.chr, [1, 0.02, 0, 0]); }
}
// ---------- うしろまわり ----------
export function swingarm(RA, G, o = {}) {   // 軸 (0.47, -0.12) から後輪の軸まで
  const [py, pz] = G.piv, y = G.rR, z = G.zR, h = o.h || 0.036, c = o.col || C.alu, m = o.m || M.ALU, x1 = o.x || 0.115;
  RA.both(() => sweep([[0.085, py, pz, 0.024, h * 1.25, h * 1.25], [x1 - 0.012, lerp(py, y, 0.35) + (o.arch || 0), lerp(pz, z, 0.35), 0.02, h * 1.35, h * 1.1], [x1, lerp(py, y, 0.8) + (o.arch || 0) * 0.5, lerp(pz, z, 0.8), 0.017, h, h], [x1, y, z - 0.055, 0.016, h * 0.8, h * 0.8]], { e: 4, seg: 14, n: 5 }), c, m);
  RA.add(sweep([[-0.1, lerp(py, y, 0.3), lerp(pz, z, 0.28), 0.045, h, h], [0.1, lerp(py, y, 0.3), lerp(pz, z, 0.28), 0.045, h, h]], { bin: [0, 0, 1], e: 4, seg: 12, n: 1 }), c, m);
  RA.both(() => box(0.012, 0.05, 0.09, 0.004, x1 + 0.02, y, z), C.dark, M.BLK); RA.both(() => hex(x1 + 0.034, y, z, 0.026, 0.018), C.steel, M.ALU); RA.both(() => bar([x1 + 0.006, y, z - 0.06], [x1 + 0.006, y, z - 0.085], 0.006, 0.006, 6), C.steel, M.ALU);
  RA.add(disc(0, y, z, 0.014, x1 * 2 + 0.05, 12), C.steel, M.ALU); RA.add(disc(0, py, pz, 0.034, 0.2, 18), c, m);
}
export function shock(SK, a, b, c = C.red, r = 0.036, body = C.alu) {   // ばねつきのショック（a が下、b が上）
  const A = V(...a), B = V(...b), d = B.clone().sub(A), len = d.length(); d.normalize(); const q = new THREE.Quaternion().setFromUnitVectors(UP, d), P = t => A.clone().addScaledVector(d, len * t).toArray(), n = 6.5, pts = [];
  SK.add(bar(P(0.05), P(0.98), r * 0.32, r * 0.32, 10), C.chr, M.CHR); SK.add(bar(P(0.45), P(0.97), r * 0.62, r * 0.62, 14), body, M.ALU); for (const t of [0.12, 0.84]) SK.add(bar(P(t - 0.012), P(t + 0.02), r * 1.15, r * 1.15, 18), body, M.ALU); for (const t of [0.03, 0.99]) SK.add(disc(...P(t), r * 0.5, 0.04, 12), body, M.ALU);
  for (let i = 0; i <= 78; i++) { const t = i / 78, an = t * TAU * n; pts.push(V(Math.cos(an) * r, len * (0.14 + t * 0.69), Math.sin(an) * r).applyQuaternion(q).add(A)); } SK.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, r * 0.2, 5), c, M.PLAIN);
}
export function chain(RA, x, A, rA, B, rB, col = 0xe0b050) {   // こまをならべたチェーン（前のギア A・後ろのギア B、[y, z]）
  const pts = [], st = 0.026, seg = (p, q) => { const n = Math.max(2, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / st)); for (let i = 0; i < n; i++) pts.push([lerp(p[0], q[0], i / n), lerp(p[1], q[1], i / n)]); }, arc = (c, r, a0, a1) => { const n = Math.max(3, Math.round(r * Math.abs(a1 - a0) / st)); for (let i = 0; i < n; i++) { const a = lerp(a0, a1, i / n); pts.push([c[0] + Math.sin(a) * r, c[1] + Math.cos(a) * r]); } };
  seg([A[0] + rA, A[1]], [B[0] + rB, B[1]]); arc(B, rB, PI / 2, PI * 1.5); seg([B[0] - rB, B[1]], [A[0] - rA, A[1]]); arc(A, rA, -PI / 2, PI / 2);
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; RA.add(new THREE.BoxGeometry(i % 2 ? 0.02 : 0.013, 0.013, 0.024).rotateX(Math.atan2(-(q[0] - p[0]), q[1] - p[1])).translate(x, p[0], p[1]), i % 2 ? col : C.steel, M.ALU); });
}
// ---------- エンジン ----------
const cover = (B, s, x, y, z, r, col, m, o = {}) => { const P = [[0, r], [0.016, r], [0.024, r * 0.9], [0.03, r * 0.62], [0.032, 0.001]], q = s > 0 ? P : P.map(([a, b]) => [-a, b]).reverse(); B.add(latX([q], 28, x, y, z), col, m); boltRing(B, x + s * 0.017, y, z, r * 0.985, o.n || 7, 0.0085); if (o.cap) { B.add(disc(x + s * 0.034, y, z, r * 0.36, 0.008, 20), o.cap, M.PLAIN); B.add(hex(x + s * 0.039, y, z, r * 0.14, 0.006), C.steel, M.ALU); } };
export const heat = (col, x, y, z) => { const t = clamp((y - 0.42) / 0.22, 0, 1); col.set(0xb9a98e).lerp(new THREE.Color(0x5a5f94), t * 0.75).lerp(new THREE.Color(0xc39a5a), clamp(1 - Math.abs(t - 0.35) * 4, 0, 1) * 0.5); };
export function engI4(B, o = {}) {   // 水冷 4 気筒
  const c = o.col || 0x3a3c42, m = M.CAST; B.add(sweep([[0, 0.41, -0.24, 0.11, 0.09, 0.09], [0, 0.41, -0.16, 0.145, 0.12, 0.1], [0, 0.4, 0.08, 0.15, 0.1, 0.1], [0, 0.4, 0.24, 0.13, 0.07, 0.07]], { fix: 1, e: 4.5, seg: 24, n: 4 }), c, m);
  B.add(sweep([[0, 0.46, 0.1, 0.165, 0.1, 0.1], [0, 0.6, 0.155, 0.165, 0.1, 0.1], [0, 0.61, 0.16, 0.172, 0.108, 0.108], [0, 0.72, 0.2, 0.172, 0.108, 0.108]], { e: 5, seg: 24, n: 2, lin: 1 }), c, m); for (let i = 0; i < 5; i++) B.add(box(0.35, 0.007, 0.225, 0.002, 0, 0.5 + i * 0.024, 0.115 + i * 0.0095, 0.38), C.dark, M.BLK);
  B.add(sweep([[0, 0.72, 0.2, 0.165, 0.1, 0.1], [0, 0.775, 0.222, 0.15, 0.085, 0.085]], { e: 5, seg: 24, n: 2 }), o.head || C.blk, M.BLK); B.add(box(0.13, 0.12, 0.2, 0.02, 0, 0.28, 0.02), C.dark, M.CAST);
  cover(B, -1, -0.15, 0.42, -0.06, 0.105, o.cov || C.dark, M.BLK, { cap: o.acc, n: 9 }); cover(B, 1, 0.15, 0.41, 0.1, 0.085, o.cov || C.dark, M.BLK, { cap: o.acc }); cover(B, 1, 0.14, 0.42, -0.14, 0.06, C.cast, M.CAST, { n: 5 });
  B.add(new THREE.CylinderGeometry(0.036, 0.036, 0.07, 16).rotateX(PI / 2).translate(0.03, 0.4, 0.3), C.blk, M.PLA);
  for (const x of [-0.12, -0.04, 0.04, 0.12]) B.add(tube([[x, 0.665, 0.285], [x * 1.02, 0.61, 0.375], [x * 0.95, 0.42, 0.39], [x * 0.7, 0.25, 0.3], [x * 0.5, 0.2, 0.1], [0, 0.21, -0.08]], 0.021, 26, 10), heat, [1, 0.24, 0, 0]);
}
export function radiator(B, o = {}) {
  const y = o.y || 0.66, z = o.z || 0.42, w = o.w || 0.15, h = o.h || 0.13, T = g => g.rotateX(-0.32).translate(0, y, z); B.add(T(new THREE.BoxGeometry(w * 2, h * 2, 0.022)), 0x101114, M.BLK); for (let i = 0; i < 13; i++) B.add(T(new THREE.BoxGeometry(w * 2 - 0.02, 0.0035, 0.027).translate(0, -h + 0.018 + i * (h * 2 - 0.036) / 12, 0)), 0x70747c, M.ALU);
  B.both(() => T(box(0.03, h * 2 + 0.02, 0.045, 0.008, w + 0.006, 0, 0)), C.dark, M.BLK); B.add(tube([[w, y + h * 0.7, z - 0.05], [w + 0.03, y + 0.05, z - 0.13], [0.13, 0.72, z - 0.22]], 0.016, 14, 8), C.rub, M.RUB);
}
// 空冷のシリンダー（ひだつき）。b: 根もと、d: 向き [y, z]、n: ひだの数
function cylinderF(B, b, d, L, w, dep, o = {}) {
  const ph = Math.atan2(d[1], d[0]), T = (g, s) => g.rotateX(ph).translate(b[0], b[1] + d[0] * s, b[2] + d[1] * s), n = o.n || 9, pm = o.finM || M.CAST; B.add(T(new THREE.CylinderGeometry(w * 0.72, w * 0.72, L, 20), L / 2), C.dark, M.BLK);
  for (let i = 0; i < n; i++) { const t = i / (n - 1), k = i > n * 0.62 ? 1.12 : 1; B.add(T(box(w * 2 * k, L / n * 0.34, dep * 2 * k, 0.003), L * (0.08 + t * 0.84)), o.fin || C.cast, pm); }
  B.add(T(box(w * 1.7, L * 0.2, dep * 1.75, 0.02), L * 1.08), o.head || C.chr, o.headM || M.CHR); for (const x of [-1, 1]) for (const z of [-1, 1]) B.add(T(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 6).translate(x * w * 0.62, 0, z * dep * 0.62), L * 1.19), C.steel, M.ALU);
}
export function engV(B, o = {}) {   // 空冷 V ツイン。クロームのカバー、丸いエアクリーナー
  const x = 0, cy = 0.42, cz = o.z || 0.04, an = o.ang || 0.42, L = o.L || 0.25, cc = o.cov || C.chr, cm = o.covM || M.CHR; B.add(sweep([[0, 0.4, cz - 0.2, 0.09, 0.08, 0.08], [0, 0.41, cz - 0.12, 0.12, 0.11, 0.11], [0, 0.42, cz + 0.02, 0.125, 0.12, 0.12], [0, 0.41, cz + 0.14, 0.1, 0.09, 0.09]], { fix: 1, e: 3, seg: 24, n: 4 }), o.col || C.cast, M.CAST);
  for (const s of [-1, 1]) cylinderF(B, [x, cy + 0.09, cz + s * 0.045], [Math.cos(an), s * Math.sin(an)], L, 0.078, 0.078, o);
  cover(B, -1, -0.12, 0.42, cz + 0.02, 0.092, cc, cm, { cap: o.acc, n: 8 }); B.add(sweep([[0.13, 0.41, cz + 0.17, 0.03, 0.09, 0.09], [0.15, 0.415, cz + 0.1, 0.03, 0.105, 0.105], [0.15, 0.42, cz - 0.12, 0.03, 0.085, 0.085], [0.14, 0.425, cz - 0.2, 0.03, 0.06, 0.06]], { fix: 1, e: 2.4, seg: 20, n: 4 }), cc, cm); boltRing(B, 0.182, 0.41, cz + 0.09, 0.075, 6); boltRing(B, 0.178, 0.42, cz - 0.13, 0.055, 5);
  for (const s of [-1, 1]) for (const k of [0, 0.03]) B.add(bar([-0.085, 0.47, cz + s * (0.03 + k)], [-0.085, 0.47 + Math.cos(an) * L * 1.02, cz + s * (0.03 + k + Math.sin(an) * L * 0.9)], 0.0075, 0.0075, 8), C.chr, M.CHR);
  if (o.air !== 0) { B.add(latX([[[0, 0.075], [-0.045, 0.075]].reverse(), [[-0.045, 0.075], [-0.056, 0.06], [-0.06, 0.001]].reverse()], 28, -0.1, 0.63, cz), cc, cm); B.add(disc(-0.162, 0.63, cz, 0.036, 0.004, 24), o.acc || C.blk, M.PLAIN); } B.add(tube([[-0.04, 0.63, cz - 0.02], [0, 0.64, cz], [0.04, 0.63, cz + 0.02]], 0.026, 8, 8), C.alu, M.ALU);
}
export function engS(B, o = {}) {   // 空冷の単気筒 / 並列 2 気筒（w で幅）
  const w = o.w || 0.085, c = o.col || C.cast; B.add(sweep([[0, 0.41, -0.24, 0.08, 0.08, 0.08], [0, 0.42, -0.14, 0.115, 0.12, 0.11], [0, 0.4, 0.06, 0.12, 0.11, 0.11], [0, 0.39, 0.19, 0.09, 0.08, 0.08]], { fix: 1, e: 3.4, seg: 24, n: 4 }), c, M.CAST); cylinderF(B, [0, 0.5, 0.05], [Math.cos(o.tilt ?? 0.16), Math.sin(o.tilt ?? 0.16)], 0.24, w, 0.09, o);
  cover(B, -1, -0.115, 0.41, -0.05, 0.098, o.cov || C.alu, o.covM || M.ALU, { cap: o.acc, n: 9 }); cover(B, 1, 0.115, 0.4, 0.06, 0.08, o.cov || C.alu, o.covM || M.ALU, { cap: o.acc }); cover(B, 1, 0.105, 0.42, -0.15, 0.055, C.dark, M.BLK, { n: 4 });
}
// マフラー: 筒（a 前 → b 後ろ）、出口
export function muffler(B, a, b, r, o = {}) {
  const e = o.e || 2, k = o.k || 1, L = (t, q = 1) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), r * k * q, r * q, r * q]; B.add(sweep([L(0, 0.55), L(0.08, 0.92), L(0.14, 1), L(0.55, 1), L(0.9, 1), L(0.95, 0.96), L(1, 0.8)], { e, seg: 22, n: 3, lin: o.lin }), o.col || C.steel, o.m || [1, 0.22, 0, 0]);
  for (const t of [0.13, 0.9]) B.add(sweep([L(t - 0.012, 1.035), L(t + 0.012, 1.035)], { e, seg: 22, n: 1 }), o.band || C.dark, M.BLK); const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize().multiplyScalar(0.03); B.add(bar(L(0.985).slice(0, 3), [b[0] + d.x, b[1] + d.y, b[2] + d.z], r * 0.56, r * 0.56, 18), C.steel, [1, 0.2, 0, 0]); B.add(bar([b[0] + d.x * 0.9, b[1] + d.y * 0.9, b[2] + d.z * 0.9], [b[0] + d.x * 1.04, b[1] + d.y * 1.04, b[2] + d.z * 1.04], r * 0.46, r * 0.46, 16), 0x050506, M.PLA);
}
// ステップ（足置き）と台座
export function pegs(B, x, y, z, o = {}) {
  B.both(() => plate([[z + 0.03, y + 0.02], [z - 0.02, y - 0.03], [z - 0.06, y + 0.01], [z - 0.09, y + 0.14], [z - 0.05, y + 0.17], [z - 0.01, y + 0.06]], x - 0.045, 0.012, { holes: [[z - 0.045, y + 0.07, 0.014], [z - 0.062, y + 0.115, 0.01]] }), o.col || C.dark, M.BLK); B.both(() => bar([x - 0.04, y, z], [x + 0.055, y, z], 0.013, 0.011, 8), C.alu, M.ALU); for (let i = 0; i < 4; i++) B.both(() => bar([x - 0.02 + i * 0.018, y, z], [x - 0.012 + i * 0.018, y, z], 0.016, 0.016, 8), C.rub, M.RUB);
  B.both(() => tube([[x - 0.02, y + 0.01, z + 0.02], [x - 0.015, y - 0.005, z + 0.09], [x + 0.015, y + 0.004, z + 0.13]], 0.006, 10, 6), C.alu, M.ALU);
}

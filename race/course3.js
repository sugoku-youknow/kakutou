// v=14 の新しい5ステージの並べ方（画面なしで動く）。しかけの動きは gim3.js、見た目は parts4.js・scene5.js
// 決まり: 上の道（速い・むずかしい）と下の道（おそい・安全）があるステージは、旗を道が合流する所だけに置き、落ちたかどうかは C.sunk で決める
import { rng, fwd, rgt, posOf } from "./sim.js";
import { box } from "./course.js";
import { kit } from "./course2.js";
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
// ---------- 道具（kit に足す） ----------
export function kit3(kind, name, seed, o = {}) {
  const T = kit(kind, name, seed, { alleys: [], arcs: [], rails: [], cars: [], buses: [], pools: [], sluice: [], waves: [], whirls: [], vines: [], traps: [], rhinos: [], monks: [], toasts: [], pops: [], sodas: [], bubs: [], owls: [], hides: [], leaves: [], bells: [], glides: [], lifts: [], ...o }), { C, c } = T;
  return Object.assign(T, {
    // 今の所から 前へ v・右へ u・上へ y
    pt(v, u, y = 0) { const f = fwd(c.a), r = rgt(c.a); return [c.x + f[0] * v + r[0] * u, c.y + y, c.z + f[1] * v + r[1] * u]; },
    // かべキックのすき間: 今の所のつきあたりのビルへ、us の場所に。h = 登る高さ。このあと T.step(h) してビルの屋上を置く
    alleys(us, h, { G = 1.7, L = 3.6, w, over = 1.7 } = {}) { const F = T.road(L, 0, w), y0 = c.y, L0 = us.map(u => [u - G, u + G]).sort((a, b) => a[0] - b[0]), e = [-w / 2, ...L0.flat(), w / 2]; for (let i = 0; i < e.length; i += 2) if (e[i + 1] - e[i] > 0.1) C.blocks.push({ ...box(F, 0, (e[i] + e[i + 1]) / 2, L, e[i + 1] - e[i], h + over), look: "bld" }); for (const u of us) { const p = posOf(F, 0, u); C.alleys.push({ x: p[0], z: p[2], a: c.a, y0, y1: y0 + h, G, L }); } return F; },
    // レール: 曲がりながら len 進み、dy 下がる。us = 横の場所、ob = [何本目, 道のりの割合, 高さ 0/1]。path にも足す
    rails(us, len, dy, deg, ob = [], { v0 = 2.4, h = 0.36, last = 1, gap = [], bow = 0, own = 1, tail = 1.2 } = {}) { const n = Math.round(len / 2), s = { ...c }, W = [], d = deg / n * Math.PI / 180; for (let i = 0; i <= n; i++) { W.push([c.x, c.y, c.z, c.a]); c.a += d / 2; const f = fwd(c.a); c.x += f[0] * len / n; c.z += f[1] * len / n; const e = (i + 1) / n; c.y = s.y + dy * sm(e * 0.92 + 0.04) + Math.sin(e * Math.PI) * bow; c.a += d / 2; } Object.assign(c, { x: W[n][0], z: W[n][2], y: s.y + dy, a: W[n][3] });
      us.forEach((u, j) => { const P = W.map(([x, y, z, a], i) => { const r = rgt(a); return [x + r[0] * u, y + h, z + r[1] * u]; }), f0 = fwd(W[0][3]), f1 = fwd(W[n][3]), A = P[0], B = P[n]; P.unshift([A[0] - f0[0] * v0, s.y + h, A[2] - f0[1] * v0]); P[1][1] = s.y + h; P[n + 1][1] = c.y + h; P.push([B[0] + f1[0] * tail, c.y + h, B[2] + f1[1] * tail]); const cut = gap.filter(g => g[0] === j).map(g => g[1]).sort((a, b) => a - b), L = len, mk = (a, b, end) => { const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(...[0, 1, 2].map(k => P[i][k] - P[i - 1][k]))); const Q = P.filter((_, i) => cum[i] >= a && cum[i] <= b); C.rails.push({ P: Q, ob: ob.filter(o => o[0] === j && o[1] * L > a + 1 && o[1] * L < b - 1).map(o => ({ d: o[1] * L - cum[P.indexOf(Q[0])], h: o[2] })), last: end }); }; let a = 0; for (const g of cut) { mk(a, g * L - 2.6, 0); a = g * L + 2.6; } mk(a, 1e9, last); });
      if (own) for (const [x, y, z] of W) C.path.push([x, y + 0.02, z]); return W; },
    // 日がさ: 今の所から 前へ v・右へ u・上へ y
    para(v, u, y, R = 1.5) { const p = T.pt(v, u, y), q = { x: p[0], y: p[1], z: p[2], R, dw: 0, a: c.a, own: 1, nolg: 1, para: T.sig() }; C.discs.push(q); return q; },
    // 横切る車: 道 q の、道の先 v を、dir の向きへ
    car(q, v, dir, sp, { ph = T.rnd(), L = 44, k = 0 } = {}) { const p = posOf(q, v, -dir * L / 2), r = rgt(q.a); C.cars.push({ a: [p[0], p[2]], d: [r[0] * dir, r[1] * dir], y: p[1], L, sp, ph, k }); },
    // 荷台に乗れるトラック: 道 W（rails が返した点）にそって走る。u = 横の場所、y = 道の高さ
    truck(W, u, y, sp, ph) { const q = { x: 0, y: y + 1.1, z: 0, a: 0, len: 5.4, w: 2.5, dy: 0, th: 1.1, kind: "blk", own: 1, nolg: 1, ride: 1, off: true }; C.pieces.push(q); C.buses.push({ P: W.map(([x, , z]) => [x, y, z]), u, y, sp, ph, q }); return q; },
    // そり立つ壁: 助走の道 len と、高さ H の壁。このあと屋上を置く
    ramp(len, w, H, { R = 5 } = {}) { const q = T.road(len, 0, w, { lane: 1 }), A = { x: c.x, y: c.y, z: c.z, a: c.a, w, H, R }; C.arcs.push(A); let s = 0; const T1 = 1.36, S0 = R * T1, at = s => s < S0 ? [R * Math.sin(s / R), R * (1 - Math.cos(s / R))] : [R * Math.sin(T1) + (s - S0) * Math.cos(T1), R * (1 - Math.cos(T1)) + (s - S0) * Math.sin(T1)]; while (at(s)[1] < H) s += 0.05; C.path.push([c.x, c.y, c.z]); T.go(at(s)[0]); T.step(H); return { q, D: at(s)[0], A }; },
  });
}

// ========== 屋上パルクール ==========
// 車の道 → かべキックでビルの上へ → 日がさの市場をはねてわたる → 3本のレール → そり立つ壁 → 屋上のとび石 → 高いビルをかべキック → 塔をぐるっと回る4本のレール
// 落ちても、下の通りを走って、はしごで上の道にもどれる（トラックの荷台に乗ると速い）
function roof(seed) {
  const T = kit3("roof", "屋上パルクール", seed), { C, c, rnd } = T, S = { side: 1 };
  T.first(13); { const q = T.road(27, 0, 15); [[4.4, 1, 9], [8.2, -1, 11], [15.6, 1, 11.5], [19.4, -1, 9.5]].forEach(([v, d, sp], i) => { const p = rnd(); for (const e of [0, 0.36, 0.68]) T.car(q, v, d, sp, { ph: p + e + (i % 2) * 0.05, k: Math.floor(rnd() * 5) }); }); for (const [v, u] of [[6.3, -3], [12, 0], [12, 4.5], [17.5, 3]]) T.coin(q, v, u); T.cp(q, 24.5); }
  // かべキック（9m）。わきの2段のはしごでも行ける
  { const h = 9; T.road(8, 0, 15); const s = { ...c }, F = T.alleys([-3.5, 3.5], h, { w: 15 }); for (const A of C.alleys) for (const y of [2.4, 5, 7.4]) T.top(A.x, y, A.z + 1.8); { const f = fwd(s.a), r = rgt(s.a), P0 = (v, u) => [s.x + f[0] * v + r[0] * u, s.z + f[1] * v + r[1] * u]; const [x, z] = P0(-8, 9.4); C.pieces.push({ x, y: 0, z, a: s.a, len: 12, dy: 0, w: 3.8, th: 1.2, kind: "flat" }); const [x1, z1] = P0(4, 9.4); C.pieces.push({ x: x1, y: 4.5, z: z1, a: s.a, len: 9, dy: 0, w: 3.8, th: 4.5, kind: "flat" }); C.lads.push({ x: x1 - f[0] * 0.05, y0: 0, z: z1 - f[1] * 0.05, a: s.a, w: 1.8, y1: 4.5 }); const [x2, z2] = P0(10.5, 7.5); C.lads.push({ x: x2 + r[0] * 0.05, y0: 4.5, z: z2 + r[1] * 0.05, a: s.a + Math.PI / 2, w: 1.8, y1: 9 }); } T.step(h); }
  const RA = T.road(15, 0, 15, { th: 9 }); T.cp(RA, 3.6); C.poles.push({ x: posOf(RA, 9, -4.6)[0], z: posOf(RA, 9, -4.6)[2], y: 9, r: 1.5, h: 3.4 }); C.deco4 = [{ k: "tank", p: posOf(RA, 9, -4.6) }]; T.wall(RA, 7.5, 3.4, 2.2, 2.6, 1.3, "ac"); T.wall(RA, 11.6, 0.4, 2, 2.4, 1.1, "ac"); T.coin(RA, 8.6, 0.6); T.coin(RA, 13.6, 4);
  // 日がさの市場
  { const s = { ...c }; T.branch(0, () => { c.y = 0; const q = T.road(26, 0, 17); C.mkt = q; for (const [v, u] of [[7, -6.6], [13, 6.6], [19, -6.6]]) T.wall(q, v, u, 3, 2.4, 1.2, "stall"); for (const u of [-5, 0, 5]) T.coin(q, 14, u); }); for (let i = 0; i < 3; i++) for (const u of i % 2 ? [-3.9, 0, 3.9] : [-4.6, -1.5, 1.6, 4.7]) T.para(4.9 + i * 6.3, u + (rnd() - 0.5) * 0.4, -1.1 + i * 0.45 + (rnd() - 0.5) * 0.3); const g = C.discs.slice(-11); for (const k of [1, 5, 9]) T.top(g[k].x, g[k].y + 2.4, g[k].z, k === 5 ? 5 : 1); C.path.push([c.x, c.y, c.z]); T.go(23.4, 0.6); C.path.push([c.x, c.y, c.z]); const f = fwd(s.a), r = rgt(s.a); for (const u of [-5, 5]) C.lads.push({ x: c.x + r[0] * u - f[0] * 0.05, y0: 0, z: c.z + r[1] * u - f[1] * 0.05, a: c.a, w: 2, y1: c.y }); }
  const RB = T.road(15, 0, 15, { th: 9.6 }); T.cp(RB, 2.6); T.wall(RB, 4.8, -4.6, 2, 2.4, 1.1, "ac"); T.turn(RB, 62);
  // レール 3本
  { T.road(7, 0, 12.4, { th: 9.6 }); const W = T.rails([-3.5, 0, 3.5], 84, -5.4, -84, [[0, 0.25, 0], [0, 0.55, 1], [1, 0.36, 1], [1, 0.76, 0], [2, 0.2, 1], [2, 0.47, 0], [2, 0.7, 1]], { bow: 1.4 }); street(T, W, 12.6, -6.5); const p = rnd(); T.truck(W, -3, 0, 9.6, p); T.truck(W, 3, 0, 9.6, p + 0.4); rcoin(C, [[0, 0.12], [0, 0.4], [1, 0.22], [1, 0.55, 5], [2, 0.34], [2, 0.6]], 0); lad2(T, [-4.4, 4.4], c.y); }
  const RD = T.road(14, 0, 14, { th: 4.2 }); T.cp(RD, 3.4); T.turn(RD, 48);
  // そり立つ壁（5.6m）
  { const s = { ...c }, k = T.ramp(15, 9, 5.6), f = fwd(s.a), r = rgt(s.a); { const L = 15 + k.D, x = s.x + r[0] * 6.9, z = s.z + r[1] * 6.9; C.pieces.push({ x, y: s.y, z, a: s.a, len: L, dy: 0, w: 3.6, th: 1.2, kind: "flat" }); C.lads.push({ x: x + f[0] * (L - 0.05), y0: s.y, z: z + f[1] * (L - 0.05), a: s.a, w: 1.7, y1: s.y + 5.6 }); } for (const u of [-2.6, 0, 2.6]) T.top(...(q => [q[0], q[1] + 4.4, q[2]])(posOf({ ...k.q, y: s.y }, 15 + k.D - 1.1, u)), u ? 1 : 5); }
  const RE = T.road(13, 0, 17, { th: 5.6 }); T.cp(RE, 2.6); T.wall(RE, 6, 5.4, 2.4, 2.2, 1.2, "ac"); T.turn(RE, -66);
  // 屋上のとび石: 高さも大きさもちがう屋根を、ジグザグに
  { const L = [[2.6, 5, 6, -1.6, 0.5], [2.8, 4.6, 5, 2, 0.8], [3.2, 5.6, 4.6, -2, -0.9], [2.6, 4.6, 5.6, 1.2, 0.9]]; L.forEach(([g, l, w, u, dy], i) => { T.go(g); T.step(dy); const q = T.road(l, 0, w, { u, th: 8 + i, kind: i % 2 ? "stone" : "flat" }); if (i < 3) T.coin(q, l / 2, i === 1 ? 1.4 : 0); C.path.push([c.x, c.y, c.z]); }); T.go(3); T.step(0.4); }
  // 高いビル（8m）のかべキック: せまい1本。わきは、はしご2つ
  { const h = 8, q0 = T.road(9, 0, 13, { th: 9 }); T.cp(q0, 2.4); const s = { ...c }, F = T.alleys([-3.4, 1.4], h, { w: 13, L: 3.4 }); for (const A of C.alleys.slice(2)) for (const y of [2.6, 5.4]) { const f = fwd(A.a); T.top(A.x + f[0] * 1.7, A.y0 + y, A.z + f[1] * 1.7); } { const f = fwd(s.a), r = rgt(s.a), P0 = (v, u) => [s.x + f[0] * v + r[0] * u, s.z + f[1] * v + r[1] * u], y = s.y; const [x, z] = P0(-7, 8.3); C.pieces.push({ x, y, z, a: s.a, len: 10.5, dy: 0, w: 3.6, th: 1.2, kind: "flat" }); const [x1, z1] = P0(3.5, 8.3); C.pieces.push({ x: x1, y: y + 4, z: z1, a: s.a, len: 9, dy: 0, w: 3.6, th: 4, kind: "flat" }); C.lads.push({ x: x1 - f[0] * 0.05, y0: y, z: z1 - f[1] * 0.05, a: s.a, w: 1.7, y1: y + 4 }); const [x2, z2] = P0(9.6, 6.5); C.lads.push({ x: x2 + r[0] * 0.05, y0: y + 4, z: z2 + r[1] * 0.05, a: s.a + Math.PI / 2, w: 1.7, y1: y + 8 }); } T.step(h); }
  const RT = T.road(14, 0, 13, { th: 17 }); T.cp(RT, 3); T.gem(RT, 7, -4.8);
  // さいご: 塔のまわりを下りる、4本の長いレール。とちゅうで切れている所は、となりへ
  { const W = T.rails([-5.1, -1.7, 1.7, 5.1], 132, -c.y + 1.2, 205, [[0, 0.2, 0], [0, 0.5, 1], [0, 0.72, 0], [1, 0.14, 1], [1, 0.44, 0], [1, 0.82, 1], [2, 0.3, 1], [2, 0.6, 0], [3, 0.24, 0], [3, 0.4, 1], [3, 0.76, 1]], { bow: 0.6, gap: [[0, 0.36], [1, 0.62], [2, 0.48], [2, 0.78], [3, 0.58]] }); street(T, W, 15, -8); const p = rnd(); for (const [u, e] of [[-4, 0], [4, 0.3], [0, 0.62]]) T.truck(W, u, 0, 10, p + e); rcoin(C, [[0, 0.3], [0, 0.62], [1, 0.3, 5], [1, 0.7], [2, 0.2], [2, 0.7], [3, 0.5], [3, 0.88, 5]], 3); }
  c.y = 0; const Z = T.road(18, 0, 15), out = T.end(Z, 7); for (const q of C.pieces) if (!q.own) { if (q.y < 0.5) { if (q !== Z && q !== C.pieces[0]) q.kind = "str"; } else q.bl = 1; } C.sunk = p => p.y < -5; C.lowY = 0; return out;
}
// レールの下の通り（曲がった道）。v0 = はじめの場所
function street(T, W, w, v0) { const { C } = T, n = W.length, J = []; for (let i = 0; i < n; i += 4) J.push(W[Math.min(i, n - 1)]); if ((n - 1) % 4) J.push(W[n - 1]); const n0 = C.pieces.length; for (let i = 1; i < J.length; i++) { const [x, , z] = J[i - 1], [x1, , z1] = J[i], a = Math.atan2(x1 - x, z1 - z), l = Math.hypot(x1 - x, z1 - z), e = i > 1 ? 0.9 : -v0, f = fwd(a); C.pieces.push({ x: x - f[0] * e, y: 0, z: z - f[1] * e, a, len: l + e + 0.9, dy: 0, w, th: 1.2, kind: "flat", own: 1 }); } const J0 = J.map(([x, , z, a], i) => i ? [x, 0, z, a] : [x - fwd(a)[0] * -v0, 0, z - fwd(a)[1] * -v0, a]); (C.ribs = C.ribs || []).push({ J: J0, w, kind: "str" }); C.streets = (C.streets || []).concat({ J: J0, w, W }); return C.pieces.slice(n0); }
// レールの上のコイン: [何本目, 割合, 中身]
function rcoin(C, L, from) { for (const [j, e, v = 1] of L) { const R = C.rails.filter((_, i) => i >= from), rows = []; for (const r of R) { if (!rows.length || rows[rows.length - 1].end) rows.push({ l: [], end: 0 }); const o = rows[rows.length - 1]; o.l.push(r); if (r.last) o.end = 1; } const P = rows[j].l.flatMap(r => r.P); for (let i = 0; i < (v > 1 ? 1 : 2); i++) { const q = P[Math.min(P.length - 1, Math.floor(e * (P.length - 1)) + i)]; C.coins.push({ p: [q[0], q[1] + (v > 1 ? 1.1 : 0.75), q[2]], v }); } } }
// 下の通りから、今の所の床（高さ h）へのはしご
function lad2(T, us, h) { const { C, c } = T, f = fwd(c.a), r = rgt(c.a); for (const u of us) C.lads.push({ x: c.x + r[0] * u - f[0] * 0.05, y0: 0, z: c.z + r[1] * u - f[1] * 0.05, a: c.a, w: 2, y1: h }); }

// ========== 水門ダム ==========
// 満ち引きする2つの池 → 3つならんだ水門 → 水で持ち上がる塔 → ダムのてっぺん（大波） → たらいで急流 → 滝つぼ
function dam(seed) {
  const T = kit3("dam", "水門ダム", seed), { C, c, rnd } = T, W = 13;
  // 両わきの、コンクリートのかべ: y1 = 上の高さ
  const side = (q, y1, y0 = q.y - 1) => { for (const k of [-1, 1]) { const p = posOf(q, 0, k * (q.w / 2 + 0.6)); C.blocks.push({ x: p[0], y: y1, z: p[2], a: q.a, len: q.len, dy: 0, w: 1.2, th: y1 - y0, kind: "wall", look: "dam", nog: 1 }); } };
  const pool = (q, o) => { C.pools.push({ x: q.x, z: q.z, a: q.a, len: q.len, w: q.w, bot: q.y, ...o }); return C.pools.length - 1; };
  const raft = (i, q, v, u, R) => { const p = posOf(q, v, u); C.discs.push({ x: p[0], y: q.y, z: p[2], R, dw: 0, a: q.a, own: 1, nolg: 1, ride: 1, raft: i }); };
  T.first(14);
  // 満ち引き1: 引いていれば底の穴をぬける。満ちていれば泳いで、かべの上へ
  { const ph = rnd(); T.step(-3); const q = T.road(24, 0, W); side(q, 3.4); const i = pool(q, { lo: -2.75, hi: 2.25, T: 10, ph, k: [2.8, 4.8, 7.6, 9.6] }); raft(i, q, 8, -3.4, 1.7); raft(i, q, 15, 3, 1.5); T.row(q, 7, 0, 3, 5); T.coin(q, 12, 5, 1, 5.6); wall3(T, W, 5.4);
    const q2 = T.road(26, 0, W); side(q2, 3.4); const j = pool(q2, { lo: -2.75, hi: 2.25, T: 10, ph: ph + 0.42, k: [2.8, 4.8, 7.6, 9.6] }); raft(j, q2, 6, 2.6, 1.6); raft(j, q2, 12.6, -2.6, 1.6); raft(j, q2, 19, 1.8, 1.6); T.coin(q2, 9, -4); T.coin(q2, 17, 4); T.coin(q2, 12.6, -2.6, 1, 5.8); T.up(5.4, [-4.2, 4.2]); }
  const A = T.road(13, 0, W, { th: 6 }); T.cp(A, 2.6); T.turn(A, 58);
  // 水門: 3つのうち1つだけ開く。開いた門からは水が出る
  { T.road(4, 0, W); const q = T.road(34, 2, W, { wet: 1 }); side(q, q.y + 6); for (const [v, d] of [[11, 0], [24, rnd() < 0.5 ? 0.4 : 0.73]]) sluice3(T, q, v, d + rnd() * 0.05); T.coin(q, 15, -4.2); T.coin(q, 15, 4.2); T.coin(q, 28, 0); }
  const B = T.road(11, 0, W); T.cp(B, 3);
  // 水で持ち上がる塔（10.6m）。待てないときは、わきのはしご
  { const h = 10.6, s = { ...c }, q = T.road(11, 0, 10.4), i = pool(q, { lo: q.y - 0.2, hi: q.y + h - 0.15, T: 9, ph: rnd(), k: [2.6, 4.9, 7, 8.8] }), p = posOf(q, 0, 0); for (const k of [-1, 1]) { C.blocks.push({ ...box(q, 0, k * 6.35, 11, 2.3, h + 0.9), look: "dam", nog: 1 }); C.blocks.push({ ...box(q, 0, k * 3.7, 0.9, 3, h + 0.9), look: "dam", nog: 1 }); } C.blocks.push({ ...box(q, 0, 0, 0.9, 4.4, h + 0.9), y: q.y + h + 0.9, th: h - 2.3, look: "dam", nog: 1 }); C.blocks.push({ x: p[0], y: q.y + 3.3, z: p[2], a: q.a, len: 0.5, dy: 0, w: 4.4, th: 3.4, kind: "wall", look: "gate", lg: i, up: 3.2, nog: 1 }); const lv = o => { const f = fwd(q.a), v = (o.x - q.x) * f[0] + (o.z - q.z) * f[1]; return v > -0.5 && v < 10.6 && Math.hypot(o.x - q.x, o.z - q.z) < 13 && o.y < q.y + h - 1.4; }; C.camIn = o => lv(o) ? { a: q.a, k: 0, shot: { el: 0.6, d: 1.3, up: 0.3 } } : null; raft(i, q, 5.5, -2.6, 1.4); raft(i, q, 7.5, 2.6, 1.4); T.top(...(o => [o[0], o[1] + 5.4, o[2]])(posOf(q, 5.5, 0)), 5);
    const f = fwd(s.a), r = rgt(s.a), P0 = (v, u) => [s.x + f[0] * v + r[0] * u, s.z + f[1] * v + r[1] * u], [x, z] = P0(-9, 8.8); C.pieces.push({ x, y: s.y, z, a: s.a, len: 12, dy: 0, w: 4.6, th: 1.2, kind: "flat" }); const [x1, z1] = P0(3, 9.3); C.pieces.push({ x: x1, y: s.y + 5.3, z: z1, a: s.a, len: 8, dy: 0, w: 3.6, th: 5.3, kind: "flat" }); const [x3, z3] = P0(11, 8.8); C.pieces.push({ x: x3, y: s.y + 5.3, z: z3, a: s.a, len: 3.2, dy: 0, w: 4.6, th: 5.3, kind: "flat" }); C.lads.push({ x: x1 - f[0] * 0.05, y0: s.y, z: z1 - f[1] * 0.05, a: s.a, w: 1.8, y1: s.y + 5.3 }); const [x2, z2] = P0(12.6, 6.5); C.lads.push({ x: x2 + r[0] * 0.05, y0: s.y + 5.3, z: z2 + r[1] * 0.05, a: s.a + Math.PI / 2, w: 1.8, y1: s.y + h }); T.step(h); }
  // てっぺん: 大波に合わせて跳ぶと、波に乗れる。柱のかげ・高い所は安全
  const crest = (len, deg, n) => { T.bend(len, 0, 9, deg, n, { kind: "slope" }); const J = C.ribs[C.ribs.length - 1].J, sh = []; for (let i = 0; i < 3; i++) sh.push({ d: 11 + i * (len - 18) / 2, u: (i % 2 ? 1 : -1) * 2.7 }); const w = { P: J.map(([x, y, z]) => [x, y, z]), w: 9, T: 8.4, ph: rnd(), warn: 2, sp: 15.5, out: deg > 0 ? -1 : 1, sh }; C.waves.push(w); let cum = 0; const at = d => { cum = 0; for (let i = 1; i < J.length; i++) { const l = Math.hypot(J[i][0] - J[i - 1][0], J[i][2] - J[i - 1][2]); if (cum + l >= d || i === J.length - 1) { const a = Math.atan2(J[i][0] - J[i - 1][0], J[i][2] - J[i - 1][2]); return { x: J[i - 1][0] + Math.sin(a) * (d - cum), y: J[i - 1][1], z: J[i - 1][2] + Math.cos(a) * (d - cum), a, len: 1, dy: 0, w: 9 }; } cum += l; } }; for (const h of sh) C.blocks.push({ ...box(at(h.d - 1.2), 0, h.u, 1.4, 2.6, 2.5), look: "tower", nog: 1 }); for (const [d, u, v] of [[8, 2.5], [19, 0, 1], [len * 0.55, -2.4], [len - 14, 2], [len - 7, -1]]) T.coin(at(d), 0, u, v ? 5 : 0, v ? 2.7 : 0.7); };
  const D = T.road(12, 0, W, { th: 11 }); T.cp(D, 2.8); crest(56, -62, 10); T.step(1.5); const E = T.road(11, 0, 12, { th: 2.6 }); T.cp(E, 3); T.coin(E, 7, 0, 5); T.step(-1.5); crest(50, -56, 9); T.step(1.5);
  const F = T.road(11, 0, 12, { th: 2.6 }); T.cp(F, 3); T.turn(F, 30);
  // たらい舟: 急流を下る。ダイブで突進。うずは、回る向きに乗ると速い
  { const o = { kind: "sld", sld: 1, tub: 1, rail: true }, wh = (b, e, u, w) => { const q = b[Math.floor(b.length * e)], p = posOf(q, q.len / 2, u); C.whirls.push({ x: p[0], y: p[1], z: p[2], r: 3.1, w }); }; T.go(0.2); T.step(-0.7); const b1 = T.bend(44, -5, 11.5, 62, 9, o); wh(b1, 0.45, -1.4, 1); wh(b1, 0.85, 2.2, -1); T.step(-1.8); T.go(0.6); const b2 = T.bend(46, -4.6, 11.5, -84, 11, o); wh(b2, 0.3, 2, -1); wh(b2, 0.62, -2, 1); T.step(-1.8); T.go(0.6); const b3 = T.bend(36, -3.6, 11.5, 48, 8, o); wh(b3, 0.4, 0, 1); for (const [b, L] of [[b1, [[0.2, 3], [0.45, 2.4, 5], [0.65, -3]]], [b2, [[0.12, 0], [0.3, -2.6], [0.5, 0, 5], [0.8, 3]]], [b3, [[0.2, -3], [0.4, 3.2], [0.8, 0, 5]]]]) for (const [e, u, v] of L) { const q = b[Math.floor(b.length * e)]; T.coin(q, q.len / 2, u, v); } T.road(9, -0.6, 11.5, o); }
  // 滝つぼを泳いで、岸へ
  { T.step(-5.5); const s = { ...c }, q = T.road(20, 0, 17); C.pools.push({ x: q.x, z: q.z, a: q.a, len: q.len, w: q.w, bot: q.y, hi: q.y + 2.6 }); side(q, q.y + 3.6); const n = C.pools.length - 1; raft(n, q, 9, -4.6, 1.5); raft(n, q, 14.5, 3.4, 1.5); T.coin(q, 13, 0, 5, 3.3); T.step(2.85); void s; }
  const Z = T.road(16, 0, W, { th: 3.4 }); return T.end(Z, 6);
}
// 池と池の間のかべ: 底に3つの穴、上は歩ける
function wall3(T, W, h) { const { C } = T, q = T.road(3, 0, W), y = q.y + h; for (const [a, b] of [[-W / 2, -5.5], [-2.9, -1.3], [1.3, 2.9], [5.5, W / 2]]) C.blocks.push({ ...box(q, 0, (a + b) / 2, 3, b - a, h - 2.5), look: "dam", nog: 1 }); C.pieces.push({ x: q.x, y, z: q.z, a: q.a, len: 3, dy: 0, w: W + 2.4, th: 2.8, kind: "stone" }); T.coin({ ...q, y }, 1.5, 0); for (const k of [-1, 1]) { const p = posOf(q, 0, k * (W / 2 + 0.6)); C.blocks.push({ x: p[0], y: y - 0.1, z: p[2], a: q.a, len: 3, dy: 0, w: 1.2, th: h + 1, kind: "wall", look: "dam", nog: 1 }); } }
// 水門を1列
function sluice3(T, q, v, ph) { const { C } = T, us = [-4.2, 0, 4.2], b = [], y = q.y + q.dy * v / q.len; for (const [a, e] of [[-6.5, -6], [-2.4, -1.8], [1.8, 2.4], [6, 6.5]]) { const p = posOf(q, v - 0.4, (a + e) / 2); C.blocks.push({ x: p[0], y: y + 4.2, z: p[2], a: q.a, len: 1.4, dy: 0, w: e - a, th: 5, kind: "wall", look: "post", nog: 1 }); } for (const u of us) { const p = posOf(q, v, u); const k = { x: p[0], y: y + 3, z: p[2], a: q.a, len: 0.5, dy: 0, w: 3.6, th: 3.4, kind: "wall", look: "gate", nog: 1 }; C.blocks.push(k); b.push(k); } C.sluice.push({ q, v, us, b, T: 6.6, ph, on: 2.3, up: 3.1 }); }

export const BUILD3 = { roof, dam };

// 障害物レース（仮）: 動きと当たり判定（画面なしで動く。three.js は使わない）
// - しかけの位置は「レースの時計 t」だけで決まる（足しこみをしない）。オンラインでは時計と seed を合わせるだけでそろう
// - 当たり判定の大きさと速さは、どのキャラも同じ
// 単位は m と秒。y が上。向き a のとき、前 = (sin a, cos a)、右 = (-cos a, sin a)
import { BUILD } from "./course.js"; import { BUILD2 } from "./course2.js"; import { BUILD4C } from "./course4.js"; import { gimInit, gimParts, gimMov, gimTouch, underPress, windAt, tubeFloor, FRZ, SLIDE, BOUNCE, EARLY, LATE, CRUMB } from "./gim.js"; import { shopCourse } from "./shop.js"; import { tryMove, catchEdge, moveStep, holdTick, areaTick, mineTick, guard, HOLDS, tie, TIE } from "./moves.js"; import { BUILD3 } from "./course3.js"; import { gim3Init, gim3Parts, gim3Mov, gim3Pre, gim3Post, gloveAt, goldAt, fly, water, swimY, tubGo } from "./gim3.js"; import { gunTouch, gim5Init, gim5Parts, gim5Touch, gim5Mov, pbAt } from "./gim5.js";   // たがいに読みこむが、使うのは make() の中だけなので問題ない
export { seeTick, seeY, stepCrumb, runAt, lampAt, tubeVoid } from "./gim.js"; export { guard, endMove, EM_T, AREA_FLY, areaK } from "./moves.js"; export { wear, nearShelf, atExit } from "./shop.js"; export { SWAP, signal, goldAt, swapAt, golemAt, twisAt, polyAt, arcAt, arcD, lastSig, nearRail, carAt, poolAt, sluiceAt, waveAt, polyD, wetAt } from "./gim3.js";
export { vineAt, vineG, hipAt, rhinoAt, rhinoU, monkAt, nutAt, toastAt, popAt, hotAt, hsAt, sodaAt, bubAt, bubN, owlAt, hideAt } from "./gim4.js";
export const DT = 1 / 120;
export const P = {
  R: 0.4, H: 1.35, LOW: 0.8,          // 当たり判定（立っているとき / ダイブ・ころび中の高さ）
  RUN: 6.6, ACC: 46, DEC: 40, AIR: 17,  // 走る速さ、加速、止まる力、空中での効き
  G: 23, JUMP: 8.4, COYOTE: 0.1, BUF: 0.13, STEP: 0.32,
  DIVE: 8.8, DIVE_UP: 3.2, DIVE_AIR: 2.3, SLIDE: 0.36, UP: 0.24,
  TUMBLE: 0.95, SAFE: 0.8, OUT: 1.5, DROP: 6,
  VAN: 0.75,                          // 消える床: 踏んでから消えるまで
  DASH: 1.3, DASH_T: 3, MAG: 2.6, BAL_T: 0.95,   // アイテム
};
export const HAMMER = { L: 8.2, R: 0.9, HALF: 0.45, SHAFT: 0.17, CLEAR: 0.3 };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const fwd = a => [Math.sin(a), Math.cos(a)], rgt = a => [-Math.cos(a), Math.sin(a)];
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }

// ---------- コース ----------
// どのコースにも共通の仕上げ。q.rr = 遠い箱を先にはぶくための半径。C.ban / C.area = 走っている間に置かれた物・投げた物が広がった所
export function finish(C) { for (const k of ["blocks", "poles", "discs", "pads", "rolls", "punch"]) C[k] = C[k] || []; C.tEnd = Infinity; C.pt = NaN; C.mvs = C.pieces.filter(q => q.mv || q.blink); for (const q of C.mvs) { q.bx = q.x; q.by = q.y; q.bz = q.z; if (q.mv) q.vel = [0, 0]; } for (const q of C.discs) { Object.assign(q, { dy: 0, len: 1, f: [0, 1], r: [1, 0], disc: 1 }); q.pole = { x: q.x, z: q.z, y: q.y - 1.3, r: q.R - 0.15, h: 0.9 }; C.poles.push(q.pole); } for (const q of C.blocks) { q.f = fwd(q.a); q.r = rgt(q.a); } for (const L of [C.pieces, C.blocks]) for (const q of L) q.rr = (Math.hypot(q.len + 0.5, q.w / 2 + 0.5) + 0.2) ** 2; if (C.mode === "race") for (const k of C.coins) if (k.s === undefined) k.s = progress(C, ...k.p).s; C.coinTotal = C.coins.reduce((s, k) => s + k.v, 0); for (const q of C.pieces) { q.f = fwd(q.a); q.r = rgt(q.a); } C.t = 0; C.ban = []; C.area = []; for (const k of HOLDS) C[k] = C[k] || []; for (const L of C.lads) { L.f = fwd(L.a); L.r = rgt(L.a); } gimInit(C); gim3Init(C); gim5Init(C); return C; }
// ---------- 時計で動く床と、しかけの部品 ----------
// q.mv = { d: [x,y,z] のふれ幅, T, ph } 行ったり来たり / q.blink = { T, on, ph } on 秒だけある床 / q.belt = 前へ流れる速さ / C.discs = 回る円盤 { x,y,z,R,dw }
const mod1 = v => v - Math.floor(v);
export function setParts(C, t) {
  t = Math.min(t, C.tEnd); if (C.pt === t) return; C.pt = t;
  for (const q of C.mvs) {
    if (q.mv && q.mv.E) { const m = q.mv, e = mod1(t / m.T + m.ph), s = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }; q.y = q.by + m.E * (e < 0.2 ? 0 : e < 0.45 ? s((e - 0.2) / 0.25) : e < 0.7 ? 1 : 1 - s((e - 0.7) / 0.3)); const g = v => 6 * v * (1 - v); q.vy = t >= C.tEnd ? 0 : e > 0.2 && e < 0.45 ? m.E * g((e - 0.2) / 0.25) / (0.25 * m.T) : e > 0.7 ? -m.E * g((e - 0.7) / 0.3) / (0.3 * m.T) : 0; }   // 昇降機: 下で待つ → 上がる → 上で待つ → 下りる
    else if (q.mv && q.mv.L) { const m = q.mv, w = 2 * Math.PI / m.T, a = w * t + m.ph, o = m.A * Math.sin(a), c = t < C.tEnd ? Math.cos(a) * w * m.A : 0, s = Math.sin(o) * m.L; q.x = q.bx + m.n[0] * s; q.z = q.bz + m.n[1] * s; q.y = q.by + m.L * (1 - Math.cos(o)); q.vel[0] = m.n[0] * m.L * Math.cos(o) * c; q.vel[1] = m.n[1] * m.L * Math.cos(o) * c; q.vy = m.L * Math.sin(o) * c; }   // つり床: 長さ L のひもで、角 A までゆれる
    else if (q.mv) { const m = q.mv, w = 2 * Math.PI / m.T, a = w * t + m.ph, s = Math.sin(a), c = t < C.tEnd ? Math.cos(a) * w : 0; q.x = q.bx + m.d[0] * s; q.y = q.by + m.d[1] * s; q.z = q.bz + m.d[2] * s; q.vel[0] = m.d[0] * c; q.vel[1] = m.d[2] * c; q.vy = m.d[1] * c; }
    if (q.blink) { const e = mod1(t / q.blink.T + q.blink.ph) * q.blink.T; q.off = e >= q.blink.on; q.left = q.off ? e - q.blink.T : q.blink.on - e; }   // left = 消えるまで（消えている間は、出るまでを負で）
  }
  gimParts(C, t); if (C.g3) gim3Parts(C, t); if (C.g5) gim5Parts(C, t);
}
// 立っている床が動いている速さ
export const surf = p => { const q = p.sf; if (!q) return null; if (q.vel) return q.vel; if (q.belt) return [q.f[0] * q.belt, q.f[1] * q.belt]; if (q.cross) return [q.r[0] * q.cross, q.r[1] * q.cross]; if (q.see) { const k = -q.dy / q.len * SLIDE; return [q.f[0] * k, q.f[1] * k]; } const o = q.fan || q; return [q.dw * (p.z - o.z), -q.dw * (p.x - o.x)]; };
// 床が上がってくる速さ（下がるときは 0）。q.vy = 床ごと上下、q.dyv = かたむきが変わる速さ。跳んだ人より速く上がる床を、すり抜けないために使う
const liftV = (q, p) => q.vy || q.dyv ? Math.max(0, (q.vy || 0) + (q.dyv ? q.dyv * (clamp(local(q, p.x, p.z)[0], 0, q.len) / q.len - 0.5) : 0)) : 0;
// 時計が大きく飛ぶとき（画面を離れていたなど）: 動く床に立っている人を、床といっしょに運ぶ
export function carry(C, p, t) { const q = p.sf0; if (!C.dyn || !p.ground || p.st === "out" || !q || !(q.mv || q.whl || q.fan || q.run || q.ride)) return; const at = () => q.len ? local(q, p.x, p.z) : [p.x - q.x, p.z - q.z], [v, u] = at(); setParts(C, t); if (q.len) { p.x = q.x + q.f[0] * v + q.r[0] * u; p.z = q.z + q.f[1] * v + q.r[1] * u; } else { p.x = q.x + v; p.z = q.z + u; } p.y = q.y + (q.dy && q.len ? q.dy * clamp(v, 0, q.len) / q.len : 0); }
// 転がる玉: 坂 q を上から下へ。us = 1個ごとの横の場所 / zig = { A, k, us } 左右のかべではね返りながら（vu = 横の速さ）
export function rollAt(C, b, t) { t = Math.min(t, C.tEnd); if (b.pb) return pbAt(b, t); const q = b.q, e = t / b.T + b.ph, n = Math.floor(e), d = (e - n) * b.T * b.sp, k = Math.max(0, Math.min(1, d / 1.2, (q.len - d) / 0.9)), L = b.us || b.zig.us, o = L[((n % L.length) + L.length) % L.length], v = q.len - d; let u = o, vu = 0; if (b.zig) { const e = (o + d * b.zig.k / b.zig.A) % 4, w = b.zig.k * b.sp; if (e < 1) { u = e; vu = w; } else if (e < 3) { u = 2 - e; vu = -w; } else { u = e - 4; vu = w; } u *= b.zig.A; } return { on: k > 0.02, k, d, u, vu, p: posOf(q, v, u, b.r * k) }; }
// 横から出るパンチ: 出る前にふるえる。k = 0〜1 出ぐあい
export function punchAt(C, q, t) { t = Math.min(t, C.tEnd); if (q.sig !== undefined) return gloveAt(C, q, t); const e = mod1(t / q.T + q.ph), s = (e - 0.8) / 0.2; return { k: e < 0.6 ? 0 : e < 0.67 ? (e - 0.6) / 0.07 : e < 0.8 ? 1 : 1 - s * s * (3 - 2 * s), v: e >= 0.6 && e < 0.67 ? 1 / (0.07 * q.T) : 0, warn: e > 0.38 && e < 0.6 }; }
export const posOf = (q, v, u = 0, h = 0) => { const f = fwd(q.a), r = rgt(q.a); return [q.x + f[0] * v + r[0] * u, q.y + q.dy * v / q.len + h, q.z + f[1] * v + r[1] * u]; };
const straight = (C, a, b) => { C.path = [a, b]; C.cum = [0, Math.hypot(b[0] - a[0], b[2] - a[2])]; C.total = C.cum[1]; };

// 待合室の広場: 歩き回って待つ所。まん中に低い棒、奥にハンマー
export function plaza() {
  const C = { kind: "plaza", mode: "free", arena: true, name: "広場", seed: 1, limit: 1e9, pieces: [], hammers: [], spins: [], coins: [], cps: [], marks: [] }, q = { x: 0, y: 0, z: -11, a: 0, len: 22, dy: 0, w: 26, th: 1.2, kind: "flat" };
  C.pieces.push(q); straight(C, [0, 0, -11], [0, 0, 11]); C.goalS = 1e9; C.startS = 4; C.start = null; C.goal = null; C.pos = posOf;
  C.cps.push({ p: posOf(q, 5), a: 0, w: 12, s: 5 });
  C.spins.push({ p: posOf(q, 13.5, 0), w: 1.25, ph: 0, arms: [{ a: 0, h: 0.5 }, { a: Math.PI, h: 0.5 }], R: 4.6, pole: 0.45, h: 2 });
  for (const u of [-9, 9]) { const g = posOf(q, 14, u); C.hammers.push({ p: [g[0], g[1] + HAMMER.L + HAMMER.R + HAMMER.CLEAR, g[2]], n: [0, 1, 0], d: [...[0, 0, 1]], a: q.a, along: true, A: 0.5, w: 2 * Math.PI / 3.3, ph: u, road: q, v: 14, u }); C.marks.push({ q, v: 14, u, w: 2.4, len: 5 }); }
  return finish(C);
}

// 消える床: 4階建て。階ごとに形がちがう（丸 → 輪と十字 → 島と橋 → 丸）。緑のばねの床は、上の階まで跳ね上げてくれる。クッションは1段ごとに半分ずらして並べる。広さは人数で変える
export const TILE = { S: 2, GAP: 7.5, R: n => 10 + n * 1.1, UP: 20.4 };
export function floorDrop(seed = 1, n = 4) {
  const C = { kind: "floor", mode: "live", arena: true, name: "消える床", seed, n, limit: 120, pieces: [], hammers: [], spins: [], coins: [], cps: [], marks: [], tiles: [], lv: [] }, rnd = rng(seed), { S, GAP } = TILE, R = TILE.R(n), N = Math.ceil(R / S) + 1, W = 2 * N + 1;
  C.R = R; C.toyD = 22; C.skyDrop = 16; C.outY = -3 * GAP - 9; C.gridN = N; C.pos = posOf; straight(C, [0, 0, -R], [0, 0, R]); C.goalS = 1e9; C.goal = null; C.start = null; C.startS = 0;
  const isl = R * 0.64, shape = [d => d <= R, (d, x, z) => d <= R && (d > R * 0.6 || Math.abs(x) < 2.1 || Math.abs(z) < 2.1), (d, x, z) => d < R * 0.32 || Math.abs(Math.abs(x) - isl * 0.72) < R * 0.27 && Math.abs(Math.abs(z) - isl * 0.72) < R * 0.27 || d < R * 0.86 && Math.abs(Math.abs(x) - Math.abs(z)) < 1.5, d => d <= R * 0.94], FL = shape.length;
  for (let L = 0; L < FL; L++) { const g = new Int16Array(W * W).fill(-1); for (let j = -N; j <= N; j++) for (let i = -N; i <= N; i++) { const x = i * S + (j & 1 ? S / 2 : 0), z = j * S; if (shape[L](Math.hypot(x, z), x, z)) { g[(j + N) * W + i + N] = C.tiles.length; C.tiles.push({ L, x, y: -L * GAP, z, i, j }); } } C.lv.push({ y: -L * GAP, g }); }
  C.van = new Float64Array(C.tiles.length).fill(Infinity); C.gate = { r: R - 0.6 };   // van = その床が消える時刻
  C.starts = Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2 + Math.PI, x = Math.sin(a) * R * 0.62, z = Math.cos(a) * R * 0.62; return { p: [x, 0, z], a: Math.atan2(-x, -z) }; });
  // ばねの床: 2階より下に少しずつ。踏むと消えはじめるので、早い者勝ち
  for (let L = 1; L < FL; L++) { const l = C.tiles.filter(t => t.L === L && Math.hypot(t.x, t.z) < R * 0.82), use = []; for (let g = 0; g < 80 && use.length < 2 + Math.ceil(n / 3) + (L === FL - 1); g++) { const t = l[Math.floor(rnd() * l.length)]; if (!t.sp && !use.some(o => Math.hypot(o.x - t.x, o.z - t.z) < 5)) { t.sp = 1; use.push(t); } } }
  // コイン: 下の階ほど多い（合わせて 25）
  [[4, 0], [2, 1], [1, 1], [3, 1]].forEach(([a, b], L) => { const l = C.tiles.filter(t => t.L === L), use = []; for (let k = 0; k < a + b; k++) { let t, g = 0; do { t = l[Math.floor(rnd() * l.length)]; } while (g++ < 60 && (t.sp || Math.hypot(t.x, t.z) < R * 0.25 && !L || use.some(o => Math.hypot(o.x - t.x, o.z - t.z) < 4.2 - g * 0.05) || (!L && C.starts.some(o => Math.hypot(o.p[0] - t.x, o.p[2] - t.z) < 3)))); use.push(t); const big = k >= a; C.coins.push({ p: [t.x, t.y + (big ? 1.0 : 0.75), t.z], v: big ? L > 2 ? 10 : 5 : 1 }); } });
  return finish(C);
}
export const make = (kind, seed, n) => kind === "shop" ? shopCourse(finish) : kind === "podium" ? { ...plaza(), kind, hammers: [], spins: [], marks: [] } : kind === "floor" ? floorDrop(seed, n) : kind === "plaza" ? plaza() : (BUILD[kind] || BUILD2[kind] || BUILD3[kind] || BUILD4C[kind])(seed, n);
// (x, z) にある L 階の床の番号（なければ -1）
export function tileAt(C, L, x, z) { const N = C.gridN, j = Math.round(z / TILE.S); if (j < -N || j > N) return -1; const i = Math.round((x - (j & 1 ? TILE.S / 2 : 0)) / TILE.S); return i < -N || i > N ? -1 : C.lv[L].g[(j + N) * (2 * N + 1) + i + N]; }
const solid = (C, k) => k >= 0 && C.van[k] > C.t;
// 床を踏んだ: 消える時刻を決める（いちばん早く踏んだ時刻が勝ち。届く順番がちがっても同じになる）
export function stepTile(C, k, t) { if (C.frozen) return false; const v = Math.max(0, t) + P.VAN; if (v < C.van[k]) { C.van[k] = v; return true; } return false; }
// いちばん近い道の上の点 → 進んだ距離
// 折れ線 L = { path, cum } の、いちばん近い所 { d 遠さの2乗, s 道のり, y 高さ }。hk = 高さのちがいの重さ
export function onLine(L, x, y, z, hk = 0.5) {
  let best = 1e9, s = 0, py = 0;
  for (let i = 1; i < L.path.length; i++) { const a = L.path[i - 1], b = L.path[i], dx = b[0] - a[0], dz = b[2] - a[2], l2 = dx * dx + dz * dz;
    if (l2 < 1e-6) { const l = L.cum[i] - L.cum[i - 1]; if (l < 1) continue; const t = clamp((y - a[1]) / (b[1] - a[1]), 0, 1), qy = a[1] + (b[1] - a[1]) * t, d = (x - a[0]) ** 2 + (z - a[2]) ** 2 + ((y - qy) * hk) ** 2; if (d < best) { best = d; s = L.cum[i - 1] + l * t; py = qy; } continue; }   // まっすぐ上へ登る所（はしご）
    const t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / l2, 0, 1), qx = a[0] + dx * t, qy = a[1] + (b[1] - a[1]) * t, qz = a[2] + dz * t, d = (x - qx) ** 2 + (z - qz) ** 2 + ((y - qy) * hk) ** 2; if (d < best) { best = d; s = L.cum[i - 1] + Math.sqrt(l2) * t; py = qy; } }
  return { d: best, s, y: py };
}
// 道のりと、道の高さ。C.alts = 別ルート { path, cum, total, s0, s1 }: 出口までの割合を、もとの道の s0〜s1 にあてはめる。rt = 今いるルート（0 = もとの道、1〜 = 別ルート）。さかい目で行ったり来たりしないよう、今のルートを少しひいきする
export function progress(C, x, y, z, rt = 0) {
  if (C.prog) return C.prog(x, y, z); const hk = C.hk || 0.5, m = onLine(C, x, y, z, hk); m.rt = 0; if (!C.alts) return m; let bd = Math.sqrt(m.d) - (rt ? 0 : 0.8), b = m;
  C.alts.forEach((A, i) => { if (A.s1 === undefined || x < A.bx[0] || x > A.bx[1] || z < A.bx[2] || z > A.bx[3]) return; const o = onLine(A, x, y, z, hk), d = Math.sqrt(o.d) - (rt === i + 1 ? 0.8 : 0); if (d < bd) { bd = d; b = { d: o.d, s: A.s0 + (A.s1 - A.s0) * o.s / A.total, y: o.y, rt: i + 1, v: o.s }; } }); return b;
}
// もとの道と別ルートの、step m ごとの点（道のそばに、けしきの物を置かないため）
export function trail(C, step = 3) { const L = []; for (const A of [C, ...(C.alts || [])]) for (let s = 0; s <= A.total; s += step) L.push(pathAt(A, s).p); return L; }
export function pathAt(C, s) { s = clamp(s, 0, C.total); let i = 1; while (i < C.cum.length - 1 && C.cum[i] < s) i++; const a = C.path[i - 1], b = C.path[i], l = C.cum[i] - C.cum[i - 1] || 1, t = (s - C.cum[i - 1]) / l; return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], a: segA(C, i), k: (b[1] - a[1]) / l }; }
// 道の向き（真上へ登る所は、つぎの道の向き）
function segA(C, i) { for (let d = 0; d < 6; d++) for (const j of [i + d, i - d]) { const a = C.path[j - 1], b = C.path[j]; if (a && b && Math.hypot(b[0] - a[0], b[2] - a[2]) > 0.02) return Math.atan2(b[0] - a[0], b[2] - a[2]); } return 0; }

// ---------- しかけ（時計 t だけで決まる） ----------
export const hammerAngle = (h, t) => h.A * Math.sin(h.w * t + h.ph);
export const spinAngle = (s, t) => s.ang ? s.ang(t) : s.w * t + s.ph;   // ang / wt = だんだん速くなる棒
const still = [0, 0, 0];
// カプセル: a, b = 両はし、va, vb = そこの速さ、r = 太さ
// C.tEnd = ラウンドが終わった時刻。そのあと、しかけは止まる（勝った人が飛ばされないように）
export function movers(C, t, out = []) {
  out.length = 0; const over = t > C.tEnd; if (over) t = C.tEnd;
  C.hammers.forEach((h, i) => {
    const q = hammerAngle(h, t), w = h.A * h.w * Math.cos(h.w * t + h.ph), s = Math.sin(q), c = Math.cos(q), z = h.s || 1, L = HAMMER.L * z, e = HAMMER.HALF * z, { p, n, d } = h;
    const tan = [d[0] * c + n[0] * s, d[1] * c + n[1] * s, d[2] * c + n[2] * s], dn = [d[0] * s - n[0] * c, d[1] * s - n[1] * c, d[2] * s - n[2] * c];
    const at = (l, k) => [p[0] + dn[0] * l + tan[0] * k, p[1] + dn[1] * l + tan[1] * k, p[2] + dn[2] * l + tan[2] * k], ve = (l, k) => [w * (tan[0] * l - dn[0] * k), w * (tan[1] * l - dn[1] * k), w * (tan[2] * l - dn[2] * k)];
    out.push({ k: "hammer", i, a: at(L, -e), b: at(L, e), va: ve(L, -e), vb: ve(L, e), r: HAMMER.R * z, to: h.gold && goldAt(h, t) > 0.3 ? h.gold.to : null });
    out.push({ k: "shaft", i, a: at(L * 0.35, 0), b: at(L - 0.6, 0), va: ve(L * 0.35, 0), vb: ve(L - 0.6, 0), r: HAMMER.SHAFT * z });
  });
  C.spins.forEach((s, i) => { const q = spinAngle(s, t), sw = s.wt ? s.wt(t) : s.w, up = s.lift ? s.lift(t) : 0; for (const m of s.arms) { const a = q + m.a, x = Math.sin(a), z = Math.cos(a), at = l => [s.p[0] + x * l, s.p[1] + m.h + up, s.p[2] + z * l], ve = l => [sw * z * l, 0, -sw * x * l]; out.push({ k: "bar", i, a: at(0.3), b: at(s.R), va: ve(0.3), vb: ve(s.R), r: 0.22, cap: s.cap, big: s.big, soft: s.soft ? s.soft(t) : undefined }); } });
  C.rolls.forEach((b, i) => { const q = rollAt(C, b, t); if (q.k < 0.6) return; const f = b.q.f, h2 = b.zig ? b.q.r : [0, 0], v = q.v || [-f[0] * b.sp + h2[0] * q.vu, -b.q.dy / b.q.len * b.sp, -f[1] * b.sp + h2[1] * q.vu], p = q.p, g = b.hl ? b.q.r : [1, 0], h = b.hl || 0.02; out.push({ k: "roll", i, r: b.r * q.k, a: [p[0] - g[0] * h, p[1], p[2] - g[1] * h], b: [p[0] + g[0] * h, p[1], p[2] + g[1] * h], va: v, vb: v, big: 1 }); });
  C.punch.forEach((q, i) => { const e = punchAt(C, q, t); if (e.k < 0.05) return; const f = fwd(q.a), r = rgt(q.a), d = q.L * e.k, v = [f[0] * q.L * e.v, 0, f[1] * q.L * e.v], at = u => [q.p[0] + f[0] * d + r[0] * u, q.p[1] + 0.8, q.p[2] + f[1] * d + r[1] * u]; out.push({ k: "punch", i, r: 0.62, a: at(-0.45), b: at(0.45), va: v, vb: v }); });
  if (C.beams.length || C.tubes.length) gimMov(C, t, out); if (C.g3) gim3Mov(C, t, out); if (C.g5) gim5Mov(C, t, out); if (C.mov) C.mov(t, out); if (over) for (const m of out) m.va = m.vb = still;
  return out;
}
// 線分どうしの一番近い所
function closest(p1, q1, p2, q2) {
  const d1 = [q1[0] - p1[0], q1[1] - p1[1], q1[2] - p1[2]], d2 = [q2[0] - p2[0], q2[1] - p2[1], q2[2] - p2[2]], r = [p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r); let s, t; if (e < 1e-9) return [a < 1e-9 ? 0 : clamp(-dot(d1, r) / a, 0, 1), 0];   // 玉（長さのない物）
  if (a < 1e-9) { s = 0; t = clamp(f / e, 0, 1); } else { const c = dot(d1, r), b = dot(d1, d2), den = a * e - b * b; s = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0.5; t = (b * s + f) / e; if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); } }
  return [s, t];
}

// ---------- 人 ----------
export function newPlayer(C, slot = 0) {
  const p = { slot, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, st: "run", stT: 0, ground: true, slope: null, coy: 0, jb: 0, db: 0, dived: false, safe: 0, cp: 0, s: 0, maxS: 0, got: new Set(), coins: 0, hits: 0, falls: 0, fin: 0, dist: 0, ev: [], tumbleK: 1, dead: false, lv: 0, tile: -1, dash: 0, mag: false, dj: false, air2: false, bal: false, lg: null, others: null, pid: -1, lives: 1, door: -1, ci: -1, bn: 0, gvy: 0, on: -1, sf: null, bst: 0, ice: 0, bmp: 0, jt: -9, bt: -9, bv: 0, sld: 0, risk: 0,
    grab: false, gt: 0, gr: 0, gcd: 0, held: 0, hT: 0, him: 0, hb: false, hj: 0, tw: null, wsh: 0, cx: 0, cz: 0, gs: false, jf: -9, em: 0, emT: 0, mvk: null, flat: 0, wcd: 0, stk: 0, slk: 0, gspd: 1, gclb: 1, coinK: 1, kbK: 1, upK: 1, insK: 0.5, fallK: 1, sh: 0, keys: 0, pow: 0, gnt: -9, kt: 0, twc: 0, ru: 0, leaf: false, nut: false, wat: null, wvy: 0, lt: 0, lc: 0, tbc: 0, rt: 0, lfs: false, gb0: false, vl: -1, vt: -9 };   // つかみ・エモート・よじ登り、g… = 身につけている物の効き目
  if (C.starts) place(p, C.starts[slot % C.starts.length]); else toCp(C, p, 0); return p;
}
const place = (p, k) => { [p.x, p.y, p.z] = k.p; p.yaw = k.a; };
const SLOT = [0, -1, 1, -2, 2, -3, 3, -4];
// 2026-12-27: 横にかたむいた道（氷のサーキット）では、横へずらした分だけ高さも合わせる（道の中に出て、すり抜けて落ちていた）
export function toCp(C, p, i) { const k = C.cps[i], r = rgt(k.a), u = SLOT[p.slot % 8] * Math.min(1.25, k.w / 8); p.x = k.p[0] + r[0] * u; p.z = k.p[2] + r[1] * u; p.y = k.p[1] + (C.bAt ? C.bAt((C.off || 0) + k.s) * u : 0); p.vx = p.vy = p.vz = 0; p.yaw = k.a; p.st = "run"; p.stT = 0; p.ground = true; p.s = k.s; }
// 落ちたあと、もどる。C.spot = もどる場所を自分で決めるステージ（まだもどれないときは null）、C.cpAt = どの旗へもどるか
export function back(C, p, t) { if (C.spot) { const k = C.spot(p, t); if (!k) return; p.vx = p.vy = p.vz = 0; p.st = "run"; p.stT = 0; p.ground = true; p.dived = p.air2 = false; p.ci = -1; place(p, k); p.safe = 2; } else { if (C.cpAt) { const i = C.cpAt(p, t); if (i < 0) return; p.cp = i; } toCp(C, p, p.cp); p.ci = -1; p.safe = P.SAFE; } p.ev.push({ e: "back" }); }
// 場外。生き残りは、残りの回数（ふつうは1、2〜3人のときは2）がなくなったら終わり
export function fallOut(C, p, t) { if (p.bal && lift(C, p, t)) return; p.st = "out"; p.stT = 0; p.falls++; lose(p); if (C.mode === "live") { p.dead = --p.lives <= 0; p.outT = C.outAt ? C.outAt(t) : t; } p.ev.push({ e: "fall" }); }
// 落ちた: 前に落ちてから拾ったお金の一部をなくす（ほけんで減らせる）
function lose(p) { const v = Math.floor(p.risk * p.insK / 100) * 100; p.risk = 0; p.mvk = null; p.sld = 0; p.grab = false; p.gt = 0; p.em &= 240; if (v > 0) { p.coins -= v; p.ev.push({ e: "lose", v }); } }
export const local = (q, x, z) => { const dx = x - q.x, dz = z - q.z; return [dx * q.f[0] + dz * q.f[1], dx * q.r[0] + dz * q.r[1]]; };
// 足もとの床（y + step より下でいちばん高いもの）
export function floorAt(C, x, z, y, m = 0.12) { return C.fl ? C.fl(x, z, y, m) : boxFloor(C, x, z, y, m); }
export function boxFloor(C, x, z, y, m = 0.12) { let best = null;
  if (C.kind === "floor") { for (let L = 0; L < C.lv.length; L++) { const h = C.lv[L].y; if (h > y) continue; let k = tileAt(C, L, x, z); if (!solid(C, k) && m > 0) { k = -1; for (const [a, b] of EDGE) { const e = tileAt(C, L, x + a, z + b); if (solid(C, e)) { k = e; break; } } } if (solid(C, k)) return { h, q: FLAT, k, L }; } return null; }
  for (const q of C.pieces) { if (q.off || (x - q.x) ** 2 + (z - q.z) ** 2 > q.rr) continue; const [v, u] = local(q, x, z); if (v < -m || v > q.len + m || Math.abs(u) > q.w / 2 + m) continue; const h = q.y + q.dy * clamp(v, 0, q.len) / q.len - (q.rc ? q.rc - Math.sqrt(Math.max(0, q.rc * q.rc - u * u)) : 0); if (h <= y && (!best || h > best.h)) best = { h, q }; } for (const q of C.discs) if (!q.off && q.y <= y && (!best || q.y > best.h) && (x - q.x) ** 2 + (z - q.z) ** 2 <= (q.R + m) ** 2) best = { h: q.y, q }; if (C.tubes.length) { const b = tubeFloor(C, x, z, y, m); if (b && (!best || b.h > best.h)) best = b; } return best; }
const EDGE = [[0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]], FLAT = { dy: 0, len: 1, f: [0, 1], r: [1, 0] };
const _mv = [];
export function step(C, p, inp, t, dt = DT, mv) {
  C.t = t; p.tw = null; if (C.dyn) setParts(C, t); if (p.st === "bal") { balloon(p, dt); return p; }
  if (p.mvk) { if (moveStep(C, p, inp, t, dt, mv)) { coins(C, p, t); if (C.mode === "race") along(C, p, t, null); return p; } }   // よじ登り・はしご・ロープ・土管の途中
  if (p.st === "out") { p.stT += dt; if (!p.dead && p.stT >= (C.outWait || P.OUT)) back(C, p, t); return p; }
  if (p.flat && p.st !== "tumble") { p.flat = 0; p.ev.push({ e: "pop" }); }   // ぺちゃんこ（1 = ハンマー、2 = 上から落ちてきた物）から、もとにもどる
  mv = mv || movers(C, t, _mv);
  p.stT += dt; p.safe = Math.max(0, p.safe - dt); p.jb = inp.jump ? P.BUF : Math.max(0, p.jb - dt); p.db = inp.dive ? P.BUF : Math.max(0, p.db - dt); p.coy = p.ground ? P.COYOTE : Math.max(0, p.coy - dt); p.dash = Math.max(0, p.dash - dt);
  holdTick(C, p, inp, t, dt); if (C.area.length) areaTick(C, p, t, dt);
  let fast = (p.dash > 0 ? P.DASH : 1) * p.gspd * (p.grab && !p.tw ? 0.94 : 1) * (p.stk > 0 ? 0.42 : 1) * (p.ru > 0 ? 1 + 0.5 * p.ru : 1) * (p.wat !== null ? 0.84 : 1) * (p.lfs ? 0.33 : 1);
  let mx = inp.x || 0, mz = inp.z || 0, ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; } const wy = p.tw && !p.gt && ml > 0.1 ? Math.atan2(mx, mz) : null;
  if (p.tw) { const v = tie(p, mx * fast, mz * fast, t); mx = v.x; mz = v.z; ml = v.l; fast = v.f; if (inp.dive && !p.gt) inp = { ...inp, dive: 0 }; } else p.wsh = p.cx = p.cz = 0;   // つかんでいる・つかまれている間は、2人の向きの足し算で動く
  if (C.guns && C.guns.length && gunTouch(C, p, t)) return p; if (p.st === "run" && tryMove(C, p, inp, mx, mz, ml, t)) return p; if (!p.ground && C.mode === "race" && (p.st === "run" || p.st === "dive") && catchEdge(C, p, mx, mz, ml, t)) return p; if (C.g3 && gim3Pre(C, p, inp, mx, mz, ml, t, dt)) return p;
  const free = p.st === "run", lying = p.st === "dive" || p.st === "slide" || p.st === "tumble";
  if (C.pre && C.pre(p, inp, t, dt)) return p; if (inp.jump) p.jt = t; const wd0 = C.winds.length ? windAt(C, p, t) : null, wd = C.pools.length || C.sluice.length ? water(C, p, t, wd0) : wd0;
  // 横の動き（C.drive = すべり台のような、自分で決める動き。C.drift = 床のかたむきで流される速さ）
  if (free) {
    if (C.drive) C.drive(p, mx, mz, fast, dt, t); else if (p.sld && p.ground && p.sf0) {   // 急なすべり台: 勝手にすべり下りる。左右によけられる
      const q = p.sf0, k = q.sld, f = [q.f[0] * k, q.f[1] * k], r = [q.r[0] * k, q.r[1] * k], [to, tu] = q.tub ? tubGo(C, p, mx, mz, f, r, fast) : [(13.2 + (mx * f[0] + mz * f[1]) * 1.8) * (0.4 + 0.6 * fast), (mx * r[0] + mz * r[1]) * 7]; let vf = p.vx * f[0] + p.vz * f[1], vu = p.vx * r[0] + p.vz * r[1]; vf += clamp(to - vf, -10 * dt, 17 * dt); vu += clamp(tu - vu, -30 * dt, 30 * dt); p.vx = f[0] * vf + r[0] * vu; p.vz = f[1] * vf + r[1] * vu; let d = Math.atan2(p.vx, p.vz) - p.yaw; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; p.yaw += clamp(d, -9 * dt, 9 * dt);
    } else {
    let sp = P.RUN * fast; if (p.ground && p.slope) sp *= 1 - 0.35 * clamp((mx * p.slope.f[0] + mz * p.slope.f[1]) * p.slope.dy / p.slope.len, -0.3, 0.6);
    if (p.ice) sp = ml > 0.05 ? clamp(Math.hypot(p.vx, p.vz), sp, 12.5) : 0; let dr = !p.ground ? null : C.drift ? C.drift(p, t) : p.sf ? surf(p) : null; if (wd) dr = [(dr ? dr[0] : 0) + wd.x, (dr ? dr[1] : 0) + wd.z]; const tx = (dr ? mx * sp + dr[0] : mx * sp) - p.vx, tz = (dr ? mz * sp + dr[1] : mz * sp) - p.vz, d = Math.hypot(tx, tz), a = (p.ice ? (wd ? 12 : ml > 0.05 ? 9.5 : 2.2) : p.ground ? (ml > 0.05 ? P.ACC : P.DEC) : (ml > 0.05 || wd ? P.AIR : 4) * (p.kt > 0 ? 0.12 : 1)) * dt; if (d > 0) { const k = Math.min(1, a / d); p.vx += tx * k; p.vz += tz * k; }
    if (p.gt ? false : ml > 0.1 || wy !== null) { let da = (ml > 0.25 || wy === null ? Math.atan2(mx, mz) : wy) - p.yaw; da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI; p.yaw += clamp(da, -15 * dt, 15 * dt); } if (p.ground && p.sf && p.sf.dw) p.yaw += p.sf.dw * dt; }
    if (inp.jump && t - p.bt < LATE && t > p.bt) { p.vy += p.bv * (BOUNCE - 1); p.bt = -9; p.jb = 0; p.ev.push({ e: "jump", hi: 1 }); }   // きのこ: 少しおそく押しても、高くはねる
    else if (p.jb > 0 && p.coy > 0) { p.vy = P.JUMP * (p.tw ? TIE.JUMP : p.stk > 0 ? 0.6 : 1) + (p.sf0 ? Math.min(4.5, liftV(p.sf0, p)) : 0); p.ground = false; p.coy = p.jb = 0; p.jf = t; p.ev.push({ e: "jump" }); }
    else if (inp.jump && p.dj && !p.air2 && !p.ground) { p.vy = P.JUMP * 0.95; p.air2 = true; p.dived = false; p.jb = 0; p.ev.push({ e: "jump", two: 1 }); }
    else if (p.db > 0 && !p.dived) { if (ml > 0.2 && !C.drive) p.yaw = Math.atan2(mx, mz); const f = fwd(p.yaw), sp2 = C.drive ? Math.hypot(p.vx, p.vz) + 1.2 : P.DIVE * (0.5 + 0.5 * fast); p.vy = p.ground ? P.DIVE_UP + (p.sf0 ? Math.min(4.5, liftV(p.sf0, p)) : 0) : Math.max(Math.min(p.vy, P.DIVE_AIR), P.DIVE_AIR); p.vx = f[0] * sp2; p.vz = f[1] * sp2; p.ground = false; p.dived = true; p.coy = p.jb = p.db = 0; p.st = "dive"; p.stT = 0; p.ev.push({ e: "dive" }); }
  } else if (!(C.drag && C.drag(p, dt, t)) && p.ground) {
    const fr = p.st === "frz" ? 1.1 : p.ice ? 2.5 : p.st === "slide" ? 17 : p.st === "up" ? 30 : 9, sv = p.sf ? surf(p) : still, x = p.vx - sv[0], z = p.vz - (p.sf ? sv[1] : 0), v = Math.hypot(x, z), k = v > 0 ? Math.max(0, 1 - fr * dt / v) : 0; if (p.sf) { p.vx = sv[0] + x * k; p.vz = sv[1] + z * k; } else { p.vx *= k; p.vz *= k; }
    if (p.st === "tumble" && p.slope) { const g = P.G * 0.62 * p.slope.dy / p.slope.len; p.vx -= p.slope.f[0] * g * dt; p.vz -= p.slope.f[1] * g * dt; }
  }
  // 進める
  if (p.ice && p.slope && p.ground) { const g = P.G * 0.42 * p.slope.dy / p.slope.len * dt; p.vx -= p.slope.f[0] * g; p.vz -= p.slope.f[1] * g; }   // 氷の坂は、下へすべる
  const h0 = p.ground; if (!p.ground) p.vy = Math.max(p.vy - P.G * (C.grav || 1) * (p.vy < 0 && p.st !== "out" ? p.fallK : 1) * dt, -26);
  if (wd && wd.top !== null) { const w = clamp((wd.top - p.y) * 2.4, -5, 8.5); if (p.ground && w > 1) { p.ground = false; p.slope = p.sf = null; p.vy = Math.max(p.vy, 0); } if (!p.ground) { p.vy += clamp(w - p.vy, -52 * dt, 64 * dt); if (p.st === "dive" || (p.st === "tumble" && p.stT > 0.45)) { p.st = "run"; p.stT = 0; } p.dived = p.air2 = false; } }   // 上昇気流: 決まった高さまで、ふわっと持ち上げる
  if (p.wat !== null) swimY(p, dt);
  p.x += (p.vx + p.cx) * dt; p.z += (p.vz + p.cz) * dt; p.y += (p.ground ? 0 : p.vy) * dt; if (p.ground) p.dist += Math.hypot(p.vx, p.vz) * dt;
  if (p.others && t > 0) for (const o of p.others) { if (o === p.tw) continue; const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz); if (d < 0.85 && d > 1e-3 && Math.abs(p.y - o.y) < 1.1) { const k = (0.85 - d) * Math.min(1, dt * 3.5) / d; p.x += dx * k; p.z += dz * k; } }   // 人どうしは、ゆっくり押し合うだけ
  walls(C, p, lying); if (C.bumps.length || C.press.length || C.lamps.length) gimTouch(C, p, t); if (C.g5t) gim5Touch(C, p, t); if (C.touch) C.touch(p, t);
  hitMovers(p, mv, lying, C.kick || 1);
  if (C.ban.length && p.ground && (p.st === "run" || p.st === "up") && p.safe <= 0) for (const b of C.ban) if (!b.mine &&(b.by !== p.pid || t > b.t + 1.2) && !(b.k >= 0 && C.van[b.k] <= t) && Math.abs(b.y - p.y) < 0.6 && (b.x - p.x) ** 2 + (b.z - p.z) ** 2 < 0.42) { p.vx *= 0.85; p.vz *= 0.85; p.vy = 4; p.ground = false; p.slope = null; p.sf = null; p.st = "tumble"; p.stT = 0; p.hits++; p.ev.push({ e: "slip", id: b.id }); break; }
  if (C.ban.length) mineTick(C, p, t);
  if (p.st === "out") return p;
  // 床
  const fl = floorAt(C, p.x, p.z, p.y + P.STEP);
  if (h0 && p.ground) { if (fl && fl.h >= p.y - 0.35) { if (C.drive) p.gvy = clamp((fl.h - p.y) / dt, -8, 6); p.y = fl.h; p.slope = fl.q.dy ? fl.q : null; } else { p.ground = false; p.vy = C.drive ? p.gvy : 0; p.slope = null; } }
  else if (fl) { const rise = fl.q.dy ? (p.vx * fl.q.f[0] + p.vz * fl.q.f[1]) * fl.q.dy / fl.q.len : 0; if (p.y <= fl.h && p.vy <= rise + liftV(fl.q, p) + 0.01) land(p, fl); }
  p.sf = p.ground && fl && (fl.q.vel || fl.q.belt || fl.q.dw || fl.q.cross || fl.q.see) ? fl.q : null; p.ice = p.ground && fl && fl.q.ice || p.slk > 0 ? 1 : 0; if (p.ground && fl) { p.sld = fl.q.sld ? 1 : 0; p.sf0 = fl.q; }
  if (p.ground && fl && fl.q.crumb !== undefined && t >= 0 && p.st !== "out" && t - C.cr[fl.q.crumb] >= CRUMB.BACK) p.ev.push({ e: "crumb", i: fl.q.crumb, t });
  // ジャンプ台: 乗ると高く跳ぶ。きのこ（k.up）は、着地に合わせてジャンプを押すと、もっと高い
  if (p.ground && C.pads.length && t > 0 && t < C.tEnd && p.st !== "tumble" && !p.fin) for (let i = 0; i < C.pads.length; i++) { const k = C.pads[i]; if ((p.x - k.x) ** 2 + (p.z - k.z) ** 2 > k.r * k.r || Math.abs(p.y - k.y) > 0.35) continue; const hi = k.up && t - p.jt < EARLY; p.vy = hi ? k.vy * BOUNCE : k.vy; p.bt = k.up && !hi ? t : -9; p.bv = k.vy; p.jt = -9; p.ground = false; p.slope = p.sf = null; p.st = "run"; p.stT = 0; p.dived = p.air2 = false; p.coy = p.jb = 0; p.ev.push({ e: "tramp", i, k: hi ? 2 : 1, pad: 1, hi }); break; }
  // 状態の進み
  if (p.st === "dive" && p.ground) { p.st = "slide"; p.stT = 0; }
  if (p.st === "slide" && p.stT > P.SLIDE * p.upK) { p.st = "up"; p.stT = 0; }
  if (p.st === "tumble" && p.ground && p.stT > P.TUMBLE * p.tumbleK && !(p.flat === 2 && underPress(C, p))) { p.st = "up"; p.stT = 0; p.safe = P.SAFE; }
  if (p.st === "up" && p.stT > P.UP * p.upK) { p.st = "run"; p.stT = 0; }
  if (p.st === "frz") { p.yaw += p.fw * dt * Math.max(0, 1 - p.stT / FRZ); if (inp.jump) { p.stT += 0.14; p.ev.push({ e: "shiver" }); } if (p.stT > FRZ * p.tumbleK) { p.st = "run"; p.stT = 0; p.jb = 0; p.safe = P.SAFE; if (p.ground) { p.vy = 4.4; p.ground = false; p.slope = p.sf = null; } p.ev.push({ e: "thaw" }); } }   // 氷づけ: 時間がたつと、氷が割れてとび出す
  coins(C, p, t);
  // 待合室の広場: ふちに見えない壁（待っているあいだは落ちない）
  if (C.kind === "plaza") { if (Math.abs(p.x) > 12.4) { p.x = Math.sign(p.x) * 12.4; p.vx = 0; } if (Math.abs(p.z) > 10.4) { p.z = Math.sign(p.z) * 10.4; p.vz = 0; } }
  // 消える床: 踏んだ床を知らせる。いちばん下から落ちたら終わり
  if (C.kind === "floor") {
    if (p.ground && fl) { p.lv = fl.L; p.tile = fl.k; if (t >= 0 && p.safe <= 0 && stepTile(C, fl.k, t)) p.ev.push({ e: "tile", k: fl.k, t: Math.max(0, t) }); if (C.tiles[fl.k].sp && t > 0 && t < C.tEnd && p.st !== "tumble" && !p.fin && !C.frozen) { p.vy = TILE.UP; p.ground = false; p.st = "run"; p.stT = 0; p.dived = p.air2 = false; p.coy = p.jb = 0; p.ev.push({ e: "tramp", i: fl.k, k: 2, sp: 1 }); } }
    if (p.y < C.outY) { if (p.bal && lift(C, p, t)) return p; p.st = "out"; p.stT = 0; p.falls++; p.dead = true; lose(p); p.ev.push({ e: "fall" }); }
    return p;
  }
  if (C.g3) gim3Post(C, p, t, dt, fl);
  if (C.post && C.post(p, t, dt, fl)) return p;
  if (C.mode === "live") { if (p.y < C.outY) fallOut(C, p, t); return p; }
  if (C.mode === "race") along(C, p, t, fl); return p;
}
// コイン（磁石があると遠くまで届く）。k.v = 1 → 100、5 → 500、10 → 1000、50 → 5000
function coins(C, p, t) { C.coins.forEach((k, i) => { if (!p.got.has(i) && (k.t0 === undefined || (t >= k.t0 && t < k.t1))) { if (k.at) k.p = k.at(t); const dy = k.p[1] - (p.y + 0.6), r = (k.v > 1 ? 1.15 : 0.9) + (p.mag ? P.MAG : 0); if ((k.p[0] - p.x) ** 2 + (k.p[2] - p.z) ** 2 + dy * dy < r * r) { p.got.add(i); const v = Math.round(k.v * 10 * p.coinK) * 10; p.coins += v; p.risk += v; p.ev.push({ e: "coin", i, v }); } } }); }
function along(C, p, t, fl) {
  // 進んだ距離・チェックポイント・落下・ゴール（C.track = 道のりを自分で出すステージ、C.sunk = 落ちたかどうかを自分で決めるステージ）
  if (p.mvk && p.mvk.k === "gun") return p;   // 大砲で飛んでいる間の道のりは、gim5.js が決める
  const g = (C.track && C.track(p, fl)) || progress(C, p.x, p.y, p.z, p.rt); p.rt = g.rt || 0; p.s = g.s; if (p.ground || p.mvk || !C.alts) p.maxS = Math.max(p.maxS, g.s);   // 落ちながら、となりの道に近づいただけでは、進んだことにしない
 
  if (p.bal && p.ground && p.st === "run") { const f = floorAt(C, p.x, p.z, p.y + 0.3, -0.7); if (f && f.q.kind !== "rail" && !f.q.nolg) p.lg = [p.x, f.h, p.z]; }
  if (p.ground) for (let i = p.cp + 1; i < C.cps.length; i++) if (g.s >= C.cps[i].s - 0.5) { p.cp = i; p.ev.push({ e: "cp", i }); }
  p.gy = g.y; if (p.ground || p.mvk) p.gh = p.y; if (C.sunk ? C.sunk(p, t) : p.y < g.y - P.DROP || (C.up && p.y < C.cps[p.cp].p[1] - C.up)) { if (p.bal && lift(C, p, t)) return p; p.st = "out"; p.stT = 0; p.falls++; lose(p); p.ev.push({ e: "fall" }); }   // C.up = 登るステージで、旗よりこれだけ下へ落ちたらもどす
  if (!p.fin && g.s >= C.goalS && p.y > g.y - 0.3) { p.fin = Math.max(t, 0.001); p.ev.push({ e: "goal" }); }
  return p;
}
// 復活バルーン: 落ちた所から、さっきいた所（消える床では、いちばん近い残っている床）へ、ふわっと戻す
function lift(C, p, t) {
  let to = p.lg; if (C.save) to = C.save(p, t); else if (C.kind === "floor") { to = null; for (let L = C.lv.length - 1; L >= 0; L--) { let b = 1e9; C.tiles.forEach((q, k) => { if (q.L !== L || C.van[k] < t + 3) return; const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (d < b) { b = d; to = [q.x, q.y, q.z]; } }); if (to) break; } } if (!to) return false;
  p.bal = false; p.st = "bal"; p.stT = 0; p.from = [p.x, p.y, p.z]; p.to = to; p.vx = p.vy = p.vz = 0; p.ground = false; p.slope = null; p.ci = -1; p.ev.push({ e: "bal" }); return true;
}
function balloon(p, dt) { p.stT += dt; const k = Math.min(1, p.stT / P.BAL_T), e = k * k * (3 - 2 * k); for (const [n, i] of [["x", 0], ["y", 1], ["z", 2]]) p[n] = p.from[i] + (p.to[i] - p.from[i]) * e; p.y += Math.sin(k * Math.PI) * 1.6; if (k >= 1) { p.st = "run"; p.stT = 0; p.safe = 1.5; p.vy = 0; p.dived = p.air2 = false; } }
function land(p, fl) { const v = p.vy; p.y = fl.h; p.vy = 0; p.ground = true; p.dived = p.air2 = false; p.slope = fl.q.dy ? fl.q : null; if (v < -3) p.ev.push({ e: "land", v: -v }); if (p.st === "tumble" && v < -4 && !p.flat) { p.ground = false; p.vy = -v * 0.32; } }
const beneath = (q, p) => { const [v, u] = local(q, p.x, p.z); return v > 0 && v < q.len && Math.abs(u) < q.w / 2 && p.y < q.y - q.th * 0.5; };   // 落ちてくる物の真下にいる（横へ押し出さず、つぶす）
function walls(C, p, lying) {
  const H = lying ? P.LOW : P.H;
  for (const q of C.pieces) if (!q.off && (p.x - q.x) ** 2 + (p.z - q.z) ** 2 < q.rr) wallBox(p, q, H); for (const q of C.blocks) if (q.pr && (p.st === "tumble" || (q.fall && p.safe <= 0 && beneath(q, p)))) continue; else if ((p.x - q.x) ** 2 + (p.z - q.z) ** 2 < q.rr) wallBox(p, q, H);
  gates(C, p);
}
function wallBox(p, q, H) { if (q.rc && p.y > q.y - 1) return; const [v, u] = local(q, p.x, p.z), hw = q.w / 2; if (v < -P.R || v > q.len + P.R || Math.abs(u) > hw + P.R) return; const cv = clamp(v, 0, q.len), top = q.y + q.dy * cv / q.len; if (top <= p.y + P.STEP || top - q.th >= p.y + H) return;
    if (p.y < top - q.th * 0.5 && v > 0 && v < q.len && Math.abs(u) < hw - 0.3 && p.vy > 0) { p.vy = 0; p.y = Math.min(p.y, top - q.th - H); return; }   // 下から頭をぶつけた
    let nv = 0, nu = 0; const dv = v < q.len / 2 ? v + P.R : q.len + P.R - v, du = hw + P.R - Math.abs(u); if (du <= dv) nu = Math.sign(u || 1) * du; else nv = (v < q.len / 2 ? -1 : 1) * dv;
    const px = q.f[0] * nv + q.r[0] * nu, pz = q.f[1] * nv + q.r[1] * nu, l = Math.hypot(px, pz) || 1; p.x += px; p.z += pz; const vn = (p.vx * px + p.vz * pz) / l; if (vn < 0) { const b = p.st === "tumble" ? 1.35 : 1; p.vx -= px / l * vn * b; p.vz -= pz / l * vn * b; } if (q.vel) { const s = (q.vel[0] * px + q.vel[1] * pz) / l, n = (p.vx * px + p.vz * pz) / l; if (n < s) { p.vx += px / l * (s - n); p.vz += pz / l * (s - n); } } }
function gates(C, p) {
  if (p.gate && p.gate.bx) { p.x = clamp(p.x, -p.gate.bx, p.gate.bx); p.z = clamp(p.z, -p.gate.bz, p.gate.bz); } else if (p.gate && p.gate.r) { const d = Math.hypot(p.x, p.z); if (d > p.gate.r) { p.x *= p.gate.r / d; p.z *= p.gate.r / d; } } else if (p.gate) { const [v] = local(p.gate.q, p.x, p.z); if (v > p.gate.v - P.R) { const k = p.gate.v - P.R - v; p.x += p.gate.q.f[0] * k; p.z += p.gate.q.f[1] * k; } }   // スタート前の柵
  for (const s of C.poles) { if (s.off) continue; const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), m = s.r + P.R; if (d < m && d > 1e-4 && p.y < s.y + s.h && p.y > s.y - 1) { const k = (m - d) / d, vn = (p.vx * dx + p.vz * dz) / d; p.x += dx * k; p.z += dz * k; if (vn < 0) { p.vx -= dx / d * vn; p.vz -= dz / d * vn; } } }
  for (const s of C.spins) { const dx = p.x - s.p[0], dz = p.z - s.p[2], d = Math.hypot(dx, dz), m = s.pole + P.R; if (d < m && p.y < s.p[1] + s.h && p.y > s.p[1] - 1) { const k = d > 1e-4 ? (m - d) / d : 0; p.x += d > 1e-4 ? dx * k : m; p.z += dz * k; const n = d > 1e-4 ? [dx / d, dz / d] : [1, 0], vn = p.vx * n[0] + p.vz * n[1]; if (vn < 0) { p.vx -= n[0] * vn; p.vz -= n[1] * vn; } } }
}
// m.thru = 転んでいる人の上は通りすぎる（雪玉）、m.fling = 飛ばす向き、kick = 飛ばす強さ
function hitMovers(p, mv, lying, kick) {
  const H = lying ? P.LOW : P.H;
  for (const m of mv) {
    if (m.thru && (p.st === "tumble" || p.safe > 0)) continue; const R = m.r + P.R; if (Math.min(m.a[0], m.b[0]) - R > p.x || Math.max(m.a[0], m.b[0]) + R < p.x || Math.min(m.a[2], m.b[2]) - R > p.z || Math.max(m.a[2], m.b[2]) + R < p.z || Math.min(m.a[1], m.b[1]) - R > p.y + H || Math.max(m.a[1], m.b[1]) + R < p.y) continue;
    const a = [p.x, p.y + P.R, p.z], b = [p.x, p.y + Math.max(P.R + 0.001, H - P.R), p.z], [s, u] = closest(a, b, m.a, m.b), mx = i => m.a[i] + (m.b[i] - m.a[i]) * u, dx = p.x - mx(0), dy = a[1] + (b[1] - a[1]) * s - mx(1), dz = p.z - mx(2), d = Math.hypot(dx, dy, dz); if (d >= R || d < 1e-6) continue;
    const n = [dx / d, dy / d, dz / d], vo = [0, 1, 2].map(i => m.va[i] + (m.vb[i] - m.va[i]) * u), push = R - d; if (m.cap) { const l = Math.hypot(...vo); if (l > m.cap) for (let i = 0; i < 3; i++) vo[i] *= m.cap / l; } const vn = vo[0] * n[0] + vo[1] * n[1] + vo[2] * n[2];
    p.x += n[0] * push; p.z += n[2] * push; if (n[1] > 0.3 || (!p.ground && n[1] < 0)) p.y += n[1] * push;
    if ((vn > 1.4 || m.hot) && !m.soft && p.st !== "tumble" && p.safe <= 0 && m.to) { p.hits++; const l = Math.hypot(m.to[0] - p.x, m.to[2] - p.z); fly(p, m.to, 1.1 + l * 0.022, 5 + l * 0.1, { gold: 1 }); p.ev.push({ e: "gold", i: m.i }); return;   // 金の槌: つぶれずに、ずっと先まで飛ぶ（得をするので、盾も使わない）
    } else if ((vn > 1.4 || m.hot) && !m.soft && p.st !== "tumble" && p.safe <= 0 && !guard(p)) {   // ふっとぶ: しかけの進む向きへ（m.soft = 押すだけ）
      let hx = vo[0] + n[0] * vn * 0.6, hz = vo[2] + n[2] * vn * 0.6; const l = Math.hypot(hx, hz) || 1, big = m.k === "hammer" || m.k === "shaft" || !!m.big, sp = (big ? clamp(Math.hypot(...vo) * 0.95, 6.5, 11) : clamp(Math.hypot(...vo) * 0.9, 4.5, 7.5)) * kick * p.kbK; hx /= l; hz /= l; if (m.fling) [hx, hz] = m.fling(p); if (m.hot) { const l2 = Math.hypot(n[0], n[2]) || 1, q = Math.hypot(n[0], n[2]) < 0.2; hx = q ? -Math.sin(p.yaw) : n[0] / l2; hz = q ? -Math.cos(p.yaw) : n[2] / l2; }
      p.vx = hx * sp; p.vz = hz * sp; p.vy = big ? 5.6 : 4.8; p.ground = false; p.slope = null; p.st = "tumble"; p.stT = 0; p.dived = false; p.flat = m.k === "hammer" ? 1 : 0; p.yaw = Math.atan2(-hx, -hz); p.hits++; p.ev.push({ e: "hit", k: m.k, i: m.i, v: Math.hypot(...vo) });
    } else {   // おされるだけ
      const rel = (p.vx - vo[0]) * n[0] + (p.vy - vo[1]) * n[1] * (p.ground ? 0 : 1) + (p.vz - vo[2]) * n[2]; if (rel < 0) { const b = 1; p.vx -= n[0] * rel * b; p.vz -= n[2] * rel * b; if (!p.ground) p.vy -= n[1] * rel; }
      if (n[1] > 0.6 && !p.ground) { p.coy = P.COYOTE; p.dived = false; }
    }
  }
}
// 画面がわで使う: 時間切れまでの残り
export const clone = p => Object.assign({}, p, { got: new Set(p.got), ev: [], mvk: p.mvk && { ...p.mvk } });

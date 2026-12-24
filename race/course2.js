// 作りこんだ12ステージの並べ方（画面なしで動く）。しかけの動きは gim.js と sim.js、見た目は parts2.js・scene4.js
// 決まり: 全部ゴールまで走るレース。コースごとに、そこにしか出ないしかけを4つ以上持たせて、区間ごとに遊びを変える（同じ遊びを続けない）。コインは合わせて 25。文字の注意は出さない
import { P, rng, fwd, rgt, posOf, local, boxFloor, finish, pathAt } from "./sim.js";
import { base, track, shuffle, box } from "./course.js";
import { FAKE } from "./gim.js";
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, FLAT = { dy: 0, len: 1, f: [0, 1], r: [1, 0] };
const LOW = () => [{ a: 0, h: 0.5 }, { a: Math.PI, h: 0.5 }], MIX = () => [{ a: 0, h: 0.5 }, { a: Math.PI, h: 0.5 }, { a: Math.PI / 2, h: 1.34, high: 1 }];
// ---------- 道具（course.js の track に足す） ----------
function kit(kind, name, seed, o = {}) {
  const C = base(kind, name, "race", seed, 180, { bumps: [], winds: [], press: [], slabs: [], beams: [], lamps: [], tubes: [], ...o }), rnd = rng(seed), T = track(C), c = T.c, PH = () => rnd() * TAU; let nCr = 0;
  return Object.assign(T, {
    C, rnd, PH,
    first(w = 12, o) { const st = T.road(13, 0, w, o); C.startLine = 9.5; C.start = { q: st, v: 6.2 }; T.cp(st, 6.2); return st; },
    // 四角い広場。deg = 曲がる角度
    sq(deg = 0, l = 13, o) { const q = T.road(l, 0, l, o); T.cp(q, 1.5); if (deg) T.turn(q, deg); return q; },
    top(x, y, z, v = 1) { C.coins.push({ p: [x, y, z], v }); },   // 場所を直に決めるコイン
    here(len = 1, w = 9) { return { x: c.x, y: c.y, z: c.z, a: c.a, len, w, dy: 0, f: fwd(c.a), r: rgt(c.a) }; },
    // 段: 跳んで上がる（1.5m まで跳べる）
    step(h) { C.path.push([c.x, c.y, c.z]); c.y += h; },
    branch(u, fn) { const s = { ...c }, P = C.path, r = rgt(c.a); C.path = []; c.x += r[0] * u; c.z += r[1] * u; fn(); C.path = P; Object.assign(c, s); },
    // 分かれ道: main = [横, しかけ]（道のりはこちら）、side = [横, しかけ]（近道や大きいコイン）
    fork(len, main, side, { l0 = 10, l1 = 12, w = 17, dy = 0 } = {}) { const L = T.road(l0, 0, w); T.cp(L, 2.5); T.branch(side[0], side[1]); const s = { ...c }, r = rgt(c.a); C.path.push([c.x, c.y, c.z]); const k = { x: c.x, z: c.z, a: c.a, len, i0: C.path.length - 1 }; c.x += r[0] * main[0]; c.z += r[1] * main[0]; main[1](); C.path.push([c.x, c.y, c.z]); k.i1 = C.path.length; (C.fks = C.fks || []).push(k); Object.assign(c, s); T.go(len, dy); const O = T.road(l1, 0, w); T.cp(O, 2.5); return O; },
    // 動かない丸い島: hub = 切り株（きのこ）、isle = 岩（月）
    hub(R, deg = 0, o = { hub: 1 }) { const f = fwd(c.a), q = { x: c.x + f[0] * (R - 0.8), y: c.y + 0.04, z: c.z + f[1] * (R - 0.8), R, dw: 0, a: c.a, own: 1, ...o }; C.discs.push(q); C.path.push([c.x, c.y, c.z], [q.x, c.y, q.z]); if (o.hub) C.cps.push({ p: [q.x - f[0] * (R - 2.4), q.y, q.z - f[1] * (R - 2.4)], a: c.a, w: Math.min(R * 1.1, 7) }); c.a += deg * Math.PI / 180; c.x = q.x; c.z = q.z; T.go(R - 0.8); return q; },
    // 風: side = 1/-1（横風。右へ/左へ）, "head" 向かい風
    gust(q, v0, v1, side, { pow = 3.4, T: per = 4.6, on = 2.7, ph = rnd(), sh } = {}) { const p = posOf(q, v0), f = fwd(q.a), r = rgt(q.a), k = side === "head" ? -1 : 1, d = typeof side === "string" ? [f[0] * k, f[1] * k] : [r[0] * side, r[1] * side], y = q.y + (q.dy || 0) * v0 / q.len, y2 = q.y + (q.dy || 0) * v1 / q.len; C.winds.push({ x: p[0], z: p[2], a: q.a, len: v1 - v0, w: q.w + 3, y0: Math.min(y, y2), y1: Math.max(y, y2), d, pow, T: per, on, ph, sh, side, ya: y, yb: y2, hw: q.w / 2 }); },
    // 上昇気流・UFOの光（look: "ufo"）
    draft(gap, up, { r = 2.7, T: per = 0, on = 0, ph = rnd(), look } = {}) { const y = c.y; T.go(gap, up); C.path.push([c.x, c.y, c.z]); const w = { up: 1, x: c.x, z: c.z, r, y0: y, top: c.y, T: per, on, ph, look }; C.winds.push(w); return w; },
    press(q, v, u, w, { len = 3.2, T: per = 3.2, ph = rnd(), hi = 3.8 } = {}) { const p = posOf(q, v - len / 2, u), by = q.y + q.dy * (v + (q.dy > 0 ? len / 2 : -len / 2)) / q.len, b = { x: p[0], y: by, z: p[2], a: q.a, len, w, dy: 0, th: 2, kind: "press", pr: 1 }; C.blocks.push(b); C.press.push({ b, by, T: per, ph, hi, ici: kind === "ice" ? 1 : 0 }); C.marks.push({ q, v, u, w: w - 0.2, len: len - 0.2 }); },
    // 押し出す壁: k = 1 右の壁から / -1 左の壁から
    slab(q, v, k, { w = 3.2, T: per = 3.5, ph = rnd(), h = 2.3, L } = {}) { const D = 3.6, r = rgt(q.a), p = posOf(q, v, k * (q.w / 2 + 0.25 + D)), a = Math.atan2(-k * r[0], -k * r[1]), b = { x: p[0], y: p[1] + h, z: p[2], a, len: D, w, dy: 0, th: h + 0.5, kind: "slab" }; C.blocks.push(b); C.slabs.push({ b, bx: p[0], bz: p[2], L: L || q.w * 0.72, T: per, ph, h }); },
    bump(q, v, u, { r = 1, side = 0, T: per = 4.4, ph = 0, h = 1.25, look, pow } = {}) { const p = posOf(q, v, u), g = rgt(q.a); C.bumps.push({ x: p[0], y: p[1], z: p[2], r, h, look, pow, a: q.a, mv: side ? { d: [g[0] * side, g[1] * side], T: per, ph } : null }); },
    // フリッパー: 道のわきから、パタンと道をはらう
    flip(q, v, k, per = 3.4, ph = rnd(), R = q.w * 0.45) { const th = t => { const e = t / per + ph, m = e - Math.floor(e); return m < 0.4 ? 0.42 : m < 0.5 ? 0.42 - 0.2 * Math.sin((m - 0.4) / 0.1 * Math.PI / 2) : m < 0.59 ? 0.22 + 2.1 * (m - 0.5) / 0.09 : m < 0.66 ? 2.32 : 2.32 - 1.9 * sm((m - 0.66) / 0.34); }; C.spins.push({ p: posOf(q, v, k * (q.w / 2 - 0.4)), arms: [{ a: 0, h: 0.5 }], R, pole: 0.45, h: 1.1, flip: 1, cap: 9, w: 0, ph: 0, ang: t => q.a + k * th(t), wt: t => k * (th(t + 0.004) - th(t - 0.004)) / 0.008 }); },
    beam(q, v, { lo = 0.45, hi = 3, T: per = 3.4, ph = rnd() } = {}) { const a = posOf(q, v, -q.w / 2), b = posOf(q, v, q.w / 2); C.beams.push({ a: [a[0], a[2]], b: [b[0], b[2]], y: a[1], lo, hi, T: per, ph, f: fwd(q.a) }); },
    // 見回るUFOの光: 横に A、前後に B
    lamp(q, v, u, { A = 4, B = 0, T: per = 6, ph = PH(), r = 2.3 } = {}) { C.lamps.push({ q, v, u, A, B, T: per, ph, r }); },
    // 時計でゆれる板: 道の向き / tilt = 横にかたむく板
    see(gap, len, w, { A = 1.2, T: per = 5.2, ph = PH(), u = 0 } = {}) { T.go(gap); return T.road(len, 0, w, { kind: "see", own: 1, nolg: 1, th: 0.6, see: { A, T: per, ph }, u }); },
    tilt(gap, len, w, { A = 1.3, T: per = 4.8, ph = PH(), u = 0, see } = {}) { T.go(gap); const f = fwd(c.a), r = rgt(c.a), q = { x: c.x + f[0] * len / 2 + r[0] * (w / 2 + u), y: c.y, z: c.z + f[1] * len / 2 + r[1] * (w / 2 + u), a: c.a + Math.PI / 2, len: w, w: len, dy: 0, th: 0.6, kind: "see", own: 1, nolg: 1, tilt: 1, see: see || { A, T: per, ph } }; C.pieces.push(q); const pt = () => C.path.push([c.x + r[0] * u, c.y, c.z + r[1] * u]); pt(); T.go(len); pt(); return q; },
    // つり床: dir = "f" 前後 / "s" 左右。ひもの長さ L、角 A まで
    swing(gap, { len = 4.6, w = 5, L = 8, A = 0.34, dir = "f", T: per = 4.4, ph = PH() } = {}) { T.go(gap); const n = dir === "f" ? fwd(c.a) : rgt(c.a), s = Math.sin(A) * L; return T.road(len, 0, w, { kind: "mv", th: 0.7, mv: { L, A, n, d: [n[0] * s, 0, n[1] * s], T: per, ph } }); },
    // 丸太: 回る丸太の橋 / 道を横切る丸太の列
    log(gap, len, sp, { w = 2.8, rc = 2 } = {}) { T.go(gap); return T.road(len, 0, w, { kind: "log", own: 1, cross: sp, rc }); },
    rollers(n, w, sp) { const L = []; for (let i = 0; i < n; i++) { L.push(T.road(1.7, 0, w, { kind: "roller", own: 1, belt: sp(i) })); T.go(0.18); } return L; },
    // 回る筒の上を、輪から輪へ: rg = [[12 に分けた中身, 回る速さ], …]
    tube(rg, { R = 11, W = 3.3 } = {}) { T.go(0.35); const o = { x: c.x, y: c.y, z: c.z, a: c.a, f: fwd(c.a), r: rgt(c.a) }, k = { o, m: rg.length, W, R, rg: rg.map(([s, w]) => ({ s, w, ph: PH() })) }; C.tubes.push(k); C.path.push([c.x, c.y, c.z]); T.go(rg.length * W); C.path.push([c.x, c.y, c.z]); T.go(0.35); return k; },
    // くずれる石: rows × cols
    crumbs(rows, cols, { S = 2.4, W = S, g = 0.14, hole, dy = 0 } = {}) { const L = []; for (let i = 0; i < rows; i++) { T.go(g, dy); for (let j = 0; j < cols; j++) { if (hole && hole(i, j)) continue; L.push(T.road(S, 0, W, { u: (j - (cols - 1) / 2) * (W + g), side: 1, kind: "crumb", own: 1, nolg: 1, th: 0.8, crumb: nCr++ })); } C.path.push([c.x, c.y, c.z]); T.go(S); C.path.push([c.x, c.y, c.z]); } T.go(g); return L; },
    // 流れてくる壁: 平らな道 q の v0 から L の長さを、同じ間で。壁 = { p: [[左はし, 右はし, 上, 下], …], k 種類, zig, th }
    flow(q, v0, L, sp, W) { const p = posOf(q, v0), o = { x: p[0], y: p[1], z: p[2], a: q.a, f: fwd(q.a), r: rgt(q.a), w: q.w }, ph = rnd(); C.flows = C.flows || []; W.forEach((w, i) => { const g = { o, L, sp, T: L / sp, ph: ph + i / W.length, zig: w.zig && { ...w.zig, ph: PH() }, k: w.k, col: i, p: w.p, th: w.th || 0.9 }; C.flows.push(g); for (const [a, b, top, bot = 0] of w.p) C.pieces.push({ x: p[0], y: p[1] + top, z: p[2], a: q.a, len: g.th, dy: 0, w: b - a, th: top - bot, kind: "blk", own: 1, nolg: 1, off: true, run: { g, x: (a + b) / 2, h: top } }); }); },
    wall(q, v, u, len, w, h, look = 1) { C.blocks.push({ ...box(q, v, u, len, w, h), look }); },
    spinOn(d, w, arms, R) { C.spins.push({ p: [d.x, d.y, d.z], w, ph: PH(), arms: arms(), R: R || d.R - 0.9, pole: 0.45, h: 2 }); },
    rock(q, o) { const n0 = C.rolls.length; T.rolls(q, { rnd, ...o }); for (const b of C.rolls.slice(n0)) { b.look = o.look; if (o.hl) { b.hl = o.hl; b.us = [0]; } } },
    // きのこ: 今の所から 前へ v、右へ u、上へ y
    mush(v, u, y, R, vy, side = 0, ph = PH()) { const f = fwd(c.a), r = rgt(c.a), q = { x: c.x + f[0] * v + r[0] * u, y: c.y + y, z: c.z + f[1] * v + r[1] * u, R, dw: 0, a: c.a, own: 1, mush: 1 }; if (side) q.mv = { d: [r[0] * side, 0, r[1] * side], T: 5.4, ph }; q.pad = { x: q.x, y: q.y, z: q.z, r: R, vy, own: 1, up: 1 }; C.discs.push(q); C.pads.push(q.pad); return q; },
  });
}

// ========== 1 ハンマー坂 ==========
// いろんなハンマーと、回る棒・ベルト・円盤・動く床。いちばん「なんでもあり」のコース
function hammer(seed) {
  const T = kit("hammer", "ハンマー坂", seed), { C, rnd, PH, c } = T; T.first();
  const cross = (q, L, d = 1.9, A = 0.58) => { const p = PH(); L.forEach(([v, per], i) => T.hammer(q, v, { A, T: per, ph: p + i * d + rnd() * 1.1 })); };
  const lanes = (q, v, n, per, sp = 3.3) => { const p = PH(), o = shuffle([...Array(n).keys()], rnd); for (let i = 0; i < n; i++) T.hammer(q, v, { u: (i - (n - 1) / 2) * sp, along: true, A: 0.6, T: per, ph: p + o[i] * TAU / n }); };
  const A = T.road(31, 5.6, 9.6, { rail: true }); cross(A, [[8, 3.6], [16, 3.4], [24.5, 3.2]]); T.coin(A, 16, 3); T.coin(A, 24.5, -3);
  // 列をえらぶ縦ふり → 回る棒 → もう1列
  T.step(1.05); { const q = T.road(37, 0, 14.6); T.cp(q, 1.5); lanes(q, 7.5, 4, 3.1); T.spin(q, 18.5, { R: 6.2, w: 1.35, ph: PH(), arms: MIX() }); lanes(q, 30, 4, 2.9); T.coin(q, 7.5, 4.95); T.coin(q, 18.5, 1.5); T.coin(q, 18.5, -1.5); T.coin(q, 30, -4.95); T.step(1.05); T.sq(90); }
  // 下へ流れるベルトの坂: ハンマーの波
  { const q = T.road(36, 5.4, 8.6, { belt: -2.1, rail: true }), n = 6, per = 2.8, p = PH(); for (let i = 0; i < n; i++) T.hammer(q, 5 + 5.3 * i, { A: 0.58, T: per, ph: p - TAU / per * 5.3 * i / 4 }); T.coin(q, 10.3, 3); T.coin(q, 26.2, -3); }
  // 回る円盤2枚。間の橋にハンマー、2枚目には棒
  { const q = T.road(6, 0, 9); T.cp(q, 1.8); T.disc(6.2, 0.95); const J = T.road(6.4, 0, 6); T.hammer(J, 3.2, { A: 0.58, T: 2.9, ph: PH() }); const K = T.disc(6.2, -1.05); T.spinOn(K, 1.2, LOW); T.top(K.x + 1.4, K.y + 0.7, K.z); T.top(K.x - 1.4, K.y + 0.7, K.z); T.sq(-90); }
  // 階段: 1段ずつ跳んで上がる
  { const p = PH(); for (let i = 0; i < 5; i++) { T.step(1.0); const q = T.road(5.6, 0, 9); T.hammer(q, 3.4, { A: 0.58, T: 3.1 - i * 0.07, ph: p + i * 2.2 }); if (i === 1 || i === 3) T.coin(q, 3.4, i === 1 ? 3 : -3); } }
  // 巨大ハンマー
  T.step(1.0); { const q = T.road(45, 6, 16); T.cp(q, 1.5); const p = PH(); [12, 24, 36].forEach((v, i) => T.hammer(q, v, { A: 0.5, T: 4.6 - i * 0.12, ph: p + i * 1.7, s: 1.85 })); T.coin(q, 18, 6.2); T.coin(q, 30, -6.2, true); }
  // 分かれ道: 左 = ハンマー4つの道 / 右 = 細い道に大きいコイン
  T.fork(28, [-5, () => cross(T.road(28, 0, 7.2), [[6, 2.9], [14, 2.8], [22, 2.7]], 1.5)], [5.2, () => { const q = T.road(28, 0, 1.5, { kind: "stone" }); T.coin(q, 14, 0, true); }]);
  // 横に動く床の上を、ハンマーが通る
  { const h = T.here(26, 5.6); T.movers(3, { gap: 2.1, len: 5.4, w: 5.6, side: 2.2, T: 5.8, ph: PH(), step: 1.2 }); T.hammer({ ...h, w: 10 }, 12, { A: 0.5, T: 3.4, ph: PH() }); C.marks.pop(); T.sq(90); }
  // 最後の坂: はさみうち → 縦ふりの列
  { const q = T.road(44, 9.4, 10, { rail: true }); T.cp(q, 1.2); const p = PH(); for (const [i, v] of [[0, 9], [1, 20]]) for (const k of [0, 1]) T.hammer(q, v + k * 2.7, { A: 0.56, T: 2.9 - i * 0.12, ph: p + i * 2 + k * Math.PI }); lanes(q, 34, 3, 2.7); T.coin(q, 15.5, 3.4); T.coin(q, 34, -3.3); }
  T.step(1.05); return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 3 はずれ扉 ==========
// 広い扉の列が10。当たりの数はだんだん減る。通れる扉は、ときどき一瞬だけすき間が光る。列と列の間は、毎回ちがうしかけ
// 向きはまっすぐのまま（扉の見た目と自動操作が、まっすぐの前提）
export const DOOR = { W: 2.2, POST: 0.4, H: 3.9, T: 0.4, N: 9, ROOM: 3.2 };
function doors(seed) {
  const T = kit("doors", "はずれ扉", seed), { C, rnd } = T, D = DOOR, U = D.W + D.POST, W = D.N * U + D.POST; T.first(W); C.doors = []; C.rowN = []; let row = 0;
  // n = 扉の数、good = 当たりの数、coin = コイン部屋の中身（0 = 部屋なし）
  const doorRow = (n, good, coin) => {
    const len = 14, q = T.road(len, 0, W, { rail: true }); T.cp(q, 1.4); const v = len - D.ROOM - D.T - 1.1, y = q.y, type = shuffle([...Array(n)].map((_, i) => i < good ? 1 : i === good && coin ? 2 : 0), rnd), per = 3 + rnd() * 0.5, ph = rnd() * per; let k = 0;
    for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * U, p = posOf(q, v, u); C.doors.push({ x: p[0], y, z: p[2], a: q.a, f: fwd(q.a), r: rgt(q.a), len: D.T, w: D.W, h: D.H, type: type[i], row, i, T: per, ph: type[i] === 1 ? ph + per / good * k++ : 0, q, v, u });
      if (type[i] === 2) { for (const s of [-1, 1]) C.blocks.push({ ...box(q, v + D.T, u + s * (D.W + 0.2) / 2, D.ROOM, 0.2, D.H * 0.62), room: 1 }); C.blocks.push({ ...box(q, v + D.T + D.ROOM - 0.2, u, 0.4, D.W + 0.4, D.H * 0.62), room: 1 }); if (coin > 2) T.coin(q, v + 2.3, u, true); else for (const s of [-1, 1]) T.coin(q, v + 2.4, u + s * 0.5); } }
    for (let i = 0; i <= n; i++) C.blocks.push({ ...box(q, v, (i - n / 2) * U, D.T, D.POST, D.H + 0.5), post: 1 });
    const h = n * U / 2 + D.POST / 2, w = W / 2 - h + 2.6; for (const s of [-1, 1]) C.blocks.push({ ...box(q, v, s * (h + w / 2), D.T, w, D.H + 0.5), wing: 1 });   // はみ出して回りこめないように
    C.rowN.push(n); row++;
  };
  const lane = (L, B) => { C.path.push([T.c.x, T.c.y, T.c.z]); B.forEach((b, i) => { const w = W / B.length; T.road(L, 0, w - 0.5, { u: (i - (B.length - 1) / 2) * w, side: 1, belt: b }); }); T.go(L); C.path.push([T.c.x, T.c.y, T.c.z]); };
  doorRow(7, 3, 0); T.road(13, 2.6, W, { rail: true }); doorRow(9, 3, 2);
  { const q = T.road(18, 0, 8.4); T.punches(q, [[3.5, 1], [7.2, -1], [10.9, 1], [14.6, -1]], { T: 2.8, ph: rnd(), step: 0.27 }); T.coin(q, 9, 0); }   // パンチ通り
  doorRow(7, 2, 5); { const v = T.here(16); lane(16, [3.2, -2.4, 3.2, -2.4, 3.2]); T.coin(v, 8, -4.75); T.coin(v, 8, 4.75); }   // 前へ流れる列と、もどす列。列をえらぶ
  doorRow(9, 3, 0); { const c = T.blinks(5, { ph: rnd() }); C.coins.push({ p: posOf(c[4], 1.5, 0, 0.7), v: 1 }); }   // 点滅する橋
  doorRow(7, 2, 2); { const q = T.road(7, 0, 14); T.cp(q, 1.4); for (const u of [-5.2, -2.6, 0, 2.6, 5.2]) T.pad(q, 5.6, u, 15.2, 1.28); T.top(q.x, q.y + 4.4, q.z + 10); T.go(5, 1.6); }   // ジャンプ台で大きなすき間をこえる
  doorRow(9, 2, 0); { const q = T.road(26, -7, 13, { rail: true, belt: 2.4 }); T.punches(q, [[7, -1], [13, 1], [19, -1]], { T: 2.6, ph: rnd(), step: 0.36 }); T.coin(q, 13, -3.6); }   // 下りの速いベルトに、横からパンチ
  doorRow(9, 2, 5); T.movers(3, { gap: 2.1, len: 5, w: 5.6, side: 3.4, T: 5.6, ph: T.PH(), step: 1.2 });   // 横に動く床
  doorRow(7, 1, 2); { const q = T.road(17, 2.6, 10, { belt: -2.4, rail: true }); T.punches(q, [[6, 1], [12, -1]], { T: 2.7, ph: rnd(), step: 0.5 }); T.coin(q, 9, 3.4); }   // 逆向きのベルト
  doorRow(9, 2, 0); doorRow(9, 1, 2); // 最後は、つづけて2列
  C.rows = row; C.open = new Float64Array(C.doors.length).fill(Infinity);   // 開いた時刻（みんな同じ。後ろの人は開いた扉を通れる）
  C.glint = (d, t) => d.type !== 1 ? 0 : (((t + d.ph) % d.T) + d.T) % d.T < 0.42 ? 1 : 0;
  C.touch = (p, t) => {
    let hit = -1; for (let i = 0; i < C.doors.length; i++) {
      const d = C.doors[i]; if (d.z < p.z - 5) continue; if (d.z > p.z + 5) break; if (C.open[i] <= t || Math.abs(d.z - p.z) + Math.abs(d.x - p.x) > 6) continue; const [v, u] = local(d, p.x, p.z); if (Math.abs(u) > d.w / 2 || v < -P.R - 0.04 || v > d.len + P.R || p.y > d.y + d.h || p.y < d.y - 1) continue;
      if (d.type) { hit = i; if (p.door !== i) { if (p.door < 0) { p.vx *= 0.62; p.vz *= 0.62; } p.ev.push({ e: "door", i, t, k: d.type }); } continue; }
      const vn = p.vx * d.f[0] + p.vz * d.f[1], front = v < d.len / 2, k = (front ? -P.R : d.len + P.R) - v; p.x += d.f[0] * k; p.z += d.f[1] * k; if (front ? vn <= 0 : vn >= 0) continue; p.vx -= d.f[0] * vn; p.vz -= d.f[1] * vn;
      if (front && vn > 0.5 && p.safe <= 0 && p.st !== "tumble") { p.vx = -d.f[0] * 4.6; p.vz = -d.f[1] * 4.6; p.vy = 4.2; p.ground = false; p.slope = null; p.st = "tumble"; p.stT = 0; p.dived = false; p.yaw = Math.atan2(d.f[0], d.f[1]); p.hits++; p.ev.push({ e: "hit", k: "door", i, v: 6 }); }
    }
    p.door = hit;
  };
  T.road(12, 0, W, { rail: true }); return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 11 大風車 ==========
// 空にうかぶ、回る巨大な羽根と大車輪。その間を、横風・上昇気流・向かい風がつなぐ
function wind(seed) {
  const T = kit("wind", "大風車", seed), { C, PH, c, rnd } = T, N = C.nodes = []; let last = null;   // nodes = 自動操作のための順番
  const plat = q => { last = null; N.push({ k: "plat", q }); return q; }, stop = l => { const q = T.road(l, 0, 9); T.cp(q, 1.5); return plat(q); };
  const fan = (R, n, w, { gap = 0.45, dy = 0, hub = 2.6, bw = 3 } = {}) => {
    const e = [c.x, c.z]; T.go(gap, dy); const f = fwd(c.a), x = c.x + f[0] * R, z = c.z + f[1] * R, ph = last && last.n === n ? 2 * c.a + Math.PI - last.ph : PH();   // となりの羽根とは、かみ合う歯車のように、ちょうど向かい合う時がある
    for (let i = 0; i < n; i++) C.pieces.push({ x, y: c.y, z, a: 0, len: R - hub + 0.5, dy: 0, w: bw, th: 0.6, kind: "fan", own: 1, nolg: 1, fan: { x, z, w, ph: ph + i * TAU / n, r0: hub - 0.5 }, bi: i });
    C.discs.push({ x, y: c.y + 0.02, z, R: hub, dw: w, a: 0, own: 1, fanhub: { R, n, bw, ph, w } }); C.path.push([c.x, c.y, c.z], [x, c.y, z]); N.push({ k: "fan", x, y: c.y, z, R, n, w, ph, hub, a: c.a, e }); T.go(2 * R); C.path.push([c.x, c.y, c.z]); last = { n, ph, w }; };
  // 大車輪: 手前で乗って、てっぺんのむこうで降りる
  const wheel = (R, m, w) => { const f = fwd(c.a), L = 2.8, d = 0.35 + L / 2 + R, x = c.x + f[0] * d, z = c.z + f[1] * d, y = c.y, ph = PH(); for (let i = 0; i < m; i++) C.pieces.push({ x, y, z, a: c.a, len: L, dy: 0, w: 4.8, th: 0.5, kind: "whl", own: 1, nolg: 1, whl: { x, y, z, R, w, ph: ph + i * TAU / m } }); (C.whls = C.whls || []).push({ x, y, z, a: c.a, R, m, w, ph }); C.path.push([c.x, y, c.z], [x - f[0] * R, y, z - f[1] * R]); N.push({ k: "whl", x, y, z, R, m, w, ph, a: c.a, e: [c.x, c.z] }); T.go(d + 0.6 * R + L / 2 + 1.8, 0.8 * R); last = null; };
  plat(T.first(11)); fan(7.5, 4, 0.48); stop(8);
  // 横風の坂: 羽根が回りだしたら、もうすぐ吹く
  { const q = T.road(32, 5.6, 9); T.gust(q, 3, 13, 1, { ph: 0.1 + rnd() * 0.3 }); T.gust(q, 18, 29, -1, { ph: 0.6 + rnd() * 0.3 }); T.coin(q, 8, -3.4); T.coin(q, 23, 3.4); plat(T.sq(90, 12)); }
  fan(8, 3, -0.52); fan(8, 3, 0.52); T.top(c.x, c.y + 0.7, c.z); stop(8);
  // 上昇気流2本で高い所へ → 向かい風の坂（干し草のかげで休む）
  T.draft(4.2, 4.6); T.top(c.x, c.y + 0.7, c.z); T.draft(6.3, 2.6); T.top(c.x, c.y + 0.7, c.z); T.go(4.6, -1.4); T.sq(-90, 12);
  { const H = T.road(38, 5.6, 10, { rail: true }), hay = [[9.5, -2.6], [18, 2.6], [26.5, -2.6], [33.5, 2.4]]; for (const [v, u] of hay) T.wall(H, v, u, 1.5, 3, 1.7); T.gust(H, 3, 37, "head", { pow: 5.1, T: 5.4, on: 3.1, sh: hay.map(([v, u]) => [v - 3 - 3.4, v - 3, u - 1.7, u + 1.7]) }); T.coin(H, 8.4, -2.6); T.coin(H, 25.4, -2.6); stop(9); }
  wheel(6, 8, 0.4); stop(9); fan(13, 4, -0.3, { hub: 3.8, bw: 3.6 }); plat(T.sq(90, 12));
  // 細い石の道に、左右の風
  { const D = T.road(26, 0, 3.8, { kind: "stone" }); [[3, 10, 1], [15, 23, -1]].forEach(([a, b, s], i) => T.gust(D, a, b, s, { pow: 3.1, T: 4.2, on: 2.1, ph: i * 0.45 + rnd() * 0.12 })); T.coin(D, 12.5, 0); stop(9); }
  // 2枚羽根の2つと、風にのって飛ぶ気流の列
  fan(8, 2, 0.6); fan(8, 2, -0.6); stop(8);
  T.draft(4.6, 2, { r: 2.5 }); T.draft(5.6, 0.2, { r: 2.4, T: 4.2, on: 3 }); T.top(c.x, c.y + 0.7, c.z, 5); T.draft(5.6, 0.2, { r: 2.5 }); T.go(4.4, -1.7);
  { const q = T.road(27, 5, 9); T.cp(q, 1.4); T.gust(q, 5, 14, -1, { ph: rnd() }); T.gust(q, 17, 26, 1, { ph: rnd() }); T.coin(q, 15.5, 0); }
  // コイン: 羽根のまん中（通り道）と、外がわの輪（回り道）
  N.filter(q => q.k === "fan").forEach((q, i) => { T.top(q.x, q.y + 0.75, q.z); if (i === 3) { const r = rgt(q.a); T.top(q.x + r[0] * (q.R - 1.2), q.y + 1, q.z + r[1] * (q.R - 1.2), 5); } });
  C.sunk = p => p.y < pathAt(C, p.s).p[1] - (p.ground ? 99 : p.sf ? 12 : 6);   // かごに乗っている間は、下を回っても落ちたことにしない
  const Z = T.road(16, 0, 14); plat(Z); return T.end(Z, 4.5);
}

// ========== 12 ブロック工場 ==========
// 流れてくる壁・落ちてくるプレス・横へ流れるベルト・昇降台・歯車
function press(seed) {
  const T = kit("press", "ブロック工場", seed), { C, rnd, c, PH } = T, p0 = rnd(); T.first();
  const gate = (hw, u, g = 2.5, o = {}) => { const X = hw + 0.5 + (o.zig ? o.zig.A : 0); return { k: "gate", p: [[-X, u - g / 2, 2.4], [u + g / 2, X, 2.4]], ...o }; }, low = hw => ({ k: "low", th: 0.6, p: [[-hw - 0.5, hw + 0.5, 0.85]] }), high = hw => ({ k: "high", th: 0.6, p: [[-hw - 0.5, hw + 0.5, 2.4, 1.24]] }), half = (hw, s) => ({ k: "half", th: 0.7, p: s > 0 ? [[-hw - 0.5, 0, 0.85], [0, hw + 0.5, 2.4]] : [[-hw - 0.5, 0, 2.4], [0, hw + 0.5, 0.85]] });
  const A = T.road(30, 4.6, 9, { rail: true }); [8, 16, 24].forEach((v, i) => T.press(A, v, 0, 7.8, { T: 3.4, ph: p0 + i * 0.36 })); T.coin(A, 12, 3); T.coin(A, 20, -3); T.sq(90);
  // 流れてくる壁の通り: すき間・低い壁（跳ぶ）
  { const q = T.road(48, 0, 9); T.cp(q, 1.2); T.flow(q, 3, 43, 3.3, [gate(4.5, -2.4), low(4.5), gate(4.5, 2.4), gate(4.5, -0.4), low(4.5)]); T.coin(q, 15, 3.4); T.coin(q, 24, 0); T.coin(q, 31, -3.4); T.coin(q, 39, 3.4); }
  // 昇降台を3つ
  T.sq(-90, 11); { const p = PH(); for (let i = 0; i < 3; i++) { T.go(2, 1.0); const r = T.road(4.8, 0, 5, { kind: "mv", th: 0.8, mv: { d: [0, 1.5, 0], T: 4.8, ph: p + i * 2.1 } }); if (i === 1) T.coin(r, 2.4, 0); } T.go(2, 0.8); }
  // 左右こうごのプレス
  { const D = T.road(33, 0, 9.8), p1 = rnd(); T.cp(D, 1.2); [5.5, 12, 18.5, 25].forEach((v, i) => { for (const k of [-1, 1]) T.press(D, v, k * 2.45, 4.6, { len: 3.6, T: 3, ph: p1 + (k > 0 ? 0.5 : 0) + i * 0.17 }); }); T.coin(D, 12, 2.4); T.coin(D, 25, -2.4); }
  // 横へ流れるベルト: まん中にプレス
  [2.7, -2.9, 3, -3.1].forEach((s, i) => { const q = T.road(8.5, 0, 8.8, { kind: "flat", cross: s, own: 1 }); if (i % 2) T.press(q, 4.2, 0, 5.4, { T: 3.1 }); else T.coin(q, 4.2, i ? 3 : -3); }); T.sq(90);
  // 歯車の円盤2枚。間にプレス
  T.disc(6.2, 1.1); { const J = T.road(6.4, 0, 6); T.press(J, 3.2, 0, 6, { len: 3, T: 2.9 }); const K = T.disc(6.2, -1.1); T.top(K.x, K.y + 0.7, K.z - 2.6); T.top(K.x, K.y + 0.7, K.z + 2.6); }
  // 分かれ道: 逆向きのほそいベルト＋プレス（大きいコイン）/ 流れてくる壁
  T.fork(32, [-4.6, () => { const q = T.road(32, 0, 7.6); T.flow(q, 1.5, 29, 3.1, [gate(3.8, -1.9, 2.4), high(3.8), gate(3.8, 1.9, 2.4)]); }], [5.3, () => { const q = T.road(32, 0, 2.6, { belt: -2.4 }); T.press(q, 9, 0, 2.6, { T: 2.7 }); T.press(q, 22, 0, 2.6, { T: 2.7 }); T.coin(q, 15.5, 0, true); }]);
  { const q = T.road(6, 0, 12); T.turn(q, -90); }
  // 最後: 3列のプレスの波 → 横に動くすき間の壁
  { const G = T.road(35, 6.6, 9.6, { belt: -1.3 }), p2 = rnd(); T.cp(G, 1.2); [7, 15, 23, 30.5].forEach((v, i) => [-1, 0, 1].forEach(k => T.press(G, v, k * 3.15, 3.05, { len: 3.4, T: 3.2, ph: p2 + ((k + 1 + i * 2) % 3) / 3 }))); T.coin(G, 15, -3.1); T.coin(G, 23, 3.1); }
  { const q = T.road(36, 0, 9.6), z = { A: 1.6, T: 3 }; T.cp(q, 1.2); T.flow(q, 3, 31, 3.6, [gate(4.8, 0.6, 2.7, { zig: z }), half(4.8, 1), gate(4.8, -1, 2.7, { zig: z }), half(4.8, -1)]); T.coin(q, 19, 0, true); }
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 13 見えない道 ==========
// 谷の上のマス目。本物の床は1本道だけで、にせものは踏むと落ちる（みんな同じ）。本物は、踏むと色がつく。にせものは、近づくとかすかにゆれる
// マス目とマス目の間は、つり床・岩登り・落石の坂
function swing(seed, n = 4) {
  const T = kit("swing", "見えない道", seed), { C, rnd, c, PH } = T, S = 2.6; T.first(); C.fld = []; let k0 = 0;
  const field = (nx, nz) => {
    T.road(3, 0, nx * S); C.path.push([c.x, c.y, c.z]); const F = { x: c.x, y: c.y, z: c.z, a: c.a, f: fwd(c.a), r: rgt(c.a), nx, nz, S, k0, real: new Uint8Array(nx * nz), rr: (Math.hypot(nz, nx) * S + 2) ** 2, way: [] }; C.fld.push(F); k0 += nx * nz;
    for (let w = 0; w < (n < 3 ? 2 : 1); w++) { let i = Math.floor(rnd() * nx), last = 0; for (let j = 0; j < nz; j++) { F.real[j * nx + i] = 1; if (!w) F.way.push([j, i]); if (j === nz - 1) break; let m = j ? [0, 1, 1, 2][Math.floor(rnd() * 4)] : 0, d = last && rnd() < 0.6 ? last : rnd() < 0.5 ? -1 : 1; if (i + d * m < 0 || i + d * m >= nx) d = -d; last = m ? d : 0; for (; m > 0; m--) { i += d; F.real[j * nx + i] = 1; if (!w) F.way.push([j, i]); } } }
    T.go(nz * S); C.path.push([c.x, c.y, c.z]); T.road(3, 0, nx * S); return F; };
  // コイン: 本物の床の上（道をたしかめた人のごほうび）と、渡ったあとの広場
  const fc = (F, L) => L.forEach(([k, v]) => { const [j, i] = F.way[Math.floor(k * (F.way.length - 1))], p = posOf(F2(F), (j + 0.5) * S, (i - (F.nx - 1) / 2) * S, v > 1 ? 1 : 0.75); C.coins.push({ p, v }); }), F2 = F => ({ ...F, len: 1, dy: 0 });
  fc(field(7, 6), [[0.35, 1], [0.8, 1]]);
  // 前後にゆれるつり床を2つ
  { const p = PH(); T.swing(3.2, { ph: p }); T.swing(5.9, { ph: p + Math.PI }); T.go(3.2); T.sq(90); }
  // 岩の足場を、じぐざぐに登る
  for (let i = 0; i < 6; i++) { T.go(1.9, 0.95); const q = T.road(3.6, 0, 3.8, { kind: "stone", u: i ? [-1.5, 1.5][i % 2] : 0 }); if (i === 2 || i === 4) T.coin(q, 1.8, 0); } T.go(2, 0.7);
  fc(field(7, 5), [[0.3, 1], [0.75, 1]]); T.sq(-90);
  // 落石の坂
  { const q = T.road(34, 6.4, 9.6, { rail: true }); T.rock(q, { sp: 7.2, r: 1.1, every: 1.7, look: "rock" }); T.coin(q, 12, 3.2); T.coin(q, 24, -3.2); }
  // 分かれ道: つり床3つ（大きいコイン）/ 左右にゆれるつり床
  T.fork(30, [-4.8, () => { const p = PH(); for (let i = 0; i < 4; i++) { const q = T.swing(i ? 2.3 : 2.2, { dir: "s", A: 0.3, L: 8, T: 5, ph: p + i * 1.2 }); if (i === 1 || i === 2) T.coin(q, 2.3, 0); } }], [5.4, () => { const p = PH(); for (let i = 0; i < 3; i++) { const q = T.swing(i ? 5.8 : 3.4, { len: 3.6, w: 3.2, A: 0.34, L: 8, T: 4, ph: p + i * Math.PI }); if (i === 1) T.coin(q, 1.8, 0, true, 1.5); } }]);
  fc(field(8, 7), [[0.3, 1], [0.6, 1], [0.85, 1]]); T.sq(90);
  // いちばん奥: ゆれるつり床のすぐ先に、最後のマス目
  { const p = PH(); T.swing(2.1, { dir: "s", A: 0.32, ph: p, T: 4.8 }); T.swing(4.4, { A: 0.3, ph: p + 1, T: 4.4 }); T.go(3.2); }
  fc(field(8, 5), [[0.3, 1], [0.8, 5]]); { const q = T.road(26, 5, 9.6, { rail: true }); T.cp(q, 1.2); T.rock(q, { sp: 7.2, r: 1.1, every: 1.8, look: "rock" }); T.coin(q, 16, 3.2); }
  C.open = new Float64Array(k0).fill(Infinity);   // その床が最初に踏まれた時刻
  C.cell = (F, x, z, m = 0) => { const dx = x - F.x, dz = z - F.z, v = dx * F.f[0] + dz * F.f[1], u = dx * F.r[0] + dz * F.r[1], hw = F.nx * S / 2; if (v < -m || v > F.nz * S + m || Math.abs(u) > hw + m) return -1; return clamp(Math.floor(v / S), 0, F.nz - 1) * F.nx + clamp(Math.floor((u + hw) / S), 0, F.nx - 1); };
  C.solid = (F, k, t) => F.real[k] || C.open[F.k0 + k] + FAKE > t;
  C.mid = (F, k) => posOf(F2(F), (Math.floor(k / F.nx) + 0.5) * S, (k % F.nx - (F.nx - 1) / 2) * S);
  const REAL = { ...FLAT }, LIE = { ...FLAT, nolg: 1 };
  C.fl = (x, z, y, m) => { let b = boxFloor(C, x, z, y, m); for (const F of C.fld) { if ((x - F.x) ** 2 + (z - F.z) ** 2 > F.rr || F.y > y || (b && b.h > F.y)) continue; const k = C.cell(F, x, z, m); if (k >= 0 && C.solid(F, k, C.t)) b = { h: F.y, q: F.real[k] ? REAL : LIE, hid: F.k0 + k }; } return b; };
  C.post = (p, t, dt, fl) => { if (p.ground && fl && fl.hid !== undefined && t > 0 && C.open[fl.hid] > t) p.ev.push({ e: "step", i: fl.hid, t, lie: fl.q === LIE }); return false; };
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 14 シーソー橋 ==========
// 乗った人の重さでかたむく板・時計でゆれる板・コマ・おもちゃの玉
function seesaw(seed) {
  const T = kit("seesaw", "シーソー橋", seed), { C, c, PH } = T;
  // 重さでかたむく板: 道の向き / roll = 横にかたむく。A = はしの高さがどれだけ動くか
  const see = (gap, len, w, { A = 1.6, roll = 0, u = 0, k = 1.5, v = 2, side = 0 } = {}) => { const o = { A, k, v, s: 0 }; if (roll) { if (!side) return T.tilt(gap, len, w, { u, see: o }); const n = C.path.length, q = T.tilt(gap, len, w, { u, see: o }); C.path.length = n; return q; } T.go(gap); const q = T.road(len, 0, w, { kind: "see", own: 1, nolg: 1, th: 0.6, see: o, u, side }); if (side) T.go(len); return q; };
  const mid = (q, v = 0, big) => { const p = posOf({ ...q, dy: 0 }, q.len / 2 + v, 0, big ? 1.4 : 1.1); C.coins.push({ p, v: big ? 5 : 1 }); };
  T.first(); mid(see(0.8, 9.5, 4.4)); see(0.9, 9.5, 4); T.go(0.9);
  // おもちゃの玉が転がる坂。板かべのかげで、やりすごす
  { const q = T.road(32, 5.6, 10, { rail: true }); T.cp(q, 1.2); T.rock(q, { sp: 6.6, r: 0.95, every: 1.7, look: "toy" }); for (const [v, u] of [[9, -2.7], [17, 2.7], [25, -2.7]]) T.wall(q, v, u, 0.7, 3.4, 1.7); T.coin(q, 7.4, -2.7); T.coin(q, 23.4, -2.7); T.sq(90); }
  // 横にかたむく大きな板。左右にずれているので、まっすぐ走ると片がわに乗ってしまう
  [2.2, -2.2, 2.4, -2.4].forEach((u, i) => { const q = see(1.4, 7, 8, { roll: 1, A: 2.9, u, k: 1.9 }); if (i % 2) mid(q, 3); }); T.go(1.1);
  // コマ: 速く回る丸い台を3つ
  { const q = T.road(7, 0, 9); T.cp(q, 1.5); [1.7, -1.9, 1.8].forEach((w, i) => { T.go(1.6, 0.15); const d = T.disc(4, w); d.top = 1; T.top(d.x, d.y + 0.7, d.z); T.go(0.8); }); T.go(0.8); T.sq(-90); }
  // ゆれる板の階段（時計で動く）
  { const p = PH(); for (let i = 0; i < 4; i++) { T.go(0, 0.95); T.see(1.3, 8.2, 5.6, { A: 1.2, T: 4.9, ph: p + i * 1.7 }); } T.go(1.3, 0.6); }
  // 2本の列: 左は大きな板、右は小さな板（大きいコイン）
  T.fork(31, [-4.6, () => { for (let i = 0; i < 3; i++) see(i ? 1.2 : 1.1, 8.8, 7.6, { roll: 1, A: 2.4, u: i % 2 ? -1.6 : 1.6 }); }], [5.4, () => { for (let i = 0; i < 5; i++) { const q = see(i ? 1.3 : 1.1, 5, 3.4, { roll: i % 2, A: 1.1, side: 1 }); if (i === 2) mid(q, 0, true); } }], { l0: 9, l1: 11 });
  // 小さな四角い板を、じぐざぐに
  [0, 2.4, -0.4, -2.6, 0.4, 2.4].forEach((u, i) => { const q = see(1.5, 4.2, 4.2, { roll: i % 2, A: 1.7, u, k: 2 }); if (i === 2 || i === 4) mid(q); }); T.go(1.5); T.sq(90);
  // 細い一本橋に、玉が横から転がってくる… の代わりに、ゆれる板とコマを交互に
  { const p = PH(); T.tilt(1.4, 8, 8, { A: 1.4, T: 4.6, ph: p }); T.go(1.4); const d = T.disc(4.4, -1.6); d.top = 1; T.top(d.x, d.y + 0.7, d.z); T.tilt(1.6, 8, 8, { A: 1.4, T: 4.6, ph: p + 2.2 }); T.go(1.4); const q = T.road(8, 0, 9); T.cp(q, 1.5); }
  // さいごは、みんなで乗る特大の板 → 玉の坂
  { const q = see(0.9, 16, 13, { roll: 1, A: 3, k: 0.95 }); mid(q, 4.6); mid(q, -4.6); mid(q, 0, true); T.go(1.0); const G = T.road(30, 6, 10, { rail: true }); T.cp(G, 1.2); T.rock(G, { sp: 7, r: 1.1, every: 1.6, look: "toy" }); T.coin(G, 14, 3.4); T.coin(G, 22, -3.4); }
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 15 きのこジャンプ ==========
// きのこではねる。その間に、転がる木の実・切り株・横切るいもむし。着地のしゅんかんにジャンプを押すと、もっと高くはねる
function kinoko(seed) {
  const T = kit("kinoko", "きのこジャンプ", seed), { C, c, PH } = T, fix = rng(77), mush = T.mush;   // fix = 並びは毎回同じ
  const gold = (q, big) => C.coins.push({ p: [q.x, q.y + (big ? 3.4 : 2.6), q.z], v: big ? 5 : 1 }), go = (len, dy) => { C.path.push([c.x, c.y, c.z]); T.go(len, dy); C.path.push([c.x, c.y, c.z]); }, M = 12.2;
  T.first();
  // 1. 大きなきのこの原っぱ: どこを通ってもいい
  { const rows = 4; for (let i = 0; i < rows; i++) for (const k of i % 2 ? [-1, 1] : [-1, 0, 1]) { const q = mush(3.6 + i * 6.1, k * (i % 2 ? 3 : 5.4) + (fix() - 0.5), (i % 3) * 0.5, 2.05, M); if (k === (i % 2 ? 1 : -1) && i > 0) gold(q); } go(3.6 + rows * 6.1 - 1.4, 0); T.hub(5, 90); }
  // 2. 木の実が転がる坂に、切り株
  { const q = T.road(34, 5.6, 9.6, { rail: true }); T.rock(q, { sp: 6.8, r: 0.9, every: 1.7, look: "nut" }); for (const [v, u] of [[8, -2.6], [15, 2.6], [22, -2.4], [28, 1.2]]) T.bump(q, v, u, { r: 1, h: 1.2, look: "stump" }); T.coin(q, 15, -2.6); T.coin(q, 22, 2.8); T.hub(5, -90); }
  // 3. 段々に高くなる塔: むらさきは高くはねる
  { let v = 3.4, y = 0; for (let i = 0; i < 4; i++) { const q = mush(v, 0, y, 2.4, 17.2); for (const s of [-1, 1]) mush(v + 0.4, s * 5.2, y + 0.6, 1.4, M); if (i === 2) gold(q, 1); v += 7.8; y += 3.1; } go(v - 2.4, y - 1.4); T.hub(5, 0); }
  // 4. 葉っぱの道を、いもむしが横切る
  { const q = T.road(34, 0, 8, { kind: "stone" }), p = PH(); T.cp(q, 1); [6, 12, 18, 24, 30].forEach((v, i) => T.bump(q, v, 0, { r: 1.05, side: 2.7, T: 3.6 - i * 0.1, ph: p + i * 1.9, h: 1.3, look: "worm" })); T.coin(q, 15, 0); T.coin(q, 27, 0); T.hub(5, 90); }
  // 5. 動くきのこ
  { const p = PH(); for (let i = 0; i < 4; i++) { const q = mush(3.7 + i * 6.2, 0, i * 0.3, 2.1, M, 2.8, p + i * 0.8); if (i === 1 || i === 3) gold(q); } go(3.7 + 4 * 6.2 - 1.6, 1); T.hub(5, 0); }
  // 6. 小さなきのこの近道（まん中）と、大きなきのこの回り道（左右）
  { for (let i = 0; i < 6; i++) { const q = mush(3.4 + i * 5.6, (i % 2 ? 1 : -1) * 0.7, 0.2, 1.15, 11.6); if (i === 3) gold(q, 1); } for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const q = mush(4.4 + i * 6.4, s * (6 + Math.sin(i / 4 * Math.PI) * 3.6), -0.3, 2.2, M); if (i === 2) gold(q); } go(3.4 + 6 * 5.6 - 0.9, 0); T.hub(5.4, -90); }
  // 7. 下へ大ジャンプ → 上へもどる
  { const Y = [0.4, -2.6, -5.4, -2.2, 1.2, 4.4], vy = [M, M, 17.2, 17.2, 17.2, 17.2]; Y.forEach((y, i) => { const w = i === 2 ? 2.7 : 2.1, q = mush(3.8 + i * 6.6, (i % 2 ? 1 : -1) * 1.5, y, w, vy[i]); mush(4.2 + i * 6.6, (i % 2 ? -1 : 1) * 4.4, y, 1.4, vy[i]); if (i === 1 || i === 4) gold(q); }); C.path.push([c.x, c.y, c.z]); const s = { ...c }; Y.forEach((y, i) => { const f = fwd(s.a), v = 3.8 + i * 6.6; C.path.push([s.x + f[0] * v, s.y + Math.min(y, 1), s.z + f[1] * v]); }); T.go(3.8 + 6 * 6.6 - 1.8, 4.6); C.path.push([c.x, c.y, c.z]); T.hub(5, 0); }
  // 8. さいご: 木の実といもむしの坂。わきのきのこで、はねて抜けてもいい
  { const q = T.road(40, 7.6, 10, { rail: true }), p = PH(); T.rock(q, { sp: 7, r: 0.95, every: 2, look: "nut" }); [11, 21, 31].forEach((v, i) => T.bump(q, v, 0, { r: 1.05, side: 3, T: 3.4, ph: p + i * 2.1, h: 1.3, look: "worm" })); T.coin(q, 11, 3.8); T.coin(q, 31, -3.8); }
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 16 ぐるぐるドラム ==========
// 川の上の丸太づくし。回る丸太の橋・道を横切る丸太・いかだ・大きな回る筒（輪ごとに、たがいちがいに回る）
function logs(seed) {
  const T = kit("logs", "ぐるぐるドラム", seed), { C, rnd, c, PH } = T; T.first();
  const A = T.road(30, 4.8, 8.8, { rail: true }); T.rock(A, { sp: 5.2, r: 0.38, every: 2.5, hl: 3.9, look: "log" }); T.coin(A, 13, 2.6, false, 1.5); T.coin(A, 22, -2.6, false, 1.5); T.sq(90, 11);
  // 1つ目の筒: 穴が少ない
  { const k = T.tube([[[0, 0, 0, 1, 0, 0, 4, 0, 0, 1, 0, 0], 0.3], [[0, 0, 4, 0, 0, 1, 0, 0, 0, 2, 0, 0], -0.32], [[0, 1, 0, 0, 0, 4, 0, 0, 3, 0, 0, 0], 0.34], [[0, 0, 0, 1, 0, 0, 0, 4, 0, 0, 1, 0], -0.36], [[0, 4, 0, 0, 0, 1, 0, 0, 0, 0, 2, 0], 0.36]]); T.top(...posOf({ ...k.o, len: 1, dy: 0 }, 8.2, 0, 0.8)); const q = T.road(8, 0, 9); T.cp(q, 1.5); }
  // 細い丸太の橋
  [2.2, -2.4].map((s, i) => T.log(i ? 1.2 : 0.7, 12, s)).forEach(q => T.coin(q, 6, 0, false, 0.8)); T.go(0.8); T.sq(-90, 11);
  // 道を横切る丸太: 進む向き・もどす向き
  { const L = T.here(30, 7.6); T.rollers(15, 7.6, i => i % 8 < 5 ? -2.7 : 3.4); T.coin(L, 7, -2.8); T.coin(L, 13, 2.8); T.coin(L, 19, -2.8); T.coin(L, 25, 2.8); T.road(6, 0, 9); }
  // 川を流れるいかだ
  T.movers(4, { gap: 2, len: 3.8, w: 5, side: 3, T: 5.6, ph: PH(), step: 1.5 }).forEach((q, i) => i % 2 && T.coin(q, 1.9, 0));
  // 分かれ道: 細い丸太（大きいコイン）/ 丸太が転がってくる坂
  T.fork(30, [-4.8, () => { const q = T.road(30, 3, 7.4, { rail: true }); T.rock(q, { sp: 5.4, r: 0.38, every: 2.3, hl: 3.1, look: "log" }); T.coin(q, 15, 2, false, 1.5); }], [5.2, () => { T.go(0, 1.4); T.log(0.6, 13.6, 1.5, { w: 2, rc: 1.4 }); T.go(0, 1.2); const q = T.log(1.2, 13.6, -1.7, { w: 2, rc: 1.4 }); T.coin(q, 7, 0, true); }], { dy: 3 });
  // 2つ目の筒: 長くて、穴とでっぱりが多い
  { const H = [[0, 1, 0, 4, 0, 1, 0, 0, 1, 0, 0, 2], [0, 0, 1, 0, 3, 0, 0, 1, 0, 4, 0, 1], [1, 0, 0, 2, 0, 0, 1, 0, 4, 0, 0, 1], [0, 0, 1, 0, 0, 4, 0, 1, 0, 0, 3, 0]]; const k = T.tube(Array.from({ length: 8 }, (_, i) => [H[i % 4], (i % 2 ? -1 : 1) * (0.34 + i * 0.012)])); for (const [v, n] of [[8.2, 1], [18.1, 5]]) T.top(...posOf({ ...k.o, len: 1, dy: 0 }, v, 0, n > 1 ? 1 : 0.8), n); const q = T.sq(90, 12); }
  // 最後: 逆向きの丸太の坂 → 転がる丸太
  { T.rollers(9, 8, () => -2.9); const q = T.road(34, 7, 9, { rail: true }); T.cp(q, 1.2); T.rock(q, { sp: 5.6, r: 0.38, every: 2.2, hl: 4, look: "log" }); T.coin(q, 17, 3, false, 1.5); T.coin(q, 26, -3, false, 1.5); }
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 17 ピンボール坂 ==========
// 3枚のピンボール台を、ばねで飛びうつる。はじく柱・フリッパー・鉄の玉・すべる柱・レーン
function pinball(seed) {
  const T = kit("pinball", "ピンボール坂", seed), { C, rnd, PH, c } = T; C.boards = [];
  // かべは、見えている手すりより高くまで効く（高くはじかれても、外へ落ちない）
  const tall = q => { for (const s of [-1, 1]) { const p = posOf(q, 0, s * (q.w / 2 + 0.1), 5); C.blocks.push({ x: p[0], y: p[1], z: p[2], a: q.a, len: q.len, dy: q.dy, w: 0.7, th: 6, kind: "wall", side: 1 }); } }, board = (len, dy, w, col, o) => { const q = T.road(len, dy, w, o); C.boards.push({ q, col }); tall(q); return q; };
  // 玉: 左右のかべではね返りながら転がる
  const balls = (Q, v0, v1, every, sp, r = 0.95, W = Q.w, u = 0) => { const a = posOf(Q, v0, u), q = { x: a[0], y: a[1], z: a[2], a: Q.a, len: v1 - v0, dy: Q.dy * (v1 - v0) / Q.len, w: W, f: fwd(Q.a), r: rgt(Q.a) }, n = Math.ceil(q.len / sp / every), ph = rnd(); for (let i = 0; i < n; i++) C.rolls.push({ q, r, sp, T: every * n, ph: ph + i / n, look: "steel", zig: { A: W / 2 - r - 0.4, k: 0.5 + rnd() * 0.45, us: Array.from({ length: 7 }, () => rnd() * 4) } }); };
  const spring = (w, n, up) => { const q = T.road(7, 0, w); T.cp(q, 1.4); for (let i = 0; i < n; i++) T.pad(q, 5.6, (i - (n - 1) / 2) * (w - 2.6) / (n - 1), 15.4, 1.62); T.go(4.8, up); return q; };
  T.first(18);
  // 1枚目: はじく柱の林 → フリッパーの門
  { const Q = board(66, 8, 18, 0); T.cp(Q, 1); for (let i = 0; i < 5; i++) for (const u of i % 2 ? [-6.6, -2.2, 2.2, 6.6] : [-4.4, 0, 4.4]) T.bump(Q, 7 + i * 6, u); T.coin(Q, 19, 2.2); T.coin(Q, 31, -2.2); const p = rnd(); [41, 49, 57].forEach((v, i) => { T.flip(Q, v, i % 2 ? 1 : -1, 3.4 - i * 0.12, p + i * 0.29); T.coin(Q, v + 4, i % 2 ? 6.6 : -6.6); }); }
  spring(18, 6, 1.2); { const q = T.road(16, 0, 16); T.cp(q, 4); T.turn(q, 90); }
  // 2枚目: 3つのレーン。すべる柱 / 玉 / 前へ流れる細いベルト
  { const L = 36, y0 = c.y, s = { ...c }, W = 16.4, D = 5; C.path.push([c.x, c.y, c.z]); const Q = { ...T.here(L, 5), dy: D }; const lane = (u, w, o) => { const q = T.road(L, D, w, { u, side: 1, ...o }); return q; };
    const a = lane(-5.7, 5, {}), b = lane(0, 5, {}), k = lane(5.7, 3.2, { belt: 2.6 }); C.boards.push({ q: a, col: 1 }, { q: b, col: 2 }); for (const u of [-2.85, 2.85]) { const p = posOf(Q, 0, u, 1.2); C.blocks.push({ x: p[0], y: p[1], z: p[2], a: Q.a, len: L, dy: D, w: 0.6, th: 2.4, kind: "wall", lane: 1 }); } for (const u of [-8.3]) { const p = posOf(Q, 0, u, 1.2); C.blocks.push({ x: p[0], y: p[1], z: p[2], a: Q.a, len: L, dy: D, w: 0.6, th: 2.4, kind: "wall", lane: 1 }); }
    const p = PH(); [6, 12, 18, 24, 30].forEach((v, i) => T.bump(a, v, 0, { r: 0.85, side: 1.5, T: 2.8, ph: p + i * 1.7 })); balls(b, 1, L - 1, 2.6, 6.4, 0.85); T.bump(b, 12, -1.6, { r: 0.6 }); T.bump(b, 23, 1.6, { r: 0.6 }); T.coin(a, 15, 0); T.coin(b, 9, 0); T.coin(b, 17, 0); T.coin(b, 28, 0); T.coin(k, 24, 0, true); [10, 19, 29].forEach((v, i) => T.bump(k, v, i % 2 ? 1.35 : -1.35, { r: 0.5, h: 1.2 }));
    T.go(L, D); C.path.push([c.x, c.y, c.z]); const q = T.road(9, 0, W); T.cp(q, 1.5); }
  // 穴を飛びこえて、動く台へ
  T.movers(3, { gap: 2.1, len: 5, w: 5.8, side: 2.6, T: 5.4, ph: PH(), step: 1.3 }).forEach((q, i) => i === 1 && T.coin(q, 2.5, 0)); { const q = T.road(16, 0, 18); T.cp(q, 1.5); T.turn(q, -90); }
  // 3枚目: すべる柱の列 → 玉の川 → ジャックポット
  { const Q = board(82, 11, 18, 3), p = PH(); T.cp(Q, 1); for (let i = 0; i < 4; i++) for (const k of [-1, 0, 1]) T.bump(Q, 7 + i * 5.8, k * 5.8, { r: 1.05, side: 2.6 * (i % 2 ? 1 : -1), T: 3.8 - i * 0.12, ph: p + i * 0.9 }); T.coin(Q, 15.7, 0); balls(Q, 30, 63, 2.4, 6.4); for (const [v, u] of [[37, -4.6], [37, 4.6], [45, 0]]) T.bump(Q, v, u, { r: 1.2 }); T.coin(Q, 43, 0); T.coin(Q, 52, 5); T.bump(Q, 59, 0, { r: 2, pow: 10 }); T.coin(Q, 54.8, 0, true); const f = rnd(); T.flip(Q, 69, -1, 3.8, f); T.flip(Q, 69, 1, 3.8, f + 0.5); T.coin(Q, 74, -5); T.coin(Q, 74, 5); T.cp(Q, 31); }
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 18 UFOライト ==========
// 重力の軽い月。見回るUFOの光に入ると、吸い上げられて、うしろへ放り出される。動かない光は、上へ運んでくれる
function moon(seed) {
  const T = kit("moon", "UFOライト", seed, { grav: 0.42 }), { C, rnd, c, PH } = T, isle = (R, deg) => T.hub(R, deg, { isle: 1 }); T.first();
  // 岩から岩へ、大きく跳ぶ
  for (let i = 0; i < 4; i++) { T.go(5.6, 0.5); const q = isle(3.4, [0, 28, -28, 0][i]); if (i) T.top(q.x, q.y + 2.8, q.z); } T.go(5.6, 0.4);
  // 見回るUFOの原っぱ
  { const q = T.road(40, 0, 16); T.cp(q, 1.8); T.lamp(q, 9, 0, { A: 5.4, T: 5.6, r: 2.4 }); T.lamp(q, 18, 0, { A: 5.4, B: 2, T: 6.4, r: 2.5 }); T.lamp(q, 27, 0, { A: 5.4, T: 5, r: 2.4 }); T.lamp(q, 34, 0, { A: 5.2, B: 1.6, T: 5.8, r: 2.4 }); T.coin(q, 13.5, 5); T.coin(q, 22.5, -5); T.coin(q, 31, 5); T.sq(90); }
  // 光の棒の通路
  { const D = T.road(36, 0, 8), p = rnd(); [6, 13, 20, 27, 33].forEach((v, i) => T.beam(D, v, { T: 4.4 - i * 0.12, ph: p + i * 0.3, hi: 3.5 })); T.coin(D, 9.5, 0); T.coin(D, 16.5, 0); T.coin(D, 30, 0); const q = T.road(8, 0, 10); T.cp(q, 1.8); }
  // 高い段だん（ふつうの重力では登れない高さ）
  for (let i = 0; i < 3; i++) { T.go(3.4, 2.1); const q = T.road(6.8, 0, 7.4, { kind: "stone", u: [-1.2, 1.2][i % 2] }); if (i === 1) T.coin(q, 3.4, 0); } T.go(3.4, 1.7); T.sq(-90);
  // UFOの光で上へ
  T.draft(4, 7, { r: 2.9, look: "ufo" }); T.top(c.x, c.y + 0.7, c.z); T.draft(6.8, 4.5, { r: 2.9, look: "ufo", T: 5, on: 4 }); T.top(c.x, c.y + 0.7, c.z); T.go(5, -1.6);
  // 分かれ道: 遠くの小さい岩（大きいコイン）/ 隕石の坂
  T.fork(38, [-4.8, () => { const q = T.road(38, 3, 7.8); T.rock(q, { sp: 7.4, r: 1.05, every: 1.6, look: "meteor" }); T.beam(q, 13, { hi: 3.6, T: 4 }); T.beam(q, 27, { hi: 3.6, T: 4 }); }], [5.6, () => { T.go(1.2, 0.8); for (let i = 0; i < 4; i++) { T.go(i ? 6.6 : 5, 0.5); const q = isle(1.8, 0); if (i === 2) T.top(q.x, q.y + 1.1, q.z, 5); } }], { dy: 3 });
  // 動く円ばん
  { const p = PH(); for (let i = 0; i < 3; i++) { T.go(5.6, 0.5); const r = rgt(c.a), q = T.road(4.8, 0, 5.2, { kind: "mv", th: 0.8, mv: { d: i === 1 ? [0, 1.8, 0] : [r[0] * 3, 0, r[1] * 3], T: 5.6, ph: p + i * 1.5 } }); i === 1 && T.coin(q, 2.4, 0, false, 2.6); } T.go(5.6, 0.4); T.sq(90); }
  // 最後: 隕石とUFOの坂
  { const G = T.road(46, 8.4, 12), n = C.rolls.length; T.rock(G, { sp: 7.4, r: 1.1, every: 2, look: "meteor" }); T.lamp(G, 12, 0, { A: 4, T: 5, r: 2.2 }); T.lamp(G, 25, 0, { A: 4, B: 2, T: 5.6, r: 2.3 }); T.lamp(G, 37, 0, { A: 4, T: 4.8, r: 2.2 }); T.coin(G, 18, 4); T.coin(G, 31, -4); T.coin(G, 41, 4, true); }
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 19 迷路の遺跡 ==========
// 押し出す壁・踏むと落ちる石・大きな石の玉。まん中に、部屋が 5×7 の迷路（扉を押して、開いた方へ進む。開かない扉もある。道は毎回かわる。行き止まりにはコイン）
export const MAZE = { S: 9, NX: 5, NZ: 7, H: 2.7, D: 2.4, T: 0.5 };
function ruins(seed) {
  const { S, NX, NZ, H, D, T: TH } = MAZE, T = kit("ruins", "迷路の遺跡", seed), { C, rnd, c } = T, W = NX * S; T.first();
  { const A = T.road(31, 4.8, 8.6), p = rnd(); [[7, 1], [13.5, -1], [20, 1], [26.5, -1]].forEach(([v, k], i) => T.slab(A, v, k, { ph: p + i * 0.29 })); T.coin(A, 13.5, 2.6); T.coin(A, 26.5, 2.6); T.sq(0, 11); }
  { const L = T.crumbs(8, 3, { hole: (i, j) => (i === 2 && j === 0) || (i === 4 && j === 2) || (i === 6 && j === 1) }); T.coin(L[7], 1.2, 0); T.coin(L[15], 1.2, 0); }
  // 迷路（向きはまっすぐのまま入る）
  { const q = T.road(9, 0, 3 * S); T.cp(q, 1.5); } C.path.push([c.x, c.y, c.z]); const z0 = c.z, y = c.y, s0 = C.path.length - 1, X = i => (i - (NX - 1) / 2) * -S, id = (i, j) => j * NX + i;   // 列 i は右へ進む（u = 右）
  C.pieces.push({ x: 0, y, z: z0, a: 0, len: NZ * S, dy: 0, w: W + 1, th: 1.2, kind: "flat", own: 1, deck: 1 }); T.go(NZ * S); C.path.push([c.x, c.y, c.z]);
  // 道をほる。答えの道が短すぎ・長すぎのときは、ほり直す（部屋の数で LEN の間）
  const N = NX * NZ, LEN = [11, 15]; let link, exit; for (let g0 = 0; g0 < 60; g0++) { link = Array.from({ length: N }, () => []); const seen = new Set(), dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]], st = [id(2, 0)]; seen.add(st[0]); while (st.length) { const k = st[st.length - 1], i = k % NX, j = Math.floor(k / NX), L = dirs.map(([a, b]) => [i + a, j + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < NX && b < NZ && !seen.has(id(a, b))); if (!L.length) { st.pop(); continue; } const [a, b] = L[Math.floor(rnd() * L.length)], q = id(a, b); seen.add(q); link[k].push(q); link[q].push(k); st.push(q); }
  for (let g = 0; g < 3; g++) { const i = Math.floor(rnd() * NX), j = 1 + Math.floor(rnd() * (NZ - 2)), k = id(i, j), q = id(i, j + 1); if (!link[k].includes(q)) { link[k].push(q); link[q].push(k); } }
  exit = Math.floor(rnd() * NX); const E = id(exit, NZ - 1), dist = Array(N).fill(-1), L = [E]; dist[E] = 1; for (const k of L) for (const q of link[k]) if (dist[q] < 0) { dist[q] = dist[k] + 1; L.push(q); } const a = Math.min(dist[1], dist[2], dist[3]), b = Math.max(dist[1], dist[2], dist[3]); if (a >= LEN[0] && b <= LEN[1]) break; }
  const far = new Set([1, 2, 3]); C.doors = []; const doorOf = new Map();
  const wall = (x, z, a, type, key) => { const f = fwd(a), r = rgt(a), put = (u, w) => C.blocks.push({ x: x + r[0] * u - f[0] * TH / 2, y: y + H, z: z + r[1] * u - f[1] * TH / 2, a, len: TH, dy: 0, w, th: H + 0.4, kind: "wall", mz: 1 }); if (type === null) put(0, S + TH); else { const w = (S + TH - D) / 2; put((D + w) / 2, w); put(-(D + w) / 2, w); doorOf.set(key, C.doors.length); C.doors.push({ x: x - f[0] * TH / 2, y, z: z - f[1] * TH / 2, cx: x, cz: z, a, f, r, len: TH, w: D, h: H, type, key }); } };
  for (let j = 0; j <= NZ; j++) for (let i = 0; i < NX; i++) { const type = j === 0 ? far.has(i) ? 1 : null : j === NZ ? i === exit ? 1 : rnd() < 0.6 ? 0 : null : link[id(i, j - 1)].includes(id(i, j)) ? 1 : rnd() < 0.72 ? 0 : null; wall(X(i), z0 + j * S, 0, type, j === 0 ? "in" + i : j === NZ ? "out" + i : id(i, j - 1) + "-" + id(i, j)); }
  for (let j = 0; j < NZ; j++) for (let i = 0; i <= NX; i++) { const type = i === 0 || i === NX ? null : link[id(i - 1, j)].includes(id(i, j)) ? 1 : rnd() < 0.5 ? 0 : null; wall(X(i) + S / 2, z0 + (j + 0.5) * S, Math.PI / 2, type, id(i - 1, j) + "-" + id(i, j)); }
  // ゴールまでの残り: 部屋ごとに、次に通る扉と、その先の長さ
  const D0 = (a, b) => doorOf.get(a < b ? a + "-" + b : b + "-" + a), dd = (a, b) => Math.hypot(C.doors[a].cx - C.doors[b].cx, C.doors[a].cz - C.doors[b].cz), rest = Array(N).fill(1e9), nx = Array(N).fill(-1), e = id(exit, NZ - 1); rest[e] = 0; nx[e] = doorOf.get("out" + exit); const Qu = new Set([e]); while (Qu.size) { let k = -1; for (const q of Qu) if (k < 0 || rest[q] < rest[k]) k = q; Qu.delete(k); for (const q of link[k]) { const d = D0(k, q), v = rest[k] + Math.max(2, dd(d, nx[k])); if (v < rest[q] - 1e-6) { rest[q] = v; nx[q] = d; Qu.add(q); } } }
  C.mz = { X, z0, S, NX, NZ, link, rest, nx, exit, id, doorOf, cell: (x, z) => { const i = Math.floor((-x) / S + NX / 2), j = Math.floor((z - z0) / S); return i < 0 || i >= NX || j < 0 || j >= NZ ? -1 : id(i, j); }, mid: k => [X(k % NX), y, z0 + (Math.floor(k / NX) + 0.5) * S] };
  const rem = (k, x, z) => rest[k] + Math.hypot(C.doors[nx[k]].cx - x, C.doors[nx[k]].cz - z), R0 = Math.max(...[1, 2, 3].map(i => rem(i, X(i), z0)));
  // 部屋のかざり: 柱と、低い石（どの部屋も、扉から扉へは通れる）
  C.deco2 = []; for (let k = 0; k < N; k++) { const v = Math.floor(rnd() * 4), [x, , z] = C.mz.mid(k); if (v === 1) for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { C.poles.push({ x: x + a * 2.5, z: z + b * 2.5, y, r: 0.45, h: 2.4 }); C.deco2.push({ k: "pole", x: x + a * 2.5, z: z + b * 2.5 }); } else if (v === 2) { C.poles.push({ x, z, y, r: 1.1, h: 1.6 }); C.deco2.push({ k: "idol", x, z, a: Math.floor(rnd() * 4) * Math.PI / 2 }); } }
  C.open = new Float64Array(C.doors.length).fill(Infinity); C.touch = (p, t) => {
    let hit = -1; for (let i = 0; i < C.doors.length; i++) { const d = C.doors[i]; if (Math.abs(d.cx - p.x) + Math.abs(d.cz - p.z) > 4 || p.y < d.y - 1 || (d.type && C.open[i] <= t)) continue; const [v, u] = local(d, p.x, p.z); if (Math.abs(u) > d.w / 2 || v < -P.R - 0.04 || v > d.len + P.R || p.y > d.y + d.h) continue; if (p.door !== i) p.ev.push(C.open[i] > t ? { e: "door", i, t, k: d.type } : { e: "lock", i }); hit = i;
      const front = v < d.len / 2, k = (front ? -P.R : d.len + P.R) - v, vn = p.vx * d.f[0] + p.vz * d.f[1]; p.x += d.f[0] * k; p.z += d.f[1] * k; if (front ? vn > 0 : vn < 0) { p.vx -= d.f[0] * vn; p.vz -= d.f[1] * vn; } } p.door = hit; };
  // コイン: 行き止まりの部屋
  { const L = shuffle([...Array(N).keys()].filter(k => link[k].length === 1 && k !== e && Math.floor(k / NX) > 0), rnd), O = shuffle([...Array(N).keys()].filter(k => !L.includes(k) && Math.floor(k / NX) > 0), rnd), all = [...L, ...O]; let left = 9; all.forEach((k, i) => { if (left <= 0) return; const [x, , z] = C.mz.mid(k), big = i < 1, m = big ? 1 : Math.min(2, left); for (let j = 0; j < m; j++) C.coins.push({ p: [x + (big ? 1.7 : 1.6), y + (big ? 1 : 0.7), z + (big ? 1.7 : j * 1.6 - 0.8)], v: big ? 5 : 1, cell: k }); left -= big ? 5 : m; }); }
  { const q = T.road(13, 0, W + 1); T.cp(q, 2.4); T.turn(q, 90); }   // 出口はどの列にもなるので、広いまま
  // がけの細道: 左のかべから、次々に押し出す
  { const D = T.road(35, 0, 4.4, { kind: "stone" }), p1 = rnd(); [6, 12, 18, 24, 30].forEach((v, i) => T.slab(D, v, -1, { T: 3.4, ph: p1 - i * 0.21, L: 3.6, w: 3.4 })); T.coin(D, 9, -1.4); T.coin(D, 15, 1.2); T.coin(D, 21, -1.4); T.sq(-90, 11); }
  // 1枚ずつの石を、とびとびに
  for (let i = 0; i < 6; i++) { T.go(1.8, 0.25); const u = [1.3, -1.3][i % 2], r = rgt(c.a); c.x += r[0] * u; c.z += r[1] * u; const L = T.crumbs(1, 1, { S: 3, g: 0 }); c.x -= r[0] * u; c.z -= r[1] * u; if (i === 2 || i === 4) T.coin(L[0], 1.5, 0); } T.go(1.8, 0.2);
  // 大きな石の玉
  { const E = T.road(36, 6.2, 10.4, { rail: true }); T.cp(E, 1.2); T.rock(E, { sp: 7, r: 1.75, every: 2.5, lanes: 2, look: "rock" }); T.coin(E, 12, 3.4); T.coin(E, 26, -3.4); }
  // 分かれ道: 1列のくずれる石（大きいコイン）/ はさむ壁
  T.fork(30, [-4.6, () => { const q = T.road(30, 0, 7.2), p = rnd(); [5.5, 12.5, 19.5, 26].forEach((v, i) => T.slab(q, v, -1, { ph: p + i * 0.3, L: 4.3 })); }], [5.3, () => { T.go(0.3); for (let i = 0; i < 4; i++) { const L = T.crumbs(2, 1, { S: 2.5, W: 3.4 }); if (i === 2) T.coin(L[0], 1.3, 0, true); T.go(1.9); } }]);
  // 最後: くずれる広場 → 押し出す壁の坂
  { T.crumbs(5, 4, { dy: 0.28, hole: (i, j) => [[1, 0], [1, 3], [2, 1], [3, 3], [4, 0]].some(q => q[0] === i && q[1] === j) }); const G = T.road(26, 5.4, 9), p = rnd(); T.cp(G, 1.4); T.slab(G, 7, 1, { ph: p }); T.slab(G, 13.5, -1, { ph: p + 0.3 }); T.slab(G, 20, 1, { ph: p + 0.6 }); }
  const Z = T.road(16, 0, 14), out = T.end(Z, 4.5), sIn = C.cum[s0], len = NZ * S; C.sOut = sIn + len + 1;
  C.track = p => { const k = C.mz.cell(p.x, p.z); if (k >= 0) return { s: clamp(sIn + (1 - rem(k, p.x, p.z) / R0) * len, sIn, sIn + len), y }; return null; };
  C.coins.forEach(q => { q.s = q.cell === undefined ? q.s : C.track({ x: q.p[0], z: q.p[2] }).s; });
  // 入り直したとき: 進んでいた所にいちばん近い部屋へ
  C.back2 = m => { let b = 1e9, w = null; if (m.s < sIn + 1 || m.s >= sIn + len) return null; for (let k = 0; k < N; k++) { const [x, , z] = C.mz.mid(k), d = Math.abs(C.track({ x, z }).s - m.s); if (d < b) { b = d; w = { p: [x + 1.6, y, z - 1.6], a: 0 }; } } return w; };
  C.camIn = p => C.mz.cell(p.x, p.z + 3) >= 0 && p.z < z0 + len ? { a: 0, shot: { el: 0.46, d: 1.42, up: -0.2 } } : null; return out;   // 迷路の中だけ、上から見る
}

// ========== 20 氷のサーキット ==========
// つるつるの周回コースを2周。加速板に乗り、割れ目をとびこえ、早めに曲がる。手すりのない所は落ちる
// 落ちてくるつらら・すべって動く雪だるま・向こうからすべってくる石も、よける
export const RINK = { HW: 5, LAPS: 2 };
function ice(seed) {
  const C = base("ice", "氷のサーキット", "race", seed, 180, { bumps: [], press: [] }), HW = RINK.HW, rnd = rng(seed), PH = () => rnd() * TAU;
  // 形: 点をなめらかにつないだ輪。はじめはまっすぐ（+z 向き）
  const K = [[0, -34, 0], [0, -10, 0], [0, 16, 0], [4, 40, 0.6], [22, 58, 2.6], [46, 54, 4.6], [56, 32, 5.4], [46, 10, 5.4], [54, -14, 4.8], [76, -28, 3.6], [80, -54, 2.2], [58, -72, 1.2], [34, -62, 1], [18, -76, 0.8], [2, -62, 0.2]], n = K.length, P0 = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < 40; j++) { const t = j / 40, q = [-1, 0, 1, 2].map(k => K[(i + k + n) % n]); P0.push([0, 1, 2].map(m => 0.5 * (2 * q[1][m] + (q[2][m] - q[0][m]) * t + (2 * q[0][m] - 5 * q[1][m] + 4 * q[2][m] - q[3][m]) * t * t + (3 * q[1][m] - q[0][m] - 3 * q[2][m] + q[3][m]) * t * t * t))); }
  let tot = 0; const cum = [0]; for (let i = 1; i <= P0.length; i++) { const a = P0[i - 1], b = P0[i % P0.length]; tot += Math.hypot(b[0] - a[0], b[1] - a[1]); cum.push(tot); } const LN = Math.round(tot), X = [], Y = [], Z = [], A = [], B = []; for (let k = 0, i = 1; k < LN; k++) { const s = k / LN * tot; while (cum[i] < s) i++; const a = P0[i - 1], b = P0[i % P0.length], t = (s - cum[i - 1]) / (cum[i] - cum[i - 1]); X.push(a[0] + (b[0] - a[0]) * t); Z.push(a[1] + (b[1] - a[1]) * t); Y.push(a[2] + (b[2] - a[2]) * t); }
  const w = i => ((i % LN) + LN) % LN, U = tot / LN; for (let k = 0; k < LN; k++) A.push(Math.atan2(X[w(k + 1)] - X[w(k - 1)], Z[w(k + 1)] - Z[w(k - 1)])); const da = (a, b) => { let d = a - b; return d - Math.round(d / TAU) * TAU; }; for (let k = 0; k < LN; k++) { let v = 0; for (let j = -4; j <= 4; j++) v += da(A[w(k + j + 1)], A[w(k + j - 1)]) / 2; B.push(clamp(v / 9 / U * 4.2, -0.26, 0.26)); }   // B = 曲がり角の内がわへのかたむき
  const S = C.S = tot, lerp = (T, s, ang) => { s = (((s / U) % LN) + LN) % LN; const i = Math.floor(s) % LN, j = (i + 1) % LN, t = s - Math.floor(s); return ang ? T[i] + da(T[j], T[i]) * t : T[i] + (T[j] - T[i]) * t; }; C.aAt = s => lerp(A, s, 1); C.yAt = s => lerp(Y, s); C.bAt = s => lerp(B, s);
  C.at = (s, u = 0, h = 0) => { const r = rgt(C.aAt(s)); return [lerp(X, s) + r[0] * u, C.yAt(s) + C.bAt(s) * u + h, lerp(Z, s) + r[1] * u]; };
  let ck = 0; C.near = (x, z) => { let b = 1e9, k = 0; const d = i => (X[i] - x) ** 2 + (Z[i] - z) ** 2; for (let j = -8; j <= 8; j++) { const i = w(ck + j), v = d(i); if (v < b) { b = v; k = i; } } if (b > 40 || k === w(ck - 8) || k === w(ck + 8)) { b = 1e9; for (let i = 0; i < LN; i++) { const v = d(i); if (v < b) { b = v; k = i; } } } ck = k; const f = fwd(A[k]), s = k * U + (x - X[k]) * f[0] + (z - Z[k]) * f[1], a = C.aAt(s), r = rgt(a); return { s: ((s % S) + S) % S, u: (x - lerp(X, s)) * r[0] + (z - lerp(Z, s)) * r[1], a }; };
  const at = f => Math.round(f * S), IN = (s, L) => L.some(([a, b]) => s >= a && s < b); C.gaps = [[at(0.352), at(0.352) + 5.4], [at(0.735), at(0.735) + 5]]; C.openS = [[at(0.215), at(0.3), 1], [at(0.56), at(0.66), 1], [at(0.86), at(0.93), -1]];   // 割れ目 / 手すりのない区間
  C.boost = [[16, 0], [at(0.335), 0], [at(0.45), 2.4], [at(0.45), -2.4], [at(0.715), 0], [at(0.82), 0]].map(([s, u]) => ({ s, u, w: 1.7, l: 1.5 }));
  C.railAt = (s, k) => !IN(s, C.gaps) && !C.openS.some(([a, b, e]) => s >= a && s < b && (e === k || e === 0)); C.gapAt = s => IN(s, C.gaps);
  C.fl = (x, z, y, m) => { const q = C.near(x, z); if (Math.abs(q.u) > HW + m || C.gapAt(q.s)) return null; const h = C.yAt(q.s) + C.bAt(q.s) * q.u; if (h > y) return null; const f = fwd(q.a), r = rgt(q.a), kf = (C.yAt(q.s + 0.6) - C.yAt(q.s - 0.6)) / 1.2, kb = C.bAt(q.s), gx = f[0] * kf + r[0] * kb, gz = f[1] * kf + r[1] * kb, l = Math.hypot(gx, gz); return { h, q: l > 0.004 ? { dy: l, len: 1, f: [gx / l, gz / l], r: [-gz / l, gx / l], ice: 1 } : { ...FLAT, ice: 1 }, s: q.s, u: q.u }; };
  // つらら: 3列のうち1列だけ空いている
  { const row = (f, i) => { const s = f * S, p = C.at(s), q = { x: p[0], y: p[1], z: p[2], a: C.aAt(s), len: 1, dy: 0, w: HW * 2 }, ph = rnd(); [-1, 0, 1].forEach(k => { if ((k + 1 + i) % 3) { const b = posOf(q, -1.25, k * 3.1); C.blocks.push({ x: b[0], y: b[1], z: b[2], a: q.a, len: 2.5, w: 2.5, dy: 0, th: 2, kind: "press", pr: 1 }); C.press.push({ b: C.blocks[C.blocks.length - 1], by: b[1] + C.bAt(s) * k * 3.1, T: 3.3, ph: ph + (k + 1) * 0.31, hi: 3.8, ici: 1 }); } }); C.marks.push({ q, v: 0, u: 0, w: HW * 2 - 1.6, len: 2.3 }); }; [0.055, 0.085, 0.115, 0.505, 0.535].forEach(row); }
  // 雪だるま: 道を横にすべる
  { const sn = (f, u, side, T0 = 4) => { const p = C.at(f * S, u), r = rgt(C.aAt(f * S)); C.bumps.push({ x: p[0], y: p[1] - 0.1, z: p[2], r: 0.95, h: 1.7, look: "snow", a: C.aAt(f * S), mv: side ? { d: [r[0] * side, r[1] * side], T: T0, ph: PH() } : null }); }; sn(0.165, 0, 3); sn(0.19, 0, -3, 3.6); sn(0.39, 2.2, 0); sn(0.42, -2.2, 0); sn(0.69, 0, 2.8); sn(0.785, 2.4, 0); sn(0.8, -2.4, 0); }
  // カーリングの石: 逆まわりに、すべってくる
  C.curl = []; { const add = (f0, f1, n) => { const L = (f1 - f0) * S, sp = 5.5, ph = rnd(); for (let i = 0; i < n; i++) C.curl.push({ s1: f1 * S, L, sp, T: L / sp, ph: ph + i / n, A: 3.1, w: PH(), k: 0.16 }); }; add(0.57, 0.69, 3); add(0.84, 0.985, 4); }
  C.curlAt = (c, t) => { t = Math.min(t, C.tEnd); const e = t / c.T + c.ph, d = (e - Math.floor(e)) * c.L, s = c.s1 - d, u = Math.sin(d * c.k + c.w) * c.A, k = clamp(Math.min(d, c.L - d) / 1.2, 0, 1); return { s, u, k, p: C.at(s, u, 0.45), a: C.aAt(s), d }; };
  C.mov = (t, out) => C.curl.forEach((c, i) => { const q = C.curlAt(c, t); if (q.k < 0.7) return; const f = fwd(q.a), v = [-f[0] * c.sp, 0, -f[1] * c.sp]; out.push({ k: "curl", i, r: 0.75, a: q.p, b: [q.p[0] + 0.02, q.p[1], q.p[2]], va: v, vb: v, big: 1 }); });
  // 手すり: 当たると、はね返る
  C.touch = p => { const q = C.near(p.x, p.z), e = HW - 0.35 - P.R; if (Math.abs(q.u) < e || Math.abs(q.u) > HW + 1.2 || !C.railAt(q.s, Math.sign(q.u))) return; const y = C.yAt(q.s) + C.bAt(q.s) * q.u; if (p.y > y + 1.1 || p.y < y - 1) return; const r = rgt(q.a), k = Math.sign(q.u), d = Math.abs(q.u) - e, v = (p.vx * r[0] + p.vz * r[1]) * k; p.x -= r[0] * k * d; p.z -= r[1] * k * d; if (v > 0) { p.vx -= r[0] * k * v * 1.35; p.vz -= r[1] * k * v * 1.35; if (v > 4) p.ev.push({ e: "boing", i: -1 }); } };
  C.post = (p, t, dt, fl) => { p.bst = Math.max(0, p.bst - dt); if (p.ground && fl && t > 0 && p.bst <= 0 && p.st !== "tumble") for (const b of C.boost) if (Math.abs(fl.s - b.s) < b.l && Math.abs(fl.u - b.u) < b.w) { const f = fwd(C.aAt(fl.s)); p.vx = f[0] * 14; p.vz = f[1] * 14; p.bst = 0.6; p.ev.push({ e: "boost" }); break; } return false; };
  // 道のり: 2周ぶんをつないだ長さ
  C.track = p => { const q = C.near(p.x, p.z); let s = q.s; s += Math.round((p.s - s) / S) * S; if (s < 0) s += S; return { s, y: C.yAt(q.s) }; }; C.sunk = p => p.y < C.yAt(C.near(p.x, p.z).s) - 3.4;
  const g0 = at(0.965), LAPS = RINK.LAPS; for (let s = 0; s <= S * LAPS + 40; s += 2) C.path.push(C.at(g0 + s)); C.off = g0; const tr = C.track; C.track = p => { const v = tr({ x: p.x, z: p.z, s: p.s + g0 }); v.s -= g0; if (v.s < -20) v.s += S; return v; };
  C.cum = [0]; for (let i = 1; i < C.path.length; i++) C.cum.push(i * 2); C.total = C.cum[C.cum.length - 1]; const pc = C.at(g0), q0 = { x: pc[0], y: pc[1], z: pc[2], a: C.aAt(g0 + 4), len: 24, dy: 0, w: HW * 2, th: 1, kind: "flat", f: fwd(C.aAt(g0 + 4)), r: rgt(C.aAt(g0 + 4)) }; C.start = { q: q0, v: 6.2 }; C.startLine = 9.5; C.goalV = 22; C.goalS = S * LAPS + C.goalV; C.startS = 6.2;
  C.cps = []; const cp = s => { const p = C.at(g0 + s); C.cps.push({ p, a: C.aAt(g0 + s), w: 6.5, s }); }; cp(6.2); for (let l = 0; l < LAPS; l++) for (const f of [0.2, 0.355, 0.5, 0.68, 0.84]) cp(l * S + f * S); cp(S + 8); C.cps.sort((a, b) => a.s - b.s);
  const coin = (f, u, v = 1) => { const s = f * S, p = C.at(g0 + s, u, v > 1 ? 1 : 0.75); C.coins.push({ p, v, s }); }; for (const [f, u] of [[0.13, -3.4], [0.15, -3.4], [0.17, -3.4], [0.24, 4], [0.26, 4.1], [0.33, 0], [0.46, 3.4], [0.48, 3.4], [0.6, 4], [0.62, 4.1], [0.7, -3], [0.79, 0], [0.88, -4], [0.9, -4.1], [0.93, 2]]) coin(f, u); coin(0.28, 4.1, 5); coin(0.64, 4.1, 5);
  C.ribbon = { X, Y, Z, A, B, LN, U }; return finish(C);
}

export const BUILD2 = { hammer, doors, wind, press, swing, seesaw, kinoko, logs, pinball, moon, ruins, ice };

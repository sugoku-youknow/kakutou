// フォールガイズの遊びを手本にした12ステージの並べ方（画面なしで動く）。しかけの動きは gim.js と sim.js、見た目は parts2.js・scene4.js
// 決まり: 1つのステージに、おもな遊びは1つだけ。同じしかけを使い回さない。コインは合わせて 25。文字の注意は出さない
import { P, rng, fwd, rgt, posOf, local, boxFloor, finish, pathAt } from "./sim.js";
import { base, track, arena, ring, shuffle, box, turner } from "./course.js";
import { FAKE } from "./gim.js";
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, FLAT = { dy: 0, len: 1, f: [0, 1], r: [1, 0] };
// ---------- 道具（course.js の track に足す） ----------
function kit(kind, name, seed, o = {}) {
  const C = base(kind, name, "race", seed, 150, { bumps: [], ...o }), rnd = rng(seed), T = track(C), c = T.c, PH = () => rnd() * TAU;
  return Object.assign(T, {
    C, rnd, PH,
    first(w = 12, o) { const st = T.road(13, 0, w, o); C.startLine = 9.5; C.start = { q: st, v: 6.2 }; T.cp(st, 6.2); return st; },
    // 四角い広場。deg = 曲がる角度
    sq(deg = 0, l = 13, o) { const q = T.road(l, 0, l, o); T.cp(q, 1.5); if (deg) T.turn(q, deg); return q; },
    top(x, y, z, v = 1) { C.coins.push({ p: [x, y, z], v }); },   // 場所を直に決めるコイン
    // 段: 跳んで上がる（1.5m まで跳べる）
    step(h) { C.path.push([c.x, c.y, c.z]); c.y += h; },
    branch(u, fn) { const s = { ...c }, P = C.path, r = rgt(c.a); C.path = []; c.x += r[0] * u; c.z += r[1] * u; fn(); C.path = P; Object.assign(c, s); },
    // 分かれ道: main = [横, しかけ]（道のりはこちら）、side = [横, しかけ]（近道や大きいコイン）
    fork(len, main, side, { l0 = 11, l1 = 13, w = 17 } = {}) { const L = T.road(l0, 0, w); T.cp(L, 2.5); T.branch(side[0], side[1]); const s = { ...c }, r = rgt(c.a); C.path.push([c.x, c.y, c.z]); const k = { x: c.x, z: c.z, a: c.a, len, i0: C.path.length - 1 }; c.x += r[0] * main[0]; c.z += r[1] * main[0]; main[1](); C.path.push([c.x, c.y, c.z]); k.i1 = C.path.length; (C.fks = C.fks || []).push(k); Object.assign(c, s); T.go(len); const O = T.road(l1, 0, w); T.cp(O, 2.5); return O; },
    // 動かない切り株の島
    hub(R, deg = 0) { const f = fwd(c.a), q = { x: c.x + f[0] * (R - 0.8), y: c.y + 0.04, z: c.z + f[1] * (R - 0.8), R, dw: 0, a: c.a, own: 1, hub: 1 }; C.discs.push(q); C.path.push([c.x, c.y, c.z], [q.x, c.y, q.z]); C.cps.push({ p: [q.x - f[0] * (R - 2.4), q.y, q.z - f[1] * (R - 2.4)], a: c.a, w: Math.min(R * 1.1, 7) }); c.a += deg * Math.PI / 180; c.x = q.x; c.z = q.z; T.go(R - 0.8); return q; },
  });
}

// ========== 1 ハンマー坂 ==========
// ハンマーだけの坂。横ふり → 列をえらぶ縦ふり → 波 → 1段ずつの階段 → 巨大ハンマー → 分かれ道 → はさみうち
function hammer(seed) {
  const T = kit("hammer", "ハンマー坂", seed), { C, rnd, PH } = T; T.first();
  const cross = (q, L, d = 1.9, A = 0.58) => { const p = PH(); L.forEach(([v, per], i) => T.hammer(q, v, { A, T: per, ph: p + i * d + rnd() * 1.1 })); };
  const lanes = (q, v, n, per, sp = 3.3) => { const p = PH(), o = shuffle([...Array(n).keys()], rnd); for (let i = 0; i < n; i++) T.hammer(q, v, { u: (i - (n - 1) / 2) * sp, along: true, A: 0.6, T: per, ph: p + o[i] * TAU / n }); };
  const A = T.road(36, 5.6, 10, { rail: true }); cross(A, [[8, 3.6], [16, 3.4], [24, 3.2], [31.5, 3]]); T.coin(A, 16, 3); T.coin(A, 24, -3);
  T.step(1.05); const B = T.road(42, 0, 14.6); T.cp(B, 1.5); [10, 21, 32].forEach((v, i) => { lanes(B, v, 4, 3.1 - i * 0.12); T.coin(B, v, [4.95, -4.95, 1.65][i]); });
  T.step(1.05); T.sq(90);
  // 波: 同じ速さで走れば、つづけて通りぬけられる
  { const n = 8, d = 5.2, q = T.road(d * n + 4, 0, 7.4), per = 2.7, p = PH(); for (let i = 0; i < n; i++) T.hammer(q, 5 + d * i, { A: 0.58, T: per, ph: p - TAU / per * d * i / 6.1 }); T.coin(q, 5 + d * 3, 2.4); T.coin(q, 5 + d * 6, -2.4); }
  // 階段: 1段ずつ跳んで上がる
  { const p = PH(); let q; for (let i = 0; i < 8; i++) { T.step(1.0); q = T.road(5.6, 0, 9); if (!i) T.cp(q, 1.2); T.hammer(q, 3.4, { A: 0.58, T: 3.1 - i * 0.07, ph: p + i * 2.2 }); if (i % 2) T.coin(q, 3.4, i % 4 === 1 ? 3 : -3); } }
  T.step(1.0); T.sq(-90);
  // 巨大ハンマー
  { const q = T.road(56, 7.4, 17); T.cp(q, 1.5); const p = PH(); [12, 24, 36, 48].forEach((v, i) => T.hammer(q, v, { A: 0.5, T: 4.7 - i * 0.12, ph: p + i * 1.7, s: 1.85 })); T.coin(q, 18, 6.6); T.coin(q, 30, -6.6, true); T.coin(q, 42, 6.6); }
  // 分かれ道: 左 = ハンマー4つの道 / 右 = 細い道に大きいコイン
  T.fork(30, [-5, () => cross(T.road(30, 0, 6.4), [[5, 2.9], [12, 2.8], [19, 2.7], [26, 2.6]], 1.5)], [5.2, () => { const q = T.road(30, 0, 1.5, { kind: "stone" }); T.coin(q, 15, 0, true); }]);
  T.step(1.05); T.road(6, 0, 12); T.step(1.05);
  { const q = T.road(46, 9.4, 10); T.cp(q, 1.2); const p = PH(); for (const [i, v] of [[0, 9], [1, 21]]) for (const k of [0, 1]) T.hammer(q, v + k * 2.7, { A: 0.56, T: 2.9 - i * 0.12, ph: p + i * 2 + k * Math.PI }); lanes(q, 35, 3, 2.7); T.coin(q, 16, 3.4); T.coin(q, 28.5, -3.4); }
  T.step(1.05); return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 3 はずれ扉 ==========
// 広い原っぱに、扉の列が12。当たりの数はだんだん減る。通れる扉は、ときどき一瞬だけすき間が光る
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
  const hill = (len, dy) => T.road(len, dy, W, { rail: true });
  [[7, 3, 0], [9, 3, 2], [7, 2, 5], [9, 3, 0], [9, 2, 2], [7, 2, 0], [9, 2, 5], [7, 1, 2], [9, 2, 0], [9, 2, 2], [7, 1, 5], [9, 1, 2]].forEach(([n, g, c], i) => { doorRow(n, g, c); if (i < 11) hill([13, 11, 16, 12][i % 4], [2.6, 2, -3.4, 1.4][i % 4]); });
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
// 空にうかぶ、回る巨大な羽根。羽根が来たら乗って、まん中を通って、次の羽根へ。大車輪は、上まで運んでくれる
function wind(seed) {
  const T = kit("wind", "大風車", seed), { C, PH, c } = T, N = C.nodes = []; let last = null;   // nodes = 自動操作のための順番
  const plat = (f, a) => { last = null; const q = f(a); N.push({ k: "plat", q }); return q; };
  const fan = (R, n, w, { gap = 0.45, dy = 0, hub = 2.6, bw = 3 } = {}) => {
    const e = [c.x, c.z]; T.go(gap, dy); const f = fwd(c.a), x = c.x + f[0] * R, z = c.z + f[1] * R, ph = last && last.n === n ? 2 * c.a + Math.PI - last.ph : PH();   // となりの羽根とは、かみ合う歯車のように、ちょうど向かい合う時がある
    for (let i = 0; i < n; i++) C.pieces.push({ x, y: c.y, z, a: 0, len: R - hub + 0.5, dy: 0, w: bw, th: 0.6, kind: "fan", own: 1, nolg: 1, fan: { x, z, w, ph: ph + i * TAU / n, r0: hub - 0.5 }, bi: i });
    C.discs.push({ x, y: c.y + 0.02, z, R: hub, dw: w, a: 0, own: 1, fanhub: { R, n, bw, ph, w } }); C.path.push([c.x, c.y, c.z], [x, c.y, z]); N.push({ k: "fan", x, y: c.y, z, R, n, w, ph, hub, a: c.a, e }); T.go(2 * R); C.path.push([c.x, c.y, c.z]); last = { n, ph, w }; };
  // 大車輪: 手前で乗って、てっぺんのむこうで降りる
  const wheel = (R, m, w) => { const f = fwd(c.a), L = 2.8, d = 0.35 + L / 2 + R, x = c.x + f[0] * d, z = c.z + f[1] * d, y = c.y, ph = PH(); for (let i = 0; i < m; i++) C.pieces.push({ x, y, z, a: c.a, len: L, dy: 0, w: 4.8, th: 0.5, kind: "whl", own: 1, nolg: 1, whl: { x, y, z, R, w, ph: ph + i * TAU / m } }); (C.whls = C.whls || []).push({ x, y, z, a: c.a, R, m, w, ph }); C.path.push([c.x, y, c.z], [x - f[0] * R, y, z - f[1] * R]); N.push({ k: "whl", x, y, z, R, m, w, ph, a: c.a, e: [c.x, c.z] }); T.go(d + 0.6 * R + L / 2 + 1.8, 0.8 * R); last = null; };
  plat(() => T.first(11)); fan(7.5, 4, 0.48); plat(() => { const q = T.road(9, 0, 9); T.cp(q, 1.5); return q; });
  fan(8, 3, -0.52); fan(8, 3, 0.52); T.top(c.x, c.y + 0.7, c.z); plat(() => T.sq(90, 12)); wheel(6, 8, 0.4); plat(() => { const q = T.road(10, 0, 9); T.cp(q, 1.5); T.coin(q, 5, 3.4); return q; });
  fan(6.6, 3, 0.58, { dy: 0.8 }); fan(6.6, 3, -0.58, { dy: 0.8 }); plat(() => T.sq(-90, 12));
  fan(13, 4, -0.3, { hub: 3.8, bw: 3.6 }); plat(() => { const q = T.road(9, 0, 9); T.cp(q, 1.5); return q; }); wheel(7, 9, 0.36); plat(() => T.sq(-90, 12));
  fan(8, 2, 0.6); fan(8, 2, -0.6); plat(() => { const q = T.road(10, 0, 9); T.cp(q, 1.5); return q; }); fan(8.5, 5, 0.5, { bw: 2.5 });
  // コイン: 羽根のまん中（通り道）と、羽根の外がわの輪（回り道）
  N.filter(q => q.k === "fan").forEach((q, i) => { T.top(q.x, q.y + 0.75, q.z); if (i % 3 === 0) { const r = rgt(q.a); T.top(q.x + r[0] * (q.R - 1.2), q.y + 1, q.z + r[1] * (q.R - 1.2), i % 2 ? 1 : 5); } if (i % 3 === 1) T.top(q.x - rgt(q.a)[0] * (q.R - 1.2), q.y + 0.75, q.z - rgt(q.a)[1] * (q.R - 1.2)); });
  C.sunk = p => p.y < pathAt(C, p.s).p[1] - (p.ground ? 99 : p.sf ? 12 : 6);   // かごに乗っている間は、下を回っても落ちたことにしない
  const Z = T.road(16, 0, 14); N.push({ k: "plat", q: Z }); return T.end(Z, 4.5);
}

// ========== 12 ブロック工場（生き残り） ==========
// 小さな台に、壁がつぎつぎ流れてくる。すき間に入る・低い壁は跳ぶ・下があいた壁はダイブ。押し出されたら終わり
function press(seed, n = 4) {
  const hx = 5 + n * 0.22, hz = 5.4, C = arena(base("press", "ブロック工場", "live", seed, 90, { n, hx, hz, bumps: [] }), hx), rnd = rng(seed); C.pieces.push({ x: 0, y: 0, z: -hz, a: 0, len: 2 * hz, dy: 0, w: 2 * hx, th: 1.2, kind: "flat", own: 1, deck: 1 }); C.wv = [];
  // 1枚の壁: 台の手前（+z）に、時刻 ta に着く。parts = [[左はし, 右はし, 上, 下], …]
  const wall = (ta, sp, u, parts, o = {}) => { const th = o.th || 0.9, w = { ta, sp, u, col: C.wv.length, zig: o.zig, k: o.k }; C.wv.push(w); for (const [a, b, top, bot = 0] of parts) C.pieces.push({ x: 0, y: top, z: 0, a: Math.PI, len: th, dy: 0, w: b - a, th: top - bot, kind: "blk", own: 1, nolg: 1, off: true, run: { w, x: (a + b) / 2, D: 18, hz } }); };
  const E = hx + 0.5, H = 2.5, gate = (ta, sp, u, g, o = {}) => { const X = E + (o.zig ? o.zig.A : 0); wall(ta, sp, u, [[-X, u - g / 2, H], [u + g / 2, X, H]], { k: "gate", ...o }); }; let u = 0;
  for (let k = 0, t = 3.2; t < 94; k++) {
    const sp = Math.min(6.6, 3.5 + k * 0.105), iv = Math.max(1.75, 3.5 - k * 0.07), g = Math.max(1.75, 3 - k * 0.055), far = Math.min(hx - 1.2, iv * 3.6), next = () => { let v, i = 0; do { v = (rnd() * 2 - 1) * (hx - g / 2 - 0.3); } while ((Math.abs(v - u) > far || Math.abs(v - u) < 1.6) && i++ < 40); return u = clamp(v, -hx + g / 2, hx - g / 2); }, r = rnd();
    if (k < 2) gate(t, sp, next(), g + 0.4);
    else if (k === 2 || (k > 4 && r < 0.17)) wall(t, sp, u, [[-E, E, 0.85]], { k: "low", th: 0.6 });                        // 低い壁: 跳ぶ
    else if (k === 4 || (k > 5 && r < 0.33)) wall(t, sp, u, [[-E, E, H, 1.24]], { k: "high", th: 0.6 });                       // 下があいた壁: ダイブ
    else if (r < 0.5 && k > 3) { const v = next(), w = v > 0 ? v - Math.min(hx, 4 + rnd()) : v + Math.min(hx, 4 + rnd()), [a, b] = v < w ? [v, w] : [w, v]; wall(t, sp, v, [[-E, a - g / 2, H], [a + g / 2, b - g / 2, H], [b + g / 2, E, H]], { k: "two" }); }   // すき間が2つ
    else if (r < 0.66 && k > 5) { const s = rnd() < 0.5 ? -1 : 1; u = -s * hx * 0.5; wall(t, sp, u, s > 0 ? [[-E, 0, 0.85], [0, E, H]] : [[-E, 0, H], [0, E, 0.85]], { k: "half", th: 0.7 }); }   // 半分は低い
    else if (r < 0.84 && k > 7) { const v = next(); gate(t, sp, clamp(v, -hx + 2.4, hx - 2.4), g + 0.5, { zig: { A: 1.5, T: 2.6, ph: rnd() * TAU } }); u = clamp(v, -hx + 2.4, hx - 2.4); }   // 横に動くすき間
    else { gate(t, sp, next(), g); if (k > 10) { t += 3.4 / sp + 0.35; gate(t, sp, u = clamp(u + (u > 0 ? -1 : 1) * 2.3, -hx + 1, hx - 1), g + 0.2); } }   // 2枚つづき
    t += iv;
  }
  C.nextW = t => C.wv.find(w => w.ta + (2 * hz + 1) / w.sp > t) || null;
  // コイン: 壁が通りすぎたあと、次のすき間から遠い所に出る
  const big = { 9: 1, 17: 1 }; let left = 15; C.wv.forEach((w, i) => { const q = C.wv[i + 1]; if (!q || i < 1 || (!big[i] && (i % 2 || left <= 0))) return; const x = q.u > 0 ? -hx * 0.72 : hx * 0.72, t0 = w.ta + 2 * hz / w.sp - 0.4, z = [2.6, -2.6, 0][i % 3]; if (big[i]) C.coins.push({ p: [x, 1, z], v: 5, t0, t1: t0 + 2.6 }); else for (const s of [0, 1]) if (left-- > 0) C.coins.push({ p: [x, 0.75, z + s * 1.3 - 0.65], v: 1, t0, t1: t0 + 2.6 }); });
  C.starts = Array.from({ length: n }, (_, i) => { const w = Math.ceil(n / 2), z = i < w ? 0.9 : -1.6, m = i < w ? w : n - w, k = i < w ? i : i - w; return { p: [(k - (m - 1) / 2) * 2.1, 0, z], a: 0 }; });
  const clear = (t, z) => !C.wv.some(w => { const e = hz + w.sp * (w.ta - t); return e > z - 1.4 && e < z + 2.6; });
  C.spot = (p, t) => { const w = C.nextW(t + 0.3); return clear(t, -1) ? { p: [clamp(w ? w.u : 0, -hx + 0.8, hx - 0.8), 0, -1], a: 0 } : null; }; C.save = (p, t) => { const w = C.nextW(t + 1); return [clamp(w ? w.u : 0, -hx + 0.8, hx - 0.8), 0, -1.5]; };
  C.outY = -7; C.gate = { bx: hx - 0.5, bz: hz - 0.6 }; C.toyD = 22; C.skyDrop = 14; C.view = { R: 19, y: 8, look: -1 }; C.camA = 0; C.shot = { el: 0.04, d: 1.12, up: 0 }; return finish(C);
}

// ========== 13 見えない道 ==========
// 広いマス目のうち、本物の床は1本道だけ。にせものは踏むと落ちる（みんな同じ）。本物は、踏むと色がつく。にせものは、近づくとかすかにゆれる
function swing(seed, n = 4) {
  const T = kit("swing", "見えない道", seed), { C, rnd, c } = T, S = 2.6; T.first(); C.fld = []; let k0 = 0;
  const field = (nx, nz) => {
    T.road(3, 0, nx * S); C.path.push([c.x, c.y, c.z]); const F = { x: c.x, y: c.y, z: c.z, a: c.a, f: fwd(c.a), r: rgt(c.a), nx, nz, S, k0, real: new Uint8Array(nx * nz), rr: (Math.hypot(nz, nx) * S + 2) ** 2, way: [] }; C.fld.push(F); k0 += nx * nz;
    for (let w = 0; w < (n < 3 ? 2 : 1); w++) { let i = Math.floor(rnd() * nx), last = 0; for (let j = 0; j < nz; j++) { F.real[j * nx + i] = 1; if (!w) F.way.push([j, i]); if (j === nz - 1) break; let m = j ? [0, 1, 1, 2][Math.floor(rnd() * 4)] : 0, d = last && rnd() < 0.6 ? last : rnd() < 0.5 ? -1 : 1; if (i + d * m < 0 || i + d * m >= nx) d = -d; last = m ? d : 0; for (; m > 0; m--) { i += d; F.real[j * nx + i] = 1; if (!w) F.way.push([j, i]); } } }
    T.go(nz * S); C.path.push([c.x, c.y, c.z]); T.road(3, 0, nx * S); return F; };
  // コイン: 本物の床の上（道をたしかめた人のごほうび）と、渡ったあとの広場
  const fc = (F, L) => L.forEach(([k, v]) => { const [j, i] = F.way[Math.floor(k * (F.way.length - 1))], p = posOf(F2(F), (j + 0.5) * S, (i - (F.nx - 1) / 2) * S, v > 1 ? 1 : 0.75); C.coins.push({ p, v }); }), F2 = F => ({ ...F, len: 1, dy: 0 });
  fc(field(7, 7), [[0.35, 1], [0.8, 1]]); { const q = T.sq(90, 14); T.coin(q, 11, -5); T.coin(q, 11, 5); }
  fc(field(8, 8), [[0.25, 1], [0.5, 1], [0.85, 1]]); T.step(1.05); { const q = T.sq(-90, 14); T.coin(q, 11, -5); T.coin(q, 11, 5); }
  fc(field(9, 8), [[0.3, 1], [0.55, 5], [0.8, 1]]); T.step(1.05); { const q = T.road(13, 0, 14); T.cp(q, 1.5); T.coin(q, 6, -5.4); T.coin(q, 6, 5.4); }
  fc(field(9, 7), [[0.25, 1], [0.6, 1], [0.9, 5]]);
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
// 乗った人の重さで、板がかたむく。人が集まった方へ下がるので、先に行くか、まん中で待つか
function seesaw(seed) {
  const T = kit("seesaw", "シーソー橋", seed), { C, c } = T;
  // 道の向きの板 / roll = 横にかたむく板。A = はしの高さがどれだけ動くか
  const see = (gap, len, w, { A = 1.6, roll = 0, u = 0, k = 1.5, v = 2, side = 0 } = {}) => { T.go(gap); const o = { kind: "see", own: 1, nolg: 1, th: 0.6, see: { A, k, v, s: 0 }, tilt: roll }; if (!roll) { const q = T.road(len, 0, w, { ...o, u, side }); if (side) T.go(len); return q; } const f = fwd(c.a), r = rgt(c.a), q = { x: c.x + f[0] * len / 2 + r[0] * (w / 2 + u), y: c.y, z: c.z + f[1] * len / 2 + r[1] * (w / 2 + u), a: c.a + Math.PI / 2, len: w, w: len, dy: 0, ...o }; C.pieces.push(q); const pt = () => side || C.path.push([c.x + r[0] * u, c.y, c.z + r[1] * u]); pt(); T.go(len); pt(); return q; };
  const mid = (q, v = 0, big) => { const p = posOf({ ...q, dy: 0 }, q.len / 2 + v, 0, big ? 1.4 : 1.1); C.coins.push({ p, v: big ? 5 : 1 }); };
  T.first(); mid(see(0.8, 9.5, 4.4)); mid(see(0.9, 9.5, 4.4), 3.4); mid(see(0.9, 9.5, 4)); T.go(0.9); { const q = T.road(10, 0, 10); T.cp(q, 1.5); }
  // 横にかたむく大きな板。左右にずれているので、まっすぐ走ると片がわに乗ってしまう
  [2.2, -2.2, 2.4, -2.4, 2.4, -2.4].forEach((u, i) => { const q = see(1.4, 7, 8, { roll: 1, A: 2.9, u, k: 1.9 }); if (i < 5) mid(q, i % 2 ? 3 : -3); }); T.go(1.1); T.sq(90);
  // 長い板: はしに着くころには下がるので、いそいで次の高い所へ跳ぶ
  see(0.8, 15, 4.6, { A: 2.4, k: 1.2, v: 1.2 }); T.go(1.0); { const q = T.road(8, 0, 8); T.cp(q, 1.5); } see(0.8, 15, 4.2, { A: 2.4, k: 1.2, v: 1.2 }); T.go(1.0); T.sq(-90);
  // 2本の列: 左は大きな板、右は小さな板（大きいコイン）
  { const s = { ...c }, L = 31; T.branch(5.4, () => { for (let i = 0; i < 5; i++) { const q = see(i ? 1.3 : 1.1, 5, 3.4, { roll: i % 2, A: 1.1, side: 1 }); if (i === 2) mid(q, 0, true); } }); const k = { x: c.x, z: c.z, a: c.a, len: L, i0: C.path.length }, r = rgt(c.a); C.path.push([c.x, c.y, c.z]); c.x -= r[0] * 4.6; c.z -= r[1] * 4.6; for (let i = 0; i < 3; i++) see(i ? 1.2 : 1.1, 8.8, 7.6, { roll: 1, A: 2.4, u: i % 2 ? -1.6 : 1.6 }); C.path.push([c.x, c.y, c.z]); k.i1 = C.path.length; C.fks = [k]; Object.assign(c, s); T.go(L); const q = T.road(11, 0, 17); T.cp(q, 2); }
  // 小さな四角い板を、じぐざぐに
  [0, 2.4, -0.4, -2.6, 0.4, 2.8, 0, -2.4, 0].forEach((u, i) => { const q = see(1.5, 4.2, 4.2, { roll: i % 2, A: 1.7, u, k: 2 }); if (i === 2 || i === 4) mid(q); }); T.go(1.5); T.sq(90, 15);
  // 十字の板: まん中から、右と左へ板がのびる。右左どちらから渡ってもいい（近い方の板がかたむく）
  { const s = { ...c }, L = 24.6, r = rgt(c.a); for (const e of [-1, 1]) T.branch(e * 5, () => { see(1.1, 11, 4.4, { A: 2, k: 1.3, v: 1.5, side: 1 }); const q = see(1.3, 10, 4.6, { roll: 1, A: 1.35, k: 1.5, side: 1 }); mid(q, e * 1.6); }); const f = fwd(c.a), k = { x: c.x, z: c.z, a: c.a, len: L, i0: C.path.length }; C.path.push([c.x - r[0] * 5 - f[0] * 2.5, c.y, c.z - r[1] * 5 - f[1] * 2.5], [c.x - r[0] * 5 + f[0] * (L + 1.5), c.y, c.z - r[1] * 5 + f[1] * (L + 1.5)]); T.go(L); C.path.push([c.x, c.y, c.z]); k.i1 = C.path.length - 1; C.fks.push(k); T.sq(-90, 15); }
  // さいごは、みんなで乗る特大の板
  { const q = see(0.9, 17, 13, { roll: 1, A: 3, k: 0.95 }); mid(q, 4.6); mid(q, -4.6); mid(q, 0, true); } { const q = see(1.1, 15, 5, { A: 2.4, k: 1.2, v: 1.2 }); mid(q, 5); } T.go(1.0);
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 15 きのこジャンプ ==========
// 地面はない。きのこからきのこへ、はねつづける。着地のしゅんかんにジャンプを押すと、もっと高くはねる（sim.js のジャンプ台）
function kinoko(seed) {
  const T = kit("kinoko", "きのこジャンプ", seed), { C, c, rnd, PH } = T, fix = rng(77);   // fix = 並びは毎回同じ
  const mush = (v, u, y, R, vy, side = 0, ph = rnd() * TAU) => { const f = fwd(c.a), r = rgt(c.a), q = { x: c.x + f[0] * v + r[0] * u, y: c.y + y, z: c.z + f[1] * v + r[1] * u, R, dw: 0, a: c.a, own: 1, mush: 1 }; if (side) q.mv = { d: [r[0] * side, 0, r[1] * side], T: 5.4, ph }; q.pad = { x: q.x, y: q.y, z: q.z, r: R, vy, own: 1, up: 1 }; C.discs.push(q); C.pads.push(q.pad); return q; };
  const gold = (q, big) => C.coins.push({ p: [q.x, q.y + (big ? 3.4 : 2.6), q.z], v: big ? 5 : 1 }), go = (len, dy) => { C.path.push([c.x, c.y, c.z]); T.go(len, dy); C.path.push([c.x, c.y, c.z]); }, M = 12.2;
  T.first();
  // 1. 大きなきのこの原っぱ: どこを通ってもいい
  { const rows = 6; for (let i = 0; i < rows; i++) for (const k of i % 2 ? [-1, 1] : [-1, 0, 1]) { const q = mush(3.6 + i * 6.1, k * (i % 2 ? 3 : 5.4) + (fix() - 0.5), (i % 3) * 0.5, 2.05, M); if (k === (i % 2 ? 1 : -1) && i > 0 && i < 5) gold(q); } go(3.6 + rows * 6.1 - 1.4, 0); T.hub(5, 0); }
  // 2. 段々に高くなる塔: むらさきは高くはねる
  { let v = 3.4, y = 0; for (let i = 0; i < 5; i++) { const q = mush(v, 0, y, 2.4, 17.2); for (const s of [-1, 1]) mush(v + 0.4, s * 5.2, y + 0.6, 1.4, M); if (i === 2) gold(q, 1); v += 7.8; y += 3.1; } go(v - 2.4, y - 1.4); T.hub(5, 90); }
  // 3. 動くきのこ
  { const p = PH(); for (let i = 0; i < 6; i++) { const q = mush(3.7 + i * 6.2, 0, 0, 2, M, 2.8, p + i * 0.8); if (i === 1 || i === 3) gold(q); } go(3.7 + 6 * 6.2 - 1.6, 0); T.hub(5, -90); }
  // 4. 小さなきのこの近道（まん中）と、大きなきのこの回り道（左右）
  { for (let i = 0; i < 7; i++) { const q = mush(3.4 + i * 5.6, (i % 2 ? 1 : -1) * 0.7, 0.2, 1.15, 11.6); if (i === 3) gold(q, 1); } for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const q = mush(4.4 + i * 6.3, s * (6 + Math.sin(i / 5 * Math.PI) * 4), -0.3, 2.2, M); if (i === 2 && s > 0) gold(q); } go(3.4 + 7 * 5.6 - 0.9, 0); T.hub(5.4, 90); }
  // 5. 下へ大ジャンプ → 上へもどる
  { const Y = [0.4, -2.6, -5.4, -5.4, -2.2, 1.2, 4.4], vy = [M, M, M, 17.2, 17.2, 17.2, 17.2]; Y.forEach((y, i) => { const w = i === 2 || i === 3 ? 2.6 : 2.1, q = mush(3.8 + i * 6.6, (i % 2 ? 1 : -1) * 1.5, y, w, vy[i]); mush(4.2 + i * 6.6, (i % 2 ? -1 : 1) * 4.4, y, 1.4, vy[i]); if (i < 6) gold(q); }); C.path.push([c.x, c.y, c.z]); const s = { ...c }; Y.forEach((y, i) => { const f = fwd(s.a), v = 3.8 + i * 6.6; C.path.push([s.x + f[0] * v, s.y + Math.min(y, 1), s.z + f[1] * v]); }); T.go(3.8 + 7 * 6.6 - 1.8, 4.6); C.path.push([c.x, c.y, c.z]); T.hub(5, -90); }
  // 6. さいごの林
  { for (let i = 0; i < 8; i++) { const u = Math.sin(i * 1.15) * 3.6; const q = mush(3.6 + i * 6.1, u, i * 0.45, i % 3 === 2 ? 1.5 : 2, M, i % 4 === 3 ? 2.2 : 0); mush(4 + i * 6.1, u > 0 ? u - 6.4 : u + 6.4, i * 0.45, 1.5, M); if (i === 2 || i === 5) gold(q); } go(3.6 + 8 * 6.1 - 1.6, 3.6); }
  C.save = (p, t) => { let b = 1e9, w = null; for (const q of C.discs) { const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (d < b) { b = d; w = q; } } return [w.x, w.y + 0.4, w.z]; };
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 16 ぐるぐるドラム（生き残り） ==========
// 横にねかせた巨大な筒。輪ごとに、たがいちがいに回る。穴とでっぱりが回ってくる。だんだん速く、床も抜けていく
export const DRUM = { R: 11, W: 3.3, N: 12, EDGE: 0.78 };
function logs(seed, n = 4) {
  const { R, W, N, EDGE } = DRUM, m = n > 5 ? 6 : 5, HW = m * W / 2, C = arena(base("logs", "ぐるぐるドラム", "live", seed, 90, { n, m, bumps: [] }), HW), rnd = rng(seed), d0 = rnd() < 0.5 ? 1 : -1, SA = TAU / N; C.tEnd = Infinity;
  // 輪を12に分ける。0 = 床、1 = 穴、2 = 左半分が穴、3 = 右半分が穴、4 = でっぱり、5 = とちゅうで抜ける床（t 秒）。はじめに上にある所（0 番と両どなり）は床
  C.dr = Array.from({ length: m }, (_, i) => { const L = shuffle([1, 2, 3, 4, 4, 5, 5, 5, 0], rnd), s = Array(N).fill(0); L.forEach((v, j) => s[j + 2] = v); const late = shuffle([26, 44, 62], rnd); let q = 0; return { x0: -HW + i * W, x1: -HW + (i + 1) * W, s, t: s.map(v => v === 5 ? late[q++] + rnd() * 5 : 0), ...turner(i % 2 ? -d0 : d0, 0, 0.15, 0.0031) }; });
  const slot = (q, z, t) => { const a = Math.asin(clamp(z / R, -1, 1)) - q.ang(Math.min(t, C.tEnd)) + SA / 2; return ((Math.floor(a / SA) % N) + N) % N; };
  C.void = (i, z, x, t) => { const q = C.dr[i], k = slot(q, z, t), v = q.s[k]; return v === 1 || (v === 2 && x < (q.x0 + q.x1) / 2) || (v === 3 && x >= (q.x0 + q.x1) / 2) || (v === 5 && Math.min(t, C.tEnd) >= q.t[k]); };
  const rg = x => clamp(Math.floor((x + HW) / W), 0, m - 1); C.rg = rg;
  C.fl = (x, z, y, k) => { if (Math.abs(x) > HW + k || Math.abs(z) > R * EDGE) return null; const c = Math.sqrt(R * R - z * z), h = c - R; if (h > y) return null; let i = rg(x), t = C.t; if (C.void(i, z, x, t)) { if (k <= 0 || (C.void(i, z + 0.22, x, t) && C.void(i, z - 0.22, x, t) && C.void(rg(x + 0.2), z, x + 0.2, t) && C.void(rg(x - 0.2), z, x - 0.2, t))) return null; } const g = Math.abs(z) / c; return { h, q: g > 0.01 ? { dy: g, len: 1, f: [0, -Math.sign(z)], r: [Math.sign(z), 0] } : FLAT }; };
  C.flow = (x, z, t) => { if (t >= C.tEnd) return 0; const c = Math.sqrt(Math.max(1, R * R - z * z)); return C.dr[rg(x)].wt(t) * c + z / c * 5.5 * clamp(t, 0, 1); };
  C.drift = (p, t) => [0, C.flow(p.x, p.z, t)];
  C.drag = (p, dt, t) => { if (!p.ground) return false; const v = C.flow(p.x, p.z, t), fr = (p.st === "slide" ? 17 : p.st === "up" ? 30 : 9) * dt, l = Math.hypot(p.vx, p.vz - v), k = l > 0 ? Math.max(0, 1 - fr / l) : 0; p.vx *= k; p.vz = v + (p.vz - v) * k; return true; };
  // でっぱり: 当たっても転ばず、押していく
  C.bars = []; C.dr.forEach((q, i) => q.s.forEach((v, k) => v === 4 && C.bars.push({ i, k, a: k * SA }))); C.mov = (t, out) => { t = Math.min(t, C.tEnd); C.bars.forEach((b, j) => { const q = C.dr[b.i]; let a = b.a + q.ang(t); a -= Math.round(a / TAU) * TAU; if (Math.abs(a) > 1.1) return; const w = q.wt(t), s = Math.sin(a), c = Math.cos(a), y = (R + 0.34) * c - R, z = (R + 0.34) * s, v = [0, -R * s * w, R * c * w]; out.push({ k: "ridge", i: j, r: 0.42, soft: 1, a: [q.x0 + 0.5, y, z], b: [q.x1 - 0.5, y, z], va: v, vb: v }); }); };
  // コイン: 筒といっしょに回って、またもどってくる
  const L = []; C.dr.forEach((q, i) => q.s.forEach((v, k) => { if (v === 0 && k > 1 || v === 5) L.push([i, k]); })); shuffle(L, rnd); for (let j = 0; j < 17; j++) { const [i, k] = L[j % L.length], q = C.dr[i], big = j < 2, a0 = k * SA + (j >= L.length ? 0.14 : 0), h = big ? 1 : 0.75; C.coins.push({ v: big ? 5 : 1, at: t => { const a = a0 + q.ang(Math.min(t, C.tEnd)); return [(q.x0 + q.x1) / 2, (R + h) * Math.cos(a) - R, (R + h) * Math.sin(a)]; } }); } for (const k of C.coins) k.p = k.at(0);
  C.starts = Array.from({ length: n }, (_, i) => ({ p: [((i % m % 2 ? -1 : 1) * Math.ceil(i % m / 2) + (m % 2 ? 0 : 0.5)) * W, 0, i < m ? 0 : 1.3], a: Math.PI / 2 }));
  C.spot = (p, t) => { let b = null, bs = -1; for (let i = 0; i < m; i++) { const x = (C.dr[i].x0 + C.dr[i].x1) / 2; let s = 0; while (s < 3 && ![-1, 0, 1].some(z => C.void(i, z, x - 0.8, t + s) || C.void(i, z, x + 0.8, t + s))) s += 0.25; s -= Math.abs(i - (p.slot % m)) * 0.05; if (s > bs) { bs = s; b = { p: [x, 0.02, 0], a: Math.PI / 2 }; } } return b; }; C.save = (p, t) => C.spot(p, t + 0.9).p;
  C.outY = -12; C.gate = { bx: HW - 0.5, bz: 2 }; C.kick = 0.8; C.toyD = 26; C.skyDrop = 14; C.view = { R: 25, y: 12, look: -5 }; C.camA = Math.PI / 2; C.shot = { el: 0.12, d: 1.2, up: 0 }; C.HW = HW; return finish(C);
}

// ========== 17 ピンボール坂 ==========
// 1枚の巨大なピンボール台。落ちる所はない。はじく柱と、はねながら転がる玉と、フリッパーに押しもどされる
function pinball(seed) {
  const T = kit("pinball", "ピンボール坂", seed), { C, rnd, PH } = T, W = 21, L = 236; T.first(W, { rail: true }); const Q = T.road(L, 27, W); C.board = Q;
  // かべは、見えている手すりより高くまで効く（高くはじかれても、外へ落ちない）
  for (const s of [-1, 1]) { const p = posOf(Q, 0, s * (W / 2 + 0.1), 5); C.blocks.push({ x: p[0], y: p[1], z: p[2], a: Q.a, len: L, dy: Q.dy, w: 0.7, th: 6, kind: "wall", side: 1 }); }
  { const p = posOf(C.start.q, -0.5, 0, 5); C.blocks.push({ x: p[0], y: p[1], z: p[2], a: 0, len: 0.7, dy: 0, w: W + 1.4, th: 6, kind: "wall", side: 1 }); for (const s of [-1, 1]) { const e = posOf(C.start.q, 0, s * (W / 2 + 0.1), 5); C.blocks.push({ x: e[0], y: e[1], z: e[2], a: 0, len: 13, dy: 0, w: 0.7, th: 6, kind: "wall", side: 1 }); } }
  const bump = (v, u, o = {}) => { const p = posOf(Q, v, u), g = rgt(Q.a); C.bumps.push({ x: p[0], y: p[1], z: p[2], r: o.r || 1, h: 1.25, pow: o.pow, mv: o.side ? { d: [g[0] * o.side, g[1] * o.side], T: o.T || 4.4, ph: o.ph || 0 } : null }); };
  // フリッパー: わきから、パタンと道をはらう
  const flip = (v, k, per, ph) => { const R = W * 0.44, th = t => { const e = t / per + ph, m = e - Math.floor(e); return m < 0.4 ? 0.42 : m < 0.5 ? 0.42 - 0.2 * Math.sin((m - 0.4) / 0.1 * Math.PI / 2) : m < 0.59 ? 0.22 + 2.1 * (m - 0.5) / 0.09 : m < 0.66 ? 2.32 : 2.32 - 1.9 * sm((m - 0.66) / 0.34); }; C.spins.push({ p: posOf(Q, v, k * (W / 2 - 0.5)), arms: [{ a: 0, h: 0.5 }], R, pole: 0.45, h: 1.1, flip: 1, cap: 9, w: 0, ph: 0, ang: t => Q.a + k * th(t), wt: t => k * (th(t + 0.004) - th(t - 0.004)) / 0.008 }); };
  // 玉: 左右のかべではね返りながら転がる
  const balls = (v0, v1, every, sp, r = 1.05) => { const a = posOf(Q, v0), q = { x: a[0], y: a[1], z: a[2], a: Q.a, len: v1 - v0, dy: Q.dy * (v1 - v0) / L, w: W, f: fwd(Q.a), r: rgt(Q.a) }, n = Math.ceil(q.len / sp / every), ph = rnd(); for (let i = 0; i < n; i++) C.rolls.push({ q, r, sp, T: every * n, ph: ph + i / n, look: "steel", zig: { A: W / 2 - r - 0.4, k: 0.5 + rnd() * 0.45, us: Array.from({ length: 7 }, () => rnd() * 4) } }); };
  // 1. はじく柱の林
  for (let i = 0; i < 8; i++) for (const u of i % 2 ? [-7.6, -2.55, 2.55, 7.6] : [-5.1, 0, 5.1]) bump(9 + i * 6, u); T.coin(Q, 21, 2.6); T.coin(Q, 33, -2.6); T.coin(Q, 45, 7.8);
  // 2. フリッパーの門
  { const p = rnd(); [64, 73, 82, 91].forEach((v, i) => { flip(v, i % 2 ? 1 : -1, 3.4 - i * 0.12, p + i * 0.29); T.coin(Q, v + 4.5, i % 2 ? 7.6 : -7.6); }); }
  // 3. 玉の川: 柱のかげで休める
  balls(98, 152, 2.1, 6.8, 0.95); for (const [v, u] of [[108, -6], [108, 6], [118, 0], [128, -6], [128, 6], [138, 0]]) bump(v, u, { r: 1.25 }); T.coin(Q, 116, 0); T.coin(Q, 126, 6, true); T.coin(Q, 136, 0);
  // 4. すべって動く柱
  { const p = PH(); for (let i = 0; i < 6; i++) for (const k of [-1, 0, 1]) bump(158 + i * 5.6, k * 6.6, { r: 1.1, side: 3 * (i % 2 ? 1 : -1), T: 3.8 - i * 0.12, ph: p + i * 0.9 }); T.coin(Q, 161, 0); T.coin(Q, 172, 4); T.coin(Q, 183, -4); }
  // 5. ジャックポット: 玉とフリッパーと、大きな柱
  balls(192, 232, 3.3, 6.2, 0.95); bump(203, 0, { r: 2, pow: 10 }); bump(212, -6.4, { r: 1.5 }); bump(212, 6.4, { r: 1.5 }); { const f = rnd(); flip(219, -1, 3.8, f); flip(219, 1, 3.8, f + 0.5); } T.coin(Q, 199, 0, true); T.coin(Q, 212, 0); T.coin(Q, 224, -6); T.coin(Q, 224, 6);
  for (const v of [60, 97, 154, 190]) T.cp(Q, v); return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 18 UFOライト（点取り） ==========
// 重力の軽い月。動きまわるUFOの光の中にいる間、点が入る。金色の光は小さくて速いが、点は2倍
export const LIT = 1;   // 点が入る間（秒）
function moon(seed, n = 4) {
  const R = 14 + n * 0.55, C = arena(base("moon", "UFOライト", "score", seed, 75, { n, bumps: [] }), R), rnd = rng(seed); C.grav = 0.42; C.gone = new Set(); C.isl = []; const a0 = 0.6;
  // 高い岩: 2.6m と 5m。軽いので、ひとっ跳びで乗れる
  [[0, 0, 3.4, 2.6], [0.62, 0, 2.6, 5], [0.62, 1 / 3, 2.9, 2.6], [0.62, 2 / 3, 2.4, 5], [0.7, 1 / 6, 2.1, 2.6], [0.66, 1 / 2, 2.2, 5], [0.7, 5 / 6, 2.4, 2.6]].forEach(([k, a, r, y]) => { const w = a0 + a * TAU, q = { x: Math.sin(w) * R * k, z: Math.cos(w) * R * k, r, y }; C.isl.push(q); C.poles.push({ x: q.x, z: q.z, y: 0, r: r - 0.05, h: y - 0.32 }); });
  C.fl = (x, z, y, m) => { let b = y >= 0 && x * x + z * z <= (R + m) ** 2 ? { h: 0, q: FLAT } : null; for (const q of C.isl) if (q.y <= y && (!b || q.y > b.h) && (x - q.x) ** 2 + (z - q.z) ** 2 <= (q.r + m) ** 2) b = { h: q.y, q: FLAT }; return b; };
  // UFO: ゆっくりただよう → いそいで遠くへ、のくり返し。L = [時刻, x, z]
  const route = (t0, t1, r, slow, stay, dash) => { const L = [], pt = (x, z, d0, d1) => { let q; for (let g = 0; g < 60; g++) { const a = rnd() * TAU, k = Math.sqrt(rnd()) * (R - r - 0.6); q = [Math.sin(a) * k, Math.cos(a) * k]; const d = Math.hypot(q[0] - x, q[1] - z); if (d > d0 && d < d1) break; } return q; }; let t = t0, [x, z] = pt(0, 0, 3, R); while (t < t1 + 4) { L.push([t, x, z]); const k = 1 + rnd() * 0.4, d = slow * stay * k; [x, z] = pt(x, z, d * 0.6, d * 1.25); t += stay * k; L.push([t, x, z]); [x, z] = pt(x, z, R * 0.6, R * 2); t += dash; } return L; };
  C.ufo = [{ r: 3, r1: 1.9, v: 1, t0: -3, t1: 80, L: route(-3, 80, 3, 2.4, 4, 1.2) }]; if (n > 4) C.ufo.push({ r: 2.8, r1: 1.9, v: 1, t0: 1, t1: 80, L: route(1, 80, 3, 2.6, 3.6, 1.2) }); for (const [t0, t1] of [[10, 24], [32, 47], [54, 74]]) C.ufo.push({ r: 1.8, r1: 1.5, v: 2, gold: 1, t0, t1, L: route(t0, t1, 1.9, 3.6, 2.6, 1.1) });
  C.ufoAt = (u, t) => { t = Math.min(t, C.tEnd); if (t < u.t0 || t > u.t1) return null; const L = u.L; let i = 1; while (i < L.length - 1 && L[i][0] < t) i++; const a = L[i - 1], b = L[i], k = sm((t - a[0]) / (b[0] - a[0])), on = Math.min(1, (t - u.t0) * 1.4, (u.t1 - t) * 1.4); return { x: a[1] + (b[1] - a[1]) * k, z: a[2] + (b[2] - a[2]) * k, r: (u.r + (u.r1 - u.r) * clamp(t / 75, 0, 1)) * on, dash: i % 2 === 0, soon: i % 2 === 1 && b[0] - t < 0.8 }; };
  C.litOf = (x, z, t) => { let v = 0; for (const u of C.ufo) { const q = C.ufoAt(u, t); if (q && (q.x - x) ** 2 + (q.z - z) ** 2 < q.r * q.r) v = Math.max(v, u.v); } return v; };
  C.post = (p, t, dt) => { const v = t > 0 && t < C.tEnd && p.st !== "out" ? C.litOf(p.x, p.z, t) : 0; p.lit = v; if (v) { p.litT = (p.litT || 0) + dt; if (p.litT >= LIT) { p.litT -= LIT; p.ev.push({ e: "lit", v, t }); } } return false; };
  // コイン: 高い岩の上に、順番に出る
  let left = 25; for (let i = 0; left > 0; i++) { const q = C.isl[(i * 3 + 1) % 7], big = i % 5 === 3, t0 = 3 + i * 5.4, k = big ? 1 : Math.min(left, 3); for (let j = 0; j < k; j++) { const a = j * TAU / 3 + i; C.coins.push({ p: [q.x + Math.sin(a) * (big ? 0 : 1.1), q.y + (big ? 1 : 0.75), q.z + Math.cos(a) * (big ? 0 : 1.1)], v: big ? 5 : 1, t0, t1: t0 + 9 }); left -= big ? 5 : 1; } if (left < 5 && (i + 1) % 5 === 3) i++; }
  C.outY = -9; C.gate = { r: R - 1 }; C.starts = ring(n, R * 0.36); C.starts.forEach((s, i) => { const w = a0 + TAU / 12 + i / n * TAU, r = R * 0.38; s.p = [Math.sin(w) * r, 0, Math.cos(w) * r]; s.a = w; }); C.spot = p => { const k = C.starts[p.slot % n]; return { p: [k.p[0], 0, k.p[2]], a: k.a + Math.PI }; }; C.save = p => C.spot(p).p; C.toyD = 26; C.skyDrop = 14; C.view = { R: R * 1.9, y: 13, look: 0 }; C.shot = { el: 0.1, d: 1.3, up: 0 }; return finish(C);
}

// ========== 19 迷路の遺跡 ==========
// 部屋が 5×13。扉を押して、開いた方へ進む。開かない扉もある。道は毎回かわる。行き止まりにはコイン
export const MAZE = { S: 9, NX: 5, NZ: 13, H: 2.7, D: 2.4, T: 0.5 };
function ruins(seed) {
  const { S, NX, NZ, H, D, T: TH } = MAZE, T = kit("ruins", "迷路の遺跡", seed), { C, rnd, c } = T, W = NX * S; T.first(3 * S); T.road(2, 0, 3 * S); C.path.push([c.x, c.y, c.z]); const z0 = c.z, y = c.y, s0 = C.path.length - 1, X = i => (i - (NX - 1) / 2) * -S, id = (i, j) => j * NX + i;   // 列 i は右へ進む（u = 右）
  C.pieces.push({ x: 0, y, z: z0, a: 0, len: NZ * S, dy: 0, w: W + 1, th: 1.2, kind: "flat", own: 1, deck: 1 }); T.go(NZ * S); C.path.push([c.x, c.y, c.z]);
  // 道をほる。答えの道が短すぎ・長すぎのときは、ほり直す（部屋の数で LEN の間）
  const N = NX * NZ, LEN = [23, 29]; let link, exit; for (let g0 = 0; g0 < 60; g0++) { link = Array.from({ length: N }, () => []); const seen = new Set(), dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]], st = [id(2, 0)]; seen.add(st[0]); while (st.length) { const k = st[st.length - 1], i = k % NX, j = Math.floor(k / NX), L = dirs.map(([a, b]) => [i + a, j + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < NX && b < NZ && !seen.has(id(a, b))); if (!L.length) { st.pop(); continue; } const [a, b] = L[Math.floor(rnd() * L.length)], q = id(a, b); seen.add(q); link[k].push(q); link[q].push(k); st.push(q); }
  for (let g = 0; g < 5; g++) { const i = Math.floor(rnd() * NX), j = 1 + Math.floor(rnd() * (NZ - 2)), k = id(i, j), q = id(i, j + 1); if (!link[k].includes(q)) { link[k].push(q); link[q].push(k); } }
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
    let hit = -1; for (let i = 0; i < C.doors.length; i++) { const d = C.doors[i]; if (Math.abs(d.cx - p.x) + Math.abs(d.cz - p.z) > 4 || (d.type && C.open[i] <= t)) continue; const [v, u] = local(d, p.x, p.z); if (Math.abs(u) > d.w / 2 || v < -P.R - 0.04 || v > d.len + P.R || p.y > d.y + d.h) continue; if (p.door !== i) p.ev.push(C.open[i] > t ? { e: "door", i, t, k: d.type } : { e: "lock", i }); hit = i;
      const front = v < d.len / 2, k = (front ? -P.R : d.len + P.R) - v, vn = p.vx * d.f[0] + p.vz * d.f[1]; p.x += d.f[0] * k; p.z += d.f[1] * k; if (front ? vn > 0 : vn < 0) { p.vx -= d.f[0] * vn; p.vz -= d.f[1] * vn; } } p.door = hit; };
  // コイン: 行き止まりの部屋
  { const L = shuffle([...Array(N).keys()].filter(k => link[k].length === 1 && k !== e && Math.floor(k / NX) > 0), rnd), O = shuffle([...Array(N).keys()].filter(k => !L.includes(k) && Math.floor(k / NX) > 0), rnd), all = [...L, ...O]; let left = 25; all.forEach((k, i) => { if (left <= 0) return; const [x, , z] = C.mz.mid(k), big = i < 3, m = big ? 1 : Math.min(2, left); for (let j = 0; j < m; j++) C.coins.push({ p: [x + (big ? 1.7 : 1.6), y + (big ? 1 : 0.7), z + (big ? 1.7 : j * 1.6 - 0.8)], v: big ? 5 : 1, cell: k }); left -= big ? 5 : m; }); }
  C.kitS = { s0, z0 }; T.road(15, 0, W + 1); const Z = T.road(16, 0, 14), out = T.end(Z, 4.5), sIn = C.cum[s0], len = NZ * S;
  C.track = p => { const k = C.mz.cell(p.x, p.z); if (k >= 0) return { s: clamp(sIn + (1 - rem(k, p.x, p.z) / R0) * len, sIn, sIn + len), y }; const v = p.z < z0 + 1 ? Math.min(sIn, p.z) : p.z; return { s: v, y }; };
  C.coins.forEach(q => { q.s = q.cell === undefined ? q.s : C.track({ x: q.p[0], z: q.p[2] }).s; });
  // 入り直したとき: 進んでいた所にいちばん近い部屋へ
  C.back2 = m => { let b = 1e9, w = null; if (m.s < sIn + 1 || m.s >= sIn + len) return null; for (let k = 0; k < N; k++) { const [x, , z] = C.mz.mid(k), d = Math.abs(C.track({ x, z }).s - m.s); if (d < b) { b = d; w = { p: [x + 1.6, y, z - 1.6], a: 0 }; } } return w; };
  C.camA = 0; C.shot = { el: 0.46, d: 1.42, up: -0.2 }; return out;
}

// ========== 20 氷のサーキット ==========
// つるつるの周回コースを2周。加速板に乗り、割れ目をとびこえ、早めに曲がる。青い手すりのない所は落ちる
export const RINK = { HW: 5, LAPS: 2 };
function ice(seed) {
  const C = base("ice", "氷のサーキット", "race", seed, 150, { bumps: [] }), HW = RINK.HW;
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

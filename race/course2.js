// 11〜20 番目のステージ: アスレチックコース10種類の並べ方（画面なしで動く）。しかけの動きは gim.js と sim.js、見た目は scene4.js
// 決まり: 形は毎回同じ（変わるのはタイミングだけ）。はじめの道は first()。コインは合わせて 25。文字の注意は出さない
import { rng, fwd, rgt, posOf } from "./sim.js";
import { base, track, LOW2, MIX, box } from "./course.js";
const TAU = Math.PI * 2, HIGH2 = () => [{ a: 0, h: 1.34, high: 1 }, { a: Math.PI, h: 1.34, high: 1 }];
// ---------- 道具（course.js の track に足す） ----------
function kit(kind, name, seed, o = {}) {
  const C = base(kind, name, "race", seed, 150, { winds: [], press: [], slabs: [], bumps: [], beams: [], ...o }), rnd = rng(seed), T = track(C), c = T.c; let nCr = 0; const PH = () => rnd() * TAU;
  return Object.assign(T, {
    C, rnd, PH, b0: rnd() * TAU,
    first(w = 12, o) { const st = T.road(13, 0, w, o); C.startLine = 9.5; C.start = { q: st, v: 6.2 }; T.cp(st, 6.2); return st; },
    around(q, v, r, n, big) { for (let i = 0; i < n; i++) T.coin(q, v + Math.cos(i * TAU / n + 0.785) * r, Math.sin(i * TAU / n + 0.785) * r, big); },
    // 広場: まん中に回る棒（arms）。deg = 曲がる角度
    plaza(deg = 0, { l = 15, arms, w = 1.35, coins = 0, R, o } = {}) { const q = T.road(l, 0, l, o); T.cp(q, 1.3); if (arms) T.spin(q, l / 2, { R: R || l / 2 - 1.9, w, ph: PH(), arms: arms() }); if (coins) T.around(q, l / 2, 1.35, coins); if (deg) T.turn(q, deg); return q; },
    // ハンマーを続けて: L = [[場所, 1往復の秒], …]
    hams(q, L, { A = 0.58, d = 1.9 } = {}) { const p = PH(); L.forEach(([v, per], i) => T.hammer(q, v, { A, T: per, ph: p + i * d + rnd() * 1.1 })); },
    along3(q, v, { sp = 2.75, per = 2.8 } = {}) { const p = PH(); [-sp, 0, sp].forEach((u, i) => T.hammer(q, v, { u, along: true, A: 0.6, T: per, ph: p + i * TAU / 3 })); },
    // 分かれ道: main = [横, しかけ]（道のりはこちら）、side = [横, しかけ]（近道や大きいコイン）
    branch(u, fn) { const s = { ...c }, P = C.path, r = rgt(c.a); C.path = []; c.x += r[0] * u; c.z += r[1] * u; fn(); C.path = P; Object.assign(c, s); },
    fork(len, dy, main, side, { l0 = 11, l1 = 15, w = 17, deg = 0, o } = {}) { const L = T.road(l0, 0, w, o); T.cp(L, 2.5); T.branch(side[0], side[1]); const s = { ...c }, r = rgt(c.a); C.path.push([c.x, c.y, c.z]); const k = { x: c.x, z: c.z, a: c.a, len, i0: C.path.length - 1 }; c.x += r[0] * main[0]; c.z += r[1] * main[0]; main[1](); C.path.push([c.x, c.y, c.z]); k.i1 = C.path.length; (C.fks = C.fks || []).push(k); Object.assign(c, s); T.go(len, dy); const O = T.road(l1, 0, w, o); T.cp(O, 2.5); if (deg) T.turn(O, deg); return O; },
    // 丸い島。deg = そこで向きを変える、ice = すべる
    hub(R, deg = 0, o = {}) { const f = fwd(c.a), q = { x: c.x + f[0] * (R - 0.8), y: c.y + 0.04, z: c.z + f[1] * (R - 0.8), R, dw: 0, a: c.a, own: 1, ...o }; C.discs.push(q); C.path.push([c.x, c.y, c.z], [q.x, c.y, q.z]); c.a += deg * Math.PI / 180; c.x = q.x; c.z = q.z; T.go(R - 0.8); return q; },
    hubCp(q, a = c.a) { const f = fwd(q.a); C.cps.push({ p: [q.x - f[0] * (q.R - 2.2), q.y, q.z - f[1] * (q.R - 2.2)], a: q.a, w: Math.min(q.R * 1.1, 7) }); },
    // 風: side = 1/-1（横風。右へ/左へ）, "head" 向かい風, "tail" 追い風
    gust(q, v0, v1, side, { pow = 3.4, T: per = 4.6, on = 2.7, ph = rnd(), sh } = {}) { const p = posOf(q, v0), f = fwd(q.a), r = rgt(q.a), k = side === "head" ? -1 : 1, d = typeof side === "string" ? [f[0] * k, f[1] * k] : [r[0] * side, r[1] * side], y = q.y + (q.dy || 0) * v0 / q.len, y2 = q.y + (q.dy || 0) * v1 / q.len; C.winds.push({ x: p[0], z: p[2], a: q.a, len: v1 - v0, w: q.w + 3, y0: Math.min(y, y2), y1: Math.max(y, y2), d, pow, T: per, on, ph, sh, side, ya: y, yb: y2, hw: q.w / 2 }); },
    draft(gap, up, { r = 2.7, T: per = 0, on = 0, ph = rnd(), look } = {}) { const y = c.y; T.go(gap, up); C.path.push([c.x, c.y, c.z]); const w = { up: 1, x: c.x, z: c.z, r, y0: y, top: c.y, T: per, on, ph, look }; C.winds.push(w); return w; },
    press(q, v, u, w, { len = 3.2, T: per = 3.2, ph = rnd(), hi = 3.8 } = {}) { const p = posOf(q, v - len / 2, u), by = q.y + q.dy * (v + (q.dy > 0 ? len / 2 : -len / 2)) / q.len, b = { x: p[0], y: by, z: p[2], a: q.a, len, w, dy: 0, th: 2, kind: "press", pr: 1 }; C.blocks.push(b); C.press.push({ b, by, T: per, ph, hi, ici: kind === "ice" ? 1 : 0 }); C.marks.push({ q, v, u, w: w - 0.2, len: len - 0.2 }); },
    // 押し出す壁: k = 1 右の壁から / -1 左の壁から
    slab(q, v, k, { w = 3.2, T: per = 3.5, ph = rnd(), h = 2.3, L } = {}) { const D = 3.6, r = rgt(q.a), p = posOf(q, v, k * (q.w / 2 + 0.25 + D)), a = Math.atan2(-k * r[0], -k * r[1]), b = { x: p[0], y: p[1] + h, z: p[2], a, len: D, w, dy: 0, th: h + 0.5, kind: "slab" }; C.blocks.push(b); C.slabs.push({ b, bx: p[0], bz: p[2], L: L || q.w * 0.72, T: per, ph, h }); },
    bump(q, v, u, { r = 0.85, side = 0, T: per = 4, ph = 0, h = 1.25, look } = {}) { const p = posOf(q, v, u), g = rgt(q.a); C.bumps.push({ x: p[0], y: p[1], z: p[2], r, h, look, mv: side ? { d: [g[0] * side, g[1] * side], T: per, ph } : null }); },
    // フリッパー: 道のわきから、パタンと道をはらう
    flip(q, v, k, { T: per = 3.3, ph = rnd(), R = q.w * 0.47 } = {}) {
      const th = t => { const e = t / per + ph, m = e - Math.floor(e); return m < 0.36 ? 0.42 : m < 0.46 ? 0.42 - 0.2 * Math.sin((m - 0.36) / 0.1 * Math.PI / 2) : m < 0.54 ? 0.22 + 2.1 * (m - 0.46) / 0.08 : m < 0.62 ? 2.32 : 2.32 - 1.9 * (s => s * s * (3 - 2 * s))((m - 0.62) / 0.38); };
      C.spins.push({ p: posOf(q, v, k * (q.w / 2 - 0.35)), arms: [{ a: 0, h: 0.5 }], R, pole: 0.45, h: 1.1, flip: 1, w: 0, ph: 0, ang: t => q.a + k * th(t), wt: t => k * (th(t + 0.004) - th(t - 0.004)) / 0.008 }); },
    beam(q, v, { lo = 0.45, hi = 3, T: per = 3.4, ph = rnd() } = {}) { const a = posOf(q, v, -q.w / 2), b = posOf(q, v, q.w / 2); C.beams.push({ a: [a[0], a[2]], b: [b[0], b[2]], y: a[1], lo, hi, T: per, ph, f: fwd(q.a) }); },
    // ゆれる板: 道の向き / tilt = 横にかたむく板
    see(gap, len, w, { A = 1.2, T: per = 5.2, ph = PH() } = {}) { T.go(gap); return T.road(len, 0, w, { kind: "see", own: 1, th: 0.6, see: { A, T: per, ph } }); },
    tilt(gap, len, w, { A = 1.3, T: per = 4.8, ph = PH() } = {}) { T.go(gap); const f = fwd(c.a), r = rgt(c.a), q = { x: c.x + f[0] * len / 2 + r[0] * w / 2, y: c.y, z: c.z + f[1] * len / 2 + r[1] * w / 2, a: c.a + Math.PI / 2, len: w, w: len, dy: 0, th: 0.6, kind: "see", own: 1, tilt: 1, see: { A, T: per, ph } }; C.pieces.push(q); C.path.push([c.x, c.y, c.z]); T.go(len); C.path.push([c.x, c.y, c.z]); return q; },
    // つり床: dir = "f" 前後 / "s" 左右。ひもの長さ L、角 A まで
    swing(gap, { len = 4.6, w = 5, L = 8, A = 0.34, dir = "f", T: per = 4.4, ph = PH() } = {}) { T.go(gap); const n = dir === "f" ? fwd(c.a) : rgt(c.a), s = Math.sin(A) * L; return T.road(len, 0, w, { kind: "mv", th: 0.7, mv: { L, A, n, d: [n[0] * s, 0, n[1] * s], T: per, ph } }); },
    // 丸太: 回る丸太の橋 / 道を横切る丸太の列
    log(gap, len, sp, { w = 2.8, rc = 2 } = {}) { T.go(gap); return T.road(len, 0, w, { kind: "log", own: 1, cross: sp, rc }); },
    rollers(n, w, sp) { const L = []; for (let i = 0; i < n; i++) { L.push(T.road(1.7, 0, w, { kind: "roller", own: 1, belt: sp(i) })); T.go(0.18); } return L; },
    mush(gap, dy, { R = 2, vy = 12.4, side = 0, T: per = 5, ph = 0, u = 0 } = {}) { T.go(gap, dy); const r = rgt(c.a), q = { x: c.x + r[0] * u, y: c.y, z: c.z + r[1] * u, R, dw: 0, a: c.a, own: 1, mush: 1 }; if (side) q.mv = { d: [r[0] * side, 0, r[1] * side], T: per, ph }; q.pad = { x: q.x, y: q.y, z: q.z, r: R, vy, own: 1 }; C.discs.push(q); C.pads.push(q.pad); C.path.push([q.x, q.y, q.z]); return q; },
    // くずれる石: rows × cols
    crumbs(rows, cols, { S = 2.4, g = 0.14, hole, dy = 0 } = {}) { const L = []; for (let i = 0; i < rows; i++) { T.go(g, dy); for (let j = 0; j < cols; j++) { if (hole && hole(i, j)) continue; L.push(T.road(S, 0, S, { u: (j - (cols - 1) / 2) * (S + g), side: 1, kind: "crumb", own: 1, th: 0.8, crumb: nCr++ })); } C.path.push([c.x, c.y, c.z]); T.go(S); C.path.push([c.x, c.y, c.z]); } T.go(g); return L; },
    wall(q, v, u, len, w, h) { C.blocks.push({ ...box(q, v, u, len, w, h), look: 1 }); },
    top(x, y, z, v = 1) { C.coins.push({ p: [x, y, z], v }); },
    spinOn(d, w, arms, R) { C.spins.push({ p: [d.x, d.y, d.z], w, ph: PH(), arms: arms(), R: R || d.R - 0.9, pole: 0.45, h: 2 }); },
    rock(q, o) { const n0 = C.rolls.length; T.rolls(q, { rnd, ...o }); for (const b of C.rolls.slice(n0)) { b.look = o.look; if (o.hl) { b.hl = o.hl; b.us = [0]; } } } });
}

// ========== 11 かざぐるま峠 ==========
// 横風（吹く前に羽根が回りだす）・上昇気流・向かい風と干し草のかげ・追い風
function wind(seed) {
  const T = kit("wind", "かざぐるま峠", seed), { C, rnd, c } = T; T.first();
  const A = T.road(36, 6, 9); T.gust(A, 4, 15, 1, { ph: 0.1 + rnd() * 0.3 }); T.gust(A, 20, 32, -1, { ph: 0.6 + rnd() * 0.3 }); T.coin(A, 10, -3.4); T.coin(A, 26, 3.4);
  T.plaza(0, { arms: MIX, coins: 2 });
  const D = T.road(33, 0, 3.6, { kind: "stone" }); T.cp(D, 1.2); [[4, 11, 1], [13, 20, -1], [22, 29, 1]].forEach(([a, b, s], i) => T.gust(D, a, b, s, { pow: 3.1, T: 4.2, on: 2.1, ph: i * 0.37 + rnd() * 0.12 })); T.coin(D, 12, 0); T.coin(D, 21, 0);
  T.plaza(90, { l: 13 });
  T.draft(4.2, 4.6); T.top(c.x, c.y + 0.7, c.z); T.draft(6.3, 2.6); T.top(c.x, c.y + 0.7, c.z); T.go(4.6, -1.4);   // 上昇気流2本で、高い所へ
  T.plaza(-90, { l: 13 });
  // 向かい風の坂: 干し草のかげで休む
  const H = T.road(40, 6, 10, { rail: true }), hay = [[9.5, -2.6], [18, 2.6], [26.5, -2.6], [34, 2.4]]; for (const [v, u] of hay) T.wall(H, v, u, 1.5, 3, 1.7); T.gust(H, 3, 39, "head", { pow: 5.1, T: 5.4, on: 3.1, sh: hay.map(([v, u]) => [v - 3 - 3.4, v - 3, u - 1.7, u + 1.7]) }); T.coin(H, 8.4, -2.6); T.coin(H, 25.4, -2.6);
  const I = T.road(6, 0, 9); T.cp(I, 1.8); T.spinOn(T.disc(6.4, 0.9), -1.2, LOW2); T.road(5, 0, 6); T.spinOn(T.disc(6.4, -1.05), 1.05, LOW2);
  T.fork(30, 0, [-4.5, () => { const q = T.road(30, 0, 7); T.hams(q, [[6, 2.9], [13, 2.8], [20, 2.7], [27, 2.6]], { d: 1.5 }); }], [5.4, () => { T.draft(4.4, 1.6, { r: 2.1 }); for (let i = 0; i < 3; i++) T.draft(5.4, 0, { r: 1.9, T: 3.6, on: 2.7, ph: i * 0.28 }); T.top(c.x, c.y + 0.7, c.z, 5); T.draft(5.4, 0, { r: 1.9 }); }], { deg: 90 });
  { const q = { x: c.x, y: c.y, z: c.z, a: c.a, w: 9, len: 24, dy: 0 }; T.movers(3, { gap: 2.1, len: 5, w: 6, side: 2.2, T: 5.8, ph: T.PH(), step: 1.2 }); T.gust(q, 2, 20, -1, { pow: 2, T: 5, on: 2.6 }); }   // 風の中の動く床
  T.plaza(-90, { l: 13, arms: LOW2, coins: 2 });
  const G = T.road(46, 9.5, 8.6); T.gust(G, 3, 12, 1, { ph: rnd() }); T.gust(G, 15, 24, -1, { ph: rnd() }); T.hams(G, [[29, 2.8], [35, 2.7]]); T.gust(G, 38, 45, 1, { ph: rnd() }); T.coin(G, 8, -3.2); T.coin(G, 19, 3.2); T.coin(G, 32, 2.8); T.coin(G, 41.5, -3.2, true);
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 12 プレス工場 ==========
// 落ちてくるプレス・横へ流れるベルト・昇降台・歯車
function press(seed) {
  const T = kit("press", "プレス工場", seed), { C, rnd, c, b0 } = T, p0 = rnd(); T.first();
  const A = T.road(32, 4.6, 9, { rail: true }); [8, 16.5, 25].forEach((v, i) => T.press(A, v, 0, 7.8, { T: 3.4, ph: p0 + i * 0.36 })); T.coin(A, 8, 3); T.coin(A, 16.5, -3); T.coin(A, 25, 3);
  T.plaza(90, { arms: MIX, coins: 2 });
  // 左右こうごのプレス
  const D = T.road(38, 0, 9.8), p1 = rnd(); [5.5, 12, 18.5, 25, 31.5].forEach((v, i) => { for (const k of [-1, 1]) T.press(D, v, k * 2.45, 4.6, { len: 3.6, T: 3, ph: p1 + (k > 0 ? 0.5 : 0) + i * 0.17 }); }); T.coin(D, 12, 2.4); T.coin(D, 25, -2.4);
  // 昇降台を3つ
  const E = T.road(6, 0, 9); T.cp(E, 1.8); { const p = T.PH(); for (let i = 0; i < 3; i++) { T.go(2, 1.0); const r = T.road(4.8, 0, 5, { kind: "mv", th: 0.8, mv: { d: [0, 1.5, 0], T: 4.8, ph: p + i * 2.1 } }); } T.go(2, 0.8); }
  T.plaza(-90, { l: 13 });
  // 横へ流れるベルト: パンチつき
  const q4 = [2.7, -2.9, 3, -3.1].map(s => T.road(8.5, 0, 8.4, { kind: "flat", cross: s, own: 1 })); q4.forEach((q, i) => { T.punches(q, [[4.2, i % 2 ? -1 : 1]], { T: 2.8, ph: rnd() }); i === 1 && T.coin(q, 4.2, -3); i === 2 && T.coin(q, 4.2, 3); });
  // 分かれ道: 逆向きのほそいベルト＋プレス（大きいコイン）/ 広い道
  T.fork(32, 0, [-4.6, () => { const q = T.road(32, 0, 7.2); T.press(q, 5, 0, 7, { T: 3 }); T.hams(q, [[11.5, 2.8]]); T.press(q, 18, 0, 7, { T: 2.9 }); T.punches(q, [[23.5, 1], [27, -1]], { ph: rnd() }); }], [5.3, () => { const q = T.road(32, 0, 2.6, { belt: -2.4 }); T.press(q, 9, 0, 2.6, { T: 2.7 }); T.press(q, 22, 0, 2.6, { T: 2.7 }); T.coin(q, 15.5, 0, true); }], { deg: 90 });
  const I = T.road(5, 0, 8); T.spinOn(T.disc(6.2, 1.1), -1.1, LOW2); const J = T.road(6, 0, 6); T.press(J, 3, 0, 6, { len: 3, T: 2.9 }); { const K = T.disc(6.2, -1.1); T.top(K.x, K.y + 0.7, K.z - 2.6); T.top(K.x, K.y + 0.7, K.z + 2.6); }
  { const q = T.road(7, 0, 10); T.cp(q, 1.6); for (const u of [-3.3, 0, 3.3]) T.pad(q, 5.6, u, 15.4, 1.3); T.go(4.8, 1.2); }
  T.plaza(-90, { l: 14, arms: HIGH2, coins: 2 });
  // 最後: 3列のプレスの波。空いている列をえらぶ
  const G = T.road(46, 8.4, 9.6, { belt: -1.3 }), p2 = rnd(); [7, 15, 23, 31].forEach((v, i) => [-1, 0, 1].forEach(k => T.press(G, v, k * 3.15, 3.05, { len: 3.4, T: 3.2, ph: p2 + ((k + 1 + i * 2) % 3) / 3 }))); T.hams(G, [[38, 2.7], [43, 2.6]], { d: 2.2 }); T.coin(G, 15, -3.1); T.coin(G, 23, 3.1); T.coin(G, 31, 0, true);
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 13 ブランコ渓谷 ==========
// つり床（前後・左右）・細いつり橋・落石
function swing(seed) {
  const T = kit("swing", "ブランコ渓谷", seed), { C, rnd, c } = T; T.first();
  const A = T.road(26, 4.4, 8.6); T.hams(A, [[8, 3.4], [15, 3.2], [21.5, 3.1]]); T.coin(A, 15, 3);
  const B = T.road(9, 0, 10); T.cp(B, 1.8);
  { const p = T.PH(); T.swing(3.2, { ph: p }); T.swing(5.9, { ph: p + Math.PI }); T.go(3.2); }
  T.plaza(90, { arms: LOW2, coins: 2 });
  { const p = T.PH(); for (let i = 0; i < 4; i++) { const q = T.swing(2.1, { dir: "s", A: 0.32, T: 5, ph: p + i * 1.2 }); if (i === 1 || i === 2) T.coin(q, 2.3, 0); } T.go(2.1, 0.6); }
  T.plaza(-90, { l: 13 });
  // 細いつり橋: 丸太のふりこ
  const D = T.road(33, 1.5, 2.8, { kind: "stone" }); T.hams(D, [[7, 3.2], [16.5, 3.0], [26, 2.9]], { A: 0.62, d: 2 }); T.coin(D, 11.7, 0); T.coin(D, 21.2, 0);
  const E = T.road(11, 0, 11); T.cp(E, 1.8);
  // 岩の足場を、じぐざぐに登る
  for (let i = 0; i < 6; i++) { T.go(1.9, 0.95); const q = T.road(3.6, 0, 3.8, { kind: "stone", u: i ? [-1.5, 1.5][i % 2] : 0 }); if (i === 2 || i === 4) T.coin(q, 1.8, 0); } T.go(2, 0.7);
  T.plaza(90, { arms: MIX, coins: 2 });
  // 分かれ道: ブランコ3つ（大きいコイン）/ 落石の坂道
  T.fork(34, 4.6, [-4.6, () => { const q = T.road(34, 4.6, 7.4); T.rock(q, { sp: 7, r: 1.0, every: 1.75, look: "rock" }); }], [5.2, () => { const p = T.PH(); T.go(0, 1.4); T.swing(3.4, { len: 3.4, w: 3.2, A: 0.36, L: 8, T: 3.9, ph: p }); T.go(0, 0.9); const q = T.swing(6, { len: 3.4, w: 3.2, A: 0.36, L: 8, T: 3.9, ph: p + Math.PI }); T.coin(q, 1.7, 0, true, 1.5); T.go(0, 0.9); T.swing(6, { len: 3.4, w: 3.2, A: 0.36, L: 8, T: 3.9, ph: p }); }], { deg: -90 });
  { const p = T.PH(); T.swing(2.1, { dir: "s", A: 0.32, ph: p, T: 4.8 }); T.swing(4.4, { A: 0.3, ph: p + 1, T: 4.4 }); T.swing(4.4, { dir: "s", A: 0.32, ph: p + 2.4, T: 4.8 }); T.go(2.1); }
  const F = T.road(10, 0, 11); T.cp(F, 1.8); T.coin(F, 5, 3); T.coin(F, 5, -3);
  const G = T.road(46, 9.6, 9.6, { rail: true }); T.rock(G, { sp: 7.2, r: 1.15, every: 1.9, look: "rock" }); T.hams(G, [[14, 2.9], [27, 2.8], [38, 2.7]], { d: 2.2 }); T.coin(G, 20.5, 3.3); T.coin(G, 33, -3.3, true); T.coin(G, 7, -3.3);
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 14 シーソー橋 ==========
function seesaw(seed) {
  const T = kit("seesaw", "シーソー橋", seed), { C, rnd, c } = T; T.first();
  const A = T.road(20, 2.6, 9, { rail: true }); T.hams(A, [[7, 3.4], [14.5, 3.2]]); T.coin(A, 10.7, 3);
  { const B = T.road(7, 0, 9); T.cp(B, 1.8); const p = T.PH(); for (let i = 0; i < 3; i++) { const q = T.see(1.5, 9.5, 6, { A: 1.25, ph: p + i * 2 }); if (i) T.coin(q, 4.7, i % 2 ? 2 : -2, false, 0.9); } T.go(1.5); }
  T.plaza(90, { arms: MIX, coins: 2 });
  // 横にかたむく板
  { const p = T.PH(); for (let i = 0; i < 4; i++) { const q = T.tilt(1.4, 9, 8.4, { A: 1.45, T: 4.8, ph: p + i * 2.2 }); T.top(...posOf(q, 4.2, 0, 0.9)); } T.go(1.4); }
  T.plaza(-90, { l: 13 });
  // シーソーの階段
  { const p = T.PH(); for (let i = 0; i < 4; i++) { T.go(0, 0.95); T.see(1.3, 8.6, 5.6, { A: 1.2, T: 4.9, ph: p + i * 1.7 }); } T.go(1.3, 0.6); }
  T.plaza(90, { arms: LOW2, coins: 2, w: -1.45 });
  // 分かれ道: 長いシーソー1枚（大きいコイン）/ 板かべをぬう道
  T.fork(32, 0, [-4.6, () => { const q = T.road(32, 0, 7.6); [[5, 1.6], [11, -1.6], [17, 1.6]].forEach(([v, u]) => T.wall(q, v, u, 0.7, 4.4, 1.9)); T.punches(q, [[8, 1], [14, -1], [22, 1], [27, -1]], { T: 2.8, ph: rnd() }); }], [5.3, () => { const p = T.PH(); for (let i = 0; i < 2; i++) { const q = T.see(1.3, 13.6, 2.4, { A: 1.9, T: 6.2, ph: p + i * Math.PI }); if (i) T.coin(q, 6.8, 0, true, 1.1); } }], { deg: -90 });
  // かたむく板の上の、ハンマーと棒
  { const q = T.tilt(1.4, 13, 9.6, { A: 1.3, T: 5.4 }); const r = { x: c.x, y: c.y, z: c.z, a: c.a, len: 13, w: 8, dy: 0 }, f = fwd(c.a); r.x -= f[0] * 13; r.z -= f[1] * 13; C.hammers.push(...[4, 9.4].map((v, i) => { const g = posOf(r, v, 0, 10.0); return { p: g, n: [0, 1, 0], d: [rgt(c.a)[0], 0, rgt(c.a)[1]], a: c.a, along: false, A: 0.62, w: TAU / (3 - i * 0.15), ph: T.PH(), road: r, v, u: 0 }; })); T.go(1.4); }
  const I = T.road(8, 0, 10); T.cp(I, 1.8); T.coin(I, 5, 3); T.coin(I, 5, -3);
  { const p = T.PH(); for (let i = 0; i < 2; i++) { T.see(1.5, 8, 5, { A: 1.3, T: 4.6, ph: p + i * 2.4 }); T.tilt(1.5, 7, 7.6, { A: 1.35, T: 4.4, ph: p + 1 + i * 2 }); } T.go(1.5); }
  T.plaza(90, { l: 13 });
  const G = T.road(34, 7, 9.6, { rail: true }); T.rock(G, { sp: 7, r: 1.0, every: 1.6 }); T.coin(G, 12, 3.2); T.coin(G, 24, -3.2);
  { const H = T.road(6, 0, 10); T.cp(H, 1.6); const q = T.see(1.4, 11, 7, { A: 1.6, T: 5 }); T.coin(q, 5.5, 0, true, 1.1); T.go(1.4, 0.4); }
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 15 きのこの森 ==========
// 乗るとはねるきのこを、つぎつぎに渡る
function kinoko(seed) {
  const T = kit("kinoko", "きのこの森", seed), { C, rnd, c } = T; T.first();
  const A = T.road(30, 5, 9.6, { rail: true }); T.rock(A, { sp: 6.6, r: 0.85, every: 1.7, look: "nut" }); T.coin(A, 12, 3); T.coin(A, 20, -3);
  const B = T.road(8, 0, 10); T.cp(B, 1.8); for (let i = 0; i < 4; i++) { T.mush(i ? 6 : 3.6, i ? 0.35 : 0, { R: 2.3 }); if (i % 2) T.top(c.x, c.y + 3.2, c.z); } T.go(4.2, 0.2);
  T.plaza(90, { arms: LOW2, coins: 2 });
  // じぐざぐに登る
  { const s = [38, -76, 76, -76, 76]; for (let i = 0; i < 5; i++) { c.a += s[i] * Math.PI / 180; T.mush(i ? 5.8 : 4.2, 1.25, { R: 2.2, vy: 12.8 }); if (i % 2 === 0 && i) T.top(c.x, c.y + 3.2, c.z); } c.a += -38 * Math.PI / 180; T.go(4.6, 0.6); }
  T.plaza(-90, { l: 13 });
  // 葉っぱの細道とハンマー
  const D = T.road(28, 2, 4.4, { kind: "stone" }); T.hams(D, [[7, 3], [14, 2.9], [21, 2.8]]); T.coin(D, 10.5, 1.3); T.coin(D, 17.5, -1.3);
  T.plaza(90, { arms: MIX });
  // 動くきのこ
  { const p = T.PH(); for (let i = 0; i < 4; i++) { const q = T.mush(i ? 6 : 4.4, 0.3, { R: 2.3, side: 2.1, T: 5.2, ph: p + i * 1.4 }); if (i === 2) T.top(c.x, c.y + 3, c.z); } T.go(4.8, 0.2); }
  // 分かれ道: 小さいきのこ（大きいコイン）/ 広い道
  T.fork(33, 0, [-4.6, () => { const q = T.road(33, 0, 7.2); T.hams(q, [[6, 2.8], [12.5, 2.7]]); T.spin(q, 20, { R: 3.4, w: 1.7, ph: T.PH(), arms: LOW2() }); T.hams(q, [[27, 2.6]]); }], [5.4, () => { for (let i = 0; i < 6; i++) { T.mush(i ? 5.4 : 3.2, 0, { R: 1.35, vy: 11.4 }); if (i === 3) T.top(c.x, c.y + 2.6, c.z, 5); } }], { deg: -90 });
  // 大きく高くはねる
  for (let i = 0; i < 3; i++) { T.mush(i ? 7.2 : 4.8, i ? 3.2 : 0, { R: 2.6, vy: 17.2 }); if (i) T.top(c.x, c.y + 4.6, c.z); } T.go(5.4, 2.4);
  T.plaza(90, { l: 14, arms: LOW2, w: -1.5 });
  const G = T.road(44, 8.6, 9.6, { rail: true }); for (const [v, u] of [[7, -2.6], [13.5, 2.6], [20, -2.4]]) T.bump(G, v, u, { r: 1, h: 1.2, look: "stump" }); T.rock(G, { sp: 7, r: 0.95, every: 1.8, look: "nut" }); T.along3(G, 35); T.coin(G, 7, 2.6); T.coin(G, 13.5, -2.6); T.coin(G, 35, -2.75, true);
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 16 丸太流し ==========
// 回る丸太の橋・道を横切る丸太・川を流れるいかだ
function logs(seed) {
  const T = kit("logs", "丸太流し", seed, { water: 1 }), { C, rnd, c } = T; T.first();
  const A = T.road(32, 5, 8.4, { rail: true }); T.rock(A, { sp: 5.2, r: 0.38, every: 2.5, hl: 3.7, look: "log" }); T.coin(A, 13, 2.6, false, 1.5); T.coin(A, 22, -2.6, false, 1.5);
  T.plaza(0, { arms: MIX, coins: 2 });
  const L = [2.2, -2.4, 2.6].map((s, i) => T.log(i ? 1.2 : 0.7, 12, s)); L.forEach((q, i) => T.coin(q, 6, 0, false, 0.8)); T.go(0.8);
  T.plaza(90, { l: 13 });
  // 道を横切る丸太: 進む向き・もどす向き
  { const N = T.rollers(16, 7.6, i => i % 8 < 5 ? -2.6 : 3.2), h = { x: N[0].x, y: N[0].y, z: N[0].z, a: c.a, len: 30, w: 7.6, dy: 0 }; [6, 14, 22].forEach((v, i) => T.hammer(h, v, { A: 0.58, T: 3.1 - i * 0.1, ph: T.PH() })); C.marks.length -= 3; T.coin(h, 10, 2.8); T.coin(h, 18, -2.8); }
  T.plaza(-90, { l: 13, arms: LOW2 });
  // 川を流れるいかだ
  T.movers(4, { gap: 2, len: 3.8, w: 5, side: 3, T: 5.6, ph: T.PH(), step: 1.5 }).forEach((q, i) => i % 2 && T.coin(q, 1.9, 0));
  // 分かれ道: 細い丸太（大きいコイン）/ パンチとハンマーの道
  T.fork(31, 0, [-4.6, () => { const q = T.road(31, 0, 7); T.hams(q, [[5.5, 2.9], [18, 2.7]]); T.punches(q, [[11.5, 1], [24.5, -1]], { ph: rnd(), T: 2.7 }); }], [5.2, () => { T.log(0.6, 14, 1.5, { w: 2, rc: 1.4 }); const q = T.log(1.2, 14, -1.7, { w: 2, rc: 1.4 }); T.coin(q, 7, 0, true); }], { deg: 90 });
  T.spinOn(T.disc(6.4, 1.05), -1.1, LOW2); T.road(5, 0, 6); { const d = T.disc(6.4, -0.95); T.spinOn(d, 1.3, MIX); } const E = T.road(9, 0, 10); T.cp(E, 1.8); T.coin(E, 4.5, 3); T.coin(E, 4.5, -3);
  { const p = T.log(0.8, 12, -2.5), q = T.log(1.2, 12, 2.6); T.hammer({ ...q, w: 6 }, 6.5, { A: 0.6, T: 3, ph: T.PH() }); C.marks.length--; T.coin(p, 6.5, 0, false, 0.8); T.go(0.8); }
  T.plaza(-90, { l: 13 });
  const G = T.road(48, 9.6, 9, { rail: true }); T.rock(G, { sp: 5.4, r: 0.38, every: 2.7, hl: 4, look: "log" }); T.hams(G, [[20, 2.9]]); T.along3(G, 40, { sp: 2.7 }); T.coin(G, 20, 3, false, 1.5); T.coin(G, 40, 2.7, true);
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 17 ピンボール坂 ==========
// はじく柱・フリッパー・鉄の玉
function pinball(seed) {
  const T = kit("pinball", "ピンボール坂", seed), { C, rnd, c } = T; T.first();
  const A = T.road(36, 5.4, 10, { rail: true }); [[6, 0], [11, -2.9], [11, 2.9], [16.5, 0], [22, -2.9], [22, 2.9], [28, -1.2], [28, 2.8]].forEach(([v, u]) => T.bump(A, v, u)); T.coin(A, 16.5, 2.4); T.coin(A, 22, 0);
  T.plaza(90, { arms: MIX, coins: 2 });
  // フリッパー
  const D = T.road(38, 4.4, 9.4, { rail: true }), p = rnd(); [[8, 1], [15, -1], [22, 1], [29, -1]].forEach(([v, k], i) => T.flip(D, v, k, { ph: p + i * 0.31 })); T.bump(D, 11.5, -2.4); T.bump(D, 18.5, 2.4); T.bump(D, 25.5, -2.4); T.coin(D, 11.5, 2.4); T.coin(D, 25.5, 2.4);
  T.plaza(-90, { l: 13 });
  // 動くバンパーの広場
  const F = T.road(30, 0, 13); { const q = T.PH(); [5, 11.5, 18, 24.5].forEach((v, i) => { for (const u of i % 2 ? [-4, 0, 4] : [-2.2, 2.2]) T.bump(F, v, u, { r: 0.95, side: 2.1, T: 4.6, ph: q + i * 1.6 }); }); } T.coin(F, 8.2, 0); T.coin(F, 21.2, 0);
  { const q = T.road(7, 0, 11); T.cp(q, 1.6); for (const u of [-3.6, 0, 3.6]) T.pad(q, 5.6, u, 15.4, 1.35); T.go(4.8, 1.2); }
  T.plaza(90, { l: 14, arms: LOW2, w: -1.6, coins: 2 });
  T.spinOn(T.disc(6.4, 1.2), -1.25, LOW2); const J = T.road(6, 0, 6); T.bump(J, 3, 1.6, { r: 0.7 }); T.bump(J, 3, -1.6, { r: 0.7 }); { const d = T.disc(6.4, -1.2); T.bump({ x: d.x, y: d.y, z: d.z, a: d.a, len: 1, dy: 0 }, 0, 0, { r: 1.2 }); }
  // 分かれ道: 細いレーン（大きいコイン）/ フリッパーとバンパー
  T.fork(33, 0, [-4.6, () => { const q = T.road(33, 0, 7.6, { rail: true }); T.bump(q, 5, 0); T.flip(q, 11, 1); T.bump(q, 16, 1.4); T.flip(q, 21, -1); T.bump(q, 27, -1.2); }], [5.4, () => { const q = T.road(33, 0, 1.9, { kind: "stone" }); [[8, 1.75], [15, -1.75], [22, 1.75]].forEach(([v, u]) => T.bump(q, v, u, { r: 0.55, side: 0.75, T: 2.6, ph: v })); T.coin(q, 18.5, 0, true); }], { deg: -90 });
  T.movers(3, { gap: 2.1, len: 5, w: 5.4, side: 2.4, T: 5.4, ph: T.PH(), step: 1.3 }).forEach((q, i) => i === 1 && T.coin(q, 2.5, 0));
  const K = T.road(8, 0, 11); T.cp(K, 1.8); T.coin(K, 4, 3); T.coin(K, 4, -3);
  // 最後: 鉄の玉が転がる坂
  const G = T.road(48, 9.6, 10, { rail: true }); T.rock(G, { sp: 7.6, r: 0.95, every: 1.8, look: "steel" }); [[8, -3], [8, 3], [15, 0], [30, -3], [30, 3]].forEach(([v, u]) => T.bump(G, v, u)); T.flip(G, 22, 1); T.flip(G, 37, -1); T.coin(G, 15, 3.2); T.coin(G, 15, -3.2); T.coin(G, 30, 0, true);
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 18 月面さんぽ ==========
// 重力が弱い。大きく高く、ゆっくり跳べる
function moon(seed) {
  const T = kit("moon", "月面さんぽ", seed, { grav: 0.42 }), { C, rnd, c } = T; T.first();
  const A = T.road(12, 1, 10); T.coin(A, 6, 0, false, 3); for (let i = 0; i < 3; i++) { T.go(6, 0.5); const q = T.hub(3.6, [0, 28, -28][i]); if (i) T.top(q.x, q.y + 2.8, q.z); } T.go(6, 0.4);
  const B = T.plaza(90, { arms: LOW2, w: 1.7, coins: 2, l: 16 });
  // 光の棒の通路
  const D = T.road(40, 0, 8), p = rnd(); [7, 14, 21, 28, 35].forEach((v, i) => T.beam(D, v, { T: 4.4 - i * 0.12, ph: p + i * 0.3, hi: 3.5 })); T.coin(D, 17.5, 0); T.coin(D, 31.5, 0); { const q = T.road(8, 0, 10); T.cp(q, 1.8); }
  // 高い段だん（ふつうの重力では登れない高さ）
  for (let i = 0; i < 4; i++) { T.go(3.4, 2.1); const q = T.road(6.8, 0, 7.4, { kind: "stone", u: [-1.2, 1.2][i % 2] }); if (i === 1 || i === 3) T.coin(q, 3.4, 0); } T.go(3.4, 1.7);
  T.plaza(-90, { l: 14 });
  { const d = T.disc(8, 0.8); T.spinOn(d, -1.35, () => [0, 1, 2].map(i => ({ a: i * TAU / 3, h: 0.5 }))); }
  // UFOの光で上へ
  const E = T.road(8, 0, 10); T.cp(E, 1.8); T.draft(4, 7, { r: 2.9, look: "ufo" }); T.top(c.x, c.y + 0.7, c.z); T.draft(7.4, 4.5, { r: 2.9, look: "ufo", T: 5, on: 3.9 }); T.top(c.x, c.y + 0.7, c.z); T.go(5, -1.6);
  // 分かれ道: 遠くの小さい岩（大きいコイン）/ 隕石の坂
  T.fork(38, 3, [-4.8, () => { const q = T.road(38, 3, 7.6); T.rock(q, { sp: 7.4, r: 1.05, every: 1.6, look: "meteor" }); T.beam(q, 12, { hi: 3.6, T: 4 }); T.beam(q, 27, { hi: 3.6, T: 4 }); }], [5.6, () => { T.go(1.2, 0.8); for (let i = 0; i < 3; i++) { T.go(i ? 7.6 : 5, 0.6); const q = T.hub(1.7, 0); if (i === 1) T.top(q.x, q.y + 1.1, q.z, 5); } }], { deg: 90 });
  { const p = T.PH(); for (let i = 0; i < 3; i++) { T.go(5.6, 0.5); const r = rgt(c.a), q = T.road(4.6, 0, 5, { kind: "mv", th: 0.8, mv: { d: i === 1 ? [0, 1.8, 0] : [r[0] * 3, 0, r[1] * 3], T: 5.6, ph: p + i * 1.5 } }); i === 1 && T.coin(q, 2.3, 0, false, 2.6); } T.go(5.6, 0.4); }
  T.plaza(-90, { l: 15, arms: MIX, w: 1.6 });
  const G = T.road(50, 9.5, 9.6), g = rnd(); T.rock(G, { sp: 7.6, r: 1.15, every: 1.7, look: "meteor" }); [10, 20, 30, 40].forEach((v, i) => T.beam(G, v, { T: 4, ph: g + i * 0.27, hi: 3.8 })); T.coin(G, 15, 3.2); T.coin(G, 25, -3.2); T.coin(G, 35, 3.2); T.coin(G, 44, -3.2, true);
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 19 くずれる遺跡 ==========
// 踏むと落ちる石・押し出す壁・大きな石の玉
function ruins(seed) {
  const T = kit("ruins", "くずれる遺跡", seed), { C, rnd, c } = T; T.first();
  const A = T.road(32, 5, 8.4), p = rnd(); [[7, 1], [13.5, -1], [20, 1], [26.5, -1]].forEach(([v, k], i) => T.slab(A, v, k, { ph: p + i * 0.29 })); T.coin(A, 13.5, 2.6); T.coin(A, 26.5, 2.6);
  T.plaza(0, { arms: MIX, coins: 2 });
  { const L = T.crumbs(10, 3, { hole: (i, j) => (i === 3 && j === 0) || (i === 5 && j === 2) || (i === 7 && j === 1) }); T.coin(L[8], 1.2, 0); T.coin(L[19], 1.2, 0); }
  T.plaza(90, { l: 13 });
  // がけの細道: 左のかべから、次々に押し出す
  const D = T.road(42, 0, 4.4, { kind: "stone" }), p1 = rnd(); [6, 12, 18, 24, 30, 36].forEach((v, i) => T.slab(D, v, -1, { T: 3.4, ph: p1 - i * 0.21, L: 3.6, w: 3.4 })); T.coin(D, 9, -1.4); T.coin(D, 21, -1.4); T.coin(D, 33, -1.4);
  T.plaza(-90, { l: 13, arms: LOW2 });
  // 1枚ずつの石を、とびとびに
  for (let i = 0; i < 7; i++) { T.go(1.8, 0.25); const u = [1.3, -1.3][i % 2], r = rgt(c.a); c.x += r[0] * u; c.z += r[1] * u; const L = T.crumbs(1, 1, { S: 3, g: 0 }); c.x -= r[0] * u; c.z -= r[1] * u; if (i === 2 || i === 5) T.coin(L[0], 1.5, 0); } T.go(1.8, 0.2);
  // 分かれ道: 1列のくずれる石（大きいコイン）/ ハンマーと押し出す壁
  T.fork(32, 0, [-4.6, () => { const q = T.road(32, 0, 7); T.hams(q, [[5.5, 2.9], [18, 2.7]]); T.slab(q, 11.8, -1, {}); T.slab(q, 24.5, -1, {}); }], [5.3, () => { T.go(0.3); for (let i = 0; i < 4; i++) { const L = T.crumbs(2, 1, { S: 2.6 }); if (i === 2) T.coin(L[0], 1.3, 0, true); T.go(2.1); } }], { deg: 90 });
  // 大きな石の玉
  const E = T.road(38, 6.6, 10.4, { rail: true }); T.rock(E, { sp: 7, r: 1.75, every: 2.5, lanes: 2, look: "rock" }); T.coin(E, 12, 3.4); T.coin(E, 26, -3.4);
  T.plaza(-90, { l: 14, arms: HIGH2 });
  { const L = T.crumbs(5, 3, { dy: 0.28 }); T.coin(L[7], 1.2, 0); const h = { x: L[0].x, y: L[0].y + 0.8, z: L[0].z, a: c.a, len: 14, w: 9, dy: 0 }, r = rgt(c.a); h.x = L[1].x; h.z = L[1].z; T.hammer(h, 6.3, { A: 0.56, T: 3, ph: T.PH() }); C.marks.length--; }
  const F = T.road(12, 1.6, 9); T.cp(F, 1.6); T.slab(F, 6.5, 1, {});
  { const L = T.crumbs(4, 4, { dy: 0.28, hole: (i, j) => (i + j) % 5 === 0 }); T.coin(L[6], 1.2, 0); }
  const G = T.road(26, 5.4, 9); T.cp(G, 1.4); T.slab(G, 7, 1, {}); T.hams(G, [[12, 2.8]]); T.along3(G, 20, { sp: 2.8 }); T.coin(G, 20, 0, true);
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 20 つるつる氷河 ==========
// すべる床。急に止まれない・曲がれない
function ice(seed) {
  const T = kit("ice", "つるつる氷河", seed), { C, rnd, c } = T, I = { kind: "ice", ice: 1 }; T.first();
  const A = T.road(32, 2, 9, { ...I, rail: true }); T.hams(A, [[9, 3.3], [17, 3.1], [25, 3]]); T.coin(A, 13, 3); T.coin(A, 21, -3);
  T.plaza(0, { arms: LOW2, coins: 2 });
  // くねくねの氷の道
  { const s = [30, -60, 60, -30]; for (let i = 0; i < 4; i++) { const q = T.road(11, 0.4, 5.2, I); if (i === 2) T.cp(q, 1.4); if (i === 1) T.coin(q, 5.5, 0); const h = T.hub(i === 3 ? 6.4 : 4.4, s[i], { ice: 1 }); if (i === 2) T.top(h.x, h.y + 0.7, h.z); } }
  T.plaza(90, { l: 14, arms: MIX });
  // 流氷
  { const p = T.PH(); for (let i = 0; i < 4; i++) { T.go(2); const r = rgt(c.a), q = T.road(5.4, 0, 5.8, { kind: "mv", th: 0.8, ice: 1, mv: { d: [r[0] * 1.9, 0, r[1] * 1.9], T: 6, ph: p + i * 1.3 } }); i % 2 && T.coin(q, 2.7, 0); } T.go(2); }
  T.plaza(-90, { l: 14 });
  // いっきにすべりおりる
  const D = T.road(58, -13, 11, { ...I, rail: true }); T.cp(D, 1); [[12, -2.6], [20, 2.6], [28, 0], [36, -3], [36, 3], [45, 0]].forEach(([v, u]) => T.bump(D, v, u, { r: 0.95, h: 1.5, look: "snow" })); T.coin(D, 12, 2.4); T.coin(D, 36, 0); T.coin(D, 50, 0);
  const E = T.road(18, 0, 14); T.cp(E, 3); T.turn(E, -90); C.path.pop(); { const f = fwd(c.a); c.x = E.x + fwd(E.a)[0] * 9 + f[0] * 7; c.z = E.z + fwd(E.a)[1] * 9 + f[1] * 7; C.path.push([E.x + fwd(E.a)[0] * 9, E.y, E.z + fwd(E.a)[1] * 9]); }
  // つららが落ちてくる広間
  const F = T.road(36, 0, 9.6, I), p = rnd(); [6, 12.5, 19, 25.5, 31].forEach((v, i) => [-1, 0, 1].forEach(k => { if ((k + 1 + i) % 3) T.press(F, v, k * 3.1, 2.5, { len: 2.5, T: 3.3, ph: p + i * 0.23 + (k + 1) * 0.31 }); })); T.coin(F, 9.2, 0); T.coin(F, 22, 0);
  // 分かれ道: 細い氷の橋（大きいコイン）/ 石がすべってくる道
  T.fork(32, 1.6, [-4.6, () => { const q = T.road(32, 1.6, 7.4, I); T.rock(q, { sp: 6, r: 0.8, every: 1.9, look: "curl" }); }], [5.3, () => { const q = T.road(32, 1.6, 2.1, I); T.coin(q, 16, 0, true); T.hams(q, [[9, 3], [23, 2.8]]); }], { deg: 90 });
  { const h = T.hub(6.6, 0, { ice: 1 }); T.spinOn(h, 1.35, LOW2); T.road(5, 0, 5.4, I); const g = T.hub(6.6, 0, { ice: 1 }); T.spinOn(g, -1.5, LOW2); } const J = T.road(8, 0, 10); T.cp(J, 1.8);
  // 最後: 雪の坂と雪玉。とちゅうに氷のすじ
  const G = T.road(17, 3.4, 9.6, { rail: true }), G2 = T.road(9, 1.8, 9.6, { ...I, rail: true }), G3 = T.road(22, 4.6, 9.6, { rail: true }); T.cp(G, 1); T.rock(G, { sp: 6.6, r: 1.05, every: 1.9, look: "snow" }); T.rock(G3, { sp: 6.6, r: 1.05, every: 1.9, look: "snow" }); T.hams(G2, [[4.5, 2.8]]); T.along3(G3, 13, { sp: 2.9 }); T.coin(G, 9, -3); T.coin(G2, 4.5, 3); T.coin(G3, 13, 2.9, true);
  return T.end(T.road(16, 0, 14), 4.5);
}

export const BUILD2 = { wind, press, swing, seesaw, kinoko, logs, pinball, moon, ruins, ice };

// 作りこんだ12ステージの並べ方（画面なしで動く）。しかけの動きは gim.js と sim.js、見た目は parts2.js・scene4.js
// 決まり: 全部ゴールまで走るレース。コースごとに、そこにしか出ないしかけを4つ以上持たせて、区間ごとに遊びを変える（同じ遊びを続けない）。文字の注意は出さない。コインは 1 = 100・5 = 500・10 = 1000・50 = 5000
import { P, rng, fwd, rgt, posOf, local, boxFloor, finish, pathAt, progress } from "./sim.js";
import { base, track, shuffle, box } from "./course.js";
import { FAKE } from "./gim.js"; import { ballRun } from "./gim5.js";
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, FLAT = { dy: 0, len: 1, f: [0, 1], r: [1, 0] };
export const LOW = () => [{ a: 0, h: 0.5 }, { a: Math.PI, h: 0.5 }], MIX = () => [{ a: 0, h: 0.5 }, { a: Math.PI, h: 0.5 }, { a: Math.PI / 2, h: 1.34, high: 1 }];
// ---------- 道具（course.js の track に足す） ----------
export function kit(kind, name, seed, o = {}) {
  const C = base(kind, name, "race", seed, 180, { bumps: [], winds: [], press: [], slabs: [], beams: [], lamps: [], tubes: [], lads: [], zips: [], pipes: [], ...o }), rnd = rng(seed), T = track(C), c = T.c, PH = () => rnd() * TAU; let nCr = 0;
  return Object.assign(T, {
    C, rnd, PH,
    first(w = 12, o) { const st = T.road(13, 0, w, o); C.startLine = 9.5; C.start = { q: st, v: 6.2 }; T.cp(st, 6.2); return st; },
    // 四角い広場。deg = 曲がる角度
    sq(deg = 0, l = 13, o) { const q = T.road(l, 0, l, o); T.cp(q, 1.5); if (deg) T.turn(q, deg); return q; },
    top(x, y, z, v = 1) { C.coins.push({ p: [x, y, z], v }); },   // 場所を直に決めるコイン
    here(len = 1, w = 9) { return { x: c.x, y: c.y, z: c.z, a: c.a, len, w, dy: 0, f: fwd(c.a), r: rgt(c.a) }; },
    // 段: 跳んで上がる（1.5m まで跳べる。つかめば 3m まで）
    step(h) { C.path.push([c.x, c.y, c.z]); c.y += h; },
    // がけ: h だけ上がる。us = はしごを置く横の場所（つぎの道は、厚みを h にすると岩のかべになる）
    up(h, us = [0], w = 1.8) { const f = fwd(c.a), r = rgt(c.a); for (const u of us) C.lads.push({ x: c.x + r[0] * u - f[0] * 0.05, y0: c.y, z: c.z + r[1] * u - f[1] * 0.05, a: c.a, w, y1: c.y + h }); T.step(h); },
    // 急なすべり台（勝手にすべる）。dy は負の数
    slide(len, dy, w, o = {}) { return T.road(len, dy, w, { kind: "sld", sld: 1, rail: true, ...o }); },
    // 曲がる道・曲がるすべり台: n 枚の板を少しずつ重ねてつなぐ
    bend(len, dy, w, deg, n, o = {}) { const L = [], n0 = C.pieces.length, J = [[c.x, c.y, c.z, c.a]], d = deg / n * Math.PI / 180, e = Math.abs(Math.tan(d / 2)) * w / 2 + 0.15, l = len / n, k = dy / len; for (let i = 0; i < n; i++) { c.a += d / 2; const f = fwd(c.a), s = { ...c }; c.x -= f[0] * (i ? e : 0); c.z -= f[1] * (i ? e : 0); c.y -= k * (i ? e : 0); const m = l + (i ? e : 0) + (i < n - 1 ? e : 0); L.push(T.road(m, k * m, w, { side: 1, ...o })); Object.assign(c, s); C.path.push([c.x, c.y, c.z]); T.go(l, k * l); c.a += d / 2; J.push([c.x, c.y, c.z, c.a]); } C.path.push([c.x, c.y, c.z]); for (const q of C.pieces.slice(n0)) q.own = 1; (C.ribs = C.ribs || []).push({ J, w, kind: o.kind || "slope", rail: o.rail, sld: o.sld }); return L; },
    // 昇降機: 下で待つ → 上がる → 上で待つ → 下りる
    elev(h, { len = 5, w = 5, T: per = 7, ph = rnd(), g = 0.2 } = {}) { T.go(g); const q = T.road(len, 0, w, { kind: "mv", th: 0.8, mv: { E: h, T: per, ph } }), m = posOf(q, len / 2); C.path.push([...m], [m[0], m[1] + h, m[2]]); c.y += h; T.go(g); return q; },
    // ロープですべり下りる: 今いる所のふちから、len 先・dy 下へ。us = ロープの横の場所
    zip(len, dy, us = [-1.7, 1.7]) { const f = fwd(c.a), r = rgt(c.a), p = (v, u, y) => [c.x + f[0] * v + r[0] * u, c.y + y, c.z + f[1] * v + r[1] * u]; for (const u of us) C.zips.push({ a: p(-0.6, u, 2.3), b: p(len + 1.6, u, dy + 2.4), ca: c.a }); C.path.push([c.x, c.y, c.z]); T.go(len, dy); C.path.push([c.x, c.y, c.z]); },
    // 土管: (v,u) から入って (v2,u2) から出る。back = もどされる土管（色がちがう）
    pipe(q, v, u, q2, v2, u2, o = {}) { const p = posOf(q, v, u), e = posOf(q2, v2, u2); C.pipes.push({ x: p[0], y: p[1], z: p[2], r: 0.8, T: 0.95, to: { x: e[0], y: e[1], z: e[2], a: q2.a, v: o.v ?? 5, vy: o.vy ?? 7 }, back: o.back }); },
    // 宝石（5000）: 4回に1回くらい出る。ふだんは 1000
    gem(q, v, u, h) { T.coin(q, v, u, C.gem = C.gem ?? (rng(seed + 99)() < 0.25 ? 50 : 10), h); },
    row(q, v0, u, n, d = 1.7) { for (let i = 0; i < n; i++) T.coin(q, v0 + i * d, u); },
    branch(u, fn) { const s = { ...c }, P = C.path, r = rgt(c.a); C.path = []; c.x += r[0] * u; c.z += r[1] * u; fn(); C.path = P; Object.assign(c, s); },
    // 分かれ道: main = [横, しかけ]（道のりはこちら）、side = [横, しかけ]（近道や大きいコイン）
    fork(len, main, side, { l0 = 10, l1 = 12, w = 17, dy = 0, th = 1.2 } = {}) { const L = T.road(l0, 0, w, { th }); T.cp(L, 2.5); T.branch(side[0], side[1]); const s = { ...c }, r = rgt(c.a); C.path.push([c.x, c.y, c.z]); const k = { x: c.x, z: c.z, a: c.a, len, i0: C.path.length - 1 }; c.x += r[0] * main[0]; c.z += r[1] * main[0]; main[1](); C.path.push([c.x, c.y, c.z]); k.i1 = C.path.length; (C.fks = C.fks || []).push(k); Object.assign(c, s); T.go(len, dy); const O = T.road(l1, 0, w); T.cp(O, 2.5); return O; },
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
    // ピンボールのフリッパー: ふだんは内がわへ下がって止まり、パチンと はね上げて、前へ飛ばす。k = 1 右 / -1 左
    flap(q, v, u, k, { R = 9, T: per = 2.6, ph = rnd(), dn = 1.95, up = 0.95 } = {}) { const el = t => { const e = t / per + ph; return (e - Math.floor(e)) * per - per + 0.95; }, th = t => { const s = el(t); return s < 0 ? dn : s < 0.24 ? dn + 0.13 * sm(s / 0.24) : s < 0.33 ? dn + 0.13 + (up - dn - 0.13) * (s - 0.24) / 0.09 : s < 0.45 ? up : up + (dn - up) * sm((s - 0.45) / 0.5); }; C.spins.push({ p: posOf(q, v, u), arms: [{ a: 0, h: 0.5 }], R, pole: 0.5, h: 1.1, flip: 1, big: 1, cap: 9.5, w: 0, ph: 0, ang: t => q.a + k * th(t), wt: t => k * (th(t + 0.004) - th(t - 0.004)) / 0.008, soft: t => { const s = el(t); return s < 0.23 || s > 0.35; } }); },
    // はじく三角: P = かどの並び [v,u]、hot = はじく辺
    kick(q, P, hot, o = {}) { let A = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length]; A += a[0] * b[1] - b[0] * a[1]; }); const V = P.map(a => a[0]), U = P.map(a => a[1]); (C.kicks = C.kicks || []).push({ q, P, hot, h: 1.25, cw: A > 0 ? 1 : -1, box: [Math.min(...V) - 0.5, Math.max(...V) + 0.5, Math.min(...U) - 0.5, Math.max(...U) + 0.5], ...o }); },
    // 倒れる的: a = 向きのずれ
    drop(q, v, u, w, a = 0) { const p = posOf(q, v, u, 1.6), k = q.a + a, b = { x: p[0] - fwd(k)[0] * 0.2, y: p[1], z: p[2] - fwd(k)[1] * 0.2, a: k, len: 0.4, dy: 0, w: w - 0.16, th: 2.6, kind: "wall", look: "drop" }; C.blocks.push(b); (C.drops = C.drops || []).push({ i: T.sig(), b }); },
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
    // 合図の番号を n 個もらう（gim3.js）
    sig(n = 1) { const i = C.nsig || 0; C.nsig = i + n; return i; },
    // 赤いボタン: ふむと、0.3 秒後にグローブ L = [[q, 道の先, どちら側], …] が飛び出す
    button(q, v, u, L, o = {}) { const p = posOf(q, v, u), i = T.sig(); C.btns = C.btns || []; C.btns.push({ x: p[0], y: p[1], z: p[2], a: q.a, r: o.r || 1, i, cd: 1.9 }); for (const [g, w, k] of L) T.punches(g, [[w, k]], { T: 1 }), C.punch[C.punch.length - 1].sig = i; },
    // きのこ: 今の所から 前へ v、右へ u、上へ y
    mush(v, u, y, R, vy, side = 0, ph = PH()) { const f = fwd(c.a), r = rgt(c.a), q = { x: c.x + f[0] * v + r[0] * u, y: c.y + y, z: c.z + f[1] * v + r[1] * u, R, dw: 0, a: c.a, own: 1, mush: 1 }; if (side) q.mv = { d: [r[0] * side, 0, r[1] * side], T: 5.4, ph }; q.pad = { x: q.x, y: q.y, z: q.z, r: R, vy, own: 1, up: 1 }; C.discs.push(q); C.pads.push(q.pad); return q; },
  });
}

// ========== 1 ハンマー坂 ==========
// 一直線の、巨大な山登り。坂 → はしごの大かべ → よじ登る段 → ベルト → 昇降機 → 巨大ハンマー → 頂上。曲がり角は1つもない
function hammer(seed) {
  const T = kit("hammer", "ハンマー坂", seed), { C, rnd, PH, c } = T; T.first(18);
  const cross = (q, L, d = 1.9, A = 0.58) => { const p = PH(); L.forEach(([v, per, u], i) => T.hammer(q, v, { A, T: per, ph: p + i * d + rnd() * 1.1, u })); };
  const lanes = (q, v, n, per, sp = 3.3) => { const p = PH(), o = shuffle([...Array(n).keys()], rnd); for (let i = 0; i < n; i++) T.hammer(q, v, { u: (i - (n - 1) / 2) * sp, along: true, A: 0.6, T: per, ph: p + o[i] * TAU / n }); };
  // ふもとの広い坂
  { const q = T.road(36, 9, 15, { rail: true }); lanes(q, 9, 4, 3.2, 3.5); cross(q, [[18.5, 3.4, -3.4], [18.5, 3.4, 3.4]], Math.PI); lanes(q, 28, 4, 3, 3.5); T.row(q, 12, -5.4, 3); T.row(q, 21, 0, 3); T.coin(q, 28, 5.2, true); }
  // はしごの大かべ: 目の前をハンマーが横切る。まん中は、つかんでよじ登れる足場
  { const q = T.road(11, 0, 15); T.cp(q, 2); const p = PH(); for (const [i, u] of [[0, -4.2], [1, 4.2]]) T.hammer(q, 10.1, { A: 0.5, T: 3.5, ph: p + i * 1.9, u, up: 2.4 + i * 0.5 }); const L = 6.6; T.wall(q, 9.8, 0, 1.2, 2.4, 2.4, 2); T.wall(q, 9.8, 0, 1.2, 2.4, 0.01, 2); T.up(L, [-5.8, -2.5, 2.5, 5.8]); C.coins.push({ p: [c.x + 2.5, c.y - 2.2, c.z - 0.6], v: 1 }, { p: [c.x - 2.5, c.y - 3.6, c.z - 0.6], v: 1 }); }
  // 台地: 回る棒 → ハンマーの列
  { const q = T.road(27, 0, 15, { th: 6.6 }); T.cp(q, 1.6); T.spin(q, 9, { R: 6.4, w: 1.4, ph: PH(), arms: MIX() }); lanes(q, 20.5, 4, 2.9, 3.5); T.coin(q, 9, 1.6); T.coin(q, 9, -1.6); T.row(q, 18.5, 5.3, 3); }
  // 巨人の階段: つかんでよじ登る（わきのはしごは、ゆっくり）
  { const p = PH(); for (let i = 0; i < 3; i++) { T.up(2.7, i % 2 ? [-5.6] : [5.6], 1.6); const q = T.road(9.5, 0, 14 - i, { th: 2.7 }); T.hammer(q, 5.6, { A: 0.58, T: 3 - i * 0.1, ph: p + i * 2.2 }); T.coin(q, 5.6, i % 2 ? 4.4 : -4.4); if (i === 1) T.cp(q, 1.4); } }
  // 下へ流れるベルトの急な坂: ハンマーの波
  { const q = T.road(34, 8, 9.6, { belt: -2.2, rail: true }), n = 6, per = 2.8, p = PH(); for (let i = 0; i < n; i++) T.hammer(q, 5 + 5 * i, { A: 0.58, T: per, ph: p - TAU / per * 5 * i / 4 }); T.coin(q, 7.5, 3.4); T.coin(q, 17.5, -3.4); T.coin(q, 27.5, 3.4); }
  // 分かれ道: 昇降機で楽に / 細い石段を、ハンマーをよけて（1000）
  { const h = 7.5; T.fork(30, [-5, () => { T.road(10, 0, 7); T.elev(h, { len: 5.4, w: 6.4, T: 6.4 }); const q = T.road(30 - 15.8, 0, 7, { th: h }); T.spin(q, 7, { R: 3.4, w: 1.5, ph: PH(), arms: LOW() }); }], [5.2, () => { for (let i = 0; i < 5; i++) { const q = T.road(5, 0, 3.6, { kind: "stone", th: 1.5 }); if (i === 1 || i === 3) T.hammer(q, 2.5, { A: 0.55, T: 2.7, ph: PH() }); if (i === 2) T.gem(q, 2.5, 0); T.step(1.5); } T.road(5, 0, 3.6, { kind: "stone" }); }], { dy: h }); }
  // 巨大ハンマーの大斜面
  { const q = T.road(46, 11, 17, { rail: true }); T.cp(q, 1.5); const p = PH(); [11, 22.5, 34].forEach((v, i) => T.hammer(q, v, { A: 0.5, T: 4.5 - i * 0.12, ph: p + i * 1.7, s: 1.85 })); T.row(q, 15, 6.6, 3); T.row(q, 27, -6.6, 3); T.coin(q, 40, 0, true); }
  // 頂上へ: 動く床 → 最後のかべと、はさみうちの坂
  { T.movers(3, { gap: 2.1, len: 5.2, w: 5.6, side: 2.4, T: 5.6, ph: PH(), step: 1.2, up: 0.6 }).forEach((q, i) => i === 1 && T.coin(q, 2.6, 0)); const q = T.road(9, 0, 12); T.cp(q, 1.6); T.hammer(q, 8.1, { A: 0.55, T: 3.2, ph: PH(), up: 2 }); T.up(5, [-3.6, 0, 3.6]); }
  { const q = T.road(30, 7.5, 11, { rail: true, th: 5 }), p = PH(); for (const [i, v] of [[0, 7], [1, 16]]) for (const k of [0, 1]) T.hammer(q, v + k * 2.7, { A: 0.58, T: 2.9 - i * 0.12, ph: p + i * 2 + k * Math.PI }); lanes(q, 25.5, 3, 2.7); T.coin(q, 13, 3.8); T.coin(q, 22, -3.8); }
  T.end(T.road(16, 0, 14), 4.5);
  // 金の槌: 5本だけ、16秒のうち5秒、金色に光る。当たると、つぶれずに 26m 以上先の旗まで飛ぶ（ほかの並びを変えないように、乱数は別に取る）
  { const R2 = rng(seed + 501), at = h => progress(C, ...posOf(h.road, h.v, h.u)).s, H = C.hammers.filter(h => !h.up).map(h => ({ h, s: at(h) })), p0 = R2(); [[8, 34], [60, 80], [92, 130], [130, 165], [175, 222]].forEach(([a, b], i) => { const L = H.filter(q => q.s >= a && q.s < b), q = L[Math.floor(R2() * L.length)], to = q && C.cps.find(k => k.s >= q.s + 26 && k.s < C.goalS - 3); if (to) q.h.gold = { T: 16, on: 5, ph: p0 + i * 0.39, to: [...to.p] }; }); }
  return C;
}

// ========== 11 大風車 ==========
// 空にうかぶ、回る巨大な羽根と大車輪。気流でいっきに上がり、ロープでいっきに下りる
function wind(seed) {
  const T = kit("wind", "大風車", seed), { C, PH, c, rnd } = T, N = C.nodes = []; let last = null;   // nodes = 自動操作のための順番
  const plat = q => { last = null; N.push({ k: "plat", q }); return q; }, stop = (l, o) => { const q = T.road(l, 0, 9, o); T.cp(q, 1.5); return plat(q); }, turn = (q, d) => { T.turn(q, d); return q; };
  const fan = (R, n, w, { gap = 0.45, dy = 0, hub = 2.6, bw = 3 } = {}) => {
    const e = [c.x, c.z]; T.go(gap, dy); const f = fwd(c.a), x = c.x + f[0] * R, z = c.z + f[1] * R, ph = last && last.n === n ? 2 * c.a + Math.PI - last.ph : PH();   // となりの羽根とは、かみ合う歯車のように、ちょうど向かい合う時がある
    for (let i = 0; i < n; i++) C.pieces.push({ x, y: c.y, z, a: 0, len: R - hub + 0.5, dy: 0, w: bw, th: 0.6, kind: "fan", own: 1, nolg: 1, fan: { x, z, w, ph: ph + i * TAU / n, r0: hub - 0.5 }, bi: i });
    C.discs.push({ x, y: c.y + 0.02, z, R: hub, dw: w, a: 0, own: 1, fanhub: { R, n, bw, ph, w } }); C.path.push([c.x, c.y, c.z], [x, c.y, z]); N.push({ k: "fan", x, y: c.y, z, R, n, w, ph, hub, a: c.a, e }); T.go(2 * R); C.path.push([c.x, c.y, c.z]); last = { n, ph, w }; };
  // 大車輪: 手前で乗って、てっぺんのむこうで降りる
  const wheel = (R, m, w) => { const f = fwd(c.a), L = 2.8, d = 0.35 + L / 2 + R, x = c.x + f[0] * d, z = c.z + f[1] * d, y = c.y, ph = PH(); for (let i = 0; i < m; i++) C.pieces.push({ x, y, z, a: c.a, len: L, dy: 0, w: 4.8, th: 0.5, kind: "whl", own: 1, nolg: 1, whl: { x, y, z, R, w, ph: ph + i * TAU / m } }); (C.whls = C.whls || []).push({ x, y, z, a: c.a, R, m, w, ph }); C.path.push([c.x, y, c.z], [x - f[0] * R, y, z - f[1] * R]); N.push({ k: "whl", x, y, z, R, m, w, ph, a: c.a, e: [c.x, c.z] }); T.go(d + 0.6 * R + L / 2 + 1.8, 0.8 * R); last = null; };
  plat(T.first(11)); fan(7.5, 4, 0.48); stop(8);
  // 気流のエレベーター: 3本をのりついで、いっきに高い所へ
  T.draft(4.2, 6.5); T.top(c.x, c.y + 0.7, c.z); T.draft(6.3, 5.5); T.top(c.x, c.y + 0.7, c.z); T.draft(6.3, 4); T.top(c.x, c.y + 0.7, c.z, 5); T.go(4.6, -1.4); turn(stop(12), 40); plat(T.road(5, 0, 9));
  // 空の歯車: 高さのちがう羽根を下りていく
  fan(8, 3, -0.52); fan(8, 3, 0.52, { dy: -1.3 }); T.top(c.x, c.y + 0.7, c.z); stop(8);
  // ロープで、谷のむこうの下の島へ
  T.zip(46, -13, [-2.4, 0, 2.4]); { const q = stop(13); T.row(q, 3, 0, 3); turn(q, -75); }
  // 向かい風の坂（干し草のかげで休む）
  { const H = T.road(38, 7.5, 10, { rail: true }), hay = [[9.5, -2.6], [18, 2.6], [26.5, -2.6], [33.5, 2.4]]; for (const [v, u] of hay) T.wall(H, v, u, 1.5, 3, 1.7); T.gust(H, 3, 37, "head", { pow: 5.1, T: 5.4, on: 3.1, sh: hay.map(([v, u]) => [v - 3 - 3.4, v - 3, u - 1.7, u + 1.7]) }); T.coin(H, 8.4, -2.6); T.coin(H, 16.8, 2.6); T.coin(H, 25.4, -2.6); T.coin(H, 32.4, 2.4); C.twis = [{ q: H, v: 19, u: 0, A: 3, B: 13, T: 11, ph: rng(seed + 502)() * TAU, r: 1.7, h: 7 }]; stop(9); }   // イ 竜巻: 坂を 8 の字に動き回る
  // 大車輪を2つのりついで、いちばん高い塔へ
  wheel(6, 8, 0.4); stop(8); wheel(6.6, 8, -0.38 * -1); T.top(c.x, c.y + 2, c.z, 5); stop(9, { th: 5 });
  // 頂上から、横風のふきさらしの曲がる細道を下りる
  { C.bends = T.bend(40, -9, 4.4, 100, 6, { kind: "stone" }); [[1, 1], [3, -1], [4, 1]].forEach(([i, s], j) => T.gust(C.bends[i], 0.4, C.bends[i].len - 0.6, s, { pow: 3, T: 4.2, on: 2.1, ph: j * 0.33 + rnd() * 0.1 })); T.coin(C.bends[2], 3, 0); T.coin(C.bends[4], 3, 0); stop(9); }
  fan(13, 4, -0.3, { hub: 3.8, bw: 3.6 }); { const q = stop(12); turn(q, -60); plat(T.road(5, 0, 9)); }
  // 2枚羽根の2つと、風にのって飛ぶ気流の列（1000）
  fan(8, 2, 0.6); fan(8, 2, -0.6, { dy: 0.9 }); stop(8);
  T.draft(4.6, 3, { r: 2.5 }); T.draft(5.6, 1.2, { r: 2.4, T: 4.2, on: 3 }); T.top(c.x, c.y + 0.7, c.z, 10); T.draft(5.6, 1.2, { r: 2.5 }); T.go(4.4, -1.7);
  { const q = T.road(27, 6, 9); T.cp(q, 1.4); T.gust(q, 5, 14, -1, { ph: rnd() }); T.gust(q, 17, 26, 1, { ph: rnd() }); T.coin(q, 9, 3.4); T.coin(q, 15.5, 0); T.coin(q, 21, -3.4); C.twis.push({ q, v: 13.5, u: 0, A: 2.8, B: 8.5, T: 9, ph: rng(seed + 503)() * TAU, r: 1.7, h: 7 }); }
  // コイン: 羽根のまん中（通り道）と、外がわの輪（回り道）
  N.filter(q => q.k === "fan").forEach((q, i) => { T.top(q.x, q.y + 0.75, q.z); if (i % 2) { const r = rgt(q.a); T.top(q.x + r[0] * (q.R - 1.2), q.y + 1, q.z + r[1] * (q.R - 1.2), i === 3 ? 5 : 2); } });
  C.sunk = p => p.y < p.gy - (p.ground ? 99 : p.sf ? 12 : 7);   // かごに乗っている間は、下を回っても落ちたことにしない
  const Z = T.road(16, 0, 14); plat(Z); return T.end(Z, 4.5);
}

// ========== 12 ブロック工場 ==========
// 4階建ての工場を、折り返しながら登る。階のあいだは、昇降機・はしご・よじ登る箱。最後は長い荷おろしのすべり台
function press(seed) {
  const T = kit("press", "ブロック工場", seed), { C, rnd, c, PH } = T, p0 = rnd(); T.first();
  const gate = (hw, u, g = 2.5, o = {}) => { const X = hw + 0.5 + (o.zig ? o.zig.A : 0); return { k: "gate", p: [[-X, u - g / 2, 2.4], [u + g / 2, X, 2.4]], ...o }; }, low = hw => ({ k: "low", th: 0.6, p: [[-hw - 0.5, hw + 0.5, 0.85]] }), high = hw => ({ k: "high", th: 0.6, p: [[-hw - 0.5, hw + 0.5, 2.4, 1.24]] }), half = (hw, s) => ({ k: "half", th: 0.7, p: s > 0 ? [[-hw - 0.5, 0, 0.85], [0, hw + 0.5, 2.4]] : [[-hw - 0.5, 0, 2.4], [0, hw + 0.5, 0.85]] });
  // 1階: 左右こうごのプレス
  { const D = T.road(34, 0, 9.8), p1 = rnd(); [5.5, 12, 18.5, 25].forEach((v, i) => { for (const k of [-1, 1]) T.press(D, v, k * 2.45, 4.6, { len: 3.6, T: 3, ph: p1 + (k > 0 ? 0.5 : 0) + i * 0.17 }); }); T.coin(D, 8.7, 0); T.coin(D, 12, 2.4); T.coin(D, 18.5, -2.4); T.coin(D, 25, 2.4); T.button(D, 2.4, 0, [[D, 8.8, 1], [D, 15.3, -1]]); T.sq(90, 14); }
  // 昇降機2台とはしご → 2階
  { const h = 6.4, ph = rnd(), s = { ...c }, P = C.path; T.branch(-4, () => T.elev(h, { len: 5, w: 4.6, T: 6.6, ph: ph + 0.5 })); T.elev(h, { len: 5, w: 3.2, T: 6.6, ph }); void s; void P; C.lads.push(...[4.6].map(u => { const f = fwd(c.a), r = rgt(c.a); return { x: c.x + r[0] * u - f[0] * 0.05, y0: c.y - h, z: c.z + r[1] * u - f[1] * 0.05, a: c.a, w: 1.8, y1: c.y }; })); const r = rgt(c.a), f = fwd(c.a); C.pieces.push({ x: c.x - f[0] * 5.4 + r[0] * 4.6, y: c.y - h, z: c.z - f[1] * 5.4 + r[1] * 4.6, a: c.a, len: 5.4, dy: 0, w: 3.6, th: 1.2, kind: "flat" }); T.coin(T.sq(90, 14, { th: h }), 7, 0); }
  // 2階: 流れてくる壁の通り
  { const q = T.road(46, 0, 9.4); T.cp(q, 1.2); T.flow(q, 3, 41, 3.3, [gate(4.7, -2.4), low(4.7), gate(4.7, 2.4), high(4.7), gate(4.7, -0.4), low(4.7)]); T.coin(q, 10, -3.4); T.coin(q, 17, 3.4); T.coin(q, 24, 0); T.coin(q, 31, -3.4); T.coin(q, 38, 3.4, true); T.sq(-90, 14); }
  // よじ登る箱の山 → 3階（わきに、はしご）
  { T.up(2.7, [5]); T.press(T.road(6.5, 0, 13, { th: 2.7, kind: "stone" }), 3.6, -2.4, 6, { T: 3.2 }); T.up(2.7, [-5]); T.sq(-90, 14, { th: 5.4 }); }
  // 3階: 横へ流れるベルト → 歯車の円盤 → 動く床
  { const Q = []; [2.9, -3, 3.1, -3.2].forEach((s, i) => { const q = T.road(8.5, 0, 9, { kind: "flat", cross: s, own: 1 }); Q.push(q); if (i % 2) T.press(q, 4.2, 0, 5.4, { T: 3.1 }); else T.coin(q, 4.2, i ? 3 : -3); }); T.button(Q[0], 2, 0, [[Q[1], 1.4, 1], [Q[2], 4.2, -1]]); T.road(3, 0, 9); T.disc(6.2, 1.1); { const J = T.road(6.4, 0, 6); T.press(J, 3.2, 0, 6, { len: 3, T: 2.9 }); const K = T.disc(6.2, -1.1); T.top(K.x, K.y + 0.7, K.z - 2.6); T.top(K.x, K.y + 0.7, K.z + 2.6); T.top(K.x, K.y + 1, K.z, 5); } T.sq(90, 14); }
  // 4階へ: 昇降台をのりつぐ
  { const p = PH(); for (let i = 0; i < 3; i++) { T.go(2, 1.5); const r = T.road(4.8, 0, 5, { kind: "mv", th: 0.8, mv: { d: [0, 1.5, 0], T: 4.6, ph: p + i * 2.1 } }); if (i === 1) T.coin(r, 2.4, 0); } T.go(2, 1.2); T.sq(90, 14); }
  // 4階: 3列のプレスの波 → 横に動くすき間の壁
  { const G = T.road(32, 0, 9.6, { belt: -1.5 }), p2 = rnd(); T.cp(G, 1.2); [6, 13.5, 21, 28].forEach((v, i) => [-1, 0, 1].forEach(k => T.press(G, v, k * 3.15, 3.05, { len: 3.4, T: 3.2, ph: p2 + ((k + 1 + i * 2) % 3) / 3 }))); T.coin(G, 13.5, -3.1); T.coin(G, 21, 3.1); T.coin(G, 28, 0); T.button(G, 2.6, -2.6, [[G, 9.8, -1], [G, 17.3, 1]]); T.button(G, 2.6, 2.6, [[G, 9.8, 1], [G, 24.6, -1]]); const q = T.road(26, 0, 9.6), z = { A: 1.6, T: 3 }; T.cp(q, 1.2); T.flow(q, 2, 22, 3.6, [gate(4.8, 0.6, 2.7, { zig: z }), half(4.8, 1), gate(4.8, -1, 2.7, { zig: z })]); T.gem(q, 13, 0); }
  // 荷おろしのすべり台: くいをよけて、いっきに1階へ。建物の外がわへ曲げて、ゴールを下の階から遠ざける（内がわだと、2階や3階からゴール前へ飛び下りられた）
  { const L = T.bend(64, -18.5, 9.4, -92, 9, { kind: "sld", sld: 1, rail: true }); [[1, -2], [2, 2.4], [3, -0.4], [4, -2.8], [5, 1.6], [6, -1.4], [7, 2.6]].forEach(([i, u]) => T.wall(L[i], 3.4, u, 1.1, 1.3, 1.5, 3)); [[1, 2], [3, -3], [3, 3], [5, -2.4], [7, -1.4]].forEach(([i, u]) => T.coin(L[i], 4, u)); T.coin(L[6], 5, 2.6, true); }
  return T.end(T.road(22, 0, 14), 11);
}

// ========== 13 見えない道 ==========
// がけの上から谷底へすべり下りて、向こうのがけを登る。マス目の床は、本物が1本道だけ。にせものは踏むと落ちる（みんな同じ）
function swing(seed, n = 4) {
  const T = kit("swing", "見えない道", seed), { C, rnd, c, PH } = T, S = 3.4; T.first(12); C.fld = []; let k0 = 0;
  const field = (nx, nz) => {
    { const e = T.road(k0 ? 6 : 3, 0, nx * S); if (k0) T.cp(e, 1.5); } C.path.push([c.x, c.y, c.z]); const F = { x: c.x, y: c.y, z: c.z, a: c.a, f: fwd(c.a), r: rgt(c.a), nx, nz, S, k0, real: new Uint8Array(nx * nz), rr: (Math.hypot(nz, nx) * S + 2) ** 2, way: [] }; C.fld.push(F); k0 += nx * nz;
    { const w = 0; let i = Math.floor(rnd() * nx), last = 0; for (let j = 0; j < nz; j++) { F.real[j * nx + i] = 1; if (!w) F.way.push([j, i]); if (j === nz - 1) break; let m = j ? [0, 1, 1, 2][Math.floor(rnd() * 4)] : 0, d = last && rnd() < 0.6 ? last : rnd() < 0.5 ? -1 : 1; if (i + d * m < 0 || i + d * m >= nx) d = -d; last = m ? d : 0; for (; m > 0; m--) { i += d; F.real[j * nx + i] = 1; if (!w) F.way.push([j, i]); } } }
    T.go(nz * S); C.path.push([c.x, c.y, c.z]); T.road(3, 0, nx * S); return F; };
  // コイン: 本物の床と、同じ列のにせものの床に、1枚ずつ（コインを見ても、どちらが本物か分からない）
  const fc = (F, L) => L.forEach(([k, v]) => { const [j, i] = F.way[Math.floor(k * (F.way.length - 1))], L2 = [...Array(F.nx).keys()].filter(i => !F.real[j * F.nx + i]), put = i => C.coins.push({ p: posOf(F2(F), (j + 0.5) * S, (i - (F.nx - 1) / 2) * S, v > 1 ? 1 : 0.75), v }); put(i); if (L2.length) put(L2[Math.floor(rnd() * L2.length)]); }), F2 = F => ({ ...F, len: 1, dy: 0 });
  // がけのすべり台: 岩をよけて谷底へ
  { const q = T.slide(44, -19, 12); [[8, -3], [15, 2.6], [21, -1], [28, 3.8], [28, -4], [36, 0.6]].forEach(([v, u]) => T.wall(q, v, u, 1.4, 1.8, 1.5, 4)); T.row(q, 10, 2.5, 3); T.row(q, 24, 0.6, 3); const g = T.road(10, 0, 14); T.cp(g, 4); }
  fc(field(4, 5), [[0.2, 1], [0.5, 1], [0.8, 2]]); T.sq(65, 12);
  // 谷川をわたる、つり床
  { const p = PH(); T.swing(3.2, { ph: p }); const q = T.swing(5.9, { ph: p + Math.PI }); T.coin(q, 2.3, 0); T.swing(5.9, { ph: p }); T.go(3.2); const g = T.road(9, 0, 13); T.cp(g, 1.6); }
  // がけを登る: はしご → 岩だな → よじ登る。上から岩が落ちてくる坂
  { T.up(6, [-3.6, 3.6]); const a = T.road(9, 0, 13, { th: 6 }); T.coin(a, 4.5, 0); T.wall(a, 4.5, -3.5, 1.6, 2, 1.5, 4); T.up(2.8, [0]); const b = T.road(7, 0, 13, { th: 2.8 }); T.cp(b, 1.4); T.coin(b, 3.5, 5); T.coin(b, 3.5, -5); const q = T.road(32, 8.5, 9.6, { rail: true }); T.rock(q, { sp: 7.2, r: 1.1, every: 1.7, look: "rock" }); T.row(q, 11, 3.2, 3); T.row(q, 22, -3.2, 3); }
  fc(field(5, 5), [[0.2, 1], [0.45, 1], [0.7, 1], [0.9, 5]]); { const q = T.road(6, 0, 12); T.cp(q, 1); }
  // ロープで谷をわたり、まん中の岩の塔へ
  T.zip(40, -11, [-2.2, 0, 2.2]); T.sq(-80, 14); 
  // 分かれ道: 遠いつり床（1000）/ 左右にゆれるつり床
  T.fork(30, [-4.8, () => { const p = PH(); for (let i = 0; i < 4; i++) { const q = T.swing(i ? 2.3 : 2.2, { dir: "s", A: 0.3, L: 8, T: 5, ph: p + i * 1.2 }); if (i === 1 || i === 2) T.coin(q, 2.3, 0); } }], [5.4, () => { const p = PH(); for (let i = 0; i < 3; i++) { const q = T.swing(i ? 5.8 : 3.4, { len: 3.6, w: 3.2, A: 0.34, L: 8, T: 4, ph: p + i * Math.PI }); if (i === 1) T.gem(q, 1.8, 0, 1.5); } }]);
  // じぐざぐの岩登り → 向こうがわのがけの上へ
  for (let i = 0; i < 7; i++) { T.go(1.7, 1.25); const q = T.road(4, 0, 4.4, { kind: "stone", u: i ? [-1.3, 1.3][i % 2] : 0 }); if (i % 2) T.coin(q, 1.8, 0); } T.go(1.9, 1.1);
  fc(field(5, 5), [[0.2, 1], [0.5, 1], [0.8, 5]]);
  { T.up(4.6, [-4, 0, 4]); const q = T.road(12, 0, 14, { th: 4.6 }); T.cp(q, 1.4); }
  C.open = new Float64Array(k0).fill(Infinity);   // その床が最初に踏まれた時刻
  C.cell = (F, x, z, m = 0) => { const dx = x - F.x, dz = z - F.z, v = dx * F.f[0] + dz * F.f[1], u = dx * F.r[0] + dz * F.r[1], hw = F.nx * S / 2; if (v < -m || v > F.nz * S + m || Math.abs(u) > hw + m) return -1; return clamp(Math.floor(v / S), 0, F.nz - 1) * F.nx + clamp(Math.floor((u + hw) / S), 0, F.nx - 1); };
  C.solid = (F, k, t) => F.real[k] || C.open[F.k0 + k] + FAKE > t;
  C.mid = (F, k) => posOf(F2(F), (Math.floor(k / F.nx) + 0.5) * S, (k % F.nx - (F.nx - 1) / 2) * S);
  const REAL = { ...FLAT }, LIE = { ...FLAT, nolg: 1 };
  C.fl = (x, z, y, m) => { let b = boxFloor(C, x, z, y, m); for (const F of C.fld) { if ((x - F.x) ** 2 + (z - F.z) ** 2 > F.rr || F.y + 0.17 > y || (b && b.h > F.y)) continue; const k = C.cell(F, x, z, m); if (k >= 0 && C.solid(F, k, C.t)) b = { h: F.y, q: F.real[k] ? REAL : LIE, hid: F.k0 + k }; } return b; };
  C.post = (p, t, dt, fl) => { if (p.ground && fl && fl.hid !== undefined && t > 0 && C.open[fl.hid] > t) p.ev.push({ e: "step", i: fl.hid, t, lie: fl.q === LIE });
    // 抜けた穴の中: となりの床が残っている側へは出られない（落ちながら、となりの床へもぐりこまない）
    if (!p.ground) for (const F of C.fld) { if (p.y > F.y - 0.02 || p.y < F.y - 1.6) continue; const k = C.cell(F, p.x, p.z); if (k < 0 || C.solid(F, k, t)) continue; const c = C.mid(F, k), dx = p.x - c[0], dz = p.z - c[2], i = k % F.nx, j = Math.floor(k / F.nx), e = S / 2 - P.R; for (const [d, a, on] of [[F.f, 1, j < F.nz - 1], [F.f, -1, j > 0], [F.r, 1, i < F.nx - 1], [F.r, -1, i > 0]]) { const w = (dx * d[0] + dz * d[1]) * a - e; if (w <= 0 || !on || !C.solid(F, k + a * (d === F.f ? F.nx : 1), t)) continue; const m = Math.min(w, 0.06); p.x -= d[0] * a * m; p.z -= d[1] * a * m; const vn = (p.vx * d[0] + p.vz * d[1]) * a; if (vn > 0) { p.vx -= d[0] * a * vn; p.vz -= d[1] * a * vn; } } }
    return false; };
  C.pre = p => { if (p.sf0 === LIE) { p.coy = p.db = 0; if (p.ground) p.jb = 0; } return false; };   // にせものの床の上からは、ジャンプもダイブもできない（床が抜けるほうが先）
  return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 14 シーソー橋 ==========
// 島と島を、いろんな板でつないだ「あみ」。どの板をわたるかは自由。人が乗った板はかたむくので、みんなの行かない道がねらい目
function seesaw(seed) {
  const T = kit("seesaw", "シーソー橋", seed), { C, c, PH, rnd } = T; T.first(20);
  const mid = (q, v = 0, big) => { const p = posOf({ ...q, dy: 0 }, q.len / 2 + v, 0, big ? 1.4 : 1.1); C.coins.push({ p, v: big === true ? 5 : big || 1 }); };
  const see = (gap, len, w, { A = 1.6, roll = 0, u = 0, k = 1.5, v = 2 } = {}) => { const o = { A, k, v, s: 0 }; if (roll) return T.tilt(gap, len, w, { u, see: o }); T.go(gap); return T.road(len, 0, w, { kind: "see", own: 1, nolg: 1, th: 0.6, see: o, u }); };
  // 2点を結ぶ板。k: 0 道の向きにかたむく / 1 横にかたむく / 2 時計でゆれる / 3 細い板（コイン）
  const plank = (A, B, k) => { const a = Math.atan2(B[0] - A[0], B[2] - A[2]), L = Math.hypot(B[0] - A[0], B[2] - A[2]) - 0.9, f = fwd(a), r = rgt(a), y = (A[1] + B[1]) / 2, w = [4.4, 6, 4.6, 2.3][k], see = k === 2 ? { A: 1.15, T: 4.6 + rnd(), ph: PH() } : { A: [1.5, 2.1, 0, 1.0][k], k: 1.6, v: 2, s: 0 }, q = k === 1 ? { x: A[0] + f[0] * (0.45 + L / 2) + r[0] * w / 2, y, z: A[2] + f[1] * (0.45 + L / 2) + r[1] * w / 2, a: a + Math.PI / 2, len: w, w: L, tilt: 1 } : { x: A[0] + f[0] * 0.45, y, z: A[2] + f[1] * 0.45, a, len: L, w }; Object.assign(q, { dy: 0, th: 0.6, kind: "see", own: 1, nolg: 1, see }); C.pieces.push(q); return q; };
  { const RW = 8, G = 15.5, dep = 5.4, R0 = { ...c }, N = C.net = [], y0 = c.y; C.path.push([c.x, c.y, c.z]); C.wide = 14;
    for (let i = 0; i <= RW; i++) { const us = i === RW || !i ? [0] : i % 2 ? [-7.5, 7.5] : [-15, 0, 15], y = y0 + [0, 0.7, 1.6, 0.9, 2.1, 3, 2.3, 3.4, 4][i], z = R0.z + 0.2 + i * G - (i ? 0 : dep); N.push(us.map(u => { const w = i === RW || !i ? 38 : 6; const q = { x: R0.x - u, y, z, a: 0, len: dep, dy: 0, w, th: 1.6, kind: i % 2 ? "stone" : "flat" }; if (i) C.pieces.push(q); return { q, u, w, m: [q.x, y, z + dep / 2], i }; })); }
    // 板でつなぐ（どの島からも、先へ2本以上）
    C.links = []; for (let i = 0; i < RW; i++) for (const a of N[i]) for (const b of N[i + 1]) { const one = a.w > 9 || b.w > 9; if (!one && Math.abs(a.u - b.u) > 8) continue; const mk = (ua, ub) => { const k = [0, 1, 2, 0, 3, 1, 2, 0, 1, 2, 3, 1][Math.floor(rnd() * 12)], q = plank([R0.x - ua, a.m[1], a.q.z + dep], [R0.x - ub, b.m[1], b.q.z], k); C.links.push({ a, b, q, k, ua, ub, A: [R0.x - ua, a.q.z + dep - 0.7], B: [R0.x - ub, b.q.z + 0.8] }); if (k === 3) mid(q, 0, true); else if (rnd() < 0.5) mid(q, k === 1 ? (rnd() < 0.5 ? 2 : -2) : 0); }; if (a.w > 9) mk(b.u * 0.8, b.u); else if (b.w > 9) mk(a.u, a.u * 0.85); else mk(a.u + (b.u > a.u ? 1.6 : -1.6), b.u + (b.u > a.u ? -1.6 : 1.6)); }
    // はしの島に、回るコマと、大きいお金
    for (const r of N) for (const s of r) { if (s.w > 9) continue; if (Math.abs(s.u) > 14) T.top(s.m[0], s.m[1] + 1, s.m[2], s.i === 4 ? 10 : 5); if (s.u === 0 || (s.i % 2 && s.u < 0)) C.cps.push({ p: [s.m[0], s.m[1], s.m[2] - 1], a: 0, w: 4 }); }
    c.z = N[RW][0].q.z + dep; c.y = N[RW][0].q.y; C.cps.push({ p: [c.x, c.y, c.z - 3], a: 0, w: 7 }); C.netZ = [N[0][0].q.z + dep, c.z - dep]; }
  // おもちゃ箱のかべ → 横にかたむく大きな板
  { T.up(5, [-4.5, 0, 4.5]); const q = T.road(10, 0, 14, { th: 5 }); T.cp(q, 1.6); T.coin(q, 5, 5); T.coin(q, 5, -5); T.turn(q, -45); [2.2, -2.2, 2.4].forEach((u, i) => { const s = see(1.4, 7, 8, { roll: 1, A: 2.2, u, k: 1.9 }); if (i % 2) mid(s, 3); }); T.go(1.1); }
  // コマ: 速く回る丸い台を、らせんに登る
  { const q = T.road(7, 0, 9); T.cp(q, 1.5); [1.7, -1.9, 1.8, -1.7].forEach((w, i) => { T.go(1.5, 1.1); const d = T.disc(4, w); d.top = 1; T.top(d.x, d.y + 0.7, d.z); c.a += 0.5; T.go(0.6); }); T.go(0.8); }
  // さいごは、みんなで乗る特大の板 → おもちゃのすべり台
  { const g = T.road(7, 0, 10); T.cp(g, 1.4); const q = see(0.9, 16, 13, { roll: 1, A: 3, k: 0.95 }); mid(q, 4.6); mid(q, -4.6); mid(q, 0, true); T.go(1.0); const G = T.road(9, 0, 12); T.cp(G, 1.4); const Z = T.slide(38, -13, 11); [[8, -2.6], [8, 3], [16, 0], [23, 3.4], [23, -3.2], [31, 0.4]].forEach(([v, u], i) => T.bump(Z, v, u, { r: 0.95, h: 1.3, side: i % 2 ? 1.6 : 0, T: 3, ph: PH() })); T.row(Z, 11, 0, 3); T.row(Z, 26, -1.5, 3); }
  return T.end(T.road(20, 0, 14), 9);
}

// ========== 15 きのこジャンプ ==========
// 大木のまわりを、きのこではねて、らせんに登る。てっぺんからは、長い葉っぱのすべり台
function kinoko(seed) {
  const T = kit("kinoko", "きのこジャンプ", seed), { C, c, PH } = T, fix = rng(77), mush = T.mush; C.sunk = p => p.y < Math.max(p.gy - P.DROP, (p.gh ?? -99) - 10.5);   // 高い所から、はるか下の道へ飛びおりる近道はできない
    // fix = 並びは毎回同じ
  const gold = (q, big) => C.coins.push({ p: [q.x, q.y + (big ? 3.4 : 2.6), q.z], v: big === true ? 5 : big || 1 }), go = (len, dy) => { C.path.push([c.x, c.y, c.z]); T.go(len, dy); C.path.push([c.x, c.y, c.z]); }, M = 12.2, HI = 17.2;
  T.first();
  // 1. 大きなきのこの原っぱ: どこを通ってもいい
  { const rows = 4; for (let i = 0; i < rows; i++) for (const k of i % 2 ? [-1, 1] : [-1, 0, 1]) { const q = mush(3.6 + i * 6.1, k * (i % 2 ? 3 : 5.4) + (fix() - 0.5), (i % 3) * 0.5, 2.05, M); if (k === (i % 2 ? 1 : -1) && i > 0) gold(q); } go(3.6 + rows * 6.1 - 1.4, 0); T.hub(5, 54); }
  // 2. 大木のらせん: むらさきのきのこで、枝の台から台へ。5段でひとまわり
  { const Hs = [], y0 = c.y; for (let i = 0; i < 5; i++) { const q = mush(3.1, 0, 0.1, 2.3, HI); mush(3.4, 5, 0.5, 1.4, HI); if (i % 2) gold(q, i === 3 ? true : 1); go(6.4, 4.6); const h = T.hub(4.4, 72); if (i === 1 || i === 3) T.bump({ x: h.x, y: h.y, z: h.z, a: h.a, len: 1, dy: 0, w: 8 }, 0, 0, { r: 1, side: 2.4, T: 3.4, ph: PH(), h: 1.3, look: "worm" }); T.top(h.x, h.y + 0.7, h.z); Hs.push(h); } C.core = { x: Hs.reduce((a, h) => a + h.x, 0) / 5, z: Hs.reduce((a, h) => a + h.z, 0) / 5, r: 3.6, y0: y0 - 7, y1: c.y + 14 }; }
  // 3. 枝の上の細道を、いもむしが横切る
  { const q = T.road(26, 0, 8, { kind: "stone" }), p = PH(); T.cp(q, 1); [6, 12, 18].forEach((v, i) => T.bump(q, v, 0, { r: 1.05, side: 2.7, T: 3.6 - i * 0.1, ph: p + i * 1.9, h: 1.3, look: "worm" })); T.coin(q, 9, 0); T.coin(q, 15, 0); T.coin(q, 21, 0); }
  // 4. 葉っぱの長いすべり台: ぐるりと回りながら下りる。切り株と、どんぐり
  { const L = T.bend(92, -24, 9.6, -230, 13, { kind: "sld", sld: 1, rail: true }); [[1, 2], [2, -2.4], [3, 0.6], [4, 3], [5, -1], [6, -3], [7, 1.6], [8, -1.6], [9, 3], [10, 0], [11, -2.6]].forEach(([i, u]) => T.bump(L[i], 3.6, u, { r: 0.9, h: 1.2, look: "stump" })); [[1, -2], [2, 2], [3, -3], [5, 2.4], [6, 0.4], [8, 2], [9, -1.4], [11, 1.6]].forEach(([i, u]) => T.coin(L[i], 3.6, u)); T.coin(L[7], 5, -3, true); T.hub(5, 40); }
  // 5. 池の上の、動くきのこ
  { const p = PH(); for (let i = 0; i < 4; i++) { const q = mush(3.7 + i * 6.2, 0, i * 0.3, 2.1, M, 2.8, p + i * 0.8); if (i === 1 || i === 3) gold(q); } go(3.7 + 4 * 6.2 - 1.6, 1); T.hub(5, 0); }
  // 5b. 赤と青の平らなきのこ: だれかがその上から跳ぶたびに、入れかわる。消えた色に乗っていると落ちる。まっすぐ跳べば、赤 → 青 → 赤 とつながる
  { const g = { i: T.sig(2), c0: 0 }, f = fwd(c.a), r = rgt(c.a); for (let i = 0; i < 5; i++) for (const k of [0, 1]) { const v = 3.1 + i * 4.9, u = k ? 2.3 : -2.3, q = { x: c.x + f[0] * v + r[0] * u, y: c.y + 0.1 + (i % 2) * 0.25, z: c.z + f[1] * v + r[1] * u, R: 1.95, dw: 0, a: c.a, own: 1, nolg: 1, sw: (i + k) % 2, swg: g }; C.discs.push(q); if (i % 2 === k) gold(q, i === 3 ? 2 : 1); } go(3.1 + 4 * 4.9 + 3.1, 0.3); T.hub(4.4, 0); }
  // 6. 小さなきのこの近道（1000）と、大きなきのこの回り道（左右）
  { for (let i = 0; i < 6; i++) { const q = mush(3.4 + i * 5.6, (i % 2 ? 1 : -1) * 0.7, 0.2, 1.15, 11.6); if (i === 3) gold(q, C.gem = rng(seed + 99)() < 0.25 ? 50 : 10); } for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const q = mush(4.4 + i * 6.4, s * (6 + Math.sin(i / 4 * Math.PI) * 3.6), -0.3, 2.2, M); if (i === 2 || i === 4) gold(q); } go(3.4 + 6 * 5.6 - 0.9, 0); T.hub(5.4, -60); }
  // 7. つたのはしご → 木の実の坂
  { const g = T.road(7, 0, 11); T.cp(g, 1.4); T.up(5.4, [-3.4, 3.4]); const q = T.road(32, 8, 10, { rail: true, th: 5.4 }), p = PH(); T.rock(q, { sp: 7, r: 0.95, every: 2, look: "nut" }); [9, 18, 26].forEach((v, i) => T.bump(q, v, 0, { r: 1.05, side: 3, T: 3.4, ph: p + i * 2.1, h: 1.3, look: "worm" })); T.coin(q, 9, 3.8); T.coin(q, 18, -3.8); T.coin(q, 26, 3.8); }
  C.hk = 0.8; return T.end(T.road(16, 0, 14), 4.5);
}

// ========== 16 ぐるぐるドラム ==========
// 山の上から海まで、ずっと下りの川下り。滝のすべり台・回る筒・丸太・いかだ・ビーバーのダム
function logs(seed) {
  const T = kit("logs", "ぐるぐるドラム", seed), { C, rnd, c, PH } = T; T.first();
  // 後ろから転がってくる丸太に追われる坂（q は下から上へ向けて置く）
  const chase = (len, dy, w, o) => { C.path.push([c.x, c.y, c.z]); const f = fwd(c.a), q = { x: c.x + f[0] * len, y: c.y + dy, z: c.z + f[1] * len, a: c.a + Math.PI, len, dy: -dy, w, th: 1.2, kind: "slope" }; C.pieces.push(q); for (const k of [-1, 1]) { const p = posOf(q, 0, k * (w / 2 - 0.2), 0.55); C.pieces.push({ x: p[0], y: p[1], z: p[2], a: q.a, len, dy: -dy, w: 0.4, th: 1.2, kind: "rail" }); } T.go(len, dy); C.path.push([c.x, c.y, c.z]); T.rock(q, { r: 0.38, look: "log", ...o }); return q; };
  // 道を横切る丸太 → 1つ目の滝
  { T.rollers(11, 8, i => i % 6 < 4 ? -2.7 : 3.4); const q = T.road(5, 0, 10); T.cp(q, 1); const W = T.slide(26, -11, 11); [[6, -2.5], [12, 2.8], [12, -4], [18, 0], [22, 4]].forEach(([v, u]) => T.wall(W, v, u, 1.4, 1.9, 1.3, 4)); T.row(W, 8, 0.6, 3); T.row(W, 17, -3, 3); T.turn(T.road(12, 0, 13), 50); }
  // 1つ目の筒: 穴が少ない
  { T.road(4, 0, 9); const k = T.tube([[[0, 0, 0, 1, 0, 0, 4, 0, 0, 1, 0, 0], 0.3], [[0, 0, 4, 0, 0, 1, 0, 0, 0, 2, 0, 0], -0.32], [[0, 1, 0, 0, 0, 4, 0, 0, 3, 0, 0, 0], 0.34], [[0, 0, 0, 1, 0, 0, 0, 4, 0, 0, 1, 0], -0.36], [[0, 4, 0, 0, 0, 1, 0, 0, 0, 0, 2, 0], 0.36]]); for (const v of [4.9, 11.5]) T.top(...posOf({ ...k.o, len: 1, dy: 0 }, v, 0, 0.8)); const q = T.road(8, 0, 9); T.cp(q, 1.5); }
  // 川の曲がり角を、すべって下りる
  { const L = T.bend(46, -13, 9, -110, 8, { kind: "sld", sld: 1, rail: true }); [[1, 1.8], [2, -2.2], [4, 0.4], [5, 2.8], [6, -1.8]].forEach(([i, u]) => T.bump(L[i], 3, u, { r: 0.9, h: 1.2, look: "stump" })); [[1, -2], [3, 2], [4, -2.6], [6, 2]].forEach(([i, u]) => T.coin(L[i], 3, u)); T.coin(L[7], 3, 0, true); }
  // いかだ → 細い丸太の橋
  { const q = T.road(8, 0, 10); T.cp(q, 1.4); T.movers(4, { gap: 2, len: 3.8, w: 5, side: 3, T: 5.6, ph: PH(), step: 1.5 }).forEach((q, i) => i % 2 && T.coin(q, 1.9, 0)); T.turn(T.road(9, 0, 10), 45); [2.2, -2.4].map((s, i) => { T.go(0, -0.7); return T.log(i ? 1.2 : 0.7, 12, s); }).forEach(q => T.coin(q, 6, 0, false, 0.8)); T.go(0.8); }
  // 丸太に追われる坂
  { const q = T.road(8, 0, 10); T.cp(q, 1.4); const k = chase(40, -9, 9.4, { sp: 8.4, every: 2.6, hl: 4.1 }); T.coin(k, 30, 2.8, false, 1.5); T.coin(k, 22, -2.8, false, 1.5); T.coin(k, 14, 2.8, false, 1.5); T.coin(k, 8, 0, true, 1.6); }
  // ビーバーのダム: はしごか、よじ登るか。分かれ道の先に、細い丸太（1000）
  { const q = T.road(9, 0, 13); T.cp(q, 1.4); T.up(2.8, [5]); const g = T.road(5, 0, 13, { th: 2.8, kind: "stone" }); T.coin(g, 2.5, -4); T.up(2.8, [-5]); T.fork(28, [-4.8, () => { const q = T.road(28, 0, 7.4, { rail: true, th: 1.2 }); T.punches(q, [[6, 1], [12, -1], [18, 1], [23, -1]], { T: 2.8, ph: rnd(), step: 0.27 }); T.coin(q, 15, 0); }], [5.2, () => { T.log(0.6, 12.6, 1.5, { w: 2, rc: 1.4 }); const q = T.log(1.2, 12.6, -1.7, { w: 2, rc: 1.4 }); T.gem(q, 7, 0); }], { l0: 9, w: 15, th: 2.8 }); }
  // 2つ目の筒: 長くて、穴とでっぱりが多い
  { T.go(0, -0.6); T.road(3, 0, 9); const H = [[0, 1, 0, 4, 0, 1, 0, 0, 1, 0, 0, 2], [0, 0, 1, 0, 3, 0, 0, 1, 0, 4, 0, 1], [1, 0, 0, 2, 0, 0, 1, 0, 4, 0, 0, 1], [0, 0, 1, 0, 0, 4, 0, 1, 0, 0, 3, 0]]; const k = T.tube(Array.from({ length: 8 }, (_, i) => [H[i % 4], (i % 2 ? -1 : 1) * (0.34 + i * 0.012)])); for (const [v, n] of [[8.2, 1], [18.1, 5]]) T.top(...posOf({ ...k.o, len: 1, dy: 0 }, v, 0, n > 1 ? 1 : 0.8), n); T.sq(-55, 12); }
  // 海へ落ちる大滝
  { const W = T.slide(54, -23, 13); [[8, 0], [15, -3.6], [15, 3.6], [23, 1], [30, -4], [30, 4.4], [38, -1], [45, 3]].forEach(([v, u]) => T.wall(W, v, u, 1.5, 2, 1.3, 4)); T.row(W, 10, -3, 3); T.row(W, 24, 4, 3); T.row(W, 40, -3.4, 4); T.coin(W, 34, 0.4, true); }
  return T.end(T.road(22, 0, 15), 11);
}

// ========== 17 ピンボール坂 ==========
// 1枚の巨大なピンボール台を、下のフリッパーから、いちばん上のレーンまで登る。台の物は、本物のように かたよらせて置く。鉄の玉は、台の物に当たってはね返る
function pinball(seed) {
  const T = kit("pinball", "ピンボール坂", seed), { C, rnd, c } = T, W = 36; C.boards = []; C.wide = 8;
  // かべは、見えている手すりより高くまで効く（高くはじかれても、外へ落ちない）
  const tall = q => { for (const s of [-1, 1]) { const p = posOf(q, 0, s * (q.w / 2 + 0.1), 5); C.blocks.push({ x: p[0], y: p[1], z: p[2], a: q.a, len: q.len, dy: q.dy, w: 0.7, th: 6, kind: "wall", side: 1 }); } }, spring = (w, n, up) => { const q = T.road(7, 0, w); T.cp(q, 1.4); for (let i = 0; i < n; i++) T.pad(q, 5.6, (i - (n - 1) / 2) * (w - 2.6) / (n - 1), 15.4, 1.62); T.go(3.6, up); return q; };
  T.first(22); spring(22, 7, 1.4);   // ばねで、台の上へ打ち出される
  const Q = T.road(132, 20, W); Q.f = fwd(Q.a); Q.r = rgt(Q.a); C.boards.push({ q: Q, col: 0 }); tall(Q); for (const v of [2, 29, 62, 94, 115]) T.cp(Q, v); C.guides = []; C.ramps = [];
  const B = { W: W / 2, seg: [], cir: [] }, wallAt = (a, b, h, th, w, o) => { const p = posOf(Q, a[0], a[1], h), dv = b[0] - a[0], du = b[1] - a[1]; const q = { x: p[0], y: p[1], z: p[2], a: Q.a + Math.atan2(-du, dv), len: Math.hypot(dv, du), dy: Q.dy * dv / Q.len, w, th, kind: "wall", ...o }; C.blocks.push(q); return q; };
  // 曲がるレール: 点の並び。[v, u] と、まん中の曲げる点 ["c", v, u]
  const guide = (L, k = 0) => { const P = [L[0]]; for (let i = 1; i < L.length; i++) { if (L[i][0] !== "c") { P.push(L[i]); continue; } const A = P[P.length - 1], M = L[i], E = L[++i]; for (let j = 1; j <= 7; j++) { const e = j / 7, f = 1 - e; P.push([A[0] * f * f + M[1] * 2 * e * f + E[0] * e * e, A[1] * f * f + M[2] * 2 * e * f + E[1] * e * e]); } } for (let i = 1; i < P.length; i++) { wallAt(P[i - 1], P[i], 1.2, 2.4, 0.6, { look: "guide" }); B.seg.push([...P[i - 1], ...P[i], 0]); } C.guides.push({ q: Q, P, k }); };
  const pop = (v, u, r, o = {}) => { B.cir.push([v, u, r, o.pow ? 9.5 : 8, C.bumps.length]); T.bump(Q, v, u, { r, h: r > 1.4 ? 1.7 : 1.25, look: r > 1.4 ? "pop" : "post", ...o }); };
  const kick = (P, hot, o) => { P.forEach((a, i) => { const b = P[(i + 1) % P.length]; B.seg.push([...a, ...b, hot.includes(i) ? 9 : 0, 0.05, hot.includes(i) ? 1000 + C.kicks.length : 0]); }); T.kick(Q, P, hot, o); };
  const bank = L => { for (const [v, u, w, a] of L) { const k = Math.cos(a), s = Math.sin(a), A = [v - s * w / 2, u - k * w / 2], E = [v + s * w / 2, u + k * w / 2]; T.drop(Q, v, u, w, a); B.seg.push([Math.round(A[0] * 1e3) / 1e3, Math.round(A[1] * 1e3) / 1e3, Math.round(E[0] * 1e3) / 1e3, Math.round(E[1] * 1e3) / 1e3, 0]); } };
  const lane = (v, u, len, w, sp) => { const p = posOf(Q, v, u, 0.05); C.pieces.push({ x: p[0], y: p[1], z: p[2], a: Q.a, len, dy: Q.dy * len / Q.len, w, th: 0.3, kind: "slope", side: 1, own: 1, belt: sp }); (C.lanes = C.lanes || []).push({ q: Q, v, u, len, w }); };
  C.kicks = []; C.drops = []; const ph = rnd();
  // 1. 台の下: 大きなフリッパーと、スリングショット。外がわは細い通り道
  T.flap(Q, 10, 13, 1, { R: 9.2, T: 2.7, ph }); T.flap(Q, 10, -13, -1, { R: 9.2, T: 2.7, ph: ph + 0.37 }); for (const k of [-1, 1]) { guide([[10.6, k * 13.9], [16, k * 14.4], [26.5, k * 14.4]]); kick([[15.4, k * 11.8], [16.6, k * 5.4], [26, k * 11.8]], [1]); B.seg.push([10, k * 13, 7.6, k * 5.4, 0]); T.coin(Q, 14, k * 16.3); T.coin(Q, 21, k * 16.3); T.coin(Q, 20, k * 13.1); }
  pop(20.4, 0.6, 0.9); T.coin(Q, 13, 0); T.coin(Q, 24, -3.2);
  // 2. ポップバンパーの三角 / 左 = オービット（ぐるっと回るレーン）/ 右 = 的のうしろの土管
  pop(35.4, 3.2, 2.2); pop(41.8, -3.4, 2.3); pop(44.2, 5.2, 1.9); pop(32.2, -5.9, 0.7); pop(49.6, 0.4, 0.8); T.coin(Q, 40.2, 2); T.coin(Q, 45.8, 0.6);
  guide([[30.5, -10.4], [42.5, -10.4], ["c", 50.5, -10.4], [53.4, -5]], 1); guide([[42, -17.9], ["c", 58.6, -17.9], [60, -5.6]], 1); lane(29.5, -14.2, 13, 4.4, 4.2); T.coin(Q, 34, -14.2); T.coin(Q, 39, -14.2); T.coin(Q, 48, -13.6); T.coin(Q, 54.6, -10); T.coin(Q, 57, -5.4, true);
  bank([[34.8, 11.6, 2.5, -0.1], [35.2, 14.2, 2.5, -0.1], [35.6, 16.7, 2.3, -0.1]]); guide([[34, 9.8], [45, 9.8], ["c", 51.6, 9.8], [52.4, 17.8]], 2); T.pipe(Q, 46, 14, Q, 65, 14.6); T.coin(Q, 41, 14, true); T.coin(Q, 38.6, 12.4); T.coin(Q, 38.6, 15.6);
  kick([[52.6, 3.6], [59.2, 2.4], [58.4, 8.6]], [0, 2]);
  // 3. 上の台: 小さいフリッパー → バンパーの巣 / 右 = 上へのぼるレール坂
  T.flap(Q, 69, -14.4, -1, { R: 8, T: 2.4, ph: ph + 0.2 }); T.flap(Q, 72.4, 12.6, 1, { R: 7, T: 2.9, ph: ph + 0.6 }); B.seg.push([69, -14.4, 66.6, -7, 0], [72.4, 12.6, 70, 6, 0]); guide([[69.6, -15], [77.5, -15.6]]); T.coin(Q, 70, 0); T.coin(Q, 74, -4);
  pop(80.4, -9.6, 2.4); pop(83.4, -1.6, 1.7); pop(88.2, -13.2, 1.5); pop(90, -6.6, 2.3); pop(80.6, 5.2, 0.8); pop(89.4, 5.4, 1.7); T.coin(Q, 85.6, -6); T.coin(Q, 86, 2.6); T.coin(Q, 91, -16.2, true);
  { const s = { ...c }, P = C.path, k = Q.dy / Q.len, R = (len, up, o) => T.road(len, k * len + up, 4, { rail: true, side: 0, ...o }); C.path = []; [c.x, c.y, c.z] = posOf(Q, 77, 11.6); c.a = Q.a; C.ramps.push({ q: Q, v: 77, u: 11.6 }); const a = R(14, 4.2); T.coin(a, 5, 0); T.coin(a, 10, 0); T.bend(8, k * 8, 4, 24, 4, { rail: true }); const b = R(7, 0.3); T.coin(b, 3, 0); T.bend(8, k * 8, 4, -24, 4, { rail: true }); const e = R(5, 0.3); T.gem(e, 2.6, 0); C.path = P; Object.assign(c, s); B.seg.push([77, 9.6, 86.5, 9.6, 0], [77, 13.6, 86.5, 13.6, 0], [77, 9.6, 77, 13.6, 0]); }
  // 4. まん中をふさぐ的の列。横は、バンパーのすき間
  bank([[98.6, -7, 3.2, 0.12], [99.2, -3.6, 3.2, 0.06], [99.4, -0.1, 3.2, 0], [99.2, 3.4, 3.2, -0.06]]); pop(98, -9.8, 0.7); pop(98.6, 6, 0.7); pop(97, -13.6, 1.6); pop(100.4, 12.4, 1.5); T.coin(Q, 102.4, -1.8, true); T.coin(Q, 102, 9.4); T.pipe(Q, 103.6, -14.8, Q, 66, -4, { back: 1 });
  kick([[105.2, 0.4], [112, -4.4], [111.4, 4.8]], [0, 2]);
  // 5. 台のいちばん上: 丸い天井、ならんだレーン、ジャックポット
  for (const [u, d] of [[-8.6, 1.2], [-3.3, 0.5], [3.1, -0.5], [8.6, -1.2]]) guide([[118.4, u], [123.6, u + d]], 3); for (const [v, u] of [[121, -13], [121, -5.6], [121, 0], [121, 5.6], [121, 13]]) T.coin(Q, v, u); for (const k of [-1, 1]) guide([[117, k * 17.9], ["c", 130.6, k * 17.9], [131.8, k * 10.2]], 3); pop(127.6, 0.4, 2, { pow: 10 }); T.coin(Q, 129, 6.6); T.coin(Q, 129, -6.6);
  // 鉄の玉: 上の穴から出て、当たった物ではね返りながら、下まで落ちる
  { const N = 3; for (let i = 0; i < N; i++) { let R = null; for (let j = 0; j < 16 || (!R && j < 60); j++) { const u = [-1, 1, i ? -1 : 1][i] * (14 + Math.floor(rnd() * 27)) / 4, g = ballRun(B, 125.6, u, -4 - Math.floor(rnd() * 8) / 4, (Math.floor(rnd() * 33) - 16) / 4); if (g && g.dur > 17 && g.dur < 42 && (!R || g.hits.length > R.hits.length)) R = g; } if (!R) continue; const n = Math.max(1, Math.round(R.dur / 6.6)), p = rnd(); for (let j = 0; j < n; j++) C.rolls.push({ q: Q, r: 0.9, T: R.dur + 0.4, ph: p + j / n, look: "steel", pb: R }); } }
  // 6. 台の外へ: 大ばね → 昇降機か、はしごで、いちばん上へ
  { spring(20, 7, 2); const q = T.road(12, 0, 20); T.cp(q, 1.6); const h = 6.5, ph = rnd(); T.branch(-6, () => T.elev(h, { len: 5, w: 6, T: 6.4, ph })); T.branch(6, () => T.elev(h, { len: 5, w: 6, T: 6.4, ph: ph + 0.5 })); T.elev(h, { len: 5, w: 5, T: 6.4, ph: ph + 0.25 }); const g = T.road(20, 0, 18, { th: h }); T.cp(g, 1.4); for (const [v, u, r] of [[6.4, -4.6, 1.5], [9.6, 3.4, 1.9], [14.4, -2.2, 1.7], [13, 7.2, 0.8], [11, -7.6, 0.8]]) T.bump(g, v, u, { r, h: r > 1.4 ? 1.7 : 1.25, look: r > 1.4 ? "pop" : "post" }); T.coin(g, 10.6, -1); T.coin(g, 16, 4); }
  return T.end(T.road(16, 0, 16), 4.5);
}

// ========== 18 UFOライト ==========
// 重力の軽い月。ロケットの発射塔のまわりを、らせんに 45m 登る。見回るUFOの光に入ると、うしろへ放り出される。動かない光は、上へ運んでくれる
function moon(seed) {
  const T = kit("moon", "UFOライト", seed, { grav: 0.42 }), { C, rnd, c, PH } = T, D = 36, r36 = D * Math.PI / 180, R0 = 17;
  T.first(12); C.path.push([c.x, c.y, c.z]);
  // 塔のまん中（道は左回り）。k = 何番目の足場か → まわりの場所と向き
  const X = c.x - rgt(c.a)[0] * R0, Z0 = c.z + 4 - rgt(c.a)[1] * R0, a0 = Math.atan2(c.x - X, c.z + 4 - Z0); let k = 0;
  C.core = { x: X, z: Z0, r: 6.4 }; const at = (k, y) => { const a = a0 + k * r36; return { x: X + Math.sin(a) * R0, y, z: Z0 + Math.cos(a) * R0, a: a + Math.PI / 2 }; }, set = (kk, y) => { const p = at(kk, y); Object.assign(c, p); };
  const dir = Math.sign(Math.sin(a0 + r36) * 0 + 1); void dir;
  const isle = (kk, y, R, cp, o) => { const p = at(kk, y), q = { x: p.x, y: p.y + 0.04, z: p.z, R, dw: 0, a: p.a, own: 1, isle: 1, ...o }; C.discs.push(q); C.path.push([p.x, p.y, p.z]); if (cp) C.cps.push({ p: [p.x, q.y, p.z], a: p.a, w: Math.min(5, R) }); return q; };
  // 足場の形: 道 = 弦にそった板
  const deck = (kk, n, y, w, o) => { const a = at(kk - 0.3, y), b = at(kk + n, y), an = Math.atan2(b.x - a.x, b.z - a.z), L = Math.hypot(b.x - a.x, b.z - a.z), q = { x: a.x, y, z: a.z, a: an, len: L, dy: 0, w, th: 1.2, kind: "flat", ...o }; C.pieces.push(q); C.path.push([a.x, y, a.z], [b.x, y, b.z]); return q; };
  let y = 0.6;
  // 1. 岩から岩へ
  for (k = 0; k < 4; k++) { const q = isle(k, y, 4, k === 3); if (k) T.top(q.x, q.y + 2.8, q.z); y += 2.1; }
  // 2. 見回るUFOの甲板
  { const q = deck(k, 2, y, 12); T.cp(q, 3); T.lamp(q, 7, 0, { A: 3.6, B: 1.5, T: 5.2, r: 2.3 }); T.lamp(q, 14, 0, { A: 3.6, T: 4.4, r: 2.2 }); T.coin(q, 10, 4); T.coin(q, 16, -4); k += 3; y += 1.2; }
  // 3. 光にのって、いっきに上へ
  { const e = isle(k, y, 3.2); void e; k += 0.75; const p = at(k, y), w = { up: 1, x: p.x, z: p.z, r: 2.9, y0: y, top: y + 9, T: 0, on: 0, ph: 0, look: "ufo" }; C.winds.push(w); y += 9; C.path.push([p.x, y - 9, p.z], [p.x, y, p.z]); T.top(p.x, y + 0.6, p.z); T.top(p.x, y - 4, p.z); k += 0.75; y -= 1.2; isle(k, y, 3.6, 1); k++; y += 1.6; }
  // 4. 動く円ばん（1まわりめのおわり）
  { const ph = PH(); for (let i = 0; i < 3; i++) { const p = at(k, y), r = rgt(p.a), f = fwd(p.a), q = { x: p.x - f[0] * 2.5, y, z: p.z - f[1] * 2.5, a: p.a, len: 5, dy: 0, w: 5.2, th: 0.8, kind: "mv", mv: { d: i === 1 ? [0, 1.8, 0] : [r[0] * 2.6, 0, r[1] * 2.6], T: 5.4, ph: ph + i * 1.5 } }; C.pieces.push(q); C.path.push([p.x, y, p.z]); if (i === 1) T.coin(q, 2.5, 0, true, 2.6); k++; y += 1.5; } isle(k, y, 3.6, 1); k++; y += 0.4; }
  // 5. 発射塔のはしご: 光の棒が上下する
  { const p = at(k, y), q = isle(k, y, 4.2); void q; const f = fwd(p.a), h = 8.4; C.lads.push(...[-1.5, 1.5].map(u => { const r = rgt(p.a); return { x: p.x + f[0] * 3 + r[0] * u, y0: y, z: p.z + f[1] * 3 + r[1] * u, a: p.a, w: 1.6, y1: y + h }; })); C.path.push([p.x + f[0] * 2.9, y, p.z + f[1] * 2.9]); y += h; C.path.push([p.x + f[0] * 2.9, y, p.z + f[1] * 2.9]); const d = { x: p.x + f[0] * 3.05, y, z: p.z + f[1] * 3.05, a: p.a, len: 7, dy: 0, w: 7, th: h, kind: "flat", tw: 1 }; C.pieces.push(d); T.cp(d, 1.6); T.coin(d, 3.5, 0); C.coins.push({ p: [p.x + f[0] * 2.5 + rgt(p.a)[0] * 1.5, y - 3.5, p.z + f[1] * 2.5 + rgt(p.a)[1] * 1.5], v: 1 }); k += 1.4; y += 1.6; }
  // 6. 光の棒の通路
  { const q = deck(k, 2, y, 7.4), p = rnd(); T.cp(q, 1.6); [5, 10, 15].forEach((v, i) => T.beam(q, v, { T: 4.2 - i * 0.12, ph: p + i * 0.3, hi: 3.5 })); T.coin(q, 7.5, 0); T.coin(q, 12.5, 0); k += 3; y += 2; }
  // 7. 遠くの小さい岩（外がわ。1000）と、ふつうの岩
  for (let i = 0; i < 4; i++) { const q = isle(k, y, 4, i === 3); if (i === 1 || i === 2) { const p = at(k, y), e = p.a - Math.PI / 2, o = { x: p.x + Math.sin(e) * 6.4, z: p.z + Math.cos(e) * 6.4 }; C.discs.push({ x: o.x, y: y + 1.4, z: o.z, R: 1.8, dw: 0, a: p.a, own: 1, isle: 1 }); if (i === 2) T.top(o.x, y + 2.6, o.z, C.gem = rng(seed + 99)() < 0.25 ? 50 : 10); else T.top(o.x, y + 2.4, o.z, 5); } else T.top(q.x, q.y + 1.2, q.z); k++; y += 2; }
  // 8. 隕石の坂とUFO
  { const a = at(k - 0.35, y), b = at(k + 2.4, y), an = Math.atan2(b.x - a.x, b.z - a.z), L = Math.hypot(b.x - a.x, b.z - a.z), q = { x: a.x, y, z: a.z, a: an, len: L, dy: 5.5, w: 10, th: 1.2, kind: "slope" }; C.pieces.push(q); C.path.push([a.x, y, a.z], [b.x, y + 5.5, b.z]); T.cp(q, 7.5);   /* 坂の下（1.4m）に立てると、もどった人が隕石に押されて落ちる（2026-12-27） */ T.rock(q, { sp: 7.4, r: 1.05, every: 1.9, look: "meteor" }); T.lamp(q, L * 0.6, 0, { A: 3.4, T: 4.8, r: 2.1 }); T.coin(q, 10, 3.6); T.coin(q, 18, -3.6); y += 5.5; k += 3.2; y += 1.4; }
  // 9. さいごの光で、発射台のてっぺんへ
  { const e = isle(k, y, 3.4, 1); void e; k += 0.75; const p = at(k, y), w = { up: 1, x: p.x, z: p.z, r: 2.9, y0: y, top: y + 8, T: 5, on: 4, ph: rnd(), look: "ufo" }; C.winds.push(w); C.path.push([p.x, y, p.z]); y += 8; C.path.push([p.x, y, p.z]); T.top(p.x, y + 0.6, p.z, 5); y -= 1.4; Object.assign(c, { x: p.x, y, z: p.z, a: p.a }); T.go(3.4); }
  C.hk = 1; C.up = 10; return T.end(T.road(16, 0, 14), 5.5);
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
  // ク 石の番人: 行き止まりの枝と、答えの道の途中を、1体ずつ行ったり来たりする。その通り道の扉は、いつも開いた門にする（どちらが正しい道かは分からない）
  const R3 = rng(seed + 777), arch = new Set(), GR = []; { const E = id(exit, NZ - 1), dist = Array(N).fill(-1), L = [E]; dist[E] = 0; for (const k of L) for (const q of link[k]) if (dist[q] < 0) { dist[q] = dist[k] + 1; L.push(q); } const down = k => link[k].find(q => dist[q] === dist[k] - 1), run = (k, n) => { const r = [k]; while (r.length < n && dist[r[r.length - 1]] > 1) r.push(down(r[r.length - 1])); return r; };
    const main = run(2, 99), a = Math.min(main.length - 4, 3 + Math.floor(R3() * 3)), B = main.slice(a, a + 4), leaf = shuffle([...Array(N).keys()].filter(k => link[k].length === 1 && k !== E && k >= NX && !main.includes(k)), R3).map(k => run(k, 4)).filter(r => r.length > 2 && r.filter(k => B.includes(k)).length < 1).sort((a, b) => b.length - a.length)[0]; for (const r of [B, leaf]) if (r && r.length > 2) { GR.push(r); for (let i = 1; i < r.length; i++) arch.add(Math.min(r[i - 1], r[i]) + "-" + Math.max(r[i - 1], r[i])); } }
  const wall = (x, z, a, type, key) => { if (arch.has(key)) type = 2; const f = fwd(a), r = rgt(a), put = (u, w) => C.blocks.push({ x: x + r[0] * u - f[0] * TH / 2, y: y + H, z: z + r[1] * u - f[1] * TH / 2, a, len: TH, dy: 0, w, th: H + 0.4, kind: "wall", mz: 1 }); if (type === null) put(0, S + TH); else { const w = (S + TH - D) / 2; put((D + w) / 2, w); put(-(D + w) / 2, w); doorOf.set(key, C.doors.length); C.doors.push({ x: x - f[0] * TH / 2, y, z: z - f[1] * TH / 2, cx: x, cz: z, a, f, r, len: TH, w: D, h: H, type, key }); } };
  for (let j = 0; j <= NZ; j++) for (let i = 0; i < NX; i++) { const type = j === 0 ? far.has(i) ? 1 : null : j === NZ ? i === exit ? 1 : rnd() < 0.6 ? 0 : null : link[id(i, j - 1)].includes(id(i, j)) ? 1 : rnd() < 0.72 ? 0 : null; wall(X(i), z0 + j * S, 0, type, j === 0 ? "in" + i : j === NZ ? "out" + i : id(i, j - 1) + "-" + id(i, j)); }
  for (let j = 0; j < NZ; j++) for (let i = 0; i <= NX; i++) { const type = i === 0 || i === NX ? null : link[id(i - 1, j)].includes(id(i, j)) ? 1 : rnd() < 0.5 ? 0 : null; wall(X(i) + S / 2, z0 + (j + 0.5) * S, Math.PI / 2, type, id(i - 1, j) + "-" + id(i, j)); }
  // ゴールまでの残り: 部屋ごとに、次に通る扉と、その先の長さ
  const D0 = (a, b) => doorOf.get(a < b ? a + "-" + b : b + "-" + a), dd = (a, b) => Math.hypot(C.doors[a].cx - C.doors[b].cx, C.doors[a].cz - C.doors[b].cz), rest = Array(N).fill(1e9), nx = Array(N).fill(-1), e = id(exit, NZ - 1); rest[e] = 0; nx[e] = doorOf.get("out" + exit); const Qu = new Set([e]); while (Qu.size) { let k = -1; for (const q of Qu) if (k < 0 || rest[q] < rest[k]) k = q; Qu.delete(k); for (const q of link[k]) { const d = D0(k, q), v = rest[k] + Math.max(2, dd(d, nx[k])); if (v < rest[q] - 1e-6) { rest[q] = v; nx[q] = d; Qu.add(q); } } }
  C.mz = { X, z0, S, NX, NZ, link, rest, nx, exit, id, doorOf, cell: (x, z) => { const i = Math.floor((-x) / S + NX / 2), j = Math.floor((z - z0) / S); return i < 0 || i >= NX || j < 0 || j >= NZ ? -1 : id(i, j); }, mid: k => [X(k % NX), y, z0 + (Math.floor(k / NX) + 0.5) * S] };
  const rem = (k, x, z) => rest[k] + Math.hypot(C.doors[nx[k]].cx - x, C.doors[nx[k]].cz - z), R0 = Math.max(...[1, 2, 3].map(i => rem(i, X(i), z0)));
  // 部屋のかざり: 柱と、低い石（どの部屋も、扉から扉へは通れる）
  C.deco2 = C.deco2 || []; for (let k = 0; k < N; k++) { const v = Math.floor(rnd() * 4), [x, , z] = C.mz.mid(k); if (v === 1) for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { C.poles.push({ x: x + a * 2.5, z: z + b * 2.5, y, r: 0.45, h: 2.4 }); C.deco2.push({ k: "pole", x: x + a * 2.5, z: z + b * 2.5 }); } else if (v === 2 && !GR.some(r => r.includes(k))) { C.poles.push({ x, z, y, r: 1.1, h: 1.6 }); C.deco2.push({ k: "idol", x, z, a: Math.floor(rnd() * 4) * Math.PI / 2 }); } }
  C.open = new Float64Array(C.doors.length).fill(Infinity); C.doors.forEach((d, i) => { if (d.type === 2) C.open[i] = -1e9; });
  // つかまえた人は、歩いている向きへ、部屋2つ分投げる（迷路の外へは出さない）
  C.golems = GR.map(r => ({ y, sp: 2.5, ph: R3(), R: r.map(k => { const m = C.mz.mid(k); return [m[0], m[2]]; }), thr: (d, x, z) => { const a = clamp(Math.round((x + d[0] * 2 * S) / S), -2, 2), b = clamp(Math.floor((z + d[1] * 2 * S - z0) / S), 0, NZ - 1), g = clamp(Math.floor((z - z0) / S), 0, NZ - 1), h = clamp(Math.round(x / S), -2, 2); return [(a === h && b === g ? (h > 0 ? h - 1 : h + 1) : a) * S, y, z0 + (b + 0.5) * S + 2.2]; } }));
  C.touch = (p, t) => {
    let hit = -1; for (let i = 0; i < C.doors.length; i++) { const d = C.doors[i]; if (Math.abs(d.cx - p.x) + Math.abs(d.cz - p.z) > 4 || p.y < d.y - 1 || (d.type && C.open[i] <= t)) continue; const [v, u] = local(d, p.x, p.z); if (Math.abs(u) > d.w / 2 || v < -P.R - 0.04 || v > d.len + P.R || p.y > d.y + d.h) continue; if (p.door !== i) p.ev.push(C.open[i] > t ? { e: "door", i, t, k: d.type } : { e: "lock", i }); hit = i;
      const front = v < d.len / 2, k = (front ? -P.R : d.len + P.R) - v, vn = p.vx * d.f[0] + p.vz * d.f[1]; p.x += d.f[0] * k; p.z += d.f[1] * k; if (front ? vn > 0 : vn < 0) { p.vx -= d.f[0] * vn; p.vz -= d.f[1] * vn; } } p.door = hit; };
  // コイン: 行き止まりの部屋
  { const L = shuffle([...Array(N).keys()].filter(k => link[k].length === 1 && k !== e && Math.floor(k / NX) > 0), rnd), O = shuffle([...Array(N).keys()].filter(k => !L.includes(k) && Math.floor(k / NX) > 0), rnd), all = [...L, ...O]; let left = 9; all.forEach((k, i) => { if (left <= 0) return; const [x, , z] = C.mz.mid(k), big = i < 1, m = big ? 1 : Math.min(2, left); for (let j = 0; j < m; j++) C.coins.push({ p: [x + (big ? 1.7 : 1.6), y + (big ? 1 : 0.7), z + (big ? 1.7 : j * 1.6 - 0.8)], v: big ? 5 : 1, cell: k }); left -= big ? 5 : m; }); }
  { const q = T.road(13, 0, W + 1); T.cp(q, 2.4); T.coin(q, 8, 14); T.coin(q, 8, -14); }   // 出口はどの列にもなるので、広いまま
  // ピラミッドの外がわを登る: 1段 2.7m。よじ登るか、わきのはしご。押し出す壁と、くずれる石の近道
  { const p1 = rnd(); [34, 29, 24, 19].forEach((w, i) => { T.up(2.7, i % 2 ? [-w / 2 + 3, 1.5] : [w / 2 - 3, -1.5], 1.7); const q = T.road(8.4, 0, w, { th: 2.7 }); if (i === 1 || i === 3) T.cp(q, 1.4); if (i) for (const k of [-1, 1]) T.slab(q, 5.2, k, { T: 3.5, ph: p1 + i * 0.27 + (k > 0 ? 0.5 : 0), L: w * 0.4, w: 3.6 }); T.coin(q, 5, i % 2 ? w * 0.2 : -w * 0.2); if (i === 2) T.coin(q, 5, 0, true); }); }
  // てっぺんの祭壇から、反対がわへ長いすべり台。後ろから大きな石の玉
  { T.up(2.7, [0]); const q = T.road(12, 0, 13, { th: 2.7 }); T.cp(q, 1.4); for (const [v, u] of [[4, -4], [4, 4], [8.5, -4], [8.5, 4]]) { const p = posOf(q, v, u); C.poles.push({ x: p[0], z: p[2], y: p[1], r: 0.45, h: 2.4 }); (C.deco2 = C.deco2 || []).push({ k: "pole", x: p[0], z: p[2], y: p[1] }); } T.gem(q, 6.2, 0);
    const Z = T.slide(50, -20, 12); [[9, -3], [16, 3], [16, -4.4], [24, 0], [31, -3.4], [31, 4], [40, 1]].forEach(([v, u]) => T.wall(Z, v, u, 1.4, 1.8, 1.5, 4)); T.row(Z, 11, 1.5, 3); T.row(Z, 26, -1.5, 3); T.row(Z, 41, -3.4, 3); T.turn(T.road(12, 0, 13), 60); }
  // がけの細道: 左のかべから、次々に押し出す
  { const D = T.road(35, 0, 4.4, { kind: "stone" }), p1 = rnd(); [6, 12, 18, 24, 30].forEach((v, i) => T.slab(D, v, -1, { T: 3.4, ph: p1 - i * 0.21, L: 3.6, w: 3.4 })); T.coin(D, 9, -1.4); T.coin(D, 15, 1.2); T.coin(D, 21, -1.4); T.sq(-90, 11); }
  // 1枚ずつの石を、とびとびに
  for (let i = 0; i < 6; i++) { T.go(1.8, 0.25); const u = [1.3, -1.3][i % 2], r = rgt(c.a); c.x += r[0] * u; c.z += r[1] * u; const L = T.crumbs(1, 1, { S: 3, g: 0 }); c.x -= r[0] * u; c.z -= r[1] * u; if (i === 2 || i === 4) T.coin(L[0], 1.5, 0); } T.go(1.8, 0.2);

  // 分かれ道: 1列のくずれる石（大きいコイン）/ はさむ壁
  T.fork(30, [-4.6, () => { const q = T.road(30, 0, 7.2), p = rnd(); [5.5, 12.5, 19.5, 26].forEach((v, i) => T.slab(q, v, -1, { ph: p + i * 0.3, L: 4.3 })); }], [5.3, () => { T.go(0.3); for (let i = 0; i < 4; i++) { const L = T.crumbs(2, 1, { S: 2.5, W: 3.4 }); if (i === 2) T.coin(L[0], 1.3, 0, 10); T.go(1.9); } }]);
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
  let ck = 0; C.near = (x, z) => { let b = 1e9, k = 0; const d = i => (X[i] - x) ** 2 + (Z[i] - z) ** 2; for (let j = -8; j <= 8; j++) { const i = w(ck + j), v = d(i); if (v < b) { b = v; k = i; } } if (b > 130 || k === w(ck - 8) || k === w(ck + 8)) { b = 1e9; for (let i = 0; i < LN; i++) { const v = d(i); if (v < b) { b = v; k = i; } } } ck = k; const f = fwd(A[k]), s = k * U + (x - X[k]) * f[0] + (z - Z[k]) * f[1], a = C.aAt(s), r = rgt(a); return { s: ((s % S) + S) % S, u: (x - lerp(X, s)) * r[0] + (z - lerp(Z, s)) * r[1], a }; };
  const at = f => Math.round(f * S), IN = (s, L) => L.some(([a, b]) => s >= a && s < b); C.gaps = [[at(0.352), at(0.352) + 5.4], [at(0.735), at(0.735) + 5]]; C.openS = [[at(0.215), at(0.3), 1], [at(0.56), at(0.66), 1], [at(0.86), at(0.93), -1]];   // 割れ目 / 手すりのない区間
  C.boost = [[16, 0], [at(0.335), 0], [at(0.45), 2.4], [at(0.45), -2.4], [at(0.715), 0], [at(0.82), 0]].map(([s, u]) => ({ s, u, w: 1.7, l: 1.5 }));
  C.railAt = (s, k) => !IN(s, C.gaps) && !C.openS.some(([a, b, e]) => s >= a && s < b && (e === k || e === 0)); C.gapAt = s => IN(s, C.gaps);
  C.fl = (x, z, y, m) => { const q = C.near(x, z); if (Math.abs(q.u) > HW + m || C.gapAt(q.s)) return null; const h = C.yAt(q.s) + C.bAt(q.s) * q.u; if (h > y) return null; const f = fwd(q.a), r = rgt(q.a), kf = (C.yAt(q.s + 0.6) - C.yAt(q.s - 0.6)) / 1.2, kb = C.bAt(q.s), gx = f[0] * kf + r[0] * kb, gz = f[1] * kf + r[1] * kb, l = Math.hypot(gx, gz); return { h, q: l > 0.004 ? { dy: l, len: 1, f: [gx / l, gz / l], r: [-gz / l, gx / l], ice: 1 } : { ...FLAT, ice: 1 }, s: q.s, u: q.u }; };
  // 横道: 手すりのない区間の外に、氷の板が並ぶ。カーリングの石は来ないが、板のあいだはすき間。まん中の広い板に、雪玉の大砲（道をねらう）
  { const fl0 = C.fl; C.fl = (x, z, y, m) => fl0(x, z, y, m) || (C.pieces.length ? boxFloor(C, x, z, y, m) : null); C.btns = []; C.cans = []; C.bolds = []; const sig = () => { const i = C.nsig || 0; C.nsig = i + 1; return i; }, can = (at, i, P, o) => C.cans.push({ x: at[0], y: at[1], z: at[2], i, P, T: 6, ph: rnd(), r: 2.3, sw: 2.6, look: "snow", ...o }), btn = (p, a) => { const i = sig(); C.btns.push({ x: p[0], y: p[1], z: p[2], a, r: 1, i, cd: 3.6 }); return i; };
    // 板を並べる線: 外がわは道にそって、内がわ（最後の曲がり角）は、まっすぐ切る近道
    C.openS.forEach(([a, b, e], n) => { const N = 120, at = k => { if (n < 2) return C.at(a + 3.4 + (b - a - 6.4) * k, e * 8.4); const A = C.at(a + 1, e * 7.4), Q = C.at(b - 1.5, e * 7.6); return A.map((v, i) => v + (Q[i] - v) * k); }, P = Array.from({ length: N + 1 }, (_, i) => at(i / N)), L = [], M = n === 1 ? 3 : n ? 1 : 2; let l = null;
      P.forEach((c, i) => { const big = L.length === M, g = big || L.length && L[L.length - 1].big ? 7.4 : 6.2; if (l && Math.hypot(c[0] - l[0], c[2] - l[2]) < g) return; l = c; const p = P[Math.min(N, i + 3)], o = P[Math.max(0, i - 3)], an = Math.atan2(p[0] - o[0], p[2] - o[2]), f = fwd(an), r = rgt(an), len = big ? 6 : 4.5, w = big ? 5.4 : 3.5, u = big ? e * 0.95 : 0, q = { x: c[0] - f[0] * len / 2 + r[0] * u, y: c[1], z: c[2] - f[1] * len / 2 + r[1] * u, a: an, len, dy: 0, w, th: 1, kind: "ice", big }; C.pieces.push(q); L.push(q); if (!big) C.coins.push({ p: [c[0], c[1] + 0.75, c[2]], v: 1, s: 0 }); });
      const B = L.find(q => q.big), sb = C.near(B.x, B.z).s; can(posOf(B, 4.4, e * 1.6), btn(posOf(B, 2, -e * 0.9), B.a), [7, 13, 19, 25].map((d, i) => C.at(sb + d, i % 2 ? 1.8 : -1.8)), { sw: 1.4 }); }); }
  // つらら: 3列のうち1列だけ空いている
  { const row = (f, i) => { const s = f * S, p = C.at(s), q = { x: p[0], y: p[1], z: p[2], a: C.aAt(s), len: 1, dy: 0, w: HW * 2 }, ph = rnd(); [-1, 0, 1].forEach(k => { if ((k + 1 + i) % 3) { const b = posOf(q, -1.25, k * 3.1); C.blocks.push({ x: b[0], y: b[1], z: b[2], a: q.a, len: 2.5, w: 2.5, dy: 0, th: 2, kind: "press", pr: 1 }); C.press.push({ b: C.blocks[C.blocks.length - 1], by: b[1] + C.bAt(s) * k * 3.1, T: 3.3, ph: ph + (k + 1) * 0.31, hi: 3.8, ici: 1, s, u: k * 3.1 }); } }); C.marks.push({ q, v: 0, u: 0, w: HW * 2 - 1.6, len: 2.3 }); }; [0.055, 0.085, 0.115, 0.505, 0.535].forEach(row); }
  // 雪だるま: 道を横にすべる
  { const sn = (f, u, side, T0 = 4) => { const p = C.at(f * S, u), r = rgt(C.aAt(f * S)); C.bumps.push({ x: p[0], y: p[1] - 0.1, z: p[2], r: 0.95, h: 1.7, look: "snow", a: C.aAt(f * S), mv: side ? { d: [r[0] * side, r[1] * side], T: T0, ph: PH() } : null }); }; sn(0.165, 0, 3); sn(0.19, 0, -3, 3.6); sn(0.39, 2.2, 0); sn(0.42, -2.2, 0); sn(0.69, 0, 2.8); sn(0.785, 2.4, 0); sn(0.8, -2.4, 0); }
  // カーリングの石: 逆まわりに、すべってくる。出てくる所は、スタートの広場より手前（スタートを待っている人には当たらない）
  C.curl = []; { const add = (f0, f1, n) => { const L = (f1 - f0) * S, sp = 5.5, ph = rnd(); for (let i = 0; i < n; i++) C.curl.push({ s1: f1 * S, L, sp, T: L / sp, ph: ph + i / n, A: 3.1, w: PH(), k: 0.16 }); }; add(0.57, 0.69, 3); add(0.8, 0.942, 4); }
  C.curlAt = (c, t) => { t = Math.min(t, C.tEnd); const e = t / c.T + c.ph, d = (e - Math.floor(e)) * c.L, s = c.s1 - d, u = Math.sin(d * c.k + c.w) * c.A, k = clamp(Math.min(d, c.L - d) / 1.2, 0, 1); return { s, u, k, p: C.at(s, u, 0.45), a: C.aAt(s), d }; };
  C.mov = (t, out) => C.curl.forEach((c, i) => { const q = C.curlAt(c, t); if (q.k < 0.7) return; const f = fwd(q.a), v = [-f[0] * c.sp, 0, -f[1] * c.sp]; out.push({ k: "curl", i, r: 0.75, a: q.p, b: [q.p[0] + 0.02, q.p[1], q.p[2]], va: v, vb: v, big: 1 }); });
  // 手すり: 当たると、はね返る
  // がけつかまり: 手すりのない横のふちと、割れ目のふち
  C.brink = (p, up, D) => { const q = C.near(p.x, p.z), f = fwd(q.a), r = rgt(q.a), pt = C.at, g = C.gaps.find(([a, b]) => q.s >= a && q.s < b); if (g) { if (Math.abs(q.u) > HW + 0.1) return null; const k = q.s - g[0] < g[1] - q.s ? -1 : 1, s = k < 0 ? g[0] : g[1], d = Math.abs(q.s - s), e = pt(s, clamp(q.u, -HW, HW)); return d <= D && up(e[1]) ? { e, n: [f[0] * k, f[1] * k], to: pt(s + k * 0.7, clamp(q.u, 0.7 - HW, HW - 0.7)) } : null; } const k = Math.sign(q.u), d = Math.abs(q.u) - HW; if (d < -0.1 || d > D || C.railAt(q.s, k)) return null; const e = pt(q.s, k * HW); return up(e[1]) ? { e, n: [-r[0] * k, -r[1] * k], to: pt(q.s, k * (HW - 0.7)) } : null; };
  C.touch = p => { const q = C.near(p.x, p.z), e = HW - 0.35 - P.R; if (Math.abs(q.u) < e || Math.abs(q.u) > HW + 1.2 || !C.railAt(q.s, Math.sign(q.u))) return; const y = C.yAt(q.s) + C.bAt(q.s) * q.u; if (p.y > y + 1.1 || p.y < y - 1) return; const r = rgt(q.a), k = Math.sign(q.u), d = Math.abs(q.u) - e, v = (p.vx * r[0] + p.vz * r[1]) * k; p.x -= r[0] * k * d; p.z -= r[1] * k * d; if (v > 0) { p.vx -= r[0] * k * v * 1.35; p.vz -= r[1] * k * v * 1.35; if (v > 4) p.ev.push({ e: "boing", i: -1 }); } };
  C.post = (p, t, dt, fl) => { p.bst = Math.max(0, p.bst - dt); if (p.ground && fl && t > 0 && p.bst <= 0 && p.st !== "tumble") for (const b of C.boost) if (Math.abs(fl.s - b.s) < b.l && Math.abs(fl.u - b.u) < b.w) { const f = fwd(C.aAt(fl.s)); p.vx = f[0] * 14; p.vz = f[1] * 14; p.bst = 0.6; p.ev.push({ e: "boost" }); break; } return false; };
  // 道のり: 2周ぶんをつないだ長さ
  C.track = p => { const q = C.near(p.x, p.z); let s = q.s; s += Math.round((p.s - s) / S) * S; if (s < 0) s += S; return { s, y: C.yAt(q.s) }; }; C.sunk = p => p.y < C.yAt(C.near(p.x, p.z).s) - 3.4;
  const g0 = at(0.965), LAPS = RINK.LAPS; for (let s = 0; s <= S * LAPS + 40; s += 2) C.path.push(C.at(g0 + s)); C.off = g0; const tr = C.track; C.track = p => { const v = tr({ x: p.x, z: p.z, s: p.s + g0 }); v.s -= g0; if (v.s < -20) v.s += S; return v; };
  C.cum = [0]; for (let i = 1; i < C.path.length; i++) C.cum.push(i * 2); C.total = C.cum[C.cum.length - 1]; const pc = C.at(g0), q0 = { x: pc[0], y: pc[1], z: pc[2], a: C.aAt(g0 + 4), len: 24, dy: 0, w: HW * 2, th: 1, kind: "flat", f: fwd(C.aAt(g0 + 4)), r: rgt(C.aAt(g0 + 4)) }; C.start = { q: q0, v: 6.2 }; C.startLine = 9.5; C.goalV = 22; C.goalS = S * LAPS + C.goalV; C.startS = 6.2;
  C.cps = []; const cp = s => { const p = C.at(g0 + s); C.cps.push({ p, a: C.aAt(g0 + s), w: 6.5, s }); }; cp(6.2); for (let l = 0; l < LAPS; l++) for (const f of [0.2, 0.355, 0.5, 0.68, 0.84]) cp(l * S + f * S); cp(S + 8); C.cps.sort((a, b) => a.s - b.s);
  const coin = (f, u, v = 1) => { const s = f * S, p = C.at(g0 + s, u, v > 1 ? 1 : 0.75); C.coins.push({ p, v, s }); }; for (const [f, u] of [[0.13, -3.4], [0.15, -3.4], [0.17, -3.4], [0.24, 4], [0.26, 4.1], [0.33, 0], [0.46, 3.4], [0.48, 3.4], [0.6, 4], [0.62, 4.1], [0.7, -3], [0.79, 0], [0.88, -4], [0.9, -4.1], [0.93, 2]]) coin(f, u); coin(0.28, 4.1, 5); coin(0.64, 4.1, 10); coin(0.36, 0, 5); coin(0.72, -3.2, 5);
  C.ribbon = { X, Y, Z, A, B, LN, U }; return finish(C);
}

export const BUILD2 = { hammer, wind, press, swing, seesaw, kinoko, logs, pinball, moon, ruins, ice };

// 道をつなげて作る道具と、縄跳び・パネル・雪・船の「動き」（画面なしで動く）。見た目は scene3.js。のこり12ステージは course2.js
// 決まり（sim.js が使う差しこみ口）:
//   C.mode = race（ゴールの早い順）/ live（最後まで残る）。C.arena = カメラが自由に回る広場型
//   C.fl(x,z,y,m) = 足もとの床 {h,q,k}（q.dy/q.len = かたむき、q.f = 登る向き）。なければ C.pieces の箱
//   C.mov(t,out) = 動くしかけ（カプセル）。C.pre / C.touch / C.post = 1コマの はじめ / 壁のあと / おわり
//   C.drive・C.drag = すべり台の動き。C.drift = 床のかたむきで流される速さ。C.blocks = 見えない所も含む壁、C.poles = 柱
//   C.spot(p,t) = 落ちたあとにもどる場所（まだなら null）。C.save(p,t) = 復活バルーンの行き先。C.outAt(t) = 落ちた時刻のまとめ方
// しかけはぜんぶ「時計 t と seed」だけで決める（足しこみをしない）。人が変えるもの（開いた扉・割れた風船）は play.js のできごとで伝える
import { routes } from "./routes.js"; import { P, HAMMER, rng, fwd, rgt, finish, progress, posOf, boxFloor } from "./sim.js";
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, FLAT = { dy: 0, len: 1, f: [0, 1], r: [1, 0] };
export const base = (kind, name, mode, seed, limit, o = {}) => Object.assign({ kind, name, mode, seed, limit, discs: [], pads: [], rolls: [], punch: [], pieces: [], hammers: [], spins: [], coins: [], cps: [], path: [], marks: [], blocks: [], poles: [], pos: posOf }, o);
export const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// ---------- 道をつなげて作る ----------
export function track(C) {
  const c = { x: 0, y: 0, z: 0, a: 0 }, T = { c,
    go(len, dy = 0) { const f = fwd(c.a); c.x += f[0] * len; c.z += f[1] * len; c.y += dy; },
    // o.u = 横へずらす / o.side = 道のりに入れない（分かれ道のわき道）
    road(len, dy, w, o = {}) { const r = rgt(c.a), u = o.u || 0, q = Object.assign({ x: c.x + r[0] * u, y: c.y, z: c.z + r[1] * u, a: c.a, len, dy, w, th: 1.2, kind: dy ? "slope" : "flat" }, o); C.pieces.push(q); if (!o.side) { C.path.push([q.x, q.y, q.z]); if (u) C.path.push(posOf(q, len)); T.go(len, dy); }
      if (o.rail) for (const k of [-1, 1]) { const p = posOf(q, 0, k * (w / 2 - 0.2), 0.55); C.pieces.push({ x: p[0], y: p[1], z: p[2], a: q.a, len, dy, w: 0.4, th: 1.2, kind: "rail" }); } return q; },
    turn(q, deg) { const m = posOf(q, q.len / 2); C.path.push(m); c.a += deg * Math.PI / 180; [c.x, c.y, c.z] = m; T.go(q.w / 2); },
    // ハンマー: 横ふり（道を横切る）/ along = 縦ふり（坂にまっすぐ立てる）
    hammer(q, v, o) {
      const k = q.dy / q.len, s = Math.hypot(1, k), f = fwd(q.a), r = rgt(q.a), g = posOf(q, v, o.u || 0), al = o.along, n = al ? [-f[0] * k / s, 1 / s, -f[1] * k / s] : [0, 1, 0], d = al ? [f[0] / s, k / s, f[1] / s] : [r[0], 0, r[1]], z = o.s || 1, h = (HAMMER.L + HAMMER.R) * z + HAMMER.CLEAR + (o.up || 0);   // o.up = 宙に上げる（はしごの前を横切る）
     
      C.hammers.push({ p: [g[0] + n[0] * h, g[1] + n[1] * h, g[2] + n[2] * h], n, d, a: q.a, along: !!al, A: o.A, w: TAU / o.T, ph: o.ph, road: q, v, u: o.u || 0, s: z, up: o.up || 0 }); if (!o.up) C.marks.push({ q, v, u: o.u || 0, w: al ? 2.4 : q.w - (q.rail ? 0.8 : 0), len: (al ? 5.6 : 2.4) * z });
    },
    // 回る円盤: 前後の道は、ふちの下に少しもぐらせる
    disc(R, dw) { const f = fwd(c.a), q = { x: c.x + f[0] * (R - 0.8), y: c.y + 0.06, z: c.z + f[1] * (R - 0.8), R, dw, a: c.a }; C.discs.push(q); C.path.push([c.x, c.y, c.z], [q.x, c.y, q.z]); T.go(2 * R - 1.6); return q; },
    // 動く床を n 枚: gap = すき間、side = 横にふれる幅、up = 上下
    movers(n, { gap = 2, len = 4.4, w = 4.4, side = 0, up = 0, T: per = 4.6, ph = 0, step = 1.7 } = {}) { const L = []; for (let i = 0; i < n; i++) { T.go(gap); const r = rgt(c.a); L.push(T.road(len, 0, w, { kind: "mv", th: 0.8, mv: { d: [r[0] * side, up, r[1] * side], T: per, ph: ph + i * step } })); } T.go(gap); return L; },
    // 点滅する床を n 列: 左右2枚ずつ、交互に出る
    blinks(n, { gap = 1.1, len = 3, w = 3.2, T: per = 3.8, on = 2.5, ph = 0, step = 0.16 } = {}) { const L = []; for (let i = 0; i < n; i++) { T.go(gap); for (const k of [-1, 1]) { const q = T.road(len, 0, w, { kind: "blink", th: 0.7, u: k * (w / 2 + 0.35), side: 1, blink: { T: per, on, ph: 1 - ((ph + i * step + (k > 0 ? 0.5 : 0)) % 1) } }); L.push(q); } C.path.push([c.x, c.y, c.z]); T.go(len); } T.go(gap); return L; },
    // 道の両わきから出るパンチ: L = [道の先, どちら側]
    punches(q, L, { T: per = 2.6, ph = 0, step = 0.31 } = {}) { L.forEach(([v, k], i) => { const p = posOf(q, v, k * (q.w / 2 + 0.75)), a = Math.atan2(-k * rgt(q.a)[0], -k * rgt(q.a)[1]); C.punch.push({ p, a, L: q.w * 0.64, T: per, ph: (ph + i * step) % 1, q, v, k }); }); },
    // 坂を転がる玉: every 秒に1個
    rolls(q, { sp = 7.4, r = 1.0, every = 1.7, lanes = 3, rnd }) { const n = Math.ceil(q.len / sp / every), W2 = q.w / 2 - r - 0.35, ph = rnd(); for (let i = 0; i < n; i++) C.rolls.push({ q, r, sp, T: every * n, ph: ph + i / n, us: Array.from({ length: 7 }, () => (Math.floor(rnd() * lanes) / (lanes - 1) * 2 - 1) * W2) }); },
    pad(q, v, u, vy, r = 1.2) { const p = posOf(q, v, u); C.pads.push({ x: p[0], y: p[1], z: p[2], r, vy }); },
    cp(q, v, u = 0) { (C.plz = C.plz || [])[C.cps.length] = q; C.cps.push({ p: posOf(q, v, u), a: q.a, w: Math.min(q.w - 2, 7) }); },
    coin(q, v, u, big, h) { C.coins.push({ p: posOf(q, v, u, h ?? (big ? 1.0 : 0.7)), v: big === true ? 5 : big || 1 }); },
    spin(q, v, o) { C.spins.push({ p: posOf(q, v, o.u || 0), w: o.w, ph: o.ph, arms: o.arms, R: o.R, pole: 0.45, h: 2 }); },
    end(Z, v) { C.path.push([c.x, c.y, c.z]); C.goal = { q: Z, v }; line(C); routes(T, C); C.goalS = C.total - (Z.len - v); C.cps.forEach(k => k.s = progress(C, ...k.p).s); C.startS = C.cps[0].s; return finish(C); } };
  return T;
}
// 真上へ 1.6m より高く登る所（はしご・昇降機）は、高さを道のりに数える
export function line(C) { C.cum = [0]; for (let i = 1; i < C.path.length; i++) { const a = C.path[i - 1], b = C.path[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]), h = Math.abs(b[1] - a[1]); C.cum.push(C.cum[i - 1] + (l < 0.02 && h > 1.6 ? h : l)); } C.total = C.cum[C.cum.length - 1]; }
// 広場型のステージの共通: まん中が原点、道のりは使わない
export function arena(C, R) { C.arena = true; C.R = R; C.path = [[0, 0, -R], [0, 0, R]]; line(C); C.goalS = 1e9; C.goal = C.start = null; C.startS = 0; return C; }
export const ring = (n, r) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU + Math.PI, x = Math.sin(a) * r, z = Math.cos(a) * r; return { p: [x, 0, z], a: Math.atan2(-x, -z) }; });
export const box = (q, v, u, len, w, h) => { const p = posOf(q, v, u, h); return { x: p[0], y: p[1], z: p[2], a: q.a, len, dy: 0, w, th: h + 0.4, kind: "wall", f: fwd(q.a), r: rgt(q.a) }; };

export const LOW2 = () => [{ a: 0, h: 0.5 }, { a: Math.PI, h: 0.5 }];

// ========== ぐるぐる縄跳び ==========
// 丸い台。低い棒（跳ぶ）と高い棒（ダイブ）が反対向きに回り、だんだん速くなる。外側の輪は、とちゅうで落ちていく
const RAMP = t => t < 1.5 ? t * t / 3 : t - 0.75;   // はじめの1.5秒でなめらかに動き出す（min(1, t/1.5) を足し合わせた形）
export function turner(dir, ph, w0, acc, t0 = 0) { const u = t => Math.max(0, t - t0); return { ang: t => ph + dir * (w0 * RAMP(u(t)) + acc * u(t) * u(t) / 2), wt: t => t <= t0 ? 0 : dir * (w0 * Math.min(1, u(t) / 1.5) + acc * u(t)) }; }
function rope(seed, n = 4) {
  const R = 9.8 + n * 0.35, RW = 1.6, C = arena(base("rope", "ぐるぐる縄跳び", "live", seed, 90, { n }), R), rnd = rng(seed), dir = rnd() < 0.5 ? 1 : -1;
  C.rings = [30, 50, 70].map((t, i) => ({ r0: R - RW * (i + 1), r1: R - RW * i, t }));   // 落ちる輪（t の 2.5 秒前から点滅）
  const rad = t => t >= 70 ? R - RW * 3 : t >= 50 ? R - RW * 2 : t >= 30 ? R - RW : R; C.rad = t => rad(Math.min(t, C.tEnd));
  C.fl = (x, z, y, m) => y >= 0 && Math.hypot(x, z) <= C.rad(C.t) + m ? { h: 0, q: FLAT } : null;
  // 外側の床は、棒と反対向きにゆっくり回る（だんだん速く）。C.flowA = 回った角度
  C.flow = 4.9; const fw = t => -dir * (0.09 + 0.0026 * t); C.flowA = t => { t = clamp(t, 0, C.tEnd); return -dir * (0.09 * t + 0.0013 * t * t); };
  C.drift = (p, t) => { if (t <= 0 || t >= C.tEnd || Math.hypot(p.x, p.z) < C.flow) return null; const w = fw(t); return [w * p.z, -w * p.x]; };
  C.poles.push({ x: 0, z: 0, y: 0, r: 1.5, h: 2.6 }); C.outY = -9; C.gate = { r: R - 1.6 }; C.starts = ring(n, R * 0.62); C.view = { R: R * 2.1, y: 7, look: -2.5 }; C.toyD = 20; C.skyDrop = 14; C.kick = 0.92;
  const q = TAU / n / 4; C.spins.push({ p: [0, 0, 0], ...turner(dir, q, 1.1, 0.021), arms: [{ a: 0, h: 0.5 }, { a: Math.PI, h: 0.5 }], R: R - 0.2, pole: 0.1, h: 0.1, lift: t => 3 * (1 - sm((t + 2.6) / 2)) });
  C.spins.push({ p: [0, 0, 0], ...turner(-dir, -q, 0.62, 0.0135, 14), arms: [{ a: 0, h: 1.34, high: 1 }], R: R - 0.2, pole: 0.1, h: 0.1, lift: t => 3.4 * (1 - sm((t - 12) / 2)) });
  C.spins.push({ p: [0, 0, 0], ...turner(dir, q + 1.3, 0.72, 0.01, 40), arms: [{ a: 0, h: 0.5 }], R: R - 0.2, pole: 0.1, h: 0.1, lift: t => 3.9 * (1 - sm((t - 38) / 2)) });
  // コイン: 外側のふちに、順番に出る
  [[3, 12, 4, 0], [15, 24, 3, 1], [25, 29.5, 3, 0], [36, 46, 0, 1], [54, 66, 0, 1]].forEach(([t0, t1, k, big], j) => { const a0 = rnd() * TAU; for (let i = 0; i < k + big; i++) { const a = a0 + i / (k + big) * TAU, r = rad(t0) - 0.75, b = i >= k; C.coins.push({ p: [Math.sin(a) * r, b ? 1.0 : 0.75, Math.cos(a) * r], v: b ? j > 3 ? 10 : 5 : 1, t0, t1 }); } });
  C.spot = (p, t) => { let b = null, bs = -1; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + p.slot * 0.4, r = 3.4 + p.slot % 2 * 0.7; const s = Math.min(...C.spins.flatMap(s => s.arms.map(m => { let d = (a - (s.ang ? s.ang(t + 0.6) : 0) - m.a) % TAU; d = Math.abs(d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d); return d; }))); if (s > bs) { bs = s; b = { p: [Math.sin(a) * r, 0, Math.cos(a) * r], a: a + Math.PI / 2 }; } } return b; };
  C.save = (p, t) => C.spot(p, t).p; return finish(C);
}

// ========== 絵合わせパネル ==========
// 床の絵を覚える → かくれる → 出された絵のパネルに立っていない人は落ちる、のくり返し
export const PANEL = { S: 2.7, PICS: 8, H: 0.7 };
function panels(seed, n = 4) {
  const nx = n > 5 ? 8 : n > 3 ? 7 : 6, nz = n > 3 ? 6 : 5, S = PANEL.S, hx = nx * S / 2, hz = nz * S / 2, C = arena(base("panels", "絵合わせパネル", "live", seed, 90, { n, nx, nz }), Math.hypot(hx, hz)), rnd = rng(seed), N = nx * nz; C.cyc = []; C.dead = new Float64Array(N).fill(Infinity); C.logs = [];   // dead = そのパネルがもどらなくなる時刻、logs = 転がるマット
  const xy = i => [(i % nx - (nx - 1) / 2) * S, (Math.floor(i / nx) - (nz - 1) / 2) * S], apart = (i, j) => { const a = xy(i), b = xy(j); return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  for (let k = 0, t = 0.6; t < 97; k++) {
    const show = Math.max(2.2, 3 - k * 0.1), think = Math.max(2.05, 4.4 - k * 0.29), kinds = Math.min(PANEL.PICS, 3 + Math.floor(k * 0.8)), use = shuffle([...Array(PANEL.PICS).keys()], rnd).slice(0, kinds), target = use[0], pics = new Int8Array(N).fill(-1), live = [...Array(N).keys()].filter(i => C.dead[i] === Infinity), reach = think * 5.9 - 0.5; let right = Math.max(k < 6 ? 2 : 1, Math.round(live.length * (0.32 - k * 0.045))), ord;
    // どのパネルにいても、かくれている間に正解へ走って行けるように置く
    for (let g = 0; ; g++) { ord = shuffle([...live], rnd); if (live.every(i => { for (let j = 0; j < right; j++) if (apart(i, ord[j]) < reach) return true; return false; })) break; if (g % 40 === 39) right++; }
    ord.forEach((i, j) => pics[i] = j < right ? target : use[1 + j % (kinds - 1)]); const c = { t0: t, t1: t + show, t2: t + show + think, t3: t + show + think + 1.7, pics, target, right: ord.slice(0, right) }; C.cyc.push(c); t = c.t3 + 0.5;
    // 4回目から、落ちたパネルの一部はもう上がってこない（となりどうしは残す。跳べばこえられる）
    if (k >= 3) { let m = 2; for (const i of ord.slice(right)) { if (!m || live.length < N * 0.72) break; if (live.concat([...Array(N).keys()].filter(j => C.dead[j] < Infinity)).some(j => j !== i && C.dead[j] < Infinity && apart(i, j) < S * 1.2)) continue; C.dead[i] = c.t2; live.splice(live.indexOf(i), 1); m--; } }
    // 3回目から、マットが転がってくる（跳びこえる）。床が落ちる前に通りすぎる
    if (k >= 2) { const d = Math.floor(rnd() * 4), H = d % 2 ? hx : hz, t0 = c.t0 + 0.5, t1 = c.t2 - 0.5; C.logs.push({ d, t0, t1, L: H + 1.4, sp: (2 * H + 2.8) / (t1 - t0), w: d % 2 ? hz : hx }); }
  }
  C.at = i => [(i % nx - (nx - 1) / 2) * S, (Math.floor(i / nx) - (nz - 1) / 2) * S]; C.idx = (x, z) => { const i = Math.floor(x / S + nx / 2), j = Math.floor(z / S + nz / 2); return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i; };
  C.cycAt = t => { t = Math.min(t, C.tEnd); let k = 0; while (k < C.cyc.length - 1 && C.cyc[k + 1].t0 <= t) k++; return C.cyc[k]; };
  C.gone = (i, t) => { const c = C.cycAt(t); t = Math.min(t, C.tEnd); return t >= C.dead[i] || t >= c.t2 && t < c.t3 && c.pics[i] !== c.target; };
  // 転がるマット: d = 進む向き（0 = +z、1 = +x、2 = -z、3 = -x）
  C.logAt = (q, t) => { if (t < q.t0 || t > q.t1 || t > C.tEnd) return null; const f = [q.d % 2 ? (q.d === 1 ? 1 : -1) : 0, q.d % 2 ? 0 : q.d === 0 ? 1 : -1], v = -q.L + (t - q.t0) * q.sp; return { x: f[0] * v, z: f[1] * v, f, v, s: Math.min(1, (t - q.t0) * 3, (q.t1 - t) * 3 + 0.02) }; };
  C.mov = (t, out) => C.logs.forEach((q, i) => { const g = C.logAt(q, t); if (!g || g.s < 0.6) return; const r = [Math.abs(g.f[1]) * q.w, Math.abs(g.f[0]) * q.w], v = [g.f[0] * q.sp, 0, g.f[1] * q.sp]; out.push({ k: "log", i, r: 0.42, a: [g.x - r[0], 0.42, g.z - r[1]], b: [g.x + r[0], 0.42, g.z + r[1]], va: v, vb: v }); }); C.kick = 0.75;
  const at = (x, z) => { const i = C.idx(x, z); return i >= 0 && !C.gone(i, C.t) ? i : -1; };
  C.fl = (x, z, y, m) => { if (y < 0) return null; let i = at(x, z); if (i < 0 && m > 0) for (const [a, b] of [[0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]]) { i = at(x + a, z + b); if (i >= 0) break; } return i < 0 ? null : { h: 0, q: FLAT, tile: i }; };
  // いっしょに落ちた人は、同じ時刻（床が落ちた時刻）にして同じ順位にする
  C.outAt = t => { for (const c of C.cyc) if (t >= c.t2 && t < c.t3 + 1.2) return +c.t2.toFixed(2); return t; };
  const near = (c, x, z) => c.right.map(i => C.at(i)).sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z))[0];
  C.spot = (p, t) => { const c = C.cycAt(t); if (t > c.t1 && t < c.t3 + 0.3) return null; const [x, z] = [...Array(N).keys()].filter(i => t < C.dead[i]).map(C.at).sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[p.slot % 4]; return { p: [x, 0, z], a: 0 }; };
  C.save = (p, t) => { const [x, z] = near(C.cycAt(t), p.x, p.z); return [x, 0, z]; };
  C.outY = -7; C.gate = { bx: hx - 0.5, bz: hz - 0.5 }; C.hx = hx; C.hz = hz; C.toyD = 20; C.skyDrop = 14; C.view = { R: C.R * 2.2, y: 9, look: -2 };
  C.starts = Array.from({ length: n }, (_, i) => { const w = Math.ceil(n / 2), z = i < w ? -1 : 1, m = i < w ? w : n - w, k = i < w ? i : i - w; return { p: [(k - (m - 1) / 2) * S, 0, z * S * 0.8], a: 0 }; });
  // コイン: 絵がかくれている間だけ、正解からいちばん遠いパネルに出る
  [1, 1, 2, 5, 2, 5, 5, 10, 5].forEach((v, k) => { const c = C.cyc[k]; if (!c) return; const far = [...Array(N).keys()].filter(i => c.t2 <= C.dead[i]).map(i => { const [x, z] = C.at(i), g = near(c, x, z); return [Math.hypot(g[0] - x, g[1] - z), x, z]; }).sort((a, b) => b[0] - a[0]); for (let j = 0; j < (v >= 5 ? 1 : v); j++) C.coins.push({ p: [far[j][1], v >= 5 ? 1.0 : 0.75, far[j][2]], v: v >= 5 ? v : 1, t0: c.t1 + 0.15, t1: c.t2 }); });
  return finish(C);
}

// ========== 雪玉すべり台 ==========
// 止まれない下り坂。まん中の線（1m ごと）と横のずれ u で考える。後ろから大きな雪玉、前には遅い雪玉
// 途中に、割れ目（跳ぶ）・二手に分かれる道・加速板・氷・横に動く雪だるま
export const SNOW = { HW: 5.6, RAMP: 5, RH: 1.3, GAP: 4, RIDGE: 17, RW: 1.15, TOP: 1.15, CRACK: 3.6, WIDE: 8.4, HOLE: 2.3 };
function snow(seed) {
  const C = base("snow", "雪玉すべり台", "race", seed, 120), rnd = rng(seed), W = SNOW, HW = W.HW, X = [], Y = [], Z = [], A = [], K = [], RAD = Math.PI / 180;
  // 道の形: [長さ, 曲がる角度]
  const seg = [[13, 0], [22, 0], [42, 55], [18, 0], [46, -95], [20, 0], [44, 85], [24, 0], [40, -80], [50, 0], [42, 75], [30, 0], [44, -90], [36, 0], [42, 90], [50, 0], [44, -80], [32, 0], [42, 80], [30, 0], [36, -40], [22, 0]], S0 = 13, Z0 = -330; let x = 0, y = 0, z = Z0, a = 0, i = 0; C.bend = [];
  seg.forEach(([len, deg], j) => { if (deg) C.bend.push({ s0: i, s1: i + len, side: deg > 0 ? 1 : -1, open: j > 2 }); for (let k = 0; k < len; k++, i++) { const kk = deg * RAD / len * (deg ? 1 : 0), e = deg ? Math.min(1, (k + 0.5) / 6, (len - k - 0.5) / 6) * len / (len - 6) : 0; X.push(x); Y.push(y); Z.push(z); A.push(a); K.push(kk * e); a += kk * e; const am = a - kk * e / 2; x += Math.sin(am); z += Math.cos(am); y -= i < S0 ? 0 : 0.125 * Math.min(1, (i - S0) / 10) * (1 + 0.35 * Math.sin(i * 0.071)); } }); const S1 = i;
  const E = { x, y, z, a, len: 24, dy: 0, w: 14, th: 1.2, kind: "flat" }; for (let k = 0; k <= 24; k++) { X.push(x); Y.push(y); Z.push(z); A.push(a); K.push(0); x += Math.sin(a); z += Math.cos(a); } const L = X.length - 1;
  C.pieces.push({ x: 0, y: 0, z: Z0, a: 0, len: S0, dy: 0, w: 12, th: 1.2, kind: "flat" }, E); C.start = { q: C.pieces[0], v: 6.2 }; C.startLine = 9.5; C.goal = { q: E, v: 5 }; C.goalS = S1 + 5; C.S0 = S0; C.S1 = S1;
  const lerp = (T, s) => { s = clamp(s, 0, L); const i = Math.min(L - 1, Math.floor(s)); return T[i] + (T[i + 1] - T[i]) * (s - i); }; C.yAt = s => lerp(Y, s); C.aAt = s => lerp(A, s); C.kAt = s => K[clamp(Math.floor(s), 0, L)];
  const A_ = A; C.at = (s, u = 0, h = 0) => { const r = rgt(lerp(A, s)); return [lerp(X, s) + r[0] * u, lerp(Y, s) + h, lerp(Z, s) + r[1] * u]; };
  // いちばん近い道の上の点。z は進むほど必ず大きくなるので、二分探索してから近くだけ見る
  const near = C.near = (x, z) => { let a = 0, b = L; while (a < b) { const m = (a + b) >> 1; if (Z[m] < z) a = m + 1; else b = m; } let best = 1e9, k = 0; for (let j = Math.max(0, a - 11); j <= Math.min(L, a + 11); j++) { const d = (X[j] - x) ** 2 + (Z[j] - z) ** 2; if (d < best) { best = d; k = j; } } const dx = x - X[k], dz = z - Z[k], q = lerp(A, k), f = fwd(q), s = clamp(k + dx * f[0] + dz * f[1], 0, L), r = rgt(lerp(A, s)); return { s, u: (x - lerp(X, s)) * r[0] + (z - lerp(Z, s)) * r[1] }; };
  C.prog = (x, y, z) => { const g = near(x, z); return { s: g.s, y: lerp(Y, g.s) }; };
  for (let s = 0; s <= L; s += 2) C.path.push(C.at(s)); if (L % 2) C.path.push(C.at(L)); C.cum = C.path.map((_, i) => Math.min(L, i * 2)); C.total = L;
  // 二手に分かれる道: 道が広がって、まん中に大きな穴があく。左右どちらかをえらぶ
  C.forks = [{ s0: 272, s1: 314 }, { s0: 520, s1: 562 }]; const swell = (s, a) => { for (const q of C.forks) if (s > q.s0 && s < q.s1) return sm(Math.min(s - q.s0, q.s1 - s) / a); return 0; };
  C.hw = s => HW + (W.WIDE - HW) * swell(s, 8); C.hole = s => { const k = swell(s, 16) - 0.35; return k > 0 ? W.HOLE * Math.min(1, k / 0.6) : 0; };
  // 割れ目: 道が切れている。跳びこえる。氷: 横にききにくい。加速板
  C.cracks = [150, 372, 458, 632, 692]; C.gap = s => C.cracks.some(c => s > c && s < c + W.CRACK); C.ice = [[338, 362], [598, 620]]; C.boosts = [{ s: 284, u: 5.4 }, { s: 306, u: 5.4 }, { s: 532, u: -5.4 }, { s: 554, u: -5.4 }, { s: 652, u: 0 }];
  // ジャンプ台 → 細い道
  C.ramps = [{ s: 96, u: 3 }, { s: 226, u: 3 }, { s: 404, u: -3 }, { s: 486, u: 3 }]; const zone = s => C.ramps.some(q => s > q.s - 13 && s < q.s + 30);
  // 柵: 急カーブの外側だけ、柵がない
  C.fence = (s, k) => !C.bend.some(b => b.open && b.side === k && s > b.s0 + 7 && s < b.s1 - 5);
  C.fl = (x, z, y, m) => {
    let b = boxFloor(C, x, z, y, m); const g = near(x, z); if (g.s < S0 - 0.3 || g.s > S1 + 0.3 || Math.abs(g.u) > C.hw(g.s) + m || C.gap(g.s) || Math.abs(g.u) < C.hole(g.s) - m) return b; const h0 = lerp(Y, g.s); let h = h0, dy = lerp(Y, g.s + 0.5) - lerp(Y, g.s - 0.5);
    for (const q of C.ramps) { const v = g.s - q.s, w = Math.abs(g.u - q.u); if (v >= 0 && v <= W.RAMP && w < 1.5 + m) { h = h0 + W.RH * v / W.RAMP; dy += W.RH / W.RAMP; } else if (v >= W.RAMP + W.GAP && v <= W.RAMP + W.GAP + W.RIDGE && w < W.RW + m && h0 + W.TOP <= y) h = h0 + W.TOP; }
    if (h > y || (b && b.h >= h)) return b; const a = lerp(A, g.s); return { h, q: { dy, len: 1, f: fwd(a), r: rgt(a) } };
  };
  // じゃまもの: 木・岩・丸太。どの列にも、3.4m 以上のすき間がある（長い丸太だけは跳ぶ）
  C.obs = []; const put = (k, s, u, r, h, w) => { const p = C.at(s, u); C.obs.push({ k, s, u, r, h, w: w || 0, x: p[0], y: p[1], z: p[2], a: lerp(A, s) }); }; let n = 0, last = "";
  // 乗る大砲（gim5.js）: 広い所のふち。すべりながら さわると乗れる
  C.guns = [[66, 1, 4], [404, -1, 9]].map(([s, e, to]) => { put("gun", s, e * 4.1, 1.05, 1.9); const p = C.at(s, e * 4.1); return { x: p[0], y: p[1], z: p[2], s, to, lu: to === 9 ? 3.6 : 0, look: "snow" }; });   // 旗9 のすぐ先は、まん中に大きな穴。右よりに着く
  // 雪だるま: 道を横切って行ったり来たり
  C.men = [[322, 2.8], [444, 3.2], [582, 3.2], [672, 3.4], [720, 3.4]].map(([s, A]) => { const o = { k: "man", s, u: 0, r: 0.85, h: 2.2, w: 0, A, W: 1.05 + rnd() * 0.35, ph: rnd() * TAU, y: C.at(s)[1], a: lerp(A_, s) }; C.obs.push(o); return o; });
  C.manAt = (o, t) => C.at(o.s, o.A * Math.sin(o.W * Math.min(t, C.tEnd) + o.ph));
  const busy = s => C.cracks.some(c => s > c - 13 && s < c + 13) || C.men.some(o => Math.abs(o.s - s) < 7) || C.boosts.some(q => s > q.s - 8 && s < q.s + 12) || C.guns.some(q => Math.abs(q.s - s) < 9);
  for (let s = 42; s < S1 - 22; s += 9.5 + rnd() * 3) { if (busy(s)) continue; const fk = C.forks.find(q => s > q.s0 - 3 && s < q.s1 + 3); if (fk) { const k = rnd() < 0.5 ? -1 : 1; if (C.hole(s) > 1) put(rnd() < 0.5 ? "tree" : "rock", s, k * (4.2 + rnd() * 2.4), rnd() < 0.5 ? 0.5 : 0.8, 3); continue; } if (zone(s)) { const q = C.ramps.find(q => s > q.s - 13 && s < q.s + 30); if (s > q.s + 6 && s < q.s + 24 && rnd() < 0.7) put(rnd() < 0.5 ? "tree" : "rock", s, -Math.sign(q.u) * (0.6 + rnd() * 3.6), rnd() < 0.5 ? 0.5 : 0.85, 3); continue; }
    n++; let t = n % 7 === 4 ? "long" : ["tree", "two", "rock", "log"][Math.floor(rnd() * 4)]; if (t === last && t !== "tree") t = "tree"; last = t; const g = rnd() < 0.5 ? -1 : 1;
    if (t === "tree") put("tree", s, (rnd() - 0.5) * 7, 0.5, 3); else if (t === "two") { const u = -3.6 + rnd() * 2.6; put("tree", s, u, 0.5, 3); put("tree", s + 1.5, u + 4.6 + rnd() * 1.2, 0.5, 3); } else if (t === "rock") { put("rock", s, g * (0.4 + rnd() * 1.2), 0.95, 1.0); if (rnd() < 0.5) put("tree", s + 1, -g * 4.4, 0.5, 3); } else if (t === "log") put("log", s, g * (HW - 3), 0.36, 0.7, 6); else put("log", s, 0, 0.36, 0.7, HW * 2); }
  // 雪玉。追ってくるのは秒速13（前へたおし続ければ 13.2 なので、転ばなければ追いつかれない）
  C.balls = []; for (let k = 0; k < 19; k++) C.balls.push({ s0: k ? -14 : 0.5, t0: k ? 1.2 + k * 5.6 : 1.1, v: 13, r: 2.5, A: 2.5, w: 0.9 + rnd() * 0.5, ph: rnd() * TAU }); for (const [s0, v] of [[52, 8.6], [128, 8.9], [214, 9.2], [330, 9.2], [430, 9.4], [560, 9.6]]) C.balls.push({ s0, t0: 0, v, r: 1.7, A: 3.1, w: 1.0 + rnd() * 0.4, ph: rnd() * TAU, slow: 1 });
  C.ballAt = (b, t) => { const s = b.s0 + b.v * Math.max(0, Math.min(t, C.tEnd) - b.t0), w = b.A * Math.sin(b.w * t + b.ph), h = C.hole(clamp(s, 0, L)) / W.HOLE, u = h > 0 ? w + ((Math.floor(b.ph * 7) % 2 ? 1 : -1) * 5.4 - w) * h : w; return { s, u, on: t > b.t0 - 0.6 && s < S1 + 2 }; };
  C.mov = (t, out) => { C.balls.forEach((b, i) => { const q = C.ballAt(b, t); if (!q.on || s0(q.s)) return; const c = C.at(q.s, q.u, b.r - 0.15), a = lerp(A, q.s), f = fwd(a), r = rgt(a), vu = b.A * b.w * Math.cos(b.w * t + b.ph), v = [f[0] * b.v + r[0] * vu, 0, f[1] * b.v + r[1] * vu]; out.push({ k: "ball", i, r: b.r, a: [c[0] - 0.05, c[1], c[2]], b: [c[0] + 0.05, c[1], c[2]], va: v, vb: v, thru: 1, big: 1, fling: p => { const e = near(p.x, p.z).u >= q.u ? 1 : -1, x = r[0] * e + f[0] * 0.7, z = r[1] * e + f[1] * 0.7, l = Math.hypot(x, z); return [x / l, z / l]; } }); }); }; const s0 = s => s < 0;
  C.kick = 0.75;
  // すべる動き: 前へは勝手に進む。横はスティック、カーブでは外へふくらむ
  const go0 = (t, p) => t >= 0 && !p.fin && t < C.tEnd;
  C.drive = (p, mx, mz, fast, dt, t) => {
    const a = lerp(A, p.s), f = fwd(a), r = rgt(a), ice = p.ground && C.ice.some(q => p.s > q[0] && p.s < q[1]) ? 0.3 : 1; let vf = p.vx * f[0] + p.vz * f[1], vu = p.vx * r[0] + p.vz * r[1]; p.bst = Math.max(0, p.bst - dt); if (p.ground && go0(t, p)) { const u = near(p.x, p.z).u; for (const q of C.boosts) if (p.s > q.s && p.s < q.s + 3.4 && Math.abs(u - q.u) < 1.5) { if (p.bst < 0.6) p.ev.push({ e: "boost" }); p.bst = 1.1; } } const mf = mx * f[0] + mz * f[1], mu = mx * r[0] + mz * r[1], g = p.ground, go = t >= 0 && !p.fin && t < C.tEnd;
    const tf = p.fin || t >= C.tEnd ? 0 : go ? (12 + (mf > 0 ? 1.2 : 3) * mf + (p.bst > 0 ? 5.5 : 0)) * fast : mf * P.RUN, tu = go ? mu * 6.6 * (0.5 + 0.5 * fast) + (g ? C.kAt(p.s) * vf * vf * 0.5 : 0) : t < 0 ? mu * P.RUN : 0, af = (go ? (tf > vf ? (p.bst > 0 ? 26 : 10) : 12) : 24) * (g ? 1 : 0.25) * dt, au = (go ? 27 * ice : 40) * (g ? 1 : 0.4) * dt;
    vf += clamp(tf - vf, -af, af); vu += clamp(tu - vu, -au, au); p.vx = f[0] * vf + r[0] * vu; p.vz = f[1] * vf + r[1] * vu; if (Math.hypot(vf, vu) > 0.5) { let d = Math.atan2(p.vx, p.vz) - p.yaw; d -= Math.round(d / TAU) * TAU; p.yaw += clamp(d, -9 * dt, 9 * dt); }
  };
  C.drag = (p, dt, t) => { if (t < 0) return false; const a = lerp(A, p.s), f = fwd(a), r = rgt(a); let vf = p.vx * f[0] + p.vz * f[1], vu = p.vx * r[0] + p.vz * r[1]; if (p.ground) { const to = p.fin ? 0 : p.st === "tumble" ? 3.5 : 11.5; vf += clamp(to - vf, -22 * dt, 6 * dt); vu += clamp(-vu, -10 * dt, 10 * dt); } p.vx = f[0] * vf + r[0] * vu; p.vz = f[1] * vf + r[1] * vu; return true; };
  C.touch = (p, t) => {
    const g = near(p.x, p.z), HW = C.hw(g.s); if (g.s > S0 && g.s < S1 && Math.abs(g.u) > HW - P.R && Math.abs(g.u) < HW + 1.2 && C.fence(g.s, Math.sign(g.u))) { const y = lerp(Y, g.s), k = Math.sign(g.u); if (p.y > y - 1 && p.y < y + 3) { const r = rgt(lerp(A, g.s)), d = (HW - P.R) * k - g.u, vu = p.vx * r[0] + p.vz * r[1]; p.x += r[0] * d; p.z += r[1] * d; if (vu * k > 0) { p.vx -= r[0] * vu; p.vz -= r[1] * vu; } } }
    const crash = (nx, nz, k, side) => { const a = lerp(A, g.s), f = fwd(a), vn = p.vx * nx + p.vz * nz; if (vn >= 0) return; if (vn < -1.5) { const over = k === "log", r = rgt(a), e = side || Math.sign(nx * r[0] + nz * r[1]) || 1; p.vx = f[0] * (over ? 5 : 2.4) + (over ? 0 : r[0] * e * 3.6); p.vz = f[1] * (over ? 5 : 2.4) + (over ? 0 : r[1] * e * 3.6); p.vy = 5; p.ground = false; p.slope = null; p.st = "tumble"; p.stT = 0; p.dived = false; p.hits++; p.ev.push({ e: "hit", k, v: 8 }); } else { p.vx -= nx * vn; p.vz -= nz * vn; } };
    if (p.st !== "tumble" && p.st !== "up" && p.safe <= 0) for (const o of C.obs) { const ds = g.s - o.s; if (ds < -3 || ds > 3 || p.y > o.y + o.h) continue; let dx, dz; if (o.A) { const m = C.manAt(o, t); o.x = m[0]; o.z = m[2]; } if (o.w) { const [v, u] = [(p.x - o.x) * Math.sin(o.a) + (p.z - o.z) * Math.cos(o.a), g.u - o.u]; if (Math.abs(u) > o.w / 2 + 0.3) continue; dx = Math.sin(o.a) * v; dz = Math.cos(o.a) * v; } else { dx = p.x - o.x; dz = p.z - o.z; } const d = Math.hypot(dx, dz), R = o.r + P.R; if (d >= R || d < 1e-4) continue; p.x += dx / d * (R - d); p.z += dz / d * (R - d); crash(dx / d, dz / d, o.k); if (p.st === "tumble") break; }   // ぶつかったあとは、しばらくすり抜ける（引っかかって止まらないように）
    for (const q of C.ramps) { const v = g.s - q.s - W.RAMP - W.GAP, u = g.u - q.u; if (v < -P.R || v > W.RIDGE || Math.abs(u) > W.RW + P.R || p.y > lerp(Y, g.s) + W.TOP - P.STEP) continue; const a = lerp(A, g.s), f = fwd(a), r = rgt(a); if (v < 0.3) { p.x -= f[0] * (v + P.R); p.z -= f[1] * (v + P.R); const e = u >= 0 ? 1 : -1; if (p.st === "tumble" || p.st === "up" || p.safe > 0) { const vf = p.vx * f[0] + p.vz * f[1], vu = p.vx * r[0] + p.vz * r[1], w = vu * e < 3 ? 3 * e : vu; p.vx = f[0] * Math.min(vf, 0) + r[0] * w; p.vz = f[1] * Math.min(vf, 0) + r[1] * w; } else { crash(-f[0], -f[1], "rock", e); if (p.st === "tumble") { p.vx -= f[0] * 4.4; p.vz -= f[1] * 4.4; } } }   // 細い道の正面にぶつかったら、近い側へよける
      else { const k = Math.sign(u) || 1, d = (W.RW + P.R) * k - u; p.x += r[0] * d; p.z += r[1] * d; const vu = p.vx * r[0] + p.vz * r[1]; if (vu * k < 0) { p.vx -= r[0] * vu; p.vz -= r[1] * vu; } } }
  };
  // もどるときは、雪玉が通りすぎるのを待つ
  for (const s of [6.2, 58, 130, 166, 260, 330, 384, 468, 514, 568, 642, 704]) C.cps.push({ p: C.at(s), a: lerp(A, s), w: s < 13 ? 7 : 10.2, s }); C.startS = 6.2; C.cpAt = (p, t) => C.balls.some(b => { const q = C.ballAt(b, t), d = C.cps[p.cp].s - q.s; return q.on && d > -4 && d < (b.slow ? 6 : 13); }) ? -1 : p.cp;
  // 後ろの雪玉がぶつかりそうなとき、よける向き（1 = 右、-1 = 左、0 = だいじょうぶ）
  // カメラ: 後ろの雪玉にかくれないように、雪玉より前に出る
  C.camMax = (x, z, t) => { const g = near(x, z); let m = 99; for (const b of C.balls) { const q = C.ballAt(b, t), d = g.s - q.s; if (q.on && d > 0 && d < 16 && Math.abs(q.u - g.u) < b.r + 0.6) m = Math.min(m, Math.max(2.6, d - b.r - 0.5)); } return m; };
  C.tint = [0xcfe8fb, 0x7fb2dd, 0xe2f2fd];
  // コイン: 急カーブの外側のふちと、ジャンプ台の先の細い道
  const co = (s, u, h, big) => C.coins.push({ p: C.at(s, u, h), v: big === 2 ? 10 : big ? 5 : 1 }); C.bend.filter(b => b.open).forEach(b => co((b.s0 + b.s1) / 2, b.side * (HW - 0.75), 0.75)); C.ramps.forEach((q, j) => { const s = q.s + W.RAMP + W.GAP; if (!j) co(s + 5, q.u, W.TOP + 0.75); co(s + 14, q.u, W.TOP + 1.0, j > 1 ? j === C.ramps.length - 1 ? 2 : 1 : 0); }); C.forks.forEach((q, j) => co((q.s0 + q.s1) / 2, (j ? 1 : -1) * 3.3, 0.75)); co(662, 0, 0.75);
  C.ride = 1; C.sunk = (p, t) => { const g = near(p.x, p.z); return p.y < lerp(Y, g.s) - 4.5; }; return finish(C);
}

// ========== 嵐の甲板 ==========
// 船がかたむくと、低い方へ流される。かたむく向きは、1.3秒前に旗と矢印で分かる
function ship(seed, n = 4) {
  const hw = 8.6 + n * 0.3, hl = 14 + n * 0.45, C = arena(base("ship", "嵐の甲板", "live", seed, 90, { n, hw, hl }), hl), rnd = rng(seed), RAD = Math.PI / 180; C.tEnd = Infinity; C.tilts = []; C.cargo = [];
  // かたむきの表: w0 予告 → t0 かたむき始め → t1 いちばん急 → t2 もどり始め → t3 平ら。d = 低い方
  let last = 0; for (let k = 0, t = 1.6; t < 93; k++) {
    let d; if (k < 3) d = k % 2 ? 1 : 3; else do d = [1, 3, 1, 3, 0, 2][Math.floor(rnd() * 6)]; while (d === last && rnd() < 0.7); last = d; const deg = Math.min(33, 11 + k * 2.1) * (d % 2 ? 1 : 0.7), warn = Math.max(0.85, 1.35 - k * 0.04), up = Math.max(0.55, 1.0 - k * 0.04), hold = 2.0 + rnd() * 0.6, rest = Math.max(-0.75, 1.1 - k * 0.17), g = Math.tan(deg * RAD), a = d * Math.PI / 2;   // 0 = 船首、1 = +x、2 = 船尾、3 = -x
    const T = { k, w0: t, t0: t + warn, t1: t + warn + up, t2: t + warn + up + hold, t3: t + warn + up + hold + 0.7, dx: Math.round(Math.sin(a)), dz: Math.round(Math.cos(a)), g, a }; C.tilts.push(T); t = T.t3 + rest;
    // たる: 高い側に現れて、低い側へ転がる。間は必ずあいている
    const side = d % 2 === 1, span = side ? hl * 1.7 : hw * 1.7, m = k < 1 ? 0 : Math.min(side ? 7 : 5, 1 + Math.floor(k * 0.7)), sl = span / Math.max(1, m), off = rnd(); for (let j = 0; j < m; j++) C.cargo.push({ T, u: -span / 2 + sl * ((j + 0.2 + off * 0.6)), w: 1.5, d: T.t0 + up * 0.45 + rnd() * 0.5, L: side ? hw : hl * 0.92, A: 5.2 + g * 10 });
    // コイン: 高い側から低い側へ転がっていく
    if (k < 10) { const big = k % 3 === 2, c = big ? 1 : k % 3 === 0 && k ? 2 : 1; for (let j = 0; j < c; j++) { const u = (rnd() - 0.5) * span * 0.75, t0 = T.t0 + 0.3, t1 = T.t2 + 0.5, L = side ? hw : hl * 0.9; C.coins.push({ v: big ? k > 7 ? 10 : 5 : 1, t0, t1, T, u, L, at: t => { const e = clamp((t - t0) / (t1 - t0), 0, 1), v = -L * 0.35 + L * 1.32 * e * (0.4 + 0.6 * e), x = T.dx * v + T.dz * u, z = T.dz * v + T.dx * u; return [x, C.hAt(x, z, t) + (big ? 1.0 : 0.7), z]; } }); } }
  }
  // かたむき（x と z の方向の傾き）。終わったあとは平らにもどる
  C.tilt = t => { const e = t - C.tEnd, tt = Math.min(t, C.tEnd); let x = 0, z = 0; for (const T of C.tilts) { if (tt < T.t0 || tt > T.t3) continue; const k = tt < T.t1 ? sm((tt - T.t0) / (T.t1 - T.t0)) : tt < T.t2 ? 1 : 1 - sm((tt - T.t2) / (T.t3 - T.t2)); x = -T.dx * T.g * k; z = -T.dz * T.g * k; } const s = 0.018; x += Math.sin(t * 0.9) * s; z += Math.sin(t * 0.63 + 1) * s; const f = e > 0 ? 1 - sm(e / 1.4) : 1; return [x * f, z * f]; };
  let ct = NaN, cv = [0, 0]; const tl = t => { if (t !== ct) { ct = t; cv = C.tilt(t); } return cv; }; C.hAt = (x, z, t) => { const g = tl(t); return g[0] * x + g[1] * z; };
  C.wid = z => z > hl * 0.45 ? hw * Math.sqrt(Math.max(0, 1 - ((z - hl * 0.45) / (hl * 0.62)) ** 2)) : hw;
  // ふちの板は、波でとれていく（2.5秒前から点滅）
  C.cuts = [30, 50, 70].map(t => ({ t, w: 1.35 })); C.cut = t => { t = Math.min(t, C.tEnd); let w = 0; for (const c of C.cuts) if (t >= c.t) w += c.w; return w; };
  const inside = (x, z, m) => { const c = C.cut(C.t || 0); return z > -hl + c - m && z < hl - c + m && Math.abs(x) < C.wid(z) - c + m; };
  C.fl = (x, z, y, m) => { if (!inside(x, z, m)) return null; const g = tl(C.t), h = g[0] * x + g[1] * z; if (h > y) return null; const l = Math.hypot(g[0], g[1]), o = C.tilt(C.t - 0.01), vy = C.t < C.tEnd ? (h - o[0] * x - o[1] * z) / 0.01 : 0; return { h, q: l > 0.004 ? { dy: l, len: 1, f: [g[0] / l, g[1] / l], r: [-g[1] / l, g[0] / l], vy } : FLAT }; };   // vy = 甲板がせり上がる速さ（跳んだ人がすり抜けないように）
  C.drift = (p, t) => { if (t < 0 || t > C.tEnd) return null; const g = tl(t); return [-g[0] * 12.5, -g[1] * 12.5]; };
  for (const z of [-hl * 0.42, hl * 0.36]) C.poles.push({ x: 0, z, y: -3, r: 0.42, h: 12 });
  C.barAt = (b, t) => { const e = t - b.d; if (t < b.T.w0 || t > C.tEnd) return null; const v = -b.L + 0.7 + (e > 0 ? 0.5 * b.A * e * e : 0), sp = e > 0 ? b.A * e : 0, over = v - (b.T.dx ? hw : b.T.dz > 0 ? hl : hl) - 0.3; if (over > 14) return null; const x = b.T.dx * v + b.T.dz * b.u, z = b.T.dz * v + b.T.dx * b.u, off = !inside(x, z, 0.2) && v > 0; return { x, z, y: C.hAt(x, z, t) + 0.5 - (off ? Math.max(0, over) * 0.9 : 0), v, sp, off, s: Math.min(1, (t - b.T.w0) * 3) }; };
  // 砲弾: 落ちる所の影が大きくなって、1.6秒後に落ちてくる。C.shots = { x, z, t: 落ちる時刻 }
  C.shots = []; for (let t = 11; t < 89; t += Math.max(0.8, 2.6 - t * 0.022) * (0.8 + rnd() * 0.4)) { const c = t < 30 ? 0 : t < 50 ? 1.35 : t < 70 ? 2.7 : 4.05, z = (rnd() * 2 - 1) * (hl - c - 1.5); C.shots.push({ t, z, x: (rnd() * 2 - 1) * Math.max(1, C.wid(z) - c - 1.2) }); }
  C.shotAt = (q, t) => { const e = q.t - t; return e > 1.6 || e < -0.5 || t > C.tEnd ? null : { y: C.hAt(q.x, q.z, t) + 0.9 + Math.max(0, e) * 24, e, k: clamp(1 - e / 1.6, 0, 1) }; };
  C.mov = (t, out) => { if (C.t > C.tEnd) return; C.shots.forEach((q, i) => { const e = q.t - t; if (e > 0.12 || e < -0.1) return; const y = C.hAt(q.x, q.z, t) + 0.8, v = [0, 0, 0]; out.push({ k: "shot", i, r: 1.25, a: [q.x - 0.02, y, q.z], b: [q.x + 0.02, y, q.z], va: v, vb: v, big: 1, fling: p => { const x = p.x - q.x, z = p.z - q.z, l = Math.hypot(x, z) || 1; return [x / l, z / l]; } }); }); C.cargo.forEach((b, i) => { const q = C.barAt(b, t); if (!q || q.off || q.s < 1) return; const g = tl(t), ax = Math.abs(b.T.dz), az = Math.abs(b.T.dx), h = b.w / 2 - 0.45, v = [b.T.dx * q.sp, 0, b.T.dz * q.sp]; out.push({ k: "barrel", i, r: 0.5, a: [q.x - ax * h, q.y - (g[0] * ax + g[1] * az) * h, q.z - az * h], b: [q.x + ax * h, q.y + (g[0] * ax + g[1] * az) * h, q.z + az * h], va: v, vb: v }); }); }; C.kick = 0.72;
  C.pre = (p, inp, t) => { for (const L of [C.ban, C.area]) for (const b of L) b.y = C.hAt(b.x, b.z, t); return false; };   // 置いたものは、床といっしょに動く
  // 次のかたむき（予告中と、かたむいている間）
  C.next = t => { for (const T of C.tilts) if (t >= T.w0 && t < T.t2) return { T, k: t < T.t0 ? (T.t0 - t) / (T.t0 - T.w0) : 0, on: t >= T.t0 }; return null; };
  C.outY = -8; C.gate = { bx: hw - 0.8, bz: hl - 1.5 }; C.view = { R: hl * 1.9, y: 9, look: -2 }; C.toyD = 26; C.sea = -5.5; C.starts = Array.from({ length: n }, (_, i) => { const m = Math.ceil(n / 2), row = i < m ? -1 : 1, c = i < m ? m : n - m, k = i % m; return { p: [(k - (c - 1) / 2) * 2.4, 0, row * 1.6], a: 0 }; });
  C.spot = (p, t) => { const x = (p.slot % 4 - 1.5) * 1.6, z = p.slot % 2 ? 1.2 : -1.2; return { p: [x, C.hAt(x, z, t), z], a: 0 }; }; C.save = (p, t) => C.spot(p, t).p; for (const c of C.coins) c.p = c.at(c.t0); return finish(C);
}

export const BUILD = { rope, panels, snow, ship };

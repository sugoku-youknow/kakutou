// 3〜10 番目のステージの「動き」（画面なしで動く）。見た目は scene3.js
// 決まり（sim.js が使う差しこみ口）:
//   C.mode = race（ゴールの早い順）/ live（最後まで残る）/ score（点取り）。C.arena = カメラが自由に回る広場型
//   C.fl(x,z,y,m) = 足もとの床 {h,q,k}（q.dy/q.len = かたむき、q.f = 登る向き）。なければ C.pieces の箱
//   C.mov(t,out) = 動くしかけ（カプセル）。C.pre / C.touch / C.post = 1コマの はじめ / 壁のあと / おわり
//   C.drive・C.drag = すべり台の動き。C.drift = 床のかたむきで流される速さ。C.blocks = 見えない所も含む壁、C.poles = 柱
//   C.spot(p,t) = 落ちたあとにもどる場所（まだなら null）。C.save(p,t) = 復活バルーンの行き先。C.outAt(t) = 落ちた時刻のまとめ方
// しかけはぜんぶ「時計 t と seed」だけで決める（足しこみをしない）。人が変えるもの（開いた扉・割れた風船）は play.js のできごとで伝える
import { P, rng, fwd, rgt, finish, progress, posOf, local, boxFloor } from "./sim.js";
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, FLAT = { dy: 0, len: 1, f: [0, 1], r: [1, 0] };
const base = (kind, name, mode, seed, limit, o = {}) => Object.assign({ kind, name, mode, seed, limit, pieces: [], hammers: [], spins: [], coins: [], cps: [], path: [], marks: [], blocks: [], poles: [], pos: posOf }, o);
const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// ---------- 道をつなげて作る ----------
function track(C) {
  const c = { x: 0, y: 0, z: 0, a: 0 }, T = { c,
    go(len, dy = 0) { const f = fwd(c.a); c.x += f[0] * len; c.z += f[1] * len; c.y += dy; },
    road(len, dy, w, o = {}) { const q = Object.assign({ x: c.x, y: c.y, z: c.z, a: c.a, len, dy, w, th: 1.2, kind: dy ? "slope" : "flat" }, o); C.pieces.push(q); C.path.push([c.x, c.y, c.z]); T.go(len, dy); return q; },
    cp(q, v, u = 0) { C.cps.push({ p: posOf(q, v, u), a: q.a, w: Math.min(q.w - 2, 7) }); },
    coin(q, v, u, big, h) { C.coins.push({ p: posOf(q, v, u, h ?? (big ? 1.0 : 0.7)), v: big ? 5 : 1 }); },
    spin(q, v, o) { C.spins.push({ p: posOf(q, v, o.u || 0), w: o.w, ph: o.ph, arms: o.arms, R: o.R, pole: 0.45, h: 2 }); },
    end(Z, v) { C.path.push([c.x, c.y, c.z]); C.goal = { q: Z, v }; line(C); C.goalS = C.total - (Z.len - v); C.cps.forEach(k => k.s = progress(C, ...k.p).s); C.startS = C.cps[0].s; return finish(C); } };
  return T;
}
function line(C) { C.cum = [0]; for (let i = 1; i < C.path.length; i++) { const a = C.path[i - 1], b = C.path[i]; C.cum.push(C.cum[i - 1] + Math.hypot(b[0] - a[0], b[2] - a[2])); } C.total = C.cum[C.cum.length - 1]; }
// 広場型のステージの共通: まん中が原点、道のりは使わない
function arena(C, R) { C.arena = true; C.R = R; C.path = [[0, 0, -R], [0, 0, R]]; line(C); C.goalS = 1e9; C.goal = C.start = null; C.startS = 0; return C; }
const ring = (n, r) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU + Math.PI, x = Math.sin(a) * r, z = Math.cos(a) * r; return { p: [x, 0, z], a: Math.atan2(-x, -z) }; });
const box = (q, v, u, len, w, h) => { const p = posOf(q, v, u, h); return { x: p[0], y: p[1], z: p[2], a: q.a, len, dy: 0, w, th: h + 0.4, kind: "wall", f: fwd(q.a), r: rgt(q.a) }; };

// ========== はずれ扉 ==========
// 1列に5枚。通れるのは2枚、1枚はコイン部屋（行き止まり）、2枚はかべ。通れる扉は、ときどき一瞬だけすき間が光る
export const DOOR = { W: 2.2, POST: 0.4, H: 3.9, T: 0.4, N: 5, ROOM: 3.2 };
function doors(seed) {
  const C = base("doors", "はずれ扉", "race", seed, 90), rnd = rng(seed), T = track(C), D = DOOR, W = D.N * D.W + (D.N + 1) * D.POST;
  const st = T.road(13, 0, 13); C.startLine = 9.5; C.start = { q: st, v: 6.2 }; T.cp(st, 6.2); C.doors = [];
  const ROW = [[0], [1.5], [0, "low"], [1.5], [0, "both"], [1.5], [0, "low"], [0, "both"]], COIN = [2, 2, 5, 2, 2, 5, 2, 2];
  ROW.forEach(([up, bar], row) => {
    if (up) T.road(7, up, W); const len = bar ? 17.5 : 13.5, q = T.road(len, 0, W); T.cp(q, 1.4); const v = len - D.ROOM - D.T - 1.1, y = q.y;
    if (bar) T.spin(q, v - 6.4, { R: 4.4, w: (row % 2 ? -1 : 1) * (1.25 + row * 0.05), ph: rnd() * TAU, arms: bar === "low" ? [{ a: 0, h: 0.5 }, { a: Math.PI, h: 0.5 }] : [{ a: 0, h: 0.5 }, { a: Math.PI, h: 1.34, high: 1 }] });
    const type = shuffle([1, 1, 2, 0, 0], rnd), per = 3.1 + rnd() * 0.5, ph = rnd() * per; let k = 0;
    for (let i = 0; i < D.N; i++) { const u = (i - 2) * (D.W + D.POST), p = posOf(q, v, u); C.doors.push({ x: p[0], y, z: p[2], a: q.a, f: fwd(q.a), r: rgt(q.a), len: D.T, w: D.W, h: D.H, type: type[i], row, i, T: per, ph: type[i] === 1 ? ph + per / 2 * k++ : 0, q, v, u });
      if (type[i] === 2) { for (const s of [-1, 1]) C.blocks.push({ ...box(q, v + D.T, u + s * (D.W + 0.2) / 2, D.ROOM, 0.2, D.H * 0.62), room: 1 }); C.blocks.push({ ...box(q, v + D.T + D.ROOM - 0.2, u, 0.4, D.W + 0.4, D.H * 0.62), room: 1 }); if (COIN[row] > 2) T.coin(q, v + 2.3, u, true); else for (const s of [-1, 1]) T.coin(q, v + 2.4, u + s * 0.5); } }
    for (let i = 0; i <= D.N; i++) C.blocks.push({ ...box(q, v, (i - 2.5) * (D.W + D.POST), D.T, D.POST, D.H + 0.5), post: 1 });
    for (const s of [-1, 1]) C.blocks.push({ ...box(q, v, s * (W / 2 + 1.5), D.T, 3, D.H + 0.5), wing: 1 });   // はみ出して回りこめないように
    if (bar) T.coin(q, v - 6.4, (row % 2 ? 1 : -1) * 1.4);
  });
  C.open = new Float64Array(C.doors.length).fill(Infinity);   // 開いた時刻（みんな同じ。後ろの人は開いた扉を通れる）
  C.glint = (d, t) => d.type !== 1 ? 0 : (((t + d.ph) % d.T) + d.T) % d.T < 0.42 ? 1 : 0;
  C.touch = (p, t) => {
    let hit = -1; for (let i = 0; i < C.doors.length; i++) {
      const d = C.doors[i]; if (C.open[i] <= t || Math.abs(d.z - p.z) + Math.abs(d.x - p.x) > 6) continue; const [v, u] = local(d, p.x, p.z); if (Math.abs(u) > d.w / 2 || v < -P.R - 0.04 || v > d.len + P.R || p.y > d.y + d.h || p.y < d.y - 1) continue;
      if (d.type) { hit = i; if (p.door !== i) { if (p.door < 0) { p.vx *= 0.62; p.vz *= 0.62; } p.ev.push({ e: "door", i, t, k: d.type }); } continue; }
      const vn = p.vx * d.f[0] + p.vz * d.f[1], front = v < d.len / 2, k = (front ? -P.R : d.len + P.R) - v; p.x += d.f[0] * k; p.z += d.f[1] * k; if (front ? vn <= 0 : vn >= 0) continue; p.vx -= d.f[0] * vn; p.vz -= d.f[1] * vn;
      if (front && vn > 0.5 && p.safe <= 0 && p.st !== "tumble") { p.vx = -d.f[0] * 4.6; p.vz = -d.f[1] * 4.6; p.vy = 4.2; p.ground = false; p.slope = null; p.st = "tumble"; p.stT = 0; p.dived = false; p.yaw = Math.atan2(d.f[0], d.f[1]); p.hits++; p.ev.push({ e: "hit", k: "door", i, v: 6 }); }
    }
    p.door = hit;
  };
  const Z = T.road(16, 0, 14); return T.end(Z, 4.5);
}

// ========== ぐるぐる縄跳び ==========
// 丸い台。低い棒（跳ぶ）と高い棒（ダイブ）が反対向きに回り、だんだん速くなる。外側の輪は、とちゅうで落ちていく
const RAMP = t => t < 1.5 ? t * t / 3 : t - 0.75;   // はじめの1.5秒でなめらかに動き出す（min(1, t/1.5) を足し合わせた形）
export function turner(dir, ph, w0, acc, t0 = 0) { const u = t => Math.max(0, t - t0); return { ang: t => ph + dir * (w0 * RAMP(u(t)) + acc * u(t) * u(t) / 2), wt: t => t <= t0 ? 0 : dir * (w0 * Math.min(1, u(t) / 1.5) + acc * u(t)) }; }
function rope(seed, n = 4) {
  const R = 7.6 + n * 0.28, C = arena(base("rope", "ぐるぐる縄跳び", "live", seed, 75, { n }), R), rnd = rng(seed), dir = rnd() < 0.5 ? 1 : -1;
  C.rings = [{ r0: R - 1.5, r1: R, t: 30 }, { r0: R - 3, r1: R - 1.5, t: 52 }];   // 落ちる輪（t の 2.5 秒前から点滅）
  const rad = t => t >= 52 ? R - 3 : t >= 30 ? R - 1.5 : R; C.rad = t => rad(Math.min(t, C.tEnd));
  C.fl = (x, z, y, m) => y >= 0 && Math.hypot(x, z) <= C.rad(C.t) + m ? { h: 0, q: FLAT } : null;
  C.poles.push({ x: 0, z: 0, y: 0, r: 1.5, h: 2.6 }); C.outY = -9; C.gate = { r: R - 1.6 }; C.starts = ring(n, R * 0.62); C.view = { R: R * 2.1, y: 7, look: -2.5 }; C.toyD = 20; C.skyDrop = 14; C.kick = 0.92;
  const q = TAU / n / 4; C.spins.push({ p: [0, 0, 0], ...turner(dir, q, 1.1, 0.021), arms: [{ a: 0, h: 0.5 }, { a: Math.PI, h: 0.5 }], R: R - 0.2, pole: 0.1, h: 0.1, lift: t => 3 * (1 - sm((t + 2.6) / 2)) });
  C.spins.push({ p: [0, 0, 0], ...turner(-dir, -q, 0.62, 0.0135, 14), arms: [{ a: 0, h: 1.34, high: 1 }], R: R - 0.2, pole: 0.1, h: 0.1, lift: t => 3.4 * (1 - sm((t - 12) / 2)) });
  // コイン: 外側のふちに、順番に出る
  [[3, 11, 5, 0], [14, 22, 4, 1], [24, 29.5, 4, 1], [34, 42, 2, 0], [54, 64, 0, 0]].forEach(([t0, t1, k, big], j) => { const a0 = rnd() * TAU; for (let i = 0; i < k + big; i++) { const a = a0 + i / (k + big) * TAU, r = (t0 >= 52 ? R - 3 : t0 >= 30 ? R - 1.5 : R) - 0.75, b = i >= k; C.coins.push({ p: [Math.sin(a) * r, b ? 1.0 : 0.75, Math.cos(a) * r], v: b ? 5 : 1, t0, t1 }); } });
  C.spot = (p, t) => { let b = null, bs = -1; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + p.slot * 0.4, r = 3.4 + p.slot % 2 * 0.7; const s = Math.min(...C.spins.flatMap(s => s.arms.map(m => { let d = (a - (s.ang ? s.ang(t + 0.6) : 0) - m.a) % TAU; d = Math.abs(d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d); return d; }))); if (s > bs) { bs = s; b = { p: [Math.sin(a) * r, 0, Math.cos(a) * r], a: a + Math.PI / 2 }; } } return b; };
  C.save = (p, t) => C.spot(p, t).p; return finish(C);
}

// ========== 絵合わせパネル ==========
// 床の絵を覚える → かくれる → 出された絵のパネルに立っていない人は落ちる、のくり返し
export const PANEL = { S: 2.7, PICS: 8, H: 0.7 };
function panels(seed, n = 4) {
  const nx = n > 5 ? 6 : 5, nz = n > 3 ? 5 : 4, S = PANEL.S, hx = nx * S / 2, hz = nz * S / 2, C = arena(base("panels", "絵合わせパネル", "live", seed, 75, { n, nx, nz }), Math.hypot(hx, hz)), rnd = rng(seed), N = nx * nz; C.cyc = [];
  for (let k = 0, t = 0.6; t < 82; k++) {
    const show = Math.max(2.2, 3 - k * 0.1), think = Math.max(2.05, 4.4 - k * 0.29), kinds = Math.min(PANEL.PICS, 3 + Math.floor(k * 0.8)), right = Math.max(k < 6 ? 2 : 1, Math.round(N * (0.34 - k * 0.045))), use = shuffle([...Array(PANEL.PICS).keys()], rnd).slice(0, kinds), target = use[0], pics = new Int8Array(N), ord = shuffle([...Array(N).keys()], rnd);
    ord.forEach((i, j) => pics[i] = j < right ? target : use[1 + j % (kinds - 1)]); const c = { t0: t, t1: t + show, t2: t + show + think, t3: t + show + think + 1.7, pics, target, right: ord.slice(0, right) }; C.cyc.push(c); t = c.t3 + 0.5;
  }
  C.at = i => [(i % nx - (nx - 1) / 2) * S, (Math.floor(i / nx) - (nz - 1) / 2) * S]; C.idx = (x, z) => { const i = Math.floor(x / S + nx / 2), j = Math.floor(z / S + nz / 2); return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i; };
  C.cycAt = t => { t = Math.min(t, C.tEnd); let k = 0; while (k < C.cyc.length - 1 && C.cyc[k + 1].t0 <= t) k++; return C.cyc[k]; };
  C.gone = (i, t) => { const c = C.cycAt(t); t = Math.min(t, C.tEnd); return t >= c.t2 && t < c.t3 && c.pics[i] !== c.target; };
  const at = (x, z) => { const i = C.idx(x, z); return i >= 0 && !C.gone(i, C.t) ? i : -1; };
  C.fl = (x, z, y, m) => { if (y < 0) return null; let i = at(x, z); if (i < 0 && m > 0) for (const [a, b] of [[0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]]) { i = at(x + a, z + b); if (i >= 0) break; } return i < 0 ? null : { h: 0, q: FLAT, tile: i }; };
  // いっしょに落ちた人は、同じ時刻（床が落ちた時刻）にして同じ順位にする
  C.outAt = t => { for (const c of C.cyc) if (t >= c.t2 && t < c.t3 + 1.2) return +c.t2.toFixed(2); return t; };
  const near = (c, x, z) => c.right.map(i => C.at(i)).sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z))[0];
  C.spot = (p, t) => { const c = C.cycAt(t); if (t > c.t1 && t < c.t3 + 0.3) return null; const i = Math.floor(N / 2) - 2 + p.slot % 4, [x, z] = C.at(clamp(i, 0, N - 1)); return { p: [x, 0, z], a: 0 }; };
  C.save = (p, t) => { const [x, z] = near(C.cycAt(t), p.x, p.z); return [x, 0, z]; };
  C.outY = -7; C.gate = { bx: hx - 0.5, bz: hz - 0.5 }; C.hx = hx; C.hz = hz; C.toyD = 20; C.skyDrop = 14; C.view = { R: C.R * 2.2, y: 9, look: -2 };
  C.starts = Array.from({ length: n }, (_, i) => { const w = Math.ceil(n / 2), z = i < w ? -1 : 1, m = i < w ? w : n - w, k = i < w ? i : i - w; return { p: [(k - (m - 1) / 2) * S, 0, z * S * 0.8], a: 0 }; });
  // コイン: 絵がかくれている間だけ、正解からいちばん遠いパネルに出る
  [1, 1, 2, 5, 2, 5, 2, 5, 2].forEach((v, k) => { const c = C.cyc[k]; if (!c) return; const far = [...Array(N).keys()].map(i => { const [x, z] = C.at(i), g = near(c, x, z); return [Math.hypot(g[0] - x, g[1] - z), x, z]; }).sort((a, b) => b[0] - a[0]); for (let j = 0; j < (v === 5 ? 1 : v); j++) C.coins.push({ p: [far[j][1], v === 5 ? 1.0 : 0.75, far[j][2]], v: v === 5 ? 5 : 1, t0: c.t1 + 0.15, t1: c.t2 }); });
  return finish(C);
}

// ========== 雪玉すべり台 ==========
// 止まれない下り坂。まん中の線（1m ごと）と横のずれ u で考える。後ろから大きな雪玉、前には遅い雪玉
export const SNOW = { HW: 5.6, RAMP: 5, RH: 1.3, GAP: 4, RIDGE: 17, RW: 1.15, TOP: 1.15 };
function snow(seed) {
  const C = base("snow", "雪玉すべり台", "race", seed, 60), rnd = rng(seed), W = SNOW, HW = W.HW, X = [], Y = [], Z = [], A = [], K = [], RAD = Math.PI / 180;
  // 道の形: [長さ, 曲がる角度]
  const seg = [[13, 0], [22, 0], [42, 55], [18, 0], [46, -95], [20, 0], [44, 85], [24, 0], [40, -80], [22, 0], [42, 75], [32, -40], [20, 0]], S0 = 13, Z0 = -150; let x = 0, y = 0, z = Z0, a = 0, i = 0; C.bend = [];
  seg.forEach(([len, deg], j) => { if (deg) C.bend.push({ s0: i, s1: i + len, side: deg > 0 ? 1 : -1, open: j > 2 }); for (let k = 0; k < len; k++, i++) { const kk = deg * RAD / len * (deg ? 1 : 0), e = deg ? Math.min(1, (k + 0.5) / 6, (len - k - 0.5) / 6) * len / (len - 6) : 0; X.push(x); Y.push(y); Z.push(z); A.push(a); K.push(kk * e); a += kk * e; const am = a - kk * e / 2; x += Math.sin(am); z += Math.cos(am); y -= i < S0 ? 0 : 0.125 * Math.min(1, (i - S0) / 10) * (1 + 0.35 * Math.sin(i * 0.071)); } }); const S1 = i;
  const E = { x, y, z, a, len: 24, dy: 0, w: 14, th: 1.2, kind: "flat" }; for (let k = 0; k <= 24; k++) { X.push(x); Y.push(y); Z.push(z); A.push(a); K.push(0); x += Math.sin(a); z += Math.cos(a); } const L = X.length - 1;
  C.pieces.push({ x: 0, y: 0, z: Z0, a: 0, len: S0, dy: 0, w: 12, th: 1.2, kind: "flat" }, E); C.start = { q: C.pieces[0], v: 6.2 }; C.startLine = 9.5; C.goal = { q: E, v: 5 }; C.goalS = S1 + 5; C.S0 = S0; C.S1 = S1;
  const lerp = (T, s) => { s = clamp(s, 0, L); const i = Math.min(L - 1, Math.floor(s)); return T[i] + (T[i + 1] - T[i]) * (s - i); }; C.yAt = s => lerp(Y, s); C.aAt = s => lerp(A, s); C.kAt = s => K[clamp(Math.floor(s), 0, L)];
  C.at = (s, u = 0, h = 0) => { const r = rgt(lerp(A, s)); return [lerp(X, s) + r[0] * u, lerp(Y, s) + h, lerp(Z, s) + r[1] * u]; };
  // いちばん近い道の上の点。z は進むほど必ず大きくなるので、二分探索してから近くだけ見る
  const near = C.near = (x, z) => { let a = 0, b = L; while (a < b) { const m = (a + b) >> 1; if (Z[m] < z) a = m + 1; else b = m; } let best = 1e9, k = 0; for (let j = Math.max(0, a - 11); j <= Math.min(L, a + 11); j++) { const d = (X[j] - x) ** 2 + (Z[j] - z) ** 2; if (d < best) { best = d; k = j; } } const dx = x - X[k], dz = z - Z[k], q = lerp(A, k), f = fwd(q), s = clamp(k + dx * f[0] + dz * f[1], 0, L), r = rgt(lerp(A, s)); return { s, u: (x - lerp(X, s)) * r[0] + (z - lerp(Z, s)) * r[1] }; };
  C.prog = (x, y, z) => { const g = near(x, z); return { s: g.s, y: lerp(Y, g.s) }; };
  for (let s = 0; s <= L; s += 2) C.path.push(C.at(s)); if (L % 2) C.path.push(C.at(L)); C.cum = C.path.map((_, i) => Math.min(L, i * 2)); C.total = L;
  // ジャンプ台 → 細い道
  C.ramps = [{ s: 96, u: 3 }, { s: 226, u: 3 }, { s: 310, u: -3 }]; const zone = s => C.ramps.some(q => s > q.s - 13 && s < q.s + 30);
  // 柵: 急カーブの外側だけ、柵がない
  C.fence = (s, k) => !C.bend.some(b => b.open && b.side === k && s > b.s0 + 7 && s < b.s1 - 5);
  C.fl = (x, z, y, m) => {
    let b = boxFloor(C, x, z, y, m); const g = near(x, z); if (g.s < S0 - 0.3 || g.s > S1 + 0.3 || Math.abs(g.u) > HW + m) return b; const h0 = lerp(Y, g.s); let h = h0, dy = lerp(Y, g.s + 0.5) - lerp(Y, g.s - 0.5);
    for (const q of C.ramps) { const v = g.s - q.s, w = Math.abs(g.u - q.u); if (v >= 0 && v <= W.RAMP && w < 1.5 + m) { h = h0 + W.RH * v / W.RAMP; dy += W.RH / W.RAMP; } else if (v >= W.RAMP + W.GAP && v <= W.RAMP + W.GAP + W.RIDGE && w < W.RW + m && h0 + W.TOP <= y) h = h0 + W.TOP; }
    if (h > y || (b && b.h >= h)) return b; const a = lerp(A, g.s); return { h, q: { dy, len: 1, f: fwd(a), r: rgt(a) } };
  };
  // じゃまもの: 木・岩・丸太。どの列にも、3.4m 以上のすき間がある（長い丸太だけは跳ぶ）
  C.obs = []; const put = (k, s, u, r, h, w) => { const p = C.at(s, u); C.obs.push({ k, s, u, r, h, w: w || 0, x: p[0], y: p[1], z: p[2], a: lerp(A, s) }); }; let n = 0, last = "";
  for (let s = 42; s < S1 - 22; s += 9.5 + rnd() * 3) { if (zone(s)) { const q = C.ramps.find(q => s > q.s - 13 && s < q.s + 30); if (s > q.s + 6 && s < q.s + 24 && rnd() < 0.7) put(rnd() < 0.5 ? "tree" : "rock", s, -Math.sign(q.u) * (0.6 + rnd() * 3.6), rnd() < 0.5 ? 0.5 : 0.85, 3); continue; }
    n++; let t = n % 7 === 4 ? "long" : ["tree", "two", "rock", "log"][Math.floor(rnd() * 4)]; if (t === last && t !== "tree") t = "tree"; last = t; const g = rnd() < 0.5 ? -1 : 1;
    if (t === "tree") put("tree", s, (rnd() - 0.5) * 7, 0.5, 3); else if (t === "two") { const u = -3.6 + rnd() * 2.6; put("tree", s, u, 0.5, 3); put("tree", s + 1.5, u + 4.6 + rnd() * 1.2, 0.5, 3); } else if (t === "rock") { put("rock", s, g * (0.4 + rnd() * 1.2), 0.95, 1.0); if (rnd() < 0.5) put("tree", s + 1, -g * 4.4, 0.5, 3); } else if (t === "log") put("log", s, g * (HW - 3), 0.36, 0.7, 6); else put("log", s, 0, 0.36, 0.7, HW * 2); }
  // 雪玉。追ってくるのは秒速13（前へたおし続ければ 13.2 なので、転ばなければ追いつかれない）
  C.balls = []; for (let k = 0; k < 9; k++) C.balls.push({ s0: k ? -14 : 0.5, t0: k ? 1.2 + k * 5.6 : 1.1, v: 13, r: 2.5, A: 2.5, w: 0.9 + rnd() * 0.5, ph: rnd() * TAU }); for (const [s0, v] of [[52, 8.6], [128, 8.9], [214, 9.2]]) C.balls.push({ s0, t0: 0, v, r: 1.7, A: 3.1, w: 1.0 + rnd() * 0.4, ph: rnd() * TAU, slow: 1 });
  C.ballAt = (b, t) => { const s = b.s0 + b.v * Math.max(0, Math.min(t, C.tEnd) - b.t0), u = b.A * Math.sin(b.w * t + b.ph); return { s, u, on: t > b.t0 - 0.6 && s < S1 + 2 }; };
  C.mov = (t, out) => { C.balls.forEach((b, i) => { const q = C.ballAt(b, t); if (!q.on || s0(q.s)) return; const c = C.at(q.s, q.u, b.r - 0.15), a = lerp(A, q.s), f = fwd(a), r = rgt(a), vu = b.A * b.w * Math.cos(b.w * t + b.ph), v = [f[0] * b.v + r[0] * vu, 0, f[1] * b.v + r[1] * vu]; out.push({ k: "ball", i, r: b.r, a: [c[0] - 0.05, c[1], c[2]], b: [c[0] + 0.05, c[1], c[2]], va: v, vb: v, thru: 1, big: 1, fling: p => { const e = near(p.x, p.z).u >= q.u ? 1 : -1, x = r[0] * e + f[0] * 0.7, z = r[1] * e + f[1] * 0.7, l = Math.hypot(x, z); return [x / l, z / l]; } }); }); }; const s0 = s => s < 0;
  C.kick = 0.75;
  // すべる動き: 前へは勝手に進む。横はスティック、カーブでは外へふくらむ
  C.drive = (p, mx, mz, fast, dt, t) => {
    const a = lerp(A, p.s), f = fwd(a), r = rgt(a); let vf = p.vx * f[0] + p.vz * f[1], vu = p.vx * r[0] + p.vz * r[1]; const mf = mx * f[0] + mz * f[1], mu = mx * r[0] + mz * r[1], g = p.ground, go = t >= 0 && !p.fin && t < C.tEnd;
    const tf = p.fin || t >= C.tEnd ? 0 : go ? (12 + (mf > 0 ? 1.2 : 3) * mf) * fast : mf * P.RUN, tu = go ? mu * 6.6 * (0.5 + 0.5 * fast) + (g ? C.kAt(p.s) * vf * vf * 0.5 : 0) : t < 0 ? mu * P.RUN : 0, af = (go ? (tf > vf ? 10 : 12) : 24) * (g ? 1 : 0.25) * dt, au = (go ? 27 : 40) * (g ? 1 : 0.4) * dt;
    vf += clamp(tf - vf, -af, af); vu += clamp(tu - vu, -au, au); p.vx = f[0] * vf + r[0] * vu; p.vz = f[1] * vf + r[1] * vu; if (Math.hypot(vf, vu) > 0.5) { let d = Math.atan2(p.vx, p.vz) - p.yaw; d -= Math.round(d / TAU) * TAU; p.yaw += clamp(d, -9 * dt, 9 * dt); }
  };
  C.drag = (p, dt, t) => { if (t < 0) return false; const a = lerp(A, p.s), f = fwd(a), r = rgt(a); let vf = p.vx * f[0] + p.vz * f[1], vu = p.vx * r[0] + p.vz * r[1]; if (p.ground) { const to = p.fin ? 0 : p.st === "tumble" ? 3.5 : 11.5; vf += clamp(to - vf, -22 * dt, 6 * dt); vu += clamp(-vu, -10 * dt, 10 * dt); } p.vx = f[0] * vf + r[0] * vu; p.vz = f[1] * vf + r[1] * vu; return true; };
  C.touch = (p, t) => {
    const g = near(p.x, p.z); if (g.s > S0 && g.s < S1 && Math.abs(g.u) > HW - P.R && Math.abs(g.u) < HW + 1.2 && C.fence(g.s, Math.sign(g.u))) { const y = lerp(Y, g.s), k = Math.sign(g.u); if (p.y > y - 1 && p.y < y + 3) { const r = rgt(lerp(A, g.s)), d = (HW - P.R) * k - g.u, vu = p.vx * r[0] + p.vz * r[1]; p.x += r[0] * d; p.z += r[1] * d; if (vu * k > 0) { p.vx -= r[0] * vu; p.vz -= r[1] * vu; } } }
    const crash = (nx, nz, k) => { const a = lerp(A, g.s), f = fwd(a), vn = p.vx * nx + p.vz * nz; if (vn >= 0) return; if (vn < -1.5) { const over = k === "log", r = rgt(a), e = Math.sign(nx * r[0] + nz * r[1]) || 1; p.vx = f[0] * (over ? 5 : 2.4) + (over ? 0 : r[0] * e * 3.6); p.vz = f[1] * (over ? 5 : 2.4) + (over ? 0 : r[1] * e * 3.6); p.vy = 5; p.ground = false; p.slope = null; p.st = "tumble"; p.stT = 0; p.dived = false; p.hits++; p.ev.push({ e: "hit", k, v: 8 }); } else { p.vx -= nx * vn; p.vz -= nz * vn; } };
    if (p.st !== "tumble" && p.st !== "up" && p.safe <= 0) for (const o of C.obs) { const ds = g.s - o.s; if (ds < -3 || ds > 3 || p.y > o.y + o.h) continue; let dx, dz; if (o.w) { const [v, u] = [(p.x - o.x) * Math.sin(o.a) + (p.z - o.z) * Math.cos(o.a), g.u - o.u]; if (Math.abs(u) > o.w / 2 + 0.3) continue; dx = Math.sin(o.a) * v; dz = Math.cos(o.a) * v; } else { dx = p.x - o.x; dz = p.z - o.z; } const d = Math.hypot(dx, dz), R = o.r + P.R; if (d >= R || d < 1e-4) continue; p.x += dx / d * (R - d); p.z += dz / d * (R - d); crash(dx / d, dz / d, o.k); if (p.st === "tumble") break; }   // ぶつかったあとは、しばらくすり抜ける（引っかかって止まらないように）
    for (const q of C.ramps) { const v = g.s - q.s - W.RAMP - W.GAP, u = g.u - q.u; if (v < -P.R || v > W.RIDGE || Math.abs(u) > W.RW + P.R || p.y > lerp(Y, g.s) + W.TOP - P.STEP) continue; const a = lerp(A, g.s), f = fwd(a), r = rgt(a); if (v < 0.3) { p.x -= f[0] * (v + P.R); p.z -= f[1] * (v + P.R); crash(-f[0], -f[1], "rock"); } else { const k = Math.sign(u) || 1, d = (W.RW + P.R) * k - u; p.x += r[0] * d; p.z += r[1] * d; const vu = p.vx * r[0] + p.vz * r[1]; if (vu * k < 0) { p.vx -= r[0] * vu; p.vz -= r[1] * vu; } } }
  };
  // もどるときは、雪玉が通りすぎるのを待つ
  for (const s of [6.2, 58, 104 + 26, 178, 256, 304, 346]) C.cps.push({ p: C.at(s), a: lerp(A, s), w: s < 13 ? 7 : 10.2, s }); C.startS = 6.2; C.cpAt = (p, t) => C.balls.some(b => { const q = C.ballAt(b, t), d = C.cps[p.cp].s - q.s; return q.on && d > -5 && d < 15; }) ? -1 : p.cp;
  // 後ろの雪玉がぶつかりそうなとき、よける向き（1 = 右、-1 = 左、0 = だいじょうぶ）
  C.warn = (p, t) => { if (p.st === "out" || p.fin) return 0; const g = near(p.x, p.z); for (const b of C.balls) { const q = C.ballAt(b, t); if (b.slow || !q.on || q.s > g.s || g.s - q.s > 17 || Math.abs(q.u - g.u) > b.r + 1) continue; return q.u > 0.3 ? -1 : q.u < -0.3 ? 1 : g.u >= q.u ? 1 : -1; } return 0; };
  // カメラ: 後ろの雪玉にかくれないように、雪玉より前に出る
  C.camMax = (x, z, t) => { const g = near(x, z); let m = 99; for (const b of C.balls) { const q = C.ballAt(b, t), d = g.s - q.s; if (q.on && d > 0 && d < 16 && Math.abs(q.u - g.u) < b.r + 0.6) m = Math.min(m, Math.max(2.6, d - b.r - 0.5)); } return m; };
  C.tint = [0xcfe8fb, 0x7fb2dd, 0xe2f2fd];
  // コイン: 急カーブの外側のふちと、ジャンプ台の先の細い道
  const co = (s, u, h, big) => C.coins.push({ p: C.at(s, u, h), v: big ? 5 : 1 }); C.bend.filter(b => b.open).forEach(b => { for (let j = 0; j < 2; j++) co((b.s0 + b.s1) / 2 + (j - 0.5) * 7, b.side * (HW - 0.75), 0.75); }); C.ramps.forEach((q, j) => { const s = q.s + W.RAMP + W.GAP; if (j < 2) for (let i = 0; i < 2; i++) co(s + 4 + i * 4.5, q.u, W.TOP + 0.75); co(s + 14, q.u, W.TOP + 1.0, j > 0); });
  C.ride = 1; return finish(C);
}

// ========== 大砲アイランド ==========
// 首をふる大砲に入り、ジャンプで発射。小島の大砲は首をふらず、次の島へ飛ばしてくれる
export const CAN = { D: 25, VY: 20.7, HM: 1.8, AUTO: 5 };
function cannon(seed) {
  const C = base("cannon", "大砲アイランド", "race", seed, 90), rnd = rng(seed), RAD = Math.PI / 180, { D, VY, HM } = CAN; C.isles = []; C.cans = []; C.rings = [];
  const st = { x: 0, y: 0, z: 0, a: 0, len: 13, dy: 0, w: 12, th: 1.2, kind: "flat" }; C.pieces.push(st); C.startLine = 9.5; C.start = { q: st, v: 6.2 }; C.path.push([0, 0, 0]); C.cps.push({ p: [0, 0, 6.2], a: 0, w: 7 });
  const HD = [0, 24, -14, 14, -20, 12, 30, 4], UP = [1, 2, -2.5, 3, -1, 2.5, -2, 1], RR = [5.4, 5.0, 4.8, 4.5, 4.4, 4.2, 4.2], TT = [3.8, 3.4, 3.2, 3.0, 2.9, 2.7, 2.6, 2.5];
  const time = dy => (VY + Math.sqrt(VY * VY + 2 * P.G * (HM - dy))) / P.G, add = (x, y, z, a, to, o) => { const d = Math.hypot(to[0] - x, to[2] - z), T = time(to[1] - y); C.cans.push({ x, y, z, a, vy: VY, vh: d / T, T, A: 0, w: 1, ph: 0, ...o }); return C.cans.length - 1; };
  let x = 0, y = 0, z = 11.4;
  for (let i = 0; i < 8; i++) {
    const a = HD[i] * RAD, f = fwd(a), to = [x + f[0] * D, y + UP[i], z + f[1] * D], k = add(x, y, z, a, to, { A: 0.55, w: TAU / TT[i], ph: rnd() * TAU }), c = C.cans[k]; C.path.push([x, y, z]);
    // 空中のコイン: 当たる範囲の、はしの方のすじ
    if (i % 3 === 2 || i === 4) { const e = (rnd() < 0.5 ? -1 : 1) * 0.115, g = fwd(a + e), n = i === 7 ? 0 : 3, at = q => [x + g[0] * (1.1 + c.vh * q), y + HM + VY * q - P.G * q * q / 2, z + g[1] * (1.1 + c.vh * q)]; for (let j = 0; j < n; j++) C.coins.push({ p: at(0.62 + j * 0.24).map((v, m) => m === 1 ? v + 0.6 : v), v: 1 }); const p = at(0.86); C.rings.push({ p: [p[0], p[1] + 0.6, p[2]], a: a + e }); }
    // 小島（コイン）
    if (i === 1 || i === 3 || i === 6) { const s = i === 3 ? -1 : 1, g = fwd(a + s * 0.44), q = { x: x + g[0] * D, y: y + UP[i], z: z + g[1] * D, r: 2.7, side: 1, a }; C.isles.push(q); const h = Math.atan2(to[0] - q.x, to[2] - q.z), hf = fwd(h); add(q.x + hf[0] * 1.5, q.y, q.z + hf[1] * 1.5, h, to, {}); C.coins.push({ p: [q.x - hf[0] * 1.1, q.y + (i === 1 ? 0.75 : 1.0), q.z - hf[1] * 1.1], v: i === 1 ? 1 : 5 }); const r = rgt(h); for (const k of [-1, 1]) if (i !== 3 || k > 0) C.coins.push({ p: [q.x + r[0] * 1.7 * k, q.y + 0.75, q.z + r[1] * 1.7 * k], v: 1 }); }
    if (i === 7) { const q = { x: to[0] - f[0] * 6, y: to[1], z: to[2] - f[1] * 6, a, len: 25, dy: 0, w: 14, th: 1.2, kind: "flat" }; C.pieces.push(q); C.path.push(posOf(q, 0, 0), posOf(q, q.len, 0)); line(C); C.goal = { q, v: 13.5 }; C.cps.push({ p: posOf(q, 5, 0), a, w: 7 }); C.goalS = C.total - q.len + 13.5; }
    else { const b = HD[i + 1] * RAD, g = fwd(b), r = RR[i]; C.isles.push({ x: to[0], y: to[1], z: to[2], r, a: b }); C.cps.push({ p: [to[0] - g[0] * 0.8, to[1], to[2] - g[1] * 0.8], a: b, w: 2.8 }); [x, y, z] = [to[0] + g[0] * (r - 1.6), to[1], to[2] + g[1] * (r - 1.6)]; }
  }
  C.cps.forEach(k => k.s = progress(C, ...k.p).s); C.startS = C.cps[0].s; for (const q of C.isles) C.poles.push({ x: q.x, z: q.z, y: q.y - 4, r: q.r - 0.45, h: 3.6 });
  C.ang = (c, t) => { t = Math.min(t, C.tEnd); return c.a + c.A * Math.sin(c.w * t + c.ph); };
  C.fl = (x, z, y, m) => { let b = boxFloor(C, x, z, y, m); for (const q of C.isles) if (q.y <= y && (!b || q.y > b.h) && (x - q.x) ** 2 + (z - q.z) ** 2 <= (q.r + m) ** 2) b = { h: q.y, q: FLAT, side: q.side }; return b; };
  let sx = 0, sz = 0; C.pre = (p, inp, t) => {
    sx = inp.x || 0; sz = inp.z || 0; if (p.st === "can" && p.ground) {
      const c = C.cans[p.ci] || C.cans[0], a = C.ang(c, t), f = fwd(a); p.x = c.x + f[0] * 0.95; p.z = c.z + f[1] * 0.95; p.y = c.y + 1.5; p.vx = p.vy = p.vz = 0; p.yaw = a; p.slope = null; p.safe = 0.1;
      if (t < C.tEnd && ((p.jb > 0 && p.stT > 0.2) || p.stT > CAN.AUTO)) { p.x = c.x + f[0] * 1.1; p.z = c.z + f[1] * 1.1; p.y = c.y + HM; p.vx = f[0] * c.vh; p.vz = f[1] * c.vh; p.vy = c.vy; p.ground = false; p.stT = 0; p.jb = p.db = 0; p.coy = 0; p.ev.push({ e: "fire", i: p.ci }); } return true; }
    if (p.st === "run" && p.ground && t > 0 && !p.fin) for (let i = 0; i < C.cans.length; i++) { const c = C.cans[i]; if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 < 0.95 && Math.abs(p.y - c.y) < 0.8) { p.st = "can"; p.stT = 0; p.ci = i; p.jb = p.db = 0; p.ev.push({ e: "load", i }); return true; } }
    return false;
  };
  C.drag = (p, dt) => { if (p.st !== "can") return false; p.vx += sx * 1.6 * dt; p.vz += sz * 1.6 * dt; p.yaw = Math.atan2(p.vx, p.vz); return true; };   // 飛んでいる間は、ほんの少しだけ曲げられる
  C.post = p => { if (p.st === "can" && p.ground) { p.st = "run"; p.stT = 0; p.ci = -1; p.vx *= 0.35; p.vz *= 0.35; } return false; };
  C.track = (p, fl) => { const g = progress(C, p.x, p.y, p.z); if (p.ground && fl && fl.side && C.cps[p.cp + 1]) g.s = Math.min(g.s, C.cps[p.cp + 1].s - 1); return g; };   // 小島に着いただけでは、次の島の旗にならない
  C.noLift = 1; C.startH = 8.4; C.sea = -6.5;   // スタートの門は高くして、はじめの大砲のねらいをかくさない
  return finish(C);
}

// ========== 風船わり ==========
// トランポリンで続けて跳ぶと、だんだん高くなる。風船は時刻表どおりに出て、割れたかどうかだけをみんなで合わせる
export const POP = { R: 0.62, TR: 1.55, V: [12, 14.2, 16.2], Y: [0, 2.75, 5.0, 6.9], LIFE: 8 };
function balloon(seed, n = 4) {
  const R = 9.5 + n * 0.55, C = arena(base("balloon", "風船わり", "score", seed, 60, { n }), R), rnd = rng(seed); C.gone = new Set(); C.tramps = []; C.outY = -8; C.gate = { r: R - 1 }; C.starts = ring(n, R * 0.8); C.toyD = 22; C.skyDrop = 14; C.view = { R: R * 1.9, y: 9, look: 1 }; C.shot = { el: -0.3, d: 1.3, up: 1.5 };   // 上の風船が見えるように、低い所から見上げる
  const m = 6 + Math.ceil(n / 3), a0 = rnd() * TAU; C.tramps.push({ x: 0, z: 0 }); for (let i = 0; i < m; i++) { const a = a0 + i / m * TAU, r = R * (i % 2 ? 0.44 : 0.68); C.tramps.push({ x: Math.sin(a) * r, z: Math.cos(a) * r }); }
  // 風船: 場所の数だけ、入れかわり出る。金はべつに n+2 個
  const L = C.bal = [], spot = (y, t0, t1) => { let b = null; for (let g = 0; g < 24; g++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * (R - 1.6); b = [Math.sin(a) * r, y, Math.cos(a) * r]; if (!L.some(q => q.t0 < t1 && q.t1 > t0 && Math.hypot(q.p[0] - b[0], q.p[2] - b[2]) < 2.3 && Math.abs(q.p[1] - y) < 2)) break; } return b; };
  const slots = 6 + Math.round(n * 1.3); for (let j = 0; j < slots; j++) for (let k = 0, t = -3 + rnd() * 5; t < 58; k++) { const e = rnd(), v = e < 0.44 ? 1 : e < 0.76 ? 2 : 3, t0 = Math.max(-3, t), t1 = t + POP.LIFE - rnd(); L.push({ p: spot(POP.Y[v] + (rnd() - 0.5) * 0.4, t0, t1), t0, t1, v, g: 0 }); t = t1 + 0.4 + rnd() * 0.8; }
  for (let k = 0; k < n + 2; k++) { const t0 = 5 + k * 48 / (n + 2) + rnd() * 3; L.push({ p: spot(5.9, t0, t0 + 9), t0, t1: t0 + 9, v: 0, g: 5 }); } C.golds = (n + 2) * 5;
  C.balAt = (q, t) => { const e = t - q.t0, o = t - q.t1; return e < 0 || o > 1.2 ? null : { s: Math.min(1, e * 2.5), y: q.p[1] + Math.sin(t * 1.7 + q.p[0]) * 0.12 + (o > 0 ? o * o * 6 : 0), hit: e > 0.3 && o < 0 }; };
  C.fl = (x, z, y, m) => { if (y < 0 || Math.hypot(x, z) > R + m) return null; for (let i = 0; i < C.tramps.length; i++) { const q = C.tramps[i]; if ((x - q.x) ** 2 + (z - q.z) ** 2 < POP.TR * POP.TR && y >= 0.3) return { h: 0.3, q: FLAT, tr: i }; } return { h: 0, q: FLAT, tr: -1 }; };
  C.post = (p, t, dt, fl) => {
    if (p.ground && fl && fl.tr >= 0 && t > 0 && t < C.tEnd && p.st !== "tumble" && !p.fin) { p.bn = p.on >= 0 ? Math.min(2, p.bn + 1) : 0; p.on = fl.tr; p.vy = POP.V[p.bn]; p.ground = false; p.slope = null; p.st = "run"; p.stT = 0; p.dived = p.air2 = false; p.coy = p.jb = 0; p.ev.push({ e: "tramp", i: fl.tr, k: p.bn }); } else if (p.ground) p.on = -1;
    if (t > 0) for (let i = 0; i < L.length; i++) { const q = L[i]; if (t < q.t0 || t > q.t1 || C.gone.has(i)) continue; const dx = p.x - q.p[0], dz = p.z - q.p[2], d2 = dx * dx + dz * dz; if (d2 > 1.3) continue; const b = C.balAt(q, t); if (!b || !b.hit) continue; const cy = clamp(b.y, p.y + 0.3, p.y + P.H - 0.2); if (d2 + (b.y - cy) ** 2 < (POP.R + P.R) ** 2) p.ev.push({ e: "pop", i, v: q.v, g: q.g }); }
    return false;
  };
  C.spot = (p, t) => { const k = C.starts[p.slot % C.starts.length]; return { p: [k.p[0] * 0.8, 0, k.p[2] * 0.8], a: k.a }; }; C.save = (p, t) => C.spot(p, t).p; return finish(C);
}

// ========== スライムの塔 ==========
// 柱のまわりを、足場を跳びうつってぐるぐる登る。下からスライムが上がってくる
export const TOWER = { R: 8.2, COL: 4, N: 28, STEP: Math.PI / 4 };
function tower(seed) {
  const C = base("tower", "スライムの塔", "race", seed, 90), rnd = rng(seed), { R, COL, N, STEP } = TOWER; C.plats = []; C.pist = []; C.rods = [];
  const st = { x: -R, y: -0.7, z: -17.6, a: 0, len: 13, dy: 0, w: 9, th: 1.2, kind: "flat", i: -1 }; C.pieces.push(st); C.start = { q: st, v: 6.2 }; C.startLine = 9.5; C.path.push([st.x, st.y, st.z]); C.cps.push({ p: posOf(st, 6.2), a: 0, w: 7 });
  let y = 0; const rod = [6, 11, 16, 20, 25], PI = [4, 8, 9, 13, 15, 18, 21, 23, 26];
  for (let i = 0; i < N; i++) {
    const th = -Math.PI / 2 + i * STEP, a = th + Math.PI / 2, x = Math.sin(th) * R, z = Math.cos(th) * R, k = rod.includes(i) || PI.includes(i) || i < 3 ? "big" : ["big", "small", "beam"][Math.floor(rnd() * 3)], len = k === "small" ? 3.1 : k === "beam" ? 5 : 4.3, w = k === "small" ? 2.6 : k === "beam" ? 1.35 : 3.5, f = fwd(a), q = { x: x - f[0] * len / 2, y, z: z - f[1] * len / 2, a, len, dy: 0, w, th: 0.8, kind: "plat", i, look: k }; C.pieces.push(q); C.plats.push({ x, y, z, a, th, q }); C.path.push([x, y, z]);
    if (rod.includes(i)) { const g = fwd(th), r = { x: x + g[0] * (w / 2 - 0.1), y, z: z + g[1] * (w / 2 - 0.1), a: th, len: 4.7, dy: 0, w: 0.85, th: 0.4, kind: "rod", i }; C.pieces.push(r); C.rods.push(r); C.coins.push({ p: posOf(r, 4.1, 0, 1.0), v: 5 }); }
    if (PI.includes(i)) C.pist.push({ i, x, y, z, th, a, T: 3.7 - i * 0.03, ph: rnd() }); y += i < 4 ? 0.8 : 0.95 + rnd() * 0.15;
  }
  const L = C.plats[N - 1], f = fwd(L.a + 0.35), E = { x: L.x + f[0] * 4, y, z: L.z + f[1] * 4, a: L.a + 0.35, len: 19, dy: 0, w: 12, th: 1.2, kind: "flat", i: N }; C.pieces.push(E); C.path.push(posOf(E, 0, 0), posOf(E, E.len, 0)); line(C); C.goal = { q: E, v: 5 }; C.goalS = C.total - E.len + 5; C.cps[0].s = C.startS = 6.2; C.top = y;
  C.poles.push({ x: 0, z: 0, r: COL, y: -30, h: 30 + y + 4 }); C.lava = t => { const e = Math.max(0, Math.min(t, C.tEnd) - 4); return Math.min(C.top - 1.6, -5.5 + 0.3 * e + 0.0016 * e * e); };   // いちばん上は沈まない
  // 柱からとび出す壁: 出る前にふるえる。0〜1 = 出ぐあい
  C.pisAt = (q, t) => { const T = q.T, e = (((t / T + q.ph) % 1) + 1) % 1; return { k: e < 0.62 ? 0 : e < 0.7 ? (e - 0.62) / 0.08 : e < 0.8 ? 1 : 1 - sm((e - 0.8) / 0.2), v: e >= 0.62 && e < 0.7 ? 1 / (0.08 * T) : 0, warn: e > 0.44 && e < 0.62 }; };
  const R0 = COL - 0.5, RL = R + 0.35 - R0; C.pisR = k => R0 + RL * k; C.mov = (t, out) => { C.pist.forEach((q, i) => { const e = C.pisAt(q, t); if (e.k < 0.05) return; const g = fwd(q.th), s = fwd(q.a), r = C.pisR(e.k), v = [g[0] * RL * e.v, 0, g[1] * RL * e.v], at = u => [g[0] * r + s[0] * u, q.y + 0.75, g[1] * r + s[1] * u]; out.push({ k: "piston", i, r: 0.62, a: at(-0.7), b: at(0.7), va: v, vb: v }); }); }; C.kick = 0.95;
  // 進んだ距離は「最後に立った足場」のまわりだけで決める（上の階や下の階とまちがえないように）
  const cum = C.cum; C.track = (p, fl) => { if (p.ground && fl && fl.q.i !== undefined) p.on = fl.q.i + 1; const j = Math.max(0, p.on), a = Math.max(1, j), b = Math.min(C.path.length - 1, j + 1); let best = 1e9, s = p.s; for (let i = a; i <= b; i++) { const A = C.path[i - 1], B = C.path[i], dx = B[0] - A[0], dz = B[2] - A[2], l2 = dx * dx + dz * dz, k = clamp(((p.x - A[0]) * dx + (p.z - A[2]) * dz) / l2, 0, 1), d = (A[0] + dx * k - p.x) ** 2 + (A[2] + dz * k - p.z) ** 2; if (d < best) { best = d; s = cum[i - 1] + (cum[i] - cum[i - 1]) * k; } } return { s, y: p.on > N ? C.top : -1e3 }; };
  C.sunk = (p, t) => p.y < C.lava(t) - 0.25 || (p.on > 0 && p.y < C.plats[Math.min(N, p.on) - 1].y - 10); C.outWait = 3;
  // もどる足場: スライムより上でいちばん低い所。高い所から落ちた人は、いちばん高く登った所の 4 つ下まで
  C.spot = (p, t) => { const y = C.lava(t) + 1.7; let lo = 0; while (lo < N - 1 && C.plats[lo].y < y) lo++; let top = 0; while (top < N - 1 && cum[top + 2] <= p.maxS + 0.5) top++; let i = clamp(top - 4, lo, N - 1); while (i < N - 1 && C.pist.some(q => q.i === i)) i++; const k = C.plats[i]; p.on = i + 1; return { p: [k.x, k.y, k.z], a: k.a }; }; C.save = (p, t) => { const k = C.plats[clamp(p.on - 1, 0, N - 1)]; return k.y > C.lava(t) + 1 ? [k.x, k.y, k.z] : C.spot(p, t).p; };
  C.noLift = 1; C.roof = 4.4; C.toyD = 32; C.clear = 46; C.camLow = t => C.lava(t) + 1.7; C.tint = [0xb9a8f2, 0x7f6bd0, 0xcabdf8]; return finish(C);
}

// ========== 嵐の甲板 ==========
// 船がかたむくと、低い方へ流される。かたむく向きは、1.3秒前に旗と矢印で分かる
function ship(seed, n = 4) {
  const hw = 7 + n * 0.25, hl = 11 + n * 0.35, C = arena(base("ship", "嵐の甲板", "live", seed, 75, { n, hw, hl }), hl), rnd = rng(seed), RAD = Math.PI / 180; C.tilts = []; C.cargo = [];
  // かたむきの表: w0 予告 → t0 かたむき始め → t1 いちばん急 → t2 もどり始め → t3 平ら。d = 低い方
  let last = 0; for (let k = 0, t = 1.6; t < 78; k++) {
    let d; if (k < 3) d = k % 2 ? 1 : 3; else do d = [1, 3, 1, 3, 0, 2][Math.floor(rnd() * 6)]; while (d === last && rnd() < 0.7); last = d; const deg = Math.min(33, 11 + k * 2.1) * (d % 2 ? 1 : 0.7), warn = Math.max(0.85, 1.35 - k * 0.04), up = Math.max(0.55, 1.0 - k * 0.04), hold = 2.0 + rnd() * 0.6, rest = Math.max(-0.75, 1.1 - k * 0.17), g = Math.tan(deg * RAD), a = d * Math.PI / 2;   // 0 = 船首、1 = +x、2 = 船尾、3 = -x
    const T = { k, w0: t, t0: t + warn, t1: t + warn + up, t2: t + warn + up + hold, t3: t + warn + up + hold + 0.7, dx: Math.round(Math.sin(a)), dz: Math.round(Math.cos(a)), g, a }; C.tilts.push(T); t = T.t3 + rest;
    // たる: 高い側に現れて、低い側へ転がる。間は必ずあいている
    const side = d % 2 === 1, span = side ? hl * 1.7 : hw * 1.7, m = k < 1 ? 0 : Math.min(side ? 6 : 4, 1 + Math.floor(k * 0.6)), sl = span / Math.max(1, m), off = rnd(); for (let j = 0; j < m; j++) C.cargo.push({ T, u: -span / 2 + sl * ((j + 0.2 + off * 0.6)), w: 1.5, d: T.t0 + up * 0.45 + rnd() * 0.5, L: side ? hw : hl * 0.92, A: 5.2 + g * 10 });
    // コイン: 高い側から低い側へ転がっていく
    if (k < 10) { const big = k % 3 === 2, c = big ? 1 : k % 3 === 0 && k ? 2 : 1; for (let j = 0; j < c; j++) { const u = (rnd() - 0.5) * span * 0.75, t0 = T.t0 + 0.3, t1 = T.t2 + 0.5, L = side ? hw : hl * 0.9; C.coins.push({ v: big ? 5 : 1, t0, t1, T, u, L, at: t => { const e = clamp((t - t0) / (t1 - t0), 0, 1), v = -L * 0.35 + L * 1.32 * e * (0.4 + 0.6 * e), x = T.dx * v + T.dz * u, z = T.dz * v + T.dx * u; return [x, C.hAt(x, z, t) + (big ? 1.0 : 0.7), z]; } }); } }
  }
  // かたむき（x と z の方向の傾き）。終わったあとは平らにもどる
  C.tilt = t => { const e = t - C.tEnd, tt = Math.min(t, C.tEnd); let x = 0, z = 0; for (const T of C.tilts) { if (tt < T.t0 || tt > T.t3) continue; const k = tt < T.t1 ? sm((tt - T.t0) / (T.t1 - T.t0)) : tt < T.t2 ? 1 : 1 - sm((tt - T.t2) / (T.t3 - T.t2)); x = -T.dx * T.g * k; z = -T.dz * T.g * k; } const s = 0.018; x += Math.sin(t * 0.9) * s; z += Math.sin(t * 0.63 + 1) * s; const f = e > 0 ? 1 - sm(e / 1.4) : 1; return [x * f, z * f]; };
  let ct = NaN, cv = [0, 0]; const tl = t => { if (t !== ct) { ct = t; cv = C.tilt(t); } return cv; }; C.hAt = (x, z, t) => { const g = tl(t); return g[0] * x + g[1] * z; };
  C.wid = z => z > hl * 0.45 ? hw * Math.sqrt(Math.max(0, 1 - ((z - hl * 0.45) / (hl * 0.62)) ** 2)) : hw;
  // ふちの板は、波でとれていく（2.5秒前から点滅）
  C.cuts = [{ t: 30, w: 1.4 }, { t: 50, w: 1.4 }]; C.cut = t => { t = Math.min(t, C.tEnd); let w = 0; for (const c of C.cuts) if (t >= c.t) w += c.w; return w; };
  const inside = (x, z, m) => { const c = C.cut(C.t || 0); return z > -hl + c - m && z < hl - c + m && Math.abs(x) < C.wid(z) - c + m; };
  C.fl = (x, z, y, m) => { if (!inside(x, z, m)) return null; const g = tl(C.t), h = g[0] * x + g[1] * z; if (h > y) return null; const l = Math.hypot(g[0], g[1]); return { h, q: l > 0.004 ? { dy: l, len: 1, f: [g[0] / l, g[1] / l], r: [-g[1] / l, g[0] / l] } : FLAT }; };
  C.drift = (p, t) => { if (t < 0 || t > C.tEnd) return null; const g = tl(t); return [-g[0] * 12.5, -g[1] * 12.5]; };
  for (const z of [-hl * 0.42, hl * 0.36]) C.poles.push({ x: 0, z, y: -3, r: 0.42, h: 12 });
  C.barAt = (b, t) => { const e = t - b.d; if (t < b.T.w0 || t > C.tEnd) return null; const v = -b.L + 0.7 + (e > 0 ? 0.5 * b.A * e * e : 0), sp = e > 0 ? b.A * e : 0, over = v - (b.T.dx ? hw : b.T.dz > 0 ? hl : hl) - 0.3; if (over > 14) return null; const x = b.T.dx * v + b.T.dz * b.u, z = b.T.dz * v + b.T.dx * b.u, off = !inside(x, z, 0.2) && v > 0; return { x, z, y: C.hAt(x, z, t) + 0.5 - (off ? Math.max(0, over) * 0.9 : 0), v, sp, off, s: Math.min(1, (t - b.T.w0) * 3) }; };
  C.mov = (t, out) => { if (C.t > C.tEnd) return; C.cargo.forEach((b, i) => { const q = C.barAt(b, t); if (!q || q.off || q.s < 1) return; const g = tl(t), ax = Math.abs(b.T.dz), az = Math.abs(b.T.dx), h = b.w / 2 - 0.45, v = [b.T.dx * q.sp, 0, b.T.dz * q.sp]; out.push({ k: "barrel", i, r: 0.5, a: [q.x - ax * h, q.y - (g[0] * ax + g[1] * az) * h, q.z - az * h], b: [q.x + ax * h, q.y + (g[0] * ax + g[1] * az) * h, q.z + az * h], va: v, vb: v }); }); }; C.kick = 0.72;
  C.pre = (p, inp, t) => { for (const L of [C.ban, C.wall]) for (const b of L) b.y = C.hAt(b.x, b.z, t); return false; };   // 置いたものは、床といっしょに動く
  // 次のかたむき（予告中と、かたむいている間）
  C.next = t => { for (const T of C.tilts) if (t >= T.w0 && t < T.t2) return { T, k: t < T.t0 ? (T.t0 - t) / (T.t0 - T.w0) : 0, on: t >= T.t0 }; return null; };
  C.outY = -8; C.gate = { bx: hw - 0.8, bz: hl - 1.5 }; C.view = { R: hl * 1.9, y: 9, look: -2 }; C.toyD = 26; C.sea = -5.5; C.starts = Array.from({ length: n }, (_, i) => { const m = Math.ceil(n / 2), row = i < m ? -1 : 1, c = i < m ? m : n - m, k = i % m; return { p: [(k - (c - 1) / 2) * 2.4, 0, row * 1.6], a: 0 }; });
  C.spot = (p, t) => { const x = (p.slot % 4 - 1.5) * 1.6, z = p.slot % 2 ? 1.2 : -1.2; return { p: [x, C.hAt(x, z, t), z], a: 0 }; }; C.save = (p, t) => C.spot(p, t).p; for (const c of C.coins) c.p = c.at(c.t0); return finish(C);
}

export const BUILD = { doors, rope, panels, snow, cannon, balloon, tower, ship };

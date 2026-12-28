// v=22: 別ルート。もとの道（course2.js〜course4.js）は変えずに、広場と広場のあいだへ、もう1本の道をかける。大砲などの妨害ギミックも、ここで置く
//   C.alts = [{ path, cum, total, s0, s1, bx }]: 道のりは、もとの道の s0〜s1 に割りあてる（sim.js の progress）。旗は、分かれてから合流するまでの間に、別ルートの側には置かない
//   route(入り口, 出口, [中つぎの広場…], [その間の道…]): 入り口・出口 = [床, 先へ, 右へ]。中つぎ = [進んだ割合, 横, 高さ, 大きさ]。横は、入り口から出口を見て 右が正
import { fwd, rgt, posOf, rng, onLine, pathAt } from "./sim.js";
import { line, box } from "./course.js";
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---------- 道のパーツ: (長さ, 高さの差) を、ちょうど うめる ----------
const legs = (T, C, R) => {
  const c = T.c, PH = () => R() * TAU, flat = (len, dy, n, g, f) => { const s = (len - g * (n + 1)) / n, d = dy / (n + 1); for (let i = 0; i < n; i++) { T.go(g, d); f(i, s); } T.go(g, d); }, coin = (q, u = 0, big) => T.coin(q, q.len / 2, u, big);
  return {
    // 細い一本橋
    beam: (w = 1.5, k = 0) => (len, dy) => { const q = T.road(len, dy, w, { kind: dy ? "slope" : "stone" }); for (let i = 0; i < k; i++) T.coin(q, len * (i + 1) / (k + 1), 0); return q; },
    // ふつうの道。o.belt などもそのまま渡せる
    road: (w = 4.4, o = {}, fn) => (len, dy) => { const q = T.road(len, dy, w, o); if (fn) fn(q, T, R); return q; },
    // とび石: 左右にずれる
    hop: ({ s = 2.7, w = 3, g = 2, z = 0.9, k = 1, big } = {}) => (len, dy) => { const n = Math.max(1, Math.round((len - g) / (s + g))), gg = (len - n * s) / (n + 1); flat(len, dy, n, gg, i => { const q = T.road(s, 0, w, { kind: "stone", u: n > 1 ? (i % 2 ? z : -z) : 0 }); if (i % 2 === k % 2) coin(q, 0, big && i === (n >> 1) ? true : undefined); }); },
    // 動く床: side = 横、up = 上下
    move: ({ s = 4, w = 4.2, g = 2, side = 1.8, up = 0, per = 4.6 } = {}) => (len, dy) => { const n = Math.max(1, Math.round((len - g) / (s + g))), ph = PH(); flat(len, dy, n, (len - n * s) / (n + 1), i => { const r = rgt(c.a), q = T.road(s, 0, w, { kind: "mv", th: 0.8, mv: { d: [r[0] * side, up, r[1] * side], T: per, ph: ph + i * 1.9 } }); if (i % 2 === 0) coin(q); }); },
    // つり床
    swing: ({ s = 4, w = 4, g = 2.1, dir = "s", A = 0.27, per = 4.4 } = {}) => (len, dy) => { const n = Math.max(1, Math.round((len - g) / (s + g))), gg = (len - n * s) / (n + 1), p = PH(); for (let i = 0; i < n; i++) { T.go(0, dy / (n + 1)); const q = T.swing(gg, { len: s, w, L: 8, A, dir, T: per, ph: p + i * 1.3 }); if (i % 2) T.coin(q, s / 2, 0); } T.go(gg, dy / (n + 1)); },
    // 点滅する床: 前後にならんで、順番に出る
    blink: ({ s = 3, w = 4.4, g = 1.5, per = 3.6, on = 2.5 } = {}) => (len, dy) => { const n = Math.max(1, Math.round((len - g) / (s + g))), p = R(); flat(len, dy, n, (len - n * s) / (n + 1), i => { T.road(s, 0, w, { kind: "blink", th: 0.7, blink: { T: per, on, ph: 1 - ((p + i * 0.22) % 1) } }); }); },
    // よじ登る段: 1段 h くらい（1.4 = ジャンプ、2.5 = つかむか、はしご）
    ledges: ({ h = 1.35, w = 5, fn } = {}) => (len, dy) => { const n = Math.max(1, Math.round(dy / h)), e = dy / n, l = len / (n + 1); T.road(l, 0, w, { kind: "stone" }); for (let i = 0; i < n; i++) { T.step(e); const q = T.road(l, 0, w, { kind: "stone", th: e + 0.8 }); if (i % 2 === 0) coin(q, i % 4 ? 1 : -1); if (fn) fn(q, i, T, R); } },
    // がけとはしご
    cliff: ({ w = 6, at = 0.35, fn } = {}) => (len, dy) => { const q = T.road(len * at, 0, w); T.up(dy, w > 5 ? [-1.6, 1.6] : [0]); const o = T.road(len * (1 - at), 0, w, { th: Math.min(dy, 9) }); if (fn) fn(q, o, T, R); },
    // すべり台
    slide: (w = 4.4) => (len, dy) => { const q = T.slide(len, dy, w); T.coin(q, len * 0.4, -1); T.coin(q, len * 0.7, 1); },
    // ロープ: 台 → ロープ → 台
    zip: (us = [-1.6, 0, 1.6]) => (len, dy) => { T.road(2.4, 0, 4.4); T.zip(len - 5.6, dy, us); T.road(3.2, 0, 4.4); },
    // ふむと はねる柱がならぶ道
    pins: (w = 6, look) => (len, dy) => { const q = T.road(len, dy, w, { rail: true }), n = Math.floor((len - 3) / 3.6); for (let i = 0; i < n; i++) T.bump(q, 3 + i * 3.6, (i % 2 ? 1 : -1) * (w / 4 - 0.1), { r: 0.75, look }); T.coin(q, len / 2, 0); },
    // 開く床: 敵の道にあるボタンで、ぱかっと開く。i = 合図の番号
    hatch: (i, { w = 4.6, s = 2.9 } = {}) => (len, dy) => { const n = Math.max(2, Math.round(len / s)); for (let j = 0; j < n; j++) T.road(len / n - 0.06, dy / n, w, { kind: "hatch", own: 1, th: 0.5, hat: { i, d: Math.min(j, n - 1 - j) * 0.07 } }), T.go(0.06); },
    // 上昇気流にのる（長い時は、のりつぐ）
    lift: ({ r = 2.5, per = 0, on = 0 } = {}) => (len, dy) => { const n = Math.max(1, Math.round((len - 4.4) / 5.6)), l = (len - 4.4) / n; for (let i = 0; i < n; i++) { T.draft(l, (dy + 1.4) / n, { r, T: per, on, ph: R() }); T.top(c.x, c.y + 0.7, c.z); } T.go(4.4, -1.4); },
    // きのこで はねて進む
    mush: ({ r = 2.1, z = 0.8, side = 0 } = {}) => (len, dy) => { const n = Math.max(1, Math.ceil((len - 8) / 6.6) + 1), l = n > 1 ? (len - 8) / (n - 1) : 0, v0 = n > 1 ? 3.5 : len / 2; C.path.push([c.x, c.y, c.z]); for (let i = 0; i < n; i++) { const q = T.mush(v0 + i * l, n > 1 ? (i % 2 ? z : -z) : 0, dy * (v0 + i * l) / len, r, 12.4, side, PH()); if (i % 2 === 0) C.coins.push({ p: [q.x, q.y + 2.6, q.z], v: 1 }); } T.go(len, dy); C.path.push([c.x, c.y, c.z]); },
    // 回る丸太の橋
    logs: ({ s = 9, w = 2.6, sp = 1.8, g = 0.9, rc = 1.9 } = {}) => (len, dy) => { const n = Math.max(1, Math.round((len - g) / (s + g))), l = (len - g * (n + 1)) / n; for (let i = 0; i < n; i++) { T.go(0, dy / (n + 1)); const q = T.log(g, l, i % 2 ? -sp : sp, { w, rc }); T.coin(q, l / 2, 0, false, 0.8); } T.go(g, dy / (n + 1)); },
    // 横風の細道
    windy: (w = 2.6, pow = 3) => (len, dy) => { const q = T.road(len, dy, w, { kind: dy ? "slope" : "stone" }); T.gust(q, 2, len - 2, R() < 0.5 ? 1 : -1, { pow, T: 4.4, on: 2.1, ph: R() }); T.coin(q, len / 2, 0); },
    // ふむと くずれる石
    crumb: ({ s = 2.5, w = 3.4, cols = 1 } = {}) => (len, dy) => { const n = Math.max(2, Math.round((len - 0.14) / (s + 0.14))), S = (len - 0.14) / n - 0.14, L = T.crumbs(n, cols, { S, W: w, dy: dy / n }); T.coin(L[(L.length / 2) | 0], S / 2, 0); },
    // プレスの下をくぐる道
    press: (w = 4.6, per = 3) => (len, dy) => { const q = T.road(len, dy, w), n = Math.max(1, Math.round((len - 2) / 6)), p = R(); for (let i = 0; i < n; i++) T.press(q, (i + 0.5) * len / n, 0, w - 0.3, { len: 3, T: per, ph: p + i * 0.3 }); T.coin(q, len / n, 0); return q; },
    // かべが押し出す細道: k = 1 右 / -1 左
    slab: (k = 1, w = 4) => (len, dy) => { const q = T.road(len, dy, w, { kind: "stone" }), n = Math.max(1, Math.round((len - 2) / 6)), p = R(); for (let i = 0; i < n; i++) T.slab(q, (i + 0.5) * len / n, k, { T: 3.4, ph: p + i * 0.28, L: w * 0.8, w: 3 }); T.coin(q, len / n, 0); },
    // 横にかたむく板
    tilt: ({ s = 6, w = 6.4, g = 1.3, A = 2, u = 1.2 } = {}) => (len, dy) => { const n = Math.max(1, Math.round((len - g) / (s + g))), l = (len - g * (n + 1)) / n; for (let i = 0; i < n; i++) { T.go(0, dy / (n + 1)); T.tilt(g, l, w, { u: i % 2 ? -u : u, see: { A, k: 1.8, v: 2, s: 0 } }); } T.go(g, dy / (n + 1)); },
    // 回る円盤（棒つき）
    disc: ({ dw = 1, arm = 0 } = {}) => (len, dy) => { const Rr = clamp(len / 2 - 0.6, 2.4, 5.5), a = (len - 2 * Rr + 1.6) / 2; T.go(a - 0.8 + 0.8, dy / 2); const d = T.disc(Rr, dw); if (arm) T.spinOn(d, arm, () => [{ a: 0, h: 0.5 }]); T.go(len - a - (2 * Rr - 1.6), dy / 2); },
  };
};

const ZL = ["zips", "lads", "winds", "bumps", "press", "coins", "spins"];
function tools(T, C, L) {
  const c = T.c, R = rng(C.seed + 777), Q = legs(T, C, R), err = C.rerr = []; const at = p => p.length === 3 && typeof p[0] === "object" ? posOf(...p) : p;
  const X = { T, C, R, L: Q, K: {}, q: i => C.plz[i], at,
    // 今までに置いた床を、近さでさがす（kind, はば などの条件 ok）
    near(p, ok = () => true) { return C.pieces.filter(q => q.kind !== "rail" && !q.alt && ok(q)).reduce((b, q) => { const m = posOf(q, q.len / 2), d = Math.hypot(m[0] - p[0], m[2] - p[2]) + Math.abs(m[1] - p[1]); return !b || d < b[1] ? [q, d] : b; }, null)[0]; },
    // もとの道の、旗 a の va m 先から 旗 b の vb m 先まで（ねらう線）
    way(a, va, b, vb) { const s0 = onLine(C, ...C.cps[a].p).s + va, s1 = onLine(C, ...C.cps[b].p).s + vb, n = Math.max(2, Math.ceil((s1 - s0) / 2)); return Array.from({ length: n + 1 }, (_, i) => pathAt(C, s0 + (s1 - s0) * i / n).p); },
    // 旗 i のある丸い島の、向き a（度。旗の向きから右回り）のふち
    rim(i, deg) { const k = C.cps[i], d = C.discs.reduce((b, q) => { const e = Math.hypot(q.x - k.p[0], q.z - k.p[2]) + Math.abs(q.y - k.p[1]) * 2; return !b || e < b[1] ? [q, e] : b; }, null)[0], f = fwd(k.a - deg * Math.PI / 180); return [d.x + f[0] * (d.R - 0.3), d.y, d.z + f[1] * (d.R - 0.3)]; },
    // 旗 i のあとの、長い床（n 番目）
    after(i, n = 0, min = 15) { const a = C.pieces.indexOf(C.plz[i]); return C.pieces.slice(a).filter(q => q.len >= min && q.kind !== "rail" && !q.side && q.w > 2)[n]; },
    route(from, to, nodes, ways, o = {}) {
      const S = at(from), E = at(to), a0 = Math.atan2(E[0] - S[0], E[2] - S[2]), f = fwd(a0), r = rgt(a0), len = Math.hypot(E[0] - S[0], E[2] - S[2]), k = L.length + 1, keep = { ...c }, P = C.path, n0 = C.pieces.length, d0 = C.discs.length, z0 = ZL.map(z => C[z] ? C[z].length : 0);
      const N = [{ p: S, e: -0.5 }, ...nodes.map(([e, d, h = 0, s = 6, g]) => ({ p: [S[0] + f[0] * e * len + r[0] * d, S[1] + (E[1] - S[1]) * e + h, S[2] + f[1] * e * len + r[1] * d], e: s * 0.44, s, g })), { p: E, e: -0.5 }], pz = []; C.path = [S];
      for (let i = 0; i + 1 < N.length; i++) { const A = N[i], B = N[i + 1], a = Math.atan2(B.p[0] - A.p[0], B.p[2] - A.p[2]), d = Math.hypot(B.p[0] - A.p[0], B.p[2] - A.p[2]), l = d - A.e - B.e, g = fwd(a), y0 = A.p[1] - 0.03, dy = B.p[1] - A.p[1]; Object.assign(c, { x: A.p[0] + g[0] * A.e, y: y0, z: A.p[2] + g[1] * A.e, a }); ways[i](l, dy); C.path.push([c.x, c.y, c.z]);
        const ex = Math.hypot(c.x - B.p[0] + g[0] * B.e, c.z - B.p[2] + g[1] * B.e), ey = Math.abs(c.y - y0 - dy); if (ex > 0.25 || ey > 0.1) err.push(`${C.kind} ルート${k} 道${i}: ずれ ${ex.toFixed(2)} 高さ ${ey.toFixed(2)}`); if (B.s) { const q = { x: B.p[0] - g[0] * B.s / 2, y: B.p[1], z: B.p[2] - g[1] * B.s / 2, a, len: B.s, dy: 0, w: B.s, th: 1.2, kind: "flat" }; C.pieces.push(q); C.path.push([...B.p]); pz.push(q); if (B.g) B.g(q, X); } }
      C.path.push(E); const G = { path: C.path, S, E }; C.path = P; Object.assign(c, keep); for (const q of C.pieces.slice(n0)) { q.alt = k; if (X.K[q.kind]) q.kind = X.K[q.kind]; } for (const q of C.discs.slice(d0)) q.alt = k; ZL.forEach((z, i) => C[z] && C[z].slice(z0[i]).forEach(q => { q.alt = k; })); L.push(G); G.nodes = pz; return G; },
    // ねらう線: 別ルート G の割合 a〜b / もとの道の、床 A の v0 から 床 B の v1 まで
    on(G, a, b) { line(G); const n = Math.max(2, Math.ceil((b - a) * G.total / 2)); return Array.from({ length: n + 1 }, (_, i) => pathAt(G, G.total * (a + (b - a) * i / n)).p); },
    main(A, B) { const s0 = onLine(C, ...at(A)).s, s1 = onLine(C, ...at(B)).s, n = Math.max(2, Math.ceil((s1 - s0) / 2)); return Array.from({ length: n + 1 }, (_, i) => pathAt(C, s0 + (s1 - s0) * i / n).p); },
    // 大砲: 場所 p と ボタン b（[床, 先へ, 右へ]）、ねらいが行き来する線 P。まわりに、ぶつかる台
    can(p, b, P, o = {}) { const m = at(p), t = at(b), i = T.sig(); (C.btns = C.btns || []).push({ x: t[0], y: t[1], z: t[2], a: b[0].a || 0, r: 1, i, cd: 3.6 }); const l = P.reduce((a, q, j) => j ? a + Math.hypot(q[0] - P[j - 1][0], q[2] - P[j - 1][2]) : 0, 0); C.cans.push({ x: m[0], y: m[1], z: m[2], i, P, T: Math.max(4, l / 3.6), ph: R(), r: 2.3, sw: 0, look: "toy", ...o }); if (typeof p[0] === "object") C.blocks.push({ ...box(p[0], p[1] - 0.6, p[2], 1.2, 1.3, 1.5), look: "can" }); return i; },
    // ボタンだけ（開く床・岩ころがし用）。返り値 = 合図の番号
    btn(b, i = T.sig(), cd = 4.2) { const t = at(b); (C.btns = C.btns || []).push({ x: t[0], y: t[1], z: t[2], a: b[0].a || 0, r: 1, i, cd }); return i; },
    // 岩ころがし: 合図で、道すじ P の上を転がり落ちる
    bold(i, P, o = {}) { C.bolds.push({ i, P: P.map(at), sp: 11, r: 1.25, look: "rock", ...o }); } };
  return X;
}

// ---------- ステージごとの別ルート ----------
const ROUTES = {
  hammer(X) {
    const { L, q, C, R, T } = X, slope = X.after(0), belt = X.after(3), giant = X.after(5);
    const A = X.route([q(0), 7, -9], [q(1), 6, -7.5], [[0.3, -9, 2.4], [0.72, -9.5, 1.4, 7]], [L.ledges({ w: 5 }), L.move({ side: 0, up: 0.9 }), L.beam(1.8, 2)]);
    const B = X.route([q(2), 20, 7.5], [q(4), 5, 8.5], [[0.24, 8, 3, 6], [0.62, 9, 3.4, 7]], [L.ledges({ w: 4.6 }), L.swing({ dir: "f" }), L.cliff({ w: 5 })]);
    const D = X.route([q(5), 7, -8.5], [q(7), 4, -6], [[0.36, -9, 1.6, 6], [0.7, -8, 1.4, 6]], [L.cliff({ w: 5 }), L.hop({ g: 2.2, big: 1 }), L.move({ side: 1.6, up: 0.5 })]);
    X.can([A.nodes[1], 5.8, 2.6], [A.nodes[1], 2, 1.8], X.main([slope, 8, 0], [slope, 29, 0]), { sw: 4.5 }); X.can([q(0), 11.4, 7.6], [q(0), 8.4, 5.6], X.on(A, 0.2, 0.8));
    X.can([B.nodes[1], 1.4, 2.5], [B.nodes[1], 5, -1.8], X.main([belt, 5, 0], [belt, 28, 0]), { sw: 2 }); X.can([q(3), 7.6, -5.4], [q(3), 7.4, 4.4], X.on(B, 0.2, 0.62));
    X.can([D.nodes[0], 1.2, -2.1], [D.nodes[0], 4.4, 1.6], X.main([giant, 9, 0], [giant, 37, 0]), { sw: 5 }); X.can([q(5), 10, 7.4], [q(5), 7, 6], X.on(D, 0.3, 0.75));
  },
  wind(X) {
    const { L, q } = X;
    const A = X.route([q(1), 6.4, -3.6], [q(3), 4, -3.6], [[0.34, -6, 1.6], [0.68, -11, 2.4]], [L.ledges({ w: 4.6 }), L.swing({ dir: "s" }), L.lift()]);
    const B = X.route([q(4), 3, 3.6], [q(6), 3, 3.6], [[0.3, 7, 1.4], [0.68, 8, 2.6]], [L.lift(), L.windy(2.8), L.move({ side: 1.8 })]);
    const D = X.route([q(7), 7, -3.6], [q(9), 2.4, -3.6], [[0.2, -7, 5, 5], [0.72, -10, 2]], [L.cliff({ w: 4.6 }), L.zip(), L.hop({ g: 2.2 })]);
    X.can([A.nodes[1], 1.2, 2], [A.nodes[1], 4.6, -1.8], X.way(2, 12, 3, -4), { look: "hay" }); X.can([q(2), 10.4, 3.2], [q(2), 7, 3], X.on(A, 0.3, 0.75), { look: "hay" });
    X.can([B.nodes[0], 1.2, 2.1], [B.nodes[0], 4.4, -1.6], X.way(4, 14, 5, -4), { look: "hay", sw: 2.6 }); X.can([q(5), 7.6, 3.4], [q(5), 4, 3.2], X.on(B, 0.3, 0.8), { look: "hay" });
    X.can([D.nodes[1], 4.8, 2.1], [D.nodes[1], 1.6, 1.4], X.way(7, 14, 8, -3), { look: "hay", sw: 1 });
  },
  press(X) {
    const { L, q } = X, D = X.near([0, 0, 30], p => p.len > 30), G = X.near([76, 18, 48], p => p.len > 30), h1 = X.T.sig(), h2 = X.T.sig();
    const A = X.route([q(0), 10, 5.2], [q(1), 4, 6.2], [[0.34, 6.6, 2.7], [0.72, 6, 2.7]], [L.cliff({ w: 4.4 }), L.hatch(h1), L.slide(4.4)]);
    const B = X.route([q(2), 12, -5.8], [q(4), 3, 5.8], [[0.32, 6.4, 1.4, 5], [0.7, 6.4, 1.4, 5]], [L.move({ up: 0.7, side: 0, w: 3.8 }), L.press(4.2), L.blink({ w: 3.8 })]);
    const E = X.route([q(5), 12.4, 5], [q(6), 3, -6], [[0.27, -10, 5.4, 7], [0.66, -10, 4, 7]], [L.cliff({ w: 5 }), L.road(4.6, { belt: -2 }, (r, T) => { T.press(r, r.len * 0.3, 0, 4.2, { len: 3, T: 3 }); T.press(r, r.len * 0.72, 0, 4.2, { len: 3, T: 2.8 }); }), L.move({ side: 1.6 })]);
    const F = X.route([q(7), 13.4, -2], [q(9), 21, 4.2], [[0.3, 6.4, 1.2, 6], [0.7, 7.4, 1.2, 6]], [L.hop({ w: 3.2 }), L.hatch(h2), L.swing({ dir: "f" })]);
    X.can([A.nodes[1], 1.2, 2], [A.nodes[1], 4.6, -1.6], X.main([D, 4, 0], [D, 30, 0]), { look: "crate", sw: 2.4 }); X.btn([D, 30.6, 3.2], h1);
    X.can([B.nodes[0], 1, 1.5], [B.nodes[0], 3.9, -1], X.way(3, 6, 4, -6), { look: "crate", sw: 2 }); X.can([q(4), 11.6, -5.4], [q(4), 7.5, -5], X.on(B, 0.2, 0.8), { look: "crate" });
    X.can([E.nodes[0], 1.2, -2.4], [E.nodes[0], 4.8, 1.8], X.way(5, 14, 6, -8), { look: "crate", sw: 1.6 }); X.can([q(6), 11.8, 5.4], [q(6), 8, 5], X.on(E, 0.3, 0.8), { look: "crate" });
    X.can([F.nodes[1], 1.2, 2], [F.nodes[1], 4.6, -1.4], X.main([G, 3, 0], [G, 30, 0]), { look: "crate", sw: 2.6 }); X.btn([G, 24.4, -3.6], h2);
  },
  swing(X) {
    const { L, q } = X, slope = X.near([70, -6, 128], p => p.len > 25);
    const A = X.route([q(3), 4, 6.2], [q(5), 3, 7.6], [[0.3, 10, 3.4], [0.68, 9, 3.2]], [L.cliff({ w: 5 }), L.swing({ dir: "s" }), L.ledges({ w: 4.6 })]);
    const B = X.route([q(5), 3, -7.8], [q(7), 3, -6], [[0.2, -7, 2.6], [0.74, -8, 1.6]], [L.hop({ w: 2.8 }), L.zip(), L.beam(1.5, 2)]);
    const D = X.route([q(9), 9.6, 7.6], [q(11), 4, 6], [[0.24, 8, 2.6], [0.5, 9, 3, 6], [0.78, 9, 1.6]], [L.cliff({ w: 5 }), L.blink(), L.ledges({ w: 4.4 }), L.swing({ dir: "f" })]);
    X.can([A.nodes[1], 1.2, 2.1], [A.nodes[1], 4.6, -1.6], X.main([slope, 4, 0], [slope, 29, 0]), { look: "gem", sw: 2.4 }); X.can([q(5), 3.4, 4.6], [q(5), 3.2, 1.2], X.on(A, 0.25, 0.8), { look: "gem" });
    X.can([B.nodes[0], 1.2, -2], [B.nodes[0], 4.6, 1.4], X.way(5, 6, 6, -4), { look: "gem", sw: 5 });
    X.can([D.nodes[2], 1.2, 2], [D.nodes[2], 4.6, -1.6], X.way(10, 5, 11, -5), { look: "gem", sw: 5 }); X.can([q(10), 3.2, -7.2], [q(10), 3.2, -4], X.on(D, 0.2, 0.75), { look: "gem" });
  },
  ruins(X) {
    const { L, q } = X, up = X.near([0, 2.4, 28], p => p.len > 28), Z = X.near([0, 8, 232], p => p.len > 45);
    const A = X.route([q(0), 10, 5.2], [q(2), 5, 11.6], [[0.32, 8.4, 3], [0.68, 6, 3]], [L.ledges({ w: 4.4 }), L.beam(1.6, 2), L.hop({ w: 2.8 })]);
    const B = X.route([q(3), 11, 20.6], [q(6), 5, 5.6], [[0.34, 6, 4.4, 6], [0.72, 7.4, 2.6, 6]], [L.cliff({ w: 5 }), L.road(5, { rail: true }), L.ledges({ w: 4.4 })]);
    const D = X.route([q(6), 9.6, -5.6], [q(7), 3, -4.4], [[0.18, -6, 1.6, 6], [0.72, -10, 3, 6]], [L.hop({ w: 3 }), L.zip(), L.crumb()]);
    X.can([A.nodes[1], 1.2, 2], [A.nodes[1], 4.6, -1.6], X.main([up, 3, 0], [up, 29, 0]), { look: "stone", sw: 1.6 }); X.can([q(1), 9.6, 4.6], [q(1), 6, 4.2], X.on(A, 0.25, 0.8), { look: "stone" });
    X.can([B.nodes[1], 1.2, 2], [B.nodes[1], 4.6, -1.4], X.way(3, 14, 6, 0), { look: "stone", sw: 3 }); { const a = B.path, i = X.btn([q(5), 4.2, 8.2]), P = X.on(B, 0.3, 0.78).reverse(); void a; X.bold(i, P, { look: "rock", sp: 9 }); }
    X.can([D.nodes[0], 1.2, -2], [D.nodes[0], 4.6, 1.4], X.main([Z, 8, 0], [Z, 44, 0]), { look: "stone", sw: 3.4 });
  },
  logs(X) {
    const { L, q } = X;
    const A = X.route([q(1), 3, -4.6], [q(2), 5, -4], [[0.36, -9, 3.4], [0.72, -13, 2]], [L.logs(), L.slide(4.4), L.logs({ s: 7 })]);
    const B = X.route([q(3), 6, -4.6], [q(4), 3, -4.6], [[0.3, -7, 1.6], [0.68, -8, 2]], [L.swing({ dir: "s" }), L.logs({ s: 8, sp: -2 }), L.hop({ w: 3 })]);
    const D = X.route([q(4), 7, 4.4], [q(5), 2, 6], [[0.3, 7, 2.6], [0.7, 6.4, 3]], [L.ledges({ w: 4.4 }), L.beam(1.5, 2), L.slide(4)]);
    X.can([A.nodes[0], 1.2, -2], [A.nodes[0], 4.6, 1.4], X.way(1, 6, 1, 32), { look: "acorn", sw: 3.4 });
    X.can([B.nodes[0], 1.2, -2], [B.nodes[0], 4.6, 1.4], X.way(3, 9, 4, -26), { look: "acorn", sw: 1 }); X.can([q(4), 1.2, 4], [q(4), 4, 2.6], X.on(B, 0.3, 0.8), { look: "acorn" });
    X.can([D.nodes[1], 1.2, 2], [D.nodes[1], 4.6, -1.4], X.way(4, 10, 5, -6), { look: "acorn", sw: 2.6 }); X.can([q(5), 7.8, 5.4], [q(5), 7.6, 2], X.on(D, 0.2, 0.75), { look: "acorn" });
  },
  kinoko(X) {
    const { L, q } = X;
    const A = X.route([q(7), 24, 3.4], X.rim(8, 128), [[0.36, 3, 1.5, 6], [0.72, -2, 3, 6]], [L.zip(), L.hop({ s: 2.8, w: 3.2, g: 1.6 }), L.slide(4.4)]);
    const B = X.route(X.rim(8, 62), X.rim(10, 118), [[0.32, 11, 1.4, 6], [0.7, 11, 1.4, 6]], [L.mush(), L.beam(1.7, 2), L.mush({ side: 1.4 })]);
    X.can([A.nodes[1], 1.2, 2], [A.nodes[1], 4.6, -1.4], X.way(7, 60, 8, -10), { look: "spore", sw: 2.6 });
    X.can([B.nodes[0], 1.2, 2], [B.nodes[0], 4.6, -1.4], X.way(8, 6, 9, -4), { look: "spore" }); X.can([B.nodes[1], 1.2, 2], [B.nodes[1], 4.6, -1.4], X.way(9, 5, 10, -4), { look: "spore", sw: 1.6 });
  },
  moon(X) {
    const { L } = X;
    const A = X.route(X.rim(3, -90), X.rim(4, -100), [[0.16, -12, 1.4], [0.5, -17, 2, 7], [0.84, -12, 1.4]], [L.hop({ g: 2.6 }), L.swing({ dir: "s" }), L.move({ side: 1.6 }), L.hop({ g: 2.6 })]);
    const B = X.route(X.rim(7, -90), X.rim(9, -100), [[0.16, -13, 1.4], [0.5, -18, 2, 7], [0.84, -13, 1.4]], [L.hop({ g: 2.6 }), L.beam(1.6, 2), L.swing({ dir: "f" }), L.hop({ g: 2.6 })]);
    X.can([A.nodes[1], 1.4, -2.4], [A.nodes[1], 5.4, 1.8], X.way(3, 5, 4, -4), { look: "star" }); X.can([B.nodes[1], 1.4, -2.4], [B.nodes[1], 5.4, 1.8], X.way(8, 2, 8, 24), { look: "star", sw: 2.8 });
  },
  jungle(X) {
    const { L, q } = X;
    const A = X.route([q(1), 3, 6.4], [q(2), 3, 6.2], [[0.3, 13, 2.4, 6], [0.7, 12, 2.6, 6]], [L.ledges({ w: 4.6 }), L.swing({ dir: "s" }), L.hop({ s: 3.2, w: 3.6, g: 1.8, z: 0.6 })]);
    const B = X.route([q(2), 9.4, 6.2], [q(3), 4, 6.2], [[0.3, 4, 7, 6], [0.7, 4, 7.4, 6]], [L.cliff({ w: 5 }), L.beam(1.6, 2), L.slide(4.4)]);
    const D = X.route([q(4), 5, -5.2], [q(6), 3, -6.2], [[0.3, -3, 1.6, 6], [0.68, -3, 2.4, 6]], [L.swing({ dir: "s" }), L.logs({ s: 8 }), L.move({ side: 1.6 })]);
    X.can([A.nodes[0], 1.2, 2], [A.nodes[0], 4.6, -1.4], X.way(1, 18, 2, -6), { look: "coco" }); X.can([q(2), 10, -5.8], [q(2), 6.4, -5], X.on(A, 0.3, 0.8), { look: "coco" });
    X.can([B.nodes[0], 1.2, 2], [B.nodes[0], 4.6, -1.4], X.way(2, 16, 3, -8), { look: "coco", sw: 3 });
    X.can([D.nodes[1], 1.2, -2], [D.nodes[1], 4.6, 1.4], X.way(5, 11, 6, -5), { look: "coco" }); X.can([q(5), 9.6, 4.4], [q(5), 5, 4], X.on(D, 0.25, 0.8), { look: "coco" });
  },
  roof(X) {   // レールの曲がりの内がわ: 屋根から屋根へ。大砲は、レールの出口と、さいごのビルの前をねらう
    const { L, q } = X;
    const A = X.route([q(3), 14.4, 4.6], [q(4), 5, 6.4], [[0.3, 3, 0.4, 7], [0.66, 5, 0.4, 7]], [L.hop({ s: 4.4, w: 4.4, g: 2.4, z: 0.6 }), L.swing({ dir: "s" }), L.slide(4.2)]);
    X.can([A.nodes[1], 1.4, 2.2], [A.nodes[1], 5, -1.6], X.way(4, 5, 5, -2), { look: "pipe", sw: 3 }); X.can([q(4), 10.6, -5.4], [q(4), 6.6, -4.4], X.on(A, 0.2, 0.7), { look: "pipe" });
    X.can([q(5), 9.6, -6.4], [q(5), 5.6, -6], X.way(5, 12, 6, -4), { look: "pipe" });
  },
  dam(X) {   // 大波の来る てっぺんの、内がわ: 波は来ないが、足場が細い
    const { L, q } = X;
    const A = X.route([q(3), 10.6, 5.2], [q(4), 3, 4.8], [[0.32, 3, 1.4, 6], [0.68, 3, 1.4, 6]], [L.beam(1.5, 2), L.move({ side: 1.4 }), L.beam(1.5, 2)]);
    const B = X.route([q(4), 9.6, 4.8], [q(5), 3, 4.6], [[0.5, 3, 1.6, 6]], [L.swing({ dir: "s" }), L.hop({ s: 3.4, w: 3.4, g: 2, z: 0.5 })]);
    X.can([A.nodes[1], 1.2, 2], [A.nodes[1], 4.6, -1.4], X.way(3, 16, 4, -8), { look: "water", sw: 2 }); X.can([q(4), 9.4, -4.4], [q(4), 5.6, -4], X.on(B, 0.2, 0.8), { look: "water" });
    X.can([B.nodes[0], 1.2, 2], [B.nodes[0], 4.6, -1.4], X.way(4, 14, 5, -8), { look: "water", sw: 2 });
  },
  owl(X) {   // 止まっていなければいけない人の所へ、どんぐりの玉を落とす
    const { q } = X;
    X.can([q(2), 8.6, 5.6], [q(2), 5, 5.2], X.way(2, 12, 3, -6), { look: "acorn", sw: 5 }); X.can([q(5), 10.6, 6.6], [q(5), 6.6, 6.4], X.way(5, 20, 5, 60), { look: "acorn", sw: 6 });
  },
  kitchen(X) {
    const { L, q } = X;
    const A = X.route([q(1), 9.6, 4], [q(2), 2, 6.4], [[0.24, 13, 2.4, 6], [0.72, 10, 2.4, 6]], [L.ledges({ w: 4.4 }), L.beam(1.6, 2), L.hop({ w: 3 })]);
    const B = X.route([q(2), 8, 6.4], [q(3), 2.4, 6], [[0.3, 8, 2, 6], [0.7, 8, 2.4, 6]], [L.move({ up: 0.8, side: 0 }), L.tilt(), L.swing({ dir: "s" })]);
    X.can([A.nodes[1], 1.2, 2], [A.nodes[1], 4.6, -1.4], X.way(1, 12, 2, -4), { look: "tomato", sw: 4.6 }); X.can([q(2), 8.4, -6], [q(2), 5, -5], X.on(B, 0.2, 0.8), { look: "tomato" });
    X.can([B.nodes[0], 1.2, 2], [B.nodes[0], 4.6, -1.4], X.way(2, 12, 3, -4), { look: "tomato", sw: 3.4 }); X.can([q(1), 2, 5.4], [q(1), 5.4, 4.4], X.on(A, 0.2, 0.8), { look: "tomato" });
  },
  seesaw(X) {
    const { L, q, C } = X, N = C.net;
    const A = X.route([q(9), 9.2, -5.8], [q(11), 4, -4], [[0.34, -7, 2, 6], [0.7, -7, 2.4, 6]], [L.tilt(), L.hop({ w: 3 }), L.tilt({ u: 0 })]);
    X.can([A.nodes[0], 1.2, 2], [A.nodes[0], 4.6, -1.4], X.way(9, 10, 10, -3), { look: "toy", sw: 2 }); X.can([q(10), 5.6, 3.6], [q(10), 5.4, 0.8], X.on(A, 0.2, 0.8), { look: "toy" });
    for (const k of [0, 2]) { const I = N[2][k].q, m = (r, i) => N[r][i].m; X.can([I, 4.6, k ? -2 : 2], [I, 1.2, k ? 1.6 : -1.6], [m(3, k ? 0 : 1), m(4, 1), m(5, k ? 0 : 1), m(6, k ? 0 : 2)], { look: "toy" }); }
  },
};
export function routes(T, C) {
  C.cans = []; C.bolds = []; const F = ROUTES[C.kind], L = []; if (!F) return; F(tools(T, C, L)); if (!L.length) return;
  for (const A of L) { line(A); A.s0 = onLine(C, ...A.S).s; A.s1 = onLine(C, ...A.E).s; const X = A.path.map(p => p[0]), Z = A.path.map(p => p[2]), m = 12; A.bx = [Math.min(...X) - m, Math.max(...X) + m, Math.min(...Z) - m, Math.max(...Z) + m]; } C.alts = L;
}
// 試験用: i 番目の別ルートを通る道にした、うつし（自動の人は、もとの道しか知らないため）
export function viaAlt(C, i) { const A = C.alts[i], V = Object.assign(Object.create(Object.getPrototypeOf(C)), C), P = []; C.path.forEach((p, j) => { if (C.cum[j] < A.s0 - 0.1) P.push(p); }); P.push(...A.path); C.path.forEach((p, j) => { if (C.cum[j] > A.s1 + 0.1) P.push(p); }); V.path = P; V.alts = null; line(V); V.goalS = V.total - (C.total - C.goalS); V.cps = C.cps.filter(k => k.s < A.s0 + 1 || k.s > A.s1 - 1).map(k => ({ ...k, s: onLine(V, ...k.p).s })); V.wy = null; V.via = i + 1; V.viaS = [A.s0, A.s0 + A.total]; return V; }

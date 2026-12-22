// 障害物レース（仮）: 動きと当たり判定（画面なしで動く。three.js は使わない）
// - しかけの位置は「レースの時計 t」だけで決まる（足しこみをしない）。オンラインでは時計と seed を合わせるだけでそろう
// - 当たり判定の大きさと速さは、どのキャラも同じ
// 単位は m と秒。y が上。向き a のとき、前 = (sin a, cos a)、右 = (-cos a, sin a)
export const DT = 1 / 120;
export const P = {
  R: 0.4, H: 1.35, LOW: 0.8,          // 当たり判定（立っているとき / ダイブ・ころび中の高さ）
  RUN: 6.6, ACC: 46, DEC: 40, AIR: 17,  // 走る速さ、加速、止まる力、空中での効き
  G: 23, JUMP: 8.4, COYOTE: 0.1, BUF: 0.13, STEP: 0.32,
  DIVE: 8.8, DIVE_UP: 3.2, DIVE_AIR: 2.3, SLIDE: 0.36, UP: 0.24,
  TUMBLE: 0.95, SAFE: 0.8, OUT: 1.5, DROP: 6, LIMIT: 90,
};
export const HAMMER = { L: 8.2, R: 0.9, HALF: 0.45, SHAFT: 0.17, CLEAR: 0.3 };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const fwd = a => [Math.sin(a), Math.cos(a)], rgt = a => [-Math.cos(a), Math.sin(a)];
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }

// ---------- コース ----------
export function hammerHill(seed = 1) {
  const C = { name: "ハンマー坂", seed, limit: P.LIMIT, pieces: [], hammers: [], spins: [], coins: [], cps: [], path: [], marks: [] }, rnd = rng(seed);
  const c = { x: 0, y: 0, z: 0, a: 0 };
  const pos = (q, v, u = 0, h = 0) => { const f = fwd(q.a), r = rgt(q.a); return [q.x + f[0] * v + r[0] * u, q.y + q.dy * v / q.len + h, q.z + f[1] * v + r[1] * u]; };
  const go = (len, dy) => { const f = fwd(c.a); c.x += f[0] * len; c.z += f[1] * len; c.y += dy; };
  const road = (len, dy, w, o = {}) => {
    const q = Object.assign({ x: c.x, y: c.y, z: c.z, a: c.a, len, dy, w, th: 1.2, kind: dy ? "slope" : "flat" }, o); C.pieces.push(q); C.path.push([c.x, c.y, c.z]); go(len, dy);
    if (o.rail) for (const k of [-1, 1]) { const r = pos(q, 0, k * (w / 2 - 0.2), 0.55); C.pieces.push({ x: r[0], y: r[1], z: r[2], a: q.a, len, dy, w: 0.4, th: 1.2, kind: "rail" }); }
    return q;
  };
  const turn = (q, deg) => { const m = pos(q, q.len / 2); C.path.push(m); const e = [c.x, c.y, c.z]; c.a += deg * Math.PI / 180; [c.x, c.y, c.z] = m; go(q.w / 2, 0); return e; };
  const cp = (q, v, u = 0, a = q.a) => { C.cps.push({ p: pos(q, v, u), a, w: Math.min(q.w - 2, 7) }); };
  const coin = (q, v, u, big) => { const p = pos(q, v, u, big ? 1.0 : 0.7); C.coins.push({ p, v: big ? 5 : 1 }); };
  // 横ふり（道を横切る）/ along = 縦ふり（道にそってふる。坂にまっすぐ立てる）
  const hammer = (q, v, o) => {
    const k = q.dy / q.len, s = Math.hypot(1, k), f = fwd(q.a), r = rgt(q.a), g = pos(q, v, o.u || 0), al = o.along, n = al ? [-f[0] * k / s, 1 / s, -f[1] * k / s] : [0, 1, 0], d = al ? [f[0] / s, k / s, f[1] / s] : [r[0], 0, r[1]], h = HAMMER.L + HAMMER.R + HAMMER.CLEAR;
    C.hammers.push({ p: [g[0] + n[0] * h, g[1] + n[1] * h, g[2] + n[2] * h], n, d, a: q.a, along: !!al, A: o.A, w: 2 * Math.PI / o.T, ph: o.ph, road: q, v, u: o.u || 0 });
    C.marks.push({ q, v, u: o.u || 0, w: al ? 2.4 : q.w - (q.rail ? 0.8 : 0), len: al ? 5.6 : 2.4 });
  };
  const spin = (q, v, o) => { const g = pos(q, v); C.spins.push({ p: g, w: o.w, ph: o.ph, arms: o.arms, R: o.R, pole: 0.45, h: 2 }); };
  const tau = Math.PI * 2, base = rnd() * tau;

  // 1. スタート
  const st = road(13, 0, 12); C.startLine = 9.5; C.start = { q: st, v: 6.2 }; cp(st, 6.2);
  // 2. はじめの坂: 横ふり3つ。手すりつきで練習
  const A = road(31, 6, 9, { rail: true });
  [[8, 3.6], [16.5, 3.4], [25, 3.2]].forEach(([v, T], i) => { hammer(A, v, { A: 0.6, T, ph: base + i * 1.9 + rnd() * 1.2 }); coin(A, v, [2.9, -2.9, 2.9][i]); });   // コインは左右に散らす（まっすぐ走ると取れない）
  // 3. 踊り場: 低い棒（跳びこえる）
  const B = road(15, 0, 13); cp(B, 1.2);
  spin(B, 8.6, { R: 5.3, w: 1.45, ph: rnd() * tau, arms: [{ a: 0, h: 0.5 }, { a: Math.PI, h: 0.5 }] });
  for (let i = 0; i < 4; i++) coin(B, 8.6 + Math.cos(i * tau / 4 + 0.785) * 1.35, Math.sin(i * tau / 4 + 0.785) * 1.35);
  // 4. 手すりのない坂: だんだん速く
  const D = road(28, 5.4, 8); cp(D, 1.2);
  [[8, 3.1], [15, 2.9], [22.5, 2.6]].forEach(([v, T], i) => hammer(D, v, { A: 0.58, T, ph: base + 1 + i * 2.3 + rnd() * 1.4 }));
  coin(D, 8, -2.8); coin(D, 15, 2.8); coin(D, 22.5, -2.6, true);
  // 5. 曲がり角: 低い棒と高い棒（高い棒はダイブでくぐる）
  const E = road(15, 0, 15); cp(E, 1.2);
  spin(E, 7.5, { R: 5.6, w: -1.3, ph: rnd() * tau, arms: [{ a: 0, h: 0.5 }, { a: Math.PI, h: 0.5 }, { a: Math.PI / 2, h: 1.34, high: 1 }] });
  for (let i = 0; i < 4; i++) coin(E, 7.5 + Math.cos(i * tau / 4 + 0.785) * 1.35, Math.sin(i * tau / 4 + 0.785) * 1.35);
  turn(E, 90);
  // 6. とび石: ハンマーの間を跳んで渡る
  const S0 = road(4, 0, 8); cp(S0, 1.6); c.stones = 1;
  const q1 = (go(2.3, 0.35), road(3.6, 0, 5, { kind: "stone" })), q2 = (go(2.4, 0.35), road(3.8, 0, 5, { kind: "stone" })), q3 = (go(2.4, 0.35), road(3.6, 0, 5, { kind: "stone" }));
  hammer(q1, 1.8, { A: 0.55, T: 3.2, ph: base + rnd() * tau }); coin(q1, 1.8, -1.8);
  hammer(q3, 1.8, { A: 0.55, T: 2.9, ph: base + rnd() * tau }); coin(q3, 1.8, 1.8);
  go(2.3, 0.35);
  // 7. ひと息
  const F = road(12, 0, 12); turn(F, -90); 
  // 8. 最後の坂: 横ふり3つの波 → 縦ふり3連（空いている列を選ぶ）
  const G = road(42, 9.5, 8.4); cp(G, 1.2);
  const wv = rnd() * tau; [9, 15.5, 22].forEach((v, i) => hammer(G, v, { A: 0.58, T: 2.8, ph: wv - i * 1.35 }));
  const lv = rnd() * tau; [-2.75, 0, 2.75].forEach((u, i) => hammer(G, 33, { u, along: true, A: 0.6, T: 2.7, ph: lv + i * tau / 3 })); coin(G, 33, 2.75, true);
  // 9. ゴール
  const Z = road(16, 0, 14); C.path.push([c.x, c.y, c.z]); C.goal = { q: Z, v: 4.5 };
  // 道のり
  C.cum = [0]; for (let i = 1; i < C.path.length; i++) { const a = C.path[i - 1], b = C.path[i]; C.cum.push(C.cum[i - 1] + Math.hypot(b[0] - a[0], b[2] - a[2])); }
  C.total = C.cum[C.cum.length - 1]; C.goalS = C.total - (Z.len - C.goal.v); C.startS = 6.2; C.cps.forEach(k => k.s = progress(C, k.p[0], k.p[1], k.p[2]).s);
  C.coinTotal = C.coins.reduce((s, k) => s + k.v, 0); C.pos = pos; for (const q of C.pieces) { q.f = fwd(q.a); q.r = rgt(q.a); }
  return C;
}
// いちばん近い道の上の点 → 進んだ距離
export function progress(C, x, y, z) {
  let best = 1e9, s = 0, py = 0;
  for (let i = 1; i < C.path.length; i++) { const a = C.path[i - 1], b = C.path[i], dx = b[0] - a[0], dz = b[2] - a[2], l2 = dx * dx + dz * dz; if (l2 < 1e-6) continue; const t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / l2, 0, 1), qx = a[0] + dx * t, qy = a[1] + (b[1] - a[1]) * t, qz = a[2] + dz * t, d = (x - qx) ** 2 + (z - qz) ** 2 + ((y - qy) * 0.5) ** 2; if (d < best) { best = d; s = C.cum[i - 1] + Math.sqrt(l2) * t; py = qy; } }
  return { s, y: py };
}
export function pathAt(C, s) { s = clamp(s, 0, C.total); let i = 1; while (i < C.cum.length - 1 && C.cum[i] < s) i++; const a = C.path[i - 1], b = C.path[i], l = C.cum[i] - C.cum[i - 1] || 1, t = (s - C.cum[i - 1]) / l; return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], a: Math.atan2(b[0] - a[0], b[2] - a[2]), k: (b[1] - a[1]) / l }; }

// ---------- しかけ（時計 t だけで決まる） ----------
export const hammerAngle = (h, t) => h.A * Math.sin(h.w * t + h.ph);
export const spinAngle = (s, t) => s.w * t + s.ph;
// カプセル: a, b = 両はし、va, vb = そこの速さ、r = 太さ
export function movers(C, t, out = []) {
  out.length = 0;
  C.hammers.forEach((h, i) => {
    const q = hammerAngle(h, t), w = h.A * h.w * Math.cos(h.w * t + h.ph), s = Math.sin(q), c = Math.cos(q), L = HAMMER.L, e = HAMMER.HALF, { p, n, d } = h;
    const tan = [d[0] * c + n[0] * s, d[1] * c + n[1] * s, d[2] * c + n[2] * s], dn = [d[0] * s - n[0] * c, d[1] * s - n[1] * c, d[2] * s - n[2] * c];
    const at = (l, k) => [p[0] + dn[0] * l + tan[0] * k, p[1] + dn[1] * l + tan[1] * k, p[2] + dn[2] * l + tan[2] * k], ve = (l, k) => [w * (tan[0] * l - dn[0] * k), w * (tan[1] * l - dn[1] * k), w * (tan[2] * l - dn[2] * k)];
    out.push({ k: "hammer", i, a: at(L, -e), b: at(L, e), va: ve(L, -e), vb: ve(L, e), r: HAMMER.R });
    out.push({ k: "shaft", i, a: at(L * 0.35, 0), b: at(L - 0.6, 0), va: ve(L * 0.35, 0), vb: ve(L - 0.6, 0), r: HAMMER.SHAFT });
  });
  C.spins.forEach((s, i) => { const q = spinAngle(s, t); for (const m of s.arms) { const a = q + m.a, x = Math.sin(a), z = Math.cos(a), at = l => [s.p[0] + x * l, s.p[1] + m.h, s.p[2] + z * l], ve = l => [s.w * z * l, 0, -s.w * x * l]; out.push({ k: "bar", i, a: at(0.3), b: at(s.R), va: ve(0.3), vb: ve(s.R), r: 0.22 }); } });
  return out;
}
// 線分どうしの一番近い所
function closest(p1, q1, p2, q2) {
  const d1 = [q1[0] - p1[0], q1[1] - p1[1], q1[2] - p1[2]], d2 = [q2[0] - p2[0], q2[1] - p2[1], q2[2] - p2[2]], r = [p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r); let s, t;
  if (a < 1e-9) { s = 0; t = clamp(f / e, 0, 1); } else { const c = dot(d1, r), b = dot(d1, d2), den = a * e - b * b; s = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0.5; t = (b * s + f) / e; if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); } }
  return [s, t];
}

// ---------- 人 ----------
export function newPlayer(C, slot = 0) {
  const p = { slot, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, st: "run", stT: 0, ground: true, slope: null, coy: 0, jb: 0, db: 0, dived: false, safe: 0, cp: 0, s: 0, maxS: 0, got: new Set(), coins: 0, hits: 0, falls: 0, fin: 0, dist: 0, ev: [], tumbleK: 1 };
  toCp(C, p, 0); return p;
}
const SLOT = [0, -1, 1, -2, 2, -3, 3, -4];
function toCp(C, p, i) { const k = C.cps[i], r = rgt(k.a), u = SLOT[p.slot % 8] * Math.min(1.25, k.w / 8); p.x = k.p[0] + r[0] * u; p.z = k.p[2] + r[1] * u; p.y = k.p[1]; p.vx = p.vy = p.vz = 0; p.yaw = k.a; p.st = "run"; p.stT = 0; p.ground = true; p.s = k.s; }
const local = (q, x, z) => { const dx = x - q.x, dz = z - q.z; return [dx * q.f[0] + dz * q.f[1], dx * q.r[0] + dz * q.r[1]]; };
// 足もとの床（y + step より下でいちばん高いもの）
export function floorAt(C, x, z, y, m = 0.12) { let best = null; for (const q of C.pieces) { const [v, u] = local(q, x, z); if (v < -m || v > q.len + m || Math.abs(u) > q.w / 2 + m) continue; const h = q.y + q.dy * clamp(v, 0, q.len) / q.len; if (h <= y && (!best || h > best.h)) best = { h, q }; } return best; }
const _mv = [];
export function step(C, p, inp, t, dt = DT, mv) {
  if (p.st === "out") { p.stT += dt; if (p.stT >= P.OUT) { toCp(C, p, p.cp); p.safe = P.SAFE; p.ev.push({ e: "back" }); } return p; }
  mv = mv || movers(C, t, _mv);
  p.stT += dt; p.safe = Math.max(0, p.safe - dt); p.jb = inp.jump ? P.BUF : Math.max(0, p.jb - dt); p.db = inp.dive ? P.BUF : Math.max(0, p.db - dt); p.coy = p.ground ? P.COYOTE : Math.max(0, p.coy - dt);
  let mx = inp.x || 0, mz = inp.z || 0; const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
  const free = p.st === "run", lying = p.st === "dive" || p.st === "slide" || p.st === "tumble";
  // 横の動き
  if (free) {
    let sp = P.RUN; if (p.ground && p.slope) sp *= 1 - 0.35 * clamp((mx * p.slope.f[0] + mz * p.slope.f[1]) * p.slope.dy / p.slope.len, -0.3, 0.6);
    const tx = mx * sp - p.vx, tz = mz * sp - p.vz, d = Math.hypot(tx, tz), a = (p.ground ? (ml > 0.05 ? P.ACC : P.DEC) : (ml > 0.05 ? P.AIR : 4)) * dt; if (d > 0) { const k = Math.min(1, a / d); p.vx += tx * k; p.vz += tz * k; }
    if (ml > 0.1) { let da = Math.atan2(mx, mz) - p.yaw; da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI; p.yaw += clamp(da, -15 * dt, 15 * dt); }
    if (p.jb > 0 && p.coy > 0) { p.vy = P.JUMP; p.ground = false; p.coy = p.jb = 0; p.ev.push({ e: "jump" }); }
    else if (p.db > 0 && !p.dived) { if (ml > 0.2) p.yaw = Math.atan2(mx, mz); const f = fwd(p.yaw), sp2 = P.DIVE; p.vy = p.ground ? P.DIVE_UP : Math.max(Math.min(p.vy, P.DIVE_AIR), P.DIVE_AIR); p.vx = f[0] * sp2; p.vz = f[1] * sp2; p.ground = false; p.dived = true; p.coy = p.jb = p.db = 0; p.st = "dive"; p.stT = 0; p.ev.push({ e: "dive" }); }
  } else if (p.ground) {
    const fr = p.st === "slide" ? 17 : p.st === "up" ? 30 : 9, v = Math.hypot(p.vx, p.vz), k = v > 0 ? Math.max(0, 1 - fr * dt / v) : 0; p.vx *= k; p.vz *= k;
    if (p.st === "tumble" && p.slope) { const g = P.G * 0.62 * p.slope.dy / p.slope.len; p.vx -= p.slope.f[0] * g * dt; p.vz -= p.slope.f[1] * g * dt; }
  }
  // 進める
  const h0 = p.ground; if (!p.ground) p.vy = Math.max(p.vy - P.G * dt, -26);
  p.x += p.vx * dt; p.z += p.vz * dt; p.y += (p.ground ? 0 : p.vy) * dt; if (p.ground) p.dist += Math.hypot(p.vx, p.vz) * dt;
  walls(C, p, lying);
  hitMovers(p, mv, lying);
  if (p.st === "out") return p;
  // 床
  const fl = floorAt(C, p.x, p.z, p.y + P.STEP);
  if (h0 && p.ground) { if (fl && fl.h >= p.y - 0.35) { p.y = fl.h; p.slope = fl.q.dy ? fl.q : null; } else { p.ground = false; p.vy = 0; p.slope = null; } }
  else if (fl) { const rise = fl.q.dy ? (p.vx * fl.q.f[0] + p.vz * fl.q.f[1]) * fl.q.dy / fl.q.len : 0; if (p.y <= fl.h && p.vy <= rise + 0.01) land(p, fl); }
  // 状態の進み
  if (p.st === "dive" && p.ground) { p.st = "slide"; p.stT = 0; }
  if (p.st === "slide" && p.stT > P.SLIDE) { p.st = "up"; p.stT = 0; }
  if (p.st === "tumble" && p.ground && p.stT > P.TUMBLE * p.tumbleK) { p.st = "up"; p.stT = 0; p.safe = P.SAFE; }
  if (p.st === "up" && p.stT > P.UP) { p.st = "run"; p.stT = 0; }
  // 進んだ距離・コイン・チェックポイント・落下・ゴール
  const g = progress(C, p.x, p.y, p.z); p.s = g.s; p.maxS = Math.max(p.maxS, g.s);
  if (p.ground) for (let i = p.cp + 1; i < C.cps.length; i++) if (g.s >= C.cps[i].s - 0.5) { p.cp = i; p.ev.push({ e: "cp", i }); }
  C.coins.forEach((k, i) => { if (!p.got.has(i)) { const dy = k.p[1] - (p.y + 0.6), r = k.v > 1 ? 1.15 : 0.9; if ((k.p[0] - p.x) ** 2 + (k.p[2] - p.z) ** 2 + dy * dy < r * r) { p.got.add(i); p.coins += k.v; p.ev.push({ e: "coin", i, v: k.v }); } } });
  if (p.y < g.y - P.DROP) { p.st = "out"; p.stT = 0; p.falls++; p.ev.push({ e: "fall" }); }
  if (!p.fin && g.s >= C.goalS && p.y > g.y - 0.3) { p.fin = Math.max(t, 0.001); p.ev.push({ e: "goal" }); }
  return p;
}
function land(p, fl) { const v = p.vy; p.y = fl.h; p.vy = 0; p.ground = true; p.dived = false; p.slope = fl.q.dy ? fl.q : null; if (v < -3) p.ev.push({ e: "land", v: -v }); if (p.st === "tumble" && v < -4) { p.ground = false; p.vy = -v * 0.32; } }
function walls(C, p, lying) {
  const H = lying ? P.LOW : P.H;
  for (const q of C.pieces) { const [v, u] = local(q, p.x, p.z), hw = q.w / 2; if (v < -P.R || v > q.len + P.R || Math.abs(u) > hw + P.R) continue; const cv = clamp(v, 0, q.len), top = q.y + q.dy * cv / q.len; if (top <= p.y + P.STEP || top - q.th >= p.y + H) continue;
    if (p.y < top - q.th * 0.5 && v > 0 && v < q.len && Math.abs(u) < hw - 0.3 && p.vy > 0) { p.vy = 0; p.y = Math.min(p.y, top - q.th - H); continue; }   // 下から頭をぶつけた
    let nv = 0, nu = 0; const dv = v < q.len / 2 ? v + P.R : q.len + P.R - v, du = hw + P.R - Math.abs(u); if (du <= dv) nu = Math.sign(u || 1) * du; else nv = (v < q.len / 2 ? -1 : 1) * dv;
    const px = q.f[0] * nv + q.r[0] * nu, pz = q.f[1] * nv + q.r[1] * nu, l = Math.hypot(px, pz) || 1; p.x += px; p.z += pz; const vn = (p.vx * px + p.vz * pz) / l; if (vn < 0) { const b = p.st === "tumble" ? 1.35 : 1; p.vx -= px / l * vn * b; p.vz -= pz / l * vn * b; } }
  if (p.gate) { const [v] = local(p.gate.q, p.x, p.z); if (v > p.gate.v - P.R) { const k = p.gate.v - P.R - v; p.x += p.gate.q.f[0] * k; p.z += p.gate.q.f[1] * k; } }   // スタート前の柵
  for (const s of C.spins) { const dx = p.x - s.p[0], dz = p.z - s.p[2], d = Math.hypot(dx, dz), m = s.pole + P.R; if (d < m && p.y < s.p[1] + s.h && p.y > s.p[1] - 1) { const k = d > 1e-4 ? (m - d) / d : 0; p.x += d > 1e-4 ? dx * k : m; p.z += dz * k; const n = d > 1e-4 ? [dx / d, dz / d] : [1, 0], vn = p.vx * n[0] + p.vz * n[1]; if (vn < 0) { p.vx -= n[0] * vn; p.vz -= n[1] * vn; } } }
}
function hitMovers(p, mv, lying) {
  const H = lying ? P.LOW : P.H;
  for (const m of mv) {
    const R = m.r + P.R; if (Math.min(m.a[0], m.b[0]) - R > p.x || Math.max(m.a[0], m.b[0]) + R < p.x || Math.min(m.a[2], m.b[2]) - R > p.z || Math.max(m.a[2], m.b[2]) + R < p.z || Math.min(m.a[1], m.b[1]) - R > p.y + H || Math.max(m.a[1], m.b[1]) + R < p.y) continue;
    const a = [p.x, p.y + P.R, p.z], b = [p.x, p.y + Math.max(P.R + 0.001, H - P.R), p.z], [s, u] = closest(a, b, m.a, m.b), mx = i => m.a[i] + (m.b[i] - m.a[i]) * u, dx = p.x - mx(0), dy = a[1] + (b[1] - a[1]) * s - mx(1), dz = p.z - mx(2), d = Math.hypot(dx, dy, dz); if (d >= R || d < 1e-6) continue;
    const n = [dx / d, dy / d, dz / d], vo = [0, 1, 2].map(i => m.va[i] + (m.vb[i] - m.va[i]) * u), push = R - d, vn = vo[0] * n[0] + vo[1] * n[1] + vo[2] * n[2];
    p.x += n[0] * push; p.z += n[2] * push; if (n[1] > 0.3 || (!p.ground && n[1] < 0)) p.y += n[1] * push;
    if (vn > 1.4 && p.st !== "tumble" && p.safe <= 0) {   // ふっとぶ: しかけの進む向きへ
      let hx = vo[0] + n[0] * vn * 0.6, hz = vo[2] + n[2] * vn * 0.6; const l = Math.hypot(hx, hz) || 1, big = m.k !== "bar", sp = big ? clamp(Math.hypot(...vo) * 0.95, 6.5, 11) : clamp(Math.hypot(...vo) * 0.9, 4.5, 7.5); hx /= l; hz /= l;
      p.vx = hx * sp; p.vz = hz * sp; p.vy = big ? 5.6 : 4.8; p.ground = false; p.slope = null; p.st = "tumble"; p.stT = 0; p.dived = false; p.yaw = Math.atan2(-hx, -hz); p.hits++; p.ev.push({ e: "hit", k: m.k, i: m.i, v: Math.hypot(...vo) });
    } else {   // おされるだけ
      const rel = (p.vx - vo[0]) * n[0] + (p.vy - vo[1]) * n[1] * (p.ground ? 0 : 1) + (p.vz - vo[2]) * n[2]; if (rel < 0) { p.vx -= n[0] * rel; p.vz -= n[2] * rel; if (!p.ground) p.vy -= n[1] * rel; }
      if (n[1] > 0.6 && !p.ground) { p.coy = P.COYOTE; p.dived = false; }
    }
  }
}
// 画面がわで使う: 時間切れまでの残り
export const clone = p => Object.assign({}, p, { got: new Set(p.got), ev: [] });

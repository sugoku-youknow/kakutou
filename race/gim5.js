// v=22 で足した、しかけの「動き」（画面なしで動く）。見た目は parts5.js
// 決まりは gim3.js と同じ: 場所は「時計 t と seed」と「合図」C.sig だけで決める。step() の中では C を書きかえず、p.ev に入れる
//   C.kicks = はじく三角（スリングショット）{ q 台, P:[[v,u]…] かどの並び, hot:[はじく辺の番号], h, pow }
//   C.drops = 倒れる的 { i 合図, b 板（C.blocks の中）}: さわると 0.3 秒後に倒れ、しばらくして また立つ
//   C.rolls の b.pb = ピンボールの玉の道（ballRun で作る。台の物に当たって はね返る）
import { P, fwd, rgt, posOf } from "./sim.js"; import { begin, endMove } from "./moves.js";
import { lastSig, polyAt } from "./gim3.js";
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mod1 = v => v - Math.floor(v), sm = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
export const LISTS5 = ["kicks", "drops", "guns", "bolds"], DROP = { DELAY: 0.3, DN: 0.14, UP: 7, H: 1.75 };

export function gim5Init(C) {
  for (const k of LISTS5) C[k] = C[k] || []; for (const d of C.drops) d.by = d.b.y; C.hats = C.pieces.filter(q => q.hat); for (const b of C.bolds) { b.cum = [0]; for (let j = 1; j < b.P.length; j++) b.cum.push(b.cum[j - 1] + Math.hypot(...[0, 1, 2].map(k => b.P[j][k] - b.P[j - 1][k]))); b.len = b.cum[b.cum.length - 1]; }
  if (C.drops.length || C.hats.length) C.dyn = true; C.g5 = C.hats.length > 0 || LISTS5.some(k => C[k].length); C.g5t = C.kicks.length > 0 || C.drops.length > 0; C.guns.forEach((k, i) => { k.i = i; gunSet(C, k); });
}
// 的: 0 = 立っている、1 = 倒れている。warn = もうすぐ立つ
export function dropAt(C, d, t) { const e = t - lastSig(C, d.i, t) - DROP.DELAY; return { k: e < 0 || e > DROP.UP + 0.3 ? 0 : e < DROP.DN ? e / DROP.DN : e < DROP.UP ? 1 : 1 - (e - DROP.UP) / 0.3, hit: e > -DROP.DELAY && e < 0, warn: e > DROP.UP - 0.8 && e < DROP.UP }; }
export function gim5Parts(C, t) { for (const d of C.drops) d.b.y = d.by - dropAt(C, d, t).k * DROP.H; for (const q of C.hats) q.off = hatAt(C, q, t).k > 0.5; }

// ---------- 壁のあと: はじく三角・的 ----------
export function gim5Touch(C, p, t) {
  for (let i = 0; i < C.kicks.length; i++) {
    const K = C.kicks[i], q = K.q, dx = p.x - q.x, dz = p.z - q.z, v = dx * q.f[0] + dz * q.f[1], u = dx * q.r[0] + dz * q.r[1], R = K.box; if (v < R[0] || v > R[1] || u < R[2] || u > R[3]) continue; const y = q.y + q.dy * v / q.len; if (p.y > y + K.h || p.y < y - 1) continue;
    let b = null, bd = 1e9, ins = true; const n = K.P.length; for (let j = 0; j < n; j++) { const A = K.P[j], B = K.P[(j + 1) % n], ev = B[0] - A[0], eu = B[1] - A[1], l = Math.hypot(ev, eu), nv = eu / l * K.cw, nu = -ev / l * K.cw, s = (v - A[0]) * nv + (u - A[1]) * nu, e = clamp(((v - A[0]) * ev + (u - A[1]) * eu) / (l * l), 0, 1), cv = A[0] + ev * e, cu = A[1] + eu * e, d = Math.hypot(v - cv, u - cu); if (s > 0) ins = false; if (d < bd) { bd = d; b = { j, nv, nu, cv, cu, e }; } }
    if (!ins && bd >= P.R) continue; const nv = ins ? b.nv : (v - b.cv) / (bd || 1), nu = ins ? b.nu : (u - b.cu) / (bd || 1), m = ins ? bd + P.R : P.R - bd, nx = q.f[0] * nv + q.r[0] * nu, nz = q.f[1] * nv + q.r[1] * nu; p.x += nx * m; p.z += nz * m; const vn = p.vx * nx + p.vz * nz;
    if (!K.hot.includes(b.j) || vn > 1 || p.bmp > 0 || t < 0 || t > C.tEnd) { if (vn < 0) { p.vx -= nx * vn; p.vz -= nz * vn; } continue; }
    const tx = p.vx - nx * vn, tz = p.vz - nz * vn, k = K.pow || 10.5; p.vx = nx * k + tx * 0.4; p.vz = nz * k + tz * 0.4; p.vy = p.st === "tumble" ? Math.max(p.vy, 3) : 4.4; p.ground = false; p.slope = p.sf = null; p.coy = 0; p.bmp = 0.14; if (p.st === "dive" || p.st === "slide" || p.st === "up") { p.st = "run"; p.stT = 0; } p.dived = false; p.ev.push({ e: "boing", i, b: 2 });
  }
  if (t > 0 && t < C.tEnd) for (const d of C.drops) { const b = d.b; if (Math.abs(b.y - d.by) > 0.05) continue; const dx = p.x - b.x, dz = p.z - b.z; if (dx * dx + dz * dz > 9 || p.y > b.y || p.y < b.y - b.th) continue; const v = dx * b.f[0] + dz * b.f[1], u = dx * b.r[0] + dz * b.r[1]; if (v < -P.R - 0.08 || v > b.len + P.R + 0.08 || Math.abs(u) > b.w / 2 + 0.1 || t - lastSig(C, d.i, t) < DROP.UP + DROP.DELAY + 0.3) continue; const s = v < b.len / 2 ? -1 : 1; p.vx = b.f[0] * s * 5.5; p.vz = b.f[1] * s * 5.5; if (p.st !== "tumble") p.vy = 3; p.ground = false; p.slope = p.sf = null; p.ev.push({ e: "sig", i: d.i, t, k: "drop" }); }
}

// ---------- ピンボールの玉 ----------
// 台の中の計算は、台の座標（v = 上へ、u = 右へ）の + − × ÷ √ だけで行い、はね返るたびに 0.1mm に丸める（どの機械でも、まったく同じ道になる）
// B = { W 横はばの半分, seg:[[v,u,v2,u2,はじく速さ]…], cir:[[v,u,r,はじく速さ,番号]…] }。返り値 = 0.05 秒ごとの場所。つまったら null
const STEP = 0.05, r4 = x => Math.round(x * 1e4) / 1e4;
export function ballRun(B, v, u, vv, vu, r = 0.9, end = 2.6) {
  const V = [v], U = [u], D = [0], hits = [], dt = STEP / 4; let d = 0, slow = 0;
  for (let n = 1; n < 1100; n++) {
    const v0 = v, u0 = u; for (let k = 0; k < 4; k++) {
      vv -= 5.6 * dt; vv *= 1 - 0.32 * dt; vu *= 1 - 0.32 * dt; v += vv * dt; u += vu * dt; let b = false;
      const hit = (nv, nu, m, pow, i) => { v += nv * m; u += nu * m; const q = vv * nv + vu * nu; if (q >= 0) return; const to = pow ? Math.max(pow, -q * 0.7) : -q * 0.62; vv += nv * (to - q); vu += nu * (to - q); b = true; if (pow) hits.push([n * STEP, i]); };
      if (u > B.W - r) hit(0, -1, u - B.W + r); else if (u < r - B.W) hit(0, 1, r - B.W - u);
      for (const c of B.cir) { const a = v - c[0], e = u - c[1], m = c[2] + r, q = a * a + e * e; if (q < m * m) { const l = Math.sqrt(q) || 1; hit(a / l, e / l, m - l, c[3], c[4]); } }
      for (const s of B.seg) { const m = r + (s[5] ?? 0.3); if ((v > s[0] + m && v > s[2] + m) || (v < s[0] - m && v < s[2] - m)) continue; const ev = s[2] - s[0], eu = s[3] - s[1], e = clamp(((v - s[0]) * ev + (u - s[1]) * eu) / (ev * ev + eu * eu), 0, 1), a = v - s[0] - ev * e, c = u - s[1] - eu * e, q = a * a + c * c; if (q < m * m) { const l = Math.sqrt(q) || 1; hit(a / l, c / l, m - l, s[4], s[6]); } }
      if (b) { v = r4(v); u = r4(u); vv = r4(vv); vu = r4(vu); }
    }
    const l = Math.sqrt((v - v0) * (v - v0) + (u - u0) * (u - u0)); d += l; slow = l < 0.03 ? slow + 1 : 0; if (slow > 16) return null; V.push(v); U.push(u); D.push(d); if (v < end) return { V, U, D, hits, dur: n * STEP };
  }
  return null;
}
export function pbAt(b, t) { const { V, U, D, dur } = b.pb, e = mod1(t / b.T + b.ph) * b.T, j = Math.min(V.length - 2, Math.floor(e / STEP)), f = Math.min(1, e / STEP - j), v = V[j] + (V[j + 1] - V[j]) * f, u = U[j] + (U[j + 1] - U[j]) * f, k = Math.max(0, Math.min(1, e / 0.4, (dur - e) / 0.35)), q = b.q, sv = (V[j + 1] - V[j]) / STEP, su = (U[j + 1] - U[j]) / STEP; return { on: k > 0.02, k, d: D[j] + (D[j + 1] - D[j]) * f, u, vu: su, h: Math.atan2(su, -sv), e, p: posOf(q, v, u, b.r * k), v: [q.f[0] * sv + q.r[0] * su, q.dy / q.len * sv, q.f[1] * sv + q.r[1] * su] }; }

// ---------- 開く床・岩ころがし（合図 = 敵の道にあるボタン） ----------
//   床の q.hat = 開く床 { i, d おくれ }: ふるえてから開き、しばらくして もどる
//   C.bolds = 岩ころがし { i, P 道すじ, sp, r, look }: ふるえてから、道すじを転がる
export const HATCH = { W: 0.55, BACK: 2.7 }, BOLD = { W: 0.7 };
export function hatAt(C, q, t) { const e = t - lastSig(C, q.hat.i, t) - q.hat.d; return { k: e < HATCH.W ? 0 : e < HATCH.W + 0.18 ? (e - HATCH.W) / 0.18 : e < HATCH.BACK ? 1 : Math.max(0, 1 - (e - HATCH.BACK) / 0.3), warn: e > 0 && e < HATCH.W }; }
export function boldAt(C, b, t) { const e = t - lastSig(C, b.i, t) - BOLD.W, d = e * b.sp; return e < 0 ? { wait: 1, warn: e > -BOLD.W, d: 0 } : d > b.len ? { wait: 1, warn: false, d: 0, back: Math.min(1, (d - b.len) / b.sp / 0.8) } : { on: 1, d, k: Math.min(1, (b.len - d) / 1.2) }; }
export function gim5Mov(C, t, out) {
  C.bolds.forEach((b, i) => { const s = boldAt(C, b, t); if (!s.on) return; const g = polyAt(b, s.d), p = [g.p[0], g.p[1] + b.r * s.k, g.p[2]], v = [g.f[0] * b.sp, 0, g.f[1] * b.sp]; out.push({ k: "bold", i, a: p, b: p, va: v, vb: v, r: b.r * s.k, big: 1 }); });
}

// ---------- 乗る大砲（2026-12-28）: 火薬（お店の品物 pow1）を持っている人が さわると乗りこみ、ずっと先の旗まで飛ぶ ----------
//   C.guns = { x,y,z 台, to 着く旗の番号（周回コースは、周ごとの番号をならべる）, h 山なりの高さ（なければ自動）, look }
//   乗っている間の状態: gun = 筒の中（HOP 秒で とび乗り、FU 秒 導火線）、shot = 飛んでいる。道のり p.s は、飛んだ割合で進める（下の道に近づいても、とばない）
export const GUN = { HOP: 0.38, FU: 0.95, R: 1.75, LEN: 1.62, PIV: 1.22 };
function gunSet(C, k) { k.to = [].concat(k.to); const c = C.cps[k.to[0]], cr = rgt(c.a), L = k.L = { x: c.p[0] + cr[0] * (k.lu || 0), y: c.p[1], z: c.p[2] + cr[1] * (k.lu || 0), a: c.a }, dx = L.x - k.x, dz = L.z - k.z, d = Math.hypot(dx, dz), y0 = k.y + GUN.PIV; k.a = Math.atan2(dx, dz); k.d = d; k.T = clamp(1 + d / 42, 1.7, 3.3); k.H = k.h ?? clamp(6 + d * 0.13, 9, 20); k.el = clamp(Math.atan2((L.y - y0 + 4 * k.H) / k.T, d / k.T), 0.6, 1.25); const f = fwd(k.a), m = GUN.LEN * Math.cos(k.el); k.M = [k.x + f[0] * m, y0 + GUN.LEN * Math.sin(k.el), k.z + f[1] * m]; k.S = [k.x + f[0] * m * 0.72, y0 + GUN.LEN * Math.sin(k.el) - 0.98, k.z + f[1] * m * 0.72]; }
// 飛ぶ道の、割合 e の所（足もと）
export function gunPath(k, e) { const a = k.S, b = k.L; return [a[0] + (b.x - a[0]) * e, a[1] + (b.y - a[1]) * e + 4 * k.H * e * (1 - e), a[2] + (b.z - a[2]) * e]; }
export const gunTo = (C, p, k) => k.to.find(j => C.cps[j] && C.cps[j].s > p.s + 15) ?? -1;
export function gunTouch(C, p, t) {
  if (t <= 0 || t >= C.tEnd || p.fin || p.wcd > 0 || !(p.st === "run" || p.st === "dive" || p.st === "slide" || p.st === "up")) return false;
  for (const k of C.guns) { if ((p.x - k.x) ** 2 + (p.z - k.z) ** 2 > GUN.R * GUN.R || p.y < k.y - 0.6 || p.y > k.y + 2.6) continue; const j = gunTo(C, p, k); if (j < 0) continue;
    if (!(p.pow > 0)) { if (t > p.gnt) { p.gnt = t + 1.4; p.ev.push({ e: "nogun", i: k.i }); } return false; }
    p.pow--; begin(p, "gun", { k: "gun", G: k, j, f0: [p.x, p.y, p.z], s0: p.s, s1: C.cps[j].s }); p.flat = 0; p.ev.push({ e: "gun", i: k.i }); return true; }
  return false;
}
export function gunStep(C, p, t, dt) {
  const k = p.mvk, G = k.G, S = G.S; p.safe = Math.max(p.safe, 0.3); p.yaw += clamp((d => d - Math.round(d / TAU) * TAU)(G.a - p.yaw), -14 * dt, 14 * dt);
  if (p.st === "gun") {
    const e = Math.min(1, p.stT / GUN.HOP), w = sm(e); p.x = k.f0[0] + (S[0] - k.f0[0]) * w; p.z = k.f0[2] + (S[2] - k.f0[2]) * w; p.y = k.f0[1] + (S[1] - k.f0[1]) * w + 4 * 1.3 * e * (1 - e); p.vx = p.vy = p.vz = 0; p.s = k.s0;
    if (p.stT >= GUN.HOP + GUN.FU) { p.st = "shot"; p.stT = 0; p.yaw = G.a; p.ev.push({ e: "shot", i: G.i }); } return true;
  }
  const e = Math.min(1, p.stT / G.T), q = gunPath(G, e), L = G.L; p.vx = (L.x - S[0]) / G.T; p.vz = (L.z - S[2]) / G.T; p.vy = (L.y - S[1] + 4 * G.H * (1 - 2 * e)) / G.T; const r = rgt(L.a), u = ((p.slot % 4) - 1.5) * 0.5; p.x = q[0] + r[0] * u * e; p.y = q[1]; p.z = q[2] + r[1] * u * e; p.s = k.s0 + (k.s1 - k.s0) * e; if (e < 1) return true;   // 着く所は、番号ごとに少し横へずらす
  const f = fwd(L.a), v = C.drive ? 9 : 3; endMove(p); p.x = L.x + r[0] * u; p.z = L.z + r[1] * u; p.y = L.y + 0.05; p.vx = f[0] * v; p.vz = f[1] * v; p.vy = -3; p.yaw = L.a; p.safe = 1.2; p.wcd = 0.5; p.s = k.s1; p.rt = 0; p.gy = p.gh = L.y; p.ev.push({ e: "gland", i: G.i }); return true;
}

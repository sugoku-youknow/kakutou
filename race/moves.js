// つかみ・よじ登り・はしご・ロープすべり・土管・エモート・投げた物（画面なしで動く。sim.js の step から呼ばれる）
//   C.lads = はしご { x,y0,z 足もと, a 登る人の向き, w はば, y1 上の高さ }
//   C.zips = ロープ { a:[x,y,z], b:[x,y,z] }（手でつかむ所の高さ）
//   C.pipes = 土管 { x,y,z,r 入り口, to:{ x,y,z,a,v 前へ,vy 上へ }, T くぐる秒 }
//   C.area = 投げた物が広がった所 { id,by,k: stk ねばねば / slp つるつる / smk けむり, lv, T 投げた時刻, fx,fy,fz 投げた所, x,y,z, r, dur }
// p.mvk = いましている動き（よじ登りなど）。p.gt = つかんでいる相手の番号 + 1、p.held = つかまれている間
import { P, fwd, rgt, local, floorAt, posOf } from "./sim.js"; import { M3 } from "./gim3.js"; import { M4 } from "./gim4.js"; import { gunStep } from "./gim5.js";
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, HANG = 1.72, NOG = new Set(["rail", "blk", "fan", "whl", "roller", "crumb"]);
export const HOLDS = ["lads", "zips", "pipes"], AREA_FLY = 0.62;
export const EM_T = [0, 2.6, 3, 2.6, 5.2, 4.9, 4.5, 4.6, 4.32, 3.2, 5.2];   // エモートの長さ（秒）。番号・長さは ../ykg-emote.js の LIST と同じにする
export const LAD_V = 3.3, REACH = 1.9, HOLD_T = 1.2;
// ---------- つかんでいる間: 2人のスティックの向きを足した方向へ、同じ速さでいっしょに動く ----------
// wsh = 自分が進みたい向き（1バイト: 上 5 ビット = 向き 32、下 3 ビット = 強さ 0〜1.4）。通信でもこのまま送り、どちらの画面でも同じ数で足し算する
// ONE = 片方だけが前へ倒したときの速さ（ふつうの 4 割）、BOTH = 2人とも同じ向きのときの速さ（9 割）。反対向きなら止まる
export const TIE = { D: 0.92, ONE: 0.4, BOTH: 0.9, JUMP: 0.75 };
const TIE_P = Math.log2(TIE.BOTH / TIE.ONE);
// つかむ人の立つ所: 真後ろや真正面だと、カメラから2人が重なって見えないので、ななめに並ぶ（足場の無い側へは出ない）。返すのは、相手への向き
function side(C, p, b) {
  const TAU = Math.PI * 2, wrap = a => a - Math.round(a / TAU) * TAU, a0 = Math.atan2(b.x - p.x, b.z - p.z), back = Math.abs(wrap(a0 - b.yaw)) > Math.PI / 2, ax = b.yaw + (back ? Math.PI : 0), r = wrap(a0 - ax), s0 = Math.abs(r) > 0.03 ? Math.sign(r) : p.pid % 2 ? 1 : -1; if (Math.abs(r) >= 0.9) return a0;
  for (const s of [s0, -s0]) { const a = ax + s * 0.9, f = fwd(a), ok = k => { const h = floorAt(C, b.x - f[0] * TIE.D * k, b.z - f[1] * TIE.D * k, b.y + 0.6, 0); return h && Math.abs(h.h - b.y) < 0.5; }; if (ok(1) && ok(1.35)) return a; }
  return a0;
}
export const wishPack = (x, z) => { const m = Math.min(7, Math.round(Math.hypot(x, z) * 5)); return m ? (Math.round(Math.atan2(x, z) / (Math.PI * 2) * 32 + 64) & 31) << 3 | m : 0; };
export const wishVec = w => { const m = (w & 7) / 5, a = (w >> 3) / 32 * Math.PI * 2; return [Math.sin(a) * m, Math.cos(a) * m]; };
const newest = o => o.nw || o, tied = n => n.lk ?? !!n.tw;   // nw = いちばん新しく届いた記録（画面に出している少し前の位置ではなく）
// つながっている相手（p.tw）との足し算。返す { x, z, l } = 進む向き、f = 速さ。p.cx, cz = 2人のならびを保つための、わずかな寄せ
export function tie(p, wx, wz, t) {
  const o = p.tw, n = newest(o), me = !!p.gt; p.wsh = wishPack(wx, wz); if (p.ground && t - p.jf > 0.7 && !n.ground && n.vy > 2 && n.vy < P.JUMP * 0.85) p.jb = P.BUF;   // 相手が跳んだら、つられていっしょに跳ぶ
  const a = wishVec(p.wsh); let b;
  if (tied(n)) b = wishVec(n.wsh || 0); else { const v = Math.hypot(n.vx, n.vz), k = v > P.RUN ? 1 / v : 1 / P.RUN; b = [n.vx * k, n.vz * k]; }   // まだ相手に伝わっていない間は、相手の動きから向きを読む
  let x = a[0] + b[0], z = a[1] + b[1]; const s = Math.hypot(x, z), l = Math.min(1, s); if (s > 0.05) { x *= l / s; z *= l / s; } else x = z = 0;
  const g = fwd(me ? p.yaw : n.yaw), d = me ? -TIE.D : TIE.D, age = o.nw ? clamp(t - n.T, 0, 0.3) : 0, ex = n.x + n.vx * age + g[0] * d - p.x, ez = n.z + n.vz * age + g[1] * d - p.z, e = Math.hypot(ex, ez), c = e > 1e-4 ? Math.min(5, e * 4.5) / e : 0; p.cx = ex * c; p.cz = ez * c;
  const back = l > 0.05 ? -(ex * x + ez * z) / l : 0;   // 相手が壁などで止まっているときは、自分だけ先へ行かない
  return { x, z, l, f: l > 0.05 ? TIE.ONE * s ** TIE_P / l * (1 - clamp((back - 0.5) / 0.5, 0, 1)) : TIE.ONE };
}
// シールド: 当たる物を、決まった回数だけ受け止める
export function guard(p) { if (!(p.sh > 0)) return false; p.sh--; p.safe = 1.1; p.ev.push({ e: "shield", n: p.sh }); return true; }
export function endMove(p) { p.mvk = null; p.st = "run"; p.stT = 0; p.dived = p.air2 = false; p.coy = 0; }
export const begin = (p, st, k) => { p.mvk = k; p.st = st; p.stT = 0; p.vx = p.vy = p.vz = 0; p.ground = false; p.slope = p.sf = null; p.sld = 0; p.dived = p.air2 = false; p.gt = 0; p.grab = false; p.em &= 240; p.ice = 0; p.ev.push({ e: "hold", k: st }); return true; };

// ふちに手がとどくか: 目の前の床の上のふちをさがす
export function ledge(C, p) {
  const F = fwd(p.yaw); let b = null, bd = 1e9;
  for (const q of C.pieces) {
    if (q.off || q.rc || q.nog || NOG.has(q.kind) || (p.x - q.x) ** 2 + (p.z - q.z) ** 2 > q.rr + 3) continue; const [v, u] = local(q, p.x, p.z), hw = q.w / 2, dv = Math.max(-v, v - q.len), du = Math.abs(u) - hw, d = Math.max(dv, du); if (d > 0.8 || d < -0.35 || Math.min(dv, du) > 0.1) continue;
    const cv = clamp(v, 0, q.len), h = q.y + q.dy * cv / q.len, up = h - p.y; if (up < 0.35 || up > REACH || d >= bd) continue; const n = dv > du ? (v < q.len / 2 ? 1 : -1) : 0, m = n ? 0 : (u > 0 ? -1 : 1), ix = q.f[0] * n + q.r[0] * m, iz = q.f[1] * n + q.r[1] * m; if (ix * F[0] + iz * F[1] < 0.35) continue;
    const tv = clamp(v, 0.5, q.len - 0.5), tu = clamp(u, -hw + 0.5, hw - 0.5), T = posOf(q, tv, tu), fl = floorAt(C, T[0], T[2], T[1] + 0.9, 0); if (!fl || Math.abs(fl.h - T[1]) > 0.3) continue; b = { q, v: tv, u: tu }; bd = d;
  }
  return b;
}
// ---------- がけつかまり: 落ちかけたとき、手のとどく所にふちがあれば、ひとりでにつかまって、よじ登る ----------
// 下が奈落（3m より深い）の所だけ。ふちから 0.35m 落ちてから効く（わざと下りる・跳びおりるときは、スティックが外を向いているのでつかまらない）
// ころんでいる・つかまれている・にせものの床から落ちたときは、つかまれない。登るつかむボタン（ledge）のほうが、早くて遠くまでとどく
export const BRINK = { LO: 0.35, HI: 1.7, D: 1.05, H: 1.46, OUT: 0.42, GO: 0.2, WAIT: 0.75, T: 0.5 };
// ふちの今の場所 { e ふちの点, n 内がわの向き, T 立つ所 }
function rim(k) {
  if (k.dq) { const q = k.dq, s = Math.sin(k.A), c = Math.cos(k.A), r = q.R - 0.6; return { e: [q.x + s * q.R, q.y, q.z + c * q.R], n: [-s, -c], T: [q.x + s * r, q.y, q.z + c * r] }; }
  if (k.q) return { e: posOf(k.q, k.ev, k.eu), n: [k.q.f[0] * k.nv + k.q.r[0] * k.nu, k.q.f[1] * k.nv + k.q.r[1] * k.nu], T: posOf(k.q, k.v, k.u) }; return { e: k.e, n: k.n, T: k.to };
}
function brink(C, p) {
  let b = null, bd = BRINK.D; const up = h => h - p.y >= BRINK.LO && h - p.y <= BRINK.HI;
  for (const q of C.pieces) {
    if (q.off || q.rc || q.nog || q.run || q.w < 0.7 || NOG.has(q.kind) || (p.x - q.x) ** 2 + (p.z - q.z) ** 2 > q.rr + 3) continue; const [v, u] = local(q, p.x, p.z), hw = q.w / 2, dv = Math.max(-v, v - q.len), du = Math.abs(u) - hw, d = Math.max(dv, du); if (d > bd || d < -0.1 || Math.min(dv, du) > 0.05) continue;
    const cv = clamp(v, 0, q.len), h = q.y + q.dy * cv / q.len; if (!up(h)) continue; const nv = dv > du ? (v < q.len / 2 ? 1 : -1) : 0, nu = nv ? 0 : u > 0 ? -1 : 1, m = Math.min(0.5, q.len / 2), tv = clamp(v, m, q.len - m), tu = clamp(u, Math.min(0, 0.55 - hw), Math.max(0, hw - 0.55)), T = posOf(q, tv, tu), fl = floorAt(C, T[0], T[2], T[1] + 0.9, 0); if (!fl || Math.abs(fl.h - T[1]) > 0.3) continue;
    b = { q, v: tv, u: tu, ev: nv ? (nv > 0 ? 0 : q.len) : cv, eu: nu ? -nu * hw : clamp(u, -hw, hw), nv, nu }; bd = d;
  }
  for (const q of C.discs) { if (q.off || q.nog || q.mush || q.fanhub || q.R < 0.9 || !up(q.y)) continue; const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) - q.R; if (d > bd || d < -0.1) continue; b = { dq: q, A: Math.atan2(dx, dz) }; bd = d; }
  return b || (C.brink ? C.brink(p, up, BRINK.D) : null);
}
export function catchEdge(C, p, mx, mz, ml, t) {
  if (p.ground || p.vy >= 0 || p.wcd > 0 || p.fin || p.held || p.tw || p.wat !== null || t <= 0 || C.ride || (p.sf0 && p.sf0.nolg && !p.sf0.kind)) return false; const b = brink(C, p); if (!b) return false; const { e, n } = rim(b), dot = ml > 0.3 ? (mx * n[0] + mz * n[1]) / Math.min(1, ml) : 0; if (dot < -0.4) return false;
  if (p.st === "dive") { const F = fwd(p.yaw); if (F[0] * n[0] + F[1] * n[1] < 0.3) return false; } const fl = floorAt(C, p.x, p.z, p.y + 0.3); if (fl && p.y - fl.h < 3) return false;
  return begin(p, "edge", { k: "edge", ...b, n: [...n], from: [p.x - e[0] + n[0] * BRINK.OUT, p.y - e[1] + BRINK.H, p.z - e[2] + n[1] * BRINK.OUT], o: 0 });
}
// つかまっている間に、しかけが当たったら、はらい落とされる
function swat(p, mv, n) { if (!mv || p.safe > 0) return false; for (const m of mv) { if (m.soft) continue; const c = [0, 1, 2].map(i => [p.x, p.y + 0.7, p.z][i] - m.a[i]), d = [0, 1, 2].map(i => m.b[i] - m.a[i]), l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], e = l > 1e-6 ? clamp((c[0] * d[0] + c[1] * d[1] + c[2] * d[2]) / l, 0, 1) : 0; if ((c[0] - d[0] * e) ** 2 + (c[1] - d[1] * e) ** 2 + (c[2] - d[2] * e) ** 2 > (m.r + 0.42) ** 2) continue; if (guard(p)) return false; endMove(p); p.st = "tumble"; p.vx = -n[0] * 5; p.vz = -n[1] * 5; p.vy = 3; p.wcd = 0.5; p.hits++; p.ev.push({ e: "hit", k: m.k, i: m.i, v: 6 }); return true; } return false; }
function hang(C, p, k, inp, mx, mz, t, dt, mv) {
  if ((k.q && k.q.off) || (k.dq && k.dq.off)) { endMove(p); p.wcd = 0.4; return false; } if (k.dq && k.dq.dw && t < C.tEnd) k.A += k.dq.dw * dt; const { e, n } = rim(k), a = 1 - sm(p.stT / 0.14); k.n = n; p.x = e[0] - n[0] * BRINK.OUT + k.from[0] * a; p.z = e[2] - n[1] * BRINK.OUT + k.from[2] * a; p.y = e[1] - BRINK.H + k.from[1] * a; p.vx = p.vy = p.vz = 0; let d = Math.atan2(n[0], n[1]) - p.yaw; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; p.yaw += clamp(d, -16 * dt, 16 * dt);
  if (swat(p, mv, n)) return false; const w = mx * n[0] + mz * n[1]; k.o = w < -0.5 ? k.o + dt : 0; if (k.o > 0.25) { endMove(p); p.vx = -n[0] * 2.4; p.vz = -n[1] * 2.4; p.wcd = 0.8; p.ev.push({ e: "letgo" }); return false; }
  if (inp.jump) k.j = 1; if (p.stT > BRINK.WAIT || (p.stT > BRINK.GO && (k.j || w > 0.3))) { const { T } = rim(k); p.mvk = { ...k, k: "climb", from: [p.x - T[0], p.y - T[1], p.z - T[2]], T: BRINK.T / p.gclb }; p.st = "climb"; p.stT = 0; p.ev.push({ e: "hold", k: "climb" }); } return true;
}
// 新しい動きを始める（走っている・跳んでいるとき）
export function tryMove(C, p, inp, mx, mz, ml, t) {
  if (p.fin || p.wcd > 0) return false;
  for (const L of C.lads) { const dx = p.x - L.x, dz = p.z - L.z; if (dx * dx + dz * dz > (L.w / 2 + 1) ** 2 || p.y < L.y0 - 0.4 || p.y > L.y1 - 0.25) continue; const v = dx * L.f[0] + dz * L.f[1], u = dx * L.r[0] + dz * L.r[1]; if (v < -0.95 || v > 0.2 || Math.abs(u) > L.w / 2 + 0.1 || ml < 0.3 || (mx * L.f[0] + mz * L.f[1]) / Math.min(1, ml) < 0.35) continue; return begin(p, "lad", { k: "lad", L, u: clamp(u, 0.3 - L.w / 2, L.w / 2 - 0.3), rg: 0 }); }
  for (const Z of C.zips) if ((p.x - Z.a[0]) ** 2 + (p.z - Z.a[2]) ** 2 < 1.2 && p.y > Z.a[1] - 2.7 && p.y < Z.a[1]) { const d = [0, 1, 2].map(i => Z.b[i] - Z.a[i]), len = Math.hypot(...d); return begin(p, "zip", { k: "zip", Z, d: 0, len, v: 4, dir: d.map(v => v / len) }); }
  for (const W of C.pipes) if ((p.x - W.x) ** 2 + (p.z - W.z) ** 2 < W.r * W.r && Math.abs(p.y - W.y) < 1.1) return begin(p, "warp", { k: "warp", W });
  if (!p.ground && inp.grab && p.vy < 7) { const g = ledge(C, p); if (g) { const T = posOf(g.q, g.v, g.u); return begin(p, "climb", { k: "climb", ...g, from: [p.x - T[0], p.y - T[1], p.z - T[2]], T: 0.44 / p.gclb }); } }
  return false;
}
// 途中の動き。true = まだ続いている
export function moveStep(C, p, inp, t, dt, mv) {
  const k = p.mvk; p.stT += dt; for (const n of ["safe", "dash", "stk", "slk", "gcd", "him"]) p[n] = Math.max(0, p[n] - dt); p.held = 0; let mx = inp.x || 0, mz = inp.z || 0; const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; } if (inp.jump) p.jt = t; if (k.k === "edge") return hang(C, p, k, inp, mx, mz, t, dt, mv); if (k.k === "gun") return gunStep(C, p, t, dt); const F = M3[k.k] || M4[k.k]; if (F) return F(C, p, inp, t, dt, mx, mz, Math.min(1, ml));   // v=14 の乗り物は gim3.js
  if (k.k === "lad") {
    const L = k.L, up = mx * L.f[0] + mz * L.f[1], s = mx * L.r[0] + mz * L.r[1], v = LAD_V * p.gclb * (p.dash > 0 ? 1.3 : 1); k.u = clamp(k.u + s * 2 * dt, 0.3 - L.w / 2, L.w / 2 - 0.3); const y = p.y + (Math.abs(up) > 0.15 ? up * v * dt : 0); p.vy = (y - p.y) / dt; p.y = y; p.x = L.x - L.f[0] * 0.42 + L.r[0] * k.u; p.z = L.z - L.f[1] * 0.42 + L.r[1] * k.u; p.yaw = L.a; k.rg += Math.abs(p.vy) * dt; if (k.rg > 0.62) { k.rg = 0; p.ev.push({ e: "rung" }); }
    if (mv && p.safe <= 0) for (const m of mv) { if (m.soft) continue; const c = [0, 1, 2].map(i => [p.x, p.y + 0.7, p.z][i] - m.a[i]), d = [0, 1, 2].map(i => m.b[i] - m.a[i]), l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], e = l > 1e-6 ? clamp((c[0] * d[0] + c[1] * d[1] + c[2] * d[2]) / l, 0, 1) : 0; if ((c[0] - d[0] * e) ** 2 + (c[1] - d[1] * e) ** 2 + (c[2] - d[2] * e) ** 2 > (m.r + 0.42) ** 2) continue; if (guard(p)) break; endMove(p); p.st = "tumble"; p.vx = -L.f[0] * 5; p.vz = -L.f[1] * 5; p.vy = 3; p.wcd = 0.5; p.hits++; p.ev.push({ e: "hit", k: m.k, i: m.i, v: 6 }); return false; }
    if (inp.jump) { endMove(p); p.vx = -L.f[0] * 4.4; p.vz = -L.f[1] * 4.4; p.vy = 6; p.wcd = 0.35; p.ev.push({ e: "jump" }); return false; }
    if (p.y >= L.y1 - 0.5) { const a = [p.x, p.y, p.z]; p.mvk = { k: "climb", q: null, to: [p.x + L.f[0] * 1.0, L.y1, p.z + L.f[1] * 1.0], T: 0.3 / p.gclb }; p.mvk.from = a.map((v, i) => v - p.mvk.to[i]); p.st = "climb"; p.stT = 0; p.vy = 0; return true; }
    if (p.y < L.y0 - 0.02 && up < 0) { p.y = L.y0; endMove(p); p.wcd = 0.3; p.ground = true; p.vy = 0; } return !!p.mvk;
  }
  if (k.k === "zip") {
    k.v = Math.min(12.5 * (p.dash > 0 ? 1.2 : 1), k.v + 14 * dt); k.d += k.v * dt; const e = Math.min(1, k.d / k.len), D = k.dir, sag = Math.sin(e * Math.PI) * Math.min(1.2, k.len * 0.03); p.x = k.Z.a[0] + D[0] * k.len * e; p.z = k.Z.a[2] + D[2] * k.len * e; p.y = k.Z.a[1] + D[1] * k.len * e - HANG - sag; p.vx = D[0] * k.v; p.vy = D[1] * k.v; p.vz = D[2] * k.v; p.yaw = Math.atan2(D[0], D[2]);
    if (e >= 1 || (inp.jump && p.stT > 0.25)) { const vx = p.vx, vz = p.vz; endMove(p); p.vx = vx * 0.75; p.vz = vz * 0.75; p.vy = inp.jump ? 6.5 : 2.5; p.wcd = 0.6; p.ev.push({ e: "jump" }); } return true;
  }
  if (k.k === "warp") { const W = k.W, o = W.to, T = W.T || 1; if (p.stT < T * 0.45) { const e = sm(p.stT / 0.22); p.x += (W.x - p.x) * e; p.z += (W.z - p.z) * e; p.y = W.y - e * 0.8; } else { p.x = o.x; p.y = o.y - 0.4; p.z = o.z; p.yaw = o.a; } if (p.stT >= T) { const f = fwd(o.a); endMove(p); p.y = o.y + 0.1; p.vx = f[0] * (o.v ?? 5); p.vz = f[1] * (o.v ?? 5); p.vy = o.vy ?? 6; p.wcd = 0.8; p.ev.push({ e: "warp" }); } return true; }
  // よじ登り（動く床でもついていく）
  if (k.dq && k.dq.dw && t < C.tEnd) k.A += k.dq.dw * dt; const T = k.dq ? rim(k).T : k.q ? posOf(k.q, k.v, k.u) : k.to, e = p.stT / k.T, a = 1 - sm(e / 0.62), b = 1 - sm((e - 0.35) / 0.65); if ((k.q && k.q.off) || (k.dq && k.dq.off)) { endMove(p); return false; } p.x = T[0] + k.from[0] * b; p.z = T[2] + k.from[2] * b; p.y = T[1] + k.from[1] * a + Math.sin(clamp(e, 0, 1) * Math.PI) * 0.12;
  if (e >= 1) { p.x = T[0]; p.y = T[1]; p.z = T[2]; endMove(p); p.ground = true; p.vy = 0; p.slope = k.q && k.q.dy ? k.q : null; p.wcd = 0.05; } return true;
}
// つかむ・つかまれる・エモート（1コマに1回）
const CAN = new Set(["run", "dive", "slide", "up"]);
export function holdTick(C, p, inp, t, dt) {
  for (const n of ["wcd", "gcd", "him", "stk", "slk", "held"]) p[n] = Math.max(0, p[n] - dt); const L = p.others, free = p.st === "run" && !p.fin;
  if (p.em & 15) { p.emT += dt; if (p.emT > EM_T[p.em & 15] || !p.ground || p.st !== "run" || inp.jump || inp.dive || inp.grab || (p.emT > 0.3 && Math.hypot(inp.x || 0, inp.z || 0) > 0.3)) p.em &= 240; }
  p.tw = null; if (L && t > 0) { let on = null; if (p.him <= 0 && free) for (const o of L) { const n = newest(o); if (n.gt !== p.pid + 1 || (p.gt === o.pid + 1 && p.pid < o.pid) || (n.x - p.x) ** 2 + (n.z - p.z) ** 2 > 30 || Math.abs(n.y - p.y) > 2.6) continue; on = o; break; }   // つかんだ人の画面での判定を信じる。走っているときは、通信のおくれで、こちらからは2m以上後ろに見える
    if (on) { if (p.hT <= 0) p.ev.push({ e: "held", by: on.pid }); p.held = 0.1; p.hT += dt; p.em &= 240; if (!p.hb) { p.hb = true; p.hj = 0; } if (inp.jump || inp.dive) p.hj++; p.db = 0; if (p.hj > 2 || p.hT > HOLD_T * 1.8 + 0.3) { p.him = 1.6; p.held = 0; p.hT = 0; p.hb = false; } else p.tw = on; } else { if (p.hb) { p.hb = false; p.him = Math.max(p.him, 0.8); } p.hT = Math.max(0, p.hT - dt * 2); } }   // ジャンプかダイブを3回押すと、ふりほどける（つかまれている間、ダイブは出ない）
  p.grab = (!!inp.grab || (p.gt > 0 && p.gr < 0.7)) && free && p.held <= 0; if (!p.grab) { if (p.gt) { p.gt = 0; p.gcd = 1; } p.gr = 0; return; }
  if (p.gt) { const o = L && L.find(o => o.pid + 1 === p.gt); p.gr += dt; const n = o && newest(o), lk = o && tied(n); if (!o || p.gr > HOLD_T * Math.min(1.8, p.gclb) || (n.x - p.x) ** 2 + (n.z - p.z) ** 2 > 12 || Math.abs(n.y - p.y) > 1.7 || n.st === "out" || n.st === "tumble" || (p.gs && !lk)) { p.gt = 0; p.gcd = 1.5; } else { p.tw = o; if (lk) p.gs = true; } }   // gs = 相手にも伝わった。そのあと相手が外れたら、こちらもはなす
  else if (L && t > 0 && p.gcd <= 0) { const f = fwd(p.yaw); let b = null, bd = 1.9; for (const o of L) { const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz); if (d < bd && Math.abs(o.y - p.y) < 1.3 && (dx * f[0] + dz * f[1]) / (d || 1) > (d < 1.25 ? -0.3 : 0.4) && CAN.has(o.st)) { bd = d; b = o; } } if (b) { p.gt = b.pid + 1; p.gr = 0; p.gs = false; p.tw = b; p.yaw = side(C, p, b); p.ev.push({ e: "grab", to: b.pid }); } }
}
// 投げた物: k = 0〜1 広がりぐあい
export const areaK = (a, t) => { const e = t - a.T - AREA_FLY; return e < 0 ? 0 : clamp(Math.min(e / 0.25, (a.dur - e) / 0.6), 0, 1); };
export function areaTick(C, p, t, dt) {
  for (const a of C.area) { if (a.by === p.pid || t < a.T + AREA_FLY || t > a.T + AREA_FLY + a.dur || Math.abs(p.y - a.y) > 1.4) continue; const r = a.r * areaK(a, t); if ((p.x - a.x) ** 2 + (p.z - a.z) ** 2 > r * r) continue; if (a.k === "stk" || (a.k === "smk" && a.lv > 2)) { if (p.stk <= 0) p.ev.push({ e: "stuck" }); p.stk = 0.15; } else if (a.k === "slp") { if (p.slk <= 0) p.ev.push({ e: "slk" }); p.slk = 0.2; } }
  void dt;
}
// 地雷
export function mineTick(C, p, t) {
  for (const b of C.ban) { if (!b.mine || (b.by === p.pid && t < b.t + 1.5) || p.safe > 0 || p.st === "tumble" || p.st === "out" || Math.abs(b.y - p.y) > 0.7 || (b.x - p.x) ** 2 + (b.z - p.z) ** 2 > 0.6) continue; p.ev.push({ e: "slip", id: b.id, mine: b.mine, x: b.x, y: b.y, z: b.z }); if (guard(p)) return; let dx = p.x - b.x, dz = p.z - b.z; const d = Math.hypot(dx, dz) || 1, v = [0, 6, 8.5, 9.5][b.mine] * p.kbK; if (d < 0.05) { dx = -Math.sin(p.yaw); dz = -Math.cos(p.yaw); } p.vx = dx / d * v; p.vz = dz / d * v; p.vy = 6 + b.mine; p.ground = false; p.slope = p.sf = null; p.st = "tumble"; p.stT = 0; p.dived = false; p.hits++; return; }
}

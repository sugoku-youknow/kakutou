// フォールガイズを手本にした12ステージで使う、しかけの「動き」（画面なしで動く）。見た目は parts2.js、並べ方は course2.js
// どれも「時計 t」だけで決まる（足しこみをしない）。人が変えるのは、開いた扉・踏まれた床の時刻 C.open と、シーソーのかたむき q.see.s だけ
//   q.fan = 回る羽根 { x,z 中心, w 速さ, ph, r0 }   q.whl = 大車輪のかご { x,y,z 中心, R, w, ph }
//   q.run = 流れてくる壁 { w:{ ta 台に着く時刻, sp, zig }, x, D, hz }
//   q.see = シーソー { A 片はしの高さ, k 重さの効き, v かたむく速さ, s 今のかたむき −1〜1 }（s > 0 = 向こうはしが上）
//   C.bumps = はじく柱 { x,y,z,r,h, mv }   C.mds = 動くきのこ   C.grav = 重力の倍率   q.ice = すべる床   q.nolg = 復活バルーンの行き先にしない床
import { P, rgt } from "./sim.js";
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const SLIDE = 7, FAKE = 0.28, BOUNCE = 1.17, EARLY = 0.24, LATE = 0.1;   // かたむいた床で流れる速さ / にせの床が落ちるまで / きのこでジャンプを合わせたときの倍率と、早い・おそいの許し

export function gimInit(C) {
  C.bumps = C.bumps || []; C.sees = C.pieces.filter(q => q.see); C.fans = C.pieces.filter(q => q.fan); C.whs = C.pieces.filter(q => q.whl); C.runs = C.pieces.filter(q => q.run); C.mds = C.discs.filter(q => q.mv);
  for (const q of C.sees) q.by = q.y; for (const q of C.whs) q.vel = [0, 0]; for (const q of C.runs) { q.vel = [0, 0]; q.r = rgt(q.a); } for (const q of C.fans) q.dw = q.fan.w; for (const q of C.mds) { q.bx = q.x; q.by = q.y; q.bz = q.z; q.vel = [0, 0]; }
  C.dyn = !!(C.mvs.length || C.sees.length || C.mds.length || C.fans.length || C.whs.length || C.runs.length);
}
export const bumpAt = (C, b, t) => { if (!b.mv) return [b.x, b.z, 0, 0]; t = Math.min(t, C.tEnd); const w = TAU / b.mv.T, a = w * t + b.mv.ph, s = Math.sin(a), c = Math.cos(a) * w; return [b.x + b.mv.d[0] * s, b.z + b.mv.d[1] * s, b.mv.d[0] * c, b.mv.d[1] * c]; };
// 流れてくる壁の、先頭の面の z（台は +hz から −hz まで）と、横のずれ
export const runAt = (w, hz, t) => ({ z: hz + w.sp * (w.ta - t), x: w.zig ? w.zig.A * Math.sin(TAU / w.zig.T * t + w.zig.ph) : 0, vx: w.zig ? w.zig.A * TAU / w.zig.T * Math.cos(TAU / w.zig.T * t + w.zig.ph) : 0 });
// 床と箱の場所を、時刻 t に合わせる（sim.js の setParts から）
export function gimParts(C, t) {
  const go = t < C.tEnd ? 1 : 0;
  for (const q of C.sees) { q.dy = 2 * q.see.A * q.see.s || 1e-6; q.y = q.by - q.dy / 2; }
  for (const q of C.fans) { const m = q.fan, a = q.a = m.w * t + m.ph, s = Math.sin(a), c = Math.cos(a); q.f[0] = s; q.f[1] = c; q.r[0] = -c; q.r[1] = s; q.x = m.x + s * m.r0; q.z = m.z + c * m.r0; q.dw = m.w * go; }
  for (const q of C.whs) { const m = q.whl, a = m.w * t + m.ph, d = -Math.cos(a) * m.R - q.len / 2, v = Math.sin(a) * m.w * m.R * go; q.x = m.x + q.f[0] * d; q.z = m.z + q.f[1] * d; q.y = m.y + Math.sin(a) * m.R; q.vel[0] = q.f[0] * v; q.vel[1] = q.f[1] * v; }
  for (const q of C.runs) { const m = q.run, e = runAt(m.w, m.hz, t); q.off = e.z > m.hz + m.D || e.z < -m.hz - 9; q.z = e.z + q.len; q.x = m.x + e.x; q.vel[0] = e.vx * go; q.vel[1] = -m.w.sp * go; }
  for (const q of C.mds) { const m = q.mv, w = TAU / m.T, a = w * t + m.ph, s = Math.sin(a), c = Math.cos(a) * w * go; q.x = q.bx + m.d[0] * s; q.y = q.by + m.d[1] * s; q.z = q.bz + m.d[2] * s; q.vel[0] = m.d[0] * c; q.vel[1] = m.d[2] * c; if (q.pole) { q.pole.x = q.x; q.pole.z = q.z; q.pole.y = q.y - 1.3; } if (q.pad) { q.pad.x = q.x; q.pad.y = q.y; q.pad.z = q.z; } }
}
// シーソー: 乗っている人の重さでかたむき、だれもいなければ平らにもどる。L = 今いる人たち（自分とほかの人）。1コマに1回だけ、本番の進行（play.js）から呼ぶ。先読みでは動かさない
export function seeTick(C, L, dt) {
  if (!(C.t < C.tEnd)) return; for (const q of C.sees) { let w = 0; for (const p of L) { if (!p.ground) continue; const dx = p.x - q.x, dz = p.z - q.z; if (dx * dx + dz * dz > q.rr) continue; const v = dx * q.f[0] + dz * q.f[1], u = dx * q.r[0] + dz * q.r[1]; if (v < -0.2 || v > q.len + 0.2 || Math.abs(u) > q.w / 2 + 0.2 || Math.abs(p.y - q.y - q.dy * v / q.len) > 0.9) continue; w += clamp(2 * v / q.len - 1, -1, 1); } const o = q.see; o.s += (-clamp(w * o.k, -1, 1) - o.s) * (1 - Math.exp(-dt * (w ? o.v || 2 : 0.9))); }
}
// ほかの人の足もとを、自分の画面のシーソーに合わせる高さ（乗っていなければ null）
export function seeY(C, x, y, z) { for (const q of C.sees) { const dx = x - q.x, dz = z - q.z; if (dx * dx + dz * dz > q.rr) continue; const v = dx * q.f[0] + dz * q.f[1], u = dx * q.r[0] + dz * q.r[1]; if (v < -0.2 || v > q.len + 0.2 || Math.abs(u) > q.w / 2 + 0.2) continue; const h = q.y + q.dy * v / q.len; if (Math.abs(h - y) < 1.6) return h; } return null; }
// 壁のあと: はじく柱
export function gimTouch(C, p, t) {
  p.bmp = Math.max(0, (p.bmp || 0) - 1 / 120); for (let i = 0; i < C.bumps.length; i++) {
    const b = C.bumps[i]; if (p.y > b.y + b.h || p.y < b.y - 1) continue; const [x, z, vx, vz] = bumpAt(C, b, t), dx = p.x - x, dz = p.z - z, m = b.r + P.R, d2 = dx * dx + dz * dz; if (d2 >= m * m) continue; const d = Math.sqrt(d2) || 1e-4, nx = dx / d, nz = dz / d; p.x = x + nx * m; p.z = z + nz * m;
    const vn = (p.vx - vx) * nx + (p.vz - vz) * nz; if (vn > 1 || p.bmp > 0 || t < 0 || t > C.tEnd) { if (vn < 0) { p.vx -= nx * vn; p.vz -= nz * vn; } continue; }
    const tx = p.vx - nx * vn, tz = p.vz - nz * vn, k = b.pow || 8.4; p.vx = nx * k + tx * 0.35; p.vz = nz * k + tz * 0.35; p.vy = p.st === "tumble" ? Math.max(p.vy, 3) : 4.2; p.ground = false; p.slope = null; p.sf = null; p.coy = 0; p.bmp = 0.12; if (p.st === "dive" || p.st === "slide" || p.st === "up") { p.st = "run"; p.stT = 0; } p.dived = false; p.ev.push({ e: "boing", i, b: 1 });
  }
}

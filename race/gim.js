// 11〜20 番目のコースで使う、しかけの「動き」（画面なしで動く）。見た目は parts2.js、並べ方は course2.js
// どれも「時計 t」だけで決まる（足しこみをしない）。人が変えるのは、くずれる石の踏まれた時刻 C.cr だけ（play.js のできごとで伝える）
//   C.winds = 風 { x,z,a,len,w,y0,y1, d:[x,z] 向き, pow, T,on,ph, sh:かげ } / { up:1, x,z,r,y0,top }（上昇気流）
//   C.press = 落ちてくる物 { b:箱, by, T, ph, hi }  C.slabs = 押し出す壁 { b:箱, bx,bz, L, T, ph }
//   C.bumps = はじく柱 { x,y,z,r,h, mv }  C.beams = 上下する光の棒 { a,b,y,lo,hi,T,ph }
//   q.see = ゆれる床 { A:片はしの高さ, T, ph }  q.crumb = くずれる石の番号  q.cross = 横へ流れる速さ（回る丸太）  q.ice = すべる床  q.rc = 上が丸い床の半径
//   C.grav = 重力の倍率
import { P, fwd, rgt, local } from "./sim.js";
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mod1 = v => v - Math.floor(v), sm = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
export const CRUMB = { FALL: 0.75, BACK: 3.6 }, SLIDE = 7, WIND_UP = 0.7;
const LISTS = ["winds", "press", "slabs", "bumps", "beams"];

export function gimInit(C) {
  for (const k of LISTS) C[k] = C[k] || []; C.sees = C.pieces.filter(q => q.see); C.crs = C.pieces.filter(q => q.crumb !== undefined); C.mds = C.discs.filter(q => q.mv);
  for (const q of C.sees) q.by = q.y; for (const q of C.mds) { q.bx = q.x; q.by = q.y; q.bz = q.z; q.vel = [0, 0]; }
  C.cr = new Float64Array(C.crs.length).fill(-1e9);   // その石が最後に踏まれた時刻
  C.dyn = !!(C.mvs.length || C.sees.length || C.crs.length || C.mds.length || C.press.length || C.slabs.length);
}
// 落ちてくる物: h = 床からの下がわの高さ、v = 上下の速さ、warn = ふるえ
export function pressAt(k, t) {
  const e = mod1(t / k.T + k.ph), a = 0.64, b = 0.69, c = 0.82;
  if (e < a) return { h: k.hi, v: 0, warn: e > 0.47 ? (e - 0.47) / 0.17 : 0 }; if (e < b) { const s = (e - a) / (b - a); return { h: k.hi * (1 - s * s), v: -2 * s * k.hi / ((b - a) * k.T) - 0.01, warn: 0 }; }
  if (e < c) return { h: 0, v: 0, warn: 0, down: 1 }; if (k.ici) return { h: k.hi, v: 0, warn: 0, grow: (e - c) / (1 - c) }; return { h: k.hi * sm((e - c) / (1 - c)), v: 1, warn: 0 };
}
// 押し出す壁: k = 0〜1 出ぐあい
export function slabAt(k, t) { const e = mod1(t / k.T + k.ph); return e < 0.44 ? { k: 0, v: 0, warn: 0 } : e < 0.58 ? { k: 0, v: 0, warn: (e - 0.44) / 0.14 } : e < 0.67 ? { k: (e - 0.58) / 0.09, v: 1 / (0.09 * k.T), warn: 0 } : e < 0.82 ? { k: 1, v: 0, warn: 0 } : { k: 1 - sm((e - 0.82) / 0.18), v: 0, warn: 0 }; }
export const bumpAt = (C, b, t) => { if (!b.mv) return [b.x, b.z, 0, 0]; t = Math.min(t, C.tEnd); const w = TAU / b.mv.T, a = w * t + b.mv.ph, s = Math.sin(a), c = Math.cos(a) * w; return [b.x + b.mv.d[0] * s, b.z + b.mv.d[1] * s, b.mv.d[0] * c, b.mv.d[1] * c]; };
export const beamY = (b, t) => { const e = mod1(t / b.T + b.ph), k = 0.5 - 0.5 * Math.cos(e * TAU); return b.y + b.lo + (b.hi - b.lo) * k; };
// 風の強さ 0〜1（吹きはじめる少し前から、羽根が回りだす = warn）
export function windK(w, t) { if (!w.T) return { k: 1, warn: 1 }; const e = mod1(t / w.T + w.ph) * w.T; return { k: clamp(Math.min(e / 0.3, (w.on - e) / 0.3), 0, 1), warn: e < w.on ? 1 : clamp((e - (w.T - WIND_UP)) / WIND_UP, 0, 1) }; }
// 今いる所の風。何もなければ null
const _w = { x: 0, z: 0, top: null };
export function windAt(C, p, t) {
  let on = false; _w.x = _w.z = 0; _w.top = null; t = Math.min(t, C.tEnd);
  for (const w of C.winds) {
    if (w.up) { if (p.y > w.y0 - 6 && p.y < w.top + 5 && (p.x - w.x) ** 2 + (p.z - w.z) ** 2 < w.r * w.r && windK(w, t).k > 0.3) { on = true; _w.top = w.top; } continue; }
    if (p.y < w.y0 - 3 || p.y > w.y1 + 5) continue; const f = fwd(w.a), r = rgt(w.a), dx = p.x - w.x, dz = p.z - w.z, v = dx * f[0] + dz * f[1], u = dx * r[0] + dz * r[1]; if (v < 0 || v > w.len || Math.abs(u) > w.w / 2) continue;
    let k = windK(w, t).k * Math.min(1, v / 0.8, (w.len - v) / 0.8); if (w.sh) for (const s of w.sh) if (v > s[0] && v < s[1] && u > s[2] && u < s[3]) k = 0; if (k > 0.02) { on = true; _w.x += w.d[0] * w.pow * k; _w.z += w.d[1] * w.pow * k; }
  }
  return on ? _w : null;
}
// 床と箱の場所を、時刻 t に合わせる（sim.js の setParts から）
export function gimParts(C, t) {
  for (const q of C.sees) { const s = Math.sin(TAU / q.see.T * t + q.see.ph); q.dy = 2 * q.see.A * s || 1e-6; q.y = q.by - q.dy / 2; }
  for (let i = 0; i < C.crs.length; i++) { const e = t - C.cr[i]; C.crs[i].off = e >= CRUMB.FALL && e < CRUMB.BACK; }
  for (const q of C.mds) { const m = q.mv, w = TAU / m.T, a = w * t + m.ph, s = Math.sin(a), c = t < C.tEnd ? Math.cos(a) * w : 0; q.x = q.bx + m.d[0] * s; q.y = q.by + m.d[1] * s; q.z = q.bz + m.d[2] * s; q.vel[0] = m.d[0] * c; q.vel[1] = m.d[2] * c; if (q.pole) { q.pole.x = q.x; q.pole.z = q.z; q.pole.y = q.y - 1.3; } if (q.pad) { q.pad.x = q.x; q.pad.y = q.y; q.pad.z = q.z; } }
  for (const k of C.press) { const e = pressAt(k, t); k.h = e.h; k.v = t < C.tEnd ? e.v : 0; k.b.y = k.by + e.h + k.b.th; }
  for (const k of C.slabs) { const e = slabAt(k, t), f = k.b.f, d = k.L * e.k, v = t < C.tEnd ? e.v * k.L : 0; k.b.x = k.bx + f[0] * d; k.b.z = k.bz + f[1] * d; k.b.vel = v ? [f[0] * v, f[1] * v] : null; }
}
// 光の棒（ふれると、はじかれる）
export function gimMov(C, t, out) { C.beams.forEach((b, i) => { const y = beamY(b, t); out.push({ k: "beam", i, a: [b.a[0], y, b.a[1]], b: [b.b[0], y, b.b[1]], va: [0, 0, 0], vb: [0, 0, 0], r: 0.13, hot: 1 }); }); }
// 壁のあと: 落ちてくる物の下じき・はじく柱
export function gimTouch(C, p, t) {
  if (C.press.length) for (const k of C.press) {
    const b = k.b; if ((p.x - b.x) ** 2 + (p.z - b.z) ** 2 > b.rr || k.v > -0.5) continue; const [v, u] = local(b, p.x, p.z); if (v < -0.2 || v > b.len + 0.2 || Math.abs(u) > b.w / 2 + 0.2) continue;
    const H = p.st === "run" || p.st === "up" ? P.H : P.LOW; if (k.by + k.h > p.y + H || p.y > b.y || p.st === "tumble" || p.safe > 0) continue;
    const s = v > b.len * 0.62 ? 1 : -1; p.vx = b.f[0] * s * 7.4; p.vz = b.f[1] * s * 7.4; p.vy = 4.4; p.ground = false; p.slope = null; p.sf = null; p.st = "tumble"; p.stT = 0; p.dived = false; p.yaw = Math.atan2(-b.f[0] * s, -b.f[1] * s); p.hits++; p.ev.push({ e: "hit", k: "press", i: C.press.indexOf(k), v: 9 }); break;
  }
  if (C.bumps.length) { p.bmp = Math.max(0, (p.bmp || 0) - 1 / 120); for (let i = 0; i < C.bumps.length; i++) {
    const b = C.bumps[i]; if (p.y > b.y + b.h || p.y < b.y - 1) continue; const [x, z, vx, vz] = bumpAt(C, b, t), dx = p.x - x, dz = p.z - z, m = b.r + P.R, d2 = dx * dx + dz * dz; if (d2 >= m * m) continue; const d = Math.sqrt(d2) || 1e-4, nx = dx / d, nz = dz / d; p.x = x + nx * m; p.z = z + nz * m;
    const vn = (p.vx - vx) * nx + (p.vz - vz) * nz; if (vn > 1 || p.bmp > 0 || t < 0 || t > C.tEnd) { if (vn < 0) { p.vx -= nx * vn; p.vz -= nz * vn; } continue; }
    const tx = p.vx - nx * vn, tz = p.vz - nz * vn, k = b.pow || 8.4; p.vx = nx * k + tx * 0.35; p.vz = nz * k + tz * 0.35; p.vy = p.st === "tumble" ? Math.max(p.vy, 3) : 4.2; p.ground = false; p.slope = null; p.sf = null; p.coy = 0; p.bmp = 0.12; if (p.st === "dive" || p.st === "slide" || p.st === "up") { p.st = "run"; p.stT = 0; } p.dived = false; p.ev.push({ e: "boing", i, b: 1 });
  } }
}
// くずれる石を踏んだ: いちばん早い時刻が勝ち（届く順番がちがっても同じになる）。もどったあとに踏まれたら、また数えはじめる
export function stepCrumb(C, i, t) { if (i < 0 || i >= C.cr.length) return; const o = C.cr[i]; C.cr[i] = Math.abs(t - o) < CRUMB.BACK ? Math.min(o, t) : Math.max(o, t); }

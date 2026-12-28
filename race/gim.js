// 作りこんだ12ステージ（course2.js）で使う、しかけの「動き」（画面なしで動く）。見た目は parts2.js
// どれも「時計 t」だけで決まる（足しこみをしない）。人が変えるのは、開いた扉・踏まれた床の時刻 C.open、くずれる石の時刻 C.cr、重さでかたむくシーソー q.see.s だけ
//   q.fan = 回る羽根 { x,z 中心, w 速さ, ph, r0 }   q.whl = 大車輪のかご { x,y,z 中心, R, w, ph }
//   q.run = 道の上を流れてくる壁 { g: { o 道の手前, L 長さ, sp, T, ph, zig }, x 横の場所, h }
//   q.see = シーソー { A 片はしの高さ, k 重さの効き, v かたむく速さ, s 今のかたむき −1〜1 } / { A, T, ph } = 時計でゆれる板
//   q.crumb = くずれる石の番号   q.cross = 横へ流れる速さ（ベルト・回る丸太）   q.rc = 上が丸い床の半径   q.ice = すべる床   q.nolg = 復活バルーンの行き先にしない床
//   C.winds = 風 { x,z,a,len,w,y0,y1, d 向き, pow, T,on,ph, sh かげ } / { up:1, x,z,r,y0,top }（上昇気流・UFOの光）
//   C.press = 落ちてくる物 { b 箱, by, T, ph, hi }   C.slabs = 押し出す壁 { b 箱, bx,bz, L, T, ph }   C.beams = 上下する光の棒 { a,b,y,lo,hi,T,ph }
//   C.lamps = 見回るUFOの光 { q 道, v,u, A 横, B 前後, T, ph, r }   C.tubes = 回る筒 { o, m 輪の数, W, R, rg }
//   C.bumps = はじく柱 { x,y,z,r,h, mv }   C.mds = 動くきのこ   C.grav = 重力の倍率
import { P, fwd, rgt, local } from "./sim.js"; import { guard } from "./moves.js";
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mod1 = v => v - Math.floor(v), sm = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
export const SLIDE = 7, FAKE = 0.1, BOUNCE = 1.17, EARLY = 0.24, LATE = 0.1;   // かたむいた床で流れる速さ / にせの床が落ちるまで / きのこでジャンプを合わせたときの倍率と、早い・おそいの許し
export const CRUMB = { FALL: 0.75, BACK: 3.6 }, WIND_UP = 0.7, TUBE = { N: 12, EDGE: 0.72 };
const LISTS = ["bumps", "winds", "press", "slabs", "beams", "lamps", "tubes"];

export function gimInit(C) {
  for (const k of LISTS) C[k] = C[k] || []; C.sees = C.pieces.filter(q => q.see); C.fans = C.pieces.filter(q => q.fan); C.whs = C.pieces.filter(q => q.whl); C.runs = C.pieces.filter(q => q.run); C.crs = C.pieces.filter(q => q.crumb !== undefined); C.mds = C.discs.filter(q => q.mv);
  for (const q of C.sees) q.by = q.y; for (const L of [C.whs, C.runs]) for (const q of L) q.vel = [0, 0]; for (const q of C.fans) q.dw = q.fan.w; for (const q of C.mds) { q.bx = q.x; q.by = q.y; q.bz = q.z; q.vel = [0, 0]; }
  C.cr = new Float64Array(C.crs.length).fill(-1e9);   // その石が最後に踏まれた時刻
  C.dyn = !!(C.mvs.length || C.sees.length || C.mds.length || C.fans.length || C.whs.length || C.runs.length || C.crs.length || C.press.length || C.slabs.length);
}
export const bumpAt = (C, b, t) => { if (!b.mv) return [b.x, b.z, 0, 0]; t = Math.min(t, C.tEnd); const w = TAU / b.mv.T, a = w * t + b.mv.ph, s = Math.sin(a), c = Math.cos(a) * w; return [b.x + b.mv.d[0] * s, b.z + b.mv.d[1] * s, b.mv.d[0] * c, b.mv.d[1] * c]; };
// 流れてくる壁: v = 道の手前からの場所、k = 0〜1 出ぐあい（奥で床からせり上がり、手前でしずむ）、x = 横のずれ
export const runAt = (g, t) => { const d = mod1(t / g.T + g.ph) * g.L; return { v: g.L - d, k: sm(Math.min(d, g.L - d) / 1.5), x: g.zig ? g.zig.A * Math.sin(TAU / g.zig.T * t + g.zig.ph) : 0, vx: g.zig ? g.zig.A * TAU / g.zig.T * Math.cos(TAU / g.zig.T * t + g.zig.ph) : 0 }; };
// 落ちてくる物: h = 床からの下がわの高さ、v = 上下の速さ、warn = ふるえ
export function pressAt(k, t) {
  const e = mod1(t / k.T + k.ph), a = 0.64, b = 0.69, c = 0.82;
  if (e < a) return { h: k.hi, v: 0, warn: e > 0.47 ? (e - 0.47) / 0.17 : 0 }; if (e < b) { const s = (e - a) / (b - a); return { h: k.hi * (1 - s * s), v: -2 * s * k.hi / ((b - a) * k.T) - 0.01, warn: 0 }; }
  if (e < c) return { h: 0, v: 0, warn: 0, down: 1 }; if (k.ici) return { h: k.hi, v: 0, warn: 0, grow: (e - c) / (1 - c) }; return { h: k.hi * sm((e - c) / (1 - c)), v: 1, warn: 0 };
}
// 押し出す壁: k = 0〜1 出ぐあい
export function slabAt(k, t) { const e = mod1(t / k.T + k.ph); return e < 0.44 ? { k: 0, v: 0, warn: 0 } : e < 0.58 ? { k: 0, v: 0, warn: (e - 0.44) / 0.14 } : e < 0.67 ? { k: (e - 0.58) / 0.09, v: 1 / (0.09 * k.T), warn: 0 } : e < 0.82 ? { k: 1, v: 0, warn: 0 } : { k: 1 - sm((e - 0.82) / 0.18), v: 0, warn: 0 }; }
export const beamY = (b, t) => { const e = mod1(t / b.T + b.ph), k = 0.5 - 0.5 * Math.cos(e * TAU); return b.y + b.lo + (b.hi - b.lo) * k; };
// 見回るUFOの光: 8 の字に動く。光の円のまん中
export const lampAt = (k, t) => { const w = TAU / k.T * t + k.ph, u = k.u + k.A * Math.sin(w), v = k.v + k.B * Math.sin(2 * w), q = k.q; return [q.x + q.f[0] * v + q.r[0] * u, q.y + q.dy * v / q.len, q.z + q.f[1] * v + q.r[1] * u]; };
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

// ---------- 回る筒 ----------
// 輪 g = { s: 12 に分けた中身（0 床 / 1 穴 / 2 手前半分が穴 / 3 奥半分が穴 / 4 でっぱり）, w, ph }。u = 道の右へ
const SA = TAU / TUBE.N;
export const tubeAng = (g, t) => g.w * t + g.ph;
const tubeHole = (k, i, u, v, t) => { const g = k.rg[i], a = Math.asin(clamp(u / k.R, -1, 1)) - tubeAng(g, t) + SA / 2, s = g.s[((Math.floor(a / SA) % TUBE.N) + TUBE.N) % TUBE.N]; return s === 1 || (s === 2 && v - i * k.W < k.W / 2) || (s === 3 && v - i * k.W >= k.W / 2); };
export function tubeFloor(C, x, z, y, m) {
  let b = null; const t = Math.min(C.t, C.tEnd); for (const k of C.tubes) {
    const { f, r } = k.o, dx = x - k.o.x, dz = z - k.o.z, v = dx * f[0] + dz * f[1], u = dx * r[0] + dz * r[1]; if (v < -m || v > k.m * k.W + m || Math.abs(u) > k.R * TUBE.EDGE) continue; const c = Math.sqrt(k.R * k.R - u * u), h = k.o.y + c - k.R; if (h > y || (b && b.h > h)) continue;
    const I = v => clamp(Math.floor(v / k.W), 0, k.m - 1), i = I(v); if (tubeHole(k, i, u, v, t) && (m <= 0 || (tubeHole(k, i, u + 0.22, v, t) && tubeHole(k, i, u - 0.22, v, t) && tubeHole(k, I(v + 0.2), u, v + 0.2, t) && tubeHole(k, I(v - 0.2), u, v - 0.2, t)))) continue;
    const s = u < 0 ? 1 : -1, w = C.t < C.tEnd ? k.rg[i].w * c + u / c * 5.5 : 0, g = Math.abs(u) / c, up = [r[0] * s, r[1] * s]; b = { h, q: { dy: g > 0.01 ? g : 0, len: 1, f: up, r: [-up[1], up[0]], vel: [r[0] * w, r[1] * w], nolg: 1, tube: 1 } };
  }
  return b;
}
// 先に穴が来ないか（自動操作と、絵で使う）
export const tubeVoid = (k, u, v, t) => tubeHole(k, clamp(Math.floor(v / k.W), 0, k.m - 1), u, v, t);

// 床と箱の場所を、時刻 t に合わせる（sim.js の setParts から）
export function gimParts(C, t) {
  const go = t < C.tEnd ? 1 : 0;
  for (const q of C.sees) { q.dy = 2 * q.see.A * (q.see.T ? Math.sin(TAU / q.see.T * t + q.see.ph) : q.see.s) || 1e-6; q.y = q.by - q.dy / 2; q.dyv = go * 2 * q.see.A * (q.see.T ? Math.cos(TAU / q.see.T * t + q.see.ph) * TAU / q.see.T : q.see.vs || 0); }
  for (const q of C.fans) { const m = q.fan, a = q.a = m.w * t + m.ph, s = Math.sin(a), c = Math.cos(a); q.f[0] = s; q.f[1] = c; q.r[0] = -c; q.r[1] = s; q.x = m.x + s * m.r0; q.z = m.z + c * m.r0; q.dw = m.w * go; }
  for (const q of C.whs) { const m = q.whl, a = m.w * t + m.ph, d = -Math.cos(a) * m.R - q.len / 2, v = Math.sin(a) * m.w * m.R * go; q.x = m.x + q.f[0] * d; q.z = m.z + q.f[1] * d; q.y = m.y + Math.sin(a) * m.R; q.vel[0] = q.f[0] * v; q.vel[1] = q.f[1] * v; q.vy = Math.cos(a) * m.w * m.R * go; }
  for (const q of C.runs) { const m = q.run, g = m.g, e = runAt(g, t), f = q.f, r = q.r, u = m.x + e.x; q.off = e.k < 0.85; q.x = g.o.x + f[0] * e.v + r[0] * u; q.z = g.o.z + f[1] * e.v + r[1] * u; q.y = g.o.y + m.h; q.vel[0] = (r[0] * e.vx - f[0] * g.sp) * go; q.vel[1] = (r[1] * e.vx - f[1] * g.sp) * go; }
  for (let i = 0; i < C.crs.length; i++) { const e = t - C.cr[i]; C.crs[i].off = e >= CRUMB.FALL && e < CRUMB.BACK; }
  for (const q of C.mds) { const m = q.mv, w = TAU / m.T, a = w * t + m.ph, s = Math.sin(a), c = Math.cos(a) * w * go; q.x = q.bx + m.d[0] * s; q.y = q.by + m.d[1] * s; q.z = q.bz + m.d[2] * s; q.vel[0] = m.d[0] * c; q.vel[1] = m.d[2] * c; q.vy = m.d[1] * c; if (q.pole) { q.pole.x = q.x; q.pole.z = q.z; q.pole.y = q.y - 1.3; } if (q.pad) { q.pad.x = q.x; q.pad.y = q.y; q.pad.z = q.z; } }
  for (const k of C.press) { const e = pressAt(k, t); k.h = e.h; k.v = go ? e.v : 0; k.b.fall = k.v < -0.5; k.b.y = k.by + e.h + k.b.th; }
  for (const k of C.slabs) { const e = slabAt(k, t), f = k.b.f, d = k.L * e.k, v = go ? e.v * k.L : 0; k.b.x = k.bx + f[0] * d; k.b.z = k.bz + f[1] * d; k.b.vel = v ? [f[0] * v, f[1] * v] : null; }
}
// 時計で動く、当たる物: 光の棒（ふれると、はじかれる）・筒のでっぱり（押していくだけ）
export function gimMov(C, t, out) {
  C.beams.forEach((b, i) => { const y = beamY(b, t); out.push({ k: "beam", i, a: [b.a[0], y, b.a[1]], b: [b.b[0], y, b.b[1]], va: [0, 0, 0], vb: [0, 0, 0], r: 0.13, hot: 1 }); });
  for (const k of C.tubes) { const { f, r } = k.o; k.rg.forEach((g, i) => g.s.forEach((v, j) => { if (v !== 4) return; let a = j * SA + tubeAng(g, t); a -= Math.round(a / TAU) * TAU; if (Math.abs(a) > 1.1) return; const R = k.R + 0.34, s = Math.sin(a) * R, y = k.o.y - k.R + Math.cos(a) * R, w = Math.cos(a) * R * g.w, e = [r[0] * w, -Math.sin(a) * R * g.w, r[1] * w], at = l => [k.o.x + f[0] * l + r[0] * s, y, k.o.z + f[1] * l + r[1] * s]; out.push({ k: "ridge", i: j, r: 0.42, soft: 1, a: at(i * k.W + 0.5), b: at((i + 1) * k.W - 0.5), va: e, vb: e }); })); }
}
// シーソー: 乗っている人の重さでかたむき、だれもいなければ平らにもどる。L = 今いる人たち（自分とほかの人）。1コマに1回だけ、本番の進行（play.js）から呼ぶ。先読みでは動かさない
export function seeTick(C, L, dt) {
  if (!(C.t < C.tEnd)) return; for (const q of C.sees) { if (q.see.T) continue; let w = 0; for (const p of L) { if (!p.ground) continue; const dx = p.x - q.x, dz = p.z - q.z; if (dx * dx + dz * dz > q.rr) continue; const v = dx * q.f[0] + dz * q.f[1], u = dx * q.r[0] + dz * q.r[1]; if (v < -0.2 || v > q.len + 0.2 || Math.abs(u) > q.w / 2 + 0.2 || Math.abs(p.y - q.y - q.dy * v / q.len) > 0.9) continue; w += clamp(2 * v / q.len - 1, -1, 1); } const o = q.see, d = (-clamp(w * o.k, -1, 1) - o.s) * (1 - Math.exp(-dt * (w ? o.v || 2 : 0.9))); o.s += d; o.vs = d / dt; }
}
// ほかの人の足もとを、自分の画面のシーソーに合わせる高さ（乗っていなければ null）
export function seeY(C, x, y, z) { for (const q of C.sees) { if (q.see.T) continue; const dx = x - q.x, dz = z - q.z; if (dx * dx + dz * dz > q.rr) continue; const v = dx * q.f[0] + dz * q.f[1], u = dx * q.r[0] + dz * q.r[1]; if (v < -0.2 || v > q.len + 0.2 || Math.abs(u) > q.w / 2 + 0.2) continue; const h = q.y + q.dy * v / q.len; if (Math.abs(h - y) < 1.6) return h; } return null; }
const knock = (p, x, z, sp, vy, ev) => { if (guard(p)) return; sp *= p.kbK; p.vx = x * sp; p.vz = z * sp; p.vy = vy; p.ground = false; p.slope = p.sf = null; p.st = "tumble"; p.stT = 0; p.dived = false; p.flat = 0; p.yaw = Math.atan2(-x, -z); p.hits++; p.ev.push(ev); };
// 上から落ちてきた物につぶされる: その場でぺちゃんこになり、物が上がるまで起きない
const crush = (p, ev) => { if (guard(p)) return; p.vx = p.vz = 0; if (!p.ground) p.vy = -14; p.st = "tumble"; p.stT = 0; p.dived = false; p.flat = 2; p.hits++; p.ev.push(ev); };
// つららに当たった: 氷づけになって、そのまま氷の上をくるくるすべる。ジャンプを連打すると、早く割れる（sim.js の step が、時間がたったら割る）
export const FRZ = 1.7;
const freeze = (p, b, v, ev) => { if (guard(p)) return; const s = v > b.len * 0.62 ? 1 : -1, k = p.kbK; p.vx = p.vx * 0.55 + b.f[0] * s * 3 * k; p.vz = p.vz * 0.55 + b.f[1] * s * 3 * k; p.vy = 2.6; p.ground = false; p.slope = p.sf = null; p.st = "frz"; p.stT = 0; p.dived = false; p.flat = 0; p.gt = 0; p.grab = false; p.em &= 240; p.safe = FRZ; p.fw = (p.pid + 8) % 2 ? 4.2 : -4.2; p.hits++; p.ev.push(ev); };
export const underPress = (C, p) => C.press.some(k => { const b = k.b; if (k.by + k.h > p.y + P.H + 0.05 || p.y > b.y || (p.x - b.x) ** 2 + (p.z - b.z) ** 2 > b.rr) return false; const [v, u] = local(b, p.x, p.z); return v > -P.R && v < b.len + P.R && Math.abs(u) < b.w / 2 + P.R; });
// 壁のあと: 落ちてくる物の下じき・UFOの光・はじく柱
export function gimTouch(C, p, t) {
  if (C.press.length) for (const k of C.press) {
    const b = k.b; if ((p.x - b.x) ** 2 + (p.z - b.z) ** 2 > b.rr || k.v > -0.5) continue; const [v, u] = local(b, p.x, p.z); if (v < -0.2 || v > b.len + 0.2 || Math.abs(u) > b.w / 2 + 0.2) continue;
    const H = p.st === "run" || p.st === "up" ? P.H : P.LOW; if (k.by + k.h > p.y + H || p.y > b.y || p.st === "tumble" || p.safe > 0) continue; if (!k.ici) { crush(p, { e: "hit", k: "press", i: C.press.indexOf(k), v: 9 }); break; } freeze(p, b, v, { e: "hit", k: "ice", i: C.press.indexOf(k), v: 9 }); break;
  }
  if (C.lamps.length && t > 0 && t < C.tEnd && p.st !== "tumble" && p.safe <= 0 && !p.fin) for (let i = 0; i < C.lamps.length; i++) { const k = C.lamps[i], [x, y, z] = lampAt(k, t); if ((p.x - x) ** 2 + (p.z - z) ** 2 > k.r * k.r || p.y < y - 2 || p.y > y + 7) continue; knock(p, -k.q.f[0], -k.q.f[1], 3.4, 7.2, { e: "hit", k: "lamp", i, v: 6 }); break; }   // 吸い上げられて、うしろへ放り出される
  p.bmp = Math.max(0, (p.bmp || 0) - 1 / 120); for (let i = 0; i < C.bumps.length; i++) {
    const b = C.bumps[i]; if (p.y > b.y + b.h || p.y < b.y - 1) continue; const [x, z, vx, vz] = bumpAt(C, b, t), dx = p.x - x, dz = p.z - z, m = b.r + P.R, d2 = dx * dx + dz * dz; if (d2 >= m * m) continue; const d = Math.sqrt(d2) || 1e-4, nx = dx / d, nz = dz / d; p.x = x + nx * m; p.z = z + nz * m;
    const vn = (p.vx - vx) * nx + (p.vz - vz) * nz; if (vn > 1 || p.bmp > 0 || t < 0 || t > C.tEnd) { if (vn < 0) { p.vx -= nx * vn; p.vz -= nz * vn; } continue; }
    const tx = p.vx - nx * vn, tz = p.vz - nz * vn, k = b.pow || 8.4; p.vx = nx * k + tx * 0.35; p.vz = nz * k + tz * 0.35; p.vy = p.st === "tumble" ? Math.max(p.vy, 3) : 4.2; p.ground = false; p.slope = null; p.sf = null; p.coy = 0; p.bmp = 0.12; if (p.st === "dive" || p.st === "slide" || p.st === "up") { p.st = "run"; p.stT = 0; } p.dived = false; p.ev.push({ e: "boing", i, b: 1 });
  }
}
// くずれる石を踏んだ: いちばん早い時刻が勝ち（届く順番がちがっても同じになる）。もどったあとに踏まれたら、また数えはじめる
export function stepCrumb(C, i, t) { if (i < 0 || i >= C.cr.length) return; const o = C.cr[i]; C.cr[i] = Math.abs(t - o) < CRUMB.BACK ? Math.min(o, t) : Math.max(o, t); }

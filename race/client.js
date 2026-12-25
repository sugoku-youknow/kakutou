// 参加者がわ: 試合の状態 S・合わせた時計・ほかの人の位置（画面も通信も使わない。ホスト自身もこれを使う）
import { DT } from "./sim.js";
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2;
export const ST = ["run", "dive", "slide", "up", "tumble", "out", "bal", "climb", "lad", "zip", "warp", "fly", "twist", "held", "wall", "arc", "rail", "vine", "wave", "ride", "spat", "glide"];   // climb = ふちをよじ登る、lad = はしご、zip = ロープを滑る、warp = 土管の中
// ---------- 位置のまとめ（1人 24 バイト）。場所は 2cm きざみで ±655m、進んだ距離は 1310m まで、お金は 10 きざみで 65万まで ----------
export const REC = 24;
const FL = ["ground", "dash", "slow", "cheer", "hide", "mag", "dj", "bal", "sld", "grab", "held", "shd", "flat", "leaf", "nut"];   // はい・いいえの印
export function enc(L) { const b = new ArrayBuffer(L.length * REC), v = new DataView(b), i8 = x => clamp(Math.round(x), -127, 127) || 0; L.forEach((o, i) => { const k = i * REC; v.setUint8(k, o.pid); v.setUint8(k + 1, Math.max(0, ST.indexOf(o.st))); v.setInt32(k + 2, Math.round(o.T * 1000)); [o.x, o.y, o.z].forEach((q, j) => v.setInt16(k + 6 + j * 2, clamp(Math.round(q * 50), -32767, 32767))); v.setUint8(k + 12, Math.round(((o.yaw / TAU) % 1 + 1) * 256) & 255); v.setInt8(k + 13, i8(o.vx * 7)); v.setInt8(k + 14, i8(o.vy * 5)); v.setInt8(k + 15, i8(o.vz * 7)); v.setUint16(k + 16, clamp(Math.round(o.s * 50), 0, 65535)); let f = 0; FL.forEach((n, j) => { if (o[n]) f |= 1 << j; }); v.setUint16(k + 18, f); v.setUint16(k + 20, clamp(Math.round(o.c / 10), 0, 65535)); v.setUint8(k + 22, o.em || 0); v.setUint8(k + 23, o.gt || 0); }); return b; }
export function dec(b) { const v = new DataView(b), L = []; for (let k = 0; k + REC <= b.byteLength; k += REC) { const f = v.getUint16(k + 18), o = { pid: v.getUint8(k), st: ST[v.getUint8(k + 1)] || "run", T: v.getInt32(k + 2) / 1000, x: v.getInt16(k + 6) / 50, y: v.getInt16(k + 8) / 50, z: v.getInt16(k + 10) / 50, yaw: v.getUint8(k + 12) / 256 * TAU, vx: v.getInt8(k + 13) / 7, vy: v.getInt8(k + 14) / 5, vz: v.getInt8(k + 15) / 7, s: v.getUint16(k + 16) / 50, c: v.getUint16(k + 20) * 10, em: v.getUint8(k + 22), gt: v.getUint8(k + 23) }; FL.forEach((n, j) => { o[n] = !!(f & (1 << j)); }); L.push(o); } return L; }
// em = エモート（下 4 ビット = 種類 1〜、上 4 ビット = 何回目か）。gt = つかんでいる相手の番号 + 1
export const packMe = (p, T, x = {}) => ({ pid: p.pid, st: p.st, ground: p.ground, dash: p.dash > 0, slow: p.stk > 0, cheer: !!p.cheer, hide: false, T, x: p.x, y: p.y, z: p.z, yaw: p.yaw, vx: p.vx, vy: p.vy, vz: p.vz, s: p.maxS, c: p.coins, mag: !!p.mag, dj: !!p.dj, bal: !!p.bal, sld: !!p.sld, grab: !!p.grab, held: p.held > 0, shd: p.sh > 0, flat: !!p.flat, leaf: !!p.leaf, nut: !!p.nut, em: p.em || 0, gt: p.gt || 0, ...x });
// ホストが、みんなの位置をまとめて配るときの箱。届いた分は1つも捨てず、1つ前の分ももう一度入れる（途中で1つ抜けても、動きが欠けない）
export class Relay {
  constructor() { this.q = new Map(); }
  // 新しい位置なら true
  keep(o) { let k = this.q.get(o.pid); if (!k) this.q.set(o.pid, k = { T: -1e9, prev: null, L: [] }); if (o.T <= k.T && k.T - o.T < 2) return false; if (o.T < k.T) { k.prev = null; k.L.length = 0; } k.T = o.T; k.L.push(o); if (k.L.length > 4) k.L.shift(); return true; }
  take() { const R = []; for (const k of this.q.values()) { if (!k.L.length) continue; if (k.prev) R.push(k.prev); R.push(...k.L); k.prev = k.L[k.L.length - 1]; k.L = []; } return R; }
  delete(pid) { this.q.delete(pid); }
}

// ---------- ほかの人の動き: 少し前の時刻を、なめらかにつないで出す ----------
const HELD = new Set(["out", "bal", "warp", "fly", "twist", "held", "vine", "wave", "ride", "spat", "glide"]);   // 場所が道のりで決まっていない（速さで先を読まない）
export class Track {
  constructor() { this.b = []; this.last = -99; this.late = 0.06; this.dev = 0.02; this.gap = 0.035; this.d = 0.12; this.stAt = -9; this.lt = -99; this.k = { x: 0, y: 0, z: 0 }; this.o = { x: 0, y: -99, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, st: "run", ground: true, s: 0, c: 0 }; }
  // 位置が届いた: 時刻の順に入れる（あとから届いた分も、間に入れて使う）
  add(r, T) {
    const b = this.b, n = b[b.length - 1]; if (n && n.T - r.T > 1) b.length = 0; if (n && r.T - n.T > 1) b.length = 0;
    if (b.length) { let i = b.length; while (i > 0 && b[i - 1].T > r.T) i--; if (i > 0 && b[i - 1].T === r.T) return; if (i < b.length) { if (i > 0) b.splice(i, 0, r); return; } this.gap += (clamp(r.T - n.T, 0, 0.2) - this.gap) * 0.05; }
    const l = clamp(T - r.T, -0.2, 1); this.dev += (Math.abs(l - this.late) - this.dev) * 0.06; this.late += (l - this.late) * 0.08; b.push(r); this.last = r.T; if (b.length > 40) b.shift();
  }
  get want() { return clamp(this.late + this.dev * 2.4 + this.gap * 1.2, 0.05, 0.4); }   // どのくらい前を見せるか（届くのがばらつくほど長く）
  at(t) {   // 時刻 t の場所（書きこみ先は this.o）
    const o = this.o, b = this.b, p = b[0], q = b[1]; let r = p;
    if (!q || t <= p.T) { const e = HELD.has(p.st) ? 0 : clamp(t - p.T, 0, 0.14); Object.assign(o, p); o.x += p.vx * e; o.z += p.vz * e; if (!p.ground) o.y += p.vy * e - (p.st === "run" || p.st === "dive" || p.st === "tumble" ? 11.5 * e * e : 0); return; }
    const h = q.T - p.T, k = clamp((t - p.T) / h, 0, 1), e = clamp(t - q.T, 0, 0.14); if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2 > Math.max(9, (h * 16) ** 2)) { Object.assign(o, k < 0.5 ? p : q); return; }
    const k2 = k * k, k3 = k2 * k, a = 2 * k3 - 3 * k2 + 1, c = -2 * k3 + 3 * k2, m0 = (k3 - 2 * k2 + k) * h, m1 = (k3 - k2) * h, sm = h < 0.3 && !HELD.has(p.st) && !HELD.has(q.st); r = k < 0.5 ? p : q; Object.assign(o, r);
    for (const [n, w] of [["x", "vx"], ["y", "vy"], ["z", "vz"]]) { const g = n === "y" && (p.ground || q.ground); o[n] = sm && !g ? p[n] * a + q[n] * c + p[w] * m0 + q[w] * m1 : p[n] + (q[n] - p[n]) * k; o[w] = p[w] + (q[w] - p[w]) * k; if (e > 0 && sm && !(n === "y" && q.ground)) o[n] += q[w] * e; }
    let da = q.yaw - p.yaw; da -= Math.round(da / TAU) * TAU; o.yaw = p.yaw + da * k;
  }
  sample(T, dt) {
    const o = this.o, b = this.b; if (!b.length) return null; this.d += clamp(this.want - this.d, -dt * 0.08, dt * 0.25); const t = Math.max(T - this.d, Math.min(this.lt, T)), pst = o.st, K = this.k, seen = this.lt > -90 && t - this.lt < 0.5; this.lt = t;
    // 続きが届くのがおくれて先読みしていたとき: 正しい場所へ、飛ばずに 0.1 秒ほどでなめらかに寄せる
    if (seen && this.g) { const u = { x: o.x, y: o.y, z: o.z }, g = this.g; this.at(g.t); const dx = g.x - o.x, dy = g.y - o.y, dz = g.z - o.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 1e-6 && d2 < 4 && !HELD.has(o.st)) { K.x += dx; K.y += dy; K.z += dz; } else if (d2 >= 4) K.x = K.y = K.z = 0; }
    while (b.length > 2 && b[1].T <= t) b.shift(); this.at(t); this.g = b[1] && t <= b[1].T ? null : { t, x: o.x, y: o.y, z: o.z };
    const f = Math.exp(-dt * 14); for (const n of ["x", "y", "z"]) { K[n] *= f; if (Math.abs(K[n]) < 1e-3) K[n] = 0; o[n] += K[n]; }
    if (o.st !== pst) this.stAt = t; o.stT = t - this.stAt; o.T = t; return o;
  }
}
// 描く時計: ホストの時計に合わせつつ、1コマごとの進みは画面の書きかえの間隔どおりにする（合わせた時計をそのまま使うと、1コマごとに数ミリ秒ゆれて、全部の動きがカクカクして見える）
export class Smooth {
  constructor() { this.t = null; }
  next(T, dt) { if (this.t === null || Math.abs(T - this.t - dt) > 0.12) this.t = T; else { this.t += dt; const e = T - this.t; this.t += clamp(e * Math.min(1, dt * 1.6), -dt * 0.06, dt * 0.06); } return this.t; }
  reset() { this.t = null; }
}
// ---------- 参加者 ----------
export class Client {
  // send(m) = ホストへ / now() = この端末の時計（ミリ秒）
  constructor({ send, now, onS = () => {}, onE = () => {} }) { this.send = send; this.now = now; this.onS = onS; this.onE = onE; this.pid = -1; this.S = null; this.off = null; this.lock = null; this.pings = []; this.tr = new Map(); this.pingAt = -1e9; this.npong = 0; }
  recv(m) {
    if (!m) return; if (m.t === "wel") this.pid = m.pid; else if (m.t === "q") this.pong(m);
    else if (m.t === "S") { const old = this.S; if (old && m.S.v < old.v) return; this.S = m.S; this.onS(m.S, old); }
    else if (m.t === "e") { if (this.S && m.r === this.S.r) this.onE(m.e); } else if (m.t === "log") { if (this.S && m.r === this.S.r) { for (const e of m.e) this.onE(e, true); this.onE({ k: "back", me: m.me }, true); } }
  }
  me() { return this.S && this.S.P.find(p => p.pid === this.pid); }
  p(pid) { return this.S && this.S.P.find(p => p.pid === pid); }
  // 時計合わせ: 何回か往復して、いちばん速かった回を使う
  ping() { const n = this.now(); if (n - this.pingAt < (this.npong < 8 ? 180 : 1500)) return; this.pingAt = n; this.send({ t: "p", a: n }); }
  pong(m) { const n = this.now(), rtt = n - m.a; if (rtt < 0 || rtt > 3000) return; this.npong++; this.rtt = rtt; this.pings.push({ rtt, off: m.h + rtt / 2 - n, at: n }); if (this.pings.length > 14) this.pings.shift(); this.off = this.pings.reduce((a, b) => b.rtt < a.rtt ? b : a).off; }
  host() { return this.now() + (this.off || 0); }
  // T0（ホストの時計）を 0 とした時刻。ラウンドのあいだは合わせ直さない（しかけが急に動かないように）
  setLock(T0) { this.lock = { T0, off: this.off || 0, n: this.npong }; }
  raceT(T0) { if (!this.lock || this.lock.T0 !== T0 || (this.lock.n < 4 && this.npong >= 4)) this.setLock(T0); return (this.now() + this.lock.off - T0) / 1000; }
  pos(L, T) { for (const r of L) { if (r.pid === this.pid) continue; let k = this.tr.get(r.pid); if (!k) this.tr.set(r.pid, k = new Track()); k.add(r, T); } }
  clearPos() { this.tr.clear(); }
}

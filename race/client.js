// 参加者がわ: 試合の状態 S・合わせた時計・ほかの人の位置（画面も通信も使わない。ホスト自身もこれを使う）
import { DT } from "./sim.js";
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2;
export const ST = ["run", "dive", "slide", "up", "tumble", "out", "bal", "can"];   // can = 大砲（ground なら筒の中、ちがえば飛んでいる）。3ビットなので、これで満員
// ---------- 位置のまとめ（1人 20 バイト）。場所は 2cm きざみで ±655m、進んだ距離は 1310m まで ----------
export const REC = 20;
export function enc(L) { const b = new ArrayBuffer(L.length * REC), v = new DataView(b); L.forEach((o, i) => { const k = i * REC, i8 = x => clamp(Math.round(x), -127, 127); v.setUint8(k, o.pid); v.setUint8(k + 1, Math.max(0, ST.indexOf(o.st)) | (o.ground ? 8 : 0) | (o.dash ? 16 : 0) | (o.rain ? 32 : 0) | (o.cheer ? 64 : 0) | (o.hide ? 128 : 0)); v.setInt32(k + 2, Math.round(o.T * 1000)); [o.x, o.y, o.z].forEach((q, j) => v.setInt16(k + 6 + j * 2, clamp(Math.round(q * 50), -32767, 32767))); v.setUint8(k + 12, Math.round(((o.yaw / TAU) % 1 + 1) * 256) & 255); v.setInt8(k + 13, i8(o.vx * 7)); v.setInt8(k + 14, i8(o.vy * 5)); v.setInt8(k + 15, i8(o.vz * 7)); v.setUint16(k + 16, clamp(Math.round(o.s * 50), 0, 65535)); v.setUint8(k + 18, o.c); v.setUint8(k + 19, (o.mag ? 1 : 0) | (o.dj ? 2 : 0) | (o.boots ? 4 : 0) | (o.bal ? 8 : 0)); }); return b; }
export function dec(b) { const v = new DataView(b), L = []; for (let k = 0; k + REC <= b.byteLength; k += REC) { const f = v.getUint8(k + 1), g = v.getUint8(k + 19); L.push({ pid: v.getUint8(k), st: ST[f & 7] || "run", ground: !!(f & 8), dash: !!(f & 16), rain: !!(f & 32), cheer: !!(f & 64), hide: !!(f & 128), T: v.getInt32(k + 2) / 1000, x: v.getInt16(k + 6) / 50, y: v.getInt16(k + 8) / 50, z: v.getInt16(k + 10) / 50, yaw: v.getUint8(k + 12) / 256 * TAU, vx: v.getInt8(k + 13) / 7, vy: v.getInt8(k + 14) / 5, vz: v.getInt8(k + 15) / 7, s: v.getUint16(k + 16) / 50, c: v.getUint8(k + 18), mag: !!(g & 1), dj: !!(g & 2), boots: !!(g & 4), bal: !!(g & 8) }); } return L; }
export const packMe = (p, T, x = {}) => ({ pid: p.pid, st: p.st, ground: p.ground, dash: p.dash > 0, rain: p.rain > 0, cheer: !!p.cheer, hide: false, T, x: p.x, y: p.y, z: p.z, yaw: p.yaw, vx: p.vx, vy: p.vy, vz: p.vz, s: p.maxS, c: Math.min(255, p.coins), mag: p.mag, dj: p.dj, boots: p.tumbleK < 1, bal: p.bal, ...x });

// ---------- ほかの人の動き: 少し前の時刻を、なめらかにつないで出す ----------
export class Track {
  constructor() { this.b = []; this.last = -99; this.late = 0.06; this.dev = 0.02; this.d = 0.12; this.stAt = -9; this.o = { x: 0, y: -99, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, st: "run", ground: true, s: 0, c: 0 }; }
  add(r, T) { const b = this.b, n = b[b.length - 1]; if (n && r.T <= n.T) { if (n.T - r.T < 1) return; b.length = 0; } const l = clamp(T - r.T, -0.2, 1); this.dev += (Math.abs(l - this.late) - this.dev) * 0.06; this.late += (l - this.late) * 0.08; if (n && r.T - n.T > 1) b.length = 0; b.push(r); this.last = r.T; if (b.length > 40) b.shift(); }
  get want() { return clamp(this.late + this.dev * 2.2 + 0.05, 0.07, 0.4); }   // どのくらい前を見せるか（届くのがばらつくほど長く）
  sample(T, dt) {
    const o = this.o, b = this.b; if (!b.length) return null; this.d += clamp(this.want - this.d, -dt * 0.08, dt * 0.25); const t = T - this.d; while (b.length > 2 && b[1].T <= t) b.shift();
    const p = b[0], q = b[1], pst = o.st; let r = p;
    if (!q || t <= p.T) { const e = clamp(t - p.T, 0, 0.14); Object.assign(o, p); o.x += p.vx * e; o.z += p.vz * e; if (!p.ground) o.y += p.vy * e; }
    else { const h = q.T - p.T, k = clamp((t - p.T) / h, 0, 1.0), e = Math.max(0, Math.min(0.14, t - q.T)); if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2 > Math.max(9, (h * 16) ** 2)) { Object.assign(o, k < 0.5 ? p : q); } else {
      const k2 = k * k, k3 = k2 * k, a = 2 * k3 - 3 * k2 + 1, c = -2 * k3 + 3 * k2, m0 = (k3 - 2 * k2 + k) * h, m1 = (k3 - k2) * h, sm = h < 0.3; r = k < 0.5 ? p : q; Object.assign(o, r); for (const [n, w] of [["x", "vx"], ["y", "vy"], ["z", "vz"]]) { const g = n === "y" && (p.ground || q.ground); o[n] = sm && !g ? p[n] * a + q[n] * c + p[w] * m0 + q[w] * m1 : p[n] + (q[n] - p[n]) * k; o[w] = p[w] + (q[w] - p[w]) * k; if (e > 0 && !(n === "y" && q.ground)) o[n] += q[w] * e; }
      let da = q.yaw - p.yaw; da -= Math.round(da / TAU) * TAU; o.yaw = p.yaw + da * k; } }
    if (o.st !== pst) this.stAt = t; o.stT = t - this.stAt; o.T = t; return o;
  }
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

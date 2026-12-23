// 1ラウンドぶんの「自分の動き」と、みんなに伝えるできごと（画面なしで動く。1人の練習でもオンラインでも同じもの）
import * as Sim from "./sim.js";
const { DT, P } = Sim;
export class Play {
  // out(m) = ホストへ送る / fx(e, p) = 音や見た目
  constructor({ kind, seed, n = 1, slot = 0, pid = -1, out = null, fx = null, watch = false }) {
    this.kind = kind; this.C = Sim.make(kind, seed, n); this.out = out; this.fx = fx || (() => {}); this.t = -99; this.acc = 0; this.mv = []; this.others = []; this.done = new Map(); this.over = watch; this.watch = watch; this.stop = false; this.nid = 0; this.used = new Set();
    const p = this.me = Sim.newPlayer(this.C, slot); p.pid = pid; p.others = this.others; p.gate = kind === "hammer" ? { q: this.C.start.q, v: this.C.startLine } : kind === "floor" ? { r: this.C.R - 0.6 } : null; if (watch) { p.dead = true; p.st = "out"; p.stT = 9; p.y = -99; }
    this.prev = { x: p.x, y: p.y, z: p.z, yaw: p.yaw };
  }
  mark() { const a = this.prev, p = this.me; a.x = p.x; a.y = p.y; a.z = p.z; a.yaw = p.yaw; }
  step(inp) {
    const p = this.me; this.mark(); if (this.t >= 0) p.gate = null; Sim.movers(this.C, this.t, this.mv); Sim.step(this.C, p, inp, this.t, DT, this.mv); this.t += DT;
    if (!p.ev.length) return; const ev = p.ev.splice(0), o = this.out, c = p.coins;
    for (const e of ev) {
      if (e.e === "tile") o && o({ t: "tile", i: e.k, T: e.t }); else if (e.e === "goal") { if (this.stop || this.over) continue; this.over = true; o && o({ t: "fin", T: p.fin, c }); } else if (e.e === "fall" && p.dead) { this.over = true; this.outT = this.t; o && o({ t: "out", T: this.t, c }); }
      else if (e.e === "slip") { this.C.ban = this.C.ban.filter(b => b.id !== e.id); o && o({ t: "banx", id: e.id }); } else if (e.e === "bal" && !this.stop) o && o({ t: "use", k: "bal", T: this.t });
      this.fx(e, p);
    }
  }
  // ラウンドが終わった: 残っている床はもう消えない。床の無い所を落ちている人は、風船でもどる
  end() { if (this.stop) return; this.stop = true; const C = this.C; if (!C.van) return; for (let i = 0; i < C.van.length; i++) if (C.van[i] > this.t) C.van[i] = Infinity; C.frozen = true; if (!this.over) this.me.bal = true; }
  // 時計が T になるまで進める。大きく遅れたとき（画面を離れていた・重かった）は、間を飛ばす
  to(T, inp) {
    if (Math.abs(T - this.t) > 0.5) { this.t = T - DT; this.C.t = this.t; }
    let n = 0; while (this.t + DT <= T) { this.step(inp); inp.jump = inp.dive = 0; n++; } this.acc = Math.max(0, Math.min(DT, T - this.t)); return n;
  }
  // 入り直したとき: さっきまで進んでいたチェックポイントから
  resume(m) { const p = this.me, C = this.C; if (!m || this.over) return; p.coins = m.c; if (this.kind !== "hammer" || !(m.s > 0)) return; C.coins.forEach((k, i) => { if (Sim.progress(C, ...k.p).s < m.s) p.got.add(i); }); let i = 0; while (i + 1 < C.cps.length && C.cps[i + 1].s <= m.s + 0.5) i++; p.cp = i; p.maxS = m.s; if (i > 0) p.gate = null; Sim.toCp(C, p, i); this.mark(); this.moved = true; }
  get tile() { return this.C.kind === "floor" && this.me.ground ? this.me.tile : -1; }
  // アイテムを使う
  use(k) {
    const p = this.me, T = this.t; if (this.over || this.stop || T < 0 || p.st === "out" || p.st === "bal" || k === "bal") return false; const f = Sim.fwd(p.yaw), m = { t: "use", k, T };
    if (k === "ban" || k === "wall") { const d = k === "ban" ? 0.9 : 2.1, fl = Sim.floorAt(this.C, p.x - f[0] * d, p.z - f[1] * d, p.y + 0.6) || Sim.floorAt(this.C, p.x, p.z, p.y + 0.6); if (!fl) return false; Object.assign(m, { x: p.x - f[0] * d, y: fl.h, z: p.z - f[1] * d, a: p.yaw, tile: fl.k ?? -1 }); if (k === "ban") m.id = p.pid + "-" + ++this.nid; this.put(k, { ...m, by: p.pid }); }
    else this.effect(k); this.fx({ e: "use", k }, p); this.out && this.out(m); return true;
  }
  effect(k) { const p = this.me; if (k === "dash") p.dash = P.DASH_T; else if (k === "boots") p.tumbleK = 0.5; else if (k === "mag") p.mag = true; else if (k === "dj") p.dj = true; else if (k === "bal") p.bal = true; }
  put(k, m) { this.C[k].push({ id: m.id, by: m.by, t: m.T, x: m.x, y: m.y, z: m.z, a: m.a, k: m.tile ?? -1 }); }
  // ほかの人のできごと
  remote(e) {
    const p = this.me; if (e.k === "tile") { if (this.C.van && e.i >= 0 && e.i < this.C.van.length) Sim.stepTile(this.C, e.i, e.T); } else if (e.k === "ban" || e.k === "wall") this.put(e.k, e); else if (e.k === "banx") this.C.ban = this.C.ban.filter(b => b.id !== e.id);
    else if (e.k === "rain") { if (e.to === p.pid) p.rain = P.RAIN_T; } else if (e.k === "fin" || e.k === "out") { this.done.set(e.p, e); if (e.p === p.pid && !this.over) { this.over = true; if (e.k === "out") { p.dead = true; p.st = "out"; p.stT = 9; } } }
    this.fx({ e: "remote", m: e }, p);
  }
}

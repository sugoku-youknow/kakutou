// 1ラウンドぶんの「自分の動き」と、みんなに伝えるできごと（画面なしで動く。1人の練習でもオンラインでも同じもの）
import * as Sim from "./sim.js";
const { DT, P } = Sim;
export class Play {
  // out(m) = ホストへ送る / fx(e, p) = 音や見た目
  constructor({ kind, seed, n = 1, slot = 0, pid = -1, out = null, fx = null, watch = false, lives = 1 }) {
    this.kind = kind; this.C = Sim.make(kind, seed, n); this.out = out; this.fx = fx || (() => {}); this.t = -99; this.acc = 0; this.mv = []; this.others = []; this.done = new Map(); this.over = watch; this.watch = watch; this.stop = false; this.nid = this.nl = 0; this.used = new Set(); this.pts = new Map();   // pts = 風船わりの点（ホストが決めたもの）
    const p = this.me = Sim.newPlayer(this.C, slot); p.pid = pid; p.others = this.others; p.lives = this.lives0 = lives; p.gate = this.C.gate || (this.C.mode === "race" && this.C.start ? { q: this.C.start.q, v: this.C.startLine } : null); if (watch) { p.dead = true; p.st = "out"; p.stT = 9; p.y = -99; }
    this.prev = { x: p.x, y: p.y, z: p.z, yaw: p.yaw };
  }
  mark() { const a = this.prev, p = this.me; a.x = p.x; a.y = p.y; a.z = p.z; a.yaw = p.yaw; }
  step(inp) {
    const p = this.me; this.mark(); if (this.t >= 0) p.gate = null; if (this.C.sees && this.C.sees.length) Sim.seeTick(this.C, [p, ...this.others], DT); Sim.movers(this.C, this.t, this.mv); Sim.step(this.C, p, inp, this.t, DT, this.mv); this.t += DT;
    if (!p.ev.length) return; const ev = p.ev.splice(0), o = this.out, c = p.coins;
    for (const e of ev) {
      if (e.e === "tile") o && o({ t: "tile", i: e.k, T: e.t }); else if (e.e === "goal") { if (this.stop || this.over) continue; this.over = true; o && o({ t: "fin", T: p.fin, c }); } else if (e.e === "fall" && p.dead) { this.over = true; this.outT = this.t; o && o({ t: "out", T: p.outT ?? this.t, c }); }
      else if (e.e === "door" || e.e === "step") { if (this.C.open[e.i] <= e.t) continue; this.C.open[e.i] = e.t; o && !this.stop && o({ t: "tile", i: e.i, T: e.t }); }
      else if (e.e === "crumb") { if (this.C.frozen) continue; Sim.stepCrumb(this.C, e.i, e.t); o && !this.stop && o({ t: "tile", i: 5000 + e.i, T: e.t }); }   // くずれる石は、扉と番号がまざらないように 5000 から
      else if (e.e === "pop") { if (this.stop || this.over || this.C.gone.has(e.i)) continue; this.C.gone.add(e.i); const m = { t: "pop", i: e.i, T: this.t, v: e.v, g: e.g }; if (o) o(m); else this.remote({ ...m, k: "pop", p: p.pid }); }
      else if (e.e === "slip") { this.C.ban = this.C.ban.filter(b => b.id !== e.id); o && o({ t: "banx", id: e.id }); } else if (e.e === "bal" && !this.stop) o && o({ t: "use", k: "bal", T: this.t });
      this.fx(e, p);
    }
  }
  // ラウンドが終わった: 残っている床はもう消えない。床の無い所を落ちている人は、風船でもどる
  end() { if (this.stop) return; this.stop = true; const C = this.C; if (C.kind !== "hammer") C.tEnd = this.t; if (!C.van) { if (C.mode === "live" && !this.over) { this.me.bal = true; this.me.lives = 9; } return; } for (let i = 0; i < C.van.length; i++) if (C.van[i] > this.t) C.van[i] = Infinity; C.frozen = true; if (!this.over) this.me.bal = true; }
  // 時計が T になるまで進める。大きく遅れたとき（画面を離れていた・重かった）は、間を飛ばす
  to(T, inp) {
    if (Math.abs(T - this.t) > 0.5) { this.t = T - DT; this.C.t = this.t; }
    let n = 0; while (this.t + DT <= T) { this.step(inp); inp.jump = inp.dive = 0; n++; } this.acc = Math.max(0, Math.min(DT, T - this.t)); return n;
  }
  // 入り直したとき: さっきまで進んでいたチェックポイントから
  resume(m) { const p = this.me, C = this.C; if (!m || this.over) return; p.coins = m.c; if (C.mode === "live") p.lives = 1; if (C.mode === "score") this.nl = 500 + Math.floor(this.t * 4); if (C.mode !== "race" || !(m.s > 0)) return; C.coins.forEach((k, i) => { if (k.s < m.s) p.got.add(i); }); let i = 0; while (i + 1 < C.cps.length && C.cps[i + 1].s <= m.s + 0.5) i++; p.cp = i; p.maxS = m.s; if (i > 0) p.gate = null; if (C.cpAt) { const j = C.cpAt(p, this.t); if (j >= 0) p.cp = j; } if (C.spot) { Sim.back(C, p, this.t); p.ev.length = 0; } else Sim.toCp(C, p, p.cp); if (C.back2) { const k = C.back2(m); if (k) { [p.x, p.y, p.z] = k.p; p.yaw = k.a; p.s = m.s; p.gate = null; } } this.mark(); this.moved = true; }
  get tile() { return this.C.kind === "floor" && this.me.ground ? this.me.tile : -1; }
  // アイテムを使う
  use(k) {
    const p = this.me, T = this.t; if (this.over || this.stop || T < 0 || p.st === "out" || p.st === "bal" || p.st === "can" || k === "bal") return false; const f = Sim.fwd(p.yaw), m = { t: "use", k, T };
    if (k === "ban" || k === "wall") { const d = k === "ban" ? 0.9 : 2.1, fl = Sim.floorAt(this.C, p.x - f[0] * d, p.z - f[1] * d, p.y + 0.6) || Sim.floorAt(this.C, p.x, p.z, p.y + 0.6); if (!fl) return false; Object.assign(m, { x: p.x - f[0] * d, y: fl.h, z: p.z - f[1] * d, a: p.yaw, tile: fl.k ?? -1 }); if (k === "ban") m.id = p.pid + "-" + ++this.nid; this.put(k, { ...m, by: p.pid }); }
    else this.effect(k); this.fx({ e: "use", k }, p); this.out && this.out(m); return true;
  }
  effect(k) { const p = this.me; if (k === "dash") p.dash = P.DASH_T; else if (k === "boots") p.tumbleK = 0.5; else if (k === "mag") p.mag = true; else if (k === "dj") p.dj = true; else if (k === "bal") p.bal = true; }
  put(k, m) { this.C[k].push({ id: m.id, by: m.by, t: m.T, x: m.x, y: m.y, z: m.z, a: m.a, k: m.tile ?? -1 }); }
  // ほかの人のできごと
  remote(e) {
    const p = this.me; if (e.k === "tile") { if (e.i >= 5000) Sim.stepCrumb(this.C, e.i - 5000, e.T); else if (this.C.van && e.i >= 0 && e.i < this.C.van.length) Sim.stepTile(this.C, e.i, e.T); else if (this.C.open && e.i >= 0 && e.i < this.C.open.length) this.C.open[e.i] = Math.min(this.C.open[e.i], e.T); }
    else if (e.k === "pop") { if (!this.C.gone) return; this.C.gone.add(e.i); if (e.g) { if (e.p === p.pid) { p.coins += e.g; this.fx({ e: "coin", v: e.g, pop: 1 }, p); } } else this.pts.set(e.p, (this.pts.get(e.p) || 0) + e.v); } else if (e.k === "ban" || e.k === "wall") this.put(e.k, e); else if (e.k === "banx") this.C.ban = this.C.ban.filter(b => b.id !== e.id);
    else if (e.k === "rain") { if (e.to === p.pid) p.rain = P.RAIN_T; } else if (e.k === "fin" || e.k === "out") { this.done.set(e.p, e); if (e.p === p.pid && !this.over) { this.over = true; if (e.k === "out") { p.dead = true; p.st = "out"; p.stT = 9; } } }
    this.fx({ e: "remote", m: e }, p);
  }
}

// 1ラウンドぶんの「自分の動き」と、みんなに伝えるできごと（画面なしで動く。1人の練習でもオンラインでも同じもの）
import * as Sim from "./sim.js"; import { kindOf, lvOf, NBAN, BOMB, DASH_T } from "./shop.js";
const { DT, P } = Sim;
export class Play {
  // out(m) = ホストへ送る / fx(e, p) = 音や見た目
  constructor({ kind, seed, n = 1, slot = 0, pid = -1, out = null, fx = null, watch = false, lives = 1, gear = null }) {
    this.kind = kind; this.C = Sim.make(kind, seed, n); this.out = out; this.fx = fx || (() => {}); this.t = -99; this.acc = 0; this.mv = []; this.others = []; this.done = new Map(); this.over = watch; this.watch = watch; this.stop = false; this.nid = 0;
    const p = this.me = Sim.newPlayer(this.C, slot); p.pid = pid; p.others = this.others; p.lives = this.lives0 = lives; if (gear) Sim.wear(p, gear.g, gear.sh, gear.key); p.gate = this.C.gate || (this.C.mode === "race" && this.C.start ? { q: this.C.start.q, v: this.C.startLine } : null); if (watch) { p.dead = true; p.st = "out"; p.stT = 9; p.y = -99; }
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
      else if (e.e === "sig") { if (this.C.frozen || this.stop) continue; Sim.signal(this.C, e.i, e.t); o && o({ t: "tile", i: 10000 + e.i, T: e.t }); }   // 合図（ボタン・色の入れかえ・すず など）は 10000 から
      else if (e.e === "slip") { this.C.ban = this.C.ban.filter(b => b.id !== e.id); o && o({ t: "banx", id: e.id, T: this.t }); } else if (e.e === "shield") o && !this.stop && o({ t: "sh", n: e.n }); else if (e.e === "bal" && !this.stop) o && o({ t: "use", s: "bal1", T: this.t }); else if (e.e === "gun") o && o({ t: "use", s: "pow1", T: this.t });
      else if (e.e === "act") { if (this.C.frozen || this.stop) continue; this.act(e.a, p.pid, e.t); o && o({ t: "act", a: e.a.map(v => Math.round(v * 100) / 100), T: e.t }); }   // 投げたヤシの実
      this.fx(e, p);
    }
  }
  act(a, by, T) { const L = this.C.nuts; while (L.length && this.t - L[0].T > 3) L.shift(); L.push({ by, T, x: a[0], y: a[1], z: a[2], vx: a[3], vy: a[4], vz: a[5] }); }
  // ラウンドが終わった: 残っている床はもう消えない。床の無い所を落ちている人は、風船でもどる
  end() { if (this.stop) return; this.stop = true; const C = this.C; if (C.kind !== "hammer") C.tEnd = this.t; if (!C.van) { if (C.mode === "live" && !this.over) { this.me.bal = true; this.me.lives = 9; } return; } for (let i = 0; i < C.van.length; i++) if (C.van[i] > this.t) C.van[i] = Infinity; C.frozen = true; if (!this.over) this.me.bal = true; }
  // 時計が T になるまで進める。大きく遅れたとき（画面を離れていた・重かった）は、間を飛ばす
  to(T, inp) {
    if (Math.abs(T - this.t) > 0.5) { Sim.carry(this.C, this.me, T - DT); this.t = T - DT; this.C.t = this.t; }
    let n = 0; while (this.t + DT <= T) { this.step(inp); inp.jump = inp.dive = 0; n++; } this.acc = Math.max(0, Math.min(DT, T - this.t)); return n;
  }
  // 入り直したとき: さっきまで進んでいたチェックポイントから
  resume(m, t = 0) {
    const p = this.me, C = this.C; if (!m) return;
    if (this.over && p.fin && C.mode === "race") { p.coins = m.c; p.maxS = Math.max(p.maxS, C.goalS); const g = Sim.pathAt(C, C.goalS + 1.2), fl = Sim.floorAt(C, g.p[0], g.p[2], g.p[1] + 2.5); if (fl) { p.x = g.p[0]; p.z = g.p[2]; p.y = fl.h; p.yaw = g.a; p.vx = p.vy = p.vz = 0; p.st = "run"; p.stT = 0; p.ground = true; p.gate = null; this.moved = true; } return; }   // ゴールしたあとに入り直した人は、ゴールの所から見る（2026-12-27。前はスタートに立っていた）
    if (this.over) return; p.coins = m.c; if (C.mode === "live" && t > 0) p.lives = 1; if (C.mode !== "race" || !(m.s > 0)) return; C.coins.forEach((k, i) => { if (k.s < m.s) p.got.add(i); }); let i = 0; while (i + 1 < C.cps.length && C.cps[i + 1].s <= m.s + 0.5) i++; p.cp = i; p.maxS = m.s; if (i > 0) p.gate = null; if (C.cpAt) { const j = C.cpAt(p, this.t); if (j >= 0) p.cp = j; } if (C.spot) { Sim.back(C, p, this.t); p.ev.length = 0; } else Sim.toCp(C, p, p.cp); if (C.back2) { const k = C.back2(m); if (k) { [p.x, p.y, p.z] = k.p; p.yaw = k.a; p.s = m.s; p.gate = null; } } this.mark(); this.moved = true; }
  get tile() { return this.C.kind === "floor" && this.me.ground ? this.me.tile : -1; }
  // 使う物を使う（s = 種類と段。"ban2" など）
  use(s) {
    const p = this.me, C = this.C, T = this.t, k = kindOf(s), lv = lvOf(s); if (this.over || this.stop || T < 0 || p.st === "out" || p.st === "bal" || p.st === "warp" || p.st === "gun" || p.st === "shot" || k === "bal" || k === "pow") return false; const f = Sim.fwd(p.yaw), r = Sim.rgt(p.yaw), m = { t: "use", s, T };
    if (k === "ban" || k === "mine") {   // 後ろに置く。何枚もあるときは、横とななめ後ろにちらす
      const L = [], ids = k === "ban" ? NBAN[lv] : 1; for (let i = 0; i < ids; i++) { const d = 0.9 + (i % 2) * 1.0 + (i > 2 ? 0.6 : 0), u = ids === 1 ? 0 : (i - (ids - 1) / 2) * (ids > 3 ? 0.95 : 1.25), x = p.x - f[0] * d + r[0] * u, z = p.z - f[1] * d + r[1] * u, fl = Sim.floorAt(C, x, z, p.y + 0.6, 0) || (i ? null : Sim.floorAt(C, p.x, p.z, p.y + 0.6)); if (fl) L.push({ id: p.pid + "-" + ++this.nid, x, y: fl.h, z, a: p.yaw, tile: fl.k ?? -1 }); } if (!L.length) return false; m.L = L; this.put({ L, by: p.pid, T, mine: k === "mine" ? lv : 0 });
    } else if (BOMB.r[lv] && (k === "stk" || k === "slp" || k === "smk")) {   // 前へ投げる: 床のある所のうち、いちばん遠く（7m まで）
      let to = null; for (const d of [7, 5.8, 4.6, 3.4, 2.2, 1]) { const x = p.x + f[0] * d, z = p.z + f[1] * d, fl = Sim.floorAt(C, x, z, p.y + 2.2, 0); if (fl && fl.h > p.y - 5) { to = [x, fl.h, z]; break; } } if (!to) return false; Object.assign(m, { id: p.pid + "-" + ++this.nid, fx: p.x, fy: p.y + 1, fz: p.z, x: to[0], y: to[1], z: to[2] }); this.area({ ...m, b: k, lv, by: p.pid });
    } else this.effect(s); this.fx({ e: "use", s, k }, p); this.out && this.out(m); return true;
  }
  effect(s) { const p = this.me, k = kindOf(s); if (k === "dash") p.dash = DASH_T[lvOf(s)]; else if (k === "bal") p.bal = true; }
  put(m) { for (const o of m.L) this.C.ban.push({ id: o.id, by: m.by, t: m.T, x: o.x, y: o.y, z: o.z, a: o.a, k: o.tile ?? -1, mine: m.mine || 0 }); }
  area(m) { const L = this.C.area; for (let i = L.length - 1; i >= 0; i--) if (this.t > L[i].T + Sim.AREA_FLY + L[i].dur) L.splice(i, 1); L.push({ id: m.id, by: m.by, k: m.b, lv: m.lv, T: m.T, fx: m.fx, fy: m.fy, fz: m.fz, x: m.x, y: m.y, z: m.z, r: BOMB.r[m.lv], dur: BOMB.dur[m.lv] }); }
  pay(v) { const p = this.me; if (this.watch || this.stop) return; p.coins += v; this.fx({ e: "coin", v, pop: 1 }, p); if (this.over && this.out) this.out({ t: "pay", T: Math.max(this.t, p.fin || 0), c: p.coins }); }   // ゴールしたあと・脱落したあとの分は、位置の知らせでは届かないので、別に知らせる（2026-12-27）
  // ほかの人のできごと
  remote(e) {
    const p = this.me; if (e.k === "tile") { if (e.i >= 10000) Sim.signal(this.C, e.i - 10000, e.T); else if (e.i >= 5000) Sim.stepCrumb(this.C, e.i - 5000, e.T); else if (this.C.van && e.i >= 0 && e.i < this.C.van.length) Sim.stepTile(this.C, e.i, e.T); else if (this.C.open && e.i >= 0 && e.i < this.C.open.length) this.C.open[e.i] = Math.min(this.C.open[e.i], e.T); }
    else if (e.k === "act") { if (this.C.nuts) this.act(e.a, e.by, e.T); }
    else if (e.k === "ban") this.put(e); else if (e.k === "area") this.area(e);
    else if (e.k === "banx") { const b = this.C.ban.find(b => b.id === e.id); this.C.ban = this.C.ban.filter(b => b.id !== e.id); if (b && b.by === p.pid && e.p !== p.pid) this.pay(b.mine === 3 ? 500 : 100); e.b = b; }   // 自分の置いた物にだれかがかかった: お金がもらえる
    else if (e.k === "fin" || e.k === "out") { this.done.set(e.p, e); if (e.p === p.pid && !this.over) { this.over = true; if (e.k === "fin") p.fin = e.T; else { p.dead = true; p.st = "out"; p.stT = 9; } } }
    this.fx({ e: "remote", m: e }, p);
  }
}

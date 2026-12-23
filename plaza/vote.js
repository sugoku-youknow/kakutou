// 広場の投票（2026-12-23 作成）。ホストの端末だけで動かす。画面も通信も使わない（index.html がつなぐ）
//   だれが数に入るか: 広場にいる人（pz）で、観戦でなく、応答がある人（away でない）
//   全員が入れたら少し待って（GRACE。そのあいだに変えたり、だれか来たら取り消し）抽選 → 決まったゲームへ
//   抽選は 1 票 = くじ 1 枚。全員が同じなら、そのゲームになる
(function (root) {
  const GRACE = 1500, SPIN = 4200, SAME = 2200, FORCE = 700;
  class PlazaVote {
    // send(m) = みんな（自分も）に知らせる / go(key) = そのゲームへ移る / rnd = 0〜1 の乱数
    constructor({ send, go, rnd = Math.random, setTimer = (f, ms) => setTimeout(f, ms), clearTimer = t => clearTimeout(t) }) {
      Object.assign(this, { send, go, rnd, setTimer, clearTimer }); this.list = []; this.ph = "open"; this.tm = null; this.pick = null;
    }
    voters() { return this.list.filter(m => m.pz && !m.spec && !m.away); }
    get ready() { const v = this.voters(); return this.list.filter(m => !m.away).length >= 2 && v.length > 0 && v.every(m => m.v); }
    // だれかが来た・抜けた・投票した・観戦を切り替えたときに、いまの一覧を渡す
    update(list) {
      this.list = list; if (this.ph === "draw") return;
      if (this.ready) {
        const k = this.voters().map(m => m.id + ":" + m.v).join(); if (this.ph === "soon" && k === this.key) return;
        this.stop(); this.key = k; this.ph = "soon"; this.tm = this.setTimer(() => this.draw(), GRACE); this.send({ t: "vs", ph: "soon" });
      } else if (this.ph === "soon") { this.stop(); this.ph = "open"; this.send({ t: "vs", ph: "open" }); }
    }
    draw() {
      const v = this.voters(); if (!this.ready) { this.ph = "open"; this.send({ t: "vs", ph: "open" }); return; }
      const w = v[Math.min(v.length - 1, Math.floor(this.rnd() * v.length))], keys = [...new Set(v.map(m => m.v))];
      this.start(w.v, keys, keys.length > 1 ? SPIN : SAME, false);
    }
    // ホストが強制的に決める（ひとりのときも、抽選の途中でも使える）
    force(key) { if (this.gone) return; this.start(key, [key], FORCE, true); }
    start(pick, keys, ms, force) {
      this.stop(); this.ph = "draw"; this.pick = pick; this.send({ t: "draw", pick, keys, ms, force });
      this.tm = this.setTimer(() => {   // 抽選のあいだにみんな抜けていたら、始めずにもどる
        if (!force && this.list.filter(m => !m.away).length < 2) { this.reset(); return; }
        this.gone = true; this.go(pick);
      }, ms);
    }
    stop() { if (this.tm != null) this.clearTimer(this.tm); this.tm = null; }
    reset() { this.stop(); this.ph = "open"; this.key = this.pick = null; this.gone = false; this.send({ t: "vs", ph: "open" }); this.update(this.list); }
    close() { this.stop(); this.ph = "open"; this.list = []; this.key = this.pick = null; this.gone = false; }
  }
  root.PlazaVote = PlazaVote; if (typeof module === "object" && module) module.exports = { PlazaVote, GRACE, SPIN, SAME, FORCE };
})(typeof window === "object" ? window : globalThis);

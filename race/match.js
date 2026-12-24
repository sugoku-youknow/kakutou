// 試合の進行（ホストだけが動かす。画面も通信も使わないので、これだけで試せる）
// 待合室 lobby → 準備 load → ラウンド round → 結果 result → お店 shop → …（ラウンド数だけくり返し）→ 表彰 final
// 変わるたびに、全部の状態 S をみんなに送る（入り直した人にも S と、そのラウンドのできごと log を送るだけですむ）
export const STAGES = {
  hammer: { name: "ハンマー坂", kind: "race", limit: 180, how: "ハンマーをよけて、先にゴール！" },
  floor: { name: "消える床", kind: "live", limit: 120, how: "踏んだ床は消える。最後まで残れ！" },
  doors: { name: "はずれ扉", kind: "race", limit: 180, how: "ときどき光る扉が当たり。はずれは、はね返される！" },
  rope: { name: "ぐるぐる縄跳び", kind: "live", limit: 90, two: 1, how: "低い棒は跳ぶ、高い棒はダイブ。落ちずに残れ！" },
  panels: { name: "絵合わせパネル", kind: "live", limit: 90, two: 1, how: "床の絵を覚えて、出された絵の上に立て！" },
  snow: { name: "雪玉すべり台", kind: "race", limit: 120, how: "木と、後ろから来る雪玉をよけて、すべりおりろ！" },
  cannon: { name: "大砲アイランド", kind: "race", limit: 150, how: "大砲に入って、次の島を向いたらジャンプで発射！" },
  tower: { name: "スライムの塔", kind: "race", limit: 150, how: "上がってくるスライムに飲まれる前に、塔を登れ！" },
  ship: { name: "嵐の甲板", kind: "live", limit: 90, two: 1, how: "旗と矢印の方へ船がかたむく。海に落ちずに残れ！" },
  balloon: { name: "風船わり", kind: "score", limit: 75, how: "続けて跳ぶほど高くなる。高い風船ほど点が大きい！" },
  // 11〜20（1 ハンマー坂・3 はずれ扉 といっしょに course2.js）
  wind: { name: "大風車", kind: "race", limit: 180, how: "回る羽根に乗って、まん中を通って、つぎの羽根へ！" },
  press: { name: "ブロック工場", kind: "race", limit: 180, how: "流れてくる壁と、落ちてくるプレスを、すきを見てかけぬけろ！" },
  swing: { name: "見えない道", kind: "race", limit: 180, how: "本物の床は1本道だけ。ゆれるつり床は、近づいたら乗れ！" },
  seesaw: { name: "シーソー橋", kind: "race", limit: 180, how: "乗った人の重さでかたむく。みんなの反対がわを通れ！" },
  kinoko: { name: "きのこジャンプ", kind: "race", limit: 180, how: "きのこではねて進め。着地に合わせてジャンプを押すと、もっと高い！" },
  logs: { name: "ぐるぐるドラム", kind: "race", limit: 180, how: "回る筒と丸太の上を、穴をよけて走りぬけろ！" },
  pinball: { name: "ピンボール坂", kind: "race", limit: 180, how: "はじく柱・玉・フリッパーをかわして、坂の上へ！" },
  moon: { name: "UFOライト", kind: "race", limit: 180, how: "ふわっと大ジャンプ。見回るUFOの光に入ると、うしろへ飛ばされる！" },
  ruins: { name: "迷路の遺跡", kind: "race", limit: 180, how: "踏んだ石は落ちる。迷路では、扉を押して道をさがせ！" },
  ice: { name: "氷のサーキット", kind: "race", limit: 180, how: "つるつるのコースを2周。早めに曲がって、つららと石をよけろ！" },
};
// two = 2〜3人のときは、2回落ちるまで続けられる（1回で終わると短すぎるため）。0 にすると、いつでも1回で終わり
export const livesOf = (k, n) => STAGES[k].two && n < 4 ? 2 : 1;
export const ptsOf = r => [10, 7, 5, 3, 2][r - 1] || 1;
export const ITEMS = {
  ban: { n: "バナナの皮", c: 4, d: "後ろに置く。踏んだ人は転ぶ" },
  dash: { n: "ダッシュドリンク", c: 5, d: "3秒間、足が速くなる" },
  boots: { n: "ふんばりブーツ", c: 6, d: "このラウンド、転んでもすぐ起きる" },
  mag: { n: "コイン磁石", c: 6, d: "このラウンド、近くのコインを引きよせる" },
  wall: { n: "通せんぼ風船", c: 6, d: "後ろに風船の壁を5秒出す" },
  rain: { n: "雨雲", c: 8, d: "ポイントがいちばん上の相手を4秒遅くする" },
  dj: { n: "二段ジャンプ靴", c: 12, d: "このラウンド、空中でもう1回跳べる" },
  bal: { n: "復活バルーン", c: 12, d: "落ちたとき、自動で助けてくれる（1回）" },
};
export const HOLD = 2, MAXP = 8, ROUNDS = [3, 5, 7, 10];
const LEAD = 6500, LOADMAX = 9000, GRACE = 500, RESULT = 8300, SHOP = 20000, SILENT = 5000;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export class Match {
  constructor({ send, now, rnd = Math.random, rounds = 5 }) {
    this.send = send; this.now = now; this.rnd = rnd; this.next = 0; this.ids = new Map(); this.rec = new Map(); this.log = []; this.dirty = false; this.endAt = 0;
    this.S = { sc: "lobby", v: 0, rounds: ROUNDS.includes(rounds) ? rounds : 5, r: 0, order: [], P: [], R: null, rank: null, until: 0 };
  }
  // ---------- 出入り ----------
  p(pid) { return this.S.P.find(p => p.pid === pid); }
  get playing() { return this.S.sc !== "lobby"; }
  active() { return this.S.P.filter(p => !p.spec); }
  // 番号（pid）を返すだけ。つながりを登録してから welcome(pid) を呼ぶと、今の状態が届く
  // 同じ人（同じタブ、または同じ端末で切れている人）なら、元の席にもどす
  join(m) {
    const tab = String(m.tab || "").slice(0, 16), dev = String(m.dev || "").slice(0, 16), seat = this.S.P.find(p => tab && this.ids.get(p.pid).tab === tab) || this.S.P.find(p => !p.on && dev && this.ids.get(p.pid).dev === dev);
    if (seat) { this.cut(seat.pid); seat.on = true; this.ids.set(seat.pid, { tab, dev, want: !m.spec }); this.dirty = true; return seat.pid; }
    const used = new Set(this.S.P.map(p => p.col)); let col = 0; while (used.has(col)) col++;
    const pid = this.next++, spec = !!m.spec || this.playing || this.active().length >= MAXP, base = String(m.name || "").replace(/\s+/g, " ").trim().slice(0, 10) || "ゲスト"; let name = base, k = 2; while (this.S.P.some(p => p.name === name)) name = base.slice(0, 9) + k++;
    this.ids.set(pid, { tab, dev, want: !m.spec }); this.S.P.push({ pid, name, av: clamp(Math.floor(+m.av) || 0, 0, 24), col: col % 8, on: true, spec, pts: 0, coins: 0, items: [], rd: false }); this.dirty = true; return pid;
  }
  welcome(pid) { this.flush(pid); }
  // 消える床の途中で切れた人は、最後に動いていた時刻でそのラウンドは終わり（入り直して上の階から始められないように）
  cut(pid) { const S = this.S, c = this.rec.get(pid); if (S.sc !== "round" || !c || c.out || STAGES[S.R.kind].kind !== "live" || this.raceT() < 0) return; c.out = Math.max(0.01, c.T); this.relay({ k: "out", p: pid, T: c.out }); }
  drop(pid) { const p = this.p(pid); if (!p || !p.on) return; this.cut(pid); p.on = false; if (!this.playing || p.spec) { this.S.P = this.S.P.filter(q => q !== p); this.ids.delete(pid); } this.dirty = true; this.flush(); }
  // ---------- 送る ----------
  flush(only) {
    if (this.dirty) { this.dirty = false; this.S.v++; for (const p of this.S.P) if (p.on) this.send(p.pid, { t: "S", S: this.S }); }
    if (only !== undefined && this.rec.size) { const c = this.rec.get(only); this.send(only, { t: "log", r: this.S.r, e: this.log, me: c ? { s: c.s, c: c.c, fin: c.fin, out: c.out } : null }); }
  }
  relay(e, except) { this.log.push(e); for (const p of this.S.P) if (p.on && p.pid !== except) this.send(p.pid, { t: "e", r: this.S.r, e }); }
  // ---------- 進める ----------
  setRounds(n) { if (this.S.sc === "lobby" && ROUNDS.includes(n)) { this.S.rounds = n; this.dirty = true; this.flush(); } }
  start(order) {
    if (this.S.sc !== "lobby" || this.active().filter(p => p.on).length < 2) return false; const K = Object.keys(STAGES), o = []; let bag = [];
    while (o.length < this.S.rounds) { if (!bag.length) bag = [...K]; const run = o.length > 2 && o.slice(-3).every(k => STAGES[k].kind === "race"), c0 = bag.filter(k => k !== o[o.length - 1]), c1 = c0.filter(k => STAGES[k].kind !== "race"), c = run && c1.length ? c1 : c0, k = (c.length ? c : K.filter(k => k !== o[o.length - 1]))[Math.floor(this.rnd() * (c.length || K.length - 1))]; o.push(k); bag = bag.filter(x => x !== k); }   // 全部のステージが出るまで同じものは出さない。レースが3回続いたら、次はちがう遊び
    this.S.order = order || o; for (const p of this.S.P) Object.assign(p, { pts: 0, coins: 0, items: [], rd: false, last: 0 }); this.S.r = 0; this.begin(); return true;
  }
  begin() {
    const S = this.S, ids = this.active().map(p => p.pid); for (const p of S.P) p.rd = false; this.log = []; this.rec.clear(); this.endAt = 0;
    for (const i of ids) this.rec.set(i, { fin: 0, out: 0, s: 0, c: 0, T: 0, at: 0, pt: 0 }); this.pops = new Set(); S.R = { kind: S.order[S.r], seed: 1 + Math.floor(this.rnd() * 1e6), ids, T0: 0, lives: livesOf(S.order[S.r], ids.length) }; S.rank = null; S.sc = "load"; S.until = this.now() + LOADMAX; this.dirty = true; this.flush();
  }
  raceT() { return (this.now() - this.S.R.T0) / 1000; }
  // 人からの知らせ
  on(pid, m) {
    const S = this.S, p = this.p(pid); if (!p || !m) return; const c = this.rec.get(pid);
    if (m.t === "rdy" && S.sc === "load" && m.r === S.r) { p.rd = true; this.tick(); }
    else if (S.sc === "round" && m.r === S.r && c) {
      const T = clamp(+m.T || 0, 0, STAGES[S.R.kind].limit), live = !c.fin && !c.out; if (m.c !== undefined) c.c = Math.max(c.c, clamp(m.c | 0, 0, 25));
      if (m.t === "fin" && live && STAGES[S.R.kind].kind === "race") { c.fin = Math.max(T, 0.01); this.relay({ k: "fin", p: pid, T: c.fin }); }
      else if (m.t === "out" && live && STAGES[S.R.kind].kind === "live") { c.out = Math.max(T, 0.01); this.relay({ k: "out", p: pid, T: c.out }); }
      else if (m.t === "tile" && live) this.relay({ k: "tile", i: m.i | 0, T }, pid);
      else if (m.t === "pop" && live && STAGES[S.R.kind].kind === "score") { const i = m.i | 0; if (this.pops.has(i)) return; this.pops.add(i); const g = m.g ? 5 : 0, v = g ? 0 : clamp(m.v | 0, 1, 3); c.pt += v; this.relay({ k: "pop", i, p: pid, T, v, g }); }   // 早い者勝ち: 先にホストへ届いた人のもの
      else if (m.t === "banx") this.relay({ k: "banx", id: String(m.id).slice(0, 12) }, pid);
      else if (m.t === "use" && live) this.use(p, m, T);
    } else if (S.sc === "shop" && !p.spec) {
      const it = ITEMS[m.k];
      if (m.t === "buy" && it && !p.rd && p.items.length < HOLD && p.coins >= it.c) { p.coins -= it.c; p.items.push(m.k); p.fresh = (p.fresh || 0) + 1; this.dirty = true; }
      else if (m.t === "back" && !p.rd && p.fresh > 0 && (m.i | 0) >= p.items.length - p.fresh && p.items[m.i | 0]) { p.coins += ITEMS[p.items[m.i | 0]].c; p.items.splice(m.i | 0, 1); p.fresh--; this.dirty = true; }   // いま買った物だけ返せる
      else if (m.t === "ready") { p.rd = !!m.v; this.dirty = true; }
      this.flush(); this.tick();
    }
  }
  use(p, m, T) {
    const i = p.items.indexOf(m.k); if (i < 0) return; p.items.splice(i, 1); p.fresh = 0; const n = v => clamp(+v || 0, -650, 650), at = { x: n(m.x), y: n(m.y), z: n(m.z), a: +m.a || 0, tile: Number.isInteger(m.tile) ? m.tile : -1 };
    if (m.k === "ban") this.relay({ k: "ban", id: String(m.id).slice(0, 12), by: p.pid, T, ...at }, p.pid); else if (m.k === "wall") this.relay({ k: "wall", by: p.pid, T, ...at }, p.pid);
    else if (m.k === "rain") { const o = this.S.R.ids.map(q => [this.p(q), this.rec.get(q)]).filter(([q, c]) => q && q.on && q !== p && !c.fin && !c.out).sort((a, b) => b[0].pts - a[0].pts || b[1].s - a[1].s || a[0].pid - b[0].pid)[0]; if (o) this.relay({ k: "rain", by: p.pid, to: o[0].pid, T }); }
    else this.relay({ k: "use", i: m.k, by: p.pid, T }, p.pid);
    this.dirty = true; this.flush();
  }
  // 位置の知らせ（通信の部分から呼ばれる）: 進んだ距離とコインを覚えておく（途中で切れても順位とコインが残る）
  pos(pid, o) { const c = this.rec.get(pid); if (!c || this.S.sc !== "round") return; c.at = this.now(); c.T = Math.max(c.T, o.T); if (!c.fin && !c.out) { c.s = Math.max(c.s, o.s); c.c = Math.max(c.c, o.c); } }
  tick() {
    const S = this.S, now = this.now(), on = this.active().filter(p => p.on);
    if (S.sc === "load") { if (now >= S.until || (on.length && on.every(p => p.rd))) { S.R.T0 = now + LEAD; S.sc = "round"; for (const c of this.rec.values()) c.at = S.R.T0; this.dirty = true; } }
    else if (S.sc === "round") {
      const st = STAGES[S.R.kind], t = this.raceT(), L = [...this.rec].map(([pid, c]) => ({ p: this.p(pid), c })).filter(x => x.p);
      if (st.kind === "live" && t > 0) for (const { p, c } of L) if (!c.out && now - c.at > SILENT) { c.out = Math.max(0.01, c.T || t - SILENT / 1000); this.relay({ k: "out", p: p.pid, T: c.out }); }   // 画面を離れた・切れた人は、最後に動いていた時刻で終わり
      const left = L.filter(({ p, c }) => p.on && !c.fin && !c.out).length, fin = L.filter(x => x.c.fin).length, solo = L.length < 2;
      const done = st.kind === "score" ? left === 0 : st.kind === "race" ? left === 0 || (fin > 0 && left <= 1 && !solo) : left <= (solo ? 0 : 1);
      if (!done) this.endAt = 0; else if (!this.endAt) this.endAt = now + GRACE;   // 決まる直前のゴールが、おくれて届くのを少し待つ
      if ((this.endAt && now >= this.endAt) || t >= st.limit + GRACE / 1000) this.close();
    } else if (S.sc === "result" && now >= S.until) { if (S.r + 1 >= S.order.length) this.final(); else { S.sc = "shop"; S.until = now + SHOP; for (const p of S.P) { p.rd = false; p.fresh = 0; } this.dirty = true; } }
    else if (S.sc === "shop") { if (on.length && on.every(p => p.rd)) { if (S.until > now + 900) { S.until = now + 900; this.dirty = true; } } if (now >= S.until) { S.r++; this.begin(); } }
    this.flush();
  }
  close() {
    const S = this.S, st = STAGES[S.R.kind], L = [...this.rec].map(([pid, c]) => ({ pid, ...c })).filter(c => this.p(c.pid)), key = st.kind === "score" ? c => c.pt : st.kind === "race" ? c => c.fin ? 1e6 - c.fin : c.s : c => c.out ? c.out : 1e6; L.sort((a, b) => key(b) - key(a)); let rk = 0;
    S.rank = L.map((c, i) => { if (!i || Math.abs(key(L[i - 1]) - key(c)) > 0.0005) rk = i + 1; const p = this.p(c.pid), add = ptsOf(rk); p.pts += add; p.coins += c.c; p.last = rk; return { pid: c.pid, rk, add, c: c.c, fin: c.fin, out: c.out, s: c.s, pt: c.pt }; }); S.sc = "result"; S.until = this.now() + RESULT; this.log = []; this.dirty = true; this.flush();
  }
  final() { const S = this.S, L = this.active().sort((a, b) => b.pts - a.pts || a.last - b.last); let rk = 0; S.rank = L.map((p, i) => { if (!i || L[i - 1].pts !== p.pts || L[i - 1].last !== p.last) rk = i + 1; return { pid: p.pid, rk, pts: p.pts }; }); S.sc = "final"; S.until = 0; this.dirty = true; }
  // ホストが試合をやめる
  abort() { if (this.playing) { this.S.sc = "final"; this.again(); } }
  // もう一度: 待合室へ。見ていた人も次から参加
  again() { const S = this.S; if (S.sc !== "final") return; S.P = S.P.filter(p => { if (!p.on) this.ids.delete(p.pid); return p.on; }); let n = S.P.filter(p => !p.spec).length; for (const p of S.P) { if (p.spec && this.ids.get(p.pid).want && n < MAXP) { p.spec = false; n++; } Object.assign(p, { pts: 0, coins: 0, items: [], rd: false }); } S.sc = "lobby"; S.R = S.rank = null; S.order = []; S.r = 0; this.log = []; this.dirty = true; this.flush(); }
}

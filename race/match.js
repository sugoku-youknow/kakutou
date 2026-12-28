// 試合の進行（ホストだけが動かす。画面も通信も使わないので、これだけで試せる）
import { info, canBack, kindOf, lvOf, slotsOf, stock, put, SHIELD, NBAN, BOMB, ROOMS } from "./shop.js";
// 待合室 lobby → 準備 load → ラウンド round → 結果 result → お店 shop → …（ラウンド数だけくり返し）→ 表彰 final
// 変わるたびに、全部の状態 S をみんなに送る（入り直した人にも S と、そのラウンドのできごと log を送るだけですむ）
export const STAGES = {
  hammer: { name: "ハンマー坂", kind: "race", limit: 180, how: "ハンマーをよけて、まっすぐ山の頂上へ。黄色いふちは、つかんで登れる！" },
  floor: { name: "消える床", kind: "live", limit: 120, how: "踏んだ床は消える。最後まで残れ！" },
  rope: { name: "ぐるぐる縄跳び", kind: "live", limit: 90, two: 1, how: "低い棒は跳ぶ、高い棒はダイブ。落ちずに残れ！" },
  panels: { name: "絵合わせパネル", kind: "live", limit: 90, two: 1, how: "床の絵を覚えて、出された絵の上に立て！" },
  snow: { name: "雪玉すべり台", kind: "race", limit: 120, how: "木と、後ろから来る雪玉をよけて、すべりおりろ！" },
  ship: { name: "嵐の甲板", kind: "live", limit: 90, two: 1, how: "旗と矢印の方へ船がかたむく。海に落ちずに残れ！" },
  // ここから下と、ハンマー坂は course2.js
  wind: { name: "大風車", kind: "race", limit: 180, how: "回る羽根と大車輪に乗り、風とロープで空の上をわたれ！" },
  press: { name: "ブロック工場", kind: "race", limit: 180, how: "4階だての工場を、昇降機とはしごで上へ。最後はすべり台で外へ！" },
  swing: { name: "見えない道", kind: "race", limit: 180, how: "がけをすべり下りて、向こうのがけを登れ。マス目の床は、本物が1本道だけ！" },
  seesaw: { name: "シーソー橋", kind: "race", limit: 180, how: "どの板をわたるかは自由。人が乗るとかたむくので、すいている道をえらべ！" },
  kinoko: { name: "きのこジャンプ", kind: "race", limit: 180, how: "きのこではねて大木の上へ。着地に合わせてジャンプを押すと、もっと高い！" },
  logs: { name: "ぐるぐるドラム", kind: "race", limit: 180, how: "山の上から海まで川下り。岩と、回る筒の穴をよけろ！" },
  pinball: { name: "ピンボール坂", kind: "race", limit: 180, how: "巨大な台の上へ登れ。緑の土管は先へ、赤い土管はもどされる！" },
  moon: { name: "UFOライト", kind: "race", limit: 180, how: "ロケットのまわりを、ふわっと大ジャンプで上へ。動くUFOの光はよけろ！" },
  ruins: { name: "迷路の遺跡", kind: "race", limit: 180, how: "迷路をぬけて、ピラミッドをよじ登れ。踏んだ石は落ちる！" },
  dam: { name: "水門ダム", kind: "race", limit: 180, how: "水が満ちたら泳いで上へ、引いたら底の近道へ。大波は、合わせて跳べば乗れる！" },
  jungle: { name: "つるわたりジャングル", kind: "race", limit: 180, how: "つるは、いちばん高い所ではなすと遠くへ。サイの背中に跳び乗れば、木の上まで一直線！" },
  kitchen: { name: "巨大キッチン", kind: "race", limit: 200, how: "トースターは、灯が3つついて「チン」の瞬間に跳ぶと上のたなまで！ 炭酸のふたは、みんなで跳びはねるほど早く飛ぶ！" },
  owl: { name: "フクロウがころんだ", kind: "race", limit: 200, how: "フクロウが見ている間は、ぴたっと止まろう！ 草むらの中と、はっぱをかぶったそろそろ歩きは見つからない。" },
  roof: { name: "屋上パルクール", kind: "race", limit: 180, how: "かべをけってビルの上へ。レールにのれば速い！落ちても、下の道からもどれる" },
  ice: { name: "氷のサーキット", kind: "race", limit: 180, how: "つるつるのコースを2周。早めに曲がって、つららと石をよけろ！" },
};
// two = 2〜3人のときは、2回落ちるまで続けられる（1回で終わると短すぎるため）。0 にすると、いつでも1回で終わり
export const livesOf = (k, n) => STAGES[k].two && n < 4 ? 2 : 1;
export const ptsOf = r => [10, 7, 5, 3, 2][r - 1] || 1;
export const MAXP = 8, ROUNDS = [1, 3, 5, 7, 10];
// ホストが選んだステージ（出る順）。知らない名前と、同じ物の2つめは捨てる
const okPicks = L => [...new Set((Array.isArray(L) ? L : []).filter(k => Object.hasOwn(STAGES, k)))].slice(0, ROUNDS[ROUNDS.length - 1]);
const LEAD = 6500, LOADMAX = 9000, GRACE = 500, RESULT = 8300, SHOP = 60000, RESTOCK = 10000, SILENT = 5000;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, FRESH = () => ({ pts: 0, coins: 0, items: [], g: {}, sh: 0, key: 0, rd: false, last: 0 }), CMAX = 60000, BOMB_K = new Set(["stk", "slp", "smk"]);

export class Match {
  // alone() = ホストの電波が切れていて、だれの知らせも届かない間 true
  constructor({ send, now, rnd = Math.random, rounds = 5, picks = [], alone = () => false }) {
    this.alone = alone; this.cutT = this.calm = 0; this.send = send; this.now = now; this.rnd = rnd; this.next = 0; this.ids = new Map(); this.rec = new Map(); this.log = []; this.dirty = false; this.endAt = 0;
    this.S = { sc: "lobby", v: 0, rounds: ROUNDS.includes(rounds) ? rounds : 5, picks: okPicks(picks), r: 0, order: [], P: [], R: null, rank: null, until: 0, shop: null };
  }
  // ---------- 出入り ----------
  p(pid) { return this.S.P.find(p => p.pid === pid); }
  get playing() { return this.S.sc !== "lobby"; }
  active() { return this.S.P.filter(p => !p.spec); }
  // name = 画面に出す名前（10 文字まで）、pn = パーティの名前そのまま（ゲーム一覧の成績は、この名前で数える。2026-12-27）
  // 番号（pid）を返すだけ。つながりを登録してから welcome(pid) を呼ぶと、今の状態が届く
  // 同じ人（同じタブ、または同じ端末で切れている人）なら、元の席にもどす
  join(m) {
    const tab = String(m.tab || "").slice(0, 16), dev = String(m.dev || "").slice(0, 16), seat = this.S.P.find(p => tab && this.ids.get(p.pid).tab === tab) || this.S.P.find(p => !p.on && dev && this.ids.get(p.pid).dev === dev);
    if (seat) { this.cut(seat.pid); seat.on = true; this.ids.set(seat.pid, { tab, dev, want: !m.spec }); this.dirty = true; return seat.pid; }
    const used = new Set(this.S.P.map(p => p.col)); let col = 0; while (used.has(col)) col++;
    const pid = this.next++, spec = !!m.spec || this.playing || this.active().length >= MAXP, base = String(m.name || "").replace(/\s+/g, " ").trim().slice(0, 10) || "ゲスト"; let name = base, k = 2; while (this.S.P.some(p => p.name === name)) name = base.slice(0, 9) + k++;
    this.ids.set(pid, { tab, dev, want: !m.spec }); this.S.P.push({ pid, name, pn: String(m.name || "").slice(0, 12), av: clamp(Math.floor(+m.av) || 0, 0, 24), col: col % 8, on: true, spec, ...FRESH() }); this.dirty = true; return pid;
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
  // 選んだステージは、はじめのラウンドから順に出る。ラウンド数より多い分は使わない（ラウンドをふやすと、また使う）。足りない分はおまかせ
  setPicks(L) { if (this.S.sc === "lobby") { this.S.picks = okPicks(L); this.dirty = true; this.flush(); } }
  start(order) {
    if (this.S.sc !== "lobby" || this.active().filter(p => p.on).length < 2) return false; const K = Object.keys(STAGES), o = this.S.picks.slice(0, this.S.rounds); let bag = K.filter(k => !o.includes(k));
    while (o.length < this.S.rounds) { if (!bag.length) bag = [...K]; const run = o.length > 2 && o.slice(-3).every(k => STAGES[k].kind === "race"), c0 = bag.filter(k => k !== o[o.length - 1]), c1 = c0.filter(k => STAGES[k].kind !== "race"), c = run && c1.length ? c1 : c0, k = (c.length ? c : K.filter(k => k !== o[o.length - 1]))[Math.floor(this.rnd() * (c.length || K.length - 1))]; o.push(k); bag = bag.filter(x => x !== k); }   // 全部のステージが出るまで同じものは出さない。レースが3回続いたら、次はちがう遊び
    this.S.order = order || o; for (const p of this.S.P) Object.assign(p, FRESH()); this.S.shop = null; this.S.r = 0; this.begin(); return true;
  }
  begin() {
    const S = this.S, ids = this.active().map(p => p.pid); for (const p of S.P) p.rd = false; this.log = []; this.rec.clear(); this.endAt = 0;
    for (const i of ids) this.rec.set(i, { fin: 0, out: 0, s: 0, c: 0, cT: -9, T: 0, at: 0 }); S.shop = null; S.R = { kind: S.order[S.r], seed: 1 + Math.floor(this.rnd() * 1e6), ids, T0: 0, lives: livesOf(S.order[S.r], ids.length) }; S.rank = null; S.sc = "load"; S.until = this.now() + LOADMAX; this.dirty = true; this.flush();
  }
  raceT() { return (this.now() - this.S.R.T0) / 1000; }
  // 人からの知らせ
  on(pid, m) {
    const S = this.S, p = this.p(pid); if (!p || !m) return; const c = this.rec.get(pid);
    if (m.t === "rdy" && S.sc === "load" && m.r === S.r) { p.rd = true; this.tick(); }
    else if (m.t === "em") { if (S.sc === "final" && Number.isInteger(m.k) && m.k > 0 && m.k < 16) for (const q of S.P) if (q.on && q.pid !== pid) this.send(q.pid, { t: "e", r: S.r, e: { k: "em", p: pid, i: m.k } }); }   // 表彰台のエモート（記録には残さない）
    else if (S.sc === "round" && m.r === S.r && c) {
      const T = clamp(+m.T || 0, 0, STAGES[S.R.kind].limit), live = !c.fin && !c.out; if (m.c !== undefined && T >= c.cT) { c.c = clamp(m.c | 0, 0, CMAX); c.cT = T; }   // お金は落ちるとへるので、いちばん新しい知らせを使う
      if (m.t === "fin" && live && STAGES[S.R.kind].kind === "race") { c.fin = Math.max(T, 0.01); this.relay({ k: "fin", p: pid, T: c.fin }); }
      else if (m.t === "out" && live && STAGES[S.R.kind].kind === "live") { c.out = Math.max(T, 0.01); this.relay({ k: "out", p: pid, T: c.out }); }
      else if (m.t === "tile" && live) this.relay({ k: "tile", i: m.i | 0, T }, pid);
      else if (m.t === "act" && live) { if (Array.isArray(m.a) && m.a.length === 6 && m.a.every(v => Number.isFinite(v) && Math.abs(v) < 700)) this.relay({ k: "act", a: m.a, by: pid, T }, pid); }
      else if (m.t === "banx") this.relay({ k: "banx", id: String(m.id).slice(0, 12), p: pid }, pid);
      else if (m.t === "sh") { p.sh = clamp(m.n | 0, 0, p.sh); this.dirty = true; this.flush(); }
      else if (m.t === "use" && live) this.use(p, m, T);
    } else if (S.sc === "shop" && !p.spec) {
      const q = S.shop.L[m.i | 0], it = q && info(q.s);
      if (m.t === "buy" && it && q.s === m.s && q.c === m.c && q.n > 0 && p.coins >= q.c && this.can(p, it)) {
        const old = it.g ? p.g[it.k] || 0 : it.s ? p.sh : 0; p.coins -= q.c; if (!it.key) q.n--; if (it.g) p.g[it.k] = it.lv; else if (it.s) p.sh = SHIELD[it.lv]; else if (it.key) p.key = it.lv; else p.items.push(q.s); if (!it.key) p.buys.push({ i: m.i | 0, s: q.s, c: q.c, old }); if (!q.n) q.at = this.now() + RESTOCK; this.dirty = true;
      } else if (m.t === "back") {   // いま買った物は、同じ台にもどせる（はらった分がかえる）
        const j = p.buys.findIndex(b => b.i === (m.i | 0)), b = p.buys[j]; if (!b || q.s !== b.s || !canBack(p, b)) return; const t = info(b.s); if (t.g) { if (b.old) p.g[t.k] = b.old; else delete p.g[t.k]; } else if (t.s) p.sh = b.old; else p.items.splice(p.items.lastIndexOf(b.s), 1); p.coins += b.c; p.buys.splice(j, 1); q.n++; q.at = 0; this.dirty = true;
      } else if (m.t === "candy" && !p.candy) { p.candy = [50, 100, 100, 100, 200, 200, 300, 500][Math.floor(this.rnd() * 8)]; p.coins += p.candy; this.dirty = true; }
      else if (m.t === "ready" && p.rd !== !!m.v) { p.rd = !!m.v; this.dirty = true; }
      this.flush(); this.tick();
    }
  }
  // その品物を買えるか（もっと良い物を持っている・手がいっぱい・順番ちがいのカギ、は買えない）
  can(p, it) { return it.g ? (p.g[it.k] || 0) < it.lv : it.s ? p.sh < SHIELD[it.lv] : it.key ? p.key === it.lv - 1 : p.items.length < slotsOf(p); }
  use(p, m, T) {
    const i = p.items.indexOf(m.s); if (i < 0) return; p.items.splice(i, 1); const k = kindOf(m.s), lv = lvOf(m.s), n = v => clamp(+v || 0, -650, 650), id = String(m.id).slice(0, 12);
    if (k === "ban" || k === "mine") this.relay({ k: "ban", by: p.pid, T, mine: k === "mine" ? lv : 0, L: (Array.isArray(m.L) ? m.L : []).slice(0, NBAN[k === "ban" ? lv : 1]).map(o => ({ id: String(o.id).slice(0, 12), x: n(o.x), y: n(o.y), z: n(o.z), a: +o.a || 0, tile: Number.isInteger(o.tile) ? o.tile : -1 })) }, p.pid);
    else if (BOMB_K.has(k)) this.relay({ k: "area", id, by: p.pid, T, b: k, lv, fx: n(m.fx), fy: n(m.fy), fz: n(m.fz), x: n(m.x), y: n(m.y), z: n(m.z) }, p.pid);
    else this.relay({ k: "use", i: m.s, by: p.pid, T }, p.pid);
    this.dirty = true; this.flush();
  }
  // 位置の知らせ（通信の部分から呼ばれる）: 進んだ距離とコインを覚えておく（途中で切れても順位とコインが残る）
  pos(pid, o) { const c = this.rec.get(pid); if (!c || this.S.sc !== "round") return; c.at = this.now(); c.T = Math.max(c.T, o.T); if (!c.fin && !c.out) { c.s = Math.max(c.s, o.s); if (o.T >= c.cT) { c.c = clamp(o.c, 0, CMAX); c.cT = o.T; } } }
  tick() {
    const S = this.S, now = this.now(), on = this.active().filter(p => p.on), gap = now - (this.tk ?? now); this.tk = now;
    if (gap > 800) for (const [pid, c] of this.rec) if (pid) c.at = Math.min(now, c.at + gap);   // ホスト（0 番）が画面を離れていて止まっていた間は、ほかの人が「だまっていた」時間に数えない（2026-12-27。前は、もどった瞬間に全員が脱落した）
    // Android ではページが動いたまま電波だけが止まるので、上の gap では分からない。ホストの電波が切れている間は、進行も「だまっている人」の判定も止める（2026-12-27。前は、ホストが約 11 秒離れると、動いているゲストが全員脱落した）
    if (S.sc !== "lobby" && this.alone()) { if (!this.cutT) this.cutT = now - gap; for (const [pid, c] of this.rec) if (pid) c.at = now; return; }
    if (this.cutT) { const d = now - this.cutT; this.cutT = 0; this.calm = now + 5000; this.endAt = 0; for (const [pid, c] of this.rec) if (pid) c.at = this.calm; if (S.sc !== "round" && S.until) { S.until += d; this.dirty = true; } }   // もどったあと 5 秒は、ほかの人の知らせ（たまっていたゴールなど）が届くのを待つ
    if (S.sc === "load") { if (now >= S.until || (on.length && on.every(p => p.rd))) { S.R.T0 = now + LEAD; S.sc = "round"; for (const c of this.rec.values()) c.at = S.R.T0; this.dirty = true; } }
    else if (S.sc === "round") {
      const st = STAGES[S.R.kind], t = this.raceT(), L = [...this.rec].map(([pid, c]) => ({ p: this.p(pid), c })).filter(x => x.p);
      if (st.kind === "live" && t > 0) for (const { p, c } of L) if (!c.out && now - c.at > SILENT) { c.out = Math.max(0.01, c.T || t - SILENT / 1000); this.relay({ k: "out", p: p.pid, T: c.out }); }   // 画面を離れた・切れた人は、最後に動いていた時刻で終わり
      const left = L.filter(({ p, c }) => p.on && !c.fin && !c.out).length, fin = L.filter(x => x.c.fin).length, solo = L.filter(({ p, c }) => p.on || c.T > 0).length < 2;   // 始まる前にぬけた人は数えない（1 人だけ残ったら、1 人で遊ぶ）
      const done = st.kind === "race" ? left === 0 || (fin > 0 && left <= 1 && !solo) : t > 0 && left <= (solo ? 0 : 1);
      if (!done) this.endAt = 0; else if (!this.endAt) this.endAt = now + GRACE;   // 決まる直前のゴールが、おくれて届くのを少し待つ
      if (now >= this.calm && ((this.endAt && now >= this.endAt) || t >= st.limit + GRACE / 1000)) this.close();
    } else if (S.sc === "result" && now >= S.until) { if (S.r + 1 >= S.order.length) this.final(); else { S.sc = "shop"; S.until = now + SHOP; S.shop = stock(this.rnd, on.length, S.order.slice(S.r + 1).some(k => STAGES[k].kind === "race")); for (const p of S.P) { p.rd = false; p.buys = []; p.candy = 0; } this.dirty = true; } }
    else if (S.sc === "shop") { let k = 0; ROOMS.forEach((m, r) => { const L = S.shop.L.slice(k, k + m); for (const q of L) if (!q.n && q.at && now >= q.at && S.until - now > 6000) { const o = put(this.rnd, r, on.length, new Set(L.map(e => e.s)), S.shop.fest); for (const p of S.P) p.buys = (p.buys || []).filter(b => S.shop.L[b.i] !== q); delete q.off; Object.assign(q, o, { at: 0, nw: 1 }); this.dirty = true; } k += m + (r < 3 ? 1 : 0); });   // 売り切れた台には、少しして新しい品物がならぶ
      if (on.length && on.every(p => p.rd)) { if (S.until > now + 900) { S.until = now + 900; this.dirty = true; } } if (now >= S.until) { S.r++; this.begin(); } }
    this.flush();
  }
  close() {
    const S = this.S, st = STAGES[S.R.kind], L = [...this.rec].map(([pid, c]) => ({ pid, ...c })).filter(c => this.p(c.pid)), key = st.kind === "race" ? c => c.fin ? 1e6 - c.fin : c.s : c => c.out ? c.out : 1e6; L.sort((a, b) => key(b) - key(a)); let rk = 0;
    S.rank = L.map((c, i) => { if (!i || Math.abs(key(L[i - 1]) - key(c)) > 0.0005) rk = i + 1; const p = this.p(c.pid), add = ptsOf(rk); p.pts += add; p.coins += c.c; p.last = rk; return { pid: c.pid, rk, add, c: c.c, fin: c.fin, out: c.out, s: c.s }; }); S.sc = "result"; S.until = this.now() + RESULT; this.log = []; this.dirty = true; this.flush();
  }
  final() { const S = this.S, L = this.active().sort((a, b) => b.pts - a.pts || a.last - b.last); let rk = 0; S.rank = L.map((p, i) => { if (!i || L[i - 1].pts !== p.pts || L[i - 1].last !== p.last) rk = i + 1; return { pid: p.pid, rk, pts: p.pts }; }); S.sc = "final"; S.until = 0; this.dirty = true; }
  // ホストが試合をやめる
  abort() { if (this.playing) { this.S.sc = "final"; this.again(); } }
  // もう一度: 待合室へ。見ていた人も次から参加
  again() { const S = this.S; if (S.sc !== "final") return; S.P = S.P.filter(p => { if (!p.on) this.ids.delete(p.pid); return p.on; }); let n = S.P.filter(p => !p.spec).length; for (const p of S.P) { if (p.spec && this.ids.get(p.pid).want && n < MAXP) { p.spec = false; n++; } Object.assign(p, FRESH()); } S.sc = "lobby"; S.shop = null; S.R = S.rank = null; S.order = []; S.r = 0; this.log = []; this.dirty = true; this.flush(); }
}

// 将棋バトル: 将棋のルールだけを受け持つ部品（画面・通信とは関係なし。Node でもテストできる）。
//
// 盤: 81 マスの配列。番号 = 段(0〜8) * 9 + 列(0〜8)。列 0 が 9 筋（先手から見て左はし）、段 0 が一段目。
// 駒: 数字。1歩 2香 3桂 4銀 5金 6角 7飛 8玉、成ると +8（9と 10杏 11圭 12全 14馬 15龍）。先手はプラス、後手はマイナス。
// 持ち駒: h[0] = 先手、h[1] = 後手。それぞれ [0, 歩, 香, 桂, 銀, 金, 角, 飛] の枚数。
// 指し手: USI の書き方の文字（"7g7f"、成りは "8h2b+"、打つのは "P*5e"）。対局は、これをスペース区切りでつないだ文字で保存する。
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api; else root.Shogi = api;
})(typeof self !== "undefined" ? self : this, function () {
  const P = 1, L = 2, N = 3, S = 4, G = 5, B = 6, R = 7, K = 8;
  const LET = " PLNSGBRK";
  const KANJI = ["", "歩", "香", "桂", "銀", "金", "角", "飛", "玉", "と", "杏", "圭", "全", "", "馬", "龍"];
  const KIF = ["", "歩", "香", "桂", "銀", "金", "角", "飛", "玉", "と", "成香", "成桂", "成銀", "", "馬", "龍"];
  const ZEN = "１２３４５６７８９", KAN = "一二三四五六七八九";

  // 動き方 [段の差, 列の差]（先手から見て。後手は段を逆にする）
  const STEP = {
    [P]: [[-1, 0]],
    [N]: [[-2, -1], [-2, 1]],
    [S]: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 1]],
    [G]: [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0]],
    [K]: [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]],
    14: [[-1, 0], [1, 0], [0, -1], [0, 1]],
    15: [[-1, -1], [-1, 1], [1, -1], [1, 1]],
  };
  STEP[9] = STEP[10] = STEP[11] = STEP[12] = STEP[G];
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]], ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const SLIDE = { [L]: [[-1, 0]], [B]: DIAG, 14: DIAG, [R]: ORTH, 15: ORTH };

  function start() {
    const b = new Array(81).fill(0);
    const back = [L, N, S, G, K, G, S, N, L];
    for (let c = 0; c < 9; c++) { b[c] = -back[c]; b[18 + c] = -P; b[54 + c] = P; b[72 + c] = back[c]; }
    b[10] = -R; b[16] = -B; b[64] = B; b[70] = R;
    return { b, h: [[0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0]], turn: 0 };
  }
  const clone = p => ({ b: p.b.slice(), h: [p.h[0].slice(), p.h[1].slice()], turn: p.turn });
  const sqName = i => (9 - i % 9) + "abcdefghi"[(i / 9) | 0];
  const sqIdx = s => { const f = +s[0], r = "abcdefghi".indexOf(s[1]); return f >= 1 && f <= 9 && r >= 0 ? r * 9 + 9 - f : -1; };

  // 相手の駒が、マス sq に利いているか（by: 利かせている側 0 / 1）
  function attacked(b, sq, by) {
    const sg = by ? -1 : 1, r0 = (sq / 9) | 0, c0 = sq % 9;
    // sq から逆向きにたどって、そこへ動ける駒があるかを見る
    for (let t = 1; t <= 15; t++) {
      const st = STEP[t]; if (!st) continue;
      for (const [dr, dc] of st) {
        const r = r0 - dr * sg, c = c0 - dc;
        if (r >= 0 && r < 9 && c >= 0 && c < 9 && b[r * 9 + c] === t * sg) return true;
      }
    }
    for (const [dr, dc] of ORTH) {
      let r = r0 + dr, c = c0 + dc;
      while (r >= 0 && r < 9 && c >= 0 && c < 9) {
        const v = b[r * 9 + c];
        if (v) { const a = v * sg; if (a === R || a === 15 || (a === L && dc === 0 && dr === sg)) return true; break; }
        r += dr; c += dc;
      }
    }
    for (const [dr, dc] of DIAG) {
      let r = r0 + dr, c = c0 + dc;
      while (r >= 0 && r < 9 && c >= 0 && c < 9) {
        const v = b[r * 9 + c];
        if (v) { const a = v * sg; if (a === B || a === 14) return true; break; }
        r += dr; c += dc;
      }
    }
    return false;
  }
  const kingSq = (b, side) => b.indexOf(side ? -K : K);
  function inCheck(p, side) { const k = kingSq(p.b, side); return k >= 0 && attacked(p.b, k, side ^ 1); }

  // 行き所のない駒になるか（t: 成っていない駒の種類、r: 動いた先の段）
  function dead(t, r, side) {
    const d = side ? 8 - r : r;   // 相手陣のいちばん奥から数えた段
    return ((t === P || t === L) && d === 0) || (t === N && d <= 1);
  }

  // 手を盤に反映する（m: { from, to, drop, promo }）。取り消すための情報を返す
  function make(p, m) {
    const side = p.turn, sg = side ? -1 : 1, u = { cap: 0, mv: 0 };
    if (m.drop) { p.b[m.to] = m.drop * sg; p.h[side][m.drop]--; }
    else {
      u.mv = p.b[m.from]; u.cap = p.b[m.to];
      p.b[m.from] = 0; p.b[m.to] = m.promo ? u.mv + 8 * sg : u.mv;
      if (u.cap) { let a = Math.abs(u.cap); if (a > 8) a -= 8; if (a !== K) p.h[side][a]++; }
    }
    p.turn ^= 1;
    return u;
  }
  function unmake(p, m, u) {
    p.turn ^= 1;
    const side = p.turn;
    if (m.drop) { p.b[m.to] = 0; p.h[side][m.drop]++; }
    else {
      p.b[m.from] = u.mv; p.b[m.to] = u.cap;
      if (u.cap) { let a = Math.abs(u.cap); if (a > 8) a -= 8; if (a !== K) p.h[side][a]--; }
    }
  }

  // 王手のことを考えない手の一覧（二歩・行き所のない駒は除く）
  function pseudo(p, dropsToo) {
    const out = [], side = p.turn, sg = side ? -1 : 1, b = p.b;
    const add = (from, to, a) => {
      const r0 = (from / 9) | 0, r1 = (to / 9) | 0;
      const zone = side ? (r0 >= 6 || r1 >= 6) : (r0 <= 2 || r1 <= 2);
      if (a < K && a !== G && zone) out.push({ from, to, drop: 0, promo: true });
      if (!dead(a, r1, side)) out.push({ from, to, drop: 0, promo: false });
    };
    for (let i = 0; i < 81; i++) {
      const v = b[i]; if (!v || (v > 0) !== (sg > 0)) continue;
      const a = Math.abs(v), r0 = (i / 9) | 0, c0 = i % 9;
      if (STEP[a]) for (const [dr, dc] of STEP[a]) {
        const r = r0 + dr * sg, c = c0 + dc;
        if (r < 0 || r > 8 || c < 0 || c > 8) continue;
        const w = b[r * 9 + c];
        if (!w || (w > 0) !== (sg > 0)) add(i, r * 9 + c, a);
      }
      if (SLIDE[a]) for (const [dr, dc] of SLIDE[a]) {
        let r = r0 + dr * sg, c = c0 + dc;
        while (r >= 0 && r < 9 && c >= 0 && c < 9) {
          const w = b[r * 9 + c];
          if (!w || (w > 0) !== (sg > 0)) add(i, r * 9 + c, a);
          if (w) break;
          r += dr * sg; c += dc;
        }
      }
    }
    if (dropsToo) for (let t = P; t <= R; t++) {
      if (!p.h[side][t]) continue;
      for (let c = 0; c < 9; c++) {
        if (t === P) { let has = false; for (let r = 0; r < 9; r++) if (b[r * 9 + c] === P * sg) { has = true; break; } if (has) continue; }   // 二歩
        for (let r = 0; r < 9; r++) if (!b[r * 9 + c] && !dead(t, r, side)) out.push({ from: -1, to: r * 9 + c, drop: t, promo: false });
      }
    }
    return out;
  }
  // 自分の玉が取られる手になっていないか。歩を打つ手は打ち歩詰めでないかも見る
  function safe(p, m, noMateTest) {
    const side = p.turn, u = make(p, m);
    let ok = !inCheck(p, side);
    if (ok && m.drop === P && !noMateTest && inCheck(p, side ^ 1) && !hasMove(p)) ok = false;
    unmake(p, m, u);
    return ok;
  }
  // 1 つでも指せる手があるか
  function hasMove(p) {
    for (const m of pseudo(p, false)) if (safe(p, m)) return true;
    for (const m of pseudo(p, true)) if (m.drop && safe(p, m)) return true;
    return false;
  }
  const usiOf = m => m.drop ? LET[m.drop] + "*" + sqName(m.to) : sqName(m.from) + sqName(m.to) + (m.promo ? "+" : "");
  function legal(p0) {
    const p = clone(p0), out = [];
    for (const m of pseudo(p, true)) if (safe(p, m)) { m.usi = usiOf(m); out.push(m); }
    return out;
  }
  function parse(p, usi) {
    if (/^[PLNSGBR]\*[1-9][a-i]$/.test(usi)) return { from: -1, to: sqIdx(usi.slice(2)), drop: LET.indexOf(usi[0]), promo: false, usi };
    if (/^[1-9][a-i][1-9][a-i]\+?$/.test(usi)) return { from: sqIdx(usi.slice(0, 2)), to: sqIdx(usi.slice(2, 4)), drop: 0, promo: usi[4] === "+", usi };
    return null;
  }
  // 手を指した後の局面（ルールに合わない手なら null）
  function play(p, usi) {
    const m = legal(p).find(x => x.usi === usi); if (!m) return null;
    const q = clone(p); make(q, m); return q;
  }
  const key = p => p.b.join() + "/" + p.h[0].join() + "/" + p.h[1].join() + "/" + p.turn;

  // 「▲７六歩(77)」の形の文字
  function moveText(p, m, last) {
    const v = m.drop || Math.abs(p.b[m.from]);
    const same = last != null && last === m.to;
    const at = same ? "同" : ZEN[8 - m.to % 9] + KAN[(m.to / 9) | 0];
    const zone = r => p.turn ? r >= 6 : r <= 2;
    const could = !m.drop && v < K && v !== G && (zone((m.from / 9) | 0) || zone((m.to / 9) | 0));
    return {
      short: (p.turn ? "△" : "▲") + at + KIF[v] + (m.promo ? "成" : could && !dead(v, (m.to / 9) | 0, p.turn) ? "不成" : m.drop ? "打" : ""),
      from: m.drop ? "" : "(" + (9 - m.from % 9) + (((m.from / 9) | 0) + 1) + ")",
    };
  }

  // 保存してある指し手の文字から、対局の全部の局面を作り直す。
  // 返すもの: { pos: [はじめ, 1手目のあと, …], moves: [{ usi, from, to, drop, promo, text, from2, check }], bad: ルールに合わない手が見つかった手数（なければ 0） }
  function replay(str, base) {
    const list = String(str || "").trim().split(/\s+/).filter(Boolean);
    // base: 前に作ったもの。続きだけ計算する（1 手ごとに最初から作り直さない）
    const g = base && base.moves.length <= list.length && base.moves.every((m, i) => m.usi === list[i]) && !base.bad
      ? { pos: base.pos.slice(), moves: base.moves.slice(), bad: 0 } : { pos: [start()], moves: [], bad: 0 };
    for (let i = g.moves.length; i < list.length; i++) {
      const p = g.pos[i], m = parse(p, list[i]), q = m && play(p, list[i]);
      if (!q) { g.bad = i + 1; break; }
      const t = moveText(p, m, i ? g.moves[i - 1].to : null);
      m.text = t.short; m.from2 = t.from; m.piece = m.drop || Math.abs(p.b[m.from]); m.cap = m.drop ? 0 : Math.abs(p.b[m.to]);
      m.check = inCheck(q, q.turn);
      g.moves.push(m); g.pos.push(q);
    }
    return g;
  }
  // いちばん新しい局面で、対局が終わっているか。終わっていなければ null
  //   { w: 勝った側 "s" / "g"、引き分けは "d"、why: "mate"（詰み）/ "rep"（千日手）/ "perp"（連続王手の千日手） }
  function outcome(g) {
    const n = g.moves.length, p = g.pos[n], name = ["s", "g"];
    if (!hasMove(clone(p))) return { w: name[p.turn ^ 1], why: "mate" };
    const k = key(p), at = [];
    for (let i = n; i >= 0; i -= 2) if (key(g.pos[i]) === k) at.push(i);   // 手番が同じ局面だけ比べればよい
    if (at.length >= 4) {
      const first = at[3];   // 4 回のうち最初の 1 回
      for (const side of [0, 1]) {
        let all = true;
        for (let i = first; i < n; i++) if (g.pos[i].turn === side && !g.moves[i].check) { all = false; break; }
        if (all) return { w: name[side ^ 1], why: "perp" };   // ずっと王手をかけていた側の負け
      }
      return { w: "d", why: "rep" };
    }
    return null;
  }

  // テスト用: SFEN を読む
  function fromSfen(s) {
    const [bd, tn, hd] = s.split(" "), p = { b: [], h: [[0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0]], turn: tn === "w" ? 1 : 0 };
    let pr = 0;
    for (const ch of bd) {
      if (ch === "/") continue;
      if (ch === "+") { pr = 8; continue; }
      if (ch >= "1" && ch <= "9") { for (let i = 0; i < +ch; i++) p.b.push(0); continue; }
      const t = LET.indexOf(ch.toUpperCase()) + pr; p.b.push(ch === ch.toUpperCase() ? t : -t); pr = 0;
    }
    if (hd && hd !== "-") for (const m of hd.matchAll(/(\d*)([A-Za-z])/g)) p.h[m[2] === m[2].toUpperCase() ? 0 : 1][LET.indexOf(m[2].toUpperCase())] += +(m[1] || 1);
    return p;
  }
  function perft(p, d) {
    let n = 0;
    for (const m of pseudo(p, true)) {
      if (!safe(p, m)) continue;
      if (d === 1) { n++; continue; }
      const u = make(p, m); n += perft(p, d - 1); unmake(p, m, u);
    }
    return n;
  }

  return { start, clone, legal, play, replay, outcome, inCheck, kingSq, sqIdx, sqName, KANJI, KIF, fromSfen, perft, hasMove };
});

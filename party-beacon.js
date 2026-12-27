// party-beacon.js（2026-11-06 作成、2026-11-07 に作り直し）
// すべてのゲームのページで PeerJS のすぐあとに読み込む。ゲームごとの通信とは別の、パーティ共通の「合図の通り道」。
//
// 1. 通信の道を増やす: PeerJS の Peer に STUN サーバーを足す（直接つながりやすくなり、遠くの中継を通らずにすむ = ラグが減る）。
// 2. ホストがゲームの中にいるあいだ、パーティの番号（ykg-party-番号）で待ち受ける。
//    - ゲーム一覧から遅れてつながってきたゲスト → 「このゲームへ」（go）と伝えて同じゲームへ来てもらう。
//    - ゲームの中のゲスト → つながったままにして、ホストが一覧へ戻るとき「戻って」（back）と伝える。
// 3. ゲストはゲームの中で、ホストの待ち受けにつながっておく。
//    - back が来た、またはつながりが切れた（ホストがページを離れた。Android の戻るも）→ ゲーム一覧へ。
//    - ホストが別のゲームにいる → そのゲームへ。ホストが一覧にいる → 一覧へ。
// 4. どの戻り方（ゲームの中のボタン・Android の戻る）でも、ゲーム一覧へは同じ ykgToGames() で戻る。
//    履歴を積まない（location.replace）ので、戻るで前のゲームのページが開き直されることがない。
// 5. パーティの待ち合わせ画面 ykgLobby（2026-11-07）: どのゲームでも、ゲームを開いて最初に出る画面を同じ構図にする。
//    名前の変更はゲーム一覧（ホーム）でだけ行う（待ち合わせ画面には出さない）。
(function () {
  const peersAll = new Set();   // このページで作った Peer
  // ---------- 1. STUN を足す ----------
  if (typeof Peer === "function" && !Peer.__ykg) {
    const ICE = {
      iceServers: [
        { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
        { urls: "stun:stun.cloudflare.com:3478" },
        // 中継（直接つながらないときだけ使う）。日本から近いアメリカを先に（2026-11-18。前はヨーロッパが先で、往復が 200ms 以上長くなりえた）
        { urls: ["turn:us-0.turn.peerjs.com:3478", "turn:eu-0.turn.peerjs.com:3478"], username: "peerjs", credential: "peerjsp" },
      ],
      sdpSemantics: "unified-plan",
    };
    const P = Peer;
    // 合図の中継（PeerJS のサーバー）との接続だけが切れたときのエラー。相手とのつながりはそのまま生きている
    const SIGNAL = new Set(["network", "socket-error", "socket-closed", "server-error", "disconnected", "unavailable-id"]);   // unavailable-id: つなぎ直しのときに前の自分がまだ残っている
    const YP = function (id, opts) {
      if (id && typeof id === "object") { opts = id; id = undefined; }
      opts = Object.assign({ config: ICE }, opts || {});
      const p = id === undefined ? new P(opts) : new P(id, opts);
      // 一度つながったあとで中継との接続が切れたら、エラーにせずにつなぎ直す
      // （前は「接続エラー: network」でホストの部屋が止まり、ゲストが「ホストを探しています」のままになっていた）
      p.once("open", () => { p._ykgOpened = true; });
      const on = p.on.bind(p);
      // 2026-12-22: 中継につなぎ直すたびに PeerJS は open をもう一度出す。部屋を開いたあとのホストと、相手につながったあとのゲストには、2 回目からは伝えない
      // （前は、アプリを切り替えて中継の線だけが切れると、ホストは部屋を作り直して試合がロビーに戻り、ゲストは二重に入り直していた）。
      // まだ相手を探しているゲストには今までどおり伝える（探し直しのきっかけになる）
      let linked = id !== undefined; peersAll.add(p); p.__linked = () => linked;
      const once1 = fn => { let done = false; return function () { if (done && linked) return; done = true; return fn.apply(this, arguments); }; };
      p.on = (ev, fn) => on(ev, ev === "error" ? (e => { if (p._ykgOpened && e && SIGNAL.has(e.type)) return; fn(e); }) : ev === "open" ? once1(fn) : fn);
      // 2026-12-27: 相手からの合図のうち、道を生き返らせるためのもの（下の 1c）は、ここで受けとる
      const take0 = p._handleMessage;
      if (typeof take0 === "function") p._handleMessage = function (m) { p.__rx = Date.now(); let mine = false; try { mine = reviveTake(p, m); } catch (e) {} if (!mine) return take0.call(p, m); };
      // 2026-12-27: つなぎ直しの予約はいつも 1 つだけ（前は、失敗するたびに予約が増えて、電波がない間に 1 秒に 10 回以上ためしていた）
      let wait = 1000, loop = 0;
      const again = () => {
        if (p.destroyed || !p.disconnected) return;
        wait = Math.min(wait * 1.5, 3000); clearTimeout(loop); loop = setTimeout(again, wait);
        try { p.reconnect(); } catch (e) {}
      };
      on("disconnected", () => { clearTimeout(loop); loop = setTimeout(again, p.__fast ? 30 : wait > 1000 ? wait : 500); p.__fast = false; });
      // 2026-12-22: 電波の切り替わりなどで、中継への接続が「つながらないまま・エラーも出ないまま」止まることがある。9 秒たっても開かなければ、いったん切ってつなぎ直す（上の disconnected へ）
      let dog = 0;
      const watch = () => { clearTimeout(dog); dog = setTimeout(() => {
        if (p.destroyed || p.open) return;
        if (p._ykgOpened && sigOk(p)) { p._open = true; wait = 1000; return; }   // 2026-12-27: 前の線がまだ残っているうちにつなぎ直すと、中継は受け入れても「開いた」を返さない。使えるので、切らない
        if (!p.disconnected && p.id) { try { p.disconnect(); } catch (e) {} }
        watch();
      }, 9000); };
      watch(); on("disconnected", watch); on("close", () => clearTimeout(dog));
      on("open", () => { wait = 1000; clearTimeout(dog); });
      on("error", () => {});   // 上で拾ったエラーで止まらないように
      // 2026-11-13: 相手とのつながりを見守る（下の 1b）。自分からつないだ道 = 相手がホスト
      const conn0 = p.connect.bind(p);
      p.connect = function () { const c = conn0.apply(null, arguments); try { watchConn(c, true, p); c.on("open", () => { linked = true; }); } catch (e) {} return c; };
      on("connection", c => { try { watchConn(c, false, p); } catch (e) {} });
      return p;
    };
    YP.prototype = P.prototype; YP.__ykg = true;
    window.Peer = YP;
  }

  // ---------- 1b. 接続の見守り（2026-11-13） ----------
  // すべての道で 2 秒ごとに小さな合図（{__ykg:"ping"}）を送り合う。合図はゲームには渡さずここで捨てる。
  // 自分からつないだ相手（ゲストから見たホスト）から 5 秒なにも届かないと、画面の上に「ホストの応答がありません」を出す。
  // 届いたら消える。ゲームの側は window.ykgNet.lost（何秒とどいていないか。0 ならだいじょうぶ）と ykgNet.onChange(fn) で使える。
  // 合図を送るのは中身をそのまま送る道（serialization: raw / none）以外。届いたかどうかは、どの道でも数える。
  const watched = new Set(), netFns = new Set();
  let lostSec = 0, banner = null, watchTimer = null;
  function watchConn(c, out, p) {
    if (!c || c.__ykgWatch) return; c.__ykgWatch = true;
    const w = { c, out, p, seen: Date.now(), timer: null, n: 0, at: 0, tries: 0, bad: 0, exp: 0, gone: false, job: Promise.resolve() };
    const emit = c.emit;
    c.emit = function (ev, d) {
      if (ev === "data") {
        w.seen = w.rx = Date.now();
        if (d && typeof d === "object" && d.__ykg) {   // 見守りの合図はゲームに渡さない
          if (d.__ykg === "away") { w.away = !!d.v; showBanner(); }
          return true;
        }
      } else if (ev === "open") {
        w.seen = w.rx = Date.now(); watched.add(w); wakeOn(); reviveWatch(w);
        if (!out && document.hidden) sendAway(w, 1);   // ホストが画面を離れているあいだに入ってきた人にも知らせる
        if (c.serialization !== "raw" && c.serialization !== "none")
          w.timer = setInterval(() => { if (c.open) { try { c.send({ __ykg: "ping" }); } catch (e) {} } }, 2000);
        if (!watchTimer) watchTimer = setInterval(checkNet, 1000);
      } else if (ev === "close" || ev === "error") {
        clearInterval(w.timer); watched.delete(w); checkNet(); showBanner(); wakeOn();
      }
      return emit.apply(this, arguments);
    };
  }
  function checkNet() {
    reviveTick();
    const now = Date.now(), byPeer = new Map();
    for (const w of watched) {
      if (!w.c.open) { clearInterval(w.timer); watched.delete(w); continue; }
      if (w.out) byPeer.set(w.c.peer, Math.max(byPeer.get(w.c.peer) || 0, w.seen));
    }
    let worst = 0;
    for (const t of byPeer.values()) worst = Math.max(worst, now - t);
    const s = document.hidden || worst < 5000 ? 0 : Math.floor(worst / 1000);
    if (s !== lostSec) { const was = lostSec; lostSec = s; showBanner(); if (!was !== !s) netFns.forEach(fn => { try { fn(s); } catch (e) {} }); }
  }
  // 自分のアプリが裏にいるあいだは数えない（表に戻ったら数え直す）
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) { const t = Date.now(); watched.forEach(w => { w.seen = t; }); wakeOn(); visAt = t; reviveBack(t - hidAt); } else hidAt = Date.now();
    watched.forEach(w => { if (!w.out) sendAway(w, document.hidden ? 1 : 0); });
    checkNet();
  });
  // ---------- 1c. 切れた道を生き返らせる（2026-12-27） ----------
  // スマホで別のアプリを見ていると、ページは動いたまま、端末が電波だけを止める（約 6 秒後）。22 秒ほどで道は「失敗」（connectionState が failed）になり、
  // もどっても自分では直らない。PeerJS は iceConnectionState しか見ないので（こちらは disconnected のまま）、切れたことにも気づかず、ゲームは待ち続けていた。
  // そこで、中継の線を使って ICE だけをつなぎ直す（ICE restart）。道の中身は残っているので、ゲームからは少し止まっただけに見え、席も試合もそのまま続く。
  //  - 申しこむのは、いつもつないだ側（ゲスト）。ホストは返事をする。ホストが先に気づいたら「申しこんで」と頼む（両方から申しこんでぶつからないように）
  //  - 合図は CANDIDATE の形で送る（中継が通す種類がきまっているため）。中身が空の candidate なので、前の版のページが受けとっても何も起きない
  //  - 画面が裏にある間は、何もしない・切らない（電波がないので、むだになる。裏でゲーム一覧へ移ると、ページが開けないこともある）
  //  - 直らないときは道を閉じる（close）。そのあとは、ゲームの「切れた」の処理（席を待つ・入り直す）にまかせる
  const HOLD_IN = 30000, HOLD_OUT = 180000;   // 画面が表にあって切れたままの時間が、これを超えたら閉じる（ホストから見たゲスト / ゲストから見たホスト）
  let hidAt = 0, visAt = 0, backAt = 0, tickAt = 0, soonAt = 0;
  const renew = p => { p.__ref = Date.now(); p.__fast = true; try { p.disconnect(); } catch (e) {} };   // 中継の線を新しくする（切ると、上の disconnected がすぐつなぎ直す）
  const sigOk = p => !!(p && !p.destroyed && !p.disconnected && p.socket && p.socket._socket && p.socket._socket.readyState === 1);   // 中継の線が使えるか
  const stateOf = pc => pc.connectionState || (/connected|completed/.test(pc.iceConnectionState) && pc.iceConnectionState !== "disconnected" ? "connected" : pc.iceConnectionState);
  function tellPeer(p, to, id, y) {
    if (sigOk(p)) try { p.socket.send({ type: "CANDIDATE", dst: to, payload: { candidate: { candidate: "", sdpMid: "0", sdpMLineIndex: 0 }, type: "data", connectionId: id, ykg: y } }); } catch (e) {}
  }
  const tell = (w, y) => tellPeer(w.p, w.c.peer, w.c.connectionId, y);
  const reviveSoon = () => { const t = Date.now(); if (t - soonAt < 400) return; soonAt = t; for (const ms of [30, 250, 600, 1000, 1500, 2100, 2800, 3600]) setTimeout(reviveTick, ms); };
  function reviveWatch(w) {
    const pc = w.c.peerConnection; if (!pc) return;
    // PeerJS は ICE が failed になるとすぐ閉じてしまう。生き返らせられるので、閉じるかどうかはこちらで決める
    pc.oniceconnectionstatechange = () => { if (pc.iceConnectionState === "closed") w.c.close(); };
    pc.addEventListener("connectionstatechange", () => { if (stateOf(pc) === "failed") reviveSoon(); });
  }
  function reviveHook(w) {   // つなぎ直しの候補は、こちらで送る（PeerJS は、一度つながると候補を送らなくなる）
    const pc = w.c.peerConnection; if (!pc || w.pc === pc) return pc; w.pc = pc;
    pc.onicecandidate = null;
    pc.addEventListener("icecandidate", e => { if (e.candidate && e.candidate.candidate) tell(w, { k: "cand", n: w.n, c: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); });
    return pc;
  }
  async function reviveOffer(w) {
    const pc = reviveHook(w); if (!pc) return; const n = ++w.n; w.at = Date.now(); w.tries++;
    try {
      await pc.setLocalDescription(await pc.createOffer({ iceRestart: true }));
      if (w.n === n) tell(w, { k: "offer", n, sdp: pc.localDescription.sdp });
    } catch (e) {}
  }
  async function reviveDo(w, y) {   // 届いた順に 1 つずつ。n = 何回目の申しこみか（古い返事は使わない）
    const pc = reviveHook(w); if (!pc) return;
    if (y.k === "offer" && !w.out && y.n > w.n) {
      w.n = y.n; w.at = Date.now();
      await pc.setRemoteDescription({ type: "offer", sdp: y.sdp }); await pc.setLocalDescription(await pc.createAnswer());
      tell(w, { k: "answer", n: y.n, sdp: pc.localDescription.sdp });
    } else if (y.k === "answer" && w.out && y.n === w.n && pc.signalingState === "have-local-offer") await pc.setRemoteDescription({ type: "answer", sdp: y.sdp });
    else if (y.k === "cand" && y.n === w.n && pc.remoteDescription) await pc.addIceCandidate(y.c);
  }
  // 中継から届いたもの。true = こちらで使ったので、PeerJS には渡さない
  function reviveTake(p, m) {
    const y = m && m.payload && m.payload.ykg;
    if (y) {
      const id = m.payload.connectionId; let w = null; for (const x of watched) if (x.p === p && x.c.open && x.c.connectionId === id && x.c.peer === m.src) w = x;
      if (!w) { if (y.k === "offer" || y.k === "ask") tellPeer(p, m.src, id, { k: "gone" }); return true; }   // もう閉じた道・開き直したページ: あきらめて入り直してもらう
      w.exp = 0;
      if (y.k === "gone") { w.gone = true; reviveSoon(); }
      else if (y.k === "ask") { if (w.out) reviveOffer(w); }
      else w.job = w.job.then(() => reviveDo(w, y)).catch(() => {});
      return true;
    }
    // つなぎ直しの合図が届かなかった知らせ（EXPIRE）・中継の都合の LEAVE。道はまだあきらめていないので、ゲームには伝えない（前の版では、ゲームがエラーとして部屋を閉じる）
    if (m && (m.type === "EXPIRE" || m.type === "LEAVE")) { let hit = false; for (const w of watched) if (w.p === p && w.c.open && w.c.peer === m.src) { hit = true; if (m.type === "EXPIRE") w.exp++; } return hit; }
    return false;
  }
  function reviveTick() {
    const now = Date.now(), dt = Math.min(2000, now - tickAt), hid = document.hidden, back = now - backAt < 20000; tickAt = now;
    for (const w of [...watched]) {
      const pc = w.c.peerConnection; if (!pc || !w.c.open) continue;
      const s = stateOf(pc);
      // 申しこんだまま返事がない間は、こちらだけ「つながった」に見えることがある。なにか届くまでは、まだ直っていないとみなす
      if (s === "connected" && (pc.signalingState === "stable" || now - w.seen < 4000)) { w.bad = w.tries = w.exp = 0; w.hot = false; continue; }
      if (hid) continue;
      if (s === "failed") w.hot = true;
      if (sigOk(w.p)) w.bad += dt;   // 自分のネットが切れている間は数えない
      // ホスト: 相手のページが中継にもいない（2 回つづけて届かない）= アプリが終わったらしい。少し早めに閉じる
      if (w.gone || (!w.out && (w.bad > HOLD_IN || (w.exp > 1 && w.bad > 20000 && s === "failed"))) || w.bad > HOLD_OUT) { try { w.c.close(); } catch (e) {} continue; }
      if (!w.tries && w.bad < (w.hot ? 0 : back ? 1000 : 5000)) continue;   // 途切れただけなら、自分でもどることが多い
      const p = w.p, lost = w.tries > 0 && w.tries % 5 === 0 && (p.__rx || 0) < w.at;
      // もどった直後の中継の線は、つながって見えても死んでいることがある。新しくしてから送る
      if (sigOk(p) && ((backAt > (p.__ref || 0) && (p.__rx || 0) < backAt) || (lost && now - (p.__ref || 0) > 15000))) { renew(p); reviveSoon(); continue; }
      if (!sigOk(p) || now - w.at < (s === "connecting" ? 9000 : w.tries < 5 ? 4000 : 8000)) continue;
      if (w.out) reviveOffer(w); else { w.at = now; w.tries++; tell(w, { k: "ask" }); }
    }
  }
  function reviveBack(away) {   // 画面にもどった・ネットがもどった: 数え直して、すぐ始める
    const t = Date.now(); if (away > 4000) backAt = t;
    // 相手がまだいない部屋でも、死んだ線のままだと、だれも入ってこられない
    if (away > 8000) setTimeout(() => { for (const p of peersAll) { if (p.destroyed) peersAll.delete(p); else if (p.__linked() && sigOk(p) && (p.__rx || 0) < t && (p.__ref || 0) < t) renew(p); } }, 200);
    watched.forEach(w => { w.bad = w.at = w.tries = w.exp = 0; }); reviveSoon();
  }
  addEventListener("online", () => reviveBack(1e9));
  // 2026-12-27: ホスト: 自分の電波が切れているか（ゲストではなく、こちらの都合で全員の知らせが止まっているか）。
  // Android では、離れてもページは動き続けて電波だけが止まるので、「ページが止まっていた時間」では分からない。
  // 全員が 3.5 秒だまっていて（合図は 2 秒ごと）、画面が裏にある・もどったばかりでまだだれからも届かない（20 秒まで）・2 人以上が同時にだまった、のどれかなら true。
  // ゲームはこの間、時計と「返事がない人」の判定を止める（ykgNet.cut）
  function hostCut() {
    const now = Date.now(), by = new Map();
    for (const w of watched) if (!w.out && w.c.open && w.p && !w.p.__beacon) by.set(w.c.peer, Math.max(by.get(w.c.peer) || 0, w.rx || 0));
    if (!by.size) return false;
    const L = [...by.values()], last = Math.max(...L);
    if (now - last < 3500) return false;
    return document.hidden || (last < visAt && now - visAt < 20000) || (L.length > 1 && last - Math.min(...L) < 2500);
  }
  // 2026-12-22: ホストが別のアプリを見ている・画面を消したとき、つながっている人に知らせる（ゲームが止まって見える理由がわかるように）
  function sendAway(w, v) {
    if (!w.c.open || w.c.serialization === "raw" || w.c.serialization === "none") return;
    try { w.c.send({ __ykg: "away", v }); } catch (e) {}
  }
  // 2026-12-22: だれかとつながっているあいだは、画面が自動で消えないようにする（自分の番を待っているあいだに消えて、接続が切れるのを防ぐ）。
  // 使えない端末では何もしない。画面を離れると端末が自動で解除するので、戻ったとき・さわったときに取り直す
  let wake = null, wakeBusy = false;
  function wakeOn() {
    const want = watched.size > 0;
    if (!want) { if (wake) { try { wake.release(); } catch (e) {} wake = null; } return; }
    if (wake || wakeBusy || document.hidden || !navigator.wakeLock) return;
    wakeBusy = true;
    navigator.wakeLock.request("screen").then(l => {
      wakeBusy = false; wake = l; l.addEventListener("release", () => { if (wake === l) wake = null; });
      if (!watched.size) wakeOn();
    }).catch(() => { wakeBusy = false; });
  }
  addEventListener("pointerdown", wakeOn, { capture: true, passive: true });
  let notice = null;
  const escT = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // 2026-12-24: 知らせの札は、そのゲームの見た目に合わせる（地 / 文字 / 小さい文字 / ふち / 角の丸み）。絵文字はやめて、描いた絵にする
  const NT = { jenga: ["#fff9ee", "#4a2e14", "#7a5a3a", "3px solid #4a2e14", 14], kaitaku: ["linear-gradient(#3b2b1f,#1e150e)", "#ffe6a8", "#d8c49a", "2px solid #d9b25a", 8],
    tank: ["linear-gradient(#4d5349,#2b2f28)", "#ffd98a", "#d5d9cb", "2px solid #14160f", 5], soinsu: ["#245140", "#fffbe8", "#cfe3d4", "4px solid #8a5a2f", 6], tameru: ["#f4ead2", "#2b1c14", "#7a5f48", "3px solid #b5352a", 3],
    gomu: ["#f6e6bd", "#4a2e14", "#7d5c36", "2px solid #b9853f", 4], shougi: ["#f3dfae", "#3a2512", "#7a5a34", "2px solid #6b4520", 5], bike: ["#fff6e0", "#3a2a1c", "#7a6248", "3px solid #3a2a1c", 9], pingpong: ["#12301f", "#fff6d8", "#c9dccb", "2px solid #e8c46a", 7] }[(location.pathname.match(/\/([a-z]+)\/(?:index\.html)?$/) || [])[1]]
    || ["linear-gradient(#2a2c38,#15161d)", "#ffe08a", "#e5e7eb", "2px solid #f0b25a", 9];
  const NI = (d, sp) => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style="flex:none;overflow:visible" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}${sp || ""}</svg>`;
  const N_WAIT = NI('<g><path d="M6 3h12M6 21h12M7.500 3c0 5 3.300 6.500 4.500 9-1.200 2.500-4.500 4-4.500 9M16.500 3c0 5-3.300 6.500-4.500 9 1.200 2.500 4.500 4 4.500 9"/><path d="M9.500 6.500h5L12 9.500zM9 19.500l3-3 3 3z" fill="currentColor" stroke="none"/><animateTransform attributeName="transform" type="rotate" values="0 12 12;0 12 12;180 12 12;180 12 12" keyTimes="0;.7;.85;1" dur="2.6s" repeatCount="indefinite"/></g>'),
    N_AWAY = NI('<circle cx="12" cy="12" r="9.500"/><path d="M9.500 8.500v7M14.500 8.500v7"/>'),
    N_LOST = NI('<path d="M5 9.500a10 10 0 0 1 14 0M8 13a5.800 5.800 0 0 1 8 0M3 3l18 18"/><circle cx="12" cy="17.500" r="1.300" fill="currentColor"/>');
  const nBox = (ic, t, sub) => `<span style="display:flex;align-items:center;gap:9px;text-align:left">${ic}<span>${t}${sub ? `<span style="display:block;font-weight:700;font-size:11.5px;opacity:.95;color:${NT[2]}">${sub}</span>` : ""}</span></span>`;
  function showBanner() {
    if (!document.body) return;
    if (!banner) {
      banner = document.createElement("div"); banner.id = "ykgNetBanner";
      banner.style.cssText = "position:fixed;left:50%;top:calc(var(--sat,env(safe-area-inset-top)) + 8px);transform:translateX(-50%);z-index:2147483600;"
        + `background:${NT[0]};color:${NT[1]};border:${NT[3]};border-radius:${NT[4]}px;padding:7px 14px 7px 11px;width:max-content;max-width:88vw;box-sizing:border-box;`
        + "font:800 14px/1.4 system-ui,-apple-system,'Hiragino Sans','Noto Sans JP',sans-serif;pointer-events:none;box-shadow:0 4px 14px #0007";
      const ff = getComputedStyle(document.body).fontFamily; if (ff) banner.style.fontFamily = ff;
      document.body.appendChild(banner);
    }
    // 出す順: 応答なし → ホストが離れている → ゲームからの知らせ（「〇〇が戻るのを待っています」など）
    const away = !window.ykgAwayOff && [...watched].some(w => w.out && w.away);
    banner.style.display = lostSec || away || notice ? "block" : "none";
    const h = lostSec ? nBox(N_LOST, `ホストの応答がありません（${lostSec}秒）`, lostSec < 20 ? "電波がもどるのを待っています…" : "ホストがアプリを閉じたか、電波が切れたかもしれません")
      : away ? nBox(N_AWAY, "ホストが画面を離れています", "戻るのを待っています…") : notice ? nBox(N_WAIT, escT(notice.t), notice.sub ? escT(notice.sub) : "") : "";
    if (banner.__h !== h) { banner.__h = h; banner.innerHTML = h; }
  }
  // notice(文, 小さい文): 画面の上に知らせを出す（"" で消す）。ゲームの中の「切れた人を待っている」などに使う
  window.ykgNet = { get lost() { return lostSec; }, get cut() { return hostCut(); }, onChange(fn) { netFns.add(fn); return () => netFns.delete(fn); }, notice(t, sub) { notice = t ? { t, sub } : null; showBanner(); } };

  // このタブの決まった ID（つなぎ直しても同じ人だとわかるように。2 人用のゲームで、つなぎ直した人が観戦にされないように）
  try {
    let t = sessionStorage.getItem("ykg-tab");
    if (!t) { t = Math.random().toString(36).slice(2, 10); sessionStorage.setItem("ykg-tab", t); }
    window.ykgTabId = t;
  } catch (e) { window.ykgTabId = Math.random().toString(36).slice(2, 10); }
  // 2026-12-22: 席の復帰。試合中に切れた人が入り直したとき、同じ人だとわかるようにする印（でたらめな文字だけ。名前などは入れない）
  //   tab = このタブ（ページを開き直しても同じ） / dev = この端末（アプリが終了させられて、タブの印が消えたとき用）
  let dev = "";
  try { dev = localStorage.getItem("ykg-dev") || ""; if (!dev) { dev = Math.random().toString(36).slice(2, 12); localStorage.setItem("ykg-dev", dev); } } catch (e) {}
  window.ykgId = { tab: window.ykgTabId, dev };
  // list: 抜けた人の記録 [{ tab, dev, ... }] から、来た人 m（hello に入っている tab・dev）と同じ人の記録を返す（いなければ null）
  window.ykgFindSeat = (list, m) => (m && ((m.tab && list.find(x => x.tab === m.tab)) || (m.dev && list.find(x => x.dev === m.dev)))) || null;

  let party = null;
  try { party = JSON.parse(sessionStorage.getItem("ykg-party") || "null"); } catch (e) {}
  const inParty = !!(party && party.code != null && /[?&]party=1/.test(location.search));
  if (!inParty) {
    window.ykgToGames = () => { location.href = "../"; };
    window.ykgLobby = { open() {}, update() {}, close() {}, closeAll() {}, hide() {}, show() {}, active: false };
    return;
  }

  const isHost = party.role === "host";
  const game = location.pathname.replace(/\/(index\.html)?$/, "").split("/").pop() + "/";   // 例: "soinsu/"
  const ID = "ykg-party-" + party.code;
  const guestConns = new Map();   // ホスト: ゲームの中のゲストとのつながり -> { name, spec }
  let peer = null, leaving = false;

  function toGuests(m) { for (const c of guestConns.keys()) { try { c.send(m); } catch (e) {} } }
  function sendBack() { toGuests({ t: "back" }); }
  // 2026-11-29: ゲームの中から一覧へ戻れるのはホストだけ。ゲストが自分で押した戻る（ボタン・キー・Android の戻る）は止める。
  //   ホストとつながっていないとき（ホストが見つからない・切れた）は、ゲストも戻れる（出口がなくならないように）。
  //   ホストが戻った・2人用で入れない など、ゲームやこのファイルが自動で戻すときは今までどおり。
  let conn = null;   // ゲスト: ホストの待ち受けへのつながり（下の 3.）
  const guestLocked = () => !isHost && !!(conn && conn.open) && !lostSec;   // 「ホストの応答がありません」が出ているあいだも戻れる
  netFns.add(() => applyLock());
  const byUser = () => { const e = window.event; return !!(e && e.isTrusted && /^(click|pointer|mouse|touch|key)/.test(e.type)); };
  let lockToast = null;
  function showLockToast() {
    if (!document.body) return;
    if (!lockToast) {
      lockToast = document.createElement("div");
      lockToast.style.cssText = "position:fixed;left:50%;top:40%;transform:translate(-50%,-50%);z-index:2147483601;background:rgba(20,20,28,.94);color:#fff;"
        + "border:1px solid #f0b25a;border-radius:12px;padding:12px 18px;max-width:86vw;text-align:center;pointer-events:none;"
        + "font:700 15px/1.5 system-ui,-apple-system,'Hiragino Sans','Noto Sans JP',sans-serif;box-shadow:0 4px 14px #0008";
      lockToast.textContent = "ゲーム一覧へ戻れるのはホストだけです";
      document.body.appendChild(lockToast);
    }
    lockToast.style.display = "block";
    clearTimeout(lockToast._t); lockToast._t = setTimeout(() => { lockToast.style.display = "none"; }, 2000);
  }
  // ゲストの画面では「← 一覧」を隠す（ホストとつながっているあいだだけ）
  function applyLock() {
    const r = document.documentElement; if (!r) return;
    r.classList.toggle("ykg-guest-lock", guestLocked());
    if (!document.getElementById("ykgLockCss") && document.head) {
      const st = document.createElement("style"); st.id = "ykgLockCss";
      st.textContent = ".ykg-guest-lock #ykgBack,.ykg-guest-lock #ykgLobby .yl-back{display:none!important}";
      document.head.appendChild(st);
    }
  }
  // ゲーム一覧へ戻る（ホストはみんなに知らせてから）
  window.ykgToGames = function () {
    if (leaving) return;
    if (guestLocked() && byUser()) { showLockToast(); return; }
    leaving = true;
    if (isHost) { sendBack(); setTimeout(() => location.replace("../"), 300); }
    else location.replace("../");
  };
  function goGame(g) { if (leaving) return; leaving = true; location.replace("../" + g + "?party=1"); }

  // Android の戻る: 履歴を 1 つ足しておき、戻るが押されたら一覧へ（みんなも一緒に）
  // （ゲストがホストとつながっているあいだは戻らない: 履歴を足し直して、ホストだけが戻れることを知らせる）
  try {
    history.pushState({ ykg: 1 }, "");
    addEventListener("popstate", () => {
      if (guestLocked() && !leaving) { try { history.pushState({ ykg: 1 }, ""); } catch (e) {} showLockToast(); return; }
      window.ykgToGames();
    });
  } catch (e) {}
  // 戻る・進むでページが凍ったまま戻ってきたら、読み込み直す（古い通信のまま動かないように）
  addEventListener("pageshow", e => { if (e.persisted) location.reload(); });
  addEventListener("pagehide", () => { if (isHost) sendBack(); try { peer && peer.destroy(); } catch (e) {} });

  // ================= 5. パーティの待ち合わせ画面（全部のゲームで同じ構図） =================
  // 上: ← 一覧・ゲーム名・パーティの番号 / 参加者 / 遊び方 / 設定（ホストだけ操作できる） / 下: 大きいボタン（または待っている表示）
  // ゲームは ykgLobby.open({...}) で出し、update({...}) で中身を変え、試合が始まったら close() で閉じる。
  //   rules: 遊び方の文 / settings: 設定の要素（HTMLElement）か HTML の文字列 / members: [{ name, tag, me }]（省略するとパーティの合図の通り道で集めた人）
  //   button: { label, onClick, disabled }（null なら wait の文を出す） / wait: ボタンがないときの文 / status: 小さい補足の文
  //   mine: 自分だけの設定（ホストもゲストも押せる）。[{ label: 文字 か () => 文字, onClick }]（2026-11-13）
  //     パーティではゲームのタイトル画面を飛ばすので、ボタン配置・足音などはここから変える。音のオン・オフ（ykg-sfx.js）は自動で入る。
  //   hide() / show(): 設定画面（ボタン配置など）を開くあいだだけ、待ち合わせ画面を隠す
  const lobbyState = { opts: null, el: null, started: false, remoteStarted: false, members: [], hidden: false };
  let sfxToggle = null;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function lobbyCss() {
    if (document.getElementById("ykgLobbyCss")) return;
    const st = document.createElement("style"); st.id = "ykgLobbyCss";
    st.textContent = `
#ykgLobby{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:#111827;color:#e5e7eb;
  font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif;-webkit-tap-highlight-color:transparent;
  padding:var(--sat,env(safe-area-inset-top)) 0 var(--sab,env(safe-area-inset-bottom))}
#ykgLobby *{box-sizing:border-box}
#ykgLobby button{margin:0;width:auto;min-width:0;height:auto;box-shadow:none;text-transform:none;letter-spacing:normal;line-height:1.2;cursor:pointer}
#ykgLobby .yl-top{flex:none;display:flex;align-items:center;gap:10px;height:56px;padding:0 12px;border-bottom:1px solid #2c3a52}
#ykgLobby .yl-back{flex:none;font:inherit;font-size:14px;font-weight:700;padding:8px 12px;border-radius:99px;border:1px solid #2c3a52;background:#1c2636;color:#e5e7eb}
#ykgLobby .yl-title{flex:1;text-align:center;font-size:18px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ykgLobby .yl-code{flex:none;font-size:13px;color:#9aa3b5;white-space:nowrap}
#ykgLobby .yl-code b{color:#f0b25a;font-size:20px;margin-left:4px}
#ykgLobby .yl-body{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:12px;max-width:520px;width:100%;margin:0 auto}
#ykgLobby .yl-card{background:#1c2636;border:1px solid #2c3a52;border-radius:16px;padding:14px}
#ykgLobby .yl-card h3{margin:0 0 8px;font-size:13px;color:#9aa3b5;font-weight:700}
#ykgLobby .yl-members{display:flex;gap:6px;flex-wrap:wrap}
#ykgLobby .yl-members span{font-size:15px;padding:6px 12px;border-radius:99px;background:#0f141f}
#ykgLobby .yl-members span.me{outline:1px solid #f0b25a}
#ykgLobby .yl-members small{color:#9aa3b5;margin-left:4px;font-size:12px}
#ykgLobby .yl-rules{font-size:14px;line-height:1.6}
#ykgLobby .yl-settings button{font:inherit;font-weight:700;font-size:15px;border:0;border-radius:12px;padding:11px 8px;background:#2a3142;color:#e5e7eb}
#ykgLobby .yl-settings button.on{background:#f0b25a;color:#2a1a05}
#ykgLobby .yl-settings .yl-row{display:flex;gap:8px;flex-wrap:wrap}
#ykgLobby .yl-settings .yl-row>*{flex:1 1 0}
#ykgLobby .yl-settings .yl-sub{font-size:12px;color:#9aa3b5;margin-top:8px;line-height:1.5}
#ykgLobby .yl-bottom{flex:none;padding:12px 16px 16px;border-top:1px solid #2c3a52;max-width:520px;width:100%;margin:0 auto}
#ykgLobby .yl-main{display:block;width:100%;font:inherit;font-size:19px;font-weight:800;border:0;border-radius:14px;padding:16px;background:#f0b25a;color:#2a1a05}
#ykgLobby .yl-main:disabled{background:#2a3142;color:#9aa3b5}
#ykgLobby .yl-wait{text-align:center;font-size:16px;color:#9aa3b5;padding:16px 0}
#ykgLobby .yl-mine{display:flex;gap:8px;flex-wrap:wrap}
#ykgLobby .yl-mine button{flex:1 1 140px;font:inherit;font-weight:700;font-size:15px;border:0;border-radius:12px;padding:11px 8px;background:#2a3142;color:#e5e7eb;min-height:44px}
#ykgLobby .yl-status{text-align:center;font-size:13px;color:#9aa3b5;margin-top:8px;min-height:1em}`;
    document.head.appendChild(st);
  }
  function defaultMembers() {
    if (isHost) return [{ name: party.name, tag: "ホスト", me: true }, ...[...guestConns.values()].map(g => ({ name: g.name, tag: g.spec ? "観戦" : "" }))];
    return lobbyState.members.map(m => ({ ...m, me: m.name === party.name }));
  }
  function renderLobby() {
    const o = lobbyState.opts; if (!o) return;
    if (!document.body) { addEventListener("DOMContentLoaded", renderLobby, { once: true }); return; }
    lobbyCss();
    let el = lobbyState.el;
    if (!el) {
      el = lobbyState.el = document.createElement("div"); el.id = "ykgLobby";
      el.innerHTML = `<div class="yl-top"><button class="yl-back">← 一覧</button><div class="yl-title"></div><div class="yl-code">パーティ中</div></div>
        <div class="yl-body"><div class="yl-card"><h3>参加者</h3><div class="yl-members"></div></div>
          <div class="yl-card yl-rulescard"><h3>遊び方</h3><div class="yl-rules"></div></div>
          <div class="yl-card yl-setcard"><h3>設定</h3><div class="yl-settings"></div></div>
          <div class="yl-card yl-minecard"><h3>自分の設定</h3><div class="yl-mine"></div></div></div>
        <div class="yl-bottom"><div class="yl-act"></div><div class="yl-status"></div></div>`;
      el.querySelector(".yl-back").onclick = () => {
        if (!isHost || confirm("ゲーム一覧へ戻りますか？（みんなも一覧へ戻ります）")) window.ykgToGames();
      };
      document.body.appendChild(el);
    }
    el.querySelector(".yl-title").textContent = o.title || document.title.split(/[｜|]| - /)[0].trim() || document.title;
    const mem = o.members || defaultMembers();
    el.querySelector(".yl-members").innerHTML = mem.map(m => `<span class="${m.me ? "me" : ""}">${esc(m.name)}${m.tag ? `<small>${esc(m.tag)}</small>` : ""}</span>`).join("") || `<span>${esc(party.name)}</span>`;
    el.querySelector(".yl-rulescard").style.display = o.rules ? "" : "none";
    el.querySelector(".yl-rules").innerHTML = o.rules ? esc(o.rules).replace(/\n/g, "<br>") : "";
    const set = el.querySelector(".yl-settings");
    el.querySelector(".yl-setcard").style.display = o.settings ? "" : "none";
    if (o.settings instanceof HTMLElement) { if (set.firstChild !== o.settings) { set.innerHTML = ""; set.appendChild(o.settings); } }
    else set.innerHTML = o.settings || "";
    // 自分の設定（ゲームから渡されたボタン + 音のオン・オフ）
    const mine = el.querySelector(".yl-mine"), items = Array.isArray(o.mine) ? o.mine : [];
    mine.innerHTML = "";
    items.forEach(it => {
      const b = document.createElement("button"); b.type = "button";
      b.textContent = typeof it.label === "function" ? it.label() : it.label;
      b.onclick = () => { try { it.onClick && it.onClick(); } finally { if (lobbyState.opts) renderLobby(); } };
      mine.appendChild(b);
    });
    if (window.YkgSfx && !sfxToggle) sfxToggle = window.YkgSfx.toggleButton("");
    if (sfxToggle) mine.appendChild(sfxToggle);
    el.querySelector(".yl-minecard").style.display = mine.children.length ? "" : "none";
    const act = el.querySelector(".yl-act");
    if (o.button) {
      let b = act.querySelector(".yl-main");
      if (!b) { act.innerHTML = `<button class="yl-main"></button>`; b = act.querySelector(".yl-main"); }
      b.textContent = o.button.label; b.disabled = !!o.button.disabled;
      b.onclick = () => { if (!b.disabled && o.button.onClick) o.button.onClick(); };
    } else act.innerHTML = `<div class="yl-wait">${esc(o.wait || "ホストがスタートするのを待っています…")}</div>`;
    el.querySelector(".yl-status").textContent = o.status || "";
    el.style.display = lobbyState.hidden ? "none" : "flex";
  }
  window.ykgLobby = {
    get active() { return !!lobbyState.opts; },
    open(opts) {
      if (!isHost && lobbyState.remoteStarted) return;   // ホストがもう始めている（途中から来た人）
      lobbyState.opts = Object.assign({}, opts || {}); lobbyState.hidden = false;
      if (isHost && lobbyState.started) { lobbyState.started = false; toGuests({ t: "members", list: defaultMembers(), started: false }); }
      renderLobby();
    },
    update(opts) { if (!lobbyState.opts) return; Object.assign(lobbyState.opts, opts || {}); renderLobby(); },
    close() { lobbyState.opts = null; lobbyState.hidden = false; if (lobbyState.el) lobbyState.el.style.display = "none"; },
    hide() { lobbyState.hidden = true; if (lobbyState.el) lobbyState.el.style.display = "none"; },
    show() { lobbyState.hidden = false; if (lobbyState.opts) renderLobby(); },
    // ホスト: 自分の画面を閉じて、ゲストの待ち合わせ画面も閉じる（ゲームの通信で「始まった」を送らないゲーム用）
    closeAll() { this.close(); if (isHost) { lobbyState.started = true; toGuests({ t: "lobby-close" }); } },
  };
  function sendMembers() { if (isHost) { toGuests({ t: "members", list: defaultMembers().map(m => ({ name: m.name, tag: m.tag })), started: lobbyState.started }); if (lobbyState.opts && !lobbyState.opts.members) renderLobby(); } }

  if (typeof Peer !== "function") return;
  // 2026-11-09: オフライン（または ?offline=1 で試すとき）は、つなぎに行かない
  if (!navigator.onLine || /[?&]offline=1/.test(location.search)) return;

  // ---------- 2. ホスト: 待ち受け ----------
  if (isHost) {
    let tries = 0;
    const open = () => {
      if (leaving) return;
      peer = new Peer(ID); peer.__beacon = true;
      peer.on("connection", conn => {
        conn.on("data", m => {
          if (!m) return;
          if (m.t === "hi") {   // ゲーム一覧のゲスト（遅れてきた人）
            try { conn.send({ t: "go", game }); } catch (e) {}
            setTimeout(() => { try { conn.close(); } catch (e) {} }, 1500);
          } else if (m.t === "where") {   // ゲームの中のゲスト
            guestConns.set(conn, { name: String(m.name || "ゲスト").slice(0, 12), spec: !!m.spec });
            try { conn.send({ t: "at", game, started: lobbyState.started }); } catch (e) {}
            sendMembers();
          }
        });
        conn.on("close", () => { if (guestConns.delete(conn)) sendMembers(); });
      });
      peer.on("error", e => {
        if (e.type === "unavailable-id" && ++tries < 90) {   // ゲーム一覧の前の接続がまだ残っている: 空くのを待つ
          try { peer.destroy(); } catch (x) {}
          setTimeout(open, 1000);
        }
      });
    };
    setTimeout(open, 200);
    return;
  }

  // ---------- 3. ゲスト: ホストの待ち受けにつながっておく ----------
  let tries = 0;
  const newPeer = () => {
    try { peer && peer.destroy(); } catch (e) {}
    peer = new Peer();
    peer.on("open", connect);
    peer.on("error", () => {});   // 見つからないときは下の時間切れでつなぎ直す
  };
  function connect() {
    if (leaving || !peer || peer.destroyed) return;
    if (peer.disconnected) { const was = conn; setTimeout(() => { if (conn === was) connect(); }, 1000); return; }   // 中継とつなぎ直しているあいだは待つ（先に open からつなぎ直していたら、なにもしない）
    const c = conn = peer.connect(ID, { reliable: true });
    setTimeout(() => {
      if (conn !== c || c.open || leaving) return;
      try { c.close(); } catch (e) {}
      if (++tries % 3 === 0) newPeer(); else connect();
    }, 2500);
    c.on("open", () => { c.opened = true; tries = 0; c.send({ t: "where", name: party.name, spec: !!party.spec }); applyLock(); });
    c.on("data", m => {
      if (!m) return;
      if (m.t === "back") window.ykgToGames();
      else if (m.t === "at") {
        if (m.list && m.game === game) {   // ホストがまだゲーム一覧にいて、このゲームへ移るところ: 少し待ってつなぎ直す
          conn = null; try { c.close(); } catch (e) {}
          setTimeout(() => { if (!conn && !leaving) connect(); }, 1500);
        }
        else if (!m.game) window.ykgToGames();
        else if (m.game !== game) goGame(m.game);
        else if (m.started) { lobbyState.remoteStarted = true; window.ykgLobby.close(); }
      }
      else if (m.t === "go" && m.game !== game) goGame(m.game);
      else if (m.t === "members") {
        lobbyState.members = m.list || [];
        if (m.started === false) lobbyState.remoteStarted = false;
        if (lobbyState.opts && !lobbyState.opts.members) renderLobby();
      }
      else if (m.t === "lobby-close") { lobbyState.remoteStarted = true; window.ykgLobby.close(); }
    });
    // つながったあとで切れた = ホストがゲームのページを離れた
    c.on("close", () => { if (conn === c && c.opened && !leaving) window.ykgToGames(); applyLock(); });
  }
  setTimeout(newPeer, 1200);
})();

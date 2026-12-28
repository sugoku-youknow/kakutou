// みんなで遊ぶ（パーティから入る）: 待合室 → ラウンド → 結果 → お店 → … → 表彰 の画面と、ほかの人の表示
import { Net } from "./net.js";
import { STAGES, ROUNDS } from "./match.js"; import { info, canBack, wear, nearShelf, atExit, slotsOf, SHIELD } from "./shop.js";
import { packMe, Smooth, Ties } from "./client.js"; import { wishVec } from "./moves.js";
import { Actor } from "./actor.js";
import { Tag, COLS, css, PODIUM } from "./scene2.js";
import { icon } from "./icons.js";
import { floorAt, fwd, rgt, pathAt, seeY } from "./sim.js"; import { lookWay } from "./way.js";
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), CN = '<i class="cn"></i>', yen = n => Math.round(n).toLocaleString("en-US");

export async function online(X) {
  const { G, IN, cam, $, show, big, SE, Sfx, store, avSrc, scene, THREE, props, bits } = X;
  show("againB", false); let party = null; try { party = JSON.parse(sessionStorage.getItem("ykg-party") || "null"); } catch (e) {} if (!party || party.code == null || party.code === "…") return false;
  const av = X.validAv(party.av) >= 0 ? X.validAv(party.av) : X.myAv(), toGames = () => window.ykgToGames ? window.ykgToGames() : location.href = "../", me = () => net.cl.me(), host = party.role === "host";
  await X.setAvatar(av);
  const N = G.net = { host, sc: "", r: -1, T: -99, others: new Map(), watch: null, note: "", at: 0, sent: 0, sst: "", myTag: null, noteT: 0, clk: new Smooth(), ties: new Ties(), purse: () => { const p = net0() && net0().me(); return p ? p.coins : 0; } };
  $("quitB").textContent = "試合をやめて待合室へ"; show("quitB", host);
  // ---------- ほかの人 ----------
  class Other {
    constructor(p) { this.pid = p.pid; this.av = p.av; this.tag = new Tag(scene, p.name, COLS[p.col], false); this.key = p.name + p.col + p.av; this.p = { x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, st: "run", ground: true, stT: 0 }; this.on = false; this.pst = "run"; Actor.make(p.av, scene, true).then(a => { if (this.dead) a.dispose(); else { this.actor = a; a.show(false); } }); }
    draw(C, o, dt, now, camera, podium) {
      const a = this.actor; this.on = !!o && !o.hide && !(o.st === "out" && o.stT > 1.3); if (!a) return; if (!this.on) { a.show(false); this.tag.at(0, 0, 0, camera, false); this.fx(false, 0, 0, 0, now); return; } const p = this.p; Object.assign(p, o); let y = o.y; if (C.tilt && o.ground && o.st !== "out" && o.st !== "bal") y = C.hAt(o.x, o.z, C.t); else if (C.sees && C.sees.length && o.ground && o.st !== "out" && o.st !== "bal") { const h = seeY(C, o.x, o.y, o.z); if (h !== null) y = h; } if (o.st === "out") y += o.vy * o.stT - 11 * o.stT * o.stT; if (o.st !== this.pst) { if (o.st === "tumble" && camera.position.distanceToSquared(a.g.position) < 900) bits.stars(o.x, y + 0.8, o.z); if (this.pst === "tumble" || this.pst === "dive" || this.pst === "climb") a.sq = 0.16; this.pst = o.st; }
      const f = p.ground && !podium ? floorAt(C, p.x, p.z, p.y + 0.3) : null; p.slope = f && f.q.dy ? f.q : null; a.show(true); a.update(C, p, p.x, y, p.z, p.yaw, dt, camera); this.tag.at(p.x, y + 1.72, p.z, camera, true); this.fx(true, p.x, y, p.z, now, p);
    }
    fx(on, x, y, z, now, p) { props.over(this.pid, "shd", on && p.shd && p.st !== "out" && p.st !== "warp", x, y + 0.72, z, now); { const e = on && p.st === "run" ? p.em & 15 : 0; props.over(this.pid, "emo", !!e, x, y + 2.2, z, now, e); } props.over(this.pid, "bal", on && p.st === "bal", x, y + 1.5, z, now); if (on && p.dash && p.ground && Math.random() < 0.3) bits.puff(x, y, z, 1, 0.8); }
    dispose() { this.dead = true; if (this.actor) this.actor.dispose(); this.tag.dispose(); this.fx(false, 0, 0, 0, 0); }
  }
  function people(S) { const ids = new Set(); for (const p of S.P) { if (p.pid === net.cl.pid) { if (!N.myTag || N.myTag.col !== p.col) { if (N.myTag) N.myTag.dispose(); N.myTag = new Tag(scene, "", COLS[p.col], true); N.myTag.col = p.col; } continue; } ids.add(p.pid); const o = N.others.get(p.pid); if (o && o.key === p.name + p.col + p.av) continue; if (o) o.dispose(); N.others.set(p.pid, new Other(p)); } for (const [i, o] of N.others) if (!ids.has(i)) { o.dispose(); N.others.delete(i); net.cl.tr.delete(i); } }

  // ---------- 進行 ----------
  const HIDE = ["picks", "home", "res", "lobby", "board", "fin", "stg", "who", "tst", "pause", "hud", "how", "gear", "card", "rdy", "emoP"];
  const only = (...a) => { X.pad.close(); for (const k of HIDE) show(k, a.includes(k)); G.paused = false; };
  function onS(S, old) {
    show("load", false); people(S); const ch = S.sc !== N.sc, R = S.R;
    if ((S.sc === "load" || S.sc === "round" || S.sc === "result") && (N.r !== S.r || !N.inR) && R) startRound(S);
    if (S.sc === "lobby") { if (ch) lobby(); drawLobby(S); } else if (S.sc === "round" && N.sc !== "round") { N.go = false; } else if (S.sc === "result" && ch) result(S, old); else if (S.sc === "shop") { if (ch) shop(S); drawShop(S); } else if (S.sc === "final" && ch) final(S);
    N.sc = S.sc; items();
  }
  // 表彰台のエモート（位置は送っていないので、知らせで伝える）
  const stand = (s, k) => { s.em = ((s.em & 240) + 16 & 240) | k; s.emAt = performance.now(); };
  N.emo = k => { if (N.sc !== "final") return false; if (N.mine) { stand(N.mine, k); SE.emo(k); net0().send({ t: "em", k }); } return true; };
  function onE(e) { if (e.k === "em") { const o = N.others.get(e.p); if (N.sc === "final" && o && o.stand && window.YkgEmote && YkgEmote.ok(e.i)) stand(o.stand, e.i); return; } if (e.k === "back") { if (G.pl.resume) G.pl.resume(e.me, raw()); if (G.pl.moved) cam.cut = true; } else if (N.inR) G.pl.remote(e); }
  const net = N.net = new Net({ party, av, rounds: +(store.get("race-rounds") || 5), picks: (store.get("race-picks") || "").split(","), onS, onE, away: toGames, onNote: t => { N.note = t; if (net0() && net0().S && net0().S.sc === "lobby") drawLobby(net0().S); else if (!net0() || !net0().S) { $("load").textContent = t || "読みこみ中…"; } }, onPos: L => { const c = net0(); if (c) { const t = raw(); c.pos(L, t > -90 ? t : L[0].T); } } });
  // 今の時計（通信が届いた瞬間にも使うので、描く時計とは分ける）。待合室とお店は、ホストの時計そのまま
  function raw() { const c = net0(), S = c && c.S; return !S ? -99 : S.sc === "lobby" || S.sc === "shop" ? c.raceT(0) : S.R && S.R.T0 ? c.raceT(S.R.T0) : -99; }
  function net0() { return N.net && N.net.cl; }
  function lobby() {
    $("hud").classList.remove("see"); only("lobby", "hud"); N.inR = false; N.r = -1; big(""); for (const k of ["clock", "coins", "prog", "floors", "rk", "pauseB"]) show(k, false); net.cl.clearPos(); N.clk.reset(); const S = net.cl.S, i = Math.max(0, S.P.findIndex(p => p.pid === net.cl.pid)); G.phase = "run"; X.letGo(); X.enter({ kind: "plaza", slot: i % 8, pid: net.cl.pid }); show("prog", false); G.ctl = true; N.watch = null; show("load", false);
  }
  // ステージを選ぶ画面（ホストだけ）。押した順に番号がつき、その順に出る。もう一度押すと取り消し
  const picked = S => (S.picks || []).slice(0, S.rounds), segOf = S => `ラウンド ${ROUNDS.map(k => `<button data-n="${k}" class="${k === S.rounds ? "on" : ""}">${k}</button>`).join("")}`;
  function drawPicks(S) {
    const pk = picked(S), full = pk.length >= S.rounds && S.rounds > 1; $("pickH").innerHTML = S.rounds > 1 ? "ステージをえらぶ<small>押した順に出るよ。のこりは おまかせ</small>" : "ステージをえらぶ<small>1つだけ遊ぶよ</small>"; $("pickR").innerHTML = segOf(S); $("pick0").classList.toggle("on", !pk.length);
    $("pickG").innerHTML = Object.entries(STAGES).map(([k, s]) => { const i = pk.indexOf(k); return `<button data-k="${k}" class="${i >= 0 ? "on" : full ? "off" : ""}"><b>${s.name}</b><small>${s.kind === "race" ? "レース" : "生き残り"}</small>${i >= 0 ? `<em>${i + 1}</em>` : ""}</button>`; }).join("");
  }
  const setRounds = n => { store.set("race-rounds", n); net.M.setRounds(+n); }, setPicks = L => { store.set("race-picks", L.join(",")); net.M.setPicks(L); };
  if (host) {
    show("pickR", true); show("pick0", true); $("pickR").onclick = e => { const b = e.target.closest("button"); if (b) setRounds(b.dataset.n); }; $("pick0").onclick = () => setPicks([]);
    $("pickG").onclick = e => { const b = e.target.closest("button"), S = net.M.S; if (!b || S.sc !== "lobby") return; const k = b.dataset.k, pk = picked(S); if (pk.includes(k)) setPicks(pk.filter(x => x !== k)); else if (S.rounds === 1) setPicks([k]); else if (pk.length < S.rounds) setPicks([...pk, k]); };
  }
  function drawLobby(S) {
    $("lbF").innerHTML = S.P.map(p => `<span class="face" style="--c:${css(COLS[p.col])}"><img src="${avSrc(p.av)}" alt="">${esc(p.name)}${p.spec ? "（見学）" : ""}</span>`).join(""); const n = S.P.filter(p => p.on && !p.spec).length, L = $("lbB");
    const pk = picked(S), rest = pk.length < S.rounds; if (!$("picks").hidden) drawPicks(S);
    if (host) L.innerHTML = `<div class="seg">${segOf(S)}</div>${n < 2 || N.note ? `<div class="note">${N.note || "2人から始められるよ"}</div>` : `<button class="btn go" id="lbGo">スタート</button>`}<button class="stgB" id="lbSt"><b>ステージ</b><span>${pk.length ? pk.map(k => STAGES[k].name).join("・") + (rest ? "・おまかせ" : "") : "おまかせ"}</span><i>▶</i></button>`;
    else L.innerHTML = `<div class="note">${N.note || `${S.rounds}ラウンド ・ ホストを待っているよ`}</div>${pk.length ? `<div class="chips">${pk.slice(0, 5).map((k, i) => `<span><b>${i + 1}</b>${STAGES[k].name}</span>`).join("")}${pk.length > 5 ? `<span>ほか${pk.length - 5}つ</span>` : ""}${rest ? "<span>のこりは おまかせ</span>" : ""}</div>` : ""}`;
  }
  $("lbB").addEventListener("click", e => { const b = e.target.closest("button"); if (!b || !net.M) return; X.audio(); if (b.dataset.n) setRounds(b.dataset.n); else if (b.id === "lbSt") { X.letGo(); drawPicks(net.M.S); show("picks", true); } else if (b.id === "lbGo") net.M.start(); });
  $("ykgBack").onclick = toGames; N.quit = () => { if (host && net.M.playing) { net.M.abort(); show("pause", false); G.paused = false; } else toGames(); };
  function startRound(S) {
    const R = S.R, slot = R.ids.indexOf(net.cl.pid); N.r = S.r; N.inR = true; N.done = false; N.overAt = 0; N.watch = null; N.go = false; N.used = []; $("hud").classList.remove("see"); only("hud"); big(""); net.cl.clearPos(); N.clk.reset(); props.warm(); X.letGo(); IN.jump = IN.dive = 0; const me0 = me();
    X.enter({ kind: R.kind, seed: R.seed, n: R.ids.length, slot: Math.max(0, slot), pid: net.cl.pid, watch: slot < 0, lives: R.lives || 1, gear: me0 ? { g: me0.g, sh: me0.sh, key: me0.key } : null, out: m => net.cl.send({ ...m, r: S.r }) }); const p = me0; if (p && p.items.includes("bal1")) G.pl.effect("bal1"); G.phase = "run"; G.ctl = false; show("pauseB", true); show("clock", true); show("coins", slot >= 0); X.money(); $("clockT").textContent = STAGES[R.kind].limit; $("clock").classList.remove("low"); $("prog").style.opacity = 0; show("rk", false);
    $("stg").querySelector("em").textContent = `ラウンド ${S.r + 1} / ${S.order.length}`; $("stg").querySelector("h1").textContent = STAGES[R.kind].name; $("stg").querySelector("p").textContent = STAGES[R.kind].how; show("stg", S.sc !== "result"); X.Q.hold = 3; X.STAT.reset(); makeDots(S);
    if (S.sc === "load") net.cl.send({ t: "rdy", r: S.r });
  }
  // 自分が使ったアイテム: ホストの返事を待たずに消す
  const mine = () => { const p = me(); if (!p) return []; const u = (N.used || []).map(e => e.k); return p.items.filter(k => { const i = u.indexOf(k); if (i < 0) return true; u.splice(i, 1); return false; }); };
  function items() { const p = me(), shop = net.cl.S.sc === "shop", on = (N.inR || shop) && p && !p.spec && net.cl.S.sc !== "result"; if (p && N.used) N.used = N.used.filter(u => cnt(u.k) >= u.n); const L = on ? mine() : []; for (const i of [0, 1, 2]) { const b = $("it" + i), k = L[i]; b.hidden = !k; if (k && b.dataset.k !== k) { b.dataset.k = k; b.innerHTML = icon(k) + (X.touchUI() ? "" : `<b>${i + 1}</b>`); b.setAttribute("aria-label", info(k).n); } } }
  function use(i) { const k = mine()[i]; if (!k || !G.ctl || G.paused || net.cl.S.sc === "shop") return; if (k === "bal1") { toast("落ちたときに、自動で助けてくれるよ"); return; } if (k === "pow1") { X.powHint($("it" + i)); return; } if (G.pl.use(k)) spend(k); }   // 火薬は、大砲にさわると自動で使う
  const cnt = k => (me()?.items || []).filter(x => x === k).length; function spend(k) { N.used.push({ k, n: cnt(k) - N.used.filter(u => u.k === k).length }); items(); } N.spend = spend;
  for (const i of [0, 1, 2]) $("it" + i).addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); X.audio(); use(i); });
  N.key = c => { const i = ["Digit1", "Digit2", "Digit3"].indexOf(c); if ((c === "KeyF" || c === "Enter") && N.buy()) return true; if (i >= 0) { use(i); return true; } if (c === "KeyQ") { use(0); return true; } if (N.watch !== null && !G.ctl && (c === "ArrowLeft" || c === "ArrowRight" || c === "Space")) { turn(c === "ArrowLeft" ? -1 : 1); return true; } return false; };
  let tt = 0; function toast(s) { $("tst").textContent = s; show("tst", true); clearTimeout(tt); tt = setTimeout(() => show("tst", false), 2200); }
  const name = pid => { const p = net.cl.p(pid); return p ? p.name : ""; }, pname = pid => { const p = net.cl.p(pid); return p ? p.pn || p.name : ""; };
  // 自分の動きで起きたこと（音・見た目は main.js）
  N.fx = (e, p) => {
    if (e.e === "goal") { p.cheer = true; big("ゴール！", "top"); setTimeout(() => { if (N.inR && net.cl.S.sc === "round" && G.me === p) big(N.place() + "位！", "top"); }, 650); if (Sfx) Sfx.win(); bits.confetti(p.x, p.y + 1, p.z); G.ctl = false; N.overAt = performance.now(); X.letGo(); }
    else if (e.e === "fall" && G.C.mode === "live" && !p.dead) toast(`あと${p.lives}回落ちたら終わり`);
    else if (e.e === "fall" && p.dead) { G.ctl = false; N.overAt = performance.now(); X.letGo(); if (Sfx) Sfx.lose(); }
    else if (e.e === "bal") { if (!G.pl.stop) spend("bal1"); }
    else if (e.e === "remote") { const m = e.m; if (m.k === "out" && m.p === p.pid) { G.ctl = false; N.overAt = performance.now(); } else if (m.k === "area") SE.toss(); }
  };
  // 今の順位（ゴールした人は時刻、まだの人は進んだ距離）
  N.place = () => { const S = net.cl.S, D = G.pl.done, p = G.me, my = p.fin || 0; let r = 1; for (const i of S.R.ids) { if (i === net.cl.pid) continue; const d = D.get(i), t = net.cl.tr.get(i); if (my ? d && d.T < my : d || (t && t.o.s > p.maxS)) r++; } return r; };
  let dots = []; function makeDots(S) { for (const d of dots) d.remove(); dots = []; if (STAGES[S.R.kind].kind !== "race") return; for (const i of S.R.ids) { if (i === net.cl.pid) continue; const p = net.cl.p(i); if (!p) continue; const m = document.createElement("img"); m.src = avSrc(p.av); m.dataset.p = i; m.style.cssText = `width:22px;height:22px;margin:-23px 0 0 -11px;border-color:${css(COLS[p.col])}`; $("prog").insertBefore(m, $("progI")); dots.push(m); } show("progI", S.R.ids.includes(net.cl.pid)); }

  // ---------- 見学（ゴールしたあと・落ちたあと） ----------
  const canSee = () => [...N.others.values()].filter(o => o.on && !G.pl.done.has(o.pid) && net.cl.S.R && net.cl.S.R.ids.includes(o.pid)).map(o => o.pid);
  function turn(d) { const L = canSee(); if (!L.length) return; const i = L.indexOf(N.watch); setWatch(L[(i + d + L.length) % L.length]); } function setWatch(pid) { if (N.watch === pid) return; N.watch = pid; cam.cut = true; show("who", pid !== null); $("hud").classList.toggle("see", pid !== null); if (pid !== null) { const p = net.cl.p(pid); $("who").querySelector("img").src = avSrc(p.av); $("who").querySelector("span").textContent = p.name; } }
  $("whoP").onclick = () => turn(-1); $("whoN").onclick = () => turn(1);

  // ---------- 毎コマ ----------
  N.frame = dt => {
    const S = net.cl.S; if (!S) return; net.cl.ping(); if (!host && net.cl.npong < 4) return; const pl = G.pl, lob = S.sc === "lobby" || S.sc === "shop"; if (!pl) return; if (S.sc === "final") { N.T = -99; podiumStep(dt); return; } if (S.sc === "shop") shopTick(S);
    const r0 = raw(), T = N.T = r0 < -90 && !lob ? -99 : N.clk.next(r0, dt); if (T < -90 && !lob) { pl.t = -20; return; } if (pl.t < -50) pl.t = T - 0.02;
    if (S.sc === "round") { G.ctl = !pl.over && !pl.stop && T > -3.2 && T < G.C.limit; if (T > -3.2) { if (!$("stg").hidden) { show("stg", false); cam.cut = true; } X.clock(T, dt); } }
    // 押し合う相手
    pl.others.length = 0; for (const [pid, tr] of net.cl.tr) { const o = tr.sample(T, dt), q = N.others.get(pid); if (o && T - tr.last > 2.5) o.hide = true; if (q) q.o = o; if (o && !o.hide && o.st !== "out" && o.st !== "bal") pl.others.push(o); }
    pl.me.pow = N.inR && !pl.watch ? mine().filter(k => k === "pow1").length : 0; const c = G.ctl && !G.paused, inp = { x: 0, z: 0, ...(c ? (G.auto && S.sc !== "shop" ? G.auto(pl) : X.readInput()) : {}) }; if (!c) IN.jump = IN.dive = 0; else { inp.jump = inp.jump || IN.jump; inp.dive = inp.dive || IN.dive; } const n = pl.to(T, inp); if (n) IN.jump = IN.dive = 0;
    // 自分の位置を送る（1 秒 30 回。動きが変わった瞬間はすぐ）
    const t = performance.now(), key = pl.me.st + pl.me.ground; if (!pl.watch && (t - N.sent > 31 || (key !== N.sst && t - N.sent > 15))) { N.sent = t; N.sst = key; const m = packMe(pl.me, pl.t, { hide: pl.me.dead && pl.me.stT > 1.3 }); if (net.host) net.keep(m); else net.sendPos(m); }
    if (S.sc === "round" && T > 0) { hud(S, T); if (pl.over && !N.overAt) N.overAt = t;   // ゴールしたあとに入り直した人も
      if (pl.over && (pl.watch || t - N.overAt > 1500)) { const L = canSee(); if (N.watch === null || !L.includes(N.watch)) { if (!(N.goneT > t)) { if (N.watch !== null && !N.goneT) N.goneT = t + 1300; else { N.goneT = 0; if (L.length) { big(""); setWatch(L.reduce((a, b) => (N.others.get(b)?.o?.s || 0) > (N.others.get(a)?.o?.s || 0) ? b : a)); } else if (N.watch !== null) { setWatch(null); cam.cut = false; } } } } else N.goneT = 0; } }
    if (S.sc === "result") { boardTick(); if (N.face !== null && pl.me.ground) { let d = N.face - pl.me.yaw; d -= Math.round(d / 6.2832) * 6.2832; pl.me.yaw += d * Math.min(1, dt * 5); } }
  };
  let hudT = 0; function hud(S, T) {
    const t = performance.now(); if (t - hudT < 150) return; hudT = t; $("prog").style.opacity = 1; const D = G.pl.done, p = G.me;
    const mode = STAGES[S.R.kind].kind; if (mode === "race") { for (const d of dots) { const i = +d.dataset.p, tr = net.cl.tr.get(i), s = D.has(i) ? G.C.goalS : tr ? tr.o.s : 0, [x, y] = X.progPt(s); d.style.left = (x * 100).toFixed(1) + "%"; d.style.top = (y * 100).toFixed(1) + "%"; } if (!G.pl.watch) { show("rk", true); $("rk").innerHTML = `${N.place()}<small>位</small>`; } }
    else { const al = S.R.ids.filter(i => !D.has(i) && !(i === net.cl.pid && p.dead)); show("rk", true); $("rk").innerHTML = `<small>のこり</small>${al.length}<small>人</small>`; if (S.R.kind !== "floor") return; const L = G.C.lv.map(() => []); for (const i of al) { const me = i === net.cl.pid, o = me ? p : (net.cl.tr.get(i) || {}).o; if (!o) continue; const lv = me ? p.lv : Math.max(0, Math.min(G.C.lv.length - 1, Math.round(-o.y / 7.5))), q = net.cl.p(i); if (q) L[lv].push(`<i class="${me ? "me" : ""}" style="background:${css(COLS[q.col])}"></i>`); } [...$("floors").children].forEach((e, i) => { const h = L[i].join(""); if (e.dataset.h !== h) { e.dataset.h = h; e.innerHTML = h; } }); }
  }
  // 描くとき: ほかの人を出して、カメラが追う相手を返す
  // 結果の板は右に出るので、見せたい人が左に来るように画面をずらす
  let sh = 0; function shift(dt, on) { sh += ((on ? 0.2 : 0) - sh) * (1 - Math.exp(-dt * 6)); const c = X.camera; if (sh > 0.003) c.setViewOffset(c.aspect * 1000, 1000, sh * c.aspect * 1000, 0, c.aspect * 1000, 1000); else if (c.view && c.view.enabled) { sh = 0; c.clearViewOffset(); } }
  const _v = new THREE.Vector3(); N.draw = (dt, v) => {
    const S = net.cl.S; if (!S) return v; if (S.sc !== "final") shift(dt, S.sc === "result" && N.step > 0); const fin = S.sc === "final", L = [...N.others.values()]; if (!fin) { const d = N.ties.step(G.C, G.me, v, L, G.pl.t, dt), m = G.me; if (d && m.ground && Math.random() < dt * 14) { const a = wishVec(m.wsh), b = wishVec(d.nw.wsh || 0); if (Math.hypot(...a) > 0.5 && Math.hypot(...b) > 0.5 && a[0] * b[0] + a[1] * b[1] < -0.2) bits.puff(Math.random() < 0.5 ? v.x : d.x, v.y, Math.random() < 0.5 ? v.z : d.z, 2, 0.9); } }   // 引っぱり合いのときは、足もとに土けむり
    for (const o of L) o.draw(G.C, fin ? o.stand : o.o && o.d, dt, G.now, X.camera, fin);
    const p = v.p, on = G.actor.g.visible && !fin && !(S.sc === "round" && N.T < -3.2); if (N.myTag) N.myTag.at(v.x, v.y + 1.7, v.z, X.camera, on && !(p.em & 15)); if (G.pl.watch && N.watch === null && !fin) { const g = pathAt(G.C, 12).p; v = { p: { ...p, s: 12, st: "run", ground: true, vx: 0, vz: 0, vy: 0 }, x: g[0], y: g[1], z: g[2] }; }
    const w = N.watch !== null && N.others.get(N.watch), o = w && w.o && w.d; if (o && !(G.C.mode !== "race" && (o.hide || (o.st === "out" && o.stT > 0.9)))) return { p: { ...o, ground: o.ground }, x: o.x, y: o.y, z: o.z, yaw: o.yaw }; v.yaw = G.me.yaw; return v;
  };
  // ラウンドのはじめ: コースを見せる
  N.camera = (dt, camera, cam, v) => {
    const S = net.cl.S; if (!S) return false; if (S.sc === "final") {   // 表彰台: 右の板をのぞいた、左のあき地に全員が入る近さまで寄る
      const W = $("app").offsetWidth, b = $("fin").querySelector(".box").offsetWidth + 34, f = Math.max(0.3, (W - b) / W), n = S.rank.length, t = 2 * Math.tan(camera.fov * Math.PI / 360) * camera.aspect * f, d = Math.max(9.1 / t, n > 5 ? 3 + 9.9 / t : 0), y = n > 3 ? d * 0.27 : d * 0.13; camera.position.set(0, 1.35 + y, -3 + d); camera.lookAt(0, 1.35 - (n > 3 ? 0.5 : 0), -3); camera.setViewOffset(camera.aspect * 1000, 1000, b / W / 2 * camera.aspect * 1000, 0, camera.aspect * 1000, 1000); sh = 0; return true; }
    if (S.sc === "result" && N.win !== null && (N.win === net.cl.pid ? !G.me.dead : N.watch === N.win && N.others.get(N.win)?.on)) {   // 勝った人の正面へ回りこむ
      const p = v; if (!N.or) N.or = { t: 0, a: cam.yaw, y: p.y }; const o = N.or; o.t += dt; o.y += (p.y - o.y) * (1 - Math.exp(-dt * 6)); const e0 = Math.max(0, Math.min(1, (o.t - 0.25) / 1.3)), e = e0 * e0 * (3 - 2 * e0); let k = p.yaw + Math.PI + 0.25 - o.a; k -= Math.round(k / 6.2832) * 6.2832; if (o.f === undefined) o.f = X.front(p.x, p.y, p.z, o.a, k, 4.6, 1.8); const a = o.a + k * e * o.f, g = fwd(a), d = 5.6 - e, h = 2.9 - 1.1 * e; camera.position.set(p.x - g[0] * d, o.y + h, p.z - g[1] * d); X.away(camera.position); camera.lookAt(p.x, o.y + 1.0, p.z); cam.pos.copy(camera.position); cam.look.set(p.x, o.y + 1, p.z); return true; }
    if ((S.sc === "load" || S.sc === "round") && N.T < -3.2) { const k = N.T < -90 ? 0 : Math.max(0, Math.min(1, (N.T + 6.5) / 3.3)), C = G.C; if (C.mode === "race" && !C.view) { const cut = C.goalS > 230, g0 = cut && k < 0.4, q = cut ? g0 ? k / 0.4 : (k - 0.4) / 0.6 : k, e = q * q * (3 - 2 * q), s = g0 ? C.goalS - 16 - 26 * e : cut ? 178 - 160 * e : C.goalS - 16 - (C.goalS - 34) * e, a = pathAt(C, s), b = pathAt(C, s + 17), r = rgt(lookWay(C, s + 17).a); cam.sm = k ? cam.sm : 0; _v.set(a.p[0] + r[0] * 9, a.p[1] + 9.5, a.p[2] + r[1] * 9); if (!k) cam.pos.copy(_v); cam.pos.lerp(_v, 1 - Math.exp(-dt * 6)); camera.position.copy(cam.pos); if (!k) cam.look.set(...b.p); _v.set(...b.p); cam.look.lerp(_v, 1 - Math.exp(-dt * 6)); camera.lookAt(cam.look); } else { const a = 0.5 + k * 0.9, V = C.view || { R: C.R * 2.35, y: 6, look: -6.5 }; camera.position.set(Math.sin(a) * V.R, V.y + (1 - k) * (V.up || 5), Math.cos(a) * V.R); camera.lookAt(0, V.look, 0); } return true; }
    return false;
  };

  // ---------- ラウンドの結果 ----------
  let H = 35; const val = (r, k) => k === "race" ? r.fin ? r.fin.toFixed(2) + "秒" : Math.max(0, Math.min(99, Math.round((r.s - G.C.startLine) / (G.C.goalS - G.C.startLine) * 100))) + "％" : r.out ? r.out.toFixed(1) + "秒" : "のこった";
  const row = (p, n, x) => `<div class="row${p.pid === net.cl.pid ? " me" : ""}" data-p="${p.pid}" style="--c:${css(COLS[p.col])}"><span class="n">${n}</span><img src="${avSrc(p.av)}" alt=""><span class="nm">${esc(p.name)}</span>${x}</div>`;
  // 人数が多いとき・画面が低いときは、1行を低くして全部を出す
  function fit(box, n) { const R = box.querySelector(".rows"), b = box.querySelector(".box"); if (!b.offsetHeight) return; R.style.height = 0; const rest = b.offsetHeight; H = Math.max(20, Math.min(35, Math.floor(($("app").offsetHeight - 30 - rest) / n))); box.style.setProperty("--h", H - 2 + "px"); }
  N.fit = () => { for (const k of ["board", "fin"]) if (!$(k).hidden && N.ids) { fit($(k), N.ids.length); put($(k), N.ids); } };
  function put(box, ids) { N.ids = ids; const R = box.querySelector(".rows"); R.style.height = ids.length * H + "px"; ids.forEach((i, k) => { const e = R.querySelector(`[data-p="${i}"]`); if (e) e.style.transform = `translateY(${k * H}px)`; }); }
  function result(S, old) { X.pad.close(); show("pause", false); G.paused = false;
    G.pl.end(); G.ctl = false; X.letGo(); show("who", false); show("tst", false); const st = STAGES[S.R.kind], w = S.rank[0]; N.at = performance.now(); N.step = 0; if (old && old.sc === "round") { big("終了！"); if (Sfx && !G.pl.over) Sfx.go(); } else N.at -= 1500;
    if (w) { if (w.pid === net.cl.pid) setWatch(null); else if (N.others.get(w.pid) && N.others.get(w.pid).on) { setWatch(w.pid); show("who", false); } }
    const L = S.rank.filter(r => net.cl.p(r.pid)); $("board").querySelector("h2").textContent = st.name; $("board").querySelector(".rows").innerHTML = L.map(r => { const p = net.cl.p(r.pid); return row(p, r.rk, `<span class="v">${val(r, st.kind)}</span><span class="k">${r.c ? CN + "+" + yen(r.c) : ""}</span><span class="a">+${r.add}</span><span class="t">${p.pts - r.add}</span>`); }).join(""); put($("board"), L.map(r => r.pid)); N.rank = L; items(); N.win = w ? w.pid : null; N.or = null; if (N.win === net.cl.pid && !G.me.dead) { G.me.cheer = true; N.face = G.C.mode === "race" ? pathAt(G.C, G.me.s).a + Math.PI : G.C.poles.length ? (q => Math.atan2(G.me.x - q.x, G.me.z - q.z))(G.C.poles.reduce((a, b) => Math.hypot(b.x - G.me.x, b.z - G.me.z) < Math.hypot(a.x - G.me.x, a.z - G.me.z) ? b : a)) : G.me.yaw; } else N.face = null;
  }
  function boardTick() {
    const t = performance.now() - N.at, B = $("board"), S = net.cl.S; if (N.step === 0 && t > 1500) { N.step = 1; big(""); show("hud", false); show("board", true); N.fit(); } else if (N.step === 1 && t > 3600) { N.step = 2; if (Sfx) Sfx.coin(); for (const r of N.rank) { const p = net.cl.p(r.pid), e = B.querySelector(`[data-p="${r.pid}"]`); if (p && e) { e.querySelector(".t").textContent = p.pts; e.querySelector(".a").style.opacity = 0.25; } } }
    else if (N.step === 2 && t > 4500) { N.step = 3; const L = total(S); B.querySelector("h2").textContent = S.r + 1 < S.order.length ? `合計（のこり${S.order.length - S.r - 1}ラウンド）` : "合計"; for (const [p, rk] of L) { const e = B.querySelector(`[data-p="${p.pid}"]`); if (e) e.querySelector(".n").textContent = rk; } put(B, L.map(([p]) => p.pid)); }
  }
  const total = S => { const L = S.P.filter(p => N.rank.some(r => r.pid === p.pid)).sort((a, b) => b.pts - a.pts || (a.last || 9) - (b.last || 9)); let rk = 0; return L.map((p, i) => { if (!i || L[i - 1].pts !== p.pts || (S.r + 1 >= S.order.length && L[i - 1].last !== p.last)) rk = i + 1; return [p, rk]; }); };

  // ---------- 歩けるお店 ----------
  // 品物に近づくと札が出る。つかむボタン（か札のボタン）で買う。出口に立つと「決定」
  function shop(S) {
    only("hud"); $("hud").classList.remove("see"); big(""); N.inR = false; N.used = []; N.shopN = -1; N.near = -1; N.cardK = ""; N.buyT = 0; N.rdT = 0; N.keys = me() ? me().key : 0; net.cl.clearPos(); N.clk.reset(); X.letGo(); IN.jump = IN.dive = 0; setWatch(null); const i = Math.max(0, S.P.findIndex(p => p.pid === net.cl.pid)); G.phase = "run"; X.enter({ kind: "shop", slot: i % 8, pid: net.cl.pid }); for (const k of ["prog", "floors", "rk", "lives", "pauseB"]) show(k, false); show("clock", true); show("coins", !!me() && !me().spec); G.ctl = true; const nx = STAGES[S.order[S.r + 1]]; G.stage.next(nx.name, nx.how); if (S.shop.fest) { big("大売り出し！", "top"); setTimeout(() => { if (net.cl.S.sc === "shop") big(""); }, 1900); if (Sfx) Sfx.go(); }
  }
  const GEAR = ["spd", "clb", "soft", "kb", "up", "ins", "coin", "bag", "dj", "mag"];
  function drawShop(S) {
    const p = me(); if (!p || !G.pl || G.pl.kind !== "shop") return; wear(G.me, p.g, 0, p.key); G.stage.setStock(S.shop.L); G.stage.keys = p.key; if (p.key > N.keys) { N.keys = p.key; SE.gate(); } if (p.candy && !G.stage.candy) { SE.candy(); X.money(1); bits.confetti(G.C.candy.x, 1.6, G.C.candy.z - 0.6, 20, 0.4); } G.stage.candy = p.candy; X.money(); $("coinT").textContent = yen(p.coins);
    const L = GEAR.filter(k => p.g[k]).map(k => k + p.g[k]); if (p.sh) L.push("shd" + SHIELD.indexOf(SHIELD.includes(p.sh) ? p.sh : 4)); for (let k = 1; k <= p.key; k++) L.push("key" + k); show("gear", L.length > 0); $("gear").innerHTML = L.map(icon).join("");
    const Q = S.P.filter(q => !q.spec && q.on), any = Q.some(q => q.rd); show("rdy", any); if (any) $("rdy").innerHTML = Q.map(q => `<span class="face${q.rd ? " rd" : ""}" style="--c:${css(COLS[q.col])}"><img src="${avSrc(q.av)}" alt=""></span>`).join(""); N.cardK = ""; card(S);
  }
  // 目の前の品物の札
  function state(p, q) { const it = info(q.s), b = (p.buys || []).some(b => b.i === N.near && b.s === q.s && canBack(p, b)); if (b) return ["返す", "ret"]; if (q.n < 1) return ["売り切れ", "no"]; if (it.g && (p.g[it.k] || 0) >= it.lv || it.s && p.sh >= SHIELD[it.lv] || it.key && p.key >= it.lv) return ["持っている", "no"]; if (it.u && p.items.length >= slotsOf(p)) return ["手がいっぱい", "no"]; if (p.coins < q.c) return ["足りない", "no"]; return ["買う", ""]; }
  function card(S) {
    const p = me(), i = N.near; G.stage.focus = i; if (!p || p.spec || i === -1) { show("card", false); N.cardK = ""; return; } let h; if (i === -2) h = `${CANDY}<div><b>あめの機械</b><p>1回だけ、お金が出てくる</p></div><button class="buy${p.candy ? " no" : ""}">${p.candy ? `出た<span>+${p.candy}</span>` : "まわす"}</button>`;
    else { const q = S.shop.L[i], it = info(q.s), [t, c] = state(p, q), pay = c === "ret" ? "+" + yen(p.buys.find(b => b.i === i && b.s === q.s).c) : yen(q.c); h = `${icon(q.s)}<div><b>${it.n}</b><p>${it.d}</p><small>${q.h < 0 ? `<s>${yen(it.c)}</s><em>${q.off}% 引き</em>` : q.h > 0 ? `<em class="up">${q.h > 1 ? "割高" : "ちょい高"}</em>` : ""}${it.key || q.n < 1 ? "" : `のこり${q.n}`}</small></div><button class="buy ${c}">${t}<span>${pay}</span></button>`; }
    if (h === N.cardK) return; N.cardK = h; $("card").innerHTML = h; show("card", true);
  }
  const CANDY = '<svg viewBox="0 0 48 48" aria-hidden="true"><g stroke="#3b3029" stroke-width="2.8" stroke-linejoin="round"><path d="M13 27h22l3 17H10z" fill="#f0503c"/><circle cx="24" cy="17" r="13" fill="#e6f7ff"/><circle cx="19" cy="20" r="3.500" fill="#ffcf33"/><circle cx="27" cy="22" r="3.500" fill="#8fdcc4"/><circle cx="25" cy="14" r="3.500" fill="#ff8fb0"/><path d="M20 35h8" stroke-linecap="round"/></g></svg>';
  N.buy = () => {
    const S = net.cl.S, p = me(), t = performance.now(); if (S.sc !== "shop" || !p || p.spec || N.near === -1 || $("card").hidden) return false; if (t < N.buyT) return true; N.buyT = t + 350; if (N.near === -2) { if (!p.candy) net.cl.send({ t: "candy" }); return true; }
    const q = S.shop.L[N.near], [, c] = state(p, q); if (c === "no") { SE.no(); return true; } if (c === "ret") { if (N.got && N.got.i === N.near && t - N.got.t < 1000) return true; /* 買った直後の 2 度押しで返さない */ SE.back(); net.cl.send({ t: "back", i: N.near }); return true; } SE.buy(); N.got = { i: N.near, t }; G.actor.sq = -0.18; { const o = G.C.shelf[N.near]; bits.stars(o.x, o.y + 1.5, o.z); } net.cl.send({ t: "buy", i: N.near, s: q.s, c: q.c }); return true;
  };
  $("card").addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); X.audio(); if (e.target.closest(".buy")) N.buy(); });
  function shopTick(S) {
    const n = Math.max(0, Math.ceil((S.until - net.cl.host()) / 1000)); if (n !== N.shopN) { N.shopN = n; $("clockT").textContent = n; $("clock").classList.toggle("low", n <= 10); if (n <= 5 && n > 0 && Sfx) Sfx.tick(n <= 3); } const p = me(); if (!p || p.spec || G.pl.kind !== "shop") return;
    const k = G.me.st === "run" ? nearShelf(G.C, G.me) : -1; if (k !== N.near) { N.near = k; card(S); } const at = atExit(G.C, G.me), t = performance.now(); G.stage.at = at; if (at !== !!p.rd && t > N.rdT) { N.rdT = t + 400; net.cl.send({ t: "ready", v: at ? 1 : 0 }); if (at && Sfx) Sfx.tick(1); }
  }

  // ---------- 表彰 ----------
  function final(S) {
    only("fin"); big(""); N.inR = false; N.watch = null; N.rank = S.rank; G.ctl = false; N.at = performance.now(); N.pop = 0; X.enter({ kind: "podium", pid: net.cl.pid, watch: true }); G.pl.t = 0; const at = (i, y) => { const [x, h, f = 0] = PODIUM[Math.min(i, 7)]; return { x, y: h, z: -3 + f, vx: 0, vy: 0, vz: 0, yaw: x * -0.05, st: "run", ground: true, stT: 0, em: 0, cheer: i < 3, s: 0, c: 0 }; };
    for (const o of N.others.values()) o.stand = null; let mineAt = null; S.rank.forEach((r, i) => { const s = at(i); s.rk = i; if (r.pid === net.cl.pid) mineAt = s; else { const o = N.others.get(r.pid); if (o) o.stand = s; } }); const p = G.me; if (mineAt) { Object.assign(p, mineAt, { dead: false }); G.pl.mark(); } N.mine = mineAt; $("emoR").hidden = !mineAt;
    $("fin").querySelector(".rows").innerHTML = S.rank.map(r => { const q = net.cl.p(r.pid); return q ? row(q, r.rk, `<span class="t">${r.pts}</span>`) : ""; }).join(""); $("fin").querySelector(".rowb").innerHTML = host ? `<button class="btn" data-a="list">ゲーム一覧</button><button class="btn yel" data-a="again">もう1回</button>` : `<div class="note" style="flex:1;text-align:center">ホストを待っているよ</div>`; put($("fin"), S.rank.map(r => r.pid)); N.fit(); const mr = S.rank.find(r => r.pid === net.cl.pid); if (Sfx) (mr && mr.rk === 1 ? Sfx.win() : Sfx.go());
    if (host) try { const w = S.rank.filter(r => r.rk === 1).map(r => pname(r.pid)), l = S.rank.filter(r => r.rk > 1).map(r => pname(r.pid)); if (l.length) { const a = JSON.parse(sessionStorage.getItem("ykg-results") || "[]"); a.push({ game: "race", w, l }); sessionStorage.setItem("ykg-results", JSON.stringify(a)); } } catch (e) {}
  }
  $("fin").querySelector(".rowb").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.a === "again") net.M.again(); else toGames(); });
  function hop(s, t) { const h = PODIUM[Math.min(s.rk, 7)][1]; if (s.em & 15) { if (performance.now() - s.emAt < X.Sim.EM_T[s.em & 15] * 1000) { s.y = h; s.ground = true; s.cheer = false; return; } s.em &= 240; } if (s.rk > 2) return; const k = (t * (1.25 - s.rk * 0.12) + s.rk * 0.3) % 1, j = k < 0.62 ? Math.sin(k / 0.62 * Math.PI) * (0.8 - s.rk * 0.2) : 0; s.y = h + j; s.ground = j <= 0.01; s.cheer = false; }
  function podiumStep(dt) { const t = (performance.now() - N.at) / 1000; for (const o of N.others.values()) if (o.stand) hop(o.stand, t); if (N.mine) { hop(N.mine, t); G.me.y = N.mine.y; G.me.ground = N.mine.ground; G.me.em = N.mine.em | 0; G.me.cheer = false; G.pl.mark(); G.pl.acc = 0; } if (t > N.pop && t < 14) { N.pop = t + 1.1; bits.confetti((Math.random() - 0.3) * 5, 3.6, -2.4, 46); } }
  if (net.cl.S) onS(net.cl.S, null); return true;
}

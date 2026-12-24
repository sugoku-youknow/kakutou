// みんなで遊ぶ（パーティから入る）: 待合室 → ラウンド → 結果 → お店 → … → 表彰 の画面と、ほかの人の表示
import { Net } from "./net.js";
import { STAGES, ITEMS, HOLD, ROUNDS } from "./match.js";
import { packMe } from "./client.js";
import { Actor } from "./actor.js";
import { Tag, COLS, css, PODIUM } from "./scene2.js";
import { ICON } from "./icons.js";
import { floorAt, fwd, rgt, pathAt, seeY } from "./sim.js"; import { lookWay } from "./way.js";
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), CN = '<i class="cn"></i>';

export async function online(X) {
  const { G, IN, cam, $, show, big, SE, Sfx, store, avSrc, scene, THREE, props, bits } = X;
  show("againB", false); let party = null; try { party = JSON.parse(sessionStorage.getItem("ykg-party") || "null"); } catch (e) {} if (!party || party.code == null || party.code === "…") return false;
  const av = X.validAv(party.av) >= 0 ? X.validAv(party.av) : X.myAv(), toGames = () => window.ykgToGames ? window.ykgToGames() : location.href = "../", me = () => net.cl.me(), host = party.role === "host";
  await X.setAvatar(av);
  const N = G.net = { sc: "", r: -1, T: -99, others: new Map(), watch: null, note: "", at: 0, sent: 0, sst: "", myTag: null, noteT: 0 };
  $("quitB").textContent = "試合をやめて待合室へ"; show("quitB", host);
  // ---------- ほかの人 ----------
  class Other {
    constructor(p) { this.pid = p.pid; this.av = p.av; this.tag = new Tag(scene, p.name, COLS[p.col], false); this.key = p.name + p.col + p.av; this.p = { x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, st: "run", ground: true, stT: 0 }; this.on = false; this.pst = "run"; Actor.make(p.av, scene, true).then(a => { if (this.dead) a.dispose(); else { this.actor = a; a.show(false); } }); }
    draw(C, o, dt, now, camera, podium) {
      const a = this.actor; this.on = !!o && !o.hide && !(o.st === "out" && o.stT > 1.3); if (!a) return; if (!this.on) { a.show(false); this.tag.at(0, 0, 0, camera, false); this.fx(false, 0, 0, 0, now); return; } const p = this.p; Object.assign(p, o); let y = o.y; if (C.tilt && o.ground && o.st !== "out" && o.st !== "bal") y = C.hAt(o.x, o.z, C.t); else if (C.sees && C.sees.length && o.ground && o.st !== "out" && o.st !== "bal") { const h = seeY(C, o.x, o.y, o.z); if (h !== null) y = h; } if (o.st === "out") y += o.vy * o.stT - 11 * o.stT * o.stT; if (o.st !== this.pst) { if (o.st === "tumble" && camera.position.distanceToSquared(a.g.position) < 900) bits.stars(o.x, y + 0.8, o.z); if (this.pst === "tumble" || this.pst === "dive") a.sq = 0.16; this.pst = o.st; }
      const f = p.ground && !podium ? floorAt(C, p.x, p.z, p.y + 0.3) : null; p.slope = f && f.q.dy ? f.q : null; a.show(true); a.update(C, p, p.x, y, p.z, p.yaw, dt, camera); this.tag.at(p.x, y + 1.72, p.z, camera, true); this.fx(true, p.x, y, p.z, now, p);
    }
    fx(on, x, y, z, now, p) { props.over(this.pid, "rain", on && p.rain, x, y + 2.7, z, now); props.over(this.pid, "bal", on && p.st === "bal", x, y + 1.5, z, now); if (on && p.dash && p.ground && Math.random() < 0.3) bits.puff(x, y, z, 1, 0.8); }
    dispose() { this.dead = true; if (this.actor) this.actor.dispose(); this.tag.dispose(); this.fx(false, 0, 0, 0, 0); }
  }
  function people(S) { const ids = new Set(); for (const p of S.P) { if (p.pid === net.cl.pid) { if (!N.myTag || N.myTag.col !== p.col) { if (N.myTag) N.myTag.dispose(); N.myTag = new Tag(scene, "", COLS[p.col], true); N.myTag.col = p.col; } continue; } ids.add(p.pid); const o = N.others.get(p.pid); if (o && o.key === p.name + p.col + p.av) continue; if (o) o.dispose(); N.others.set(p.pid, new Other(p)); } for (const [i, o] of N.others) if (!ids.has(i)) { o.dispose(); N.others.delete(i); net.cl.tr.delete(i); } }

  // ---------- 進行 ----------
  const HIDE = ["home", "res", "lobby", "board", "shop", "fin", "stg", "who", "tst", "pause", "hud", "how"];
  const only = (...a) => { X.pad.close(); for (const k of HIDE) show(k, a.includes(k)); G.paused = false; };
  function onS(S, old) {
    show("load", false); people(S); const ch = S.sc !== N.sc, R = S.R;
    if ((S.sc === "load" || S.sc === "round" || S.sc === "result") && (N.r !== S.r || !N.inR) && R) startRound(S);
    if (S.sc === "lobby") { if (ch) lobby(); drawLobby(S); } else if (S.sc === "round" && N.sc !== "round") { N.go = false; } else if (S.sc === "result" && ch) result(S, old); else if (S.sc === "shop") { if (ch) shop(); drawShop(S); } else if (S.sc === "final" && ch) final(S);
    N.sc = S.sc; items();
  }
  function onE(e) { if (e.k === "back") { if (G.pl.resume) G.pl.resume(e.me); if (G.pl.moved) cam.cut = true; } else if (N.inR) G.pl.remote(e); }
  const net = N.net = new Net({ party, av, rounds: +(store.get("race-rounds") || 5), onS, onE, away: toGames, onNote: t => { N.note = t; if (net0() && net0().S && net0().S.sc === "lobby") drawLobby(net0().S); else if (!net0() || !net0().S) { $("load").textContent = t || "読みこみ中…"; } }, onPos: L => { const c = net0(); if (c) c.pos(L, N.T > -90 ? N.T : L[0].T); } });
  function net0() { return N.net && N.net.cl; }
  function lobby() {
    $("hud").classList.remove("see"); only("lobby", "hud"); N.inR = false; N.r = -1; big(""); for (const k of ["clock", "coins", "prog", "floors", "rk", "pauseB"]) show(k, false); net.cl.clearPos(); const S = net.cl.S, i = Math.max(0, S.P.findIndex(p => p.pid === net.cl.pid)); G.phase = "run"; X.letGo(); X.enter({ kind: "plaza", slot: i % 8, pid: net.cl.pid }); show("prog", false); G.ctl = true; N.watch = null; show("load", false);
  }
  function drawLobby(S) {
    $("lbF").innerHTML = S.P.map(p => `<span class="face" style="--c:${css(COLS[p.col])}"><img src="${avSrc(p.av)}" alt="">${esc(p.name)}${p.spec ? "（見学）" : ""}</span>`).join(""); const n = S.P.filter(p => p.on && !p.spec).length, L = $("lbB");
    if (host) L.innerHTML = `<div class="seg">ラウンド ${ROUNDS.map(k => `<button data-n="${k}" class="${k === S.rounds ? "on" : ""}">${k}</button>`).join("")}</div>${n < 2 || N.note ? `<div class="note">${N.note || "2人から始められるよ"}</div>` : `<button class="btn go" id="lbGo">スタート</button>`}`;
    else L.innerHTML = `<div class="note">${N.note || `${S.rounds}ラウンド ・ ホストを待っているよ`}</div>`;
  }
  $("lbB").addEventListener("click", e => { const b = e.target.closest("button"); if (!b || !net.M) return; X.audio(); if (b.dataset.n) { store.set("race-rounds", b.dataset.n); net.M.setRounds(+b.dataset.n); } else if (b.id === "lbGo") net.M.start(); });
  $("ykgBack").onclick = toGames; N.quit = () => { if (host && net.M.playing) { net.M.abort(); show("pause", false); G.paused = false; } else toGames(); };
  function startRound(S) {
    const R = S.R, slot = R.ids.indexOf(net.cl.pid); N.r = S.r; N.inR = true; N.done = false; N.overAt = 0; N.watch = null; N.go = false; N.used = []; $("hud").classList.remove("see"); only("hud"); big(""); net.cl.clearPos(); props.warm(); X.letGo(); IN.jump = IN.dive = 0;
    X.enter({ kind: R.kind, seed: R.seed, n: R.ids.length, slot: Math.max(0, slot), pid: net.cl.pid, watch: slot < 0, lives: R.lives || 1, out: m => net.cl.send({ ...m, r: S.r }) }); const p = me(); if (p && p.items.includes("bal")) G.pl.effect("bal"); G.phase = "run"; G.ctl = false; show("pauseB", true); show("clock", true); show("coins", slot >= 0); $("coinT").textContent = "0"; $("clockT").textContent = STAGES[R.kind].limit; $("clock").classList.remove("low"); $("prog").style.opacity = 0; show("rk", false);
    $("stg").querySelector("em").textContent = `ラウンド ${S.r + 1} / ${S.order.length}`; $("stg").querySelector("h1").textContent = STAGES[R.kind].name; $("stg").querySelector("p").textContent = STAGES[R.kind].how; show("stg", S.sc !== "result"); X.Q.hold = 3; X.STAT.reset(); makeDots(S);
    if (S.sc === "load") net.cl.send({ t: "rdy", r: S.r });
  }
  // 自分が使ったアイテム: ホストの返事を待たずに消す
  const mine = () => { const p = me(); if (!p) return []; const u = (N.used || []).map(e => e.k); return p.items.filter(k => { const i = u.indexOf(k); if (i < 0) return true; u.splice(i, 1); return false; }); };
  function items() { const p = me(), on = N.inR && p && !p.spec && net.cl.S.sc !== "result"; if (p && N.used) N.used = N.used.filter(u => cnt(u.k) >= u.n); const L = on ? mine() : []; for (const i of [0, 1]) { const b = $("it" + i), k = L[i]; b.hidden = !k; if (k && b.dataset.k !== k) { b.dataset.k = k; b.innerHTML = ICON[k] + (X.touchUI() ? "" : `<b>${i + 1}</b>`); b.setAttribute("aria-label", ITEMS[k].n); } } }
  function use(i) { const k = mine()[i]; if (!k || !G.ctl || G.paused) return; if (k === "bal") { toast("落ちたときに、自動で助けてくれるよ"); return; } if (G.pl.use(k)) { spend(k); } }
  const cnt = k => (me()?.items || []).filter(x => x === k).length; function spend(k) { N.used.push({ k, n: cnt(k) - N.used.filter(u => u.k === k).length }); items(); }
  for (const i of [0, 1]) $("it" + i).addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); X.audio(); use(i); });
  N.key = c => { const i = ["Digit1", "Digit2"].indexOf(c); if (i >= 0) { use(i); return true; } if (c === "KeyQ") { use(0); return true; } if (N.watch !== null && !G.ctl && (c === "ArrowLeft" || c === "ArrowRight" || c === "Space")) { turn(c === "ArrowLeft" ? -1 : 1); return true; } return false; };
  let tt = 0; function toast(s) { $("tst").textContent = s; show("tst", true); clearTimeout(tt); tt = setTimeout(() => show("tst", false), 2200); }
  const name = pid => { const p = net.cl.p(pid); return p ? p.name : ""; };
  // 自分の動きで起きたこと（音・見た目は main.js）
  N.fx = (e, p) => {
    if (e.e === "goal") { p.cheer = true; big("ゴール！", "top"); setTimeout(() => { if (N.inR && net.cl.S.sc === "round" && G.me === p) big(N.place() + "位！", "top"); }, 650); if (Sfx) Sfx.win(); bits.confetti(p.x, p.y + 1, p.z); G.ctl = false; N.overAt = performance.now(); X.letGo(); }
    else if (e.e === "fall" && G.C.mode === "live" && !p.dead) toast(`あと${p.lives}回落ちたら終わり`);
    else if (e.e === "fall" && p.dead) { G.ctl = false; N.overAt = performance.now(); X.letGo(); if (Sfx) Sfx.lose(); }
    else if (e.e === "bal") { if (!G.pl.stop) spend("bal"); } else if (e.e === "use") { SE.use(); if (e.k === "wall") SE.boing(); }
    else if (e.e === "remote") { const m = e.m; if (m.k === "rain") { if (m.to === p.pid) { SE.rain(); toast(`${name(m.by)}の雨雲！`); } else if (m.by === p.pid) toast(`${name(m.to)}に雨雲！`); } else if (m.k === "out" && m.p === p.pid) { G.ctl = false; N.overAt = performance.now(); } }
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
    const S = net.cl.S; if (!S) return; net.cl.ping(); if (!host && net.cl.npong < 4) return; const pl = G.pl, lob = S.sc === "lobby"; if (!pl) return; if (S.sc === "final") { N.T = -99; podiumStep(dt); return; } if (S.sc === "shop") { N.T = -99; shopTick(S); return; }
    const T = N.T = lob ? net.cl.raceT(0) : S.R && S.R.T0 ? net.cl.raceT(S.R.T0) : -99; if (T < -90 && !lob) { pl.t = -20; return; } if (pl.t < -50) pl.t = T - 0.02;
    if (S.sc === "round") { G.ctl = !pl.over && !pl.stop && T > -3.2 && T < G.C.limit; if (T > -3.2) { if (!$("stg").hidden) { show("stg", false); cam.cut = true; } X.clock(T, dt); } }
    // 押し合う相手
    pl.others.length = 0; for (const [pid, tr] of net.cl.tr) { const o = tr.sample(T, dt), q = N.others.get(pid); if (o && T - tr.last > 2.5) o.hide = true; if (q) q.o = o; if (o && !o.hide && o.st !== "out" && o.st !== "bal") pl.others.push(o); }
    const c = G.ctl && !G.paused, inp = { x: 0, z: 0, ...(c ? (G.auto ? G.auto(pl) : X.readInput()) : {}) }; if (!c) IN.jump = IN.dive = 0; else { inp.jump = inp.jump || IN.jump; inp.dive = inp.dive || IN.dive; } const n = pl.to(T, inp); if (n) IN.jump = IN.dive = 0;
    // 自分の位置を送る（ふだんは 1 秒 20 回。動きが変わった瞬間はすぐ）
    const t = performance.now(), key = pl.me.st + pl.me.ground; if (!pl.watch && (t - N.sent > 48 || (key !== N.sst && t - N.sent > 15))) { N.sent = t; N.sst = key; const m = packMe(pl.me, pl.t, { hide: pl.me.dead && pl.me.stT > 1.3 }); if (net.host) net.keep(m); else net.sendPos(m); }
    if (S.sc === "round" && T > 0) { hud(S, T); if (pl.over && (pl.watch || (N.overAt && t - N.overAt > 2300))) { const L = canSee(); if (N.watch === null || !L.includes(N.watch)) { if (!(N.goneT > t)) { if (N.watch !== null && !N.goneT) N.goneT = t + 1300; else { N.goneT = 0; if (L.length) { big(""); setWatch(L[0]); } else if (N.watch !== null) { setWatch(null); cam.cut = false; } } } } else N.goneT = 0; } }
    if (S.sc === "result") { boardTick(); if (N.face !== null && pl.me.ground) { let d = N.face - pl.me.yaw; d -= Math.round(d / 6.2832) * 6.2832; pl.me.yaw += d * Math.min(1, dt * 5); } }
  };
  let hudT = 0; function hud(S, T) {
    const t = performance.now(); if (t - hudT < 150) return; hudT = t; $("prog").style.opacity = 1; const D = G.pl.done, p = G.me;
    const mode = STAGES[S.R.kind].kind; if (mode === "race") { for (const d of dots) { const i = +d.dataset.p, tr = net.cl.tr.get(i), s = D.has(i) ? G.C.goalS : tr ? tr.o.s : 0, [x, y] = X.progPt(s); d.style.left = (x * 100).toFixed(1) + "%"; d.style.top = (y * 100).toFixed(1) + "%"; } if (!G.pl.watch) { show("rk", true); $("rk").innerHTML = `${N.place()}<small>位</small>`; } }
    else if (mode === "score") { const my = G.pl.pts.get(net.cl.pid) || 0; show("rk", true); $("rk").innerHTML = G.pl.watch ? "" : `${1 + S.R.ids.filter(i => (G.pl.pts.get(i) || 0) > my).length}<small>位</small> ${my}<small>点</small>`; }
    else { const al = S.R.ids.filter(i => !D.has(i) && !(i === net.cl.pid && p.dead)); show("rk", true); $("rk").innerHTML = `<small>のこり</small>${al.length}<small>人</small>`; if (S.R.kind !== "floor") return; const L = G.C.lv.map(() => []); for (const i of al) { const me = i === net.cl.pid, o = me ? p : (net.cl.tr.get(i) || {}).o; if (!o) continue; const lv = me ? p.lv : Math.max(0, Math.min(G.C.lv.length - 1, Math.round(-o.y / 7.5))), q = net.cl.p(i); if (q) L[lv].push(`<i class="${me ? "me" : ""}" style="background:${css(COLS[q.col])}"></i>`); } [...$("floors").children].forEach((e, i) => { const h = L[i].join(""); if (e.dataset.h !== h) { e.dataset.h = h; e.innerHTML = h; } }); }
  }
  // 描くとき: ほかの人を出して、カメラが追う相手を返す
  // 結果の板は右に出るので、見せたい人が左に来るように画面をずらす
  let sh = 0; function shift(dt, on) { sh += ((on ? 0.2 : 0) - sh) * (1 - Math.exp(-dt * 6)); const c = X.camera; if (sh > 0.003) c.setViewOffset(c.aspect * 1000, 1000, sh * c.aspect * 1000, 0, c.aspect * 1000, 1000); else if (c.view && c.view.enabled) { sh = 0; c.clearViewOffset(); } }
  const _v = new THREE.Vector3(); N.draw = (dt, v) => {
    const S = net.cl.S; if (!S) return v; if (S.sc !== "final") shift(dt, S.sc === "result" && N.step > 0); const fin = S.sc === "final"; for (const o of N.others.values()) o.draw(G.C, fin ? o.stand : S.sc === "shop" ? null : o.o, dt, G.now, X.camera, fin);
    const p = v.p, on = G.actor.g.visible && !fin && !(S.sc === "round" && N.T < -3.2); if (N.myTag) N.myTag.at(v.x, v.y + 1.7, v.z, X.camera, on); if (G.pl.watch && N.watch === null && !fin) { const g = pathAt(G.C, 12).p; v = { p: { ...p, s: 12, st: "run", ground: true, vx: 0, vz: 0, vy: 0 }, x: g[0], y: g[1], z: g[2] }; }
    const w = N.watch !== null && N.others.get(N.watch), o = w && w.o; if (o && !(G.C.mode !== "race" && (o.hide || (o.st === "out" && o.stT > 0.9)))) return { p: { ...o, ground: o.ground }, x: o.x, y: o.y, z: o.z, yaw: o.yaw }; v.yaw = G.me.yaw; return v;
  };
  // ラウンドのはじめ: コースを見せる
  N.camera = (dt, camera, cam, v) => {
    const S = net.cl.S; if (!S) return false; if (S.sc === "final") {   // 表彰台: 右の板をのぞいた、左のあき地に全員が入る近さまで寄る
      const W = $("app").offsetWidth, b = $("fin").querySelector(".box").offsetWidth + 34, f = Math.max(0.3, (W - b) / W), n = S.rank.length, t = 2 * Math.tan(camera.fov * Math.PI / 360) * camera.aspect * f, d = Math.max(9.1 / t, n > 5 ? 3 + 9.9 / t : 0), y = n > 3 ? d * 0.27 : d * 0.13; camera.position.set(0, 1.35 + y, -3 + d); camera.lookAt(0, 1.35 - (n > 3 ? 0.5 : 0), -3); camera.setViewOffset(camera.aspect * 1000, 1000, b / W / 2 * camera.aspect * 1000, 0, camera.aspect * 1000, 1000); sh = 0; return true; }
    if (S.sc === "result" && N.win !== null && (N.win === net.cl.pid ? !G.me.dead : N.watch === N.win && N.others.get(N.win)?.on)) {   // 勝った人の正面へ回りこむ
      const p = v; if (!N.or) N.or = { t: 0, a: cam.yaw, y: p.y }; const o = N.or; o.t += dt; o.y += (p.y - o.y) * (1 - Math.exp(-dt * 6)); const e0 = Math.max(0, Math.min(1, (o.t - 0.25) / 1.3)), e = e0 * e0 * (3 - 2 * e0); let k = p.yaw + Math.PI + 0.25 - o.a; k -= Math.round(k / 6.2832) * 6.2832; const a = o.a + k * e, g = fwd(a), d = 5.6 - e, h = 2.9 - 1.1 * e; camera.position.set(p.x - g[0] * d, o.y + h, p.z - g[1] * d); camera.lookAt(p.x, o.y + 1.0, p.z); cam.pos.copy(camera.position); cam.look.set(p.x, o.y + 1, p.z); return true; }
    if ((S.sc === "load" || S.sc === "round") && N.T < -3.2) { const k = N.T < -90 ? 0 : Math.max(0, Math.min(1, (N.T + 6.5) / 3.3)), C = G.C; if (C.mode === "race" && !C.view) { const cut = C.goalS > 230, g0 = cut && k < 0.4, q = cut ? g0 ? k / 0.4 : (k - 0.4) / 0.6 : k, e = q * q * (3 - 2 * q), s = g0 ? C.goalS - 16 - 26 * e : cut ? 178 - 160 * e : C.goalS - 16 - (C.goalS - 34) * e, a = pathAt(C, s), b = pathAt(C, s + 17), r = rgt(lookWay(C, s + 17).a); cam.sm = k ? cam.sm : 0; _v.set(a.p[0] + r[0] * 9, a.p[1] + 9.5, a.p[2] + r[1] * 9); if (!k) cam.pos.copy(_v); cam.pos.lerp(_v, 1 - Math.exp(-dt * 6)); camera.position.copy(cam.pos); if (!k) cam.look.set(...b.p); _v.set(...b.p); cam.look.lerp(_v, 1 - Math.exp(-dt * 6)); camera.lookAt(cam.look); } else { const a = 0.5 + k * 0.9, V = C.view || { R: C.R * 2.35, y: 6, look: -6.5 }; camera.position.set(Math.sin(a) * V.R, V.y + (1 - k) * (V.up || 5), Math.cos(a) * V.R); camera.lookAt(0, V.look, 0); } return true; }
    return false;
  };

  // ---------- ラウンドの結果 ----------
  let H = 35; const val = (r, k) => k === "score" ? r.pt + "点" : k === "race" ? r.fin ? r.fin.toFixed(2) + "秒" : Math.max(0, Math.min(99, Math.round((r.s - G.C.startLine) / (G.C.goalS - G.C.startLine) * 100))) + "％" : r.out ? r.out.toFixed(1) + "秒" : "のこった";
  const row = (p, n, x) => `<div class="row${p.pid === net.cl.pid ? " me" : ""}" data-p="${p.pid}" style="--c:${css(COLS[p.col])}"><span class="n">${n}</span><img src="${avSrc(p.av)}" alt=""><span class="nm">${esc(p.name)}</span>${x}</div>`;
  // 人数が多いとき・画面が低いときは、1行を低くして全部を出す
  function fit(box, n) { const R = box.querySelector(".rows"), b = box.querySelector(".box"); if (!b.offsetHeight) return; R.style.height = 0; const rest = b.offsetHeight; H = Math.max(20, Math.min(35, Math.floor(($("app").offsetHeight - 30 - rest) / n))); box.style.setProperty("--h", H - 2 + "px"); }
  N.fit = () => { for (const k of ["board", "fin"]) if (!$(k).hidden && N.ids) { fit($(k), N.ids.length); put($(k), N.ids); } };
  function put(box, ids) { N.ids = ids; const R = box.querySelector(".rows"); R.style.height = ids.length * H + "px"; ids.forEach((i, k) => { const e = R.querySelector(`[data-p="${i}"]`); if (e) e.style.transform = `translateY(${k * H}px)`; }); }
  function result(S, old) { X.pad.close(); show("pause", false); G.paused = false;
    G.pl.end(); G.ctl = false; X.letGo(); show("who", false); show("tst", false); const st = STAGES[S.R.kind], w = S.rank[0]; N.at = performance.now(); N.step = 0; if (old && old.sc === "round") { big("終了！"); if (Sfx && !G.pl.over) Sfx.go(); } else N.at -= 1500;
    if (w) { if (w.pid === net.cl.pid) setWatch(null); else if (N.others.get(w.pid) && N.others.get(w.pid).on) { setWatch(w.pid); show("who", false); } }
    const L = S.rank.filter(r => net.cl.p(r.pid)); $("board").querySelector("h2").textContent = st.name; $("board").querySelector(".rows").innerHTML = L.map(r => { const p = net.cl.p(r.pid); return row(p, r.rk, `<span class="v">${val(r, st.kind)}</span><span class="k">${r.c ? "+" + r.c + CN : ""}</span><span class="a">+${r.add}</span><span class="t">${p.pts - r.add}</span>`); }).join(""); put($("board"), L.map(r => r.pid)); N.rank = L; items(); N.win = w ? w.pid : null; N.or = null; if (N.win === net.cl.pid && !G.me.dead) { G.me.cheer = true; N.face = G.C.mode === "race" ? pathAt(G.C, G.me.s).a + Math.PI : G.C.poles.length ? (q => Math.atan2(G.me.x - q.x, G.me.z - q.z))(G.C.poles.reduce((a, b) => Math.hypot(b.x - G.me.x, b.z - G.me.z) < Math.hypot(a.x - G.me.x, a.z - G.me.z) ? b : a)) : G.me.yaw; } else N.face = null;
  }
  function boardTick() {
    const t = performance.now() - N.at, B = $("board"), S = net.cl.S; if (N.step === 0 && t > 1500) { N.step = 1; big(""); show("hud", false); show("board", true); N.fit(); } else if (N.step === 1 && t > 3600) { N.step = 2; if (Sfx) Sfx.coin(); for (const r of N.rank) { const p = net.cl.p(r.pid), e = B.querySelector(`[data-p="${r.pid}"]`); if (p && e) { e.querySelector(".t").textContent = p.pts; e.querySelector(".a").style.opacity = 0.25; } } }
    else if (N.step === 2 && t > 4500) { N.step = 3; const L = total(S); B.querySelector("h2").textContent = S.r + 1 < S.order.length ? `合計（のこり${S.order.length - S.r - 1}ラウンド）` : "合計"; for (const [p, rk] of L) { const e = B.querySelector(`[data-p="${p.pid}"]`); if (e) e.querySelector(".n").textContent = rk; } put(B, L.map(([p]) => p.pid)); }
  }
  const total = S => { const L = S.P.filter(p => N.rank.some(r => r.pid === p.pid)).sort((a, b) => b.pts - a.pts || (a.last || 9) - (b.last || 9)); let rk = 0; return L.map((p, i) => { if (!i || L[i - 1].pts !== p.pts || (S.r + 1 >= S.order.length && L[i - 1].last !== p.last)) rk = i + 1; return [p, rk]; }); };

  // ---------- お店 ----------
  function shop() { only("shop"); big(""); N.inR = false; N.shopN = -1; }
  function drawShop(S) {
    const p = me() || { items: [], coins: 0, spec: true }, nx = STAGES[S.order[S.r + 1]], full = p.items.length >= HOLD, fr = p.items.length - (p.fresh || 0);
    $("shop").innerHTML = `<div><h2>お店</h2><div class="nx">つぎは <b>${nx.name}</b><br>${nx.how}</div><div class="pl">${CN}${p.coins}</div><div class="pl" id="shT"></div></div>
      <div id="goods">${Object.entries(ITEMS).map(([k, i]) => `<button class="good${p.spec || p.rd || full || p.coins < i.c ? " no" : ""}" data-b="${k}" data-nosfx>${ICON[k]}<div><b>${i.n}</b><span>${CN} ${i.c}</span></div><p>${i.d}</p></button>`).join("")}</div>
      <div>${[0, 1].map(i => p.items[i] ? `<button class="slot has${i >= fr && !p.rd ? " rt" : ""}" data-s="${i}">${ICON[p.items[i]]}</button>` : `<div class="slot">${p.spec ? "" : "あき"}</div>`).join("")}<div class="faces">${S.P.filter(q => !q.spec && q.on).map(q => `<span class="face${q.rd ? " rd" : ""}" style="--c:${css(COLS[q.col])}"><img src="${avSrc(q.av)}" alt=""></span>`).join("")}</div>${p.spec ? "" : `<button class="btn go" id="shOk" style="height:52px;font-size:21px;padding:0 28px${p.rd ? ";background:#7ee08a;color:#3b3029" : ""}">${p.rd ? "決定ずみ" : "これで決定"}</button>`}</div>`; N.shopN = -1; shopTick(S);
  }
  function shopTick(S) { const n = Math.max(0, Math.ceil((S.until - net.cl.host()) / 1000)); if (n === N.shopN) return; N.shopN = n; const e = $("shT"); if (e) { e.textContent = n + "秒"; e.classList.toggle("low", n <= 5); } if (n <= 5 && n > 0 && Sfx) Sfx.tick(n <= 3); }
  $("shop").addEventListener("click", e => { const p = me(), b = e.target.closest("button"); if (!b || !p) return; X.audio(); if (b.dataset.b) { const k = b.dataset.b; if (p.rd) return; if (p.items.length >= HOLD) { toast("持てるのは2個まで"); return; } if (p.coins < ITEMS[k].c) { toast("コインが足りない"); return; } SE.buy(); net.cl.send({ t: "buy", k }); } else if (b.dataset.s) { if (b.classList.contains("rt")) net.cl.send({ t: "back", i: +b.dataset.s }); } else if (b.id === "shOk") net.cl.send({ t: "ready", v: p.rd ? 0 : 1 }); });

  // ---------- 表彰 ----------
  function final(S) {
    only("fin"); big(""); N.inR = false; N.watch = null; N.rank = S.rank; G.ctl = false; N.at = performance.now(); N.pop = 0; X.enter({ kind: "podium", pid: net.cl.pid, watch: true }); G.pl.t = 0; const at = (i, y) => { const [x, h, f = 0] = PODIUM[Math.min(i, 7)]; return { x, y: h, z: -3 + f, vx: 0, vy: 0, vz: 0, yaw: x * -0.05, st: "run", ground: true, stT: 0, cheer: i < 3, s: 0, c: 0 }; };
    for (const o of N.others.values()) o.stand = null; let mineAt = null; S.rank.forEach((r, i) => { const s = at(i); s.rk = i; if (r.pid === net.cl.pid) mineAt = s; else { const o = N.others.get(r.pid); if (o) o.stand = s; } }); const p = G.me; if (mineAt) { Object.assign(p, mineAt, { dead: false }); G.pl.mark(); } N.mine = mineAt;
    $("fin").querySelector(".rows").innerHTML = S.rank.map(r => { const q = net.cl.p(r.pid); return q ? row(q, r.rk, `<span class="t">${r.pts}</span>`) : ""; }).join(""); $("fin").querySelector(".rowb").innerHTML = host ? `<button class="btn" data-a="list">ゲーム一覧</button><button class="btn yel" data-a="again">もう1回</button>` : `<div class="note" style="flex:1;text-align:center">ホストを待っているよ</div>`; put($("fin"), S.rank.map(r => r.pid)); N.fit(); const mr = S.rank.find(r => r.pid === net.cl.pid); if (Sfx) (mr && mr.rk === 1 ? Sfx.win() : Sfx.go());
    if (host) try { const w = S.rank.filter(r => r.rk === 1).map(r => name(r.pid)), l = S.rank.filter(r => r.rk > 1).map(r => name(r.pid)); if (l.length) { const a = JSON.parse(sessionStorage.getItem("ykg-results") || "[]"); a.push({ game: "race", w, l }); sessionStorage.setItem("ykg-results", JSON.stringify(a)); } } catch (e) {}
  }
  $("fin").querySelector(".rowb").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.a === "again") net.M.again(); else toGames(); });
  function hop(s, t) { const h = PODIUM[Math.min(s.rk, 7)][1]; if (s.rk > 2) return; const k = (t * (1.25 - s.rk * 0.12) + s.rk * 0.3) % 1, j = k < 0.62 ? Math.sin(k / 0.62 * Math.PI) * (0.8 - s.rk * 0.2) : 0; s.y = h + j; s.ground = j <= 0.01; s.cheer = false; }
  function podiumStep(dt) { const t = (performance.now() - N.at) / 1000; for (const o of N.others.values()) if (o.stand) hop(o.stand, t); if (N.mine) { hop(N.mine, t); G.me.y = N.mine.y; G.me.ground = N.mine.ground; G.me.cheer = false; G.pl.mark(); G.pl.acc = 0; } if (t > N.pop && t < 14) { N.pop = t + 1.1; bits.confetti((Math.random() - 0.3) * 5, 3.6, -2.4, 46); } }
  if (net.cl.S) onS(net.cl.S, null); return true;
}

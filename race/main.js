// 障害物レース（仮）: 1人の練習（ハンマー坂）。画面・操作・カメラ・流れ
import * as THREE from "three";
import * as Sim from "./sim.js";
import { Actor } from "./actor.js";
import { Stage, Bits, sky, SEE } from "./scene.js";
const $ = id => document.getElementById(id), QS = new URLSearchParams(location.search), Sfx = window.YkgSfx, { DT, P } = Sim;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2, wrap = a => a - Math.round(a / TAU) * TAU;
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
const coarse = matchMedia("(pointer: coarse)").matches; let touchUI = coarse || QS.has("touch");   // touchUI = 最後に使ったのがタッチか（ボタンの表示と、そうさの説明を切りかえる）

// ---------- 自分のキャラ（ゲーム一覧と同じ ykg-av） ----------
const AV_NORMAL = [15, 16, 17, 18, 19, 20, 21, 22, 23, 24], validAv = v => { v = Math.floor(+v); return v >= 0 && v < 25 ? v : -1; };
const avList = () => { const l = store.get("ykg-av-secret") === "1" ? [...AV_NORMAL, ...Array(15).keys()] : [...AV_NORMAL]; const m = myAv(); if (!l.includes(m)) l.push(m); return l; };
function myAv() { if (QS.has("av") && validAv(QS.get("av")) >= 0) return validAv(QS.get("av")); let v = store.get("ykg-av") == null ? -1 : validAv(store.get("ykg-av")); if (v < 0) { v = AV_NORMAL[Math.floor(Math.random() * 10)]; store.set("ykg-av", String(v)); } return v; }
const avSrc = i => `../avatars/a${String(i).padStart(2, "0")}.png`;

// ---------- 3D の土台 ----------
const canvas = $("c"), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: QS.has("dbg") });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xd8edf6, 55, 190); const dome = sky(scene), camera = new THREE.PerspectiveCamera(56, 2, 0.3, 420);
scene.add(new THREE.HemisphereLight(0xffffff, 0xcdbfd8, 2.0)); const sun = new THREE.DirectionalLight(0xfff1dc, 2.0); scene.add(sun, sun.target); sun.castShadow = true; { const s = coarse ? 1024 : 2048; sun.shadow.mapSize.set(s, s); sun.shadow.normalBias = 0.05; Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 17, bottom: -13, near: 1, far: 60 }); }
const bits = new Bits(scene);
// 画面の細かさは、重いときだけ自動で下げる
const Q = { max: Math.min(devicePixelRatio || 1, 2), pr: 0, sum: 0, n: 0, hold: 0 }; Q.pr = QS.get("pr") ? +QS.get("pr") : Q.max;
function autoQuality(dt) { if (QS.has("pr") || document.hidden) return; if (Q.hold > 0) { Q.hold -= dt; return; } Q.sum += dt; if (++Q.n < 45) return; const ms = Q.sum / Q.n * 1000; Q.sum = Q.n = 0; if (ms > 21 && Q.pr > 1) { Q.pr = Math.max(1, Q.pr - 0.25); renderer.setPixelRatio(Q.pr); renderer.setSize(W, H, false); Q.hold = 0.6; } }

// ---------- 画面の向き（バイクバトルと同じ: 縦のときは #app を 90° 回す） ----------
let W = 1, H = 1, rotDir = +(store.get("race-rotdir") || 1) === -1 ? -1 : 1, rotOn = false;
const standalone = matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || navigator.standalone;
const canLock = !!(screen.orientation && screen.orientation.lock) && (!!document.documentElement.requestFullscreen || standalone);
const vvZoomed = () => { const v = window.visualViewport; return !!v && Math.abs(v.scale - 1) > 0.01; };
const scrW = () => vvZoomed() ? Math.round(visualViewport.width * visualViewport.scale) : innerWidth, scrH = () => vvZoomed() ? Math.round(visualViewport.height * visualViewport.scale) : innerHeight;
function applyRot() { const app = $("app"), sw = scrW(), sh = scrH(); rotOn = sh > sw; W = rotOn ? sh : sw; H = rotOn ? sw : sh; app.style.width = W + "px"; app.style.height = H + "px"; app.style.transform = !rotOn ? "" : rotDir === 1 ? "rotate(90deg) translateY(-100%)" : "rotate(-90deg) translateX(-100%)"; }
const toLocal = e => !rotOn ? { x: e.clientX, y: e.clientY } : rotDir === 1 ? { x: e.clientY, y: H - e.clientX } : { x: W - e.clientY, y: e.clientX };
function resize() { applyRot(); renderer.setPixelRatio(Q.pr); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); $("rot").hidden = !(rotOn || (canLock && coarse)); restStick(); }
$("rot").innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M3 9a9 9 0 0 1 4-5M21 15a9 9 0 0 1-4 5"/><path d="M3 4v5h5M21 20v-5h-5"/></svg>';
function lockTo(o) { const lock = () => { try { const r = screen.orientation.lock(o); if (r && r.catch) r.catch(() => {}); } catch (e) {} }; if (document.fullscreenElement || standalone || !document.documentElement.requestFullscreen) return lock(); try { const r = document.documentElement.requestFullscreen({ navigationUI: "hide" }); if (r && r.then) r.then(lock, () => {}); else lock(); } catch (e) {} }
$("rot").onclick = () => { $("rot").blur(); if (rotOn) { rotDir = -rotDir; store.set("race-rotdir", String(rotDir)); letGo(); resize(); } else if (canLock) lockTo((screen.orientation.type || "").includes("secondary") ? "landscape-primary" : "landscape-secondary"); };
let lastSW = scrW(), lastSH = scrH();
function afterTurn() { try { if (!vvZoomed()) { if (scrollX || scrollY) scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; } } catch (e) {} const sw = scrW(), sh = scrH(); if (lastSW !== sw || lastSH !== sh || rotOn !== (sh > sw)) { lastSW = sw; lastSH = sh; letGo(); resize(); } }
for (const n of ["orientationchange", "resize"]) addEventListener(n, () => { afterTurn(); setTimeout(afterTurn, 150); setTimeout(afterTurn, 600); });
if (window.visualViewport) visualViewport.addEventListener("resize", () => setTimeout(afterTurn, 50)); setInterval(afterTurn, 700);
{ // iPhone の拡大を止める（バイクバトルと同じ）
  const stop = e => { if (e.cancelable && !(window.visualViewport && visualViewport.scale > 1.01)) e.preventDefault(); }; for (const n of ["gesturestart", "gesturechange"]) document.addEventListener(n, stop, { passive: false });
  document.addEventListener("touchmove", e => { if (e.touches.length > 1 && e.scale !== 1) stop(e); }, { passive: false }); let le = 0;
  document.addEventListener("touchend", e => { const n = performance.now(), t = e.target; if (n - le < 350 && t && t.closest && t.closest("#touch, .act, #c")) stop(e); le = n; }, { passive: false });
  document.addEventListener("contextmenu", e => e.preventDefault());
}

// ---------- 操作: 左半分 = スティック、右の空いている所 = カメラ、右下 = ジャンプとダイブ ----------
const IN = { sid: null, ox: 0, oy: 0, x: 0, y: 0, cid: null, cx: 0, cy: 0, jump: 0, dive: 0, keys: new Set() }, SR = 46;
const at = (el, x, y) => { el.style.left = x + "px"; el.style.top = y + "px"; };
function restStick() { if (IN.sid !== null) return; const x = Math.max(96, W * 0.13), y = H - 92; at($("stk"), x, y); at($("knob"), x, y); $("stk").className = $("knob").className = "idle"; for (const k of ["stk", "knob", "jumpB", "diveB"]) $(k).hidden = !touchUI; }
function useTouch(v) { if (touchUI !== v) { touchUI = v; restStick(); } }
addEventListener("pointerdown", e => useTouch(e.pointerType !== "mouse"), true);
function letGo() { IN.sid = IN.cid = null; IN.x = IN.y = 0; IN.keys.clear(); for (const b of ["jumpB", "diveB"]) $(b).classList.remove("on"); restStick(); }
const T = $("touch"), playing = () => (G.phase === "run") && !G.paused;
T.addEventListener("pointerdown", e => { audio(); if (!playing()) return; const p = toLocal(e); if (e.pointerType !== "mouse" && p.x < W * 0.5) { if (IN.sid !== null) return; IN.sid = e.pointerId; IN.ox = p.x; IN.oy = p.y; IN.x = IN.y = 0; at($("stk"), p.x, p.y); at($("knob"), p.x, p.y); $("stk").className = $("knob").className = ""; } else { if (IN.cid !== null) return; IN.cid = e.pointerId; IN.cx = p.x; IN.cy = p.y; } try { T.setPointerCapture(e.pointerId); } catch (er) {} });
T.addEventListener("pointermove", e => { const p = toLocal(e);
  if (e.pointerId === IN.sid) { let dx = p.x - IN.ox, dy = p.y - IN.oy; const l = Math.hypot(dx, dy), m = SR * 1.35; if (l > m) { IN.ox = p.x - dx / l * m; IN.oy = p.y - dy / l * m; dx *= m / l; dy *= m / l; at($("stk"), IN.ox, IN.oy); } at($("knob"), IN.ox + dx, IN.oy + dy); const k = clamp((Math.hypot(dx, dy) / SR - 0.14) / 0.62, 0, 1), d = Math.hypot(dx, dy) || 1; IN.x = dx / d * k; IN.y = -dy / d * k; }
  else if (e.pointerId === IN.cid) { cam.off = clamp(cam.off - (p.x - IN.cx) * 0.0062, -2.6, 2.6); cam.pit = clamp(cam.pit + (p.y - IN.cy) * 0.004, -0.35, 0.5); cam.idle = 0; IN.cx = p.x; IN.cy = p.y; } });
for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) T.addEventListener(n, e => { if (e.pointerId === IN.sid) { IN.sid = null; IN.x = IN.y = 0; restStick(); } if (e.pointerId === IN.cid) IN.cid = null; });
for (const [id, k] of [["jumpB", "jump"], ["diveB", "dive"]]) { const b = $(id); b.addEventListener("pointerdown", e => { e.preventDefault(); audio(); IN[k] = 1; b.classList.add("on"); try { b.setPointerCapture(e.pointerId); } catch (er) {} }); for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(n, () => b.classList.remove("on")); }
const JK = ["Space"], DK = ["ShiftLeft", "ShiftRight", "KeyK", "KeyJ", "KeyE"];
addEventListener("keydown", e => { if (!e.repeat && !QS.has("touch")) useTouch(false); if (e.repeat) { if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault(); return; } audio(); if (e.code === "Escape") { if (G.phase === "run") setPause(!G.paused); return; } if (!playing()) return; IN.keys.add(e.code); if (JK.includes(e.code)) { IN.jump = 1; e.preventDefault(); } if (DK.includes(e.code)) IN.dive = 1; if (e.code.startsWith("Arrow")) e.preventDefault(); });
addEventListener("keyup", e => IN.keys.delete(e.code)); addEventListener("blur", letGo);
function readInput() { const K = IN.keys; let x = IN.x, y = IN.y; if (IN.sid === null) { x = (K.has("KeyD") || K.has("ArrowRight") ? 1 : 0) - (K.has("KeyA") || K.has("ArrowLeft") ? 1 : 0); y = (K.has("KeyW") || K.has("ArrowUp") ? 1 : 0) - (K.has("KeyS") || K.has("ArrowDown") ? 1 : 0); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } } const f = Sim.fwd(cam.yaw), r = Sim.rgt(cam.yaw); return { x: f[0] * y + r[0] * x, z: f[1] * y + r[1] * x }; }

// ---------- 音（ピコッ・ジャンプなど。音のオン・オフは全ゲーム共通） ----------
let AC = null, out = null, nb = null;
function audio() { if (Sfx) Sfx.init(); if (!AC) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { AC = new A(); } catch (e) { return; } out = AC.createGain(); out.gain.value = 0.55; out.connect(AC.destination); nb = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (AC.state === "suspended" && !document.hidden) AC.resume().catch(() => {}); }
const can = () => AC && AC.state === "running" && !(Sfx && Sfx.muted);
function tone(f0, f1, d, type, v, w = 0) { if (!can()) return; const t = AC.currentTime + w, o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.03); }
function hiss(d, v, f0, f1) { if (!can()) return; const t = AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = nb; f.type = "bandpass"; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.02); }
const SE = { pico() { tone(1500, 2300, 0.07, "square", 0.1); tone(2100, 1150, 0.13, "square", 0.1, 0.075); hiss(0.1, 0.25, 900, 300); }, bonk() { tone(330, 130, 0.16, "triangle", 0.3); hiss(0.08, 0.2, 700, 300); }, jump() { tone(340, 760, 0.13, "triangle", 0.13); }, dive() { hiss(0.22, 0.2, 700, 2400); }, land() { tone(170, 90, 0.07, "sine", 0.16); }, fall() { tone(900, 160, 0.6, "triangle", 0.12); }, cp() { tone(784, 784, 0.1, "triangle", 0.13); tone(1175, 1175, 0.16, "triangle", 0.13, 0.09); }, back() { tone(420, 840, 0.16, "sine", 0.12); } };
document.addEventListener("visibilitychange", () => { if (document.hidden) { if (AC) AC.suspend().catch(() => {}); if (G.phase === "run" && !G.paused) setPause(true); } else if (AC) AC.resume().catch(() => {}); });

// ---------- 流れ ----------
const G = { phase: "load", paused: false, t: -3.2, acc: 0, C: null, stage: null, me: null, prev: null, actor: null, endT: 0, count: 9, now: 0, extra: [], hits: 0 };
const cam = { yaw: 0, off: 0, pit: 0, idle: 9, y: 0, pos: new THREE.Vector3(), look: new THREE.Vector3(), shake: 0, cut: true, orbit: 0 };
function newCourse(seed) { G.C = Sim.hammerHill(seed); if (G.stage) G.stage.reuse(G.C); else { G.stage = new Stage(G.C, scene); drawProg(); } }
function resetMe() { const p = Sim.newPlayer(G.C, 0); p.gate = { q: G.C.start.q, v: G.C.startLine }; G.me = p; G.prev = { x: p.x, y: p.y, z: p.z, yaw: p.yaw }; G.t = -3.2; G.acc = 0; G.count = 9; G.endT = 0; G.stage.setCp(0); cam.yaw = p.yaw; cam.off = cam.pit = 0; cam.cut = true; G.extra.forEach(e => e.reset && e.reset()); }
async function setAvatar(i) { const a = await Actor.make(i, scene); if (G.actor) G.actor.dispose(); G.actor = a; $("avB").querySelector("img").src = $("progI").src = avSrc(i); }
const show = (id, on) => $(id).hidden = !on;
function goHome() { G.phase = "home"; G.paused = false; for (const k of ["hud", "pause", "res"]) show(k, false); show("home", true); newCourse(QS.get("seed") ? +QS.get("seed") : 7); resetMe(); G.t = 0; G.stage.noGate = true; big(""); const b = store.get("race-best-hammer"); $("bestT").textContent = b ? `自己ベスト ${(+b).toFixed(2)}秒` : ""; }
function startRun() { audio(); newCourse(QS.get("seed") ? +QS.get("seed") : 1 + Math.floor(Math.random() * 1e6)); for (const k of ["home", "pause", "res"]) show(k, false); show("hud", true); letGo(); IN.jump = IN.dive = 0; G.paused = false; G.phase = "run"; resetMe(); Q.hold = 1.5; Q.sum = Q.n = 0; STAT.reset(); big(""); $("coinT").textContent = "0"; $("prog").style.opacity = 0; }
function setPause(v) { if (G.phase !== "run") return; G.paused = v; show("pause", v); letGo(); }
function finish(ok) { const p = G.me; G.phase = "end"; G.score = { fin: p.fin, coins: p.coins, hits: p.hits, falls: p.falls }; G.endT = 0; G.ok = ok; letGo(); if (ok) { big("ゴール！", "top"); if (Sfx) Sfx.win(); bits.confetti(p.x, p.y + 1, p.z); p.cheer = true; } else { big("時間切れ"); if (Sfx) Sfx.lose(); } }
function showResult() { const p = Object.assign({ maxS: G.me.maxS }, G.score), ok = G.ok; show("hud", false); show("res", true); $("resH").textContent = ok ? "ゴール！" : "時間切れ"; $("resT").innerHTML = ok ? `${p.fin.toFixed(2)}<small>秒</small>` : `${Math.max(0, Math.round((p.maxS - G.C.startLine) / (G.C.goalS - G.C.startLine) * 100))}<small>％まで進んだ</small>`; const b = +store.get("race-best-hammer") || 0; let s = "", n = false; if (ok && (!b || p.fin < b)) { store.set("race-best-hammer", p.fin.toFixed(3)); s = b ? `新記録！（前は ${b.toFixed(2)}秒）` : "はじめての記録！"; n = true; } else if (b) s = `自己ベスト ${b.toFixed(2)}秒`; $("resB").textContent = s; $("resB").className = "rb" + (n ? " new" : ""); $("resC").textContent = `${p.coins}/${G.C.coinTotal}`; $("resK").textContent = `${p.hits}回`; $("resF").textContent = `${p.falls}回`; }
function big(s, sm) { const b = $("big"); b.className = sm || ""; b.innerHTML = s ? `<span>${s}</span>` : ""; }
$("goB").onclick = startRun; $("resAgain").onclick = startRun; $("againB").onclick = startRun; $("resHome").onclick = $("quitB").onclick = goHome; $("pauseB").onclick = () => setPause(true); $("resumeB").onclick = () => setPause(false); $("backB").onclick = () => location.href = "../";
if (Sfx) $("sndSlot").append(Sfx.toggleButton("btn"));
$("howB").onclick = () => { $("howT").innerHTML = (touchUI ? [["左半分", "指を置いてなぞると、その方向へ走る"], ["ジャンプ", "低い棒（オレンジ）をとびこえる"], ["ダイブ", "高い棒（むらさき）の下をくぐる。ジャンプ中に押すと、もう少し遠くへ届く"], ["右の空いた所", "なぞるとカメラが回る（さわらなくても前を向く）"]] : [["WASD / 矢印", "走る"], ["スペース", "ジャンプ。低い棒（オレンジ）をとびこえる"], ["Shift / K", "ダイブ。高い棒（むらさき）の下をくぐる。ジャンプ中に押すと、もう少し遠くへ届く"], ["マウスでドラッグ", "カメラを回す"], ["Esc", "ひとやすみ"]]).map(([a, b]) => `<b>${a}</b><span>${b}</span>`).join(""); show("how", true); }; $("howOk").onclick = () => show("how", false);
let pick = 0; $("avB").onclick = () => { pick = myAv(); $("avGrid").innerHTML = avList().map(i => `<button data-av="${i}" class="${i === pick ? "on" : ""}"><img src="${avSrc(i)}" alt=""></button>`).join(""); show("avs", true); };
$("avGrid").onclick = e => { const b = e.target.closest("button"); if (!b) return; pick = +b.dataset.av; for (const x of $("avGrid").children) x.classList.toggle("on", x === b); };
$("avOk").onclick = async () => { show("avs", false); store.set("ykg-av", String(pick)); QS.delete("av"); await setAvatar(pick); };

// ---------- 道のりの表示（坂の断面） ----------
let progPt = s => [0, 0];
function drawProg() { const C = G.C, y1 = C.path[C.path.length - 1][1], X = s => 8 + clamp(s / C.total, 0, 1) * 284, Y = y => 44 - y / y1 * 28; let d = ""; for (let i = 0; i <= 60; i++) { const s = C.total * i / 60; d += `${i ? "L" : "M"}${X(s).toFixed(1)} ${Y(Sim.pathAt(C, s).p[1]).toFixed(1)}`; } $("progB").setAttribute("d", d); $("progF").setAttribute("d", d); progPt = s => [X(s) / 300, Y(Sim.pathAt(C, s).p[1]) / 50]; }

// ---------- 進める ----------
const mv = [];
function tick(inp) {
  const p = G.me; G.prev.x = p.x; G.prev.y = p.y; G.prev.z = p.z; G.prev.yaw = p.yaw;
  if (G.t >= 0) p.gate = null;
  Sim.movers(G.C, G.t, mv); Sim.step(G.C, p, inp, G.t, DT, mv); for (const e of G.extra) e.step(G.t, DT, mv);
  G.t += DT; for (const e of p.ev) onEvent(e, p); p.ev.length = 0;
}
function onEvent(e, p) {
  if (e.e === "jump") { SE.jump(); G.actor.sq = -0.12; bits.puff(p.x, p.y, p.z, 5); } else if (e.e === "dive") { SE.dive(); bits.puff(p.x, p.y, p.z, 4); }
  else if (e.e === "land") { G.actor.sq = clamp(e.v * 0.028, 0.1, 0.3); if (e.v > 5) SE.land(); bits.puff(p.x, p.y, p.z, 7, 1.2); }
  else if (e.e === "hit") { bits.stars(p.x, p.y + 0.8, p.z); if (e.k === "hammer") { SE.pico(); G.stage.squeak(e.i); } else SE.bonk(); cam.shake = 0.3; if (Sfx) Sfx.vibrate(40); }
  else if (e.e === "coin") { if (Sfx) Sfx.coin(); $("coinT").textContent = p.coins; const c = $("coins"); c.classList.remove("bump"); void c.offsetWidth; c.classList.add("bump"); }
  else if (e.e === "cp") { SE.cp(); G.stage.setCp(e.i, true); } else if (e.e === "fall") SE.fall(); else if (e.e === "back") { SE.back(); cam.cut = true; cam.off = cam.pit = 0; cam.yaw = p.yaw; G.prev.x = p.x; G.prev.y = p.y; G.prev.z = p.z; G.actor.fallY = 0; bits.puff(p.x, p.y, p.z, 10); $("fade").style.opacity = 0.9; }
  else if (e.e === "goal" && G.phase === "run") finish(true);
}
function advance(dt) {
  if (G.paused || G.phase === "load") return;
  if (G.phase === "home") { G.t += dt; return; }
  const inp = G.phase === "run" ? readInput() : { x: 0, z: 0 }; G.acc = Math.min(G.acc + dt, 0.12);
  while (G.acc >= DT) { tick({ x: inp.x, z: inp.z, jump: IN.jump, dive: IN.dive }); IN.jump = IN.dive = 0; G.acc -= DT; }
  if (G.phase === "run") {
    const c = Math.ceil(-G.t); if (c !== G.count) { G.count = c; if (c >= 1 && c <= 3) { big(c); if (Sfx) Sfx.count(c); } else if (c === 0 || c === -0) { big("GO!"); if (Sfx) Sfx.go(); G.goT = 0.8; $("prog").style.opacity = 1; } const left = P.LIMIT - G.t; if (left <= 10 && left > 0 && Sfx) Sfx.tick(left <= 5); }
    if (G.goT > 0) { G.goT -= dt; if (G.goT <= 0) big(""); }
    const left = Math.max(0, P.LIMIT - Math.max(0, G.t)), s = String(Math.ceil(left)); if ($("clockT").textContent !== s) { $("clockT").textContent = s; $("clock").classList.toggle("low", left <= 10); }
    if (G.t >= P.LIMIT) finish(false);
  } else if (G.phase === "end") { G.endT += dt; if (G.endT > 1.7 && $("res").hidden) { big(""); showResult(); } }
}

// ---------- カメラ ----------
const _t = new THREE.Vector3(), _l = new THREE.Vector3();
function moveCam(dt, x, y, z) {
  const p = G.me, k = r => 1 - Math.exp(-dt * r);
  if (G.phase === "home") { const a = G.C.start.q.a, f = Sim.fwd(a), r = Sim.rgt(a), s = Math.sin(G.now * 0.35) * 0.35; camera.position.set(x - f[0] * 4 + r[0] * (1.0 + s), y + 1.05, z - f[1] * 4 + r[1] * (1.0 + s)); camera.lookAt(x + f[0] * 6 + r[0] * 0.55, y + 2.45, z + f[1] * 6 + r[1] * 0.55); return; }
  if (G.phase === "end" && G.ok) { cam.orbit = Math.min(1, cam.orbit + dt * 0.7); const e = cam.orbit * cam.orbit * (3 - 2 * cam.orbit), a = cam.yaw + Math.PI * 0.86 * e, d = 5.2 - 1.2 * e, f = Sim.fwd(a), r = Sim.rgt(a); _t.set(x - f[0] * d, y + 2.9 - 1.3 * e, z - f[1] * d); _l.set(x + r[0] * 1.25 * e, y + 1.1 - 0.1 * e, z + r[1] * 1.25 * e); cam.pos.lerp(_t, k(9)); cam.look.lerp(_l, k(9)); camera.position.copy(cam.pos); camera.lookAt(cam.look); return; }
  cam.orbit = 0; cam.idle += dt; const sp = Math.hypot(p.vx, p.vz), g = Sim.pathAt(G.C, p.s + 4.5); if (IN.cid === null && cam.idle > 0.9 && sp > 2) { cam.off *= 1 - k(1.8); cam.pit *= 1 - k(1.8); }
  if (cam.base === undefined || cam.cut) cam.base = p.st === "out" ? cam.base : Sim.pathAt(G.C, p.s + 1).a; cam.base += wrap(g.a - cam.base) * k(2.6); cam.yaw = cam.base + cam.off;
  const f = Sim.fwd(cam.yaw), up = clamp(g.k, -0.3, 0.3) * Math.cos(cam.off), out = p.st === "out"; cam.y = cam.cut ? y : cam.y + (y - cam.y) * k(p.ground ? 12 : 5); if (out) cam.y = Math.max(cam.y, cam.fy ?? y); else cam.fy = y;
  const dist = 5.5, h = 2.9 + cam.pit * 5.5 - up * 1.6; _t.set(x - f[0] * dist, cam.y + Math.max(0.5, h), z - f[1] * dist); _l.set(x + f[0] * 3, cam.y + 1.05 + up * 5.2 - cam.pit * 1.5, z + f[1] * 3);
  if (out) { _t.copy(cam.pos); _l.set(x, y + 0.5, z); }
  if (cam.cut) { cam.pos.copy(_t); cam.look.copy(_l); cam.cut = false; } else { cam.pos.lerp(_t, k(16)); cam.look.lerp(_l, k(out ? 5 : 18)); }
  camera.position.copy(cam.pos); cam.shake = Math.max(0, cam.shake - dt); if (cam.shake > 0) { const s = cam.shake * 0.5; camera.position.x += Math.sin(G.now * 71) * s * 0.4; camera.position.y += Math.sin(G.now * 93) * s * 0.4; } camera.lookAt(cam.look);
}

// ---------- 描く ----------
function render(dt) {
  if (!G.me || !G.actor) return; const p = G.me, a = G.phase === "home" ? 1 : G.acc / DT, x = G.prev.x + (p.x - G.prev.x) * a, z = G.prev.z + (p.z - G.prev.z) * a; let y = G.prev.y + (p.y - G.prev.y) * a; if (G.paused) dt = 0; G.now += dt;
  if (p.st === "out") { const t = p.stT; y = p.y + p.vy * t - 11 * t * t; }
  const yaw = G.phase === "home" ? p.yaw + Math.PI - 0.42 : G.prev.yaw + wrap(p.yaw - G.prev.yaw) * a; if (G.phase === "end" && G.ok) { p.yaw += wrap(cam.yaw + Math.PI * 0.86 + Math.PI - 0.3 - p.yaw) * (1 - Math.exp(-dt * 5)); if (p.ground && G.endT > 0.35 && Math.floor(G.endT / 0.55) !== G.hop) { G.hop = Math.floor(G.endT / 0.55); p.vy = 5; p.ground = false; } }
  G.actor.update(G.C, p, x, y, z, yaw, dt); for (const e of G.extra) e.draw(a, dt);
  if (G.phase === "run" && p.ground && p.st === "run" && Math.hypot(p.vx, p.vz) > 5) { G.dust = (G.dust || 0) + dt; if (G.dust > 0.17) { G.dust = 0; bits.puff(x, y, z, 2, 0.35); } } if (p.st === "slide") bits.puff(x, y, z, 1, 0.8);
  moveCam(dt, x, y, z); G.stage.update(G.phase === "home" ? G.t : G.t - DT * (1 - a), G.now, dt, p.got); bits.update(dt); dome.position.copy(camera.position);
  sun.position.set(x + 5, y + 22, z - 7); sun.target.position.set(x, y, z + 2);
  if (G.phase === "run" || G.phase === "end") { const [px, py] = progPt(p.s), i = $("progI").style; i.left = (px * 100).toFixed(1) + "%"; i.top = (py * 100).toFixed(1) + "%"; }
  const fd = $("fade").style; if (+fd.opacity > 0) fd.opacity = Math.max(0, fd.opacity - dt * 3.2);
  camera.updateMatrixWorld(); _t.set(x, y + 0.7, z).applyMatrix4(camera.matrixWorldInverse); const zz = -_t.z; _t.applyMatrix4(camera.projectionMatrix); SEE.value.set(_t.x * camera.aspect, _t.y, G.phase === "run" ? zz - 0.7 : -1, camera.aspect);
  renderer.render(scene, camera);
}
// 動きの軽さ（?fps=1 のときだけ表示。測定用）
const STAT = { a: [], last: 0, reset() { this.a = []; }, add(dt) { if (!QS.has("fps")) return; this.a.push(dt); this.last += dt; if (this.last < 0.5) return; this.last = 0; const s = [...this.a].sort((x, y) => y - x), avg = s.reduce((x, y) => x + y, 0) / s.length, lo = s[Math.floor(s.length * 0.01)] || avg, r = renderer.info.render, now = this.a.slice(-30), n = now.reduce((x, y) => x + y, 0) / now.length; $("fps").hidden = false; $("fps").textContent = `今 ${(1 / n).toFixed(0)}  平均 ${(1 / avg).toFixed(0)}  重いとき ${(1 / lo).toFixed(0)} fps\n細かさ ${Q.pr.toFixed(2)}/${Q.max.toFixed(2)}  三角形 ${(r.triangles / 1000).toFixed(0)}千  描画 ${r.calls}回  人数 ${1 + G.extra.length}`; } };
let last = 0; function frame(now) { requestAnimationFrame(frame); const raw = (now - last) / 1000, dt = Math.min(0.1, raw); last = now; if (window.__hold) { render(0); return; } advance(dt); render(dt); if (G.phase === "run" && !G.paused && raw < 0.5) { autoQuality(raw); STAT.add(raw); } }

(async () => {
  resize(); try { await Promise.race([document.fonts.load('92px "Dela Gothic One"', "STARTGOAL"), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
  await setAvatar(myAv()); goHome(); show("load", false); if (QS.has("dbg") || QS.has("crowd")) { const D = await import("./dev.js"); await D.setup({ G, IN, cam, Sim, scene, Actor, QS, advance, render, tick, startRun, goHome, renderer, THREE, big }); }
  requestAnimationFrame(t => { last = t; frame(t); }); document.title = "障害物レース（仮）";
})().catch(e => { $("load").hidden = false; $("load").textContent = "読みこめませんでした。通信を確認して、もう一度開いてください"; console.error(e); });

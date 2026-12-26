// 障害物レース（仮）: 画面・操作・カメラ・1人の練習の流れ（みんなで遊ぶときの流れは online.js）
import * as THREE from "three";
import * as Sim from "./sim.js";
import { lookWay } from "./way.js";
import { Actor } from "./actor.js";
import { Stage, Bits, sky, paintSky, SEE } from "./scene.js";
import { FloorStage, Props, podium } from "./scene2.js";
import { LOOK as LOOK1, sign } from "./scene3.js"; import { LOOK2 } from "./scene4.js"; import { LOOK3 } from "./scene5.js"; import { LOOK4 } from "./scene6.js"; import { ShopStage } from "./shopview.js"; import { EMO } from "./icons.js"; const LOOK = { ...LOOK1, ...LOOK2, ...LOOK3, ...LOOK4, shop: ShopStage };
import { STAGES } from "./match.js";
import { Play } from "./play.js";
import { makePad } from "./pad.js";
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
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xd8edf6, 55, 190); const domes = { storm: sky(scene, 0x5a6f9e, 0xa9bcd6, 0xd3dce8), day: sky(scene), dusk: sky(scene, 0x7d8ff0, 0xffd3dd, 0xffeacb), own: sky(scene) }, camera = new THREE.PerspectiveCamera(56, 2, 0.3, 420);
const hemi = new THREE.HemisphereLight(0xffffff, 0xcdbfd8, 2.0); scene.add(hemi); const sun = new THREE.DirectionalLight(0xfff1dc, 2.0); scene.add(sun, sun.target); sun.castShadow = true; { const s = coarse ? 1024 : 2048; sun.shadow.mapSize.set(s, s); sun.shadow.normalBias = 0.05; Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 17, bottom: -13, near: 1, far: 60 }); }
const bits = new Bits(scene), props = new Props(scene);
// 画面の細かさは、重いときだけ自動で下げる
const Q = { max: Math.min(devicePixelRatio || 1, 2), pr: 0, sum: 0, n: 0, hold: 0, low: 0, k: 0 }; Q.pr = QS.get("pr") ? +QS.get("pr") : Q.max;
function autoQuality(dt) { if (QS.has("pr") || document.hidden) return; if (Q.hold > 0) { Q.hold -= dt; return; } Q.sum += dt; if (++Q.n < 45) return; const ms = Q.sum / Q.n * 1000; Q.sum = Q.n = 0; if (ms > 21 && Q.pr > 1) { Q.pr = Math.max(1, Q.pr - 0.25); renderer.setPixelRatio(Q.pr); renderer.setSize(W, H, false); Q.hold = 0.6; } else if (ms > 22 && Q.pr <= 1 && Q.low < 2) { Q.low++; renderer.shadowMap.autoUpdate = false; Actor.lite = Q.low > 1; Q.hold = 1.2; } }   // それでも重いとき: 影の書きかえを2コマに1回 → ほかの人のふち取りをやめる

// ---------- 画面の向き（バイクバトルと同じ: 縦のときは #app を 90° 回す） ----------
let W = 1, H = 1, rotDir = +(store.get("race-rotdir") || 1) === -1 ? -1 : 1, rotOn = false;
const standalone = matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || navigator.standalone;
const canLock = !!(screen.orientation && screen.orientation.lock) && (!!document.documentElement.requestFullscreen || standalone);
const vvZoomed = () => { const v = window.visualViewport; return !!v && Math.abs(v.scale - 1) > 0.01; };
const scrW = () => vvZoomed() ? Math.round(visualViewport.width * visualViewport.scale) : innerWidth, scrH = () => vvZoomed() ? Math.round(visualViewport.height * visualViewport.scale) : innerHeight;
function applyRot() { const app = $("app"), sw = scrW(), sh = scrH(); rotOn = sh > sw; W = rotOn ? sh : sw; H = rotOn ? sw : sh; app.style.width = W + "px"; app.style.height = H + "px"; app.style.transform = !rotOn ? "" : rotDir === 1 ? "rotate(90deg) translateY(-100%)" : "rotate(-90deg) translateX(-100%)"; }
const toLocal = e => !rotOn ? { x: e.clientX, y: e.clientY } : rotDir === 1 ? { x: e.clientY, y: H - e.clientX } : { x: W - e.clientY, y: e.clientX };
function resize() { applyRot(); pad.apply(); if (G.net && G.net.fit) G.net.fit(); renderer.setPixelRatio(Q.pr); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); $("rot").hidden = $("rot2").hidden = !(rotOn || (canLock && coarse)); restStick(); }
$("rot").innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M3 9a9 9 0 0 1 4-5M21 15a9 9 0 0 1-4 5"/><path d="M3 4v5h5M21 20v-5h-5"/></svg>';
function lockTo(o) { const lock = () => { try { const r = screen.orientation.lock(o); if (r && r.catch) r.catch(() => {}); } catch (e) {} }; if (document.fullscreenElement || standalone || !document.documentElement.requestFullscreen) return lock(); try { const r = document.documentElement.requestFullscreen({ navigationUI: "hide" }); if (r && r.then) r.then(lock, () => {}); else lock(); } catch (e) {} }
$("rot2").innerHTML = $("rot").innerHTML; $("rot").onclick = $("rot2").onclick = () => { $("rot").blur(); $("rot2").blur(); if (rotOn) { rotDir = -rotDir; store.set("race-rotdir", String(rotDir)); letGo(); resize(); } else if (canLock) lockTo((screen.orientation.type || "").includes("secondary") ? "landscape-primary" : "landscape-secondary"); };
let lastSW = scrW(), lastSH = scrH();
function afterTurn() { try { if (!vvZoomed()) { if (scrollX || scrollY) scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; } } catch (e) {} const sw = scrW(), sh = scrH(); if (lastSW !== sw || lastSH !== sh || rotOn !== (sh > sw)) { lastSW = sw; lastSH = sh; letGo(); resize(); } }
for (const n of ["orientationchange", "resize"]) addEventListener(n, () => { afterTurn(); setTimeout(afterTurn, 150); setTimeout(afterTurn, 600); });
if (window.visualViewport) visualViewport.addEventListener("resize", () => setTimeout(afterTurn, 50)); setInterval(afterTurn, 700);
{ // iPhone の拡大を止める（バイクバトルと同じ）
  const stop = e => { if (e.cancelable && !(window.visualViewport && visualViewport.scale > 1.01)) e.preventDefault(); }; for (const n of ["gesturestart", "gesturechange"]) document.addEventListener(n, stop, { passive: false });
  document.addEventListener("touchmove", e => { if (e.touches.length > 1 && e.scale !== 1) stop(e); }, { passive: false }); let le = 0;
  document.addEventListener("touchend", e => { const n = performance.now(), t = e.target; if (n - le < 350 && t && t.closest && t.closest("#touch, .act, #c, #edit") && !t.closest("#edit button")) stop(e); le = n; }, { passive: false });
  document.addEventListener("contextmenu", e => e.preventDefault());
}

// ---------- 操作: 左半分 = スティック、右の空いている所 = カメラ、右下 = ジャンプとダイブ（場所・大きさ・視点は pad.js で変えられる） ----------
const IN = { sid: null, ox: 0, oy: 0, x: 0, y: 0, cid: null, cx: 0, cy: 0, jump: 0, dive: 0, grab: 0, keys: new Set() }, SR = 46, BTN = ["jumpB", "diveB", "grabB", "emoB"];
const at = (el, x, y) => { el.style.left = x + "px"; el.style.top = y + "px"; };
function restStick() { if (IN.sid !== null) return; const { x, y } = pad.stick(); at($("stk"), x, y); at($("knob"), x, y); $("stk").className = $("knob").className = "idle"; for (const k of ["stk", "knob", ...BTN]) $(k).hidden = !touchUI; }
const padNames = () => { const t = touchUI ? "ボタンと視点" : "視点"; $("padB").textContent = $("padB2").textContent = t; $("padB3").textContent = t + "を変える"; }; padNames();
function useTouch(v) { if (touchUI !== v) { touchUI = v; restStick(); padNames(); } }
addEventListener("pointerdown", e => useTouch(e.pointerType !== "mouse"), true);
function letGo() { IN.sid = IN.cid = null; IN.x = IN.y = IN.grab = 0; IN.keys.clear(); show("emoP", false); for (const b of BTN) $(b).classList.remove("on"); restStick(); }
const T = $("touch"), playing = () => G.ctl && !G.paused && !pad.on;
// 2026-12-27: スティックが固まるのを直した。前は「指を離した」の知らせ（pointerup）が届かないと、走り続けて、新しくさわっても効かなかった。
// 指は touch のイベントで動かす。touch は毎回「今さわっている指の全部」が届くので、もう無い指に気づける。マウスとペンは今までどおり pointer
const TOUCH = "ontouchstart" in window, byTouch = e => TOUCH && e.pointerType === "touch";
const fingers = new Map();   // 今さわっている指: 番号 → { z: 役（"s" = スティック / "c" = カメラ / ボタンの id）, sx, sy: さわり始め, x, y: 今（どちらも本当の画面の座標）, off: アプリを切り替えたので、次の知らせが来るまで休み }
const finger = z => { let r = null; for (const [k, f] of fingers) if (f.z === z && !f.off) r = { k, f }; return r; };   // その役の、いちばん新しい指
const ptS = f => toLocal({ clientX: f.sx, clientY: f.sy }), ptN = f => toLocal({ clientX: f.x, clientY: f.y });
const onStick = p => { const s = pad.stick(); return pad.fix ? Math.hypot(p.x - s.x, p.y - s.y) < s.w * 0.75 : p.x < W * 0.5 === s.left; };
// 中心は、指を置いた所（「スティックを固定」のときは決めた場所）。指をはなすまで動かない
function moveStick(p) { const R = SR * IN.sk; let dx = p.x - IN.ox, dy = p.y - IN.oy; const l = Math.hypot(dx, dy), m = R * 1.35; if (l > m) { dx *= m / l; dy *= m / l; } at($("knob"), IN.ox + dx, IN.oy + dy); const k = clamp((Math.hypot(dx, dy) / R - 0.14) / 0.62, 0, 1), d = Math.hypot(dx, dy) || 1; IN.x = dx / d * k; IN.y = -dy / d * k; }
function startStick(id, p0, p) { const s = pad.stick(); IN.sid = id; IN.sk = s.s; IN.ox = pad.fix ? s.x : p0.x; IN.oy = pad.fix ? s.y : p0.y; IN.x = IN.y = 0; at($("stk"), IN.ox, IN.oy); $("stk").className = $("knob").className = ""; moveStick(p); }
function startLook(id, p) { IN.cid = id; IN.cx = p.x; IN.cy = p.y; }
function moveLook(p) { const v = pad.view.spd; cam.off = wrap(cam.off - (p.x - IN.cx) * 0.0062 * v); cam.pit += (p.y - IN.cy) * 0.004 * v; cam.idle = 0; IN.cx = p.x; IN.cy = p.y; }
function endFinger(id) { if (id === IN.sid) { IN.sid = null; IN.x = IN.y = 0; restStick(); } if (id === IN.cid) IN.cid = null; }
// さわっている指があれば、つなぐ。毎コマ見るので、押したまま画面の大きさが変わった・メニューを閉じた・スタートしたときも、同じ指で続けられる
function holdFingers() {
  if (!fingers.size || !playing()) return; let h;
  if (IN.sid === null && (h = finger("s"))) startStick("t" + h.k, ptS(h.f), ptN(h.f));
  if (IN.cid === null && (h = finger("c"))) startLook("t" + h.k, ptN(h.f));
  if (IN.grab !== 2 && (h = finger("grabB")) && h.f.hold) { IN.grab = 2; $("grabB").classList.add("on"); }
}
function loseFinger(k) { const f = fingers.get(k); if (!f) return; fingers.delete(k); endFinger("t" + k); if (f.z.length > 1 && !finger(f.z)) { $(f.z).classList.remove("on"); if (f.z === "grabB") grabOff(); } }
function onTouch(e) {
  const touches = Array.from(e.touches), changed = Array.from(e.changedTouches);   // 指の一覧は、機種によってそのままくり返せないので、配列に直す
  if (e.type === "touchstart") for (const t of changed) loseFinger(t.identifier);   // 番号は使い回される。前の指の「離した」が届いていなくても、新しい指として数える
  const now = new Set(touches.map(t => t.identifier)); for (const k of [...fingers.keys()]) if (!now.has(k)) loseFinger(k);
  for (const t of touches) {
    let f = fingers.get(t.identifier);
    if (!f) { const n = t.target, b = n !== T && n.closest && n.closest(".act"); fingers.set(t.identifier, f = { z: n === T ? (onStick(toLocal(t)) ? "s" : "c") : b ? b.id : "", sx: t.clientX, sy: t.clientY }); if (f.z === "grabB") f.hold = grabOn(); }
    const mv = f.x !== t.clientX || f.y !== t.clientY; f.x = t.clientX; f.y = t.clientY; f.off = false;
    if (mv && IN.sid === "t" + t.identifier) moveStick(toLocal(t)); else if (mv && IN.cid === "t" + t.identifier) moveLook(toLocal(t));
  }
  holdFingers();
}
if (TOUCH) for (const n of ["touchstart", "touchmove", "touchend", "touchcancel"]) document.addEventListener(n, onTouch, { capture: true, passive: true });
function dropFingers() { for (const f of fingers.values()) f.off = true; letGo(); }   // ほかのアプリに切り替えたときは、全部離したことにする（指がまだあれば、次に動いたときにつなぎ直す）
T.addEventListener("pointerdown", e => { audio(); if (!playing() || byTouch(e)) return; if (e.isPrimary) for (const id of [IN.sid, IN.cid]) if (typeof id === "number") endFinger(id); const p = toLocal(e); if (e.pointerType !== "mouse" && onStick(p)) { if (IN.sid !== null) return; startStick(e.pointerId, p, p); } else { if (IN.cid !== null) return; startLook(e.pointerId, p); } try { T.setPointerCapture(e.pointerId); } catch (er) {} });
T.addEventListener("pointermove", e => { if (e.pointerType === "mouse" && !e.buttons) { endFinger(e.pointerId); return; } if (e.pointerId === IN.sid) moveStick(toLocal(e)); else if (e.pointerId === IN.cid) moveLook(toLocal(e)); });
for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) T.addEventListener(n, e => endFinger(e.pointerId));
for (const [id, k] of [["jumpB", "jump"], ["diveB", "dive"]]) { const b = $(id); b.addEventListener("pointerdown", e => { e.preventDefault(); audio(); IN[k] = 1; b.classList.add("on"); try { b.setPointerCapture(e.pointerId); } catch (er) {} }); for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(n, () => b.classList.remove("on")); }
// つかむ: 押している間ずっと（はなしても 0.2 秒は効く。跳んでから、ぽんと押すだけでもふちにつかまれる）。お店では、目の前の品物を買う
function grabOn() { $("grabB").classList.add("on"); if (G.net && G.net.buy && G.net.buy()) return false; IN.grab = 2; return true; }
function grabOff() { $("grabB").classList.remove("on"); if (IN.grab === 2) IN.grab = 1; IN.gt = performance.now(); }
{ const b = $("grabB"); b.addEventListener("pointerdown", e => { e.preventDefault(); audio(); if (byTouch(e)) return; if (grabOn()) try { b.setPointerCapture(e.pointerId); } catch (er) {} }); for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(n, e => { if (!byTouch(e)) grabOff(); }); }
// エモート: 8つの絵から選ぶ
$("emoB").innerHTML = EMO[1]; $("emoP").innerHTML = EMO.map((s, i) => `<button data-e="${i + 1}" data-nosfx>${s}</button>`).join("");
function emoOpen(v) { if (v && (G.phase === "home" || pad.on || (G.paused && !G.net))) return; show("emoP", v); for (const [i, b] of [...$("emoP").children].entries()) { const q = b.querySelector("b"); if (touchUI ? q : !q) { if (q) q.remove(); else b.insertAdjacentHTML("beforeend", `<b>${i + 1}</b>`); } } }
function emote(k) { emoOpen(false); const p = G.pl && G.me; if (!p || p.dead || p.st !== "run" || !p.ground) return; p.em = ((p.em & 240) + 16 & 240) | k; p.emT = 0; p.cheer = false; SE.emo(k); }
$("emoB").addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); audio(); emoOpen($("emoP").hidden); }); $("emoP").addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); const b = e.target.closest("button"); if (b) emote(+b.dataset.e); });
const JK = ["Space"], DK = ["ShiftLeft", "ShiftRight", "KeyK", "KeyJ", "KeyE"];
addEventListener("keydown", e => { if (!e.repeat && !QS.has("touch")) useTouch(false); if (e.repeat) { if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault(); return; } audio(); if (pad.on) { if (e.code === "Escape") pad.close(); return; } if (e.code === "Escape") { if (G.phase === "run" || G.net) setPause(!G.paused); return; } if (e.code === "KeyT" && G.phase !== "home") { emoOpen($("emoP").hidden); return; } if (!$("emoP").hidden && /^Digit[1-8]$/.test(e.code)) { emote(+e.code[5]); return; } if (G.net && G.net.key(e.code)) return; if (!playing()) return; IN.keys.add(e.code); if (JK.includes(e.code)) { IN.jump = 1; e.preventDefault(); } if (DK.includes(e.code)) IN.dive = 1; if (e.code.startsWith("Arrow")) e.preventDefault(); });
addEventListener("keyup", e => IN.keys.delete(e.code)); addEventListener("blur", dropFingers); addEventListener("pagehide", dropFingers); document.addEventListener("visibilitychange", () => { if (document.hidden) dropFingers(); });
function readInput() { holdFingers(); const K = IN.keys; let x = IN.x, y = IN.y; if (IN.sid === null) { x = (K.has("KeyD") || K.has("ArrowRight") ? 1 : 0) - (K.has("KeyA") || K.has("ArrowLeft") ? 1 : 0); y = (K.has("KeyW") || K.has("ArrowUp") ? 1 : 0) - (K.has("KeyS") || K.has("ArrowDown") ? 1 : 0); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } } const f = Sim.fwd(cam.yaw), r = Sim.rgt(cam.yaw); if (IN.grab === 1 && performance.now() - IN.gt > 300) IN.grab = 0; return { x: f[0] * y + r[0] * x, z: f[1] * y + r[1] * x, grab: !!IN.grab || K.has("KeyF") }; }

// ---------- 音（ピコッ・ジャンプなど。音のオン・オフは全ゲーム共通） ----------
let AC = null, out = null, nb = null;
function audio() { if (Sfx) Sfx.init(); if (!AC) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { AC = new A(); } catch (e) { return; } out = AC.createGain(); out.gain.value = 0.55; out.connect(AC.destination); nb = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (AC.state === "suspended" && !document.hidden) AC.resume().catch(() => {}); }
const can = () => AC && AC.state === "running" && !(Sfx && Sfx.muted);
function tone(f0, f1, d, type, v, w = 0) { if (!can()) return; const t = AC.currentTime + w, o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.03); }
function hiss(d, v, f0, f1, w = 0) { if (!can()) return; const t = AC.currentTime + w, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = nb; f.type = "bandpass"; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.02); }
const snd = (k, v = 1) => { if (G.phase !== "home" && !G.paused && SE[k]) SE[k](v); };
const quake = v => { if (G.phase !== "home" && !G.paused) cam.shake = Math.max(cam.shake, v); };
function stomp(v) { tone(74, 38, 0.16, "sine", 0.3 * v); }
const SE = { hoo(v = 1) { tone(392, 370, 0.16, "sine", 0.24 * v); tone(330, 300, 0.42, "sine", 0.28 * v, 0.24); }, gaze(v = 1) { tone(1180, 1180, 0.09, "triangle", 0.12 * v); tone(1760, 1740, 0.26, "sine", 0.13 * v, 0.07); }, flap(v = 1) { for (let i = 0; i < 3; i++) hiss(0.22, 0.42 * v, 180, 900, i * 0.17); }, bell(v = 1) { for (const [f, d] of [[1568, 0], [2093, 0.09], [1760, 0.2], [2349, 0.29]]) tone(f, f, 0.4, "sine", 0.15 * v, d); }, leaf() { hiss(0.22, 0.24, 1800, 6000); hiss(0.14, 0.18, 2600, 7000, 0.1); }, spore() { tone(520, 1040, 0.3, "sine", 0.18); hiss(0.4, 0.16, 900, 3600); }, tick(v = 1) { tone(900 + 260 * v, 900 + 260 * v, 0.05, "square", 0.07); }, ding(v = 1) { tone(2093, 2093, 0.7, "sine", 0.2 * v); tone(3136, 3136, 0.5, "sine", 0.1 * v, 0.01); hiss(0.18, 0.18 * v, 900, 3000); }, corn(v = 1) { tone(300, 900, 0.06, "triangle", 0.26 * v); hiss(0.05, 0.3 * v, 1200, 4000); }, hotf() { hiss(0.35, 0.3, 2600, 6000); tone(700, 1300, 0.12, "triangle", 0.16); }, fizz(v = 1) { hiss(0.4, 0.2 * v, 3000, 8000); tone(260, 180, 0.08, "triangle", 0.22 * v); }, soda(v = 1) { hiss(1.3, 0.5 * v, 700, 5000); tone(120, 900, 0.5, "triangle", 0.24 * v); tone(80, 50, 0.3, "triangle", 0.4 * v); }, bub() { tone(420, 760, 0.12, "sine", 0.18); }, bpop() { tone(900, 1700, 0.05, "sine", 0.24); hiss(0.05, 0.16, 3000, 8000); }, rumble(v = 1) { hiss(1.3, 0.34 * v, 60, 160); for (let i = 0; i < 6; i++) tone(70, 48, 0.14, "triangle", 0.2 * v, i * 0.2); }, gallop(v = 1) { for (let i = 0; i < 9; i++) tone(120 - (i % 2) * 24, 60, 0.07, "triangle", 0.2 * v, i * 0.11 + (i % 3 ? 0.03 : 0)); }, vine(v = 1) { hiss(0.28, 0.16, 700, 2600); tone(360, 360 + 520 * v, 0.24, "triangle", 0.13); }, chomp() { tone(180, 70, 0.1, "square", 0.12); hiss(0.07, 0.3, 300, 900); }, spit() { tone(160, 720, 0.18, "triangle", 0.22); hiss(0.2, 0.26, 700, 2600); }, catchn() { tone(240, 180, 0.07, "triangle", 0.26); tone(620, 940, 0.12, "sine", 0.14, 0.05); }, splash(v = 1) { hiss(0.35, 0.3 * v, 500, 2200); tone(300, 120, 0.2, "sine", 0.14 * v); }, siren(v = 1) { for (let i = 0; i < 3; i++) { tone(520, 780, 0.24, "triangle", 0.09 * v, i * 0.5); tone(780, 520, 0.24, "triangle", 0.09 * v, i * 0.5 + 0.25); } }, surge(v = 1) { hiss(1.8, 0.34 * v, 240, 900); }, lunge() { hiss(0.3, 0.26, 600, 2400); tone(200, 480, 0.16, "triangle", 0.14); }, tubb(v = 1) { tone(210, 120, 0.12, "triangle", 0.26); tone(420, 260, 0.08, "square", 0.06); void v; }, kick() { tone(300, 760, 0.12, "triangle", 0.16); hiss(0.06, 0.2, 900, 400); }, grind() { hiss(0.16, 0.12, 3200, 5200); }, para(v = 1) { tone(330, 880, 0.13, "sine", 0.18 * v); hiss(0.12, 0.12, 900, 2400); }, horn(v = 1) { tone(392, 392, 0.16, "square", 0.05 * v); tone(494, 494, 0.16, "square", 0.05 * v); }, gold() { [1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone(f, f * 1.01, 0.16, "triangle", 0.13, i * 0.055)); tone(420, 1700, 0.5, "sine", 0.1); }, wind() { hiss(1.1, 0.3, 300, 1500); tone(180, 620, 0.9, "sine", 0.1); }, golem() { tone(120, 60, 0.3, "sawtooth", 0.16); tone(70, 50, 0.4, "sine", 0.3); }, fling() { hiss(0.3, 0.3, 500, 2600); tone(260, 980, 0.32, "triangle", 0.15); }, btn() { tone(240, 130, 0.07, "square", 0.14); tone(180, 760, 0.12, "square", 0.09, 0.26); }, swap() { tone(620, 930, 0.09, "sine", 0.12); tone(930, 700, 0.1, "sine", 0.1, 0.3); }, pico() { tone(1500, 2300, 0.07, "square", 0.1); tone(2100, 1150, 0.13, "square", 0.1, 0.075); hiss(0.1, 0.25, 900, 300); }, bonk() { tone(330, 130, 0.16, "triangle", 0.3); hiss(0.08, 0.2, 700, 300); }, jump() { tone(340, 760, 0.13, "triangle", 0.13); }, dive() { hiss(0.22, 0.2, 700, 2400); }, land() { tone(170, 90, 0.07, "sine", 0.16); }, fall() { tone(900, 160, 0.6, "triangle", 0.12); }, cp() { tone(784, 784, 0.1, "triangle", 0.13); tone(1175, 1175, 0.16, "triangle", 0.13, 0.09); }, back() { tone(420, 840, 0.16, "sine", 0.12); }, tile() { tone(300, 210, 0.07, "triangle", 0.07); }, step() { tone(660, 990, 0.09, "triangle", 0.14); }, crack() { hiss(0.14, 0.35, 1800, 300); tone(260, 90, 0.2, "square", 0.08); }, lock() { tone(150, 120, 0.07, "square", 0.13); tone(150, 110, 0.09, "square", 0.13, 0.09); }, lit(v) { tone(v > 1 ? 1175 : 880, v > 1 ? 1568 : 1175, 0.12, "sine", 0.12); }, slip() { tone(700, 1500, 0.12, "sine", 0.16); tone(1500, 300, 0.25, "sine", 0.12, 0.12); }, boing() { tone(180, 420, 0.1, "sine", 0.22); tone(420, 200, 0.16, "sine", 0.16, 0.1); }, boost() { tone(300, 1300, 0.28, "sawtooth", 0.07); hiss(0.4, 0.22, 600, 3200); }, use() { tone(520, 1040, 0.1, "triangle", 0.15); tone(780, 1560, 0.14, "triangle", 0.12, 0.08); }, grab() { tone(420, 300, 0.07, "square", 0.08); }, climb() { hiss(0.09, 0.18, 900, 1800); tone(260, 520, 0.16, "triangle", 0.12); }, rung() { tone(520, 440, 0.04, "triangle", 0.07); }, zip() { hiss(0.5, 0.2, 1500, 3600); }, warp() { tone(700, 180, 0.28, "sine", 0.18); tone(180, 760, 0.24, "sine", 0.16, 0.5); }, toss() { hiss(0.2, 0.16, 500, 1700); }, flat() { hiss(0.13, 0.42, 1100, 150); tone(260, 62, 0.17, "sine", 0.3); }, poyon() { tone(240, 980, 0.12, "sine", 0.2); tone(980, 520, 0.09, "sine", 0.12, 0.12); tone(520, 1180, 0.1, "sine", 0.12, 0.21); }, splat() { hiss(0.16, 0.3, 900, 200); tone(220, 90, 0.16, "sine", 0.2); }, stick() { tone(200, 110, 0.18, "sawtooth", 0.05); }, guard() { tone(1240, 900, 0.14, "triangle", 0.2); tone(1860, 1500, 0.2, "sine", 0.1, 0.02); }, lose() { for (let i = 0; i < 4; i++) tone(1500 - i * 190, 1300 - i * 190, 0.07, "triangle", 0.11, 0.08 + i * 0.07); }, no() { tone(190, 160, 0.09, "square", 0.08); tone(150, 130, 0.13, "square", 0.08, 0.1); }, candy() { for (let i = 0; i < 5; i++) tone(600 + i * 140, 640 + i * 140, 0.06, "triangle", 0.11, i * 0.07); }, gate() { tone(523, 523, 0.12, "triangle", 0.13); tone(659, 659, 0.12, "triangle", 0.13, 0.1); tone(784, 1046, 0.3, "triangle", 0.14, 0.2); }, emo(k) { [() => { tone(600, 1100, 0.12, "triangle", 0.14); tone(800, 1400, 0.14, "triangle", 0.12, 0.13); }, () => { for (let i = 0; i < 4; i++) tone([523, 659, 784, 659][i], [523, 659, 784, 659][i], 0.09, "square", 0.05, i * 0.13); }, () => { tone(700, 900, 0.09, "triangle", 0.13); tone(900, 700, 0.09, "triangle", 0.13, 0.13); }, () => { tone(520, 390, 0.2, "sine", 0.13); }, () => { tone(260, 180, 0.4, "sine", 0.12); }, () => { for (let i = 0; i < 4; i++) tone(760 - i * 40, 640 - i * 40, 0.07, "triangle", 0.13, i * 0.1); }, () => { tone(620, 380, 0.3, "triangle", 0.12); tone(560, 340, 0.34, "triangle", 0.11, 0.32); }, () => { tone(300, 1200, 0.4, "sine", 0.12); }][k - 1](); }, pop() { hiss(0.06, 0.4, 2600, 1200); tone(900, 1500, 0.09, "triangle", 0.16, 0.02); }, boom() { tone(150, 45, 0.4, "sine", 0.4); hiss(0.35, 0.4, 900, 90); }, tramp(k) { tone(220 + k * 70, 560 + k * 170, 0.16, "sine", 0.22); },  door() { tone(240, 90, 0.14, "square", 0.12); hiss(0.18, 0.3, 500, 200); tone(660, 990, 0.12, "triangle", 0.13, 0.06); }, buy() { tone(880, 880, 0.07, "triangle", 0.14); tone(1320, 1320, 0.14, "triangle", 0.14, 0.07); } };
document.addEventListener("visibilitychange", () => { if (document.hidden) { if (AC) AC.suspend().catch(() => {}); if (!G.net && G.phase === "run" && !G.paused) setPause(true); if (G.net) letGo(); } else if (AC) AC.resume().catch(() => {}); });

// ---------- 流れ ----------
// pl = いまのコースと自分の動き（play.js）。ctl = 操作できるとき。net = みんなで遊んでいるときの進行（online.js）
const KINDS0 = new Set(Object.keys(STAGES)), G = { phase: "load", paused: false, ctl: false, pl: null, net: null, stage: null, actor: null, endT: 0, count: 9, now: 0, extra: [], kind: KINDS0.has(store.get("race-kind")) ? store.get("race-kind") : "hammer", get C() { return this.pl.C; }, get me() { return this.pl.me; }, get prev() { return this.pl.prev; }, get t() { return this.pl.t; }, set t(v) { this.pl.t = v; }, get acc() { return this.pl.acc; } };
const cam = { yaw: 0, base: 0, off: 0, pit: 0, idle: 9, y: 0, pos: new THREE.Vector3(), look: new THREE.Vector3(), shake: 0, cut: true, orbit: 0, k: 0, s: 0, gy: 0, vy: 0 }, KINDS = Object.fromEntries(Object.entries(STAGES).map(([k, s]) => [k, s.name])), TYPE = { race: "レース", live: "生き残り" };
const pad = makePad({ $, store, size: () => [W, H], toLocal, cam, touchUI: () => touchUI, letGo, rest: restStick, Sfx }), title = () => G.phase === "home" && !pad.on;   // title = はじめの画面（自分を前から映す）
pad.onOpen = () => { show("how", false); if (G.phase === "home") cam.cut = true; }; pad.onClose = () => { cam.off = 0; };
const stages = {};
function useStage(C) {
  const k = C.kind; for (const n in stages) if (n !== "plaza" && (n !== k || LOOK[k])) { stages[n].dispose(); delete stages[n]; }   // 前のステージは片づける（10個ぶん持つとスマホには重い）
  let s = stages[k]; if (s) s.reuse(C); else { s = stages[k] = LOOK[k] ? new LOOK[k](C, scene) : k === "floor" ? new FloorStage(C, scene) : new Stage(C, scene); if (k === "podium") { const p = podium(); p.position.z = -3; s.g.add(p); } } for (const n in stages) stages[n].g.visible = n === k;
  G.stage = s; { const L = s.light || [0xffffff, 0xcdbfd8, 2, 0xfff1dc, 2]; hemi.color.set(L[0]); hemi.groundColor.set(L[1]); hemi.intensity = L[2]; sun.color.set(L[3]); sun.intensity = L[4]; }   // 夜の森だけ、月の光
  if (C.mode === "race") drawProg(C); props.clear(); const dusk = C.mode === "live" || k === "podium"; const storm = k === "ship", sk = s.sky; if (sk && domes.k !== k) { domes.k = k; paintSky(domes.own.geometry, ...sk); } domes.own.visible = !!sk; domes.day.visible = !dusk && !sk; domes.dusk.visible = dusk && !storm; domes.storm.visible = storm; scene.fog.color.set(sk ? sk[3] : storm ? 0xbccadd : dusk ? 0xffe0e0 : 0xd8edf6);
}
// 新しいコースに入る（1人でも、みんなとでも）
function enter(o) { G.pl = new Play({ ...o, fx: onEvent }); useStage(G.pl.C); G.count = 9; G.endT = 0; G.goT = 0; G.stage.setCp(0); cam.yaw = cam.base = G.me.yaw; cam.off = cam.pit = 0; cam.cut = true; cam.fy = undefined; show("prog", G.C.mode === "race"); show("floors", o.kind === "floor"); hearts(); signTick(-9); if (!G.net) show("rk", false); money(); G.extra.forEach(e => e.reset && e.reset()); return G.pl; }
async function setAvatar(i) { const a = await Actor.make(i, scene); if (G.actor) G.actor.dispose(); G.actor = a; $("avB").querySelector("img").src = $("progI").src = avSrc(i); }
const show = (id, on) => $(id).hidden = !on, yen = n => Math.round(n).toLocaleString("en-US");
// お金: 持っているお金 ＋ このラウンドで拾った分
function money(bump) { $("coinT").textContent = yen((G.net ? G.net.purse() : 0) + (G.me.coins || 0)); if (bump) { const c = $("coins"); c.classList.remove("bump"); void c.offsetWidth; c.classList.add("bump"); } }
const bestKey = () => "race-best2-" + G.kind, bestOf = k => { const b = store.get("race-best2-" + k); return b ? "自己ベスト " + (+b).toFixed(2) + "秒" : ""; };
function goHome() { G.phase = "home"; G.paused = G.ctl = false; for (const k of ["hud", "pause", "res"]) show(k, false); show("home", true); enter({ kind: G.kind, seed: QS.get("seed") ? +QS.get("seed") : 7, n: 3 }); G.t = 0; G.stage.noGate = true; big(""); $("homeH").textContent = KINDS[G.kind]; $("pickB").textContent = `${Object.keys(KINDS).indexOf(G.kind) + 1} / ${Object.keys(KINDS).length}　えらぶ`; $("kindT").textContent = TYPE[STAGES[G.kind].kind]; $("bestT").textContent = bestOf(G.kind); }
function startRun() { audio(); for (const k of ["home", "pause", "res"]) show(k, false); show("hud", true); letGo(); IN.jump = IN.dive = 0; for (const k of ["gear", "card", "rdy"]) show(k, false); G.paused = false; G.phase = "run"; G.ctl = true; enter({ kind: G.kind, seed: QS.get("seed") ? +QS.get("seed") : 1 + Math.floor(Math.random() * 1e6), n: 3 }); G.t = -3.2; G.stage.noGate = false; Q.hold = 1.5; Q.sum = Q.n = 0; STAT.reset(); big(""); $("prog").style.opacity = 0; }
function setPause(v) { if (!G.net && G.phase !== "run") return; G.paused = v; show("pause", v); letGo(); }
// 1人の練習の終わり。消える床は、落ちるまでの時間が記録になる
function finish(ok) { const p = G.me, live = G.C.mode === "live"; G.phase = "end"; G.ctl = false; if (live) p.fin = ok ? G.C.limit : p.outT ?? Math.min(G.t, G.C.limit); if (live && ok) G.pl.end(); G.score = { fin: p.fin, coins: p.coins, hits: p.hits, falls: p.falls }; G.endT = 0; G.ok = ok; letGo(); if (ok) { big(live ? "のこった！" : "ゴール！", "top"); if (Sfx) Sfx.win(); bits.confetti(p.x, p.y + 1, p.z); p.cheer = true; } else { big(live ? "落ちた！" : "時間切れ"); if (Sfx) Sfx.lose(); } }
function showResult() {
  const p = Object.assign({ maxS: G.me.maxS }, G.score), ok = G.ok, fl = G.C.mode === "live", rec = ok || fl; show("hud", false); show("res", true); $("resH").textContent = fl ? (ok ? "さいごまで残った！" : "落ちた！") : ok ? "ゴール！" : "時間切れ"; $("resT").innerHTML = rec ? `${p.fin.toFixed(2)}<small>秒</small>` : `${Math.max(0, Math.round((p.maxS - G.C.startLine) / (G.C.goalS - G.C.startLine) * 100))}<small>％まで進んだ</small>`;
  const b = +store.get(bestKey()) || 0; let s = "", n = false; if (rec && (!b || (fl ? p.fin > b : p.fin < b))) { store.set(bestKey(), p.fin.toFixed(3)); s = b ? `新記録！（前は ${b.toFixed(2)}秒）` : "はじめての記録！"; n = true; } else if (b) s = bestOf(G.kind); $("resB").textContent = s; $("resB").className = "rb" + (n ? " new" : ""); $("resC").textContent = yen(p.coins); show("resKB", !fl); show("resFB", !fl); $("resK").textContent = `${p.hits}回`; $("resF").textContent = `${p.falls}回`;
}
function big(s, sm) { const b = $("big"); b.className = sm || ""; b.innerHTML = s ? `<span>${s}</span>` : ""; }
$("goB").onclick = startRun; $("resAgain").onclick = startRun; $("againB").onclick = startRun; $("resHome").onclick = goHome; $("quitB").onclick = () => G.net ? G.net.quit() : goHome(); const pickKind = k => { if (KINDS[k] && k !== G.kind) { G.kind = k; store.set("race-kind", k); goHome(); } }, nextKind = d => { const L = Object.keys(KINDS); pickKind(L[(L.indexOf(G.kind) + d + L.length) % L.length]); }; $("prevB").onclick = () => nextKind(-1); $("nextB").onclick = () => nextKind(1);
$("pickB").onclick = () => { $("pickG").innerHTML = Object.entries(STAGES).map(([k, s], i) => `<button data-k="${k}" class="${k === G.kind ? "on" : ""}"><b>${i + 1} ${s.name}</b><small>${TYPE[s.kind]}${bestOf(k) ? " ・ " + bestOf(k).slice(6) : ""}</small></button>`).join(""); show("picks", true); }; $("pickX").onclick = () => show("picks", false); $("pickG").onclick = e => { const b = e.target.closest("button"); if (b) { show("picks", false); pickKind(b.dataset.k); } };
 $("pauseB").onclick = () => setPause(true); $("pauseB").onpointerdown = () => setPause(true);   /* スティックを押したままや、カメラを回した直後は click が来ないことがあるので、触れた時点で止める */ $("resumeB").onclick = () => setPause(false); $("backB").onclick = () => location.href = "../";
if (Sfx) $("sndSlot").append(Sfx.toggleButton("btn"));
for (const k of ["padB", "padB2", "padB3"]) $(k).onclick = pad.open;
$("howB").onclick = $("howB2").onclick = () => { const w = pad.words(); $("howT").innerHTML = (touchUI ? [[w.stick, "指を置いてなぞると、その方向へ走る"], ["ジャンプ", "低い棒（オレンジ）をとびこえる"], ["ダイブ", "高い棒（むらさき）の下をくぐる。ジャンプ中に押すと、もう少し遠くへ届く"], ["つかむ", "押しながら人に近づくとつかめて、2人の向きを足したほうへ、いっしょに動く。跳びながら押すと、高い所のふちにつかまって登れる"], ["はしご", "はしごに向かって走ると登る。ジャンプで飛びおりる"], [w.look, "なぞるとカメラが回る" + (pad.view.auto ? "（さわらなくても前を向く）" : "")]] : [["WASD / 矢印", "走る"], ["スペース", "ジャンプ。低い棒（オレンジ）をとびこえる"], ["Shift / K", "ダイブ。高い棒（むらさき）の下をくぐる。ジャンプ中に押すと、もう少し遠くへ届く"], ["F", "人をつかむと、2人の向きを足したほうへ、いっしょに動く。跳びながら押すと、高い所のふちにつかまって登れる"], ["はしご", "はしごに向かって走ると登る。スペースで飛びおりる"], ["T", "エモートを選ぶ"], ["1 / 2 / 3", "持っている物を使う"], ["マウスでドラッグ", "カメラを回す"], ["Esc", "ひとやすみ"]]).map(([a, b]) => `<b>${a}</b><span>${b}</span>`).join(""); show("how", true); }; $("howOk").onclick = () => show("how", false);
let pick = 0; $("avB").onclick = () => { pick = myAv(); $("avGrid").innerHTML = avList().map(i => `<button data-av="${i}" class="${i === pick ? "on" : ""}"><img src="${avSrc(i)}" alt=""></button>`).join(""); show("avs", true); };
$("avGrid").onclick = e => { const b = e.target.closest("button"); if (!b) return; pick = +b.dataset.av; for (const x of $("avGrid").children) x.classList.toggle("on", x === b); };
$("avOk").onclick = async () => { show("avs", false); store.set("ykg-av", String(pick)); QS.delete("av"); await setAvatar(pick); };

// ---------- 道のりの表示（坂の断面） ----------
let progPt = s => [0, 0];
function drawProg(C) { const Ys = C.path.map(p => p[1]), lo = Math.min(...Ys), y1 = Math.max(8, Math.max(...Ys) - lo), X = s => 8 + clamp(s / C.total, 0, 1) * 284, Y = y => 44 - (y - lo) / y1 * 28; let d = ""; for (let i = 0; i <= 60; i++) { const s = C.total * i / 60; d += `${i ? "L" : "M"}${X(s).toFixed(1)} ${Y(Sim.pathAt(C, s).p[1]).toFixed(1)}`; } $("progB").setAttribute("d", d); $("progF").setAttribute("d", d); progPt = s => [X(s) / 300, Y(Sim.pathAt(C, s).p[1]) / 50]; progPt.ok = true; }

// ---------- 種類ごとの表示: 残りの回数（ハート）・絵合わせの答え ----------
function hearts() { const p = G.pl && G.pl.me, n = p && G.C.mode === "live" && G.pl.lives0 > 1 && !G.pl.watch ? G.pl.lives0 : 0; show("lives", n > 0); if (n) $("lives").innerHTML = Array.from({ length: n }, (_, i) => `<svg viewBox="0 0 24 24"${i < p.lives ? "" : ' class="off"'}><path d="M12 21C3 14 2 8 5 5c3-3 6-1 7 2 1-3 4-5 7-2 3 3 2 9-7 16z"/></svg>`).join(""); }
let sgK = ""; function signTick(t) { const s = G.pl ? sign(G.C, t, G.pl.over ? null : G.me, cam.yaw) : null, k = s ? (s.img ? "i" + s.img.length + s.img.slice(-60) : s.t) : ""; if (k !== sgK) { sgK = k; show("sign", !!s); if (s) $("sign").firstElementChild.innerHTML = s.img ? `<img src="${s.img}" alt="">` : `<span>${s.t}</span>`; $("sign").classList.toggle("hot", !!(s && s.hot)); $("sign").classList.toggle("low", G.C.mode === "race"); } if (s && s.rot !== undefined) { const v = $("sign").querySelector("svg"); if (v) v.style.transform = `rotate(${s.rot}rad)`; } if (s) $("sign").lastElementChild.style.transform = `scaleX(${s.k.toFixed(3)})`; }

const puff = (...a) => bits.puff(...a);
// 大きなお金を拾った・なくした合図
let plT = 0; function plus(s, v) { const e = $("plus"); e.textContent = s; e.dataset.v = v; e.hidden = false; e.style.animation = "none"; void e.offsetWidth; e.style.animation = ""; clearTimeout(plT); plT = setTimeout(() => { e.hidden = true; }, 800); }

// ---------- 進める ----------
function tick(inp) { G.pl.step(inp); for (const e of G.extra) e.step(G.t - DT, DT, G.pl.mv); }
function onEvent(e, p) {
  if (e.e === "jump") { SE.jump(); G.actor.sq = -0.12; bits.puff(p.x, p.y, p.z, 5); } else if (e.e === "dive") { SE.dive(); bits.puff(p.x, p.y, p.z, 4); }
  else if (e.e === "land" && p.flat) { SE.splat(); bits.puff(p.x, p.y, p.z, 12, 1.8); }
  else if (e.e === "land") { G.actor.sq = clamp(e.v * 0.028, 0.1, 0.3); if (e.v > 5) SE.land(); bits.puff(p.x, p.y, p.z, 7, 1.2); }
  else if (e.e === "hit") { bits.stars(p.x, p.y + 0.8, p.z); if (e.k === "hammer") { SE.pico(); G.stage.squeak(e.i); } else if (e.k === "owl") SE.flap(); else if (e.k === "hog") SE.boing(); else if (e.k === "rhino") { SE.bonk(); SE.fling(); } else if (!p.flat) SE.bonk(); if (p.flat) { SE.flat(); bits.puff(p.x, p.y, p.z, 14, 2.2); } if (e.k === "roll" && G.C.rolls.some(b => !b.look) || e.k === "log") SE.boing(); if (e.k === "door") G.stage.bump(e.i); cam.shake = p.flat ? 0.45 : 0.3; if (Sfx) Sfx.vibrate(p.flat ? 70 : 40); } else if (e.e === "pop") { if (p.st !== "out") { SE.poyon(); bits.puff(p.x, p.y + 0.3, p.z, 9, 1.3); } }
  else if (e.e === "coin") { if (Sfx) Sfx.coin(); money(1); if (e.v >= 500 || e.pop) plus("+" + e.v, 0); }
  else if (e.e === "lose") { SE.lose(); money(1); plus("−" + yen(e.v), 3); for (let i = 0; i < 12; i++) { const a = i * 0.524, v = 2 + (i % 3); bits.add(p.x, p.y + 0.6, p.z, Math.sin(a) * v, 5 + i % 4, Math.cos(a) * v, 0.13, 0.9, 0xffc928, { g: 14, dr: 0.6 }); } }
  else if (e.e === "grab") { SE.grab(); const o = (p.others || []).find(o => o.pid === e.to); if (o) bits.stars(o.x, o.y + 1.2, o.z); if (Sfx) Sfx.vibrate(20); } else if (e.e === "held") { SE.grab(); bits.stars(p.x, p.y + 1.2, p.z); if (Sfx) Sfx.vibrate(40); } else if (e.e === "hold") { if (e.k === "climb") SE.climb(); else if (e.k === "zip") SE.zip(); else if (e.k === "warp") SE.warp(); else if (e.k === "rail") { SE.zip(); } else if (e.k === "wave") { SE.surge(); SE.fling(); if (Sfx) Sfx.vibrate(40); } else if (e.k === "arc") SE.dive(); else if (e.k === "bub") SE.bub(); else if (e.k === "trap") { SE.chomp(); if (Sfx) Sfx.vibrate(30); } else if (e.k === "twist") { SE.wind(); if (Sfx) Sfx.vibrate(40); } else if (e.k === "held") { SE.golem(); cam.shake = 0.2; if (Sfx) Sfx.vibrate(50); } else if (e.k !== "fly") SE.grab(); }
  else if (e.e === "gold") { SE.pico(); SE.gold(); G.stage.squeak(e.i); bits.stars(p.x, p.y + 0.8, p.z); for (let i = 0; i < 18; i++) { const a = i * 0.35, v = 3 + i % 4; bits.add(p.x, p.y + 0.8, p.z, Math.sin(a) * v, 3 + i % 5, Math.cos(a) * v, 0.13, 0.8, i % 2 ? 0xffe27a : 0xffb81c, { g: 9 }); } cam.shake = 0.35; if (Sfx) Sfx.vibrate(60); }
  else if (e.e === "kick") { SE.kick(); G.actor.sq = -0.15; bits.puff(p.x, p.y + 0.4, p.z, 6); } else if (e.e === "splash") { SE.splash(); for (let i = 0; i < 16; i++) { const a = i * 0.393, v = 2 + i % 3; bits.add(p.x, e.y, p.z, Math.sin(a) * v, 3 + i % 4, Math.cos(a) * v, 0.13, 0.6, 0xeafaff, { g: 11 }); } } else if (e.e === "lunge") { SE.lunge(); if (Sfx) Sfx.vibrate(15); } else if (e.e === "tubb") { SE.tubb(); bits.stars(p.x, p.y + 0.5, p.z); cam.shake = 0.15; if (Sfx) Sfx.vibrate(25); }
  else if (e.e === "vine") { SE.vine(e.g); if (e.g > 0.85) { bits.stars(p.x, p.y + 1, p.z); if (Sfx) Sfx.vibrate(15); } } else if (e.e === "spit") { SE.spit(); bits.puff(p.x, p.y + 0.4, p.z, 10); if (Sfx) Sfx.vibrate(30); } else if (e.e === "catch") { SE.catchn(); bits.stars(p.x, p.y + 1.4, p.z); if (Sfx) Sfx.vibrate(20); } else if (e.e === "act") SE.toss(); else if (e.e === "lift") { SE.spore(); for (let i = 0; i < 12; i++) bits.add(p.x + (Math.random() - 0.5) * 1.6, p.y, p.z + (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 2, 3 + Math.random() * 5, (Math.random() - 0.5) * 2, 0.12, 0.6, i % 2 ? 0xc8ffb0 : 0xfff3a8, { dr: 1 }); } else if (e.e === "leaf") { SE.leaf(); for (let i = 0; i < 7; i++) bits.add(p.x, p.y + 1.3, p.z, (Math.random() - 0.5) * 4, 1 + Math.random() * 3, (Math.random() - 0.5) * 4, 0.14, 0.5, i % 2 ? 0xe89a4a : 0x9ccf62, { g: 8 }); } else if (e.e === "toast") { if (e.hi) { SE.boing(); bits.stars(p.x, p.y + 0.6, p.z); if (Sfx) Sfx.vibrate(35); } G.actor.sq = -0.2; bits.puff(p.x, p.y, p.z, 8); } else if (e.e === "corn") { bits.puff(p.x, p.y + 0.3, p.z, 8); G.actor.sq = -0.2; if (Sfx) Sfx.vibrate(20); } else if (e.e === "hot") { SE.hotf(); bits.puff(p.x, p.y + 0.1, p.z, 6); if (Sfx) Sfx.vibrate(20); } else if (e.e === "soda") { bits.stars(p.x, p.y + 0.6, p.z); if (Sfx) Sfx.vibrate(60); } else if (e.e === "bpop") { SE.bpop(); for (let i = 0; i < 10; i++) bits.add(p.x, p.y + 0.6, p.z, (Math.random() - 0.5) * 7, (Math.random() - 0.3) * 6, (Math.random() - 0.5) * 7, 0.1, 0.35, 0xd8f4ff, { dr: 3 }); }
  else if (e.e === "thrown") { SE.fling(); bits.puff(p.x, p.y, p.z, 10, 1.6); cam.shake = 0.25; }
  else if (e.e === "sig") { if (e.k === "btn") { SE.btn(); if (Sfx) Sfx.vibrate(25); } else if (e.k === "swap") SE.swap(); else if (e.k === "para") SE.para(); } else if (e.e === "rung") SE.rung(); else if (e.e === "warp") { if (e.tw) SE.fling(); else SE.boing(); bits.puff(p.x, p.y, p.z, 10, 1.4); }
  else if (e.e === "shield") { SE.guard(); bits.stars(p.x, p.y + 0.8, p.z); cam.shake = 0.15; if (Sfx) Sfx.vibrate(30); } else if (e.e === "stuck") SE.stick(); else if (e.e === "slk") SE.slip(); else if (e.e === "locked") SE.no();
  else if (e.e === "tramp") { SE.tramp(e.k); if (e.pad) G.stage.parts.tramp(e.i); if (!e.pad || G.stage.p2) G.stage.tramp(e.i, e.hi); if (e.hi) bits.stars(p.x, p.y + 0.3, p.z); G.actor.sq = -0.2; }
  else if (e.e === "boost") { SE.boost(); if (Sfx) Sfx.vibrate(20); } else if (e.e === "cp") { SE.cp(); G.stage.setCp(e.i, true); } else if (e.e === "door") { SE.door(); bits.puff(p.x, p.y + 0.6, p.z, 8, 1.4); } else if (e.e === "fall") { SE.fall(); hearts(); } else if (e.e === "back") { SE.back(); cam.cut = true; cam.off = 0; if (pad.view.auto) cam.pit = 0; cam.yaw = p.yaw; G.prev.x = p.x; G.prev.y = p.y; G.prev.z = p.z; G.actor.fallY = 0; bits.puff(p.x, p.y, p.z, 10); $("fade").style.opacity = 0.9; }
  else if (e.e === "step") { if (e.lie) SE.crack(); else SE.step(); if (Sfx && e.lie) Sfx.vibrate(20); } else if (e.e === "lock") { SE.lock(); G.stage.p2.lock(e.i); if (Sfx) Sfx.vibrate(20); }
  else if (e.e === "tile") SE.tile(); else if (e.e === "boing") { SE.boing(); if (e.b) { G.stage.boing(e.i); bits.stars(p.x, p.y + 0.7, p.z); if (Sfx) Sfx.vibrate(20); } } else if (e.e === "crumb") SE.tile(); else if (e.e === "slip") { if (e.mine) { boom(e); cam.shake = 0.4; if (Sfx) Sfx.vibrate(60); } else SE.slip(); bits.stars(p.x, p.y + 0.4, p.z); }
  else if (e.e === "use") { if (e.k === "cnf") { SE.pop(); bits.confetti(p.x, p.y + 1.2, p.z, 60, 0.6); } else if ("stk slp smk".includes(e.k)) SE.toss(); else SE.use(); } else if (e.e === "remote" && e.m.k === "tile" && e.m.i >= 10000) { const s = e.m.i - 10000, b = G.C.btns.find(b => b.i === s), q = G.C.sws.find(q => s === q.swg.i || s === q.swg.i + 1); if (b && Math.hypot(b.x - p.x, b.z - p.z) < 22) SE.btn(); if (q && Math.hypot(q.x - p.x, q.z - p.z) < 26) SE.swap(); } else if (e.e === "remote" && e.m.k === "banx" && e.m.b && e.m.b.mine) boom(e.m.b); else if (e.e === "remote" && e.m.k === "use" && e.m.i === "cnf1") { const o = G.net && G.net.others.get(e.m.by); if (o && o.on) { SE.pop(); bits.confetti(o.p.x, o.p.y + 1.2, o.p.z, 60, 0.6); } } else if (e.e === "bal") { SE.use(); if (Sfx) Sfx.vibrate(30); }
  if (G.net) G.net.fx(e, p); else if (e.e === "goal" && G.phase === "run") finish(true); else if (e.e === "fall" && p.dead && G.phase === "run") finish(false);
}
function boom(o) { SE.boom(); bits.puff(o.x, o.y + 0.3, o.z, 16, 2.6); bits.confetti(o.x, o.y + 0.6, o.z, 24, 0.4); }
function advance(dt) {
  if (G.phase === "load") return; if (G.net) { G.net.frame(dt); return; }
  if (G.paused) return; if (G.phase === "home") { G.t += dt; return; }
  const inp = { x: 0, z: 0, ...(G.phase === "run" ? readInput() : {}), jump: IN.jump, dive: IN.dive }, T = G.t + G.acc + Math.min(dt, 0.12);
  while (G.t + DT <= T) { tick(inp); inp.jump = inp.dive = 0; } G.pl.acc = T - G.t; IN.jump = inp.jump; IN.dive = inp.dive;
  if (G.phase === "run") { clock(G.t, dt); if (G.t >= G.C.limit) finish(G.C.mode !== "race"); } else if (G.phase === "end") { G.endT += dt; if (G.endT > 1.7 && $("res").hidden) { big(""); showResult(); } }
}
// 3・2・1・GO と、残り時間
function clock(t, dt) {
  const lim = G.C.limit, c = Math.ceil(-t); if (c !== G.count) { G.count = c; if (c >= 1 && c <= 3) { big(c); if (Sfx) Sfx.count(c); } else if (c === 0) { big("GO!"); if (Sfx) Sfx.go(); G.goT = 0.8; $("prog").style.opacity = 1; } const left = lim - t; if (left <= 10 && left > 0 && Sfx) Sfx.tick(left <= 5); }
  if (G.goT > 0) { G.goT -= dt; if (G.goT <= 0) big(""); }
  const left = Math.max(0, lim - Math.max(0, t)), s = String(Math.ceil(left)); if ($("clockT").textContent !== s) { $("clockT").textContent = s; $("clock").classList.toggle("low", left <= 10); }
}

// ---------- カメラ ----------
const _t = new THREE.Vector3(), _l = new THREE.Vector3();
// 終わったあと、顔の側へ回りこむ角度。柱のあるステージでは、柱と反対の側から映す
const turnTo = (x, z) => { const L = G.C.arena ? G.C.poles : []; if (!L.length) return Math.PI * 0.86; const q = L.reduce((a, b) => Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a); return wrap(Math.atan2(q.x - x, q.z - z) - cam.yaw); };
// p = 追いかける人（自分か、見ている相手）
// @cam
// カメラの高さ: ふつうのジャンプでは動かさない（とび石をわたっても、画面が上下にゆれない）。足場が変わったら、ばねのようになめらかに追う
const HOLD = 1.7; function camY(dt, y, p, ar, out) {
  if (cam.cut) { cam.y = cam.gy = y; cam.vy = 0; return; } if (ar) { cam.y += (y - cam.y) * (1 - Math.exp(-dt * (p.ground ? 12 : p.vy < -9 ? 11 : 5))); return; } if (out) { cam.vy = 0; return; }
  const h = /^(zip|lad|climb|fly|twist|held|wall|arc|rail|vine|wave|ride|spat|glide)$/.test(p.st) || p.wat != null ? 0.3 : y + p.vy * p.vy / (2 * Sim.P.G * (G.C.grav || 1)) - cam.gy > HOLD + 0.6 ? 0.4 : HOLD; let up = 0; if (p.ground || y < cam.gy) cam.gy = y; else if (y > cam.gy + h) { cam.gy = y - h; up = Math.max(0, p.vy); }   // ジャンプ台などで高くはね上がるときは、はじめからついていく
  const d = cam.y - cam.gy, w = 9 + 9 * clamp(Math.abs(d) - 1, 0, 1), v = cam.vy - up, m = (v + w * d) * dt, e = Math.exp(-w * dt); cam.vy = (v - w * m) * e + up; cam.y = cam.gy + (d + m) * e;
}
// 角の内がわを曲がると、道のりが一気に先へ飛ぶ。カメラは少しずつ追いかけて、急に回らないようにする
function camS(dt, s, sp) { const d = s - cam.s, m = Math.max(12, sp * 1.7) * dt; cam.s = cam.cut || Math.abs(d) > 30 ? s : cam.s + clamp(d, -m, m); }
// @end
// まん中の大木・ロケットの中に、カメラが入らないようにする
// 正面へ回りこむカメラが、崖や壁の中に入らないところまでの割合（1 = 正面まで回れる、0 = 後ろのまま）
function front(x, y, z, a0, turn, d, h) { const C = G.C, L = C.pieces.concat(C.blocks || []), inside = (X, Y, Z) => L.some(q => { if (q.off || (X - q.x) ** 2 + (Z - q.z) ** 2 > (q.len + q.w + 1) ** 2) return false; const [v, u] = Sim.local(q, X, Z); if (v < -0.3 || v > q.len + 0.3 || Math.abs(u) > q.w / 2 + 0.3) return false; const t = q.y + (q.dy || 0) * clamp(v, 0, q.len) / q.len; return Y < t + 0.25 && Y > t - (q.th || 0.6) - 0.2; });
  for (let i = 10; i > 0; i--) { const f = Sim.fwd(a0 + turn * i / 10); if (![0.4, 0.6, 0.8, 1].some(k => inside(x - f[0] * d * k, y + 1 + (h - 1) * k, z - f[1] * d * k))) return i / 10; } return 0; }
function away(v) { const k = G.C.core; if (!k) return; const e = k.y1 ? clamp((v.y - k.y0) / (k.y1 - k.y0), 0, 1) : 0, r = k.y1 ? k.r * (1.25 - e * 0.55 + (e < 0.12 ? 0.35 : 0)) + 0.7 : 5.5, dx = v.x - k.x, dz = v.z - k.z, d = Math.hypot(dx, dz); if (d < r && d > 0.01) { v.x = k.x + dx / d * r; v.z = k.z + dz / d * r; } }
function moveCam(dt, x, y, z, p) {
  const z0 = z;
  const k = r => 1 - Math.exp(-dt * r), C = G.C, ar = !!C.arena;
  if (title()) { const a = G.me.yaw, f = Sim.fwd(a), r = Sim.rgt(a), s = Math.sin(G.now * 0.35) * 0.35, u = ar ? 1.5 : 0; camera.position.set(x - f[0] * (4 + u * 0.4) + r[0] * (1.0 + s), y + 1.05 + u, z - f[1] * (4 + u * 0.4) + r[1] * (1.0 + s)); camera.lookAt(x + f[0] * 6 + r[0] * 0.55, y + 2.45 - u * 1.55, z + f[1] * 6 + r[1] * 0.55); return; }
  if (G.net && G.net.camera(dt, camera, cam, _w)) return;
  if (G.phase === "end" && G.ok) { if (!cam.orbit) cam.fr = front(x, y, z, cam.yaw, turnTo(x, z), 4, 1.6); cam.orbit = Math.min(1, cam.orbit + dt * 0.7); const e = cam.orbit * cam.orbit * (3 - 2 * cam.orbit), a = cam.yaw + turnTo(x, z) * e * cam.fr, d = 5.2 - 1.2 * e, f = Sim.fwd(a), r = Sim.rgt(a); _t.set(x - f[0] * d, y + 2.9 - 1.3 * e, z - f[1] * d); _l.set(x + r[0] * 1.25 * e, y + 1.1 - 0.1 * e, z + r[1] * 1.25 * e); cam.pos.lerp(_t, k(9)); cam.look.lerp(_l, k(9)); camera.position.copy(cam.pos); away(camera.position); camera.lookAt(cam.look); return; }
  if (C.mode !== "race" && C.mode !== "free" && p.dead && (p.stT > 0.9 || G.pl.stop)) { const a = G.now * 0.12, V = C.view || { R: C.R * 2.1, y: 3, look: -8 }; _t.set(Math.sin(a) * V.R, V.y, Math.cos(a) * V.R); _l.set(0, V.look, 0); cam.pos.lerp(_t, k(2.2)); cam.look.lerp(_l, k(3)); camera.position.copy(cam.pos); camera.lookAt(cam.look); return; }   // 落ちたあとは、床の全体を外からながめる
  cam.orbit = 0; cam.idle += dt; const sp = Math.hypot(p.vx, p.vz), out = p.st === "out"; let slope = 0;
  if (C.camA !== undefined) {   // 向きが決まっているステージ: 指で回したあとは、もとの向きへもどる
    camS(dt, p.s, sp); if (cam.cut && !out) { cam.k = 0; cam.base = C.camA; } cam.base = C.camA; if (IN.cid === null && cam.idle > 0.9 && sp > 2 && pad.view.auto) { cam.off *= 1 - k(1.8); cam.pit *= 1 - k(1.8); }
  } else if (ar) {   // 広場と消える床: 横へ走ると、その方向へゆっくり回る
    if (cam.cut) { cam.base = p.yaw; cam.off = 0; } cam.base += cam.off; cam.off = 0; if (IN.cid === null && cam.idle > 0.7 && sp > 2 && !out && pad.view.auto) { const r = Sim.rgt(cam.base); cam.base -= clamp((p.vx * r[0] + p.vz * r[1]) * 0.17, -1.25, 1.25) * dt; }
  } else {
    const ci = C.camIn && !out ? C.camIn(p) : null; if (C.camIn && !out) { cam.sh = cam.cut ? +!!ci : clamp((cam.sh || 0) + (ci ? 1.4 : -1.4) * dt, 0, 1); if (ci) cam.shot = ci.shot; }   // 迷路の中など、ここだけ見方を変える所（ゆっくり切りかえる）
    camS(dt, p.s, sp); const g = ci || lookWay(C, cam.s, x, z); if (cam.cut) cam.k = g.k || 0; slope = cam.k += ((g.k || 0) - cam.k) * k(5); if (IN.cid === null && cam.idle > 0.9 && sp > 2 && pad.view.auto) { cam.off *= 1 - k(1.8); cam.pit *= 1 - k(1.8); }
    if (cam.cut && !out) cam.base = g.a; cam.base += clamp(wrap(g.a - cam.base) * k(4), -2.4 * dt, 2.4 * dt);
  }
  cam.yaw = cam.base + cam.off;
  const f = Sim.fwd(cam.yaw), up = clamp(slope, -0.3, 0.3) * Math.cos(cam.off); camY(dt, y, p, ar, out); if (out) cam.y = Math.max(cam.y, cam.fy ?? y); else cam.fy = y;
  // 標準の場所（後ろ B・上 U）を、キャラの高さ py を中心に、設定（高さ el・遠さ dist）と指の分（pit）だけ動かす
  const B = ar ? 6.6 : 5.5, py = ar ? 0.5 : 1.05, U = ar ? 4 : 1.85, e0 = Math.atan2(U, B), V = pad.view; let el = clamp(e0 + V.el + cam.pit, 0.04, 1.36); cam.pit = el - e0 - V.el; let r = Math.hypot(B, U) * V.dist;
  if ((C.roof && !(y < 1.5 && z < -7)) || (C.kind === "floor" && y < C.lv[0].y - 1.5)) r = Math.min(r, (C.roof || 5.4) / Math.sin(el));   // 上の階の床にカメラがめりこまないように（見ている相手にも効くよう、高さで決める）
  const sh = C.shot || (C.camIn && cam.sh > 0 && cam.shot), sk = C.shot ? 1 : sh ? cam.sh * cam.sh * (3 - 2 * cam.sh) : 0; if (sh) { el = Math.max(0.04, el + sh.el * sk); r *= 1 + (sh.d - 1) * sk; } if (C.camMax) r = Math.min(r, C.camMax(x, z, G.t));
  const dist = r * Math.cos(el), k2 = Math.cos(el) / Math.cos(e0) * V.dist, look = (ar ? 2.2 : 3) * k2; _t.set(x - f[0] * dist, cam.y + Math.max(0.5, py + r * Math.sin(el) - up * 1.6), z - f[1] * dist); _l.set(x + f[0] * look, cam.y + py + up * 5.2 * k2 + (sh ? sh.up * sk : 0), z + f[1] * look);
  if (!ar && !C.noLift) { const g = Sim.floorAt(C, _t.x, _t.z, Math.min(_t.y + (p.sf && p.sf.whl ? 1 : 3), y + 1.4 + dist * 0.62), 0), n = g && !g.q.whl && !g.q.fan ? Math.max(0, g.h + 0.7 - _t.y) : 0, l = cam.lf || 0; cam.lf = cam.cut ? n : l + clamp(n - l, -9 * dt, 9 * dt); _t.y += cam.lf; }   // 坂にもぐらない。動く足場では持ち上げず、急に上げ下げもしない
  { const z = cam.zp = cam.cut ? 0 : (cam.zp || 0) + ((p.st === "zip" ? 1 : 0) - (cam.zp || 0)) * k(4); if (z > 0.01) { const r = Sim.rgt(cam.yaw); _t.x += r[0] * 2.3 * z; _t.z += r[1] * 2.3 * z; _t.y += 0.5 * z; } }   // ロープの間は、ななめ後ろから見る（ロープが目の前に来ないように）
  { const to = p.flat === 1 && p.st === "tumble" ? 1 : 0, z = cam.fz = cam.cut ? 0 : (cam.fz || 0) + (to - (cam.fz || 0)) * k(to ? 12 : 3.5); if (z > 0.01) { _t.x -= f[0] * 1.7 * z; _t.z -= f[1] * 1.7 * z; _t.y += 0.9 * z; _l.x += (x - _l.x) * 0.6 * z; _l.y += (y + 0.5 - _l.y) * 0.6 * z; _l.z += (z0 - _l.z) * 0.6 * z; } }   // ぺちゃんこの間は少し引いて、寝ている姿が画面に入るようにする
  if (out) { _t.copy(cam.pos); _l.set(x, C.kind === "plaza" ? Math.max(y, cam.fy ?? y) + 0.5 : y + 0.5, z); }
  if (p.wat != null && _t.y < p.wat + 2.1) _t.y = p.wat + 2.1;   // 泳いでいるときは、水の上から見る
  if (C.camLow) { const y = C.camLow(G.t); if (_t.y < y) _t.y = y; if (cam.pos.y < y) cam.pos.y = y; }   // スライムの中に入らない
  if (cam.cut) { cam.pos.copy(_t); cam.look.copy(_l); cam.cut = false; } else { cam.pos.lerp(_t, k(16)); cam.look.lerp(_l, k(out ? 5 : 18)); }
  camera.position.copy(cam.pos); away(camera.position); cam.shake = Math.max(0, cam.shake - dt); if (cam.shake > 0) { const s = cam.shake * 0.5; camera.position.x += Math.sin(G.now * 71) * s * 0.4; camera.position.y += Math.sin(G.now * 93) * s * 0.4; } camera.lookAt(cam.look);
}

// ---------- 描く ----------
let nowLv = -1, _w = null;
function render(dt) {
  if (!G.pl || !G.actor) return; const pl = G.pl, p = G.me, a = G.phase === "home" ? 1 : pl.acc / DT; let x = pl.prev.x + (p.x - pl.prev.x) * a, z = pl.prev.z + (p.z - pl.prev.z) * a, y = pl.prev.y + (p.y - pl.prev.y) * a; const cdt = dt; if (G.paused && !G.net) dt = 0; G.now += dt;
  if (p.st === "out") { const t = Math.min(p.stT, 1.4); y = p.y + p.vy * t - 11 * t * t; }
  const yaw = title() ? p.yaw + Math.PI - 0.42 : pl.prev.yaw + wrap(p.yaw - pl.prev.yaw) * a; if (G.phase === "end" && G.ok) { p.yaw += wrap(cam.yaw + turnTo(p.x, p.z) + Math.PI - 0.3 - p.yaw) * (1 - Math.exp(-dt * 5)); if (p.ground && G.endT > 0.35 && Math.floor(G.endT / 0.55) !== G.hop) { G.hop = Math.floor(G.endT / 0.55); p.vy = 5; p.ground = false; } }
  const dead = p.dead && p.stT > 2.2; G.actor.g.visible = !dead; if (dead) G.actor.blob.visible = false; else G.actor.update(G.C, p, x, y, z, yaw, dt); for (const e of G.extra) e.draw(a, dt);
  let v = { p, x, y, z }; if (G.net) v = G.net.draw(dt, v); const q = v.p;
  if (!dead && G.phase === "run" && p.ground && p.st === "run" && Math.hypot(p.vx, p.vz) > 5) { G.dust = (G.dust || 0) + dt; if (G.dust > (p.dash > 0 ? 0.04 : 0.17)) { G.dust = 0; bits.puff(x, y, z, 2, p.dash > 0 ? 0.8 : 0.35); } } if (p.st === "slide") bits.puff(x, y, z, 1, 0.8);
  const vt = G.phase === "home" ? G.t : G.t - DT * (1 - a); _w = v; moveCam(pad.on ? cdt : dt, v.x, v.y, v.z, q); G.stage.me = q; G.stage.eye = camera.position; G.stage.bits = bits; G.stage.step = stomp; G.stage.men = G.net ? [q, ...[...G.net.others.values()].map(o => o.p)] : [q]; G.stage.cam = camera; G.stage.puff = puff; G.stage.snd = snd; G.stage.quake = quake; G.stage.update(vt, G.now, dt, p.got); props.sync(G.C, vt, G.now); props.over("me", "shd", !dead && p.sh > 0 && p.st !== "out", x, y + 0.72, z, G.now); { const e = p.em & 15; props.over("me", "emo", !dead && !!e && p.st === "run", x, y + 1.95, z, G.now, e); } props.over("me", "bal", p.st === "bal", x, y + 1.5, z, G.now); bits.update(dt); domes.day.position.copy(camera.position); domes.dusk.position.copy(camera.position); domes.storm.position.copy(camera.position); domes.own.position.copy(camera.position);
  sun.position.set(v.x + 5, v.y + 22, v.z - 7); sun.target.position.set(v.x, v.y, v.z + 2);
  signTick(vt); if (G.C.mode === "race") { const [px, py] = progPt(p.s), i = $("progI").style; i.left = (px * 100).toFixed(1) + "%"; i.top = (py * 100).toFixed(1) + "%"; } else if (G.C.kind === "floor") { const l = p.dead ? -1 : p.lv; if (l !== nowLv && !G.net) { nowLv = l; [...$("floors").children].forEach((e, i) => { e.innerHTML = i === l ? `<i style="background:#f0503c"></i>` : ""; }); } }
  const fd = $("fade").style; if (+fd.opacity > 0) fd.opacity = Math.max(0, fd.opacity - dt * 3.2);
  camera.updateMatrixWorld(); _t.set(v.x, v.y + 0.7, v.z).applyMatrix4(camera.matrixWorldInverse); const zz = -_t.z; _t.applyMatrix4(camera.projectionMatrix); SEE.value.set(_t.x * camera.aspect, _t.y, G.phase === "run" || pad.on ? zz - 0.7 : -1, camera.aspect);
  if (Q.low) renderer.shadowMap.needsUpdate = ++Q.k % 2 === 0; renderer.render(scene, camera);
}
// 動きの軽さ（?fps=1 のときだけ表示。測定用）
const STAT = { a: [], last: 0, reset() { this.a = []; }, add(dt) { if (!QS.has("fps")) return; this.a.push(dt); this.last += dt; if (this.last < 0.5) return; this.last = 0; const s = [...this.a].sort((x, y) => y - x), avg = s.reduce((x, y) => x + y, 0) / s.length, lo = s[Math.floor(s.length * 0.01)] || avg, r = renderer.info.render, now = this.a.slice(-30), n = now.reduce((x, y) => x + y, 0) / now.length; $("fps").hidden = false; $("fps").textContent = `今 ${(1 / n).toFixed(0)}  平均 ${(1 / avg).toFixed(0)}  重いとき ${(1 / lo).toFixed(0)} fps\n細かさ ${Q.pr.toFixed(2)}/${Q.max.toFixed(2)}  三角形 ${(r.triangles / 1000).toFixed(0)}千  描画 ${r.calls}回  人数 ${1 + G.extra.length}`; } };
let last = 0; function frame(now) { requestAnimationFrame(frame); const raw = (now - last) / 1000, dt = Math.min(0.1, raw); last = now; if (window.__hold) { render(0); return; } advance(dt); render(dt); if (G.phase === "run" && !G.paused && raw < 0.5) { autoQuality(raw); STAT.add(raw); } }

const X = { pad, setAvatar, G, IN, cam, camera, Sim, scene, Actor, QS, THREE, renderer, advance, render, tick, startRun, goHome, big, show, $, store, Sfx, SE, audio, avSrc, myAv, validAv, letGo, readInput, setPause, enter, useStage, clock, bits, props, progPt: s => progPt(s), STAT, Q, KINDS, LOOK, touchUI: () => touchUI, money, yen, emoOpen, away, front };
(async () => {
  resize(); try { await Promise.race([Promise.all([document.fonts.load('92px "Dela Gothic One"', "STARTGOAL123位人点のこり終了！お店出口高級伝説宇宙つぎステージ" + Object.values(KINDS).join("")), document.fonts.load('900 40px "M PLUS Rounded 1c"', "あおぼえて雪玉右左へ発射残落" + Object.values(STAGES).map(s => s.how).join(""))]), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
  if (QS.has("party")) { const { online } = await import("./online.js"); if (!await online(X)) { await setAvatar(myAv()); goHome(); show("load", false); } } else { await setAvatar(myAv()); goHome(); show("load", false); }
  if (QS.has("dbg") || QS.has("crowd")) { const D = await import("./dev.js"); await D.setup(X); }
  requestAnimationFrame(t => { last = t; frame(t); }); document.title = "障害物レース（仮）";
})().catch(e => { $("load").hidden = false; $("load").textContent = "読みこめませんでした。通信を確認して、もう一度開いてください"; console.error(e); });

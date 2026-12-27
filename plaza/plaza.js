// 広場（オンラインの待合い）2026-12-23: 自分のキャラで歩いて、遊びたいゲームの台の前で投票する。
// 通信とパーティの管理は ../index.html、投票の判定は vote.js（ホストだけ）。ここは画面・操作・表示。
import * as THREE from "three";
import { World } from "./world.js";
import { Actor, Track, emo } from "./actor.js";
import { clamp, wrap, mix, TAU } from "./kit.js";
const esc = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
const V = (d, w = 2.4) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const IC = {
  menu: V('<path d="M4 6.500h16M4 12h16M4 17.500h16"/>', 3), x: V('<path d="M6 6l12 12M18 6L6 18"/>', 3),
  snd: V('<path d="M3 9.200h4l5.200-4.400v14.400L7 14.800H3z" fill="currentColor"/><path d="M15.800 9q2.400 3 0 6M18.600 6.400q4.600 5.600 0 11.200"/>'), mute: V('<path d="M3 9.200h4l5.200-4.400v14.400L7 14.800H3z" fill="currentColor"/><path d="M16 9l5.400 6M21.400 9L16 15"/>'),
  flip: V('<rect x="8" y="4.500" width="8" height="15" rx="1.800"/><path d="M4.600 13.500V6.400M2.400 8.800l2.200-2.600 2.200 2.600M19.400 10.500v7.100M17.200 15.200l2.200 2.600 2.200-2.600"/>', 2.1),
  crown: V('<path d="M3.500 8l4.300 3.600L12 5l4.200 6.600L20.500 8 19 18.500H5z" fill="currentColor"/>'), ok: V('<path d="M5 12.500l4.500 4.500L19 7.500"/>', 4), wait: V('<path d="M6.500 12h.01M12 12h.01M17.500 12h.01"/>', 4), eye: V('<path d="M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.200" fill="currentColor"/>', 2.4),
  emo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8.300 14.200q3.700 3.900 7.400 0"/><path d="M9 9.300v.6M15 9.300v.6" stroke-width="2.800"/></svg>',
};
const pad2 = n => String(n).padStart(2, "0"), avSrc = (i, ex) => `avatars/a${pad2(i)}${ex ? "_" + ex : ""}.png`;
const SPEED = 5.4, SEND = 66;

// X = { root, games:[{key,name,html}], me(), members(), pos(a), vote(key|null), force(key), menu(), Sfx }
export async function createPlaza(X) {
  const root = X.root, coarse = matchMedia("(pointer: coarse)").matches, el = (h, p = root) => { const d = document.createElement("div"); d.innerHTML = h.trim(); const e = d.firstChild; p.appendChild(e); return e; };
  const cover = root.querySelector(".pz-cover"), canvas = document.createElement("canvas"); canvas.className = "pz-c"; root.prepend(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: !!X.dbg });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(44, 2, 0.3, 700); scene.fog = new THREE.Fog(0xc98a94, 46, 190);
  scene.add(new THREE.HemisphereLight(0xfff0f2, 0xb98a92, 2.05)); const sun = new THREE.DirectionalLight(0xffd6a8, 1.75); sun.position.set(-15, 21, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.06; Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 19, bottom: -19, near: 1, far: 60 }); scene.add(sun);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  try { await Promise.race([Promise.all([document.fonts.load('900 60px "M PLUS Rounded 1c"', X.games.map(g => g.name).join("") + "you know games"), document.fonts.ready]), new Promise(r => setTimeout(r, 1800))]); } catch (e) {}
  for (const g of X.games) { g.icon = null; if (/<svg/.test(g.html)) { const im = new Image(); im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(g.html.trim().replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"')); try { await im.decode(); g.icon = im; } catch (e) {} } }
  const world = new World(scene, X.games), nameOf = k => (X.games.find(g => g.key === k) || {}).name || "", icOf = k => `<div class="ic">${(X.games.find(g => g.key === k) || { html: "" }).html}</div>`;

  // ---------- 画面の部品 ----------
  const touch = el('<div class="pz-touch"></div>'), labs = el('<div class="pz-labs"></div>'), stk = el('<div class="pz-stk idle"><i></i></div>'), knob = stk.firstChild;
  const L = el('<div class="pz-l"></div>'), menuB = el(`<button class="gb" aria-label="メニュー">${IC.menu}</button>`, L), who = el('<div class="pz-who"></div>', L), R = el('<div class="pz-r"></div>'), sndB = el('<button class="gb" aria-label="音" data-nosfx></button>', R), flipB = el(`<button class="gb" aria-label="上下反対">${IC.flip}</button>`, R), hostB = el(`<button class="gb pz-host" hidden>${IC.crown}ゲームを決める</button>`, R);
  const note = el('<div class="pz-note" hidden></div>'), voteB = el('<button class="pz-vote" data-nosfx hidden></button>'), emoB = el(`<button class="pz-emo" aria-label="エモート">${IC.emo}</button>`), emos = el('<div class="pz-emos" hidden></div>'), big = el('<div class="pz-big" hidden></div>'), pick = el('<div class="pz-pick" hidden></div>');
  const Sfx = () => window.YkgSfx, se = (k, ...a) => { const s = Sfx(); if (s && s[k]) try { s[k](...a); } catch (e) {} };
  const drawSnd = () => { sndB.innerHTML = Sfx() && Sfx().muted ? IC.mute : IC.snd; }; drawSnd(); if (Sfx()) Sfx().onChange(drawSnd); sndB.onclick = () => { if (Sfx()) Sfx().toggle(); };

  // ---------- 画面の向き（バイクバトルなどと同じ: スマホが縦のときは 90° 回す） ----------
  let W = 1, H = 1, rotOn = false, rotDir = +(store.get("ykg-plaza-rotdir") || 1) === -1 ? -1 : 1, open = false;
  const zoomed = () => { const v = window.visualViewport; return !!v && Math.abs(v.scale - 1) > 0.01; }, scrW = () => zoomed() ? Math.round(visualViewport.width * visualViewport.scale) : innerWidth, scrH = () => zoomed() ? Math.round(visualViewport.height * visualViewport.scale) : innerHeight;
  const typing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA)$/.test(a.tagName); };   // 文字の入力中はキーボードで画面の高さが変わるので、向きを決め直さない
  const Q = { max: Math.min(devicePixelRatio || 1, 2), pr: 0, sum: 0, n: 0, hold: 1.5 }; Q.pr = Q.max;
  function resize() {
    const sw = scrW(), sh = scrH(), c = root.classList, D = document.documentElement.classList; rotOn = sh > sw; W = rotOn ? sh : sw; H = rotOn ? sw : sh; root.style.width = W + "px"; root.style.height = H + "px"; root.style.transform = !rotOn ? "" : rotDir === 1 ? "rotate(90deg) translateY(-100%)" : "rotate(-90deg) translateX(-100%)";
    c.toggle("rd1", rotOn && rotDir === 1); c.toggle("rdm1", rotOn && rotDir !== 1); D.toggle("pz-rot", rotOn); D.toggle("pz-rotm", rotOn && rotDir !== 1); flipB.hidden = !rotOn; renderer.setPixelRatio(Q.pr); renderer.setSize(W, H, false); camera.aspect = W / H; restStick(); fitWho();
  }
  // 右のボタンにかからないように、顔の間隔を空いている幅に合わせる（多いときは重ねる）
  function fitWho() { const n = who.children.length; if (n < 2 || !R.offsetWidth || !who.offsetWidth) return; who.style.setProperty("--step", clamp((R.offsetLeft - L.offsetLeft - who.offsetLeft - 8 - 14 - 34) / (n - 1), 11, n > 5 ? 32 : 37).toFixed(1) + "px"); }
  if (document.fonts) document.fonts.ready.then(() => fitWho());
  const toLocal = e => !rotOn ? { x: e.clientX, y: e.clientY } : rotDir === 1 ? { x: e.clientY, y: H - e.clientX } : { x: W - e.clientY, y: e.clientX };
  flipB.onclick = () => { rotDir = -rotDir; store.set("ykg-plaza-rotdir", String(rotDir)); letGo(); resize(); };
  let lw = 0, lh = 0; function afterTurn() { if (!open || typing()) return; try { if (!zoomed() && (scrollX || scrollY)) scrollTo(0, 0); } catch (e) {} const sw = scrW(), sh = scrH(); if (sw !== lw || sh !== lh) { lw = sw; lh = sh; letGo(); resize(); } }
  for (const n of ["orientationchange", "resize"]) addEventListener(n, () => { afterTurn(); setTimeout(afterTurn, 150); setTimeout(afterTurn, 600); }); if (window.visualViewport) visualViewport.addEventListener("resize", () => setTimeout(afterTurn, 50)); setInterval(afterTurn, 700); document.addEventListener("focusout", () => setTimeout(afterTurn, 250));
  { const stop = e => { if (open && e.cancelable && !(window.visualViewport && visualViewport.scale > 1.01)) e.preventDefault(); }; for (const n of ["gesturestart", "gesturechange"]) document.addEventListener(n, stop, { passive: false }); document.addEventListener("touchmove", e => { if (e.touches.length > 1 && e.scale !== 1) stop(e); }, { passive: false }); let le = 0; document.addEventListener("touchend", e => { const n = performance.now(), t = e.target; if (n - le < 350 && t && t.closest && t.closest(".pz-touch,.pz-emo,.pz-vote,.pz-emos")) stop(e); le = n; }, { passive: false }); root.addEventListener("contextmenu", e => e.preventDefault()); }

  // 画面を回しているときは、指の向きと中身の向きがずれてブラウザのスクロールが効かない。メニューとゲーム選びは、ここで動かす
  { const SC = { id: null, el: null, y: 0, on: false, v: 0, t: 0, raf: 0 }, end = () => { SC.id = null; SC.on = false; };
    root.addEventListener("pointerdown", e => { cancelAnimationFrame(SC.raf); if (!rotOn || !e.isPrimary || e.pointerType === "mouse") return; const b = e.target.closest(".sheet, .pz-pick > div"); end(); if (!b || b.scrollHeight <= b.clientHeight + 1) return; SC.id = e.pointerId; SC.el = b; SC.y = toLocal(e).y; SC.v = 0; SC.t = performance.now(); }, true);
    root.addEventListener("pointermove", e => { if (e.pointerId !== SC.id) return; const y = toLocal(e).y, d = SC.y - y, n = performance.now(); if (!SC.on) { if (Math.abs(d) < 7) return; SC.on = true; try { SC.el.setPointerCapture(e.pointerId); } catch (x) {} } else SC.v = mix(SC.v, d / Math.max(4, n - SC.t), 0.5); SC.el.scrollTop += d; SC.y = y; SC.t = n; }, true);
    root.addEventListener("pointercancel", e => { if (e.pointerId === SC.id) end(); }, true);
    root.addEventListener("pointerup", e => { if (e.pointerId !== SC.id) return; const b = SC.el, go = SC.on && performance.now() - SC.t < 90; let v = SC.v, l = performance.now(), y = b.scrollTop; end(); if (!go) return; const f = t => { const dt = Math.min(40, Math.max(0, t - l)); l = t; v *= Math.exp(-dt / 260); y += v * dt; b.scrollTop = y; if (Math.abs(v) > 0.02 && y > 0 && y < b.scrollHeight - b.clientHeight) SC.raf = requestAnimationFrame(f); }; SC.raf = requestAnimationFrame(f); }, true); }

  // ---------- 操作: 左半分をなぞる（スティック） / 矢印・WASD ----------
  // スティックの中心は、最初に触った位置のまま動かさない（指が離れても追いかけない。2026-12-24）
  const IN = { id: null, ox: 0, oy: 0, x: 0, y: 0, keys: new Set(), tch: coarse }, SR = 46;
  const atStk = (x, y, kx = 0, ky = 0) => { stk.style.transform = `translate(${x}px,${y}px)`; knob.style.transform = `translate(${kx}px,${ky}px)`; };
  function restStick() { if (IN.id !== null) return; stk.className = "pz-stk idle"; stk.hidden = !IN.tch || !!D; atStk(Math.max(96, W * 0.13), H - 92); }
  function letGo() { IN.id = null; IN.x = IN.y = 0; IN.keys.clear(); restStick(); }
  const busy = () => !pick.hidden || (X.sheet && !X.sheet.hidden && X.sheet.parentNode === root);
  function startStick(id, p) { IN.id = id; IN.ox = p.x; IN.oy = p.y; IN.x = IN.y = 0; stk.hidden = false; stk.className = "pz-stk"; atStk(p.x, p.y); }
  function moveStick(p) { let dx = p.x - IN.ox, dy = p.y - IN.oy; const l = Math.hypot(dx, dy); if (l > SR) { dx *= SR / l; dy *= SR / l; } atStk(IN.ox, IN.oy, dx, dy); const d = Math.hypot(dx, dy), k = clamp((d / SR - 0.14) / 0.6, 0, 1); IN.x = d ? dx / d * k : 0; IN.y = d ? -dy / d * k : 0; }
  function endStick(id) { if (id === IN.id) { IN.id = null; IN.x = IN.y = 0; restStick(); } }
  // 2026-12-27: スティックが固まるのを直した。前は「指を離した」の知らせ（pointerup）が届かないと、歩き続けて、新しくさわっても効かなかった。
  // 指は touch のイベントで動かす。touch は毎回「今さわっている指の全部」が届くので、もう無い指に気づける。マウスとペンは今までどおり pointer
  const TOUCH = "ontouchstart" in window, fingers = new Map();   // 今、左がわにさわっている指: 番号 → { sx, sy: さわり始め, x, y: 今（どちらも本当の画面の座標）, off: アプリを切り替えたので、次の知らせが来るまで休み, done: 抽選が始まったので、離すまで使わない }
  // さわっている指があれば、つなぐ。毎コマ見るので、押したまま画面の大きさが変わったとき・メニューを閉じたときも、同じ指で続けられる
  function holdFinger() { if (IN.id !== null || !fingers.size || !open || busy()) return; let k = null, f = null; for (const [i, v] of fingers) if (!v.off && !v.done) { k = i; f = v; } if (!f) return; IN.tch = true; startStick("t" + k, toLocal({ clientX: f.sx, clientY: f.sy })); moveStick(toLocal({ clientX: f.x, clientY: f.y })); }
  function loseFinger(k) { if (fingers.delete(k)) endStick("t" + k); }
  function onTouch(e) {
    if (!open) return; const touches = Array.from(e.touches), changed = Array.from(e.changedTouches);   // 指の一覧は、機種によってそのままくり返せないので、配列に直す
    if (e.type === "touchstart") for (const t of changed) loseFinger(t.identifier);   // 番号は使い回される。前の指の「離した」が届いていなくても、新しい指として数える
    const now = new Set(touches.map(t => t.identifier)); for (const k of [...fingers.keys()]) if (!now.has(k)) loseFinger(k);
    for (const t of touches) { let f = fingers.get(t.identifier); if (!f) { if (t.target !== touch || e.type !== "touchstart" || toLocal(t).x > W * 0.56) continue; fingers.set(t.identifier, f = { sx: t.clientX, sy: t.clientY }); } f.x = t.clientX; f.y = t.clientY; f.off = false; if (IN.id === "t" + t.identifier) moveStick(toLocal(t)); }
    holdFinger();
  }
  if (TOUCH) for (const n of ["touchstart", "touchmove", "touchend", "touchcancel"]) document.addEventListener(n, onTouch, { capture: true, passive: true });
  function dropFingers() { for (const f of fingers.values()) f.off = true; letGo(); }   // ほかのアプリに切り替えたときは、全部離したことにする（指がまだあれば、次に動いたときにつなぎ直す）
  touch.addEventListener("pointerdown", e => { IN.tch = e.pointerType !== "mouse"; closeEmos(); if (e.isPrimary && typeof IN.id === "number") endStick(IN.id); const p = toLocal(e); if (IN.id !== null || p.x > W * 0.56 || busy() || (TOUCH && e.pointerType === "touch")) { restStick(); return; } startStick(e.pointerId, p); try { touch.setPointerCapture(e.pointerId); } catch (x) {} });
  touch.addEventListener("pointermove", e => { if (e.pointerId !== IN.id) return; if (e.pointerType === "mouse" && !e.buttons) endStick(e.pointerId); else moveStick(toLocal(e)); });
  for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) touch.addEventListener(n, e => endStick(e.pointerId));
  // 遊んでいる最中のボタンは、触れた時点で反応させる（スティックを押したままだと click が来ないことがある）
  const press = (b, f) => { b.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); f(e); }); b.addEventListener("click", e => { if (!e.detail) f(e); }); };
  addEventListener("keydown", e => { if (!open || typing() || e.ctrlKey || e.metaKey || e.altKey) return; const c = e.code; if (c === "Escape") { if (!pick.hidden) pick.hidden = true; else if (X.sheet && !X.sheet.hidden) X.menu(false); else if (!emos.hidden) closeEmos(); else X.menu(true); return; } if (busy()) return; if (c.startsWith("Arrow") || c === "Space" || c === "Enter") e.preventDefault(); if (IN.tch) { IN.tch = false; restStick(); } if (e.repeat) return; IN.keys.add(c); if (c === "Space" || c === "Enter") { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); doVote(); } if (c === "KeyE") toggleEmos(); if (/^Digit\d$/.test(c)) emote(+c[5] || 10); });
  addEventListener("keyup", e => IN.keys.delete(e.code)); addEventListener("blur", dropFingers); addEventListener("pagehide", dropFingers); document.addEventListener("visibilitychange", () => { if (document.hidden) dropFingers(); });
  function stick() { holdFinger(); const K = IN.keys, h = (...a) => a.some(k => K.has(k)) ? 1 : 0; if (IN.id !== null) return [IN.x, IN.y]; let x = h("KeyD", "ArrowRight") - h("KeyA", "ArrowLeft"), y = h("KeyW", "ArrowUp") - h("KeyS", "ArrowDown"); const l = Math.hypot(x, y); return l > 1 ? [x / l, y / l] : [x, y]; }

  // ---------- 自分 ----------
  const me = { x: 0, z: 5, vx: 0, vz: 0, yaw: Math.PI, e: 0, n: 0, et: 0, act: null, av: -1, key: "" }; let near = null;
  function spawn() { const id = X.me().id || 0; for (let i = 0; i < 12; i++) { const k = (id + i * 3) % 7, x = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 1.35, z = 4.7 + (k % 2) * 0.9 + (id % 14 > 6 ? 1.6 : 0); if (world.free(x, z)) { me.x = x; me.z = z; break; } } me.yaw = Math.PI; me.vx = me.vz = 0; me.e = 0; cam.cut = true; }
  function emote(k) { closeEmos(); const E = emo(k); if (!E) return; if (me.e === k && !E.ms) { me.e = 0; return; } me.e = k; me.n = (me.n + 1) % 100; me.et = 0; window.YkgEmote.play(k); }
  function doVote() { if (!near || D || busy() || X.me().spec) return; const mine = X.me().v; if (mine === near.key) { X.vote(null); se("cancel"); } else { X.vote(near.key); se("coin"); const s = Sfx(); if (s) s.vibrate(25); } }
  press(voteB, doVote);
  function drawEmos() { const a = Math.max(0, X.me().av); emos.innerHTML = window.YkgEmote ? YkgEmote.LIST.map((e, i) => e ? `<button data-e="${i}" data-nosfx aria-label="${e.n}">${i < 3 ? `<img src="${avSrc(a, e.face)}" alt="">` : e.ic}</button>` : "").join("") : ""; }
  function closeEmos() { emos.hidden = true; emoB.classList.remove("on"); }
  if (window.YkgEmote) YkgEmote.sound(); else emoB.hidden = true;
  function toggleEmos() { if (!emos.hidden) return closeEmos(); if (!window.YkgEmote) return; drawEmos(); emos.hidden = false; emoB.classList.add("on"); }
  press(emoB, () => { if (!busy()) toggleEmos(); }); emos.addEventListener("pointerdown", e => { const b = e.target.closest("button"); if (b) { e.preventDefault(); emote(+b.dataset.e); } });
  menuB.onclick = () => { letGo(); closeEmos(); X.menu(true); };
  hostB.onclick = () => { letGo(); closeEmos(); pick.innerHTML = `<div><h2>このゲームで遊ぶ</h2><button class="x" aria-label="とじる">${IC.x}</button><div class="g">${X.games.map(g => `<button data-k="${esc(g.key)}">${icOf(g.key)}<span>${(g.label || esc(g.name)).replace("陣取り", "<wbr>陣取り")}</span></button>`).join("")}</div></div>`; pick.hidden = false; };
  pick.addEventListener("click", e => { const b = e.target.closest("[data-k]"); if (b) { pick.hidden = true; X.force(b.dataset.k); } else if (e.target === pick || e.target.closest(".x")) pick.hidden = true; });

  // ---------- みんな ----------
  const others = new Map(), chips = new Map(); let voted = new Set(), sig = "", names = null;
  const label = isMe => { const d = document.createElement("div"); d.className = "lab" + (isMe ? " me" : ""); d.innerHTML = '<div class="bub" hidden></div><b></b>'; labs.appendChild(d); return { d, b: d.lastChild, bub: d.firstChild, k: "", bk: "" }; }, myLab = label(true);
  const setLab = (l, m) => { const k = m.name + (m.v ? 1 : 0) + (m.away ? 1 : 0); if (k === l.k) return; l.k = k; l.b.textContent = m.name; l.d.classList.toggle("voted", !!m.v); l.d.classList.toggle("away", !!m.away); };
  const setBub = (l, e, n, av) => { const k = e ? e + "_" + n : ""; if (k === l.bk) return; l.bk = k; l.bub.hidden = !e; if (!e) return; const E = emo(e); if (!E) { l.bub.hidden = true; return; } l.bub.innerHTML = e < 3 ? `<img src="${avSrc(av, E.face)}" alt="">` : E.ic; l.bub.style.animation = "none"; void l.bub.offsetWidth; l.bub.style.animation = ""; };
  const dress = async (o, av) => { if (o.av === av) return; o.av = av; const seq = o.seq = (o.seq || 0) + 1; let a; try { a = await Actor.make(av, scene); } catch (e) { return; } if (o.seq !== seq || o.gone) { a.dispose(); return; } if (o.act) o.act.dispose(); o.act = a; };
  function sync() {
    const m = X.me(), list = X.members(), s = JSON.stringify([m, list]); if (s === sig) return; sig = s; root.classList.toggle("host", !!m.host); hostB.hidden = !m.host; dress(me, m.av); setLab(myLab, m); if (!emos.hidden) drawEmos();
    const ids = new Set(); for (const p of list) { if (p.id == null || p.id === m.id || !p.pz) continue; ids.add(p.id); let o = others.get(p.id); if (!o) { o = { id: p.id, tr: new Track(), lab: label(false), av: -1, act: null, fade: 0 }; others.set(p.id, o); } o.m = p; dress(o, p.av); setLab(o.lab, p); }
    for (const [id, o] of others) if (!ids.has(id)) { o.gone = true; if (o.act) o.act.dispose(); o.lab.d.remove(); others.delete(id); }
    const nm = new Set(list.map(p => p.id)); if (names && list.length) { if ([...nm].some(i => !names.has(i))) se("join"); else if ([...names].some(i => !nm.has(i))) se("leave"); } names = list.length ? nm : names;
    who.innerHTML = list.map(p => `<span class="${p.v ? "ok" : ""}${p.away ? " away" : ""}"><img src="${avSrc(clamp(p.av | 0, 0, 24))}" alt=""><i>${p.spec ? IC.eye : p.v ? IC.ok : IC.wait}</i></span>`).join(""); who.hidden = !list.length; fitWho();
    // 台ごとの、投票した人の顔
    const by = new Map(); for (const p of list) if (p.v && !p.spec) (by.get(p.v) || by.set(p.v, []).get(p.v)).push(p.av); voted = new Set(by.keys());
    for (const [k, c] of chips) if (!by.has(k)) { c.d.remove(); chips.delete(k); } for (const [k, a] of by) { let c = chips.get(k); if (!c) { const st = world.stands.find(q => q.key === k); if (!st) continue; c = { d: el('<div class="vc"></div>', labs), st, k: "" }; chips.set(k, c); } const j = a.join(); if (c.k !== j) { c.k = j; c.d.innerHTML = a.map(i => `<img src="${avSrc(i)}" alt="">`).join(""); } }
    drawVote(true); notes();
  }
  let vk = ""; function drawVote(f) { const m = X.me(), show = near && !D && !m.spec && !X.netNote(), k = show ? near.key + (m.v === near.key) : ""; if (k === vk && !f) return; const same = k === vk; vk = k; voteB.hidden = !show; if (!show || same) return; const on = m.v === near.key; voteB.className = "pz-vote" + (on ? " done" : ""); voteB.innerHTML = `${icOf(near.key)}<div><small>${on ? "投票ずみ" : "投票する"}</small><b>${esc(near.name)}</b></div>`; }
  function notes() { const n = X.netNote(), l = X.members().filter(p => !p.away), t = n || (l.length < 2 && X.me().host ? "友だちを待っています" : ""); note.hidden = !t || !!D; if (note.textContent !== t) note.textContent = t; }

  // ---------- 抽選 ----------
  let D = null; const conf = []; const cm = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.13, 0.2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 110), cd = new THREE.Object3D(); cm.count = 0; cm.frustumCulled = false; scene.add(cm); { const c = new THREE.Color(); for (let i = 0; i < 110; i++) cm.setColorAt(i, c.set([0xffc83a, 0xff7a92, 0x6fd3e0, 0xfff3df, 0x9b8cf0][i % 5])); }
  function confetti(s) { conf.length = 0; for (let i = 0; i < 110; i++) { const a = Math.random() * TAU, r = Math.random() * 2.6; conf.push({ x: s.x + s.f[0] * 1.2 + Math.cos(a) * 0.4, y: 1.6, z: s.z + s.f[1] * 1.2 + Math.sin(a) * 0.4, vx: Math.cos(a) * r, vy: 4 + Math.random() * 5, vz: Math.sin(a) * r, a: Math.random() * TAU, w: (Math.random() - 0.5) * 14 }); } cm.count = 110; }
  function draw(m) {
    for (const f of fingers.values()) f.done = true; letGo(); closeEmos(); pick.hidden = true; const ord = k => world.stands.findIndex(s => s.key === k), keys = m.keys.filter(k => ord(k) >= 0).sort((a, b) => ord(a) - ord(b)); if (!keys.length) return; const show = m.force ? 0 : keys.length > 1 ? m.ms - 1250 : 450, n = keys.length, laps = Math.max(2, Math.round(15 / n)), N = n > 1 ? laps * n + keys.indexOf(m.pick) : 0;
    D = { t: 0, m, keys, N, show, step: -1, done: false }; restStick(); if (!m.force) se("turn"); drawVote(true); notes();
  }
  function tickDraw(dt) {
    if (!D) return; D.t += dt * 1000; const { m, keys, N, show } = D, k = show ? clamp((D.t - 350) / (show - 350), 0, 1) : 1, st = N ? Math.min(N, Math.floor(N * Math.pow(k, 1 / 1.9) + 1e-6)) : 0;
    if (st !== D.step && (N || D.t > 250 || !show)) { D.step = st; world.spot(keys[st % keys.length]); if (N) se("tick", st > N - 3); }
    if (!D.done && D.t >= show) { D.done = true; world.spot(m.pick); const s = world.stands.find(q => q.key === m.pick); big.innerHTML = `${icOf(m.pick)}<span>${esc(nameOf(m.pick))}</span>`; big.hidden = false; if (s) confetti(s); se(m.force ? "go" : "win"); }
  }
  function vs(ph) { if (ph === "open" && D) { D = null; world.spot(null); big.hidden = true; drawVote(true); notes(); restStick(); } }
  function go(key) { cover.innerHTML = `${icOf(key)}<span>${esc(nameOf(key))}</span><div class="dots"><i></i><i></i><i></i></div>`; cover.hidden = false; }

  // ---------- カメラ ----------
  const cam = { p: new THREE.Vector3(), l: new THREE.Vector3(), cut: true, over: 0 }, tp = new THREE.Vector3(), tl = new THREE.Vector3(), pv = new THREE.Vector3();
  function camera3(dt) {
    const a = clamp(me.x / 14, -1, 1) * 0.5, s = Math.sin(a), c = Math.cos(a), wide = clamp((W / H - 1.5) / 0.7, 0, 1), d = mix(11.2, 9.6, wide); tl.set(me.x + s * 1.6, 1.75, me.z - c * 1.6); tp.set(me.x - s * d, 5.0, me.z + c * d);
    cam.over += ((D && !(D.m.force) ? 1 : 0) - cam.over) * Math.min(1, dt * 3.4); const o = cam.over; if (o > 0.002) { const z = clamp(2.8 + 16.6 / (0.404 * W / H), 19, 30); tp.lerp(pv.set(0, z * 0.5, z), o); tl.lerp(pv.set(0, 1.2, -3.4), o); } else if (D && D.m.force) { const q = world.stands.find(z => z.key === D.m.pick); if (q) { tl.set(q.x, 1.6, q.z); tp.set(q.x + q.f[0] * 9.5, 4.2, q.z + q.f[1] * 9.5); } }
    const k = cam.cut ? 1 : 1 - Math.exp(-dt * 6.5); cam.cut = false; cam.p.lerp(tp, k); cam.l.lerp(tl, k); camera.position.copy(cam.p); camera.lookAt(cam.l); camera.updateMatrixWorld();
  }
  const fov = () => { camera.fov = 44; camera.updateProjectionMatrix(); };
  const place = (d, x, y, z, k = 1, min = -40) => { pv.set(x, y, z).project(camera); const on = pv.z < 1 && Math.abs(pv.x) < 1.25 && pv.y > -1.3 && pv.y < 1.6; if (d.hidden === on) d.hidden = !on; if (!on) return; const X1 = (pv.x * 0.5 + 0.5) * W, Y1 = Math.max(min, (0.5 - pv.y * 0.5) * H), q = clamp(12.5 / camera.position.distanceTo(tl.set(x, y, z)), 0.62, 1.12) * k; d.style.transform = `translate(${X1.toFixed(1)}px,${Y1.toFixed(1)}px) translate(-50%,-100%) scale(${q.toFixed(3)})`; };

  // ---------- くり返し ----------
  let last = 0, T = 0, sent = 0, sk = "", raf = 0;
  function step(dt) {
    T += dt; let [ix, iy] = busy() || typing() ? [0, 0] : stick(); const a = clamp(me.x / 14, -1, 1) * 0.5, s = Math.sin(a), c = Math.cos(a), [tx, tz] = world.steer(me, (ix * c + iy * s) * SPEED, (ix * s - iy * c) * SPEED), k = Math.min(1, dt * 13); me.vx += (tx - me.vx) * k; me.vz += (tz - me.vz) * k; const ox = me.x, oz = me.z; me.x += me.vx * dt; me.z += me.vz * dt; world.fit(me);
    const mv = Math.hypot(ix, iy); if (mv > 0.05) { me.yaw += wrap(Math.atan2(tx, tz) - me.yaw) * Math.min(1, dt * 13); if (mv > 0.25) me.e = 0; } const sp = mv > 0.05 ? Math.min(Math.hypot(me.vx, me.vz), Math.max(1.2, Math.hypot(me.x - ox, me.z - oz) / Math.max(dt, 1e-3))) : Math.hypot(me.vx, me.vz); me.sp = sp;
    if (me.e) { me.et += dt * 1000; const E = emo(me.e); if (!E || (E.ms && me.et > E.ms)) me.e = 0; } if (me.act) me.act.update(me.x, me.z, me.yaw, sp, me.e, me.n, dt);
    const q = world.near(me.x, me.z); if (q !== near) { near = q; if (q && !D) se("pick"); } drawVote();
    const now = performance.now(); for (const o of others.values()) { const r = o.tr.sample(now, dt); if (o.act) { o.act.g.visible = !!r; if (r) o.act.update(r.x, r.z, r.yaw, r.sp, r.e, r.n, dt); } o.r = r; }
    // 自分の位置を送る（動いているあいだは 1 秒に 15 回、止まっているときは 1 秒に 1 回）
    const pk = [Math.round(me.x * 100), Math.round(me.z * 100), Math.round(wrap(me.yaw) * 100), me.e, me.n], j = pk.join(); if (now - sent >= SEND - 4 && (j !== sk || now - sent > 1000)) { sent = now; sk = j; X.pos([Math.round(now), ...pk]); }
    tickDraw(dt); world.tick(T, dt, D ? null : near, voted);
    if (cm.count) { let any = false; conf.forEach((p, i) => { p.vy -= 7.5 * dt; p.vx *= 1 - dt * 0.9; p.vz *= 1 - dt * 0.9; p.vy = Math.max(p.vy, -1.9); p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.w * dt; if (p.y > 0.03) any = true; else { p.y = 0.03; p.vx = p.vz = p.w = 0; } cd.position.set(p.x, p.y, p.z); cd.rotation.set(p.a, p.a * 0.7, i); cd.scale.setScalar(D && !D.m.force ? 2 : 1.2); cd.updateMatrix(); cm.setMatrixAt(i, cd.matrix); }); cm.instanceMatrix.needsUpdate = true; if (!any && !D) cm.count = 0; }
    camera3(dt); world.dome.position.copy(camera.position);
  }
  function frame(t) {
    if (!open) return; raf = requestAnimationFrame(frame); const dt = clamp((t - last) / 1000, 0.001, 0.05), real = t - last; last = t; step(dt); renderer.render(scene, camera);
    if (me.act) place(myLab.d, me.x, me.act.h + 0.16, me.z); setBub(myLab, me.e, me.n, Math.max(0, me.av)); for (const o of others.values()) { if (o.r && o.act) { o.act.far(camera.position.distanceTo(o.act.g.position) > 15); place(o.lab.d, o.r.x, o.act.h + 0.16, o.r.z); setBub(o.lab, o.r.e, o.r.n, Math.max(0, o.av)); } else o.lab.d.hidden = true; }
    for (const c of chips.values()) place(c.d, c.st.x, 3.6, c.st.z, 1, 92 + (D ? -40 : 0));
    if (!document.hidden && real < 200) { if (Q.hold > 0) Q.hold -= dt; else { Q.sum += real; if (++Q.n >= 45) { const ms = Q.sum / Q.n; Q.sum = Q.n = 0; if (ms > 21 && Q.pr > 1) { Q.pr = Math.max(1, Q.pr - 0.25); renderer.setPixelRatio(Q.pr); renderer.setSize(W, H, false); Q.hold = 0.8; } } } }
  }
  const api = {
    get isOpen() { return open; }, sync, draw, vs, go, note: notes, letGo,
    // みんなの位置 [[id, T, x, z, yaw, e, n], …]
    pos(l) { const now = performance.now(), mine = X.me().id; for (const r of l) { if (!Array.isArray(r) || r[0] === mine) continue; const o = others.get(r[0]); if (o && r.slice(1).every(Number.isFinite)) o.tr.add({ T: r[1], x: clamp(r[2] / 100, -30, 30), z: clamp(r[3] / 100, -30, 30), yaw: r[4] / 100, e: emo(r[5]) ? r[5] : 0, n: r[6] }, now); } },
    async open() { if (open) return; open = true; fingers.clear(); sig = ""; names = null; D = null; world.spot(null); big.hidden = pick.hidden = true; cm.count = 0; fov(); lw = scrW(); lh = scrH(); resize(); sync(); spawn(); for (let i = 0; i < 60 && !me.act; i++) await new Promise(r => setTimeout(r, 50)); if (!open) return; renderer.shadowMap.needsUpdate = true; last = performance.now(); camera3(0.016); renderer.render(scene, camera); cover.hidden = true; root.classList.add("ready"); raf = requestAnimationFrame(frame); },
    close() { open = false; cancelAnimationFrame(raf); fingers.clear(); letGo(); closeEmos(); D = null; pick.hidden = big.hidden = true; root.classList.remove("ready"); for (const o of others.values()) { o.gone = true; if (o.act) o.act.dispose(); o.lab.d.remove(); } others.clear(); for (const c of chips.values()) c.d.remove(); chips.clear(); document.documentElement.classList.remove("pz-rot", "pz-rotm"); },
  };
  if (X.dbg) { Object.assign(api, { me, others, world, camera, renderer, scene, step, cam, emote, doVote, info: renderer.info }); Object.defineProperties(api, { near: { get: () => near }, D: { get: () => D } }); }   // 試すとき（?pzdbg=1）だけ
  return api;
}

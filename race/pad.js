// 視点とボタン配置の設定。自分のスマホにだけ覚える（localStorage の race-ctl）。何も変えていないものは、もとの見た目（CSS）のまま
import { icon } from "./icons.js";
const KEY = "race-ctl", clamp = (v, a, b) => v < a ? a : v > b ? b : v, num = (v, a, b, d) => Number.isFinite(v) ? clamp(v, a, b) : d;
// w = 標準の大きさ / r・b = 標準の場所（右と下から。スティックは画面の幅で決まる）
const PARTS = { stk: { n: "スティック", w: 116 }, jumpB: { n: "ジャンプ", w: 96, r: 24, b: 26 }, diveB: { n: "ダイブ", w: 76, r: 134, b: 14 }, grabB: { n: "つかむ", w: 68, r: 128, b: 98 }, emoB: { n: "エモート", w: 48, r: 156, b: 176 }, it0: { n: "アイテム1", w: 58, r: 24, b: 136 }, it1: { n: "アイテム2", w: 58, r: 24, b: 202 }, it2: { n: "アイテム3", w: 58, r: 90, b: 202 } };
const VIEW = { el: 0, dist: 1, spd: 1, auto: true }, BTN = () => ({ fix: false, at: {} });
const RANGE = { el: [-0.27, 0, 0.85], dist: [0.65, 1, 1.8], spd: [0.4, 1, 2.5], s: [0.6, 1, 1.8] };   // いちばん左・まん中（標準）・いちばん右
// at[id] = { left: 左右どちらの端から測るか, x: その端からの距離, y: 下からの距離, s: 大きさ }（どれも部品のまん中まで）
function clean(o) {
  const v = { ...VIEW }, b = BTN(); if (o && typeof o === "object") { const q = o.view || {}, p = o.btn || {}; for (const k of ["el", "dist", "spd"]) v[k] = num(q[k], RANGE[k][0], RANGE[k][2], VIEW[k]); v.auto = q.auto !== false; b.fix = p.fix === true;
    for (const id in PARTS) { const a = p.at && p.at[id]; if (a && Number.isFinite(a.x) && Number.isFinite(a.y)) b.at[id] = { left: !!a.left, x: clamp(a.x, 0, 2000), y: clamp(a.y, 0, 2000), s: num(a.s, RANGE.s[0], RANGE.s[2], 1) }; } }
  return { view: v, btn: b };
}
const copy = o => JSON.parse(JSON.stringify(o));

export function makePad({ $, store, size, toLocal, cam, touchUI, letGo, rest, Sfx }) {
  let cfg = clean(null); try { cfg = clean(JSON.parse(store.get(KEY) || "null")); } catch (e) {}
  const save = () => store.set(KEY, JSON.stringify(cfg)), app = $("app");
  const pad = { on: false, get view() { return cfg.view; }, get fix() { return cfg.btn.fix; } };
  // 画面の切り欠きのぶん（右）。#coins は右から 12px ＋ 切り欠き
  const safeR = () => Math.max(0, (parseFloat(getComputedStyle($("coins")).right) || 12) - 12);
  // その部品のまん中の場所と大きさ（画面の中におさめる）
  pad.at = id => {
    const [W, H] = size(), P = PARTS[id], a = cfg.btn.at[id]; let x, y, s = 1;
    if (a) { s = a.s; x = a.left ? a.x : W - a.x; y = H - a.y; const h = P.w * s / 2 + 2; x = clamp(x, h, W - h); y = clamp(y, h, H - h - 4); }
    else if (id === "stk") { x = Math.max(96, W * 0.13); y = H - 92; } else { x = W - P.r - safeR() - P.w / 2; y = H - P.b - P.w / 2; }
    return { x, y, s, w: P.w * s };
  };
  pad.stick = () => { const a = pad.at("stk"); a.left = a.x < size()[0] / 2; return a; };
  // 本物のボタンに当てはめる
  pad.apply = () => {
    for (const id in PARTS) { if (id === "stk") continue; const e = $(id).style, a = cfg.btn.at[id] && pad.at(id); if (!a) { for (const k of ["left", "top", "right", "bottom"]) e[k] = ""; e.removeProperty("--s"); } else { e.left = a.x - a.w / 2 + "px"; e.top = a.y - a.w / 2 + "px"; e.right = e.bottom = "auto"; e.setProperty("--s", a.s); } }
    const s = pad.at("stk").s; for (const k of ["stk", "knob"]) if (s === 1) $(k).style.removeProperty("--s"); else $(k).style.setProperty("--s", s); if (pad.on) draw();
  };

  // ---------- 変える画面 ----------
  const E = $("edit"); let tab = "btn", sel = "jumpB", undo = null, low = false, drag = null;
  const LAB = { el: ["高さ", "低い", "高い"], dist: ["遠さ", "近い", "遠い"], spd: ["回す速さ", "ゆっくり", "速い"], s: ["大きさ", "小", "大"] };
  const val = k => k === "s" ? pad.at(sel).s : cfg.view[k], frac = (k, v) => { const [a, m, b] = RANGE[k]; return v <= m ? (v - a) / (m - a) / 2 : 0.5 + (v - m) / (b - m) / 2; }, back = (k, f) => { const [a, m, b] = RANGE[k]; if (Math.abs(f - 0.5) < 0.035) return m; return f < 0.5 ? a + (m - a) * f * 2 : m + (b - m) * (f - 0.5) * 2; };
  const slider = k => `<div class="sl" data-sl="${k}"><b>${k === "s" ? PARTS[sel].n : LAB[k][0]}</b><small>${LAB[k][1]}</small><div class="tr"><i></i></div><small>${LAB[k][2]}</small></div>`, sw = (k, on, t) => `<button class="sw${on ? " on" : ""}" data-sw="${k}"><i></i>${t}</button>`;
  function panel() {
    const t = touchUI(); if (!t) tab = "view"; E.className = "scr t-" + tab + (low ? " low" : ""); show(true); const rs = `<button class="tb" data-do="reset">${undo && undo.tab === tab ? "取り消す" : "もとにもどす"}</button>`;
    E.querySelector(".ep").innerHTML = `<div class="er">${t ? `<button class="tb${tab === "btn" ? " on" : ""}" data-tab="btn">ボタン</button><button class="tb${tab === "view" ? " on" : ""}" data-tab="view">視点</button>` : `<b class="eh">視点</b>`}<span class="sp"></span>${tab === "btn" ? rs : ""}<button class="tb ok" data-do="ok">できた</button></div>`
      + (tab === "btn" ? slider("s") + `<div class="er">${sw("fix", cfg.btn.fix, "スティックを固定")}<span class="sp"></span><button class="tb" data-do="low">${low ? "▲ 上へ" : "▼ 下へ"}</button></div>` : slider("el") + slider("dist") + slider("spd") + `<div class="er">${sw("auto", cfg.view.auto, "走ると前を向く")}<span class="sp"></span>${rs}</div>`);
    draw();
  }
  function draw() {
    for (const e of E.querySelectorAll(".gh")) { const id = e.dataset.id, a = pad.at(id); e.hidden = !touchUI(); e.style.left = a.x - a.w / 2 + "px"; e.style.top = a.y - a.w / 2 + "px"; e.style.setProperty("--s", a.s); e.classList.toggle("sel", tab === "btn" && id === sel); }
    for (const e of E.querySelectorAll(".sl")) e.querySelector("i").style.left = frac(e.dataset.sl, val(e.dataset.sl)) * 100 + "%";
  }
  const show = v => { E.hidden = !v; app.classList.toggle("editing", v); };
  function set(id, x, y, s) { const [W, H] = size(), h = PARTS[id].w * s / 2 + 2; x = clamp(x, h, W - h); y = clamp(y, h, H - h - 4); const left = x < W / 2; cfg.btn.at[id] = { left, x: Math.round(left ? x : W - x), y: Math.round(H - y), s: Math.round(s * 100) / 100 }; }
  function changed() { if (undo) { undo = null; const b = E.querySelector('[data-do="reset"]'); if (b) b.textContent = "もとにもどす"; } pad.apply(); rest(); save(); }
  pad.open = () => { if (pad.on) return; letGo(); pad.on = true; undo = null; if (!E.querySelector(".gh")) { E.innerHTML = Object.keys(PARTS).map(id => `<div class="${id === "stk" ? "gh stk" : "act gh" + (id.startsWith("it") ? " item" : "")}" data-id="${id}">${id === "stk" ? "<i></i>" : id.startsWith("it") ? icon({ it0: "ban1", it1: "dash1", it2: "stk1" }[id]) : $(id).innerHTML}</div>`).join("") + '<div class="ep"></div>'; } panel(); if (pad.onOpen) pad.onOpen(); };
  pad.close = () => { if (!pad.on) return; pad.on = false; drag = null; show(false); save(); pad.apply(); letGo(); if (pad.onClose) pad.onClose(); };
  // つまみの上の割合。#app が回っていても合うように、ゲームの中の座標で計算する
  const slide = p => { const t = drag.el; let x = 0; for (let n = t; n && n !== app; n = n.offsetParent) x += n.offsetLeft + (n === t ? 0 : n.clientLeft); const f = clamp((p.x - x) / t.offsetWidth, 0, 1), v = back(drag.k, f); if (drag.k === "s") { const a = pad.at(sel); set(sel, a.x, a.y, v); } else cfg.view[drag.k] = Math.round(v * 1000) / 1000; changed(); };
  E.addEventListener("pointerdown", e => {
    e.preventDefault(); if (drag) return; const p = toLocal(e), t = e.target.closest("button, .sl, .ep"); if (t && !t.matches(".sl")) return;
    if (t) { drag = { id: e.pointerId, k: t.dataset.sl, el: t.querySelector(".tr") }; slide(p); }
    else if (tab === "btn") {   // いちばん近いボタン（少し外してもつかめる）
      let best = null, bd = 14; for (const id in PARTS) { const a = pad.at(id), d = Math.hypot(p.x - a.x, p.y - a.y) - a.w / 2; if (d < bd) { bd = d; best = id; } } if (!best) return; const a = pad.at(best); if (sel !== best) { sel = best; panel(); } drag = { id: e.pointerId, move: best, dx: a.x - p.x, dy: a.y - p.y, s: a.s, x0: p.x, y0: p.y, go: false }; E.classList.add("mv");
    } else drag = { id: e.pointerId, look: true, x: p.x, y: p.y };
    try { E.setPointerCapture(e.pointerId); } catch (er) {}
  });
  E.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id) return; const p = toLocal(e); if (drag.k) return slide(p);
    if (drag.move) { if (!drag.go && Math.hypot(p.x - drag.x0, p.y - drag.y0) < 5) return; drag.go = true; set(drag.move, p.x + drag.dx, p.y + drag.dy, drag.s); return changed(); }
    const v = cfg.view; cam.off -= (p.x - drag.x) * 0.0062 * v.spd; v.el = clamp(v.el + (p.y - drag.y) * 0.004 * v.spd, RANGE.el[0], RANGE.el[2]); drag.x = p.x; drag.y = p.y; changed();
  });
  for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) E.addEventListener(n, e => { if (drag && e.pointerId === drag.id) { drag = null; E.classList.remove("mv"); } });
  E.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset; if (d.tab) { tab = d.tab; return panel(); } if (d.sw) { if (d.sw === "fix") cfg.btn.fix = !cfg.btn.fix; else cfg.view.auto = !cfg.view.auto; changed(); return panel(); }
    if (d.do === "ok") return pad.close(); if (d.do === "low") { low = !low; return panel(); }
    if (d.do === "reset") { const k = tab === "btn" ? "btn" : "view", now = copy(cfg[k]), u = undo && undo.tab === tab ? undo.v : null; cfg[k] = u || (k === "btn" ? BTN() : { ...VIEW }); changed(); undo = u ? null : { tab, v: now }; if (k === "view") cam.off = 0; panel(); }
  });
  // そうさの説明に出す言葉
  pad.words = () => ({ stick: cfg.btn.fix ? "スティック" : pad.stick().left ? "左半分" : "右半分", look: cfg.btn.fix ? "空いた所" : pad.stick().left ? "右の空いた所" : "左の空いた所" });
  return pad;
}

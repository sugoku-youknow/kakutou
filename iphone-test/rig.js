// 調査用: 配るときだけページの先頭に入る記録係。エラー・指・画面の出入りを記録し、試験プログラムからの命令を実行する
(() => {
  if (window.__rig) return;
  const pid = Math.random().toString(36).slice(2, 10), t0 = Date.now(), q = [], real = window.fetch.bind(window);
  const R = window.__rig = { pid, errs: [], ptr: [], life: [], gaps: [], live: new Set(), liveT: new Set() };
  const add = (k, t) => { t = String(t).slice(0, 500); const e = R.errs.find(e => e.k === k && e.t === t); if (e) e.n++; else R.errs.push({ k, t, n: 1, at: Date.now() - t0 }); };
  addEventListener("error", e => { const s = e.target && e.target !== window && (e.target.src || e.target.href); add(s ? "LOAD" : "EXC", s || ((e.error && (e.error.name + ": " + e.error.message + " | " + String(e.error.stack || "").split("\n").slice(0, 3).join(" < "))) || e.message) + " @" + (e.filename || "").replace(location.origin, "") + ":" + e.lineno); }, true);
  addEventListener("unhandledrejection", e => add("REJ", (e.reason && (e.reason.stack ? e.reason.name + ": " + e.reason.message + " | " + String(e.reason.stack).split("\n").slice(0, 3).join(" < ") : e.reason)) || "?"));
  const ce = console.error; console.error = function (...a) { add("CON", a.map(x => (x && x.message) || x).join(" ")); return ce.apply(console, a); };
  const now = () => Date.now() - t0, put = (a, v) => { a.push(v); if (a.length > 400) a.shift(); };
  for (const n of ["pointerdown", "pointerup", "pointercancel", "lostpointercapture"]) window.addEventListener(n, e => { if (n === "pointerdown") R.live.add(e.pointerId); else if (n !== "lostpointercapture") R.live.delete(e.pointerId); put(R.ptr, [now(), n, e.pointerId, Math.round(e.clientX), Math.round(e.clientY)]); }, true);
  for (const n of ["touchstart", "touchend", "touchcancel"]) window.addEventListener(n, e => { R.liveT = new Set(Array.from(e.touches, t => t.identifier)); put(R.ptr, [now(), n, Array.from(e.changedTouches, t => t.identifier).join(), Math.round(e.changedTouches[0].clientX), Math.round(e.changedTouches[0].clientY), e.touches.length]); }, { capture: true, passive: true });
  for (const n of ["blur", "focus", "pagehide", "pageshow", "resize", "orientationchange"]) window.addEventListener(n, () => put(R.life, [now(), n, innerWidth, innerHeight]), true);
  document.addEventListener("visibilitychange", () => put(R.life, [now(), "vis:" + document.visibilityState]), true);
  let last = Date.now(); setInterval(() => { const t = Date.now(); if (t - last > 1500) put(R.gaps, [last - t0, t - last, document.visibilityState]); last = t; }, 250);
  if (/Headless/.test(navigator.userAgent)) for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) if (C) for (const k of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) if (C.prototype[k]) C.prototype[k] = () => {};   // 相手役のブラウザは絵を描かない（軽くするため）
  window.__ac = []; for (const n of ["AudioContext", "webkitAudioContext"]) { const O = window[n]; if (O) window[n] = class extends O { constructor(...a) { super(...a); __ac.push(this); } }; }
  if (navigator.serviceWorker) try { navigator.serviceWorker.register = () => new Promise(() => {}); } catch (e) {}
  // 命令: サーバーに聞きに行き、来た命令を実行して返す
  (async () => { for (;;) { try { const r = await real("/__rig/poll?pid=" + pid + "&path=" + encodeURIComponent(location.pathname) + "&ua=" + (/iPhone/.test(navigator.userAgent) ? "ios" : "pc"), { cache: "no-store" }); if (r.status !== 200) { await new Promise(r => setTimeout(r, 200)); continue; } const c = await r.json(); let o; try { let v = (0, eval)(c.x); if (v && typeof v.then === "function") v = await v; o = { id: c.id, v: v === undefined ? null : v }; } catch (e) { o = { id: c.id, err: String(e && e.message || e) }; } let b; try { b = JSON.stringify(o); } catch (e) { b = JSON.stringify({ id: c.id, v: String(o.v) }); } await real("/__rig/done", { method: "POST", body: b }); } catch (e) { await new Promise(r => setTimeout(r, 400)); } } })();
})();

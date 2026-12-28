// シールドファイト: バトル中のエフェクト（2026-12-23）。見た目だけ。試合の計算・音・通信には何もしない
// index.html から呼ぶもの: Fx2.event(e)（fxEvent と同じ出来事）/ Fx2.ko / Fx2.update(dt) / Fx2.back・front（人の後ろ・前）/ Fx2.parts・ringsDraw（前からある火花と輪の描き方）
// 技の光（魔法・波動・光線・風など）は Fx2.lights.*、光と煙の 1 粒は Fx2.glow / Fx2.smoke。座標はワールド。文字は出さない。数の上限は MAX で、画面が重いときは q（0.4〜1）で減らす
(() => {
  "use strict";
  const TAU = Math.PI * 2, INK = "#15171c", MAX = 230, R = Math.random, rr = (a, b) => a + R() * (b - a), pick = a => a[(R() * a.length) | 0], clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const P = [], back = [], amb = []; let q = 1, slow = 16.7, zoomA = 0, zx = 0, zy = 0, T = 0;
  const seen = new Map();                          // 人ごとの、前のコマの様子
  const room = n => Math.max(0, Math.min(Math.round(n * q), MAX - P.length));
  const add = o => { if (P.length < MAX) { o.t = 0; P.push(o); } };
  const addB = o => { if (back.length < 90) { o.t = 0; back.push(o); } };

  // ---------- 前もって作っておく絵（2026-12-28）: 光・立体の煙・泡・光線。白で 1 枚だけ描いて、使う色に染めてためておく ----------
  const CVS = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }, base = {}, dyed = new Map();
  function bake(n) {
    if (base[n]) return base[n]; const S = n === "beam" ? 64 : n === "streak" ? 128 : 96, H = n === "streak" ? 24 : S, cv = CVS(n === "beam" ? 4 : S, H), g = cv.getContext("2d"), h = S / 2, rad = st => { const G = g.createRadialGradient(h, h, 0, h, h, h); for (const [p, a] of st) G.addColorStop(p, `rgba(255,255,255,${a})`); return G; };
    if (n === "glow") { g.fillStyle = rad([[0, 1], [0.16, 0.86], [0.38, 0.42], [0.66, 0.12], [1, 0]]); g.fillRect(0, 0, S, S); }
    else if (n === "disc") { g.fillStyle = rad([[0, 1], [0.8, 0.96], [0.9, 0.9], [0.97, 0.6], [1, 0]]); g.fillRect(0, 0, S, S); }
    else if (n === "bub") { g.fillStyle = rad([[0, 0.1], [0.7, 0.16], [0.88, 0.34], [0.95, 0.95], [0.975, 0.95], [1, 0]]); g.fillRect(0, 0, S, S); g.lineCap = "round"; g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 3; g.beginPath(); g.arc(h, h, h * 0.8, -2.7, -2.0); g.stroke(); g.lineWidth = 1.6; g.beginPath(); g.arc(h, h, h * 0.82, 0.5, 1.1); g.stroke(); }
    else if (n === "beam") { const G = g.createLinearGradient(0, 0, 0, S); for (const [p, a] of [[0, 0], [0.2, 0.14], [0.36, 0.6], [0.42, 1], [0.58, 1], [0.64, 0.6], [0.8, 0.14], [1, 0]]) G.addColorStop(p, `rgba(255,255,255,${a})`); g.fillStyle = G; g.fillRect(0, 0, 4, S); }
    else if (n === "streak") { const G = g.createLinearGradient(0, 0, S, 0); G.addColorStop(0, "rgba(255,255,255,0)"); G.addColorStop(0.72, "rgba(255,255,255,1)"); G.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = G; g.beginPath(); g.moveTo(0, 12); g.quadraticCurveTo(S * 0.72, 2, S, 12); g.quadraticCurveTo(S * 0.72, 22, 0, 12); g.fill(); }
    else {                                          // 煙: 丸いこぶを重ねた凹凸に、左上から光を当てる（puff0〜3）
      const sd = +n.slice(4) * 7.3 + 1, B = [[h, h * 1.06, h * 0.56]]; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + sd, r = h * (0.3 + 0.13 * Math.sin(sd * 3 + i * 2.1)); B.push([h + Math.cos(a) * h * 0.48, h + Math.sin(a) * h * 0.42, r]); }
      const Z = new Float32Array((S + 1) * (S + 1)), im = g.createImageData(S, S); for (let y = 0; y <= S; y++) for (let x = 0; x <= S; x++) { let m = 0; for (const [a, b, r] of B) { const q = r * r - (x - a) ** 2 - (y - b) ** 2; if (q > 0) m = Math.max(m, Math.sqrt(q)); } Z[y * (S + 1) + x] = m; }
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * (S + 1) + x, z = Z[i]; if (z <= 0) continue; const dx = clamp(Z[i + 1] - z, -2, 2), dy = clamp(Z[i + S + 1] - z, -2, 2), l = (dx * 0.5 + dy * 0.75 + 0.5) / Math.hypot(dx, dy, 1), t = clamp(0.5 + l * 0.55, 0, 1), q = (y * S + x) * 4; im.data[q] = 176 + 79 * t; im.data[q + 1] = 178 + 77 * t; im.data[q + 2] = 200 + 55 * t; im.data[q + 3] = 255 * clamp(z / 9, 0, 1); }
      g.putImageData(im, 0, 0);
    }
    return base[n] = cv;
  }
  ["glow", "disc", "bub", "beam", "streak", "puff0", "puff1", "puff2", "puff3"].forEach((n, i) => setTimeout(() => { try { bake(n); } catch (e) {} }, 400 + i * 70));   // 試合中に初めて作って止まらないように、開いてすぐ作っておく
  function dye(n, col) {
    const key = n + col; let c = dyed.get(key); if (c) return c; if (dyed.size > 160) dyed.clear(); const b = bake(n); c = CVS(b.width, b.height); const g = c.getContext("2d"); g.drawImage(b, 0, 0); g.globalCompositeOperation = "multiply"; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = "destination-in"; g.drawImage(b, 0, 0); dyed.set(key, c); return c;
  }
  const img = (c, n, col, x, y, w, h, a = 1) => { const ga = c.globalAlpha; c.globalAlpha = ga * clamp(a, 0, 1); c.drawImage(dye(n, col), x - w / 2, y - h / 2, w, h); c.globalAlpha = ga; };
  const glowAt = (c, x, y, r, col, a = 1, ry = r) => img(c, "glow", col, x, y, r * 2, ry * 2, a);
  const smokeAt = (c, x, y, r, col, a = 1, v = 0) => img(c, "puff" + (v & 3), col, x, y, r * 2.3, r * 2.3, a);
  // 三日月の斬り跡。h: 開き（ラジアン）
  function crescent(c, x, y, r, f, h, col, k) {
    if (k <= 0) return; const ga = c.globalAlpha, m = f > 0 ? 0 : Math.PI; glowAt(c, x + f * r * 0.75, y, r * 0.9, col, 0.5 * k);
    for (const [cl, q, a] of [[col, 0.5, 0.9], ["#ffffff", 0.26, 0.95]]) { c.globalAlpha = ga * a * Math.min(1, k * 1.6); c.fillStyle = cl; c.beginPath(); c.arc(x, y, r, m - h, m + h); c.arc(x - f * r * q, y, Math.hypot(r * Math.cos(h) + r * q, r * Math.sin(h)), m + Math.atan2(Math.sin(h), Math.cos(h) + q), m - Math.atan2(Math.sin(h), Math.cos(h) + q), true); c.closePath(); c.fill(); }
    c.globalAlpha = ga;
  }
  // 縦の光の柱（雷）
  function pillar(c, x, y0, y1, w, col) { c.save(); c.translate(x, (y0 + y1) / 2); c.rotate(Math.PI / 2); img(c, "beam", col, 0, 0, y1 - y0, w * 2.2, 0.75); img(c, "beam", "#ffffff", 0, 0, y1 - y0, w * 0.9, 0.95); c.restore(); glowAt(c, x, y1, w * 1.5, col, 0.9, w * 0.5); }
  const twinkle = (c, x, y, r, col, a, rot = 0) => { const ga = c.globalAlpha; c.globalAlpha = ga * a; c.fillStyle = col; c.beginPath(); for (let i = 0; i < 8; i++) { const t = rot + i * Math.PI / 4, q = i % 2 ? r * 0.22 : r; c.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); } c.closePath(); c.fill(); c.globalAlpha = ga; };
  // 力の玉: 外の光 → 色の玉 → 白い芯。まわりを光の筋が回る
  function orb(c, x, y, r, col, now, a = 1, full = false) {
    const p = 1 + 0.06 * Math.sin(now / 45), sp = now / 110; glowAt(c, x, y, r * 2.7 * p, col, 0.75 * a); img(c, "disc", col, x, y, r * 2.04 * p, r * 2.04 * p, a); glowAt(c, x - r * 0.08, y - r * 0.1, r * 1.12, "#ffffff", a); glowAt(c, x - r * 0.08, y - r * 0.1, r * 0.72, "#ffffff", a);
    const ga = c.globalAlpha; c.globalAlpha = ga * a; for (let i = 0; i < 6; i++) { const o = i > 2, t = (o ? 0.6 - sp * 0.7 : sp) + i * TAU / 3, h = o ? 0.62 : 0.85, R0 = r * (o ? 1.3 + 0.08 * Math.sin(now / 60 + i) : 0.9); c.fillStyle = o ? col : "#ffffff"; c.beginPath(); c.arc(x, y, R0, t, t + h * 2); c.quadraticCurveTo(x + Math.cos(t + h) * R0 * (o ? 1.02 : 1), y + Math.sin(t + h) * R0 * (o ? 1.02 : 1), x + Math.cos(t) * R0, y + Math.sin(t) * R0); c.fill(); }
    c.globalAlpha = ga;
    if (full) for (let i = 0; i < 5; i++) { const u = (now / 620 + i / 5) % 1, t = i * 2.4 + sp * 0.4; twinkle(c, x + Math.cos(t) * r * (1 + u), y + Math.sin(t) * r * (1 + u), r * 0.34 * (1 - u), "#ffffff", 0.9 * a, t); }
  }
  function tail(c, x, y, d, len, r, col, now, a = 1) { for (let i = 9; i > 0; i--) { const u = i / 9; glowAt(c, x - d * len * u, y + Math.sin(now / 60 + i * 0.9) * r * 0.3 * u, r * (1.7 - 1.2 * u), i < 4 ? "#ffffff" : col, a * (0.62 - 0.45 * u)); } }
  // ゲージの円弧（暗いふち → 色 → 細い白）
  function gauge(c, x, y, r, k, col, w = 4) { if (k <= 0) return; const ga = c.globalAlpha, a0 = -Math.PI / 2, a1 = a0 + TAU * Math.min(1, k); c.lineCap = "round"; for (const [cl, W, a] of [["#15171c", w + 3, 0.55], [col, w, 1], ["#ffffff", w * 0.3, 0.85]]) { c.globalAlpha = ga * a; c.strokeStyle = cl; c.lineWidth = W; c.beginPath(); c.arc(x, y, r, a0, a1); c.stroke(); } c.globalAlpha = ga; c.lineCap = "butt"; }
  // 体に巻きつくひも（つる・光の輪・糸）: 暗いふち → 色 → 明るい筋
  function cord(c, path, col, hi, w) { const ga = c.globalAlpha; c.lineCap = "round"; for (const [cl, W, dy] of [["#15171c", w + 2.2, 0], [col, w, 0], [hi, w * 0.36, -w * 0.16]]) { c.strokeStyle = cl; c.lineWidth = W; c.save(); c.translate(0, dy); c.beginPath(); path(c); c.stroke(); c.restore(); } c.globalAlpha = ga; c.lineCap = "butt"; }
  const lights = {
    // 魔法使いのため: 足もとの魔法陣、体を包む光、手もとの玉、次の段階までの円
    charge(c, o) {
      const { p, M, lv, ox, oy, r, now, next, k, W, H } = o, x = p.x + W / 2, y = p.y + H, R0 = 34 + M.r * 0.7, sp = now / 700, ga = c.globalAlpha; glowAt(c, x, p.y + H / 2, 46 + M.r, M.col, 0.27, 58 + M.r);
      c.save(); c.translate(x, y - 1); c.scale(1, 0.27); glowAt(c, 0, 0, R0 * 1.5, M.col, 0.7); c.strokeStyle = M.col; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, R0, 0, TAU); c.stroke(); c.strokeStyle = "#ffffff"; c.lineWidth = 1.6; c.beginPath(); c.arc(0, 0, R0 * 0.8, 0, TAU); c.stroke(); c.beginPath(); for (let t = 0; t < 2; t++) for (let i = 0; i <= 3; i++) { const a = sp * (t ? -1 : 1) + t * 0.5 + i * TAU / 3; c[i ? "lineTo" : "moveTo"](Math.cos(a) * R0 * 0.8, Math.sin(a) * R0 * 0.8); } c.stroke(); c.restore();
      for (let i = 0; i < 4 + lv * 2; i++) { const u = (now / 900 + i * 0.37) % 1, a = i * 2.4; twinkle(c, x + Math.cos(a) * R0 * (1 - 0.3 * u), y - u * (46 + lv * 8), 4.6 * Math.sin(Math.PI * u), i % 2 ? "#ffffff" : M.col, 0.9, a); }
      orb(c, ox, oy, r, M.col, now, 1, lv > 1); c.globalAlpha = ga;
      if (M.col2) { c.lineJoin = "round"; for (let i = 0; i < 7; i++) { let a = R() * TAU, X = ox + Math.cos(a) * r * 0.6, Y = oy + Math.sin(a) * r * 0.6; const P2 = [[X, Y]]; for (let j = 0; j < 4; j++) { X += Math.cos(a) * 14 + (R() - 0.5) * 16; Y += Math.sin(a) * 14 + (R() - 0.5) * 16; P2.push([X, Y]); } for (const [cl, w, q] of [[i % 2 ? M.col : M.col2, 5, 0.5], ["#ffffff", 1.8, 1]]) { c.globalAlpha = ga * q; c.strokeStyle = cl; c.lineWidth = w; c.beginPath(); for (const q2 of P2) c.lineTo(q2[0], q2[1]); c.stroke(); } } c.globalAlpha = ga; }
      if (next) gauge(c, ox, oy, r + 9, k, next, 4);
    },
    // 拘束魔法: 光の輪が 2 本、体のまわりを回る（後ろ側は薄く）
    bind(c, x, y, w, now) { c.save(); c.lineCap = "round"; for (let k = 0; k < 2; k++) { const Y = y + 18 + k * 24, a = now / 180 + k * 3; glowAt(c, x, Y, w * 1.05, "#4ade80", 0.5, 13); for (const [cl, W, q] of [["#22c55e", 5.5, 0.55], ["#c9ffdc", 2.2, 1]]) { c.strokeStyle = cl; c.lineWidth = W; for (const [s, e, m] of [[0.1, 3.04, 1], [3.24, 6.18, 0.35]]) { c.globalAlpha = q * m; c.beginPath(); c.ellipse(x, Y, w * 0.75, 7, 0, s, e); c.stroke(); } } c.globalAlpha = 1; for (let i = 0; i < 3; i++) { const t = a + i * TAU / 3, f = Math.sin(t); twinkle(c, x + Math.cos(t) * w * 0.75, Y + f * 7, f > 0 ? 6 : 3, "#ffffff", f > 0 ? 1 : 0.4, a); } } c.restore(); },
    // 花のつる: 立体のつると葉、まん中に花
    vine(c, x, y, W, H, now) {
      const s = Math.sin(now / 90) * 0.8, L = [[-3, 52, W / 2, 55, W + 3, 38], [-3, 31, W / 2, 46, W + 3, 46], [5, H, 1, 40, 11, 21]]; for (const [a, b, q, d, e, f] of L) cord(c, g => { g.moveTo(x + a, y + b); g.quadraticCurveTo(x + q, y + d + s, x + e, y + f); }, "#2f9a45", "#9be27c", 4);
      for (const [a, b, r] of [[6, 36, -0.6], [W - 6, 42, 0.5], [W - 8, 47, 2.6], [8, 51, 3.4]]) { c.save(); c.translate(x + a, y + b); c.rotate(r); c.fillStyle = "#53bf4e"; c.strokeStyle = "#15171c"; c.lineWidth = 1.1; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(5, -5, 11, 0); c.quadraticCurveTo(5, 4, 0, 0); c.fill(); c.stroke(); c.restore(); }
      if (window.Prop3) Prop3.flower(c, { x: x + W / 2, y: y + 47, t: 999, air: false }, now);
    },
    // 悪臭で動けない: 頭のまわりの緑のもや
    stink(c, x, y, now) { for (let k = 0; k < 6; k++) { const a = now / 330 + k * TAU / 6; smokeAt(c, x + Math.cos(a) * 18, y + Math.sin(a) * 7 - 2, 7 + 1.5 * Math.sin(now / 120 + k), k % 2 ? "#b6e04a" : "#8fbf3a", 0.6 + 0.25 * Math.sin(a), k); } },
    // 頭の上へのぼる灰色のけむり
    fume(c, x, y, now) { for (let k = 0; k < 4; k++) { const u = (now / 1000 + k / 4) % 1; smokeAt(c, x + Math.sin(u * 6 + k) * 5, y - 6 - u * 20, 3 + u * 5, "#aeb9c8", 0.75 * (1 - u), k); } },
    // 宙返りの蹴りの軌跡
    flip(c, x, y, f, a) { c.save(); c.translate(x, y); if (f < 0) c.scale(-1, 1); glowAt(c, 18, -14, 44, "#ffc72e", 0.6 * a); for (const [cl, R1, q] of [["#ffb21f", 48, 0.9], ["#fff3b8", 45, 0.95]]) { c.globalAlpha = a * q; c.fillStyle = cl; c.beginPath(); c.arc(0, 0, R1, 0.6, -1.7, true); c.arc(-3, 5, 41, -1.5, 0.6); c.closePath(); c.fill(); } c.restore(); },
    // キルアのステップの雷の帯
    streak(c, x0, x1, y, h, a) { const x = (x0 + x1) / 2, w = Math.abs(x1 - x0); c.save(); c.globalAlpha = a; img(c, "beam", "#6fb8ff", x, y, w, h * 1.5, 0.6); img(c, "beam", "#e6f6ff", x, y, w, h * 0.5, 0.7); c.restore(); },
    magic(c, b, now) {
      const M = MAGIC[(b.lv || 1) - 1] || MAGIC[0], lv = b.lv || 1, d = Math.sign(b.vx) || 1, r = [7, 10, 12, 15][lv - 1]; tail(c, b.x, b.y, d, [44, 58, 40, 120][lv - 1], r * 1.5, M.col, now); orb(c, b.x, b.y, r, M.col, now, 1, lv > 1);
      if (lv === 2) for (let i = 0; i < 4; i++) { const u = (now / 340 + i / 4) % 1; twinkle(c, b.x - d * (8 + u * 50), b.y + Math.sin(i * 2.6 + now / 90) * 13 * u, 7 * (1 - u), "#fff2a8", 0.95, now / 90 + i); }
      if (lv === 3) { c.save(); c.lineCap = "round"; for (const [w, cl, o] of [[6, M.col, 0.55], [2.4, "#ffe0ff", 1]]) { c.globalAlpha = o; c.strokeStyle = cl; c.lineWidth = w; for (const s of [1, -1]) { c.beginPath(); c.ellipse(b.x, b.y, 10, 23, s * now / 90 + (s < 0 ? 1.2 : 0), 0, TAU); c.stroke(); } } c.restore(); }
    },
    beam(c, b, now) {
      const M = MAGIC[3], d = b.dir || Math.sign(b.pw) || 1, L = M.range, k = clamp((M.beam - b.t) / 8, 0, 1), h = BEAM_HALF * (0.6 + 0.4 * k) * (1 + 0.1 * Math.sin(now / 30)), x0 = d > 0 ? b.x : b.x - L; c.save(); c.globalAlpha = Math.min(1, k * 1.6);
      img(c, "beam", M.col, x0 + L / 2, b.y, L, h * 7.4, 0.85); img(c, "beam", "#9fd0ff", x0 + L / 2, b.y, L, h * 4.2, 0.95); img(c, "beam", "#ffffff", x0 + L / 2, b.y, L, h * 2.3, 1);
      for (let i = 0; i < 12; i++) { const u = (now / 260 + i * 0.137) % 1, y = b.y + Math.sin(i * 2.4) * h * 1.25, w = 90 + 50 * (i % 3), x = b.x + d * u * L; c.save(); c.translate(x, y); c.scale(d, 1); c.globalAlpha *= 0.85 * Math.sin(Math.PI * u); c.drawImage(dye("streak", i % 3 ? "#ffffff" : M.col2), -w, -4, w, 8); c.restore(); }
      c.lineJoin = "round"; for (let j = 0; j < 2; j++) { const P2 = [[b.x, b.y]]; for (let s = 1; s <= 34; s++) P2.push([b.x + d * s * L / 34, b.y + (R() - 0.5) * h * 3.6]); for (const [w, cl, a] of [[6, j ? M.col2 : "#7db8ff", 0.4], [2, j ? "#fff6c8" : "#ffffff", 0.95]]) { c.globalAlpha = a * k; c.strokeStyle = cl; c.lineWidth = w; c.beginPath(); for (const p of P2) c.lineTo(p[0], p[1]); c.stroke(); } }
      c.globalAlpha = k; glowAt(c, b.x, b.y, h * 5, M.col2, 0.8); orb(c, b.x, b.y, h * 1.5, M.col2, now, 1, true); c.restore();
    },
    hadou(c, b, now) { const r = hwRad(b.pw || 0, game.p[b.own]), d = Math.sign(b.vx) || 1; tail(c, b.x, b.y, d, r * 4.2, r * 1.35, "#38bdf8", now); orb(c, b.x, b.y, r, "#38bdf8", now, 1, (b.pw || 0) > 0.6); },
    ultra(c, b, now) {
      const col = colOf(b.own), d = Math.sign(b.vx) || 1, w = Math.sin(now / 40) * 0.09, P3 = window.Prop3; if (!P3 || !P3.pic("ink", col, 0)) return false; glowAt(c, b.x, b.y, US_R * 2, col, 0.6);
      for (let j = 4; j > 0; j--) { const s = 0.52 - j * 0.09, y = b.y + j * 2.4 + Math.sin(now / 70 + j * 2) * 4; P3.ink(c, b.x - d * (US_R * 0.7 + j * 14), y, col, now + j * 200, s, s * 0.9); } P3.ink(c, b.x, b.y, col, now, 0.96 + w, 0.96 - w); return true;
    },
    breath(c, o) {
      const f = clamp(Math.min(o.t / 6, (BREATH_LIFE - o.t) / 20), 0, 1); c.save(); c.globalAlpha = f; glowAt(c, o.x + o.w / 2, o.y + o.h / 2, o.w * 0.62, "#a3e635", 0.42, o.h * 0.72);
      for (let k = 0; k < 13; k++) { const u = ((k * 0.37 + o.t * 0.004 * o.d) % 1 + 1) % 1, v = (k * 0.61) % 1, q = Math.sin(Math.PI * u); smokeAt(c, o.x + o.w * (0.08 + 0.84 * u), o.y + o.h * (0.18 + 0.64 * v) + Math.sin(o.t / 18 + k) * 5, 9 + (k % 4) * 3.4, k % 3 ? "#c3ea5a" : "#8fbf3a", 0.35 + 0.35 * q, k); } c.restore();
    },
    wind(c, w, now) {
      const f = clamp(Math.min(w.t / 10, (WIND_FRAMES - w.t) / 30), 0, 1), col = colOf(w.own) || "#ffffff"; c.save(); c.globalAlpha = f * 0.1; c.fillStyle = "#e6f7ff"; c.fillRect(w.x, w.y, w.w, w.h); for (const x of [w.x, w.x + w.w]) { c.globalAlpha = f; glowAt(c, x, w.y + w.h / 2, 5, col, 0.9, w.h * 0.62); } c.beginPath(); c.rect(w.x, w.y, w.w, w.h); c.clip();
      for (let k = 0; k < 15; k++) { const y = w.y + 9 + (w.h - 18) * ((k * 0.618) % 1), len = 60 + (k % 4) * 26, off = ((now * (0.34 + 0.05 * (k % 3)) + k * 71) % (w.w + len)) - len, x = w.d > 0 ? w.x + off + len : w.x + w.w - off - len; c.save(); c.globalAlpha = f * (k % 3 ? 0.75 : 0.45); c.translate(x, y + Math.sin(now / 200 + k) * 3); c.scale(w.d, 1); c.drawImage(dye("streak", "#ffffff"), -len, -2.6, len, k % 3 ? 5.2 : 8); c.restore(); }
      c.globalAlpha = f; for (let k = 0; k < 6; k++) { const u = (now * 0.00042 + k * 0.171) % 1, x = w.d > 0 ? w.x + u * w.w : w.x + w.w - u * w.w, y = w.y + w.h * ((k * 0.37 + 0.1) % 0.9) + Math.sin(now / 150 + k) * 9; c.save(); c.translate(x, y); c.rotate(now / 130 + k); c.scale(1, 0.45 + 0.4 * Math.sin(now / 110 + k)); c.fillStyle = k % 2 ? "#9ad86a" : "#f3a65a"; c.beginPath(); c.moveTo(-5, 0); c.quadraticCurveTo(0, -4, 5, 0); c.quadraticCurveTo(0, 4, -5, 0); c.fill(); c.restore(); } c.restore();
    },
    zone(c, x, y, r, placed, a, now) {
      const col = "#5fe6fb"; c.save(); c.globalAlpha = a; img(c, "bub", col, x, y, r * 2.09, r * 2.09, placed ? 1 : 0.7); c.lineCap = "round"; c.strokeStyle = "#e6fdff"; for (const [q, n, w, s] of [[0.86, 18, 2.4, 1], [0.7, 7, 1.6, -1.6]]) { c.lineWidth = w; c.globalAlpha = a * (placed ? 0.75 : 0.5); c.beginPath(); for (let i = 0; i < n; i++) { const t = i / n * TAU + now / 1600 * s, e = TAU / n * 0.42; c.moveTo(x + Math.cos(t) * r * q, y + Math.sin(t) * r * q); c.arc(x, y, r * q, t, t + e); } c.stroke(); } c.restore();
    },
    ybomb(c, b, now) {
      const left = Math.max(0, 1 - b.t / YUREI_FUSE), col = colOf(b.own) || "#ffffff", flash = Math.floor(b.t / Math.max(2, Math.round(3 + 9 * left))) % 2 === 0; if (!window.Prop3 || !Prop3.pic("bomb", "#5a2fb0")) return false;
      img(c, "bub", col, b.x, b.y, YUREI_BLAST * 2.09, YUREI_BLAST * 2.09, 0.55); glowAt(c, b.x, b.y, Math.max(1, YUREI_BLAST * (1 - left)) * 1.25, col, 0.35 + 0.25 * (1 - left)); glowAt(c, b.x, b.y, YUREI_R * 2.6, flash ? "#8b5cf6" : "#ffffff", 0.85); return Prop3.ybomb(c, b.x, b.y, flash ? "#5a2fb0" : "#f4efff", YUREI_R * 1.12);
    },
  };

  // ---------- 部品 ----------
  const spark = (x, y, a, v, life, w, c) => add({ k: 0, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, max: life, w, c, g: 0.12 });
  const puff = (x, y, vx, vy, s, life, c, b) => (b ? addB : add)({ k: 1, x, y, vx, vy, s, max: life, c, sd: R() * 6 });
  const starB = (x, y, s, c, c2, life = 11, n = 9) => add({ k: 2, x, y, s, c, c2, max: life, rot: R() * TAU, n: n | 0, js: Array.from({ length: n * 2 }, () => rr(0.82, 1.18)) });
  const ring = (x, y, r0, r1, w, c, life = 14, sy = 1, b = false) => (b ? addB : add)({ k: 3, x, y, r0, r1, w, c, max: life, sy });
  const shard = (x, y, a, v, s, c, life) => add({ k: 4, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s, c, max: life, rot: R() * TAU, vr: rr(-0.3, 0.3), n: 3 + (R() * 3 | 0) });
  const glow = (x, y, vx, vy, s, c, life, b) => (b ? addB : add)({ k: 5, x, y, vx, vy, s, c, max: life, sd: R() * 6 });
  const lineF = (x, y, a, len, v, w, c, life, b) => (b ? addB : add)({ k: 6, x, y, a, len, v, w, c, max: life });
  const beam = (x, y, a, c, life) => add({ k: 7, x, y, a, c, max: life });
  const crack = (x, y, s, c, life) => { const L = []; const n = 5; for (let i = 0; i < n; i++) { let a = i / n * TAU + rr(-0.3, 0.3), px = 0, py = 0; const l = [[0, 0]]; for (let j = 0; j < 3; j++) { a += rr(-0.7, 0.7); px += Math.cos(a) * s / 3; py += Math.sin(a) * s / 3; l.push([px, py]); } L.push(l); } add({ k: 8, x, y, L, c, max: life }); };
  const arcs = (x, y, f, r, c, life, w = 5) => add({ k: 9, x, y, f, r, c, max: life, w });   // 盾にぶつかった波（前がわだけの弧）
  const petal = (x, y, vx, vy, s, c, life) => add({ k: 10, x, y, vx, vy, s, c, max: life, rot: R() * TAU, vr: rr(-0.18, 0.18) });

  // ---------- 人の情報 ----------
  const near = (x, y) => { let b = null, bd = 85; for (const l of [game.p, game.cl]) for (const p of l) if (p && p.al && p.x !== undefined) { const z = szOf(p), d = Math.hypot(p.x + 20 * z - x, p.y + 30 * z - y); if (d < bd) { bd = d; b = p; } } return b; };
  const slotOf = p => { const i = game.p.indexOf(p); return i >= 0 ? i : game.cl.indexOf(p); };
  const cOf = p => { const i = slotOf(p); return p.isClone ? CLONE_COLOR : i >= 0 ? textCol(colOf(i)) : "#ffffff"; };
  const DUST = [["#f4efe2", "#e2d8c4"], ["#eef3dc", "#d5dfb8"], ["#f3f0ea", "#d9d2c4"], ["#e6dccf", "#c2b3a6"], ["#cdbde6", "#a48cc8"]];
  const dust = () => DUST[game.st | 0] || DUST[0];
  const punch = (x, y, a) => { if (a > zoomA) { zoomA = a; zx = x; zy = y; } };

  // ---------- 出来事 ----------
  const SKILL_COL = { bomber: "#ff9a3c", samurai: "#ff6a5a", archer: "#8be36a", teleporter: "#5ff4ff", berserker: "#ff4a2a", knight: "#ffd84a", ghost: "#d6c8ff", giant: "#ffb84a", copern: "#ff7ad9", okure: "#ff9cc8", nao: "#8ef0b4", clock: "#ffe08a", swapper: "#67e8f9", wrestler: "#ffb347", tengu: "#bff0ff", boomer: "#ffb03a", monado: "#7dd3fc", spider: "#f1f5ff", xbow: "#ffcf6a", wizard: "#b9a2ff", yaku: "#ff9fd0", yani: "#d6dde8", vamp: "#ff4a60", hadou: "#7dd8ff", gambler: "#7af0a8", cf: "#ff9a3a", camp: "#c8f08a", killua: "#9be8ff", villager: "#a6e86a", kobito: "#ff8a6a", gunman: "#ffd27a", fighter: "#ffb27a", mitsuba: "#c9a6ff" };
  function hit(x, y, d, f) {                        // 当たった: 相手の % がたまっているほど、色と大きさが派手になる
    const p = near(x, y), dm = p ? p.dm | 0 : 0, lv = dm >= 120 ? 2 : dm >= 60 ? 1 : 0, w = clamp((f || 1) * (0.8 + dm / 170), 0.25, 2.4), dir = d > 0 ? -0.35 : Math.PI + 0.35;
    const C = [["#ffe14a", "#fff7c2", "#ffb52e"], ["#ffa32e", "#ffe9a8", "#ff6a2a"], ["#ff4a3a", "#ffd0a0", "#ffef6a"]][lv];
    starB(x, y, 15 + 13 * w, C[0], "#ffffff", 8 + 2 * w, 8 + lv * 2); ring(x, y, 12, 40 + 26 * w, 5 + 1.5 * w, "#ffffff", 12);
    for (let i = room(7 + 6 * w); i > 0; i--) spark(x, y, dir + rr(-1, 1) * 0.75, rr(5, 11 + 5 * w), rr(12, 22), rr(2.2, 4.4), pick(C)); for (let i = room(3 + 2 * w); i > 0; i--) spark(x, y, dir + Math.PI + rr(-1, 1), rr(3, 7), rr(8, 14), rr(1.6, 2.8), "#ffffff");
    if (w > 0.85) { for (let i = room(6); i > 0; i--) { const a = R() * TAU; lineF(x + Math.cos(a) * 34, y + Math.sin(a) * 34, a, rr(18, 34) * w, 7, 3.4, "#ffffff", 9); } punch(x, y, Math.min(0.05, 0.016 * w)); }
    if (lv === 2) crack(x, y, 60 * w, "#ffef6a", 12); for (let i = room(2 + lv); i > 0; i--) puff(x, y, Math.cos(dir) * rr(1, 3), Math.sin(dir) * rr(0, 2) - 0.4, rr(7, 12), rr(16, 26), "#ffffff");
    if (p) { const s = seen.get(p); if (s) s.smoke = 14 + 14 * w; }
  }
  function block(x, y, d) {                         // 盾で受けた: 盾の前に波、はね返る火花
    const f = d > 0 ? -1 : 1, p = near(x, y), low = p && p.sh < 0.34, c = low ? "#ff8a7a" : p && p.sh < 0.67 ? "#ffe08a" : "#9fe4ff"; arcs(x, y, f, 30, c, 14, 6); arcs(x, y, f, 20, "#ffffff", 10, 4); starB(x + f * 4, y, 13, c, "#ffffff", 8, 6);
    for (let i = room(8); i > 0; i--) spark(x + f * 3, y + rr(-14, 14), (f > 0 ? 0 : Math.PI) + rr(-1.1, 1.1), rr(3.5, 9), rr(9, 16), rr(1.6, 3.2), pick([c, "#ffffff", "#fff0a8"]));
  }
  function shBreak(x, y) {                          // 盾が割れた
    ring(x, y, 10, 92, 9, "#bfeaff", 18); starB(x, y, 34, "#9fdcff", "#ffffff", 13, 11); crack(x, y, 70, "#ffffff", 14); for (let i = room(13); i > 0; i--) shard(x + rr(-6, 6), y + rr(-22, 22), rr(0, TAU), rr(2.5, 8), rr(5, 11), pick(["#eef7ff", "#bfe2fb", "#8fc4ee", "#ffffff"]), rr(26, 44)); punch(x, y, 0.03);
  }
  function skill(x, y, id, p) {                     // スキルを使った: キャラの色の輪と、立ちのぼる光
    const c = SKILL_COL[id] || "#ffffff", z = p ? szOf(p) : 1, fy = y + 30 * z; ring(x, fy, 8, 46 * z, 6, c, 16, 0.3, true); ring(x, y, 40 * z, 14, 4, c, 9);
    for (let i = room(7); i > 0; i--) lineF(x + rr(-24, 24) * z, fy - rr(0, 16), -Math.PI / 2, rr(12, 26) * z, rr(2.4, 4.6), rr(2, 3.6), pick([c, "#ffffff"]), rr(14, 24), R() < 0.5); for (let i = room(4); i > 0; i--) glow(x + rr(-20, 20), y + rr(-24, 24), 0, rr(-1.4, -0.4), rr(3, 6), c, rr(16, 28));
  }
  const kick = (x, y, d, n, s = 1) => { const C = dust(); for (let i = room(n); i > 0; i--) puff(x + rr(-5, 5), y - rr(1, 5), d * rr(0.6, 2.8) * s, rr(-1.3, -0.1) * s, rr(6, 11) * s, rr(16, 28), pick(C), true); };
  function event(e) {
    const k = e[0], x = e[1], y = e[2], d = e[3] || 1, f = e[4] || 0;
    if (k === "h") hit(x, y, d, f); else if (k === "b") block(x, y, d); else if (k === "k") { shBreak(x, y); if (f > 0) hit(x, y, d, f * 0.8); }
    else if (k === "sk") { const c = CHARS[e[3]] || CHARS[0], p = near(x, y); skill(x, y, c.id, p); if (window.SF3D) SF3D.cast(e[3], x, y); }
    else if (k === "sc") { const c = SKILL_COL[(CHARS[e[3]] || CHARS[0]).id] || "#ffffff"; for (let i = room(9); i > 0; i--) { const a = R() * TAU, l = rr(34, 54); add({ k: 11, x: x + Math.cos(a) * l, y: y + Math.sin(a) * l, tx: x, ty: y, s: rr(2, 4), c, max: rr(12, 20) }); } ring(x, y, 52, 16, 3, c, 14); }
    else if (k === "j") { kick(x, y, -1, 4); kick(x, y, 1, 4); ring(x, y, 6, 30, 4, "#ffffff", 11, 0.25, true); }
    else if (k === "dj") { ring(x, y, 8, 44, 6, "#ffffff", 14, 0.28); for (let i = room(6); i > 0; i--) lineF(x + rr(-16, 16), y + rr(4, 14), Math.PI / 2, rr(10, 22), rr(2, 4), 2.6, "#e8f8ff", 11); }
    else if (k === "dsh") { kick(x - d * 10, y, -d, 7, 1.15); for (let i = room(4); i > 0; i--) lineF(x - d * rr(6, 20), y - rr(8, 52), d > 0 ? Math.PI : 0, rr(22, 46), 2, rr(2, 3.4), "#ffffff", 11, true); }
    else if (k === "sl") { const p = near(x, y), dr = p ? p.f : 1, c = p ? SKILL_COL[chOf(p).id] || "#ffffff" : "#ffffff"; for (let i = room(9); i > 0; i--) lineF(x - dr * rr(0, 40), y + rr(-26, 26), dr > 0 ? Math.PI : 0, rr(34, 80), 3, rr(2, 4), pick(["#ffffff", c]), 14); kick(x - dr * 10, y + 30, -dr, 8, 1.4); }
    else if (k === "x" || k === "srx" || k === "yx") { const big = k === "x" ? 1.25 : 0.85, C = k === "yx" ? ["#c4b5fd", "#7c5ae0"] : ["#ffd84a", "#ff7a2a"]; starB(x, y, 62 * big, C[1], C[0], 15, 13); starB(x, y, 36 * big, "#ffffff", "#ffffff", 11, 10); ring(x, y, 20, 120 * big, 11, "#ffffff", 16); for (let i = room(9); i > 0; i--) { const a = R() * TAU; puff(x + Math.cos(a) * 14, y + Math.sin(a) * 14, Math.cos(a) * rr(1.4, 4), Math.sin(a) * rr(1.4, 4) - 0.6, rr(13, 24) * big, rr(26, 44), pick(["#5a5560", "#7a7380", "#ffb36a"])); } punch(x, y, 0.04); }
    else if (k === "crit" || k === "tip") { crack(x, y, 100, "#ffffff", 16); starB(x, y, 54, k === "tip" ? "#7dd3fc" : "#ffcf2e", "#ffffff", 15, 13); for (let i = room(12); i > 0; i--) { const a = i / 12 * TAU + rr(-0.1, 0.1); lineF(x + Math.cos(a) * 46, y + Math.sin(a) * 46, a, rr(40, 80), 8, 4, "#ffffff", 12); } punch(x, y, 0.06); }
    else if (k === "cn") { starB(x, y, 46, "#ffd84a", "#ffffff", 14, 12); ring(x, y, 14, 90, 9, "#ffe98a", 16); arcs(x, y, d > 0 ? 1 : -1, 50, "#ffffff", 14, 8); punch(x, y, 0.04); }
    else if (k === "acl") { const c = d === 9 ? "#c9efff" : SAM_COL[clamp(d, 1, 3) - 1]; ring(x, y, 60, 18, 6, c, 12); for (let i = room(8); i > 0; i--) lineF(x + rr(-26, 26), y + 30, -Math.PI / 2, rr(20, 44), 5, 3, c, 14); }
    else if (k === "tp") { for (const [a, b] of [[x, y], [e[3], e[4]]]) { ring(a, b, 4, 40, 5, "#a8f7ff", 13, 1.5); for (let i = room(5); i > 0; i--) lineF(a + rr(-18, 18), b + rr(-20, 34), -Math.PI / 2, rr(20, 46), 4, 3, "#8ff2ff", 13); } }
    else if (k === "rv") { ring(x, y, 10, 74, 7, "#ffffff", 20); for (let i = room(10); i > 0; i--) lineF(x + rr(-30, 30), y + 34, -Math.PI / 2, rr(30, 70), rr(3, 6), 4, pick(["#ffffff", "#ffe98a", "#bfeaff"]), rr(18, 28)); }
    else if (k === "mg" || k === "hwf") { const n = k === "mg" ? f : 1 + 2 * f; ring(x, y, 6, 26 + 14 * n, 6, k === "mg" ? (MAGIC[f - 1] || MAGIC[0]).col : "#7dd8ff", 13); starB(x, y, 14 + 6 * n, k === "mg" ? (MAGIC[f - 1] || MAGIC[0]).col : "#7dd8ff", "#ffffff", 9, 8); }
    else if (k === "nk") { ring(x, e[3], 10, 100, 10, "#e0f7ff", 17, 0.35); crack(x, e[3] - 6, 80, "#c8f4ff", 14); punch(x, e[3], 0.035); }
    else if (k === "st" || k === "vgf") { ring(x, y, 10, 90, 8, "#ffffff", 15, 0.28); kick(x, y, -1, 7, 1.6); kick(x, y, 1, 7, 1.6); }
    else if (k === "fl" || k === "flx") { for (let i = room(9); i > 0; i--) petal(x + rr(-10, 10), y - 10, rr(-2.4, 2.4), rr(-4, -1), rr(4, 7), pick(["#ff8fc0", "#ffc4de", "#ffffff"]), rr(36, 60)); }
    else if (k === "gb") { ring(x, y, 34, 10, 5, "#ffc98a", 10); }
    else if (k === "hm" && d === 5) starB(x, y, 30, "#ffd84a", "#ffffff", 14, 10);
  }
  // 場外へ飛ばされた: 出ていった端から、内側へ太い光の柱
  function ko(p, x, y) {
    const l = p.x + 20 - KO_L, r = KO_R - p.x - 20, b = KO_B - p.y - 30, t = p.y + 30 - KO_T, m = Math.min(l, r, b, t), a = m === l ? 0 : m === r ? Math.PI : m === b ? -Math.PI / 2 : Math.PI / 2, i = slotOf(p), c = i >= 0 ? textCol(colOf(i)) : "#ff6a4a";
    beam(x, y, a, c, 38); starB(x, y, 74, c, "#ffffff", 18, 15); ring(x, y, 20, 170, 13, "#ffffff", 24); for (let j = room(22); j > 0; j--) spark(x, y, a + rr(-0.9, 0.9), rr(7, 20), rr(18, 34), rr(3, 6), pick([c, "#ffffff", "#ffe14a"])); punch(x, y, 0.05);
  }

  // ---------- 毎コマ: 人の動きから出るもの ----------
  function people(dt) {
    if (game.ph === "lobby") return; const now = performance.now(), live = new Set();
    for (const l of [game.p, game.cl]) for (const p of l) {
      if (!p || !p.al || p.x === undefined) continue; live.add(p); const z = szOf(p), w = PLW * z, h = PLH * z, x = p.x + w / 2, fy = p.y + h; let s = seen.get(p); if (!s) { seen.set(p, s = { x: p.x, y: p.y, vx: 0, vy: 0, g: true, run: 0, smoke: 0, st: 0, gt: 0, tr: [], air: 0 }); }
      let dx = (p.x - s.x) / Math.max(0.2, dt), dy = (p.y - s.y) / Math.max(0.2, dt); if (Math.abs(dx) > 60 || Math.abs(dy) > 60) dx = dy = 0; s.vx += (dx - s.vx) * 0.6; s.vy += (dy - s.vy) * 0.6; s.x = p.x; s.y = p.y;
      const pl = platforms().find(o => fy > o.y - 3.5 && fy < o.y + 6 && p.x + w > o.x && p.x < o.x + o.w), g = !!pl && s.vy > -1.5; if (g && !s.g && s.air > 8 && s.fall > 4) { const k = clamp(s.fall / 11, 0.5, 1.5) * z; kick(x, fy, -1, 5 * k, k); kick(x, fy, 1, 5 * k, k); ring(x, fy, 8, 26 + 26 * k, 5, "#ffffff", 13, 0.24, true); }   // 着地
      s.air = g ? 0 : s.air + dt; s.fall = g ? 0 : Math.max(s.fall || 0, s.vy); s.g = g; const v = Math.hypot(s.vx, s.vy);
      if (g && Math.abs(s.vx) > 3 && !(p.gh > 0)) { s.run += Math.abs(s.vx) * dt; if (s.run > 64) { s.run = 0; kick(x - Math.sign(s.vx) * 10, fy, -Math.sign(s.vx), 2, 0.75 * z); } }   // 走る砂ぼこり
      if (p.s > 0 && v > 7) { s.smoke -= dt * 0.3; s.st += dt; if (s.st > 2.2 / q) { s.st = 0; const hot = (p.dm | 0) >= 100; puff(x + rr(-6, 6), p.y + h / 2 + rr(-8, 8), -s.vx * 0.08, -s.vy * 0.08, clamp(v * 0.8, 8, 17), rr(18, 30), hot ? pick(["#ffd9b0", "#ffb27a", "#f4f1ee"]) : pick(["#ffffff", "#e9edf4"]), true); if (v > 13) lineF(x + rr(-18, 18), p.y + h / 2 + rr(-24, 24), Math.atan2(-s.vy, -s.vx), rr(26, 50), 1, 2.6, "#ffffff", 10, true); } }   // 吹っ飛びの煙
      if (p.s > 0 || p.sp > 0 || p.rw > 0 || p.srT > 0 || p.msT > 0 || (p.a > 0 && (ATKS[p.ak] || {}).dash)) { s.gt += dt; if (window.SF3D && s.gt > (p.rw > 0 ? 5 : 3) / q && (v > 5 || p.rw > 0)) { s.gt = 0; SF3D.ghost(p, p.rw > 0 ? "#60a5fa" : p.s > 0 ? "#ffffff" : cOf(p), p.rw > 0 ? 24 : 13, p.rw > 0 ? 0.55 : p.s > 0 ? 0.34 : 0.5); } } else s.gt = 9;
      const every = (n, id) => { const o = s[id] = (s[id] || 0) + dt; if (o > n / q) { s[id] = 0; return true; } return false; };
      if ((p.dm | 0) >= 100 && p.s <= 0 && every((p.dm | 0) >= 150 ? 13 : 22, "e1")) puff(x + rr(-12, 12) * z, p.y - 2, rr(-0.3, 0.3), rr(-1.3, -0.7), rr(5, 9), rr(26, 40), (p.dm | 0) >= 150 ? "#ffb8a0" : "#f4f4f6");   // たまっている人の湯気
      if (p.bz > 0 && every(3, "e2")) glow(x + rr(-24, 24) * z, fy - rr(0, 40) * z, rr(-0.3, 0.3), rr(-2.6, -1.2), rr(4, 8) * z, pick(["#ff4a2a", "#ff8a2a", "#ffc93a"]), rr(16, 28), R() < 0.6);
      if (Math.max(p.ub | 0, p.ybt | 0) > 0 && every(6, "e3")) glow(x + rr(-24, 24), fy - rr(0, 54), 0, rr(-1.6, -0.7), rr(3, 5.5), pick(["#fff3a8", "#ffd84a"]), rr(20, 32));
      if (p.gt > 0 && every(7, "e4")) glow(x + rr(-40, 40), fy - rr(0, 30), 0, rr(-2, -1), rr(4, 7), "#ffcf6a", rr(20, 34), true); if (p.ach > 0 && every(4, "e5")) { const c = chOf(p).id === "samurai" ? SAM_COL[samLv(p.ach) - 1] : "#9be0ff", a = R() * TAU; add({ k: 11, x: x + Math.cos(a) * 50, y: p.y + 30 + Math.sin(a) * 44, tx: x + p.f * 14, ty: p.y + 30, s: rr(2, 4), c, max: 14 }); }
      if (p.ks > 0 && every(6, "e6")) { const c = SKILL_COL[chOf(p).id] || "#ffffff", a = R() * TAU; add({ k: 11, x: x + Math.cos(a) * 44, y: p.y + 30 + Math.sin(a) * 40, tx: x + p.f * 12, ty: p.y + 32, s: rr(1.8, 3.4), c, max: 15 }); }
      if (p.kr && every(5, "e7")) spark(x + rr(-20, 20), p.y + rr(0, 56), R() * TAU, rr(2, 5), rr(7, 12), 2, pick(["#c8f4ff", "#ffffff", "#ffe98a"])); if (p.nc > 0 || p.mb > 0) { if (every(14, "e8")) glow(x + rr(-16, 16), p.y + rr(10, 50), 0, 0.4, 4, p.mb > 0 ? "#6af09a" : "#aab4c4", 24); }
      // 剣の軌跡: 当たる間だけ、体の前から刃先まで。終わると細く消える
      const ak = ATKS[p.ak]; if (p.a > 0 && ak && p.a >= ak.on && p.a <= ak.off && p.ak !== 4 && p.ak !== AXE_AK && !(p.ach > 0) && !ak.ink) { if (!s.sl || s.sl.t > 0) { s.sl = { t: 0, p, back: !!ak.back, reach: ak.reach, low: ak.lowY || 0, c: p.ak === IAI_AK ? SAM_COL[clamp(p.achL | 0, 1, 3) - 1] : SKILL_COL[chOf(p).id] || "#ffe08a", z, f: ak.back ? -p.f : p.f }; const tx = x + s.sl.f * (w / 2 + ak.reach * z), ty = p.y + (30 + s.sl.low) * z; for (let i = room(3); i > 0; i--) spark(tx, ty + rr(-4, 4), (s.sl.f > 0 ? 0 : Math.PI) + rr(-0.5, 0.5), rr(3, 6), rr(7, 11), 2, "#ffffff"); } s.sl.x = p.x; s.sl.y = p.y; s.sl.k = clamp((p.a - ak.on + 2) / 4, 0, 1); } else if (s.sl) { s.sl.t += dt; if (s.sl.t > 8) s.sl = null; }
    }
    for (const p of seen.keys()) if (!live.has(p)) seen.delete(p); void now;
    if ((game.ph === "round" || game.ph === "match") && game.win >= 0 && R() < 0.35 * q * dt) { const v = camView; petal(rr(v.x0, v.x1), v.y0 - 8, rr(-0.8, 0.8), rr(1.2, 2.4), rr(5, 9), pick(["#ff5a4a", "#ffd84a", "#4ab8ff", "#5ad88a", "#ffffff", "#c88aff"]), 170); }   // 勝ちの紙ふぶき
  }
  function drawSlash(c) {
    for (const s0 of seen.values()) { const s = s0.sl; if (!s) continue; const f = s.f, z = s.z, fx = f > 0 ? s.x + PLW * z : s.x, y = s.y + (30 + s.low) * z, k = 1 - s.t / 8, L = (s.reach + 6) * z * (s.t > 0 ? 1 : s.k), x0 = fx - f * 12 * z, h = 13 * z * k, x1 = fx + f * L; if (k <= 0) continue;
      c.save(); glowAt(c, (x0 + x1) / 2, y, Math.abs(x1 - x0) * 0.62, s.c, 0.6 * k, h * 3.4); c.globalAlpha = 0.72 * k; c.fillStyle = s.c; c.beginPath(); c.moveTo(x0, y); c.quadraticCurveTo(fx + f * L * 0.55, y - h * 2.1, x1, y); c.quadraticCurveTo(fx + f * L * 0.55, y + h * 2.1, x0, y); c.fill();
      c.globalAlpha = 0.85 * k; c.fillStyle = "#ffffff"; c.beginPath(); c.moveTo(x0 + f * L * 0.25, y); c.quadraticCurveTo(fx + f * L * 0.6, y - h * 1.05, x1, y); c.quadraticCurveTo(fx + f * L * 0.6, y + h * 1.05, x0 + f * L * 0.25, y); c.fill(); c.restore(); }
  }
  // ---------- ステージの空気 ----------
  const AMB = [{ n: 12, c: ["#fffaf0", "#fff0c8"], k: "mote" }, { n: 11, c: ["#9adb6a", "#c8ef8a", "#ffd0e0"], k: "leaf" }, { n: 13, c: ["#fff3c0", "#ffffff"], k: "mote" }, { n: 11, c: ["#f7e2b0", "#ffb46a"], k: "ember" }, { n: 15, c: ["#ffb070", "#d8a8ff", "#8ff0ff"], k: "ember" }]; let ambSt = -1;
  function ambient(c, dt) {
    const st = game.st | 0, A = AMB[st] || AMB[0], v = camView, w = v.x1 - v.x0, h = v.y1 - v.y0; if (!(w > 0)) return; if (ambSt !== st) { amb.length = 0; ambSt = st; }
    const n = Math.round(A.n * q); while (amb.length < n) amb.push({ u: R(), v: R(), s: rr(0.6, 1.4), sp: rr(0.5, 1.4), c: pick(A.c), p: R() * 6 }); if (amb.length > n) amb.length = n; c.save();
    for (const a of amb) { a.p += dt * 0.03 * a.sp; let vx = 0, vy = 0; if (A.k === "leaf") { vx = -0.0011; vy = 0.0009; } else if (A.k === "ember") vy = -0.0011; else if (A.k === "mote") vy = -0.0004; else vx = 0.0005; a.u += (vx * a.sp + (A.k === "cloud" ? 0 : Math.sin(a.p) * 0.0004)) * dt; a.v += vy * a.sp * dt; a.u = ((a.u % 1) + 1) % 1; a.v = ((a.v % 1) + 1) % 1;
      const x = v.x0 - 30 + a.u * (w + 60), y = v.y0 - 30 + a.v * (h + 60); c.fillStyle = a.c;
      if (A.k === "leaf") { c.globalAlpha = 0.8; c.save(); c.translate(x, y); c.rotate(a.p * 2); c.scale(1, 0.35 + 0.4 * Math.abs(Math.sin(a.p * 3))); c.beginPath(); c.ellipse(0, 0, 5 * a.s, 3 * a.s, 0, 0, TAU); c.fill(); c.restore(); }
      else if (A.k === "cloud") { c.globalAlpha = 0.16; c.beginPath(); c.ellipse(x, y, 46 * a.s, 5 * a.s, 0, 0, TAU); c.fill(); }
      else { c.globalAlpha = 0.28 + 0.4 * Math.abs(Math.sin(a.p * 2.4)); c.beginPath(); c.arc(x, y, (A.k === "mote" ? 2.2 : 2.6) * a.s, 0, TAU); c.fill(); } }
    c.restore();
  }
  // 足もとの影: いちばん近い足場の上に、高さで薄くなる丸
  function shadows(c) {
    c.save(); const pf = platforms();
    for (const l of [game.p, game.cl]) for (const p of l) { if (!p || !p.al || p.x === undefined || p.gh > 0) continue; const z = szOf(p), x = p.x + PLW * z / 2, fy = p.y + PLH * z; let t = null; for (const o of pf) if (x > o.x - 6 && x < o.x + o.w + 6 && o.y >= fy - 6 && (!t || o.y < t.y)) t = o; if (!t) continue; const d = t.y - fy, k = clamp(1 - d / 260, 0, 1); if (k <= 0) continue; const w0 = Math.max(t.x, x - 24 * z * (0.6 + 0.4 * k)), w1 = Math.min(t.x + t.w, x + 24 * z * (0.6 + 0.4 * k)); if (w1 - w0 < 4) continue; const X = (w0 + w1) / 2, W2 = (w1 - w0) / 2; c.globalAlpha = 1; glowAt(c, X, t.y + 2.5, W2 * 1.45, "#120e1e", 0.6 * k, 7.5 * z); glowAt(c, X, t.y + 1.5, W2 * 0.95, "#120e1e", 0.6 * k * k, 3.6 * z); }
    c.restore();
  }

  // ---------- 動かす・描く ----------
  function update(dt) {
    T += dt; slow += (Math.min(60, dt * 16.667) - slow) * 0.03; q = clamp(q + (slow > 22 ? -0.01 : slow < 18.5 ? 0.004 : 0), 0.4, 1); zoomA *= Math.pow(0.82, dt); if (zoomA < 0.001) zoomA = 0;
    for (const L of [P, back]) for (let i = L.length - 1; i >= 0; i--) { const o = L[i]; o.t += dt; if (o.t >= o.max) { L[i] = L[L.length - 1]; L.pop(); continue; } if (o.vx !== undefined) { o.x += o.vx * dt; o.y += o.vy * dt; const dr = Math.pow(o.k === 1 ? 0.92 : o.k === 0 ? 0.93 : 0.975, dt); o.vx *= dr; o.vy *= dr; if (o.k === 0) o.vy += o.g * dt; else if (o.k === 4) { o.vy += 0.26 * dt; o.rot += o.vr * dt; } else if (o.k === 10) { o.vy += 0.05 * dt; o.vx += Math.sin(o.t * 0.12 + o.s) * 0.05 * dt; o.rot += o.vr * dt; } } else if (o.k === 6) { o.x += Math.cos(o.a) * o.v * dt; o.y += Math.sin(o.a) * o.v * dt; } }
    people(dt);
  }
  function poly(c, n, r1, r2, rot, js) { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, r = (i % 2 ? r2 : r1) * js[i]; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); }
  function draw(c, L) {
    c.save(); c.lineCap = "round"; c.lineJoin = "round";
    for (const o of L) {
      const u = o.t / o.max, k = 1 - u;
      switch (o.k) {
        case 0: { const l = 2.1, v = Math.hypot(o.vx, o.vy) || 1, w = o.w * (0.35 + 0.65 * k), nx = -o.vy / v * w * 0.6, ny = o.vx / v * w * 0.6; c.globalAlpha = Math.min(1, k * 2.4); c.fillStyle = o.c; c.beginPath(); c.moveTo(o.x + nx, o.y + ny); c.lineTo(o.x + o.vx / v * w, o.y + o.vy / v * w); c.lineTo(o.x - nx, o.y - ny); c.lineTo(o.x - o.vx * l, o.y - o.vy * l); c.closePath(); c.fill(); break; }
        case 1: { const s = o.s * (0.6 + 0.85 * Math.sqrt(u)); c.globalAlpha = 1; smokeAt(c, o.x, o.y, s, o.c, 0.86 * Math.min(1, k * 1.5), o.sd | 0); break; }
        case 2: {                                    // 当たりの星: 色の光 → 黒いふち → 色 → 明るい中 → 白い芯
          const s = o.s * (u < 0.25 ? 0.55 + 1.8 * u : 1 + 0.12 * u) * (u > 0.6 ? 1 - (u - 0.6) * 1.6 : 1), a = Math.min(1, k * 2.6); c.globalAlpha = 1; glowAt(c, o.x, o.y, s * 2.1, o.c, 0.75 * a); c.save(); c.translate(o.x, o.y); c.globalAlpha = a;
          poly(c, o.n, s, s * 0.48, o.rot, o.js); c.fillStyle = o.c; c.fill(); c.lineWidth = clamp(s * 0.07, 1.6, 3.4); c.strokeStyle = INK; c.stroke(); poly(c, o.n, s * 0.76, s * 0.38, o.rot + 0.06, o.js); c.globalAlpha = a * 0.5; c.fillStyle = "#ffffff"; c.fill(); c.globalAlpha = a; poly(c, o.n, s * 0.55, s * 0.27, o.rot + 0.12, o.js); c.fillStyle = o.c2; c.fill(); c.restore(); c.globalAlpha = 1; glowAt(c, o.x, o.y, s * 0.62, "#ffffff", a); break; }
        case 3: { const r = Math.max(0.5, o.r0 + (o.r1 - o.r0) * (1 - k * k)), a = Math.min(1, k * 1.7); c.strokeStyle = o.c; for (const [m, q] of [[2.6, 0.28], [1, 1]]) { c.globalAlpha = a * q; c.lineWidth = Math.max(0.5, o.w * k * m); c.beginPath(); c.ellipse(o.x, o.y, r, Math.max(0.5, r * o.sy), 0, 0, TAU); c.stroke(); } break; }
        case 4: { c.save(); c.translate(o.x, o.y); c.rotate(o.rot); c.globalAlpha = Math.min(1, k * 2.5); c.beginPath(); for (let i = 0; i < o.n; i++) { const a = i / o.n * TAU; c.lineTo(Math.cos(a) * o.s, Math.sin(a) * o.s * 0.62); } c.closePath(); c.fillStyle = o.c; c.fill(); c.strokeStyle = "#3a4a66"; c.lineWidth = 1.4; c.stroke(); c.restore(); break; }
        case 5: { const s = o.s * (0.5 + 0.5 * k); c.globalAlpha = 1; glowAt(c, o.x, o.y, s * 2.6, o.c, 0.9 * k); glowAt(c, o.x, o.y, s * 1.1, "#ffffff", k); break; }
        case 6: { const l = o.len * (0.4 + 0.6 * k); c.globalAlpha = Math.min(1, k * 1.8) * 0.9; c.strokeStyle = o.c; c.lineWidth = o.w * k; c.beginPath(); c.moveTo(o.x, o.y); c.lineTo(o.x + Math.cos(o.a) * l, o.y + Math.sin(o.a) * l); c.stroke(); break; }
        case 7: { const w = 70 * (u < 0.15 ? u / 0.15 : Math.pow(k, 0.8)), L2 = 620; c.globalAlpha = 1; glowAt(c, o.x, o.y, w * 4.2, o.c, 0.8 * Math.min(1, k * 2)); c.save(); c.translate(o.x, o.y); c.rotate(o.a); for (const [m, col, al] of [[1.5, o.c, 0.35], [1, o.c, 0.85], [0.6, "#ffe98a", 0.9], [0.32, "#ffffff", 1]]) { c.globalAlpha = al * Math.min(1, k * 2); c.fillStyle = col; c.beginPath(); c.moveTo(-60, -w * m); c.quadraticCurveTo(L2 * 0.35, -w * m * 0.8, L2 * (0.7 + 0.3 * u), 0); c.quadraticCurveTo(L2 * 0.35, w * m * 0.8, -60, w * m); c.closePath(); c.fill(); } c.restore(); break; }
        case 8: { c.save(); c.translate(o.x, o.y); c.globalAlpha = Math.min(1, k * 2.4); for (const [w, col] of [[7, INK], [3.4, o.c]]) { c.strokeStyle = col; c.lineWidth = w * k; for (const l of o.L) { c.beginPath(); const m = Math.min(l.length, 1 + Math.ceil(u * 9)); for (let i = 0; i < m; i++) c.lineTo(l[i][0], l[i][1]); c.stroke(); } } c.restore(); break; }
        case 9: { const r = o.r * (0.7 + 0.9 * u); c.globalAlpha = Math.min(1, k * 1.8); c.strokeStyle = o.c; c.lineWidth = o.w * k; c.beginPath(); c.ellipse(o.x - o.f * r * 0.35, o.y, r * 0.6, r * 1.15, 0, o.f > 0 ? -1.1 : Math.PI - 1.1, o.f > 0 ? 1.1 : Math.PI + 1.1); c.stroke(); break; }
        case 10: { c.save(); c.translate(o.x, o.y); c.rotate(o.rot); c.scale(1, 0.35 + 0.6 * Math.abs(Math.sin(o.t * 0.14 + o.s))); c.globalAlpha = Math.min(1, k * 3); c.fillStyle = o.c; c.fillRect(-o.s / 2, -o.s * 0.35, o.s, o.s * 0.7); c.restore(); break; }
        case 11: { const e = u * u, x = o.x + (o.tx - o.x) * e, y = o.y + (o.ty - o.y) * e; c.globalAlpha = Math.min(1, u * 3); c.strokeStyle = o.c; c.lineWidth = o.s; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (o.x - o.tx) * 0.16 * k, y + (o.y - o.ty) * 0.16 * k); c.stroke(); break; }
      }
    }
    c.restore();
  }
  // 前からある火花（parts）と輪（rings）: 四角の粒をやめて、流れる線・丸・かけらに
  function parts2(c, L) {
    c.save(); c.lineCap = "round";
    for (const o of L) { const k = o.life / o.max; c.globalAlpha = Math.min(1, k * 2);
      if (o.round) smokeAt(c, o.x, o.y, Math.max(0.6, o.s * (1.3 - 0.5 * k) / 2), o.c, 0.9, o.s * 97);
      else if (o.flat) { c.fillStyle = o.c; c.save(); c.translate(o.x, o.y); c.rotate(o.rot); c.beginPath(); c.moveTo(-o.s * 0.6, 0); c.lineTo(0, -o.s * 0.34); c.lineTo(o.s * 0.6, 0); c.lineTo(0, o.s * 0.34); c.closePath(); c.fill(); c.restore(); }
      else { const v = Math.hypot(o.vx, o.vy), l = v > 1 ? 1.6 : 0; c.strokeStyle = o.c; c.lineWidth = o.s * (0.4 + 0.5 * k); c.beginPath(); c.moveTo(o.x, o.y); c.lineTo(o.x - o.vx * l + 0.01, o.y - o.vy * l); c.stroke(); } }
    c.restore();
  }
  function rings2(c, L) {
    c.save(); for (const r of L) { const k = 1 - r.t / r.max, rad = Math.max(0.5, (r.r0 || 8) + r.t * (r.sp || 5.5)), sy = r.sy || 1; c.globalAlpha = Math.min(1, k * 1.5); c.strokeStyle = r.c; c.lineWidth = 1 + 6 * k; c.beginPath(); c.ellipse(r.x, r.y, rad, rad * sy, 0, 0, TAU); c.stroke(); c.globalAlpha *= 0.8; c.strokeStyle = "#ffffff"; c.lineWidth = 0.6 + 2 * k; c.beginPath(); c.ellipse(r.x, r.y, rad, rad * sy, 0, 0, TAU); c.stroke(); } c.restore();
  }
  // つかえなくなっても試合は止めない
  const safe = f => { let n = 0; return (...a) => { if (n > 20) return; try { return f(...a); } catch (e) { if (!n++) console.error("fx2", e); } }; };
  window.Fx2 = {
    glow: glowAt, smoke: smokeAt, orb, crescent, pillar, gauge, cord, lights: Object.fromEntries(Object.entries(lights).map(([k, f]) => [k, (...a) => { if (lights["x" + k]) return false; try { return f(...a) !== false; } catch (e) { lights["x" + k] = 1; console.error("fx2 " + k, e); return false; } }])),
    event: safe(event), ko: safe(ko), update: safe(update), back: safe((c, dt) => { ambient(c, dt); }), under: safe((c, dt) => { shadows(c); draw(c, back); if (window.SF3D) SF3D.drawGhosts(c, dt); }), front: safe(c => { drawSlash(c); draw(c, P); }), parts: safe(parts2), rings: safe(rings2),
    zoom: safe(c => { if (zoomA > 0) { c.translate(zx, zy); c.scale(1 + zoomA, 1 + zoomA); c.translate(-zx, -zy); } }), stat: () => ({ n: P.length, b: back.length, q }), clear() { P.length = back.length = 0; seen.clear(); },
  };
})();

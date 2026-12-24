// tex3d.js（2026-12-24 作成）: 素因数バトルの 3D で使う絵。すべてその場で canvas に描く（画像ファイルは使わない）。
// 世界は「放課後の学校」。tile = くり返して使う面（1 枚が何 m 分かを持つ）、atlas = 黒板・掲示物・看板などを 1 枚に集めたもの
// 絵は使うときに 1 回だけ描いて、あとは使い回す
let THREE, ANISO = 4;
export function initTex(T, renderer) { THREE = T; ANISO = Math.min(3, renderer.capabilities.getMaxAnisotropy()); }

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const mk = (w, h = w) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
// ---- むらと粒（はしがつながる） ----
let GRAIN, CLOUD;
function noise() {
  if (GRAIN) return;
  const R = rng(5), n = 256;
  GRAIN = mk(n); let g = GRAIN.getContext("2d"), d = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const v = 128 + (R() + R() - 1) * 120; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; }
  g.putImageData(d, 0, 0);
  CLOUD = mk(n); g = CLOUD.getContext("2d"); d = g.createImageData(n, n);
  const oct = [4, 9, 21, 48].map(k => ({ k, v: Array.from({ length: k * k }, () => R()) })), amp = [1, .7, .5, .35], tot = 2.55;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let s = 0;
    for (let q = 0; q < 4; q++) {
      const { k, v } = oct[q], fx = x / n * k, fy = y / n * k, i = Math.floor(fx), j = Math.floor(fy); let u = fx - i, w = fy - j; u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w);
      const i2 = (i + 1) % k, j2 = (j + 1) % k;
      s += amp[q] * ((v[j * k + i] * (1 - u) + v[j * k + i2] * u) * (1 - w) + (v[j2 * k + i] * (1 - u) + v[j2 * k + i2] * u) * w);
    }
    const v = 128 + (s / tot - .5) * 330, p = (y * n + x) * 4; d.data[p] = d.data[p + 1] = d.data[p + 2] = v; d.data[p + 3] = 255;
  }
  g.putImageData(d, 0, 0);
}
const over = (c, img, a, w, h, nx = 1, ny = nx, mode = "overlay") => { c.save(); c.globalAlpha = a; c.globalCompositeOperation = mode; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) c.drawImage(img, i * w / nx, j * h / ny, w / nx, h / ny); c.restore(); };
const grain = (c, w, h, a, k = 2) => over(c, GRAIN, a, w, h, k);
const cloud = (c, w, h, a, k = 1, mode) => over(c, CLOUD, a, w, h, k, k, mode);
// はしをまたぐものは反対側にも描く
const wrap = (w, h, x, y, r, f) => { for (const ox of x - r < 0 ? [0, w] : x + r > w ? [0, -w] : [0]) for (const oy of y - r < 0 ? [0, h] : y + r > h ? [0, -h] : [0]) f(x + ox, y + oy); };
function streaks(c, w, h, R, n, col, a) {   // 雨だれ
  for (let i = 0; i < n; i++) { const x = R() * w, y = R() * h * .3, l = h * (.2 + R() * .6), ww = 2 + R() * 9, g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, `rgba(${col},${a * (.4 + R() * .6)})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x, y, ww, l); }
}
function boards(c, w, h, bw, R, base, opt = {}) {   // 板張り（横に長い板を縦に並べる）。bw = 板の幅 px
  const n = Math.round(h / bw), bh = h / n;
  for (let i = 0; i < n; i++) {
    let x = -(R() * w * .8); const y = i * bh;
    const segs = []; while (x < w) { const l = (opt.len || .6) * w * (.6 + R() * .8); segs.push([x, l]); x += l; }
    for (const [sx, l] of segs) {
      const k = (R() - .5) * (opt.v || 26);
      c.fillStyle = `rgb(${base[0] + k},${base[1] + k * .9},${base[2] + k * .7})`; c.fillRect(sx, y, l, bh);
      c.globalAlpha = .16; c.strokeStyle = opt.vein || "#5a3414"; c.lineWidth = 1;
      const m = Math.max(1, Math.round(bh / 7)); for (let q = 0; q < m; q++) { const yy = y + bh * (q + .3 + R() * .5) / m; c.beginPath(); c.moveTo(sx, yy); c.bezierCurveTo(sx + l * .3, yy + (R() - .5) * bh * .5, sx + l * .7, yy + (R() - .5) * bh * .5, sx + l, yy); c.stroke(); }
      c.globalAlpha = 1;
      c.fillStyle = opt.seam || "rgba(50,26,8,.55)"; c.fillRect(sx, y, opt.sw || 2, bh);
    }
    c.fillStyle = opt.seam || "rgba(50,26,8,.55)"; c.fillRect(0, y, w, opt.sw || 2); c.fillStyle = "rgba(255,240,210,.18)"; c.fillRect(0, y + (opt.sw || 2), w, 1);
  }
}
// ================= くり返しの面 =================
// 名前: [px, 1 枚の幅 m, 高さ m, 描く]
const TILE = {
  sand: [1024, 6, 6, (c, w, h, R) => {   // 校庭の砂
    c.fillStyle = "#cfb48a"; c.fillRect(0, 0, w, h); cloud(c, w, h, .5); cloud(c, w, h, .3, 3); grain(c, w, h, .42, 4);
    for (let i = 0; i < 900; i++) { const x = R() * w, y = R() * h, r = .6 + R() * 1.9; c.fillStyle = R() < .5 ? "rgba(110,84,52,.45)" : "rgba(255,240,212,.5)"; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    c.lineCap = "round";   // 靴あと・すべったあと
    for (let i = 0; i < 26; i++) { const x = R() * w, y = R() * h, a = R() * 6.3; wrap(w, h, x, y, 60, (X, Y) => { c.save(); c.translate(X, Y); c.rotate(a); c.strokeStyle = "rgba(96,70,40,.13)"; c.lineWidth = 11; c.beginPath(); c.moveTo(0, 0); c.lineTo(20 + (i % 5) * 7, 0); c.stroke(); c.strokeStyle = "rgba(255,238,206,.16)"; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 7); c.lineTo(24 + (i % 5) * 7, 7); c.stroke(); c.restore(); }); }
  }],
  conc: [512, 3.6, 3.6, (c, w, h, R) => {   // 打ち放しコンクリート（型わくのつぎ目と丸い穴）
    c.fillStyle = "#b9b4a8"; c.fillRect(0, 0, w, h); cloud(c, w, h, .45); cloud(c, w, h, .3, 2); grain(c, w, h, .22);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) { c.fillStyle = `rgba(${R() < .5 ? "0,0,0" : "255,250,235"},${R() * .06})`; c.fillRect(i * w / 2, j * h / 4, w / 2, h / 4); }
    c.fillStyle = "rgba(50,44,36,.34)"; for (let i = 0; i < 2; i++) c.fillRect(i * w / 2, 0, 2, h); for (let j = 0; j < 4; j++) c.fillRect(0, j * h / 4, w, 2);
    c.fillStyle = "rgba(255,250,235,.25)"; for (let i = 0; i < 2; i++) c.fillRect(i * w / 2 + 2, 0, 1, h); for (let j = 0; j < 4; j++) c.fillRect(0, j * h / 4 + 2, w, 1);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = (i + .5) * w / 4, y = (j + .5) * h / 4; c.fillStyle = "rgba(60,54,46,.5)"; c.beginPath(); c.arc(x, y, 4.2, 0, 7); c.fill(); c.fillStyle = "rgba(255,250,235,.35)"; c.beginPath(); c.arc(x + .8, y + 1.6, 3.4, 0, 7); c.fill(); }
    streaks(c, w, h, R, 14, "60,52,40", .14);
  }],
  brick: [512, 1.92, 1.92, (c, w, h, R) => {   // れんが
    c.fillStyle = "#b5a48f"; c.fillRect(0, 0, w, h); const nx = 8, ny = 24, bw = w / nx, bh = h / ny;
    for (let j = 0; j < ny; j++) for (let i = -1; i < nx; i++) {
      const x = (i + (j % 2) / 2) * bw, k = (R() - .5) * 46, dk = R() < .1 ? -34 : 0; c.fillStyle = `rgb(${164 + k + dk},${88 + k * .7 + dk * .7},${62 + k * .5 + dk * .5})`;
      const X = i === nx - 1 && j % 2 ? x : x; for (const o of i === -1 && j % 2 ? [0, w] : [0]) { c.fillRect(X + o + 1.5, j * bh + 1.5, bw - 3, bh - 3); c.save(); c.fillStyle = "rgba(255,226,190,.2)"; c.fillRect(X + o + 1.5, j * bh + 1.5, bw - 3, 2); c.fillStyle = "rgba(40,12,4,.28)"; c.fillRect(X + o + 1.5, j * bh + bh - 4, bw - 3, 2.5); c.restore(); }
      c.fillStyle = "#b5a48f";
    }
    grain(c, w, h, .4); cloud(c, w, h, .35, 2);
  }],
  pave: [512, 2, 2, (c, w, h, R) => {   // コンクリートの平板
    c.fillStyle = "#a59c8c"; c.fillRect(0, 0, w, h); const n = 4, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const k = (R() - .5) * 20; c.fillStyle = `rgb(${190 + k},${182 + k},${166 + k})`; c.fillRect(i * s + 2, j * s + 2, s - 4, s - 4); c.fillStyle = "rgba(255,250,236,.3)"; c.fillRect(i * s + 2, j * s + 2, s - 4, 2); c.fillStyle = "rgba(40,30,20,.2)"; c.fillRect(i * s + 2, j * s + s - 5, s - 4, 3); }
    grain(c, w, h, .4); cloud(c, w, h, .4);
  }],
  slope: [512, 1.2, 1.2, (c, w, h, R) => {   // 坂: すべり止めの丸いみぞ
    c.fillStyle = "#b3aca0"; c.fillRect(0, 0, w, h); cloud(c, w, h, .4); grain(c, w, h, .4);
    const n = 6, s = w / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + (j % 2 ? .75 : .25)) * s, y = (j + .5) * s; for (const X of [x, x - w]) { c.lineWidth = 8; c.strokeStyle = "rgba(56,48,38,.52)"; c.beginPath(); c.arc(X, y, s * .28, 0, 7); c.stroke(); c.lineWidth = 3; c.strokeStyle = "rgba(255,250,235,.42)"; c.beginPath(); c.arc(X, y + 2.5, s * .29, .3, 2.8); c.stroke(); } }
  }],
  plank: [512, 2, 2, (c, w, h, R) => {   // 木の板
    boards(c, w, h, 46, R, [176, 124, 74], { len: .9, v: 34, sw: 3 }); grain(c, w, h, .22); cloud(c, w, h, .4, 1);
    for (let i = 0; i < 11; i++) for (const x of [w * .07, w * .57]) { c.fillStyle = "rgba(50,34,22,.75)"; c.beginPath(); c.arc(x, (i + .5) * h / 11, 2.6, 0, 7); c.fill(); }
  }],
  vault: [512, 1.72, 2.6, (c, w, h, R) => {   // 跳び箱の横（上から: 白い布、木の段。段の番号は素数）
    const M = h / 2.6, pad = .2 * M, st = .26 * M, P = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29];
    boards(c, w, h, st, R, [214, 168, 106], { len: 3, v: 12, sw: 1, seam: "rgba(90,50,18,.2)" });
    for (let i = 0; i < 10; i++) {
      const y = pad + i * st; const g = c.createLinearGradient(0, y, 0, y + st); g.addColorStop(0, "rgba(255,240,205,.4)"); g.addColorStop(.12, "rgba(255,240,205,0)"); g.addColorStop(.86, "rgba(70,34,8,0)"); g.addColorStop(1, "rgba(60,28,6,.55)"); c.fillStyle = g; c.fillRect(0, y, w, st);
      c.fillStyle = "#3a1e0a"; c.fillRect(0, y + st - 3, w, 3);
      for (const s of [-1, 1]) { const x = w / 2 + s * w * .235; c.fillStyle = "#4a2810"; c.beginPath(); c.roundRect(x - 30, y + st * .36, 60, st * .3, 8); c.fill(); c.fillStyle = "rgba(255,226,170,.5)"; c.fillRect(x - 26, y + st * .67, 52, 2); }   // 手をかける穴
      c.fillStyle = "#22180e"; c.font = `900 ${st * .66}px "M PLUS Rounded 1c",sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(P[i], w / 2, y + st * .52);
    }
    c.fillStyle = "#ece5d2"; c.fillRect(0, 0, w, pad); const g = c.createLinearGradient(0, 0, 0, pad); g.addColorStop(0, "rgba(255,255,255,.7)"); g.addColorStop(.5, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(90,70,40,.5)"); c.fillStyle = g; c.fillRect(0, 0, w, pad);
    c.strokeStyle = "rgba(120,96,60,.8)"; c.setLineDash([7, 5]); c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, pad - 7); c.lineTo(w, pad - 7); c.stroke(); c.setLineDash([]);
    for (let i = 0; i < 26; i++) { c.fillStyle = "#8a6a3a"; c.beginPath(); c.arc((i + .5) * w / 26, pad - 2, 2.2, 0, 7); c.fill(); }
    grain(c, w, h, .16);
  }],
  canvas: [256, 1, 1, (c, w, h, R) => {   // 白い布（跳び箱の上・マット）
    c.fillStyle = "#e6dfcc"; c.fillRect(0, 0, w, h); c.globalAlpha = .1; c.fillStyle = "#6a5a3a"; for (let i = 0; i < w; i += 4) { c.fillRect(i, 0, 1, h); c.fillRect(0, i, w, 1); } c.globalAlpha = 1; cloud(c, w, h, .5); grain(c, w, h, .25);
    for (let i = 0; i < 9; i++) { const x = R() * w, y = R() * h; c.fillStyle = "rgba(110,90,60,.1)"; c.beginPath(); c.ellipse(x, y, 8 + R() * 16, 4 + R() * 6, R() * 3, 0, 7); c.fill(); }
  }],
  shed: [512, 1.6, 2.4, (c, w, h, R) => {   // 物置: 波の鉄板
    c.fillStyle = "#b9c2b2"; c.fillRect(0, 0, w, h); const n = 16, s = w / n;
    for (let i = 0; i < n; i++) { const g = c.createLinearGradient(i * s, 0, (i + 1) * s, 0); g.addColorStop(0, "rgba(40,54,48,.42)"); g.addColorStop(.18, "rgba(255,255,250,.42)"); g.addColorStop(.5, "rgba(255,255,250,.06)"); g.addColorStop(.86, "rgba(40,54,48,.12)"); g.addColorStop(1, "rgba(40,54,48,.44)"); c.fillStyle = g; c.fillRect(i * s, 0, s, h); }
    c.fillStyle = "rgba(40,50,44,.5)"; c.fillRect(0, h * .32, w, 3); c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(0, h * .32 + 3, w, 2);
    streaks(c, w, h, R, 16, "120,72,34", .22); cloud(c, w, h, .22, 2); grain(c, w, h, .12);
  }],
  metal: [512, 2.4, 2.4, (c, w, h, R) => {   // 折板の屋根（緑青色）
    c.fillStyle = "#5d8f86"; c.fillRect(0, 0, w, h); const n = 8, s = w / n;
    for (let i = 0; i < n; i++) { c.fillStyle = "rgba(255,255,245,.3)"; c.fillRect(i * s + s * .1, 0, s * .1, h); c.fillStyle = "rgba(255,255,245,.12)"; c.fillRect(i * s + s * .2, 0, s * .3, h); c.fillStyle = "rgba(10,34,34,.4)"; c.fillRect(i * s + s * .5, 0, s * .08, h); c.fillStyle = "rgba(10,34,34,.16)"; c.fillRect(i * s + s * .58, 0, s * .42, h); }
    cloud(c, w, h, .4); streaks(c, w, h, R, 16, "130,70,30", .3); grain(c, w, h, .18);
  }],
  block: [512, 1.6, 1.6, (c, w, h, R) => {   // コンクリートブロック（ペンキぬり）
    c.fillStyle = "#cfc6b0"; c.fillRect(0, 0, w, h); const nx = 4, ny = 8, bw = w / nx, bh = h / ny;
    for (let j = 0; j < ny; j++) for (let i = -1; i <= nx; i++) { const x = (i + (j % 2) / 2) * bw, k = ((i * 7 + j * 13 + 40) % 5 - 2) * 3; c.fillStyle = `rgb(${223 + k},${213 + k},${190 + k})`; c.fillRect(x + 2, j * bh + 2, bw - 4, bh - 4); c.fillStyle = "rgba(255,255,245,.5)"; c.fillRect(x + 2, j * bh + 2, bw - 4, 2); c.fillStyle = "rgba(70,56,34,.28)"; c.fillRect(x + 2, j * bh + bh - 4, bw - 4, 3); c.fillRect(x + bw - 4, j * bh + 2, 2, bh - 4); }
    cloud(c, w, h, .35, 2); grain(c, w, h, .34); streaks(c, w, h, R, 9, "80,64,40", .12);
  }],
  wall: [1024, 3.5, 3.5, (c, w, h, R) => {   // 校舎の中の壁: 上はしっくい、下は木の腰板
    const M = h / 3.5, base = h - 1.0 * M;
    c.fillStyle = "#e9dfc6"; c.fillRect(0, 0, w, base); cloud(c, w, h, .3); grain(c, w, h, .2, 4);
    c.save(); c.beginPath(); c.rect(0, base, w, h - base); c.clip();
    c.save(); c.translate(0, h); c.rotate(-Math.PI / 2); boards(c, h - base, w, .125 * M, R, [172, 118, 68], { len: 4, v: 22, sw: 3 }); c.restore();
    c.restore();
    c.fillStyle = "#8a5a30"; c.fillRect(0, base - .07 * M, w, .09 * M); c.fillStyle = "rgba(255,232,190,.55)"; c.fillRect(0, base - .07 * M, w, 4); c.fillStyle = "rgba(40,18,4,.45)"; c.fillRect(0, base + .02 * M, w, 6);
    c.fillStyle = "#5a3a20"; c.fillRect(0, h - .1 * M, w, .1 * M); c.fillStyle = "rgba(255,232,190,.3)"; c.fillRect(0, h - .1 * M, w, 3);
    c.fillStyle = "rgba(120,96,60,.06)"; for (let i = 0; i < 12; i++) { const x = R() * w, y = base - R() * M * .5; c.beginPath(); c.ellipse(x, y, 6 + R() * 26, 2 + R() * 4, R() * 3, 0, 7); c.fill(); }
    c.fillStyle = "#c9bb98"; c.fillRect(0, .22 * M, w, 5); c.fillStyle = "rgba(90,70,40,.35)"; c.fillRect(0, .22 * M + 5, w, 3);
  }],
  facade: [1024, 3.5, 3.5, (c, w, h, R) => {   // 校舎・団地の外の壁
    c.fillStyle = "#dfd3b8"; c.fillRect(0, 0, w, h); cloud(c, w, h, .4); cloud(c, w, h, .25, 3); grain(c, w, h, .34, 4);
    streaks(c, w, h, R, 26, "88,70,46", .13); const M = h / 3.5;
    c.fillStyle = "rgba(80,64,42,.4)"; c.fillRect(0, h - 4, w, 4); c.fillRect(w / 2, 0, 3, h); c.fillStyle = "rgba(255,250,232,.5)"; c.fillRect(0, h - 7, w, 3); c.fillRect(w / 2 + 3, 0, 2, h);
    c.strokeStyle = "rgba(70,56,38,.28)"; c.lineWidth = 1.6; for (let i = 0; i < 3; i++) { let x = R() * w, y = R() * h * .5; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 7; k++) { x += (R() - .5) * 40; y += 20 + R() * 30; c.lineTo(x, y); } c.stroke(); }
  }],
  ptile: [512, 2.4, 2.4, (c, w, h, R) => {   // 廊下の P タイル
    const n = 8, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const k = (R() - .5) * 14, g = (i + j) % 2; c.fillStyle = g ? `rgb(${206 + k},${196 + k},${166 + k})` : `rgb(${150 + k},${168 + k},${140 + k})`; c.fillRect(i * s, j * s, s, s); c.strokeStyle = "rgba(60,54,38,.35)"; c.lineWidth = 1.4; c.strokeRect(i * s, j * s, s, s); }
    c.globalAlpha = .13; for (let i = 0; i < 70; i++) { c.strokeStyle = R() < .5 ? "#fff" : "#3a3424"; c.lineWidth = 1 + R() * 2; const x = R() * w, y = R() * h, a = R() * 6.3, l = 8 + R() * 40; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); } c.globalAlpha = 1; cloud(c, w, h, .22); grain(c, w, h, .14);
  }],
  parq: [1024, 3.2, 3.2, (c, w, h, R) => {   // 教室の床（寄せ木）
    const n = 8, s = w / n, m = 5; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < m; k++) { const q = (R() - .5) * 34; c.fillStyle = `rgb(${182 + q},${124 + q * .85},${70 + q * .6})`; const v = (i + j) % 2, x = i * s, y = j * s, b = s / m; const [X, Y, W, H] = v ? [x + k * b, y, b, s] : [x, y + k * b, s, b]; c.fillRect(X, Y, W, H); c.globalAlpha = .14; c.fillStyle = "#4a2408"; for (let z = 0; z < 3; z++) { const o = R() * b; v ? c.fillRect(X + o, Y, 1.4, H) : c.fillRect(X, Y + o, W, 1.4); } c.globalAlpha = 1; c.strokeStyle = "rgba(60,28,8,.5)"; c.lineWidth = 1.6; c.strokeRect(X, Y, W, H); }
    cloud(c, w, h, .3); grain(c, w, h, .16, 4);
  }],
  ceil: [512, 1.82, 1.82, (c, w, h, R) => {   // 天井の石こうボード（虫くい模様）
    c.fillStyle = "#ece6d6"; c.fillRect(0, 0, w, h); c.fillStyle = "rgba(96,84,62,.55)";
    for (let i = 0; i < 1500; i++) { const x = R() * w, y = R() * h, a = R() * 6.3, l = 2 + R() * 6; c.save(); c.translate(x, y); c.rotate(a); c.fillRect(0, 0, l, 1.6 + R()); c.restore(); }
    c.fillStyle = "rgba(90,78,56,.5)"; for (let i = 0; i < 2; i++) { c.fillRect(i * w / 2, 0, 3, h); } for (let j = 0; j < 4; j++) c.fillRect(0, j * h / 4, w, 3); cloud(c, w, h, .16);
  }],
  roofs: [512, 3, 3, (c, w, h, R) => {   // 屋上の防水シート
    c.fillStyle = "#94a08c"; c.fillRect(0, 0, w, h); cloud(c, w, h, .55); cloud(c, w, h, .3, 3); grain(c, w, h, .34);
    for (let i = 0; i < 3; i++) { c.fillStyle = "rgba(40,48,38,.4)"; c.fillRect(i * w / 3, 0, 3, h); c.fillStyle = "rgba(255,255,240,.24)"; c.fillRect(i * w / 3 + 3, 0, 3, h); } c.fillStyle = "rgba(40,48,38,.35)"; c.fillRect(0, 0, w, 3);
    for (let i = 0; i < 6; i++) { const x = R() * w, y = R() * h, r = 24 + R() * 46; wrap(w, h, x, y, r, (X, Y) => { const g = c.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, "rgba(60,66,50,.0)"); g.addColorStop(.85, "rgba(60,66,50,.16)"); g.addColorStop(1, "rgba(60,66,50,0)"); c.fillStyle = g; c.fillRect(X - r, Y - r, r * 2, r * 2); }); }
  }],
  frp: [512, 2, 2, (c, w, h, R) => {   // 給水タンク（でこぼこの板）
    const n = 2, s = w / n; c.fillStyle = "#dcd8c4"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = i * s, y = j * s, m = s * .12; const q = [[[m, m], [s - m, m], [s / 2, s / 2], "rgba(255,255,248,.55)"], [[s - m, m], [s - m, s - m], [s / 2, s / 2], "rgba(80,76,56,.2)"], [[s - m, s - m], [m, s - m], [s / 2, s / 2], "rgba(80,76,56,.38)"], [[m, s - m], [m, m], [s / 2, s / 2], "rgba(80,76,56,.06)"]]; for (const [a, b, d, col] of q) { c.fillStyle = col; c.beginPath(); c.moveTo(x + a[0], y + a[1]); c.lineTo(x + b[0], y + b[1]); c.lineTo(x + d[0], y + d[1]); c.fill(); } c.strokeStyle = "rgba(84,78,58,.6)"; c.lineWidth = 5; c.strokeRect(x, y, s, s); c.fillStyle = "rgba(96,88,66,.8)"; for (let k = 0; k < 6; k++) { c.beginPath(); c.arc(x + (k + .5) * s / 6, y + 11, 3, 0, 7); c.fill(); c.beginPath(); c.arc(x + 11, y + (k + .5) * s / 6, 3, 0, 7); c.fill(); } }
    streaks(c, w, h, R, 10, "120,80,40", .22); cloud(c, w, h, .2, 2);
  }],
  gym: [1024, 3.6, 3.6, (c, w, h, R) => {   // 体育館の床
    boards(c, w, h, 21, R, [205, 148, 86], { len: .3, v: 30, sw: 1.4, seam: "rgba(84,42,12,.42)", vein: "#7a4212" }); cloud(c, w, h, .3); grain(c, w, h, .1, 4);
    c.globalAlpha = .16; c.lineCap = "round"; for (let i = 0; i < 22; i++) { c.strokeStyle = "#2a1406"; c.lineWidth = 2 + R() * 4; const x = R() * w, y = R() * h; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + (R() - .5) * 50, y + (R() - .5) * 50, x + (R() - .5) * 90, y + (R() - .5) * 90); c.stroke(); } c.globalAlpha = 1;
  }],
  gwall: [1024, 3.6, 2.6, (c, w, h, R) => {   // 体育館の腰板（音をすう穴あき板）
    c.save(); c.translate(0, h); c.rotate(-Math.PI / 2); boards(c, h, w, w / 24, R, [190, 134, 78], { len: 3, v: 20, sw: 3 }); c.restore();
    const M = h / 2.6; for (let i = 0; i < 24; i++) for (let j = 0; j < 22; j++) { if (j % 11 === 10) continue; c.fillStyle = "rgba(48,22,6,.72)"; c.beginPath(); c.arc((i + .5) * w / 24, .22 * M + j * .075 * M, 5, 0, 7); c.fill(); }
    c.fillStyle = "#5a341a"; c.fillRect(0, h - .12 * M, w, .12 * M); c.fillStyle = "#7a4c26"; c.fillRect(0, h * .44, w, .05 * M); c.fillStyle = "rgba(255,226,180,.4)"; c.fillRect(0, h * .44, w, 3); for (let i = 0; i < 2; i++) { c.fillStyle = "rgba(48,22,6,.6)"; c.fillRect(i * w / 2, 0, 5, h); } cloud(c, w, h, .25); grain(c, w, h, .14, 4);
  }],
  gup: [512, 4.5, 4.5, (c, w, h, R) => {   // 体育館の上の壁（木毛板）
    c.fillStyle = "#d8cba8"; c.fillRect(0, 0, w, h); grain(c, w, h, .5, 2); cloud(c, w, h, .3); c.fillStyle = "rgba(96,76,44,.4)"; for (let i = 0; i < 3; i++) c.fillRect(i * w / 3, 0, 2, h); for (let j = 0; j < 5; j++) c.fillRect(0, j * h / 5, w, 2);
  }],
  mat: [512, 2.4, 2.4, (c, w, h, R) => {   // 厚いマットを積んだもの（1 枚 30cm）
    const n = 8, s = h / n; const col = [[44, 104, 160], [52, 122, 104], [44, 104, 160], [196, 84, 58], [44, 104, 160], [52, 122, 104], [44, 104, 160], [222, 178, 78]];
    for (let j = 0; j < n; j++) { const [r, g0, b] = col[j], y = j * s; c.fillStyle = `rgb(${r},${g0},${b})`; c.fillRect(0, y, w, s); const g = c.createLinearGradient(0, y, 0, y + s); g.addColorStop(0, "rgba(255,255,255,.34)"); g.addColorStop(.25, "rgba(255,255,255,.08)"); g.addColorStop(.75, "rgba(0,0,0,.06)"); g.addColorStop(1, "rgba(0,0,20,.62)"); c.fillStyle = g; c.fillRect(0, y, w, s);
      c.strokeStyle = "rgba(255,255,255,.6)"; c.lineWidth = 2; c.setLineDash([6, 5]); c.beginPath(); c.moveTo(0, y + 8); c.lineTo(w, y + 8); c.stroke(); c.setLineDash([]);
      c.fillStyle = "rgba(240,234,214,.92)"; for (const x of [w * .2, w * .7]) { c.beginPath(); c.roundRect(x, y + s * .42, 62, 9, 4); c.fill(); }
      for (let k = 0; k < 5; k++) { c.fillStyle = "rgba(0,0,20,.1)"; const x = R() * w; c.beginPath(); c.ellipse(x, y + s * .6, 20 + R() * 40, 3, 0, 0, 7); c.fill(); } }
    grain(c, w, h, .16); cloud(c, w, h, .2, 2);
  }],
  steel: [256, 2, 2, (c, w, h, R) => { c.fillStyle = "#e8e4d8"; c.fillRect(0, 0, w, h); cloud(c, w, h, .3); grain(c, w, h, .2); }],   // 色は頂点で付ける、うすいむらだけの面
  asph: [1024, 5, 5, (c, w, h, R) => {   // アスファルト
    c.fillStyle = "#6f6d6a"; c.fillRect(0, 0, w, h); cloud(c, w, h, .45); grain(c, w, h, .6, 4); for (let i = 0; i < 2600; i++) { const k = R(); c.fillStyle = k < .5 ? "rgba(206,200,190,.35)" : "rgba(24,22,22,.4)"; c.fillRect(R() * w, R() * h, 1 + R() * 2.4, 1 + R() * 2.4); }
    c.fillStyle = "rgba(30,29,30,.4)"; c.beginPath(); c.roundRect(w * .56, h * .14, w * .3, h * .2, 6); c.fill();
    c.strokeStyle = "rgba(22,20,20,.55)"; c.lineWidth = 2.4; for (let i = 0; i < 4; i++) { let x = R() * w, y = R() * h; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (R() - .4) * 60; y += (R() - .5) * 60; c.lineTo(x, y); } c.stroke(); }
  }],
  walk: [512, 1.6, 1.6, (c, w, h, R) => {   // 歩道のれんがタイル
    c.fillStyle = "#8d8172"; c.fillRect(0, 0, w, h); const n = 8, s = w / n, P = [[196, 164, 138], [184, 142, 116], [206, 182, 156], [170, 134, 112]];
    for (let j = 0; j < n * 2; j++) for (let i = -1; i < n; i++) { const p = P[Math.floor(R() * 4)], x = (i + (j % 2) / 2) * s * 1, y = j * s / 2; c.fillStyle = `rgb(${p})`; c.fillRect(x + 1.5, y + 1.5, s - 3, s / 2 - 3); c.fillStyle = "rgba(255,250,235,.2)"; c.fillRect(x + 1.5, y + 1.5, s - 3, 2); if (i === -1 && j % 2) { c.fillStyle = `rgb(${p})`; c.fillRect(x + w + 1.5, y + 1.5, s - 3, s / 2 - 3); } }
    grain(c, w, h, .4); cloud(c, w, h, .4);
  }],
  grass: [512, 3, 3, (c, w, h, R) => { c.fillStyle = "#7f9a4e"; c.fillRect(0, 0, w, h); cloud(c, w, h, .7); for (let i = 0; i < 5200; i++) { const k = R(); c.strokeStyle = k < .33 ? "rgba(58,88,34,.6)" : k < .66 ? "rgba(168,184,92,.55)" : "rgba(120,150,70,.6)"; c.lineWidth = 1.4; const x = R() * w, y = R() * h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (R() - .5) * 5, y - 4 - R() * 7); c.stroke(); } }],
  leaf: [512, 1.8, 1.8, (c, w, h, R) => {   // 植え込み・木の葉
    c.fillStyle = "#3c5a26"; c.fillRect(0, 0, w, h); cloud(c, w, h, .6, 2);
    for (let i = 0; i < 2200; i++) { const x = R() * w, y = R() * h, r = 5 + R() * 8, k = i / 2200; const a = R() * 6.3, g = 70 + k * 92 + R() * 26; wrap(w, h, x, y, r + 3, (X, Y) => { c.save(); c.translate(X, Y); c.rotate(a); c.fillStyle = `rgb(${g * .72 + (R() < .06 ? 80 : 0)},${g},${g * .32})`; c.beginPath(); c.ellipse(0, 0, r, r * .5, 0, 0, 7); c.fill(); c.fillStyle = "rgba(255,250,190,.18)"; c.fillRect(-r * .8, -.6, r * 1.6, 1.2); c.restore(); }); }
  }],
  bark: [256, .8, 1.6, (c, w, h, R) => { c.fillStyle = "#7d5f44"; c.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { c.strokeStyle = R() < .5 ? "rgba(40,24,12,.5)" : "rgba(196,160,122,.35)"; c.lineWidth = 1 + R() * 4; const x = R() * w, y = R() * h; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + (R() - .5) * 14, y + 30, x + (R() - .5) * 10, y + 40 + R() * 60); c.stroke(); } grain(c, w, h, .4); }],
  sheet: [512, 3.6, 3.4, (c, w, h, R) => {   // 工事の青いシート
    c.fillStyle = "#3f7fb0"; c.fillRect(0, 0, w, h); cloud(c, w, h, .7); cloud(c, w, h, .4, 3); c.globalAlpha = .14; c.fillStyle = "#0a2440"; for (let i = 0; i < w; i += 5) { c.fillRect(i, 0, 1, h); c.fillRect(0, i, w, 1); } c.globalAlpha = 1;
    for (let i = 0; i < 9; i++) { const x = R() * w, y = R() * h, g = c.createLinearGradient(x, 0, x + 60, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(.5, "rgba(255,255,255,.2)"); g.addColorStop(.6, "rgba(0,20,50,.2)"); g.addColorStop(1, "rgba(0,20,50,0)"); c.fillStyle = g; c.fillRect(x, y * .4, 60, h * .7); }
    for (let i = 0; i < 2; i++) { c.fillStyle = "rgba(8,30,56,.55)"; c.fillRect(i * w / 2, 0, 4, h); for (let j = 0; j < 8; j++) for (const dx of [-13, 17]) { const X = i * w / 2 + dx, Y = (j + .5) * h / 8; c.fillStyle = "#e6e2d2"; c.beginPath(); c.arc((X + w) % w, Y, 6, 0, 7); c.fill(); c.fillStyle = "#1c3a58"; c.beginPath(); c.arc((X + w) % w, Y, 2.8, 0, 7); c.fill(); } }
  }],
  deck: [256, 1, 1, (c, w, h, R) => { c.fillStyle = "#a9aaa4"; c.fillRect(0, 0, w, h); cloud(c, w, h, .4); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const x = (i + .5) * w / 6, y = (j + .5) * h / 6, v = (i + j) % 2; c.save(); c.translate(x, y); c.rotate(v ? .785 : -.785); c.fillStyle = "rgba(40,40,38,.55)"; c.fillRect(-13, -3, 27, 7); c.fillStyle = "rgba(255,255,248,.7)"; c.fillRect(-13, -4, 26, 4); c.restore(); } c.fillStyle = "rgba(40,40,38,.6)"; c.fillRect(0, 0, w, 3); streaks(c, w, h, R, 6, "140,76,30", .4); }],
  roofk: [512, 2, 2, (c, w, h, R) => {   // 町の家のかわら（遠くの家だけ）
    const n = 8, s = w / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (R() - .5) * 20; const g = c.createLinearGradient(i * s, 0, (i + 1) * s, 0); g.addColorStop(0, `rgb(${70 + k},${84 + k},${98 + k})`); g.addColorStop(.4, `rgb(${134 + k},${148 + k},${160 + k})`); g.addColorStop(1, `rgb(${58 + k},${70 + k},${84 + k})`); c.fillStyle = g; c.fillRect(i * s, j * s, s, s); c.fillStyle = "rgba(10,16,24,.55)"; c.fillRect(i * s, j * s + s - 7, s, 7); } grain(c, w, h, .2); }],
  chalk: [256, 1, 1, (c, w, h, R) => {   // 白い線（石灰・テープ・道の線）: すける粒
    const d = c.createImageData(w, h); const g = CLOUD.getContext("2d").getImageData(0, 0, 256, 256).data; for (let i = 0; i < w * h; i++) { const n = g[i * 4] / 255; const a = Math.min(1, Math.max(0, .55 + n * .7 - R() * .55)); d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255; d.data[i * 4 + 3] = a * 255; } c.putImageData(d, 0, 0); }],
};
const cache = {};
export function tile(name) {
  if (cache[name]) return cache[name];
  noise();
  const [px, mw, mh, draw] = TILE[name], cv = mk(px), c = cv.getContext("2d");
  let s = 0; for (const ch of name) s = s * 31 + ch.charCodeAt(0) | 0;
  draw(c, px, px, rng(s));
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
  if (name === "vault") t.wrapT = THREE.ClampToEdgeWrapping;
  return cache[name] = { t, mw, mh };
}

// ================= まとめた絵（黒板・掲示物・看板） =================
// at: 名前 → [x, y, w, h]（px）。使う側は 実際の大きさ（m）を決めて貼る
const HAND = '"Yusei Magic","Hiragino Maru Gothic ProN","M PLUS Rounded 1c",sans-serif', ROUND = '"M PLUS Rounded 1c","Hiragino Maru Gothic ProN",sans-serif';
export const AT = {
  school: { board1: [0, 0, 512, 172], board2: [512, 0, 512, 172], mural1: [0, 176, 512, 156], mural2: [512, 176, 512, 156],
    shuji0: [0, 336, 80, 164], shuji1: [84, 336, 80, 164], shuji2: [168, 336, 80, 164], shuji3: [252, 336, 80, 164], time: [336, 336, 150, 164], sieve: [490, 336, 150, 164], cork: [644, 336, 300, 164], run: [948, 336, 76, 164],
    pl0: [0, 504, 124, 44], pl1: [128, 504, 124, 44], pl2: [256, 504, 124, 44], pl3: [384, 504, 124, 44], pl4: [512, 504, 124, 44], pl5: [640, 504, 124, 44], lamp: [768, 504, 252, 44],
    clock: [0, 552, 150, 150], hyd: [154, 552, 104, 150], door: [262, 552, 150, 210], cub0: [416, 552, 100, 100], cub1: [520, 552, 100, 100], cub2: [624, 552, 100, 100], cub3: [728, 552, 100, 100], sign: [832, 552, 190, 48], emb: [832, 604, 96, 96],
    hoop: [416, 656, 230, 140], score: [650, 656, 178, 140], curtain: [0, 800, 512, 224], win: [516, 800, 300, 224], n2: [820, 800, 96, 108], n3: [920, 800, 96, 108], n5: [820, 912, 96, 108], n7: [920, 912, 96, 108], flag: [0, 706, 150, 90], net: [154, 766, 256, 30], pad: [832, 704, 190, 92] },
  town: { s0: [0, 0, 340, 60], s1: [344, 0, 340, 60], s2: [688, 0, 336, 60], s3: [0, 64, 340, 60], s4: [344, 64, 340, 60], s5: [688, 64, 336, 60],
    w0: [0, 128, 200, 140], w1: [204, 128, 200, 140], w2: [408, 128, 200, 140], w3: [612, 128, 200, 140], ent: [816, 128, 120, 220], vend: [940, 128, 84, 160],
    van: [0, 352, 560, 196], vanf: [564, 352, 252, 196], vanr: [0, 552, 252, 196], stop: [820, 352, 200, 196], pipe: [256, 552, 240, 240], mark: [500, 552, 160, 160], zone: [664, 552, 170, 420], tomare: [838, 552, 180, 300], bal: [0, 272, 400, 76], shop: [404, 272, 400, 76], post0: [256, 796, 110, 150], post1: [370, 796, 110, 150], tiger: [0, 960, 500, 40], ac: [500, 716, 130, 76], work: [0, 752, 250, 180] },
};
const CHALK = ["#f7f4ea", "#ffe27a", "#ff9fb0", "#9fd8ff"];
function frame(c, x, y, w, h) {   // 黒板（木のわくと、ふきあと）
  c.fillStyle = "#8a5a30"; c.fillRect(x, y, w, h); c.fillStyle = "rgba(255,226,170,.5)"; c.fillRect(x, y, w, 2); c.fillStyle = "#2f5b48"; c.fillRect(x + 7, y + 7, w - 14, h - 18);
  c.save(); c.beginPath(); c.rect(x + 7, y + 7, w - 14, h - 18); c.clip(); c.globalAlpha = .1; c.strokeStyle = "#fff"; c.lineWidth = 16; for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo(x + i * w / 8, y + h); c.quadraticCurveTo(x + i * w / 8 + 40, y + h * .4, x + i * w / 8 + 90, y); c.stroke(); } c.restore();
  c.fillStyle = "#6a4220"; c.fillRect(x, y + h - 11, w, 11); c.fillStyle = "#f7f4ea"; c.fillRect(x + w * .3, y + h - 10, 18, 4); c.fillStyle = "#ffb0bc"; c.fillRect(x + w * .37, y + h - 10, 13, 4); c.fillStyle = "#3a5fa0"; c.fillRect(x + w * .7, y + h - 14, 26, 9);
}
const txt = (c, s, x, y, px, col, font = HAND, al = "center", w = 400) => { c.font = `${w} ${px}px ${font}`; c.fillStyle = col; c.textAlign = al; c.textBaseline = "middle"; c.fillText(s, x, y); };
const paper = (c, [x, y, w, h], col = "#f8f4e8") => { c.fillStyle = "rgba(40,24,8,.25)"; c.fillRect(x + 3, y + 3, w - 4, h - 4); c.fillStyle = col; c.fillRect(x + 1, y + 1, w - 5, h - 5); };
function bag(c, x, y, s, col, dk) {   // ランドセル
  c.fillStyle = dk; c.beginPath(); c.roundRect(x + s * .2, y + s * .2, s * .6, s * .74, s * .1); c.fill(); c.fillStyle = col; c.beginPath(); c.roundRect(x + s * .22, y + s * .2, s * .56, s * .56, [s * .16, s * .16, s * .06, s * .06]); c.fill();
  c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 2; c.beginPath(); c.roundRect(x + s * .27, y + s * .25, s * .46, s * .46, s * .1); c.stroke(); c.fillStyle = "#d9c27a"; c.fillRect(x + s * .46, y + s * .78, s * .08, s * .07); c.fillStyle = "rgba(255,255,255,.22)"; c.fillRect(x + s * .3, y + s * .24, s * .1, s * .4);
}
function clock(c, x, y, s, h, m) {
  const cx = x + s / 2, cy = y + s / 2, r = s * .47; c.fillStyle = "#4a3a2a"; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fill(); c.fillStyle = "#fbf8ee"; c.beginPath(); c.arc(cx, cy, r * .88, 0, 7); c.fill();
  for (let i = 0; i < 12; i++) { const a = i / 6 * Math.PI; txt(c, i || 12, cx + Math.sin(a) * r * .68, cy - Math.cos(a) * r * .68, s * .13, "#2a2420", ROUND, "center", 800); }
  c.lineCap = "round"; for (const [a, l, w, col] of [[(h + m / 60) / 6 * Math.PI, .42, .05, "#222"], [m / 30 * Math.PI, .66, .034, "#222"], [2.2, .7, .012, "#c8322a"]]) { c.strokeStyle = col; c.lineWidth = s * w; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.sin(a) * r * l, cy - Math.cos(a) * r * l); c.stroke(); }
}
function drawSchool(c) {
  const A = AT.school, R = rng(9); c.clearRect(0, 0, 1024, 1024);
  // 黒板 1: 360 の素因数分解の木 / 黒板 2: エラトステネスのふるい
  let [x, y, w, h] = A.board1; frame(c, x, y, w, h); txt(c, "360", x + 120, y + 30, 32, CHALK[0]); c.strokeStyle = "rgba(247,244,234,.8)"; c.lineWidth = 2.4;
  const br = (a, b, d) => { c.beginPath(); c.moveTo(a, b); c.lineTo(a - d, b + 18); c.moveTo(a, b); c.lineTo(a + d, b + 18); c.stroke(); };
  br(x + 120, y + 46, 44); txt(c, "8", x + 74, y + 76, 26, CHALK[0]); txt(c, "45", x + 166, y + 76, 26, CHALK[0]); br(x + 74, y + 90, 26); br(x + 166, y + 90, 30); for (const [s, X, k] of [["2", 44, 1], ["4", 102, 0], ["5", 138, 1], ["9", 198, 0]]) txt(c, s, x + X, y + 120, 25, CHALK[k]);
  br(x + 102, y + 132, 14); br(x + 198, y + 132, 14); txt(c, "360 = 2×2×2×3×3×5", x + 366, y + 56, 27, CHALK[1]); txt(c, "= 2³ × 3² × 5", x + 366, y + 98, 27, CHALK[0]); c.strokeStyle = CHALK[2]; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 262, y + 122); c.quadraticCurveTo(x + 366, y + 114, x + 468, y + 124); c.stroke(); txt(c, "日直", x + 480, y + 136, 15, CHALK[0]);
  [x, y, w, h] = A.board2; frame(c, x, y, w, h); { const P = new Set([2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47]); for (let n = 1; n <= 48; n++) { const i = (n - 1) % 12, j = Math.floor((n - 1) / 12), X = x + 34 + i * 25, Y = y + 34 + j * 29; txt(c, n, X, Y, 17, P.has(n) ? CHALK[1] : "rgba(247,244,234,.55)"); if (P.has(n)) { c.strokeStyle = CHALK[2]; c.lineWidth = 2; c.beginPath(); c.ellipse(X, Y, 12, 11, .2, 0, 6.4); c.stroke(); } else { c.strokeStyle = "rgba(247,244,234,.6)"; c.lineWidth = 1.6; c.beginPath(); c.moveTo(X - 9, Y + 7); c.lineTo(X + 9, Y - 7); c.stroke(); } } } txt(c, "素数", x + 414, y + 48, 40, CHALK[0]); txt(c, "2, 3, 5, 7, 11…", x + 414, y + 92, 20, CHALK[3]); txt(c, "1は素数じゃない！", x + 414, y + 124, 17, CHALK[2]);
  // 塀の絵（卒業制作）
  [x, y, w, h] = A.mural1; c.save(); c.beginPath(); c.roundRect(x + 2, y + 2, w - 4, h - 4, 10); c.clip(); c.fillStyle = "#8ec9e0"; c.fillRect(x, y, w, h); ["#d8543e", "#eb9a3c", "#f0d054", "#6fb060", "#4a86c0"].forEach((k, i) => { c.strokeStyle = k; c.lineWidth = 13; c.beginPath(); c.arc(x + 170, y + 170, 130 - i * 12, 3.14, 6.29); c.stroke(); }); c.fillStyle = "#79ad54"; c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + 124); c.quadraticCurveTo(x + 250, y + 92, x + w, y + 128); c.lineTo(x + w, y + h); c.fill(); c.fillStyle = "#f2b13a"; c.beginPath(); c.arc(x + 430, y + 42, 26, 0, 7); c.fill(); c.strokeStyle = "#f2b13a"; c.lineWidth = 5; for (let i = 0; i < 10; i++) { const a = i * .628; c.beginPath(); c.moveTo(x + 430 + Math.cos(a) * 32, y + 42 + Math.sin(a) * 32); c.lineTo(x + 430 + Math.cos(a) * 42, y + 42 + Math.sin(a) * 42); c.stroke(); } for (let i = 0; i < 6; i++) { const X = x + 250 + i * 40, Y = y + 112 - (i % 2) * 6; c.fillStyle = ["#e8c6a0", "#f0d2b0"][i % 2]; c.beginPath(); c.arc(X, Y - 14, 11, 0, 7); c.fill(); c.fillStyle = ["#d8543e", "#4a86c0", "#f0d054"][i % 3]; c.fillRect(X - 10, Y - 4, 20, 26); c.fillStyle = "#3a2a20"; c.beginPath(); c.arc(X, Y - 18, 11, 3.14, 6.28); c.fill(); } c.restore();
  [x, y, w, h] = A.mural2; c.save(); c.beginPath(); c.roundRect(x + 2, y + 2, w - 4, h - 4, 10); c.clip(); c.fillStyle = "#f0e3c0"; c.fillRect(x, y, w, h); [2, 3, 5, 7, 11, 13].forEach((n, i) => { const X = x + 52 + i * 82, Y = y + 78 + (i % 2 ? 10 : -8); c.fillStyle = ["#d8543e", "#4a86c0", "#6fb060", "#eb9a3c", "#8a62b0", "#d86a94"][i]; c.beginPath(); c.ellipse(X, Y, 37, 40, i, 0, 7); c.fill(); txt(c, n, X, Y + 2, 50, "#fffaf0", ROUND, "center", 900); }); for (let i = 0; i < 40; i++) { c.fillStyle = ["#d8543e", "#4a86c0", "#6fb060", "#eb9a3c"][i % 4]; c.globalAlpha = .6; const X = x + R() * w, Y = y + (R() < .5 ? 8 : h - 10); c.beginPath(); c.arc(X, Y, 5, 0, 7); c.fill(); } c.globalAlpha = 1; c.restore();
  ["素数", "因数", "約数", "倍数"].forEach((s, i) => { const r = A["shuji" + i]; paper(c, r); for (let k = 0; k < 2; k++) txt(c, s[k], r[0] + 38, r[1] + 46 + k * 60, 52, "#1c1814", HAND); txt(c, "三年", r[0] + 10, r[1] + 120, 9, "#1c1814"); c.strokeStyle = "#e0523a"; c.lineWidth = 2.5; if (i !== 2) { c.beginPath(); c.arc(r[0] + 58, r[1] + 142, 11, 0, 6.6); c.stroke(); } });
  { const r = A.time; paper(c, r); [x, y, w, h] = r; txt(c, "時間わり", x + 74, y + 15, 16, "#c8402e"); const T = ["算国理体図", "国算音算社", "体理算国算", "算社国算音", "道算体理国"]; for (let i = 0; i < 5; i++) { txt(c, "月火水木金"[i], x + 28 + i * 25, y + 34, 13, "#444"); for (let j = 0; j < 5; j++) { const s = T[j][i]; if (s === "算") { c.fillStyle = "#ffe38a"; c.fillRect(x + 17 + i * 25, y + 43 + j * 22, 22, 20); } txt(c, s, x + 28 + i * 25, y + 54 + j * 22, 14, "#333"); } } c.strokeStyle = "#8a9ab0"; c.lineWidth = 1; for (let i = 0; i < 6; i++) { c.strokeRect(x + 16 + i * 25, y + 26, .1, 128); c.strokeRect(x + 16, y + 43 + i * 22, 125, .1); } }
  { const r = A.sieve; paper(c, r, "#fff8d8"); [x, y] = r; txt(c, "素因数分解", x + 72, y + 18, 18, "#2a5aa0"); [["12", "2×2×3"], ["30", "2×3×5"], ["84", "2×2×3×7"], ["91", "7×13"]].forEach(([a, b], i) => { txt(c, a, x + 26, y + 46 + i * 28, 19, "#c8402e"); txt(c, "= " + b, x + 48, y + 46 + i * 28, 16, "#333", HAND, "left"); }); }
  { const [X, Y, W, H] = A.cork; c.fillStyle = "#7a5230"; c.fillRect(X, Y, W, H); c.fillStyle = "#c89a62"; c.fillRect(X + 6, Y + 6, W - 12, H - 12); for (let i = 0; i < 500; i++) { c.fillStyle = R() < .5 ? "rgba(90,54,20,.3)" : "rgba(255,226,170,.3)"; c.fillRect(X + 6 + R() * (W - 14), Y + 6 + R() * (H - 14), 2, 2); } for (const [px, py, pw, ph, col, a] of [[18, 20, 56, 74, "#fffdf4", -.05], [84, 16, 50, 62, "#ffe9ee", .04], [144, 22, 70, 50, "#e8f4ff", -.02], [226, 18, 54, 72, "#fff6cc", .05], [30, 102, 70, 44, "#eaf6dc", .03], [118, 88, 60, 62, "#fffdf4", -.04], [192, 98, 84, 48, "#fffdf4", .02]]) { c.save(); c.translate(X + px + pw / 2, Y + py + ph / 2); c.rotate(a); c.fillStyle = "rgba(40,20,4,.3)"; c.fillRect(-pw / 2 + 2, -ph / 2 + 3, pw, ph); c.fillStyle = col; c.fillRect(-pw / 2, -ph / 2, pw, ph); c.fillStyle = "rgba(70,80,100,.4)"; for (let k = 0; k < ph / 9 - 2; k++) c.fillRect(-pw / 2 + 6, -ph / 2 + 13 + k * 8, pw - 12 - (k % 3) * 8, 2); c.fillStyle = "#d8402e"; c.beginPath(); c.arc(0, -ph / 2 + 5, 3.4, 0, 7); c.fill(); c.restore(); } }
  { const [X, Y] = A.run; paper(c, A.run, "#fff"); [..."廊下は歩く"].forEach((s, i) => txt(c, s, X + 36, Y + 20 + i * 30, 27, i === 3 ? "#c8402e" : "#222")); }
  ["2-3", "5-7", "理科室", "音楽室", "図書室", "3-11"].forEach((s, i) => { const [X, Y, W, H] = A["pl" + i]; c.fillStyle = "#6a4422"; c.fillRect(X, Y, W, H); c.fillStyle = "#faf6ea"; c.fillRect(X + 4, Y + 4, W - 8, H - 8); txt(c, s, X + W / 2, Y + H / 2 + 1, 26, "#222", ROUND, "center", 800); });
  { const [X, Y, W, H] = A.lamp; c.fillStyle = "#b8b4a6"; c.fillRect(X, Y, W, H); c.fillStyle = "#fffdf0"; c.fillRect(X + 6, Y + 6, W - 12, 13); c.fillRect(X + 6, Y + 25, W - 12, 13); }
  clock(c, A.clock[0], A.clock[1], 150, 3, 57);
  { const [X, Y, W, H] = A.hyd; c.fillStyle = "#b52a22"; c.fillRect(X, Y, W, H); c.fillStyle = "rgba(255,190,170,.4)"; c.fillRect(X, Y, W, 3); c.strokeStyle = "rgba(70,8,4,.6)"; c.lineWidth = 3; c.strokeRect(X + 6, Y + 44, W - 12, H - 50); txt(c, "消火栓", X + W / 2, Y + 66, 22, "#fff", ROUND, "center", 800); c.fillStyle = "#ff5a4a"; c.beginPath(); c.arc(X + 28, Y + 23, 12, 0, 7); c.fill(); c.fillStyle = "rgba(255,230,220,.8)"; c.beginPath(); c.arc(X + 24, Y + 19, 4, 0, 7); c.fill(); c.fillStyle = "#e8e0d0"; c.beginPath(); c.arc(X + 72, Y + 23, 10, 0, 7); c.fill(); c.fillStyle = "#e8e4d8"; c.fillRect(X + W - 22, Y + 94, 7, 24); }
  { const [X, Y, W, H] = A.door; const g = c.createLinearGradient(X, 0, X + W, 0); g.addColorStop(0, "#8b9a8c"); g.addColorStop(.5, "#a9b5a6"); g.addColorStop(1, "#8b9a8c"); c.fillStyle = g; c.fillRect(X, Y, W, H); c.strokeStyle = "rgba(30,40,34,.65)"; c.lineWidth = 3; c.strokeRect(X + 2, Y + 2, W - 4, H); c.fillStyle = "rgba(30,40,34,.65)"; c.fillRect(X + W / 2 - 1.5, Y, 3, H); c.fillStyle = "rgba(255,255,250,.3)"; for (let i = 0; i < 2; i++) for (let j = 0; j < 7; j++) c.fillRect(X + 14 + i * W / 2, Y + 18 + j * 27, W / 2 - 28, 2); c.fillStyle = "#3c443e"; c.fillRect(X + W / 2 - 15, Y + 96, 7, 26); c.fillRect(X + W / 2 + 8, Y + 96, 7, 26); }
  [["#b8302a", "#7a1a16"], ["#2a2a30", "#121216"], ["#8a5a34", "#54341a"]].forEach((k, i) => { const [X, Y, W, H] = A["cub" + i]; c.fillStyle = "#4a2e16"; c.fillRect(X, Y, W, H); const g = c.createLinearGradient(0, Y, 0, Y + H); g.addColorStop(0, "#1e1006"); g.addColorStop(1, "#6a4422"); c.fillStyle = g; c.fillRect(X + 7, Y + 7, W - 14, H - 14); bag(c, X + 2, Y + 2, 92, ...k); });
  { const [X, Y, W, H] = A.cub3; c.fillStyle = "#4a2e16"; c.fillRect(X, Y, W, H); const g = c.createLinearGradient(0, Y, 0, Y + H); g.addColorStop(0, "#1e1006"); g.addColorStop(1, "#6a4422"); c.fillStyle = g; c.fillRect(X + 7, Y + 7, W - 14, H - 14); c.fillStyle = "#4a86c0"; c.beginPath(); c.moveTo(X + 28, Y + 90); c.quadraticCurveTo(X + 22, Y + 44, X + 50, Y + 36); c.quadraticCurveTo(X + 78, Y + 44, X + 72, Y + 90); c.fill(); c.strokeStyle = "#fff"; c.lineWidth = 3; c.beginPath(); c.moveTo(X + 38, Y + 42); c.quadraticCurveTo(X + 50, Y + 20, X + 62, Y + 42); c.stroke(); }
  { const [X, Y, W, H] = A.sign; c.fillStyle = "#e9dcb8"; c.fillRect(X, Y, W, H); c.strokeStyle = "#6a4a26"; c.lineWidth = 4; c.strokeRect(X + 2, Y + 2, W - 4, H - 4); txt(c, "体育倉庫", X + W / 2, Y + H / 2 + 1, 32, "#2a2018", HAND); }
  { const [X, Y] = A.emb; c.fillStyle = "#c9a13c"; c.beginPath(); c.arc(X + 48, Y + 48, 44, 0, 7); c.fill(); c.strokeStyle = "#7a5a14"; c.lineWidth = 3; c.stroke(); for (let i = 0; i < 5; i++) { const a = i * 1.2566 - 1.57; c.fillStyle = "#fff4cc"; c.beginPath(); c.ellipse(X + 48 + Math.cos(a) * 24, Y + 48 + Math.sin(a) * 24, 16, 11, a, 0, 7); c.fill(); } txt(c, "素", X + 48, Y + 50, 30, "#6a3a10", HAND); }
  { const [X, Y, W, H] = A.hoop; c.fillStyle = "#f4f0e4"; c.fillRect(X, Y, W, H); c.strokeStyle = "#c8402e"; c.lineWidth = 8; c.strokeRect(X + 5, Y + 5, W - 10, H - 10); c.lineWidth = 6; c.strokeRect(X + W / 2 - 38, Y + 50, 76, 58); }
  { const [X, Y, W, H] = A.score; c.fillStyle = "#2a5a44"; c.fillRect(X, Y, W, H); c.strokeStyle = "#e6dfc8"; c.lineWidth = 5; c.strokeRect(X + 3, Y + 3, W - 6, H - 6); txt(c, "赤", X + 46, Y + 28, 24, "#ff8a78"); txt(c, "白", X + W - 46, Y + 28, 24, "#fff"); for (const [q, s] of [[46, "23"], [W - 46, "19"]]) { c.fillStyle = "#f8f4e6"; c.fillRect(X + q - 34, Y + 48, 68, 76); txt(c, s, X + q, Y + 88, 56, "#1c1814", ROUND, "center", 900); } }
  { const [X, Y, W, H] = A.curtain; for (let i = 0; i < 32; i++) { const g = c.createLinearGradient(X + i * 16, 0, X + i * 16 + 16, 0); g.addColorStop(0, "#4a0f16"); g.addColorStop(.45, "#a8303a"); g.addColorStop(1, "#5a141c"); c.fillStyle = g; c.fillRect(X + i * 16, Y, 16, H); } c.fillStyle = "#d8b04a"; c.fillRect(X, Y + H - 24, W, 7); for (let i = 0; i < 64; i++) { c.fillStyle = i % 2 ? "#e6c260" : "#b88a2c"; c.fillRect(X + i * 8, Y + H - 17, 7, 17); } const g = c.createLinearGradient(0, Y, 0, Y + 60); g.addColorStop(0, "rgba(10,0,4,.75)"); g.addColorStop(1, "rgba(10,0,4,0)"); c.fillStyle = g; c.fillRect(X, Y, W, 60); c.drawImage(c.canvas, A.emb[0], A.emb[1], 96, 96, X + W / 2 - 52, Y + 58, 104, 104); }
  { const [X, Y, W, H] = A.win; const g = c.createLinearGradient(X, Y, X + W * .6, Y + H); g.addColorStop(0, "#7fa3b8"); g.addColorStop(.45, "#e6d2a4"); g.addColorStop(1, "#5a7686"); c.fillStyle = g; c.fillRect(X, Y, W, H); c.fillStyle = "rgba(244,236,214,.6)"; c.fillRect(X + 8, Y + 8, 64, H - 16); c.fillRect(X + W - 60, Y + 8, 52, H - 16); c.strokeStyle = "#e4e2d8"; c.lineWidth = 12; c.strokeRect(X + 5, Y + 5, W - 10, H - 10); c.lineWidth = 9; c.beginPath(); c.moveTo(X + W / 2, Y); c.lineTo(X + W / 2, Y + H); c.moveTo(X, Y + H * .3); c.lineTo(X + W, Y + H * .3); c.stroke(); c.strokeStyle = "rgba(60,60,60,.45)"; c.lineWidth = 2; c.strokeRect(X + 11, Y + 11, W - 22, H - 22); }
  [2, 3, 5, 7].forEach(n => { const [X, Y, W, H] = A["n" + n]; txt(c, n, X + W / 2, Y + H / 2 + 6, 112, "rgba(255,255,255,.88)", ROUND, "center", 900); });
  { const [X, Y, W, H] = A.flag; ["#d8543e", "#f0d054", "#4a86c0", "#f8f4e6", "#6fb060"].forEach((k, i) => { c.fillStyle = k; c.beginPath(); c.moveTo(X + i * 30, Y); c.lineTo(X + i * 30 + 28, Y); c.lineTo(X + i * 30 + 14, Y + 60); c.fill(); }); }
  { const [X, Y, W, H] = A.pad; c.fillStyle = "#2f6a4c"; c.fillRect(X, Y, W, H); c.fillStyle = "rgba(255,255,255,.25)"; c.fillRect(X, Y, W, 5); c.fillStyle = "rgba(0,20,10,.4)"; c.fillRect(X, Y + H - 8, W, 8); txt(c, "走るな キケン", X + W / 2, Y + H / 2, 26, "#f4ecd0", ROUND, "center", 800); }
}
function drawTown(c) {
  const A = AT.town, R = rng(21); c.clearRect(0, 0, 1024, 1024);
  [["文房具 えんぴつ堂", "#2f6a4c", "#fff6dc"], ["パン こむぎ", "#c8743a", "#fff6dc"], ["だがし 十一屋", "#c03a34", "#ffe38a"], ["古本 二三書房", "#33507a", "#fff6dc"], ["そろばん塾", "#f0e2ba", "#2a2018"], ["ひかり写真館", "#e8e2d2", "#8a2a22"]].forEach(([s, bg, fg], i) => { const [X, Y, W, H] = A["s" + i]; c.fillStyle = bg; c.fillRect(X, Y, W, H); c.fillStyle = "rgba(255,255,255,.2)"; c.fillRect(X, Y, W, 4); c.fillStyle = "rgba(0,0,0,.3)"; c.fillRect(X, Y + H - 5, W, 5); txt(c, s, X + W / 2, Y + H / 2 + 2, 38, fg, HAND); c.globalAlpha = .12; for (let k = 0; k < 9; k++) { c.fillStyle = "#1a0e04"; c.fillRect(X + R() * W, Y, 3 + R() * 8, H); } c.globalAlpha = 1; });
  for (let i = 0; i < 4; i++) { const [X, Y, W, H] = A["w" + i]; const g = c.createLinearGradient(X, Y, X + W, Y + H); if (i === 1) { g.addColorStop(0, "#ffdf9a"); g.addColorStop(1, "#f2b45a"); } else { g.addColorStop(0, "#62879c"); g.addColorStop(.5, i === 2 ? "#f0d8a2" : "#a8bcc0"); g.addColorStop(1, "#476472"); } c.fillStyle = g; c.fillRect(X, Y, W, H); c.fillStyle = ["rgba(240,230,206,.85)", "rgba(196,92,60,.7)", "rgba(150,176,140,.7)", "rgba(222,206,226,.75)"][i]; for (let k = 0; k < 5; k++) { c.fillRect(X + 8 + k * 11, Y + 8, 9, H - 16); if (i !== 2) c.fillRect(X + W - 17 - k * 11, Y + 8, 9, H - 16); } c.strokeStyle = "#d6d2c6"; c.lineWidth = 9; c.strokeRect(X + 4, Y + 4, W - 8, H - 8); c.fillStyle = "#d6d2c6"; c.fillRect(X + W / 2 - 4, Y, 8, H); c.fillStyle = "rgba(40,30,20,.4)"; c.fillRect(X, Y + H - 4, W, 4); c.fillRect(X + 8, Y + 8, W - 16, 4); }
  { const [X, Y, W, H] = A.ent; c.fillStyle = "#5a3e28"; c.fillRect(X, Y, W, H); c.fillStyle = "#8a6440"; c.fillRect(X + 8, Y + 8, W - 16, H - 8); c.fillStyle = "#e6cf98"; for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) c.fillRect(X + 16 + i * 46, Y + 18 + j * 34, 40, 28); c.fillStyle = "#d8c27a"; c.fillRect(X + W - 26, Y + 156, 6, 24); }
  { const [X, Y, W, H] = A.vend; c.fillStyle = "#c8322c"; c.fillRect(X, Y, W, H); c.fillStyle = "#f6f2e4"; c.fillRect(X + 6, Y + 8, W - 12, 74); for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { c.fillStyle = ["#3a78b8", "#d8a83a", "#4a9a5a", "#c84a3a", "#7a4a2a"][(i + j * 2) % 5]; c.fillRect(X + 10 + i * 11, Y + 12 + j * 24, 8, 17); } c.fillStyle = "#2a2220"; c.fillRect(X + 10, Y + 122, W - 20, 22); c.fillStyle = "#e8e4d6"; c.fillRect(X + W - 26, Y + 90, 16, 24); }
  const wheel = (x, y, r) => { c.fillStyle = "#17171a"; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillStyle = "#b8b8b4"; c.beginPath(); c.arc(x, y, r * .56, 0, 7); c.fill(); c.fillStyle = "#55555a"; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(x + Math.cos(i * 1.047) * r * .36, y + Math.sin(i * 1.047) * r * .36, r * .08, 0, 7); c.fill(); } };
  const glass = (x, y, w, h, r = 8) => { const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, "#22333c"); g.addColorStop(.42, "#5f7c86"); g.addColorStop(.5, "#c8b890"); g.addColorStop(.58, "#4a646e"); g.addColorStop(1, "#1a282f"); c.fillStyle = g; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); c.strokeStyle = "#1a1a1c"; c.lineWidth = 3; c.stroke(); };
  { // 配達のワゴン車（色は頂点でかける。白い車体）
    let [X, Y, W, H] = A.van; let g = c.createLinearGradient(0, Y, 0, Y + H); g.addColorStop(0, "#fffef8"); g.addColorStop(.5, "#ece8dc"); g.addColorStop(.56, "#d0cbbc"); g.addColorStop(1, "#a8a292"); c.fillStyle = g; c.fillRect(X, Y, W, H); c.fillStyle = "#2a2a2c"; c.fillRect(X, Y + H - 24, W, 24);
    glass(X + 16, Y + 16, 92, 66); glass(X + 122, Y + 16, 120, 66); glass(X + 256, Y + 16, 138, 66); glass(X + 408, Y + 16, 132, 66); c.strokeStyle = "rgba(60,56,48,.55)"; c.lineWidth = 2.5; c.beginPath(); c.moveTo(X + 114, Y + 8); c.lineTo(X + 114, Y + H - 26); c.moveTo(X + 249, Y + 8); c.lineTo(X + 249, Y + H - 26); c.moveTo(X + 400, Y + 8); c.lineTo(X + 400, Y + H - 26); c.stroke(); c.fillStyle = "#3a3a3c"; c.fillRect(X + 222, Y + 96, 20, 6); c.fillRect(X + 260, Y + 96, 20, 6);
    c.fillStyle = "#3a7a5a"; c.fillRect(X, Y + 116, W, 12); txt(c, "学校給食センター", X + 330, Y + 104, 20, "#3a7a5a", ROUND, "center", 800); for (const q of [92, 460]) { c.fillStyle = "#232326"; c.beginPath(); c.arc(X + q, Y + H - 28, 41, 0, 7); c.fill(); wheel(X + q, Y + H - 26, 34); } c.fillStyle = "#e8862a"; c.fillRect(X, Y + 104, 14, 18); c.fillStyle = "#b8281e"; c.fillRect(X + W - 12, Y + 92, 12, 34);
    [X, Y, W, H] = A.vanf; c.fillStyle = "#ece8dc"; c.fillRect(X, Y, W, H); g = c.createLinearGradient(0, Y, 0, Y + H); g.addColorStop(0, "rgba(255,255,255,.7)"); g.addColorStop(1, "rgba(90,84,70,.5)"); c.fillStyle = g; c.fillRect(X, Y, W, H); glass(X + 14, Y + 14, W - 28, 76, 12); c.fillStyle = "#26282a"; c.fillRect(X, Y + H - 36, W, 36); c.fillStyle = "#3a7a5a"; c.fillRect(X, Y + 116, W, 9); for (const q of [38, W - 38]) { c.fillStyle = "#5a5a5a"; c.beginPath(); c.arc(X + q, Y + 128, 21, 0, 7); c.fill(); c.fillStyle = "#fff8da"; c.beginPath(); c.arc(X + q, Y + 128, 17, 0, 7); c.fill(); } c.fillStyle = "#f2d43a"; c.fillRect(X + W / 2 - 33, Y + 134, 66, 26); txt(c, "2・3 57", X + W / 2, Y + 148, 18, "#1a1a1a", ROUND, "center", 800); c.strokeStyle = "#17171a"; c.lineWidth = 3; c.beginPath(); c.moveTo(X + 70, Y + 88); c.lineTo(X + 120, Y + 40); c.moveTo(X + 150, Y + 88); c.lineTo(X + 200, Y + 40); c.stroke();
    [X, Y, W, H] = A.vanr; c.fillStyle = "#e6e1d3"; c.fillRect(X, Y, W, H); c.fillStyle = g; c.fillRect(X, Y, W, H); glass(X + 28, Y + 16, W - 56, 62, 10); c.fillStyle = "#26282a"; c.fillRect(X, Y + H - 34, W, 34); for (const q of [8, W - 32]) { c.fillStyle = "#b8281e"; c.fillRect(X + q, Y + 92, 24, 44); c.fillStyle = "#e8862a"; c.fillRect(X + q, Y + 92, 24, 14); } c.fillStyle = "#f2d43a"; c.fillRect(X + W / 2 - 33, Y + 104, 66, 26); txt(c, "11-13", X + W / 2, Y + 118, 18, "#1a1a1a", ROUND, "center", 800); c.strokeStyle = "rgba(60,56,48,.5)"; c.lineWidth = 2; c.strokeRect(X + 14, Y + 8, W - 28, H - 48); }
  { const [X, Y, W] = A.stop; c.fillStyle = "#c8261e"; c.beginPath(); c.moveTo(X + 6, Y + 10); c.lineTo(X + W - 6, Y + 10); c.lineTo(X + W / 2, Y + 184); c.closePath(); c.fill(); c.strokeStyle = "#fff"; c.lineWidth = 7; c.beginPath(); c.moveTo(X + 22, Y + 20); c.lineTo(X + W - 22, Y + 20); c.lineTo(X + W / 2, Y + 164); c.closePath(); c.stroke(); txt(c, "止まれ", X + W / 2, Y + 64, 44, "#fff", ROUND, "center", 900); }
  { const [X, Y, W] = A.pipe; c.fillStyle = "#a9a294"; c.beginPath(); c.arc(X + 120, Y + 120, 118, 0, 7); c.fill(); c.strokeStyle = "rgba(255,250,235,.6)"; c.lineWidth = 5; c.beginPath(); c.arc(X + 120, Y + 120, 112, 3.4, 5.4); c.stroke(); const g = c.createRadialGradient(X + 120, Y + 134, 20, X + 120, Y + 120, 92); g.addColorStop(0, "#0c0a08"); g.addColorStop(1, "#3a342a"); c.fillStyle = g; c.beginPath(); c.arc(X + 120, Y + 120, 90, 0, 7); c.fill(); }
  { const [X, Y] = A.mark; c.fillStyle = "#f2c22a"; c.save(); c.translate(X + 80, Y + 80); c.rotate(.785); c.fillRect(-54, -54, 108, 108); c.restore(); c.strokeStyle = "#1a1a1a"; c.lineWidth = 5; c.save(); c.translate(X + 80, Y + 80); c.rotate(.785); c.strokeRect(-46, -46, 92, 92); c.restore(); c.fillStyle = "#1a1a1a"; for (const [q, s] of [[62, 1], [98, .8]]) { c.beginPath(); c.arc(X + q, Y + 54, 9 * s, 0, 7); c.fill(); c.fillRect(X + q - 8 * s, Y + 64, 16 * s, 24); c.save(); c.translate(X + q, Y + 86); c.rotate(.35); c.fillRect(-4, 0, 7, 24 * s); c.rotate(-.7); c.fillRect(-4, 0, 7, 24 * s); c.restore(); } }
  { const [X, Y, W, H] = A.zone; ["ス", "ク", "ー", "ル"].forEach((s, i) => { c.save(); c.translate(X + W / 2, Y + 54 + i * 104); c.scale(1.1, 1); if (s === "ー") c.rotate(Math.PI / 2); txt(c, s, 0, 0, 118, "rgba(255,255,255,.86)", ROUND, "center", 900); c.restore(); }); }
  { const [X, Y, W, H] = A.tomare; ["止", "ま", "れ"].forEach((s, i) => txt(c, s, X + W / 2, Y + 52 + i * 98, 104, "rgba(255,255,255,.86)", ROUND, "center", 900)); }
  { const [X, Y, W, H] = A.bal; c.fillStyle = "#cfc6b2"; c.fillRect(X, Y, W, H); c.fillStyle = "rgba(255,255,248,.5)"; c.fillRect(X, Y, W, 7); for (let i = 0; i < 26; i++) { c.fillStyle = "rgba(70,60,44,.5)"; c.fillRect(X + 8 + i * 15, Y + 14, 6, H - 24); } c.fillStyle = "rgba(60,48,30,.5)"; c.fillRect(X, Y + H - 6, W, 6); for (const [q, w, col] of [[60, 60, "#f4f0e4"], [130, 46, "#6a9ac0"], [250, 70, "#e6b0a0"]]) { c.fillStyle = col; c.fillRect(X + q, Y + 2, w, 54); c.fillStyle = "rgba(0,0,0,.12)"; c.fillRect(X + q + w * .5, Y + 2, 4, 54); } }
  { const [X, Y, W, H] = A.shop; for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? "#f6f0de" : "#c84a3a"; c.fillRect(X + i * 25, Y, 25, H - 10); c.beginPath(); c.arc(X + i * 25 + 12.5, Y + H - 12, 12.5, 0, 3.15); c.fill(); } const g = c.createLinearGradient(0, Y, 0, Y + H); g.addColorStop(0, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(40,10,0,.25)"); c.fillStyle = g; c.fillRect(X, Y, W, H - 10); }
  [["あいさつ運動", "#3a78b8"], ["そろばん大会", "#c84a3a"]].forEach(([s, col], i) => { const [X, Y, W, H] = A["post" + i]; paper(c, A["post" + i], "#fffbea"); c.fillStyle = col; c.fillRect(X + 1, Y + 1, W - 5, 36); txt(c, s, X + W / 2 - 1, Y + 20, 16, "#fff", ROUND, "center", 800); c.fillStyle = i ? "#e8b84a" : "#f0a08a"; c.beginPath(); c.arc(X + W / 2, Y + 84, 30, 0, 7); c.fill(); txt(c, i ? "×÷" : "♪", X + W / 2, Y + 86, 34, "#3a2414", ROUND, "center", 900); c.fillStyle = "rgba(60,60,80,.4)"; for (let k = 0; k < 3; k++) c.fillRect(X + 14, Y + 122 + k * 7, W - 30, 3); });
  { const [X, Y, W, H] = A.tiger; c.fillStyle = "#f2c22a"; c.fillRect(X, Y, W, H); c.fillStyle = "#1c1a18"; for (let i = -1; i < 14; i++) { c.beginPath(); c.moveTo(X + i * 40, Y + H); c.lineTo(X + i * 40 + 20, Y + H); c.lineTo(X + i * 40 + 44, Y); c.lineTo(X + i * 40 + 24, Y); c.fill(); } c.clearRect(X + W, Y, 60, H); }
  { const [X, Y, W, H] = A.ac; c.fillStyle = "#e4e0d2"; c.fillRect(X, Y, W, H); c.strokeStyle = "rgba(50,46,38,.6)"; c.lineWidth = 2; for (let r = 6; r < 32; r += 5) { c.beginPath(); c.arc(X + 46, Y + 38, r, 0, 7); c.stroke(); } c.strokeRect(X + 2, Y + 2, W - 4, H - 4); for (let i = 0; i < 6; i++) c.strokeRect(X + 92, Y + 14 + i * 9, 28, .1); }
  { const [X, Y, W, H] = A.work; c.fillStyle = "#f6f2e2"; c.fillRect(X, Y, W, H); c.fillStyle = "#e08a2a"; c.fillRect(X, Y, W, 46); txt(c, "工事中", X + W / 2, Y + 25, 34, "#fff", ROUND, "center", 900); c.fillStyle = "#e8b88a"; c.beginPath(); c.arc(X + 70, Y + 100, 22, 0, 7); c.fill(); c.fillStyle = "#f2c22a"; c.beginPath(); c.arc(X + 70, Y + 92, 25, 3.14, 6.29); c.fill(); c.fillRect(X + 38, Y + 90, 64, 6); c.fillStyle = "#2f6ab0"; c.fillRect(X + 46, Y + 122, 48, 50); txt(c, "ごめいわくを", X + 170, Y + 94, 20, "#333", ROUND, "center", 800); txt(c, "おかけします", X + 170, Y + 122, 20, "#333", ROUND, "center", 800); }
}
const DRAW = { school: drawSchool, town: drawTown };
export function atlas(name) {
  const key = "@" + name; if (cache[key]) return cache[key];
  const cv = mk(1024), c = cv.getContext("2d"); DRAW[name](c);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
  return cache[key] = { t, redraw() { DRAW[name](c); t.needsUpdate = true; } };
}
// 手書きの字（Yusei Magic）が後から読めたら、描き直す
export function redrawText() { for (const k in cache) if (k[0] === "@") cache[k].redraw(); if (cache.vault) { const [px, , , draw] = TILE.vault, cv = cache.vault.t.image; draw(cv.getContext("2d"), px, px, rng(3)); cache.vault.t.needsUpdate = true; } }

// ================= 空（夕方前の金色） =================
// 下のはしが地平線、上が真上。横は太陽の方角（左はし）から反対がわ（右はし）までの半周で、残りの半周は左右を返して使う
export function skyTex() {
  noise(); const key = "$sky"; if (cache[key]) return cache[key];
  const W = 1024, H = 512, cv = mk(W, H), c = cv.getContext("2d"), R = rng(77);
  let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#3f7fc0"); g.addColorStop(.35, "#6ea6d2"); g.addColorStop(.62, "#a9c9d8"); g.addColorStop(.82, "#ecdcb4"); g.addColorStop(.95, "#fbd79a"); g.addColorStop(1, "#f6cc92"); c.fillStyle = g; c.fillRect(0, 0, W, H);
  { g = c.createRadialGradient(0, H * .56, 4, 0, H * .56, 250); g.addColorStop(0, "rgba(255,250,226,1)"); g.addColorStop(.06, "rgba(255,244,200,.95)"); g.addColorStop(.2, "rgba(255,226,160,.5)"); g.addColorStop(1, "rgba(255,214,140,0)"); c.fillStyle = g; c.fillRect(0, 0, W, H); }
  // 雲: 下は平らで灰むらさき、上はもこもこで金色
  const puff = (x, y, r, col, a) => { { const X = x, q = c.createRadialGradient(X, y, r * .15, X, y, r); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(.6, `rgba(${col},${a * .72})`); q.addColorStop(1, `rgba(${col},0)`); c.fillStyle = q; c.fillRect(X - r, y - r, r * 2, r * 2); } };
  const cloudAt = (x, y, s) => { const n = 5 + Math.floor(R() * 4), L = []; for (let i = 0; i < n; i++) { const u = (i + .5) / n * 2 - 1; L.push([x + u * s * 1.9, y - (1 - u * u) * s * (.35 + R() * .5), s * (.42 + (1 - u * u) * .5) * (.8 + R() * .4)]); }
    for (const [X, Y, r] of L) puff(X, Y + r * .34, r * 1.05, "176,164,172", .5); for (const [X, Y, r] of L) puff(X, Y, r, "238,214,196", .8); for (const [X, Y, r] of L) { puff(X - r * .1, Y - r * .22, r * .78, "255,244,220", .95); puff(X - r * .24, Y - r * .4, r * .42, "255,253,244", .9); puff(X + r * .3, Y - r * .1, r * .4, "255,238,208", .8); }
    g = c.createLinearGradient(0, y + s * .1, 0, y + s * .7); };
  for (const [x, y, s] of [[250, 196, 52], [330, 336, 26], [430, 180, 30], [640, 236, 46], [742, 330, 28], [838, 200, 56], [540, 110, 34], [190, 104, 24], [720, 90, 30], [560, 372, 18], [170, 372, 16], [880, 386, 16]]) cloudAt(x, y, s);
  c.globalAlpha = .35; for (let i = 0; i < 16; i++) { const x = R() * W, y = 30 + R() * 130, l = 90 + R() * 200; g = c.createLinearGradient(x, 0, x + l, 0); g.addColorStop(0, "rgba(255,250,236,0)"); g.addColorStop(.5, "rgba(255,250,236,.75)"); g.addColorStop(1, "rgba(255,250,236,0)"); c.fillStyle = g; c.fillRect(x, y, l, 1.5 + R() * 3); } c.globalAlpha = 1;
  // 遠くの山・町・木
  const ridge = (y0, a, col, k) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 6) { const t = x / W * Math.PI; c.lineTo(x, y0 - a * (.5 + .3 * Math.sin(t * 3 + k) + .2 * Math.sin(t * 7 + k * 2) + .1 * Math.sin(t * 17 + k))); } c.lineTo(W, H); c.fill(); };
  ridge(470, 46, "rgba(150,160,176,.8)", 1); ridge(482, 34, "rgba(132,140,146,.85)", 4);
  for (let x = 0; x < W;) { const w = 8 + R() * 18, h = 8 + R() * 14 + (R() < .1 ? 18 : 0); c.fillStyle = `rgb(${168 + R() * 40},${150 + R() * 30},${128 + R() * 30})`; c.fillRect(x, H - 14 - h, w, h + 14); c.fillStyle = "rgba(255,226,160,.5)"; for (let k = 0; k < 3; k++) c.fillRect(x + 2 + R() * (w - 4), H - 10 - R() * h, 1.6, 1.6); if (R() < .6) { c.fillStyle = `rgb(${110 + R() * 40},${92 + R() * 20},${88 + R() * 20})`; c.beginPath(); c.moveTo(x - 2, H - 14 - h); c.lineTo(x + w / 2, H - 20 - h); c.lineTo(x + w + 2, H - 14 - h); c.fill(); } x += w + (R() < .3 ? 6 : 0); }
  for (let i = 0; i < 90; i++) { const x = R() * W, r = 5 + R() * 9; c.fillStyle = `rgb(${92 + R() * 24},${104 + R() * 22},${70 + R() * 16})`; c.beginPath(); c.arc(x, H - 5 - R() * 5, r, 0, 7); c.fill(); }
  g = c.createLinearGradient(0, H - 50, 0, H); g.addColorStop(0, "rgba(240,208,160,0)"); g.addColorStop(1, "rgba(236,204,158,.55)"); c.fillStyle = g; c.fillRect(0, H - 50, W, 50);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.MirroredRepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  return cache[key] = t;
}
// 木（すける板に貼る）
export function treeTex() {
  noise(); if (cache.$tree) return cache.$tree;
  const cv = mk(512), c = cv.getContext("2d"), R = rng(31);
  c.strokeStyle = "#6a4c34"; c.lineCap = "round"; c.lineWidth = 26; c.beginPath(); c.moveTo(256, 512); c.lineTo(254, 330); c.stroke(); c.lineWidth = 13; for (const [x, y] of [[150, 220], [350, 210], [256, 150]]) { c.beginPath(); c.moveTo(254, 380); c.quadraticCurveTo(254, 300, x, y); c.stroke(); }
  for (let i = 0; i < 1500; i++) { const a = R() * 6.3, d = Math.sqrt(R()), x = 256 + Math.cos(a) * d * 218, y = 196 + Math.sin(a) * d * 172, up = (196 - y) / 172, lx = (256 - x) / 218, g = 96 + up * 44 + lx * 26 + R() * 34; c.save(); c.translate(x, y); c.rotate(R() * 6.3); c.fillStyle = `rgb(${g * .92},${g},${g * .4})`; c.beginPath(); c.ellipse(0, 0, 11 + R() * 9, 7 + R() * 5, 0, 0, 7); c.fill(); c.restore(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return cache.$tree = t;
}
// 画面（HTML）の部品に貼る、黒板と木の絵。はしがつながる
export function uiTex() {
  noise(); const R = rng(41);
  const b = mk(512), c = b.getContext("2d"); c.fillStyle = "#2c5a46"; c.fillRect(0, 0, 512, 512); cloud(c, 512, 512, .3, 2);
  // 黒板消しでふいたあと: うすい白の帯が、ななめに重なる
  c.lineCap = "butt"; for (let i = 0; i < 26; i++) { const x = R() * 512, y = R() * 512, l = 60 + R() * 110, a = -.35 + R() * .5, w = 26 + R() * 22; wrap(512, 512, x, y, l + 40, (X, Y) => { c.save(); c.translate(X, Y); c.rotate(a); const g = c.createLinearGradient(-l, 0, l, 0); g.addColorStop(0, "rgba(226,238,226,0)"); g.addColorStop(.3, `rgba(226,238,226,${.028 + (i % 5) * .006})`); g.addColorStop(1, "rgba(226,238,226,0)"); c.fillStyle = g; c.fillRect(-l, -w / 2, l * 2, w); c.fillRect(-l, -w / 2, l * 2, 2); c.restore(); }); }
  for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(240,246,236,${.03 + R() * .1})`; c.fillRect(R() * 512, R() * 512, 1 + R() * 1.4, 1 + R() * 1.4); } grain(c, 512, 512, .16);
  const w = mk(512, 256), d = w.getContext("2d"); d.fillStyle = "#9a673a"; d.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 1.6) { const p = R() * 6.28, q = R() * 6.28, k = R(); d.strokeStyle = k < .5 ? `rgba(70,36,12,${.1 + R() * .22})` : `rgba(236,186,122,${.06 + R() * .16})`; d.lineWidth = .8 + R() * 1.8; d.beginPath(); for (let x = 0; x <= 512; x += 16) { const Y = y + Math.sin(x / 512 * 6.283 + p) * 3 + Math.sin(x / 512 * 12.566 + q) * 1.6; x ? d.lineTo(x, Y) : d.moveTo(x, Y); } d.stroke(); }
  grain(d, 512, 256, .2); return { bt: b, wt: w };
}
export { rng, mk, HAND, ROUND };

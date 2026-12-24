// look.js（2026-12-24）: 見た目だけを受け持つ（当たり判定・位置には触らない）
// 世界: 放課後の図工室。緑のカッターマットの上に、自分たちで作ったゴム弾きの盤（松のわく・色をぬった合板・ろくろで挽いた玉）。
// 光はいつも左上の窓から。名前はマスキングテープに油性ペン、数と時間は木の札。
// 重い絵（木目・マット・盤）は 1 回だけ描いて使い回し、毎コマ描くのは玉・影・ゴムだけにする。
import { BALL_RADIUS_PX } from './board.js';

const R = BALL_RADIUS_PX;
const HAND = '"Yusei Magic","M PLUS Rounded 1c","Hiragino Maru Gothic ProN",sans-serif';
const FRAME = 20;          // わくの太さ（盤の単位）。壁の内側の面は 4 なので、見える幅は 16
const WALL = 4;            // 壁の内側の面（物理の壁の厚さ 8 の半分）
const LIGHT = { x: -0.55, y: -0.83 };   // 光の来る向き（画面）

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const rng = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a, b, t) => { const p = hex(a), q = hex(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };

// ---- 木目（つなぎ目なしでくり返せる）。繊維は横向き --------------------------
function noise(seed, px, py) {   // px・py 個で一周する格子の、なめらかな乱数
  const r = rng(seed), g = new Float32Array(px * py); for (let i = 0; i < g.length; i++) g[i] = r();
  return (x, y) => {
    x = ((x % px) + px) % px; y = ((y % py) + py) % py;
    const x0 = x | 0, y0 = y | 0, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
    let fx = x - x0, fy = y - y0; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = g[y0 * px + x0], b = g[y0 * px + x1], c = g[y1 * px + x0], d = g[y1 * px + x1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}
function wood(w, h, o) {
  const c = mk(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  const A = hex(o.light), B = hex(o.dark), N1 = noise(o.seed, 4, 6), N2 = noise(o.seed + 7, 14, h >> 1), N3 = noise(o.seed + 13, 5, 4);
  const knots = o.knots || [];
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    let ph = (y / h) * o.rings + N1((x / w) * 4, (y / h) * 6) * o.warp, dk = 0;
    for (const [kx, ky, ks] of knots) {   // 節: まわりの木目が、節をよけて流れる
      const dx = (x - kx * w) * 0.42, dy = y - ky * h, q = Math.hypot(dx, dy) / ks;
      if (q < 4) { const f = Math.exp(-q * q * 0.9); ph += f * 2.4 * Math.sign(dy || 1); if (q < 1) dk = Math.max(dk, 1 - q * q * 0.75); }
    }
    let v = 0.5 + 0.5 * Math.sin(ph * 6.2832); v = v * v * v;                      // 細い秋材の線
    const t = Math.min(1, v * o.ring + N2((x / w) * 14, y / 2) * o.fiber + N3((x / w) * 5, (y / h) * 4) * o.blot + dk * 0.8);
    d[i] = A[0] + (B[0] - A[0]) * t; d[i + 1] = A[1] + (B[1] - A[1]) * t; d[i + 2] = A[2] + (B[2] - A[2]) * t; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return c;
}
function matTile() {   // カッターマット: 1 目 = 8、太い線 = 40（CSS の 160px で一周）
  const S = 2, c = mk(160 * S, 160 * S), g = c.getContext('2d'), r = rng(77);
  g.scale(S, S); g.fillStyle = '#2f6a58'; g.fillRect(0, 0, 160, 160);
  for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,20,14,.06)'; g.fillRect(r() * 160, r() * 160, 1, 1); }
  for (let i = 0; i < 160; i += 8) { const b = i % 40 === 0; g.fillStyle = b ? 'rgba(214,240,214,.36)' : 'rgba(214,240,214,.11)'; const w = b ? 1 : 0.6; g.fillRect(i, 0, w, 160); g.fillRect(0, i, 160, w); }
  return c;
}

function brushTile() {   // はけのすじ（ペンキの色の上に重ねる。横に一周する）
  const c = mk(300, 70), g = c.getContext('2d'), r = rng(404);
  for (let i = 0; i < 230; i++) {
    const y = r() * 70, x = r() * 300, l = 50 + r() * 230, a = 0.03 + r() * 0.1, w = 0.6 + r() * 2.6, col = r() < 0.56 ? '255,250,235' : '70,14,0';
    for (const o of [-300, 0, 300]) { const q = g.createLinearGradient(x + o, 0, x + o + l, 0); q.addColorStop(0, `rgba(${col},0)`); q.addColorStop(0.2, `rgba(${col},${a})`); q.addColorStop(0.8, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(x + o, y, l, w); }
  }
  return c;
}

let TEX = null;
export function textures() {
  if (TEX) return TEX;
  TEX = {
    pine: wood(512, 256, { seed: 11, light: '#efcb92', dark: '#b27a3c', rings: 9, warp: 2.1, ring: 0.62, fiber: 0.32, blot: 0.22, knots: [[0.22, 0.3, 9], [0.78, 0.72, 7]] }),
    ply: wood(512, 512, { seed: 29, light: '#f7e8c8', dark: '#c39a62', rings: 13, warp: 1.5, ring: 0.34, fiber: 0.42, blot: 0.24, knots: [[0.31, 0.62, 8]] }),
    brush: brushTile(),
    walnut: wood(256, 256, { seed: 53, light: '#7a4d2c', dark: '#3a1f10', rings: 8, warp: 1.8, ring: 0.6, fiber: 0.42, blot: 0.2 }),
    mat: matTile(),
  };
  return TEX;
}
// CSS から使えるように、木目とマットを変数に入れる（--pine / --ply / --walnut / --mat）
export function cssTextures() {
  const t = textures(), st = document.documentElement.style;
  for (const k of ['pine', 'ply', 'walnut']) st.setProperty('--' + k, `url(${t[k].toDataURL('image/jpeg', 0.86)})`);
  st.setProperty('--brush', `url(${t.brush.toDataURL('image/png')})`);
  st.setProperty('--mat', `url(${t.mat.toDataURL('image/png')})`);
}

// ---- しるし（人ごと）: 0 太陽 / 1 しずく / 2 葉 / 3 星。半径 r の中におさまる一色の形 ------
export function markPath(g, z, r) {
  g.beginPath();
  if (z === 0) {
    g.arc(0, 0, r * 0.46, 0, 7);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, w = 0.17; g.moveTo(Math.cos(a - w) * r * 0.62, Math.sin(a - w) * r * 0.62); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a + w) * r * 0.62, Math.sin(a + w) * r * 0.62); g.closePath(); }
  } else if (z === 1) {
    g.moveTo(0, -r); g.bezierCurveTo(r * 0.3, -r * 0.42, r * 0.72, -r * 0.05, r * 0.72, r * 0.34); g.arc(0, r * 0.3, r * 0.72, 0.05, Math.PI - 0.05); g.bezierCurveTo(-r * 0.72, -r * 0.05, -r * 0.3, -r * 0.42, 0, -r);
  } else if (z === 2) {
    g.moveTo(r * 0.78, -r * 0.8); g.bezierCurveTo(r * 0.95, r * 0.35, r * 0.2, r * 0.95, -r * 0.52, r * 0.52); g.lineTo(-r * 0.86, r * 0.9); g.lineTo(-r * 0.97, r * 0.76); g.lineTo(-r * 0.62, r * 0.38); g.bezierCurveTo(-r * 0.95, -r * 0.38, -r * 0.2, -r * 0.95, r * 0.78, -r * 0.8);
  } else {
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.46 : r; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } g.closePath();
  }
}
export function markSvg(z) {   // 札に貼る小さい絵（SVG）
  const p = ['<circle cx="12" cy="12" r="4.8"/>' + [...Array(8)].map((_, i) => `<path d="M10.9 5.6L12 1.4l1.1 4.200z" transform="rotate(${i * 45} 12 12)"/>`).join(''),
    '<path d="M12 1.500c2.800 5.600 7.600 8.500 7.600 13.400a7.600 7.600 0 0 1-15.200 0C4.400 10 9.200 7.100 12 1.500z"/>',
    '<path d="M20.500 3.200c1.800 11.500-6 18.300-13.600 13.900l-3.500 4-1.300-1.300 3.700-4C2.300 8.300 9 1.500 20.500 3.200z"/>',
    '<path d="M12 1.500l3.200 6.800 7.300.9-5.400 5.100 1.400 7.300L12 18l-6.500 3.600 1.400-7.300L1.500 9.200l7.300-.9z"/>'][z % 4];
  return `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${p}</svg>`;
}

// ---- 玉（ろくろで挽いた木のこま）。影・木の体・光 を分けて作る -----------------------
const pucks = new Map();
export function puckSprite(color, mark, mine, k) {
  const key = color + mark + (mine ? 'm' : '') + '@' + k.toFixed(2);
  let c = pucks.get(key); if (c) return c;
  if (pucks.size > 60) pucks.clear();
  const pad = 5, S = (R + pad) * 2 * k; c = mk(S, S);
  const g = c.getContext('2d'); g.translate(S / 2, S / 2); g.scale(k, k);
  const t = textures();
  const disc = (r) => { g.beginPath(); g.arc(0, 0, r, 0, 7); };
  // 外がわ（挽いた木の面取り）。自分がさわれる玉は、白くぬったふち
  g.save(); disc(R); g.clip(); g.save(); g.rotate(0.6); g.scale(0.16, 0.16); g.fillStyle = g.createPattern(mine ? t.ply : t.pine, 'repeat'); g.fillRect(-150, -150, 300, 300); g.restore();
  if (mine) { g.fillStyle = 'rgba(255,253,244,.86)'; g.fillRect(-R, -R, R * 2, R * 2); } else { g.fillStyle = 'rgba(96,54,20,.30)'; g.fillRect(-R, -R, R * 2, R * 2); }
  let q = g.createLinearGradient(R * LIGHT.x, R * LIGHT.y, -R * LIGHT.x, -R * LIGHT.y); q.addColorStop(0, 'rgba(255,255,255,.62)'); q.addColorStop(0.42, 'rgba(255,255,255,0)'); q.addColorStop(0.62, 'rgba(40,18,4,0)'); q.addColorStop(1, 'rgba(40,18,4,.55)'); g.fillStyle = q; g.fillRect(-R, -R, R * 2, R * 2);
  g.restore();
  // 色をぬった上の面（木目がすける）
  const r1 = R - 3.4;
  disc(r1 + 0.7); g.fillStyle = 'rgba(48,22,6,.55)'; g.fill();
  g.save(); disc(r1); g.clip();
  g.fillStyle = color; g.fillRect(-R, -R, R * 2, R * 2);
  g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.55; g.rotate(-0.35); g.scale(0.2, 0.2); g.fillStyle = g.createPattern(t.ply, 'repeat'); g.fillRect(-120, -120, 240, 240); g.restore();
  for (let r = 3; r < r1; r += 1.9) { disc(r); g.lineWidth = 0.35; g.strokeStyle = r % 3.8 < 1.9 ? 'rgba(255,255,255,.12)' : 'rgba(30,10,0,.14)'; g.stroke(); }   // ろくろのすじ
  q = g.createRadialGradient(R * 0.42 * LIGHT.x, R * 0.42 * LIGHT.y, 1, 0, 0, r1); q.addColorStop(0, 'rgba(255,255,255,.42)'); q.addColorStop(0.45, 'rgba(255,255,255,.06)'); q.addColorStop(1, 'rgba(40,10,0,.28)'); g.fillStyle = q; g.fillRect(-R, -R, R * 2, R * 2);
  g.restore();
  // しるし（白いペンキ。少しへこませて見せる）
  g.save(); g.translate(0.5, 0.7); markPath(g, mark, 7.4); g.fillStyle = 'rgba(255,255,255,.28)'; g.fill(); g.restore();
  g.save(); g.translate(-0.3, -0.4); markPath(g, mark, 7.4); g.fillStyle = 'rgba(50,18,0,.4)'; g.fill(); g.restore();
  markPath(g, mark, 7.4); g.fillStyle = '#fff3d6'; g.fill();
  // ふちの光
  g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, R - 0.9, Math.PI * 1.02, Math.PI * 1.62); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke();
  disc(R - 0.25); g.lineWidth = 0.6; g.strokeStyle = 'rgba(44,20,6,.75)'; g.stroke();
  pucks.set(key, c); return c;
}
let shadowSp = null, shadowK = 0;
export function puckShadow(k) {
  if (shadowSp && shadowK === k) return shadowSp;
  const S = (R + 9) * 2 * k, c = mk(S, S), g = c.getContext('2d'); g.translate(S / 2, S / 2); g.scale(k, k);
  const q = g.createRadialGradient(0, 0, R * 0.62, 0, 0, R + 7); q.addColorStop(0, 'rgba(28,12,2,.62)'); q.addColorStop(0.45, 'rgba(28,12,2,.42)'); q.addColorStop(1, 'rgba(28,12,2,0)');
  g.fillStyle = q; g.fillRect(-S, -S, S * 2, S * 2); shadowSp = c; shadowK = k; return c;
}

// ---- 盤（1 回だけ描く） ------------------------------------------------------
function insetPoly(pts, d) {   // 凸多角形を内がわへ d だけせばめる
  const n = pts.length, cx = pts.reduce((s, p) => s + p.x, 0) / n, cy = pts.reduce((s, p) => s + p.y, 0) / n;
  const E = pts.map((p, i) => { const q = pts[(i + 1) % n]; let nx = q.y - p.y, ny = p.x - q.x; const l = Math.hypot(nx, ny); nx /= l; ny /= l; if ((cx - p.x) * nx + (cy - p.y) * ny < 0) { nx = -nx; ny = -ny; } return { x: p.x + nx * d, y: p.y + ny * d, dx: q.x - p.x, dy: q.y - p.y }; });
  return E.map((b, i) => { const a = E[(i + n - 1) % n], k = a.dx * b.dy - a.dy * b.dx, t = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / k; return { x: a.x + a.dx * t, y: a.y + a.dy * t }; });
}
const corners = (config) => {
  if (config.kind === 'rect') { const w = config.bounds.width / 2 - 20, h = config.bounds.height / 2 - 20; return [{ x: -w, y: -h }, { x: w, y: -h }, { x: w, y: h }, { x: -w, y: h }]; }
  const s = config.playerCount === 3 ? 6 : 8, r = config.bounds.width / 2 - 20; return [...Array(s)].map((_, i) => { const a = i * 2 * Math.PI / s - Math.PI / 2; return { x: Math.cos(a) * r, y: Math.sin(a) * r }; });
};
const zoneShape = (config, z) => {
  if (config.kind === 'rect') return config.zonePolygon(z);
  const C = corners(config), n = C.length, w = n / config.playerCount, i0 = Math.round(z * w - w / 2 + n) % n; const p = [{ x: 0, y: 0 }]; for (let i = 0; i <= w; i++) p.push(C[(i0 + i) % n]); return p;
};
export const zoneCenter = (config, z) => {
  if (config.kind === 'rect') return { x: 0, y: (z === 0 ? -1 : 1) * 108 };
  const a = (Math.PI * 2 / config.playerCount) * z - Math.PI / 2; return { x: Math.cos(a) * 132, y: Math.sin(a) * 132 };
};

// マスキングテープ（ちぎった両はし）に、油性ペンの字
export function tape(g, text, h, o = {}) {
  g.save(); g.font = `${h * 0.66}px ${HAND}`; const tw = Math.min(o.max || 1e9, g.measureText(text).width), w = tw + h * 0.9, r = rng(o.seed || 5);
  const path = (x, y) => { g.beginPath(); g.moveTo(x - w / 2, y - h / 2); g.lineTo(x + w / 2, y - h / 2); for (let i = 1; i <= 6; i++) g.lineTo(x + w / 2 + (i % 2 ? h * (0.04 + r() * 0.07) : -h * r() * 0.04), y - h / 2 + h * i / 6); g.lineTo(x - w / 2, y + h / 2); for (let i = 5; i >= 0; i--) g.lineTo(x - w / 2 - (i % 2 ? h * (0.04 + r() * 0.07) : -h * r() * 0.04), y - h / 2 + h * i / 6); g.closePath(); };
  g.save(); g.shadowColor = 'rgba(30,14,0,.45)'; g.shadowBlur = h * 0.16 * (o.k || 1); g.shadowOffsetX = h * 0.03 * (o.k || 1); g.shadowOffsetY = h * 0.09 * (o.k || 1); path(0, 0); g.fillStyle = o.color || '#f3e6bd'; g.fill(); g.restore();
  g.save(); g.clip(); for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.16)' : 'rgba(140,100,30,.07)'; g.fillRect(-w / 2 - h + r() * w * 1.2, -h / 2, h * (0.02 + r() * 0.07), h); } g.restore();
  g.fillStyle = o.ink || '#2b211a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, h * 0.05, tw); g.restore(); return w;
}

// g: 描く先（デバイスのピクセル）。o: { cx, cy, k, rot, config, colors[], names[], marks[], myZone, innerOpen, starts[], plain }
export function paintBoard(g, o) {
  const { cx, cy, k, rot, config } = o, t = textures(), cs = Math.cos(rot), sn = Math.sin(rot);
  const lift = (c) => { if (config.kind === 'rect' && c.y > cy + 20 * k) c.y -= 20 * k; return c; };   // 手前の陣地は、はじめの玉の列にかからないように、しるしと名前を少し上へ
  const T = (p) => ({ x: cx + k * (p.x * cs - p.y * sn), y: cy + k * (p.x * sn + p.y * cs) });
  const path = (pts) => { g.beginPath(); pts.forEach((p, i) => { const q = T(p); g[i ? 'lineTo' : 'moveTo'](q.x, q.y); }); g.closePath(); };
  const pat = (img, x, y, a, s) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); g.fillStyle = g.createPattern(img, 'repeat'); g.fillRect(-1500, -1500, 3000, 3000); g.restore(); };
  const C = corners(config), n = C.length, inner = insetPoly(C, WALL), outer = insetPoly(C, WALL - FRAME), r = rng(91);

  // 盤がマットに落とす影
  g.save(); path(outer); g.shadowColor = 'rgba(4,22,16,.62)'; g.shadowBlur = 16 * k; g.shadowOffsetX = 6 * k; g.shadowOffsetY = 10 * k; g.fillStyle = '#5a3513'; g.fill(); g.shadowBlur = 3 * k; g.shadowOffsetX = 1.5 * k; g.shadowOffsetY = 3 * k; g.fill(); g.restore();

  // ---- 陣地: 合板に、はけで色をしみこませた面 ----
  g.save(); path(C); g.clip();
  pat(t.ply, cx, cy, 0, 0.5 * k);
  for (let z = 0; z < config.playerCount; z++) {
    const shp = zoneShape(config, z), col = o.colors[z], mine = z === o.myZone, c = lift(T(zoneCenter(config, z)));
    g.save(); path(shp); g.clip();
    g.fillStyle = mix(col, '#ffffff', mine ? 0.18 : 0.42); g.globalAlpha = mine ? 0.42 : 0.5; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = mix(col, '#ffffff', mine ? 0.14 : 0.36); g.globalAlpha = 0.72; g.fillRect(0, 0, g.canvas.width, g.canvas.height); g.globalCompositeOperation = 'source-over';
    // はけの重なり
    g.globalAlpha = 1; const bw = 26 * k, L = 300 * k;
    g.translate(c.x, c.y); g.rotate(-0.04 + z * 0.02);
    for (let y = -L; y < L; y += bw * (0.82 + r() * 0.1)) { g.fillStyle = mix(col, '#ffffff', 0.4); g.globalAlpha = 0.1 + r() * 0.16; g.fillRect(-L, y, L * 2, bw * (0.96 + r() * 0.12)); }
    g.restore();
    // 白い線（手でぬったので少しだけ太さがゆれる）
    g.save(); const li = insetPoly(shp, 13); path(li); g.lineJoin = 'round'; g.lineWidth = 1.7 * k; g.strokeStyle = 'rgba(255,248,226,.82)'; g.stroke();
    g.setLineDash([5 * k, 23 * k, 2 * k, 31 * k]); g.lineWidth = 0.9 * k; g.strokeStyle = mix(col, '#ffffff', 0.3); g.globalAlpha = 0.65; g.stroke(); g.restore();
    // 大きいしるし（型紙でぬった）
    g.save(); g.translate(c.x, c.y); g.scale(k, k); markPath(g, o.marks ? o.marks[z] : z, 38); g.fillStyle = 'rgba(255,248,226,.40)'; g.fill();
    g.clip(); for (let i = 0; i < 44; i++) { g.fillStyle = mix(col, '#ffffff', 0.15); g.globalAlpha = 0.22; g.beginPath(); g.arc((r() - 0.5) * 80, (r() - 0.5) * 80, 0.4 + r() * 1.5, 0, 7); g.fill(); } g.restore();
  }
  // 玉を置く場所の丸（えんぴつとコンパス）
  if (o.starts) for (const s of o.starts) { const p = T(s); g.beginPath(); g.arc(p.x, p.y, (R + 1.6) * k, 0, 7); g.lineWidth = 0.8 * k; g.strokeStyle = 'rgba(60,34,14,.42)'; g.stroke(); g.beginPath(); g.arc(p.x, p.y, 0.9 * k, 0, 7); g.fillStyle = 'rgba(60,34,14,.5)'; g.fill(); }

  // すきま（門）: 床の溝と、玉が通ってすれたあと
  const gates = config.kind === 'rect' ? [{ a: { x: -40, y: 0 }, b: { x: 40, y: 0 } }]
    : [...Array(config.playerCount)].map((_, i) => { const w = Math.PI * 2 / config.playerCount, an = w * i - Math.PI / 2 - w / 2; return { a: { x: Math.cos(an) * 55, y: Math.sin(an) * 55 }, b: { x: Math.cos(an) * 140, y: Math.sin(an) * 140 } }; });
  for (const gt of gates) {
    const a = T(gt.a), b = T(gt.b), an = Math.atan2(b.y - a.y, b.x - a.x), len = Math.hypot(b.x - a.x, b.y - a.y);
    g.save(); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2); g.rotate(an);
    for (let i = 0; i < 26; i++) { const x = (r() - 0.5) * len * 0.8, d = (8 + r() * r() * 34) * k, s = (r() - 0.5) * 0.7; g.beginPath(); g.moveTo(x - s * d, -d); g.lineTo(x + s * d, d); g.lineWidth = (0.3 + r() * 0.8) * k; g.strokeStyle = i % 3 ? 'rgba(255,246,222,.12)' : 'rgba(70,36,10,.12)'; g.stroke(); }
    const h = 8 * k; g.fillStyle = 'rgba(74,42,16,.62)'; g.fillRect(-len / 2, -h / 2, len, h); g.fillStyle = 'rgba(30,12,0,.5)'; g.fillRect(-len / 2, -h / 2, len, h * 0.22); g.fillStyle = 'rgba(255,236,196,.5)'; g.fillRect(-len / 2, h / 2 - h * 0.12, len, h * 0.12);
    g.restore();
  }
  // 途中で外れた仕切りのあと（日に焼けていない木と、ねじの穴）
  if (o.innerOpen) for (const w of config.dividerWalls) if (w.inner) { const p = T(w); g.save(); g.translate(p.x, p.y); g.rotate(w.angle + rot); g.fillStyle = 'rgba(255,240,206,.55)'; g.fillRect(-w.w / 2 * k, -4 * k, w.w * k, 8 * k); g.fillStyle = 'rgba(40,18,4,.8)'; for (const x of [-0.18, 0.32]) { g.beginPath(); g.arc(w.w * x * k, 0, 1.5 * k, 0, 7); g.fill(); } g.restore(); }

  // 名前のテープ
  if (o.names) for (let z = 0; z < config.playerCount; z++) if (o.names[z]) { const c = lift(T(zoneCenter(config, z))); g.save(); g.translate(c.x, c.y + (config.kind === 'rect' ? 50 : 34) * k); g.rotate((z % 2 ? 1 : -1) * 0.035); tape(g, o.names[z], (config.kind === 'rect' ? 25 : 27) * k, { max: 118 * k, seed: 5 + z * 3 }); g.restore(); }

  // わくの影が陣地に落ちる
  g.save(); g.beginPath(); { const big = 900 * k; g.rect(cx - big, cy - big, big * 2, big * 2); inner.slice().reverse().forEach((p, i) => { const q = T(p); g[i ? 'lineTo' : 'moveTo'](q.x, q.y); }); g.closePath(); }
  g.shadowColor = 'rgba(34,14,2,.66)'; g.shadowBlur = 11 * k; g.shadowOffsetX = 5 * k; g.shadowOffsetY = 8 * k; g.fillStyle = '#3a200c'; g.fill('evenodd'); g.restore();
  g.restore();

  // ---- 仕切り ----
  for (const w of config.dividerWalls) if (!(w.inner)) { const p = T(w); drawBar(g, p.x, p.y, w.angle + rot, w.w, k, false, w); }
  if (!o.innerOpen) for (const w of config.dividerWalls) if (w.inner) { const p = T(w); drawBar(g, p.x, p.y, w.angle + rot, w.w, k, true, w); }

  // ---- わく: 松の角材。角は留め（ななめ）に切って、ちぎり（ちょう形の木）でつなぐ ----
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = T(inner[i]), b = T(inner[j]), c = T(outer[j]), d = T(outer[i]), an = Math.atan2(b.y - a.y, b.x - a.x);
    g.save(); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c.x, c.y); g.lineTo(d.x, d.y); g.closePath(); g.clip();
    pat(t.pine, a.x + 40 * k * i, a.y + 57 * k * i, an, 0.42 * k);
    // 面取り: 光の向きで明るさが決まる
    const nx = (d.x + c.x - a.x - b.x) / 2, ny = (d.y + c.y - a.y - b.y) / 2, nl = Math.hypot(nx, ny), li = (nx / nl) * LIGHT.x + (ny / nl) * LIGHT.y;
    const edge = (p, q, s, w) => { g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.lineWidth = w * 2 * k; g.strokeStyle = s > 0 ? `rgba(255,246,214,${0.75 * s})` : `rgba(52,24,4,${-0.62 * s})`; g.stroke(); };
    edge(d, c, li, 2.6); edge(a, b, -li, 1.9);
    g.fillStyle = li > 0 ? `rgba(255,240,200,${li * 0.12})` : `rgba(50,20,0,${-li * 0.16})`; g.fill();
    g.restore();
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(d.x, d.y); g.lineWidth = 0.8 * k; g.strokeStyle = 'rgba(46,20,4,.75)'; g.stroke();   // 留めの切り口
  }
  path(outer); g.lineWidth = 0.7 * k; g.strokeStyle = 'rgba(54,28,8,.8)'; g.stroke();
  path(inner); g.lineWidth = 0.9 * k; g.strokeStyle = 'rgba(40,16,2,.85)'; g.stroke();
  for (let i = 0; i < n; i++) {
    const a = T(inner[i]), d = T(outer[i]), an = Math.atan2(d.y - a.y, d.x - a.x);
    g.save(); g.translate((a.x + d.x) / 2, (a.y + d.y) / 2); g.rotate(an + Math.PI / 2); g.scale(k, k);
    const key = () => { g.beginPath(); g.moveTo(-9, -4.4); g.lineTo(0, -1.9); g.lineTo(9, -4.4); g.lineTo(9, 4.4); g.lineTo(0, 1.9); g.lineTo(-9, 4.4); g.closePath(); };
    key(); g.save(); g.clip(); g.scale(0.25, 0.25); g.fillStyle = g.createPattern(t.walnut, 'repeat'); g.fillRect(-60, -40, 120, 80); g.restore(); key(); g.lineWidth = 0.6; g.strokeStyle = 'rgba(30,10,0,.8)'; g.stroke(); g.restore();
    // くぎ（各辺 2 本）
    const j = (i + 1) % n, m = (p, q, s) => ({ x: p.x + (q.x - p.x) * s, y: p.y + (q.y - p.y) * s }), b = T(inner[j]), c = T(outer[j]);
    for (const s of config.kind === 'rect' && i % 2 ? [0.12, 0.5, 0.88] : [0.24, 0.76]) { const u = m(m(a, b, s), m(d, c, s), 0.5); nail(g, u.x + (r() - 0.5) * 2 * k, u.y + (r() - 0.5) * 2 * k, 2.1 * k); }
  }
}
export function nail(g, x, y, r) {
  g.beginPath(); g.arc(x + r * 0.35, y + r * 0.5, r * 1.15, 0, 7); g.fillStyle = 'rgba(40,16,0,.5)'; g.fill();
  const q = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); q.addColorStop(0, '#fffdf2'); q.addColorStop(0.45, '#b9b6ac'); q.addColorStop(1, '#5d5a52'); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = q; g.fill();
}
// 仕切りの角材（長さ w・太さ 8）。inner = 試合の半分で外れるもの（くるみ色・ねじ止め）
export function drawBar(g, x, y, an, w, k, inner, seg) {
  const t = textures(), h = 8; g.save(); g.translate(x, y);
  g.save(); g.rotate(an); g.shadowColor = 'rgba(30,12,0,.6)'; g.shadowBlur = 5 * k; g.shadowOffsetX = 2.4 * k; g.shadowOffsetY = 4 * k; g.fillStyle = '#5a3515'; g.fillRect(-w / 2 * k, -h / 2 * k, w * k, h * k); g.restore();
  g.rotate(an); g.scale(k, k);
  g.save(); g.beginPath(); g.rect(-w / 2, -h / 2, w, h); g.clip(); g.scale(0.3, 0.3); g.fillStyle = g.createPattern(inner ? t.walnut : t.pine, 'repeat'); g.translate(seg ? seg.x * 2 : 0, 17); g.fillRect(-800, -60, 1600, 120); g.restore();
  // 上下の面取り（光は画面の左上から）
  const up = Math.sin(an) * LIGHT.x - Math.cos(an) * LIGHT.y;   // ローカルの上の面が光を向いているか
  g.fillStyle = up > 0 ? `rgba(255,246,214,${0.7 * up})` : `rgba(40,16,0,${-0.5 * up})`; g.fillRect(-w / 2, -h / 2, w, 1.5);
  g.fillStyle = up > 0 ? `rgba(40,16,0,${0.5 * up})` : `rgba(255,246,214,${-0.7 * up})`; g.fillRect(-w / 2, h / 2 - 1.5, w, 1.5);
  g.lineWidth = 0.6; g.strokeStyle = 'rgba(44,20,4,.75)'; g.strokeRect(-w / 2 + 0.3, -h / 2 + 0.3, w - 0.6, h - 0.6);
  // すきまの側のはし: 丸棒のくい
  const ends = seg ? (inner ? [1] : seg.x === 0 || Math.abs(seg.y) < 0.01 && Math.abs(Math.sin(seg.angle)) < 0.01 ? [seg.x < 0 ? 1 : -1] : [-1]) : [];
  for (const e of ends) { const ex = e * (w / 2 - 4); g.beginPath(); g.arc(ex, 0, 4, 0, 7); g.fillStyle = '#c23f2c'; g.fill(); g.lineWidth = 0.7; g.strokeStyle = 'rgba(50,10,0,.8)'; g.stroke(); g.beginPath(); g.arc(ex, 0, 2.5, 0, 7); g.fillStyle = 'rgba(255,190,160,.55)'; g.fill(); }
  g.restore();
  if (inner) for (const s of [-0.18, 0.22]) { const px = x + Math.cos(an) * w * s * k, py = y + Math.sin(an) * w * s * k; nail(g, px, py, 1.7 * k); g.beginPath(); g.moveTo(px - 1.1 * k, py - 0.5 * k); g.lineTo(px + 1.1 * k, py + 0.5 * k); g.lineWidth = 0.6 * k; g.strokeStyle = '#33302a'; g.stroke(); }
}

// ---- マットと、上に置いてあるもの -----------------------------------------------
// S: CSS 1px あたりのピクセル。free: ものを置いてよい四角 [x,y,w,h]（CSS px）
export function paintMat(g, W, H, S, free) {
  const t = textures(), r = rng(303);
  g.save(); g.scale(S / 2, S / 2); g.fillStyle = g.createPattern(t.mat, 'repeat'); g.fillRect(0, 0, W * 2, H * 2); g.restore();
  g.save(); g.scale(S, S);
  // カッターの切りあと
  for (let i = 0; i < 30; i++) { const x = r() * W, y = r() * H, a = r() < 0.6 ? (r() < 0.5 ? 0.02 : 1.57) : r() * 3, l = 30 + r() * 120; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.lineWidth = 0.9; g.strokeStyle = 'rgba(6,34,26,.42)'; g.stroke(); g.translate(0.8, 0.8); g.lineWidth = 0.5; g.strokeStyle = 'rgba(214,246,224,.16)'; g.stroke(); g.translate(-0.8, -0.8); }
  // 絵の具のはね
  for (const [x, y, c, s] of [[0.06, 0.93, '#e2793d', 5], [0.93, 0.13, '#3f7fd1', 4], [0.88, 0.95, '#e8c24a', 6]]) for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x * W + (r() - 0.5) * 26 * (i ? 1 : 0), y * H + (r() - 0.5) * 26 * (i ? 1 : 0), i ? r() * 1.8 + 0.4 : s, 0, 7); g.globalAlpha = 0.8; g.fillStyle = c; g.fill(); }
  g.globalAlpha = 1;
  for (const f of free || []) prop(g, f, r);
  // 窓の光と、すみの暗さ
  let q = g.createRadialGradient(W * 0.1, -H * 0.05, 10, W * 0.3, H * 0.3, Math.max(W, H) * 1.05); q.addColorStop(0, 'rgba(255,248,214,.30)'); q.addColorStop(0.4, 'rgba(255,248,214,.05)'); q.addColorStop(1, 'rgba(0,18,14,.42)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  g.restore();
}
// 予備の輪ゴム・えんぴつ・まだ色をぬっていない玉
function prop(g, { x, y, kind }, r) {
  g.save(); g.translate(x, y); g.lineCap = 'round'; g.lineJoin = 'round';
  const sh = (f, w, c) => { g.save(); g.translate(1.5, 2.5); f(); g.lineWidth = w; g.strokeStyle = 'rgba(4,24,18,.45)'; g.stroke(); g.restore(); f(); g.lineWidth = w; g.strokeStyle = c; g.stroke(); };
  if (kind === 'bands') for (const [bx, by, rx, ry, a, c] of [[0, 0, 19, 11, 0.4, '#d9a24a'], [14, 9, 15, 12, -0.5, '#cf8f3c'], [-12, 12, 13, 8, 1.1, '#e0b45e']]) { sh(() => { g.beginPath(); g.ellipse(bx, by, rx, ry, a, 0, 7); }, 2.6, c); g.beginPath(); g.ellipse(bx - 0.5, by - 0.7, rx, ry, a, 3, 5); g.lineWidth = 0.8; g.strokeStyle = 'rgba(255,240,200,.8)'; g.stroke(); }
  if (kind === 'pencil') { g.rotate(-0.42); g.save(); g.translate(2, 4); g.fillStyle = 'rgba(4,24,18,.45)'; g.fillRect(-52, -4, 100, 8); g.restore(); g.fillStyle = '#c8452f'; g.fillRect(-52, -4, 82, 8); g.fillStyle = '#e8705a'; g.fillRect(-52, -4, 82, 2.4); g.fillStyle = '#8e2a1a'; g.fillRect(-52, 1.8, 82, 2.2); g.fillStyle = '#e9c48c'; g.beginPath(); g.moveTo(30, -4); g.lineTo(48, 0); g.lineTo(30, 4); g.fill(); g.fillStyle = '#2b2622'; g.beginPath(); g.moveTo(42, -1.4); g.lineTo(48, 0); g.lineTo(42, 1.4); g.fill(); g.fillStyle = '#f0e2c0'; g.fillRect(-52, -4, 4, 8); }
  if (kind === 'blank') for (const [nx, ny, rr] of [[0, 0, 15], [25, 13, 13]]) {   // まだ色をぬっていない玉
    g.beginPath(); g.arc(nx + 3, ny + 5, rr, 0, 7); g.fillStyle = 'rgba(4,24,18,.42)'; g.fill();
    g.save(); g.beginPath(); g.arc(nx, ny, rr, 0, 7); g.clip(); g.translate(nx, ny); g.rotate(nx * 0.05 + 0.5); g.scale(0.2, 0.2); g.fillStyle = g.createPattern(textures().pine, 'repeat'); g.fillRect(-120, -120, 240, 240); g.restore();
    const q = g.createLinearGradient(nx - rr, ny - rr, nx + rr, ny + rr); q.addColorStop(0, 'rgba(255,255,255,.55)'); q.addColorStop(0.45, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(60,26,4,.5)'); g.beginPath(); g.arc(nx, ny, rr, 0, 7); g.fillStyle = q; g.fill();
    g.beginPath(); g.arc(nx, ny, rr - 3, 0, 7); g.lineWidth = 0.8; g.strokeStyle = 'rgba(80,40,8,.45)'; g.stroke();
  }
  g.restore();
}

// ---- ゴム（引っぱるほど細く、色がうすくなる） --------------------------------------
// ball・pull: 盤の単位（画面の向き）。u: 引く向き / len: 0〜90 / g は玉の中心が原点・1 単位 = 1
export function drawBand(g, ux, uy, len, max, tNow, alpha = 1) {
  const p = Math.min(1, len / max), nx = -uy, ny = ux, pw = R + 7.5, back = 4;
  const ax = nx * pw + ux * back, ay = ny * pw + uy * back, bx = -nx * pw + ux * back, by = -ny * pw + uy * back;
  const sh = p >= 1 ? Math.sin(tNow / 17) * 0.5 : 0, tx = ux * Math.max(len, R + 3) + nx * sh, ty = uy * Math.max(len, R + 3) + ny * sh, half = 6;
  const w = 5 - 2.7 * p, col = p >= 1 ? '#f0644a' : mix('#d9962f', '#f3c98a', p);
  g.save(); g.globalAlpha = alpha; g.lineCap = 'round'; g.lineJoin = 'round';
  const line = () => { g.beginPath(); g.moveTo(ax, ay); g.lineTo(tx + nx * half, ty + ny * half); g.quadraticCurveTo(tx + ux * 4, ty + uy * 4, tx - nx * half, ty - ny * half); g.lineTo(bx, by); };
  g.save(); g.translate(2, 3.6); line(); g.lineWidth = w; g.strokeStyle = 'rgba(30,12,0,.32)'; g.stroke(); g.restore();
  line(); g.lineWidth = w + 1; g.strokeStyle = p >= 1 ? '#8e2415' : '#8a5718'; g.stroke(); line(); g.lineWidth = w; g.strokeStyle = col; g.stroke();
  g.save(); g.translate(-0.4, -0.5); line(); g.lineWidth = Math.max(0.5, w * 0.24); g.strokeStyle = 'rgba(255,250,226,.8)'; g.stroke(); g.restore();
  peg(g, ax, ay, w, col); peg(g, bx, by, w, col); g.restore();
}
function peg(g, x, y, w, col) {
  g.beginPath(); g.arc(x + 1.6, y + 2.6, 5, 0, 7); g.fillStyle = 'rgba(30,12,0,.4)'; g.fill();
  g.beginPath(); g.arc(x, y, 4.6, 0, 7); g.lineWidth = w; g.strokeStyle = col; g.stroke();
  const q = g.createRadialGradient(x - 1.3, y - 1.6, 0.3, x, y, 4); q.addColorStop(0, '#fff8dc'); q.addColorStop(0.4, '#d8b25a'); q.addColorStop(1, '#7a5418'); g.beginPath(); g.arc(x, y, 4, 0, 7); g.fillStyle = q; g.fill();
}
// 離したあと: ゴムがびよんとふるえて、くいといっしょに消える（t: 0〜1）
export function drawSnap(g, ux, uy, t, len) {
  const nx = -uy, ny = ux, pw = R + 7.5, back = 4, amp = Math.cos(t * 26) * (1 - t) * (1 - t) * Math.min(24, len * 0.4);
  g.save(); g.globalAlpha = 1 - t * t; g.lineCap = 'round';
  const ax = nx * pw + ux * back, ay = ny * pw + uy * back, bx = -nx * pw + ux * back, by = -ny * pw + uy * back;
  g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(ux * (back + amp * 2), uy * (back + amp * 2), bx, by); g.lineWidth = 5; g.strokeStyle = '#8a5718'; g.stroke(); g.lineWidth = 4; g.strokeStyle = '#e0a245'; g.stroke();
  peg(g, ax, ay, 4, '#e0a245'); peg(g, bx, by, 4, '#e0a245'); g.restore();
}
// ねらいの線（チョークの点と矢じり）
export function drawAim(g, ux, uy, len, max, weak) {
  const L = len * 1.3, p = Math.min(1, len / max); if (L < 4) return;
  g.save(); g.fillStyle = weak ? 'rgba(255,255,255,.4)' : p >= 1 ? '#ffe1d6' : '#fffdf2'; g.strokeStyle = 'rgba(40,16,0,.4)'; g.lineWidth = 0.7;
  for (let d = R + 7; d < L - 6; d += 8.5) { g.beginPath(); g.arc(-ux * d, -uy * d, 1.7, 0, 7); g.fill(); g.stroke(); }
  const e = Math.max(L, R + 9), s = 6 + 4 * p; g.beginPath(); g.moveTo(-ux * (e + s), -uy * (e + s)); g.lineTo(-ux * (e - s * 0.4) - uy * s * 0.8, -uy * (e - s * 0.4) + ux * s * 0.8); g.lineTo(-ux * (e - s * 0.05), -uy * (e - s * 0.05)); g.lineTo(-ux * (e - s * 0.4) + uy * s * 0.8, -uy * (e - s * 0.4) - ux * s * 0.8); g.closePath(); if (p >= 1) g.fillStyle = '#ff7a5c'; g.fill(); g.stroke(); g.restore();
}
// 指（はじまる前の見本に使う）
export function drawFinger(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s); g.rotate(-0.3); g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-5, 1); g.bezierCurveTo(-5, -7, 5, -7, 5, 1); g.lineTo(5, 14); g.bezierCurveTo(9, 11, 12, 12, 12, 16); g.bezierCurveTo(16, 14, 19, 16, 18, 20); g.bezierCurveTo(22, 20, 23, 23, 22, 28); g.bezierCurveTo(21, 38, 16, 43, 8, 43); g.bezierCurveTo(-2, 43, -5, 37, -9, 29); g.lineTo(-14, 20); g.bezierCurveTo(-15, 15, -10, 14, -8, 18); g.lineTo(-5, 22); g.closePath();
  g.save(); g.translate(2, 4); g.fillStyle = 'rgba(30,12,0,.35)'; g.fill(); g.restore(); g.fillStyle = '#fff6e4'; g.fill(); g.lineWidth = 1.8; g.strokeStyle = '#3a2414'; g.stroke();
  g.beginPath(); g.moveTo(12, 17); g.lineTo(12, 23); g.moveTo(18, 21); g.lineTo(18, 26); g.lineWidth = 1.3; g.stroke(); g.restore();
}
// 切りぬいた板の字（題字・カウントダウン・結果）。c: 字の色の一覧
export function cutLetters(g, text, size, colors, k, seed = 3) {
  const t = textures(), r = rng(seed); g.save(); g.font = `900 ${size}px "M PLUS Rounded 1c","Hiragino Maru Gothic ProN",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const ws = [...text].map((c) => g.measureText(c).width * 0.97), tot = ws.reduce((a, b) => a + b, 0); let x = -tot / 2;
  [...text].forEach((c, i) => {
    g.save(); g.translate(x + ws[i] / 2, (r() - 0.5) * size * 0.07); g.rotate((r() - 0.5) * 0.09); x += ws[i];
    const D = size * 0.075, lw = size * 0.1;
    g.save(); g.shadowColor = 'rgba(2,20,14,.6)'; g.shadowBlur = size * 0.1 * k; g.shadowOffsetX = size * 0.05 * k; g.shadowOffsetY = size * 0.1 * k; g.lineWidth = lw; g.strokeStyle = '#8a5a26'; g.strokeText(c, 0, D); g.restore();
    g.lineWidth = lw; for (let d = D; d > 0; d -= size * 0.012) { g.strokeStyle = '#a06c33'; g.strokeText(c, 0, d); }   // 板の厚み
    g.save(); const pt = g.createPattern(t.pine, 'repeat'); g.strokeStyle = pt; g.strokeText(c, 0, 0); g.restore();
    g.fillStyle = colors[i % colors.length]; g.fillText(c, 0, 0);
    g.save(); g.globalCompositeOperation = 'source-atop'; g.restore();
    g.save(); g.globalAlpha = 0.3; g.translate(0, -size * 0.012); g.lineWidth = size * 0.012; g.strokeStyle = '#fff'; g.strokeText(c, 0, 0); g.restore();
    g.restore();
  });
  g.restore(); return tot;
}

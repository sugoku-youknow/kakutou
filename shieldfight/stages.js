// シールドファイト: ステージの背景・足場・しかけ（ワープの輪・ばね）の絵（2026-12-24）。見た目だけ。当たり判定・動き・通信には何もしない
// index.html から: Stage2.bg(c, w, h, st, now, cam) / plat(c, st, pl, now) / gate(c, x, y, k, exit, now) / spring(c, x, y, w, now) / thumb(cv, st, nf, 描く関数, できたとき) / ready(st, できたとき) / prep(st)
// 描き方: 物の凹凸（高さの表）を作り、キャラの 3D と同じ左上からの光で陰をつけて、1 回だけ絵にしてためておく。毎コマは、その絵を少しずつずらして貼るだけ
// 作る計算は重いので、裏（Worker。この同じファイルをもう 1 つ動かす）で作り、できた物から 1 枚ずつ受けとって、ふわっと出す。試合もメニューも止まらない
// 背景の座標は 1200×600。画面には、まん中の 1120×520 あたりが映る。足場の座標はゲームの座標（1 = 1px）
(() => {
  "use strict";
  const TAU = Math.PI * 2, INK = "#15171c", BW = 1200, BH = 600, TW = 1400;
  const SRC = typeof document !== "undefined" && document.currentScript ? document.currentScript.src : "";
  let QS = 1;                                      // 絵の細かさ（一覧の小さい絵を作る間だけ下げる）
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ss = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, mix = (a, b, t) => a + (b - a) * t;
  const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
  const BACK = typeof document === "undefined";    // 裏で動いているほうか
  const mk = (w, h) => { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); if (BACK) return new OffscreenCanvas(w, h); const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  // ---------- むら（ノイズ） ----------
  const NT = new Float32Array(65536); { const r = rng(20261224); for (let i = 0; i < 65536; i++) NT[i] = r(); }
  const lerp4 = (p, q, r, s, u, v) => { u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return p + (q - p) * u + (r - p) * v + (p - q - r + s) * u * v; };
  const nz = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), a = X & 255, b = (X + 1) & 255, c = (Y & 255) << 8, d = ((Y + 1) & 255) << 8; return lerp4(NT[a + c], NT[b + c], NT[a + d], NT[b + d], x - X, y - Y); };
  const nzP = (x, y, px, py) => { const X = Math.floor(x), Y = Math.floor(y), m = (v, n) => ((v % n) + n) % n, a = m(X, px), b = m(X + 1, px), c = m(Y, py) << 8, d = m(Y + 1, py) << 8; return lerp4(NT[a + c], NT[b + c], NT[a + d], NT[b + d], x - X, y - Y); };   // 端がつながるむら
  const fbm = (x, y, o = 4) => { let a = 0.5, s = 0, t = 0; while (o--) { s += a * nz(x, y); t += a; a *= 0.5; const X = x * 1.62 - y * 1.22 + 17.1; y = x * 1.22 + y * 1.62 + 9.7; x = X; } return s / t; };
  const rdg = (x, y, o = 3) => { let a = 0.5, s = 0, t = 0; while (o--) { s += a * (1 - Math.abs(2 * nz(x, y) - 1)); t += a; a *= 0.5; const X = x * 1.68 - y * 1.26 + 31.7; y = x * 1.26 + y * 1.68 + 5.3; x = X; } return s / t; };

  // 丸いこぶの集まり（雲・葉のもこもこ）。0〜1
  const puff = (x, y) => { const X = Math.floor(x), Y = Math.floor(y); let m = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = ((X + i) & 255) + (((Y + j) & 255) << 8), dx = X + i + NT[k] - x, dy = Y + j + NT[(k * 7 + 131) & 65535] - y, q = 1 - (dx * dx + dy * dy) * 0.95; if (q > m) m = q; } return m; };

  // ---------- 凹凸から絵を作る ----------
  // hf(x, y): 高さ（0 より小さい = 何もない）/ cf(x, y, 高さ, 光の当たり, 上向きの度合い, o): o に色と濃さを入れる
  function relief(w, h, res, hf, cf) {
    res *= QS; const W = Math.ceil(w * res), H = Math.ceil(h * res), S = W + 1, b = new Float32Array(S * (H + 1)), cv = mk(W, H), g = cv.getContext("2d"), im = g.createImageData(W, H), d = im.data, o = [0, 0, 0, 1];
    for (let j = 0, i = 0; j <= H; j++) for (let k = 0; k <= W; k++) b[i++] = hf(k / res, j / res);
    for (let j = 0; j < H; j++) for (let k = 0; k < W; k++) {
      const i = j * S + k, z = b[i]; if (z <= 0) continue;
      const r = b[i + 1], u = b[i + S], zx = clamp((Math.max(0, r) - z) * res, -4, 4), zy = clamp((Math.max(0, u) - z) * res, -4, 4), il = 1 / Math.sqrt(zx * zx + zy * zy + 1), lam = (zx * 0.42 + zy * 0.72 + 0.55) * il;
      o[3] = 1; cf(k / res, j / res, z, lam, zy * il, o); const q = (j * W + k) * 4; d[q] = o[0]; d[q + 1] = o[1]; d[q + 2] = o[2]; d[q + 3] = 255 * o[3] * Math.min(1, z * res * 0.9);
    }
    g.putImageData(im, 0, 0); return { cv, w, h, x: 0, y: 0 };
  }
  const setc = (o, A, B, t) => { o[0] = A[0] + (B[0] - A[0]) * t; o[1] = A[1] + (B[1] - A[1]) * t; o[2] = A[2] + (B[2] - A[2]) * t; }, addc = (o, C, t) => { o[0] += (C[0] - o[0]) * t; o[1] += (C[1] - o[1]) * t; o[2] += (C[2] - o[2]) * t; }, mulc = (o, k) => { o[0] *= k; o[1] *= k; o[2] *= k; };
  // 色だけの絵（空・星雲）。やわらかいので粗く作って引きのばす
  function field(w, h, res, f) {
    res *= Math.max(0.5, QS); const W = Math.ceil(w * res), H = Math.ceil(h * res), cv = mk(W, H), g = cv.getContext("2d"), im = g.createImageData(W, H), d = im.data, o = [0, 0, 0, 1];
    for (let j = 0, q = 0; j < H; j++) for (let k = 0; k < W; k++, q += 4) { o[3] = 1; f(k / res, j / res, o); const n = (NT[(k * 7 + j * 131) & 65535] - 0.5) * 2.4; d[q] = o[0] + n; d[q + 1] = o[1] + n; d[q + 2] = o[2] + n; d[q + 3] = 255 * o[3]; }   // n: 色の段（しま）が見えないように、わずかにばらす
    g.putImageData(im, 0, 0); return { cv, w, h, x: 0, y: 0 };
  }
  const ramp = (S, t, o) => { let i = 0; while (i < S.length - 2 && t > S[i + 1][0]) i++; setc(o, S[i][1], S[i + 1][1], clamp((t - S[i][0]) / (S[i + 1][0] - S[i][0]), 0, 1)); };
  // ふつうの描き方で 1 枚の層を作る
  function layer(w, h, res, f) { res *= QS; const cv = mk(w * res, h * res), g = cv.getContext("2d"); g.scale(res, res); g.imageSmoothingQuality = "high"; f(g); return { cv, w, h, x: 0, y: 0 }; }
  const put = (g, L, x, y, k = 1, a = 1) => { g.globalAlpha = a; g.drawImage(L.cv, x + L.x * k, y + L.y * k, L.w * k, L.h * k); g.globalAlpha = 1; };
  // 遠くの物を空の色にとけこませる（上と下で濃さを変えられる）
  function haze(L, col, a0, a1 = a0) { const g = L.cv.getContext("2d"), G = g.createLinearGradient(0, 0, 0, L.cv.height); G.addColorStop(0, `rgba(${col},${a0})`); G.addColorStop(1, `rgba(${col},${a1})`); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-atop"; g.fillStyle = G; g.fillRect(0, 0, L.cv.width, L.cv.height); g.restore(); return L; }
  const glow = (g, x, y, r, col, a) => { const G = g.createRadialGradient(x, y, 0, x, y, r); G.addColorStop(0, `rgba(${col},${a})`); G.addColorStop(0.4, `rgba(${col},${a * 0.38})`); G.addColorStop(1, `rgba(${col},0)`); g.fillStyle = G; g.fillRect(x - r, y - r, r * 2, r * 2); };

  // ---------- 部品: 雲 ----------
  const CLOUD_W = [[255, 253, 246], [222, 230, 238], [172, 190, 214]];
  function cumulus(w, h, res, seed, C = CLOUD_W, soft = 7) {
    const R = rng(seed), B = [], base = h * 0.86, n = 13; let pk = 0.3 + 0.4 * R();
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, e = Math.max(0.12, 1 - Math.abs(t - pk) / (t < pk ? pk : 1 - pk)), r = h * (0.13 + 0.15 * e) * (0.8 + 0.4 * R()), x = w * (0.09 + 0.82 * t); B.push([x, base - r * 0.55, r]); if (e > 0.35) B.push([x + (R() - 0.5) * 16, base - h * (0.16 + 0.3 * e * (0.7 + 0.5 * R())), r * 1.05]); }
    return relief(w, h, res, (x, y) => {
      const a = x + (fbm(x * 0.03 + seed, y * 0.03, 2) - 0.5) * 18, b = y + (fbm(x * 0.03, y * 0.03 + seed, 2) - 0.5) * 14; let m = 0, q2 = 0;
      for (const c of B) { const dx = a - c[0], dy = b - c[1], q = c[2] * c[2] - dx * dx - dy * dy; if (q > 0) { const z = Math.sqrt(q); if (z > m) { q2 = m; m = z; } else if (z > q2) q2 = z; } }
      if (!m) return -1; m += q2 * 0.18; const e = Math.min(1, m / 12);
      return Math.max(0.01, m * 0.9 + e * (puff(a * 0.04 + seed, b * 0.045) * 11 + puff(a * 0.1, b * 0.11 + seed) * 2.6 + (fbm(a * 0.07, b * 0.08, 2) - 0.5) * 3 - 7));
    }, (x, y, z, lam, up, o) => {
      const v = clamp((base - y) / (h * 0.72), 0, 1), t = clamp(ss(-0.6, 0.95, lam) * 0.56 + v * 0.52, 0, 1); if (t < 0.5) setc(o, C[2], C[1], t * 2); else setc(o, C[1], C[0], t * 2 - 1);
      o[3] = ss(0, soft, z) * ss(base + 9, base - 16, y + (fbm(x * 0.04, 3 + seed, 2) - 0.5) * 22);
    });
  }
  // 雲の海: 横につながる帯。奥から手前へ、雲を重ねて押していく。rows: [高さ, 大きさ, 数]
  function cloudSea(h, seed, rows, tint, fill) {
    const R = rng(seed), K = [P("cum1"), P("cum2"), P("cum3")];
    return layer(TW, h, 0.9, g => {
      rows.forEach(([y, s, n], j) => {
        for (let i = 0; i < n; i++) { const k = K[(R() * 3) | 0], w = k.w * s * (0.8 + 0.5 * R()), hh = w * k.h / k.w, x = TW * (i + R() * 0.7) / n, yy = y + (R() - 0.5) * 16 - hh * 0.84; for (const d of [-TW, 0]) if (x + d + w > 0) g.drawImage(k.cv, x + d, yy, w, hh); }
        const G = g.createLinearGradient(0, y - 34, 0, h); G.addColorStop(0, `rgba(${tint[j]},0)`); G.addColorStop(0.35, `rgba(${tint[j]},.5)`); G.addColorStop(1, `rgba(${tint[j]},.92)`); g.fillStyle = G; g.fillRect(0, y - 34, TW, h - y + 34);
      });
      if (fill) { const G = g.createLinearGradient(0, h * 0.6, 0, h); G.addColorStop(0, `rgba(${fill},0)`); G.addColorStop(1, `rgba(${fill},1)`); g.fillStyle = G; g.fillRect(0, h * 0.6, TW, h * 0.4); }
    });
  }
  // うすい霧の帯（横につながる）
  const mist = (h, col, seed, a = 0.8) => field(TW, h, 0.28, (x, y, o) => { const u = x / TW * 14, v = y / h, n = nzP(u, v * 3 + seed, 14, 256) * 0.6 + nzP(u * 3, v * 7 + seed, 42, 256) * 0.4; o[0] = col[0]; o[1] = col[1]; o[2] = col[2]; o[3] = a * ss(0.3, 0.75, n) * Math.pow(Math.sin(Math.PI * v), 1.3); });

  // ---------- 部品: 浮かぶ岩 ----------
  const ROCK = { lit: [206, 200, 186], mid: [150, 148, 150], dk: [86, 92, 112], top: [[96, 128, 74], [158, 184, 104]] };
  // 原点は上の面のまん中。R: 半分の幅 / D: 深さ
  function isle(R, D, res, seed, C = ROCK, ry = R * 0.12) {
    const pad = 6, W = R * 2 + pad * 2, top = ry + pad, H = top + D + pad, r = rng(seed), K = [[0, R * 0.99, D * 0.62]];
    for (let i = 0; i < 7; i++) { const cx = R * (-0.78 + 1.56 * (i + 0.5) / 7 + (r() - 0.5) * 0.12), e = 1 - Math.abs(cx) / R; K.push([cx, R * (0.16 + 0.2 * r()) * (0.6 + 0.6 * e), D * (0.28 + 0.5 * e + 0.25 * r())]); }
    const L = relief(W, H, res, (px, py) => {
      const x = px - W / 2, y = py - top + (nz(px * 0.08, seed) - 0.5) * 2;
      if (y <= 0) { const q = 1 - (x / R) ** 2 - (y / ry) ** 2; return q > 0 ? 5 + nz(px * 0.3, py * 0.5) * 1.6 : -1; }
      const a = x + (nz(px * 0.06, py * 0.045 + seed) - 0.5) * 15; let m = -1, rr = 1;
      for (const c of K) { const k = y / c[2]; if (k >= 1) continue; const q = c[1] * Math.pow(1 - Math.pow(k, 1.5), 0.75), u = (a - c[0]) / q; if (u > -1 && u < 1) { const z = Math.sqrt(1 - u * u) * q * 0.75; if (z > m) { m = z; rr = q; } } }
      return m < 0 ? -1 : Math.max(0.02, m + (rdg(px * 0.05, py * 0.02 + seed, 3) - 0.6) * Math.min(20, rr * 0.55) + (fbm(px * 0.22, py * 0.16, 2) - 0.5) * 3);
    }, (px, py, z, lam, up, o) => {
      const y = py - top + (nz(px * 0.08, seed) - 0.5) * 2, lip = 2 + 8 * nz(px * 0.22, seed + 3) * nz(px * 0.05, seed + 9) * 2;
      if (y <= lip) { const t = clamp(ss(0.3, 0.9, lam) * 0.5 + 0.55 * nz(px * 0.12, py * 0.3) + (y < 0 ? 0.12 : -0.35), 0, 1); setc(o, C.top[0], C.top[1], t); return; }
      const t = ss(0.05, 0.95, lam), st = nz(px * 0.012 + py * 0.01, py * 0.13 + seed); if (t < 0.5) setc(o, C.dk, C.mid, t * 2); else setc(o, C.mid, C.lit, t * 2 - 1); mulc(o, 0.9 + 0.18 * st); mulc(o, 1 - 0.28 * ss(D * 0.25, D, y)); if (y < lip + 5) mulc(o, 0.78);
    });
    L.x = -W / 2; L.y = -top; return L;
  }
  // ---------- 部品: 石の建物（柱・壁・アーチ・大きな盾）。寸法を並べると、欠けやひびつきの石になる ----------
  const box = (x0, y0, x1, y1, z, b = 2, jw = 0, jh = 0) => (x, y) => { const d = Math.min(x - x0, x1 - x, y - y0, y1 - y); if (d <= 0) return -1; let v = Math.min(z, d * z / b); if (jh) { const r = Math.floor((y - y0) / jh), u = ((x - x0 + (r & 1) * jw / 2) % jw) / jw, w = ((y - y0) % jh) / jh; v -= 1.6 * (ss(0.06, 0, Math.min(u, 1 - u)) + ss(0.1, 0, Math.min(w, 1 - w))); } return Math.max(0.02, v); };
  const pillar = (cx, r, yt, yb, sd, whole) => (x, y) => { const u = (x - cx) / r, cut = whole ? yt : yt + r * 2.2 * nz(x * 0.16 + sd, sd) + u * r * 0.4, cap = whole && y < yt + r * 1.1, bs = y > yb - r * 0.9, k = cap ? 1.5 - 0.35 * ss(yt + r * 0.5, yt + r * 1.1, y) : bs ? 1.3 : 1; if (y < cut || y > yb || Math.abs(u) > k) return -1; const v = u / k, z = Math.sqrt(1 - v * v) * r * k; return Math.max(0.02, cap || bs ? z + 1 : z - (0.5 - 0.5 * Math.cos(Math.asin(v) * 14)) * r * 0.12); };
  const arch = (cx, cy, ri, ro, z, a0 = -9, a1 = 9, n = 13) => (x, y) => { const dx = x - cx, dy = y - cy, a = Math.hypot(dx, dy), d = Math.min(a - ri, ro - a); if (d <= 0) return -1; const th = Math.atan2(dy, dx); if (th < a0 || th > a1) return -1; const j = ((th + 9) * n / Math.PI) % 1; return Math.max(0.02, Math.min(z, d * 1.4) - 1.8 * ss(0.08, 0, Math.min(j, 1 - j))); };
  const shield = (cx, cy, R, rot = 0) => (x, y) => { let dx = x - cx, dy = y - cy; const a = Math.hypot(dx, dy) / R; if (a >= 1) return -1; const c = Math.cos(rot), s = Math.sin(rot), u = (dx * c + dy * s) / R, v = (-dx * s + dy * c) / R; let z = R * 0.3 * Math.sqrt(1 - a * a * 0.8); if (a > 0.84) z += R * 0.09 * Math.sin((a - 0.84) / 0.16 * Math.PI); if (a < 0.24) z += R * 0.13 * Math.sqrt(1 - (a / 0.24) ** 2); if (Math.min(Math.abs(u), Math.abs(v)) < 0.085 && a < 0.84) z += R * 0.045; if (a > 0.84) { const t = ((Math.atan2(v, u) + 9) * 16 / TAU) % 1; if (Math.hypot((t - 0.5) * a * TAU / 16, a - 0.92) < 0.032) z += R * 0.03; } return Math.max(0.02, z); };
  const STONE = { lit: [236, 226, 204], mid: [184, 174, 160], dk: [110, 110, 124], moss: [122, 142, 86], m: 0.55 };
  function stones(w, h, res, seed, prims, C = STONE) {
    return relief(w, h, res, (x, y) => {
      const a = x + (nz(x * 0.4, y * 0.4 + seed) - 0.5) * 1.1, b = y + (nz(x * 0.4 + seed, y * 0.4) - 0.5) * 1.1; let m = -1; for (const p of prims) { const z = p(a, b); if (z > m) m = z; }
      if (m <= 0) return -1; const cr = Math.abs(fbm(x * 0.035 + seed, y * 0.035, 3) - 0.5); return Math.max(0.02, m + (fbm(x * 0.3, y * 0.3 + seed, 3) - 0.5) * (C.n || 1.3) - 1.6 * ss(0.012, 0, cr));
    }, (x, y, z, lam, up, o) => {
      const t = ss(0.05, 0.98, lam); if (t < 0.5) setc(o, C.dk, C.mid, t * 2); else setc(o, C.mid, C.lit, t * 2 - 1); mulc(o, 0.86 + 0.26 * fbm(x * 0.03, y * 0.05 + seed, 3)); const ms = ss(0.35, 0.8, up) * ss(0.42, 0.62, fbm(x * 0.05, y * 0.05 + seed * 2, 3)) + ss(0.62, 0.72, fbm(x * 0.045 + 9, y * 0.045, 3)) * 0.5; addc(o, C.moss, clamp(ms * C.m, 0, 0.8));
    });
  }
  // 木・しげみ（葉のかたまり）
  function leaves(w, h, res, seed, B, C) {
    return relief(w, h, res, (x, y) => {
      const a = x + (nz(x * 0.11 + seed, y * 0.11) - 0.5) * 12, b = y + (nz(x * 0.11, y * 0.11 + seed) - 0.5) * 12; let m = -1;
      for (const c of B) { const dx = a - c[0], dy = (b - c[1]) * 1.15, q = c[2] * c[2] - dx * dx - dy * dy; if (q > 0) m = Math.max(m, Math.sqrt(q)); }
      return m < 0 ? -1 : m * 0.75 + puff(x * 0.075 + seed, y * 0.085) * 9 + puff(x * 0.2, y * 0.23 + seed) * 3.6 + (nz(x * 0.6, y * 0.7) - 0.5) * 1.1 - 6;
    }, (x, y, z, lam, up, o) => { const t = ss(0.02, 1, lam * 0.85 + (nz(x * 0.5, y * 0.5) - 0.5) * 0.35); if (t < 0.5) setc(o, C[0], C[1], t * 2); else setc(o, C[1], C[2], t * 2 - 1); });
  }

  // ---------- 絵を作る（裏、または画面のすき間の時間）----------
  const COMMON = { cum1: () => cumulus(250, 120, 1, 11), cum2: () => cumulus(200, 120, 1, 29), cum3: () => cumulus(300, 110, 1, 47) };
  let gst = {}, gcom = {}, cur = 0;
  function P(name) { const S = COMMON[name] ? gcom : gst; return S[name] || (S[name] = (COMMON[name] || SC[cur].parts[name])()); }
  function make(st, lo, name) { const q = lo ? 0.45 : 1; if (q !== QS || st !== cur) { gst = {}; if (q !== QS) gcom = {}; QS = q; cur = st; } return name[0] === "@" ? getArt(st, name[1], +name.slice(2)) : P(name); }
  const names = st => Object.entries(FULL[st]).flatMap(([k, L]) => L.map(w => "@" + k + w)).concat(SC[st].use);   // 足場がいちばん先、背景は奥から
  // 頼まれた順に 1 枚ずつ作る（あとから頼まれたステージを先にする）
  function runner(send, gap) {
    const q = []; let on = false;
    const step = async () => { const j = q.find(e => e.list.length); if (!j) { q.length = 0; on = false; gst = {}; return; } const n = j.list.shift(); try { await send(j.st, j.lo, n, make(j.st, j.lo, n)); } catch (e) { console.error("stage", n, e); } setTimeout(step, gap); };
    return (st, lo, list) => { q.unshift({ st, lo, list }); if (!on) { on = true; setTimeout(step, gap); } };
  }
  // ---------- できた絵のため場所。have["0"] = ステージ 0 の絵、have["0L"] = 一覧の小さい絵を作るための粗い絵 ----------
  const have = {}, KEEP = 3; let order = [], lo = 0, ask = null, alive = false;
  function del(key) { const H = have[key]; if (!H) return; delete have[key]; for (const o of Object.values(H.p)) for (const L of o.top ? [o.top, o.und, o.glow] : [o]) if (L && L.cv.close) L.cv.close(); }
  function got(st, l, n, o) {
    const key = st + (l ? "L" : ""), H = have[key]; alive = true; if (!H || H.p[n]) return; const t = performance.now(); if (o.cv) o.t = t; H.p[n] = o;
    if (--H.n <= 0) { H.done = true; for (const f of H.cb.splice(0)) f(); }
  }
  const again = () => { for (const key of Object.keys(have)) { const H = have[key], st = parseInt(key); if (!H.done) ask(st, H.lo, names(st).filter(n => !H.p[n])); } };   // まだできていない物を、まとめて頼む
  function local() { ask = runner((st, l, n, o) => got(st, l, n, o), 24); again(); }   // 裏が使えない端末: 画面のすき間の時間に 1 枚ずつ
  function hire() {
    if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" || typeof createImageBitmap === "undefined" || !SRC) { local(); return; }
    let w = null, gone = false; const quit = () => { if (gone) return; gone = true; try { w.terminate(); } catch (e) {} local(); };
    try { w = new Worker(SRC); } catch (e) { local(); return; }
    w.onerror = quit; w.onmessage = e => { if (e.data.no) quit(); else got(e.data.st, e.data.lo, e.data.n, e.data.o); }; ask = (st, l, list) => w.postMessage({ st, lo: l, list }); again(); setTimeout(() => { if (!alive) quit(); }, 7000);
  }
  function want(st, l) {
    const key = st + (l ? "L" : ""); let H = have[key]; if (!l && order[order.length - 1] !== st) { order = order.filter(v => v !== st); order.push(st); while (order.length > KEEP) del(String(order.shift())); }
    if (!H) { const list = names(st); H = have[key] = { n: list.length, p: {}, cb: [], lo: l, done: false }; if (!ask) hire(); else ask(st, l, list); } return H;
  }
  const G = (st, n) => { const H = have[st + (lo ? "L" : "")]; return H && H.p[n]; };

  // ---------- 背景 ----------
  const SC = [];
  // 0 天空: 朝の高い空。雲の海の上に、くずれた神殿をのせた岩が浮いている
  SC[0] = {
    base: "#b9d3df", use: ["sky", "far", "fall", "il", "seaB", "ir", "seaF"],
    parts: {
      sky: () => { const S = [[0, [92, 146, 192]], [0.32, [146, 190, 217]], [0.6, [212, 224, 224]], [0.74, [240, 226, 202]], [1, [230, 218, 208]]]; const L = field(BW, BH, 0.36, (x, y, o) => {
          ramp(S, y / BH, o); const d = Math.hypot(x - 190, (y - 70) * 1.15); addc(o, [255, 246, 220], 0.85 * Math.exp(-d / 95) + 0.38 * Math.exp(-d / 330));
          const w = fbm(x * 0.004, y * 0.012, 3) * 2.2, c = fbm(x * 0.0035 + w, y * 0.017 + w * 0.5, 4); addc(o, [250, 250, 246], ss(0.5, 0.78, c) * 0.6 * (1 - ss(260, 400, y))); });
        return layer(BW, BH, 1, g => { put(g, L, 0, 0); const R = rng(5); for (let i = 0; i < 15; i++) { const k = P("cum" + (1 + i % 3)), s = 0.45 + R() * 0.55, y = 392 + R() * 26; put(g, haze0(k, "222,224,222"), -90 + i * 88 + R() * 40, y - k.h * s * 0.84, s, 0.5); } }); },
      far: () => layer(BW, 250, 1.1, g => {           // 遠くの島（空の色にとけている）
        [[545, 74, 40, 52, 5, 0.66], [868, 118, 62, 74, 6, 0.56], [352, 128, 30, 36, 8, 0.7], [1090, 60, 26, 34, 9, 0.72]].forEach(([x, y, R, D, s, a], i) => { const I = isle(R, D, 1.6, s), T = stones(R * 1.4, R * 1.3, 1.6, s, i === 1 ? [box(8, 46, 34, 78, 6, 2, 9, 5), pillar(48, 3.4, 26, 78, 2, 1), pillar(60, 3.4, 26, 78, 3, 1), pillar(72, 3.4, 44, 78, 4), box(43, 20, 66, 26, 5)] : [box(R * 0.5, R * 0.55, R * 0.86, R * 1.28, 5, 1.5, 7, 4), box(R * 0.44, R * 0.46, R * 0.92, R * 0.56, 6), pillar(R * 1.1, 2.2, R * 0.75, R * 1.28, 3)]);
          const L = layer(I.w + 8, I.h + R * 1.3, 1.6, q => { put(q, I, I.w / 2 + 4, R * 1.3 - I.y); put(q, T, I.w / 2 + 4 - R * 0.7, R * 1.3 - I.y - R * 1.28); }); haze(L, "186,206,220", a, a + 0.14); put(g, L, x - L.w / 2, y - R * 1.3); }); }),
      il: () => ruinIsle(150, 150, 21, [box(96, 118, 262, 128, 7, 2, 21, 10), box(84, 127, 274, 138, 9, 2, 26, 11), pillar(116, 7, 40, 119, 1, 1), pillar(144, 7, 40, 119, 2, 1), pillar(172, 7, 40, 119, 3, 1), pillar(203, 7, 74, 119, 4), pillar(238, 7, 92, 119, 5), box(104, 30, 184, 40, 8, 2, 27, 10), box(110, 22, 168, 31, 6, 2, 19, 9), shield(56, 112, 27, 0.3)], 300, 140, 0.3),
      ir: () => ruinIsle(118, 132, 34, [arch(108, 96, 26, 38, 8, -9, 0.02), box(70, 95, 83, 138, 8, 2, 13, 9), box(133, 95, 146, 138, 8, 2, 13, 9), box(146, 74, 188, 138, 7, 2, 15, 9), box(146, 60, 156, 75, 6), box(166, 64, 176, 75, 6), pillar(48, 5.5, 88, 138, 7), pillar(210, 5.5, 104, 138, 8)], 236, 140, 0.36),
      fall: () => field(26, 128, 1.4, (x, y, o) => { const e = Math.abs(x - 13) / 13, n = nzP(x * 0.42, y / 128 * 5, 256, 5) * 0.6 + nzP(x * 1.1, y / 128 * 11, 256, 11) * 0.4; o[0] = 236; o[1] = 244; o[2] = 248; o[3] = (1 - ss(0.45, 1, e + (n - 0.5) * 0.5)) * (0.42 + 0.5 * n); }),
      seaB: () => cloudSea(226, 71, [[86, 0.55, 15], [120, 0.75, 11]], ["230,226,220", "236,232,226"], "226,224,222"),
      seaF: () => cloudSea(286, 72, [[162, 1.15, 8], [222, 1.5, 7]], ["206,214,226", "184,197,216"], "170,186,208"),
    },
    draw(v, now) {
      v.full("sky"); v.at("far", 0, 66, 0.12);
      const a = Math.sin(now / 3100) * 3.4, b = Math.sin(now / 3700 + 2) * 3;
      v.fall("fall", 366, 330 + a, 150, now / 26, 0.42); v.at("il", 236, 326 + a, 0.42); v.strip("seaB", 356, now * 0.0042, 0.3); v.at("ir", 988, 262 + b, 0.55); v.strip("seaF", 338, now * 0.0085, 0.8);
    },
  };
  const haze0 = (L, col) => { const n = { cv: mk(L.cv.width, L.cv.height), w: L.w, h: L.h, x: L.x, y: L.y }; n.cv.getContext("2d").drawImage(L.cv, 0, 0); return haze(n, col, 0.35, 0.7); };
  function ruinIsle(R, D, seed, prims, tw, th, hz) {   // 遺跡がのった島（建物の下の線が、島の上の面にのる）
    const I = isle(R, D, 1.25, seed), T = stones(tw, th, 1.25, seed, prims), up = th - 2, B = leaves(70, 34, 1.25, seed, [[16, 24, 11], [32, 18, 13], [50, 23, 11]], [[70, 92, 72], [106, 132, 84], [168, 182, 112]]);
    const L = layer(I.w + 8, up + I.h, 1.25, g => { const cx = I.w / 2 + 4; put(g, I, cx, up); put(g, T, cx - tw / 2, up - th + R * 0.05); put(g, B, cx - R * 0.98, up - 24, 0.8); put(g, B, cx + R * 0.5, up - 17, 0.72); });
    haze(L, "190,208,220", hz * 0.8, hz + 0.24); L.x = -L.w / 2; L.y = -up; return L;
  }

  // 1 ふわふわ浮島: 昼の緑の谷。遠くの雪山、森の丘、風車の村
  const land = (w, h, res, ridge, o) => relief(w, h, res, (x, y) => { const d = y - ridge(x); if (d < 0) return -1; const f = ss(0.44, 0.56, fbm(x * o.fs, y * o.fs * 2.2 + o.sd, 3)), sc = o.ts * (1 - 0.35 * d / h); return 6 + f * 5.5 * puff(x * sc, y * sc * 1.5 + o.sd) * o.th + (fbm(x * 0.012, y * 0.03 + o.sd, 3) - 0.5) * 30 * o.roll; }, (x, y, z, lam, up, q) => {
    const d = y - ridge(x), f = ss(0.44, 0.56, fbm(x * o.fs, y * o.fs * 2.2 + o.sd, 3)), t = ss(0.05, 1, lam + (nz(x * 0.4, y * 0.6) - 0.5) * 0.1); setc(q, o.m[0], o.m[1], t); if (f > 0) { const F = [mix(o.f[0][0], o.f[1][0], t), mix(o.f[0][1], o.f[1][1], t), mix(o.f[0][2], o.f[1][2], t)]; addc(q, F, f); } addc(q, o.hz, clamp(o.h0 + (o.h1 - o.h0) * d / h, 0, 1)); });
  SC[1] = {
    base: "#bcdbe2", use: ["cum2", "sky", "cl", "land", "sail", "near"],
    parts: {
      sky: () => { const S = [[0, [98, 158, 200]], [0.35, [156, 200, 220]], [0.6, [214, 232, 226]], [1, [226, 232, 214]]]; return field(BW, BH, 0.34, (x, y, o) => { ramp(S, y / BH, o); const d = Math.hypot(x - 170, y - 40); addc(o, [255, 250, 226], 0.6 * Math.exp(-d / 160) + 0.2 * Math.exp(-d / 420)); addc(o, [250, 252, 250], ss(0.52, 0.8, fbm(x * 0.004, y * 0.016 + 5, 4)) * 0.4 * (1 - ss(200, 330, y))); }); },
      cl: () => layer(TW, 250, 1, g => { const R = rng(77); [[40, 214, 1.25], [330, 150, 0.72], [560, 232, 1.0], [760, 118, 0.6], [900, 208, 1.35], [1250, 160, 0.8]].forEach(([x, y, s], i) => { const k = P("cum" + (1 + (i * 2 + 1) % 3)); for (const d of [-TW, 0]) if (x + d + k.w * s > 0) put(g, k, x + d, y - k.h * s * 0.84 + R() * 8, s, 0.92); }); }),
      land: () => layer(BW, 400, 1, g => {
        const M = relief(BW, 190, 0.8, (x, y) => { const r = 118 - 96 * Math.pow(rdg(x * 0.0042 + 3, 4.2, 4), 1.7) - 14 * fbm(x * 0.03, 8, 3), d = y - r; return d < 0 ? -1 : 4 + d * 0.5 + rdg(x * 0.02 + d * 0.012, y * 0.02, 4) * 34; }, (x, y, z, lam, up, o) => { const t = ss(-0.1, 0.95, lam); setc(o, [112, 138, 168], [186, 200, 206], t); const sn = ss(66, 38, y + (fbm(x * 0.05, y * 0.05, 3) - 0.5) * 50); addc(o, [mix(188, 250, t), mix(206, 250, t), mix(228, 246, t)], sn); addc(o, [200, 220, 224], 0.34 + 0.5 * ss(60, 170, y)); });
        put(g, M, 0, 34);
        put(g, land(BW, 200, 0.85, x => 40 - 46 * fbm(x * 0.0042 + 2, 1, 3) + 22 * Math.sin(x * 0.006), { fs: 0.008, sd: 3, ts: 0.2, th: 0.8, roll: 0.7, m: [[116, 148, 104], [182, 202, 132]], f: [[70, 108, 88], [120, 158, 108]], hz: [196, 218, 214], h0: 0.52, h1: 0.62 }), 0, 128);
        // 谷の川と湖
        g.save(); g.fillStyle = "#c3dde4"; g.beginPath(); g.moveTo(360, 262); g.bezierCurveTo(470, 238, 620, 240, 700, 252); g.bezierCurveTo(760, 262, 640, 276, 560, 276); g.bezierCurveTo(470, 280, 380, 278, 360, 262); g.fill(); g.fillStyle = "rgba(255,255,255,.55)"; for (let i = 0; i < 9; i++) g.fillRect(400 + i * 31, 252 + (i * 7) % 19, 26 + (i * 13) % 30, 1.2); g.restore();
        put(g, land(BW, 210, 1, x => 34 + 70 * ss(180, 620, x) * ss(1130, 700, x) - 20 * fbm(x * 0.006 + 7, 2, 3) + 10 * Math.sin(x * 0.011 + 1), { fs: 0.0085, sd: 9, ts: 0.12, th: 1.3, roll: 1, m: [[108, 146, 82], [188, 206, 112]], f: [[58, 100, 74], [118, 156, 88]], hz: [190, 214, 196], h0: 0.3, h1: 0.4 }), 0, 190);
        const H = layer(200, 120, 1.4, q => {            // 風車の村（家と塔）
          const house = (x, y, w, h, r, roof) => { q.fillStyle = "#e9dfc8"; q.fillRect(x, y - h, w, h); q.fillStyle = "#b9ae9c"; q.fillRect(x + w * 0.62, y - h, w * 0.38, h); q.fillStyle = roof; q.beginPath(); q.moveTo(x - 2, y - h); q.lineTo(x + w * 0.3, y - h - r); q.lineTo(x + w * 0.8, y - h - r); q.lineTo(x + w + 2, y - h); q.fill(); q.fillStyle = "rgba(255,240,200,.35)"; q.beginPath(); q.moveTo(x - 2, y - h); q.lineTo(x + w * 0.3, y - h - r); q.lineTo(x + w * 0.42, y - h - r); q.lineTo(x + w * 0.2, y - h); q.fill(); q.fillStyle = "#6d6a68"; q.fillRect(x + w * 0.2, y - h * 0.62, w * 0.14, h * 0.32); q.fillRect(x + w * 0.44, y - h * 0.62, w * 0.14, h * 0.32); };
          house(8, 112, 26, 15, 10, "#b0674e"); house(44, 116, 30, 16, 12, "#a55c48"); house(140, 114, 28, 15, 11, "#b0674e"); house(172, 110, 20, 13, 9, "#96604e");
          const G = q.createLinearGradient(88, 0, 124, 0); G.addColorStop(0, "#f3ead6"); G.addColorStop(0.45, "#ddd2bd"); G.addColorStop(1, "#9d978f"); q.fillStyle = G; q.beginPath(); q.moveTo(94, 40); q.lineTo(118, 40); q.lineTo(126, 114); q.lineTo(86, 114); q.fill(); q.fillStyle = "#8d5a48"; q.beginPath(); q.moveTo(90, 41); q.quadraticCurveTo(106, 16, 122, 41); q.fill(); q.fillStyle = "#6d6a68"; q.fillRect(103, 58, 6, 9); q.fillRect(103, 84, 6, 9); q.fillRect(101, 100, 10, 14); });
        haze(H, "200,218,208", 0.28); put(g, H, 122, 116);
        for (const [x, y, s] of [[96, 236, 0.5], [330, 236, 0.42], [364, 240, 0.34], [852, 214, 0.5], [900, 208, 0.62], [1064, 214, 0.42]]) put(g, haze0(P("tree"), "186,212,196"), x, y - 96 * s, s, 1); }),
      tree: () => { const F = leaves(110, 84, 1.2, 5, [[30, 46, 24], [54, 32, 28], [80, 46, 24], [54, 56, 26], [40, 28, 18], [70, 28, 19]], [[48, 88, 62], [92, 140, 72], [186, 206, 110]]); return layer(110, 100, 1.2, g => { g.fillStyle = "#6b5140"; g.beginPath(); g.moveTo(50, 98); g.quadraticCurveTo(53, 80, 50, 60); g.lineTo(60, 60); g.quadraticCurveTo(59, 82, 64, 98); g.fill(); put(g, F, 0, 0); }); },
      sail: () => layer(84, 84, 1.4, g => { g.translate(42, 42); for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.fillStyle = "#7d6656"; g.fillRect(-1, 0, 2, 40); g.fillStyle = "#e6dcc6"; g.fillRect(1, 10, 8, 29); g.fillStyle = "#a99c88"; for (let j = 0; j < 5; j++) g.fillRect(1, 13 + j * 6, 8, 1); } g.fillStyle = "#5d4a40"; g.beginPath(); g.arc(0, 0, 3, 0, TAU); g.fill(); }),
      near: () => layer(BW, 380, 1, g => {               // 手前: 右の大きな木と、花の咲く土手
        const B = [[60, 112, 50], [96, 74, 50], [150, 50, 50], [206, 70, 52], [244, 110, 46], [150, 104, 66], [104, 126, 44], [200, 126, 46]], F = leaves(300, 180, 0.95, 13, B, [[56, 94, 72], [98, 142, 82], [186, 206, 118]]);
        const T = layer(320, 330, 1, q => { const tr = (c, L) => { q.fillStyle = c; q.beginPath(); q.moveTo(L[0][0], L[0][1]); for (let i = 1; i < L.length; i += 2) q.quadraticCurveTo(L[i][0], L[i][1], L[i + 1][0], L[i + 1][1]); q.closePath(); q.fill(); }; tr("#6a5546", [[112, 330], [142, 270], [136, 140], [150, 130], [174, 140], [170, 268], [206, 330]]); tr("#6a5546", [[150, 210], [120, 180], [92, 140], [100, 132], [112, 140], [136, 172], [158, 190]]); tr("rgba(255,232,190,.3)", [[112, 330], [142, 270], [136, 140], [142, 136], [148, 140], [154, 272], [130, 330]]); for (let i = 0; i < 9; i++) { q.fillStyle = "rgba(60,46,42,.35)"; q.fillRect(146 + (i * 7) % 20, 196 + i * 13, 1.6, 12); } put(q, F, 0, 0); });
        haze(T, "190,214,208", 0.26, 0.34); put(g, T, 906, 0);
        put(g, land(BW, 150, 1, x => 62 - 34 * ss(420, 60, x) - 40 * ss(760, 1160, x) + 9 * Math.sin(x * 0.012) + 5 * nz(x * 0.05, 3), { fs: 0.012, sd: 21, ts: 0.075, th: 1.5, roll: 0.8, m: [[90, 134, 76], [170, 194, 104]], f: [[66, 112, 68], [134, 168, 88]], hz: [168, 196, 160], h0: 0.16, h1: 0.4 }), 0, 230);
        const R = rng(8); for (let i = 0; i < 260; i++) { const x = R() * BW, y = 306 + R() * 74, s = 0.7 + (y - 300) / 80; g.fillStyle = ["#f4f1e4", "#f0cfd2", "#f2dc92"][i % 3]; g.globalAlpha = 0.7; g.beginPath(); g.ellipse(x, y, 1.7 * s, 1.1 * s, 0, 0, TAU); g.fill(); } g.globalAlpha = 1; }),
    },
    draw(v, now) { v.full("sky"); v.strip("cl", 44, now * 0.0032, 0.1); v.at("land", 0, 214, 0.25); v.spin("sail", 228, 384, now / 5200, 0.25, 0.94); v.at("near", 0, 236, 0.7); },
  };

  // 2 ワープ遺跡: 夕暮れの、水につかった遺跡。石の大きな輪（門）が立っている
  const SAND = { lit: [238, 208, 172], mid: [182, 148, 136], dk: [98, 86, 112], moss: [120, 122, 96], m: 0.4 };
  SC[2] = {
    base: "#cfac9f", use: ["rim0", "rim1", "rim2", "rim3", "sw0", "sw1", "back", "swirl", "mist", "glint"],
    parts: {
      rim0: () => rimArt(0), rim1: () => rimArt(1), rim2: () => rimArt(2), rim3: () => rimArt(3), sw0: () => swirlArt(WCOL[0], 0.95), sw1: () => swirlArt(WCOL[1], 0.95),
      back: () => { const S = [[0, [98, 106, 146]], [0.26, [146, 136, 164]], [0.5, [206, 168, 162]], [0.68, [240, 204, 168]], [1, [244, 214, 178]]]; const sky = field(BW, 440, 0.36, (x, y, o) => { ramp(S, y / 440, o); const d = Math.hypot((x - 60) * 0.8, y - 330); addc(o, [255, 230, 186], 0.62 * Math.exp(-d / 210)); const w = fbm(x * 0.003, y * 0.012 + 3, 3) * 2, c = fbm(x * 0.0028 + w, y * 0.022, 4); addc(o, [250, 206, 186], ss(0.5, 0.75, c) * 0.55 * ss(20, 150, y)); });
        return layer(BW, BH, 1, g => {
          const up = layer(BW, 440, 1, q => {
            put(q, sky, 0, 0); put(q, field(64, 64, 2, (x, y, o) => { const X = (x - 32) / 28, Y = (y - 32) / 28, r = Math.hypot(X, Y), l = clamp(0.62 - X * 0.5 - Y * 0.34, 0, 1), m = fbm(x * 0.07 + 3, y * 0.07, 4); setc(o, [196, 176, 186], [255, 246, 230], l); addc(o, [170, 156, 176], ss(0.48, 0.66, m) * 0.6); o[3] = (0.35 + 0.55 * l) * ss(1.02, 0.96, r); }), 904, 56);
            // 遠くの台地（2 段）
            [[0.0036, 5, 270, 92, "214,170,158", 0.62], [0.0052, 9, 318, 74, "206,160,150", 0.42]].forEach(([f, sd, base, hh, hz, ha]) => put(q, relief(BW, 180, 0.75, (x, y) => { const m = ss(0.46, 0.53, fbm(x * f, sd, 3)), r = 150 - hh * m - 12 * nz(x * 0.03, sd); const d = y - r; return d < 0 ? -1 : 6 + rdg(x * 0.03, y * 0.008 + sd, 3) * 22 + Math.min(d, 26) * 0.35; }, (x, y, z, lam, u, o) => { const t = ss(0, 1, lam); setc(o, SAND.dk, SAND.lit, t); mulc(o, 0.88 + 0.2 * nz(x * 0.01, y * 0.14)); addc(o, hz.split(",").map(Number), ha + 0.3 * ss(60, 180, y)); }), 0, base - 60));
            put(q, P("gate"), 0, 0); });
          put(g, up, 0, 0);
          // 水: 上の絵をさかさに映し、横に細かくずらす
          const W = up.cv.width, k = W / BW, w0 = 404; g.save(); g.globalAlpha = 1; for (let y = 0; y < BH - w0; y += 2) { const sy = Math.max(0, w0 - 2 - y * 1.12), a = 1.2 + y * 0.045, dx = Math.sin(y * 0.9) * a + (nz(y * 0.31, 7) - 0.5) * a * 3; g.drawImage(up.cv, 0, sy * k, W, 3 * k, dx - 8, w0 + y, BW + 16, 3); } g.restore();
          const G = g.createLinearGradient(0, w0, 0, BH); G.addColorStop(0, "rgba(236,196,168,.42)"); G.addColorStop(0.25, "rgba(138,120,146,.34)"); G.addColorStop(1, "rgba(66,68,104,.72)"); g.fillStyle = G; g.fillRect(0, w0, BW, BH - w0); g.fillStyle = "rgba(255,232,204,.5)"; g.fillRect(0, w0 - 1, BW, 1.6);
          const R = rng(3); for (let i = 0; i < 90; i++) { const y = w0 + 6 + R() * R() * 170, w = 14 + R() * 60 * (y - w0) / 90 + 8; g.fillStyle = `rgba(255,232,206,${0.07 + 0.13 * R()})`; g.fillRect(R() * BW, y, w, 1 + (y - w0) / 130); } }); },
      gate: () => layer(BW, 440, 1.1, g => {
        const L1 = stones(300, 210, 1.15, 61, [box(0, 196, 300, 210, 8, 2, 34, 14), box(26, 182, 262, 197, 8, 2, 30, 15), pillar(56, 10, 44, 184, 1, 1), pillar(98, 10, 44, 184, 2, 1), pillar(140, 10, 82, 184, 3), pillar(182, 10, 44, 184, 4, 1), pillar(224, 10, 116, 184, 5), box(38, 30, 116, 44, 9, 2, 26, 14), box(166, 31, 200, 44, 8), box(244, 150, 282, 184, 10, 3, 20, 12)], SAND); haze(L1, "220,176,160", 0.36, 0.42); put(g, L1, 96, 198);
        const L2 = stones(320, 330, 1.1, 63, [arch(160, 150, 104, 138, 13, -9, 9, 15), arch(160, 150, 126, 132, 15), box(20, 300, 300, 318, 10, 2, 40, 18), box(44, 284, 276, 302, 10, 2, 34, 17), box(0, 314, 320, 330, 10, 2, 46, 16), box(24, 204, 58, 286, 12, 3, 40, 20), box(262, 204, 296, 286, 12, 3, 40, 20)], SAND);
        const q = L2.cv.getContext("2d"), k = L2.cv.width / 320; q.save(); q.scale(k, k); q.globalCompositeOperation = "destination-out"; q.beginPath(); q.moveTo(250, 22); q.lineTo(300, 60); q.lineTo(286, 84); q.lineTo(264, 78); q.lineTo(252, 62); q.lineTo(236, 58); q.closePath(); q.fill(); q.restore();   // 欠けた所
        haze(L2, "216,170,158", 0.34, 0.4); put(g, L2, 690, 82);
        const L3 = stones(150, 150, 1.1, 67, [pillar(30, 9, 34, 150, 1), pillar(74, 9, 0, 150, 2, 1), box(52, 122, 134, 150, 9, 2, 26, 14), shield(112, 98, 25, 0.2)], SAND); haze(L3, "214,170,160", 0.3, 0.4); put(g, L3, 1054, 262); }),
      swirl: () => swirlArt("170,232,226", 0.6),
      mist: () => mist(120, [250, 220, 196], 3, 0.55),
      glint: () => layer(TW, 150, 0.7, g => { const R = rng(9); for (let i = 0; i < 70; i++) { const y = 8 + R() * 140, w = 10 + y * 0.3 * R() + 10, x = R() * TW; g.fillStyle = `rgba(255,238,212,${0.14 + 0.22 * R()})`; for (const d of [-TW, 0]) { g.beginPath(); g.ellipse(x + d, y, w, 0.8 + y / 130, 0, 0, TAU); g.fill(); } } }),
    },
    draw(v, now) { v.full("back"); v.spin("swirl", 850, 232, now / 9000, 0, 1.92, 0.3 + 0.12 * Math.sin(now / 1500)); v.strip("mist", 336, now * 0.005, 0.2); v.strip("glint", 420, -now * 0.004, 0.4); },
  };
  // 渦（ワープの輪の中）
  function swirlArt(col, a) { return field(100, 100, 1.6, (x, y, o) => { const dx = x - 50, dy = y - 50, r = Math.hypot(dx, dy) / 50, t = Math.atan2(dy, dx), s = 0.5 + 0.5 * Math.sin(t * 3 + r * 9 + fbm(x * 0.06, y * 0.06, 2) * 3), c = col.split(","); const w = ss(0.55, 1, s) * (0.4 + 0.6 * r) + 0.9 * Math.exp(-r * r * 16); o[0] = mix(+c[0], 255, w * 0.7); o[1] = mix(+c[1], 255, w * 0.7); o[2] = mix(+c[2], 255, w * 0.7); o[3] = a * (0.35 + 0.65 * w) * (1 - ss(0.86, 1, r)); }); }

  // 3 ばねばね工場: 古いレンガの工場の中。高い窓の光、回る歯車、盾をつるして運ぶコンベヤー
  const gearArt = (R, n, C, sp) => relief(R * 2 + 8, R * 2 + 8, 1.3, (x, y) => { const dx = x - R - 4, dy = y - R - 4, r = Math.hypot(dx, dy), t = Math.atan2(dy, dx), th = Math.abs((((t + 9) * n / TAU) % 1) - 0.5) * 2, ro = R * (0.87 + 0.13 * ss(0.62, 0.4, th)); if (r > ro) return -1; const rim = r > R * 0.66, hub = r < R * 0.24; if (!rim && !hub) { const q = Math.abs((((t + 9) * sp / TAU) % 1) - 0.5) * TAU / sp * r; if (q > R * 0.085) return -1; return 4 + Math.min(3, (R * 0.085 - q) * 0.8); } if (r < R * 0.07) return -1; return 7 + Math.min(3, Math.min(ro - r, rim ? r - R * 0.66 : R * 0.24 - r) * 0.7) + (fbm(x * 0.25, y * 0.25, 2) - 0.5); }, (x, y, z, lam, u, o) => { setc(o, C[0], C[1], ss(0, 1, lam)); addc(o, [150, 98, 70], ss(0.52, 0.72, fbm(x * 0.05, y * 0.05, 3)) * 0.4); });
  SC[3] = {
    base: "#a58b7e", use: ["hall", "g1", "g2", "belt", "steam"],
    parts: {
      hall: () => layer(BW, BH, 1.1, g => {
        const wall = relief(300, 150, 1.4, (x, y) => { const r = Math.floor(y / 10), u = ((x + (r & 1) * 12.5) % 25) / 25, w = (y % 10) / 10; return 5 - 1.6 * (ss(0.09, 0, Math.min(u, 1 - u)) + ss(0.16, 0, Math.min(w, 1 - w))) + nz(x * 0.4, y * 0.4) * 0.8; }, (x, y, z, lam, u, o) => { const r = Math.floor(y / 10), b = NT[(r * 57 + Math.floor((x + (r & 1) * 12.5) / 25) % 12 * 13) & 65535]; setc(o, [112, 88, 82], [178, 138, 116], ss(0.1, 1, lam) * 0.8 + b * 0.25); });
        for (let y = 0; y < 460; y += 149) for (let x = 0; x < BW; x += 299) g.drawImage(wall.cv, x, y, 300, 150);
        const G0 = g.createLinearGradient(0, 0, 0, 470); G0.addColorStop(0, "rgba(84,74,84,.62)"); G0.addColorStop(0.45, "rgba(150,124,112,.42)"); G0.addColorStop(1, "rgba(176,152,132,.66)"); g.fillStyle = G0; g.fillRect(0, 0, BW, 470);
        // 高い窓: 外は明るい空。細い鉄のさんと、石のふち
        const win = (x, w, y0, y1) => { const r = w / 2, path = m => { g.beginPath(); g.moveTo(x - m, y1 + m); g.lineTo(x - m, y0 + r); g.arc(x + r, y0 + r, r + m, Math.PI, 0); g.lineTo(x + w + m, y1 + m); g.closePath(); }; path(12); g.fillStyle = "#a08a7c"; g.fill(); path(12); g.strokeStyle = "rgba(255,232,200,.35)"; g.lineWidth = 2; g.stroke(); path(3); g.fillStyle = "#5e5358"; g.fill(); path(0); const G = g.createLinearGradient(0, y0, 0, y1); G.addColorStop(0, "#f7ecd0"); G.addColorStop(0.55, "#efdcb8"); G.addColorStop(1, "#d8c8b4"); g.fillStyle = G; g.fill(); g.save(); path(0); g.clip(); g.fillStyle = "rgba(196,180,170,.6)"; for (let i = 0; i < 4; i++) { const h = 20 + ((i * 37 + x) % 46); g.fillRect(x + i * w / 4 - 4, y1 - h, w / 5, h); } g.fillStyle = "rgba(94,83,88,.9)"; for (let i = 1; i < 5; i++) g.fillRect(x + w * i / 5 - 1.2, y0, 2.4, y1 - y0); for (let y = y0 + r; y < y1; y += 27) g.fillRect(x, y, w, 2.4); const R = rng(x | 1); for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(${i % 2 ? "255,250,230" : "150,146,140"},${0.18 + 0.2 * R()})`; g.fillRect(x + ((R() * 5) | 0) * w / 5 + 1.2, y0 + r + ((R() * 6) | 0) * 27 + 2.4, w / 5 - 2.4, 24.6); } g.restore(); };
        [90, 318, 546, 774, 1002].forEach(x => win(x, 112, 92, 306));
        // 壁ぎわの柱
        [36, 262, 490, 718, 946, 1160].forEach(x => { const G = g.createLinearGradient(x - 14, 0, x + 16, 0); G.addColorStop(0, "#b39a88"); G.addColorStop(0.35, "#927d74"); G.addColorStop(1, "#5f5456"); g.fillStyle = G; g.fillRect(x - 13, 40, 27, 420); g.fillStyle = "rgba(70,60,66,.8)"; g.fillRect(x - 18, 330, 37, 9); g.fillStyle = "#a8917f"; g.fillRect(x - 18, 326, 37, 5); });
        // 天井の鉄骨
        g.strokeStyle = "#6a5f64"; g.lineCap = "butt"; for (const [y, w] of [[30, 10], [76, 7]]) { g.lineWidth = w; g.beginPath(); g.moveTo(0, y); g.lineTo(BW, y); g.stroke(); } g.lineWidth = 4; g.beginPath(); for (let x = -20; x < BW; x += 58) { g.moveTo(x, 76); g.lineTo(x + 29, 30); g.lineTo(x + 58, 76); } g.stroke(); g.fillStyle = "rgba(255,226,190,.28)"; g.fillRect(0, 25, BW, 2); g.fillRect(0, 72.5, BW, 1.6);
        // 奥の機械: かま・管・大きなプレス
        const cyl = (x, y, w, h, a, b, c) => { const G = g.createLinearGradient(x, 0, x + w, 0); G.addColorStop(0, a); G.addColorStop(0.3, b); G.addColorStop(1, c); g.fillStyle = G; g.fillRect(x, y, w, h); };
        cyl(20, 356, 150, 110, "#9a8478", "#b59d8c", "#5c5054"); g.fillStyle = "#a48c7e"; g.beginPath(); g.ellipse(95, 356, 75, 18, 0, 0, TAU); g.fill(); for (let i = 0; i < 9; i++) { g.fillStyle = "rgba(60,50,56,.55)"; g.beginPath(); g.arc(28 + i * 17, 384, 2.2, 0, TAU); g.fill(); g.beginPath(); g.arc(28 + i * 17, 440, 2.2, 0, TAU); g.fill(); }
        cyl(62, 200, 18, 150, "#a8917f", "#bfa692", "#5f5456"); cyl(110, 236, 14, 116, "#a8917f", "#bfa692", "#5f5456"); g.fillStyle = "#6a5d5e"; g.fillRect(56, 262, 30, 7); g.fillRect(105, 292, 24, 6);
        cyl(1000, 330, 170, 136, "#8f7b72", "#aa9384", "#544a50"); cyl(1030, 230, 28, 110, "#a8917f", "#c4ab96", "#5f5456"); cyl(1106, 230, 28, 110, "#a8917f", "#c4ab96", "#5f5456"); g.fillStyle = "#75676a"; g.fillRect(1014, 218, 138, 22); g.fillStyle = "rgba(255,226,190,.3)"; g.fillRect(1014, 218, 138, 3); g.fillRect(1000, 330, 170, 3);
        // 光のすじ（左上の窓から右下へ）
        g.save(); g.globalCompositeOperation = "screen"; for (const x of [90, 318, 546, 774, 1002]) { const G = g.createLinearGradient(x, 100, x + 190, 560); G.addColorStop(0, "rgba(255,230,180,.34)"); G.addColorStop(1, "rgba(255,220,170,0)"); g.fillStyle = G; g.beginPath(); g.moveTo(x, 110); g.lineTo(x + 112, 110); g.lineTo(x + 420, 590); g.lineTo(x + 200, 590); g.closePath(); g.fill(); } g.restore();
        // 床: 下は深い作業場。うす暗く、もやが立つ
        const F = g.createLinearGradient(0, 446, 0, BH); F.addColorStop(0, "#8d7a72"); F.addColorStop(0.12, "#776871"); F.addColorStop(1, "#453e4a"); g.fillStyle = F; g.fillRect(0, 456, BW, BH - 456); g.fillStyle = "rgba(255,226,190,.35)"; g.fillRect(0, 456, BW, 2);
        g.strokeStyle = "rgba(48,42,52,.4)"; g.lineWidth = 2; for (let i = -14; i < 15; i++) { g.beginPath(); g.moveTo(600 + i * 60, 458); g.lineTo(600 + i * 150, BH); g.stroke(); } for (const y of [472, 494, 526, 570]) { g.beginPath(); g.moveTo(0, y); g.lineTo(BW, y); g.stroke(); }
        glow(g, 200, 60, 420, "255,226,176", 0.34); }),
      g1: () => haze(gearArt(74, 20, [[92, 78, 80], [204, 172, 142]], 6), "170,146,130", 0.32), g2: () => haze(gearArt(46, 13, [[86, 76, 82], [196, 168, 142]], 5), "160,138,126", 0.26),
      belt: () => layer(TW / 5, 96, 1.3, g => {            // つるした盾（横につながる。5 枚で 1 周）
        g.fillStyle = "#6a5d62"; g.fillRect(0, 4, 280, 7); g.fillStyle = "rgba(255,226,190,.4)"; g.fillRect(0, 4, 280, 1.6); for (let i = 0; i < 2; i++) { const x = 70 + i * 140; g.strokeStyle = "#5d5258"; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, 8); g.lineTo(x, 34); g.stroke(); g.fillStyle = "#54494f"; g.fillRect(x - 8, 1, 16, 12);
          const C = i ? { lit: [226, 190, 142], mid: [170, 128, 98], dk: [94, 72, 76], moss: [110, 80, 70], m: 0.2 } : { lit: [222, 214, 202], mid: [156, 148, 146], dk: [84, 78, 90], moss: [140, 100, 76], m: 0.3 }; const S = stones(56, 56, 1.4, 3 + i * 8, [shield(28, 28, 26, 0)], C); haze(S, "168,146,134", 0.3); put(g, S, x - 28, 30); } }),
      steam: () => mist(130, [222, 204, 188], 8, 0.34),
    },
    draw(v, now) { v.full("hall"); const t = now / 7000; v.spin("g1", 420, 384, t, 0.12); v.spin("g2", 536, 420, -t * 20 / 13 + 0.1, 0.12); v.spin("g2", 700, 402, t * 1.3, 0.12, 1.15); for (let i = 0; i < 6; i++) v.at("belt", ((now * 0.012) % 280) - 280 + i * 280, 112, 0.2); v.strip("steam", 392, now * 0.006, 0.4); },
  };

  // 4 終点: 世界のはて。星雲と、下に広がる大きな星のふち。割れた大きな盾がただよう
  const DARK = { lit: [178, 176, 206], mid: [98, 94, 130], dk: [38, 36, 62], moss: [80, 96, 130], m: 0.3, n: 0.8 };
  SC[4] = {
    base: "#23264d", use: ["sky", "shield", "chip", "rock1", "rock2"],
    parts: {
      sky: () => { const N = field(BW, BH, 0.36, (x, y, o) => { const a = fbm(x * 0.0032, y * 0.004 + 2, 3), b = fbm(x * 0.005 + a * 3, y * 0.006 + a * 2.4 + 7, 5), c = fbm(x * 0.004 - a * 2 + 30, y * 0.0055 + 11, 4); setc(o, [16, 18, 40], [30, 34, 70], y / BH); const band = Math.exp(-((((y - 200) + (x - 600) * 0.18) / 190) ** 2)); addc(o, [74, 58, 118], ss(0.4, 0.72, b) * 0.85 * band); addc(o, [58, 112, 140], ss(0.5, 0.78, c) * 0.7 * band); addc(o, [196, 128, 130], ss(0.58, 0.8, b) * ss(0.46, 0.64, c) * 0.5 * band); mulc(o, 0.82 + 0.3 * a); });
        return layer(BW, BH, 1.2, g => { put(g, N, 0, 0); const R = rng(12); for (let i = 0; i < 330; i++) { const x = R() * BW, y = R() * 470, s = R(); g.fillStyle = `rgba(${s > 0.9 ? "255,226,196" : s > 0.8 ? "190,220,255" : "255,255,255"},${0.25 + 0.6 * R()})`; g.beginPath(); g.arc(x, y, s > 0.97 ? 1.7 : 0.45 + s * 0.6, 0, TAU); g.fill(); } for (let i = 0; i < 6; i++) glow(g, 80 + R() * 1040, 40 + R() * 240, 13, "210,226,255", 0.55);
          // 星のふち: うすい大気の光と、雲の帯
          const cx = 600, r = 1500, cy = 452 + r; put(g, field(BW, 260, 0.4, (x, y, o) => { const d = Math.hypot(x - cx, y + 340 - cy) - r; o[0] = 132; o[1] = 190; o[2] = 220; o[3] = 0.6 * Math.exp(-Math.abs(d) / 16) + 0.22 * Math.exp(-Math.abs(d) / 60); }), 0, 340); g.save(); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.clip();
          const E = field(BW, 160, 0.5, (x, y, o) => { const d = (r - Math.hypot(x - cx, y + 440 - cy)), p = 1 - Math.exp(-Math.max(0, d) / 60), n = fbm(x * 0.006 + 4, y * 0.03 + d * 0.01, 5); setc(o, [150, 196, 214], [40, 56, 96], p); addc(o, [178, 204, 216], ss(0.48, 0.72, n) * 0.55 * (1 - p * 0.6)); addc(o, [24, 28, 58], ss(20, 150, d) * 0.62); mulc(o, 1.05 - 0.42 * ss(300, 1200, x)); }); put(g, E, 0, 440); g.restore(); g.strokeStyle = "rgba(214,238,246,.75)"; g.lineWidth = 1.6; g.beginPath(); g.arc(cx, cy, r, -Math.PI * 0.7, -Math.PI * 0.3); g.stroke(); }); },
      shield: () => { const S = stones(220, 220, 1.25, 17, [shield(110, 110, 104, 0.24)], DARK), g = S.cv.getContext("2d"), k = S.cv.width / 220; g.save(); g.scale(k, k); g.globalCompositeOperation = "destination-out"; g.lineWidth = 5; g.lineJoin = "round"; const cut = L => { g.beginPath(); L.forEach(([x, y]) => g.lineTo(x, y)); g.stroke(); }; cut([[0, 74], [44, 88], [66, 74], [104, 98], [126, 86], [158, 112], [184, 104], [220, 128]]); cut([[104, 98], [92, 134], [108, 162], [98, 220]]); g.beginPath(); [[150, 0], [142, 26], [160, 44], [152, 66], [178, 78], [220, 70], [220, 0]].forEach(([x, y]) => g.lineTo(x, y)); g.fill(); g.restore(); return haze(S, "64,66,112", 0.38, 0.5); },
      chip: () => haze(stones(90, 80, 1.25, 17, [(x, y) => x > 8 && x < 80 && y > 8 + (x - 8) * 0.2 && y < 70 - (x - 8) * 0.35 && x * 0.5 + y > 22 ? 12 + 6 * Math.sin(x * 0.06) : -1], DARK), "64,66,112", 0.36),
      rock1: () => haze(isle(46, 60, 1.3, 81, { lit: [150, 150, 186], mid: [88, 88, 124], dk: [34, 34, 60], top: [[70, 72, 104], [128, 130, 168]] }, 12), "62,64,110", 0.34, 0.46), rock2: () => haze(isle(24, 26, 1.4, 83, { lit: [150, 150, 186], mid: [88, 88, 124], dk: [34, 34, 60], top: [[70, 72, 104], [128, 130, 168]] }, 7), "62,64,110", 0.4, 0.5),
    },
    draw(v, now) { v.full("sky"); const s = (a, b) => Math.sin(now / a + b); v.spin("shield", 938, 196 + 4 * s(4300, 0), 0.05 * s(9000, 0), 0.28); v.spin("chip", 1062, 92 + 5 * s(3900, 2), 0.3 + 0.12 * s(8000, 1), 0.32); v.at("rock1", 214, 236 + 5 * s(4700, 1), 0.42); v.at("rock2", 336, 150 + 4 * s(3800, 3), 0.3); v.at("rock2", 700, 104 + 3 * s(5200, 4), 0.2); v.at("rock2", 116, 356 + 5 * s(4100, 5), 0.6); },
  };

  // 画面に合わせて貼る。奥の物ほど、カメラが動いても動きが小さい
  function bg(c, w, h, st, now, cam) {
    if (!SC[st]) st = 0; want(st, lo); const k = Math.max(w / 1120, h / 520), X = w / 2 - BW / 2 * k, Y = (h - BH * k) / 2, px = cam ? clamp((cam.x - 480) * 0.06, -38, 38) : 0, py = cam ? clamp((cam.y - 250) * 0.05, -26, 26) : 0;
    const T = performance.now(), part = n => { const L = G(st, n); if (!L) return null; const a = now ? (T - L.t) / 380 : 1; c.globalAlpha = a < 1 ? Math.max(0, a) : 1; return L; };   // できたての絵は、ふわっと出す
    const v = {
      full(n) { const L = part(n); if (!L || c.globalAlpha < 1) { const a = c.globalAlpha; c.globalAlpha = 1; c.fillStyle = SC[st].base; c.fillRect(0, 0, w, h); c.globalAlpha = a; } if (L) c.drawImage(L.cv, X, Y, BW * k, BH * k); },
      at(n, x, y, d) { const L = part(n); if (L) c.drawImage(L.cv, X + (x + L.x - px * d) * k, Y + (y + L.y - py * d) * k, L.w * k, L.h * k); },
      strip(n, y, off, d) { const L = part(n); if (!L) return; let x = -(((-off + px * d) % L.w) + L.w) % L.w; const e = (w - X) / k; for (; x < e; x += L.w) if ((x + L.w) * k + X > 0) c.drawImage(L.cv, X + x * k, Y + (y - py * d) * k, L.w * k + 0.5, L.h * k); },
      spin(n, x, y, a, d, s = 1, al = 1) { const L = part(n); if (!L) return; c.save(); c.globalAlpha *= al; c.translate(X + (x - px * d) * k, Y + (y - py * d) * k); c.rotate(a); c.drawImage(L.cv, -L.w / 2 * s * k, -L.h / 2 * s * k, L.w * s * k, L.h * s * k); c.restore(); },
      fall(n, x, y, h2, off, d) { const L = part(n); if (!L) return; const H = L.cv.height, s = L.cv.width / L.w; let o = H - (off * s % H), dy = 0; while (dy < h2) { const sh = Math.min((h2 - dy) * s, H - o); if (sh < 0.01) break; c.drawImage(L.cv, 0, o, L.cv.width, sh, X + (x - px * d) * k, Y + (y + dy - py * d) * k, L.w * k, sh / s * k + 0.4); dy += sh / s; o = 0; } },
    };
    SC[st].draw(v, now); c.globalAlpha = 1;
  }

  // ---------- 足場 ----------
  // m: メイン / u: 上の台 / f: 動く浮島 / p: ばねの台。上のふちは、当たり判定の高さ（y）ちょうど
  const FULL = [{ m: [725], u: [190, 200] }, { m: [724], f: [180] }, { m: [725], u: [250] }, { m: [725], u: [400], p: [80] }, { m: [725] }], PADX = 4;
  // 絵のまわりに墨の線をつける（上のふちより上には出さない）
  function inked(L, th, top, col = INK) {
    const s = L.cv.width / L.w, M = mk(L.cv.width, L.cv.height), m = M.getContext("2d"); m.drawImage(L.cv, 0, 0); m.globalCompositeOperation = "source-in"; m.fillStyle = col; m.fillRect(0, 0, M.width, M.height);
    const O = mk(L.cv.width, L.cv.height), g = O.getContext("2d"); for (let i = 0; i < 12; i++) g.drawImage(M, Math.cos(i * TAU / 12) * th * s, Math.sin(i * TAU / 12) * th * s); g.drawImage(L.cv, 0, 0); if (top !== undefined) { g.clearRect(0, 0, O.width, top * s); } return { cv: O, w: L.w, h: L.h, x: L.x, y: L.y };
  }
  // 下にぶら下がる岩・土。dep: 深さ
  function under(w, D, res, seed, C, taper = 0.7) {
    const dep = x => { const t = clamp(x / w, 0, 1); return D * Math.pow(Math.sin(Math.PI * clamp(t, 0.004, 0.996)), taper) * (0.62 + 0.62 * fbm(x * 0.02, seed, 3)) + 3; };
    return relief(w, D * 1.25 + 6, res, (x, y) => { const a = x + (nz(x * 0.07, y * 0.06 + seed) - 0.5) * 14, d = dep(a), q = 1 - y / d; if (q <= 0) return -1; return Math.max(0.02, 26 * Math.sqrt(q) + (rdg(x * 0.045, y * 0.022 + seed, 3) - 0.6) * 24 * Math.min(1, q * 2.4) + (fbm(x * 0.2, y * 0.2, 2) - 0.5) * 3); }, (x, y, z, lam, up, o) => { const t = ss(-0.15, 0.95, lam), s = nz(x * 0.01, y * 0.16 + seed); if (t < 0.5) setc(o, C.dk, C.mid, t * 2); else setc(o, C.mid, C.lit, t * 2 - 1); mulc(o, (0.88 + 0.2 * s) * (1 - 0.3 * ss(0, D, y)) * (0.62 + 0.38 * ss(0, 9, y))); if (C.moss) addc(o, C.moss, 0.55 * ss(0.55, 0.7, fbm(x * 0.04, y * 0.06 + seed, 3)) * ss(D * 0.7, 0, y)); if (C.f) C.f(x, y, o); });
  }
  // 上の板。th: 厚み / face(x, y): 正面の凹凸 / col(x, y, 光, o)
  function slab(w, th, res, face, col, chip = 3) {
    const W = w + PADX * 2, H = th + 5;
    const L = relief(W, H, res, (px, y) => { const x = px - PADX, e = Math.min(x, w - x); if (e <= 0) return -1; const c = y < 4 ? 0 : chip * Math.max(0, nz(y * 0.24, x < w / 2 ? 3 : 9) * 1.5 - 0.5), b = th - y - chip * Math.max(0, nz(x * 0.11, 5) * 1.6 - 1); if (e < c || b <= 0) return -1; return Math.max(0.5, Math.min(9, (e - c) * 4, b * 5) + face(x, y)); }, (px, y, z, lam, up, o) => col(px - PADX, y, lam, o));
    L.x = -PADX; const g = L.cv.getContext("2d"), s = L.cv.width / W, O = inked(L, 1.5, 0), q = O.cv.getContext("2d"); void g; q.fillStyle = INK; q.fillRect(PADX * s, 0, w * s, 1.3 * s); return O;
  }
  const topLine = (o, y, a, b) => { if (y < 4.6) { setc(o, a, b, y < 3.4 ? 1 : 0.35); return true; } return false; };
  const PAINT = [
    // 0: 白い石の床。盾の丸い飾りが並び、金がはげかけている
    (kind, w) => {
      const th = kind === "m" ? 22 : 14, step = w / Math.round(w / (kind === "m" ? 60 : 48)), cy = kind === "m" ? 13 : 9.4, R = kind === "m" ? 5.4 : 3.3;
      const face = (x, y) => { const u = (x % step) / step, j = Math.min(u, 1 - u) * step, r = Math.hypot(x % step - step / 2, y - cy); let z = -2.4 * ss(1.3, 0.2, j); if (y > 5) { if (r < R) z += 2.6 * Math.sqrt(1 - (r / R) ** 2) + (r > R * 0.7 ? 0.8 : 0) + (r < R * 0.3 ? 1 : 0); else if (j > 5 && Math.abs(y - cy) < 1 && r > R + 3) z -= 1.4; } return z + (fbm(x * 0.16, y * 0.22, 2) - 0.5) * 1.1 - 1.2 * ss(0.01, 0, Math.abs(fbm(x * 0.022, y * 0.04 + 4, 2) - 0.5)); };
      const top = slab(w, th, 2, face, (x, y, lam, o) => { const ms = ss(0.54, 0.66, fbm(x * 0.022, 6, 3)) * ss(8 * nz(x * 0.3, 2) + 3, 0, y - 2); if (topLine(o, y, [196, 184, 160], [250, 244, 226])) { mulc(o, 0.93 + 0.1 * nz(x * 0.2, y)); addc(o, [128, 164, 82], ms); return; } const t = ss(0.05, 0.95, lam); setc(o, [118, 110, 118], [230, 218, 194], t); mulc(o, 0.88 + 0.2 * fbm(x * 0.05, y * 0.1, 3)); const r = Math.hypot(x % step - step / 2, y - cy); if (r < R && r > R * 0.66 || Math.abs(y - cy) < 1 && r > R + 3 && Math.min(x % step, step - x % step) > 5) addc(o, [214, 168, 84], 0.9 * ss(0.3, 0.44, fbm(x * 0.07, y * 0.07, 2))); addc(o, [104, 138, 74], ms * 0.9); });
      return { top, und: undArt(w, kind === "m" ? 84 : 30, 31, { lit: [206, 198, 188], mid: [142, 138, 146], dk: [74, 76, 98], moss: [96, 124, 78] }, kind === "m" ? 24 : 12) };
    },
    // 1: 草と土。ふちから草がたれ、土の中に石と根
    (kind, w) => {
      const th = kind === "m" ? 22 : 15, gd = x => (kind === "m" ? 5.5 : 4.5) + 6 * nz(x * 0.33, 1) * nz(x * 0.09, 7) * 1.7 + 1.5 * nz(x * 0.9, 2);
      const peb = (x, y) => { const X = Math.floor(x / 15), q = NT[(X * 91) & 65535], cx = X * 15 + 3 + q * 9, cy = 11 + NT[(X * 57 + 9) & 65535] * 8, r = 1.6 + NT[(X * 31 + 5) & 65535] * 2.4, d = Math.hypot(x - cx, (y - cy) * 1.2); return d < r ? Math.sqrt(1 - (d / r) ** 2) * r : 0; };
      const top = slab(w, th, 2, (x, y) => y < gd(x) ? 1.5 + 1.6 * nz(x * 0.8, y * 0.25) : peb(x, y) * 1.3 + (fbm(x * 0.2, y * 0.25, 3) - 0.5) * 3 - 1, (x, y, lam, o) => {
        const g = gd(x), t = ss(0.05, 0.95, lam); if (y < g) { setc(o, [62, 118, 58], [142, 190, 78], clamp(t * 0.6 + 0.5 * nz(x * 0.7, y * 0.2) - 0.05, 0, 1)); if (y < 4) addc(o, [206, 230, 128], 0.75 - y * 0.12); else if (y > g - 1.6) mulc(o, 0.8); return; }
        if (peb(x, y) > 0) setc(o, [118, 104, 98], [208, 192, 170], t); else { setc(o, [92, 62, 48], [170, 122, 82], t); mulc(o, 0.88 + 0.24 * nz(x * 0.03, y * 0.35)); } if (y < g + 3) mulc(o, 0.74); }, 2);
      const u = undArt(w, kind === "m" ? 78 : 46, 37, { lit: [186, 146, 108], mid: [126, 94, 78], dk: [66, 52, 62] }, kind === "m" ? 20 : 9, kind === "m" ? 0.7 : 0.55), g = u.cv.getContext("2d"), s = u.cv.width / u.w, R = rng(w | 1); g.save(); g.scale(s, s); g.lineCap = "round";
      for (let i = 0; i < w / 26; i++) { const x = w * (0.1 + 0.8 * R()) + PADX, l = 10 + R() * 16; for (const [c, q] of [[INK, 2.6], ["#8c6748", 1.3]]) { g.strokeStyle = c; g.lineWidth = q; g.beginPath(); g.moveTo(x, 4); g.quadraticCurveTo(x + 6 * Math.sin(i * 3), l * 0.6, x + 5 * Math.sin(i * 7), l); g.stroke(); } } g.restore();
      const tg = top.cv.getContext("2d"), k = top.cv.width / top.w; tg.save(); tg.scale(k, k); for (let i = 0; i < w / 34; i++) { const x = PADX + 6 + R() * (w - 12), y = 4 + R() * 3; tg.fillStyle = ["#fff6e4", "#ffd3dc", "#ffe48a"][i % 3]; for (let j = 0; j < 5; j++) { tg.beginPath(); tg.arc(x + Math.cos(j * 1.257) * 1.3, y + Math.sin(j * 1.257) * 1.3, 1, 0, TAU); tg.fill(); } tg.fillStyle = "#e8a33a"; tg.beginPath(); tg.arc(x, y, 0.8, 0, TAU); tg.fill(); } tg.restore();
      return { top, und: u };
    },
    // 2: 砂岩の床。みぞに、うすい光がのこる紋様
    (kind, w) => {
      const th = kind === "m" ? 22 : 14, step = w / Math.round(w / 72), cy = kind === "m" ? 12.6 : 9.2, h = kind === "m" ? 4.6 : 2.8;
      const gl = (x, y) => { const u = x % step - step / 2, i = Math.floor(x / step) % 3, v = y - cy, a = Math.abs(u); if (Math.abs(v) > h) return 0; const p = i === 0 ? Math.abs(Math.hypot(u, v) - h * 0.8) : i === 1 ? Math.min(Math.abs(a - 4 - v * 0.8), Math.abs(a - 9 - v * 0.8)) : Math.min(Math.abs(Math.abs(v) + a * 0.6 - h * 0.95), Math.hypot(u, v)); let q = ss(1.05, 0.4, p); if (a > 13 && a < step / 2 - 7) q = Math.max(q, ss(0.9, 0.35, Math.abs(v))); return q; };
      const top = slab(w, th, 2, (x, y) => { const u = x % step, j = Math.min(u, step - u); return -2.6 * ss(1.4, 0.2, j) - (y > 5 ? 1.8 * gl(x, y) : 0) + (fbm(x * 0.22, y * 0.3, 3) - 0.5) * 2 - 1.6 * ss(0.016, 0, Math.abs(fbm(x * 0.028, y * 0.05 + 8, 3) - 0.5)); }, (x, y, lam, o) => { if (topLine(o, y, [190, 150, 118], [250, 226, 190])) { mulc(o, 0.92 + 0.12 * nz(x * 0.25, y)); return; } const t = ss(0.05, 0.95, lam); setc(o, [112, 86, 92], [222, 184, 146], t); mulc(o, 0.86 + 0.24 * fbm(x * 0.02, y * 0.2, 3)); const q = gl(x, y); if (q > 0) addc(o, [120, 232, 214], q * (0.45 + 0.55 * ss(0.35, 0.6, fbm(x * 0.05, 3, 2)))); }, 4);
      // 下: 積んだ石が、下へ行くほど減っていく（くずれかけ）
      const D = kind === "m" ? 62 : 22, bh = kind === "m" ? 15 : 10, bw = kind === "m" ? 38 : 26, has = (r, i, n) => { const t = (i + 0.5 + (r & 1) * 0.5) * bw / w, e = 0.5 - Math.abs(t - 0.5); return e > 0.035 + r * 0.075 + NT[(r * 71 + i * 13 + 5) & 65535] * 0.1; };
      const L = relief(w + PADX * 2, D + 6, 1.6, (px, y) => { const x = px - PADX, r = Math.floor(y / bh); if (r > 3 || r * bh >= D - 2) return -1; const X = x - (r & 1) * bw / 2, i = Math.floor(X / bw); if (!has(r, i)) return -1; const u = X - i * bw, v = y - r * bh, d = Math.min(u, bw - u, v + 1, bh - v) + (nz(x * 0.2, y * 0.2) - 0.5) * 1.8; return d <= 0.2 ? 1 : Math.min(8, d * 3) + 6 - r * 1.2 + (fbm(x * 0.15, y * 0.15, 3) - 0.5) * 4; }, (x, y, z, lam, up, o) => { const r = Math.floor(y / bh); setc(o, [74, 60, 82], [186, 146, 122], ss(0, 0.95, lam)); mulc(o, (0.9 + 0.22 * NT[(r * 91 + Math.floor((x - PADX - (r & 1) * bw / 2) / bw) * 37 + 9) & 65535]) * (1 - 0.13 * r) * (0.6 + 0.4 * ss(0, 8, y))); addc(o, [104, 112, 84], 0.5 * ss(0.56, 0.7, fbm(x * 0.05, y * 0.05, 3))); }); L.x = -PADX;
      return { top, und: inked(L, 1.4) };
    },
    // 3: 鉄の足場。両はしに黄と黒のしま、下は鉄骨の組み
    (kind, w) => {
      const pad = kind === "p", th = kind === "m" ? 22 : pad ? 24 : 14, y0 = pad ? 0 : 0, web = kind === "m" ? 5.5 : 4.4, zone = kind === "m" ? 62 : pad ? 80 : 34, hz = (x, y) => (x < zone || x > w - zone || pad) && y > web + 0.6 && y < th - 3.4, st2 = w / Math.round(w / (kind === "m" ? 48 : 40));
      const face = (x, y) => { let z = y > web && y < th - 3 ? -2.2 : 0; const u = x % st2, j = Math.min(u, st2 - u); if (z < 0 && j < 1.6 && !pad) z = -0.4; if (y > web && y < th - 3 && !pad) { const d = Math.hypot(j - 6, ((y - web) % 7) - 3.5); if (d < 1.5) z += Math.sqrt(1 - (d / 1.5) ** 2) * 1.8; } if (y < 3.4) z += 0.5 * (nz(x * 0.7, 2) - 0.5); return z + (fbm(x * 0.3, y * 0.3, 2) - 0.5) * 0.8; };
      const top = slab(w, th, 2, face, (x, y, lam, o) => { const rust = ss(0.52, 0.68, fbm(x * 0.035, y * 0.09 + 5, 4)); if (y < 4.6) { setc(o, [112, 118, 130], [226, 230, 232], y < 3 ? 1 : 0.4); mulc(o, 0.88 + 0.16 * nz(x * 0.5, y * 0.2)); addc(o, [176, 116, 78], rust * 0.35); return; } const t = ss(0.05, 0.95, lam); setc(o, [54, 58, 72], [150, 158, 172], t); if (hz(x, y)) { const s = ((x + y * 1.0) / 13) % 1; const w2 = fbm(x * 0.12, y * 0.2, 3); if (w2 < 0.64) { setc(o, s < 0.5 ? [186, 132, 30] : [44, 42, 48], s < 0.5 ? [250, 200, 62] : [84, 82, 90], t); } } addc(o, [150, 88, 58], rust * (hz(x, y) ? 0.25 : 0.6)); }, 1.2);
      if (pad) { const u = layer(w, 30, 2, g => { const G = g.createLinearGradient(14, 0, w - 14, 0); G.addColorStop(0, "#8b909c"); G.addColorStop(0.4, "#5d6270"); G.addColorStop(1, "#363a46"); g.fillStyle = INK; g.beginPath(); g.moveTo(8, 0); g.lineTo(w - 8, 0); g.lineTo(w - 22, 24); g.lineTo(22, 24); g.fill(); g.fillStyle = G; g.beginPath(); g.moveTo(11, 0); g.lineTo(w - 11, 0); g.lineTo(w - 23, 22); g.lineTo(23, 22); g.fill(); g.fillStyle = "rgba(20,22,30,.6)"; for (let i = 0; i < 3; i++) g.fillRect(28 + i * 9, 6, 4, 11); }); return { top, und: u }; }
      const D = kind === "m" ? 44 : 0, und = D ? layer(w, D + 6, 2, g => { const tr = (c, q) => { g.strokeStyle = c; g.lineWidth = q; g.lineJoin = "round"; g.beginPath(); g.moveTo(34, 0); g.lineTo(96, D - 4); g.lineTo(w - 96, D - 4); g.lineTo(w - 34, 0); const n = 12, a = 96, b = w - 96; for (let i = 0; i <= n; i++) g.lineTo(a + (b - a) * (n - i) / n, i % 2 ? 0 : D - 4); g.stroke(); }; tr(INK, 8.4); const G = g.createLinearGradient(0, 0, 0, D); G.addColorStop(0, "#4b505e"); G.addColorStop(1, "#7f8694"); tr(G, 5.2); g.fillStyle = "rgba(255,236,206,.5)"; g.fillRect(98, D - 6.2, w - 196, 1.3); for (let i = 0; i <= 6; i++) { const x = 96 + (w - 192) * i / 6; g.fillStyle = INK; g.beginPath(); g.arc(x, D - 4, 6.4, 0, TAU); g.fill(); g.fillStyle = "#8d939f"; g.beginPath(); g.arc(x, D - 4, 4.8, 0, TAU); g.fill(); g.fillStyle = "#3e424e"; g.beginPath(); g.arc(x, D - 4, 1.7, 0, TAU); g.fill(); } }) : null;
      return { top, und };
    },
    // 4: 黒くみがいた石。上のふちとみぞに光
    (kind, w) => {
      const th = 22, step = w / 13; const ln = (x, y) => { const u = Math.min(x % step, step - x % step), a = Math.abs(y - 12.5); return Math.max(ss(1, 0.35, a) * (u > 10 ? 1 : 0), ss(1, 0.35, Math.abs(Math.abs(y - 12.5) + u - 10)) * (u < 10.5 ? 1 : 0)); };
      const top = slab(w, th, 2, (x, y) => { const u = Math.min(x % step, step - x % step); return -2 * ss(1.2, 0.2, u) - (y > 5 ? 1.7 * ln(x, y) : 0) + (y > 5 ? 1.2 * nz(Math.floor(x / step) * 3.7, 1) : 0); }, (x, y, lam, o) => { if (y < 4.4) { setc(o, [98, 104, 140], [214, 226, 246], y < 2.8 ? 1 : 0.35); return; } setc(o, [30, 32, 56], [112, 116, 158], ss(0, 1, lam)); mulc(o, 0.88 + 0.2 * nz(x * 0.012 + y * 0.03, y * 0.05)); addc(o, [128, 226, 240], ln(x, y) * 0.5); }, 0);
      const glowL = layer(w + PADX * 2, th + 20, 1.5, g => { g.translate(PADX, 8); g.strokeStyle = "#8fefff"; g.lineWidth = 1.5; g.shadowColor = "#42d8f2"; g.shadowBlur = 9 * QS; g.beginPath(); for (let i = 0; i < 13; i++) { const x = i * step; g.moveTo(x + 10, 12.5); g.lineTo(x + step - 10, 12.5); if (i) { g.moveTo(x - 10, 12.5); g.lineTo(x, 2.5 + 0); g.lineTo(x + 10, 12.5); g.lineTo(x, 22); g.closePath(); } } g.stroke(); }); glowL.x = -PADX; glowL.y = -8;
      const D = 88, L = layer(w + 8, D + 8, 1.6, g => {           // 下: 大きな面で切り出した、舟の底のような石
        g.translate(4, 0); const c = w / 2, T = [0, 0.11, 0.25, 0.39, 0.5, 0.61, 0.75, 0.89, 1].map(t => [t * w, 0]), M = [0.07, 0.19, 0.33, 0.5, 0.67, 0.81, 0.93].map((t, i) => [t * w, [9, 25, 40, 46, 40, 25, 9][i]]), B = [[w * 0.2, 36], [w * 0.36, 66], [c, D], [w * 0.64, 66], [w * 0.8, 36]], tri = (a, b, d, q) => { const N = NT[(a[0] * 7 + d[0] * 13 + d[1]) & 65535] * 0.16, l = clamp(q + N, 0, 1); g.fillStyle = g.strokeStyle = `rgb(${mix(22, 122, l) | 0},${mix(22, 124, l) | 0},${mix(46, 172, l) | 0})`; g.lineWidth = 0.8; g.beginPath(); for (const p of [a, b, d]) g.lineTo(p[0], p[1]); g.closePath(); g.fill(); g.stroke(); };
        for (let i = 0; i < 7; i++) { const l = 0.62 - i * 0.075; tri(T[i], T[i + 1], M[i], l * 0.7); if (i < 6) tri(T[i + 1], M[i], M[i + 1], l + 0.1); } tri(T[7], T[8], M[6], 0.05);
        const Q = [[M[0], B[0], M[1]], [M[1], B[0], B[1]], [M[1], B[1], M[2]], [M[2], B[1], B[2]], [M[2], B[2], M[3]], [M[3], B[2], M[4]], [M[4], B[2], B[3]], [M[4], B[3], M[5]], [M[5], B[3], B[4]], [M[5], B[4], M[6]]]; Q.forEach((q, i) => tri(q[0], q[1], q[2], [0.42, 0.3, 0.46, 0.24, 0.38, 0.16, 0.1, 0.2, 0.06, 0.12][i]));
        g.strokeStyle = "rgba(190,206,255,.32)"; g.lineWidth = 0.9; g.beginPath(); for (const L2 of [[T[0], M[0], T[1], M[1], T[2], M[2], T[3], M[3]], [M[0], M[1], M[2], M[3]], [M[1], B[1], M[2], B[2], M[3]]]) L2.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke();
        const G = g.createLinearGradient(0, 0, 0, 16); G.addColorStop(0, "rgba(8,8,24,.7)"); G.addColorStop(1, "rgba(8,8,24,0)"); g.globalCompositeOperation = "source-atop"; g.fillStyle = G; g.fillRect(0, 0, w, 16); glow(g, c, 62, 60, "80,190,230", 0.5); }); L.x = -4;
      return { top, und: inked(L, 1.4, undefined, "#0b0d1a"), glow: glowL };
    },
  ];
  // 下の岩に墨の線をつけ、左右を少し内がわにする（ins）
  function undArt(w, D, seed, C, ins, taper) { const L = under(w - ins * 2, D, 1.6, seed, C, taper), O = layer(w + PADX * 2, L.h + 3, 1.6, g => g.drawImage(L.cv, PADX + ins, 0, L.w, L.h)); const R = inked(O, 1.4); R.x = -PADX; return R; }
  function getArt(st, kind, W) { const a = PAINT[st](kind, W); a.W = W; return a; }
  // 横はばが縮んだとき（サドンデス）: 両はしはそのまま、まん中を切りつめる
  function slice(c, L, W, x, y, w) {
    const s = L.cv.width / L.w; if (w >= W - 0.6) { c.drawImage(L.cv, x + L.x, y + L.y, L.w, L.h); return; }
    const cap = Math.min(30, w / 2), p = -L.x, H = L.cv.height, m = w - cap * 2, sx = p + (W - m) / 2;
    c.drawImage(L.cv, 0, 0, (p + cap) * s, H, x - p, y + L.y, p + cap, L.h); c.drawImage(L.cv, (p + W - cap) * s, 0, (p + cap) * s, H, x + w - cap, y + L.y, p + cap, L.h); if (m > 0) c.drawImage(L.cv, sx * s, 0, m * s, H, x + cap - 0.3, y + L.y, m + 0.6, L.h);
  }
  function plat(c, st, pl, now) {
    const kind = pl.mv ? "f" : pl.pad ? "p" : pl.main ? "m" : "u", x = pl.x, y = pl.y, w = pl.w, F = FULL[st][kind], a = F && G(st, "@" + kind + (F.find(v => v >= w - 0.5) || F[F.length - 1])), th = pl.main ? 22 : kind === "p" ? 24 : kind === "f" ? 15 : 14;
    if (!a) { want(st, lo); return false; }                         // まだできていない: 呼んだほうが、ふつうの板を描く
    if (kind === "f" && G(st, "cum2")) { const k = G(st, "cum2"), b = Math.sin(now / 300 + (pl.id || 0)) * 2; c.globalAlpha = 0.9; c.drawImage(k.cv, x + w / 2 - 74, y + 16 + b, 96, 58); c.drawImage(k.cv, x + w / 2 - 8, y + 20 - b, 84, 50); c.globalAlpha = 1; }
    if (st === 3 && kind === "u") legs(c, x, y + 12, w, 400 - y - 12);
    if (a.und) { const u = a.und, q = w / a.W; c.drawImage(u.cv, x + u.x * q, y + th - 3, u.w * q, u.h); }
    if (st === 4 && pl.main) core(c, x + w / 2, y + 66, now);
    slice(c, a.top, a.W, x, y, w);
    if (a.glow && w > 60) { c.globalAlpha = 0.5 + 0.35 * Math.sin(now / 420); slice(c, a.glow, a.W, x, y, w); c.globalAlpha = 1; }
    return true;
  }
  const full1 = f => { const q = QS; QS = 1; const L = f(); QS = q; return L; };
  // 工場の上の台を支える鉄の柱（見た目だけ。当たりはないので、奥の色にして目立たせない）
  let legCv = null;
  function legs(c, x, y, w, h) {
    if (!legCv) legCv = full1(() => layer(26, 136, 2, g => { for (const [col, q] of [["#4a4650", 5.4], ["#837b80", 3]]) { g.strokeStyle = col; g.lineWidth = q; g.beginPath(); g.moveTo(5, 0); g.lineTo(5, 136); g.moveTo(21, 0); g.lineTo(21, 136); for (let i = 0; i < 6; i++) { g.moveTo(5, i * 22 + 4); g.lineTo(21, i * 22 + 24); g.moveTo(21, i * 22 + 4); g.lineTo(5, i * 22 + 24); } g.stroke(); } g.fillStyle = "rgba(255,230,196,.35)"; g.fillRect(3.4, 0, 1, 136); g.fillRect(19.4, 0, 1, 136); }));
    c.drawImage(legCv.cv, x + 22, y, 26, h); c.drawImage(legCv.cv, x + w - 48, y, 26, h);
  }
  let coreCv = null;
  function core(c, x, y, now) { if (!coreCv) coreCv = full1(() => layer(80, 80, 1.6, g => { glow(g, 40, 40, 38, "96,226,246", 0.8); g.fillStyle = "#0b0d1a"; g.beginPath(); for (const [a, b] of [[40, 18], [54, 38], [40, 62], [26, 38]]) g.lineTo(a, b); g.fill(); for (const [col, L] of [["#e9feff", [[40, 21], [40, 40], [28.5, 38]]], ["#8fe9f8", [[40, 21], [51.5, 38], [40, 40]]], ["#4fb9d6", [[28.5, 38], [40, 40], [40, 59]]], ["#2f86ac", [[51.5, 38], [40, 40], [40, 59]]]]) { g.fillStyle = col; g.beginPath(); L.forEach(p => g.lineTo(p[0], p[1])); g.fill(); } })); const s = 1 + 0.05 * Math.sin(now / 420); c.drawImage(coreCv.cv, x - 40 * s, y - 40 * s, 80 * s, 80 * s); }

  // ---------- しかけ ----------
  // ワープの輪: 石の枠（出口だけの輪は、枠が切れている）と、中で回る渦。k: 0〜5（0・1 は水色、ほかは紫）
  const WCOL = ["96,226,236", "186,134,250"];
  function rimArt(key) {                             // key: 色 * 2 + 出口だけなら 1
    const u = key >> 1, e = key & 1;
    return inked(relief(68, 88, 2, (px, py) => { const dx = (px - 34) / 0.77, dy = py - 44, a = Math.hypot(dx, dy), th = Math.atan2(dy, dx), d = Math.min(a - 29.5, 40 - a); if (d <= 0 || e && Math.abs((((th + 9) * 4 / TAU) % 1) - 0.5) > 0.24) return -1; const j = ((th + 9) * 12 / TAU) % 1; return Math.max(0.1, Math.min(4.4, d * 1.7) - 2 * ss(0.06, 0, Math.min(j, 1 - j)) - (Math.hypot((j - 0.5) * 15, a - 34.8) < 1.7 ? 1.6 : 0) + (fbm(px * 0.3, py * 0.3, 2) - 0.5) * 1.2); }, (px, py, z, lam, up, o) => { const dx = (px - 34) / 0.77, dy = py - 44, a = Math.hypot(dx, dy), j = ((Math.atan2(dy, dx) + 9) * 12 / TAU) % 1; setc(o, [104, 82, 92], [236, 204, 164], ss(0.05, 0.95, lam)); if (Math.hypot((j - 0.5) * 15, a - 34.8) < 1.7) { const q = WCOL[u].split(","); o[0] = +q[0]; o[1] = +q[1]; o[2] = +q[2]; } }), 1.4);
  }
  function gate(c, x, y, k, exit, now, r = 30) {
    const u = k < 2 ? 0 : 1, S = G(2, "sw" + u), F = G(2, "rim" + (u * 2 + (exit ? 1 : 0))), t = now / (exit ? 2100 : 950) * (k % 2 ? -1 : 1);
    if (!S || !F) { c.strokeStyle = `rgba(${WCOL[u]},${exit ? 0.5 : 1})`; c.lineWidth = 5; c.beginPath(); c.ellipse(x, y, r * 0.75, r, 0, 0, TAU); c.stroke(); return; }
    c.save(); c.translate(x, y); c.scale(0.75, 1); c.globalAlpha = exit ? 0.42 : 0.96; if (!exit) { c.fillStyle = "rgba(20,24,46,.72)"; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); }
    c.rotate(t); c.drawImage(S.cv, -r, -r, r * 2, r * 2); if (!exit) { c.rotate(-t * 1.7); c.globalAlpha = 0.5; c.drawImage(S.cv, -r * 0.66, -r * 0.66, r * 1.32, r * 1.32); } c.restore();
    c.globalAlpha = exit ? 0.72 : 1; c.drawImage(F.cv, x - 34, y - 44, 68, 88); c.globalAlpha = 1;
  }
  // ばね: 鉄のうず巻きと、踏む板。上へ流れる矢印で、はねる向きがわかる
  const plate = {};
  function spring(c, x, y, w, now, big) {
    const bob = 2 * Math.sin(now / 160 + x) * 0.3, n = Math.max(1, Math.round(w / 40)), yt = y - 12 - bob;
    c.lineCap = "round"; for (let j = 0; j < n; j++) { const X = x + (j - (n - 1) / 2) * w / n, hw = Math.min(15, w / n * 0.36); for (const [col, q] of [[INK, 4.4], ["#dfe4ea", 2.2]]) { c.strokeStyle = col; c.lineWidth = q; c.beginPath(); for (let i = 0; i <= 4; i++) c.lineTo(X + (i % 2 ? hw : -hw), y - 1 - i * (9 + bob) / 4); c.stroke(); } }
    const L = plate[w] || (plate[w] = full1(() => layer(w + 4, 11, 3, g => { g.fillStyle = INK; g.beginPath(); g.roundRect ? g.roundRect(0, 0, w + 4, 10, 4) : g.rect(0, 0, w + 4, 10); g.fill(); const G = g.createLinearGradient(0, 1.6, 0, 8.6); G.addColorStop(0, "#ffd9a0"); G.addColorStop(0.3, "#ff9a35"); G.addColorStop(0.62, "#ef7418"); G.addColorStop(1, "#a8450c"); g.fillStyle = G; g.beginPath(); g.roundRect ? g.roundRect(1.6, 1.6, w + 0.8, 6.8, 2.6) : g.rect(1.6, 1.6, w + 0.8, 6.8); g.fill(); g.fillStyle = "rgba(255,255,255,.65)"; g.fillRect(5, 2.4, w * 0.4, 1.1); g.fillStyle = "#5c2606"; for (const q of [7, w - 3]) { g.beginPath(); g.arc(q, 5.2, 1.4, 0, TAU); g.fill(); } })));
    c.drawImage(L.cv, x - w / 2 - 2, yt - 4.4, w + 4, 8);
    const k = (now / 700 + x / 300) % 1; c.lineJoin = "round"; c.lineCap = "round"; for (let j = 0; j < 2; j++) { const ay = y - 30 - k * 40 - j * 13; c.globalAlpha = (1 - k) * (j ? 0.65 : 0.9); for (const [col, q] of [[INK, 6.4], ["#ffb14a", 3.4]]) { c.strokeStyle = col; c.lineWidth = q; c.beginPath(); c.moveTo(x - 10, ay + 7); c.lineTo(x, ay); c.lineTo(x + 10, ay + 7); c.stroke(); } } c.globalAlpha = 1; c.lineCap = "butt";
  }

  // ---------- 一覧の小さい絵・先に作っておく ----------
  // どちらも、まだできていなければ false を返し、できたときに again を呼ぶ
  const thumbs = {};
  function thumb(cv, st, nf, f, again) {              // 粗い絵で組み立てて、できた 1 枚だけを残す
    const key = [st, nf, cv.width, cv.height].join(); let T = thumbs[key];
    if (!T) { const H = want(st, 1); if (!H.done) { H.cb.push(again); return false; } T = mk(cv.width, cv.height); lo = 1; try { f(T.getContext("2d")); } finally { lo = 0; } thumbs[key] = T; setTimeout(() => del(st + "L"), 0); }
    cv.getContext("2d").drawImage(T, 0, 0); return true;
  }
  function ready(st, again) { const H = want(st, 0); if (!H.done && again) H.cb.push(again); return H.done; }
  const prep = st => { if (SC[st]) want(st, 0); };   // 試合の前（ロビー）に作っておく

  if (BACK) {                                         // 裏: 頼まれた絵を作って、画面のほうへ渡す
    let run = null; try { if (new OffscreenCanvas(1, 1).getContext("2d")) run = runner(async (st, l, n, o) => { const T = [], bm = async L => { if (!L) return null; const cv = await createImageBitmap(L.cv); T.push(cv); return { cv, w: L.w, h: L.h, x: L.x, y: L.y }; }; const r = o.top ? { W: o.W, top: await bm(o.top), und: await bm(o.und), glow: await bm(o.glow) } : await bm(o); postMessage({ st, lo: l, n, o: r }, T); }, 0); } catch (e) {}
    if (!run) postMessage({ no: 1 }); onmessage = e => { if (run) run(e.data.st, e.data.lo, e.data.list); };
  } else window.Stage2 = { bg, plat, gate, spring, thumb, ready, prep, stat: () => have };
})();

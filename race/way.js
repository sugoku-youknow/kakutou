// カメラ専用の「道案内」。道のりの線（C.path）は、分かれ道や、じぐざぐのとび石で真横に折れているので、
// そのまま向きに使うとカメラがふり回される。寄り道を取りのぞいて、前後をならした「向き」と「坂」を、はじめに1回だけ作っておく
//   C.fks = 分かれ道の四角 { x,z,a:向き, len, i0,i1:C.path の番号 }（course.js / course2.js が入れる）
// 順位や旗に使う p.s は変えない（ここはカメラだけ）
import { fwd, rgt } from "./sim.js";
const TAU = Math.PI * 2, wrap = a => a - Math.round(a / TAU) * TAU, D = 0.5;
const LOC = 0.35, IN = 10, OUT = 15, LIM = 1.15, clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };   // 別ルートの曲がりをまねる割合 / 出入り口で向きをつなぐ長さ / つなぐ向きの、まっすぐの向きからの限度（のこりは、道を乗りかえてから turnTo でゆっくり回す）
const NEAR = 0.2, SHORT = 7, AH = 3, HALF = 3.5, K0 = 1, K1 = 9;   // 同じ向きとみなす差 / 寄り道とみなす長さ / 向きは AH m 先の前後 HALF m をならす / 坂は K0 m 後ろから K1 m 先まで

function way(C, end) {
  if (C.wy) return C.wy; const P = C.path, S = C.cum, seg = [];
  for (let i = 1; i < P.length; i++) { const l = S[i] - S[i - 1]; if (l < 0.05 || Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]) < 0.02) continue; const f = (C.fks || []).find(q => i > q.i0 && i <= q.i1); seg.push({ s: S[i - 1], e: S[i], l, a: f ? f.a : Math.atan2(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]) }); }
  const far = (a, b) => Math.abs(wrap(a - b)) > NEAR;
  for (let i = 1; i < seg.length; i++) { const h = seg[i - 1].a; if (!far(seg[i].a, h)) continue; let j = i, L = 0; while (j < seg.length && far(seg[j].a, h) && L + seg[j].l <= SHORT) L += seg[j++].l; if (j > i && j < seg.length && !far(seg[j].a, h)) { while (i < j) seg[i++].a = h; } }   // すぐ元の向きへもどる短い折れは、まっすぐとみなす
  const n = Math.ceil(C.total / D) + 1, A = new Float64Array(n), Y = new Float64Array(n); let k = 0, m = 1, a = seg[0].a;
  for (let i = 0; i < n; i++) { const s = Math.min(i * D, C.total); while (k < seg.length - 1 && s > seg[k].e) k++; a += wrap(seg[k].a - a); A[i] = a; while (m < S.length - 1 && S[m] < s) m++; const l = S[m] - S[m - 1]; Y[i] = l > 0 ? P[m - 1][1] + (P[m][1] - P[m - 1][1]) * Math.min(1, Math.max(0, (s - S[m - 1]) / l)) : P[m][1]; }
  const at = i => Math.min(n - 1, Math.max(0, i)), c = AH / D, h = HALF / D, O = { a: new Float64Array(n), k: new Float64Array(n), n };
  for (let i = 0; i < n; i++) { let t = 0; for (let j = -h; j <= h; j++) t += A[at(i + c + j)]; O.a[i] = t / (2 * h + 1); const p = at(i - K0 / D), q = at(i + K1 / D); O.k[i] = q > p ? (Y[q] - Y[p]) / ((q - p) * D) : 0; }
  // 別ルート: 入り口から出口への まっすぐの向きを中心に、道の曲がりは少しだけ（LOC）まねる。出入り口は、もとの道の向きへ なめらかにつなぐ
  if (end) { const S0 = P[0], E0 = P[P.length - 1], ch = Math.atan2(E0[0] - S0[0], E0[2] - S0[2]), w = 9 / D, V = Float64Array.from({ length: n }, (_, i) => { let t = 0, m = 0; for (let j = -w; j <= w; j += 2) { t += wrap(O.a[at(i + j)] - ch); m++; } return t / m; });
    const av = (p, q) => { let t = 0; for (let i = Math.floor(p * (n - 1)); i <= q * (n - 1); i++) t += V[i]; return t / (Math.floor(q * (n - 1)) - Math.floor(p * (n - 1)) + 1); }, loc = clamp((Math.abs(av(0.6, 0.95) - av(0.05, 0.4)) - 1.1) / 0.9, LOC, 1), l0 = Math.min(IN, C.total * 0.4), l1 = Math.min(OUT, C.total * 0.5), T = i => ch + V[i] * loc, lim = (v, i) => T(i) + clamp(wrap(v - T(i)), -LIM, LIM), a0 = lim(end[0], 0), a1 = lim(end[1], n - 1);   // ぐるっと回る別ルートほど、道の向きにしっかりついていく
    let a = a0; for (let i = 0; i < n; i++) { const s = i * D, v = a0 + wrap(T(i) - a0) * sm(s / l0), u = v + wrap(a1 - v) * sm(1 - (C.total - s) / l1); a += wrap(u - a); O.a[i] = a; } }
  return C.wy = O;
}
const pick = (W, s, o) => { const t = Math.max(0, Math.min(W.n - 1, s / D)), i = Math.min(W.n - 2, Math.floor(t)), k = t - i; o.a = W.a[i] + (W.a[i + 1] - W.a[i]) * k; o.k = W.k[i] + (W.k[i + 1] - W.k[i]) * k; return o; }, _h = { a: 0, k: 0 };
const _g = { a: 0, k: 0 };
// s = 道のり、x,z = 今いる所。分かれ道の中では、どちらの道にいても「分かれ道をどこまで進んだか」で見る（となりの曲がり角に引っぱられない）
// rt = 今いるルート（0 = もとの道、1〜 = 別ルート）
export function lookWay(C, s, x, z, rt = 0) {
  const W = way(C); if (rt) { const A = C.alts[rt - 1], g = pick(W, s, _g), a0 = g.a, e = Math.max(0, Math.min(1, (s - A.s0) / (A.s1 - A.s0 || 1))), h = pick(way(A, [pick(W, A.s0, _h).a, pick(W, A.s1, _h).a]), e * A.total, _h); g.a = a0 + wrap(h.a - a0); g.k = h.k; return g; }
  if (C.fks && x !== undefined) for (const q of C.fks) { const f = fwd(q.a), r = rgt(q.a), v = (x - q.x) * f[0] + (z - q.z) * f[1]; if (v >= 0 && v <= q.len && Math.abs((x - q.x) * r[0] + (z - q.z) * r[1]) < 13) { s = C.cum[q.i0] + (C.cum[q.i1] - C.cum[q.i0]) * v / q.len; break; } }
  return pick(W, s, _g);
}
// 道を乗りかえた時（別ルートへ飛びうつった時など）も、向きが急に変わらないように、差をゆっくり消していく。返り値 = ねらう向き
export function turnTo(cam, a, rt, dt) { if (cam.cut || cam.ta === undefined) cam.dv = 0; else if (rt !== cam.rt0) cam.dv = clamp(wrap(cam.ta + cam.dv - a), -2.6, 2.6); cam.rt0 = rt; cam.ta = a; cam.dv *= Math.exp(-dt * 2); return a + cam.dv; }

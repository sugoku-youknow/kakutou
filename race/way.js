// カメラ専用の「道案内」。道のりの線（C.path）は、分かれ道や、じぐざぐのとび石で真横に折れているので、
// そのまま向きに使うとカメラがふり回される。寄り道を取りのぞいて、前後をならした「向き」と「坂」を、はじめに1回だけ作っておく
//   C.fks = 分かれ道の四角 { x,z,a:向き, len, i0,i1:C.path の番号 }（course.js / course2.js が入れる）
// 順位や旗に使う p.s は変えない（ここはカメラだけ）
import { fwd, rgt } from "./sim.js";
const TAU = Math.PI * 2, wrap = a => a - Math.round(a / TAU) * TAU, D = 0.5;
const NEAR = 0.2, SHORT = 7, AH = 3, HALF = 3.5, K0 = 1, K1 = 9;   // 同じ向きとみなす差 / 寄り道とみなす長さ / 向きは AH m 先の前後 HALF m をならす / 坂は K0 m 後ろから K1 m 先まで

export function way(C) {
  if (C.wy) return C.wy; const P = C.path, S = C.cum, seg = [];
  for (let i = 1; i < P.length; i++) { const l = S[i] - S[i - 1]; if (l < 0.05 || Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]) < 0.02) continue; const f = (C.fks || []).find(q => i > q.i0 && i <= q.i1); seg.push({ s: S[i - 1], e: S[i], l, a: f ? f.a : Math.atan2(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]) }); }
  const far = (a, b) => Math.abs(wrap(a - b)) > NEAR;
  for (let i = 1; i < seg.length; i++) { const h = seg[i - 1].a; if (!far(seg[i].a, h)) continue; let j = i, L = 0; while (j < seg.length && far(seg[j].a, h) && L + seg[j].l <= SHORT) L += seg[j++].l; if (j > i && j < seg.length && !far(seg[j].a, h)) { while (i < j) seg[i++].a = h; } }   // すぐ元の向きへもどる短い折れは、まっすぐとみなす
  const n = Math.ceil(C.total / D) + 1, A = new Float64Array(n), Y = new Float64Array(n); let k = 0, m = 1, a = seg[0].a;
  for (let i = 0; i < n; i++) { const s = Math.min(i * D, C.total); while (k < seg.length - 1 && s > seg[k].e) k++; a += wrap(seg[k].a - a); A[i] = a; while (m < S.length - 1 && S[m] < s) m++; const l = S[m] - S[m - 1]; Y[i] = l > 0 ? P[m - 1][1] + (P[m][1] - P[m - 1][1]) * Math.min(1, Math.max(0, (s - S[m - 1]) / l)) : P[m][1]; }
  const at = i => Math.min(n - 1, Math.max(0, i)), c = AH / D, h = HALF / D, O = { a: new Float64Array(n), k: new Float64Array(n), n };
  for (let i = 0; i < n; i++) { let t = 0; for (let j = -h; j <= h; j++) t += A[at(i + c + j)]; O.a[i] = t / (2 * h + 1); const p = at(i - K0 / D), q = at(i + K1 / D); O.k[i] = q > p ? (Y[q] - Y[p]) / ((q - p) * D) : 0; }
  return C.wy = O;
}
const _g = { a: 0, k: 0 };
// s = 道のり、x,z = 今いる所。分かれ道の中では、どちらの道にいても「分かれ道をどこまで進んだか」で見る（となりの曲がり角に引っぱられない）
export function lookWay(C, s, x, z) {
  const W = way(C); if (C.fks && x !== undefined) for (const q of C.fks) { const f = fwd(q.a), r = rgt(q.a), v = (x - q.x) * f[0] + (z - q.z) * f[1]; if (v >= 0 && v <= q.len && Math.abs((x - q.x) * r[0] + (z - q.z) * r[1]) < 13) { s = C.cum[q.i0] + (C.cum[q.i1] - C.cum[q.i0]) * v / q.len; break; } }
  const t = Math.max(0, Math.min(W.n - 1, s / D)), i = Math.min(W.n - 2, Math.floor(t)), k = t - i; _g.a = W.a[i] + (W.a[i + 1] - W.a[i]) * k; _g.k = W.k[i] + (W.k[i + 1] - W.k[i]) * k; return _g;
}

// お店: 商品の表・値段・品ぞろえ（ホストが決める）・身につけた物の効き目・歩けるお店の形（画面なしで動く）
// 値段とお金の重さは、サバイバルクイズシティの「定価 / ちょい高 / 割高 / セール」にそろえてある
//   品物は「種類 + 段」の文字で表す: "spd2" = はや足シューズ。g = 身につける物（試合の終わりまで）、u = 使う物（持てる数に限りがある）
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const GOODS = {
  spd: { g: 1, c: [1000, 3000, 6000], n: ["かるいくつ", "はや足シューズ", "ロケットブーツ"], d: ["足が 4% 速くなる", "足が 8% 速くなる", "足が 12% 速くなる"] },
  clb: { g: 1, c: [500, 1500, 3000], n: ["軍手", "のぼり手袋", "きゅうばん手袋"], d: ["登るのが少し速くなる。長くつかめる", "登るのが速くなる。もっと長くつかめる", "登るのがとても速くなる。ずっと長くつかめる"] },
  soft: { g: 1, c: [250, 1500, 3000], n: ["新聞紙のマント", "ふんわりマント", "雲のマント"], d: ["ゆっくり落ちて、少し遠くへ跳べる", "ゆっくり落ちて、遠くへ跳べる", "ふわふわ落ちて、とても遠くへ跳べる"] },
  kb: { g: 1, c: [500, 1500, 4000], n: ["石のベルト", "鉄のベルト", "横綱のベルト"], d: ["飛ばされるきょりが 15% へる", "飛ばされるきょりが 32% へる", "飛ばされるきょりが半分になる"] },
  up: { g: 1, c: [400, 1200, 3600], n: ["木のだるま", "赤いだるま", "金のだるま"], d: ["転んでも、少し早く起きる", "転んでも、早く起きる", "転んでも、すぐ起きる"] },
  ins: { g: 1, c: [500, 1500, 2500], n: ["銅の保険証", "銀の保険証", "金の保険証"], d: ["落ちて失うお金が 30% になる（ふつうは半分）", "落ちて失うお金が 15% になる", "落ちてもお金を失わない"] },
  coin: { g: 1, c: [3000, 5000], n: ["がまぐち", "金のがまぐち"], d: ["拾うお金が 1.5倍になる", "拾うお金が 2倍になる"] },
  bag: { g: 1, c: [2000], n: ["大きなカバン"], d: ["使う物を 3つまで持てる"] },
  dj: { g: 1, c: [6000], n: ["二段ジャンプ靴"], d: ["空中で、もう1回跳べる"] },
  mag: { g: 1, c: [4000], n: ["コイン磁石"], d: ["近くのコインを引きよせる"] },
  shd: { s: 1, c: [300, 1000, 3000], n: ["なべのふた", "木のたて", "銀のたて"], d: ["当たっても 1回だけ平気", "当たっても 2回まで平気", "当たっても 4回まで平気"] },
  dash: { u: 1, c: [200, 300, 800], n: ["ダッシュドリンク", "ダッシュドリンク 大", "ダッシュドリンク 特上"], d: ["3秒間、足が速くなる", "5秒間、足が速くなる", "8秒間、足が速くなる"] },
  stk: { u: 1, c: [400, 800, 1200], n: ["ねばねばボム", "はちみつボム", "黄金はちみつボム"], d: ["前に投げる。入った人は足が遅くなる", "前に投げる。広くて、長く残る", "前に投げる。とても広くて、とても長く残る"] },
  slp: { u: 1, c: [200, 400, 600], n: ["せっけんボム", "油ボム", "氷ボム"], d: ["前に投げる。床がつるつるになる", "前に投げる。広くつるつるになる", "前に投げる。とても広くつるつるになる"] },
  smk: { u: 1, c: [200, 1000, 2000], n: ["けむりボム", "もくもくボム", "くさいボム"], d: ["前に投げる。けむりで見えなくする", "前に投げる。大きなけむりで見えなくする", "前に投げる。けむりの中の人は足も遅くなる"] },
  ban: { u: 1, c: [50, 250, 400], n: ["バナナの皮", "バナナの皮 3枚", "金のバナナの皮 5枚"], d: ["後ろに置く。踏んだ人は転ぶ", "後ろに 3枚ならべて置く", "後ろに 5枚ならべて置く"] },
  mine: { u: 1, c: [100, 600, 1500], n: ["びっくり箱", "大びっくり箱", "黄金のびっくり箱"], d: ["後ろに置く。踏んだ人を飛ばす", "後ろに置く。踏んだ人を強く飛ばす", "踏んだ人を強く飛ばして、500 もらえる"] },
  pow: { u: 1, c: [1500], n: ["火薬"], d: ["レースの大砲に乗れる。ずっと先まで、ひとっ飛び！（1回分）"] },
  cnf: { u: 1, c: [5], n: ["紙ふぶき"], d: ["にぎやかになる" ] },
  bal: { u: 1, c: [3000], n: ["復活バルーン"], d: ["落ちたとき、自動で助けてくれる"] },
  key: { k: 1, c: [1000, 3000, 4000], n: ["銀のカギ", "金のカギ", "星のカギ"], d: ["この先の「高級店」に入れる", "この先の「伝説の店」に入れる", "この先の「宇宙の店」に入れる"] },
};
export const kindOf = s => s.slice(0, -1), lvOf = s => +s.slice(-1) || 1;
export const info = s => { const G = GOODS[kindOf(s)], i = lvOf(s) - 1; return G && G.c[i] ? { k: kindOf(s), lv: i + 1, n: G.n[i], d: G.d[i], c: G.c[i], g: !!G.g, u: !!G.u, s: !!G.s, key: !!G.k } : null; };
export const slotsOf = p => 2 + (p.g && p.g.bag ? 1 : 0);
// いま買った物（b = 買った記録）を返せるか: もっと良い段を付けている・袋を返すと手に持ちきれない、は返せない
export const canBack = (p, b) => { const t = info(b.s); return t.g ? p.g[t.k] === t.lv && (t.k !== "bag" || !!b.old || p.items.length <= 2) : t.s ? p.sh === SHIELD[t.lv] : p.items.includes(b.s); };
export const SHIELD = [0, 1, 2, 4], BOMB = { r: [0, 2.1, 2.7, 3.4], dur: [0, 6, 8, 11] }, NBAN = [0, 1, 3, 5], DASH_T = [0, 3, 5, 8];
// 身につけている物の効き目を、動きの計算へわたす
export function wear(p, g = {}, sh = 0, keys = 0) { const v = (k, L) => L[g[k] || 0]; p.gspd = v("spd", [1, 1.04, 1.08, 1.12]); p.gclb = v("clb", [1, 1.25, 1.5, 1.8]); p.fallK = v("soft", [1, 0.88, 0.76, 0.62]); p.kbK = v("kb", [1, 0.85, 0.68, 0.5]); p.tumbleK = v("up", [1, 0.85, 0.7, 0.5]); p.upK = v("up", [1, 0.8, 0.55, 0.25]); p.insK = v("ins", [0.5, 0.3, 0.15, 0]); p.coinK = v("coin", [1, 1.5, 2]); p.dj = !!g.dj; p.mag = !!g.mag; p.sh = sh; p.keys = keys; return p; }

// ---------- 品ぞろえ（お店に来るたびに変わる） ----------
const three = (...L) => i => L.map(k => k + i), G3 = ["spd", "clb", "soft", "kb", "up", "ins", "shd", "dash", "stk", "slp", "smk", "ban", "mine"];
const POOL = [[...three(...G3)(1), "cnf1", "pow1"], [...three(...G3)(2), "coin1", "bag1", "pow1"], [...three(...G3)(3), "coin2", "pow1"], ["dj1", "bal1", "mag1", "spd3", "coin2", "shd3"]];
export const SALE = [83, 80, 75, 67, 60, 50, 44, 38, 33, 20], ROOMS = [10, 8, 6, 4];
const up = (v, c) => c < 20 ? Math.max(1, Math.round(v)) : c < 200 ? Math.ceil(v / 10) * 10 : Math.ceil(v / 50) * 50;
// 値段の具合: h = -1 セール / 0 定価 / 1 ちょい高 / 2 割高
function price(rnd, s, fest) { const c = info(s).c, r = rnd(); if (r < (fest ? 0.62 : 0.24)) { const off = SALE[Math.floor(rnd() * SALE.length * (fest ? 0.8 : 1))]; return { c: up(c * (1 - off / 100), c), h: -1, off }; } if (r > 0.93) return { c: up(c * 2, c), h: 2 }; if (r > 0.82) return { c: up(c * (1.1 + rnd() * 0.4), c), h: 1 }; return { c, h: 0 }; }
const many = (rnd, s, n) => { const i = info(s); return i.key ? 9 : i.u ? 1 + Math.floor(rnd() * Math.max(2, n * 0.8)) : 1 + Math.floor(rnd() * Math.max(1.5, n / 2)); };
export function put(rnd, room, n, used, fest) { const L = POOL[room].filter(k => !used.has(k)), s = L[Math.floor(rnd() * L.length)] || POOL[room][0]; return { s, ...price(rnd, s, fest), n: many(rnd, s, n) }; }
// race = このあとに、大砲のある坂のぼりが残っているか（なければ、火薬は並べない）
export function stock(rnd, n, race = true) { const fest = rnd() < 0.3, L = []; ROOMS.forEach((m, r) => { const used = new Set(race ? [] : ["pow1"]); for (let i = 0; i < m; i++) { const o = put(rnd, r, n, used, fest); used.add(o.s); L.push(o); } if (!r && !used.has("pow1")) L[Math.floor(rnd() * m)] = { s: "pow1", ...price(rnd, "pow1", fest), n: many(rnd, "pow1", n) }; if (r < 3) { const s = "key" + (r + 1), o = price(rnd, s, 0); L.push({ s, ...(o.h > 0 && r === 0 ? { c: 1000, h: 0 } : o), n: 9 }); } }); return { fest, L }; }

// ---------- 歩けるお店 ----------
// 町の市場 → 高級店 → 伝説の店 → 宇宙の店。奥へ行くほど高い所にある。C.shelf[i] = { x,y,z,a,room } は、品ぞろえ L[i] を置く台
const RM = [{ z0: -10, z1: 10, w: 23, y: 0 }, { z0: 15, z1: 30, w: 19, y: 2.2 }, { z0: 35, z1: 48, w: 17, y: 4.4 }, { z0: 53, z1: 63, w: 16, y: 6.6 }];
export function shopCourse(finish) {
  const C = { kind: "shop", mode: "free", arena: true, name: "お店", seed: 1, limit: 1e9, pieces: [], blocks: [], poles: [], hammers: [], spins: [], coins: [], cps: [], marks: [], shelf: [], gates: [], rooms: RM, pipes: [], noCloud: 1 };
  RM.forEach((q, i) => { C.pieces.push({ x: 0, y: q.y, z: q.z0, a: 0, len: q.z1 - q.z0, dy: 0, w: q.w, th: 1.2, kind: "flat", own: 1, nog: 1, room: i }); const n = RM[i + 1]; if (n) { C.pieces.push({ x: 0, y: q.y, z: q.z1, a: 0, len: n.z0 - q.z1, dy: n.y - q.y, w: 6, th: 1.2, kind: "slope", own: 1, nog: 1, ramp: i }); C.gates.push({ z: q.z1 + 0.4, y: q.y, k: i + 1 }); } });
  const W = (x, z, len, w) => C.blocks.push({ x, y: 16, z, a: 0, len, w, dy: 0, th: 22, kind: "flat", own: 1, nog: 1 });   // 見えない高いかべ（外へ出ない）
  RM.forEach((q, i) => { for (const s of [-1, 1]) { W(s * (q.w / 2 + 0.5), q.z0 - 1, q.z1 - q.z0 + 2, 1); if (RM[i + 1]) { const g = (q.w / 2 - 3) + 0.5; W(s * (3 + g / 2), q.z1, 1, g); W(s * 3.5, q.z1, RM[i + 1].z0 - q.z1, 1); } if (i) { const g = (q.w / 2 - 3) + 0.5; W(s * (3 + g / 2), q.z0 - 1, 1, g); } } });
  W(0, -11, 1, 24); W(0, 63, 1, 18);
  const shelf = (r, x, z, a) => { C.shelf.push({ x, y: RM[r].y, z, a, room: r }); C.poles.push({ x, y: RM[r].y, z, r: 0.62, h: 3.2, own: 1 }); };
  const sides = (r, n, x, z0, dz) => { for (let i = 0; i < n / 2; i++) for (const s of [-1, 1]) shelf(r, s * x, z0 + i * dz, -s * Math.PI / 2); };
  sides(0, 10, 9.2, -6.2, 3.4); shelf(0, 4.6, 8.2, Math.PI); sides(1, 8, 7.4, 17.2, 3.4); shelf(1, 4.6, 28.2, Math.PI); sides(2, 6, 6.4, 37.2, 3.6); shelf(2, 4.6, 46.2, Math.PI); for (const x of [-5.6, -1.9, 1.9, 5.6]) shelf(3, x, 60.6, Math.PI);
  C.candy = { x: -4.6, y: 0, z: 8.2, r: 0.8 }; C.poles.push({ x: -4.6, y: 0, z: 8.2, r: 0.8, h: 3, own: 1 });
  C.poles.push({ x: 0, y: 4.4, z: 41.5, r: 1.35, h: 4, own: 1 }); C.deco = 1;   // 伝説の店のまん中の像
  C.exit = { x: 0, y: 0, z: -8.4, r: 1.9 };   // 出口: ここに立つと「決定」
  [[1, -7.6, 28.4], [2, -6.6, 46.4], [3, 6.4, 54.4]].forEach(([r, x, z]) => C.pipes.push({ x, y: RM[r].y, z, r: 0.75, to: { x: x > 0 ? 6 : -6, y: 0, z: -8, a: 0, v: 3, vy: 5 }, T: 1.1 }));   // 奥の店から、出口の近くへもどる土管
  C.path = [[0, 0, -10], [0, 0, 63]]; C.cum = [0, 73]; C.total = 73; C.goalS = 1e9; C.startS = 0; C.start = C.goal = null; C.pos = (q, v, u = 0, h = 0) => [q.x + (-Math.cos(q.a)) * u + Math.sin(q.a) * v, q.y + q.dy * v / q.len + h, q.z + Math.sin(q.a) * u + Math.cos(q.a) * v];
  C.cps.push({ p: [0, 0, -4], a: 0, w: 14, s: 5 });
  // カギの無い門は通れない
  C.touch = p => { for (const g of C.gates) if (p.keys < g.k && p.z > g.z - 0.45 && p.z < g.z + 2 && Math.abs(p.x) < 4) { p.z = g.z - 0.45; if (p.vz > 0) p.vz = 0; if (!(p.lk > C.t)) { p.lk = C.t + 0.8; p.ev.push({ e: "locked", i: g.k }); } } };
  return finish(C);
}
// いちばん近い台（とどくきょりのとき）。-1 = なし、-2 = あめの機械
export function nearShelf(C, p) { let b = -1, d = 2.3; C.shelf.forEach((q, i) => { if (Math.abs(q.y - p.y) > 1.5) return; const e = Math.hypot(q.x - p.x, q.z - p.z); if (e < d) { d = e; b = i; } }); const e = Math.hypot(C.candy.x - p.x, C.candy.z - p.z); return e < d && p.y < 1.5 ? -2 : b; }
export const atExit = (C, p) => (p.x - C.exit.x) ** 2 + (p.z - C.exit.z) ** 2 < C.exit.r ** 2 && p.y < 1.4;
void clamp;

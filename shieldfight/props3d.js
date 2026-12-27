// シールドファイト: 飛び道具・手下・小物の 3D（2026-12-28）。キャラと同じ道具・材質（rig3d.js）で形を作り、1 回だけ絵にしてためておく
// 見た目だけ。当たり判定・動き・通信には何もしない。大きさは、前の 2D の絵（index.html の drawBomb など）と当たり判定に合わせてある
// index.html から: window.Prop3 があれば Prop3.bomb(cx, b, now) など。描けたら true（描けなければ、前の 2D の絵で続ける）
// 形を足すとき: D に { make（形）, box（描く範囲。1 = 1px。上が +y）, n（コマの数）, base（コマ → 全体の向き）, pose（コマ → 骨ごとの向き） } を書く
export function makeProps(K) {
  const { THREE, INK, BONE, Fighter, ell, ball, rope, limb, spike, lathe, cyl, ring, rbox, slab, plate, both, renderTo } = K;
  const PI = Math.PI, TAU = PI * 2, NB = BONE.length, NL = { line: false }, SH = { gloss: 0.9 }, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const WOOD = 0x9a6638, DWOOD = 0x6b4326, STEEL = 0xdfe6ef, DSTEEL = 0x8b95a6, GOLD = 0xf0b93a, WHITE = 0xfafaf7, GOB = 0xa8d05a;
  const rz = a => new THREE.Matrix4().makeRotationZ(a), ry = a => new THREE.Matrix4().makeRotationY(a), rx = a => new THREE.Matrix4().makeRotationX(a);
  const mk = (o = {}) => new Fighter(o), leaf = (a, b, w, up = 1) => slab((u, v) => { const q = Math.sin(PI * Math.pow(v, 0.8)) * w, s = u * 2 - 1; return [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v + up * Math.sin(PI * v) * 1.4 - Math.abs(s) * -0.6, (a[2] || 0) + s * q]; }, 4, 7, 0.9);

  // ---------- 小人 ----------
  const DWC = [[0xef4a44, 0xc22a2c], [0xf9cf2a, 0xd59a14], [0x3f83f2, 0x255fc4], [0xf7f8fb, 0xd2d6e2], [0xa65cf0, 0x7a38c4]];
  function dwarf(c) {
    const F = mk({ piv: { thR: [-2.6, 4, 0], thL: [2.6, 4, 0], uaR: [-5.6, 9, 0], uaL: [5.6, 9, 0], head: [0, 9, 0], x1: [0, 17.6, 0] }, par: {} }), [A, B] = DWC[c], w = c === 4 ? 1.24 : 1;
    F.add("hip", lathe([[0, 2], [4.4 * w, 2.4], [6.2 * w, 5.6], [6.3 * w, 9.4], [5.2 * w, 14], [2.8 * w, 17.2], [0, 18]], 0.94, { seg: 18 }), A, { gloss: 0.5 }).add("hip", ell(0, 6.6, 2.4 * w, 4.2 * w, 3.6, 3.7), B, NL);
    F.add("hip", lathe([[6.1 * w, 6.9], [6.9 * w, 8.1], [6.2 * w, 9.3]], 0.96, { seg: 18 }), "m").add("hip", spike([3.8 * w, 8, 4.6], [6.6 * w, 3.6, 5.4], 1.5, [0, 0, 0.6], 0.6), "m");   // えり巻き = 持ち主の色
    both(d => { F.add("eyes", ell(d * 2.5, 12.9, 4.4 * w, 2.3, 2.6, 1.3), 0xffffff, SH).add("eyes", ell(d * 2.2, 12.8, 5.5 * w, 1.15, 1.45, 0.6), INK, NL).add("eyes", ell(d * 2.2 + 0.4, 13.5, 6 * w, 0.4, 0.45, 0.3), 0xffffff, { line: false, gloss: 2 }); F.add("hip", ell(d * 4.4 * w, 10.6, 3.7 * w, 1.1, 0.7, 0.6), 0xffa8a0, NL); });
    F.add("hip", ell(0, 10.3, 5.3 * w, 1.1, 0.7, 0.6), 0x7a2f3a, NL);
    both((d, n) => { F.add("th" + n, limb([d * 2.6, 4, 0], [d * 2.8, 1.6, 0], 1.7, 1.6), A).add("th" + n, ell(d * 2.9, 1.2, 1.1, 2.1, 1.3, 2.9), 0x7a4a2a); F.add("ua" + n, limb([d * 5.6 * w, 9, 0], [d * 8 * w, 5.8, 1], 1.4, 1.5), A); });
    F.add("x1", rope([[0, 17.4, 0], [-0.4, 21, -0.6], [0.6, 25, -0.4]], 0.75, 7, 6), 0x5f9a2e);
    if (c === 3) { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; F.add("x1", ell(0.6 + Math.cos(a) * 2.6, 26 + Math.sin(a) * 2.6, 0.6, 1.9, 1.9, 1), 0xff9ccc); } F.add("x1", ball(0.6, 26, 1.4, 1.5), 0xffe27a); }
    else F.add("x1", ell(-3.2, 27, 0, 4.6, 1.5, 2.6, [0, 0, -0.35]), 0x8fd43a).add("x1", ell(4, 26.2, 0, 3.8, 1.3, 2.2, [0, 0, 0.4]), 0x74bd2c);
    return F;
  }
  const walk = (fr, n = 8, a = 0.9) => { const q = fr % n / n * TAU, s = Math.sin(q), h = Math.abs(Math.cos(q)); return { thR: [-s * a, 0, 0], thL: [s * a, 0, 0], uaR: [s * a, 0, 0], uaL: [-s * a, 0, 0], x1: [-0.12 + h * 0.2, 0, s * 0.12], y: h * 1.5, tilt: s * 0.07 }; };
  const Dw = c => ({ make: () => dwarf(c), box: { l: 17, r: 17, u: 34, d: 5 }, n: 24, base: f => f < 8 ? new THREE.Matrix4().makeTranslation(0, walk(f).y, 0).multiply(rz(walk(f).tilt)).multiply(ry(0.85)) : new THREE.Matrix4().makeTranslation(0, 9, 0).multiply(rz(-(f - 8) / 16 * TAU)).multiply(new THREE.Matrix4().makeTranslation(0, -9, 0)).multiply(ry(0.85)), pose: f => f < 8 ? walk(f) : { uaR: [-2.4, 0, 0], uaL: [-2.4, 0, 0], thR: [0.6, 0, 0], thL: [-0.5, 0, 0] } });

  // ---------- 形の一覧 ----------
  const spin = (n, tx = 0, ty = 0) => f => rz(-f / n * TAU).multiply(rx(tx)).multiply(ry(ty)), spinV = (n, tx, ty) => f => rx(tx).multiply(ry(ty)).multiply(rz(-f / n * TAU));
  const D = {
    // 爆弾: 黒い鉄の玉（"m" = 玉の色。爆発の前は赤く点滅）
    bomb: { box: { l: 21, r: 21, u: 21, d: 21 }, n: 16, base: spin(16), make: () => { const F = mk(); F.add("hip", ball(0, 0, 0, 9), "m", { gloss: 1 }).add("hip", cyl(1.6, 9, 0, 3.4, 3.1, 3, [0, 0, -0.18]), DSTEEL, SH).add("hip", ring(0, 0, 0, 9.05, 0.7, [0, PI / 2 - 0.5, 0], 24), "m+0.25", NL); return F.add("hip", rope([[2, 10, 0], [2.6, 13.4, 0.4], [5.4, 14.6, 0.6], [6.4, 17, 0.4]], 0.95, 8, 6), 0xc99a5a); } },
    // 矢: "m" = 矢羽の色
    arrow: { box: { l: 36, r: 12, u: 8, d: 8 }, make: () => { const F = mk(); F.add("hip", limb([-30, 0, 0], [0, 0, 0], 1.05), 0xb98a52).add("hip", plate([[-2, 3.6], [8.6, 0], [-2, -3.6], [0, 0]], 1.1, [0, 0, 0], [0.5, 0, 0], 0.5), STEEL, SH).add("hip", cyl(-1.6, 0, 0, 1.7, 1.7, 2.4, [0, 0, PI / 2]), GOLD); for (const a of [0.6, 0.6 + TAU / 3, 0.6 + TAU * 2 / 3]) F.add("hip", plate([[-31.5, 0.5], [-34, 4.8], [-27, 4.6], [-22.5, 0.6]], 0.5, [0, 0, 0], [a, 0, 0], 0.15), "m"); return F; } },
    spear: { box: { l: 16, r: 16, u: 7, d: 7 }, make: () => mk().add("hip", limb([-13, 0, 0], [5, 0, 0], 1.25), WOOD).add("hip", plate([[3, 3.4], [13, 0], [3, -3.4], [5, 0]], 1.5, [0, 0, 0], [0.4, 0, 0], 0.5), STEEL, SH).add("hip", cyl(3.6, 0, 0, 1.9, 1.9, 2.4, [0, 0, PI / 2]), 0xd93636) },
    // 投げた盾: キャラの盾と同じ形を、回しながら（"m" = ふち）
    shield: { box: { l: 26, r: 26, u: 26, d: 26 }, n: 16, base: spinV(16, -0.25, -0.55), make: () => { const F = mk(), S = k => [[0, 19 * k], [9 * k, 16.4 * k], [12.6 * k, 9 * k], [12.4 * k, -3 * k], [8 * k, -12.6 * k], [0, -19.4 * k], [-8 * k, -12.6 * k], [-12.4 * k, -3 * k], [-12.6 * k, 9 * k], [-9 * k, 16.4 * k]]; return F.add("hip", plate(S(1), 3.2, [0, 0, 0], null, 1.2), "m", SH).add("hip", plate(S(0.78), 1.6, [0, 0, 2.6], null, 0.8), 0xeef2f8, SH).add("hip", rbox(0, 0, 3.8, 3, 27, 1.4, 0.6), "m", NL).add("hip", rbox(0, 3, 3.8, 18, 3, 1.4, 0.6), "m", NL).add("hip", ball(0, 3, 4.4, 3.3), GOLD, SH); } },
    // クロスボウ（置き物）: 足もとの中心が原点。x1 = 装填している矢
    cb: { box: { l: 26, r: 30, u: 36, d: 5 }, n: 2, pose: f => ({ x1: f ? null : 0 }), make: () => {
      const F = mk(); F.add("hip", rbox(0, 2.6, 0, 26, 5.2, 14, 1.6), DWOOD).add("hip", rbox(0, 5.6, 0, 19, 2.6, 11, 1), "m").add("hip", limb([-8, 5, 0], [-1, 17, 0], 2, 1.7), WOOD).add("hip", limb([8, 5, 0], [1, 17, 0], 2, 1.7), WOOD).add("hip", cyl(0, 13, 0, 2.6, 2.2, 14), WOOD).add("hip", ball(0, 18.4, 0, 3.2), DSTEEL, SH);
      F.add("hip", rbox(-1, 22, 0, 30, 4.2, 4.6, 1.4), 0xb07a42).add("hip", rbox(-14, 20.6, 0, 6, 7, 4, 1.6), WOOD).add("hip", limb([-5, 20, 0], [-7, 15.6, 0], 0.9), DSTEEL);
      F.add("hip", rope([[7, 22.6, -14.5], [12.4, 22.6, -8.5], [14, 22.6, 0], [12.4, 22.6, 8.5], [7, 22.6, 14.5]], t => 1 + 1.3 * Math.sin(PI * t), 16, 8), DSTEEL, SH).add("hip", rope([[7, 22.6, -14.5], [-1, 24.4, 0], [7, 22.6, 14.5]], 0.42, 10, 5), WHITE, NL);
      return F.add("x1", limb([-3, 25, 0], [15, 25, 0], 0.95), 0xd8b071).add("x1", spike([14, 25, 0], [21.6, 25, 0], 2), STEEL, SH); }, base: () => rx(0.3).multiply(ry(-0.34)) },
    // ゴブリンの手下: 足もとの中心が原点。0〜7 歩く / 8〜13 斬る（"m" = ずきん）
    gob: { box: { l: 24, r: 28, u: 36, d: 6 }, n: 14, base: f => { const w = f < 8 ? walk(f) : { y: 0, tilt: -0.1 }; return new THREE.Matrix4().makeTranslation(0, w.y, 0).multiply(rz(w.tilt)).multiply(ry(0.9)); },
      pose: f => f < 8 ? Object.assign(walk(f), { uaR: [-0.5 + 0.2 * Math.sin(f / 8 * TAU), 0, -0.1], head: [0, -0.35, 0] }) : { uaR: [[-2.9, -2.4, -1.2, -0.5, -0.2, -0.4][f - 8], 0, 0.1], uaL: [0.8, 0, 0.3], thR: [-0.7, 0, 0], thL: [0.6, 0, 0], head: [0.05, -0.35, 0] },
      make: () => {
        const F = mk({ piv: { thR: [-3, 5, 0], thL: [3, 5, 0], uaR: [-6.2, 10, 0], uaL: [6.2, 10, 0], head: [0, 12, 0] }, par: {} });
        F.add("hip", lathe([[0, 3.4], [5.6, 3.8], [6.6, 6.4], [6, 10], [4, 12.4], [0, 13]], 0.9, { seg: 16 }), 0x7a5230).add("hip", lathe([[6.3, 5.6], [6.9, 6.6], [6.4, 7.6]], 0.92, { seg: 16 }), 0x4a3222).add("hip", ball(0, 6.6, 6.1, 1.3), GOLD, SH);
        F.add("head", ell(0, 17, 0.6, 7, 6.2, 6.4), GOB).add("head", lathe([[7.2, 0], [7, 2.4], [5.2, 5.2], [2.6, 7.6], [0, 8.4]], 0.95, { at: [0, 18.8, 0.2], seg: 18 }), "m").add("head", spike([0, 26, -1], [-1, 30.4, -5], 2, [0, 1, 0]), "m");
        both(d => { F.add("head", spike([d * 6, 17, -0.4], [d * 14.6, 20.4, -2.6], 2.7, [0, 0.8, 0], 0.5), GOB).add("head", spike([d * 7, 17.2, 0.6], [d * 12.6, 19.6, -1], 1.4, [0, 0.6, 0], 0.4), 0x7da23a, NL).add("eyes", ell(d * 2.8, 17.4, 6.4, 1.9, 2.1, 0.9), 0xffe27a, SH).add("eyes", ell(d * 2.5, 17.2, 7.2, 0.8, 1.3, 0.4), INK, NL).add("head", rope([[d * 1, 18.8, 7], [d * 4.8, 20.4, 5.8]], 0.55, 4, 5), INK, NL).add("head", spike([d * 1.7, 13.6, 6.2], [d * 1.9, 15.6, 6.8], 0.7), WHITE, NL); });
        F.add("head", ell(0, 15.6, 7.2, 1.5, 1.2, 1.4), 0x8fb945).add("head", rope([[-2.8, 14, 6.2], [0, 13.4, 6.8], [2.8, 14, 6.2]], 0.45, 6, 5), INK, NL);
        both((d, n) => { F.add("th" + n, limb([d * 3, 5, 0], [d * 3.2, 1.8, 0], 1.9, 1.7), GOB).add("th" + n, ell(d * 3.3, 1.3, 1.2, 2.2, 1.4, 3.1), DWOOD); F.add("ua" + n, limb([d * 6.2, 10, 0], [d * 8.2, 5.6, 1.6], 1.6, 1.7), GOB).add("ua" + n, ball(d * 8.3, 5, 1.8, 2), GOB); });
        return F.add("uaR", cyl(-8.3, 5.2, 4.2, 0.9, 0.9, 4, [PI / 2, 0, 0]), 0x4a3222).add("uaR", rbox(-8.3, 5.2, 6, 5, 1.4, 1.4, 0.5), GOLD, SH).add("uaR", plate([[-1.7, 0], [-1.9, 8], [0.6, 13], [1.7, 9], [1.5, 0]], 0.8, [-8.3, 5.2, 6.4], [PI / 2, 0, 0], 0.3), STEEL, SH); } },
    // 花: 根もとが原点。高さ 16 が 1 倍（"m" = 花びら）
    flower: { box: { l: 14, r: 14, u: 27, d: 3 }, make: () => { const F = mk(); F.add("hip", rope([[0, 0, 0], [0.8, 6, 0], [0, 16, 0]], 1.15, 8, 7), 0x3f9a3a).add("hip", ell(-4.6, 4.6, 0.6, 5, 1.2, 2.6, [0, 0, -0.5]), 0x57b84a).add("hip", ell(4.8, 7, 0.4, 5, 1.2, 2.5, [0, 0, 0.5]), 0x4cab42); for (let i = 0; i < 5; i++) { const a = PI / 2 + i / 5 * TAU; F.add("hip", ell(Math.cos(a) * 5, 16.6 + Math.sin(a) * 5, 1, 4, 3.3, 1.7, [0, 0, a]), "m").add("hip", ell(Math.cos(a) * 4, 16.6 + Math.sin(a) * 4, 2.4, 2, 1, 0.5, [0, 0, a]), "m-0.2", NL); } return F.add("hip", ell(0, 16.6, 2.2, 3.1, 3.1, 2), 0xffd23a, SH); } },
    syringe: { box: { l: 20, r: 18, u: 8, d: 8 }, base: () => rx(0.35).multiply(ry(-0.2)), make: () => { const Z = [0, 0, PI / 2]; return mk().add("hip", cyl(-1.5, 0, 0, 3.7, 3.7, 15, Z), 0xe6f2fb, { gloss: 1 }).add("hip", cyl(-2.4, 0, 0.5, 3.35, 3.35, 9, Z), 0xff5fae, { line: false, gloss: 1 }).add("hip", cyl(6.4, 0, 0, 2, 1.4, 2.6, Z), 0xb9c6d6).add("hip", limb([7, 0, 0], [15, 0, 0], 0.5, 0.28), STEEL).add("hip", cyl(-9.4, 0, 0, 5.2, 5.2, 1.2, Z), 0xb9c6d6).add("hip", cyl(-12.4, 0, 0, 1.3, 1.3, 6, Z), "m").add("hip", cyl(-15.6, 0, 0, 4.2, 4.2, 1.6, Z), "m").add("hip", rbox(-1.5, 2.6, 2.6, 13, 0.6, 0.5, 0.2), 0xffffff, { line: false, gloss: 2 }); } },
    cig: { box: { l: 14, r: 9, u: 6, d: 6 }, base: () => rx(0.3).multiply(ry(-0.25)), make: () => { const Z = [0, 0, PI / 2]; return mk().add("hip", cyl(-1.6, 0, 0, 2.1, 2.1, 9.6, Z), WHITE).add("hip", cyl(-8.4, 0, 0, 2.15, 2.15, 4.4, Z), 0xe0913a).add("hip", ring(-6, 0, 0, 2.1, 0.3, [0, PI / 2, 0], 12), GOLD, NL).add("hip", cyl(4, 0, 0, 2, 1.7, 1.8, Z), 0xff6a2a, { gloss: 2, line: false }); } },
    sapling: { box: { l: 18, r: 20, u: 30, d: 5 }, make: () => mk().add("hip", ell(0, 0.6, 0, 10.4, 2.6, 6), 0x8a5f3a).add("hip", ell(-3, 2, 2, 3, 1.4, 2.2), 0xa87848, NL).add("hip", rope([[0, 0, 0], [0.8, 9, 0], [0, 19, 0]], t => 1.8 - 0.6 * t, 8, 8), 0x7aa52e).add("hip", ell(-7, 21, 0, 7.4, 1.7, 4, [0, 0, -0.42]), 0x9fdc42, SH).add("hip", ell(7, 22.6, 0, 7.4, 1.7, 4, [0, 0, 0.42]), 0x86c832, SH).add("hip", spike([0, 18, 0], [0.4, 27, 0], 1.7), 0xb6ea62).add("hip", limb([11, 0, 1], [11, 9, 1], 0.8), WOOD).add("hip", rbox(11, 9.6, 1.4, 8.4, 5.6, 1.4, 0.6), "m") },
    // 木: 根もとが原点。幹の幅 24、てっぺん 128
    tree: { px: 3, box: { l: 46, r: 46, u: 134, d: 7 }, make: () => {
      const F = mk(); F.add("hip", lathe([[0, -1], [17, 0], [13.4, 5], [12, 14], [11.4, 44], [11.6, 70], [14, 86], [0, 88]], 0.86, { seg: 30, pleat: 0.045, folds: 11, top: 200, fade: 40, n: 24 }), 0x8a5a32);
      for (const [a, h] of [[0.5, 20], [-0.7, 34], [0.15, 54], [-0.25, 12], [0.9, 62]]) F.add("hip", rope([[Math.sin(a) * 11.6, h, Math.cos(a) * 10], [Math.sin(a) * 11.9 + 0.8, h + 9, Math.cos(a) * 10.2], [Math.sin(a) * 11.6, h + 17, Math.cos(a) * 10]], 0.6, 6, 5), 0x5f3b20, NL);
      both(d => F.add("hip", spike([d * 9, 6, 3], [d * 19, 0, 6], 4), 0x7d5029)); F.add("hip", ell(3.4, 47, 9.6, 3, 4, 1.4), 0x4a2e1a, NL).add("hip", ring(3.4, 47, 9.9, 3.6, 0.9, null, 14), 0xa06c3e, NL);
      F.add("hip", lathe([[12.2, 35], [13, 38], [12.2, 41]], 0.88, { seg: 24 }), "m").add("hip", spike([5, 38, 10], [9, 27, 12], 2.6, [0, 0, 1], 0.4), "m").add("hip", spike([3, 38, 10.4], [1.4, 28, 12], 2.4, [0, 0, 1], 0.4), "m-0.1");
      const G = [0x3f9f3c, 0x55b847, 0x6fcc52, 0x8fdd66], B = [[0, 98, -6, 27, 0], [-19, 93, 0, 20, 0], [19, 93, 0, 20, 0], [0, 108, 2, 21, 1], [-14, 104, 7, 15, 1], [15, 104, 7, 15, 1], [-26, 90, 7, 11, 1], [27, 90, 6, 11, 1], [-7, 116, 7, 11, 2], [9, 114, 9, 10, 2], [-20, 99, 13, 8, 2], [6, 97, 18, 11, 2], [-8, 91, 17, 10, 1], [20, 95, 15, 8, 2], [-13, 112, 13, 6, 3], [2, 120, 9, 6, 3], [1, 104, 23, 6, 3], [-23, 95, 17, 4.6, 3], [15, 108, 17, 5, 3]];
      B.forEach(([x, y, z, r, c], i) => F.add("hip", ell(x, y, z, r, r * 0.86, r * 0.9, [0, i, 0]), G[c], c > 1 ? NL : {})); for (const [x, y, z] of [[-15, 90, 22], [22, 88, 17], [9, 101, 27], [-22, 105, 15]]) F.add("hip", ball(x, y, z, 3), 0xe8433a, SH); return F; } },
    // カン: "m" = ラベル（最後の 1 発のあとは黄色く点滅）
    can: { box: { l: 14, r: 14, u: 14, d: 14 }, n: 16, base: f => rz(-f / 16 * TAU).multiply(rx(0.42 * Math.sin(f / 16 * TAU + 0.6))).multiply(ry(f / 16 * TAU)), make: () => mk().add("hip", cyl(0, 0, 0, 7, 7, 17), 0xcfd8e4, { gloss: 1 }).add("hip", lathe([[7.05, -5.4], [7.3, -5], [7.3, 4.6], [7.05, 5]], 1, { seg: 20 }), "m", { line: false, gloss: 0.8 }).add("hip", ell(0, 0, 7, 3.2, 3.6, 0.9), WHITE, NL).add("hip", ring(0, 8.4, 0, 6.2, 0.9, [PI / 2, 0, 0], 20), STEEL, SH).add("hip", ring(0, -8.4, 0, 6.2, 0.9, [PI / 2, 0, 0], 20), STEEL, SH).add("hip", ell(0, 8.2, 0, 5.6, 0.5, 5.6), 0x7d8797, NL) },
    // ハンマー: 手が原点、まっすぐ上に柄 54（"m" = 頭の色）
    hammer: { px: 3.4, box: { l: 30, r: 30, u: 74, d: 10 }, base: () => ry(0.35), make: () => { const Z = [0, 0, PI / 2]; return mk().add("hip", limb([0, -6, 0], [0, 44, 0], 2.6, 2.4), WOOD).add("hip", cyl(0, 1, 0, 3.3, 3.3, 13), 0x4a3222).add("hip", ball(0, -7, 0, 3.4), GOLD, SH).add("hip", cyl(0, 54, 0, 13.4, 13.4, 34, Z, 22), "m", SH).add("hip", cyl(-18.4, 54, 0, 14.6, 14.6, 7, Z, 22), "m-0.2", SH).add("hip", cyl(18.4, 54, 0, 14.6, 14.6, 7, Z, 22), "m-0.2", SH).add("hip", ring(-9.4, 54, 0, 13.5, 1.2, [0, PI / 2, 0], 22), GOLD, SH).add("hip", ring(9.4, 54, 0, 13.5, 1.2, [0, PI / 2, 0], 22), GOLD, SH).add("hip", plate([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => { const a = PI / 2 + i * PI / 5, r = i % 2 ? 3 : 7; return [Math.cos(a) * r, Math.sin(a) * r]; }), 1.4, [0, 54, 13.2], null, 0.4), 0xffe27a, SH); } },
    // 傘（キャンピングシェルター）: まん中が原点、前（+x）へふくらむ。高さ 90（"m" = 布の色）
    umbrella: { px: 3.4, box: { l: 34, r: 30, u: 52, d: 52 }, base: () => ry(-0.42), make: () => {
      const F = mk(), N = 12, P = (a, v, k = 1) => { const s = Math.sin(v * PI / 2), sc = 1 - 0.05 * Math.pow(v, 6) * Math.abs(Math.cos(a * N / 2)); return [17 * Math.cos(v * PI / 2) * k, 45 * s * sc * k * Math.sin(a), 45 * s * sc * k * Math.cos(a)]; };
      for (let j = 0; j < N; j++) { const a0 = j / N * TAU; F.add("hip", slab((u, v) => P(a0 + u * TAU / N, 0.02 + v * 0.98), 4, 9, 1), j % 2 ? 0xf3efe2 : "m"); F.add("hip", rope([P(a0, 0.05, 1.01), P(a0, 0.4, 1.015), P(a0, 0.75, 1.012), P(a0, 1, 1.03)], 0.7, 12, 5), 0x3b3a36, NL).add("hip", ball(...P(a0, 1, 1.02), 1.5), GOLD); }
      return F.add("hip", spike([16, 0, 0], [26, 0, 0], 2.6), GOLD, SH).add("hip", ball(17.4, 0, 0, 3), DWOOD).add("hip", limb([14, 0, 0], [-28, 0, 0], 1.5), DWOOD); } },
    // とじた傘（背中）: 石突きが原点、上へ 40
    umbShut: { box: { l: 9, r: 11, u: 50, d: 6 }, make: () => mk().add("hip", spike([0, 3, 0], [0, -5, 0], 1.5), GOLD, SH).add("hip", lathe([[0, 2], [2.4, 4], [4.4, 14], [5.4, 26], [4.2, 34], [1.6, 37], [0, 37.4]], 0.9, { seg: 32, pleat: 0.2, folds: 8, top: 60, fade: 10 }), "m").add("hip", lathe([[5.3, 21], [5.8, 22.6], [5.3, 24]], 0.9, { seg: 18 }), 0xf3efe2).add("hip", limb([0, 36, 0], [0, 43, 0], 1.2), DWOOD).add("hip", rope([[0, 43, 0], [0.6, 47, 0], [4, 47.4, 0], [5, 44, 0]], 1.3, 9, 6), DWOOD) },
    // サメ（スパッタリーの乗り物）: 前が +x。"m" = 背中のインクの帯
    shark: { px: 3.4, box: { l: 58, r: 46, u: 36, d: 22 }, n: 6, base: f => rx(0.2).multiply(ry(-0.32 + 0.1 * Math.sin(f / 6 * TAU))), pose: f => ({ x1: [0, 0.38 * Math.sin(f / 6 * TAU + 1), 0] }), make: () => {
      const F = mk({ piv: { x1: [-24, 0, 0] }, par: {} }), G = 0x5f7896, L = 0xf1f5f9; F.add("hip", lathe([[0, -34], [4.4, -31], [8.6, -20], [12, -4], [12.6, 10], [11.2, 22], [7, 32], [0, 37]], 0.92, { rot: [0, 0, -PI / 2], seg: 26, n: 26 }), G, SH).add("hip", ell(6, -4.6, 0, 28, 8.4, 10), L, NL);
      F.add("hip", plate([[-9, 8], [-17, 28], [-5, 21], [8, 10]], 2.4, [0, 0, 0], null, 1), G).add("hip", plate([[-12.5, 16], [-15, 23], [-9, 20], [-6, 15]], 2.6, [0, 0, 0.2], null, 0.6), "m", NL); both(d => F.add("hip", plate([[8, 0], [-4, -17], [-3, -2]], 1.8, [2, -4, d * 9], [d * -0.75, 0, 0], 0.7), G).add("hip", ell(24, 4.6, d * 8.4, 2.1, 2.6, 1.3, [0, 0, 0]), INK, SH).add("hip", ball(24.8, 5.6, d * 9.5, 0.7), 0xffffff, { line: false, gloss: 2 }));
      for (const x of [9, 12.4, 15.8]) F.add("hip", rope([[x, 5, 10.9], [x - 1.4, 0.6, 11.6], [x, -3.6, 11]], 0.5, 6, 5), 0x3c4f68, NL); F.add("hip", ell(26, -4.4, 2, 8.6, 3.6, 8, [0, 0, 0.16]), 0x7a1f2c, NL); for (let i = 0; i < 6; i++) F.add("hip", spike([19.6 + i * 2.6, -1.6 + i * 0.36, 10.2 - i * 0.62], [20 + i * 2.6, -5, 10 - i * 0.62], 1.25), WHITE, NL);
      F.add("x1", limb([-24, 0, 0], [-37, 0, 0], 5.6, 2.8), G).add("x1", plate([[-34, 0], [-50, 17], [-44, 1], [-49, -13]], 2.2, [0, 0, 0], null, 0.9), G).add("x1", plate([[-43, 8], [-49, 15.5], [-45.6, 6]], 2.4, [0, 0, 0.2], null, 0.5), "m", NL); return F; } },
    // 幽霊: 足もとの中心が原点。"m" = 頭のリボン
    yurei: { box: { l: 23, r: 23, u: 42, d: 5 }, n: 8, base: f => rz(0.05 * Math.sin(f / 8 * TAU)).multiply(ry(0.55)), pose: f => ({ x1: [0, 0.16 * Math.sin(f / 8 * TAU), 0.05 * Math.cos(f / 8 * TAU)], uaR: [-0.9 + 0.2 * Math.sin(f / 8 * TAU), 0, 0], uaL: [-0.9 - 0.2 * Math.sin(f / 8 * TAU), 0, 0] }), make: () => {
      const F = mk({ piv: { x1: [0, 14, 0], uaR: [-10.5, 17, 1], uaL: [10.5, 17, 1] }, par: {} }), W = 0xf6f9ff; F.add("hip", ell(0, 22, 0, 13, 13, 12), W).add("x1", lathe([[12.8, 23], [13.4, 14], [15, 5], [14.4, 1.4], [11, 2.6], [0, 7]], 0.92, { seg: 40, pleat: 0.14, folds: 7, top: 14, fade: 12 }), W);
      both((d, n) => { F.add("hip", ell(d * 4.6, 22.6, 11, 1.9, 3.1, 1.1), INK, NL).add("hip", ell(d * 4.6 + 0.6, 24, 11.9, 0.7, 0.9, 0.4), 0xffffff, { line: false, gloss: 2 }).add("hip", ell(d * 8, 18.6, 9.8, 2, 1.1, 0.6), 0xffb3c4, NL); F.add("ua" + n, limb([d * 10.5, 17, 1], [d * 14, 11.5, 3], 2.8, 2.2), W); });
      F.add("hip", ell(0, 18.4, 11.6, 1.7, 2, 0.8), 0x7a4a6a, NL).add("hip", lathe([[11.4, 28.6], [11.2, 31], [9.2, 32.4]], 0.94, { seg: 26 }), "m"); both(d => F.add("hip", ell(6 + d * 3.6, 32.4 - d * 1.4, 7, 3.6, 2.4, 1.6, [0, 0, d * 0.5 - 0.4]), "m")); return F.add("hip", ball(6, 32.4, 8, 1.6), "m-0.2"); } },
    // インクの塊: "m" = 持ち主の色。半径 22
    ink: { box: { l: 31, r: 31, u: 31, d: 31 }, n: 8, base: f => rz(-f / 8 * TAU), make: () => { const F = mk().add("hip", ball(0, 0, 0, 20), "m", { gloss: 1 }); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + (i % 2) * 0.2, r = 4 + (i * 7 % 5); F.add("hip", ell(Math.cos(a) * 18, Math.sin(a) * 18, (i % 3 - 1) * 5, r + 1.6, r, r, [0, 0, a]), "m", { gloss: 1 }); } return F.add("hip", ball(-7, 8, 17, 4), "m+0.35", { line: false, gloss: 1 }); } },
    // こうもりの羽（吸血鬼）: つけ根が原点、+x へ広がる
    wing: { box: { l: 6, r: 66, u: 34, d: 24 }, make: () => { const F = mk(), T = [[60, 13], [54, -8], [40, -14], [23, -16]], C = [0x2c2338, 0x7f1f33]; F.add("hip", plate([[0, 2], [16, 17], [34, 28], [60, 14], [50, 3], [54, -9], [43, -5], [40, -15], [31, -7], [22, -17], [14, -8], [0, -6]], 1.2, [0, 0, 0], null, 0.5), C[1]); F.add("hip", rope([[0, 0, 1], [16, 16, 1.4], [34, 28, 1.4]], t => 2.6 - t, 10, 7), C[0]).add("hip", spike([34, 27, 1.4], [38, 34, 1.4], 1.6), 0xe9e3ee); for (const [x, y] of T) F.add("hip", rope([[34, 28, 1.4], [(34 + x) / 2 + 2, (28 + y) / 2 + 4, 1.6], [x, y, 1.2]], t => 1.7 - 1.1 * t, 9, 6), C[0]); return F; } },
  };
  for (let c = 0; c < 5; c++) D["dw" + c] = Dw(c);

  // ---------- 絵にしてためる ----------
  const forms = {}, sheets = new Map(), mT = new THREE.Matrix4(), mI = new THREE.Matrix4(), eA = new THREE.Euler(); let dead = false;
  function bonesOf(F, d, fr) {
    const base = d.base ? d.base(fr) : new THREE.Matrix4(), ps = d.pose ? d.pose(fr) : {}, out = new Float32Array(NB * 16), M = new THREE.Matrix4();
    for (let i = 0; i < NB; i++) { const n = BONE[i], r = ps[n]; M.copy(base); if (r === null) M.multiply(mT.makeScale(0.0001, 0.0001, 0.0001)); else if (Array.isArray(r)) { const p = F.pv[n]; M.multiply(mT.makeTranslation(p[0], p[1], p[2])).multiply(mI.makeRotationFromEuler(eA.set(r[0], r[1], r[2]))).multiply(mT.makeTranslation(-p[0], -p[1], -p[2])); } M.toArray(out, i * 16); }
    return out;
  }
  function pic(name, col, fr = 0) {
    if (dead) return null; const key = name + "|" + col; let s = sheets.get(key); if (!s) { if (sheets.size > 90) sheets.clear(); sheets.set(key, s = []); } if (s[fr]) return s[fr];
    const d = D[name], b = d.box, px = d.px || 4, W = Math.round((b.l + b.r) * px), H = Math.round((b.u + b.d) * px), cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    try { const F = forms[name] || (forms[name] = d.make().done()); if (renderTo(cv.getContext("2d"), F, bonesOf(F, d, fr), { main: col, glow: "#38bdf8", line: 1.1 }, b, W, H) === false) return null; } catch (e) { console.error("prop3", name, e); dead = true; return null; }
    return s[fr] = cv;
  }
  const mod = (v, n) => ((Math.floor(v) % n) + n) % n;
  // 原点を (x, y) に置いて描く。f: 左向きなら −1 / rot: 絵を回す / s: 大きさ
  function put(c, name, col, fr, x, y, f = 1, rot = 0, s = 1, sy = s) { const im = pic(name, col, fr); if (!im) return false; const b = D[name].box; c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(s * f, sy); c.imageSmoothingQuality = "high"; c.drawImage(im, -b.l, -b.u, b.l + b.r, b.u + b.d); c.restore(); return true; }
  const own = o => colOf(o) || "#cbd5e1", blink = (now, ms = 120) => Math.floor(now / ms) % 2 === 0, glow = (c, x, y, r, col, a) => { if (window.Fx2 && Fx2.glow) Fx2.glow(c, x, y, r, col, a); };

  const P = {
    D, pic,
    bomb(c, b, now) {
      const hot = b.t > BOMB_FUSE - 30 && Math.floor(b.t / 5) % 2 === 0, q = b.x / BOMB_R * 0.8, fr = mod(q / TAU * 16, 16), a = fr / 16 * TAU; if (hot) glow(c, b.x, b.y, 26, "#ff5a3a", 0.8);
      if (!put(c, "bomb", hot ? "#ff5a4a" : "#343747", fr, b.x, b.y)) return false; const tx = 6.4, ty = -18, X = b.x + tx * Math.cos(a) - ty * Math.sin(a), Y = b.y + tx * Math.sin(a) + ty * Math.cos(a), k = 0.75 + 0.25 * Math.sin(now / 24); glow(c, X, Y, 11 * k, "#ff9a2a", 0.95); glow(c, X, Y, 5 * k, "#fff3b0", 1); return true;
    },
    arrow(c, b) { const d = Math.sign(b.vx) || 1, strong = b.pw >= 1; if (strong) { glow(c, b.x - d * 4, b.y, 17, "#ffb02e", 0.85); glow(c, b.x + d * 5, b.y, 8, "#fff3b0", 0.9); } return put(c, "arrow", strong ? "#ff7a1f" : b.own >= 0 ? own(b.own) : "#e8edf5", 0, b.x, b.y, d); },
    spear: (c, b) => put(c, "spear", "#d93636", 0, b.x, b.y, 1, Math.atan2(b.vy, b.vx)),
    shield: (c, b) => put(c, "shield", own(b.own), mod(b.t * 0.45 / TAU * 16, 16), b.x, b.y),
    cb(c, o, now) {
      const f = o.f, x = o.x + CB_W / 2, col = own(o.own), mx = f > 0 ? o.x + CB_W : o.x; if (!pic("cb", col, o.rl === 0 ? 0 : 1)) return false;
      if (o.g !== undefined ? o.g : o.rl >= 0) { c.save(); c.globalAlpha = 0.16; c.strokeStyle = col; c.lineWidth = 2; c.setLineDash([8, 8]); c.beginPath(); c.moveTo(mx, o.y + 4); c.lineTo(mx + f * CB_RANGE, o.y + 4); c.stroke(); c.restore(); }
      c.save(); if (o.t >= CB_LIFE - CB_BLINK && blink(now)) c.globalAlpha = 0.35; put(c, "cb", col, o.rl === 0 ? 0 : 1, x, o.y + CB_H, f);
      if (o.hp < CB_HP) { c.strokeStyle = "rgba(21,16,12,.8)"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - 6, o.y + 16); c.lineTo(x - 2, o.y + 20); c.lineTo(x - 5, o.y + CB_H); c.stroke(); }
      for (let k = 0; k < CB_HP; k++) { const px = x + (k - (CB_HP - 1) / 2) * 8; c.fillStyle = "#15171c"; c.beginPath(); c.arc(px, o.y - 13, 3.6, 0, TAU); c.fill(); c.fillStyle = k < o.hp ? col : "#5b6270"; c.beginPath(); c.arc(px, o.y - 13, 2.4, 0, TAU); c.fill(); } c.restore(); return true;
    },
    minion(c, m, now) {
      const x = m.x + MN_W / 2, y = m.y + MN_H, col = own(m.own), on = m.a > 0, fr = on ? 8 + Math.min(5, Math.floor(m.a / MN_TOTAL * 6)) : mod(m.x / 3.6 + now / 400, 8); c.save(); if (m.t >= MN_LIFE - 60 && blink(now)) c.globalAlpha = 0.4;
      const ok = put(c, "gob", col, fr, x, y, m.f, 0, 0.86); if (ok && m.a >= MN_ON && m.a <= MN_OFF && window.Fx2 && Fx2.crescent) Fx2.crescent(c, x + m.f * 5, m.y + 10, MN_REACH + 4, m.f, 1.15, "#ffe14a", 1 - (m.a - MN_ON) / (MN_OFF - MN_ON + 3)); c.restore(); return ok;
    },
    flower(c, o, now) {
      const s = o.big ? FLOWER_BIG_SCALE : 1; if (o.air) return put(c, "flower", "#ff6fb0", 0, o.x, o.y - 6 * s, 1, Math.PI + Math.sin(now / 160) * 0.5, s * 0.95);
      const g = Math.min(1, o.t / FLOWER_ARM), on = o.t >= FLOWER_ARM; if (on && o.big) glow(c, o.x, o.y - 15 * s, 20 * s, "#ff9cc8", 0.4); return put(c, "flower", on ? "#ff6fb0" : "#ffd3e4", 0, o.x, o.y + 0.5, 1, Math.sin(now / 300 + o.x) * 0.06, Math.max(0.05, g) * s);
    },
    syringe(c, s, now) { if (!s.air && s.t > SY_LIFE - 120 && Math.floor(now / 120) % 2) return true; c.save(); if (!s.air && s.t < SY_ARM) c.globalAlpha = 0.5; else if (!s.air) glow(c, s.x, s.y - 4, 15, "#ff5fae", 0.35 + 0.15 * Math.sin(now / 200)); const ok = put(c, "syringe", own(s.own), 0, s.x, s.y - 4.6, 1, s.air ? now / 90 : -0.13); c.restore(); return ok; },
    cig(c, o, now) { if (o.t > CIG_LIFE - 120 && Math.floor(now / 120) % 2) return true; if (!put(c, "cig", "#ffffff", 0, o.x, o.y - 2.4)) return false; glow(c, o.x + 4.6, o.y - 2.6, 6 + 1.6 * Math.sin(now / 210), "#ff6a2a", 0.85); if (window.Fx2 && Fx2.smoke) for (let k = 0; k < 3; k++) { const u = (now / 1500 + k / 3 + o.x * 0.013) % 1; Fx2.smoke(c, o.x + 5 + Math.sin(u * 7 + k) * 3 * u, o.y - 5 - u * 22, 2 + 4.5 * u, "#eef1f5", 0.5 * (1 - u)); } return true; },
    tree(c, t, now) {
      const col = own(t.own), life = t.st === 0 ? VG_SAP_LIFE : VG_TREE_LIFE; if (!pic(t.st === 0 ? "sapling" : "tree", col)) return false; c.save(); if (t.st < 2 && t.t > life - 120 && Math.floor(now / 120) % 2) c.globalAlpha = 0.45;
      if (t.st === 0) put(c, "sapling", col, 0, t.x, t.y, 1, Math.sin(now / 420 + t.x) * 0.04, 0.95); else { let r = Math.sin(now / 900 + t.x) * 0.008; if (t.st === 2) { const k = Math.min(1, t.ft / VG_FALL_F); r = t.fd * (Math.PI / 2) * k * k; if (t.ft > VG_FALL_F) c.globalAlpha = Math.max(0, 1 - (t.ft - VG_FALL_F) / 24); } put(c, "tree", col, 0, t.x, t.y, 1, r); }
      c.restore(); return true;
    },
    dwarf(c, d, now) { const f = d.f || 1, air = d.st === 1, fr = air ? 8 + mod(now / 60 / TAU * 16, 16) : d.st === 3 ? mod(now / 60, 8) : mod(d.x / 3.4 + (d.st === 2 ? now / 90 : now / 420), 8); return put(c, "dw" + (d.c | 0), own(d.own), fr, d.x, d.y, f, 0, 0.98); },
    can(c, b, now) {
      const n = Math.round(b.pw || 0), dr = Math.sign(b.vx) || 1, fr = mod(b.t * 0.25 / TAU * 16, 16), hot = n >= CAN_SHOTS && Math.floor(now / 70) % 2; if (hot) glow(c, b.x, b.y, 24, "#ffd23a", 0.9); if (!put(c, "can", hot ? "#ffd23a" : "#e0322e", fr, b.x, b.y, dr)) return false;
      c.save(); c.translate(b.x, b.y); c.scale(dr, 1); c.rotate(fr / 16 * TAU); for (let k = 0; k < Math.min(n, CAN_SHOTS); k++) { const x = -5.4 + (k % 4) * 3.6, y = -3.6 + Math.floor(k / 4) * 7.2; c.fillStyle = "#eef2f7"; c.beginPath(); c.arc(x + 0.4, y + 0.5, 1.7, 0, TAU); c.fill(); c.fillStyle = "#15171c"; c.beginPath(); c.arc(x, y, 1.25, 0, TAU); c.fill(); } c.restore(); return true;
    },
    hammer: (c, x, y, ang, n) => put(c, "hammer", n === 1 ? "#8a94a4" : n === 5 ? "#ffc72e" : "#d5deea", 0, x, y, 1, ang),
    umbrella(c, x, y, f, k, hot, hp) { if (!pic("umbrella", hp !== undefined && hp <= 2 ? "#a3622a" : "#4f9a3a")) return false; if (hot) glow(c, x + f * 6, y, 60, "#ffffff", 0.9); return put(c, "umbrella", hp !== undefined && hp <= 2 ? "#a3622a" : "#4f9a3a", 0, x, y, f, 0, 0.4 + 0.6 * k, 0.3 + 0.7 * k); },
    umbShut: (c, x, y, f, g) => put(c, "umbShut", "#4f9a3a", 0, x, y, f, -f * 0.15, 1, Math.max(0.05, g)),
    shark(c, x, y, f, col, now) { return put(c, "shark", col, mod(now / 70, 6), x, y, f, Math.sin(now / 130) * 0.04, 1.32); },
    yurei: (c, x, y, f, col, now) => put(c, "yurei", col, mod(now / 150, 8), x, y, f, 0, 0.94),
    ybomb: (c, x, y, col, r) => put(c, "bomb", col, 0, x, y, 1, 0, r / 9),
    ink: (c, x, y, col, t, kx, ky) => put(c, "ink", col, mod(t / 90, 8), x, y, 1, 0, kx, ky),
    wing: (c, x, y, sd, a) => put(c, "wing", "#7f1f33", 0, x, y, sd, sd * a),
  };
  // 試合の前（カウント中）に、出ている人が使う小物を少しずつ作っておく
  const USE = { bomber: ["bomb"], archer: ["arrow"], okure: ["flower"], boomer: ["shield"], xbow: ["cb", "arrow"], gobg: ["gob", "spear"], yaku: ["syringe"], yani: ["cig"], gambler: ["hammer"], splat: ["shark", "ink"], camp: ["umbrella", "umbShut"], villager: ["sapling", "tree"], kobito: ["dw0", "dw1", "dw2", "dw3", "dw4"], gunman: ["can"], vamp: ["wing"] };
  const COLS = { bomb: "#343747", flower: "#ff6fb0", cig: "#ffffff", hammer: "#d5deea", umbrella: "#4f9a3a", umbShut: "#4f9a3a", can: "#e0322e", wing: "#7f1f33", spear: "#d93636" }; let todo = [], sig = "";
  const MORE = { bomber: [["bomb", "#ff5a4a"]], archer: [["arrow", "#ff7a1f"]], okure: [["flower", "#ffd3e4"]], gambler: [["hammer", "#8a94a4"], ["hammer", "#ffc72e"]], camp: [["umbrella", "#a3622a"]], gunman: [["can", "#ffd23a"]] };   // 色ちがい（爆発の前・強い矢など）
  P.prep = (left) => {
    if (dead) return; const s = game.p.map((p, i) => p && p.c ? p.ch + colOf(i) : "").join(); if (s !== sig) { sig = s; todo = []; game.p.forEach((p, i) => { if (p && p.c) for (const n of USE[(CHARS[p.ch] || {}).id] || []) for (let f = 0; f < (D[n].n || 1); f++) todo.push([n, COLS[n] || own(i), f]); }); for (const p of game.p) if (p && p.c) for (const [n, c] of MORE[(CHARS[p.ch] || {}).id] || []) for (let f = 0; f < (D[n].n || 1); f++) todo.push([n, c, f]);
      game.p.forEach((p, i) => { if (p && p.c) for (let f = 0; f < 8; f++) todo.push(["yurei", own(i), f]); }); todo.push(["bomb", "#5a2fb0", 0], ["bomb", "#f4efff", 0]); }
    while (todo.length && left()) pic(...todo.shift());
  };
  return P;
}

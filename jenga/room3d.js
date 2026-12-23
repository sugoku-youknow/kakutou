// ジェンガの背景「夜のおもちゃ部屋」（2026-12-22）。塔もキャラもテーブルの上のおもちゃ、という大きさで、まわりに部屋を置く。
// ・スマホで重くならないよう、形は色つきで 1 つにまとめて描く（描く回数は全部で 9 回くらい・影なし・読みこむ絵なし）
// ・塔（明るい木の色）が見やすいよう、壁は紺、家具は少し暗めにしてある
// ・読めなかったときは、index.html 側でこれまでの暗い背景のまま遊べる
import * as THREE from "three";

const R = 37, FL = -15, CE = 40;            // 壁までの距離・床の高さ・壁の上のはし（テーブルの上が 0）
export const BG = 0x171b38;                 // 天井の色（いちばん奥の色）

// 色つきの形をためて 1 つにする入れ物
function bag() {
  const P = [], N = [], C = [], U = [], c = new THREE.Color();
  return {
    add(geo, color, m) {
      const g = geo.index ? geo.toNonIndexed() : geo; if (m) g.applyMatrix4(m);
      const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; c.set(color);
      for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.r, c.g, c.b); U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); }
    },
    mesh(mat) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
      const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; return m;
    },
  };
}
function canvasTex(w, h, draw, rep) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
const starShape = (r, k = 0.45, n = 5) => { const s = new THREE.Shape(); for (let i = 0; i < n * 2; i++) { const a = Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r * k : r; s[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q); } s.closePath(); return s; };
const heartShape = r => { const s = new THREE.Shape(); s.moveTo(0, -r); s.bezierCurveTo(-r * 1.6, r * 0.1, -r * 0.9, r * 1.2, 0, r * 0.4); s.bezierCurveTo(r * 0.9, r * 1.2, r * 1.6, r * 0.1, 0, -r); return s; };
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function buildRoom() {
  const solid = bag(), glow = bag(), halo = bag(), bulbs = [bag(), bag()], rnd = rng(20261222), group = new THREE.Group();

  // 壁ぎわの場所。th = 向き。x = 右、y = 上、z = 部屋の内側へ
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  const spot = (th, r = R) => {
    const base = new THREE.Matrix4().makeBasis(new THREE.Vector3(-Math.cos(th), 0, Math.sin(th)), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-Math.sin(th), 0, -Math.cos(th))).setPosition(Math.sin(th) * r, 0, Math.cos(th) * r);
    const put = (geo, c, x, y, z, o = {}) => { M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(o.rx || 0, o.ry || 0, o.rz || 0)), new THREE.Vector3(...(o.s || [1, 1, 1]))).premultiply(base); (o.to || solid).add(geo, c, M); };
    return {
      put,
      box: (w, h, d, c, x, y, z, o) => put(new THREE.BoxGeometry(w, h, d), c, x, y, z, o),
      cyl: (a, b, h, c, x, y, z, o) => put(new THREE.CylinderGeometry(a, b, h, (o && o.n) || 16), c, x, y, z, o),
      ball: (r, c, x, y, z, o) => put(new THREE.SphereGeometry(r, r < 0.7 ? 8 : 12, r < 0.7 ? 6 : 8), c, x, y, z, o),
      flat: (sh, c, x, y, z, o) => put(new THREE.ShapeGeometry(sh, 8), c, x, y, z, o),
      halo: (r, c, x, y, z) => put(new THREE.PlaneGeometry(r * 2, r * 2), c, x, y, z, { to: halo }),
    };
  };

  // 夜の窓: 月・星・家の明かり、カーテン
  function windowAt(th, curtain, moon) {
    const s = spot(th), W = 14, H = 17, cy = 5.5;
    const sky = new THREE.PlaneGeometry(W, H, 1, 4); s.put(sky, 0x2a4390, 0, cy, 0.5, { to: glow });
    s.box(W, 4, 0.1, 0x3f5cae, 0, cy - H / 2 + 2, 0.55, { to: glow });
    if (moon) { s.put(new THREE.CircleGeometry(2.1, 28), 0xfff1bf, 3.2, cy + 4.2, 0.7, { to: glow }); s.put(new THREE.CircleGeometry(0.42, 12), 0xf0d998, 2.6, cy + 4.7, 0.75, { to: glow }); s.put(new THREE.CircleGeometry(0.3, 12), 0xf0d998, 3.9, cy + 3.5, 0.75, { to: glow }); s.halo(6, 0x6a6238, 3.2, cy + 4.2, 1.2); }
    else { s.flat(starShape(1.2), 0xfff1bf, -3, cy + 5, 0.7, { to: glow, rz: 0.2 }); s.halo(3.4, 0x5a5230, -3, cy + 5, 1.2); }
    for (let i = 0; i < 16; i++) s.flat(starShape(0.16 + rnd() * 0.2, 0.35, 4), 0xdfe8ff, (rnd() - 0.5) * (W - 1.6), cy - 2 + rnd() * (H / 2 + 1), 0.65, { to: glow });
    for (let x = -W / 2 + 1.2; x < W / 2 - 1; ) { const w = 1.8 + rnd() * 1.4, h = 2 + rnd() * 3, bx = Math.min(x + w / 2, W / 2 - w / 2), by = cy - H / 2; s.box(w, h, 0.1, 0x18224c, bx, by + h / 2, 0.75, { to: glow }); s.put(new THREE.ConeGeometry(w * 0.72, 1.1, 4), 0x18224c, bx, by + h + 0.5, 0.75, { to: glow, ry: Math.PI / 4, s: [1, 1, 0.1] }); for (let k = 0; k < 2; k++) if (rnd() < 0.8) s.box(0.42, 0.5, 0.1, 0xffcf6b, bx + (k - 0.5) * w * 0.45, by + h * 0.55, 0.85, { to: glow }); x += w + 0.1; }
    for (const [w, h, x, y] of [[W + 1.6, 1, 0, cy + H / 2], [W + 3, 1, 0, cy - H / 2 - 0.2], [1, H, -W / 2, cy], [1, H, W / 2, cy], [0.5, H, 0, cy], [W, 0.5, 0, cy + 0.5]]) s.box(w, h, 1.2, 0xd8cfe6, x, y, 1);
    s.cyl(0.25, 0.25, W + 9, 0xc79a5a, 0, cy + H / 2 + 1.5, 2.4, { rz: Math.PI / 2, n: 8 }); for (const d of [-1, 1]) { s.ball(0.6, 0xc79a5a, d * (W / 2 + 4.6), cy + H / 2 + 1.5, 2.4); for (let k = 0; k < 5; k++) s.cyl(0.62, 0.75, H + 3, k % 2 ? curtain[0] : curtain[1], d * (W / 2 + 0.1 + k * 0.95), cy - 0.2, 2.2, { n: 8 }); s.box(5.2, 0.7, 1.9, 0xf2c14e, d * (W / 2 + 2), cy - 3, 2.2); }
    // 窓台の小さな鉢
    s.cyl(0.9, 0.65, 1.3, 0xc56a4a, -3.6, cy - H / 2 + 1, 2); s.ball(1.05, 0x5fa46a, -3.6, cy - H / 2 + 2.4, 2, { s: [1, 1.2, 1] }); s.ball(0.35, 0xff9ab5, -3.6, cy - H / 2 + 3.7, 2);
  }
  // 本だな（上の段に本とおもちゃ、いちばん上にくまと地球儀）
  function shelfAt(th, wood, seed) {
    const s = spot(th), r = rng(seed), W = 16, top = 7.5, cols = [0xe0566b, 0xf2a53c, 0xf4d35e, 0x5bb98c, 0x4a9fd8, 0x8d78d6, 0xf08fb2, 0xe9e2d0];
    s.box(W, top - FL, 0.4, 0x3a2c40, 0, (top + FL) / 2, 0.4); for (const d of [-1, 1]) s.box(0.8, top - FL, 4.4, wood, d * W / 2, (top + FL) / 2, 2.2);
    for (const y of [top, 1.7, -4.1, -9.9]) s.box(W + 0.8, 0.7, 4.6, wood, 0, y, 2.3);
    for (const y of [2.05, -3.75]) for (let x = -W / 2 + 0.7; x < W / 2 - 1.4; ) {
      if (r() < 0.16) { const c = cols[Math.floor(r() * 8)]; s.ball(1.15, c, x + 1.3, y + 1.15, 2.6); s.put(new THREE.TorusGeometry(1.16, 0.16, 6, 18), 0xfff4e0, x + 1.3, y + 1.15, 2.6, { rx: 1.2 }); x += 2.7; continue; }
      const w = 0.6 + r() * 0.6, h = 3.2 + r() * 1.3, c = cols[Math.floor(r() * 8)], t = r() < 0.12 ? 0.16 : 0; s.box(w, h, 2.6, c, x + w / 2 + t, y + h / 2, 2.4, { rz: t }); s.box(w * 0.98, 0.35, 2.64, 0xfff4e0, x + w / 2 + t, y + h * 0.72, 2.4, { rz: t }); x += w + 0.07 + t * 3;
    }
    // くま
    const b = 0xc08a5a, l = 0xf0d3ac, y0 = top + 0.35; s.ball(1.8, b, -4, y0 + 1.7, 2.4, { s: [1, 1.05, 0.9] }); s.ball(1.1, l, -4, y0 + 1.6, 3.2, { s: [1, 1, 0.8] }); s.ball(1.5, b, -4, y0 + 4.3, 2.4); s.ball(0.7, l, -4, y0 + 3.95, 3.6); s.ball(0.24, 0x3a2620, -4, y0 + 4.2, 4.2);
    for (const d of [-1, 1]) { s.ball(0.62, b, -4 + d * 1.2, y0 + 5.5, 2.3); s.ball(0.7, b, -4 + d * 1.9, y0 + 2.2, 2.9, { s: [0.8, 1.3, 0.8] }); s.ball(0.8, b, -4 + d * 1.2, y0 + 0.6, 3.5); s.ball(0.17, 0x2a1a16, -4 + d * 0.55, y0 + 4.65, 3.75); }
    // 地球儀
    s.cyl(1.2, 1.4, 0.4, 0x8a5a34, 4, y0 + 0.2, 2.4); s.cyl(0.2, 0.2, 1.2, 0x8a5a34, 4, y0 + 0.9, 2.4, { n: 8 }); s.ball(1.9, 0x4a9fd8, 4, y0 + 3.2, 2.4); s.ball(1.15, 0x67b56f, 4.7, y0 + 3.7, 3.35, { s: [1, 0.8, 0.6] }); s.ball(0.8, 0x67b56f, 3, y0 + 2.6, 3.55, { s: [1, 1.1, 0.5] }); s.put(new THREE.TorusGeometry(2.15, 0.14, 6, 24), 0xd9a441, 4, y0 + 3.2, 2.4, { rz: 0.4 });
  }
  // 額の絵 3 まい
  function picturesAt(th, dy = 0) {
    const s = spot(th), fr = (x, y, w, h, c, bg) => { s.box(w, h, 0.6, c, x, y, 0.5); s.box(w - 1, h - 1, 0.1, bg, x, y, 0.86); };
    fr(-5.4, 6 + dy, 7, 7, 0xe0b265, 0x3f7fb5); s.flat(starShape(2.3), 0xffd95e, -5.4, 5.9 + dy, 0.95); for (const d of [-1, 1]) s.put(new THREE.CircleGeometry(0.2, 10), 0x4a2e14, -5.4 + d * 0.5, 6.1 + dy, 1);
    fr(2.4, 8.6 + dy, 5.6, 5.6, 0xf3e8dc, 0xe98aa6); s.flat(heartShape(1.4), 0xfff4f0, 2.4, 8.6 + dy, 0.95);
    fr(4.6, 1.8 + dy, 8, 6, 0x8fc7a0, 0xf6e7c4); s.put(new THREE.CircleGeometry(1.7, 24), 0xf29f4b, 4.6, 1.6 + dy, 0.95); for (const d of [-1, 1]) { s.put(new THREE.CircleGeometry(0.85, 3), 0xf29f4b, 4.6 + d * 1.1, 3.1 + dy, 0.94, { rz: Math.PI / 2 }); s.put(new THREE.CircleGeometry(0.2, 10), 0x4a2e14, 4.6 + d * 0.65, 1.8 + dy, 1); } s.put(new THREE.CircleGeometry(0.17, 10), 0xe0566b, 4.6, 1.3 + dy, 1);
  }
  // 植木
  function plantAt(th, x, k = 1) {
    const s = spot(th), y = FL; s.cyl(2.6 * k, 1.9 * k, 5 * k, 0xe9d9c4, x, y + 2.5 * k, 4); s.cyl(2.7 * k, 2.7 * k, 0.8 * k, 0xd98f6b, x, y + 4.8 * k, 4); s.cyl(0.35, 0.45, 8 * k, 0x7a5636, x, y + 8 * k, 4, { n: 8 });
    for (let i = 0; i < 13; i++) { const a = i * 2.4, q = (1.2 + (i % 4) * 0.8) * k; s.ball(1.75 * k, i % 3 ? 0x4e9a63 : 0x6dba78, x + Math.cos(a) * q, y + (11 + i * 0.6) * k, 4 + Math.sin(a) * q * 0.7, { s: [1, 0.5, 0.75], rz: Math.cos(a) * -0.6, ry: a }); }
  }
  // おもちゃのロケットと、つるした星（土星つき）
  function rocketAt(th) {
    const s = spot(th), y = FL + 1; const pf = [[0, 0], [2.6, 0], [3.7, 4], [4, 9], [3.5, 14], [2.2, 18.5], [0.2, 22]].map(q => new THREE.Vector2(...q));
    s.put(new THREE.LatheGeometry(pf, 20), 0xf4ecdf, 0, y, 5); s.put(new THREE.LatheGeometry([[3.55, 14], [2.25, 18.5], [0.2, 22.2]].map(q => new THREE.Vector2(q[0] + 0.05, q[1])), 20), 0xe0566b, 0, y, 5); s.cyl(4.05, 4.02, 1.1, 0x4a9fd8, 0, y + 6.8, 5, { n: 20 });
    s.put(new THREE.TorusGeometry(1.5, 0.35, 8, 22), 0xf2c14e, 0, y + 11.2, 9.1); s.put(new THREE.CircleGeometry(1.45, 22), 0x9fe0ff, 0, y + 11.2, 9.3, { to: glow }); s.put(new THREE.CylinderGeometry(1.5, 1.5, 1.4, 22, 1, true), 0xf2c14e, 0, y + 11.2, 8.6, { rx: Math.PI / 2 }); for (const a of [0.6, 2.54, -1.57]) s.box(3.4, 6, 0.6, 0xe0566b, Math.cos(a) * 4.4, y + 2.6, 5 + Math.sin(a) * 4.4, { ry: -a, rz: 0 });
    const hang = (x, py, z, r, c, ring) => { s.cyl(0.05, 0.05, CE - py, 0x8a86b4, x, (CE + py) / 2, z, { n: 5 }); s.ball(r, c, x, py, z); if (ring) s.put(new THREE.TorusGeometry(r * 1.6, 0.22, 6, 28), 0xf6e2a8, x, py, z, { rx: 1.25, ry: 0.3, s: [1, 1, 0.5] }); };
    hang(-8, 9, 7, 1.9, 0xf2a53c, true); hang(8.4, 5.5, 6, 1.4, 0x5bb98c); hang(6.6, 12, 8, 1, 0xf08fb2);
  }
  // 三角テント（中に明かり）
  function tentAt(th) {
    const s = spot(th), H = 23, r = 9; for (let i = 0; i < 8; i++) { const g = new THREE.CylinderGeometry(0.5, r, H, 1, 1, true, i * Math.PI / 4 + Math.PI / 8, Math.PI / 4); s.put(g, i % 2 ? 0xf6e3c8 : 0xe98aa6, 0, FL + H / 2, 8); }
    const d = new THREE.Shape(); d.moveTo(-3.3, 0); d.lineTo(3.3, 0); d.lineTo(0, 20.5); d.closePath(); s.flat(d, 0xffc873, 0, FL, 8 + r * 0.97, { to: glow, rx: -0.355 }); s.halo(9, 0x5a3c14, 0, FL + 12, 14.5);
    for (const a of [0, 2.1, 4.2]) s.cyl(0.22, 0.22, 6, 0xb98450, Math.cos(a) * 0.7, FL + H + 1.6, 8 + Math.sin(a) * 0.7, { rz: -Math.cos(a) * 0.35, rx: Math.sin(a) * 0.35, n: 6 });
    s.cyl(2.6, 3, 1.6, 0x8d78d6, 8.8, FL + 0.8, 9); s.ball(2.3, 0xf2c14e, 8.6, FL + 3.6, 9);
  }
  // 大きなつみきのお城
  function castleAt(th) {
    const s = spot(th), y = FL, c = [0xe0566b, 0x4a9fd8, 0xf4c84a, 0x5bb98c, 0xf08fb2, 0x8d78d6];
    s.box(5, 9, 5, c[1], -6, y + 4.5, 4); s.box(5, 9, 5, c[3], 6, y + 4.5, 4); s.box(17, 3, 5, c[2], 0, y + 10.5, 4); s.cyl(2.4, 2.4, 6, c[0], -6, y + 15, 4, { n: 20 }); s.box(4.6, 6, 4.6, c[4], 6, y + 15, 4); s.box(5, 4, 4.6, c[5], 0, y + 14, 4);
    s.put(new THREE.ConeGeometry(3.2, 4.4, 20), c[2], -6, y + 20.2, 4); s.put(new THREE.ConeGeometry(3.7, 4.4, 4), c[1], 6, y + 20.2, 4, { ry: Math.PI / 4 }); s.ball(1.7, c[0], 0, y + 17.6, 4); s.put(new THREE.ExtrudeGeometry(starShape(1.2), { depth: 0.5, bevelEnabled: false }), 0xffd95e, 0, y + 20.3, 3.8);
    for (const x of [-6, 6]) s.box(1.5, 2.2, 0.2, 0xffd58a, x, y + 15, 6.45, { to: glow });
  }
  // ひじかけいすと、立てる明かり、かべの時計
  function lampAt(th) {
    const s = spot(th), y = FL; s.box(9, 3.4, 7, 0x4f7fa8, -3, y + 3.4, 6); s.box(9, 9, 2.4, 0x5b8fbb, -3, y + 7.5, 3.4, { rx: -0.12 }); for (const d of [-1, 1]) { s.box(2, 6, 7.4, 0x5b8fbb, -3 + d * 4.9, y + 4, 6); s.cyl(1.05, 1.05, 7.4, 0x6ea3cf, -3 + d * 4.9, y + 7, 6, { rx: Math.PI / 2 }); }
    s.box(4.4, 4.4, 1.3, 0xf2c14e, -3.4, y + 7.6, 6.2, { rx: -0.3, rz: 0.2 });
    s.cyl(1.9, 2.1, 0.6, 0x8a5a34, 6.6, y + 0.3, 5); s.cyl(0.25, 0.25, 19, 0xc79a5a, 6.6, y + 9.5, 5, { n: 8 }); s.put(new THREE.CylinderGeometry(1.9, 3.4, 4.6, 20, 1, true), 0xffd993, 6.6, y + 20.6, 5, { to: glow }); s.halo(11, 0x6b4a1c, 6.6, y + 20.4, 8.6);
    s.cyl(3, 3, 0.7, 0xe0b265, -4, 9.4, 0.6, { rx: Math.PI / 2, n: 28 }); s.put(new THREE.CircleGeometry(2.5, 28), 0xfff6e6, -4, 9.4, 1); for (let i = 0; i < 12; i++) s.put(new THREE.CircleGeometry(i % 3 ? 0.12 : 0.24, 8), 0x7a5a44, -4 + Math.sin(i * Math.PI / 6) * 2.05, 9.4 + Math.cos(i * Math.PI / 6) * 2.05, 1.05); s.box(0.25, 1.5, 0.1, 0x4a2e14, -4.35, 9.95, 1.1, { rz: 0.6 }); s.box(0.2, 2, 0.1, 0x4a2e14, -3.3, 9.9, 1.12, { rz: -1 });
  }

  // 10 か所にならべる（どの向きから遊んでも、うしろに何か見えるように）
  const A = Math.PI * 2 / 10, at = i => 0.65 + Math.PI + i * A;   // i = 0 が、はじめの視点の正面
  shelfAt(at(0), 0xa9744a, 5); windowAt(at(1), [0xc9587a, 0xe07a98], true); castleAt(at(2)); picturesAt(at(3)); plantAt(at(3), -8.5); rocketAt(at(4));
  windowAt(at(5), [0x3f8f9c, 0x59b0b8], false); lampAt(at(6)); shelfAt(at(7), 0x7d6fb0, 23); tentAt(at(8)); picturesAt(at(9), 1); plantAt(at(9), 9, 0.9);

  // 電球のかざりを、ぐるっと 1 周
  const SW = 20, bc = [0xff8a7a, 0xffd86b, 0x8fe3a4, 0x86cbff, 0xf5a3e0], wy = (k, u) => 17.2 - 3.4 * Math.sin(Math.PI * u) - (k % 2) * 0.5; let n = 0;
  for (let k = 0; k < SW; k++) for (let j = 0; j < 7; j++) {
    const a0 = (k + j / 7) * Math.PI * 2 / SW, a1 = (k + (j + 1) / 7) * Math.PI * 2 / SW, r = R - 4.2, p = new THREE.Vector3(Math.sin(a0) * r, wy(k, j / 7), Math.cos(a0) * r), q = new THREE.Vector3(Math.sin(a1) * r, j === 6 ? wy(k + 1, 0) : wy(k, (j + 1) / 7), Math.cos(a1) * r);
    const d = q.clone().sub(p), len = d.length(); solid.add(new THREE.CylinderGeometry(0.07, 0.07, len, 3, 1, true), 0x565b8c, new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(len)), new THREE.Vector3(1, 1, 1)));
    const s = spot(a0, r), c = bc[n % 5], g = bulbs[n % 2]; s.cyl(0.2, 0.2, 0.4, 0x565b8c, 0, p.y - 0.3, 0, { n: 6 }); s.put(new THREE.SphereGeometry(0.48, 8, 6), c, 0, p.y - 0.85, 0, { to: g, s: [1, 1.25, 1] }); const h = new THREE.Color(c).multiplyScalar(0.28); s.put(new THREE.PlaneGeometry(4, 4), h, 0, p.y - 0.85, 0.3, { to: halo }); n++;
  }
  // 天井の光る星
  for (let i = 0; i < 46; i++) { const a = rnd() * Math.PI * 2, s = spot(a, R - 0.5); s.flat(starShape(0.35 + rnd() * 0.45, 0.45), 0x6f79b8, 0, 21 + rnd() * 17, 0, { to: glow, rz: rnd() * 2 }); }
  // こしの高さの木のかざりと、テーブルの足
  const ring = (y, h, r, c) => { const g = new THREE.CylinderGeometry(r, r, h, 60, 1, true); g.scale(-1, 1, 1); g.computeVertexNormals(); solid.add(g, c, new THREE.Matrix4().makeTranslation(0, y, 0)); };
  ring(-4.6, 0.8, R - 0.5, 0x9c8fc4); ring(-5.4, 0.8, R - 0.35, 0x5e5590); ring(FL + 0.8, 1.6, R - 0.4, 0x5e5590);
  solid.add(new THREE.CylinderGeometry(2.4, 3.6, 13, 20), 0x5a3d28, new THREE.Matrix4().makeTranslation(0, -7.2, 0)); solid.add(new THREE.CylinderGeometry(6.5, 7, 1.2, 28), 0x4a3222, new THREE.Matrix4().makeTranslation(0, FL + 0.6, 0));

  // テーブルのはしの小物（低いものだけ。塔が見える高さをじゃましない）
  const T = (a, r) => { const s = spot(a, r); return s; };
  { const s = T(at(1) + 0.18, 13); s.cyl(1.5, 1.3, 2.7, 0xf4ecdf, 0, 1.35, 0, { n: 24 }); s.put(new THREE.CircleGeometry(1.32, 24), 0x7a4a2c, 0, 2.72, 0, { rx: -Math.PI / 2 }); s.put(new THREE.TorusGeometry(0.75, 0.2, 8, 18), 0xf4ecdf, 1.6, 1.4, 0); s.cyl(1.54, 1.5, 0.5, 0xe0566b, 0, 1.6, 0, { n: 24 }); for (const [x, z] of [[-0.4, 0.2], [0.45, -0.3]]) s.box(0.6, 0.35, 0.6, 0xfff6ee, x, 2.8, z, { ry: x }); }
  { const s = T(at(9) - 0.1, 12.6); s.cyl(2.1, 1.6, 0.3, 0xdfe9f2, 0, 0.15, 0, { n: 28 }); for (const [x, y, z] of [[-0.7, 0.45, 0.3], [0.8, 0.45, 0.4], [0.1, 0.45, -0.8], [0.1, 0.8, 0.1]]) { s.cyl(0.8, 0.8, 0.32, 0xd9a05e, x, y, z, { n: 18 }); for (let i = 0; i < 4; i++) s.ball(0.12, 0x5a3522, x + Math.cos(i * 1.7) * 0.42, y + 0.18, z + Math.sin(i * 1.7) * 0.42); } }
  { const s = T(at(4) + 0.1, 12.8); [0xe0566b, 0x4a9fd8, 0xf4c84a].forEach((c, i) => { s.cyl(0.24, 0.24, 3, c, i * 0.7 - 0.7, 0.24, i * 0.25, { rz: Math.PI / 2, ry: 0.5 + i * 0.35, n: 8 }); }); s.box(1.1, 1.1, 1.1, 0xfff6ee, 2.4, 0.55, -0.4, { ry: 0.5 }); s.ball(0.16, 0xe0566b, 2.4, 1.1, -0.4, { s: [1, 0.3, 1] }); }
  { const s = T(at(6) + 0.15, 12.9); [[0, 0, 0x8d78d6], [1.2, 0.5, 0x5bb98c], [0.5, -0.9, 0xf2a53c], [-1.1, 0.6, 0x4a9fd8]].forEach(([x, z, c]) => s.ball(0.5, c, x, 0.5, z)); }

  // かべ（星もよう）と床（板とまるいじゅうたん）
  const wallG = new THREE.CylinderGeometry(R, R, CE - FL, 60, 8, true); wallG.translate(0, (CE + FL) / 2, 0);
  { const p = wallG.attributes.position, col = [], lo = new THREE.Color(0x4a5296), hi = new THREE.Color(BG), c = new THREE.Color(); for (let i = 0; i < p.count; i++) { c.copy(lo).lerp(hi, Math.min(1, Math.max(0, (p.getY(i) - 6) / 28))); if (p.getY(i) < -5) c.multiplyScalar(0.85); col.push(c.r, c.g, c.b); } wallG.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); }
  const wallT = canvasTex(256, 256, (g, w) => {
    g.fillStyle = "#b8b8b8"; g.fillRect(0, 0, w, w); const st = (x, y, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; g[i ? "lineTo" : "moveTo"](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); };
    g.fillStyle = "#f2f2f2"; st(64, 66, 15); st(192, 194, 15); g.fillStyle = "#d4d4d4"; for (const [x, y] of [[192, 64], [64, 192]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
  }, [26, 6]);
  const wall = new THREE.Mesh(wallG, new THREE.MeshBasicMaterial({ map: wallT, vertexColors: true, side: THREE.BackSide, fog: false }));
  const floorT = canvasTex(512, 512, (g, w) => {
    g.fillStyle = "#4a352b"; g.fillRect(0, 0, w, w); for (let y = 0; y < w; y += 22) { g.fillStyle = `rgba(${y % 44 ? "255,220,180" : "0,0,0"},.07)`; g.fillRect(0, y, w, 22); g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(0, y, w, 1.5); for (let x = (y * 7) % 160; x < w; x += 160) g.fillRect(x, y, 1.5, 22); }
    for (const [r, c] of [[196, "#8d5a78"], [186, "#d9a7b8"], [170, "#5d6aa8"], [140, "#e6d3b0"], [128, "#5d6aa8"], [70, "#d9a7b8"]]) { g.fillStyle = c; g.beginPath(); g.arc(w / 2, w / 2, r, 0, 7); g.fill(); }
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 48), new THREE.MeshBasicMaterial({ map: floorT, color: 0x9a94b4, fog: false })); floor.rotation.x = -Math.PI / 2; floor.position.y = FL;

  const haloT = canvasTex(64, 64, (g, w) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, "#fff"); q.addColorStop(0.35, "#777"); q.addColorStop(1, "#000"); g.fillStyle = q; g.fillRect(0, 0, w, w); });
  const bm = [0, 1].map(() => new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  const hm = halo.mesh(new THREE.MeshBasicMaterial({ map: haloT, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); hm.renderOrder = -1;
  // 家具は少し暗く、青みをつける（夜の部屋。塔より目立たないように）
  group.add(wall, floor, solid.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, color: 0x8f8fb0, side: THREE.DoubleSide, fog: false })), glow.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })), bulbs[0].mesh(bm[0]), bulbs[1].mesh(bm[1]), hm);

  // テーブルの天板: 木の板に、まるいフェルトのマット
  const tableT = canvasTex(1024, 1024, (g, w) => {
    const r = rng(7); g.fillStyle = "#7d5637"; g.fillRect(0, 0, w, w);
    for (let y = 0; y < w; y += 128) { g.fillStyle = `rgba(${r() < 0.5 ? "255,205,150" : "40,15,5"},${0.05 + r() * 0.08})`; g.fillRect(0, y, w, 128); for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(48,24,10,${0.05 + r() * 0.12})`; g.lineWidth = 0.8 + r() * 2.4; g.beginPath(); let q = y + r() * 128; g.moveTo(0, q); for (let x = 0; x <= w; x += 64) { q += (r() - 0.5) * 7; g.lineTo(x, Math.min(y + 126, Math.max(y + 2, q))); } g.stroke(); } g.fillStyle = "rgba(30,14,6,.45)"; g.fillRect(0, y, w, 3); }
    const c = w / 2, u = w / 30, disc = (q, f) => { g.fillStyle = f; g.beginPath(); g.arc(c, c, q * u, 0, 7); g.fill(); };
    disc(9.75, "rgba(20,8,4,.35)"); disc(9.6, "#e3cfa6"); disc(9.3, "#2f6f73"); for (let i = 0; i < 1500; i++) { const a = r() * 7, q = Math.sqrt(r()) * 9.2 * u; g.fillStyle = r() < 0.5 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.07)"; g.fillRect(c + Math.cos(a) * q, c + Math.sin(a) * q, 3, 3); }
    g.strokeStyle = "#e3cfa6"; g.lineWidth = 3.5; g.setLineDash([15, 11]); g.beginPath(); g.arc(c, c, 8.6 * u, 0, 7); g.stroke();
  });
  tableT.anisotropy = 8;
  const top = new THREE.MeshStandardMaterial({ map: tableT, roughness: 0.92 }), side = new THREE.MeshStandardMaterial({ color: 0x6b4529, roughness: 0.9 });

  const cw = new THREE.Color();
  return {
    group, tableMat: [side, top, side],
    // 電球を、半分ずつゆっくり明るくしたり暗くしたりする
    tick(t) { for (const k of [0, 1]) bm[k].color.copy(cw.setScalar(0.78 + 0.22 * Math.sin(t * 1.6 + k * Math.PI))); },
  };
}

// 自動で作ったファイル。直すときは race/chars3d.js（形）か _mockup/jenga-chars-add.js（表情・しぐさ）を直して _mockup/make_jenga_chars.py を実行
// 障害物レース（仮）: アバター25体の3Dモデル（2026-12-22。見る: _mockup/run-chars.html）
// 座標: 1 = もとの絵(160×160)の 1px。足もとが y=0、前が +z。最後に 1/100 して約 1.3〜1.5 m
import * as THREE from "three";
const U = 0.01, LINE = 0x3b3029, INK = 0x1c1a19;
export const OUTLINE = { value: 0.015 };
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- 形 ----------
const segOf = r => r > 30 ? 24 : r > 16 ? 18 : r > 7 ? 12 : r > 3 ? 8 : 6;
const ell = (x, y, z, rx, ry, rz, rot) => { const q = segOf(Math.max(rx, ry, rz)), g = new THREE.SphereGeometry(1, q, Math.max(4, Math.round(q * 0.66))); g.scale(rx, ry, rz); if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))); g.translate(x, y, z); return g; };
const smooth = (pts, n = 28) => new THREE.CatmullRomCurve3(pts.map(p => v3(p[0], p[1], 0)), false, "centripetal").getPoints(n).map(p => new THREE.Vector2(Math.max(0, p.x), p.y));
// 回転体（pts は [半径, 高さ]、下から上へ）。gap = 前を開ける角度
function lathe(pts, zk = 1, o = {}) {
  const big = Math.max(...pts.map(p => p[0])) > 28, P = smooth(pts, o.n || (big ? 20 : 12)), gap = o.gap || 0;
  const g = new THREE.LatheGeometry(P, o.seg || (big ? 36 : 18), gap / 2, Math.PI * 2 - gap);
  if (o.pleat) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(x, z), k = 1 + o.pleat * Math.cos(a * o.folds) * Math.min(1, Math.max(0, (o.top - p.getY(i)) / 14)); p.setX(i, x * k); p.setZ(i, z * k); } g.computeVertexNormals(); }
  g.scale(1, 1, zk); if (o.at) g.translate(...o.at); return g;
}
const radiusAt = (pts, zk = 1) => { const P = smooth(pts, 80); return y => { for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; if ((y >= a.y && y <= b.y) || (y <= a.y && y >= b.y)) return a.x + (b.x - a.x) * ((y - a.y) / ((b.y - a.y) || 1)); } return 0; }; };
// だ円体の表面にはりつく丸い模様
const cap = (x, y, z, rx, ry, rz, dir, ang, k = 1.012) => { const g = new THREE.SphereGeometry(1, Math.max(rx, ry) * ang > 14 ? 20 : 12, Math.max(2, Math.ceil(ang * 5)), 0, Math.PI * 2, 0, ang); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), v3(...dir).normalize())); g.scale(rx * k, ry * k, rz * k); g.translate(x, y, z); return g; };
const tube = (pts, r, seg = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => v3(...p))), Math.min(seg, pts.length * 4), r, r > 4 ? 8 : 5);
const limb = (a, b, r) => { const A = v3(...a), B = v3(...b), g = new THREE.CapsuleGeometry(r, A.distanceTo(B), 3, 10); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), B.clone().sub(A).normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return g; };
// 前へ伸びる円すい（口先）
const snout = (pts, sx, sy, at, tilt = 0) => { const g = lathe(pts); g.rotateX(Math.PI / 2 + tilt); g.scale(sx, sy, 1); g.translate(...at); return g; };

// ---------- 材質 ----------
const rim = sh => { sh.fragmentShader = sh.fragmentShader.replace("#include <dithering_fragment>", "float rk = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);\n gl_FragColor.rgb += rk * 0.10;\n#include <dithering_fragment>"); };
const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }); bodyMat.onBeforeCompile = rim;
const lineMat = new THREE.MeshBasicMaterial({ color: LINE, side: THREE.BackSide });
lineMat.onBeforeCompile = sh => { sh.uniforms.uO = OUTLINE; sh.vertexShader = "uniform float uO;\n" + sh.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = position + normalize(normal) * uO;"); };

function merge(list) {
  const gs = list.map(([g, c]) => { const n = g.index ? g.toNonIndexed() : g, k = new THREE.Color(c), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } return [n.attributes.position.array, n.attributes.normal.array, a]; });
  const len = gs.reduce((s, g) => s + g[0].length, 0), out = [0, 1, 2].map(() => new Float32Array(len)); let o = 0;
  for (const g of gs) { g.forEach((a, i) => out[i].set(a, o)); o += g[0].length; }
  const G = new THREE.BufferGeometry(); ["position", "normal", "color"].forEach((n, i) => G.setAttribute(n, new THREE.BufferAttribute(out[i], 3))); return G;
}

// ---------- 部品（動かす単位） ----------
class Rig {
  constructor(o) { Object.assign(this, { move: "run", wait: [] }, o); this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); this.parts = {}; }
  part(name, px = 0, py = 0, pz = 0, parent) { const g = new THREE.Group(), P = parent ? this.parts[parent] : null; g.position.set((px - (P ? P.p[0] : 0)) * U, (py - (P ? P.p[1] : 0)) * U, (pz - (P ? P.p[2] : 0)) * U); (P ? P.g : this.body).add(g); this.parts[name] = { g, p: [px, py, pz], a: [], b: [] }; return this; }
  add(name, geo, color, line = true) { this.parts[name][line ? "a" : "b"].push([geo, color]); return this; }
  // 顔など: 前から見た絵を、体の表面にそってはる
  decal(name, surf, svg, box, flip) {
    const [x0, y0, x1, y1] = box, N = 18, pos = [], uv = [], idx = [], ok = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const sx = x0 + (x1 - x0) * i / N, sy = y0 + (y1 - y0) * j / N, X = sx - 80, Y = 148 - sy, z = surf(X, Y); ok.push(z != null); pos.push(X, Y, z == null ? 0 : (flip ? -z : z)); uv.push(i / N, 1 - j / N); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; if (ok[a] && ok[b] && ok[c] && ok[d]) idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const P = this.parts[name]; g.translate(-P.p[0], -P.p[1], -P.p[2]); g.scale(U, U, U);
    const isF = svg.includes(FT); if (isF) { const o = lastFace; this.fd = { tpl: svg, box, o }; const ye = 148 - o.y, ym = ye - (o.my || 10); this.eye = [o.g, ye, surf(o.g, ye) || 40]; this.mouth = [0, ym, (surf(0, ym) || 40) + (o.m === "b" ? 12 : 0)]; }
    const cv = document.createElement("canvas"); cv.width = cv.height = 512; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (isF) Object.assign(this.fd, { cv, t });
    if (!isF) this.wait.push(new Promise((res, rej) => { const im = new Image(); im.onload = () => { cv.getContext("2d").drawImage(im, 0, 0, 512, 512); t.needsUpdate = true; res(); }; im.onerror = () => rej(new Error("decal " + this.name)); im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" preserveAspectRatio="none" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}">${svg}</svg>`); }));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, transparent: true, side: THREE.DoubleSide, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = 2; m.userData.decal = true; P.g.add(m); return this;
  }
  paint(name, surf, svg, [x0, y0, x1, y1], flip) { return this.decal(name, surf, `<g transform="translate(80 148) scale(1 -1)">${svg}</g>`, [80 + x0, 148 - y1, 80 + x1, 148 - y0], flip); }
  done() {
    this.tris = 0;
    for (const k in this.parts) { const P = this.parts[k];
      for (const w of ["a", "b"]) if (P[w].length) { const g = merge(P[w]); g.translate(-P.p[0], -P.p[1], -P.p[2]); g.scale(U, U, U); const m = new THREE.Mesh(g, bodyMat); m.castShadow = true; P.g.add(m); this.tris += g.attributes.position.count / 3;
        if (w === "a") { const big = P.a.filter(([q]) => (q.boundingSphere || q.computeBoundingSphere(), q.boundingSphere.radius > 5.5)); if (big.length) { const l = merge(big); l.deleteAttribute("color"); l.translate(-P.p[0], -P.p[1], -P.p[2]); l.scale(U, U, U); P.g.add(new THREE.Mesh(l, lineMat)); this.tris += l.attributes.position.count / 3; } } } }
    return this;
  }
  // 動き。mode: idle / run / jump / dive / fall
  // game = true: ジャンプの高さは動きの計算がわで持つので、ここでは上げない
  pose(mode, t, game) {
    const p = this.parts, R = (n, x = 0, y = 0, z = 0) => p[n] && p[n].g.rotation.set(x, y, z), B = this.body, s = Math.sin(t * 13), hop = this.move !== "run";
    B.position.set(0, 0, 0); B.rotation.set(0, 0, 0); B.scale.set(1, 1, 1);
    for (const n in p) R(n);
    if (p.wingL) { const w = Math.sin(t * (this.flap || 9)) * 0.45; R("wingL", 0, w, 0); R("wingR", 0, -w, 0); }
    if (mode === "idle") { const b = Math.sin(t * 3) * 0.02; B.scale.set(1 - b, 1 + b, 1 - b); R("armL", 0, 0, -0.08 - b * 3); R("armR", 0, 0, 0.08 + b * 3); R("tail", 0, Math.sin(t * 2) * 0.3); if (this.move === "float") B.position.y = 0.08 + Math.sin(t * 2) * 0.05; }
    if (mode === "run") {
      if (hop) { const h = Math.abs(Math.sin(t * 8)), q = this.move === "float" ? 0.10 : 0.17; B.position.y = h * (this.move === "float" ? 0.16 : 0.34) + (this.move === "float" ? 0.06 : 0); B.scale.set(1 + q * (0.5 - h), 1 - q * (0.9 - 1.6 * h), 1 + q * (0.5 - h)); B.rotation.x = 0.2; R("earL", -0.5 * h); R("earR", -0.5 * h); R("armL", -1.1 * h); R("armR", -1.1 * h); R("legL", 0.5 - h * 0.9); R("legR", 0.5 - h * 0.9); }
      else { B.position.y = Math.abs(Math.cos(t * 13)) * 0.06; B.rotation.set(0.2, s * 0.08, -s * 0.07); R("legL", s * 1.0); R("legR", -s * 1.0); R("armL", -s * 1.1, 0, -0.35); R("armR", s * 1.1, 0, 0.35); R("tail", 0.3, s * 0.4); }
    }
    if (mode === "jump") { B.position.y = game ? 0 : 0.55; B.scale.set(0.95, 1.07, 0.95); R("armL", -0.4, 0, -1.9); R("armR", -0.4, 0, 1.9); R("legL", -0.7); R("legR", 0.6); R("earL", 0.3); R("earR", 0.3); R("tail", 0.6); }
    if (mode === "dive") { B.position.set(0, 0.42 + (this.diveLift || 0), -0.6); B.rotation.x = 1.32; R("armL", -2.8, 0, -0.15); R("armR", -2.8, 0, 0.15); R("legL", 0.35, 0, -0.15); R("legR", 0.15, 0, 0.15); R("earL", -0.4); R("earR", -0.4); R("tail", 0.7); R("head", -(this.headUp ?? 0.75)); }
    if (mode === "fall") { B.position.set(0, 0.46 + (this.lift || 0), 0.55); B.rotation.set(-1.45, 0, 0.25); R("armL", 0, 0, -1.7); R("armR", 0, 0, 1.7); R("legL", -0.9, 0, -0.3); R("legR", -0.4, 0, 0.3); }
    if (p.spear) R("spear", { idle: 0, run: -0.2, jump: 0, dive: -1.3, fall: 0.9 }[mode]);
    if (this.hold) { const h = { idle: [0, 0], run: [s * 0.1 - 0.2, 0], jump: [-0.5, -0.25], dive: [-1.75, -0.1], fall: [0.1, -0.5] }[mode]; R(this.hold, h[0], 0, h[1]); }   // 大きい物を持つ手は、あまりふらない
  }
}
const surfEll = (cx, cy, cz, rx, ry, rz) => (x, y) => { const q = 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2; return q < 0.04 ? null : cz + rz * Math.sqrt(q) * 1.008; };
const surfLathe = (pts, zk) => { const r = radiusAt(pts); return (x, y) => { const R = r(y), q = R * R - x * x; return q < R * R * 0.04 || R < 3 ? null : zk * Math.sqrt(q) * 1.01; }; };
const both = f => { f(-1, "L"); f(1, "R"); };

// ---------- いつものキャラ（もとのSVGの寸法から） ----------
function penta(F) {
  const c = new Rig({ name: "ぺんた" }), K = 0x35312d, OR = 0xf5a52b, pr = [[0, 9], [24, 10], [40, 22], [47, 48], [46, 80], [40, 110], [24, 129], [0, 134]];
  c.part("torso").add("torso", lathe(pr, 0.9), K).add("torso", ell(0, 20, -40, 9, 6, 10, [0.5, 0, 0]), K);
  c.decal("torso", surfLathe(pr, 0.9), `<ellipse cx="80" cy="112" rx="33" ry="24" fill="#fff6e3"/><path d="M80 48 C70 34 44 38 47 68 C50 94 66 102 80 102 C94 102 110 94 113 68 C116 38 90 34 80 48Z" fill="#fff6e3"/>` + F({ x: 80, y: 70, g: 15, m: "b", my: 9, cy: 10 }), [40, 30, 120, 138]);
  c.add("torso", snout([[8, 0], [7, 4], [3.5, 9], [0, 11]], 1.1, 0.62, [0, 69, 38]), OR);
  both((d, n) => { c.part("arm" + n, d * 42, 74).add("arm" + n, ell(d * 53, 50, 0, 7, 25, 14, [0, 0, d * 0.36]), K); c.part("leg" + n, d * 18, 16).add("leg" + n, limb([d * 18, 16, 0], [d * 18, 7, 0], 6), OR).add("leg" + n, ell(d * 19, 5, 9, 13, 5, 17), OR); });
  return c;
}
function mike(F) {
  const c = new Rig({ name: "みけまる" }), W = 0xfffdf6, O = 0xf0a65a, B = 0x6b5141, H = [0, 78, 0, 48, 38, 40];
  c.part("torso").add("torso", ell(0, 34, -2, 31, 26, 26), W).add("torso", cap(0, 34, -2, 31, 26, 26, [0.5, 0.5, -1], 0.62), O, false);
  c.part("head", 0, 56).add("head", ell(...H), W).add("head", cap(...H, [-0.75, 0.75, 0.12], 0.62), O, false).add("head", cap(...H, [0.95, 0.5, -0.15], 0.5), B, false).add("head", cap(...H, [-0.15, 0.35, -1], 0.42), O, false);
  both((d, n) => {
    const ear = (r, h, z, dz) => { const g = lathe([[r, 0], [r * 0.72, h * 0.35], [r * 0.3, h * 0.8], [0, h]], 0.5, { n: 14 }); g.rotateZ(-d * 0.24); g.translate(d * 31, 104 + dz, z); return g; };
    c.add("head", ear(16, 34, 0, 0), d < 0 ? O : B).add("head", ear(9, 23, 6, 4), 0xf6a3a3, false);
    c.add("head", tube([[d * 42, 76, 20], [d * 62, 77, 16]], 0.9, 4), LINE, false).add("head", tube([[d * 42, 69, 20], [d * 61, 64, 16]], 0.9, 4), LINE, false);
    c.part("arm" + n, d * 24, 48).add("arm" + n, limb([d * 26, 46, 4], [d * 36, 28, 8], 7.5), W); c.part("leg" + n, d * 14, 18).add("leg" + n, limb([d * 14, 18, 0], [d * 14, 8, 2], 8.5), d < 0 ? O : W);
  });
  c.part("tail", 0, 24, -24).add("tail", tube([[0, 22, -22], [4, 22, -42], [14, 40, -54], [12, 60, -50]], 5.5), W).add("tail", tube([[13.2, 52, -52.5], [12.5, 60, -50], [8, 70, -46]], 5.9), O).add("tail", ell(8, 70, -46, 5.9, 5.9, 5.9), O);
  return c.decal("head", surfEll(...H), F({ x: 80, y: 72, g: 19, my: 12, nose: [3.5, 2.6, "#f08c8c"] }), [38, 44, 122, 104]);
}
function mochi(F) {
  const c = new Rig({ name: "もちうさ", move: "hop" }), W = 0xfff0f3, pr = [[0, 1], [34, 3], [49, 11], [53, 26], [47, 50], [36, 73], [20, 88], [0, 93]];
  c.part("torso").add("torso", lathe(pr, 0.92), W).add("torso", ell(0, 22, -50, 13, 13, 11), 0xffffff);
  c.decal("torso", surfLathe(pr, 0.92), F({ x: 80, y: 94, g: 20, my: 10, nose: [3.4, 2.4, "#f08c8c"] }), [36, 68, 124, 126]);
  both((d, n) => { c.part("ear" + n, d * 16, 84, -2).add("ear" + n, ell(d * 19, 114, -4, 12, 31, 8, [0, 0, -d * 0.14]), W).add("ear" + n, ell(d * 18.6, 113, 1.6, 5.5, 21, 4, [0, 0, -d * 0.14]), 0xf7b3c0, false); c.part("arm" + n, d * 40, 34, 20).add("arm" + n, ell(d * 41, 26, 27, 8.5, 10, 8), W); });
  return c;
}
function pukari(F) {
  const c = new Rig({ name: "ぷかり", move: "float" }), L = 0xdccbf6, pr = [[0, 50], [30, 46], [50, 46], [53, 56], [48, 76], [34, 93], [16, 100], [0, 101]];
  c.part("torso").add("torso", lathe(pr, 0.95), L); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; c.add("torso", ell(Math.sin(a) * 46, 47, Math.cos(a) * 44, 11.5, 8, 11.5), L); }
  c.decal("torso", surfLathe(pr, 0.95), `<path d="M46 78 Q50 62 64 56" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".9"/>` + F({ x: 80, y: 76, g: 17, my: 10 }), [34, 48, 126, 98]);
  both((d, n) => { c.part("leg" + n, d * 18, 46); for (let i = 0; i < 4; i++) { const a = (0.35 + i * 0.8) * d, x = Math.sin(a) * 28, z = Math.cos(a) * 26; c.add("leg" + n, tube([[x, 48, z], [x + 5, 36, z], [x - 4, 24, z + 2], [x + 4, 12, z], [x, 4, z]], 4.6, 20), 0xc7b0ee).add("leg" + n, ell(x, 4, z, 4.6, 4.6, 4.6), 0xc7b0ee); } });
  return c;
}

// ---------- かくしキャラ（共通の体 + 目・髪・服） ----------
const BASE = [[0, 17], [20, 17], [35, 27], [42, 48], [40, 70], [33, 90], [28, 106], [21, 119], [0, 125]], rB = radiusAt(BASE);
const rH = y => y < 48 ? 42 : rB(y);
function base(o) {
  const c = new Rig({ name: o.name }), S = o.skin, ink = INK, ey = o.eyeY || 126, ez = o.eyeZ || 13;
  c.part("torso").add("torso", lathe(BASE, 0.95), S); c.part("head", 0, 96);
  // 口先（上と下の2つに分けて、間が口に見えるように）
  if (o.snout !== false) c.add("head", snout([[25, 0], [23, 14], [16, 30], [7, 44], [2.5, 50], [0, 51]], 1.05, 0.56, [0, 107, 10], 0.06), S).add("head", snout([[20, 0], [18, 14], [10, 28], [3, 35], [0, 36]], 1.05, 0.5, [0, 95, 10], 0.02), S);
  if (o.snout !== false) c.add("head", tube([[-23, 99, 22], [-17, 98.5, 38], [-8, 98, 49], [0, 98, 53], [8, 98, 49], [17, 98.5, 38], [23, 99, 22]], 1.1, 30), ink, false);
  both((d, n) => {
    const x = d * (o.eyeX || 12.5), E = o.eyeR || [12, 15, 11];
    c.add("head", ell(x, ey, ez, ...E), 0xffffff).add("head", cap(x, ey, ez, ...E, [0, 0.12, -1], 1.5, 1.03), S, false);
    if (o.iris) { o.iris.forEach(([col, a], i) => c.add("head", cap(x, ey, ez, ...E, [-d * 0.05, -0.05, 1], a, 1.02 + i * 0.015), col, false)); c.add("head", cap(x, ey, ez, ...E, [-0.28, 0.3, 1], 0.17, 1.075), 0xffffff, false); }
    else c.add("head", cap(x, ey, ez, ...E, [-d * 0.16, o.pupY || -0.05, 1], o.pup || 0.3, 1.02), ink, false).add("head", cap(x, ey, ez, ...E, [-d * 0.16 - 0.12, (o.pupY || -0.05) + 0.14, 1], (o.pup || 0.3) * 0.32, 1.04), 0xffffff, false);
    if (o.lid) { // まぶた（かたむき = 目つき）
      const dir = v3(d * o.lid[0], 1, o.lid[1]).normalize(); c.add("head", cap(x, ey, ez, ...E, dir.toArray(), o.lid[2], 1.05), o.lidC || S, false);
      const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), dir), ring = []; for (let i = 0; i <= 10; i++) { const a = (i / 10 - 0.5) * Math.PI * 1.05, p = v3(Math.sin(a) * Math.sin(o.lid[2]), Math.cos(o.lid[2]), Math.cos(a) * Math.sin(o.lid[2])).applyQuaternion(q); ring.push([x + p.x * E[0] * 1.06, ey + p.y * E[1] * 1.06, ez + p.z * E[2] * 1.06]); } c.add("head", tube(ring, 1.3, 24), ink, false);
    }
    c.part("arm" + n, d * 34, 84, 2); c.part("leg" + n, d * 14, 26);
    if (o.stub === d) o.sleeve(c, d, n, S, true); else { if (!o.sleeve) c.add("arm" + n, limb([d * 35, 82, 2], [d * 46, 54, 8], 6), S); else o.sleeve(c, d, n); c.add("arm" + n, ell(d * (o.handX || (o.sleeve ? 53 : 47)), 50, 9, 7, 8, 7), o.handC || S); }
    if (o.sock) c.add("leg" + n, limb([d * 14.5, 15, 0], [d * 15, 9, 0], 8.8), o.sock);
    c.add("leg" + n, limb([d * 14, 26, 0], [d * 15, 9, 0], 8), S).add("leg" + n, ell(d * 16, 5.5, 9, 9, 5.5, 16), o.shoe || o.handC || S);
    if (o.blush) c.add("head", ell(d * 21.5, 107, 25, 4, 3, 5), 0xf4a08c, false);
  });
  if (o.tuft !== false) for (const [x, y] of [[-2.5, 107], [0, 110], [2.5, 107]]) c.add("head", tube([[x, y, -22], [x * 1.8, y + 6, -31], [x * 2.6, y + 9, -40]], 1.4, 10), ink, false);
  return splitFace(c, o);
}
const wear = (y0, y1, d, o = {}) => { const p = []; for (let i = 0; i <= 8; i++) { const y = y0 + (y1 - y0) * i / 8; p.push([(o.hang ? rH(y) : rB(y)) + d + (o.flare || 0) * (1 - i / 8), y]); } return lathe(p, 0.97, o); };

// 髪: 頭のてっぺんから毛先までひとつながりの面。tips = [正面からの角度, 毛先の高さ]、arch = 毛束と毛束の間の切れこみの高さ（左右対称）
const HAIR_BOB = (() => { const r = radiusAt([[35.5, 82], [38.5, 96], [39, 112], [37, 127], [31, 140], [20, 149], [9, 152.6], [0, 153]]); return y => r(y); })();
function hair(R, tips, arch, topY = 153, SEG = 112, ROW = 11) {
  const hem = a => { a = Math.abs(a); for (let i = 1; i < tips.length; i++) if (a <= tips[i][0]) { const u = (a - tips[i - 1][0]) / (tips[i][0] - tips[i - 1][0]), k = Math.sin(Math.PI * u); return [tips[i - 1][1] + (tips[i][1] - tips[i - 1][1]) * u + Math.pow(k, 0.75) * arch[i - 1], k]; } return [tips[tips.length - 1][1], 0]; };
  const pos = [0, topY, -1], idx = [], rows = ROW + 2;   // 最後の2段は毛先の厚み（内がわへ折り返す）
  for (let j = 1; j <= rows; j++) for (let i = 0; i < SEG; i++) {
    const deg = i / SEG * 360 - 180, a = deg * Math.PI / 180, [h, k] = hem(deg), t = Math.min(1, j / ROW);
    let y = topY - (topY - h) * Math.pow(t, 1.6), r = R(y) + (1 - k) * 1.8 * t * t;   // 毛束のまん中を少しふくらませる
    if (j === ROW + 1) { r -= 3.2; y += 0.6; } if (j === ROW + 2) { r -= 4; y += 7; }
    pos.push(Math.sin(a) * r, y, Math.cos(a) * r * 0.98 - 1);
  }
  const at = (j, i) => 1 + (j - 1) * SEG + (i + SEG) % SEG;
  for (let i = 0; i < SEG; i++) { idx.push(0, at(1, i), at(1, i + 1)); for (let j = 1; j < rows; j++) idx.push(at(j, i), at(j + 1, i), at(j, i + 1), at(j, i + 1), at(j + 1, i), at(j + 1, i + 1)); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

const takkyu = () => { const c = base({ name: "卓球", skin: 0xffdf82, lid: [-0.35, 0.55, 0.95] }); // 3
  return c.add("armR", limb([48, 50, 14], [52, 60, 16], 2.8), 0xc98a4b).add("armR", cyl(14, 14, 4, [56, 74, 17], Math.PI / 2, 0, 0, 20), 0xe8261c).add("armR", cyl(12, 12, 1, [56, 74, 14.7], Math.PI / 2, 0, 0, 20), 0x2a2a2c, false).add("armL", ell(-47, 61, 12, 4, 4, 4), 0xffffff); };
const wafuku = () => { const NV = 0x1d568c, LB = 0x4f82b8, c = base({ name: "和服", skin: 0xffdf82, pup: 0.52, lid: [0.05, 0.1, 1.12], sleeve: (c, d, n) => { const g = lathe([[8, 0], [11, 12], [15, 28], [17, 35]], 1, { n: 14 }); g.rotateX(Math.PI); g.rotateZ(d * 0.5); g.translate(d * 33, 92, 4); c.add("arm" + n, g, NV); } }); // 4
  c.add("torso", wear(40, 96, 2.5), LB).add("torso", lathe([[48, 13], [46, 34], [43, 54]], 0.97, { pleat: 0.05, folds: 13, top: 54, seg: 104, n: 5 }), 0x7c7c7c).add("torso", wear(28, 95, 6.5, { gap: 1.25, flare: 3, hang: 1 }), NV).add("torso", wear(50, 57, 4), 0x2b3a55);
  both(d => c.add("torso", tube([[d * 24, 97, 14], [d * 13, 86, 33], [-d * 5, 72, 43]], 3, 16), d < 0 ? 0x3a6fa5 : 0x2f6296).add("torso", tube([[d * 27, 96, 10], [d * 27, 74, 34], [d * 28, 40, 38], [d * 31, 27, 38]], 2.6, 24), 0x174773)); c.add("torso", limb([8, 52, 46], [27, 57, 42], 2.6), 0xf3cfa4).add("torso", ell(5, 53, 47.5, 4.5, 4.5, 3), 0x22262c).add("torso", ell(5, 53, 50, 2.4, 2.4, 1.6), 0xe8d21a, false); return c; };
const pinkbob = () => { const PK = 0xf98fa0, WH = 0xffffff, c = base({ name: "ピンク髪", skin: 0xf7d583, tuft: false, iris: [[0x2b3f9e, 0.74], [0x15204a, 0.42]], eyeY: 117, eyeZ: 24, eyeX: 13.5, eyeR: [12, 13, 12], sleeve: (c, d, n) => { c.add("arm" + n, limb([d * 35, 82, 2], [d * 51, 54, 8], 5.6), 0xf7d583); const g = lathe([[8, 0], [11, 10], [12.5, 20]], 1, { n: 10 }); g.rotateX(Math.PI); g.rotateZ(d * 0.36); g.translate(d * 33, 90, 3); c.add("arm" + n, g, WH); } }); // 7
  c.add("torso", wear(44, 93, 3), WH).add("torso", lathe([[52, 24], [48, 38], [44, 52]], 0.97, { pleat: 0.06, folds: 12, top: 52, seg: 96, n: 5 }), 0x9be81f).add("torso", wear(33, 53, 6.5, { gap: 1.5, flare: 5 }), 0xf6ec4a).add("torso", ell(22, 50, 38, 9, 5, 4, [0, 0, 0.3]), 0xf6ec4a).add("torso", ell(36, 48, 30, 8, 5, 4, [0, 0.6, -0.4]), 0xf6ec4a);
  both(d => c.add("torso", ell(d * 13, 90, 28, 12, 5, 7, [0.5, d * 0.3, -d * 0.45]), WH));
  c.add("head", hair(HAIR_BOB, [[0, 117], [17, 120.5], [34, 117], [52, 105], [72, 88], [100, 84], [130, 83], [180, 84]], [9, 8, 9, 10, 5, 3, 3]), PK);
  for (const [a, h] of [[-0.62, 5], [-0.42, 8], [-0.2, 6], [0.02, 8], [0.22, 5], [0.42, 8], [0.6, 5]]) c.add("head", tube([0, 1, 2].map(i => { const y = 146 - i * h / 2, q = HAIR_BOB(y) + 0.1; return [Math.sin(a) * q, y, Math.cos(a) * q * 0.98 - 1]; }), 1.1, 6), 0xffd3da, false);
  return c; };
const knit = () => { const N = 0x3a2f5c, c = base({ name: "ニット帽", skin: 0xe4e4e4, tuft: false, lid: [0.2, 0.05, 1.1], pupY: 0.12, pup: 0.24, eyeY: 124, eyeZ: 20 }); // 12
  c.add("head", lathe([[30, 128], [33, 138], [28, 151], [15, 160], [0, 162]], 1, { n: 18 }), N).add("head", (() => { const g = new THREE.TorusGeometry(30, 6.5, 12, 40); g.rotateX(Math.PI / 2 - 0.2); g.translate(0, 133, -1); return g; })(), 0x2e254b).add("head", ell(9, 139, 35, 8, 5, 3, [-0.2, 0.2, 0]), 0xf1efc9, false);
  for (const [x, y, z, r] of [[0, 146, -38, 12], [-8, 140, -42, 9], [9, 141, -42, 9], [0, 135, -44, 9], [0, 150, -46, 9]]) c.add("head", ell(x, y, z, r, r, r), N); return c; };


// ---------- いつものキャラ 残り6体 ----------
const smax = (...f) => (x, y) => { let m = null; for (const g of f) { const v = g(x, y); if (v != null && (m == null || v > m)) m = v; } return m; };
const band = (cx, cy, cz, R, y0, y1, k = 1.012) => { const p = []; for (let i = 0; i <= 4; i++) { const y = y0 + (y1 - y0) * i / 4; p.push([Math.sqrt(Math.max(0, R * R - (y - cy) ** 2)) * k, y]); } return lathe(p, 1, { n: 5, at: [cx, 0, cz] }); };
function panda(F) { // 16
  const c = new Rig({ name: "ぱんころ" }), K = 0x2f2b28, W = 0xfffdf6, H = [0, 84, 0, 50, 42, 42];
  c.part("torso").add("torso", ell(0, 36, 0, 35, 30, 29), W).add("torso", ell(0, 24, -28, 8, 8, 7), K).add("torso", band(0, 36, 0, 33.5, 44, 60, 1.05), K, false);
  c.part("head", 0, 58).add("head", ell(...H), W);
  both((d, n) => { c.add("head", ell(d * 36, 117, -3, 15, 15, 9), K); c.part("arm" + n, d * 27, 52).add("arm" + n, limb([d * 29, 50, 2], [d * 41, 32, 8], 9.5), K); c.part("leg" + n, d * 16, 22).add("leg" + n, limb([d * 16, 21, 0], [d * 17, 10, 3], 10.5), K); });
  return c.decal("head", surfEll(...H), `<g transform="translate(0 -2)"><ellipse cx="62" cy="70" rx="13" ry="10" fill="#2f2b28" transform="rotate(-25 62 70)"/><ellipse cx="98" cy="70" rx="13" ry="10" fill="#2f2b28" transform="rotate(25 98 70)"/>${F({ x: 80, y: 69, g: 18, patch: 1, my: 16, nose: [4.5, 3.2], ck: 12, cy: 14 })}</g>`, [36, 40, 124, 100]);
}
function piyo(F) { // 17
  const c = new Rig({ name: "ぴよまる" }), Y = 0xffe17a, OR = 0xf5a52b, pr = [[0, 9], [26, 11], [44, 26], [51, 47], [47, 74], [35, 98], [18, 111], [0, 114]], rr = radiusAt(pr);
  c.part("torso").add("torso", lathe(pr, 0.94), Y).add("torso", (() => { const g = lathe([[9, 0], [6, 9], [0, 17]], 0.6, { n: 6 }); g.rotateX(-1.05); g.translate(0, 38, -44); return g; })(), 0xffd257);
  const N = 22, sp = [0, 117, 0], si = [], hs = [115.5, 111, 104, 97, 0]; hs.forEach((h, k) => { for (let i = 0; i < N; i++) { const y = h || (i % 2 ? 97 : 85), R = k === 0 ? 11 : rr(Math.min(y, 111.5)) + 2.2, a = i / N * Math.PI * 2 + Math.PI / N * 0; sp.push(Math.sin(a) * R, h === 97 && i % 2 ? 99 : y, Math.cos(a) * R * 0.94); } });
  for (let i = 0; i < N; i++) { const q = (k, n) => 1 + k * N + (n % N); si.push(0, q(0, i), q(0, i + 1)); for (let k = 0; k < 4; k++) si.push(q(k, i), q(k + 1, i), q(k, i + 1), q(k, i + 1), q(k + 1, i), q(k + 1, i + 1)); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3)); sg.setIndex(si); sg.computeVertexNormals();
  c.add("torso", sg, 0xfffdf6).add("torso", snout([[9, 0], [8, 5], [4, 11], [0, 13]], 1.1, 0.62, [0, 53, 43]), OR);
  c.decal("torso", surfLathe(pr, 0.94), F({ x: 80, y: 84, g: 17, m: "b", my: 11 }), [38, 60, 122, 112]);
  both((d, n) => { c.part("arm" + n, d * 47, 56).add("arm" + n, ell(d * 53, 43, 2, 7, 17, 13, [0, 0, d * 0.3]), 0xffd257); c.part("leg" + n, d * 18, 16).add("leg" + n, limb([d * 18, 15, 0], [d * 18, 5, 0], 3.4), OR); for (const k of [-1, 0, 1]) c.add("leg" + n, limb([d * 18, 3, 0], [d * 18 + k * 8, 3, 13 - Math.abs(k) * 2], 2.8), OR); });
  return c;
}
function mogu(F) { // 20
  const c = new Rig({ name: "もぐすけ", move: "hop" }), B = 0xa07a59, pr = [[0, 1], [30, 2], [45, 14], [49, 42], [45, 76], [34, 108], [18, 123], [0, 127]], mz = [0, 62, 34, 24, 18, 15];
  c.part("torso").add("torso", lathe(pr, 0.92), B).add("torso", ell(...mz), 0xd6b48e).add("torso", ell(0, 66, 50, 7, 5, 5), 0xf08c8c).add("torso", ell(0, 12, -44, 5, 5, 9, [0.5, 0, 0]), 0xf4b8b0);
  c.decal("torso", smax(surfLathe(pr, 0.92), surfEll(...mz)), F({ x: 80, y: 66, g: 15, my: 24, cy: 16, ck: 12 }), [40, 50, 120, 104]);
  c.part("tail", 0, 126).add("tail", tube([[0, 124, 0], [-1, 134, 0], [2, 143, 0]], 2.2, 8), 0x5aa25a).add("tail", ell(-10, 141, 0, 10, 4.5, 6, [0, 0, -0.3]), 0x7cc66e).add("tail", ell(12, 145, 0, 10, 4.5, 6, [0, 0, 0.35]), 0x7cc66e);
  both((d, n) => { c.part("arm" + n, d * 38, 40, 20).add("arm" + n, ell(d * 39, 30, 27, 9, 8, 7, [0, 0, -d * 0.4]), 0xf4b8b0); for (const k of [-1, 0, 1]) c.add("arm" + n, limb([d * 37 + k * 4.5, 25, 31], [d * 35 + k * 5, 20, 34], 1.8), 0xfff6e3, false); });
  return c;
}
function meeko(F) { // 21
  const c = new Rig({ name: "めえこ" }), W = 0xbfe2f6, f = [0, 66, 26, 28, 25, 22];
  c.part("torso").add("torso", ell(0, 70, -2, 42, 42, 38), W); const N = 26; for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + 0.5) / N, q = Math.sqrt(1 - y * y), a = i * 2.39996; const x = Math.cos(a) * q, z = Math.sin(a) * q; if (z > 0.62 && y > -0.75 && y < 0.6) continue; c.add("torso", ell(x * 36, 71 + y * 37, -2 + z * 33, 16, 16, 16), W); }
  c.add("torso", ell(0, 108, 8, 17, 14, 16), W).add("torso", ell(0, 62, -48, 11, 11, 10), W);
  c.part("head", 0, 66, 20).add("head", ell(...f), 0xfff6e3).decal("head", surfEll(...f), F({ x: 80, y: 80, g: 11, my: 10, ck: 6, cy: 9, tear: 18 }), [54, 60, 106, 104]);
  both((d, n) => { c.add("head", tube([[d * 22, 86, 34], [d * 30, 95, 32], [d * 42, 92, 30], [d * 44, 81, 31], [d * 36, 77, 36]], 4, 20), 0xf3c74b); c.part("leg" + n, d * 16, 32).add("leg" + n, limb([d * 16, 30, 0], [d * 16, 8, 1], 7.5), 0x6b5141); c.part("arm" + n, d * 32, 50, 12).add("arm" + n, limb([d * 32, 48, 14], [d * 40, 34, 20], 6), 0x6b5141); });
  return c;
}
function kumao(F) { // 23
  const c = new Rig({ name: "くまお" }), B = 0xb07a4f, R = 0xe2524b, H = [0, 80, 0, 50, 42, 42], mz = [0, 65, 36, 19, 14, 14];
  c.part("torso").add("torso", ell(0, 34, 0, 33, 28, 27), B).add("torso", ell(0, 26, -28, 8, 8, 7), B);
  c.add("torso", (() => { const g = new THREE.TorusGeometry(27, 7.5, 8, 24); g.rotateX(Math.PI / 2); g.scale(1, 0.9, 0.92); g.translate(0, 45, 1); return g; })(), R).add("torso", (() => { const g = new THREE.CapsuleGeometry(6.5, 16, 3, 10); g.scale(1, 1, 0.45); g.rotateZ(0.25); g.translate(19, 28, 30); return g; })(), R);
  c.part("head", 0, 54).add("head", ell(...H), B).add("head", ell(...mz), 0xf2d7b4).add("head", ell(0, 70, 49, 6, 4.2, 4), 0x3b3029);
  c.decal("head", smax(surfEll(...H), surfEll(...mz)), F({ x: 80, y: 64, g: 21, my: 24, cy: 16, ck: 6 }), [36, 46, 124, 100]);
  both((d, n) => { c.add("head", ell(d * 38, 113, -3, 15, 15, 9), B).add("head", ell(d * 38, 113, 3.5, 8, 8, 4.5), 0xe3b98f, false); c.part("arm" + n, d * 26, 48).add("arm" + n, limb([d * 28, 45, 2], [d * 39, 28, 8], 8.5), B); c.part("leg" + n, d * 15, 20).add("leg" + n, limb([d * 15, 19, 0], [d * 16, 9.5, 3], 9.5), B); });
  return c;
}
function bunta(F) { // 24
  const c = new Rig({ name: "ぶんた", move: "float", flap: 44 }), K = 0x5b4636, B = [0, 60, 0, 48, 48, 46];
  c.part("torso").add("torso", ell(...B), 0xffd94a).add("torso", band(0, 60, 0, 48, 30, 42, 1.03), K, false).add("torso", band(0, 60, 0, 48, 14, 23, 1.04), K, false);
  c.decal("torso", surfEll(...B), F({ x: 80, y: 78, g: 17, my: 10 }), [40, 54, 120, 104]);
  both((d, n) => { c.add("torso", tube([[d * 13, 104, 12], [d * 18, 120, 14], [d * 28, 128, 16]], 2, 10), 0x3b3029, false).add("torso", ell(d * 29, 129, 16, 5, 5, 5), 0x3b3029);
    c.part("wing" + n, d * 14, 92, -34).add("wing" + n, ell(d * 40, 110, -40, 18, 27, 4, [0, d * 0.3, -d * 0.75]), 0xeaf6fd);
    c.part("arm" + n, d * 44, 54, 10).add("arm" + n, limb([d * 45, 52, 10], [d * 52, 42, 14], 4.2), K); c.part("leg" + n, d * 15, 16).add("leg" + n, limb([d * 15, 15, 2], [d * 16, 4, 4], 4.5), K); });
  return c;
}

// ---------- かくしキャラ 残り11体 ----------
const ANGRY = [-0.35, 0.55, 0.95], HE = { tuft: false, eyeY: 117, eyeZ: 24, eyeX: 13.5, eyeR: [12, 13, 12] };   // HE = 髪のあるキャラの目の位置
const rot = (g, x = 0, y = 0, z = 0, at = [0, 0, 0]) => { g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z))); g.translate(...at); return g; };
const cyl = (r0, r1, h, at, x = 0, y = 0, z = 0, seg = 16) => rot(new THREE.CylinderGeometry(r0, r1, h, seg), x, y, z, at);
const box = (w, h, d, at, x = 0, y = 0, z = 0) => rot(new THREE.BoxGeometry(w, h, d), x, y, z, at);
const surfWear = (y0, y1, d, flare = 0, hang) => (x, y) => { const r = (hang ? rH(y) : rB(y)) + d + flare * (1 - (y - y0) / (y1 - y0)), q = r * r - x * x; return q < r * r * 0.05 ? null : 0.97 * Math.sqrt(q) * 1.012; };
// そで: len = 長さ（短い 20 / 長い 36）
const sleeve = (col, len, w = 11, cuff) => (c, d, n, S, stub) => { c.add("arm" + n, limb([d * 35, 82, 2], stub ? [d * 41, 70, 5] : [d * 51, 54, 8], 5.6), S || 0xf7d583); const g = lathe([[7.5, 0], [w, len * 0.45], [w + 1, len]], 1, { n: 6, seg: 16 }); g.rotateX(Math.PI); g.rotateZ(d * 0.48); g.rotateX(-0.12); g.translate(d * 33, 90, 3); c.add("arm" + n, g, col); if (cuff) { const q = new THREE.TorusGeometry(w * 0.8, 2.4, 6, 14); q.rotateX(Math.PI / 2); q.translate(0, -len, 0); q.rotateZ(d * 0.48); q.rotateX(-0.12); q.translate(d * 33, 90, 3); c.add("arm" + n, q, cuff); } };
// 肩ひも: 前 → 肩 → 背中を、体の表面にそわせる
const onB = (x, y, k, off) => { const R = rB(y) + off; return [x, y, k * 0.95 * Math.sqrt(Math.max(1, R * R - x * x))]; };
const strap = (d, x, y0, off, yb = y0) => [onB(d * x, y0, 1, off), onB(d * x, (y0 + 90) / 2, 1, off), onB(d * x, 90, 1, off), [d * (rB(98) + off - 1.5), 98.5, 0], onB(d * x, 90, -1, off), onB(d * x, (yb + 90) / 2, -1, off), onB(d * x, yb, -1, off)];
const withSkin = (S, f) => (c, d, n, _, stub) => f(c, d, n, S, stub);
const pleats = (r0, y0, r1, y1, folds) => lathe([[r0, y0], [(r0 + r1) / 2, (y0 + y1) / 2], [r1, y1]], 0.97, { pleat: 0.06, folds, top: y1, seg: folds * 8, n: 4 });

// テント型のかさ: 四すみが後ろへ反った布（外がわは黒・金のぬい目・緑）、四すみへのびる赤い支柱、中央の黒い筒、うしろに持ち手
function shelter(c, arm, hand, yaw) {
  const W = 33, H = 45, D = 25, L = 42, put = g => { g.rotateY(yaw); g.translate(hand[0] + Math.sin(yaw) * L, hand[1] + 4, hand[2] + Math.cos(yaw) * L); return g; }, add = (g, col, line) => c.add(arm, put(g), col, line);
  const S = (u, v, o = 0) => { const q = 0.76 + 0.24 * v * v, w = 0.8 + 0.2 * u * u; return [u * W * q, v * H * w, -D * (0.42 * u * u + 0.58 * v * v) + o]; };
  const patch = (u0, u1, v0, v1, o, n = 10) => { const p = [], ix = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(...S(u0 + (u1 - u0) * i / n, v0 + (v1 - v0) * j / n, o)); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, d = a + n + 1; if (o < 0) ix.push(a, d, b, b, d, d + 1); else ix.push(a, b, d, b, d + 1, d); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  const K = 0x2c2e31, GD = 0xb39a4a, GR = 0x2f6238, e = 0.6, f = 0.655;
  add(patch(-1, 1, -1, 1, -1.4, 12), 0x3a3d41, false); add(patch(-1, 1, -1, 1, 0, 12), K, false); add(patch(-f, f, -f, f, 0.5), GD, false); add(patch(-e, e, -e, e, 0.9), GR, false);
  const rimP = []; for (let i = 0; i < 40; i++) { const t = i / 10, k = Math.floor(t), q = (t - k) * 2 - 1; rimP.push(S(...[[q, 1], [1, -q], [-q, -1], [-1, q]][k])); } rimP.push(rimP[0]); add(tube(rimP, 1.5, 80), 0x1d1e20);
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    add(tube([0.1, 0.35, 0.6].map(t => S(a * t, b * t, 1.2)), 0.8, 8), 0xd9d5cc, false);   // 白いふち糸
    const P = t => { const q = S(a * t, b * t); return [q[0], q[1], q[2] + 2 + 11 * Math.max(0, 1 - t) ** 0.8]; };
    add(tube([0.1, 0.3, 0.5, 0.75, 1.06].map(P), 1.5, 20), 0xd8281f, false);
    for (const t of [0.42]) { const q = P(t); add(ell(...q, 3.4, 4.4, 3.2), 0x1d1e20, false); }
    { const q = P(1.08); add(ell(...q, 2.6, 4.2, 2.6, [0, 0, -a * b * 0.6]), 0x1d1e20, false); }
    for (const t of [0.66, 0.95]) { const q = S(a * t, b * t, 1.6); add(rot(new THREE.BoxGeometry(t < 0.8 ? 9 : 6, 3, 4), 0, 0, a * b * -0.65, q), GD, false); }
  }
  add(cyl(6, 7, 11, [0, 0, 8], Math.PI / 2, 0, 0, 12), 0x1d1e20); add(cyl(3.6, 3.6, 1.2, [0, 0, 14], Math.PI / 2, 0, 0, 12), 0x55595e, false);
  for (const [x, y] of [[-8, -15], [8, -15], [0, -20]]) add(rot(new THREE.BoxGeometry(x ? 5 : 10, 2, 0.6), 0, 0, 0, S(x / W, y / H, 1.6)), 0xf2f2f2, false);   // 白いラベル
  add(cyl(2, 2, 14, [0, 0, -8], Math.PI / 2, 0, 0, 8), 0x8c969c, false); add(cyl(2.8, 2.8, 14, [0, 0, -20], Math.PI / 2, 0, 0, 8), 0xd8281f, false); add(cyl(2.4, 2.4, 22, [0, 0, -38], Math.PI / 2, 0, 0, 8), 0x1d1e20, false);
  c.hold = arm;
}
const camp = () => { const c = base({ name: "シェルター", skin: 0xf9d48a, pup: 0.26, pupY: -0.02 }); // 0
  c.add("torso", cyl(17, 17, 50, [0, 66, -56]), 0xf2127c).add("torso", cyl(18.5, 18.5, 6, [0, 40, -56]), 0x9aa3a8).add("torso", cyl(16, 19, 8, [0, 94, -56]), 0x3d4650).add("torso", cyl(8, 9, 9, [0, 102, -56]), 0xd8262c);
  shelter(c, "armL", [-47, 50, 9], -0.22);
  c.lift = 0.26; return c; };
const futago = () => { const c = base({ name: "青い道具", skin: 0xffdf82, lid: [-0.3, 0.6, 0.95], pup: 0.3 }), BL = 0x1546f0, DK = 0x0c1440; // 1
  both((d, n) => { c.add("arm" + n, limb([d * 47, 56, 8], [d * 47, 57, 30], 8), BL).add("arm" + n, cyl(9.5, 9.5, 7, [d * 47, 57, 42], Math.PI / 2), DK).add("arm" + n, cyl(6.5, 6.5, 1.5, [d * 47, 57, 46], Math.PI / 2), 0xf4f7ff, false).add("arm" + n, cyl(2, 2, 2, [d * 47, 57, 46.6], Math.PI / 2, 0, 0, 8), DK, false).add("arm" + n, box(5, 9, 8, [d * 47, 68, 36], 0.3), BL).add("arm" + n, limb([d * 47, 62, 12], [d * 47, 70, 4], 3.4), BL); });
  c.add("torso", rot(lathe([[4, 0], [9, 14], [14, 36], [15, 44]], 1, { n: 8, seg: 18 }), -0.18, 0, 0, [0, 42, -46]), 0xee1c1c).add("torso", cyl(17, 17, 6, [0, 88, -55], -0.18), 0x9b9b9b).add("torso", rot(lathe([[12, 0], [6, 7], [4, 14], [0, 18]], 1, { n: 6, seg: 14 }), -0.18, 0, 0, [0, 91, -55.5]), 0xee1c1c);
  for (let i = 0; i < 4; i++) c.add("torso", tube([-1, 0, 1].map(k => [k * (4 + i), 58 + i * 7, -(58 + i * 3.4) + Math.abs(k) * 1.2]), 1, 5), 0xffffff, false);
  c.lift = 0.24; return c; };
const camera = () => { const c = base({ name: "カメラ", skin: 0xf9d48a, lid: ANGRY, pup: 0.34 }), K = 0x35373b; // 2
  c.add("torso", box(30, 20, 14, [0, 62, 47]), K).add("torso", box(13, 7, 10, [0, 75, 47]), K).add("torso", cyl(8.5, 8.5, 8, [0, 61, 57], Math.PI / 2), 0x4c4f55).add("torso", cyl(9.5, 9.5, 9, [0, 61, 65], Math.PI / 2), 0x222428).add("torso", cyl(7, 7, 1.5, [0, 61, 70], Math.PI / 2), 0x7fb8a4, false).add("torso", cap(-2, 62, 66, 7, 7, 5, [-0.3, 0.4, 1], 0.4, 1.1), 0xffffff, false).add("torso", cyl(2.6, 2.6, 3, [-10, 73.5, 47]), 0xc9382e, false);
  both(d => c.add("torso", tube([[d * 15, 68, 45], onB(d * 23, 82, 1, 1), [d * (rB(94) + 0.8), 94, 2], onB(d * 20, 98, -1, 1), onB(0, 99, -1, 1)], 2, 20), 0x1b1b1d, false)); c.diveLift = 0.14; return c; };
const akagami = () => { const SK = 0xffdf82, HR = 0xba2408, c = base({ name: "赤髪", skin: SK, ...HE, eyeY: 122, lid: [-0.32, 0.2, 0.92], pup: 0.4, pupY: 0.1, stub: 1, sleeve: withSkin(SK, sleeve(0xffffff, 20, 10.5)) }); // 5
  const Rh = HAIR_BOB; c.add("head", hair(Rh, [[0, 137], [34, 124], [56, 100], [78, 104], [110, 100], [180, 102]], [1, 6, 5, 4, 3]), HR);
  c.part("tail", 0, 118, -36, "head").add("tail", ell(0, 118, -40, 8, 5, 6), 0x7d1604).add("tail", tube([[3, 118, -42], [8, 104, -51], [7, 90, -54]], 5.5, 10), HR).add("tail", ell(-5, 84, -52, 6, 10, 6), HR).add("tail", ell(7, 90, -54, 5.5, 10, 5.5), HR).add("tail", tube([[-2, 118, -42], [-7, 102, -50], [-5, 84, -52]], 6, 10), HR);
  for (const k of [-1, 0, 1]) c.add("head", tube([[17 + k * 3.4, 133, 31 - k], [18 + k * 3.4, 122, 36.5 - k * 1.8], [19 + k * 3.4, 108, 31 - k * 1.5]], 0.9, 6), 0x6b2a18, false);
  let q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 34; i++) { const a = (rnd() - 0.5) * 2.6, z = 14 + rnd() * 20, k = Math.sqrt(1 - ((z - 10) / 38) ** 2); c.add("head", new THREE.OctahedronGeometry(0.85).translate(Math.sin(a) * 23 * k, 94 - Math.cos(a) * 11 * k, z), 0x5a4030, false); }
  c.add("torso", wear(44, 94, 3), 0xffffff).paint("torso", surfWear(44, 94, 3), `<path d="M-22 96 L22 96 L1 60 Z" fill="#ffdf82"/><path d="M-22 96 L1 60 L22 96 M1 60 L1 46" fill="none" stroke="#1c1a19" stroke-width="2"/>${[[-9, 58], [11, 58], [-9, 50], [11, 50]].map(([x, y]) => `<path d="M${x - 4} ${y - 2} l8 4 M${x - 4} ${y + 2} l8 -4" stroke="#1c1a19" stroke-width="1.6"/>`).join("")}`, [-26, 44, 26, 96]);
  c.add("torso", wear(18, 48, 4.5), 0x5c3d35).paint("torso", surfWear(18, 48, 4.5), `<path d="M-2 18 V48 M-24 34 H-2 M12 26 V46 M12 32 H34 M-16 34 V20" stroke="#1c1a19" stroke-width="1.6" fill="none"/>${[[-20, 40], [-12, 25], [9, 41], [24, 27], [28, 42]].map(([x, y]) => `<g fill="#b3a077"><circle cx="${x - 3}" cy="${y}" r="3.4"/><circle cx="${x + 3}" cy="${y}" r="3.4"/><circle cx="${x}" cy="${y - 3}" r="3.4"/><circle cx="${x}" cy="${y + 3}" r="3.4"/></g><path d="M${x - 5} ${y} h10 M${x} ${y - 5} v10" stroke="#5c3d35" stroke-width="1.2"/>`).join("")}`, [-38, 18, 38, 48]);
  c.add("torso", wear(12, 97, 7, { gap: 1.9, flare: 5, hang: 1 }), 0x17171a); both(d => { c.add("torso", rot(new THREE.SphereGeometry(1, 12, 8).scale(13, 15, 3), -0.35, d * 0.75, d * 0.2, [d * 31, 97, 16]), 0x17171a); for (let i = 0; i < 5; i++) { const y = 26 + i * 11, R = rH(y) + 8 + 5 * (1 - (y - 12) / 85); c.add("torso", ell(d * Math.sin(1.05) * R, y, Math.cos(1.05) * R * 0.97, 1.8, 1.8, 1.8), 0xe8d21a, false); } });
  c.add("torso", limb([-34, 46, 30], [-44, 60, 48], 4), 0x1f7a14).add("torso", ell(-46, 63, 51.5, 5, 5, 5), 0xcfc01a).add("torso", tube([[-35, 47, 32], [-46, 42, 44], [-53, 52, 54], [-47, 62, 53]], 2, 14), 0xcfc01a); return c; };
const takibi = () => { const SK = 0x05cf88, BR = 0x6a2f16, c = base({ name: "ゴブリン", skin: SK, lid: ANGRY, pup: 0.42, tuft: false, eyeY: 120, eyeZ: 19 }); // 6
  c.add("head", lathe([[31, 126], [34, 128], [33, 142], [30, 152], [22, 157], [0, 158]], 0.98, { n: 14 }), BR).add("head", box(1.6, 26, 1.6, [0, 142, 33], -0.08), 0x2a1208, false); for (const y of [138, 147]) c.add("head", box(12, 4, 3, [0, y, 33.5], -0.08), 0x2a1208);
  both(d => { c.add("head", rot(new THREE.CapsuleGeometry(7, 20, 3, 10).scale(0.5, 1, 1), 0, 0, d * 0.06, [d * 32, 118, 2]), d < 0 ? BR : 0xef8a4a); });
  c.add("torso", wear(18, 53, 3.5), BR).add("torso", box(1.4, 22, 1.4, [0, 41, 45], 0.1), 0x2a1208, false); for (const y of [36, 46]) c.add("torso", box(11, 4, 3, [0, y, 45.5]), 0x2a1208);
  both(d => c.add("torso", tube(strap(d, 21, 52, 1.5), 3.6, 24), 0x1f74ad).add("torso", box(14, 10, 4, [d * 22, 48, 41], 0, d * 0.5), 0xe07a42));
  c.add("torso", lathe([[0, 38], [20, 38], [25, 52], [27, 74], [26, 90], [22, 91]], 0.86, { n: 14, at: [0, 0, -62] }), 0x78432b);
  const mini = (x, y, z, h) => { const L = 0xa6cf05; c.add("torso", ell(x, y, z, 12, 16, 11), L).add("torso", rot(lathe([[8, 0], [6, 8], [0, 15]], 1, { n: 5, seg: 10 }), Math.PI / 2, 0, 0, [x, y + 5, z + 7]).scale(1, 1, 1), L); for (const d of [-1, 1]) c.add("torso", ell(x + d * 5.5, y + 16, z + 5, 5.5, 6, 5), 0xffffff).add("torso", cap(x + d * 5.5, y + 16, z + 5, 5.5, 6, 5, [0, -0.1, 1], 0.42, 1.05), INK, false).add("torso", cap(x + d * 5.5, y + 16, z + 5, 5.5, 6, 5, [0, 1, -0.4], 1.2, 1.06), L, false); const k = h, X = k * 45, Y = 121, Z = z + 6; c.add("torso", limb([x + k * 9, y + 4, z + 2], [X - k * 3, Y - 4, Z], 3.4), L).add("torso", ell(X, Y - 1, Z, 5, 5, 5), L);
    c.add("spear", cyl(2.2, 2.2, 122, [X, Y, -26], Math.PI / 2, 0, 0, 8), 0x9c6a45).add("spear", cyl(4, 4, 6, [X, Y, 35], Math.PI / 2, 0, 0, 10), 0x1f74ad).add("spear", rot(new THREE.ConeGeometry(5.5, 22, 8), Math.PI / 2, 0, 0, [X, Y, 49]), 0x8b8f94); };
  c.part("spear", 0, 121, -56);
  mini(-12, 99, -61, -1); mini(12, 101, -63, 1);
  c.add("armR", cyl(2.6, 2.6, 12, [47, 50, 14], Math.PI / 2, 0, 0, 8), 0x9c6a45).add("armR", box(12, 4, 4, [47, 50, 21]), 0x9c6a45).add("armR", rot(new THREE.ConeGeometry(4.5, 24, 6), Math.PI / 2, 0, 0, [47, 50, 34]), 0x8b8f94);
  c.add("armL", (() => { const g = new THREE.TorusGeometry(7.5, 2.4, 6, 14); g.rotateX(Math.PI / 2 - 0.2); g.rotateZ(-0.35); g.translate(-44, 60, 6.5); return g; })(), BR).add("armR", (() => { const g = new THREE.TorusGeometry(7.5, 2.4, 6, 14); g.rotateX(Math.PI / 2 - 0.2); g.rotateZ(0.35); g.translate(44, 60, 6.5); return g; })(), BR); c.lift = 0.36; return c; };
const ribbon = () => { const SK = 0xf7d583, PK = 0xf56a78, GY = 0x67625f, DK = 0x3c3b3f, c = base({ name: "リボン", skin: SK, ...HE, blush: true, iris: [[0x2c3a63, 0.76], [0x7fb0ea, 0.6], [0x1c2340, 0.34]], sock: 0xf1edf0, shoe: 0x4a1a26, sleeve: withSkin(SK, sleeve(GY, 36, 10.5)) }); // 8
  c.add("head", hair(HAIR_BOB, [[0, 116], [13, 122], [26, 119], [41, 120], [55, 101], [74, 84], [100, 92], [180, 92]], [8, 6, 6, 8, 10, 4, 3]), PK);
  both((d, n) => { c.part("ear" + n, d * 37, 126, -8, "head").add("ear" + n, rot(new THREE.SphereGeometry(1, 12, 8).scale(6, 14, 11), 0, 0, -d * 0.35, [d * 43, 134, -8]), DK).add("ear" + n, rot(new THREE.SphereGeometry(1, 12, 8).scale(5, 13, 9), 0, 0, d * 0.35, [d * 44, 118, -10]), DK).add("ear" + n, ell(d * 41, 126, -8, 6, 6, 6), 0x2c2b2f);
    for (const [y, z] of [[139, -3], [131, -12], [115, -5]]) c.add("ear" + n, ell(d * 48.5, y, z, 2, 3.4, 2.4), 0x38c8c4, false);
    for (const [dx, dz, l, w] of [[5, -14, 44, 5], [10, -6, 38, 4.4], [2, -22, 36, 4.4]]) c.add("ear" + n, tube([[d * 40, 122, dz], [d * (42 + dx), 122 - l * 0.45, dz - 3], [d * (43 + dx), 122 - l, dz - 1]], w, 10), PK).add("ear" + n, ell(d * (43 + dx), 122 - l, dz - 1, w, w * 2, w), PK);
    c.add("ear" + n, tube([[d * 42, 118, -2], [d * 52, 98, -4], [d * 51, 74, 0]], 1.8, 10), DK); });
  c.add("torso", wear(44, 95, 3), 0xf8f6fc).paint("torso", surfWear(44, 95, 3), `<path d="M-13 96 L13 96 L0 80 Z" fill="#f7d583"/><path d="M0 80 V44" stroke="#8a86a0" stroke-width="1.4"/>${[72, 64, 56, 49].map(y => `<circle cx="4" cy="${y}" r="1.7" fill="#1c1a19"/>`).join("")}`, [-20, 44, 20, 96]);
  c.add("torso", pleats(50, 24, 43, 50, 13), 0xbccb96).add("torso", wear(32, 96, 6.5, { gap: 1.5, flare: 5, hang: 1 }), GY); both(d => c.add("torso", ell(d * 14, 91, 29, 12, 4.5, 6, [0.5, d * 0.35, -d * 0.5]), 0xf8f6fc)); return c; };
const edamame = () => { const SK = 0xfdeedb, G = 0xb4f783, GD = 0x6b9a22, c = base({ name: "緑の髪", skin: SK, ...HE, blush: true, iris: [[0x6a3310, 0.74], [0xf59a22, 0.6], [0x4a220c, 0.34]], sleeve: withSkin(SK, sleeve(0xffffff, 20, 12, 0xf1efec)) }); // 9
  c.add("head", hair(HAIR_BOB, [[0, 113], [24, 121], [46, 110], [66, 92], [92, 98], [180, 94]], [11, 7, 9, 5, 3]), G);
  both((d, n) => { c.part("ear" + n, d * 18, 146, -2, "head").add("ear" + n, tube([[d * 14, 146, -2], [d * 28, 156, -2], [d * 42, 152, -2]], 8.5, 12), G).add("ear" + n, ell(d * 42, 152, -2, 9, 8.5, 8.5), G).add("ear" + n, rot(new THREE.ConeGeometry(6, 16, 10), 0, 0, -d * 0.35, [d * 47, 163, -2]), G); for (const [x, y] of [[25, 155], [34, 156], [43, 152]]) c.add("ear" + n, ell(d * x, y, 5, 4, 3.6, 3), 0xd8f59a, false);
    c.add("head", tube([[0.13, 130], [0.36, 132.5], [0.6, 135]].map(([a, y]) => { const q = HAIR_BOB(y) + 1; return [d * Math.sin(a) * q, y, Math.cos(a) * q * 0.98 - 1]; }), 1.2, 8), 0x3b5a1e, false); });
  c.add("torso", wear(44, 95, 3), 0xffffff).paint("torso", surfWear(44, 95, 3), `<path d="M-19 97 L19 97 L0 74 Z" fill="#fdeedb"/><path d="M-26 97 L0 71 L26 97" fill="none" stroke="#8d7396" stroke-width="4"/><path d="M0 72 L-5 56 M0 72 L6 57" stroke="#8d7396" stroke-width="4"/><circle cx="0" cy="72" r="5" fill="#b4f783" stroke="#5d7a3a" stroke-width="1.4"/>`, [-30, 50, 30, 97]);
  c.add("torso", wear(18, 56, 4.5), GD).paint("torso", surfWear(18, 56, 4.5), `<path d="M0 18 V42" stroke="#41601a" stroke-width="1.6"/>${[-20, 20].map(x => [50, 43].map(y => `<circle cx="${x}" cy="${y}" r="2.4" fill="#d9c4ef" stroke="#6d6480" stroke-width="1"/>`).join("")).join("")}<path d="M10 24 l6 7 M16 23 l6 7 M-22 25 l6 7" stroke="#a4e04c" stroke-width="1.6"/>`, [-34, 18, 34, 56]);
  both((d, n) => { c.add("torso", tube(strap(d, 20, 54, 4), 3.2, 24), GD).add("leg" + n, cyl(10.5, 11, 5, [d * 14, 20, 0]), 0x86708c); }); return c; };
const ryu = () => { const G = 0xa0db60, CY = 0x7fe2e4, c = base({ name: "りゅう", skin: G, handC: CY, snout: false, tuft: false, eyeY: 130, eyeZ: 12, eyeX: 14, eyeR: [14, 16, 13], iris: [[0x4a3222, 0.62], [0x0d0d0d, 0.42]] }); c.flap = 7; // 10
  c.add("head", ell(0, 113, 24, 24, 12, 30), G).add("head", ell(0, 82, 20, 24, 9, 27, [-0.12, 0, 0]), G).add("head", ell(0, 97, 14, 21, 14, 26), 0xe5484f, false).add("head", ell(0, 91, 23, 14, 5, 18, [-0.1, 0, 0]), CY, false).add("head", ell(0, 100, 22, 10, 8, 19.5), 0xf39a1c, false).add("head", ell(0, 100, 26, 6, 5, 16.6), 0xffe23a, false);
  both(d => { c.add("head", ell(d * 7, 121, 46, 3.4, 2.4, 3), 0x3d3d3d, false); for (const a of [0.25, 0.75, 1.2]) { const x = Math.sin(a) * 21 * d, z = 24 + Math.cos(a) * 27; c.add("head", rot(new THREE.ConeGeometry(3.4, 9, 7), Math.PI, 0, 0, [x, 101, z]), 0xf0e6e0).add("head", new THREE.ConeGeometry(3.4, 9, 7).translate(x * 0.97, 92, z - 5), 0xf0e6e0); } });
  both((d, n) => { c.add("head", rot(new THREE.SphereGeometry(1, 10, 8).scale(9, 6, 2.5), 0, d * 0.5, d * 0.35, [d * 30, 116, -8]), CY).add("head", tube([[d * 24, 112, -4], [d * 34, 122, -10], [d * 40, 126, -13]], 2.2, 8), G);
    c.part("wing" + n, d * 12, 86, -30).add("wing" + n, tube([[d * 12, 82, -30], [d * 30, 116, -44], [d * 52, 122, -48], [d * 72, 110, -50]], 5, 16), G).add("wing" + n, ell(d * 72, 110, -50, 6, 7, 5.5), G).add("wing" + n, tube([[d * 44, 120, -47], [d * 48, 102, -48], [d * 46, 84, -48]], 3.6, 8), G);
    const m = new THREE.Shape(); m.moveTo(14, 80); m.lineTo(31, 116); m.lineTo(52, 121); m.lineTo(70, 109); m.quadraticCurveTo(58, 102, 46, 84); m.quadraticCurveTo(34, 88, 14, 80); const g = new THREE.ExtrudeGeometry(m, { depth: 1.6, bevelEnabled: false, curveSegments: 5 }); if (d < 0) { g.scale(-1, 1, 1); const ix = g.attributes.position.array; for (let i = 0; i < ix.length; i += 9) for (let k = 0; k < 3; k++) { const t = ix[i + k]; ix[i + k] = ix[i + 3 + k]; ix[i + 3 + k] = t; } g.computeVertexNormals(); } { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - 31 - Math.min(18, Math.abs(p.getX(i)) * 0.42 - 4)); } c.add("wing" + n, g, CY, false); });
  c.part("tail", 0, 30, -34).add("tail", tube([[0, 32, -30], [0, 20, -50], [4, 18, -66], [8, 26, -78]], 8, 14), G).add("tail", rot(new THREE.ConeGeometry(8, 18, 10), -0.7, 0, -0.2, [9, 34, -84]), G); for (const [y, z] of [[96, -29], [78, -37], [58, -41]]) c.add("torso", rot(new THREE.ConeGeometry(5, 11, 8), -1.2, 0, 0, [0, y, z - 3]), CY); c.lift = 0.2; return c; };
const sweater = () => { const SK = 0xfcdacb, RD = 0xd23a52, TL = 0x4fbdbb, IV = 0xecece2, c = base({ name: "セーター", skin: SK, ...HE, iris: [[0x74c4b8, 0.76], [0xc4453a, 0.56], [0x1d2548, 0.36]], sock: 0x77706f, shoe: 0x24232b, sleeve: withSkin(SK, sleeve(IV, 34, 12.5, 0xf7f7f0)) }); // 11
  c.add("head", hair(HAIR_BOB, [[0, 119], [15, 123.5], [31, 121], [48, 108], [68, 97], [95, 101], [180, 98]], [9, 7, 7, 7, 4, 3]), RD);
  both(d => { for (const [a, y, r] of [[0.75, 142, 6], [1.0, 137, 4.5], [0.6, 135, 3.4], [2.5, 140, 5]]) { const R = HAIR_BOB(y) - 1.4; c.add("head", ell(d * Math.sin(a) * R, y, Math.cos(a) * R * 0.98 - 1, r, r * 0.8, r), 0x7fd2b6, false); } });
  c.add("torso", wear(34, 95, 6.5, { flare: 2 }), IV).paint("torso", surfWear(34, 95, 6.5, 2), `<path d="M-29 98 L29 98 L0 68 Z" fill="#4fbdbb"/><path d="M-10 98 L10 98 L0 86 Z" fill="#fcdacb"/><path d="M-4 86 L4 86 L6 74 L0 68 L-6 74 Z" fill="#c5283a"/><path d="M-5 80 L5 83 M-6 75 L5 78" stroke="#33232b" stroke-width="2.4"/><path d="M-31 98 L0 66 L31 98" fill="none" stroke="#5a3540" stroke-width="4"/><path d="M-3 88 L-12 78 L-20 90 M3 88 L12 78 L20 90" fill="none" stroke="#2b6f70" stroke-width="1.6"/><rect x="18" y="42" width="10" height="7" fill="#d8262c" stroke="#1c1a19" stroke-width="1"/>`, [-34, 38, 34, 98]);
  c.add("torso", wear(29, 37, 8), 0xf7f7f0).paint("torso", surfWear(29, 37, 8), Array.from({ length: 11 }, (_, i) => `<path d="M${-40 + i * 8} 29 v8" stroke="#a8a89c" stroke-width="1.4"/>`).join(""), [-44, 29, 44, 37]);
  c.add("torso", pleats(48, 17, 45, 32, 13), TL); both((d, n) => c.add("leg" + n, cyl(9.4, 9.6, 2.4, [d * 14.6, 17, 0]), 0x6b2f3e, false)); return c; };
const murasaki = () => { const SK = 0xfeeed9, PU = 0x633084, BK = 0x3a3735, c = base({ name: "紫の髪", skin: SK, ...HE, iris: [[0x3d1f7a, 0.76], [0x7a45c9, 0.55], [0xf3c4ee, 0.2]], shoe: 0x222123, sleeve: withSkin(SK, sleeve(BK, 36, 11)) }); // 13
  const LONG = radiusAt([[55.5, 40], [55, 48], [53, 60], [50, 75], [47, 88], [42.5, 100], [39.5, 111], [37, 127], [31, 140], [20, 149], [9, 152.6], [0, 153]]);   // マントの外がわを通って腰まで
  c.add("head", hair(y => LONG(y), [[0, 122], [12, 122.5], [24, 123], [38, 121], [52, 50], [67, 92], [100, 92], [118, 50], [140, 45], [160, 46], [180, 44]], [3, 3, 3, 10, 8, 3, 8, 6, 5, 4]), PU); c.headUp = 0.12;
  for (const [a, h] of [[-0.95, 9], [-0.7, 7], [0.7, 7], [0.95, 9], [-0.45, 6], [0.45, 6]]) c.add("head", tube([0, 1, 2].map(i => { const y = 144 - i * h / 2, q = HAIR_BOB(y) + 0.1; return [Math.sin(a) * q, y, Math.cos(a) * q * 0.98 - 1]; }), 1.1, 6), 0xf0b9d2, false);
  c.add("torso", wear(12, 95, 2.5, { flare: 4, hang: 1 }), 0xf3f0ee).paint("torso", surfWear(12, 95, 2.5, 4, 1), `<path d="M-30 46 H30 M-30 50 H30" stroke="#55504e" stroke-width="1.4"/><path d="M0 92 V50" stroke="#8d8885" stroke-width="1.4"/>${[84, 76, 68, 60].map(y => `<circle cx="0" cy="${y}" r="2.2" fill="#fff" stroke="#55504e" stroke-width="1.2"/>`).join("")}<path d="M-14 82 V58 M-8 84 V60 M9 84 V60 M15 82 V58 M-14 40 L-17 16 M-4 42 L-5 14 M7 42 L9 16 M16 40 L20 18" stroke="#a9a3a0" stroke-width="1.6" stroke-linecap="round"/>`, [-30, 12, 30, 95]);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; c.add("torso", ell(Math.sin(a) * 31, 95, Math.cos(a) * 30, 6, 4, 4, [0, a, 0]), 0xf7f5f3); }
  c.add("torso", wear(8, 93, 6, { gap: 1.15, flare: 7, hang: 1 }), BK); c.add("torso", tube([[-24, 80, 38], [-40, 90, 6], [-30, 92, -26], [0, 90, -41], [30, 92, -26], [40, 90, 6], [24, 80, 38]], 5, 28), 0x2d2a29); both(d => c.add("torso", ell(d * 24, 80, 38, 5, 5, 5), 0x2d2a29)); return c; };
function robo() { // 14
  const P = 0x6b46a0, D = 0x33256e, G = 0x8fe86c, K = 0x111114, c = new Rig({ name: "ロボット" }), bd = [[0, 16], [22, 17], [36, 28], [43, 48], [41, 68], [34, 88], [20, 98], [0, 100]], rb = radiusAt(bd);
  c.part("torso").add("torso", lathe(bd, 0.95), P); for (const [a, b, col, k] of [[47, 52, K, 2], [58, 63, K, 2], [52.5, 57.5, P, 4.5], [63.5, 70, P, 4.5], [36, 46.5, D, 3]]) c.add("torso", lathe([0, 1, 2].map(i => { const y = a + (b - a) * i / 2; return [rb(y) + k, y]; }), 0.95, { n: 3 }), col, k > 4);
  both(d => c.add("torso", box(24, 13, 12, [d * 16, 83, 25], -0.35, d * 0.42, d * 0.16), P).add("torso", box(15, 7, 5, [d * 9, 74, 34], -0.1, d * 0.25, d * 0.3), 0xc9c9cf));
  c.add("torso", limb([0, 90, 34], [0, 70, 38.5], 2), G).add("torso", (() => { const g = new THREE.TorusGeometry(21, 5, 8, 22); g.rotateX(Math.PI / 2); g.translate(0, 98, 2); return g; })(), 0xe8890c);
  c.add("torso", rot(new THREE.ConeGeometry(9, 22, 4).scale(1, 1, 0.5), Math.PI, 0, 0, [0, 50, 45]), P);
  c.part("head", 0, 98, 2).add("head", ell(0, 120, 0, 25, 25, 27), P).add("head", ell(0, 110, 17, 19, 10, 19), D).add("head", rot(lathe([[15, 0], [12, 10], [6, 20], [0, 25]], 0.8, { n: 7, seg: 14 }), Math.PI - 0.35, 0, 0, [0, 107, 18]), 0x7285d6).add("head", rot(new THREE.ConeGeometry(15, 24, 4).scale(1, 1, 0.55), 2.0, 0, 0, [0, 119, 29]), P);
  c.add("head", tube([[0, 128, 25], [0, 142, 34], [0, 146, 37]], 4, 8), G).add("head", rot(new THREE.ConeGeometry(3.6, 46, 8), 0.5, 0, 0, [0, 164, 46]), P);
  both((d, n) => {
    c.add("head", ell(d * 11.5, 116, 24, 8, 4.4, 4.5, [0, d * 0.45, d * 0.32]), K, false).add("head", ell(d * 11.5, 116, 26.8, 5.4, 2.2, 3, [0, d * 0.45, d * 0.32]), 0xfff6c2, false);
    c.add("torso", box(11, 66, 17, [d * 41, 108, -8], 0, 0, -d * 0.1), K).add("torso", box(11.6, 15, 17.6, [d * 44.4, 142, -8], 0, 0, -d * 0.1), G).add("torso", box(6, 24, 12, [d * 44, 90, 6], 0, 0, -d * 0.1), G).add("torso", box(6.4, 9, 7, [d * 38, 102, 12], 0, d * 0.4, -d * 0.1), 0xc92a22);
    c.part("arm" + n, d * 38, 80, 2).add("arm" + n, ell(d * 43, 78, 4, 11, 11, 11), P).add("arm" + n, ell(d * 52, 78, 5, 3, 6, 6), K, false).add("arm" + n, limb([d * 45, 70, 5], [d * 50, 52, 9], 6.5), P).add("arm" + n, cyl(8.4, 8.4, 5, [d * 49.5, 55, 8.5], 0.15, 0, d * 0.25), G).add("arm" + n, ell(d * 51, 45, 11, 7.5, 9, 7.5), D);
    c.part("leg" + n, d * 16, 28).add("leg" + n, lathe([[9, 8], [11, 18], [15, 30]], 1, { n: 5, seg: 16, at: [d * 16, 0, 0] }), P).add("leg" + n, cyl(8.6, 8.6, 5, [d * 16, 11, 3]), G).add("leg" + n, ell(d * 17, 6, 9, 10, 6, 17), P);
  });
  return c;
}

export const LIST = [[15, penta], [16, panda], [17, piyo], [18, mike], [19, mochi], [20, mogu], [21, meeko], [22, pukari], [23, kumao], [24, bunta], [0, camp], [1, futago], [2, camera], [3, takkyu], [4, wafuku], [5, akagami], [6, takibi], [7, pinkbob], [8, ribbon], [9, edamame], [10, ryu], [11, sweater], [12, knit], [13, murasaki], [14, robo]];
export async function build(id, faceFn, e = "n") { const f = LIST.find(l => l[0] === id)[1], c = f(o => faceFn(Object.assign({}, o), e)); c.id = id; c.done(); await Promise.all(c.wait); return c; }

// ======================================================================
// ここから下はジェンガ用のつけたし（_mockup/jenga-chars-add.js）。表情・しぐさ・涙などの演出
// 表情: n ふつう / h よろこび / c 泣き / p あせり / b 息を吹く
// ======================================================================
const FT = "<!--FACE-->", FACES = ["n", "h", "c", "p", "b"];
let lastFace = null;   // いま作っているキャラの顔の寸法（F(o) で受けとり、すぐあとの decal で使う）

// いつものキャラの顔（cute-chars.js の face から、まわりに飛ぶ星・汗・風をのぞいたもの。それらは下の fx で立体にする）
function faceSvg(o, e) {
  const O = "#3b3029", PK = "#f6a3a3", OR = "#f5a52b", S = w => `stroke="${O}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
  const { x, y, g } = o, m = o.m || "w", my = y + (o.my || 10), lt = o.patch, ck = o.ck || 9, cy = o.cy || 8; let s = "";
  for (const d of [-1, 1]) s += e === "b" ? `<ellipse cx="${x + d * (g + ck + 1)}" cy="${y + cy + 2}" rx="10" ry="8" fill="${PK}" opacity=".95"/>` : `<ellipse cx="${x + d * (g + ck)}" cy="${y + cy}" rx="6.5" ry="4.2" fill="${PK}" opacity=".9"/>`;
  for (const d of [-1, 1]) {
    const ex = x + d * g;
    if (e === "n" || e === "b") s += lt ? `<circle cx="${ex}" cy="${y}" r="5.5" fill="#fff"/><circle cx="${ex}" cy="${y + .5}" r="3.2" fill="${O}"/>` : `<ellipse cx="${ex}" cy="${y}" rx="4" ry="5" fill="${O}"/><circle cx="${ex + 1.3}" cy="${y - 1.8}" r="1.4" fill="#fff"/>`;
    if (e === "h") s += `<path d="M${ex - 5.5} ${y + 2} Q${ex} ${y - 6} ${ex + 5.5} ${y + 2}" fill="none" stroke="${lt ? "#fff" : O}" stroke-width="3.6" stroke-linecap="round"/>`;
    if (e === "c") s += `<rect x="${ex - 3}" y="${y + 3}" width="6" height="${Math.min(o.tear || 24, 20)}" rx="3" fill="#9ad8f5" stroke="#5bb0dd" stroke-width="1.5"/><path d="M${ex + d * 5} ${y - 4.5} L${ex - d * 3} ${y} L${ex + d * 5} ${y + 4.5}" fill="none" stroke="${lt ? "#fff" : O}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (e === "p") s += `<circle cx="${ex}" cy="${y}" r="7.2" fill="#fff" stroke="${O}" stroke-width="2.4"/><circle cx="${ex}" cy="${y + .5}" r="2.3" fill="${O}"/>`;
  }
  if (o.nose) s += `<ellipse cx="${x}" cy="${my - 5}" rx="${o.nose[0]}" ry="${o.nose[1]}" fill="${o.nose[2] || O}" stroke="${O}" stroke-width="1.5"/>`;
  if (m === "w") {
    if (e === "n") s += `<path d="M${x - 6} ${my} Q${x - 3} ${my + 4.5} ${x} ${my} Q${x + 3} ${my + 4.5} ${x + 6} ${my}" fill="none" ${S(2.6)}/>`;
    if (e === "h") s += `<path d="M${x - 7} ${my - 1} Q${x} ${my + 12} ${x + 7} ${my - 1} Z" fill="#e0605a" ${S(2.4)}/>`;
    if (e === "c") s += `<ellipse cx="${x}" cy="${my + 3}" rx="5" ry="6" fill="#c9504b" ${S(2.4)}/>`;
    if (e === "b") s += `<ellipse cx="${x}" cy="${my + 1}" rx="4.2" ry="4.6" fill="#e0605a" ${S(2.6)}/><ellipse cx="${x}" cy="${my + 1}" rx="1.6" ry="2" fill="#8a2f2b"/>`;
    if (e === "p") s += `<path d="M${x - 8} ${my + 2} l2.7 -3 l2.7 3 l2.7 -3 l2.7 3 l2.7 -3 l2.7 3" fill="none" ${S(2.4)}/>`;
  } else {   // くちばし（上のくちばしは立体。開いた口だけ下に描く）
    if (e === "h" || e === "c") s += `<path d="M${x - 9} ${my + 1} Q${x} ${my + (e === "c" ? 18 : 15)} ${x + 9} ${my + 1} Z" fill="#e0605a" ${S(2.4)}/>`;
  }
  return s;
}

// かくしキャラ: 目と下あごを別の部品に分けて、表情ごとの目をつける（base のいちばん最後、髪や服をつける前によぶ）
function splitFace(c, o) {
  const H = c.parts.head, ey = o.eyeY || 126, ez = o.eyeZ || 13, X = o.eyeX || 12.5, E = o.eyeR || [12, 15, 11], S = o.skin, closed = o.snout === false ? 0xffffff : S;
  const inEye = g => { const a = g.attributes.position.array; for (const d of [-1, 1]) { let ok = true; for (let i = 0; i < a.length && ok; i += 3) ok = Math.hypot((a[i] - d * X) / E[0], (a[i + 1] - ey) / E[1], (a[i + 2] - ez) / E[2]) < 1.25; if (ok) return true; } return false; };
  c.part("eyes", 0, 96, 0, "head");
  for (const w of ["a", "b"]) { c.parts.eyes[w] = H[w].filter(([g]) => inEye(g)); H[w] = H[w].filter(([g]) => !inEye(g)); }
  const on = (x, u, v, k = 1.03) => { const q = Math.sqrt(Math.max(0.05, 1 - u * u - v * v)); return [x + u * E[0] * k, ey + v * E[1] * k, ez + q * E[2] * k]; };
  c.part("eyeH", 0, 96, 0, "head").part("eyeC", 0, 96, 0, "head").part("eyeP", 0, 96, 0, "head");
  both(d => {
    const x = d * X;
    c.add("eyeH", ell(x, ey, ez, ...E), closed).add("eyeH", tube([[-.62, -.2], [-.36, .12], [0, .26], [.36, .12], [.62, -.2]].map(([u, v]) => on(x, u, v)), 1.7, 20), INK, false);
    c.add("eyeC", ell(x, ey, ez, ...E), closed).add("eyeC", tube([[.5, .42], [.1, .2], [-.3, 0]].map(([u, v]) => on(x, d * u, v)), 1.7, 10), INK, false).add("eyeC", tube([[-.3, 0], [.1, -.2], [.5, -.42]].map(([u, v]) => on(x, d * u, v)), 1.7, 10), INK, false);
    c.add("eyeP", ell(x, ey, ez, ...E), 0xffffff).add("eyeP", cap(x, ey, ez, ...E, [0, 0, -1], 1.5, 1.03), S, false).add("eyeP", cap(x, ey, ez, ...E, [-d * 0.1, 0, 1], 0.2, 1.03), INK, false);
  });
  if (o.snout !== false) {   // 下あご（H.a の 2 番目）を開け閉めできるように
    const low = H.a.splice(1, 1)[0]; c.part("jaw", 0, 100, 4, "head"); c.parts.jaw.a.push(low);
    c.part("mouthIn", 0, 100, 4, "head").add("mouthIn", ell(0, 96, 20, 17, 6, 21), 0x9c2f35, false);
    c.part("puff", 0, 100, 4, "head"); both(d => c.add("puff", ell(d * 18, 101, 27, 9, 8, 9), S));
  }
  c.eye = [X, ey, ez + E[2]]; c.mouth = o.snout === false ? [0, 97, 54] : [0, 99, 60];
  return c;
}

const faceImg = new Map();   // "キャラ番号+表情" → 絵（同じキャラを 2 体出すときは使いまわす）
const smooth01 = u => u * u * (3 - 2 * u), frac = v => v - Math.floor(v);
const FXG = { tear: new THREE.SphereGeometry(0.034, 10, 8).scale(0.8, 1.25, 0.8), puff: new THREE.SphereGeometry(0.05, 10, 8), star: (() => { const s = new THREE.Shape(), r = 0.085; s.moveTo(0, r); for (const [x, y] of [[r, 0], [0, -r], [-r, 0], [0, r]]) s.quadraticCurveTo(0, 0, x, y); return new THREE.ShapeGeometry(s, 6); })() };
const FXM = { tear: new THREE.MeshStandardMaterial({ color: 0x8fd0f2, roughness: 0.25, emissive: 0x2f7fae, emissiveIntensity: 0.45 }), puff: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.62, depthWrite: false }), star: new THREE.MeshBasicMaterial({ color: 0xffd34d, side: THREE.DoubleSide }) };
const FXN = { c: ["tear", 12], p: ["tear", 4], h: ["star", 5], b: ["puff", 12] };

Object.assign(Rig.prototype, {
  setFace(e) {
    if (this.fe === e) return; this.fe = e; const p = this.parts;
    if (p.eyes) { p.eyes.g.visible = e === "n" || e === "b"; p.eyeH.g.visible = e === "h"; p.eyeC.g.visible = e === "c"; p.eyeP.g.visible = e === "p"; }
    if (p.jaw) { p.mouthIn.g.visible = e === "h" || e === "c"; p.puff.g.visible = e === "b"; }
    if (this.fd) { const im = this.fd.im[e]; if (im.complete && im.naturalWidth) this.drawFace(e); else im.addEventListener("load", () => { if (this.fe === e) this.drawFace(e); }, { once: true }); }
  },
  drawFace(e) { const { cv, t, im } = this.fd, g = cv.getContext("2d"); g.clearRect(0, 0, 512, 512); g.drawImage(im[e], 0, 0, 512, 512); t.needsUpdate = true; },
  // しぐさ。st: idle / turn（番で考え中）/ pull（引きぬき中）/ carry（運んで置く）/ blow / happy / cry / panic
  //   o.dt 経過秒、o.aim 右手をのばす先（ワールド座標）、o.face 表情、o.age そのしぐさを始めてからの秒
  act(st, t, o = {}) {
    const p = this.parts, B = this.body, s = Math.sin, R = (n, x = 0, y = 0, z = 0) => p[n] && p[n].g.rotation.set(x, y, z), age = o.age || 0;
    this.pose("idle", t); let hop = 0;
    if (st === "turn") { B.rotation.set(0.05, 0, s(t * 1.9) * 0.055); R("head", 0.04, s(t * 1.3) * 0.12); R("armL", -0.25, 0, -0.1); R("armR", -0.45, 0, 0.1); }
    if (st === "pull") { B.rotation.set(0.12, 0, s(t * 34) * 0.012); B.position.x = s(t * 41) * 0.006; R("armL", -0.7, 0, -0.55); R("tail", 0.3); }
    if (st === "carry") { B.rotation.set(-0.05, 0, s(t * 2.4) * 0.03); R("armL", 0, 0, -0.7); R("head", -0.18); }
    if (st === "blow") { const u = Math.min(1, age / 0.3), v = Math.min(1, Math.max(0, (age - 0.3) / 0.15)); B.rotation.x = -0.16 * smooth01(u) + 0.36 * smooth01(v); B.scale.set(1 + 0.05 * (u - v), 1, 1 + 0.05 * (u - v)); R("armL", 0.7, 0, -0.4); R("armR", 0.7, 0, 0.4); }
    if (st === "happy") {
      hop = Math.abs(s(t * 5.1)); const q = (1 - hop) ** 3; B.position.y = hop * 0.36 + (this.move === "float" ? 0.08 : 0); B.scale.set(1 + q * 0.09, 1 - q * 0.12, 1 + q * 0.09); B.rotation.z = s(t * 5.1) * 0.05;
      R("armL", -0.2, 0, -2.0 + s(t * 16) * 0.22); R("armR", -0.2, 0, 2.0 - s(t * 16) * 0.22); R("legL", 0.35 * hop, 0, -0.12 * hop); R("legR", 0.35 * hop, 0, 0.12 * hop); R("earL", 0.25 - 0.5 * hop); R("earR", 0.25 - 0.5 * hop); R("tail", 0.2, s(t * 14) * 0.5);
    }
    if (st === "cry") { const k = s(t * 6.2); B.rotation.x = 0.1; B.scale.set(1 + 0.02 * k, 1 - 0.03 * k, 1 + 0.02 * k); B.position.x = s(t * 25) * 0.005; R("head", 0.1 + 0.03 * k, 0, s(t * 3.1) * 0.05); R("armL", -1.0, 0, -0.35 + k * 0.06); R("armR", -1.0, 0, 0.35 - k * 0.06); R("earL", -0.35); R("earR", -0.35); R("tail", 0.5); }
    if (st === "panic") { B.position.x = s(t * 38) * 0.012; B.rotation.set(-0.08, 0, s(t * 9) * 0.05); R("armL", -0.4, 0, -1.7 + s(t * 20) * 0.35); R("armR", -0.4, 0, 1.7 + s(t * 20 + 1) * 0.35); }
    if (this.hold) { const g = p[this.hold].g.rotation; g.set(g.x * 0.2, 0, g.z * 0.12); }   // 大きい物を持つ手は、あまりふらない
    if (o.aim && p.armR && this.armDir && this.hold !== "armR") {
      const A = p.armR.g, d = A.parent.worldToLocal(this._v || (this._v = new THREE.Vector3()).copy(o.aim)); d.sub(A.position).normalize(); if (d.z < 0.15) { d.z = 0.15; d.normalize(); }
      A.quaternion.setFromUnitVectors(this.armDir, d);
    }
    if (p.jaw) R("jaw", { h: 0.3, c: 0.36, b: 0.05 }[o.face] || 0);
    // しぐさの切りかわりをなめらかに（羽ばたきは速いのでそのまま）
    const k = this.warm ? 1 - Math.exp(-(o.dt || 0.016) * 15) : 1; this.warm = true;
    for (const n in p) { if (n.startsWith("wing")) continue; const g = p[n].g, q = p[n].q || (p[n].q = g.quaternion.clone()); q.slerp(g.quaternion, k); g.quaternion.copy(q); }
    const b = this.bs || (this.bs = { p: B.position.clone(), q: B.quaternion.clone(), s: B.scale.clone() }); b.p.lerp(B.position, Math.min(1, k * 1.6)); b.q.slerp(B.quaternion, k); b.s.lerp(B.scale, Math.min(1, k * 1.6)); B.position.copy(b.p); B.quaternion.copy(b.q); B.scale.copy(b.s);
    this.hopH = hop; this.setFace(o.face || "n"); this.fx(o.face || "n", t);
  },
  // 涙・汗・星・息。時刻だけで決まる（ためておく状態はない）
  fx(e, t) {
    if (!this.fxs) this.fxs = {}; for (const k in this.fxs) this.fxs[k].visible = k === e && !this.dim;
    const N = FXN[e]; if (!N || this.dim) return; const P = this.parts.head || this.parts.torso, C = (m, x, y, z) => m.position.set((x - P.p[0]) * U, (y - P.p[1]) * U, (z - P.p[2]) * U);
    let G = this.fxs[e]; if (!G) { G = this.fxs[e] = new THREE.Group(); for (let i = 0; i < N[1]; i++) { const m = new THREE.Mesh(FXG[N[0]], FXM[N[0]]); if (e === "b") m.renderOrder = 4; G.add(m); } P.g.add(G); }
    const [ex, ey, ez] = this.eye, [, my, mz] = this.mouth;
    G.children.forEach((m, i) => {
      const d = i % 2 ? 1 : -1;
      if (e === "c") { const u = frac(t * 1.25 + i / N[1]), w = 1 + 0.35 * s1(i); C(m, d * (ex + 5 + 30 * u * w), ey + 3 + 34 * u - 78 * u * u, ez + 3 + 7 * u); m.scale.setScalar(1.15 * Math.min(1, u * 6) * (1 - 0.35 * u)); }
      if (e === "p") { const u = frac(t * 0.85 + i / N[1]); C(m, d * (ex + 26 + 12 * u), ey + 22 - 16 * u, ez - 6); m.scale.setScalar(1.5 * Math.sin(Math.PI * u)); }
      if (e === "h") { const u = frac(t * 0.9 + i * 0.37), a = [-1.15, 1.15, -0.62, 0.66, 0.05][i]; const ty = Math.min(this.top / U, ey + 62) - 22; C(m, Math.sin(a) * 66, ty + Math.cos(a) * 44, 8); m.rotation.z = u * 0.9; m.scale.setScalar(1.25 * Math.sin(Math.PI * u)); }
      if (e === "b") { const u = frac(t * 1.7 + i / N[1]); C(m, s1(i) * 20 * u, my + (s1(i + 7) * 13 + 24) * u, mz + 4 + 74 * u); m.scale.setScalar((0.5 + 2.6 * u) * (u > 0.75 ? (1 - u) * 4 : 1)); }
    });
  },
  // うすく見せる（自分の視点のすぐ前にいるとき）。先に奥行きだけ描いて、体の中が透けないようにする
  setDim(on) {
    if (!!this.dim === on) return; this.dim = on;
    if (!this.pre) { this.pre = []; this.root.traverse(m => { if (m.isMesh && m.material === bodyMat) this.pre.push(m); }); this.pre = this.pre.map(m => { const q = new THREE.Mesh(m.geometry, preMat); q.renderOrder = 6; m.parent.add(q); return [m, q]; }); this.lines = []; this.decs = []; this.root.traverse(m => { if (m.isMesh && m.material === lineMat) this.lines.push(m); if (m.isMesh && m.userData.decal) this.decs.push(m); }); }
    for (const [m, q] of this.pre) { m.material = on ? dimMat : bodyMat; m.renderOrder = on ? 7 : 0; q.visible = on; }
    for (const m of this.lines) m.visible = !on; for (const m of this.decs) { m.material.opacity = on ? DIM : 1; m.renderOrder = on ? 8 : 2; }
  },
  dispose() { this.root.removeFromParent(); this.root.traverse(m => { if (!m.isMesh || Object.values(FXG).includes(m.geometry)) return; m.geometry.dispose(); if (m.userData.decal) { m.material.map.dispose(); m.material.dispose(); } }); },
});
const s1 = i => Math.sin(i * 12.9898) * 0.98;
const DIM = 0.2, preMat = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true }), dimMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, transparent: true, opacity: DIM, depthFunc: THREE.LessEqualDepth });

const zMax = new Map();
// キャラを 1 体作る（絵の読みこみを待たずに返す。顔は読めしだい出る）
export function make(id) {
  const f = (LIST.find(l => l[0] === id) || LIST[0])[1], c = f(o => { lastFace = o; return FT; }); c.id = id;
  if (!c.eye) { c.eye = [11.5, 116, 30]; c.mouth = [0, 104, 38]; }   // ロボット
  if (c.fd) { const { tpl, box: [x0, y0, x1, y1], o } = c.fd; c.fd.im = {}; for (const e of FACES) { const k = id + e; if (!faceImg.has(k)) { const im = new Image(); im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" preserveAspectRatio="none" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}">${tpl.replace(FT, faceSvg(o, e))}</svg>`); faceImg.set(k, im); } c.fd.im[e] = faceImg.get(k); } }
  if (c.parts.armR) { const A = c.parts.armR, b = new THREE.Box3(); A.a.forEach(([g], i) => { if (i < 2) { g.computeBoundingBox(); b.union(g.boundingBox); } }); const m = b.getCenter(new THREE.Vector3()); c.armDir = m.sub(v3(...A.p)); c.armDir.y = Math.min(c.armDir.y, -4); c.armDir.normalize(); }
  c.done(); for (const w of c.wait) w.catch(() => {});
  if (!zMax.has(id)) zMax.set(id, new THREE.Box3().setFromObject(c.root).max); const mx = zMax.get(id); c.zf = mx.z; c.top = mx.y;   // 前へどれだけ出ているか・背の高さ
  c.setFace("n"); return c;
}
// 泣いている人の上の雨雲（fx と同じく時刻だけで動く）
export function rainCloud() {
  const G = new THREE.Group(), g = merge([[0, 0, 0, 24, 17, 18], [-24, -4, 0, 17, 12, 14], [24, -4, 0, 17, 12, 14], [-11, 9, -2, 15, 12, 13], [13, 8, -2, 14, 11, 12]].map(q => [ell(...q), 0x8596b1])); g.scale(U, U, U);
  const l = g.clone(); l.deleteAttribute("color"); G.add(new THREE.Mesh(g, bodyMat), new THREE.Mesh(l, lineMat)); const rain = []; const rg = new THREE.CapsuleGeometry(0.009, 0.09, 2, 6);
  for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(rg, FXM.tear); G.add(m); rain.push(m); }
  return { root: G, act(t, y) { G.position.set(Math.sin(t * 1.3) * 0.05, y, 0); rain.forEach((m, i) => { const u = frac(t * 1.35 + i * 0.381); m.position.set(((i * 5) % 14 / 13 - 0.5) * 0.62, -0.14 - u * 0.75, s1(i) * 0.16 + 0.05); m.scale.setScalar(u > 0.85 ? (1 - u) / 0.15 : 1); }); }, dispose() { G.removeFromParent(); g.dispose(); l.dispose(); rg.dispose(); } };
}

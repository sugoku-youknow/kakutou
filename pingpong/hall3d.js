// hall3d.js（2026-12-24 作成）: ゆび卓球の見た目の部品。会場（床・フェンス・観客席・観客・照明）、卓球台とネット、キャラをえらんでいない人の選手
// 見た目だけ。台・フェンスの大きさと場所、動ける範囲、当たりの計算は index.html のまま（ここには計算はない）
// 軽くするために: 動かない物は 1 つにまとめ（頂点の色）、観客は「同じ形をたくさん」（InstancedMesh）で、動きは頂点シェーダーで作る。絵はすべて、はじめに 1 回だけ描く
import * as THREE from "three";
import { bodyMat, lineMat, face } from "./chars3d.js?v=1";
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const seeded = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };   // いつも同じ並びになる乱数
const GOTHIC = '"Hiragino Sans","Noto Sans JP","Yu Gothic",system-ui,sans-serif', MINCHO = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif', POSTER = 'Impact,"HelveticaNeue-CondensedBlack","Avenir Next Condensed",Haettenschweiler,' + GOTHIC;

// ===== 絵（テクスチャ） =====
function paint(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); return c; }
function tex(c, rep, srgb = true) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
let _noise = null;
const noise = () => _noise || (_noise = paint(256, 256, (g, w, h) => { const r = seeded(7), d = g.createImageData(w, h); for (let i = 0; i < d.data.length; i += 4) { const v = (r() + r()) * 127; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }));
// こまかいざらつき（いろいろな大きさの点を重ねる）
function grain(g, w, h, list) { for (const [s, a, mode] of list) { g.save(); g.globalAlpha = a; g.globalCompositeOperation = mode || "overlay"; g.scale(s, s); g.fillStyle = g.createPattern(noise(), "repeat"); g.fillRect(0, 0, w / s, h / s); g.restore(); } }
// 競技用のゴムの床: 細かい粒、1.5 m ごとの継ぎ目、くつのこすれた跡（3 m 四方）
const matFloor = () => paint(1024, 1024, (g, w, h) => {
  const r = seeded(21); g.fillStyle = "#c4c4c4"; g.fillRect(0, 0, w, h); grain(g, w, h, [[1, 0.5], [2, 0.3], [4, 0.22], [16, 0.22]]);
  for (let i = 0; i < 46; i++) { const x = r() * w, y = r() * h, a = r() * 6.3, R = 20 + r() * 90; g.strokeStyle = r() < 0.6 ? `rgba(20,10,10,${0.05 + r() * 0.1})` : `rgba(255,255,255,${0.05 + r() * 0.09})`; g.lineWidth = 1 + r() * 5; for (const ox of [0, -w, w]) for (const oy of [0, -h, h]) { g.beginPath(); g.arc(x + ox, y + oy, R, a, a + 0.2 + r() * 0.01 + 0.5); g.stroke(); } }
  for (const x of [0, 512]) { g.fillStyle = "rgba(0,0,0,.34)"; g.fillRect(x, 0, 3, h); g.fillStyle = "rgba(255,255,255,.22)"; g.fillRect(x + 3, 0, 2, h); }
});
// 体育館の木の床: はば 7.5 cm の細い板を、長さをばらばらにならべる（2.4 m 四方）
const woodFloor = (base, seed) => paint(1024, 1024, (g, w, h) => {
  const r = seeded(seed), n = 32, pw = w / n;
  for (let i = 0; i < n; i++) {
    let y = -r() * 500;
    while (y < h) {
      const L = 380 + r() * 420, k = 0.9 + r() * 0.17, t = (r() - 0.5) * 12;
      const board = oy => {
        g.fillStyle = `rgb(${base.map((v, q) => Math.round(clamp(v * k + (q === 0 ? t : q === 2 ? -t : 0), 0, 255))).join()})`; g.fillRect(i * pw, oy, pw, L);
        g.fillStyle = "rgba(35,16,4,.5)"; g.fillRect(i * pw, oy, pw, 2); g.fillStyle = "rgba(255,240,210,.18)"; g.fillRect(i * pw, oy + 2, pw, 1.5);
      };
      board(y); if (y + L > h && y < h) board(y - h);
      y += L;
    }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const x = i * pw + 3 + r() * (pw - 6), y = r() * h, L = 120 + r() * 420; g.strokeStyle = `rgba(74,36,8,${0.05 + r() * 0.09})`; g.lineWidth = 0.8 + r() * 1.6; for (const oy of [0, -h]) { g.beginPath(); g.moveTo(x, y + oy); g.bezierCurveTo(x + (r() - 0.5) * 9, y + oy + L * 0.3, x + (r() - 0.5) * 9, y + oy + L * 0.7, x, y + oy + L); g.stroke(); } }
  g.fillStyle = "rgba(40,18,4,.42)"; for (let i = 0; i < n; i++) g.fillRect(i * pw - 0.8, 0, 1.6, h);
  grain(g, w, h, [[1, 0.14], [8, 0.16]]);
});

// ===== 動かない物を 1 つにまとめる =====
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color(), _n3 = new THREE.Matrix3(), _p = V();
// 同じ角（場所・向き・色などが全部同じ）を 1 つにまとめる。見た目は同じで、頂点の計算が 1/3〜1/4 になる
function weld(G) {
  const names = Object.keys(G.attributes), A = names.map(k => G.attributes[k]), n = A[0].count, map = new Map(), idx = new Array(n), keep = [];
  for (let i = 0; i < n; i++) { let key = ""; for (const a of A) for (let j = 0; j < a.itemSize; j++) key += Math.round(a.array[i * a.itemSize + j] * 1e4) + ","; let v = map.get(key); if (v == null) { v = keep.length; map.set(key, v); keep.push(i); } idx[i] = v; }
  const R = new THREE.BufferGeometry(); R.setIndex(idx);
  names.forEach((k, q) => { const a = A[q], z = a.itemSize, B = new a.array.constructor(keep.length * z); keep.forEach((i, o) => { for (let j = 0; j < z; j++) B[o * z + j] = a.array[i * z + j]; }); R.setAttribute(k, new THREE.BufferAttribute(B, z, a.normalized)); });
  return R;
}
class Bag {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.M = new THREE.Matrix4(); }
  // geo を (x,y,z) に、向き r で置く。shade(世界の位置) で明るさを変えられる
  add(geo, col, x = 0, y = 0, z = 0, r = null, shade = null) {
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal;
    _m.makeRotationFromEuler(_e.set(...(r || [0, 0, 0]))).setPosition(x, y, z).premultiply(this.M); _n3.getNormalMatrix(_m); _c.set(col);
    for (let i = 0; i < P.count; i++) {
      _p.fromBufferAttribute(P, i).applyMatrix4(_m); this.pos.push(_p.x, _p.y, _p.z); const k = shade ? shade(_p) : 1; this.col.push(_c.r * k, _c.g * k, _c.b * k);
      _p.fromBufferAttribute(N, i).applyMatrix3(_n3).normalize(); this.nor.push(_p.x, _p.y, _p.z);
    }
    return this;
  }
  box(w, h, d, col, x, y, z, r, shade) { return this.add(new THREE.BoxGeometry(w, h, d), col, x, y, z, r, shade); }
  // 2 点をむすぶ丸い棒
  rod(a, b, R, col, n = 6, R2 = R) { const A = V(...a), B = V(...b), L = A.distanceTo(B), g = new THREE.CylinderGeometry(R2, R, L, n, 1, false); g.applyQuaternion(_q.setFromUnitVectors(V(0, 1, 0), B.clone().sub(A).normalize())); return this.add(g, col, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); }
  ball(R, col, x, y, z, s = [1, 1, 1], n = 10) { return this.add(new THREE.SphereGeometry(R, n, Math.max(4, n >> 1)).scale(...s), col, x, y, z); }
  geometry() { const G = new THREE.BufferGeometry(); G.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); G.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3)); G.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3)); return G; }
  mesh(m = STATIC) { return new THREE.Mesh(this.geometry(), m); }
}
const STATIC = new THREE.MeshLambertMaterial({ vertexColors: true });
const GEAR = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25 });   // 台の金具など

// ===== 床（と台の面）: 天井のランプ・フェンス・ネットが、ぼんやり映りこむ =====
// lamp: [横の間かく, 奥の間かく, 天井の高さ, 強さ] / size: [ランプの幅の半分, 奥行きの半分, ぼけ, 縦ののび] / pool: [明るい所の半径 x, z, 外の明るさ, 中の明るさ]
function shinyMat(o) {
  const m = new THREE.MeshStandardMaterial({ map: o.map || null, color: o.color == null ? 0xffffff : o.color, roughness: o.rough || 0.85 });
  m.defines = { ...m.defines, ...(o.fence != null ? { FENCE: 1 } : {}) };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uL: { value: new THREE.Vector4(...o.lamp) }, uS: { value: new THREE.Vector4(...o.size) }, uLC: { value: new THREE.Color(o.lampCol == null ? 0xffffff : o.lampCol) }, uP: { value: new THREE.Vector4(...(o.pool || [99, 99, 1, 1])) }, uF: { value: new THREE.Color(o.fence == null ? 0 : o.fence) } });
    sh.vertexShader = "varying vec3 vWP;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = "varying vec3 vWP; uniform vec4 uL, uS, uP; uniform vec3 uLC, uF;\nfloat sb(float d, float w, float s) { return smoothstep(w + s, w - s, abs(d)); }\n" + sh.fragmentShader.replace("#include <opaque_fragment>", `
      { vec3 vd = normalize(vWP - cameraPosition), rr = vec3(vd.x, max(0.03, -vd.y), vd.z);
        float fr = pow(1.0 - rr.y, 3.0), rough = 1.0;
        #ifdef USE_MAP
          rough = 0.72 + 0.56 * texture2D(map, vMapUv * 0.31).g;
        #endif
        float t = (uL.z - vWP.y) / rr.y; vec2 c = vWP.xz + rr.xz * t, q = mod(c + 0.5 * uL.xy, uL.xy) - 0.5 * uL.xy;
        float b = uS.z, L = sb(q.x, uS.x, b) * sb(q.y, uS.y, b * uS.w) * smoothstep(-64.0, -34.0, c.y);
        vec2 e = vWP.xz / uP.xy; float pool = mix(uP.w, uP.z, smoothstep(0.25, 1.15, length(e)));
        #ifdef FENCE
          float inn = step(abs(vWP.x), 3.5) * step(abs(vWP.z), 6.0);
          float tz = (-6.0 - vWP.z) / min(rr.z, -0.001), tx = (sign(rr.x) * 3.5 - vWP.x) / (abs(rr.x) < 0.001 ? 0.001 : rr.x), tf = min(tz, tx), fy = rr.y * tf;
          float fm = inn * smoothstep(0.78, 0.5, fy) * step(0.0, tf);
          L *= 1.0 - fm;
          outgoingLight = mix(outgoingLight, uF * (0.55 + 0.45 * uP.w), fm * (0.10 + 0.5 * fr) * smoothstep(1.7, 0.2, tf));
          float ed = min(abs(abs(vWP.x) - 3.5) + 9.0 * step(6.05, abs(vWP.z)), abs(abs(vWP.z) - 6.0) + 9.0 * step(3.55, abs(vWP.x)));
          pool *= 1.0 - 0.42 * exp(-ed * 9.0);
          vec2 u = abs(vWP.xz) - vec2(0.42, 1.05); float dt = length(max(u, 0.0));
          pool *= 1.0 - 0.46 * smoothstep(0.85, 0.0, dt);
        #endif
        outgoingLight = outgoingLight * pool + uLC * (L * uL.w * (0.35 + fr) * rough * mix(1.0, pool, 0.6));
      }
      #include <opaque_fragment>`);
  };
  return m;
}
const flat = (w, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); o.rotation.x = -Math.PI / 2; o.position.set(x, y, z); o.receiveShadow = true; return o; };

// ===== 布（フェンスの幕・応援幕） =====
// 布のしわ・ぬい目・はと目（どの幕にも、同じやり方で上から重ねる）
function clothFx(g, x, y, w, h, r, o = {}) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  for (let i = 0; i < (o.folds || 7); i++) { const fx = x + r() * w, fw = 14 + r() * 46, a = (o.k || 1) * (0.05 + r() * 0.09), sl = (r() - 0.5) * 60, gr = g.createLinearGradient(fx - fw, 0, fx + fw, sl * 0.2); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.42, `rgba(0,0,0,${a * 1.7})`); gr.addColorStop(0.56, `rgba(255,255,255,${a * 1.3})`); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(x, y, w, h); }
  for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) for (let i = 0; i < 4; i++) { const a = 0.2 + i * 0.32, L = 50 + r() * 70; g.strokeStyle = `rgba(0,0,0,${0.10 + r() * 0.08})`; g.lineWidth = 5; g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(cx + sx * Math.cos(a) * L * 0.5, cy + sy * Math.sin(a) * L * 0.5 + 6 * sy, cx + sx * Math.cos(a) * L, cy + sy * Math.sin(a) * L); g.stroke(); g.strokeStyle = `rgba(255,255,255,${0.08 + r() * 0.06})`; g.lineWidth = 3; }
  let gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, "rgba(255,255,255,.12)"); gr.addColorStop(0.12, "rgba(255,255,255,0)"); gr.addColorStop(0.7, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.34)"); g.fillStyle = gr; g.fillRect(x, y, w, h);
  g.strokeStyle = "rgba(0,0,0,.28)"; g.lineWidth = 2; g.strokeRect(x + 11, y + 11, w - 22, h - 22); g.strokeStyle = "rgba(255,255,255,.4)"; g.setLineDash([7, 5]); g.lineWidth = 1.6; g.strokeRect(x + 9, y + 9, w - 18, h - 18); g.setLineDash([]);   // ぬい目
  for (let i = 0; i < 7; i++) { const ex = x + 14 + (w - 28) * i / 6; g.fillStyle = "#c9ccd2"; g.beginPath(); g.arc(ex, y + 9, 5, 0, 7); g.fill(); g.fillStyle = "#23262c"; g.beginPath(); g.arc(ex, y + 9, 2.4, 0, 7); g.fill(); }   // はと目
  g.restore();
}
// 小さい絵（単位 1 = 100px くらい。真ん中が原点）
const ICON = {
  racket(g, c) { g.save(); g.rotate(-0.6); g.fillStyle = c.wood || "#c98d4e"; g.fillRect(-9, 30, 18, 46); g.fillStyle = c.ac; g.beginPath(); g.ellipse(0, -4, 39, 42, 0, 0, 7); g.fill(); g.fillStyle = "rgba(255,255,255,.28)"; g.beginPath(); g.ellipse(-12, -18, 12, 17, 0.6, 0, 7); g.fill(); g.restore(); g.fillStyle = c.fg; g.beginPath(); g.arc(47, -30, 11, 0, 7); g.fill(); },
  spin(g, c) { g.strokeStyle = c.ac; g.lineCap = "round"; g.lineWidth = 9; for (const [R, a, b] of [[46, 0.3, 4.6], [31, 1.6, 6.2], [16, 0, 4.4]]) { g.beginPath(); g.arc(0, 0, R, a, b); g.stroke(); } g.fillStyle = c.fg; g.beginPath(); g.arc(0, 0, 8, 0, 7); g.fill(); },
  sushi(g, c) { g.fillStyle = "#fffaf0"; g.beginPath(); g.ellipse(2, 16, 44, 20, 0, 0, 7); g.fill(); g.strokeStyle = "rgba(0,0,0,.15)"; g.lineWidth = 2; for (let i = -3; i < 4; i++) { g.beginPath(); g.ellipse(i * 12 + 2, 22, 5, 3, 0.4, 0, 7); g.stroke(); } g.fillStyle = "#f2793f"; g.beginPath(); g.moveTo(-48, 8); g.bezierCurveTo(-40, -34, 34, -36, 52, 2); g.bezierCurveTo(40, 12, -30, 14, -48, 8); g.fill(); g.strokeStyle = "#ffd9b8"; g.lineWidth = 5; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-28 + i * 18, -15 - (i % 3) * 3); g.lineTo(-20 + i * 18, 7); g.stroke(); } g.strokeStyle = c.ac; g.lineWidth = 6; g.lineCap = "round"; for (const [y, L] of [[-14, 26], [4, 36], [22, 22]]) { g.beginPath(); g.moveTo(-60, y); g.lineTo(-60 - L, y); g.stroke(); } },
  milk(g, c) { g.fillStyle = "#fff"; g.beginPath(); g.moveTo(-13, -46); g.lineTo(13, -46); g.lineTo(13, -26); g.quadraticCurveTo(27, -14, 27, 4); g.lineTo(27, 46); g.quadraticCurveTo(0, 54, -27, 46); g.lineTo(-27, 4); g.quadraticCurveTo(-27, -14, -13, -26); g.fill(); g.fillStyle = c.ac; g.fillRect(-15, -54, 30, 11); g.fillRect(-27, 8, 54, 22); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(-3, 10); g.lineTo(8, 10); g.lineTo(2, 17); g.lineTo(9, 17); g.lineTo(-7, 29); g.lineTo(-1, 20); g.lineTo(-8, 20); g.fill(); },
  cup(g, c) { g.strokeStyle = c.fg; g.lineWidth = 9; g.beginPath(); g.arc(34, 8, 15, -1.3, 1.5); g.stroke(); g.fillStyle = c.fg; g.beginPath(); g.moveTo(-36, -14); g.lineTo(34, -14); g.quadraticCurveTo(32, 36, 10, 38); g.lineTo(-12, 38); g.quadraticCurveTo(-34, 36, -36, -14); g.fill(); g.strokeStyle = c.ac; g.lineWidth = 6; g.lineCap = "round"; for (const x of [-18, 0, 18]) { g.beginPath(); g.moveTo(x, -24); g.bezierCurveTo(x - 12, -36, x + 12, -42, x, -56); g.stroke(); } },
  pole(g, c) { g.fillStyle = "#fff"; g.fillRect(-15, -44, 30, 88); g.save(); g.beginPath(); g.rect(-15, -40, 30, 80); g.clip(); for (let i = -3; i < 5; i++) { g.fillStyle = i % 2 ? "#d8323c" : "#2a62b8"; g.beginPath(); g.moveTo(-15, i * 26); g.lineTo(15, i * 26 - 22); g.lineTo(15, i * 26 - 10); g.lineTo(-15, i * 26 + 12); g.fill(); } g.restore(); g.fillStyle = c.ac; for (const y of [-48, 40]) g.fillRect(-19, y, 38, 10); },
  net(g, c) { g.strokeStyle = c.fg; g.lineWidth = 3; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(-48 + i * 13.7, -12); g.lineTo(-48 + i * 13.7, 38); g.stroke(); } for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-48, 0 + i * 12.6); g.lineTo(48, 0 + i * 12.6); g.stroke(); } g.fillStyle = c.fg; g.fillRect(-52, -18, 104, 10); g.fillStyle = c.ac; g.beginPath(); g.arc(6, -34, 14, 0, 7); g.fill(); },
};
const fit = (g, t, x, y, w, size, font, weight = 900) => { g.font = `${weight} ${size}px ${font}`; g.textBaseline = "middle"; g.fillText(t, x, y, w); };
// フェンスの幕（1 枚 512×256）。町のお店の広告。会場ごとに色だけ変える
const ADS = {
  main(g, c) { g.save(); g.translate(88, 124); ICON.racket(g, c); g.restore(); g.fillStyle = c.ac2 || c.ac; g.textAlign = "left"; fit(g, "ゆび卓球", 160, 128, 326, 84, GOTHIC); },
  spin(g, c) { g.save(); g.translate(412, 126); ICON.spin(g, c); g.restore(); g.fillStyle = c.fg; g.textAlign = "left"; g.save(); g.translate(40, 132); g.transform(1, 0, -0.18, 1, 0, 0); fit(g, "SPIN!", 0, 0, 310, 122, POSTER); g.restore(); },
  sushi(g, c) { g.save(); g.translate(118, 134); ICON.sushi(g, c); g.restore(); g.fillStyle = c.fg; g.textAlign = "left"; fit(g, "前回転寿司", 186, 116, 300, 62, MINCHO); g.fillStyle = c.sub; fit(g, "駅前本店", 190, 176, 200, 28, GOTHIC, 700); },
  milk(g, c) { g.save(); g.translate(78, 130); ICON.milk(g, c); g.restore(); g.fillStyle = c.fg; g.textAlign = "left"; fit(g, "スマッシュ", 136, 96, 340, 56, GOTHIC); fit(g, "牛乳", 134, 166, 340, 70, GOTHIC); g.fillStyle = c.ac; g.fillRect(292, 150, 170, 9); g.fillRect(292, 170, 110, 9); },
  cup(g, c) { g.save(); g.translate(420, 134); ICON.cup(g, c); g.restore(); g.fillStyle = c.fg; g.textAlign = "left"; fit(g, "ドライブ", 40, 92, 300, 52, MINCHO); g.fillStyle = c.ac2 || c.ac; fit(g, "珈琲", 38, 166, 300, 80, MINCHO); },
  pole(g, c) { g.save(); g.translate(66, 128); ICON.pole(g, c); g.restore(); g.save(); g.translate(446, 128); ICON.pole(g, c); g.restore(); g.fillStyle = c.fg; g.textAlign = "center"; fit(g, "カットの山田", 256, 112, 290, 54, GOTHIC); g.fillStyle = c.sub; fit(g, "理容・下回転", 256, 168, 280, 30, GOTHIC, 700); },
  net(g, c) { g.save(); g.translate(100, 130); ICON.net(g, c); g.restore(); g.fillStyle = c.fg; g.textAlign = "left"; fit(g, "ネットイン", 176, 98, 300, 54, GOTHIC); fit(g, "商店街", 176, 164, 300, 60, GOTHIC); },
  open(g, c) { g.fillStyle = c.ac; g.fillRect(24, 60, 464, 8); g.fillRect(24, 186, 464, 8); g.fillStyle = c.fg; g.textAlign = "center"; fit(g, "YUBI TAKKYU", 256, 130, 450, 70, POSTER, 700); },
  club(g, c) { g.fillStyle = c.fg; g.textAlign = "center"; fit(g, "ゆび中学校", 256, 86, 430, 50, GOTHIC); fit(g, "卓球部", 256, 164, 330, 88, GOTHIC); },
  gift(g, c) { g.fillStyle = c.fg; g.textAlign = "center"; fit(g, "寄贈", 110, 128, 130, 58, MINCHO); g.fillRect(190, 70, 4, 116); g.textAlign = "left"; fit(g, "第三十二期", 214, 98, 270, 44, MINCHO); fit(g, "卒業生一同", 214, 162, 270, 52, MINCHO); },
  all(g, c) { g.fillStyle = c.ac; g.textAlign = "center"; fit(g, "全力回転", 256, 130, 440, 104, MINCHO); },
  pta(g, c) { g.save(); g.translate(96, 128); ICON.racket(g, c); g.restore(); g.fillStyle = c.fg; g.textAlign = "left"; fit(g, "ゆび中PTA", 170, 130, 310, 60, GOTHIC); },
};
function clothAtlas(names, c, seed) {
  return tex(paint(1024, 1024, g => { const r = seeded(seed); names.forEach((n, i) => { const x = (i % 2) * 512, y = (i >> 1) * 256; g.save(); g.beginPath(); g.rect(x, y, 512, 256); g.clip(); g.fillStyle = (c.bgs && c.bgs[n]) || c.bg; g.fillRect(x, y, 512, 256); g.save(); g.translate(x, y); ADS[n](g, c); g.restore(); clothFx(g, x, y, 512, 256, r, { k: c.fold || 1 }); g.restore(); }); grain(g, 1024, 1024, [[1, 0.10]]); }));
}
// フェンス（試合場をかこう布の板）。場所・大きさは前と同じ（7×12 m、高さ 0.7 m、1.4 m ごと）。[0] = 奥, [1] = 手前, [2][3] = 左右
function buildFences(group, atlas, order, frameCol = 0xaeb4bb, hgt = 0.7) {
  const out = [], sides = [[0, -6, 7, 0], [0, 6, 7, Math.PI], [-3.5, 0, 12, Math.PI / 2], [3.5, 0, 12, -Math.PI / 2]], M = new THREE.MeshLambertMaterial({ map: atlas });
  let bi = 0;
  for (const [x, z, len, ry] of sides) {
    const grp = new THREE.Group(), bag = new Bag(); grp.position.set(x, 0, z); grp.rotation.y = ry;
    const n = Math.round(len / 1.4), pw = len / n, pos = [], uv = [], idx = [], NX = 10, NY = 4;
    for (let i = 0; i < n; i++) {
      const px = -len / 2 + pw * (i + 0.5), k = order[bi++ % order.length], b = pos.length / 3, w = pw - 0.05, u0 = (k % 2) / 2, v0 = 1 - ((k >> 1) + 1) / 4, ph = bi * 1.7;
      for (let j = 0; j <= NY; j++) for (let q = 0; q <= NX; q++) { const u = q / NX, v = j / NY, e = Math.sin(Math.PI * u) * Math.sin(Math.PI * v); pos.push(px - w / 2 + w * u, 0.05 + (hgt - 0.065 - 0.012 * Math.sin(Math.PI * u)) * v, 0.012 + 0.02 * e + 0.007 * Math.sin(u * 11 + ph) * Math.sin(Math.PI * v)); uv.push(u0 + (0.004 + 0.992 * u) / 2, v0 + (0.004 + 0.992 * v) / 4); }
      for (let j = 0; j < NY; j++) for (let q = 0; q < NX; q++) { const a = b + j * (NX + 1) + q; idx.push(a, a + 1, a + NX + 1, a + 1, a + NX + 2, a + NX + 1); }
      const L = px - pw / 2 + 0.02, R = px + pw / 2 - 0.02;   // 金属のわく: 2 本の柱と、上下の棒、足
      for (const s of [L, R]) { bag.rod([s, 0, 0], [s, hgt, 0], 0.012, frameCol, 6); bag.box(0.028, 0.018, 0.34, 0x3a3e45, s, 0.009, -0.1); bag.ball(0.015, 0x23262b, s, hgt, 0, [1, 0.8, 1], 6); }
      bag.rod([L, hgt - 0.012, 0], [R, hgt - 0.012, 0], 0.01, frameCol, 6); bag.rod([L, 0.05, 0], [R, 0.05, 0], 0.008, frameCol, 5);
      bag.box(pw - 0.05, hgt - 0.06, 0.004, 0x15171c, px, hgt / 2, -0.006);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    grp.add(new THREE.Mesh(g, M), bag.mesh()); group.add(grp); out.push(grp);
  }
  return out;
}

// ===== 観客 =====
// 頂点ごとの番号 aI = (色の場所 0 はだ・1 かみ・2 服・3 ズボン・4 持ち物・5 黒, かみ型 0 = いつも, 動く所 0 体・1 頭・2 左手・3 右手・4 両手で持つ物)
class Person {
  constructor() { this.p = []; this.n = []; this.i = []; this.tf = null; }
  add(geo, slot, grp = 0, hair = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) { _p.fromBufferAttribute(P, i); if (this.tf) _p.applyMatrix4(this.tf); this.p.push(_p.x, _p.y, _p.z); _p.fromBufferAttribute(N, i); if (this.tf) _p.transformDirection(this.tf); this.n.push(_p.x, _p.y, _p.z); this.i.push(slot, hair, grp); }
    return this;
  }
  geo() { const G = new THREE.BufferGeometry(); G.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); G.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); G.setAttribute("aI", new THREE.Float32BufferAttribute(this.i, 3)); return weld(G); }
}
const seg = (a, b, r0, r1, n = 6) => { const A = V(...a), B = V(...b), g = new THREE.CylinderGeometry(r1, r0, A.distanceTo(B), n, 1, true); g.applyQuaternion(_q.setFromUnitVectors(V(0, 1, 0), B.clone().sub(A).normalize())); return g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); };
const orb = (x, y, z, rx, ry, rz, n = 8, m = 6, th = Math.PI) => new THREE.SphereGeometry(1, n, m, 0, Math.PI * 2, 0, th).scale(rx, ry, rz).translate(x, y, z);
// だ円の輪をつないだ体。rings = [高さ, 横, 奥, 前後のずれ]
function loft(rings, n = 9, a0 = Math.PI) {
  const pos = [], uv = [], idx = [], R = rings.length;
  rings.forEach(([y, rx, rz, dz = 0], j) => { for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2 + a0; pos.push(Math.sin(a) * rx, y, Math.cos(a) * rz + dz); uv.push(i / n, j / (R - 1)); } });
  for (let j = 0; j < R - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal; for (let j = 0; j < R; j++) { const a = j * (n + 1), b = a + n; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), L = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / L, y / L, z / L); N.setXYZ(b, x / L, y / L, z / L); }   // つなぎ目の線を消す
  return g;
}
// 腕 1 本: 肩 → ひじ → 手
function arm(P, d, el, ha, grp, long) { const s = d < 0 ? 2 : 3, G = grp || s; P.add(seg([d * 0.17, 0.895, -0.015], [d * el[0], el[1], el[2]], 0.062, 0.046, 5), 2, G); P.add(seg([d * el[0], el[1] + 0.01, el[2] - 0.01], [d * ha[0], ha[1], ha[2]], long ? 0.045 : 0.037, long ? 0.034 : 0.028, 5), long ? 2 : 0, G); P.add(orb(d * ha[0], ha[1], ha[2], 0.038, 0.042, 0.038, 5, 3), 0, G); }
const POSES = {
  sit(P) { arm(P, -1, [0.25, 0.68, 0.1], [0.1, 0.57, 0.31]); arm(P, 1, [0.25, 0.68, 0.1], [0.1, 0.57, 0.31]); },
  fold(P) { arm(P, -1, [0.25, 0.70, 0.08], [-0.04, 0.72, 0.20], 0, 1); arm(P, 1, [0.25, 0.70, 0.08], [-0.05, 0.76, 0.19], 0, 1); },
  clap(P) { arm(P, -1, [0.25, 0.68, 0.14], [0.035, 0.84, 0.31]); arm(P, 1, [0.25, 0.68, 0.14], [0.035, 0.84, 0.31]); },
  towel(P) { arm(P, -1, [0.3, 1.07, 0.02], [0.26, 1.36, 0.05]); arm(P, 1, [0.3, 1.07, 0.02], [0.26, 1.36, 0.05]); const g = new THREE.PlaneGeometry(0.62, 0.17, 6, 1), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i); a.setZ(i, 0.02 * Math.sin(x * 14)); a.setY(i, a.getY(i) - 0.03 * Math.cos(x * 5)); } g.computeVertexNormals(); const b = g.clone().rotateY(Math.PI); P.add(g.translate(0, 1.35, 0.06), 4, 4); P.add(b.translate(0, 1.35, 0.06), 4, 4); },
  fan(P) { arm(P, -1, [0.25, 0.68, 0.1], [0.1, 0.57, 0.31]); arm(P, 1, [0.27, 0.72, 0.14], [0.17, 0.9, 0.31]); P.add(new THREE.CylinderGeometry(0.125, 0.125, 0.012, 10).rotateX(Math.PI / 2 - 0.2).translate(0.17, 1.06, 0.31), 4, 3); P.add(seg([0.17, 0.88, 0.33], [0.17, 0.97, 0.32], 0.012, 0.012, 4), 1, 3); },
  phone(P) { arm(P, -1, [0.24, 0.76, 0.16], [0.04, 0.96, 0.30]); arm(P, 1, [0.24, 0.76, 0.16], [0.04, 0.96, 0.30]); P.add(new THREE.BoxGeometry(0.15, 0.08, 0.014).translate(0, 1.0, 0.315), 5, 4); P.add(new THREE.PlaneGeometry(0.022, 0.022).translate(0.05, 1.02, 0.324), 6, 4); },
  stand(P) { arm(P, -1, [0.24, 0.66, -0.02], [0.2, 0.46, 0.07]); arm(P, 1, [0.24, 0.66, -0.02], [0.2, 0.46, 0.07]); },
};
function personGeo(pose) {
  const P = new Person(), up = pose === "stand";
  if (up) for (const d of [-1, 1]) { P.add(seg([d * 0.08, 0.5, 0], [d * 0.09, 0.06, 0], 0.08, 0.05), 3); P.add(orb(d * 0.09, 0.03, 0.04, 0.05, 0.04, 0.1, 6, 3), 5); }
  else for (const d of [-1, 1]) { P.add(seg([d * 0.085, 0.5, 0], [d * 0.105, 0.5, 0.42], 0.085, 0.062, 5), 3); P.add(seg([d * 0.105, 0.55, 0.40], [d * 0.105, 0.07, 0.43], 0.062, 0.042, 5), 3); P.add(orb(d * 0.105, 0.045, 0.48, 0.05, 0.045, 0.1, 5, 3), 5); }
  P.add(loft([[0.42, 0.155, 0.13, 0], [0.62, 0.152, 0.12, -0.008], [0.83, 0.19, 0.115, -0.02], [0.915, 0.17, 0.09, -0.018], [0.97, 0.06, 0.055, 0]], 7), 2);
  P.add(seg([0, 0.95, 0], [0, 1.05, 0.005], 0.048, 0.045, 5), 0);
  P.add(orb(0, 1.13, 0.012, 0.098, 0.118, 0.108, 8, 5), 0, 1);
  for (const d of [-1, 1]) P.add(new THREE.CircleGeometry(0.0135, 5).scale(0.9, 1.25, 1).rotateY(d * 0.34).translate(d * 0.036, 1.135, 0.118), 5, 1);   // 目
  const cap = (k, a, th) => new THREE.SphereGeometry(1, 8, 3, 0, Math.PI * 2, 0, th).rotateX(-a).scale(0.110 * k, 0.126 * k, 0.122 * k).translate(0, 1.145, -0.006);
  P.add(cap(1.02, 0.42, 1.64), 1, 1);                                                       // かみ（1 = 短い: これだけ）
  P.add(orb(0, 1.045, -0.052, 0.108, 0.165, 0.07, 7, 4), 1, 1, 2);                          // 2 長いかみ
  P.add(cap(1.09, 0.2, 1.42), 4, 1, 3).add(orb(0, 1.168, 0.12, 0.078, 0.012, 0.075, 7, 3), 4, 1, 3);   // 3 ぼうし（色 = 持ち物の色）
  P.add(orb(0, 1.25, -0.075, 0.05, 0.048, 0.05, 6, 3), 1, 1, 4);                            // 4 おだんご
  POSES[pose](P); return P.geo();
}
const CROWD_U = { uT: { value: 0 }, uCheer: { value: new THREE.Vector2() }, uBall: { value: V(0, 1, 0) } };
const crowdMat = new THREE.MeshLambertMaterial();
crowdMat.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, CROWD_U);
  sh.vertexShader = `attribute vec3 aI, iSk, iHr, iSh, iPt, iPr; attribute vec4 iM; uniform float uT; uniform vec2 uCheer; uniform vec3 uBall; varying vec3 vC;
  vec3 rx(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }
  vec3 ry(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
  vec3 rz(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z); }
  ` + sh.vertexShader.replace("#include <beginnormal_vertex>", `vec3 objectNormal = normal; float ph = iM.x, grp = aI.z;
    float ch = iM.z < 0.0 ? uCheer.x : (iM.z > 0.5 ? uCheer.y : 0.35 * max(uCheer.x, uCheer.y));
    vec3 wp = (modelMatrix * instanceMatrix * vec4(0.0, 1.1, 0.0, 1.0)).xyz, axX = normalize((instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz), axZ = normalize((instanceMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz), tb = uBall - wp;
    float yaw = clamp(atan(dot(tb, axX), dot(tb, axZ)), -1.15, 1.15) * (0.7 + 0.3 * sin(ph * 5.0)), sw = 0.022 * sin(uT * (0.7 + 0.5 * fract(ph)) + ph * 9.0);
    float lift = ch * (grp < 2.5 && grp > 1.5 ? 1.0 : (grp > 2.5 && grp < 3.5 ? 1.0 : 0.0));
    if (grp > 0.5 && grp < 1.5) objectNormal = ry(objectNormal, yaw);
    if (lift > 0.0) objectNormal = rx(objectNormal, -1.9 * lift);`)
    .replace("#include <begin_vertex>", `vec3 transformed = position;
    if (aI.y > 0.5 && abs(aI.y - iM.y) > 0.5) transformed = vec3(0.0, 1.1, 0.0);
    if (grp > 0.5 && grp < 1.5) { transformed.y -= 1.02; transformed = ry(transformed, yaw); transformed.y += 1.02 + 0.006 * sin(uT * 1.6 + ph * 7.0); }
    #ifdef CLAP
      if (grp > 1.5) transformed.x += (grp < 2.5 ? -1.0 : 1.0) * 0.055 * (0.5 + 0.5 * sin(uT * (7.0 + 3.0 * ch) + ph * 11.0)) * smoothstep(0.75, 0.85, transformed.y);
    #endif
    #ifdef WAVE
      if (grp > 1.5) { vec3 o = vec3(0.0, 0.9, 0.0); transformed = rz(transformed - o, (0.06 + 0.16 * ch) * sin(uT * (2.4 + 5.0 * ch) + ph * 8.0)) + o; }
    #endif
    #ifdef FAN
      if (grp > 2.5) { vec3 o = vec3(0.17, 0.86, 0.31); transformed = rz(transformed - o, 0.28 * sin(uT * 6.0 + ph * 8.0) * smoothstep(0.86, 0.95, transformed.y)) + o; }
    #endif
    #ifndef WAVE
      if (lift > 0.0) { vec3 o = vec3(0.0, 0.89, -0.015); transformed = rx(transformed - o, -1.9 * lift * (0.75 + 0.25 * sin(uT * 9.0 + ph * 8.0))) + o; }
    #endif
    transformed = rz(transformed, sw * smoothstep(0.4, 1.0, transformed.y));
    transformed.y += ch * 0.10 * abs(sin(uT * 8.0 + ph * 6.0)) * step(0.3, fract(ph * 3.7));
    vC = aI.x < 0.5 ? iSk : aI.x < 1.5 ? iHr : aI.x < 2.5 ? iSh : aI.x < 3.5 ? iPt : aI.x < 4.5 ? iPr : aI.x < 5.5 ? vec3(0.02) : vec3(3.0);
    vC *= iM.w * mix(0.42, 1.0, smoothstep(0.05, 0.95, position.y));`);
  sh.fragmentShader = "varying vec3 vC;\n" + sh.fragmentShader.replace("vec4 diffuseColor = vec4( diffuse, opacity );", "vec4 diffuseColor = vec4( vC, opacity );");
};
const crowdMats = {}; for (const [k, d] of [["clap", "CLAP"], ["towel", "WAVE"], ["fan", "FAN"]]) { crowdMats[k] = crowdMat.clone(); crowdMats[k].onBeforeCompile = crowdMat.onBeforeCompile; crowdMats[k].defines = { [d]: 1 }; }
const _geo = {};
// 観客の服: ふだん着の落ちついた色が多め。応援の席だけ、チームの色（青・赤）の T シャツでそろう
const WEAR = [0x2b3240, 0x39414f, 0xe9e6df, 0xd8d3c8, 0x8c8f96, 0x5b6470, 0x1e2126, 0x6d5a48, 0x93a7b8, 0xc9b08d, 0x7c8f74, 0xb9746a, 0xe3c9c4, 0x4c6a8c, 0xf2f0ea, 0x9c8fae];
const HAIRS = [0x15120f, 0x1d1713, 0x2a1d14, 0x3c281a, 0x191512, 0x5a3b22, 0x8d8a86, 0x22190f], SKINS = [0xf0c6a4, 0xe6b48e, 0xf5d4ba, 0xd49d74, 0xb97f58], PANTS = [0x20242c, 0x2f3b52, 0x4a4f58, 0x6b6253, 0x16181d, 0x38435c];
// list: { x, y, z, ry, s, pose, team(-1 青 / 1 赤 / 0), dim, shirt?, hair? }
function crowd(list, seed) {
  const r = seeded(seed), g = new THREE.Group(), by = {}; for (const p of list) (by[p.pose] = by[p.pose] || []).push(p);
  const pick = a => a[Math.floor(r() * a.length)], c = new THREE.Color(), o = new THREE.Object3D();
  for (const pose in by) {
    const L = by[pose], n = L.length, geo = (_geo[pose] || (_geo[pose] = personGeo(pose))).clone(), m = new THREE.InstancedMesh(geo, crowdMats[pose] || crowdMat, n);
    const A = {}; for (const k of ["iSk", "iHr", "iSh", "iPt", "iPr"]) A[k] = new Float32Array(n * 3); A.iM = new Float32Array(n * 4);
    L.forEach((p, i) => {
      o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry + (r() - 0.5) * 0.16, 0); o.scale.setScalar(p.s || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      const t = p.team, team = t < 0 ? 0x2468c8 : t > 0 ? 0xcc3036 : 0, hv = p.hair || [1, 1, 1, 2, 2, 3, 4, 1][Math.floor(r() * 8)];
      const set = (k, hex, v = 0) => { c.setHex(hex).multiplyScalar(1 + (r() - 0.5) * v); A[k].set([c.r, c.g, c.b], i * 3); };
      set("iSk", pick(SKINS), 0.1); set("iHr", hv === 3 ? HAIRS[0] : pick(HAIRS), 0.3); set("iSh", p.shirt != null ? p.shirt : team && r() < 0.86 ? team : pick(WEAR), 0.24); set("iPt", p.pants != null ? p.pants : pick(PANTS), 0.3);
      set("iPr", pose === "towel" ? (team ? (t < 0 ? 0x5aa0f0 : 0xf07070) : pick([0xf4f1e8, 0xf0c848, 0xe9836b])) : team ? (t < 0 ? 0x3a7fe0 : 0xe24a4a) : pick([0xf4f1e8, 0xf0c040, 0x3c8f6a, 0x2c3a55, 0xe8e2d0, 0xb23a48]), 0.1);
      A.iM.set([r(), hv, t || 0, p.dim == null ? 1 : p.dim], i * 4);
    });
    for (const k in A) geo.setAttribute(k, new THREE.InstancedBufferAttribute(A[k], k === "iM" ? 4 : 3));
    g.add(m);
  }
  return g;
}

// ===== 観客席（段々・通路の階段・手すり・いす） =====
// at: いちばん前の場所、ry: 向き（0 = +z を向く）、len: はば。座標は (u = 横, y, d = 後ろへ)
const seatGeo = (() => { let g = null; return () => { if (g) return g; const b = new Bag(), s = new THREE.Shape(); s.moveTo(-0.2, 0); s.lineTo(0.2, 0); s.lineTo(0.21, 0.3); s.quadraticCurveTo(0.21, 0.4, 0.12, 0.4); s.lineTo(-0.12, 0.4); s.quadraticCurveTo(-0.21, 0.4, -0.21, 0.3); const e = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 3 }); b.add(e, 0xffffff, 0, 0.44, -0.2, [-0.12, 0, 0]); b.box(0.4, 0.05, 0.38, 0xffffff, 0, 0.40, 0.0); b.box(0.06, 0.4, 0.06, 0x777777, 0, 0.2, -0.05); g = weld(b.geometry()); return g; }; })();
const seatMat = new THREE.MeshLambertMaterial({ vertexColors: true });
function buildStand(bag, people, seats, o) {
  const { at, ry, len, rows, y0, rise = 0.36, run = 0.66, aisles = [], tread, riser, nose, wall, r, fill = 0.88, dim0 = 1, dim1 = 0.5, fan = () => 0, rail = 0x9aa1ab } = o;
  const M = new THREE.Matrix4().makeRotationY(ry).setPosition(...at), M0 = bag.M; bag.M = M; const dimAt = k => lerp(dim0, dim1, clamp(k / Math.max(1, rows - 1), 0, 1));
  bag.box(len, y0, 0.12, wall, 0, y0 / 2, -0.06, null, p => 0.55 + 0.45 * clamp(p.y / y0, 0, 1));
  for (let k = 0; k < rows; k++) {
    const y = y0 + k * rise, d = k * run, s = dimAt(k);
    bag.box(len, 0.06, run, tread, 0, y - 0.03, -(d + run / 2), null, () => s);
    if (k) bag.box(len, rise, 0.03, riser, 0, y - rise / 2, -d - 0.015, null, p => s * (p.y > y - 0.1 ? 1 : 0.55));
    bag.box(len, 0.035, 0.035, nose, 0, y - 0.012, -d + 0.002, null, () => s);
    for (const a of aisles) { if (k < rows - 1) bag.box(0.74, rise / 2, run * 0.45, tread, a, y + rise / 4, -(d + run * 0.78), null, () => s * 1.25); bag.box(0.74, 0.03, 0.04, 0xd9b23a, a, y - 0.002, -d + 0.012, null, () => s); }
    const n = Math.floor(len / 0.54), row = [];
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + (i + 0.5) * len / n; if (aisles.some(a => Math.abs(u - a) < 0.52)) continue;
      const p = V(u, y, -(d + 0.42)).applyMatrix4(M); seats.push([p.x, p.y, p.z, ry, s]);
      if (r() > fill) continue;
      const t = fan(u, k), q = r(), kid = r() < 0.09; row.push(1);
      people.push({ x: p.x, y: p.y, z: p.z, ry, s: (kid ? 0.72 : 0.88) + r() * 0.08, team: t, dim: s * (0.86 + r() * 0.2), pose: t ? (q < 0.3 ? "towel" : q < 0.6 ? "clap" : q < 0.78 ? "fan" : "sit") : q < 0.42 ? "sit" : q < 0.6 ? "fold" : q < 0.74 ? "clap" : q < 0.84 ? "fan" : q < 0.95 ? "phone" : "towel" });
    }
  }
  // 前の手すり
  const hy = y0 + 0.30; for (let i = 0; i <= Math.round(len / 1.6); i++) { const u = -len / 2 + i * len / Math.round(len / 1.6); bag.rod([u, y0 - 0.02, -0.03], [u, hy, -0.03], 0.013, rail, 5); }
  bag.rod([-len / 2, hy, -0.03], [len / 2, hy, -0.03], 0.018, rail, 6);
  bag.M = M0;
}
function seatMesh(list, colOf) {
  const m = new THREE.InstancedMesh(seatGeo(), seatMat, list.length), o = new THREE.Object3D(), c = new THREE.Color();
  list.forEach(([x, y, z, ry, s], i) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setHex(colOf(x, y, z)).multiplyScalar(s)); });
  return m;
}

// ===== 会場 =====
// LOOK: 背景の色、もや、光（空からの光の上と下の色・強さ、まっすぐの光の色・強さ）
export const LOOK = [
  { bg: 0x10131b, fog: [12, 34], hemi: [0xdfe8ff, 0x3a2a26, 1.0], sun: [0xffffff, 1.7] },
  { bg: 0x9a8a70, fog: [20, 60], hemi: [0xfff4e2, 0x7a5a38, 1.35], sun: [0xfff3df, 1.75] },
  { bg: 0x07080d, fog: [16, 44], hemi: [0xc9d6ff, 0x4a2228, 1.0], sun: [0xfff4e4, 2.1] },
  { bg: 0xc3ccd0, fog: [22, 70], hemi: [0xf2f7ff, 0x8a6a44, 1.45], sun: [0xfffaf0, 1.7] },
];
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
// 絵のついた板をまとめる（uv つき）
class Sheet {
  constructor() { this.p = []; this.u = []; this.i = []; this.n = []; }
  add(w, h, x, y, z, ry, [u0, v0, u1, v1], bend = 0, seg = 1) {
    const b = this.p.length / 3, c = Math.cos(ry), s = Math.sin(ry);
    for (let j = 0; j < 2; j++) for (let k = 0; k <= seg; k++) { const f = k / seg, lx = (f - 0.5) * w, lz = bend * Math.sin(f * 9 + x * 3) - (j ? 0 : -bend * 0.8); this.p.push(x + lx * c + lz * s, y + (j ? h / 2 : -h / 2) - (j ? bend * 1.4 * Math.sin(Math.PI * f) : 0), z - lx * s + lz * c); this.n.push(s, 0, c); this.u.push(u0 + (u1 - u0) * f, j ? v1 : v0); }
    for (let k = 0; k < seg; k++) { const a = b + k, d = a + seg + 1; this.i.push(a, a + 1, d, a + 1, d + 1, d); } return this;
  }
  mesh(m) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); if (m.isMeshBasicMaterial) g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); else g.computeVertexNormals(); return new THREE.Mesh(g, m); }
}
// 得点のめくり板（審判の机の上）: 点が入るたびに数字をかきかえる
function flipBoard() {
  const c = document.createElement("canvas"); c.width = 256; c.height = 128; const g = c.getContext("2d"), t = tex(c); let last = "";
  const draw = (a, b) => {
    const k = a + "/" + b; if (k === last) return; last = k;
    g.fillStyle = "#22252b"; g.fillRect(0, 0, 256, 128);
    [[a, 10, "#1d59b8"], [b, 134, "#c2262e"]].forEach(([n, x, col]) => { g.fillStyle = "#f6f3ea"; g.fillRect(x, 16, 112, 102); g.fillStyle = "rgba(0,0,0,.12)"; g.fillRect(x, 64, 112, 2); g.fillStyle = col; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `900 92px ${POSTER}`; g.fillText(String(n), x + 56, 70, 100); g.fillStyle = "#c9ccd2"; for (const q of [24, 88]) g.fillRect(x + q - 4, 4, 8, 22); });
    t.needsUpdate = true;
  };
  // 3 人用（丸い台）: 3 枚の札。L = [[点, 色], …]
  const draw3 = L => {
    const k = L.map(q => q[0]).join("/") + "t"; if (k === last) return; last = k;
    g.fillStyle = "#22252b"; g.fillRect(0, 0, 256, 128);
    L.forEach(([n, col], i) => { const x = 8 + i * 82; g.fillStyle = "#f6f3ea"; g.fillRect(x, 16, 76, 102); g.fillStyle = "rgba(0,0,0,.12)"; g.fillRect(x, 64, 76, 2); g.fillStyle = col; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `900 84px ${POSTER}`; g.fillText(String(n), x + 38, 70, 70); g.fillStyle = "#c9ccd2"; for (const q of [18, 58]) g.fillRect(x + q - 4, 4, 8, 22); });
    t.needsUpdate = true;
  };
  draw(0, 0); return { t, draw, draw3 };
}
// 電光の帯（文字を小さく書いて、点に変える）
function ledStrip(text, col) {
  const W = 320, H = 16, s = paint(W, H, g => { g.fillStyle = "#fff"; g.textBaseline = "middle"; g.textAlign = "center"; g.font = `900 14px ${GOTHIC}`; g.fillText(text, W / 2, 9, W - 6); }).getContext("2d").getImageData(0, 0, W, H).data;
  const c = paint(W * 4, H * 4, g => { g.fillStyle = "#07090e"; g.fillRect(0, 0, W * 4, H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = s[(y * W + x) * 4 + 3] / 255; g.fillStyle = a > 0.35 ? col : "#12151d"; g.fillRect(x * 4 + 0.5, y * 4 + 0.5, 3, 3); } });
  const t = tex(c); t.wrapS = THREE.RepeatWrapping; return t;
}
const bannerAtlas = list => tex(paint(1024, 1024, g => { const r = seeded(5); list.forEach(([t, bg, fg, sub, font], i) => { const y = i * 256; g.fillStyle = bg; g.fillRect(0, y, 1024, 256); g.fillStyle = fg; g.textAlign = "center"; fit(g, t, 512, y + (sub ? 112 : 132), 940, sub ? 150 : 178, font || MINCHO); if (sub) fit(g, sub, 512, y + 214, 700, 38, GOTHIC, 700); clothFx(g, 0, y, 1024, 256, r, { folds: 12, k: 1.15 }); }); }));

// 会場のまわりの物: 審判の机、ベンチ、テレビカメラ、役員の机と花
function props(bag, people, group, o) {
  const cloth = o.cloth, wood = 0x8b6a45;
  // 審判（左）
  const ux = -4.35, uz = -2.35;
  bag.box(0.46, 0.7, 1.25, cloth, ux, 0.35, uz, null, p => 0.6 + 0.5 * p.y); bag.box(0.52, 0.03, 1.32, 0xe9e4d8, ux, 0.715, uz); bag.rod([ux, 0.73, uz - 0.45], [ux, 0.95, uz - 0.45], 0.03, 0x3a7fc0, 8); bag.box(0.2, 0.015, 0.28, 0xf6f4ee, ux + 0.05, 0.737, uz);
  people.push({ x: ux - 0.62, y: 0.14, z: uz, ry: Math.PI / 2, s: 0.98, pose: "sit", team: 0, dim: o.dim, shirt: 0x1f2f55, pants: 0x20242c, hair: 1 });
  bag.box(0.5, 0.14, 0.9, 0x4a4f58, ux - 0.62, 0.07, uz); bag.box(0.42, 0.42, 0.42, 0x30343c, ux - 0.66, 0.35, uz);
  const fb = flipBoard(), b = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.26), new THREE.MeshLambertMaterial({ map: fb.t })); b.position.set(ux + 0.05, 0.87, uz + 0.05); b.rotation.set(0, 0.62, 0); group.add(b); bag.box(0.54, 0.28, 0.03, 0x24262c, ux + 0.036, 0.87, uz + 0.031, [0, 0.62, 0]);
  // ベンチとコーチ（右）
  const bx = 4.55, bz = -3.3;
  bag.box(0.42, 0.05, 2.3, wood, bx, 0.4, bz); bag.box(0.05, 0.28, 2.3, wood, bx + 0.22, 0.66, bz); for (const z of [-0.95, 0.95]) bag.box(0.4, 0.4, 0.06, 0x33373e, bx, 0.2, bz + z);
  people.push({ x: bx + 0.02, y: 0.02, z: bz - 0.45, ry: -Math.PI / 2, s: 0.98, pose: "fold", team: -1, dim: o.dim, shirt: 0x2f5fae, hair: 3 }, { x: bx + 0.02, y: 0.02, z: bz + 0.2, ry: -Math.PI / 2, s: 0.94, pose: "sit", team: -1, dim: o.dim, shirt: 0xe9e6df, hair: 2 });
  bag.box(0.3, 0.3, 0.5, 0xc23a34, bx, 0.56, bz + 0.85); bag.box(0.2, 0.05, 0.4, 0xf3efe4, bx, 0.72, bz + 0.85); for (const [dz, c] of [[-1.0, 0x4aa3e0], [-0.88, 0xe9e6df]]) bag.rod([bx, 0.43, bz + dz], [bx, 0.64, bz + dz], 0.032, c, 8);
  // テレビカメラ（奥の右）
  if (o.tv) {
    const cx = 3.05, cz = -7.25; for (const a of [0.4, 2.5, 4.6]) bag.rod([cx, 1.0, cz], [cx + Math.cos(a) * 0.34, 0, cz + Math.sin(a) * 0.34], 0.018, 0x2a2d33, 5);
    bag.box(0.2, 0.22, 0.42, 0x3a3e46, cx, 1.14, cz); bag.rod([cx, 1.15, cz + 0.2], [cx, 1.15, cz + 0.44], 0.075, 0x1a1c20, 10); bag.ball(0.06, 0x5b7fa8, cx, 1.15, cz + 0.43, [1, 1, 0.2], 8); bag.box(0.12, 0.09, 0.14, 0x24272d, cx, 1.3, cz - 0.06); bag.rod([cx, 1.13, cz - 0.2], [cx - 0.12, 0.98, cz - 0.5], 0.012, 0x2a2d33, 4);
    people.push({ x: cx + 0.05, y: 0.12, z: cz - 0.62, ry: 0, s: 0.98, pose: "stand", team: 0, dim: o.dim, shirt: 0x2b2e35, pants: 0x3a3428, hair: 3 });
  }
  // 役員の机と花（奥の左）
  const dx = -2.95, dz = -7.35; bag.box(1.9, 0.7, 0.5, o.desk || cloth, dx, 0.35, dz, null, p => 0.55 + 0.55 * p.y); bag.box(1.96, 0.03, 0.56, 0xefeae0, dx, 0.715, dz);
  people.push({ x: dx - 0.42, y: 0.12, z: dz - 0.55, ry: 0.1, s: 0.96, pose: "fold", team: 0, dim: o.dim, shirt: 0x2b2f3a, pants: 0x20242c, hair: 1 }, { x: dx + 0.45, y: 0.12, z: dz - 0.55, ry: 0.1, s: 0.94, pose: "sit", team: 0, dim: o.dim, shirt: 0xd8d3c8, pants: 0x20242c, hair: 4 });
  bag.box(0.24, 0.15, 0.02, 0xf6f4ee, dx - 0.42, 0.8, dz + 0.1, [-0.3, 0, 0]); bag.box(0.24, 0.15, 0.02, 0xf6f4ee, dx + 0.45, 0.8, dz + 0.1, [-0.3, 0, 0]);
  const rr = seeded(3); for (const [fx, fz, n] of o.flowers || []) { bag.add(new THREE.CylinderGeometry(0.17, 0.12, 0.26, 10), 0xf0ece2, fx, 0.13, fz); for (let i = 0; i < n; i++) { const a = rr() * 6.3, R = rr() * 0.22; bag.ball(0.045 + rr() * 0.03, [0xf4f1ea, 0xf0b8c8, 0xe8d06a, 0xd86a7a][i % 4], fx + Math.cos(a) * R, 0.42 + rr() * 0.26 - R * 0.4, fz + Math.sin(a) * R, [1, 0.8, 1], 6); bag.ball(0.07, 0x3d6b3a, fx + Math.cos(a) * R * 1.1, 0.34 + rr() * 0.16, fz + Math.sin(a) * R * 1.1, [1, 0.7, 1], 5); } }
  return fb;
}
// 四角い鉄骨（天井のはり）
function truss(bag, a, b, s, col) { const A = V(...a), D = V(...b).sub(A), L = D.length(), n = Math.round(L / (s * 2)), ax = D.clone().normalize(), up = V(0, 1, 0), sd = V().crossVectors(ax, up); const at = (t, i, j) => A.clone().addScaledVector(ax, t).addScaledVector(up, i * s / 2).addScaledVector(sd, j * s / 2).toArray(); for (const i of [-1, 1]) for (const j of [-1, 1]) bag.rod(at(0, i, j), at(L, i, j), s * 0.07, col, 4); for (let k = 0; k < n; k++) { const t0 = L * k / n, t1 = L * (k + 1) / n; for (const j of [-1, 1]) bag.rod(at(t0, k % 2 ? 1 : -1, j), at(t1, k % 2 ? -1 : 1, j), s * 0.045, col, 3); bag.rod(at(t0, -1, k % 2 ? 1 : -1), at(t1, -1, k % 2 ? -1 : 1), s * 0.045, col, 3); } }
function exitSign(glow, sheet, x, y, z, ry) { glow.box(0.62, 0.26, 0.05, 0x1f9a5a, x, y, z, [0, ry, 0]); glow.box(0.16, 0.18, 0.056, 0xe8fff0, x, y, z, [0, ry, 0]); }
// 客席のすみ: 出入り口
function corners(bag, glow, col, back, h) {
  for (const s of [-1, 1]) {
    const cx = s * (7.4 + (back - 9) / 2 + 0.55), cz = -(back + 9) / 2 - 0.2, ry = -s * Math.PI / 4;
    bag.box(6.4, h, 0.2, col, cx, h / 2, cz, [0, ry, 0], p => 0.5 + 0.4 * clamp(p.y / 3, 0, 1)); const f = s * 0.7;
    const ox = Math.sin(ry) * 0.13, oz = Math.cos(ry) * 0.13; bag.box(1.7, 2.1, 0.05, 0x0c0d11, cx + ox, 1.05, cz + oz, [0, ry, 0]); bag.box(1.9, 0.1, 0.12, 0x8d929b, cx + ox, 2.14, cz + oz, [0, ry, 0]);
    for (const e of [-0.9, 0.9]) bag.box(0.1, 2.1, 0.12, 0x8d929b, cx + ox + Math.cos(ry) * e, 1.05, cz + oz - Math.sin(ry) * e, [0, ry, 0]); exitSign(glow, null, cx + ox * 1.6, 2.36, cz + oz * 1.6, ry); void f;
  }
}

// n: 0 = 前の暗い会場（確認用）、1 = 大会の体育館、2 = 夜のアリーナ、3 = 学校の体育館
export function makeHall(n) {
  const G = new THREE.Group(), bag = new Bag(), glow = new Bag(), people = [], seats = [], r = seeded(100 + n), H = { g: G, fences: [], tick() {}, score() {} };
  let led = null, fb = null, seatCol = null, scr = null;
  const beam = []; G.name = "hall" + n;
  if (n === 2 || n === 0) {
    // 夜のアリーナ: ワイン色の競技マット、紺の幕、電光の帯。まわりは暗く、台のまわりだけ明るい
    const mt = tex(matFloor(), [1, 1]); mt.repeat.set(7 / 3, 4); const mo = mt.clone(); mo.repeat.set(20, 20); mo.needsUpdate = true;
    const lamp = { lamp: [5.4, 13, 8, 0.10], size: [0.7, 2.6, 1.5, 2.2], lampCol: 0xfff0dc };
    G.add(flat(60, 60, shinyMat({ map: mo, color: 0x23262f, rough: 0.8, ...lamp, pool: [9, 11, 0.45, 1] })));
    G.add(flat(7, 12, shinyMat({ map: mt, color: n ? 0xa5283a : 0x9a3b2f, rough: 0.82, ...lamp, pool: [4.4, 6.4, 0.5, 1.2], fence: 0x122a58 }), 0, 0.002, 0));
    for (const [w, d, x, z] of [[7, 0.05, 0, -5.86], [0.05, 11.7, -3.36, 0], [0.05, 11.7, 3.36, 0]]) { const m = flat(w === 7 ? 6.72 : w, d, new THREE.MeshLambertMaterial({ color: 0xe9dcd2, transparent: true, opacity: 0.55 }), x, 0.004, z); G.add(m); }
    const names = ["main", "sushi", "spin", "milk", "open", "cup", "pole", "net"], c = { bg: "#12305f", fg: "#f3efe4", ac: "#e8483f", ac2: "#f5c542", sub: "#9fc0ea", bgs: { sushi: "#0f2850", cup: "#3a1d26", milk: "#16386e" } };
    H.fences = buildFences(G, clothAtlas(names, c, 11), [4, 0, 3, 0, 2, 5, 1, 7, 0, 6, 2, 1, 3, 4, 0, 2, 5, 7, 0, 3, 6, 1, 0, 2, 4, 7, 5, 0]);
    if (n === 2) {
      const st = { rows: 7, y0: 0.8, rise: 0.37, tread: 0x343845, riser: 0x22252f, nose: 0x6b7283, wall: 0x1b1e28, r, dim0: 0.8, dim1: 0.13, fill: 0.92 };
      buildStand(bag, people, seats, { ...st, at: [0, 0, -9], ry: 0, len: 14.8, aisles: [-3.6, 3.6], fan: u => (u < -4.4 ? -1 : u > 4.4 ? 1 : 0) });
      buildStand(bag, people, seats, { ...st, at: [-7.5, 0, -5.7], ry: Math.PI / 2, len: 6.4, aisles: [-0.6], fan: (u, k) => (u > 0 && k < 5 ? -1 : 0) });
      buildStand(bag, people, seats, { ...st, at: [7.5, 0, -5.7], ry: -Math.PI / 2, len: 6.4, aisles: [0.6], fan: (u, k) => (u < 0 && k < 5 ? 1 : 0) });
      seatCol = () => 0x2b3b66; const back = 9 + 7 * 0.66;
      corners(bag, glow, 0x23262f, back, 5.2);
      bag.box(44, 10, 0.2, 0x181b25, 0, 5, -back - 0.4, null, p => 0.9 - 0.06 * p.y); for (const s of [-1, 1]) bag.box(0.2, 10, 30, 0x181b25, s * (back - 1.1), 5, -3, null, p => 0.9 - 0.06 * p.y);
      // 電光の帯（客席の前）
      const lt = ledStrip("ゆび卓球　回せ！　●　SPIN MASTERS　●", "#ffb03a"); led = new THREE.MeshBasicMaterial({ map: lt, color: 0xcfcfcf }); const sh = new Sheet(), LW = 7.4;
      sh.add(14.8, 0.36, 0, 0.56, -8.985, 0, [0, 0, 14.8 / LW, 1]); sh.add(6.4, 0.36, -7.485, 0.56, -5.7, Math.PI / 2, [0.3, 0, 0.3 + 6.4 / LW, 1]); sh.add(6.4, 0.36, 7.485, 0.56, -5.7, -Math.PI / 2, [0.7, 0, 0.7 + 6.4 / LW, 1]); G.add(sh.mesh(led));
      bag.box(14.8, 0.04, 0.08, 0x5a606d, 0, 0.36, -8.97); bag.box(14.8, 0.04, 0.08, 0x5a606d, 0, 0.76, -8.97); for (const s of [-1, 1]) for (const y of [0.36, 0.76]) bag.box(0.08, 0.04, 6.4, 0x5a606d, s * 7.47, y, -5.7);
      // 天井の鉄骨とライト、奥の大きな画面
      truss(bag, [-9, 6.2, -7.4], [9, 6.2, -7.4], 0.34, 0x4a505e); truss(bag, [-9, 6.6, -2.4], [9, 6.6, -2.4], 0.34, 0x4a505e); for (const x of [-6.2, 6.2]) truss(bag, [x, 6.4, 1], [x, 6.4, -12], 0.34, 0x4a505e);
      for (const z of [-7.4, -2.4]) for (let i = 0; i < 8; i++) { const x = -7 + i * 2, y = z < -5 ? 5.86 : 6.26; bag.box(0.26, 0.26, 0.3, 0x15171c, x, y, z, [0.5, 0, 0]); glow.add(new THREE.CircleGeometry(0.11, 14), i % 2 ? 0xfff1d8 : 0xdfeaff, x, y - 0.08, z + 0.17, [0.5, 0, 0]); beam.push([x, y - 0.1, z + 0.15]); }
      for (const [x, y, z, w, d] of [[-2.2, 6.0, 0.2, 1.1, 0.5], [0, 6.0, 0.2, 1.1, 0.5], [2.2, 6.0, 0.2, 1.1, 0.5]]) { bag.box(w + 0.1, 0.1, d + 0.1, 0x2a2d35, x, y + 0.05, z); glow.box(w, 0.02, d, 0xfff6e6, x, y - 0.01, z); }
      const sc = document.createElement("canvas"); sc.width = 1024; sc.height = 416; scr = { g: sc.getContext("2d"), t: tex(sc) }; const sm = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.6), new THREE.MeshBasicMaterial({ map: scr.t, color: 0xd8d8d8, fog: false })); sm.position.set(0, 5.4, -back + 0.62); G.add(sm); bag.box(6.7, 2.9, 0.2, 0x0f1116, 0, 5.4, -back + 0.5);
      fb = props(bag, people, G, { cloth: 0x16305c, desk: 0x5a1a26, dim: 0.9, tv: 1, flowers: [[-1.75, -7.3, 16], [-4.2, -7.2, 16]] });
    }
  } else if (n === 1) {
    // 大会の体育館: ニスのきいた木の床、生成りの幕、応援幕のかかった客席、高い窓
    const wt = tex(woodFloor([206, 146, 84], 31), [25, 25]);
    G.add(flat(60, 60, shinyMat({ map: wt, rough: 0.6, lamp: [3.3, 9, 7.5, 0.26], size: [0.32, 2.4, 0.62, 2.6], lampCol: 0xfff3dc, pool: [7, 10, 0.72, 1.06], fence: 0xd9d2c2 })));
    const names = ["main", "sushi", "spin", "milk", "open", "cup", "pole", "net"], c = { fold: 0.5, bg: "#f1ece0", fg: "#22315a", ac: "#cf2f38", ac2: "#cf2f38", sub: "#7a7466", bgs: { spin: "#cf2f38", cup: "#f1ece0", open: "#24386e" } };
    const at = clothAtlas(names, c, 12); H.fences = buildFences(G, at, [5, 0, 3, 0, 1, 7, 0, 6, 1, 0, 3, 5, 2, 0, 7, 1, 0, 6, 3, 0, 5, 1, 0, 7, 3, 0, 6, 1], 0x9aa1a9);
    const st = { rows: 6, y0: 0.8, rise: 0.37, tread: 0xb48a5c, riser: 0x8f6a42, nose: 0xe2c79c, wall: 0xc9b48e, r, dim0: 1.05, dim1: 0.72, fill: 0.84, rail: 0xdfe3e6 };
    buildStand(bag, people, seats, { ...st, at: [0, 0, -9], ry: 0, len: 14.8, aisles: [-2.6, 4.4], fan: (u, k) => (u < -3.6 && k < 5 ? -1 : u > 5.2 ? 1 : 0) });
    buildStand(bag, people, seats, { ...st, at: [-7.5, 0, -5.7], ry: Math.PI / 2, len: 6.4, aisles: [-1.4], fan: (u, k) => (u > -0.8 && k < 4 ? -1 : 0) });
    buildStand(bag, people, seats, { ...st, at: [7.5, 0, -5.7], ry: -Math.PI / 2, len: 6.4, aisles: [1.4], fan: (u, k) => (u < 0.8 && k < 4 ? 1 : 0) });
    seatCol = (x, y, z) => (Math.abs(x) < 2.6 ? 0xc9863a : 0x3f7f9c); const back = 9 + 6 * 0.66;
    corners(bag, glow, 0xcab691, back, 4.6);
    const wall = 0xd9c9a6; bag.box(44, 11, 0.2, wall, 0, 5.5, -back - 0.4, null, p => 0.8 + 0.03 * p.y); for (const s of [-1, 1]) bag.box(0.2, 11, 30, wall, s * (back - 1.1), 5.5, -3, null, p => 0.78 + 0.03 * p.y);
    for (let i = 0; i < 9; i++) { const x = -12 + i * 3; glow.box(2.2, 1.5, 0.04, 0xfff8e6, x, 6.6, -back - 0.28); for (const q of [-0.55, 0, 0.55]) bag.box(0.05, 1.5, 0.08, 0x8d8877, x + q, 6.6, -back - 0.25); bag.box(2.3, 0.07, 0.1, 0x8d8877, x, 6.6, -back - 0.24); bag.box(0.4, 11, 0.3, 0xc7b48c, x + 1.5, 5.5, -back - 0.3); }
    for (const z of [-9, -5, -1]) truss(bag, [-13, 7.8, z], [13, 7.8, z], 0.5, 0xb9b2a0); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const x = -5 + i * 5, z = -8 + j * 4; bag.add(new THREE.CylinderGeometry(0.12, 0.36, 0.3, 12, 1, true), 0x6d7076, x, 7.2, z); glow.add(new THREE.CircleGeometry(0.33, 14).rotateX(Math.PI / 2), 0xfffbef, x, 7.06, z); }
    // 応援幕（客席の手すりにかける。長さも間かくもばらばら）
    const bm = new THREE.MeshLambertMaterial({ map: bannerAtlas([["一球入魂", "#a81e2b", "#fff6e6"], ["回せ、まわせ。", "#f3eee0", "#1d2c55", "つばめ台高校 卓球部"], ["ねばって勝つ", "#1f4d8f", "#ffffff"], ["前へ", "#1f6a48", "#fff3c4", "みなとクラブ"]]) }), sh = new Sheet(), row = i => [0, 1 - (i + 1) / 4, 1, 1 - i / 4];
    for (const [i, x, w] of [[0, -5.2, 2.7], [1, -0.5, 3.1], [3, 2.75, 2.2], [2, 6.0, 2.4]]) sh.add(w, 0.62, x, 0.76, -8.9, 0, row(i), 0.035, 14);
    for (const [i, z, w] of [[2, -6.9, 2.6], [1, -3.9, 2.8]]) sh.add(w, 0.62, -7.4, 0.76, z, Math.PI / 2, row(i), 0.035, 14); for (const [i, z, w] of [[3, -7.3, 2.0], [0, -4.3, 2.8]]) sh.add(w, 0.62, 7.4, 0.76, z, -Math.PI / 2, row(i), 0.035, 14);
    G.add(sh.mesh(bm));
    fb = props(bag, people, G, { cloth: 0x8f2430, desk: 0x2a4a80, dim: 1, tv: 1, flowers: [[-1.75, -7.3, 18], [-4.2, -7.2, 18], [1.6, -7.8, 14]] });
  } else {
    // 学校の体育館: うすい色の木の床に競技の線、緑の幕、ステージと緞帳、部員たち
    const wt = tex(woodFloor([222, 176, 116], 44), [15, 18]);
    G.add(flat(36, 44, shinyMat({ map: wt, rough: 0.58, lamp: [4.4, 8, 8.6, 0.34], size: [0.6, 2.0, 0.8, 2.2], lampCol: 0xf1f8ff, pool: [11, 16, 0.86, 1.03], fence: 0x2a6a44 })));
    const lines = new Bag(), ln = (w, d, x, z, col) => lines.add(new THREE.PlaneGeometry(w, d), col, x, 0.003, z, [-Math.PI / 2, 0, 0]);
    for (const [col, W, D] of [[0xf6f4ee, 15, 28], [0xe0b43c, 9, 18]]) { ln(W, 0.05, 0, -D / 2, col); ln(W, 0.05, 0, D / 2, col); ln(0.05, D, -W / 2, 0, col); ln(0.05, D, W / 2, 0, col); }
    ln(15, 0.05, 0, -9, 0xc8443e); ln(15, 0.05, 0, 9, 0xc8443e); ln(0.05, 28, 2.45, 0, 0x3a78b8); lines.add(new THREE.RingGeometry(1.75, 1.8, 48), 0xf6f4ee, 0, 0.003, 0, [-Math.PI / 2, 0, 0]);
    const lm = lines.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.8 })); G.add(lm);
    const c = { bg: "#24613d", fg: "#f4f1e4", ac: "#e9c84a", ac2: "#f4f1e4", sub: "#bfe0c4", bgs: { gift: "#1f5434", all: "#1b4a2f" } };
    H.fences = buildFences(G, clothAtlas(["club", "all", "main", "gift", "spin", "pta"], c, 13), [3, 0, 1, 0, 2, 5, 0, 4, 1, 0, 2, 3, 0, 5, 1, 0, 4, 0, 2, 1, 0, 3, 0, 5], 0x7f8f86);
    const wl = 0xe6e0d0, low = 0xb58c5a, wood = (w, d, x, z, ry) => { const n = Math.round(w / 0.45); for (let i = 0; i < n; i++) { const u = -w / 2 + (i + 0.5) * w / n; bag.box(w / n - 0.012, 2.2, 0.05, i % 3 ? low : 0xad8351, x + Math.cos(ry) * u, 1.1, z - Math.sin(ry) * u, [0, ry, 0], p => 0.72 + 0.14 * p.y); } bag.box(w, 0.07, 0.09, 0x8d6a40, x, 2.22, z, [0, ry, 0]); };
    wood(36, 0, 0, -16, 0); wood(32, 0, -14, 0, Math.PI / 2); wood(32, 0, 14, 0, -Math.PI / 2);
    bag.box(36, 9, 0.1, wl, 0, 6.7, -16.05, null, p => 0.82 + 0.02 * p.y); for (const s of [-1, 1]) bag.box(0.1, 9, 44, wl, s * 14.05, 6.7, 0, null, p => 0.82 + 0.02 * p.y);
    // ステージ（緞帳はひだのある布）
    bag.box(14, 0.08, 3, 0xc08a50, 0, 1.08, -14.5); bag.box(14, 1.04, 0.1, 0x8f6237, 0, 0.52, -13.02, null, p => 0.62 + 0.4 * p.y); for (let i = 0; i < 7; i++) bag.box(0.05, 1.0, 0.02, 0x6a4524, -6 + i * 2, 0.52, -12.96); bag.box(14.1, 0.07, 0.12, 0xe0b67c, 0, 1.09, -13.0);
    const cur = (w, h, x, y, z, k, amp) => { const g = new THREE.PlaneGeometry(w, h, Math.round(w * 14), 2), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const u = a.getX(i); a.setZ(i, amp * Math.sin(u * 13 + x) + amp * 0.5 * Math.sin(u * 5.1)); } g.computeVertexNormals(); bag.add(g, k, x, y, z, null, p => 0.62 + 0.09 * p.y); };
    cur(13.4, 4.6, 0, 3.42, -15.8, 0x6d1622, 0.05); for (const s of [-1, 1]) cur(2.3, 4.7, s * 6.0, 3.44, -13.4, 0xa32031, 0.09); cur(14.4, 1.0, 0, 5.9, -13.2, 0xa32031, 0.08); bag.box(14.4, 0.09, 0.05, 0xd9b23a, 0, 5.42, -13.08);
    bag.box(1.1, 0.95, 0.5, 0x7a5230, -2.6, 1.6, -14.2); bag.box(1.2, 0.05, 0.6, 0x9a6a40, -2.6, 2.1, -14.2); bag.ball(0.2, 0x3d6b3a, 3.4, 1.7, -14.3, [1, 1.1, 1], 8); bag.add(new THREE.CylinderGeometry(0.16, 0.12, 0.4, 10), 0xf0ece2, 3.4, 1.32, -14.3);
    const bm = new THREE.MeshLambertMaterial({ map: bannerAtlas([["全校卓球大会", "#fbf7ea", "#22252b"], ["回転", "#a81e2b", "#fff6e6"], ["全力", "#1f5434", "#fff3c4"], ["礼", "#1d2c55", "#ffffff"]]) }), sh = new Sheet(), row = i => [0, 1 - (i + 1) / 4, 1, 1 - i / 4];
    sh.add(5.4, 0.95, 0, 4.7, -13.9, 0, row(0), 0.02, 12); sh.add(2.8, 0.7, -9.6, 3.2, -15.9, 0, row(1), 0.03, 10); sh.add(2.8, 0.7, 9.6, 3.2, -15.9, 0, row(2), 0.03, 10); G.add(sh.mesh(bm));
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { const z = -13 + i * 3.4; glow.box(0.04, 1.7, 2.4, 0xeaf6ff, s * 13.97, 7.6, z); for (const q of [-0.6, 0, 0.6]) bag.box(0.08, 1.7, 0.05, 0x9aa3a8, s * 13.94, 7.6, z + q); bag.box(0.09, 0.05, 2.5, 0x9aa3a8, s * 13.93, 7.6, z); }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = -11 + i * 1.2; for (const zz of [z - 0.45, z + 0.45]) bag.box(0.08, 2.6, 0.08, 0xc8a06a, s * 13.86, 1.3, zz); for (let j = 0; j < 10; j++) bag.rod([s * 13.8, 0.2 + j * 0.25, z - 0.45], [s * 13.8, 0.2 + j * 0.25, z + 0.45], 0.02, 0xe0bd86, 5); }
    for (const s of [-1, 1]) { bag.box(0.05, 1.05, 1.8, 0xf6f6f4, s * 13.3, 3.4, -2); bag.box(0.06, 0.45, 0.6, 0xd24a35, s * 13.27, 3.3, -2); bag.box(0.07, 0.38, 0.52, 0xf6f6f4, s * 13.265, 3.3, -2); bag.add(new THREE.TorusGeometry(0.23, 0.02, 6, 16), 0xe0571f, s * 12.95, 3.05, -2, [Math.PI / 2, 0, 0]); bag.rod([s * 13.3, 3.4, -2], [s * 14, 3.6, -2], 0.05, 0x7f868c, 6); }
    for (const z of [-11, -6, -1]) truss(bag, [-14, 9.0, z], [14, 9.0, z], 0.55, 0x9aa3a8); for (let i = 0; i < 4; i++) for (const z of [-9, -4]) { bag.box(1.3, 0.12, 0.5, 0x8c9398, -7.5 + i * 5, 8.3, z); glow.box(1.2, 0.02, 0.42, 0xffffff, -7.5 + i * 5, 8.23, z); }
    // 置いてある台（奥に 2 台。1 台は折りたたんである）と、いすのたば・ボールのかご
    bag.box(2.74, 0.03, 1.52, 0x23558f, -8.4, 0.745, -11.2); for (const [a, b] of [[-1.1, -0.6], [1.1, -0.6], [-1.1, 0.6], [1.1, 0.6]]) bag.rod([-8.4 + a, 0, -11.2 + b], [-8.4 + a, 0.73, -11.2 + b], 0.025, 0x33373e, 6);
    for (const q of [-0.2, 0.2]) bag.box(1.52, 1.36, 0.03, 0x23558f, 8.6, 0.86, -11.4 + q, [q * 0.5, 0, 0]); bag.box(1.2, 0.08, 0.8, 0x33373e, 8.6, 0.16, -11.4);
    bag.add(new THREE.CylinderGeometry(0.24, 0.2, 0.3, 12, 1, true), 0xd8a23a, 4.1, 0.75, -5.1); for (let i = 0; i < 14; i++) bag.ball(0.03, i % 3 ? 0xfaf6ec : 0xf2a04a, 4.1 + (r() - 0.5) * 0.3, 0.88 + r() * 0.04, -5.1 + (r() - 0.5) * 0.3, [1, 1, 1], 6); for (let i = 0; i < 3; i++) bag.rod([4.1, 0.6, -5.1], [4.1 + Math.cos(i * 2.1) * 0.2, 0, -5.1 + Math.sin(i * 2.1) * 0.2], 0.012, 0x6b7076, 5);
    // 部員: フェンスのむこうのベンチと、ステージのはし。ジャージは緑、あとは制服
    const bench = (x, z, w, ry) => { bag.box(w, 0.05, 0.34, 0xb98a55, x, 0.42, z, [0, ry, 0]); for (const s of [-1, 1]) bag.box(0.05, 0.42, 0.3, 0x5b6168, x + Math.cos(ry) * s * (w / 2 - 0.2), 0.21, z - Math.sin(ry) * s * (w / 2 - 0.2), [0, ry, 0]); };
    const kid = (x, y, z, ry, q) => { const uni = r(); people.push({ x, y, z, ry, s: 0.84 + r() * 0.1, team: q || 0, dim: 1, shirt: uni < 0.5 ? 0x2f7a4c : uni < 0.8 ? 0xf2f0ea : 0x27304a, pants: uni < 0.5 ? 0x24613d : 0x23283a, pose: r() < 0.3 ? "clap" : r() < 0.3 ? "fold" : r() < 0.2 ? "fan" : "sit" }); };
    for (const [x, w, k] of [[-4.3, 3.0, 5], [1.5, 2.4, 4], [4.9, 2.6, 4]]) { bench(x, -7.4, w, 0); for (let i = 0; i < k; i++) if (r() < 0.9) kid(x - w / 2 + (i + 0.5) * w / k, 0, -7.42, 0, x < 0 ? -1 : 1); }
    for (let i = 0; i < 17; i++) { const x = -6.4 + i * 0.78 + (r() - 0.5) * 0.3; if (r() < 0.72 && Math.abs(x + 2.6) > 0.1) kid(x, 0.66, -13.1, (r() - 0.5) * 0.3, x < 0 ? -1 : 1); }
    for (const [x, ry] of [[-5.0, Math.PI / 2], [5.0, -Math.PI / 2]]) { bench(x, -4.4, 2.6, ry); for (let i = 0; i < 4; i++) if (r() < 0.85) kid(x, 0, -5.4 + i * 0.66, ry, x < 0 ? -1 : 1); }
    people.push({ x: 2.95, y: 0, z: -7.0, ry: -0.15, s: 1.02, pose: "stand", team: 0, dim: 1, shirt: 0x34507e, pants: 0x8b8574, hair: 1 });
    const ux = -4.3, uz = -2.2; bag.box(0.45, 0.04, 0.9, 0xb98a55, ux, 0.7, uz); for (const [a, b] of [[-0.18, -0.4], [0.18, -0.4], [-0.18, 0.4], [0.18, 0.4]]) bag.rod([ux + a, 0, uz + b], [ux + a, 0.69, uz + b], 0.014, 0x7f868c, 5); people.push({ x: ux - 0.6, y: 0.05, z: uz, ry: Math.PI / 2, s: 0.95, pose: "sit", team: 0, dim: 1, shirt: 0xf2f0ea, pants: 0x23283a, hair: 1 });
    fb = flipBoard(); const b = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.26), new THREE.MeshLambertMaterial({ map: fb.t })); b.position.set(ux + 0.05, 0.86, uz); b.rotation.set(0, 0.62, 0); G.add(b); bag.box(0.54, 0.28, 0.03, 0x24262c, ux + 0.036, 0.86, uz - 0.019, [0, 0.62, 0]);
  }
  if (bag.pos.length) G.add(bag.mesh()); if (glow.pos.length) G.add(glow.mesh(GLOW));
  if (seats.length) G.add(seatMesh(seats, seatCol)); if (people.length) G.add(crowd(people, 900 + n));
  if (beam.length) {   // ライトのすじ（うすい三角の板。下へ行くほど消える）
    const p = [], c = [], q = seeded(8); for (const [x, y, z] of beam) { const tx = x * 0.35 + (q() - 0.5) * 1.5, L = 5.2, w = 0.85; for (const s of [-1, 1]) { p.push(x, y, z, tx, y - L, z + 3.4, tx + s * w, y - L, z + 3.4, x, y, z, tx + s * w, y - L, z + 3.4, x + s * 0.12, y, z); c.push(0.075, 0.070, 0.062, 0.008, 0.007, 0.006, 0, 0, 0, 0.075, 0.070, 0.062, 0, 0, 0, 0, 0, 0); } }   // まんなかが明るく、横のふちは消える
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); H.beams = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); H.beams.visible = false; G.add(H.beams);
  }
  const cu = CROWD_U.uCheer.value; let lt = 0;
  // 毎フレーム: 時間・ボールの場所（みんなの顔がボールを追う）・よろこび
  H.tick = (dt, ball, quiet) => { CROWD_U.uT.value += dt; CROWD_U.uBall.value.lerp(ball, 1 - Math.exp(-dt * 7)); cu.multiplyScalar(Math.exp(-dt * 1.5)); if (led) { lt += dt * (quiet ? 0 : 0.03); led.map.offset.x = lt % 1; } };
  H.score = (a, b, na, nb) => {
    if (fb) fb.draw(a, b);
    if (scr) { const g = scr.g, w = 1024, h = 416, gr = g.createRadialGradient(w / 2, h * 0.9, 40, w / 2, h * 0.5, 640); gr.addColorStop(0, "#7a2636"); gr.addColorStop(1, "#150d1c"); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = "#1d59b8"; g.fillRect(0, 0, 16, h); g.fillStyle = "#c2262e"; g.fillRect(w - 16, 0, 16, h); g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `900 230px ${POSTER}`; g.fillText(a, 270, 250); g.fillText(b, 754, 250); g.font = `900 54px ${GOTHIC}`; g.fillText(na || "", 270, 78, 400); g.fillText(nb || "", 754, 78, 400); g.save(); g.translate(512, 230); g.scale(0.9, 0.9); ICON.racket(g, { ac: "#e8483f", fg: "#fff" }); g.restore(); scr.t.needsUpdate = true; }
  };
  // 3 人用（丸い台）: L = [{ n: 名前, s: 点, c: 色 }, …]（画面の左から）
  H.score3 = L => {
    if (fb) fb.draw3(L.map(q => [q.s, q.c]));
    if (scr) { const g = scr.g, w = 1024, h = 416, gr = g.createRadialGradient(w / 2, h * 0.9, 40, w / 2, h * 0.5, 640); gr.addColorStop(0, "#7a2636"); gr.addColorStop(1, "#150d1c"); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.textAlign = "center"; g.textBaseline = "middle"; L.forEach((q, i) => { const x = w * (i + 0.5) / 3; g.fillStyle = q.c; g.fillRect(x - 160, h - 16, 320, 16); g.fillStyle = "#fff"; g.font = `900 210px ${POSTER}`; g.fillText(q.s, x, 250); g.font = `900 46px ${GOTHIC}`; g.fillText(q.n || "", x, 78, 310); }); scr.t.needsUpdate = true; }
  };
  // side: 0 = 青（自分）が取った / 1 = 赤
  H.cheer = (side, k = 1) => { if (side === 0) cu.x = Math.max(cu.x, k); else cu.y = Math.max(cu.y, k); };
  return H;
}

// ===== 卓球台とネット（大きさは前と同じ: 2.74 × 1.525 m、高さ 0.76 m、ネット 0.1525 m） =====
export function makeTable() {
  const G = new THREE.Group(), TL = 2.74, TW = 1.525, TH = 0.76, NH = 0.1525, HL = TL / 2, HW = TW / 2;
  const tm = tex(paint(512, 512, (g, w, h) => { g.fillStyle = "#d2d2d2"; g.fillRect(0, 0, w, h); grain(g, w, h, [[1, 0.32], [4, 0.14], [16, 0.16]]); const r = seeded(4); for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(255,255,255,${0.03 + r() * 0.05})`; g.lineWidth = 1 + r() * 2; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 70, y + 20 + r() * 60); g.stroke(); } })), edge = new THREE.MeshStandardMaterial({ color: 0x1b4a86, roughness: 0.5 });
  const face0 = shinyMat({ map: tm, color: 0x2a72c4, rough: 0.55, lamp: [60, 30, 6.2, 0.26], size: [1.4, 1.5, 3.6, 2.2], lampCol: 0xfff6e8, pool: [1.7, 2.6, 0.84, 1.04] });
  const top = new THREE.Mesh(new THREE.BoxGeometry(TW, 0.03, TL), [edge, edge, face0, edge, edge, edge]); top.position.y = TH - 0.015; top.castShadow = top.receiveShadow = true; G.add(top);
  const white = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x4a4a4a }), wb = new Bag();
  for (const [w, d, x, z] of [[0.02, TL, -HW + 0.01, 0], [0.02, TL, HW - 0.01, 0], [TW, 0.02, 0, -HL + 0.01], [TW, 0.02, 0, HL - 0.01], [0.004, TL, 0, 0]]) wb.box(w, 0.002, d, 0xffffff, x, TH + 0.001, z);
  const ln = wb.mesh(white); ln.receiveShadow = true; G.add(ln);
  // 台の下: ふちの鉄のわく、2 枚の台をささえる足、真ん中の折りたたみの台車
  const b = new Bag(), fr = 0x39424f, leg = 0xc3c9d1, dk = 0x20242b;
  for (const s of [-1, 1]) {
    b.box(TW - 0.07, 0.05, 0.03, fr, 0, TH - 0.055, s * (HL - 0.045)); b.box(TW - 0.07, 0.045, 0.03, fr, 0, TH - 0.053, s * 0.09); for (const q of [-1, 1]) b.box(0.03, 0.05, HL - 0.1, fr, q * (HW - 0.05), TH - 0.055, s * HL / 2);
    b.box(0.03, 0.03, HL - 0.15, fr, 0, TH - 0.05, s * HL / 2);
    for (const q of [-1, 1]) { b.rod([q * 0.6, TH - 0.05, s * 1.06], [q * 0.62, 0.05, s * 1.14], 0.022, leg, 8, 0.02); b.rod([q * 0.62, 0.0, s * 1.14], [q * 0.62, 0.05, s * 1.14], 0.034, dk, 10, 0.026); b.rod([q * 0.605, TH - 0.09, s * 1.07], [q * 0.5, TH - 0.06, s * 0.72], 0.011, leg, 6); b.rod([q * 0.61, 0.42, s * 1.09], [q * 0.42, TH - 0.06, s * 0.5], 0.012, leg, 6); }
    b.rod([-0.615, 0.2, s * 1.12], [0.615, 0.2, s * 1.12], 0.015, leg, 8); b.rod([-0.6, TH - 0.13, s * 1.075], [0.6, TH - 0.13, s * 1.075], 0.012, leg, 6);
  }
  for (const q of [-1, 1]) {   // 台車: 山形のわくと車輪
    b.rod([q * 0.56, 0.1, -0.46], [q * 0.56, 0.1, 0.46], 0.026, 0x2f6fb5, 8); for (const s of [-1, 1]) { b.rod([q * 0.56, 0.1, s * 0.42], [q * 0.56, TH - 0.06, s * 0.1], 0.02, 0x2f6fb5, 8); b.add(new THREE.CylinderGeometry(0.052, 0.052, 0.028, 14).rotateZ(Math.PI / 2), 0x17191d, q * 0.56, 0.052, s * 0.44); b.add(new THREE.CylinderGeometry(0.022, 0.022, 0.034, 8).rotateZ(Math.PI / 2), 0xd0d5db, q * 0.56, 0.052, s * 0.44); b.box(0.03, 0.02, 0.06, 0xe0a92e, q * 0.56, 0.115, s * 0.5); }
  }
  for (const s of [-1, 1]) b.rod([-0.56, 0.1, s * 0.3], [0.56, 0.1, s * 0.3], 0.018, 0x2f6fb5, 8); b.rod([-0.56, 0.45, 0], [0.56, 0.45, 0], 0.014, leg, 6);
  // ネットの金具（台のふちをはさむ・ねじ）
  for (const s of [-1, 1]) { const x = s * (HW + 0.15); b.rod([x, TH - 0.02, 0], [x, TH + NH + 0.008, 0], 0.011, 0x2b3038, 10); b.ball(0.013, 0x15171b, x, TH + NH + 0.01, 0, [1, 0.8, 1], 8); b.box(0.17, 0.016, 0.05, 0x2b3038, s * (HW + 0.075), TH + 0.006, 0); b.box(0.06, 0.05, 0.05, 0x2b3038, s * (HW + 0.03), TH - 0.03, 0); b.box(0.07, 0.014, 0.05, 0x2b3038, s * (HW - 0.03), TH - 0.055, 0); b.rod([s * (HW - 0.01), TH - 0.12, 0], [s * (HW - 0.01), TH - 0.055, 0], 0.008, 0xaab0b8, 6); b.add(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 10), 0x15171b, s * (HW - 0.01), TH - 0.12, 0); }
  const gear = b.mesh(GEAR); gear.castShadow = true; gear.receiveShadow = true; G.add(gear);
  // メーカーの札（台の横と手前のふち）
  const lab = new THREE.MeshBasicMaterial({ map: tex(paint(256, 32, g => { g.fillStyle = "#e9edf2"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `italic 900 25px ${GOTHIC}`; g.fillText("YUBI  TAKKYU", 128, 17, 250); })), transparent: true, opacity: 0.8 });
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.024), lab); p.position.set(s * 0.5, TH - 0.015, s * (HL + 0.002)); p.rotation.y = s > 0 ? 0 : Math.PI; G.add(p); for (const z of [-0.7, 0.7]) { const q = new THREE.Mesh(p.geometry, lab); q.position.set(s * (HW + 0.002), TH - 0.015, z); q.rotation.y = s * Math.PI / 2; G.add(q); } }
  // ネット: 本物のように細かいあみ。上は白い布テープ、下はひも
  const nt = tex(paint(32, 32, g => { g.clearRect(0, 0, 32, 32); g.fillStyle = "rgba(16,34,40,.96)"; g.fillRect(0, 0, 32, 5); g.fillRect(0, 0, 5, 32); })); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(92, 7);
  const net = new THREE.Mesh(new THREE.PlaneGeometry(TW + 0.3, NH - 0.008), new THREE.MeshLambertMaterial({ map: nt, transparent: true, side: THREE.DoubleSide, depthWrite: false })); net.position.set(0, TH + NH / 2 - 0.002, 0); G.add(net);
  const tb = new Bag(); tb.box(TW + 0.3, 0.014, 0.007, 0xffffff, 0, TH + NH - 0.001, 0); tb.box(TW + 0.3, 0.004, 0.004, 0x20343a, 0, TH + 0.005, 0); for (let i = -5; i <= 5; i++) tb.box(0.004, 0.015, 0.0076, 0xc9cdd2, i * 0.165, TH + NH - 0.001, 0); G.add(tb.mesh(white));
  return G;
}
// ===== 3 人用の丸い台（2026-12-28）: 円を 3 等分して、境目の 3 本の線にネットを立てる。R = 半径 =====
// 席 k の扇形の真ん中は、+z から +x の向きへ k×120°。手前（k = 0、自分）が青、右の奥（1）が赤、左の奥（2）が緑
export const SEAT3 = [0x2a72c4, 0xb9333d, 0x2b8a4c];
export function makeTable3(R) {
  const G = new THREE.Group(), TH = 0.76, NH = 0.1525, A = Math.PI * 2 / 3, NL = R + 0.15;
  const tm = tex(paint(512, 512, (g, w, h) => { g.fillStyle = "#d2d2d2"; g.fillRect(0, 0, w, h); grain(g, w, h, [[1, 0.32], [4, 0.14], [16, 0.16]]); })), at = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
  const white = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x4a4a4a }), wb = new Bag();
  for (let k = 0; k < 3; k++) {
    const edge = new THREE.MeshStandardMaterial({ color: new THREE.Color(SEAT3[k]).multiplyScalar(0.55), roughness: 0.5 });
    const face0 = shinyMat({ map: tm, color: SEAT3[k], rough: 0.55, lamp: [60, 30, 6.2, 0.26], size: [1.4, 1.5, 3.6, 2.2], lampCol: 0xfff6e8, pool: [2.6, 2.6, 0.84, 1.04] });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.03, 40, 1, false, k * A - A / 2, A), [edge, face0, edge]); top.position.y = TH - 0.015; top.castShadow = top.receiveShadow = true; G.add(top);
    wb.box(0.004, 0.002, R - 0.02, 0xffffff, ...at(k * A, R / 2, TH + 0.001), [0, k * A, 0]);   // まんなかの細い線
    for (const s of [-1, 1]) { const a = k * A + s * (A / 2), n = [Math.cos(a) * -s * 0.012, 0, -Math.sin(a) * -s * 0.012], q = at(a, R / 2, TH + 0.001); wb.box(0.02, 0.002, R - 0.02, 0xffffff, q[0] + n[0], q[1], q[2] + n[2], [0, a, 0]); }   // ネットぎわの線
  }
  const rim = new THREE.RingGeometry(R - 0.022, R - 0.001, 96); rim.rotateX(-Math.PI / 2); wb.add(rim, 0xffffff, 0, TH + 0.0015, 0);
  const ln = wb.mesh(white); ln.receiveShadow = true; G.add(ln);
  // 台の下: 丸いわく、真ん中の柱、ネットの下の 3 本の足
  const b = new Bag(), fr = 0x39424f, leg = 0xc3c9d1, dk = 0x20242b;
  b.add(new THREE.TorusGeometry(R - 0.06, 0.022, 6, 60).rotateX(Math.PI / 2), fr, 0, TH - 0.052, 0); b.rod([0, 0.1, 0], [0, TH - 0.03, 0], 0.05, 0x2f6fb5, 14); b.add(new THREE.CylinderGeometry(0.2, 0.24, 0.05, 20), dk, 0, 0.03, 0); b.add(new THREE.CylinderGeometry(0.09, 0.14, 0.08, 16), 0x2f6fb5, 0, 0.09, 0);
  for (let k = 0; k < 3; k++) {
    const a = k * A + A / 2; b.rod(at(a, 0.05, TH - 0.05), at(a, R - 0.05, TH - 0.05), 0.018, fr, 6); b.rod(at(a, 1.04, TH - 0.05), at(a, 1.12, 0.05), 0.024, leg, 8, 0.021); b.rod(at(a, 1.12, 0), at(a, 1.12, 0.05), 0.036, dk, 10, 0.028); b.rod(at(a, 1.09, 0.3), at(a, 0.06, 0.2), 0.013, leg, 6); b.rod(at(a, 1.06, 0.52), at(a, 0.6, TH - 0.06), 0.012, leg, 6);
    b.rod(at(k * A, 0.05, TH - 0.05), at(k * A, R - 0.07, TH - 0.05), 0.014, fr, 6);
    // ネットのはしの柱と金具
    b.rod(at(a, NL, TH - 0.02), at(a, NL, TH + NH + 0.008), 0.011, 0x2b3038, 10); b.ball(0.013, 0x15171b, ...at(a, NL, TH + NH + 0.01), [1, 0.8, 1], 8); b.box(0.05, 0.016, 0.17, 0x2b3038, ...at(a, R + 0.075, TH + 0.006), [0, a, 0]); b.box(0.05, 0.05, 0.06, 0x2b3038, ...at(a, R + 0.03, TH - 0.03), [0, a, 0]);
  }
  b.rod([0, TH, 0], [0, TH + NH + 0.012, 0], 0.013, 0x2b3038, 10); b.ball(0.02, 0xffc23a, 0, TH + NH + 0.02, 0, [1, 1, 1], 12);   // 3 枚のネットが集まる真ん中の柱
  const gear = b.mesh(GEAR); gear.castShadow = true; gear.receiveShadow = true; G.add(gear);
  const nt = tex(paint(32, 32, g => { g.clearRect(0, 0, 32, 32); g.fillStyle = "rgba(16,34,40,.96)"; g.fillRect(0, 0, 32, 5); g.fillRect(0, 0, 5, 32); })); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(78, 7);
  const nm = new THREE.MeshLambertMaterial({ map: nt, transparent: true, side: THREE.DoubleSide, depthWrite: false }), tb = new Bag();
  for (let k = 0; k < 3; k++) {
    const a = k * A + A / 2, net = new THREE.Mesh(new THREE.PlaneGeometry(NL, NH - 0.008), nm); net.position.set(...at(a, NL / 2, TH + NH / 2 - 0.002)); net.rotation.y = a - Math.PI / 2; G.add(net);
    tb.box(0.007, 0.014, NL, 0xffffff, ...at(a, NL / 2, TH + NH - 0.001), [0, a, 0]); tb.box(0.004, 0.004, NL, 0x20343a, ...at(a, NL / 2, TH + 0.005), [0, a, 0]);
  }
  G.add(tb.mesh(white));
  const sh = flat(R * 3, R * 3, new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, opacity: 0.55, depthWrite: false }), 0, 0.004, 0); sh.receiveShadow = false; G.add(sh);
  // 「次に打つ人」の扇形を光らせる板（ふちほど明るい）
  const gt = tex(paint(256, 256, g => { const r = g.createRadialGradient(128, 128, 10, 128, 128, 127); r.addColorStop(0, "rgba(255,255,255,.16)"); r.addColorStop(0.72, "rgba(255,255,255,.34)"); r.addColorStop(0.97, "rgba(255,255,255,1)"); r.addColorStop(1, "rgba(255,255,255,1)"); g.fillStyle = r; g.fillRect(0, 0, 256, 256); }));
  G.userData.glow = [0x7fc0ff, 0xff8f8f, 0x86f0a4].map((c, k) => { const m = new THREE.Mesh(new THREE.CircleGeometry(R - 0.002, 40, k * A - A / 2 - Math.PI / 2, A).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: gt, color: c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.position.y = TH + 0.003; m.renderOrder = 1; m.visible = false; G.add(m); return m; });
  return G;
}
// ふちのぼけた影・足もとの輪（1 枚の絵を使いまわす）
let _blob = null, _ring = null;
export const blobTex = () => _blob || (_blob = tex(paint(128, 128, g => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, "rgba(0,0,0,.95)"); r.addColorStop(0.45, "rgba(0,0,0,.62)"); r.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); })));
// 足もとの輪: 床にうつした光の印（台の向きに矢じり、切れ目のある 2 本の輪）
export const ringTex = () => _ring || (_ring = tex(paint(256, 256, g => {
  g.translate(128, 128); const gr = g.createRadialGradient(0, 0, 60, 0, 0, 122); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.62, "rgba(255,255,255,.26)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(-128, -128, 256, 256);
  g.strokeStyle = "#fff"; g.lineWidth = 7; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(0, 0, 100, i * Math.PI / 2 + 0.17 - Math.PI / 2, (i + 1) * Math.PI / 2 - 0.17 - Math.PI / 2); g.stroke(); }
  g.lineWidth = 2.4; g.globalAlpha = 0.8; g.beginPath(); g.arc(0, 0, 87, 0, 7); g.stroke(); g.globalAlpha = 1; g.fillStyle = "#fff"; g.beginPath(); g.moveTo(0, -121); g.lineTo(13, -99); g.lineTo(0, -105); g.lineTo(-13, -99); g.fill();
})));

// ===== ラケット（+z = 赤いラバー、-z = 黒いラバー。柄は下） =====
export function makeRacket() {
  const s = new THREE.Shape(), b = new Bag(); s.absarc(0, 0.004, 0.078, -0.92, Math.PI + 0.92, false); s.quadraticCurveTo(-0.030, -0.070, -0.014, -0.082); s.lineTo(0.014, -0.082); s.quadraticCurveTo(0.030, -0.070, Math.cos(-0.92) * 0.078, 0.004 + Math.sin(-0.92) * 0.078);
  const r = new THREE.Shape(); r.absarc(0, 0.004, 0.0765, -0.82, Math.PI + 0.82, false); r.closePath();
  const ex = (sh, d, z, seg) => new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: seg }).translate(0, 0, z);
  b.add(ex(s, 0.006, -0.003, 14), 0xc99a62); b.add(ex(r, 0.0032, 0.003, 18), 0xc4222c); b.add(ex(r, 0.0032, -0.0062, 18), 0x17181b);
  const h = new THREE.CylinderGeometry(0.0135, 0.0165, 0.086, 10).scale(1, 1, 0.78); b.add(h, 0x2a4f86, 0, -0.112, 0); b.add(new THREE.CylinderGeometry(0.0171, 0.0171, 0.007, 10).scale(1, 1, 0.8), 0xe9e2d2, 0, -0.152, 0);
  for (const q of [-1, 1]) b.box(0.007, 0.08, 0.002, 0xe9e2d2, 0, -0.112, q * 0.0118); b.box(0.012, 0.012, 0.0012, 0xd9b23a, 0, -0.060, 0.0064);
  const m = b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 })); m.castShadow = true; const g = new THREE.Group(); g.add(m); return g;
}

// ===== 選手（キャラをえらんでいない人）: ユニフォームを着た人。chars3d.js のキャラと同じ使い方（parts / body / pose / reach …）ができる =====
// 手足は、つけ根と先の場所から、ひじ・ひざの曲がりを毎フレーム計算する（足は床につき、手はラケットの柄をにぎる）
const manLine = lineMat.clone(); manLine.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = position + normalize(normal) * 0.0085;"); }; manLine.customProgramCacheKey = () => "ppman";
const clothMat = map => { const m = new THREE.MeshStandardMaterial({ map, roughness: 0.78 }); m.onBeforeCompile = bodyMat.onBeforeCompile; m.customProgramCacheKey = () => "ppcloth"; return m; };
const FACES = {};
function faceTex(e, done) {
  if (FACES[e]) { done(FACES[e]); return; }
  const im = new Image(), brow = { n: [0, 0], h: [-2, 0], p: [1, -5], c: [2, -7] }[e], s = face({ x: 80, y: 74, g: 15.5, my: 13, ck: 6, nose: [2.2, 1.7, "#d99a78"] }, e);
  const b = [-1, 1].map(d => `<path d="M${80 + d * 22} ${61 + brow[0]} Q${80 + d * 15} ${57 + brow[0]} ${80 + d * 9} ${60 + brow[0] + brow[1]}" fill="none" stroke="#33241b" stroke-width="3.4" stroke-linecap="round"/>`).join("");
  im.onload = () => { const t = tex(paint(256, 256, g => g.drawImage(im, 0, 0, 256, 256))); FACES[e] = t; done(t); };
  im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" preserveAspectRatio="none" viewBox="44 44 72 60">${s}${b}</svg>`);
}
const hexOf = c => "#" + new THREE.Color(c).getHexString(), mixC = (a, b, k) => hexOf(new THREE.Color(a).lerp(new THREE.Color(b), k));
// ユニフォームの絵。u = 0 が胸の真ん中、0.5 が背中の真ん中。背中に、名前のゼッケンを安全ピンでとめる
function drawShirt(g, col, name) {
  const W = 1024, H = 512, dk = mixC(col, 0x0a1020, 0.45), lt = mixC(col, 0xffffff, 0.22);
  g.fillStyle = hexOf(col); g.fillRect(0, 0, W, H);
  for (const x of [256, 768]) { g.fillStyle = dk; g.beginPath(); g.moveTo(x - 46, H); g.quadraticCurveTo(x - 26, 250, x - 70, 60); g.lineTo(x + 70, 60); g.quadraticCurveTo(x + 26, 250, x + 46, H); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 5; for (const q of [-1, 1]) { g.beginPath(); g.moveTo(x + q * 46, H); g.quadraticCurveTo(x + q * 26, 250, x + q * 70, 60); g.stroke(); } }
  g.fillStyle = lt; g.globalAlpha = 0.55; for (const c of [0, W]) for (const i of [0, 1, 2]) { g.beginPath(); g.moveTo(c - 200, 250 + i * 26); g.lineTo(c, 300 + i * 26); g.lineTo(c + 200, 250 + i * 26); g.lineTo(c + 200, 262 + i * 26); g.lineTo(c, 312 + i * 26); g.lineTo(c - 200, 262 + i * 26); g.fill(); } g.globalAlpha = 1;
  g.fillStyle = "#fff"; g.fillRect(0, 0, W, 34); g.fillStyle = dk; g.fillRect(0, 34, W, 12); g.fillStyle = dk; g.fillRect(0, H - 20, W, 20);   // えり・すそ
  const r = seeded(9); for (let i = 0; i < 16; i++) { const x = r() * W, y = 180 + r() * 280, L = 60 + r() * 130; g.strokeStyle = i % 2 ? "rgba(0,0,0,.10)" : "rgba(255,255,255,.10)"; g.lineWidth = 6 + r() * 8; g.lineCap = "round"; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 20 * (r() - 0.5), y + L / 2, x + 60 * (r() - 0.5), y + L); g.stroke(); }
  // ゼッケン
  const bx = 512 - 150, by = 132, bw = 300, bh = 236; g.fillStyle = "rgba(0,0,0,.28)"; g.fillRect(bx + 4, by + 6, bw, bh); g.fillStyle = "#faf8f1"; g.fillRect(bx, by, bw, bh); g.strokeStyle = "rgba(0,0,0,.16)"; g.lineWidth = 2; g.setLineDash([6, 5]); g.strokeRect(bx + 7, by + 7, bw - 14, bh - 14); g.setLineDash([]);
  g.fillStyle = "#15171c"; g.textAlign = "center"; fit(g, name || "ゲスト", 512, by + 100, bw - 34, 112, GOTHIC); g.fillRect(bx + 26, by + 168, bw - 52, 4); fit(g, "ゆび卓球クラブ", 512, by + 202, bw - 40, 36, GOTHIC, 700);
  g.strokeStyle = "#9aa0a8"; g.lineWidth = 5; g.lineCap = "round"; for (const [px, py] of [[bx + 14, by + 14], [bx + bw - 14, by + 14], [bx + 14, by + bh - 14], [bx + bw - 14, by + bh - 14]]) { g.beginPath(); g.moveTo(px - 10, py - 5); g.lineTo(px + 10, py + 5); g.stroke(); }
}
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
// かみ: ひとつづきの面に、うしろへ流れる毛たばの山と谷をつける（前は短く、うしろはえりあしまで）
function hairCap(seed) {
  const NA = 36, NT = 11, pos = [], idx = [], n = 9, ph = seed * 0.7, tri = x => { const u = ((x % 1) + 1) % 1; return u < 0.7 ? u / 0.7 : (1 - u) / 0.3; };
  for (let j = 0; j <= NT; j++) for (let i = 0; i <= NA; i++) {
    const a = i / NA * Math.PI * 2, t = j / NT, b = 0.5 - 0.5 * Math.cos(a), side = Math.sin(a) ** 2, w = tri(a / 6.2832 * n + t * 0.55 * Math.sign(Math.sin(a) || 1) + ph), hem = 1.02 + 0.98 * b + 0.10 * side + 0.13 * w;
    const th = Math.min(1, t * 1.08) * hem, up = smooth(0.05, 0.4, t) * (1 - smooth(0.62, 0.95, t) * 0.55), k = t > 0.95 ? 0.99 : 1.055 + 0.105 * w * up + 0.05 * (1 - t) * (1 - b * 0.4), lift = 0.02 * w * up * (1 - t);
    pos.push(Math.sin(a) * Math.sin(th) * 0.134 * k, Math.cos(th) * 0.146 * k + lift, Math.cos(a) * Math.sin(th) * 0.138 * k - 0.006);
  }
  for (let j = 0; j < NT; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, d = a + NA + 1; idx.push(a, d, a + 1, a + 1, d, d + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// 選手の体は部品が多いので、「骨」つきの 1 つの形にまとめてかく（部品 1 つ = 骨 1 本。描く回数が 60 → 10 くらいになる）
const skinMat = bodyMat.clone(); skinMat.onBeforeCompile = bodyMat.onBeforeCompile; skinMat.customProgramCacheKey = bodyMat.customProgramCacheKey;
const skinDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
function skinned(list, mat, sk) {   // list: [形, 骨の番号]
  const n = list.reduce((a, [g]) => a + g.attributes.position.count, 0), G = new THREE.BufferGeometry(), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), A = { position: new Float32Array(n * 3), normal: new Float32Array(n * 3), color: new Float32Array(n * 3) }; let o = 0;
  for (const [g, b] of list) { const c = g.attributes.position.count; for (const k in A) if (g.attributes[k]) A[k].set(g.attributes[k].array, o * 3); for (let i = o; i < o + c; i++) { si[i * 4] = b; sw[i * 4] = 255; } o += c; }
  for (const k in A) G.setAttribute(k, new THREE.BufferAttribute(A[k], 3)); G.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); G.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4, true));
  const m = new THREE.SkinnedMesh(weld(G), mat); m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; return m;
}
export function makeAthlete({ shirt = 0x2f7fe0, name = "", seed = 0 } = {}) {
  const skin = [0xf1c7a3, 0xe7b48c, 0xf4d3b6, 0xcf9a70][seed % 4], hair = [0x2a1c14, 0x17120f, 0x4a2f1c, 0x201a26][(seed * 3) % 4], navy = 0x1d2436, white = 0xf5f3ec, team = shirt;
  const c = { root: new THREE.Group(), body: new THREE.Group(), parts: {}, fx: {}, move: "run", man: true, top: 1.5, girth: { x: 0.24, z: 0.34 }, expr: "", ready: Promise.resolve() }; c.root.add(c.body);
  const B = c.body, own = [], bones = [], bits = [], cloth = [], bone = g => { let i = bones.indexOf(g); if (i < 0) i = bones.push(g) - 1; return i; };
  const part = (n, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); B.add(g); c.parts[n] = { g, p: [x * 100, y * 100, z * 100] }; return g; };
  const mk = (bag, par) => { bits.push([bag.geometry(), bone(par)]); };
  // 胴: シャツ（絵つき）・ズボン・首
  const torso = part("torso", 0, 0, 0), RG = [[0.652, 0.184, 0.146], [0.72, 0.164, 0.127], [0.80, 0.152, 0.114], [0.89, 0.160, 0.116, 0.004], [0.97, 0.176, 0.118, 0.004], [1.035, 0.186, 0.110], [1.072, 0.162, 0.094, -0.004], [1.092, 0.112, 0.078, -0.006], [1.106, 0.070, 0.066, -0.002]];
  const sg = loft(RG, 22, 0), uv = sg.attributes.uv, sp = sg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setY(i, clamp((sp.getY(i) - 0.652) / (1.106 - 0.652), 0, 1));
  const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 512; const st = tex(cv); drawShirt(cv.getContext("2d"), shirt, name); const sm = new THREE.Mesh(sg, clothMat(st)); sm.castShadow = true; torso.add(sm); cloth.push([sg.toNonIndexed(), bone(torso)]); own.push(sg);
  mk(new Bag().add(loft([[0.585, 0.150, 0.118], [0.64, 0.166, 0.128], [0.72, 0.155, 0.118]], 14, 0), navy).add(new THREE.CylinderGeometry(0.052, 0.058, 0.10, 10), skin, 0, 1.13, 0), torso);
  // 頭: 耳・はちまき・かみ
  const head = part("head", 0, 1.12, 0), hb = new Bag(), el = (col, x, y, z, a, b, d, r, n = 14) => hb.add(new THREE.SphereGeometry(1, n, Math.round(n * 0.7)).scale(a, b, d), col, x, y, z, r);
  el(skin, 0, 0.165, 0.004, 0.134, 0.146, 0.138, null, 20); for (const s of [-1, 1]) el(skin, s * 0.134, 0.15, -0.004, 0.022, 0.034, 0.02, null, 8);
  hb.add(hairCap(seed), hair, 0, 0.165, -0.002);
  hb.add(loft([[0.196, 0.1515, 0.158, -0.004], [0.230, 0.149, 0.156, -0.006]], 24, 0), white); el(white, 0, 0.212, -0.170, 0.026, 0.022, 0.016, null, 8);
  mk(hb, head);
  const tails = [-1, 1].map(s => { const g = new THREE.Group(), b = new Bag(), rib = loft([[-0.19, 0.020, 0.004, -0.022], [-0.12, 0.018, 0.004, -0.004], [-0.05, 0.016, 0.004, -0.012], [0, 0.010, 0.004, 0]], 6, 0); b.add(rib, white).add(new THREE.BoxGeometry(0.036, 0.018, 0.0095), team, 0, -0.165, -0.017); g.position.set(s * 0.012, 0.208, -0.172); mk(b, g); g.remove(g.children[1]); head.add(g); g.userData.s = s; return g; });
  // 顔（前にはる絵）
  { const N = 12, pos = [], u = [], idx = [], k = 0.0029; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = (44 + 72 * i / N - 80) * k, y = (74 - (44 + 60 * j / N)) * k + 0.155, q = Math.max(0, 1 - (x / 0.134) ** 2 - ((y - 0.165) / 0.146) ** 2); pos.push(x, y, 0.004 + 0.138 * Math.sqrt(q) * 1.012 + 0.0008); u.push(i / N, 1 - j / N); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, d = a + N + 1; idx.push(a, d, a + 1, a + 1, d, d + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeVertexNormals(); own.push(g);
    const m = c.faceMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.999, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.visible = false; m.renderOrder = 2; head.add(m); }
  // 手足のつけ根（向きの計算に使うだけの、見えない部品）
  part("armL", -0.186, 1.045, 0); part("armR", 0.186, 1.045, 0); part("legL", -0.088, 0.64, 0); part("legR", 0.088, 0.64, 0);
  const LEN = { ua: 0.225, fa: 0.215, th: 0.295, sh: 0.285 }, seg3 = f => { const b = new Bag(), g = new THREE.Group(); f(b); mk(b, g); c.root.add(g); return g; };
  const cyl = (b, y0, y1, r0, r1, col, n = 12) => b.add(new THREE.CylinderGeometry(r0, r1, y0 - y1, n, 1), col, 0, (y0 + y1) / 2, 0), S = {};
  for (const s of ["L", "R"]) {
    S["ua" + s] = seg3(b => { b.ball(0.0605, team, 0, 0, 0, [1, 1, 1], 14); cyl(b, 0, -0.125, 0.0605, 0.068, team, 14); cyl(b, -0.112, -0.127, 0.0690, 0.0692, white, 14); cyl(b, -0.10, -0.225, 0.044, 0.038, skin); b.ball(0.038, skin, 0, -0.225, 0, [1, 1, 1], 10); });
    S["fa" + s] = seg3(b => { b.add(loft([[-0.205, 0.0255, 0.022], [-0.14, 0.031, 0.029], [-0.06, 0.040, 0.038], [0, 0.0375, 0.037]], 10, 0), skin); if (s === "L") cyl(b, -0.150, -0.192, 0.0335, 0.0315, team);
      if (s === "L") { b.ball(0.036, skin, 0, -0.232, 0.004, [0.95, 1.05, 0.9], 12); for (let i = 0; i < 4; i++) b.add(new THREE.CapsuleGeometry(0.0095, 0.03, 2, 6), skin, 0.004, -0.214 - i * 0.0145, 0.030, [0, 0, Math.PI / 2 + 0.12]); b.add(new THREE.CapsuleGeometry(0.0105, 0.03, 2, 6), skin, -0.022, -0.212, 0.022, [0.9, 0, 0.5]); }   // 柄をにぎる手
      else { b.ball(0.036, skin, 0, -0.234, 0, [0.95, 1.1, 0.48], 12); for (let i = 0; i < 4; i++) b.add(new THREE.CapsuleGeometry(0.0088, 0.032 - Math.abs(i - 1.4) * 0.005, 2, 6), skin, (i - 1.5) * 0.0175, -0.286 + Math.abs(i - 1.4) * 0.004, 0.006, [0.28, 0, (i - 1.5) * 0.06]); b.add(new THREE.CapsuleGeometry(0.0098, 0.028, 2, 6), skin, -0.036, -0.236, 0.008, [0.2, 0, -0.75]); } });
    S["th" + s] = seg3(b => { b.ball(0.088, navy, 0, 0, 0, [1, 1, 1.08], 14); b.add(loft([[-0.205, 0.099, 0.101], [-0.10, 0.092, 0.096], [0, 0.086, 0.092]], 14, 0), navy); cyl(b, -0.196, -0.208, 0.1000, 0.1005, team, 14); b.box(0.004, 0.19, 0.03, white, (s === "L" ? -1 : 1) * 0.095, -0.105, 0, [0, 0, (s === "L" ? -1 : 1) * 0.06]); b.add(loft([[-0.295, 0.050, 0.052], [-0.24, 0.056, 0.058], [-0.12, 0.068, 0.070]], 12, 0), skin); b.ball(0.051, skin, 0, -0.295, 0.003, [1, 1, 1.02], 12); });
    S["sh" + s] = seg3(b => { b.add(loft([[-0.19, 0.036, 0.038, -0.004], [-0.11, 0.049, 0.054, -0.010], [-0.04, 0.048, 0.050, -0.004], [0, 0.047, 0.049]], 12, 0), skin); b.add(loft([[-0.30, 0.036, 0.039], [-0.21, 0.037, 0.040, -0.003], [-0.155, 0.0445, 0.047, -0.007]], 12, 0), white); cyl(b, -0.170, -0.180, 0.0445, 0.0435, team); });
    S["ft" + s] = seg3(b => { const sole = new THREE.CapsuleGeometry(0.047, 0.145, 4, 12).rotateX(Math.PI / 2).scale(1, 0.34, 1); b.add(sole, 0xe9e4d6, 0, -0.051, 0.046); b.add(new THREE.SphereGeometry(1, 14, 8).scale(0.046, 0.046, 0.095), team, 0, -0.026, 0.066); b.add(new THREE.SphereGeometry(1, 12, 8).scale(0.043, 0.052, 0.060), team, 0, -0.018, -0.012); b.add(new THREE.SphereGeometry(1, 10, 6).scale(0.032, 0.026, 0.05), white, 0, 0.006, 0.052, [0.45, 0, 0]); for (const q of [-1, 1]) for (const z of [0.012, 0.034]) b.box(0.006, 0.042, 0.010, white, q * 0.0455, -0.022, z, [0.45, 0, 0]); });
  }
  const sk = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), bm = skinned(bits, skinMat, sk), lm = skinned([...bits, ...cloth], manLine, sk);
  lm.geometry.deleteAttribute("color"); bm.castShadow = true; bm.customDepthMaterial = skinDepth; c.root.add(bm, lm); own.push(bm.geometry, lm.geometry);
  // --- 動き ---
  const A = V(), T = V(), J = V(), D = V(), Hn = V(), X = V(), Y = V(), Z = V(), F = V(), K = V(), M = new THREE.Matrix4(), q0 = new THREE.Quaternion(); let state = { cr: 0, go: 0, fx: 0, fz: 0, w: 0, sw: 0, vz: 0 }, tw = 0;
  const put = (g, a, b, L, fwd) => { D.copy(b).sub(a); const d = D.length() || 1e-4; Y.copy(D).multiplyScalar(-1 / d); X.crossVectors(Y, fwd); if (X.lengthSq() < 1e-6) X.set(1, 0, 0); X.normalize(); Z.crossVectors(X, Y); M.makeBasis(X, Y, Z); g.position.copy(a); g.quaternion.setFromRotationMatrix(M); g.scale.set(1, d / L, 1); };
  // a から t へ、長さ l1・l2 の 2 本の骨。hint = 曲がるほう
  const bend = (g1, g2, a, t, l1, l2, hint, fwd) => { D.copy(t).sub(a); let d = D.length() || 1e-4, k = Math.max(1, d / (l1 + l2 - 0.004)); D.multiplyScalar(1 / d); const p = l1 * k, r = l2 * k, x = clamp((p * p + d * d - r * r) / (2 * d), -p, p), h = Math.sqrt(Math.max(0, p * p - x * x)); Hn.copy(hint).addScaledVector(D, -hint.dot(D)).normalize(); J.copy(a).addScaledVector(D, x).addScaledVector(Hn, h); const j = J.clone(); put(g1, a, j, l1, fwd); put(g2, j, t, l2, fwd); };
  c.pose = mode => { B.position.set(0, 0, 0); B.rotation.set(0, 0, 0); B.scale.set(1, 1, 1); for (const n in c.parts) c.parts[n].g.rotation.set(0, 0, 0); if (mode === "dive") { B.position.set(0, 0.15, -0.6); B.rotation.x = 1.32; c.parts.head.g.rotation.x = -0.85; c.parts.legL.g.rotation.set(0.3, 0, -0.1); c.parts.legR.g.rotation.set(0.1, 0, 0.1); } };
  // 立っている形: 腰を落として少し前かがみ（低い球では深く）
  c.stand = s => { state = s; const lean = 0.20 + 0.42 * s.cr + 0.08 * s.go * Math.max(0, s.fz), hy = 0.66, drop = 0.045 + 0.20 * s.cr + 0.008 * Math.sin(s.t * 5.2) - 0.03 * s.go * Math.abs(Math.sin(s.w)); B.scale.set(1, 1, 1); B.rotation.set(lean, 0, -0.07 * s.go * s.fx); B.position.set(0.05 * s.go * s.fx, hy - drop - hy * Math.cos(lean), -hy * Math.sin(lean) - 0.05 - 0.05 * s.cr); c.parts.head.g.rotation.set(-lean * 0.85, 0, 0); };
  // 足・ラケットを持たない手。fk = 飛びついている割合、hold = 手にのせるボール（root の中の場所）
  // em = エモートの形の割合（0〜1）: 手足を、部品（armL など）の角度の向きへまっすぐ出す
  c.limbs = (fk, hold, hk, tm, sw = 0, em = 0) => {
    state.sw = sw; state.em = em;
    B.updateMatrix(); const dy = c.root.rotation.y - Math.PI, un = -dy * 0.75, cs = Math.cos(un), sn = Math.sin(un);
    [["L", -1], ["R", 1]].forEach(([n, d]) => {
      const P = c.parts["leg" + n].g, ph = state.w + (d < 0 ? 0 : Math.PI), go = state.go, sd = Math.sin(ph) * 0.17 * go, up = Math.max(0, Math.cos(ph)) * 0.085 * go;
      A.copy(P.position).applyMatrix4(B.matrix); const sx = d * (0.165 + 0.045 * state.cr) + state.fx * sd, sz = -d * -0.055 + state.fz * sd; T.set(sx * cs + sz * sn, 0.068 + up, -sx * sn + sz * cs);
      if (fk > 0) { q0.copy(B.quaternion).multiply(P.quaternion); X.set(0, -(LEN.th + LEN.sh) * 0.96, 0).applyQuaternion(q0).add(A); T.lerp(X, fk); if (T.y < 0.07) T.y = 0.07; }
      K.set(d * 0.32, 0.1, 1); F.set(d * 0.2, 0, 1); if (fk > 0) { X.set(0, 0, 1).applyQuaternion(B.quaternion); K.lerp(X, fk); }
      if (em > 0) { q0.copy(B.quaternion).multiply(P.quaternion); X.set(0, -0.572, 0).applyQuaternion(q0).add(A); T.lerp(X, em); if (T.y < 0.068) T.y = 0.068; X.set(0, 0, 1).applyQuaternion(q0); K.lerp(X, em); F.lerp(X, em); }
      bend(S["th" + n], S["sh" + n], A, T, LEN.th, LEN.sh, K, F);
      const f = S["ft" + n]; f.position.copy(T); q0.setFromAxisAngle(X.set(0, 1, 0), un + d * 0.22); f.quaternion.copy(q0); f.quaternion.multiply(q0.setFromAxisAngle(X.set(1, 0, 0), up * 3.2)); if (fk > 0) { q0.copy(B.quaternion).multiply(P.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(X.set(1, 0, 0), 1.1)); f.quaternion.slerp(q0, fk); } if (em > 0) { q0.copy(B.quaternion).multiply(P.quaternion); f.quaternion.slerp(q0, em); }
    });
    // ラケットを持たない手: 前でかるく曲げてつり合いをとる。打つときは後ろへ引く。サーブの前は、手のひらにボールをのせる
    A.copy(c.parts.armR.g.position).applyMatrix4(B.matrix); T.set(0.235, 0.80 - 0.02 * state.sw, 0.27 - 0.20 * Math.max(0, state.sw)); T.x += 0.02 * Math.sin(state.w) * state.go; T.applyMatrix4(B.matrix);
    if (fk > 0) { X.set(0.52, 1.02, 0.10).applyMatrix4(B.matrix); T.lerp(X, fk); if (T.y < 0.05) T.y = 0.05; }
    if (hold && hk > 0.01) T.lerp(X.copy(hold).add(Y.set(0, -0.045, -0.02)), hk);
    K.set(0.55, -0.75, -0.5); F.set(0, 0.2, 1); if (em > 0) { q0.copy(B.quaternion).multiply(c.parts.armR.g.quaternion); X.set(0, -0.43, 0).applyQuaternion(q0).add(A); T.lerp(X, em); if (T.y < 0.05) T.y = 0.05; K.lerp(X.set(0.4, 0, -0.9).applyQuaternion(q0), em); F.lerp(X.set(0, 0, 1).applyQuaternion(q0), em); }
    D.copy(T).sub(A).normalize(); bend(S.uaR, S.faR, A, T.addScaledVector(D, -0.035), LEN.ua, LEN.fa, K, F);
    tw += (clamp(state.vz * 0.5 + 0.12, -0.2, 1.1) - tw) * 0.15; tails.forEach(g => { const s = g.userData.s; g.rotation.set(tw + 0.10 * Math.sin(tm * 6 + s), 0, s * 0.22 + 0.10 * Math.sin(tm * 4.3 + s * 2)); });
  };
  c.reach = (n, w) => { c.root.updateWorldMatrix(true, false); T.copy(w); c.root.worldToLocal(T); B.updateMatrix(); A.copy(c.parts.armL.g.position).applyMatrix4(B.matrix); D.copy(T).sub(A).normalize(); K.set(-0.75, -0.75, -0.35); F.set(0, 0.2, 1); if (state.em > 0) { q0.copy(B.quaternion).multiply(c.parts.armL.g.quaternion); K.lerp(X.set(-0.4, 0, -0.9).applyQuaternion(q0), state.em); F.lerp(X.set(0, 0, 1).applyQuaternion(q0), state.em); }
    bend(S.uaL, S.faL, A, T.addScaledVector(D, -0.02), LEN.ua, LEN.fa, K, F); };
  // エモートで、体のいちばん低い所を調べるための点（部品ごと。骨で動く形なので、形からは集められない）
  { const ring = (y, x, z) => [x, y, 0, -x, y, 0, 0, y, z, 0, y, -z], ln = (n, r) => [0.1, 0.25, n].flatMap(y => ring(-y, r, r)); c.touch = { torso: [...ring(0.60, 0.17, 0.13), ...ring(0.80, 0.16, 0.12), ...ring(1.04, 0.19, 0.12)], head: [0, 0.32, 0, 0, 0.29, 0.09, 0, 0.29, -0.09, 0.1, 0.28, 0, -0.1, 0.28, 0, ...ring(0.165, 0.155, 0.15), ...ring(0.06, 0.09, 0.1)], armL: ln(0.47, 0.035), armR: ln(0.47, 0.035), legL: [...ln(0.45, 0.06), ...ring(-0.639, 0.045, 0.1), 0, -0.639, 0.13], legR: [...ln(0.45, 0.06), ...ring(-0.639, 0.045, 0.1), 0, -0.639, 0.13] }; }
  c.setExpr = e => { if (e === c.expr) return; c.expr = e; faceTex(e, t => { if (c.expr !== e || c.gone) return; const m = c.faceMesh.material; m.map = t; m.needsUpdate = true; c.faceMesh.visible = true; }); };
  c.setName = n => { if (n === name) return; name = n; drawShirt(cv.getContext("2d"), shirt, name); st.needsUpdate = true; };
  c.dispose = () => { c.gone = true; if (c.root.parent) c.root.parent.remove(c.root); own.forEach(g => g.dispose()); sk.dispose(); st.dispose(); sm.material.dispose(); c.faceMesh.material.dispose(); };
  c.stand({ cr: 0, go: 0, fx: 0, fz: 0, w: 0, sw: 0, vz: 0, t: 0 }); c.limbs(0, null, 0, 0); return c;
}

// ===== 球の軌跡: カメラのほうを向いた、先の細い帯（前は 1px の線だった） =====
export function makeTrail(n) {
  const pos = new Float32Array(n * 6), col = new Float32Array(n * 8), idx = [], g = new THREE.BufferGeometry(), t = V(), s = V(), a = V();
  for (let i = 0; i < n; i++) { const k = 0.62 * Math.pow(1 - i / (n - 1), 1.5); for (let j = 0; j < 2; j++) col.set([1, 1, 1, k], (i * 2 + j) * 4); if (i) { const q = i * 2; idx.push(q - 2, q - 1, q, q, q - 1, q + 1); } }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 4)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.frustumCulled = false; m.renderOrder = 3;
  // pts: 古い順の場所。w: 球のところの幅。wob: ひょろひょろ球のゆれ
  m.set = (pts, now, cam, w, wob, tm) => {
    const at = i => pts[Math.max(0, pts.length - 1 - i)] || now;
    for (let i = 0; i < n; i++) {
      const p = at(i); t.copy(at(Math.max(0, i - 1))).sub(at(i + 1)); s.crossVectors(t, a.copy(cam).sub(p)); const L = s.length(), k = L > 1e-9 ? w * (1 - i / n) / L : 0; const x = wob ? Math.sin(i * 0.9 + tm * 20) * 0.04 : 0;
      pos.set([p.x + x + s.x * k, p.y + s.y * k, p.z + s.z * k, p.x + x - s.x * k, p.y - s.y * k, p.z - s.z * k], i * 6);
    }
    g.attributes.position.needsUpdate = true;
  };
  return m;
}
// ===== 打ったときの火花・輪、床の土けむり、勝ったときの紙ふぶき。形は使い回す（ふえない） =====
const impactTex = () => tex(paint(256, 256, g => {
  const r = seeded(5); g.translate(128, 128); g.lineCap = "round"; g.strokeStyle = "#fff";
  for (let i = 0; i < 60; i++) { const a = i / 60 * 6.283, w = 5 + 5 * Math.sin(a * 3 + 1) + r() * 2; g.lineWidth = w; g.globalAlpha = 0.9; g.beginPath(); g.arc(0, 0, 84 + r() * 2, a, a + 0.115); g.stroke(); }
  for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283 + r() * 0.2, l = 10 + r() * 22; g.globalAlpha = 0.75; g.lineWidth = 2 + r() * 3; g.beginPath(); g.moveTo(Math.cos(a) * 98, Math.sin(a) * 98); g.lineTo(Math.cos(a) * (98 + l), Math.sin(a) * (98 + l)); g.stroke(); }
  const q = g.createRadialGradient(0, 0, 20, 0, 0, 84); q.addColorStop(0, "rgba(255,255,255,0)"); q.addColorStop(1, "rgba(255,255,255,.28)"); g.globalAlpha = 1; g.fillStyle = q; g.beginPath(); g.arc(0, 0, 84, 0, 7); g.fill();
}));
const puffTex = () => tex(paint(128, 128, g => { const r = seeded(3); for (let i = 0; i < 16; i++) { const a = r() * 6.283, d = r() * 30, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, R = 16 + r() * 16, q = g.createRadialGradient(x, y - R * 0.3, 1, x, y, R); q.addColorStop(0, "rgba(255,255,255,.5)"); q.addColorStop(1, "rgba(235,230,222,0)"); g.fillStyle = q; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); } }));
export function makeFx(scene) {
  const NS = 72, NC = 150, D = new THREE.Object3D(), zero = new THREE.Matrix4().makeScale(0, 0, 0), C = new THREE.Color(), up = V(0, 0, 1), d = V();
  const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; for (let i = 0; i < n; i++) { m.setMatrixAt(i, zero); m.setColorAt(i, C.set(0xffffff)); } m.visible = false; scene.add(m); return m; };
  const sm = inst(new THREE.OctahedronGeometry(1).scale(0.0075, 0.0075, 0.045), new THREE.MeshBasicMaterial({ fog: false }), NS), S = Array.from({ length: NS }, () => ({ t: 9, L: 1, p: V(), v: V() }));
  const cm = inst(new THREE.PlaneGeometry(0.05, 0.034), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: 0x333333 }), NC), F = Array.from({ length: NC }, () => ({ on: false, p: V(), v: V(), r: V(), w: V() }));
  const rt = impactTex(), rg = new THREE.PlaneGeometry(0.34, 0.34), RI = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ map: rt, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false })); m.visible = false; m.renderOrder = 4; scene.add(m); return { m, t: 9, size: 1 }; });
  const pt = puffTex(), PU = []; let si = 0, ri = 0, live = 0, fall = 0, warm = 3;
  return {
    mats: [...RI.map(q => q.m.material), sm.material],   // 球のまわりに描かないようにする材質（index.html で boom.js の clearBall を付ける）
    ring(p, v, col, size, a = 1) { const q = RI[ri++ % RI.length]; q.t = 0; q.size = size; q.a = a; q.m.position.copy(p); q.m.lookAt(d.copy(p).add(v)); q.m.rotateZ(Math.random() * 6); q.m.material.color.setHex(col); q.m.visible = true; },
    spark(p, v, col, life = 0.45) { const i = si++ % NS, q = S[i]; q.t = 0; q.L = life; q.p.copy(p); q.v.copy(v); sm.setColorAt(i, C.setHex(col)); sm.instanceColor.needsUpdate = true; live = 1; },
    puff(x, y, z, v, life, k) { let q = PU.find(a => !a.m.visible); if (!q) { if (PU.length >= 20) return; q = { m: new THREE.Sprite(new THREE.SpriteMaterial({ map: pt, transparent: true, depthWrite: false })) }; scene.add(q.m); PU.push(q); } q.t = 0; q.L = life; q.k = k; q.v = v; q.m.position.set(x, y, z); q.m.material.rotation = Math.random() * 6; q.m.visible = true; },
    // 紙ふぶき: 場所のまわりの上から、ひらひら落ちる
    confetti(x, z, cols, n = NC) { for (let i = 0; i < n; i++) { const q = F[i]; q.on = true; q.p.set(x + (Math.random() - 0.5) * 3.6, 2.6 + Math.random() * 2.4, z + (Math.random() - 0.5) * 2.6); q.v.set((Math.random() - 0.5) * 0.3, -0.55 - Math.random() * 0.5, (Math.random() - 0.5) * 0.3); q.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); q.w.set(2 + Math.random() * 5, Math.random() * 3, Math.random() * 4); cm.setColorAt(i, C.setHex(cols[i % cols.length])); } cm.instanceColor.needsUpdate = true; cm.visible = true; fall = 1; },
    clear() { cm.visible = false; fall = 0; },
    tick(dt) {
      if (warm) { warm--; for (const m of [sm, cm, RI[0].m]) m.visible = warm > 0; RI[0].m.material.opacity = 0; return; }   // はじめの数コマで、絵の準備をすませておく（初めて打った瞬間にひっかからないように）
      for (const q of RI) { if (q.t >= 0.32) { q.m.visible = false; continue; } q.t += dt; const k = Math.min(1, q.t / 0.32); q.m.scale.setScalar((0.45 + 1.7 * (1 - (1 - k) ** 2)) * q.size); q.m.material.opacity = 0.95 * (q.a || 1) * (1 - k * k); }
      for (const q of PU) if (q.m.visible) { q.t += dt; const k = q.t / q.L; if (k >= 1) { q.m.visible = false; continue; } q.m.position.addScaledVector(q.v, dt); q.m.scale.setScalar(q.k * 0.34 * (0.5 + 1.3 * Math.sqrt(k))); q.m.material.opacity = 0.9 * (1 - k); }
      if (live) { live = 0; S.forEach((q, i) => { if (q.t > q.L) { sm.setMatrixAt(i, zero); return; } live = 1; q.t += dt; q.v.y -= 3.2 * dt; q.p.addScaledVector(q.v, dt); const k = Math.max(0, 1 - q.t / q.L), L = q.v.length(); D.position.copy(q.p); D.quaternion.setFromUnitVectors(up, d.copy(q.v).multiplyScalar(1 / (L || 1))); D.scale.set(k, k, k * (0.5 + L * 0.45)); D.updateMatrix(); sm.setMatrixAt(i, D.matrix); }); sm.instanceMatrix.needsUpdate = true; sm.visible = !!live; }
      if (fall) { let any = 0; F.forEach((q, i) => { if (!q.on) { cm.setMatrixAt(i, zero); return; } any = 1; if (q.p.y > 0.012) { q.p.addScaledVector(q.v, dt); q.p.x += Math.sin(q.r.x * 0.7 + i) * dt * 0.35; q.r.addScaledVector(q.w, dt); } else { q.p.y = 0.012; q.r.set(-Math.PI / 2, 0, q.r.z); } D.position.copy(q.p); D.rotation.set(q.r.x, q.r.y, q.r.z); D.scale.setScalar(1); D.updateMatrix(); cm.setMatrixAt(i, D.matrix); }); cm.instanceMatrix.needsUpdate = true; if (!any) this.clear(); }
    },
  };
}

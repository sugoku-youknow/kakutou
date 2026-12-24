// school3d.js（2026-12-24 作成）: 素因数バトルのステージの見た目。世界は「放課後の学校」。
//   ランダム = 校庭 / ビル = 校舎 / 縦長 = 体育館 / 市街地 = 通学路の町
// 形（当たり判定の箱）は index.html の STAGE.S のまま。ここでは、その箱の面に絵を貼り、当たりに関係しない薄い飾りと、外の景色・空・光を足すだけ。
// 軽くするため:
//   ・同じ絵の面は、ステージごとに 1 つの形にまとめる（箱の数だけ描かない）
//   ・日の影は、ステージを作ったときに 1 回だけ影の地図に描く。あとは見るだけ
//   ・まわりの明るさ（すみの暗さ・室内の暗さ）は、作るときに頂点へ計算しておく
import * as THREE from "three";
import { initTex, tile, atlas, AT, skyTex, treeTex, redrawText, rng } from "./tex3d.js?v=1";

const SHADOW = 2048;
// ================= 光と面のシェーダー =================
export const U = {
  uSun: { value: new THREE.Color() }, uDir: { value: new THREE.Vector3(0, 1, 0) }, uSh: { value: null }, uShM: { value: new THREE.Matrix4() }, uTx: { value: 1 / SHADOW }, uShN: { value: .05 },
  uFog: { value: new THREE.Color() }, uFogN: { value: 30 }, uFogF: { value: 110 }, uShOn: { value: 0 },
};
let GL2 = true;
const VCOM = `uniform mat4 uShM; uniform vec3 uDir; uniform float uShN; varying vec3 vSh; varying float vD; varying float vN;`;
export const FCOM = `
#ifdef SH
precision highp sampler2DShadow; uniform sampler2DShadow uSh;
#endif
uniform float uTx, uShOn; uniform vec3 uSun, uFog; uniform float uFogN, uFogF; varying vec3 vSh; varying float vD; varying float vN;
float sunAt(){
  if (vN <= 0.) return 0.;
  #ifdef SH
  if (uShOn < .5 || vSh.x < 0. || vSh.x > 1. || vSh.y < 0. || vSh.y > 1. || vSh.z > 1.) return vN;
  if (vD > 17.) return vN * textureLod(uSh, vSh, 0.);   // 遠くは 1 回、近くは 2 回だけ影の地図を見る（スマホの GPU のため）
  vec3 d = vec3(uTx * .7, uTx * .35, 0.);
  return vN * .5 * (textureLod(uSh, vSh - d, 0.) + textureLod(uSh, vSh + d, 0.));
  #else
  return vN;
  #endif
}
vec3 soft(vec3 c){ return c * (1. + c * .12) / (1. + c * .42); }   // 明るすぎるところをなだらかに
vec3 fogged(vec3 c){ return mix(c, uFog, smoothstep(uFogN, uFogF, vD) * .82); }`;
const VS = `attribute vec4 aTint; attribute vec4 aAmb; varying vec2 vUv; varying vec3 vT; varying vec3 vA; ${VCOM}
#ifdef SHEEN
varying vec3 vW;
#endif
void main(){
  vec4 w = modelMatrix * vec4(position, 1.); vUv = uv; vT = aTint.rgb * aTint.rgb; vA = aAmb.rgb * aAmb.rgb * 1.7;
  vN = dot(normal, uDir); vec4 s = uShM * vec4(w.xyz + normal * uShN, 1.); vSh = s.xyz;
  #ifdef SHEEN
  vW = w.xyz;
  #endif
  vec4 mv = viewMatrix * w; vD = length(mv.xyz); gl_Position = projectionMatrix * mv;
}`;
const FS = `uniform sampler2D map; varying vec2 vUv; varying vec3 vT; varying vec3 vA; ${FCOM}
#ifdef SHEEN
varying vec3 vW;
#endif
void main(){
  vec4 t = texture2D(map, vUv);
  #ifdef CUT
  if (t.a < .5) discard;
  #endif
  vec3 c = t.rgb * vT * (vA + uSun * sunAt());
  #ifdef SHEEN
  vec3 v = normalize(cameraPosition - vW); float f = pow(1. - max(v.y, 0.), 4.);
  c += uSun * f * SHEEN * (.35 + .65 * t.g);
  #endif
  gl_FragColor = vec4(soft(fogged(c)), t.a);
  #include <colorspace_fragment>
}`;
function mat(map, o = {}) {
  const d = {}; if (GL2) d.SH = 1; if (o.cut) d.CUT = 1; if (o.sheen) d.SHEEN = o.sheen.toFixed(2);
  const m = new THREE.ShaderMaterial({ uniforms: { ...U, map: { value: map } }, defines: d, vertexShader: VS, fragmentShader: FS, transparent: !!o.blend, depthWrite: !o.blend, side: o.two ? THREE.DoubleSide : THREE.FrontSide });
  if (o.blend) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
  return m;
}

// ================= 面を集める入れもの =================
class Batch {
  constructor() { this.p = []; this.n = []; this.u = []; this.t = []; this.a = []; this.i = []; this.c = 0; }
  v(x, y, z, n, u, v, t, a) { this.p.push(x, y, z); this.n.push(n[0], n[1], n[2]); this.u.push(u, v); this.t.push(t[0], t[1], t[2], 1); this.a.push(a[0], a[1], a[2], 1); return this.c++; }
  geo() {
    const g = new THREE.BufferGeometry(), b = (arr, k) => { const o = new Uint8Array(arr.length); for (let i = 0; i < arr.length; i++) o[i] = Math.max(0, Math.min(255, Math.round(arr[i] * 255))); return new THREE.BufferAttribute(o, k, true); };
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute("aTint", b(this.t, 4)); g.setAttribute("aAmb", b(this.a, 4)); g.setIndex(this.c > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 400);
    return g;
  }
}
const N6 = { px: [1, 0, 0], nx: [-1, 0, 0], py: [0, 1, 0], ny: [0, -1, 0], pz: [0, 0, 1], nz: [0, 0, -1] };
// 面の右の向き（外から見て右）
const RT = { px: [0, 0, -1], nx: [0, 0, 1], pz: [1, 0, 0], nz: [-1, 0, 0] };
const hex3 = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
const WHITE = [1, 1, 1];
const span = (a, b, m, e = 0) => {   // a〜b を m 以下に区切る。e > 0 なら、はしに細い段を足す（すみの暗さのため）
  const L = b - a, o = [a]; if (e && L > e * 3) o.push(a + e); const s = o[o.length - 1], end = e && L > e * 3 ? b - e : b, k = Math.max(1, Math.ceil((end - s) / m)); for (let i = 1; i <= k; i++) o.push(s + (end - s) * i / k); if (end !== b) o.push(b); return o;
};

// ================= まわりの明るさ（作るときに 1 回） =================
const RAY = 5, CELL = 4;
const DIRS = {}; {
  const add = (k, n, a, b) => { const L = [[...n, 1.5]]; for (let i = 0; i < 6; i++) { const t = i / 6 * Math.PI * 2 + .3, s = Math.sin(.95), c = Math.cos(.95); L.push([n[0] * c + (a[0] * Math.cos(t) + b[0] * Math.sin(t)) * s, n[1] * c + (a[1] * Math.cos(t) + b[1] * Math.sin(t)) * s, n[2] * c + (a[2] * Math.cos(t) + b[2] * Math.sin(t)) * s, 1]); } DIRS[k] = L; };
  add("px", N6.px, [0, 1, 0], [0, 0, 1]); add("nx", N6.nx, [0, 1, 0], [0, 0, 1]); add("pz", N6.pz, [0, 1, 0], [1, 0, 0]); add("nz", N6.nz, [0, 1, 0], [1, 0, 0]); add("py", N6.py, [1, 0, 0], [0, 0, 1]); add("ny", N6.ny, [1, 0, 0], [0, 0, 1]);
}
class Ambient {
  constructor(boxes, env, AX, AZ) {
    this.b = boxes; this.e = env; this.ox = -AX - RAY - 2; this.oz = -AZ - RAY - 2; this.nx = Math.ceil((AX + RAY + 2) * 2 / CELL); this.nz = Math.ceil((AZ + RAY + 2) * 2 / CELL); this.k = Array.from({ length: this.nx * this.nz }, () => []);
    boxes.forEach((q, i) => { const c = (v, o, n) => Math.max(0, Math.min(n - 1, Math.floor((v - o) / CELL))); for (let x = c(q[0] - RAY, this.ox, this.nx); x <= c(q[1] + RAY, this.ox, this.nx); x++) for (let z = c(q[4] - RAY, this.oz, this.nz); z <= c(q[5] + RAY, this.oz, this.nz); z++) this.k[x * this.nz + z].push(q); });
  }
  at(x, y, z, face, out = [0, 0, 0]) {
    const e = this.e, i = Math.floor((x - this.ox) / CELL), j = Math.floor((z - this.oz) / CELL), L = i >= 0 && j >= 0 && i < this.nx && j < this.nz ? this.k[i * this.nz + j] : [];
    let r = 0, g = 0, b = 0, w = 0;
    for (const q of L) if (x > q[0] && x < q[1] && y > q[2] && y < q[3] && z > q[4] && z < q[5]) { const m = e.inside; out[0] = Math.sqrt(m[0] / 1.7); out[1] = Math.sqrt(m[1] / 1.7); out[2] = Math.sqrt(m[2] / 1.7); return out; }
    for (const d of DIRS[face]) {
      let t = RAY; const dx = d[0], dy = d[1], dz = d[2];
      for (const q of L) {
        let a = 0, c = t;
        if (dx > 1e-5 || dx < -1e-5) { const t1 = (q[0] - x) / dx, t2 = (q[1] - x) / dx; const lo = t1 < t2 ? t1 : t2, hi = t1 < t2 ? t2 : t1; if (lo > a) a = lo; if (hi < c) c = hi; if (a > c) continue; } else if (x < q[0] || x > q[1]) continue;
        if (dy > 1e-5 || dy < -1e-5) { const t1 = (q[2] - y) / dy, t2 = (q[3] - y) / dy; const lo = t1 < t2 ? t1 : t2, hi = t1 < t2 ? t2 : t1; if (lo > a) a = lo; if (hi < c) c = hi; if (a > c) continue; } else if (y < q[2] || y > q[3]) continue;
        if (dz > 1e-5 || dz < -1e-5) { const t1 = (q[4] - z) / dz, t2 = (q[5] - z) / dz; const lo = t1 < t2 ? t1 : t2, hi = t1 < t2 ? t2 : t1; if (lo > a) a = lo; if (hi < c) c = hi; if (a > c) continue; } else if (z < q[4] || z > q[5]) continue;
        if (a < t) t = a;
      }
      let hitGround = false; if (dy < -1e-5) { const tg = -y / dy; if (tg < t) { t = tg; hitGround = true; } }
      const ww = d[3]; w += ww; let c;
      if (t < RAY) { const k = Math.min(1, t / 3.2), s = (hitGround ? .45 + .55 * k : .22 + .78 * k) * ww; c = e.bounce; r += c[0] * s; g += c[1] * s; b += c[2] * s; }
      else if (dy > .02) { const u = Math.min(1, dy * 1.2), h = e.hor, zc = e.zen; r += (h[0] + (zc[0] - h[0]) * u) * ww; g += (h[1] + (zc[1] - h[1]) * u) * ww; b += (h[2] + (zc[2] - h[2]) * u) * ww; }
      else { const h = e.hor; r += h[0] * .7 * ww; g += h[1] * .7 * ww; b += h[2] * .7 * ww; }
    }
    out[0] = Math.sqrt(r / w / 1.7); out[1] = Math.sqrt(g / w / 1.7); out[2] = Math.sqrt(b / w / 1.7); return out;
  }
}

// ================= ステージごとの光 =================
const ENV = {
  yard: { sun: [-.62, .66, .42], sc: [2.35, 1.62, .92], zen: [.36, .5, .74], hor: [.72, .66, .62], bounce: [.42, .33, .24], inside: [.4, .36, .32], fog: 0xe9cfa4, fn: 26, ff: 130 },
  bldg: { sun: [.74, .55, .4], sc: [2.5, 1.7, .95], zen: [.44, .54, .7], hor: [.84, .75, .64], bounce: [.72, .6, .45], inside: [.6, .53, .43], fog: 0xe9cfa4, fn: 34, ff: 140 },
  gym: { sun: [.8, .72, .24], sc: [2.7, 1.9, 1.05], zen: [.52, .47, .4], hor: [.6, .52, .42], bounce: [.52, .42, .3], inside: [.46, .39, .3], fog: 0xe2bd86, fn: 26, ff: 120 },
  town: { sun: [-.52, .6, .6], sc: [2.4, 1.6, .88], zen: [.38, .5, .72], hor: [.76, .68, .62], bounce: [.42, .36, .3], inside: [.42, .38, .34], fog: 0xecc99a, fn: 30, ff: 130 },
};
const STAGE_ENV = { random: "yard", bldg: "bldg", long: "gym", city: "town" };

export class School {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; GL2 = renderer.capabilities.isWebGL2; initTex(THREE, renderer);
    this.g = new THREE.Group(); scene.add(this.g); this.mats = {};
    // 空
    const sg = new THREE.SphereGeometry(170, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2 + .04), p = sg.attributes.position, uv = sg.attributes.uv;
    this.sky = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: skyTex(), side: THREE.BackSide, fog: false, depthWrite: false })); this.sky.renderOrder = 2; this.sky.frustumCulled = false; scene.add(this.sky); this.skyP = p; this.skyUv = uv;
    if (GL2) {
      const dt = new THREE.DepthTexture(SHADOW, SHADOW, THREE.UnsignedIntType); dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = THREE.LinearFilter;
      this.rt = new THREE.WebGLRenderTarget(SHADOW, SHADOW, { format: THREE.RedFormat, depthTexture: dt, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); U.uSh.value = dt;
      this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200); this.dm = new THREE.MeshBasicMaterial({ color: 0, side: THREE.DoubleSide, colorWrite: false });
    }
    // 接しているところの暗がり
    this.cm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, uniforms: {}, vertexShader: "attribute float a; varying float v; void main(){ v = a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying float v; void main(){ gl_FragColor = vec4(.09, .05, .04, v * v * .62); }" });
    try { document.fonts && Promise.all([document.fonts.load('40px "Yusei Magic"', "素数文房具"), document.fonts.load('900 40px "M PLUS Rounded 1c"', "0123456789理")]).then(L => { if (L.some(a => a.length)) redrawText(); }).catch(() => {}); } catch (e) {}
  }
  mat(key) {
    if (this.mats[key]) return this.mats[key];
    const A = key[0] === "@", nm = key.replace(/^@/, "");
    return this.mats[key] = A ? mat(atlas(nm).t, { blend: true }) : nm === "chalk" ? mat(tile(nm).t, { blend: true }) : nm === "$tree" ? mat(treeTex(), { cut: true, two: true }) : mat(tile(nm).t, { sheen: { gym: .3, parq: .1, ptile: .1 }[nm] });
  }
  // STAGE（箱のならび）から見た目を作る
  build(STAGE, AX, AZ, topAt) {
    for (const m of [...this.g.children]) { this.g.remove(m); m.geometry.dispose(); }
    this.S = STAGE.S; this.AX = AX; this.AZ = AZ; this.topAt = topAt; this.B = {}; this.ct = { p: [], a: [], i: [] }; this.out = {};
    this.kind = STAGE_ENV[STAGE.kind] || "yard"; const E = this.E = ENV[this.kind];
    const boxes = STAGE.S.filter(o => !o.ramp).map(o => [o.x - o.w / 2, o.x + o.w / 2, o.y0 || 0, o.h, o.z - o.d / 2, o.z + o.d / 2]);
    this.border = [[0, -AZ, AX * 2, .6], [0, AZ, AX * 2, .6], [-AX, 0, .6, AZ * 2], [AX, 0, .6, AZ * 2]].map(([x, z, w, d]) => ({ x, z, w, d, h: 2.4, y0: 0, kind: "border" }));
    for (const o of this.border) boxes.push([o.x - o.w / 2, o.x + o.w / 2, 0, 2.4, o.z - o.d / 2, o.z + o.d / 2]);
    this.amb = new Ambient(boxes, E, AX, AZ); this.R = rng(Math.round(AZ * 100 + STAGE.S.length * 7 + (STAGE.S[0] ? STAGE.S[0].x * 31 + STAGE.S[0].h * 17 : 0)));
    this[this.kind]();
    this.sg = { AX, AZ };
    for (const o of [...STAGE.S]) this.contact(o);
    for (const o of this.border) this.contact(o);
    // まとめて 1 つずつの形に
    const casters = [];
    for (const [key, b] of Object.entries(this.B)) {
      const nm = key.replace(/^[~^]/, ""), m = new THREE.Mesh(b.geo(), this.mat(nm)); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = nm === "chalk" ? 3 : nm[0] === "@" ? 5 : nm === "$tree" ? 1 : 0; this.g.add(m); if (key[0] !== "^" && nm[0] !== "@" && nm !== "chalk" && nm !== "$tree") casters.push(m);
    }
    if (this.ct.i.length) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.ct.p, 3)); g.setAttribute("a", new THREE.Float32BufferAttribute(this.ct.a, 1)); g.setIndex(this.ct.i); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 400); const m = new THREE.Mesh(g, this.cm); m.frustumCulled = false; m.renderOrder = 4; this.g.add(m); }
    // 光・もや・空の向き
    const d = new THREE.Vector3(...E.sun).normalize(); U.uDir.value.copy(d); U.uSun.value.setRGB(...E.sc); U.uFog.value.setHex(E.fog); U.uFogN.value = E.fn; U.uFogF.value = E.ff;
    const az = Math.atan2(d.z, d.x); for (let i = 0; i < this.skyP.count; i++) { const x = this.skyP.getX(i), y = this.skyP.getY(i), z = this.skyP.getZ(i); let a = Math.atan2(z, x) - az; const seam = i % 41 === 40 ? 1 : 0; a = (a + Math.PI * 4) % (Math.PI * 2); this.skyUv.setXY(i, a / Math.PI, Math.max(0, Math.asin(Math.min(1, y / 170)) / (Math.PI / 2))); }
    { // 0〜2 をまたぐ三角形をつなぐ
      const n = 41, u = this.skyUv; for (let i = 0; i < u.count; i++) { const c = i % n; if (c > 0) { let q = u.getX(i), pr = u.getX(i - 1); while (q - pr > 1) q -= 2; while (pr - q > 1) q += 2; u.setX(i, q); } } u.needsUpdate = true;
    }
    this.shadow(casters, d);
    this.B = null; this.amb.k.forEach(() => {});
    if (typeof window !== "undefined" && window.__schoolInfo) window.__schoolInfo = { meshes: this.g.children.length };
  }
  shadow(casters, d) {
    U.uShOn.value = 0; if (!GL2) return;
    const { AX, AZ } = this, c = this.cam, H = this.kind === "bldg" ? 14 : this.kind === "gym" ? 11 : 12, v = new THREE.Vector3();
    c.position.copy(d).multiplyScalar(90); c.up.set(0, 1, 0); c.lookAt(0, 0, 0); c.updateMatrixWorld(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const x of [-AX - 1, AX + 1]) for (const y of [0, H]) for (const z of [-AZ - 1, AZ + 1]) { v.set(x, y, z).applyMatrix4(c.matrixWorldInverse); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); z0 = Math.min(z0, -v.z); z1 = Math.max(z1, -v.z); }
    c.left = x0; c.right = x1; c.bottom = y0; c.top = y1; c.near = z0 - 30; c.far = z1 + 1; c.updateProjectionMatrix();
    U.uShN.value = Math.max(x1 - x0, y1 - y0) / SHADOW * 2.2;
    U.uShM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5 - .0007, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const s = new THREE.Scene(); s.overrideMaterial = this.dm; const par = casters.map(m => { s.add(m); return m; });
    const r = this.r, o = r.getRenderTarget(), vp = r.autoClear; r.setRenderTarget(this.rt); r.autoClear = true; r.clear(); r.render(s, c); r.setRenderTarget(o); r.autoClear = vp;
    for (const m of par) this.g.add(m);
    U.uShOn.value = 1;
  }
  bat(k) { return this.B[k] || (this.B[k] = new Batch()); }
  // 面を 1 枚（us × vs の格子）。O = 左下、右 R・上 T の向き。top(u) があれば上の高さが変わる（坂の横）
  grid(key, face, O, R, T, us, vs, uv, tint = WHITE, o = {}) {
    const b = this.bat(key), n = o.n || N6[face], base = b.c, a = [0, 0, 0], m = o.amb || 1, uE = us[us.length - 1], vE = vs[vs.length - 1];
    for (const v of vs) for (const u of us) {
      const vv = o.top ? v * o.top(u) : v, x = O[0] + R[0] * u + T[0] * vv, y = O[1] + R[1] * u + T[1] * vv, z = O[2] + R[2] * u + T[2] * vv;
      if (o.flat) { a[0] = a[1] = a[2] = o.flat; } else { const iu = u <= .04 ? .05 : u >= uE - .04 ? uE - .05 : u, H = o.top ? o.top(u) : 1, iv = o.top ? Math.min(H - .02, Math.max(.05, vv)) : v <= .04 ? .05 : v >= vE - .04 ? vE - .05 : v; this.amb.at(O[0] + R[0] * iu + T[0] * iv + N6[face][0] * .06, O[1] + R[1] * iu + T[1] * iv + N6[face][1] * .06, O[2] + R[2] * iu + T[2] * iv + N6[face][2] * .06, face, a); if (m !== 1) { a[0] *= m; a[1] *= m; a[2] *= m; } }
      const q = uv(x, y, z, u, vv); b.v(x, y, z, n, q[0], q[1], tint, a);
    }
    const nu = us.length; for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < nu - 1; i++) { const p = base + j * nu + i; b.i.push(p, p + 1, p + nu + 1, p, p + nu + 1, p + nu); }
  }
  // 箱の横の面（絵は実際の大きさで貼る）
  side(key, o, face, { base = 0, tint = WHITE, fit, y0 = o.y0 || 0, y1 = o.h, shift = 0, amb } = {}) {
    const t = tile(key), hx = o.w / 2, hz = o.d / 2, R = RT[face], L = face[1] === "x" ? o.d : o.w;
    const O = face === "px" ? [o.x + hx, y0, o.z + hz] : face === "nx" ? [o.x - hx, y0, o.z - hz] : face === "pz" ? [o.x - hx, y0, o.z + hz] : [o.x + hx, y0, o.z - hz];
    const uv = fit ? (x, y, z, u) => [(u - L / 2) / t.mw + .5, 1 - (y1 - y) / t.mh] : (x, y, z) => [(x * R[0] + z * R[2]) / t.mw + shift, (y - base) / t.mh];
    this.grid(key, face, O, R, [0, 1, 0], span(0, L, 2), span(0, y1 - y0, 2, .35), uv, tint, { amb });
  }
  flat(key, x0, x1, z0, z1, y, { up = true, tint = WHITE, st = 1.5, flatA, amb, rot } = {}) {
    const t = tile(key); this.grid(key, up ? "py" : "ny", [x0, y, up ? z1 : z0], [1, 0, 0], [0, 0, up ? -1 : 1], span(0, x1 - x0, st), span(0, z1 - z0, st), rot ? (x, yy, z) => [z / t.mw, x / t.mh] : (x, yy, z) => [x / t.mw, -z / t.mh], tint, { flat: flatA, amb });
  }
  box(o, s) {   // s = { side, top, bot, tint, base, fit, face(f) → 面ごとの変更 }
    if (o.ramp) return this.ramp(o, s);
    for (const f of ["px", "nx", "pz", "nz"]) { const q = { ...s, ...(s.face ? s.face(f) : null) }; if (q.side) this.side(q.side, o, f, q); }
    const x0 = o.x - o.w / 2, x1 = o.x + o.w / 2, z0 = o.z - o.d / 2, z1 = o.z + o.d / 2;
    if (s.top) this.flat(s.top, x0, x1, z0, z1, o.h, { tint: s.ttint || s.tint, rot: s.rot });
    if ((o.y0 || 0) > .05 && s.bot) this.flat(s.bot, x0, x1, z0, z1, o.y0, { up: false, tint: s.btint || WHITE });
  }
  ramp(o, s) {
    const b = o.base || 0, H = o.h - b, ax = o.ramp.axis, up = o.ramp.dir > 0, x0 = o.x - o.w / 2, x1 = o.x + o.w / 2, z0 = o.z - o.d / 2, z1 = o.z + o.d / 2, L = ax === "x" ? o.w : o.d, W = ax === "x" ? o.d : o.w, k = H / L, l = Math.hypot(1, k);
    const face = ax === "x" ? (up ? "px" : "nx") : (up ? "pz" : "nz"), dir = N6[face], rt = [-dir[2], 0, dir[0]];   // 上る向きと、その右
    // 坂の面（下のはしから上のはしへ）
    const t = tile(s.top), O = [ax === "x" ? (up ? x0 : x1) : (up ? (rt[0] > 0 ? x0 : x1) : (rt[0] > 0 ? x0 : x1)), b, ax === "z" ? (up ? z0 : z1) : (rt[2] > 0 ? z0 : z1)];
    this.grid(s.top, "py", O, rt, [dir[0], k, dir[2]], span(0, W, 1.5), span(0, L, 1.5), (x, y, z, u, v) => [u / t.mw, v * l / t.mh], s.ttint || WHITE, { n: [-dir[0] * k / l, 1 / l, -dir[2] * k / l] });
    // 高いほうの面
    this.side(s.side, { ...o, y0: b, h: o.h }, face, s);
    // 横の 2 面（三角）
    const t2 = tile(s.side); for (const f of ax === "x" ? ["pz", "nz"] : ["px", "nx"]) {
      const R = RT[f], P = f === "px" ? [x1, b, z1] : f === "nx" ? [x0, b, z0] : f === "pz" ? [x0, b, z1] : [x1, b, z0], fw = R[0] * dir[0] + R[2] * dir[2] > 0;
      this.grid(s.side, f, P, R, [0, 1, 0], span(0, L, 1.5), [0, .5, 1], (x, y, z) => [(x * R[0] + z * R[2]) / t2.mw, (y - (s.base || 0)) / t2.mh], s.tint || WHITE, { top: u => Math.max(.03, (fw ? u / L : 1 - u / L) * H) });
    }
    if (b > .05 && s.bot) this.flat(s.bot, x0, x1, z0, z1, b, { up: false });
  }
  // 飾りの箱（1 色）
  trim(x0, x1, y0, y1, z0, z1, col, faces = "px nx pz nz py ny") {
    const c = typeof col === "number" ? hex3(col) : col, w = x1 - x0, h = y1 - y0, d = z1 - z0;
    for (const f of faces.split(" ")) {
      const R = RT[f]; if (f === "py" || f === "ny") { this.grid("steel", f, [x0, f === "py" ? y1 : y0, f === "py" ? z1 : z0], [1, 0, 0], [0, 0, f === "py" ? -1 : 1], [0, w], [0, d], (x, y, z) => [x / 2, z / 2], c); continue; }
      const O = f === "px" ? [x1, y0, z1] : f === "nx" ? [x0, y0, z0] : f === "pz" ? [x0, y0, z1] : [x1, y0, z0]; this.grid("steel", f, O, R, [0, 1, 0], [0, f[1] === "x" ? d : w], [0, h], (x, y, z) => [(x + z) / 2, y / 2], c);
    }
  }
  // 黒板・看板などを面に貼る。(x, y, z) = まん中、face = 向き。z は面の位置
  decal(at, name, face, x, y, z, w, h, o = {}) {
    const q = AT[at][name], N = 1024, R = RT[face] || [1, 0, 0], n = N6[face], e = o.off || .02, tall = face === "py"; const T = tall ? [0, 0, -1] : [0, 1, 0]; let RR = R, TT = T;
    if (tall && o.rot) { const c = Math.cos(o.rot), s = Math.sin(o.rot); RR = [c, 0, -s]; TT = [-s, 0, -c]; }
    const O = [x + n[0] * e - RR[0] * w / 2 - TT[0] * h / 2, y + n[1] * e - TT[1] * h / 2, z + n[2] * e - RR[2] * w / 2 - TT[2] * h / 2];
    this.grid("@" + at, face, O, RR, TT, [0, w], [0, h], (a, b, c, u, v) => [(q[0] + 1 + (q[2] - 2) * (o.flip ? 1 - u / w : u / w)) / N, 1 - (q[1] + q[3] - 1 - (q[3] - 2) * v / h) / N], o.tint || WHITE, { flat: o.glow, amb: o.amb });
  }
  // その板の前がふさがっていないか
  clear(face, x, y, z, w, h, dep = .5) {
    const n = N6[face], R = RT[face], x0 = Math.min(x - Math.abs(R[0]) * w / 2, x + n[0] * dep), x1 = Math.max(x + Math.abs(R[0]) * w / 2, x + n[0] * dep), z0 = Math.min(z - Math.abs(R[2]) * w / 2, z + n[2] * dep), z1 = Math.max(z + Math.abs(R[2]) * w / 2, z + n[2] * dep), e = .015;
    for (const o of this.S) if (o.x + o.w / 2 > x0 + e && o.x - o.w / 2 < x1 - e && o.z + o.d / 2 > z0 + e && o.z - o.d / 2 < z1 - e && o.h > y - h / 2 && (o.y0 || 0) < y + h / 2) { if (n[0] > 0 && o.x + o.w / 2 <= x + e || n[0] < 0 && o.x - o.w / 2 >= x - e || n[2] > 0 && o.z + o.d / 2 <= z + e || n[2] < 0 && o.z - o.d / 2 >= z - e) continue; return false; }
    return true;
  }
  // 地面の線（石灰・テープ）
  line(pts, w, col = WHITE, y = .012, amb) {
    for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < .01) continue; const d = [(bx - ax) / L, 0, (bz - az) / L], r = [-d[2], 0, d[0]]; this.grid("chalk", "py", [ax - r[0] * w / 2 - d[0] * w * .3, y, az - r[2] * w / 2 - d[2] * w * .3], r, d, [0, w], span(0, L + w * .6, 2), (x, yy, z) => [x, z], col, { amb }); }
  }
  arc(cx, cz, r, a0, a1, w, col, y) { const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) * r / .5)), p = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } this.line(p, w, col, y); }
  ground(key, tint) { const { AX, AZ } = this; this.flat(key, -AX, AX, -AZ, AZ, 0, { tint }); }
  outside(key, tint) { const t = tile(key), s = 200; this.grid("^" + key, "py", [-s, -.03, s], [1, 0, 0], [0, 0, -1], span(0, s * 2, 50), span(0, s * 2, 50), (x, y, z) => [x / t.mw, -z / t.mh], tint || WHITE, { flat: .72 }); }
  support(x, z, y) { if (y < .05) return Math.abs(x) < this.AX && Math.abs(z) < this.AZ; for (const o of this.S) if (Math.abs(o.x - x) <= o.w / 2 && Math.abs(o.z - z) <= o.d / 2 && Math.abs(this.topAt(o, x, z) - y) < .03) return true; return false; }
  contact(o) {   // 物の足もとの、やわらかい暗がり
    const y = o.y0 || 0, C = this.ct; if (["floor", "roof", "roof2", "leaf"].includes(o.kind)) return; if (y > .05 && !this.support(o.x, o.z, y)) return;
    const w = y > .05 ? .36 : .62, x0 = o.x - o.w / 2, x1 = o.x + o.w / 2, z0 = o.z - o.d / 2, z1 = o.z + o.d / 2, Y = y + .014;
    const rampA = (x, z) => o.ramp ? Math.min(1, (this.topAt(o, x, z) - y) / .8) : 1;
    for (const [ax, az, bx, bz, nx, nz] of [[x0, z0, x1, z0, 0, -1], [x1, z1, x0, z1, 0, 1], [x1, z0, x1, z1, 1, 0], [x0, z1, x0, z0, -1, 0]]) {
      const mx = (ax + bx) / 2, mz = (az + bz) / 2; if (!this.support(mx + nx * .2, mz + nz * .2, y)) continue;
      const m = y > .05 ? 0 : 1, tx = Math.sign(bx - ax) * m, tz = Math.sign(bz - az) * m, k = C.p.length / 3, A = rampA(ax, az), Bb = rampA(bx, bz);
      C.p.push(ax, Y, az, bx, Y, bz, bx + nx * w + tx * w, Y, bz + nz * w + tz * w, ax + nx * w - tx * w, Y, az + nz * w - tz * w); C.a.push(A, Bb, 0, 0); C.i.push(k, k + 3, k + 2, k, k + 2, k + 1);
    }
  }
  // ---- 開口部（窓・入口）のわく。壁の表がわに、細い板を貼る（開いているところはふさがない）
  frames(kind, winY, doorY, col, rel) {
    const L = this.S.filter(o => o.kind === kind);
    for (const o of L) {
      const f0 = rel(o), r0 = (o.y0 || 0) - f0; if (Math.abs(r0 - winY) > .02 && Math.abs(r0 - doorY) > .02) continue;
      const lo = L.find(q => q !== o && Math.abs(q.x - o.x) < .01 && Math.abs(q.z - o.z) < .01 && Math.abs((q.y0 || 0) - f0) < .01 && Math.abs(q.w - o.w) < .01 && q.h - f0 < 1.1), ax = o.w > o.d ? "x" : "z", yb = lo ? lo.h : f0, yt = o.y0, hw = (ax === "x" ? o.w : o.d) / 2, th = (ax === "x" ? o.d : o.w) / 2, t = .07, e = .022;
      const c = typeof col === "function" ? col(o, !!lo) : col;
      for (const s of [-1, 1]) {
        const p = th + e, bar = (u0, u1, y0, y1, d = e) => ax === "x" ? this.trim(o.x + u0, o.x + u1, y0, y1, o.z + (s > 0 ? th : -th - d), o.z + (s > 0 ? th + d : -th), c, s > 0 ? "pz py" : "nz py") : this.trim(o.x + (s > 0 ? th : -th - d), o.x + (s > 0 ? th + d : -th), y0, y1, o.z + u0, o.z + u1, c, s > 0 ? "px py" : "nx py");
        bar(-hw - t, -hw, yb, yt + t); bar(hw, hw + t, yb, yt + t); bar(-hw, hw, yt, yt + t); if (lo) bar(-hw - t - .03, hw + t + .03, yb - t, yb, .05);
      }
    }
  }
  tree(x, z, h, tint) { const b = "^$tree", w = h * .9; for (const [r, f] of [[[1, 0, 0], "pz"], [[0, 0, 1], "nx"]]) this.grid(b, f, [x - r[0] * w / 2, -.05, z - r[2] * w / 2], r, [0, 1, 0], [0, w], [0, h], (a, c, d, u, v) => [u / w, v / h], tint || WHITE, { flat: .62, n: [U.uDir.value.x * .6, .7, U.uDir.value.z * .6] }); }
  // 外の町の家（箱と三角の屋根）
  home(x, z, w, d, h, tint, roof) {
    const o = { x, z, w, d, h, y0: 0 }; for (const f of ["px", "nx", "pz", "nz"]) this.side("facade", o, f, { tint, amb: 1 });
    const t = tile("roofk"), rh = Math.min(w, d) * .32, e = .35, ax = w > d; const L = (ax ? w : d) + e * 2, D = (ax ? d : w) / 2 + e, l = Math.hypot(D, rh);
    for (const s of [-1, 1]) { const O = ax ? [x - s * L / 2, h - .05, z + s * D] : [x + s * D, h - .05, z + s * L / 2], R = ax ? [s, 0, 0] : [0, 0, -s], T = ax ? [0, rh / l, -s * D / l] : [-s * D / l, rh / l, 0]; this.grid("roofk", "py", O, R, T, [0, L], [0, l], (a, b, c, u, v) => [u / t.mw, v / t.mh], roof || WHITE, { flat: .66, n: ax ? [0, D / l, s * rh / l] : [s * rh / l, D / l, 0] }); }
    for (const s of [-1, 1]) { const f = ax ? (s > 0 ? "px" : "nx") : (s > 0 ? "pz" : "nz"), W2 = D * 2 - e * 2, R = RT[f], O = ax ? [x + s * w / 2, h, z - R[2] * W2 / 2] : [x - R[0] * W2 / 2, h, z + s * d / 2]; this.grid("facade", f, O, R, [0, 1, 0], [0, W2 / 2, W2], [0, 1], (a, b, c, u) => [u / 3.5, b / 3.5], tint, { flat: .6, top: u => Math.max(.01, (1 - Math.abs(u - W2 / 2) / (W2 / 2)) * rh * .93) }); }
  }
  homes(n, dist, keep) {   // ステージの外をかこむ家並み
    const { AX, AZ, R } = this, cols = [[.98, .94, .86], [.9, .84, .74], [.82, .86, .84], [.96, .86, .72], [.86, .78, .72]], rf = [[1, 1, 1], [1, .72, .58], [.8, .92, .84], [.9, .82, .78]];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + R() * .1, k = dist + R() * 14, x = Math.max(-1, Math.min(1, Math.cos(a) * 1.5)) * (AX + k), z = Math.max(-1, Math.min(1, Math.sin(a) * 1.5)) * (AZ + k); if (keep && keep(x, z)) continue; const w = 6 + R() * 4, d = 6 + R() * 4, h = R() < .3 ? 3.4 : 5.8 + R(); this.home(x, z, w, d, h, cols[Math.floor(R() * 5)], rf[Math.floor(R() * 4)]);
      for (const f of ["px", "nx", "pz", "nz"]) { const W = f[1] === "x" ? d : w, nn = Math.floor(W / 2.6); for (let j = 0; j < Math.floor(h / 2.8); j++) for (let q = 0; q < nn; q++) if (R() < .8) { const u = (q - (nn - 1) / 2) * 2.6, y = 1.7 + j * 2.8; this.decal("town", "w" + Math.floor(R() * 4), f, x + N6[f][0] * w / 2 + RT[f][0] * u, y, z + N6[f][2] * d / 2 + RT[f][2] * u, 1.7, 1.2, { off: .04, glow: .62 }); } } }
  }

  // ================= 校庭（ランダム） =================
  yard() {
    const { AX, AZ, R } = this;
    this.ground("sand"); this.outside("sand", [.96, .97, .92]);
    // 石灰のトラック（はしに沿った楕円）とレーン。番号は素数
    const r = AX - 2.2, zc = AZ - 2.2 - r; for (const k of [0, 1.1, 2.2]) { const q = r - k; if (q < 1.5) continue; this.arc(0, zc, q, 0, Math.PI, .07); this.arc(0, -zc, q, Math.PI, Math.PI * 2, .07); this.line([[-q, -zc], [-q, zc]], .07); this.line([[q, -zc], [q, zc]], .07); }
    this.line([[r + .3, 0], [r - 2.5, 0]], .1); ["n2", "n3"].forEach((n, i) => this.decal("school", n, "py", r - .55 - i * 1.1, 0, .9, .62, .72, { off: .014 }));
    this.line([[-2.2, 0], [2.2, 0]], .07); this.arc(0, 0, 2.6, 0, Math.PI * 2, .07); this.decal("school", "n5", "py", 0, 0, AZ - 1.4, .7, .8, { off: .014 }); this.decal("school", "n7", "py", 0, 0, -AZ + 1.4, .7, .8, { off: .014, rot: Math.PI });
    for (const o of this.S) this.yardBox(o);
    this.frames("house", 1, 2.2, 0x5d6a5c, () => 0);
    this.fence("block", [.97, .95, .9]);
    // 塀の絵（卒業制作）と掲示
    let i = 0; for (const [f, s, L] of [["pz", -1, AX], ["nz", 1, AX], ["px", -1, AZ], ["nx", 1, AZ]]) for (let u = -L + 4; u < L - 2; u += 9.5, i++) { const x = f[1] === "x" ? s * (AX - .3) : u, z = f[1] === "x" ? u : s * (AZ - .3); if (this.clear(f, x, 1.35, z, 4.2, 1.28, .3)) this.decal("school", i % 2 ? "mural1" : "mural2", f, x, 1.35, z, 4.2, 1.28); }
    // 外: 校舎・木・家
    this.schoolhouse(0, -AZ - 13, 46, 9); for (let k = -AZ + 2; k < AZ + 8; k += 5.6) for (const s of [-1, 1]) if (R() < .86) this.tree(s * (AX + 3 + R() * 3), k + R() * 2, 5.4 + R() * 2.4, R() < .3 ? [1, .84, .5] : [.86 + R() * .14, 1, .9]);
    for (let k = -AX; k < AX + 6; k += 5) this.tree(k + R() * 2, AZ + 3.5 + R() * 2, 5 + R() * 2.4); this.homes(18, 16, (x, z) => z < -AZ);
  }
  yardBox(o) {
    const R = this.R, x0 = o.x - o.w / 2, x1 = o.x + o.w / 2, z0 = o.z - o.d / 2, z1 = o.z + o.d / 2, k = .93 + R() * .07, T = [k, k, k * .98];
    if (o.kind === "plat" || o.kind === "plat2") { this.box(o, { side: "brick", top: "pave", tint: o.kind === "plat" ? T : [.98 * k, .9 * k, .78 * k], ttint: WHITE }); this.rim(o, 0xcfc6b2, .2); this.rim({ ...o, h: .16 }, 0x9a9284, .16); }
    else if (o.kind === "ramp") { this.box(o, { side: "conc", top: "slope", tint: T }); }
    else if (o.kind === "bridge") { this.box(o, { side: "plank", top: "plank", bot: "plank", tint: [.86, .8, .74], ttint: WHITE, btint: [.7, .62, .55], rot: o.d > o.w ? 0 : 1 }); for (const s of [-1, 1]) this.trim(o.x + s * (o.w / 2) - .05, o.x + s * (o.w / 2) + .05, o.h - .4, o.h + .02, z0, z1, 0x7d5638, "px nx py ny"); }
    else if (o.kind === "house") this.box(o, { side: "block", top: "block" });
    else if (o.kind === "roof") {
      this.box(o, { side: "metal", top: "metal", bot: "plank", btint: [.8, .74, .66] }); this.rim(o, 0x3f6a62, .12);
      for (const f of ["px", "nx", "pz", "nz"]) { const n = N6[f], q = this.S.find(h => h.kind === "house" && Math.abs((h.y0 || 0) - 2.2) < .01 && Math.abs(h.x - (o.x + n[0] * 2.2)) < .02 && Math.abs(h.z - (o.z + n[2] * 2.2)) < .02); if (q) this.decal("school", "sign", f, q.x + n[0] * q.w / 2, 2.72, q.z + n[2] * q.d / 2, 1.5, .38, { off: .03 }); }
    } else if (o.kind === "crate") { this.box(o, { side: "vault", top: "canvas", fit: true }); }
    else if (o.kind === "box") { this.box(o, { side: "shed", top: "shed", tint: R() < .5 ? [.97, 1, .97] : [1, .96, .86] }); this.rim(o, 0x7d877c, .1); let done = 0; for (const f of ["pz", "nx", "nz", "px"]) { const n = N6[f], w = f[1] === "x" ? o.d : o.w; if (done || w < 1.6 || !this.clear(f, o.x + n[0] * o.w / 2, 1, o.z + n[2] * o.d / 2, 1.3, 1.7, .8)) continue; this.decal("school", "door", f, o.x + n[0] * o.w / 2, .92, o.z + n[2] * o.d / 2, 1.32, 1.84); done = 1; } }
    else if (o.kind === "wall") { this.box(o, { side: "conc", top: "conc", tint: T }); this.rim(o, 0xc4bcaa, .1); for (const f of o.w > o.d ? ["pz", "nz"] : ["px", "nx"]) { const n = N6[f], x = o.x + n[0] * o.w / 2, z = o.z + n[2] * o.d / 2; if (R() < .5) this.decal("school", "mural" + (R() < .5 ? 1 : 2), f, x, 1.3, z, 3.9, 1.19); else this.wallBall(f, x, z); } }
    else if (o.kind === "step") { this.box(o, { side: "conc", top: "pave", tint: T }); this.nosing(o); }
    else if (o.kind === "pillar") { this.box(o, { side: "conc", top: "pave", tint: T }); for (const [y, h, c] of [[o.h - .5, .5, 0xd8a83a], [o.h - .62, .12, 0xf0e8d4]]) this.rim({ ...o, h: y + h }, c, h); }
    else this.box(o, { side: "conc", top: "conc" });
  }
  wallBall(f, x, z) {   // 壁当ての的
    const R = RT[f], n = N6[f], q = (u, y, w, h, c) => { const o = [x + n[0] * .016 + R[0] * (u - w / 2), y - h / 2, z + n[2] * .016 + R[2] * (u - w / 2)]; this.grid("chalk", f, o, R, [0, 1, 0], [0, w], [0, h], (a, b, d, uu, vv) => [uu, vv], c || WHITE); };
    q(0, 1.75, 1.5, .06); q(0, .55, 1.5, .06); q(-.75, 1.15, .06, 1.2); q(.75, 1.15, .06, 1.2); q(0, 1.15, 1.5, .05); q(0, 1.15, .05, 1.2); q(0, 2.02, 4.4, .07, [.9, .45, .3]);
  }
  rim(o, col, h) {   // 上のふちの帯（2cm だけ外へ）
    const e = .02, x0 = o.x - o.w / 2 - e, x1 = o.x + o.w / 2 + e, z0 = o.z - o.d / 2 - e, z1 = o.z + o.d / 2 + e; this.trim(x0, x1, o.h - h, o.h + .004, z0, z1, col, "px nx pz nz"); const t = .12, y = o.h + .004;
    const top = (a, b, c, d) => this.trim(a, b, y - .01, y, c, d, col, "py"); top(x0, x1, z0, z0 + t); top(x0, x1, z1 - t, z1); top(x0, x0 + t, z0 + t, z1 - t); top(x1 - t, x1, z0 + t, z1 - t);
  }
  nosing(o) {   // 段の先の黄色い線
    const x0 = o.x - o.w / 2, x1 = o.x + o.w / 2, z0 = o.z - o.d / 2, z1 = o.z + o.d / 2, y = o.h + .012, c = [.95, .76, .26]; for (const p of o.w < o.d ? [[[x0 + .06, z0], [x0 + .06, z1]], [[x1 - .06, z0], [x1 - .06, z1]]] : [[[x0, z0 + .06], [x1, z0 + .06]], [[x0, z1 - .06], [x1, z1 - .06]]]) this.line(p, .07, c, y);
  }
  fence(key, tint, top = 0xb9b09c) {   // まわりの塀
    for (const o of this.border) { const ax = o.w > o.d, f = ax ? (o.z < 0 ? "pz" : "nz") : (o.x < 0 ? "px" : "nx"), b = ax ? (o.z < 0 ? "nz" : "pz") : (o.x < 0 ? "nx" : "px"); this.side(key, o, f, { tint }); this.side(key, o, b, { tint }); this.trim(o.x - o.w / 2 - .06, o.x + o.w / 2 + .06, 2.32, 2.42, o.z - o.d / 2 - .06, o.z + o.d / 2 + .06, top);
      const n = N6[f], L = (ax ? o.w : o.d) / 2; this.trim(ax ? -L : o.x + (n[0] > 0 ? .3 : -.33), ax ? L : o.x + (n[0] > 0 ? .33 : -.3), 0, .22, ax ? o.z + (n[2] > 0 ? .3 : -.33) : -L, ax ? o.z + (n[2] > 0 ? .33 : -.3) : L, 0x8d8472, f + " py");
      for (let u = -L + 3; u < L; u += 3) { const x = ax ? u : o.x + n[0] * .32, z = ax ? o.z + n[2] * .32 : u; this.trim(x - (ax ? .13 : .03), x + (ax ? .13 : .03), 0, 2.32, z - (ax ? .03 : .13), z + (ax ? .03 : .13), 0xc9c0aa, ax ? f + " px nx" : f + " pz nz"); } }
  }
  schoolhouse(x, z, w, d) {   // 外に見える 3 階建ての校舎と時計
    const H = 11.2, o = { x, z, w, d, h: H, y0: 0 }; for (const f of ["pz", "px", "nx"]) this.side("facade", o, f, { tint: [1, .97, .9] }); this.flat("roofs", x - w / 2, x + w / 2, z - d / 2, z + d / 2, H, { st: 12 });
    for (let j = 0; j < 3; j++) for (let i = 0; i < 14; i++) { const u = x - w / 2 + 2.4 + i * (w - 4.8) / 13; if (Math.abs(u - x) < 2.6) continue; this.decal("school", "win", "pz", u, 2.1 + j * 3.5, z + d / 2, 2.5, 1.86, { off: .05, glow: .66 }); }
    for (let j = 1; j < 4; j++) this.trim(x - w / 2, x + w / 2, j * 3.5 + .1, j * 3.5 + .42, z + d / 2, z + d / 2 + .16, 0xc8b894, "pz ny py");
    const T = { x, z: z + 1.2, w: 5, d: d, h: H + 3.4, y0: 0 }; for (const f of ["pz", "px", "nx"]) this.side("facade", T, f, { tint: [1, .9, .76] }); this.trim(x - 2.8, x + 2.8, H + 3.4, H + 3.7, T.z - d / 2, T.z + d / 2 + .3, 0x8a6a4a); this.decal("school", "clock", "pz", x, H + 1.2, T.z + d / 2, 2.6, 2.6, { off: .06, glow: .72 }); this.decal("school", "emb", "pz", x, H - 2.2, T.z + d / 2, 1.4, 1.4, { off: .06, glow: .66 });
  }

  // ================= 校舎（ビル） =================
  bldg() {
    const { AX, AZ, R, S } = this, F = 3.5, fl = y => Math.floor((y + .02) / F) * F;
    this.ground("sand"); this.outside("sand", [.96, .97, .92]); this.flat("ptile", -9.6, 9.6, -11.6, 11.6, .012);
    for (const o of S) {
      const y = o.y0 || 0, base = fl(y), out = f => { const n = N6[f]; return n[0] ? n[0] * o.x + o.w / 2 > 9.95 : n[2] * o.z + o.d / 2 > 11.95; };
      if (o.kind === "wall2" || o.kind === "column") this.box(o, { side: y >= 10.4 ? "facade" : "wall", top: "conc", bot: "conc", base, face: f => out(f) ? { side: "facade", base } : null });
      else if (o.kind === "floor") this.box(o, { side: "facade", top: "parq", bot: "ceil" });
      else if (o.kind === "roof2") this.box(o, { side: "facade", top: "roofs", bot: "ceil" });
      else if (o.kind === "ramp") { this.box(o, { side: "wall", top: "slope", base, bot: "conc", ttint: [.86, .92, .84] }); this.rampStripes(o); }
      else if (o.kind === "rail") { this.box(o, { side: "steel", top: "steel", tint: [.62, .72, .62] }); this.trim(o.x - o.w / 2 - .025, o.x + o.w / 2 + .025, o.h - .09, o.h + .005, o.z - o.d / 2 - .025, o.z + o.d / 2 + .025, 0x9a6a3c); }
      else if (o.kind === "tank") { this.box(o, { side: "frp", top: "frp", base: y }); this.rim(o, 0xb4ae98, .1); for (const u of [-.22, .22]) this.trim(o.x + u - .025, o.x + u + .025, y, o.h, o.z - o.d / 2 - .05, o.z - o.d / 2 - .02, 0x7d8a88); for (let k = .3; k < 2.4; k += .3) this.trim(o.x - .22, o.x + .22, y + k, y + k + .03, o.z - o.d / 2 - .05, o.z - o.d / 2 - .02, 0x7d8a88, "nz py"); }
      else if (o.kind === "crate") this.locker(o);
      else this.box(o, { side: "conc", top: "conc" });
    }
    this.frames("wall2", 2.2, 2.3, (o, win) => win ? 0xe9e5d8 : 0x7a5230, o => fl(o.y0 || 0));
    // 階ごとの帯と、外の雨どい
    for (const y of [3.35, 6.85, 10.35]) { const e = .05, c = 0xbfae8a; for (const s of [-1, 1]) { this.trim(-10 - e, 10 + e, y - .15, y + .15, s > 0 ? 12 : -12 - e, s > 0 ? 12 + e : -12, c, (s > 0 ? "pz" : "nz") + " py ny"); this.trim(s > 0 ? 10 : -10 - e, s > 0 ? 10 + e : -10, y - .15, y + .15, -12 - e, 12 + e, c, (s > 0 ? "px" : "nx") + " py ny"); } }
    for (const [x, z] of [[-10, -12], [10, -12], [-10, 12], [10, 12]]) { const sx = Math.sign(x), sz = Math.sign(z); this.trim(x + (sx > 0 ? 0 : -.09), x + (sx > 0 ? .09 : 0), 0, 11.3, z - sz * .5 - .045, z - sz * .5 + .045, 0x8d8672); }
    this.trim(-10.06, 10.06, 11.44, 11.53, -12.06, -11.56, 0xcabf9f); this.trim(-10.06, 10.06, 11.44, 11.53, 11.56, 12.06, 0xcabf9f); this.trim(-10.06, -9.56, 11.44, 11.53, -11.56, 11.56, 0xcabf9f); this.trim(9.56, 10.06, 11.44, 11.53, -11.56, 11.56, 0xcabf9f);
    this.decal("school", "clock", "nz", 0, 9.9, -12, 1.5, 1.5, { off: .06 }); this.decal("school", "emb", "pz", 0, 9.9, 12, 1.3, 1.3, { off: .06 });
    // 中の壁: 黒板・掲示板・習字・消火栓・教室の札
    let bi = 0; const BIG = [["board1", 3.2, 1.075, 1.72], ["board2", 3.2, 1.075, 1.72], ["cork", 1.75, .957, 1.62], ["SHUJI", 1.8, .84, 1.7], ["time", .75, .82, 1.6], ["hyd", .72, 1.04, .86], ["run", .4, .86, 1.65], ["sieve", .8, .875, 1.62], ["clock", .5, .5, 2.55]];
    for (const o of S) if (o.kind === "wall2" && o.h - (o.y0 || 0) > 3) {
      const ax = o.w > o.d, L = ax ? o.w : o.d, y = o.y0 || 0; if (y > 10) continue;
      for (const f of ax ? ["pz", "nz"] : ["px", "nx"]) {
        const n = N6[f], x = o.x + n[0] * o.w / 2, z = o.z + n[2] * o.d / 2; if (n[0] ? n[0] * x > 9.9 : n[2] * z > 11.9) continue;   // 外がわ
        let c = null; for (let t = 0; t < BIG.length; t++) { const q = BIG[(bi + t) % BIG.length]; if (q[1] <= L - .3 && this.clear(f, x, y + q[3], z, q[1], q[2], .5)) { c = q; bi += t + 1; break; } } if (!c) continue;
        if (c[0] === "SHUJI") for (let k = 0; k < 4; k++) this.decal("school", "shuji" + k, f, x + RT[f][0] * (k - 1.5) * .46, y + c[3], z + RT[f][2] * (k - 1.5) * .46, .41, .84); else this.decal("school", c[0], f, x, y + c[3], z, c[1], c[2], { off: .03 });
      }
    }
    let pi = 0; for (const o of S) if (o.kind === "wall2" && Math.abs((o.y0 || 0) - fl(o.y0 || 0) - 2.3) < .02) { const ax = o.w > o.d; for (const f of ax ? ["pz", "nz"] : ["px", "nx"]) { const n = N6[f], x = o.x + n[0] * o.w / 2, z = o.z + n[2] * o.d / 2; if (n[0] ? n[0] * x > 9.9 : n[2] * z > 11.9) { this.decal("school", "pl5", f, x, o.y0 + .3, z, .8, .28, { off: .03 }); continue; } this.decal("school", "pl" + (pi++ % 6), f, x, o.y0 + .28, z, .74, .26, { off: .03 }); } }
    // 天井のけい光灯
    for (const y of [3.2, 6.7, 10.2]) for (const x of [-6.2, -.5, 5]) for (let z = -9; z <= 9; z += 4.5) { const o = S.find(q => (q.kind === "floor" || q.kind === "roof2") && Math.abs((q.y0 || 0) - y) < .02 && Math.abs(q.x - x) < q.w / 2 - .7 && Math.abs(q.z - z) < q.d / 2 - .2); if (o) this.lamp(x, y, z); }
    this.fence("block", [.97, .95, .9]);
    for (let k = -AZ - 4; k < AZ + 8; k += 4.8) for (const s of [-1, 1]) this.tree(s * (AX + 2.6 + R() * 3), k + R() * 2, 5.4 + R() * 2.6, R() < .3 ? [1, .84, .5] : [.86 + R() * .14, 1, .9]); for (let k = -AX; k < AX + 4; k += 5) for (const s of [-1, 1]) this.tree(k + R() * 2, s * (AZ + 3.4 + R() * 2), 5 + R() * 2.6); this.homes(22, 14);
  }
  lamp(x, y, z) { const q = AT.school.lamp, N = 1024; this.trim(x - .62, x + .62, y - .06, y, z - .12, z + .12, 0xd8d4c6, "px nx pz nz"); this.grid("@school", "ny", [x - .62, y - .062, z - .12], [1, 0, 0], [0, 0, 1], [0, 1.24], [0, .24], (a, b, c, u, v) => [(q[0] + 1 + (q[2] - 2) * u / 1.24) / N, 1 - (q[1] + 1 + (q[3] - 2) * v / .24) / N], WHITE, { flat: 1 }); }
  rampStripes(o) { const b = o.base || 0, L = o.d, up = o.ramp.dir > 0, k = (o.h - b) / L, l = Math.hypot(1, k), w = o.w, n = [0, 1 / l, -(up ? 1 : -1) * k / l]; for (const s of [-1, 1]) { const x = o.x + s * (w / 2 - .12), z = up ? o.z - L / 2 : o.z + L / 2, r = up ? [-1, 0, 0] : [1, 0, 0]; this.grid("chalk", "py", [x - r[0] * .04, b + .02, z], r, [0, k, up ? 1 : -1], [0, .08], span(0, L, 2), (a, c, d) => [a, d], [.95, .76, .26], { n }); } }
  locker(o) {   // ランドセルのたな
    this.box(o, { side: "plank", top: "plank", tint: [.98, .9, .8] }); this.rim(o, 0x8a5a30, .05); const R = this.R, y = o.y0 || 0, H = o.h - y, c = .42, n = Math.floor((o.w - .04) / c), m = Math.max(1, Math.floor((H - .08) / c)); for (const f of ["px", "nx", "pz", "nz"]) for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const u = (i - (n - 1) / 2) * c; this.decal("school", "cub" + Math.floor(R() * 4), f, o.x + N6[f][0] * o.w / 2 + RT[f][0] * u, o.h - .06 - (j + .5) * c, o.z + N6[f][2] * o.d / 2 + RT[f][2] * u, c, c, { off: .012 }); }
  }

  // ================= 体育館（縦長） =================
  gym() {
    const { AX, AZ, R, S } = this; this.ground("gym"); this.outside("sand", [.96, .97, .92]);
    // 床のテープ（コートの線）
    const W = [.97, .95, .9], RD = [.86, .3, .24], BL = [.26, .46, .72], YL = [.94, .76, .24]; const e = AZ - 1.2;
    this.line([[-3.3, -e], [-3.3, e]], .06, W); this.line([[3.3, -e], [3.3, e]], .06, W); for (const z of [-e, 0, e]) this.line([[-3.3, z], [3.3, z]], .06, W); this.arc(0, 0, 1.8, 0, Math.PI * 2, .06, W); for (const s of [-1, 1]) { this.arc(0, s * (e - 4.6), 1.8, s > 0 ? Math.PI : 0, s > 0 ? Math.PI * 2 : Math.PI, .06, RD); this.line([[-1.8, s * e], [-1.8, s * (e - 4.6)], [1.8, s * (e - 4.6)], [1.8, s * e]], .06, RD); this.line([[-2.9, s * AZ * .28], [2.9, s * AZ * .28]], .05, BL); this.line([[-2.9, s * AZ * .28], [-2.9, s * AZ * .72], [2.9, s * AZ * .72], [2.9, s * AZ * .28]], .05, BL); this.line([[-2.4, s * AZ * .45], [2.4, s * AZ * .45]], .05, YL); }
    for (const o of S) {
      const T = [.94 + R() * .06, .94 + R() * .06, .92];
      if (o.kind === "catwalk") { this.box(o, { side: "steel", top: "plank", bot: "steel", tint: [.88, .9, .84], btint: [.72, .72, .66], rot: 1 }); this.trim(o.x < 0 ? o.x + o.w / 2 : o.x - o.w / 2 - .02, o.x < 0 ? o.x + o.w / 2 + .02 : o.x - o.w / 2, o.h - .3, o.h - .2, -o.d / 2, o.d / 2, 0x2f6a4c, o.x < 0 ? "px" : "nx"); for (let z = -o.d / 2 + 1.5; z < o.d / 2; z += 1.5) this.trim(o.x - o.w / 2, o.x + o.w / 2, o.y0 - .09, o.y0, z - .05, z + .05, 0x9a9a8c, "pz nz ny"); }
      else if (o.kind === "bridge") { this.box(o, { side: "steel", top: "plank", bot: "steel", tint: [.88, .9, .84], btint: [.72, .72, .66] }); for (const s of [-1, 1]) this.trim(o.x - o.w / 2, o.x + o.w / 2, o.h - .3, o.h - .2, s > 0 ? o.z + o.d / 2 : o.z - o.d / 2 - .02, s > 0 ? o.z + o.d / 2 + .02 : o.z - o.d / 2, 0x2f6a4c, s > 0 ? "pz" : "nz"); }
      else if (o.kind === "ramp") this.box(o, { side: "gwall", top: "plank", ttint: [1, .97, .92] });
      else if (o.kind === "column") { this.box(o, { side: "steel", top: "steel", tint: [.9, .9, .84] }); for (const f of ["px", "nx", "pz", "nz"]) this.trim(o.x - .23, o.x + .23, .1, 1.7, o.z - .23, o.z + .23, 0x2c6b8c, f); this.trim(o.x - .235, o.x + .235, 1.6, 1.72, o.z - .235, o.z + .235, 0xe8e2d0); }
      else if (o.kind === "container") { this.box(o, { side: "mat", top: "canvas" }); this.rim(o, 0x2c68a0, .06); }
      else if (o.kind === "wall") this.bench(o);
      else if (o.kind === "crate") this.box(o, { side: "vault", top: "canvas", fit: true });
      else this.box(o, { side: "plank", top: "plank" });
    }
    this.fence2();
    this.shell();
  }
  bench(o) {   // 低い仕切り: 体操のマットをかけた台
    this.box(o, { side: "canvas", top: "canvas", tint: [.98, .97, .95] }); this.rim(o, 0xb8382e, .14); this.rim({ ...o, h: .2 }, 0x2f6a4c, .2); const ax = o.w > o.d; for (const f of ax ? ["pz", "nz"] : ["px", "nx"]) { const n = N6[f]; this.decal("school", "emb", f, o.x + n[0] * o.w / 2, .7, o.z + n[2] * o.d / 2, .62, .62); }
  }
  fence2() {   // 体育館の腰板
    for (const o of this.border) { const ax = o.w > o.d, f = ax ? (o.z < 0 ? "pz" : "nz") : (o.x < 0 ? "px" : "nx"); this.side("gwall", o, f, {}); this.trim(o.x - o.w / 2, o.x + o.w / 2, 2.36, 2.4, o.z - o.d / 2, o.z + o.d / 2, 0x6a4020, f + " py"); }
  }
  shell() {   // 上の壁・窓・天井・幕（内がわだけ見える）
    const { AX, AZ } = this, X = AX + .3, Z = AZ + .3, H0 = 2.4, Ws = 4.3, We = 6.9, H = 7.8, T = .3, TOP = 10.2; const seg = (key, s, z0, z1, y0, y1, tint) => { const t = tile(key), f = s < 0 ? "px" : "nx", R = RT[f]; this.grid(key, f, [s * X, y0, s < 0 ? z1 : z0], R, [0, 1, 0], span(0, z1 - z0, 3), span(0, y1 - y0, 3), (x, y, z) => [z / t.mw, y / t.mh], tint || WHITE); };
    for (const s of [-1, 1]) {
      seg("gup", s, -Z, Z, H0, Ws); seg("gup", s, -Z, Z, We, H); const n = Math.round(Z * 2 / 5), st = Z * 2 / n; for (let i = 0; i < n; i++) { const z = -Z + i * st; seg("gup", s, z, z + .7, Ws, We); seg("gup", s, z + st - .7, z + st, Ws, We); const a = z + .7, b = z + st - .7;
        for (const [u0, u1, y0, y1] of [[a, b, Ws, Ws + .09], [a, b, We - .09, We], [a, a + .08, Ws, We], [b - .08, b, Ws, We], [(a + b) / 2 - .04, (a + b) / 2 + .04, Ws, We], [a, b, Ws + 1.2, Ws + 1.26]]) this.trim(s * X - .05, s * X + .05, y0, y1, u0, u1, 0xe6e2d4, (s < 0 ? "px" : "nx") + " py");
        this.trim(s < 0 ? -X : X - .16, s < 0 ? -X + .16 : X, H0, H, z - .16, z + .16, 0xd6cfba, (s < 0 ? "px" : "nx") + " pz nz"); }
    }
    // 天井（山形）と梁・灯り
    const t = tile("gup"), l = Math.hypot(X, TOP - H); for (const s of [-1, 1]) this.grid("gup", "ny", [s * X, H, s > 0 ? -Z : Z], [0, 0, s > 0 ? 1 : -1], [-s * X / l, (TOP - H) / l, 0], span(0, Z * 2, 5), span(0, l, 3), (x, y, z, u, v) => [u / t.mw, v / t.mh], [.92, .86, .76], { n: [-s * (TOP - H) / l, -X / l, 0], flat: .5 });
    for (let z = -Z + 2.5; z < Z; z += 5) { this.trim(-X, X, H - .16, H, z - .07, z + .07, 0x7f3a2c, "pz nz ny"); for (const u of [-4, -2, 0, 2, 4]) { const y = H + (1 - Math.abs(u) / X) * (TOP - H); this.trim(u - .05, u + .05, H, y, z - .04, z + .04, 0x7f3a2c, "pz nz px nx"); } for (const u of [-3, 3]) { const y = 7.55; this.trim(u - .3, u + .3, y, y + .2, z - .3 + 2.5, z + .3 + 2.5, 0x4a4a44, "px nx pz nz"); this.lampRound(u, y - .005, z + 2.5); } }
    // 両はし: ステージの幕と、得点板・バスケットのゴール
    for (const s of [-1, 1]) {
      const f = s < 0 ? "pz" : "nz", R = RT[f], tt = tile("gup"); this.grid("gup", f, [s < 0 ? -X : X, H0, s * Z], R, [0, 1, 0], [0, X, X * 2], [0, 1], (x, y) => [x / tt.mw, y / tt.mh], [.96, .92, .84], { top: u => H - H0 + (1 - Math.abs(u - X) / X) * (TOP - H) });
      if (s < 0) { this.decal("school", "curtain", f, 0, 4.75, s * Z, 9.2, 4.02, { off: .06 }); this.trim(-4.8, 4.8, 6.7, 7.1, s * Z, s * Z + .1, 0x6a3c1c, "pz ny"); for (const q of [-1, 1]) this.trim(q * 4.7 - .16, q * 4.7 + .16, H0, 6.8, s * Z, s * Z + .1, 0x6a3c1c, "pz px nx"); }
      else { this.decal("school", "score", f, -3.4, 5.2, s * Z, 2.2, 1.73, { off: .05 }); this.decal("school", "clock", f, 3.3, 5.4, s * Z, 1.4, 1.4, { off: .05 }); this.decal("school", "emb", f, 0, 6.9, s * Z, 1.3, 1.3, { off: .05 }); }
      const z = s * (Z - .75); this.decal("school", "hoop", f, 0, 3.55, z, 1.8, 1.09, { off: .02 }); this.trim(-.9, .9, 3.0, 4.1, z - (s < 0 ? .04 : 0), z + (s < 0 ? 0 : .04), 0xe6e0d0, (s < 0 ? "nz" : "pz") + " px nx py ny"); this.trim(-.04, .04, 3.4, 3.48, s < 0 ? s * Z : z, s < 0 ? z : s * Z, 0x55554e); const c = 0xd8562a, zz = z - s * .34; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, b = (i + 1) / 12 * 6.283; const x0 = Math.cos(a) * .23, x1 = Math.cos(b) * .23, z0 = zz + Math.sin(a) * .23, z1 = zz + Math.sin(b) * .23; this.trim(Math.min(x0, x1) - .012, Math.max(x0, x1) + .012, 3.2, 3.23, Math.min(z0, z1) - .012, Math.max(z0, z1) + .012, c, "px nx pz nz ny"); }
    }
  }
  lampRound(x, y, z) { const b = this.bat("steel"), k = b.c; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; b.v(x + Math.cos(a) * .24, y, z + Math.sin(a) * .24, N6.ny, 0, 0, [1, .97, .86], [1, 1, 1]); } for (let i = 1; i < 7; i++) b.i.push(k, k + i, k + i + 1); }

  // ================= 町（市街地） =================
  town() {
    const { AX, AZ, R, S } = this, rows = AZ < 16 ? 2 : 3, zr = rows === 2 ? [[-12, -2], [2, 12]] : [[-19, -9], [-5, 5], [9, 19]], T = rows === 2 ? ["A", "C", "B", "A"] : ["A", "C", "B", "D", "C", "A"];
    this.ground("asph"); this.outside("asph", [1, 1, .98]);
    let bi = 0; for (const [z0, z1] of zr) for (const s of [-1, 1]) { const x0 = s < 0 ? -13 : 3, x1 = s < 0 ? -3 : 13, t = T[bi++]; this.flat("walk", x0, x1, z0, z1, .012); for (const [a, b, c, d] of [[x0, x1, z0, z0 + .14], [x0, x1, z1 - .14, z1], [x0, x0 + .14, z0, z1], [x1 - .14, x1, z0, z1]]) this.trim(a, b, 0, .026, c, d, 0xb9b3a4, "py"); if (t === "B") this.flat("grass", x0 + .7, x1 - .7, z0 + .7, z1 - .7, .02); if (t === "D") this.flat("sand", x0 + .3, x1 - .3, z0 + .3, z1 - .3, .02, { tint: [.86, .84, .8] }); }
    // 道の線・横断歩道・字
    const Wt = [.96, .95, .92]; for (const x of [-2.75, 2.75]) this.line([[x, -AZ + .4], [x, AZ - .4]], .1, Wt); for (let z = -AZ + 1; z < AZ - 2; z += 3) this.line([[0, z], [0, z + 1.6]], .1, Wt); for (let r = 0; r < rows - 1; r++) { const z = (zr[r][1] + zr[r + 1][0]) / 2; for (let x = -2.3; x <= 2.4; x += .92) for (const q of [-1.5]) this.line([[x, z + q], [x, z - q]], .42, Wt); this.line([[.3, z + 2.7], [2.6, z + 2.7]], .3, Wt); this.line([[-2.6, z - 2.7], [-.3, z - 2.7]], .3, Wt); }
    this.decal("town", "tomare", "py", 1.45, 0, zr[0][1] + 6.2, 1.3, 2.2, { off: .013 }); this.decal("town", "zone", "py", -1.45, 0, zr[0][0] + 3.5, 1.2, 3, { off: .013, rot: Math.PI });
    let si = 0; const TINT = [[1, .96, .88], [.86, .9, .88], [1, .88, .74], [.92, .84, .78]];
    for (const o of S) {
      const k = o.kind, y = o.y0 || 0, tk = TINT[Math.abs(Math.round(o.x * 3 + o.z)) % 4], shop = (v => v)(TINT[(Math.abs(Math.round(o.x)) > 8 ? 1 : 0) + (o.z > 0 ? 2 : 0)]);
      if (k === "bldg") { this.box(o, { side: "facade", top: "roofs", tint: tk }); this.rim(o, 0xb0a48c, .3); this.windows(o, 1); }
      else if (k === "bldg2") { this.box(o, { side: "brick", top: "roofs", tint: [.96, .88, .8] }); this.rim(o, 0xcabfa6, .26); this.windows(o, 0); }
      else if (k === "house") this.box(o, { side: "facade", top: "facade", tint: shop, bot: "conc" });
      else if (k === "roof2") this.box(o, { side: "facade", top: "roofs", bot: "ceil", tint: shop, ttint: WHITE });
      else if (k === "parapet") { this.box(o, { side: "facade", top: "conc", tint: shop }); this.trim(o.x - o.w / 2 - .02, o.x + o.w / 2 + .02, o.h - .07, o.h + .004, o.z - o.d / 2 - .02, o.z + o.d / 2 + .02, 0x9c907a); }
      else if (k === "stair") { this.box(o, { side: "conc", top: "pave" }); }
      else if (k === "plank") this.box(o, { side: "plank", top: "plank", bot: "plank", btint: [.7, .64, .58] });
      else if (k === "stone") { this.box(o, { side: "conc", top: "pave" }); }
      else if (k === "trunk") this.box(o, { side: "bark" });
      else if (k === "leaf") this.box(o, { side: "leaf", top: "leaf", bot: "leaf", tint: [.95, 1, .9], btint: [.7, .74, .62] });
      else if (k === "bench") { this.box(o, { side: "plank", top: "plank", tint: [.95, .85, .75], rot: o.w > o.d ? 0 : 1 }); this.rim(o, 0x5a7a5e, .04); }
      else if (k === "pipe") this.pipes(o);
      else if (k === "car") this.van(o);
      else if (k === "crate") { this.box(o, { side: "plank", top: "plank", tint: [1, .92, .76] }); this.cornerPosts(o); }
      else if (k === "plat" && o.h < 1.5) { this.box(o, { side: "brick", top: "plank" }); this.rim(o, 0xcabfa6, .12); }
      else if (k === "plat" || k === "plat2") { this.box(o, { side: "sheet", top: "deck", tint: k === "plat" ? WHITE : [.86, 1, .9] }); this.scaffold(o); }
      else this.box(o, { side: "conc", top: "conc" });
    }
    this.frames("house", 2.2, 2.3, (o, win) => win ? 0x6a5a48 : 0x5a3c22, () => 0);
    // 店の看板・自販機・ポスター
    for (const o of S) if (o.kind === "house" && Math.abs(o.y0 - 2.3) < .02) { const ax = o.w > o.d; for (const f of ax ? ["pz", "nz"] : ["px", "nx"]) { const n = N6[f], x = o.x + n[0] * o.w / 2, z = o.z + n[2] * o.d / 2, rf = S.find(q => q.kind === "roof2" && Math.abs(q.x - o.x) <= q.w / 2 && Math.abs(q.z - o.z) <= q.d / 2); if (!rf) continue; const outw = n[0] ? n[0] * (o.x - rf.x) > 0 : n[2] * (o.z - rf.z) > 0; if (!outw) continue; const edge = ax ? Math.min(o.x - rf.x + rf.w / 2, rf.x + rf.w / 2 - o.x) : Math.min(o.z - rf.z + rf.d / 2, rf.z + rf.d / 2 - o.z); const w = Math.min(3.2, edge * 2 - .1); this.decal("town", "s" + (si++ % 6), f, x, 3.14, z, w, w * 60 / 340 * 1.02, { off: .05 }); } }
    for (const o of S) if (o.kind === "house" && !(o.y0 > .1) && o.h > 2.9) { const ax = o.w > o.d, L = ax ? o.w : o.d; if (L < 1.7) continue; for (const f of ax ? ["pz", "nz"] : ["px", "nx"]) { const n = N6[f], x = o.x + n[0] * o.w / 2, z = o.z + n[2] * o.d / 2, k = Math.floor(R() * 4); if (!this.clear(f, x, 1.1, z, 1.3, 2, .9)) continue; if (k === 0) this.decal("town", "vend", f, x, .96, z, .98, 1.86, { off: .04 }); else if (k < 3) this.decal("town", "post" + (k - 1), f, x, 1.6, z, .6, .82); else this.decal("town", "w" + Math.floor(R() * 4), f, x, 1.7, z, 1.6, 1.12); } }
    this.fence("block", [.9, .89, .87], 0x9a9488); for (const [f, s, L] of [["pz", -1, AX], ["nz", 1, AX], ["px", -1, AZ], ["nx", 1, AZ]]) for (let u = -L + 3; u < L; u += 7.5) { const x = f[1] === "x" ? s * (AX - .3) : u, z = f[1] === "x" ? u : s * (AZ - .3), k = Math.floor(R() * 5), q = [["post0", .6, .82], ["post1", .6, .82], ["stop", .8, .78], ["mark", .7, .7], ["work", 1, .72]][k]; this.decal("town", q[0], f, x, 1.6, z, q[1], q[2], { off: .05 }); }
    // 電柱と電線（塀の外）
    const P = []; for (const s of [-1, 1]) { const row = []; for (let z = -AZ + 2; z <= AZ; z += (AZ * 2 - 4) / (rows + 1)) { const x = s * (AX + .8); this.trim(x - .13, x + .13, 0, 8.6, z - .13, z + .13, 0x8f8a80, "px nx pz nz py"); this.trim(x - .9, x + .9, 7.7, 7.8, z - .05, z + .05, 0x6a665e); this.trim(x - .25, x + .25, 6.6, 7.3, z - .2, z + .2, 0x9aa09a); row.push([x, z]); } P.push(row); }
    for (const row of P) for (let i = 0; i < row.length - 1; i++) for (const q of [-.8, 0, .8]) this.wire(row[i][0] + q, 7.8, row[i][1], row[i + 1][0] + q, 7.8, row[i + 1][1]); P[0].forEach((p, i) => { if (i % 2) this.wire(p[0], 7.4, p[1], P[1][i][0], 7.4, P[1][i][1]); });
    this.homes(26, 5.5); for (let k = -AZ; k < AZ; k += 9) for (const s of [-1, 1]) if (R() < .7) this.tree(s * (AX + 3.4), k + R() * 3, 5 + R() * 2);
  }
  wire(x0, y0, z0, x1, y1, z1) { const n = 6, L = Math.hypot(x1 - x0, z1 - z0); let p = null; for (let i = 0; i <= n; i++) { const t = i / n, q = [x0 + (x1 - x0) * t, y0 - Math.sin(t * Math.PI) * L * .035, z0 + (z1 - z0) * t]; if (p) { const b = this.bat("^steel"), k = b.c, c = [.2, .18, .17], a = [.4, .4, .4]; for (const [v, e] of [[p, -.012], [q, -.012], [q, .012], [p, .012]]) b.v(v[0], v[1] + e, v[2], N6.py, 0, 0, c, a); b.i.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 2, k + 1, k, k + 3, k + 2); } p = q; } }
  windows(o, bal) {   // ビルの窓・入口・室外機
    const R = this.R; for (const f of ["px", "nx", "pz", "nz"]) { const n = N6[f], w = f[1] === "x" ? o.d : o.w, x = o.x + n[0] * o.w / 2, z = o.z + n[2] * o.d / 2, m = Math.floor((w - .5) / 1.95), fl = Math.floor((o.h - .6) / 2.7); if (n[0] ? Math.abs(x) > 12.8 : false) { /* 外の細い道のがわも同じ */ }
      for (let j = 0; j < fl; j++) for (let i = 0; i < m; i++) { const u = (i - (m - 1) / 2) * 1.95, y = 1.55 + j * 2.7, X = x + RT[f][0] * u, Z = z + RT[f][2] * u; if (j === 0 && i === 0) { this.decal("town", "ent", f, X, 1.03, Z, 1.1, 2.02, { off: .03 }); continue; } this.decal("town", "w" + (R() < .22 ? 1 : Math.floor(R() * 4)), f, X, y + .1, Z, 1.55, 1.08, { off: .03 }); if (bal && j > 0 && f === (o.z < 0 ? "pz" : "nz")) continue; if (j > 0 && R() < .3) this.decal("town", "ac", f, X + RT[f][0] * .3, y - .78, Z + RT[f][2] * .3, .78, .46, { off: .04 }); }
      if (bal) for (let j = 1; j < fl; j++) this.trim(...(n[0] ? [x + Math.min(0, n[0] * .05), x + Math.max(0, n[0] * .05)] : [x - w / 2, x + w / 2]), .42 + j * 2.7, .6 + j * 2.7, ...(n[0] ? [z - w / 2, z + w / 2] : [z + Math.min(0, n[2] * .05), z + Math.max(0, n[2] * .05)]), 0xc4b89e, f + " py ny"); }
  }
  pipes(o) {   // 土管: 横は丸みのある明暗、はしは丸い穴
    const ax = o.w > o.d, L = ax ? o.w : o.d, x0 = o.x - o.w / 2, x1 = o.x + o.w / 2, z0 = o.z - o.d / 2, z1 = o.z + o.d / 2, H = o.h, n = 2, t = tile("conc"); const strip = (f, O, R, T, len, up) => { for (let k = 0; k < n; k++) for (let i = 0; i < 6; i++) { const a = i / 6, b = (i + 1) / 6, sh = v => .34 + .66 * Math.sin(Math.PI * Math.min(1, Math.max(0, v * .86 + .07))) * (up ? 1 : .55 + .45 * v), h = len / n; for (const [p, q] of [[a, b]]) { const c0 = sh(p), c1 = sh(q), m = (c0 + c1) / 2; this.grid("conc", f, [O[0] + T[0] * (k + p) * h, O[1] + T[1] * (k + p) * h, O[2] + T[2] * (k + p) * h], R, T, [0, L], [0, h * (q - p)], (x, y, z, u, v) => [u / t.mw, (v + p) / t.mh + .1], [m, m * .97, m * .9]); } } };
    if (ax) { strip("pz", [x0, 0, z1], [1, 0, 0], [0, 1, 0], H); strip("nz", [x1, 0, z0], [-1, 0, 0], [0, 1, 0], H); strip("py", [x0, H, z1], [1, 0, 0], [0, 0, -1], o.d, 1); } else { strip("px", [x1, 0, z1], [0, 0, -1], [0, 1, 0], H); strip("nx", [x0, 0, z0], [0, 0, 1], [0, 1, 0], H); strip("py", [x1, H, z1], [0, 0, -1], [-1, 0, 0], o.w, 1); }
    for (const f of ax ? ["px", "nx"] : ["pz", "nz"]) { this.side("conc", o, f, { tint: [.3, .27, .23] }); const n6 = N6[f]; for (const i of [-.5, .5]) for (const j of [.5, 1.5]) this.decal("town", "pipe", f, o.x + n6[0] * o.w / 2 + RT[f][0] * i * .6, j * .6, o.z + n6[2] * o.d / 2 + RT[f][2] * i * .6, .59, .59); }
  }
  van(o) {   // 配達のワゴン車（箱の形のまま、面いっぱいに絵を貼る）
    const ax = o.w > o.d, x0 = o.x - o.w / 2, x1 = o.x + o.w / 2, z0 = o.z - o.d / 2, z1 = o.z + o.d / 2, c = [[1, 1, 1], [.98, .82, .5], [.72, .86, .96], [.98, .66, .56]][Math.abs(Math.round(o.x * 7 + o.z * 3)) % 4], H = o.h, dir = o.z > 0 ? 1 : 0;
    const d = (nm, f, x, z, w, flip) => this.decal("town", nm, f, x, H / 2, z, w, H, { tint: c, flip, off: .004 }); this.side("steel", o, "px", { tint: c }); this.side("steel", o, "nx", { tint: c }); this.side("steel", o, "pz", { tint: c }); this.side("steel", o, "nz", { tint: c }); this.flat("steel", x0, x1, z0, z1, H, { tint: c });
    if (ax) { d("van", "pz", o.x, z1, 4, dir); d("van", "nz", o.x, z0, 4, !dir); d(dir ? "vanf" : "vanr", "px", x1, o.z, 1.8); d(dir ? "vanr" : "vanf", "nx", x0, o.z, 1.8); } else { d("van", "px", x1, o.z, 4, dir); d("van", "nx", x0, o.z, 4, !dir); d(dir ? "vanr" : "vanf", "pz", o.x, z1, 1.8); d(dir ? "vanf" : "vanr", "nz", o.x, z0, 1.8); }
    // 屋根のみぞ
    for (let i = -2; i <= 2; i++) ax ? this.trim(x0 + .5, x1 - .5, H, H + .02, o.z + i * .3 - .03, o.z + i * .3 + .03, c.map(v => v * .86), "px nx pz nz py") : this.trim(o.x + i * .3 - .03, o.x + i * .3 + .03, H, H + .02, z0 + .5, z1 - .5, c.map(v => v * .86), "px nx pz nz py");
  }
  cornerPosts(o) { const e = .015, t = .09, y = o.y0 || 0; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = o.x + sx * o.w / 2, z = o.z + sz * o.d / 2; this.trim(Math.min(x + sx * e, x - sx * t), Math.max(x + sx * e, x - sx * t), y, o.h, Math.min(z + sz * e, z - sz * t), Math.max(z + sz * e, z - sz * t), 0x9a6c3e, (sx > 0 ? "px" : "nx") + (sz > 0 ? " pz" : " nz")); } this.rim(o, 0x9a6c3e, .09); }
  scaffold(o) {   // 足場のパイプ（面にそわせる）
    const x0 = o.x - o.w / 2, x1 = o.x + o.w / 2, z0 = o.z - o.d / 2, z1 = o.z + o.d / 2, e = .04, c = 0xb4b2a8; this.rim(o, 0xd8a62c, .1); for (const x of [x0, x1]) for (const z of [z0, z1]) this.trim(x - e, x + e, 0, o.h, z - e, z + e, c, "px nx pz nz"); for (let y = 1.3; y < o.h; y += 1.3) { this.trim(x0, x1, y - .025, y + .025, z0 - .03, z0, c, "nz py"); this.trim(x0, x1, y - .025, y + .025, z1, z1 + .03, c, "pz py"); this.trim(x0 - .03, x0, y - .025, y + .025, z0, z1, c, "nx py"); this.trim(x1, x1 + .03, y - .025, y + .025, z0, z1, c, "px py"); }
    if (this.clear("px", x1, 1.3, o.z, 1, .8, .5)) this.decal("town", "work", "px", x1, 1.5, o.z, 1.3, .94, { off: .05 }); if (this.clear("nx", x0, 1.3, o.z, 1, .8, .5)) this.decal("town", "work", "nx", x0, 1.5, o.z, 1.3, .94, { off: .05 });
  }
  // 人の足もとの明るさ（向き py の明るさを返す。0〜1 の平方根のまま）
  light(x, y, z, out) { return this.amb.at(x, y, z, "py", out); }
}
export { THREE as T3, rng };

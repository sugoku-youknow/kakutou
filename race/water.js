// 水の絵（v=22）: 水面・中身のつまった池・流れる帯・滝・水門の出水・大波。動きの計算は gim3.js
import * as THREE from "three";
import { Bag, M4, sph } from "./scene.js";
import { rgt } from "./sim.js";
import { TAU, D2, sm, rn, M, S, HID } from "./parts4.js";
export const UT = { value: 0 };
const NOISE = `uniform float uT; varying vec3 vW;
 float hh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
 float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }\n`;
// flow = 流れの速さ（形に fl = [横, 道のり] が要る）、hw = 流れの横はばの半分（ふちに泡）、edge = [はば, 長さ]（池のふちに泡）、wavy = 水面のゆれ
export function waterMat(o = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: (o.op ?? 0.86) < 1, opacity: o.op ?? 0.86, side: D2, depthWrite: o.dw ?? true, emissive: o.em ?? 0x0a3a52 }), f = v => Number(v).toFixed(3), K = f(o.k ?? 1), F = o.flow || 0, E2 = o.edge, hw = o.hw || 0;
  m.onBeforeCompile = s => {
    s.uniforms.uT = UT;
    s.vertexShader = (F ? "attribute vec2 fl; varying vec2 vF;\n" : "") + "uniform float uT; varying vec3 vW; varying vec2 vL;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vL = position.xz;" + (o.wavy ? ` transformed.y += (sin(position.x * 0.9 + uT * 1.7) + sin(position.z * 1.15 - uT * 1.35 + position.x * 0.4)) * ${f(o.wavy)};` : "")).replace("#include <project_vertex>", "#include <project_vertex>\n vec4 wq = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n wq = instanceMatrix * wq;\n#endif\n vW = (modelMatrix * wq).xyz;" + (F ? " vF = fl;" : ""));
    s.fragmentShader = NOISE + "varying vec2 vL;" + (F ? "varying vec2 vF;" : "") + "\n" + s.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n vec3 VV = normalize(cameraPosition - vW); float fr = pow(1.0 - min(1.0, abs(VV.y)), 3.0);\n" + (F ? `
 vec2 q = vec2(vF.x * 1.15, vF.y * 0.30 - uT * ${f(F * 0.42)}); float a = vn(q * vec2(1.6, 1.0) + 3.0), b = vn(q * vec2(3.4, 1.7) + 9.0), n = a * 0.6 + b * 0.4;
 float hi = smoothstep(0.55, 0.60, n), lo = 1.0 - smoothstep(0.34, 0.40, n), wh = smoothstep(0.66, 0.70, n);
 diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + hi * 0.12 - lo * 0.14), vec3(0.95, 0.995, 1.0), wh * 0.85);
 ${hw ? `float ed = ${f(hw)} - abs(vF.x), fo = smoothstep(0.0, 0.10, 0.26 + 0.42 * vn(vec2(vF.x * 2.0, vF.y * 1.3 - uT * ${f(F * 0.8)})) - ed); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 1.0, 1.0), fo); diffuseColor.a = mix(diffuseColor.a, 1.0, fo);` : ""}
 diffuseColor.a = mix(diffuseColor.a, 1.0, max(wh, fr * 0.6));` : `
 vec2 q = vW.xz * ${K}; vec2 wv = vec2(vn(q * 0.35 + uT * 0.13), vn(q * 0.35 + 7.0 - uT * 0.11)) - 0.5;
 float a = vn(q * 0.55 + wv * 1.8 + vec2(uT * 0.17, -uT * 0.12)), b = vn(q * 1.2 - wv * 1.3 + vec2(-uT * 0.22, uT * 0.18)), n = a * 0.62 + b * 0.38;
 float hi = smoothstep(0.555, 0.585, n), lo = 1.0 - smoothstep(0.37, 0.40, n), ln = smoothstep(0.026, 0.010, abs(n - 0.60)) * smoothstep(0.44, 0.60, vn(q * 0.19 + 3.0 + uT * 0.03)), gl = smoothstep(0.80, 0.86, vn(q * 2.6 + vec2(uT * 0.8, -uT * 0.6)) * (0.55 + 0.6 * vn(q * 0.8 - uT * 0.3)));
 diffuseColor.rgb *= 1.0 + hi * 0.11 - lo * 0.12; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.94, 1.0), fr * 0.42); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 1.0, 1.0), max(ln * 0.85, gl)); diffuseColor.a = mix(diffuseColor.a, 1.0, max(max(ln, gl), fr * 0.85));
 ${E2 ? `vec2 ee = vec2(${f(E2[0] / 2)}, ${f(E2[1] / 2)}) - abs(vL); float ed = min(ee.x, ee.y), nn = vn(vW.xz * 1.5 + vec2(uT * 0.4, -uT * 0.3)), fo = max(smoothstep(0.0, 0.08, 0.16 + 0.34 * nn - ed), smoothstep(0.07, 0.03, abs(ed - 0.62 - 0.4 * nn)) * 0.75); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 1.0, 1.0), fo); diffuseColor.a = mix(diffuseColor.a, 1.0, fo);` : ""}`));
  };
  m.customProgramCacheKey = () => ["wat2", K, F, hw, E2 || "", o.wavy || 0].join("_"); return m;
}
const geoOf = (p, col, fl, ix) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); if (fl) g.setAttribute("fl", new THREE.Float32BufferAttribute(fl, 2)); if (ix) g.setIndex(ix); g.computeVertexNormals(); return g; };
// 道にそった、まん中がもり上がった水の帯。両はしは床の下まで下ろすので、横から見ても すき間がない。J = [x,y,z,向き]
export function ribbonW(J, w, c, h = 0.05, up = 0.2, dn = 0.35) {
  const p = [], f = [], col = [], ix = [], k = new THREE.Color(c), k1 = new THREE.Color(c).multiplyScalar(0.72), N = 8, P = []; let d = 0;
  for (let i = 0; i < J.length; i++) { const A = J[i], B = J[Math.min(i + 1, J.length - 1)], l = i + 1 < J.length ? Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) : 0, n = i + 1 < J.length ? 2 : 1; for (let j = 0; j < n; j++) { const e = j / n; P.push([A[0] + (B[0] - A[0]) * e, A[1] + (B[1] - A[1]) * e, A[2] + (B[2] - A[2]) * e, A[3] + (B[3] - A[3]) * e, d + l * e]); } d += l; }
  P.forEach(([x, y, z, a, s], i) => { const r = rgt(a); for (let j = 0; j <= N + 2; j++) { const skirt = j === 0 || j === N + 2, u = skirt ? (j ? 1 : -1) : (j - 1) / N * 2 - 1, yy = skirt ? -dn : h + up * Math.sqrt(Math.max(0, 1 - u * u)); p.push(x + r[0] * u * w / 2, y + yy, z + r[1] * u * w / 2); f.push(u * w / 2, s); (skirt ? k1 : k).toArray(col, col.length); } if (i) { const m = N + 3, a0 = (i - 1) * m, b0 = i * m; for (let j = 0; j < N + 2; j++) ix.push(a0 + j, b0 + j, b0 + j + 1, a0 + j, b0 + j + 1, a0 + j + 1); } });
  return geoOf(p, col, f, ix);
}
// 池: 水面（ふちに泡・ゆれる）と、横から見える水の側面（下ほど濃い）。返り値.set(水面の高さ)
export function pool(par, w, o = {}) {
  const G = new THREE.Group(), top = new THREE.Mesh(new Bag().add(new THREE.PlaneGeometry(w.w, w.len, Math.round(w.w / 1.3), Math.round(w.len / 1.3)).rotateX(-Math.PI / 2), o.c ?? 0x35a9e2).geo(), waterMat({ op: o.op ?? 0.84, em: o.em, edge: [w.w, w.len], wavy: 0.035 })), c0 = new THREE.Color(o.c ?? 0x35a9e2).multiplyScalar(0.92), c1 = new THREE.Color(o.deep ?? 0x0f4f86), p = [], col = [];
  for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) { const X = w.w / 2 - 0.015, Z = w.len / 2 - 0.015, A = [b[0] * X, b[1] * Z], B = [a[0] * X, a[1] * Z]; for (const [q, y] of [[A, 0], [B, 0], [B, 1], [A, 0], [B, 1], [A, 1]]) { p.push(q[0], y, q[1]); (y ? c0 : c1).toArray(col, col.length); } }
  const side = new THREE.Mesh(geoOf(p, col), new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.88, emissive: o.em ?? 0x0a3a52, depthWrite: false })); top.renderOrder = 3; side.renderOrder = 2; top.receiveShadow = true; G.add(side, top); par.add(G);
  const f = [Math.sin(w.a), Math.cos(w.a)]; G.position.set(w.x + f[0] * w.len / 2, 0, w.z + f[1] * w.len / 2); G.rotation.y = w.a;
  return { G, top, set(y) { top.position.y = y; side.position.y = w.bot + 0.02; const h = Math.max(0.01, y - w.bot - 0.03); side.scale.y = h; side.visible = h > 0.06; G.visible = y > w.bot + 0.03; } };
}
// 水門から出る水: 門の所で高く、先へ行くほど低い、ふくらんだ流れ（-z へ流れる。長さ 6.4）
export function rushGeo() { const p = [], f = [], col = [], ix = [], nu = 10, nv = 16, L = 6.4, A = new THREE.Color(0x3fa9e4), B = new THREE.Color(0xa5e6fb), c = new THREE.Color(); for (let i = 0; i <= nv; i++) { const v = i / nv, d = v * L, h = (0.14 + 0.86 * Math.exp(-d * 0.62) + 0.16 * Math.exp(-((d - 5.5) ** 2) * 2)) * (v > 0.93 ? (1 - v) / 0.07 : 1), hw = 1.72 + v * 0.5; for (let j = 0; j <= nu; j++) { const u = j / nu * 2 - 1; p.push(u * hw, h * Math.sqrt(Math.max(0, 1 - u ** 4)) - 0.02, -d); f.push(u * 1.75, d); c.copy(A).lerp(B, v * 0.8 + u * u * 0.2).toArray(col, col.length); if (i && j) { const m = nu + 1, a = (i - 1) * m + j - 1, b = i * m + j - 1; ix.push(a, a + 1, b + 1, a, b + 1, b); } } } return geoOf(p, col, f, ix); }

// 大波: 道の上の部分と、湖の上の部分（低くなりながら沖へのびる）。side = 湖の側（+1 / -1）
const OUT = [[-6.4, 0], [-5.1, 0.2], [-3.9, 0.55], [-2.8, 1.02], [-1.8, 1.5], [-0.9, 1.88], [0, 2.1], [0.8, 2.12], [1.4, 1.92], [1.8, 1.55], [1.96, 1.2]], INN = [[1.72, 1.28], [1.42, 1.5], [1, 1.5], [0.62, 1.25], [0.42, 0.9], [0.44, 0.52], [0.78, 0.2], [1.5, 0]], CO = [0x2f8fd2, 0x359bdb, 0x3ca7e2, 0x4ab5ea, 0x5fc4f0, 0x7ad3f5, 0x9ee4fa, 0xd4f5fe, 0xffffff, 0xffffff, 0xffffff], CI = [0xffffff, 0xd4f5fe, 0x7fd2f4, 0x45aee4, 0x2487c8, 0x1a72b4, 0x2f93d2, 0x8fdcf8];
export class Wave {
  constructor(par, w, side) {
    this.g = new THREE.Group(); par.add(this.g); this.w = w; const mt = waterMat({ op: 1, flow: 4.4, em: 0x0c3f5c });
    // 1つの形: u0〜u1 の間を n こに分け、高さを hk(u)、前へのふくらみを bz(u) でかえる
    const make = (u0, u1, n, hk, bz, y0, caps) => { const g = new THREE.Group(), m = OUT.length + INN.length, p = [], f = [], col = [], ix = [], c = new THREE.Color(); for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n, h = hk(u), z0 = bz(u); let s = 0; [...OUT, ...INN].forEach(([z, y], j, L) => { if (j) s += (j < OUT.length ? 1 : -1) * Math.hypot(z - L[j - 1][0], y - L[j - 1][1]); p.push(u, y > 0.01 ? y * h : y0, z * (0.5 + 0.5 * h) + z0 * Math.min(1, y)); f.push(u, s * 2.2); c.setHex([...CO, ...CI][j]).toArray(col, col.length); if (i && j) { const a = (i - 1) * m + j - 1, b = i * m + j - 1; ix.push(a, b, b + 1, a, b + 1, a + 1); } }); }
      const k = new THREE.Mesh(geoOf(p, col, f, ix), mt); k.castShadow = true; g.add(k);
      // 横から見た切り口: 中身のつまった、波の形
      for (const u of caps) { const h = hk(u), sh = new THREE.Shape(), z0 = bz(u); [...OUT, ...INN].forEach(([z, y], j) => sh[j ? "lineTo" : "moveTo"](z * (0.5 + 0.5 * h) + z0 * Math.min(1, y), y > 0.01 ? y * h : y0)); const b = new Bag().add(new THREE.ShapeGeometry(sh).rotateY(-Math.PI / 2), 0x3a9fdc, M4(u, 0, 0)), q = OUT.map(([z, y]) => new THREE.Vector3(u, Math.max(0.06, y * h) - 0.03, z * (0.5 + 0.5 * h) + z0 * Math.min(1, y))); b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q), 26, 0.09, 6), 0xf4fdff); const q2 = OUT.slice(1, 9).map(([z, y]) => new THREE.Vector3(u, Math.max(0.05, y * h * 0.62), z * 0.8 * (0.5 + 0.5 * h) + z0 * 0.6)); b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q2), 20, 0.05, 5), 0x8fdcf8); g.add(new THREE.Mesh(b.geo(), new THREE.MeshLambertMaterial({ vertexColors: true, side: D2, emissive: 0x0c3f5c }))); }
      this.g.add(g); return g; };
    const H = w / 2, var1 = u => 1 + 0.06 * Math.sin(u * 1.7 + 1) + 0.04 * Math.sin(u * 3.1), bul = u => 0.45 * (1 - (u / H) ** 2), far = u => { const e = (Math.abs(u) - H) / 17; return Math.max(0.1, (1 - e * e * 0.92) * (1 + 0.07 * Math.sin(u * 1.3))); };
    this.road = make(-H + 0.1, H - 0.1, 14, var1, bul, 0, [-H + 0.1, H - 0.1]); this.lake = make(side * (H + 0.45), side * (H + 17), 18, far, u => -((Math.abs(u) - H) ** 2) * 0.016, -0.95, [side * (H + 0.45)]);
    // 白い泡: 波がしら・足もと（道の上 / 湖の上）
    this.fo = []; const add = (n, f, road) => { for (let i = 0; i < n; i++) this.fo.push({ road, ...f(i, i / Math.max(1, n - 1)) }); };
    add(24, (i, e) => { const u = (e - 0.5) * (w - 0.5); return { u, y: 1.86 * var1(u), z: 1.25 + bul(u) + (i % 3) * 0.16, r: 0.27 + (i % 4) * 0.06 }; }, 1); add(20, (i, e) => { const u = (e - 0.5) * (w - 0.3); return { u, y: 0.14, z: 1.7 + (i % 3) * 0.2, r: 0.26 + (i % 3) * 0.08 }; }, 1); add(22, (i, e) => { const a = H + 0.7 + e * 13, u = side * a, h = far(u); return { u, y: 1.86 * h, z: 1.25 * (0.5 + 0.5 * h) - (a - H) ** 2 * 0.016 + (i % 2) * 0.15, r: (0.3 + (i % 3) * 0.07) * (0.5 + 0.5 * h) }; }, 0);
    this.fm = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x6f98a8 }), this.fo.length); this.fm.frustumCulled = false; this.fm.castShadow = false; this.g.add(this.fm);
    // 波のうしろ: 道にのこる、うすい泡の水
    this.tail = new THREE.Mesh(ribbonW(Array.from({ length: 12 }, (_, i) => [0, 0, i - 15, 0]), w - 0.4, 0x9fe2f9, 0.03, 0.05, 0.0), waterMat({ flow: 7, op: 0.62, dw: false, hw: (w - 0.4) / 2 })); this.g.add(this.tail);
  }
  // kr = 道の上の高さ、kl = 湖の上の高さ（0〜1）
  set(now, kr, kl) { const z = Math.sin(now * 8) * 0.025; this.road.visible = kr > 0.03; this.road.scale.y = Math.max(0.02, kr) * (1 + z); this.lake.visible = kl > 0.03; this.lake.scale.y = Math.max(0.02, kl) * (1 + z); this.tail.visible = kr > 0.5; this.fo.forEach((q, i) => { const k = q.road ? kr : kl; if (k < 0.1) { this.fm.setMatrixAt(i, HID); return; } const r = q.r * (0.8 + 0.25 * Math.sin(now * 7 + i * 1.9)) * Math.min(1, k * 1.4); M.makeScale(r, r * 0.9, r); M.setPosition(q.u + Math.sin(now * 3 + i) * 0.08, q.y * k + Math.sin(now * 9 + i * 2.3) * 0.09, q.z + Math.sin(now * 5 + i * 1.3) * 0.12); this.fm.setMatrixAt(i, M); }); this.fm.instanceMatrix.needsUpdate = true; }
}
void TAU; void sm; void rn; void S; void sph;

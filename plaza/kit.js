// 広場の形づくりの道具（色は頂点に持たせて、まとめて 1 つの形にする）
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
export const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => a - Math.round(a / TAU) * TAU, mix = (a, b, k) => a + (b - a) * k;
export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(v3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), typeof s === "number" ? v3(s, s, s) : v3(...s));
export class Bag {
  constructor() { this.l = []; this.n = 0; this.m = null; }
  // このあとに足す形を、まとめて動かす
  at(m) { this.m = m; return this; }
  add(g, c, m) { if (g.index) g = g.toNonIndexed(); if (m) g.applyMatrix4(m); if (this.m) g.applyMatrix4(this.m); this.l.push([g, new THREE.Color(c)]); this.n += g.attributes.position.count; return this; }
  geo() {
    const p = new Float32Array(this.n * 3), n = new Float32Array(this.n * 3), c = new Float32Array(this.n * 3); let o = 0;
    for (const [g, k] of this.l) { p.set(g.attributes.position.array, o * 3); n.set(g.attributes.normal.array, o * 3); const q = g.attributes.position.count; for (let i = 0; i < q; i++) { c[(o + i) * 3] = k.r; c[(o + i) * 3 + 1] = k.g; c[(o + i) * 3 + 2] = k.b; } o += q; }
    const G = new THREE.BufferGeometry(); G.setAttribute("position", new THREE.BufferAttribute(p, 3)); G.setAttribute("normal", new THREE.BufferAttribute(n, 3)); G.setAttribute("color", new THREE.BufferAttribute(c, 3)); this.l = []; return G;
  }
}
export const box = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2));
export const cyl = (r0, r1, h, s = 24, open) => new THREE.CylinderGeometry(r1, r0, h, s, 1, !!open);
export const sph = (r, w = 18, h = 12) => new THREE.SphereGeometry(r, w, h);
export const tor = (r, t, a = 8, b = 32, arc = TAU) => new THREE.TorusGeometry(r, t, a, b, arc);
export const lathe = (pts, s = 32) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), s);
export const rod = (a, b, r, s = 10) => { const A = v3(...a), B = v3(...b), g = cyl(r, r, A.distanceTo(B), s); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), B.clone().sub(A).normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return g; };
export const tube = (pts, r, seg = 40, s = 8, closed) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => v3(...p)), !!closed), seg, r, s, !!closed);
export const shape = pts => { const s = new THREE.Shape(); pts.forEach((p, i) => p.length === 2 ? (i ? s.lineTo(...p) : s.moveTo(...p)) : s.quadraticCurveTo(...p)); return s; };
export const ext = (s, depth, bevel = 0.02) => { const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 14 }); g.translate(0, 0, -depth / 2); return g; };
export const disc = (r, s = 48) => new THREE.CircleGeometry(r, s).rotateX(-Math.PI / 2);
export const ring = (a, b, s = 64) => new THREE.RingGeometry(a, b, s).rotateX(-Math.PI / 2);
export function canvasTex(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
export const FONT = '"M PLUS Rounded 1c","Hiragino Maru Gothic ProN","Yu Gothic UI",sans-serif';
// 決まった並びの乱数（だれの画面でも同じ景色になるように）
export const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

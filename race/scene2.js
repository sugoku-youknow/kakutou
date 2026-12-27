// 消える床の見た目・アイテムの見た目・頭の上の名前・表彰台
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { Bag, INK, v3, mat, lineMat, depthI, M4, cyl, sph, lathe, rod, Stage } from "./scene.js";
import { P, TILE, AREA_FLY, areaK } from "./sim.js"; import { goodsGeo } from "./goods3d.js"; const EMO = i => window.YkgEmote && window.YkgEmote.LIST[i] ? window.YkgEmote.LIST[i].ic : "";
const CREAM = 0xfff6e2, RED = 0xf0503c, YEL = 0xffcf33, BLUE = 0x3f9fe0, TAU = Math.PI * 2;
export const COLS = [0xf0503c, 0x3f9fe0, 0x35b36b, 0xffb21e, 0xa56be8, 0xff7fb0, 0x17b3b8, 0x8a6a4a];   // 人の色（名前の下の線・道のりの丸）
export const css = c => "#" + c.toString(16).padStart(6, "0");

// 角を落とした、ふくらんだクッション（1枚 60 三角形。何百枚も並べるので軽く）
function cushion(w, h, b) {
  const ring = (r, y) => { const k = r * 0.74, a = [[k, r], [r, k], [r, -k], [k, -r], [-k, -r], [-r, -k], [-r, k], [-k, r]]; return a.map(([x, z]) => [x, y, z]); }, R = [ring(w / 2 - b, 0), ring(w / 2, -b), ring(w / 2 - 0.02, -h + b * 0.6), ring(w / 2 - b, -h)], V = R.flat(), I = [];
  for (let k = 0; k < 3; k++) for (let i = 0; i < 8; i++) { const a = k * 8 + i, c = k * 8 + (i + 1) % 8; I.push(a, a + 8, c, c, a + 8, c + 8); } for (let i = 1; i < 7; i++) { I.push(0, i, i + 1); I.push(24, 24 + i + 1, 24 + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(V.flat(), 3)); g.setIndex(I); g.computeVertexNormals(); const n = g.attributes.normal; if (n.getY(0) < 0) { for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; g.setIndex(I); g.computeVertexNormals(); }
  // 上の面は平らに見えるように、上向きの面だけ別の頂点にする
  const f = g.toNonIndexed(), p = f.attributes.position, m = f.attributes.normal; for (let i = 0; i < p.count; i += 3) if (p.getY(i) === 0 && p.getY(i + 1) === 0 && p.getY(i + 2) === 0) for (let j = 0; j < 3; j++) m.setXYZ(i + j, 0, 1, 0); return f;
}
const FC = [[0xff8f7a, 0xffb19f], [0xffd257, 0xffe28d], [0x6fcfc0, 0x9be2d6], [0xa895f0, 0xc6b9f8]], WHITE = new THREE.Color(0xffffff), HOT = new THREE.Color(0xfff3c4);
export class FloorStage extends Stage {
  constructor(C, scene) {
    super({ ...C, pieces: [], start: null, goal: null, path: C.path, total: 60, cum: [0, 60], marks: [] }, scene); this.kind = "floor"; const N = 960, m = new THREE.MeshLambertMaterial({ color: 0xffffff }); this.til = new THREE.InstancedMesh(cushion(TILE.S - 0.07, 0.62, 0.17), m, N); this.til.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.til.receiveShadow = true; this.til.frustumCulled = false; for (let i = 0; i < N; i++) this.til.setColorAt(i, WHITE); this.g.add(this.til); this.c = new THREE.Color();
    // ばねの床: 緑の板と白い上矢印
    { const b = new Bag().add(cyl(0.72, 0.76, 0.14, 24), 0x35b36b, M4(0, 0.03, 0)), h = new THREE.Shape(); [[0, 0.55], [0.5, 0.02], [0.2, 0.02], [0.2, -0.5], [-0.2, -0.5], [-0.2, 0.02], [-0.5, 0.02]].forEach(([x, z], i) => h[i ? "lineTo" : "moveTo"](x, -z)); b.add(new THREE.ShapeGeometry(h).rotateX(-Math.PI / 2), 0xffffff, M4(0, 0.115, 0)); const g = b.geo(), k = this.sp = new THREE.InstancedMesh(g, mat({ side: THREE.DoubleSide }), 40), l = new THREE.InstancedMesh(g, lineMat(0.03), 40); l.instanceMatrix = k.instanceMatrix; k.frustumCulled = l.frustumCulled = false; this.sp2 = l; this.g.add(k, l); } this.reuse(C);
  }
  tramp(k) { this.bo.set(k, 1); }
  reuse(C) {
    if (!this.til) return; this.C = C; this.pico.fill(0); const n = C.coins.length; this.coinA.fill(0); this.coin.count = this.coin2.count = n; this.til.count = C.tiles.length; const M = new THREE.Matrix4(); this.sl = C.tiles.map((q, i) => i).filter(i => C.tiles[i].sp); this.sp.count = this.sp2.count = this.sl.length; this.bo = new Map(); this.busy = new Set(); this.gone = new Uint8Array(C.tiles.length);
    C.tiles.forEach((q, i) => { M.makeTranslation(q.x, q.y, q.z); this.til.setMatrixAt(i, M); this.til.setColorAt(i, this.c.set(FC[q.L][(q.i + (q.j & 1 ? 1 : 0) + q.j * 2 & 3) === 0 ? 1 : 0])); }); this.til.instanceMatrix.needsUpdate = this.til.instanceColor.needsUpdate = true;
  }
  update(t, now, dt, got) {
    super.update(t, now, dt, got); const C = this.C, M = this._m, S = this._s; let ch = false;
    C.van.forEach((v, i) => { if (v === Infinity || this.gone[i]) return; const q = C.tiles[i], e = t - (v - P.VAN); if (e < 0) return; ch = true; const a = e / P.VAN, f = Math.max(0, e - P.VAN);
      if (f > 0.5) { this.gone[i] = 1; M.makeScale(0, 0, 0); M.setPosition(0, -999, 0); this.til.setMatrixAt(i, M); return; }
      const s = f ? Math.max(0.01, 1 - f * 1.5) : 1, sh = f ? 0 : Math.sin(now * 60 + i) * 0.035 * a; M.makeScale(s, s, s); M.setPosition(q.x + sh, q.y - Math.min(0.13, e * 1.6) - 11 * f * f, q.z + sh); this.til.setMatrixAt(i, M);
      this.c.set(FC[q.L][0]).lerp(Math.sin(e * (18 + 26 * a)) > 0 ? WHITE : HOT, Math.min(1, 0.35 + a * 0.65)); this.til.setColorAt(i, this.c); });
    this.sl.forEach((k, i) => { const q = C.tiles[k], v = C.van[k], e = v === Infinity ? -1 : t - (v - P.VAN), f = Math.max(0, e - P.VAN), b = Math.max(0, (this.bo.get(k) || 0) - dt * 2), s = this.gone[k] || f > 0.4 ? 1e-5 : 1 - f * 1.5; this.bo.set(k, b); M.makeScale(s, s, s); M.setPosition(q.x, q.y - (e > 0 ? Math.min(0.13, e * 1.6) : 0) - 11 * f * f + Math.abs(Math.sin(now * 3 + i)) * 0.05 + Math.sin(b * 12) * b * 0.3, q.z); this.sp.setMatrixAt(i, M); }); this.sp.instanceMatrix.needsUpdate = true;
    if (ch) this.til.instanceMatrix.needsUpdate = this.til.instanceColor.needsUpdate = true;
  }
}

// ---------- 置いた物・頭の上の物 ----------
const pair = (g, w = 0.03) => { const G = new THREE.Group(), a = new THREE.Mesh(g, pair.m || (pair.m = mat())), b = new THREE.Mesh(g, pair.l[w] || (pair.l[w] = lineMat(w))); a.castShadow = true; G.add(a, b); return G; }; pair.l = {};
const geoBanana = () => { const b = new Bag(), up = 0.34; b.add(sph(0.12, 10, 8), 0x8a6a2a, M4(0, up + 0.1, 0)); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + 0.4, d = k => [Math.sin(a) * k, Math.cos(a) * k], c = new THREE.CatmullRomCurve3([[0.02, up + 0.04], [0.2, up - 0.02], [0.4, 0.13], [0.62, 0.05]].map(([k, y]) => v3(d(k)[0], y, d(k)[1]))), g = new THREE.TubeGeometry(c, 7, 0.1, 7); b.add(g, i % 2 ? 0xffd93b : 0xffe562); b.add(sph(0.1, 8, 6), 0x8a6a2a, M4(d(0.62)[0], 0.05, d(0.62)[1]).scale(v3(0.8, 0.6, 0.8))); } return b.geo(); };
const geoBall = () => { const b = new Bag(); for (const [x, y, z, c] of [[0, 1.0, 0, RED], [-0.44, 0.78, 0.12, YEL], [0.44, 0.78, -0.1, BLUE]]) { b.add(sph(0.36, 16, 12), c, M4(x, y, z).scale(v3(1, 1.15, 1))); b.add(rod([x, y - 0.4, z], [0, 0, 0], 0.012, 4), INK); } return b.geo(); };
// 広がった所: ねばねば（はちみつの水たまり）・つるつる（あわ / 油 / 氷）・けむり。半径 1 で作って、広がりぐあいで大きくする
const splat = (n, k, seed, h) => { const s = new THREE.Shape(), P = 40; for (let i = 0; i <= P; i++) { const a = i / P * TAU, r = 1 - k + k * (0.5 + 0.5 * Math.sin(a * n + seed)) * (0.7 + 0.3 * Math.sin(a * 2 + seed)); s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.03, bevelThickness: h * 0.6, bevelSegments: 2, curveSegments: 1 }).rotateX(-Math.PI / 2); };
const AREA = {
  stk: lv => { const b = new Bag(), c = [0, 0x8fd06a, 0xf5a52b, 0xffc928][lv]; b.add(splat(6, 0.3, lv, 0.03), c); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.2 + (i * 37 % 60) / 100; b.add(sph(0.07 + (i % 3) * 0.03, 10, 6).scale(1, 0.5, 1), lv === 1 ? 0xc6ee9a : 0xffe08a, M4(Math.sin(a) * r, 0.05, Math.cos(a) * r)); } return b; },
  slp: lv => { const b = new Bag(); b.add(splat(lv === 3 ? 7 : 4, lv === 3 ? 0.22 : 0.16, lv * 2, 0.02), [0, 0xc9ecff, 0x55506a, 0xbfeaff][lv]); for (let i = 0; i < 12; i++) { const a = i * 2.4, r = 0.15 + (i * 41 % 66) / 100; if (lv === 1) b.add(sph(0.06 + (i % 4) * 0.025, 10, 8), i % 2 ? 0xffffff : 0xe6f7ff, M4(Math.sin(a) * r, 0.06, Math.cos(a) * r)); else if (i < 6) b.add(new THREE.PlaneGeometry(0.34, 0.05).rotateX(-Math.PI / 2), lv === 2 ? [0xb9a8f2, 0x8fdcc4, 0xff9fc4][i % 3] : 0xffffff, M4(Math.sin(a) * r, 0.055, Math.cos(a) * r, 0, 0.6)); } return b; },
};
const smokeM = {}, SM = [0, 0xf2f4f7, 0xc3cad6, 0xaebc5e];
export class Props {
  constructor(scene) { this.scene = scene; this.g = new THREE.Group(); scene.add(this.g); this.G = {}; this.ban = new Map(); this.ar = new Map(); this.top = new Map(); }
  geo(k) { return this.G[k] || (this.G[k] = k === "ban" ? geoBanana() : k === "bal" ? geoBall() : AREA[k.slice(0, 3)] ? AREA[k.slice(0, 3)](+k[3]).geo() : goodsGeo(k)); }
  // 初めて出る瞬間に引っかからないように、読みこみ中に 1 度だけ見えない所で描いておく
  warm() { if (this.w0) return; this.w0 = new THREE.Group(); this.wn = 4; for (const k of ["ban", "bal", "mine1", "stk1", "slp1"]) this.w0.add(pair(this.geo(k), 0.025)); this.w0.add(this.smoke(1), this.bubble()); for (let i = 1; EMO(i); i++) this.w0.add(this.emo(i)); this.w0.traverse(o => o.frustumCulled = false); this.w0.position.y = -80; this.g.add(this.w0); }
  smoke(lv) { const n = 26, k = new THREE.InstancedMesh(smokeM.g || (smokeM.g = new THREE.SphereGeometry(1, 14, 10)), smokeM[lv] || (smokeM[lv] = new THREE.MeshLambertMaterial({ color: SM[lv], emissive: SM[lv], emissiveIntensity: 0.28 })), n); k.frustumCulled = false; k.smoke = 1; return k; }
  bubble() { return new THREE.Mesh(smokeM.b || (smokeM.b = new THREE.SphereGeometry(1, 22, 16)), smokeM.bm || (smokeM.bm = new THREE.MeshLambertMaterial({ color: 0x9adcff, emissive: 0x3f7fb0, transparent: true, opacity: 0.26, depthWrite: false }))); }
  emo(i) { if (!smokeM["e" + i]) { const c = document.createElement("canvas"); c.width = c.height = 128; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const im = new Image(); im.onload = () => { const x = c.getContext("2d"); x.fillStyle = "#fffaf0"; x.strokeStyle = "#3b3029"; x.lineWidth = 7; x.lineJoin = "round"; x.beginPath(); x.roundRect(8, 6, 112, 100, 34); x.fill(); x.stroke(); x.beginPath(); x.moveTo(50, 103); x.lineTo(64, 122); x.lineTo(78, 103); x.fill(); x.stroke(); x.fillRect(51, 96, 26, 9); x.drawImage(im, 22, 14, 84, 84); t.needsUpdate = true; }; if (EMO(i)) im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(EMO(i).replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" ')); smokeM["e" + i] = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }); } const s = new THREE.Sprite(smokeM["e" + i]); s.center.set(0.5, 0); s.renderOrder = 6; return s; }
  sync(C, t, now) {
    if (this.wn && !--this.wn) this.g.remove(this.w0);
    { const m = this.ban, L = C.ban.filter(b => !(b.k >= 0 && C.van[b.k] <= t)); for (const [b, o] of m) if (!L.includes(b)) { this.g.remove(o); m.delete(b); } for (const b of L) { let o = m.get(b); if (!o) { o = pair(this.geo(b.mine ? "mine" + b.mine : "ban"), 0.025); o.position.set(b.x, b.y, b.z); o.rotation.y = b.a; this.g.add(o); m.set(b, o); } const s = Math.min(1, 0.3 + (t - b.t) * 5); o.scale.setScalar(b.mine ? s * 0.8 * (1 + Math.sin(now * 6) * 0.03) : s); } }
    const m = this.ar; for (const [a, o] of m) if (!C.area.includes(a) || t > a.T + AREA_FLY + a.dur) { this.g.remove(o.b, o.p); m.delete(a); }
    for (const a of C.area) { if (t > a.T + AREA_FLY + a.dur) continue; let o = m.get(a); if (!o) { o = { b: pair(goodsGeo(a.k + a.lv), 0.025) }; if (a.k === "smk") o.p = this.smoke(a.lv); else { o.p = new THREE.Mesh(this.geo(a.k + a.lv), a.k === "slp" ? pair.s || (pair.s = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0x8899aa })) : pair.m || (pair.m = mat())); o.p.receiveShadow = true; } this.g.add(o.b, o.p); m.set(a, o); }
      const e = (t - a.T) / AREA_FLY, k = areaK(a, t); o.b.visible = e < 1; o.p.visible = k > 0; if (e < 1) { const q = Math.max(0, e); o.b.position.set(a.fx + (a.x - a.fx) * q, a.fy + (a.y - a.fy) * q + Math.sin(q * Math.PI) * 1.6, a.fz + (a.z - a.fz) * q); o.b.rotation.set(q * 9, a.id.length, 0); o.b.scale.setScalar(0.6); }
      if (k > 0) { if (o.p.smoke) { const M = this.M || (this.M = new THREE.Matrix4()); for (let i = 0; i < 26; i++) { const w = i * 2.4 + Math.sin(now * 0.7 + i) * 0.2, r = Math.sqrt((i + 0.5) / 26) * a.r * 0.86, h = 0.3 + (i * 37 % 17) / 17 * 1.5 + Math.sin(now * 1.3 + i * 2) * 0.14, s = Math.max(1e-3, k * a.r * (0.24 + (i * 13 % 7) * 0.022)); M.makeScale(s, s * 0.9, s); M.setPosition(a.x + Math.sin(w) * r * k, a.y + h, a.z + Math.cos(w) * r * k); o.p.setMatrixAt(i, M); } o.p.instanceMatrix.needsUpdate = true; } else { const w = a.k === "stk" ? 1 + Math.sin(now * 5) * 0.012 : 1; o.p.position.set(a.x, a.y + 0.012, a.z); o.p.scale.set(a.r * k * w, 1, a.r * k / w); } } }
  }
  // 人の頭の上・まわり: 復活バルーン（bal）・シールドのあわ（shd）・エモートの絵（emo、v = 番号）
  over(id, k, on, x, y, z, now, v) { const key = id + k; let o = this.top.get(key); if (!on) { if (o) o.visible = false; return; } if (o && k === "emo" && o.v !== v) { this.g.remove(o); o = null; } if (!o) { o = k === "bal" ? pair(this.geo(k), 0.025) : k === "shd" ? this.bubble() : this.emo(v); o.v = v; o.t0 = now; this.g.add(o); this.top.set(key, o); } if (!o.visible) { o.visible = true; o.t0 = now; } o.position.set(x, y, z); if (k === "shd") o.scale.setScalar(0.92 + Math.sin(now * 3) * 0.02); if (k === "emo") { const e = Math.min(1, (now - o.t0) * 6), s = 0.86 * (e < 1 ? e * (2.1 - 1.1 * e) : 1 + Math.sin(now * 6) * 0.03); o.scale.set(s, s, 1); } }
  clear() { for (const o of this.ban.values()) this.g.remove(o); this.ban.clear(); for (const o of this.ar.values()) this.g.remove(o.b, o.p); this.ar.clear(); for (const o of this.top.values()) o.visible = false; }
}
// ---------- 頭の上の名前 ----------
export class Tag {
  constructor(scene, name, col, mine) { const c = document.createElement("canvas"), x = c.getContext("2d"), f = '900 40px "M PLUS Rounded 1c","Hiragino Maru Gothic ProN",sans-serif'; x.font = f; const s = mine ? "▼" : name, w = Math.ceil(x.measureText(s).width) + 30; c.width = w; c.height = 62; x.font = f; x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round"; x.lineWidth = 11; x.strokeStyle = "#3b3029"; x.strokeText(s, w / 2, 30); x.fillStyle = mine ? css(col) : "#fff"; x.fillText(s, w / 2, 30); if (!mine) { x.fillStyle = "#3b3029"; x.fillRect(12, 51, w - 24, 10); x.fillStyle = css(col); x.fillRect(14, 53, w - 28, 6); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.a = w / 62; this.s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); this.s.renderOrder = 5; this.s.center.set(0.5, 0); this.scene = scene; scene.add(this.s); }
  // 遠くても読めるように、離れるほど少し大きくする
  at(x, y, z, cam, on = true) { this.s.visible = on; if (!on) return; const d = Math.hypot(x - cam.position.x, y - cam.position.y, z - cam.position.z), h = 0.34 * Math.max(0.8, Math.min(3.4, d / 9)); this.s.position.set(x, y, z); this.s.scale.set(h * this.a, h, 1); this.s.material.opacity = d > 70 ? 0 : 1; }
  dispose() { this.scene.remove(this.s); this.s.material.map.dispose(); this.s.material.dispose(); }
}
// ---------- 表彰台（待合室の広場に出す） ----------
export const PODIUM = [[0, 1.5], [2.7, 1.0], [-2.7, 0.65], [-1.35, 0, 3], [1.35, 0, 3], [-4.05, 0, 3], [4.05, 0, 3], [0, 0, 4.2]];   // 横・高さ・手前へ
export function podium() { const g = new THREE.Group(), b = new Bag(), c = [YEL, 0xcfdbe6, 0xe0a070]; [0, 1, 2].forEach(i => { const [x, h] = PODIUM[i], r = new RoundedBoxGeometry(2.5, h, 2.2, 3, 0.18); r.translate(x, h / 2, 0); b.add(r, c[i]); }); const m = pair(b.geo(), 0.035); g.add(m); m.children[0].receiveShadow = true;
  [0, 1, 2].forEach(i => { const [x, h] = PODIUM[i], c = document.createElement("canvas"); c.width = c.height = 128; const q = c.getContext("2d"); q.font = '96px "Dela Gothic One",sans-serif'; q.textAlign = "center"; q.textBaseline = "middle"; q.lineWidth = 16; q.lineJoin = "round"; q.strokeStyle = "#3b3029"; q.strokeText(i + 1, 64, 70); q.fillStyle = "#fff"; q.fillText(i + 1, 64, 70); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = Math.min(0.95, h * 0.95), p = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: t, transparent: true })); p.position.set(x, h / 2, 1.13); g.add(p); }); return g; }

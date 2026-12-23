// 広場のキャラ 1 人分: 3D モデル（障害物レースと同じもの）・歩く／エモートの動き・足もとの影・ほかの人の位置のなめらかな補間
import * as THREE from "three";
import { build } from "../race/chars3d.js";
import { face } from "../race/face.js";
import { clamp, wrap } from "./kit.js";
const HP = Math.PI / 2, sm = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

// ---------- エモート ----------
const S = (d, c = "") => `<svg viewBox="0 0 48 48" fill="none" stroke="#3a2c4e" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" ${c}>${d}</svg>`;
const MAN = (body, extra = "") => S(`<circle cx="24" cy="13" r="6.500" fill="#ffd9a8"/>${body}${extra}`);
// n = 名前 / ms = 何ミリ秒で終わるか（0 = 動くまで続く） / ic = ボタンの絵 / bub = 頭の上に出す絵（face:h = 自分のキャラの笑い顔）
export const EMOTES = [null,
  { n: "やあ", ms: 2600, ic: S('<path d="M15 26V13.500a3 3 0 0 1 6 0V22M21 21V9.500a3 3 0 0 1 6 0V21M27 21.500V12a3 3 0 0 1 6 0v13M33 19.500a3 3 0 0 1 6 0V29c0 8-5 13-12 13-6 0-9-2.500-12-7l-5.500-8c-1.800-3 2-5.600 4.200-3.200L15 26" fill="#ffd9a8"/><path d="M8 12c-1.500-2-1.500-4-.5-6M41 11c1.300-1.600 1.500-3.500.7-5.400" stroke="#ff8f5a"/>') },
  { n: "やった", ms: 2600, ic: MAN('<path d="M24 20v11M24 23l-9-10M24 23l9-10M24 31l-6 10M24 31l6 10"/>', '<path d="M8 22l1.400 3 3 1.400-3 1.400L8 31l-1.400-3.200-3-1.400 3-1.400zM40 22l1.400 3 3 1.400-3 1.400L40 31l-1.400-3.200-3-1.400 3-1.400z" fill="#ffc83a" stroke-width="2"/>') },
  { n: "ダンス", ms: 0, ic: S('<path d="M18 35V11l20-4v24" /><ellipse cx="13" cy="35.500" rx="5.500" ry="4.500" fill="#ff8fb0"/><ellipse cx="33" cy="31.500" rx="5.500" ry="4.500" fill="#7cc8f2"/><path d="M18 18l20-4"/>') },
  { n: "おじぎ", ms: 2200, ic: S('<circle cx="13" cy="20" r="6.500" fill="#ffd9a8"/><path d="M19 23l13 2M32 25v17M24 24l-3 11"/><path d="M8 33l-3 4M14 35l-1.500 5" stroke="#7cc8f2"/>') },
  { n: "ねる", ms: 0, ic: S('<path d="M8 12h12L8 27h12M26 8h8l-8 10h8M27 28h12L27 42h12" stroke="#6b78c9"/>') },
  { n: "わらう", ms: 2600, face: "h" },
  { n: "なく", ms: 3000, face: "c" },
  { n: "すき", ms: 2600, ic: S('<path d="M24 40C9 29 6 20 11 13.500c4-5 10.500-3 13 2 2.500-5 9-7 13-2C42 20 39 29 24 40z" fill="#ff6f91"/><path d="M15 17c-1.500 2-1.300 4.200-.5 6" stroke="#fff" stroke-width="2.600"/>') },
];
// 体の動き（t = 始めてからの秒）。もとの「立っている」姿勢の上に重ねる
function emotePose(rig, e, t) {
  const B = rig.body, R = (n, x = 0, y = 0, z = 0) => rig.parts[n] && rig.parts[n].g.rotation.set(x, y, z), i = sm(t / 0.22);
  if (e === 1) { R("armR", -0.25 * i, 0, (2.25 + Math.sin(t * 11) * 0.42) * i); B.rotation.z = Math.sin(t * 5.5) * 0.05; }
  else if (e === 2) { const h = Math.abs(Math.sin(t * 7)); B.position.y = h * 0.42; B.scale.set(1.05 - h * 0.09, 0.92 + h * 0.13, 1.05 - h * 0.09); R("armL", 0, 0, -2.3 * i); R("armR", 0, 0, 2.3 * i); R("legL", -0.35 * h); R("legR", 0.35 * h); }
  else if (e === 3) { const s = Math.sin(t * 5.6), d = Math.sin(t * 11.2); B.position.set(s * 0.16, Math.abs(d) * 0.09, 0); B.rotation.set(0, s * 0.65, -s * 0.13); R("armL", -0.3, 0, -1.25 - d * 0.75); R("armR", -0.3, 0, 1.25 - d * 0.75); R("legL", Math.max(0, d) * 0.55); R("legR", Math.max(0, -d) * 0.55); R("head", 0, 0, s * 0.18); R("tail", 0, d * 0.5); }
  else if (e === 4) { const k = sm(t / 0.35) * (1 - sm((t - 1.5) / 0.45)); B.rotation.x = 0.62 * k; B.position.z = -0.12 * k; R("head", 0.4 * k); R("armL", 0.25 * k, 0, -0.1); R("armR", 0.25 * k, 0, 0.1); }
  else if (e === 5) { const k = sm(t / 0.45), b = Math.sin(t * 1.9) * 0.025; B.position.set(0, (0.42 + (rig.lift || 0)) * k, 0.5 * k); B.rotation.x = -1.46 * k; B.scale.set(1 + b, 1 - b, 1 + b * 1.6); R("armL", 0, 0, -0.35); R("armR", 0, 0, 0.35); }
  else if (e === 6) { const s = Math.abs(Math.sin(t * 13)); B.position.y = s * 0.07; B.rotation.x = -0.14 * i; B.scale.set(1 + s * 0.03, 1 - s * 0.04, 1 + s * 0.03); R("armL", -0.5 * i, 0, -0.5 * i); R("armR", -0.5 * i, 0, 0.5 * i); R("head", -0.12 * i); }
  else if (e === 7) { const s = Math.sin(t * 15) * 0.02; B.rotation.set(0.17 * i, 0, s); R("head", 0.32 * i, s * 2); R("armL", -1.9 * i, 0.35 * i, 0); R("armR", -1.9 * i, -0.35 * i, 0); }
  else if (e === 8) { const s = Math.sin(t * 4.4); B.rotation.z = s * 0.14; B.position.y = Math.abs(s) * 0.04; R("armL", -1.25 * i, 0.5 * i, 0); R("armR", -1.25 * i, -0.5 * i, 0); R("head", 0, 0, s * 0.12); }
}

const blob = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 6, 32, 32, 31); r.addColorStop(0, "rgba(38,18,46,.62)"); r.addColorStop(0.65, "rgba(38,18,46,.36)"); r.addColorStop(1, "rgba(38,18,46,0)"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
export class Actor {
  static async make(av, scene) { return new Actor(await build(av, face), av, scene); }
  constructor(rig, av, scene) {
    this.rig = rig; this.av = av; this.scene = scene; this.g = new THREE.Group(); this.g.add(rig.root); this.nodes = [rig.body, ...Object.values(rig.parts).map(p => p.g)]; this.snap = this.nodes.map(() => ({ q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1) }));
    this.lines = []; this.isFar = false; rig.root.traverse(o => { o.castShadow = false; if (o.isMesh && o.material.side === THREE.BackSide) this.lines.push(o); }); rig.pose("idle", 0, true); this.h = clamp(new THREE.Box3().setFromObject(rig.root).max.y, 1.1, 1.95);
    this.sh = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.35).rotateX(-HP), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false })); this.sh.position.y = 0.04; this.sh.renderOrder = 3; this.g.add(this.sh);
    this.k = ""; this.bl = 1; this.t = Math.random() * 3; this.et = 0; scene.add(this.g); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3();
  }
  // 遠くの人は、ふち取りを省いて軽くする
  far(v) { if (v !== this.isFar) { this.isFar = v; for (const l of this.lines) l.visible = !v; } }
  dispose() { this.scene.remove(this.g); this.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map && o.material.map !== blob) { o.material.map.dispose(); o.material.dispose(); } }); this.sh.material.dispose(); }
  // sp = 速さ / e = エモートの番号（0 = なし） / n = 同じエモートをもう一度したときに変わる数
  update(x, z, yaw, sp, e, n, dt) {
    this.g.position.set(x, 0, z); this.g.rotation.y = yaw; const run = sp > 0.55, k = run ? "run" : e ? "e" + e + "_" + n : "idle";
    if (k !== this.k) { this.nodes.forEach((o, i) => { const s = this.snap[i]; s.q.copy(o.quaternion); s.p.copy(o.position); s.s.copy(o.scale); }); this.bl = this.k ? 0 : 1; this.k = k; this.et = 0; }
    this.t += run ? dt * (0.3 + sp / 5.4 * 0.72) : dt; this.et += dt; this.bl = Math.min(1, this.bl + dt / 0.15); this.rig.pose(run ? "run" : "idle", this.t, true); if (!run && e) emotePose(this.rig, e, this.et);
    if (this.bl < 1) { const b = sm(this.bl); this.nodes.forEach((o, i) => { const s = this.snap[i]; this.q.copy(o.quaternion); o.quaternion.copy(s.q).slerp(this.q, b); this.v.copy(o.position); o.position.lerpVectors(s.p, this.v, b); this.v.copy(o.scale); o.scale.lerpVectors(s.s, this.v, b); }); }
  }
}

// ほかの人の位置: 届いた時刻のばらつきに合わせて少し前を見せる。T = 送った人の時計（ミリ秒）
export class Track {
  constructor() { this.b = []; this.off = null; this.dev = 15; this.d = 110; this.o = { x: 0, z: 0, yaw: 0, sp: 0, e: 0, n: 0 }; }
  add(r, now) {
    const b = this.b, l = b[b.length - 1], lat = now - r.T; if (l && r.T <= l.T) { if (l.T - r.T < 3000) return; b.length = 0; this.off = null; }
    if (this.off == null) this.off = lat; else { this.dev += (Math.abs(lat - this.off) - this.dev) * 0.07; this.off += (lat - this.off) * (lat < this.off ? 0.2 : 0.05); }
    // 止まっているあいだは 1 秒に 1 回しか来ないので、動き始めの直前まで止まっていたことにする
    const p = b[b.length - 1]; if (p && r.T - p.T > 220) b.push({ ...p, T: r.T - 70 }); b.push(r); if (b.length > 40) b.splice(0, b.length - 40);
  }
  sample(now, dt) {
    const b = this.b, o = this.o; if (!b.length) return null; this.d += clamp(clamp(75 + this.dev * 2.4, 85, 320) - this.d, -dt * 60, dt * 240); const t = now - this.off - this.d; while (b.length > 2 && b[1].T <= t) b.shift();
    const p = b[0], q = b[1]; let x = p.x, z = p.z, yaw = p.yaw, r = p, v = 0; if (q && t > p.T) { const h = q.T - p.T, k = clamp((t - p.T) / h, 0, 1), far = Math.hypot(q.x - p.x, q.z - p.z); r = k < 1 ? p : q; if (far > 5) { if (k >= 0.5) { x = q.x; z = q.z; yaw = q.yaw; } } else { x += (q.x - p.x) * k; z += (q.z - p.z) * k; yaw = p.yaw + wrap(q.yaw - p.yaw) * k; v = k < 1 ? far / h * 1000 : 0; } }
    o.x = x; o.z = z; o.yaw = yaw; o.sp += (v - o.sp) * Math.min(1, dt * 14); o.e = r.e; o.n = r.n; return o;
  }
}

// 広場のキャラ 1 人分: 3D モデル（障害物レースと同じもの）・歩く／エモートの動き・足もとの影・ほかの人の位置のなめらかな補間
import * as THREE from "three";
import { build } from "../race/chars3d.js";
import { face } from "../race/face.js";
import { clamp, wrap } from "./kit.js";
const HP = Math.PI / 2, sm = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

// ---------- エモート（種類・動き・絵は ../ykg-emote.js） ----------
// ms = 何ミリ秒で終わるか（0 = 動くまで続く）
export const emo = k => { const L = window.YkgEmote && window.YkgEmote.LIST, e = L && L[k]; return e ? { ...e, ms: e.loop ? 0 : e.T * 1000 } : null; };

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
    this.t += run ? dt * (0.3 + sp / 5.4 * 0.72) : dt; this.et += dt; this.bl = Math.min(1, this.bl + dt / 0.15); this.rig.pose(run ? "run" : "idle", this.t, true); const E = !run && e ? emo(e) : null; if (E) window.YkgEmote.pose(this.rig, e, this.et, { loop: true }); if (this.rig.setFace) this.rig.setFace(E ? E.face : "n");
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

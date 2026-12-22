// キャラ1人分の表示: 動きの切りかえを 0.12 秒でつなぐ・ふっとび中の回転・着地のつぶれ・足もとの丸い影
import * as THREE from "three";
import { build } from "./chars3d.js";
import { face } from "./face.js";
import { P, floorAt } from "./sim.js";
const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _v = new THREE.Vector3();
const blobTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 8, 32, 32, 31); r.addColorStop(0, "rgba(40,30,50,.62)"); r.addColorStop(0.7, "rgba(40,30,50,.4)"); r.addColorStop(1, "rgba(40,30,50,0)"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
export class Actor {
  constructor(rig, scene) {
    this.rig = rig; this.g = new THREE.Group(); this.tilt = new THREE.Group(); this.spin = new THREE.Group(); this.g.add(this.tilt); this.tilt.add(this.spin); this.spin.position.y = 0.6; rig.root.position.y = -0.6; this.spin.add(rig.root);
    this.nodes = [rig.body, ...Object.values(rig.parts).map(p => p.g)]; this.snap = this.nodes.map(n => ({ q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1) })); this.base = this.nodes.map(n => n.position.clone());
    this.mode = "idle"; this.bl = 1; this.t = 0; this.sq = 0; this.roll = 0; this.fallV = 0;
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); this.blob.renderOrder = 1;
    this.scene = scene; scene.add(this.g, this.blob);
  }
  static async make(id, scene) { return new Actor(await build(id, face), scene); }
  dispose() { this.scene.remove(this.g, this.blob); this.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map) { o.material.map.dispose(); o.material.dispose(); } }); }
  set(mode) { if (mode === this.mode) return; this.nodes.forEach((n, i) => { const s = this.snap[i]; s.q.copy(n.quaternion); s.p.copy(n.position); s.s.copy(n.scale); }); this.bl = 0; this.len = mode === "idle" && this.mode === "fall" ? 0.24 : mode === "fall" ? 0.07 : 0.12; this.mode = mode; }
  // p = 動きの計算の結果、(x,y,z) = 補間ずみの位置
  update(C, p, x, y, z, yaw, dt) {
    const sp = Math.hypot(p.vx, p.vz); let m = "idle";
    if (p.st === "dive" || p.st === "slide") m = "dive"; else if (p.st === "tumble" || p.st === "out") m = "fall"; else if (p.st === "up") m = "idle"; else if (!p.ground) m = "jump"; else if (p.cheer) m = "jump"; else if (sp > 0.6) m = "run";
    this.set(m); this.t += m === "run" ? dt * (0.25 + sp / P.RUN * 0.95) : dt; this.bl = Math.min(1, this.bl + dt / (this.len || 0.12));
    this.rig.pose(m, this.t, true);
    if (this.bl < 1) { const k = this.bl * this.bl * (3 - 2 * this.bl); this.nodes.forEach((n, i) => { const s = this.snap[i]; _q.copy(n.quaternion); n.quaternion.copy(s.q).slerp(_q, k); _v.copy(n.position); n.position.lerpVectors(s.p, _v, k); _v.copy(n.scale); n.scale.lerpVectors(s.s, _v, k); }); }
    // ふっとび中は後ろへ回る。地面についたら、近い方の向きにもどす
    if (p.st === "tumble" && !p.ground) this.roll -= dt * 8.5; else { const to = Math.round(this.roll / TAU) * TAU; this.roll += (to - this.roll) * Math.min(1, dt * 14); if (Math.abs(this.roll - to) < 0.01) this.roll = 0; }
    this.spin.rotation.x = this.roll;
    // 着地でつぶれる
    this.sq += -this.sq * Math.min(1, dt * 12); const k = this.sq; this.spin.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5); this.spin.position.y = 0.6 * (1 - k);
    // 寝ているときは坂にそわせる
    const lie = p.ground && p.slope && (m === "dive" || m === "fall") ? 1 : 0; this.lie = (this.lie || 0) + (lie - (this.lie || 0)) * Math.min(1, dt * 12);
    if (p.slope && lie) { const s = p.slope; this.nrm = (this.nrm || new THREE.Vector3()).set(-s.f[0] * s.dy / s.len, 1, -s.f[1] * s.dy / s.len).normalize(); }
    if (this.nrm && this.lie > 0.01) { _q.setFromUnitVectors(UP, this.nrm); this.tilt.quaternion.identity().slerp(_q, this.lie); this.g.quaternion.setFromAxisAngle(UP, yaw); this.tilt.quaternion.premultiply(_q.copy(this.g.quaternion).invert()).multiply(this.g.quaternion); } else this.tilt.quaternion.identity();
    this.g.rotation.set(0, yaw, 0); this.g.position.set(x, y, z);
    const f = p.st === "out" ? null : floorAt(C, x, z, y + 0.3); this.blob.visible = !!f;
    if (f) { const h = Math.max(0, y - f.h), s = 1.25 + Math.min(0.5, h * 0.25); this.blob.position.set(x, f.h + 0.03, z); this.blob.scale.set(s, 1, s); this.blob.material.opacity = Math.max(0.35, 1 - h * 0.22); if (f.q.dy) { _v.set(-f.q.f[0] * f.q.dy / f.q.len, 1, -f.q.f[1] * f.q.dy / f.q.len).normalize(); this.blob.quaternion.setFromUnitVectors(UP, _v); } else this.blob.quaternion.identity(); }
  }
}

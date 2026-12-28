// キャラ1人分の表示: 動きの切りかえを 0.12 秒でつなぐ・ふっとび中の回転・着地のつぶれ・足もとの丸い影
import * as THREE from "three";
import { build } from "./chars3d.js";
import { face } from "./face.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { P, floorAt, surf, wetAt } from "./sim.js";
const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _v = new THREE.Vector3();
const blobTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 8, 32, 32, 31); r.addColorStop(0, "rgba(40,30,50,.62)"); r.addColorStop(0.7, "rgba(40,30,50,.4)"); r.addColorStop(1, "rgba(40,30,50,0)"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const iceG = { b: null }; function iceBlock() { if (!iceG.b) { iceG.b = new RoundedBoxGeometry(1.34, 1.62, 1.26, 3, 0.2).translate(0, 0.8, 0); iceG.e = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.2, 1.46, 1.12).translate(0, 0.8, 0)); const s = [], q = (x, y, w, h) => { for (const f of [-1, 1]) { const Z = f * 0.638; s.push(x, y, Z, x + w, y + h, Z, x + w - 0.13, y + h, Z, x, y, Z, x + w - 0.13, y + h, Z, x - 0.13, y, Z); } }; q(-0.3, 0.7, 0.42, 0.62); q(0.02, 0.5, 0.2, 0.3); iceG.s = new THREE.BufferGeometry(); iceG.s.setAttribute("position", new THREE.Float32BufferAttribute(s, 3)); }
  const g = new THREE.Group(), a = new THREE.Mesh(iceG.b, new THREE.MeshLambertMaterial({ color: 0x9fe0ff, emissive: 0x2a6f9c, transparent: true, opacity: 0.5, depthWrite: false })), b = new THREE.Mesh(iceG.b, new THREE.MeshBasicMaterial({ color: 0xe8faff, transparent: true, opacity: 0.45, side: THREE.BackSide, depthWrite: false })), c = new THREE.Mesh(iceG.s, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })); b.scale.setScalar(1.045); b.position.y = -0.03; a.renderOrder = 4; b.renderOrder = 3; c.renderOrder = 5; g.add(b, a, c); return g; }
const POSE = { fly: "fly", twist: "spin", held: "held", wall: "wall", arc: "arc", rail: "rail", vine: "hang", wave: "surf", ride: "ride", spat: "fall", glide: "glide", edge: "edge", frz: "frz", gun: "hang", shot: "glide" };   // v=14 の乗り物のポーズ（chars3d.js）
export class Actor {
  // light = ほかの人（8人いっしょでも重くならないように: 本物の影なし・遠くはふち取りなし・遠くは動きを間引く）
  constructor(rig, scene, light) {
    this.rig = rig; this.light = !!light; this.lines = []; this.k = 0; rig.root.traverse(o => { if (!o.isMesh) return; if (light) o.castShadow = false; if (o.material.side === THREE.BackSide) this.lines.push(o); }); this.g = new THREE.Group(); this.tilt = new THREE.Group(); this.spin = new THREE.Group(); this.g.add(this.tilt); this.tilt.add(this.spin); this.spin.position.y = 0.6; rig.root.position.y = -0.6; this.spin.add(rig.root);
    this.nodes = [rig.body, ...Object.values(rig.parts).map(p => p.g)]; this.snap = this.nodes.map(n => ({ q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1) })); this.base = this.nodes.map(n => n.position.clone());
    this.mode = "idle"; this.bl = 1; this.t = 0; this.sq = 0; this.roll = 0; this.fallV = 0; this.fl = 0; this.fv = 0; this.ly = 0;
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); this.blob.renderOrder = 1;
    this.scene = scene; scene.add(this.g, this.blob);
  }
  static async make(id, scene, light) { return new Actor(await build(id, face), scene, light); }
  show(v) { this.g.visible = v; if (!v) this.blob.visible = false; }
  dispose() { this.scene.remove(this.g, this.blob); this.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map) { o.material.map.dispose(); o.material.dispose(); } }); }
  set(mode) { if (mode === this.mode) return; this.nodes.forEach((n, i) => { const s = this.snap[i]; s.q.copy(n.quaternion); s.p.copy(n.position); s.s.copy(n.scale); }); this.bl = 0; this.len = mode === "idle" && this.mode === "fall" ? 0.24 : mode === "fall" ? 0.07 : mode === "flat" ? 0.04 : 0.12; this.mode = mode; }
  // p = 動きの計算の結果、(x,y,z) = 補間ずみの位置
  update(C, p, x, y, z, yaw, dt, cam) {
    this.g.rotation.set(0, yaw, 0); this.g.position.set(x, y, z);
    if (this.light && cam) {
      _v.set(x, y + 0.7, z).applyMatrix4(cam.matrixWorldInverse); const d = -_v.z, wide = Math.tan(cam.fov * Math.PI / 360) * d, seen = d > -1.5 && Math.abs(_v.x) < wide * cam.aspect + 1.6 && Math.abs(_v.y) < wide + 1.8; if (seen !== this.g.visible) this.g.visible = seen; const near = d < 13 && !Actor.lite; if (near !== this.near) { this.near = near; for (const l of this.lines) l.visible = near; }
      this.late = (this.late || 0) + dt; const skip = !seen ? 8 : d > 24 ? 3 : d > 13 ? 2 : 1; if (++this.k % skip && p.st === this.pst) { this.shade(C, p, x, y, z); return; } this.pst = p.st; dt = this.late; this.late = 0;
    }
    const fv = p.sf && p.ground ? surf(p) : null, sp = fv ? Math.hypot(p.vx - fv[0], p.vz - fv[1]) : Math.hypot(p.vx, p.vz); let m = "idle"; const flat = !!p.flat && (p.st === "tumble" || p.st === "out"); if (!!C.ride !== !!this.tube) this.ride(C.ride); if (this.tube) this.tube.visible = p.st !== "out";
    const em = p.st === "run" && p.ground && p.em & 15; this.warpY = 0; if (flat) m = "flat"; else if (p.st === "climb") m = "climb"; else if (p.st === "lad") m = "lad"; else if (p.st === "zip") m = "hang"; else if (p.st === "warp") { m = "jump"; } else if (POSE[p.st]) m = POSE[p.st]; else if (C.pools && C.pools.length && !p.ground && p.st === "run" && wetAt(C, x, y, z)) m = "swim"; else if (em) m = "em" + em; else if (p.sld && p.st === "run" && p.ground) m = "seat"; else if (p.held && p.st === "run" && p.ground && !C.ride) m = "tug"; else if ((p.grab || p.gt) && p.st === "run" && p.ground && !C.ride) m = sp > 0.6 ? "grun" : "grab"; else if (p.st === "dive" || p.st === "slide") m = "dive"; else if (p.st === "tumble" || p.st === "out") m = "fall"; else if (p.st === "up") m = "idle"; else if (!p.ground) m = "jump"; else if (p.cheer) m = "jump"; else if (sp > 0.6 && !C.ride) m = "run";
    if (m !== this.mode && /^(em|climb|flat|edge|frz)/.test(m)) this.t = 0; if (em && p.em !== this.pem) this.t = 0; this.pem = p.em; this.set(m); this.t += m === "run" || m === "grun" ? dt * (0.25 + sp / P.RUN * 0.95) : m === "lad" ? dt * Math.min(1.6, Math.abs(p.vy) / 2.6) : dt; this.bl = Math.min(1, this.bl + dt / (this.len || 0.12));
    const ek = em && m === "em" + em ? em : 0, YE = window.YkgEmote; this.rig.pose(ek ? "idle" : m, this.t, true); if (ek && YE) YE.pose(this.rig, ek, this.t); if (this.rig.setFace) this.rig.setFace(ek && YE && YE.LIST[ek] ? YE.LIST[ek].face : "n"); if (p.nut && /^(run|idle|jump|grun|grab|tug)$/.test(m)) for (const [n, s] of [["armL", 1], ["armR", -1]]) { const a = this.rig.parts[n]; if (a) a.g.rotation.set(-2.85, 0, s * 0.12); }   // ヤシの実を頭の上に持つ
    if (this.bl < 1) { const k = this.bl * this.bl * (3 - 2 * this.bl); this.nodes.forEach((n, i) => { const s = this.snap[i]; _q.copy(n.quaternion); n.quaternion.copy(s.q).slerp(_q, k); _v.copy(n.position); n.position.lerpVectors(s.p, _v, k); _v.copy(n.scale); n.scale.lerpVectors(s.s, _v, k); }); }
    // ふっとび中は後ろへ回る。地面についたら、近い方の向きにもどす
    if (p.st === "tumble" && !p.ground) this.roll -= flat && this.fl > 1.3 ? 0 : dt * (flat ? 7 : 8.5); else { const lay = flat ? -TAU / 4 : 0, to = Math.round((this.roll - lay) / TAU) * TAU + lay; if (flat && !this.wasF) this.roll = to; this.roll += (to - this.roll) * Math.min(1, dt * 14); if (Math.abs(this.roll - to) < 0.01) this.roll = lay; }
    if (p.st === "fly") this.roll += dt * 9.5; const vh = Math.hypot(p.vx, p.vz), sh = p.st === "shot" ? 1 : 0; if (sh || this.sa) { const to = sh ? Math.PI / 2 - Math.atan2(p.vy, vh || 0.1) : 0; this.sa = sh ? (this.sa || 0) + (to - (this.sa || 0)) * Math.min(1, dt * 12) : Math.abs(this.sa) < 0.02 ? 0 : this.sa * Math.exp(-dt * 11); } this.spin.rotation.x = this.roll + (this.sa || 0) * (m === "glide" ? 0.62 : 1);
    // 着地でつぶれる
    // ぺちゃんこ: 紙のようにうすくなって寝る。起きるときは、ばねのように、ぽんっとふくらんでもどる。fl = うすさ（0 ふつう 〜 1 紙）、ly = 寝ているか
    if (flat) { if (!this.wasF) this.fl = 1.7; this.fl += (1 - this.fl) * Math.min(1, dt * 7); this.fv = 0; this.sq = 0; } else if (this.fl || this.fv) { for (let n = Math.ceil(dt / 0.01), h = Math.min(dt, 0.2) / n; n > 0; n--) { this.fv += (-560 * this.fl - 15 * this.fv) * h; this.fl += this.fv * h; } if (Math.abs(this.fl) < 0.004 && Math.abs(this.fv) < 0.1) this.fl = this.fv = 0; }
    this.wasF = flat; this.ly += ((flat && p.ground ? 1 : 0) - this.ly) * Math.min(1, dt * 16); if (this.ly < 0.002) this.ly = 0; const fl = this.fl;
    this.sq += -this.sq * Math.min(1, dt * 12); const k = this.sq, wp = p.st === "warp" ? Math.max(0.02, p.stT < 0.45 ? 1 - p.stT / 0.35 : (p.stT - 0.75) / 0.25) : 1, w1 = Math.min(1, wp); this.spin.scale.set((1 + k * 0.5) * w1 * (1 + fl * 0.42), (1 - k) * (2 - w1) * (w1 < 0.05 ? 0.02 : 1) * (1 + fl * 0.28), (1 + k * 0.5) * w1 * Math.max(0.07, 1 - fl * 0.93)); this.spin.position.y = 0.6 * (1 - k) * (1 - this.ly) + 0.075 * this.ly;
    // 寝ているときは坂にそわせる
    const lie = p.ground && p.slope && (m === "dive" || m === "fall" || m === "seat" || m === "flat") ? 1 : 0; this.lie = (this.lie || 0) + (lie - (this.lie || 0)) * Math.min(1, dt * 12);
    if (p.slope && lie) { const s = p.slope; this.nrm = (this.nrm || new THREE.Vector3()).set(-s.f[0] * s.dy / s.len, 1, -s.f[1] * s.dy / s.len).normalize(); }
    if (this.nrm && this.lie > 0.01) { _q.setFromUnitVectors(UP, this.nrm); this.tilt.quaternion.identity().slerp(_q, this.lie); this.g.quaternion.setFromAxisAngle(UP, yaw); this.tilt.quaternion.premultiply(_q.copy(this.g.quaternion).invert()).multiply(this.g.quaternion); } else this.tilt.quaternion.identity();
    this.g.rotation.set(0, yaw, 0); this.shade(C, p, x, y, z); this.frost(p, x, y, z, dt);
  }
  // 氷づけ: 体を包む氷のかたまり。ふわっと凍って、割れる前にふるえ、くだけ散る
  frost(p, x, y, z, dt) {
    const on = p.st === "frz"; if (!on && !this.ice) return; if (on && !this.ice) { this.ice = iceBlock(); this.ice.scale.setScalar(0.3); this.g.add(this.ice); this.ft = 0; }
    if (on) { this.ft += dt; const k = Math.min(1, this.ft / 0.14), e = 1 + (1 - k) * -0.7 + Math.sin(k * Math.PI) * 0.18, w = this.ft > 1.05 ? 0.035 : this.shv > 0 ? 0.06 : 0; this.shv = Math.max(0, (this.shv || 0) - dt); this.ice.scale.setScalar(e); this.ice.position.x = this.spin.position.x = w * Math.sin(this.ft * 90); return; }
    this.spin.position.x = 0; this.g.remove(this.ice); this.ice.traverse(o => { if (o.material) o.material.dispose(); }); this.ice = null; if (Actor.shatter && this.g.visible) Actor.shatter(x, y, z);
  }
  // 雪玉すべり台: うきわに乗る
  // 浮き輪: 8つの色分けを1つの形にまとめる（部品の数が多いと重い）
  ride(on) { if (!on) { if (this.tube) { this.spin.remove(this.tube); this.tube.geometry.dispose(); this.tube.material.dispose(); this.tube = null; } return; } const g = new THREE.TorusGeometry(0.5, 0.2, 10, 48).toNonIndexed().rotateX(Math.PI / 2), n = g.attributes.position.count, c = new Float32Array(n * 3), K = [new THREE.Color(0xf0503c), new THREE.Color(0xfff6e2)], P3 = g.attributes.position; for (let i = 0; i < n; i += 3) { const x = P3.getX(i) + P3.getX(i + 1) + P3.getX(i + 2), z = P3.getZ(i) + P3.getZ(i + 1) + P3.getZ(i + 2), k = K[Math.floor((Math.atan2(x, z) / TAU + 1) * 8) % 2]; for (let j = 0; j < 3; j++) k.toArray(c, (i + j) * 3); } g.setAttribute("color", new THREE.BufferAttribute(c, 3)); this.tube = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); this.tube.castShadow = !this.light; this.tube.position.y = -0.6 + 0.16; this.spin.add(this.tube); }
  // 足もとの丸い影
  shade(C, p, x, y, z) {
    const f = p.st === "out" || p.st === "warp" ? null : floorAt(C, x, z, y + 0.3); this.blob.visible = !!f;
    if (f) { const h = Math.max(0, y - f.h), s = 1.25 + Math.min(0.5, h * 0.25); this.blob.position.set(x, f.h + 0.03, z); this.blob.scale.set(s, 1, s); this.blob.material.opacity = Math.max(0.35, 1 - h * 0.22); if (f.q.dy) { _v.set(-f.q.f[0] * f.q.dy / f.q.len, 1, -f.q.f[1] * f.q.dy / f.q.len).normalize(); this.blob.quaternion.setFromUnitVectors(UP, _v); } else this.blob.quaternion.identity(); }
  }
}

// boom.js（2026-12-28 作成）: ゆび卓球の派手なエフェクト（打球・はね・スマッシュ・得点・勝ち）。見た目だけで、球の動きや判定には関係しない。
// 軽くするために: 光の粒は 1 つの Points（1 回の描画）にまとめ、板は使い回す（ふえない）。絵は、はじめに 1 回だけ描く
import * as THREE from "three";
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a = 1) => (Math.random() - 0.5) * 2 * a, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function tex(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
// 打った所の光: 芯と、長さのちがう光のとげ
const flareTex = () => tex(256, 256, g => {
  g.translate(128, 128); const q = g.createRadialGradient(0, 0, 0, 0, 0, 70); q.addColorStop(0, "rgba(255,255,255,1)"); q.addColorStop(0.22, "rgba(255,255,255,.75)"); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(-128, -128, 256, 256);
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283 + (i % 3) * 0.13, L = i % 2 ? 70 + (i * 37 % 25) : 104 + (i * 53 % 22), w = i % 2 ? 0.045 : 0.075; const s = g.createRadialGradient(0, 0, 10, 0, 0, L); s.addColorStop(0, "rgba(255,255,255,.95)"); s.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = s; g.beginPath(); g.moveTo(Math.cos(a - 1.57) * 9, Math.sin(a - 1.57) * 9); g.lineTo(Math.cos(a - w * 0.2) * L, Math.sin(a - w * 0.2) * L); g.lineTo(Math.cos(a + 1.57) * 9, Math.sin(a + 1.57) * 9); g.fill(); }
});
// 広がる輪: 外のふちがくっきり、内へぼける
const waveTex = () => tex(256, 256, g => { const q = g.createRadialGradient(128, 128, 60, 128, 128, 126); q.addColorStop(0, "rgba(255,255,255,0)"); q.addColorStop(0.62, "rgba(255,255,255,.22)"); q.addColorStop(0.86, "rgba(255,255,255,1)"); q.addColorStop(0.93, "rgba(255,255,255,.9)"); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(0, 0, 256, 256); });
// 回転のうず: しっぽの細い 3 本の弧
const swirlTex = () => tex(256, 256, g => { g.translate(128, 128); for (let k = 0; k < 3; k++) for (let i = 0; i < 46; i++) { const f = i / 46, a = k * 2.094 + f * 1.75, r = 112 - 16 * (1 - f); g.globalAlpha = f * f; g.fillStyle = "#fff"; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 1.5 + 9 * f, 0, 7); g.fill(); } });
// 光の柱: 下が濃く、上へ消える
const beamTex = () => tex(64, 256, g => { const q = g.createLinearGradient(0, 256, 0, 0); q.addColorStop(0, "rgba(255,255,255,.95)"); q.addColorStop(0.25, "rgba(255,255,255,.45)"); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(0, 0, 64, 256); g.globalCompositeOperation = "destination-out"; for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(0,0,0,${0.15 + (i * 7 % 5) * 0.09})`; g.fillRect(i * 7.3 + 1, 0, 3, 256); } });

// 球のまわりには、エフェクトを描かない（2026-12-28。重なると球が見づらい）。HOLE: 画面の中の球の場所 x・y、完全に消す半径、ここから外はそのまま描く半径（どれもピクセル。半径 0 = 穴なし）
const HOLE = { value: new THREE.Vector4() }, HOLE_GL = "uniform vec4 uBall; float ballHole() { return uBall.w > 0.0 ? smoothstep(uBall.z, uBall.w, distance(gl_FragCoord.xy, uBall.xy)) : 1.0; } ";
export function clearBall(m) {
  m.onBeforeCompile = s => { s.uniforms.uBall = HOLE; s.fragmentShader = s.fragmentShader.replace("void main() {", HOLE_GL + "void main() {").replace("#include <opaque_fragment>", "#include <opaque_fragment>\n" + (m.transparent ? "gl_FragColor.a *= ballHole();" : "if (ballHole() < 0.5) discard;")); };
  m.customProgramCacheKey = () => "ballHole" + m.transparent; return m;
}
const _b = V();
// 画面を描く直前に呼ぶ。p: 球の場所（null = 穴なし）、R: 球の半径、w・h: 描く画面のピクセル数
export function ballAt(p, R, camera, w, h) {
  if (!p) { HOLE.value.set(0, 0, 0, 0); return; }
  camera.updateMatrixWorld(); const d = -_b.copy(p).applyMatrix4(camera.matrixWorldInverse).z; if (d < 0.1) { HOLE.value.set(0, 0, 0, 0); return; }
  const r = R * h / (2 * Math.tan(camera.fov * Math.PI / 360) * d); _b.applyMatrix4(camera.projectionMatrix); HOLE.value.set((_b.x * 0.5 + 0.5) * w, (_b.y * 0.5 + 0.5) * h, r * 1.5 + h * 0.01, r * 3 + h * 0.035);
}

export function makeBoom(scene) {
  // ----- 光の粒（1 回の描画） -----
  const N = 460, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), dat = new Float32Array(N * 2), P = Array.from({ length: N }, () => ({ t: 9, L: 1, v: V(), s: 1, g: 0, k: 1, tw: 0 })), geo = new THREE.BufferGeometry(), C = new THREE.Color();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("aC", new THREE.BufferAttribute(col, 3)); geo.setAttribute("aD", new THREE.BufferAttribute(dat, 2));
  // 色 × 濃さを足しながら、下の色も少しおおう（明るい体育館でも、暗いアリーナでも見える）
  const mat = new THREE.ShaderMaterial({ uniforms: { uH: { value: 600 }, uBall: HOLE }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: "attribute vec3 aC; attribute vec2 aD; uniform float uH; varying vec3 vC; varying float vA; void main() { vC = aC; vA = aD.y; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = aD.y <= 0.0 ? 0.0 : clamp(aD.x * uH / max(0.1, -m.z), 1.0, 90.0); }",
    fragmentShader: HOLE_GL + "varying vec3 vC; varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0, c = smoothstep(0.42, 0.12, d), h = pow(max(0.0, 1.0 - d), 2.0); if (d > 1.0) discard; vec3 k = mix(vC, vec3(1.0), c * 0.75); float a = min(1.0, c + h * 0.7) * vA * ballHole(); gl_FragColor = vec4(k * a, a * 0.55); }" });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts); let pi = 0, live = 1;
  const bit = (x, y, z, vx, vy, vz, c, s, L, g = 2.5, k = 1.5, tw = 0) => { const i = pi++ % N, q = P[i]; q.t = 0; q.L = L; q.v.set(vx, vy, vz); q.s = s; q.g = g; q.k = k; q.tw = tw; pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; C.setHex(c, THREE.LinearSRGBColorSpace); col[i * 3] = C.r; col[i * 3 + 1] = C.g; col[i * 3 + 2] = C.b; live = 1; };
  // ----- 板（光・輪・うず・柱） -----
  const T = { flare: flareTex(), wave: waveTex(), swirl: swirlTex() }, plane = new THREE.PlaneGeometry(1, 1), D = V();
  const add = o => ({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, ...o });
  const flares = Array.from({ length: 6 }, () => { const m = new THREE.Sprite(clearBall(new THREE.SpriteMaterial(add({ map: T.flare })))); m.visible = false; m.renderOrder = 6; scene.add(m); return { m, t: 9, L: 1, s: 1 }; });
  const waves = Array.from({ length: 14 }, () => { const m = new THREE.Mesh(plane, clearBall(new THREE.MeshBasicMaterial({ ...add({ map: T.wave }), blending: THREE.NormalBlending, side: THREE.DoubleSide }))); m.visible = false; m.renderOrder = 4; scene.add(m); return { m, t: 9, L: 1, s: 1, a: 1, wait: 0 }; });
  const swirls = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(plane, clearBall(new THREE.MeshBasicMaterial({ ...add({ map: T.swirl }), side: THREE.DoubleSide }))); m.visible = false; m.renderOrder = 5; scene.add(m); return { m, t: 9, L: 1, s: 1, r: 0 }; });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.86, 1, 40, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: { value: beamTex() }, uC: { value: new THREE.Color() }, uA: { value: 0 }, uBall: HOLE },   // 横のふちは、うすくする（筒の形が見えないように）
    vertexShader: "varying vec2 vU; varying vec3 vN, vP; void main() { vU = uv; vN = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position, 1.0); vP = m.xyz; gl_Position = projectionMatrix * m; }",
    fragmentShader: HOLE_GL + "uniform sampler2D uT; uniform vec3 uC; uniform float uA; varying vec2 vU; varying vec3 vN, vP; void main() { float e = pow(abs(dot(normalize(vN.xz), normalize(vP.xz))), 1.8); gl_FragColor = vec4(uC, texture2D(uT, vU).a * uA * e * ballHole()); }" })); beam.visible = false; beam.renderOrder = 3; scene.add(beam); let bt = 9, bs = 1, bL = 1;
  let fi = 0, wi = 0, si = 0, warm = 3;
  const flare = (p, c, s, L = 0.2) => { const q = flares[fi++ % flares.length]; q.t = 0; q.L = L; q.s = s; q.m.position.copy(p); q.m.material.color.setHex(c); q.m.material.rotation = Math.random() * 6; q.m.visible = true; };
  // dir: 輪の正面の向き。上（床や台にそった輪）なら null
  const wave = (p, dir, c, s, L = 0.4, a = 0.9, wait = 0) => { const q = waves[wi++ % waves.length]; q.t = 0; q.L = L; q.s = s; q.a = a; q.wait = wait; q.m.position.copy(p); if (dir) q.m.lookAt(D.copy(p).add(dir)); else q.m.rotation.set(-Math.PI / 2, 0, 0); q.m.material.color.setHex(c); q.m.material.opacity = 0; q.m.visible = true; };
  const swirl = (p, dir, c, s, r, L = 0.36) => { const q = swirls[si++ % swirls.length]; q.t = 0; q.L = L; q.s = s; q.r = r; q.m.position.copy(p); q.m.lookAt(D.copy(p).add(dir)); q.m.material.color.setHex(c); q.m.visible = true; };
  const api = {
    flare, wave, swirl, bit,
    // 打った瞬間。power 0〜1 = 回転の強さ、heat 0〜1 = ラリーの長さ
    hit(p, v, c, power, smash, mine, heat, side) {
      // 球の所はあけて、まわりだけに出す。いちどに重なるのは、火花の輪（hall3d.js の fx.ring）と、もう 1 つまで
      const d = v.clone().normalize(), k = (mine ? 1 : 0.8) * (smash ? 1.7 : 0.75 + 0.5 * power + 0.3 * heat);
      if (smash) wave(p, d, c, 1.15 * k, 0.36, 0.85); else if (power > 0.5) swirl(p, d, c, 0.8 * k, side < 0 ? -1 : 1, 0.3);
      const n = Math.round((smash ? 46 : 8 + 14 * power + 10 * heat) * (mine ? 1 : 0.7)), r0 = 0.1 * k;
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = (0.7 + Math.random()) * (smash ? 2.6 : 1.3 + power), f = Math.random() * (smash ? 1.2 : 0.6), cx = Math.cos(a), cy = Math.sin(a), ux = cx * r, uy = cy * r; bit(p.x - d.z * cx * r0, p.y + cy * r0, p.z + d.x * cx * r0, -d.z * ux + d.x * f, uy + 0.3, d.x * ux + d.z * f, Math.random() < 0.25 ? 0xffffff : c, 0.024 + Math.random() * 0.036 * k, 0.24 + Math.random() * (smash ? 0.45 : 0.24), 2.2, 2.6); }
    },
    // 台・床ではねた所
    bounce(p, c, sp, floor) { const k = clamp(sp / 7, 0.35, 1.3), q = D.set(p.x, floor ? 0.012 : 0.766, p.z).clone(); wave(q, null, c, 0.42 * k + 0.12, 0.3, 0.8); for (let i = 0; i < 4 + 4 * k; i++) { const a = Math.random() * 6.283, r = (0.35 + Math.random() * 0.8) * k; bit(q.x, q.y + 0.01, q.z, Math.cos(a) * r, 0.5 + Math.random() * 1.0 * k, Math.sin(a) * r, c, 0.022 + Math.random() * 0.02, 0.25 + Math.random() * 0.2, 4, 1); } },
    // 得点: 取った人の足もとに光の柱、球の落ちた所に花火
    point(at, ballP, c, big) {
      beam.position.set(at.x, 0.01, at.z); beam.material.uniforms.uC.value.setHex(c, THREE.LinearSRGBColorSpace); bt = 0; bs = big ? 0.95 : 0.6; bL = big ? 1.7 : 1.0; beam.visible = true;
      const g = V(at.x, 0.014, at.z); wave(g, null, c, 2.6, 0.6, 0.9); wave(g, null, 0xffffff, 1.7, 0.45, 0.7, 0.07); if (big) wave(g, null, c, 4.2, 0.9, 0.8, 0.16);
      for (let i = 0; i < (big ? 110 : 60); i++) { const a = Math.random() * 6.283, r = 0.2 + Math.random() * 0.5; bit(at.x + Math.cos(a) * r, 0.05 + Math.random() * 0.4, at.z + Math.sin(a) * r, Math.cos(a) * 0.5, 1.8 + Math.random() * 3.0, Math.sin(a) * 0.5, Math.random() < 0.3 ? 0xffffff : c, 0.035 + Math.random() * 0.04, 0.6 + Math.random() * 0.8, 3.0, 0.6, Math.random() < 0.4 ? 20 : 0); }
      api.burst(ballP, c, 26, 2.4);
    },
    burst(p, c, n, sp) { for (let i = 0; i < n; i++) { const y = rnd(), a = Math.random() * 6.283, r = Math.sqrt(1 - y * y), s = sp * (0.55 + Math.random() * 0.5); bit(p.x, p.y, p.z, Math.cos(a) * r * s, y * s + 0.5, Math.sin(a) * r * s, Math.random() < 0.2 ? 0xffffff : c, 0.035 + Math.random() * 0.035, 0.5 + Math.random() * 0.5, 2.0, 1.8, Math.random() < 0.35 ? 24 : 0); } },
    // 打ち上げ花火（勝ったあと）
    firework(cols) { const c = cols[Math.floor(Math.random() * cols.length)], p = V(rnd(3.4), 2.5 + Math.random() * 1.6, -2.2 - Math.random() * 2.6); api.burst(p, c, 60, 3.0); flare(p, c, 2.6, 0.3); },
    // 客席のカメラのフラッシュ
    snaps(n) { for (let i = 0; i < n; i++) { const i0 = pi; bit(rnd(7), 1.3 + Math.random() * 2.2, -9.3 - Math.random() * 3, 0, 0, 0, 0xffffff, 0.34 + Math.random() * 0.3, 0.16 + Math.random() * 0.14, 0, 0); P[i0 % N].t = -Math.random() * 0.9; } },
    clear() { for (const q of P) q.t = 9; for (const q of [...flares, ...waves, ...swirls]) { q.t = 9; q.m.visible = false; } bt = 9; beam.visible = false; live = 1; },
    tick(dt, camera, h) {
      mat.uniforms.uH.value = h / (2 * Math.tan(camera.fov * Math.PI / 360));
      if (warm) { warm--; for (const q of [flares[0], waves[0], swirls[0]]) { q.m.visible = warm > 0; q.m.material.opacity = 0; } beam.visible = warm > 0; beam.material.uniforms.uA.value = 0; }   // はじめの数コマで、絵の準備をすませておく
      for (const q of flares) if (q.m.visible && q.t < 9) { q.t += dt; const k = q.t / q.L; if (k >= 1) { q.m.visible = false; q.t = 9; continue; } q.m.scale.setScalar(q.s * (0.45 + 0.75 * Math.sqrt(k))); q.m.material.opacity = (1 - k) ** 1.5; }
      for (const q of waves) if (q.m.visible && q.t < 9) { if (q.wait > 0) { q.wait -= dt; continue; } q.t += dt; const k = q.t / q.L; if (k >= 1) { q.m.visible = false; q.t = 9; continue; } q.m.scale.setScalar(q.s * (0.2 + 1.15 * (1 - (1 - k) ** 2.6))); q.m.material.opacity = q.a * (1 - k) ** 1.2; }
      for (const q of swirls) if (q.m.visible && q.t < 9) { q.t += dt; const k = q.t / q.L; if (k >= 1) { q.m.visible = false; q.t = 9; continue; } q.m.rotateZ(q.r * dt * 17 * (1 - 0.6 * k)); q.m.scale.setScalar(q.s * (0.5 + 1.1 * Math.sqrt(k))); q.m.material.opacity = 1 - k * k; }
      if (bt < bL) { bt += dt; const k = Math.min(1, bt / bL), o = Math.min(1, k / 0.12); beam.scale.set(bs * (0.55 + 0.45 * o) * (1 - 0.35 * k), 3.6 * o, bs * (0.55 + 0.45 * o) * (1 - 0.35 * k)); beam.rotation.y += dt * 1.4; beam.material.uniforms.uA.value = 0.85 * (1 - k) ** 1.1; if (k >= 1) beam.visible = false; }
      if (!live) return; live = 0;
      for (let i = 0; i < N; i++) { const q = P[i]; if (q.t > q.L) { if (dat[i * 2 + 1] !== 0) dat[i * 2 + 1] = 0; continue; } live = 1; q.t += dt; if (q.t < 0) { dat[i * 2 + 1] = 0; continue; } const e = Math.exp(-q.k * dt), v = q.v; v.x *= e; v.z *= e; v.y = v.y * e - q.g * dt; pos[i * 3] += v.x * dt; pos[i * 3 + 1] = Math.max(0.01, pos[i * 3 + 1] + v.y * dt); pos[i * 3 + 2] += v.z * dt; const k = clamp(1 - q.t / q.L, 0, 1); dat[i * 2] = q.s * (0.4 + 0.6 * k); dat[i * 2 + 1] = Math.min(1, k * 1.7) * (q.tw ? 0.55 + 0.45 * Math.sin(q.t * q.tw * 3 + i) : 1); }
      for (const a of [geo.attributes.position, geo.attributes.aC, geo.attributes.aD]) a.needsUpdate = true;
    },
  };
  return api;
}

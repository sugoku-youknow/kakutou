// 広場の景色: 夕暮れのビルの屋上の庭。弧の形にゲームの展示台がならぶ（北 = -z が奥、カメラは南から見る）
import * as THREE from "three";
import { Bag, M, v3, TAU, FONT, rng, clamp, mix, box, cyl, sph, tor, lathe, rod, tube, shape, ext, disc, ring, canvasTex } from "./kit.js";
import { propOf } from "./props.js";
const HP = Math.PI / 2, RX = 15, RZ = 11, CREAM = 0xf3e6d3, BRASS = 0xd8a860, DARK = 0x3a3050;
const flat = new THREE.MeshLambertMaterial({ vertexColors: true }), glow = new THREE.MeshBasicMaterial({ vertexColors: true });
const soft = canvasTex(128, 128, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,.55)"); r.addColorStop(0.6, "rgba(255,255,255,.14)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, w, w); });
const add = (c, o = 1, map = soft) => new THREE.MeshBasicMaterial({ color: c, map, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const mesh = (g, m, shadow) => { const o = new THREE.Mesh(g, m); if (shadow) o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; return o; };
const EL = (x, z, rx, rz) => (x / rx) ** 2 + (z / rz) ** 2;

export class World {
  // games = [{ key, name, icon: Image|null }]
  constructor(scene, games) {
    this.scene = scene; this.solids = []; this.stands = []; this.t = 0; const B = this.B = new Bag(), G = this.G = new Bag(), R = this.R = rng(20261223);
    this.sky(); this.floor(); this.placeStands(games); this.center(); this.lounge(-9.6, 5.4, 1, 0xc97f63); this.lounge(9.6, 5.4, -1, 0x7f9a86); this.edge(); this.lights();
    const s = mesh(B.geo(), flat, true), g = mesh(G.geo(), glow); scene.add(s, g); this.B = this.G = null;
  }
  text(str, w, h, o = {}) {
    const W = 512, H = Math.round(W * h / w), t = canvasTex(W, H, g => { let f = o.font || `900 ${Math.round(H * 0.62)}px ${FONT}`; g.font = f; const m = g.measureText(str).width, mw = W * (o.pad || 0.9); if (m > mw) f = f.replace(/(\d+)px/, (_, n) => Math.floor(n * mw / m) + "px"); g.font = f; g.textAlign = "center"; g.textBaseline = "middle"; if (o.glow) { g.shadowColor = o.glow; g.shadowBlur = H * 0.22; g.fillStyle = o.color || "#fff"; g.fillText(str, W / 2, H * 0.53); } g.shadowBlur = o.glow ? H * 0.08 : 0; g.fillStyle = o.color || "#fff"; g.fillText(str, W / 2, H * 0.53); });
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  }

  // ---------- 空と街 ----------
  sky() {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: "varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec3 d; vec3 s(vec3 a, vec3 b, float x, float y, float v){ return mix(a, b, smoothstep(x, y, v)); }
        void main(){ vec3 n = normalize(d); float h = n.y; vec3 c = s(vec3(1.,.72,.47), vec3(.98,.55,.50), -.02, .07, h); c = s(c, vec3(.71,.42,.63), .05, .19, h); c = s(c, vec3(.36,.29,.58), .15, .42, h); c = s(c, vec3(.16,.15,.36), .35, .9, h);
        float g = max(0., dot(n, normalize(vec3(-.42, .035, -.9)))); c += vec3(1., .62, .30) * (pow(g, 26.) * .38 + pow(g, 420.) * .9); gl_FragColor = vec4(c, 1.); }` }));
    dome.renderOrder = -10; dome.frustumCulled = false; this.scene.add(dome); this.dome = dome;
    const R = this.R, win = canvasTex(256, 512, (g, w, h) => { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); for (let y = 0; y < 32; y++) for (let x = 0; x < 16; x++) { const l = R(); g.fillStyle = l > 0.86 ? "#ffe6b4" : "#d9cfdf"; if (l > 0.2) g.fillRect(x * 16 + 5, y * 16 + 4, 6, 8); } }); win.wrapS = win.wrapT = THREE.RepeatWrapping;
    for (const [n, r0, r1, col, lo, hi] of [[64, 130, 185, 0xe39a92, 0, 27], [58, 74, 108, 0xa8729a, -4, 12], [34, 44, 62, 0x765a8c, -9, 0.5]]) {
      const P = [], U = [], C = [], c0 = new THREE.Color(col);
      for (let i = 0; i < n; i++) {
        const a = (i + R() * 0.8) / n * TAU * 0.62 - TAU * 0.31, r = mix(r0, r1, R()), w = mix(5, 13, R()) * r / 80, d = mix(5, 12, R()) * r / 80, top = mix(lo, hi, R() ** 2.2), h = top + 46, g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), uv = g.attributes.uv, nm = g.attributes.normal, ou = Math.floor(R() * 16) / 16, k = 15 * r / 80; g.rotateY(-a + (R() - 0.5) * 0.5); g.translate(Math.sin(a) * r, top - h / 2, -Math.cos(a) * r);
        for (let j = 0; j < uv.count; j++) { const side = Math.abs(nm.getY(j)) < 0.5; U.push(side ? uv.getX(j) * Math.max(1, Math.round(w / k * 16)) / 16 + ou : 0.002, side ? uv.getY(j) * h / (k * 2) + ou : 0.002); const y = g.attributes.position.getY(j), q = clamp((y + 12) / 26, 0, 1), l = (side ? 1 : 0.8) * (0.86 + R() * 0) * (nm.getX(j) < -0.3 ? 1.16 : nm.getX(j) > 0.3 ? 0.86 : 1); C.push(mix(1, c0.r, 0.45 + 0.55 * q) * l, mix(0.62, c0.g, 0.45 + 0.55 * q) * l, mix(0.55, c0.b, 0.45 + 0.55 * q) * l); }
        P.push(...g.attributes.position.array);
      }
      const G = new THREE.BufferGeometry(); G.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); G.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); G.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); this.scene.add(mesh(G, new THREE.MeshBasicMaterial({ vertexColors: true, map: win, fog: false })));
    }
    const cloud = canvasTex(512, 128, (g, w, h) => { for (let i = 0; i < 46; i++) { const x = mix(0.14, 0.86, R()) * w, y = h * mix(0.42, 0.62, R()), r = mix(12, 44, R()) * (1 - Math.abs(x / w - 0.5) * 1.2), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, "rgba(255,255,255,.22)"); q.addColorStop(1, "rgba(255,255,255,0)"); g.save(); g.translate(0, y * 0.55); g.scale(1, 0.45); g.fillStyle = q; g.fillRect(0, 0, w, h * 2.2); g.restore(); } });
    this.clouds = []; for (const [a, y, w, c] of [[-0.75, 30, 110, 0xffc9a8], [-0.2, 22, 90, 0xffd9b8], [0.32, 34, 120, 0xf0a8b4], [0.85, 24, 100, 0xffc0a4], [0.05, 58, 150, 0xc796c4]]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.2), new THREE.MeshBasicMaterial({ map: cloud, color: c, transparent: true, opacity: 0.85, depthWrite: false, fog: false })); s.position.set(Math.sin(a) * 230, y, -Math.cos(a) * 230); s.rotation.y = -a; s.renderOrder = -9; this.scene.add(s); this.clouds.push(s); }
    { const p = []; for (let i = 0; i < 130; i++) { const a = (R() - 0.5) * 4, h = mix(0.3, 1.2, R()); p.push(Math.sin(a) * Math.cos(h) * 280, Math.sin(h) * 280, -Math.cos(a) * Math.cos(h) * 280); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); this.scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.75, fog: false }))); }
  }

  // ---------- 床 ----------
  floor() {
    const R = this.R, wood = canvasTex(1024, 1024, (g, W) => { const cw = W / 2, ph = W / 12, sl = cw * 0.5; for (let c = 0; c < 2; c++) { g.save(); g.beginPath(); g.rect(c * cw, 0, cw, W); g.clip(); g.transform(1, (c ? -1 : 1) * sl / cw, 0, 1, c * cw, c ? sl : 0); for (let i = -10; i < 24; i++) { const s = rng(((i + 24) % 12) * 7 + c * 131 + 5), k = s(), t = s(); g.fillStyle = `hsl(${22 + t * 7},${36 + k * 9}%,${54 + k * 10}%)`; g.fillRect(0, i * ph, cw, ph); g.globalAlpha = 0.1; g.fillStyle = "#5a3020"; for (let j = 0; j < 7; j++) g.fillRect(s() * cw * 0.6, i * ph + s() * ph, cw * (0.25 + s() * 0.5), 1 + s() * 2); g.globalAlpha = 0.5; g.fillStyle = "#6d4334"; g.fillRect(0, i * ph, cw, 3); g.globalAlpha = 0.22; g.fillStyle = "#fff"; g.fillRect(0, i * ph + 3, cw, 2); g.globalAlpha = 1; } g.restore(); } g.fillStyle = "rgba(90,50,40,.5)"; g.fillRect(0, 0, 3, W); g.fillRect(cw - 1, 0, 3, W); });
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(12, 12); wood.anisotropy = 8;
    const f = mesh(new THREE.PlaneGeometry(48, 48).rotateX(-HP), new THREE.MeshLambertMaterial({ map: wood })); f.receiveShadow = true; this.scene.add(f); this.deck = f;
    // 床は屋上のふちの形に切る（奥だけ）
    const pts = []; for (let i = 0; i <= 60; i++) { const a = -HP * 1.24 + i / 60 * HP * 2.48; pts.push([Math.sin(a) * (RX + 3.4), Math.cos(a) * (RZ + 3.4)]); } pts.push([24, -7], [24, -26], [-24, -26], [-24, -7]); const sg = new THREE.ShapeGeometry(shape(pts)); sg.rotateX(-HP); const uv = sg.attributes.uv, po = sg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, po.getX(i) / 48 + 0.5, 0.5 - po.getZ(i) / 48); f.geometry = sg;
    const terra = canvasTex(512, 512, (g, w) => { g.fillStyle = "#ead9c6"; g.fillRect(0, 0, w, w); const c = ["#c98f78", "#8f9d8a", "#b9a48f", "#fff6ea", "#7d6f86", "#d9b27a"]; for (let i = 0; i < 620; i++) { g.fillStyle = c[Math.floor(R() * 6)]; const x = R() * w, y = R() * w, r = 2 + R() * 6; g.beginPath(); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + R(), q = r * (0.6 + R() * 0.6); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); } }); terra.wrapS = terra.wrapT = THREE.RepeatWrapping; terra.repeat.set(4, 4);
    const t = mesh(ring(0, 5.1, 80), new THREE.MeshLambertMaterial({ map: terra })); t.position.y = 0.012; t.updateMatrix(); t.receiveShadow = true; this.scene.add(t);
    for (const [r, w] of [[5.1, 0.07], [4.75, 0.025], [3.05, 0.04]]) this.B.add(ring(r, r + w, 90), BRASS, M(0, 0.02, 0));
  }
  pool(x, z, w, c, o, d = w) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-HP), add(c, o)); m.position.set(x, 0.035, z); m.renderOrder = 2; this.scene.add(m); return m; }
  contact(x, z, w, o = 0.4, d = w, ry = 0) { this.cmat ||= new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (g, n) => { const r = g.createRadialGradient(n / 2, n / 2, n * 0.2, n / 2, n / 2, n / 2); r.addColorStop(0, "rgba(38,18,40,.75)"); r.addColorStop(0.55, "rgba(38,18,40,.42)"); r.addColorStop(1, "rgba(38,18,40,0)"); g.fillStyle = r; g.fillRect(0, 0, n, n); }), transparent: true, depthWrite: false }); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-HP), this.cmat); m.position.set(x, 0.026, z); m.rotation.y = ry; m.renderOrder = 1; this.scene.add(m); }

  // ---------- 展示台 ----------
  placeStands(games) {
    { const s = games.filter(g => !g.sub), f = games.filter(g => g.sub), h = f.length >> 1; games = [...f.slice(0, h), ...s, ...f.slice(h)]; }   // よく遊ぶゲームをまん中に
    const n = games.length, T = 105 * Math.PI / 180, N = 400, L = [0]; for (let i = 1; i <= N; i++) { const a = -T + (i - 1) / N * 2 * T, b = -T + i / N * 2 * T; L.push(L[i - 1] + Math.hypot((Math.sin(b) - Math.sin(a)) * RX, (Math.cos(b) - Math.cos(a)) * RZ)); }
    const at = k => { const d = k * L[N]; let i = 1; while (i < N && L[i] < d) i++; const a = -T + (i - 1 + (d - L[i - 1]) / (L[i] - L[i - 1])) / N * 2 * T; return [Math.sin(a) * RX, -Math.cos(a) * RZ, a]; }; this.arc = at;
    const arch = (w, h) => { const r = w / 2, y = h - r, p = []; for (let i = 0; i <= 22; i++) { const a = Math.PI - i / 22 * Math.PI; p.push([Math.cos(a) * r, y + Math.sin(a) * r]); } return [[-r, 0], ...p, [r, 0]]; };
    games.forEach((g, i) => {
      const [x, z] = at(n > 1 ? i / (n - 1) : 0.5), l = Math.hypot(x * 0.42, 5), f = [-x * 0.42 / l, 5 / l], yaw = Math.atan2(f[0], f[1]), m = M(x, 0, z, 0, yaw, 0), p = propOf(g.key), c = new THREE.Color(p.c), q = (h, k) => c.clone().lerp(new THREE.Color(h), k); this.B.at(m); this.G.at(m);
      this.B.add(lathe([[0, 0], [1.42, 0], [1.46, 0.05], [1.46, 0.22], [1.42, 0.28], [0, 0.28]], 48), CREAM).add(tor(1.45, 0.022, 6, 60).rotateX(HP), BRASS, M(0, 0.25, 0))
        .add(ext(shape(arch(2.9, 3.35)), 0.2, 0.03), q(0x2a1c3c, 0.16), M(0, 0, -1.16)).add(ext(shape(arch(2.5, 3.13)), 0.06, 0.015), q(0xffe9d2, 0.2), M(0, 0.02, -1.04)).add(box(3.02, 0.62, 0.16, 0.08), DARK, M(0, 2.62, -0.95));
      this.B.at(null); this.G.at(null);
      const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; this.scene.add(grp);
      const led = new THREE.Mesh(tube(arch(2.7, 3.24).filter((_, k) => k % 1 === 0).map(([a, b]) => [a, b, 0]), 0.032, 90, 6), new THREE.MeshBasicMaterial({ color: 0xffd9a8 })); led.position.z = -1.02; grp.add(led);
      const nm = this.text(g.name, 2.86, 0.56, { color: "#fff3df", glow: "rgba(255,190,110,.95)" }); nm.position.set(0, 2.62, -0.862); grp.add(nm);
      // 模型（ゆっくり左右に向きを変える）
      const tt = new THREE.Group(); tt.position.y = 0.28; grp.add(tt); const b = new Bag(), gl = new Bag(); p.f(b, gl, (s, w, h, o, mm) => { const t = this.text(s, w, h, o); t.applyMatrix4(mm); tt.add(t); }); if (b.n) tt.add(new THREE.Mesh(b.geo(), flat)); if (gl.n) tt.add(new THREE.Mesh(gl.geo(), glow));
      if (p.none && g.icon) { const t = canvasTex(256, 256, (k, w) => { k.beginPath(); k.roundRect ? k.roundRect(6, 6, w - 12, w - 12, 44) : k.rect(6, 6, w - 12, w - 12); k.fillStyle = "#fff"; k.fill(); k.clip(); try { k.drawImage(g.icon, 6, 6, w - 12, w - 12); } catch (e) {} }), s = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.35), new THREE.MeshBasicMaterial({ map: t, transparent: true })); s.position.set(0, 1.0, -0.1); tt.add(s); }
      // 台の前の丸（ここに立つと投票できる）
      const px = x + f[0] * 2.5, pz = z + f[1] * 2.5, pad = new THREE.Group(); pad.position.set(px, 0.03, pz); const rm = new THREE.MeshBasicMaterial({ color: 0xffe2b4, transparent: true, opacity: 0.75, depthWrite: false }), im = add(q(0xffffff, 0.35), 0.35); const r1 = new THREE.Mesh(ring(0.86, 0.94, 56), rm), r2 = new THREE.Mesh(new THREE.PlaneGeometry(3, 3).rotateX(-HP), im); r1.renderOrder = r2.renderOrder = 2; pad.add(r1, r2); this.scene.add(pad);
      this.pool(x + f[0] * 1.6, z + f[1] * 1.6, 6.2, q(0xffc68a, 0.6), 0.42); this.contact(x, z, 4.4, 0.5);
      // まん中の広場から台へのびる線
      { const d = Math.hypot(px, pz), a = Math.atan2(px, pz), L0 = 5.2, L1 = d - 0.98; if (L1 > L0) this.B.add(box(0.05, 0.012, L1 - L0, 0.003), BRASS, M(Math.sin(a) * (L0 + L1) / 2, 0.014, Math.cos(a) * (L0 + L1) / 2, 0, a)); }
      const S = { key: g.key, name: g.name, i, x, z, f, yaw, px, pz, grp, tt, led, pad, r1, r2, rm, im, c: q(0xffffff, 0.3), on: 0, hot: 0, seed: i * 1.7 }; this.stands.push(S); this.solids.push({ x, z, r: 1.55 }, { x: x - f[0] * 1.05 + f[1] * 0.95, z: z - f[1] * 1.05 - f[0] * 0.95, r: 0.6 }, { x: x - f[0] * 1.05 - f[1] * 0.95, z: z - f[1] * 1.05 + f[0] * 0.95, r: 0.6 });
    });
    // 台と台のあいだの植木
    for (let i = 0; i < n - 1; i++) { const [x, z] = at((i + 0.5) / (n - 1)), k = 1.03; this.tree(x * k, z * k, i % 3 === 1 ? 1 : i % 3 === 2 ? 2 : 0); }
    for (const s of [-1, 1]) { this.tree(s * 14.6, 6.6, 1); this.tree(s * 15.6, 4.9, 0); }
  }
  // 植木: 0 = オリーブの木, 1 = まるい植えこみ, 2 = 細い葉
  tree(x, z, kind) {
    const B = this.B, R = this.R, m = M(x, 0, z, 0, R() * TAU, 0); B.at(m); const G = [0x7f9a72, 0x97ac80, 0x6b8a6a, 0xa9b98c]; this.contact(x, z, 1.9);
    B.add(lathe([[0, 0], [0.4, 0], [0.5, 0.62], [0.46, 0.66], [0.42, 0.58], [0, 0.58]], 28), kind === 1 ? 0xc07a5e : kind ? 0x4c4462 : CREAM).add(cyl(0.42, 0.42, 0.02, 24), 0x5a4038, M(0, 0.59, 0));
    const blob = (a, b, c, r, i) => B.add(new THREE.IcosahedronGeometry(r, 1).scale(1, 0.82, 1), G[i % 4], M(a, b, c, R(), R(), R()));
    if (kind === 0) { B.add(tube([[0, 0.55, 0], [0.06, 1.0, 0.03], [-0.05, 1.4, 0], [0.04, 1.8, 0.02]], 0.05, 14, 7), 0x8a6a52); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU * 1.6, r = 0.16 + R() * 0.32; blob(Math.cos(a) * r, 1.72 + i * 0.075 + R() * 0.1, Math.sin(a) * r, 0.24 + R() * 0.14, i); } }
    else if (kind === 1) { blob(0, 0.92, 0, 0.5, 0); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; blob(Math.cos(a) * 0.3, 0.82 + R() * 0.3, Math.sin(a) * 0.3, 0.28, i); } for (let i = 0; i < 11; i++) { const a = R() * TAU, r = 0.25 + R() * 0.28; B.add(sph(0.05, 8, 6), [0xffd9d0, 0xf5b5b0, 0xfff1de][i % 3], M(Math.cos(a) * r, 1.02 + R() * 0.3, Math.sin(a) * r)); } }
    else for (let i = 0; i < 15; i++) { const a = i / 15 * TAU, h = 0.75 + R() * 0.6, o = 0.2 + R() * 0.32; B.add(tube([[Math.cos(a) * 0.06, 0.58, Math.sin(a) * 0.06], [Math.cos(a) * o * 0.4, 0.58 + h * 0.65, Math.sin(a) * o * 0.4], [Math.cos(a) * o, 0.58 + h, Math.sin(a) * o]], 0.032, 7, 4).scale(1, 1, 1), G[(i * 3) % 4]); }
    B.at(null); this.solids.push({ x, z, r: 0.55, go: 1 });
  }

  // ---------- まん中の水と光の輪 ----------
  center() {
    const B = this.B; B.add(lathe([[2.0, 0], [2.42, 0], [2.42, 0.34], [2.36, 0.4], [2.06, 0.4], [2.0, 0.34], [2.0, 0.1]], 72), CREAM).add(tor(2.42, 0.02, 6, 80).rotateX(HP), BRASS, M(0, 0.3, 0)); this.contact(0, 0, 6.4);
    const w = canvasTex(256, 256, (g, n) => { const q = g.createLinearGradient(0, 0, 0, n); q.addColorStop(0, "#ffb98a"); q.addColorStop(0.3, "#c57a9a"); q.addColorStop(0.65, "#5d5a9c"); q.addColorStop(1, "#37407c"); g.fillStyle = q; g.fillRect(0, 0, n, n); g.strokeStyle = "rgba(255,235,215,.28)"; g.lineWidth = 2; for (const r of [28, 52, 80, 112]) { g.beginPath(); g.arc(n / 2, n / 2, r, 0, TAU); g.stroke(); } });
    const water = new THREE.Mesh(disc(2.04, 60), new THREE.MeshBasicMaterial({ map: w })); water.position.y = 0.3; this.scene.add(water); this.water = water;
    B.add(cyl(0.34, 0.26, 0.5, 28), CREAM, M(0, 0.3, 0)); this.halo = new THREE.Group(); const h = new THREE.Mesh(tor(0.98, 0.05, 12, 90), new THREE.MeshBasicMaterial({ color: 0xffe3b8 })), h2 = new THREE.Mesh(tor(0.98, 0.075, 8, 90), new THREE.MeshLambertMaterial({ color: BRASS })); h2.position.z = -0.05; this.halo.add(h, h2); this.halo.position.y = 1.55; this.scene.add(this.halo);
    this.haze = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0xffc27a, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.haze.scale.set(4.6, 4.6, 1); this.haze.position.set(0, 1.55, 0); this.scene.add(this.haze); this.pool(0, 0, 10, 0xffc58c, 0.3);
    this.lan = []; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, g = new THREE.Group(), l = new THREE.Mesh(sph(0.12, 16, 10), new THREE.MeshBasicMaterial({ color: 0xffe6bd })), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0xffb766, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); s.scale.set(0.9, 0.9, 1); g.add(l, s); this.scene.add(g); this.lan.push([g, a, 1.15 + (i % 3) * 0.28]); }
    this.solids.push({ x: 0, z: 0, r: 2.5, go: 1 });
  }
  // ---------- ソファの休憩所 ----------
  lounge(x, z, s, col) {
    const B = this.B, G = this.G, m = M(x, 0, z, 0, s * 0.35, 0), arc = (pts, a0, a1) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 40, a0, a1 - a0); B.at(m); G.at(m); const A0 = s > 0 ? HP * 1.35 : HP * 0.6, A1 = A0 + HP * 2.05;
    B.add(disc(2.7, 56), 0xe9d9c6, M(0, 0.014, 0)).add(ring(2.42, 2.52, 60), col, M(0, 0.02, 0)).add(ring(1.9, 1.96, 60), col, M(0, 0.02, 0));
    const seat = [[1.45, 0.06], [2.3, 0.06], [2.34, 0.4], [2.28, 0.48], [1.5, 0.48], [1.42, 0.4], [1.45, 0.06]], back = [[2.12, 0.42], [2.12, 0.82], [2.22, 0.92], [2.38, 0.9], [2.44, 0.8], [2.42, 0.1]]; B.add(arc(seat, A0, A1), col).add(arc(back, A0, A1), new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.14));
    for (const a of [A0, A1]) B.add(box(0.98, 0.42, 0.06, 0.03), col, M(Math.sin(a) * 1.87, 0.27, Math.cos(a) * 1.87, 0, a - HP));
    const C = [0xfff0dc, 0xe2b04a, 0x7a6a94, 0xf0cfc0]; for (let i = 0; i < 4; i++) { const a = A0 + (A1 - A0) * (0.16 + i * 0.23); B.add(box(0.46, 0.4, 0.17, 0.08), C[i], M(Math.sin(a) * 1.98, 0.68, Math.cos(a) * 1.98, -0.25, a + Math.PI, (i % 2 - 0.5) * 0.4)); }
    B.add(lathe([[0, 0], [0.42, 0], [0.4, 0.04], [0.09, 0.09], [0.07, 0.42], [0.62, 0.44], [0.64, 0.48], [0, 0.49]], 36), 0x4a3a52).add(cyl(0.055, 0.065, 0.16, 14), 0xf28f6b, M(0.24, 0.57, 0.12)).add(cyl(0.055, 0.065, 0.16, 14), 0xffd37a, M(-0.2, 0.57, 0.2)).add(rod([0.24, 0.6, 0.12], [0.29, 0.77, 0.14], 0.008, 6), 0xffffff).add(cyl(0.12, 0.1, 0.03, 18), CREAM, M(-0.08, 0.5, -0.24)); G.add(sph(0.1, 14, 10), 0xffe0ac, M(-0.08, 0.6, -0.24));
    B.at(null); G.at(null); this.pool(x, z, 6, 0xffb272, 0.4); this.contact(x, z, 6.2); const w = v3(0, 0, 0); for (let i = 0; i <= 8; i++) { const a = A0 + (A1 - A0) * i / 8; w.set(Math.sin(a) * 1.9, 0, Math.cos(a) * 1.9).applyMatrix4(m); this.solids.push({ x: w.x, z: w.z, r: 0.62 }); } this.solids.push({ x, z, r: 0.75 });
  }
  // ---------- 屋上のふち・看板 ----------
  edge() {
    const B = this.B, P = [], n = 34, rx = RX + 2.9, rz = RZ + 2.9; for (let i = 0; i <= n; i++) { const a = -HP * 1.16 + i / n * HP * 2.32; P.push([Math.sin(a) * rx, -Math.cos(a) * rz]); }
    B.add(tube(P.map(p => [p[0], 0.14, p[1]]), 0.17, 90, 8), CREAM).add(tube(P.map(p => [p[0], 1.16, p[1]]), 0.035, 90, 8), BRASS); const V = []; P.forEach((p, i) => { B.add(rod([p[0], 0.1, p[1]], [p[0], 1.16, p[1]], 0.025, 8), BRASS); if (i) { const q = P[i - 1]; V.push(q[0], 0.3, q[1], p[0], 0.3, p[1], p[0], 1.1, p[1], q[0], 0.3, q[1], p[0], 1.1, p[1], q[0], 1.1, q[1]); } });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(V, 3)); this.scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffe3d6, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false })));
    // ネオンの看板
    const y = 4.75, z = -(RZ + 2.2); for (const s of [-1, 1]) B.add(rod([s * 3.9, 0, z], [s * 3.9, y + 0.75, z], 0.06), DARK); B.add(rod([-3.9, y - 0.72, z], [3.9, y - 0.72, z], 0.045), DARK).add(rod([-3.9, y + 0.72, z], [3.9, y + 0.72, z], 0.045), DARK);
    const t = canvasTex(1024, 200, (k, w, h) => { k.font = `900 128px ${FONT}`; k.textBaseline = "middle"; const a = "you know ", b = "games", wa = k.measureText(a).width, wb = k.measureText(b).width, q = Math.min(1, 960 / (wa + wb)); k.translate(w / 2, h * 0.53); k.scale(q, q); const x = -(wa + wb) / 2; for (const [s, X, c, e] of [[a, x, "#fff4e2", "#ff9d5c"], [b, x + wa, "#ffe08a", "#ff6fa0"]]) { for (const bl of [38, 18, 8]) { k.shadowColor = e; k.shadowBlur = bl; k.fillStyle = c; k.fillText(s, X, 0); } } });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 1.68), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); s.position.set(0, y, z + 0.08); this.scene.add(s); this.sign = s;
  }
  // ---------- 電球のかざり ----------
  lights() {
    const B = this.B, rx = RX + 1.9, rz = RZ + 1.9, posts = []; for (let i = 0; i < 9; i++) { const a = -HP * 1.12 + i / 8 * HP * 2.24; posts.push([Math.sin(a) * rx, 4.0, -Math.cos(a) * rz]); }
    for (const p of posts) B.add(rod([p[0], 0, p[2]], p, 0.05), DARK).add(sph(0.09, 10, 8), BRASS, M(...p)); const bulbs = [], line = (a, b, sag, n) => { const P = []; for (let i = 0; i <= n; i++) { const k = i / n, q = 1 - (2 * k - 1) ** 2, p = [mix(a[0], b[0], k), mix(a[1], b[1], k) - sag * q, mix(a[2], b[2], k)]; P.push(p); if (i && i < n) bulbs.push([p[0], p[1] - 0.09, p[2]]); } B.add(tube(P, 0.013, n * 2, 4), 0x2e2440); };
    for (let i = 1; i < posts.length; i++) line(posts[i - 1], posts[i], 0.7, 10);
    for (const s of [-1, 1]) line([s * 3.9, 5.5, -(RZ + 2.2)], posts[s > 0 ? 6 : 2], 0.5, 9);
    const p = new Float32Array(bulbs.length * 3); bulbs.forEach((b, i) => p.set(b, i * 3)); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); this.scene.add(new THREE.Points(g, new THREE.PointsMaterial({ map: soft, color: 0xffb668, size: 0.85, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })), new THREE.Points(g, new THREE.PointsMaterial({ map: soft, color: 0xfff3d8, size: 0.3, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
    // 抽選のスポットライト
    const beam = canvasTex(4, 128, (k, w, h) => { const q = k.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "rgba(255,255,255,.0)"); q.addColorStop(0.3, "rgba(255,255,255,.35)"); q.addColorStop(1, "rgba(255,255,255,.75)"); k.fillStyle = q; k.fillRect(0, 0, w, h); });
    this.beam = new THREE.Group(); const c = new THREE.Mesh(cyl(2.1, 0.35, 11, 40, true).translate(0, 5.5, 0), new THREE.MeshBasicMaterial({ map: beam, color: 0xffe2ae, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false })), d = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4).rotateX(-HP), add(0xffe2ae, 0.95)); d.position.y = 0.06; c.renderOrder = d.renderOrder = 5; this.beam.add(c, d); this.beam.visible = false; this.scene.add(this.beam);
  }
  spot(key) { const s = this.stands.find(q => q.key === key); this.beam.visible = !!s; if (s) this.beam.position.set(s.x + s.f[0] * 0.5, 0, s.z + s.f[1] * 0.5); for (const q of this.stands) q.spot = q === s ? 1 : 0; }

  // いちばん近い展示台（投票できる近さのとき）
  near(x, z) { let b = null, d = 2.15; for (const s of this.stands) { const q = Math.hypot(x - s.px, z - s.pz); if (q < d) { d = q; b = s; } } return b; }
  // 動ける場所におさめる（r = 体の半径）
  fit(p, r = 0.42) {
    for (let k = 0; k < 3; k++) { for (const s of this.solids) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), m = s.r + r; if (d < m) { if (d < 1e-4) { p.z += m; continue; } p.x = s.x + dx / d * m; p.z = s.z + dz / d * m; } } const rx = RX + 0.6, rz = p.z < 0 ? RZ + 0.6 : 9.2, e = Math.sqrt(EL(p.x, p.z, rx, rz)); if (e > 1) { p.x /= e; p.z /= e; } } return p;
  }
  // 池や植木に正面からぶつかっても止まらないように、進む向き [vx, vz] をふちに沿わせる
  steer(p, vx, vz, r = 0.42) {
    for (const s of this.solids) { if (!s.go) continue; const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz); if (d > s.r + r + 0.06 || d < 1e-4) continue; const nx = dx / d, nz = dz / d; if (vx * nx + vz * nz >= 0) continue; const v = Math.hypot(vx, vz), q = -vx * nz + vz * nx, k = (q < 0 ? -1 : 1) * Math.max(Math.abs(q), v * 0.75); return [-nz * k, nx * k]; }
    return [vx, vz];
  }
  free(x, z, r = 0.45) { return !this.solids.some(s => Math.hypot(x - s.x, z - s.z) < s.r + r); }
  tick(t, dt, near, votes) {
    for (const s of this.stands) {
      const on = near === s ? 1 : 0, v = votes.has(s.key) ? 1 : 0; s.on += (on - s.on) * Math.min(1, dt * 9); s.hot += (Math.max(v * 0.55, s.spot || 0) - s.hot) * Math.min(1, dt * 8); const e = Math.max(s.on * 0.7, s.hot), p = 0.5 + 0.5 * Math.sin(t * 5);
      s.tt.rotation.y = Math.sin(t * 0.5 + s.seed) * 0.32; s.led.material.color.setRGB(mix(0.82, 1.0, e), mix(0.62, 0.92, e), mix(0.42, 0.66, e)); s.r1.scale.setScalar(1 + s.on * (0.05 + 0.04 * p)); s.rm.opacity = 0.42 + 0.5 * s.on + 0.12 * s.hot; s.im.opacity = 0.2 + 0.55 * s.on + 0.3 * s.hot;
    }
    this.halo.rotation.y = t * 0.35; this.haze.material.opacity = 0.3 + 0.04 * Math.sin(t * 1.3); this.lan.forEach(([g, a, r], i) => { const q = a + t * 0.07; g.position.set(Math.cos(q) * r, 0.37 + Math.sin(t * 1.4 + i) * 0.015, Math.sin(q) * r); }); this.clouds.forEach((c, i) => { c.position.x += dt * (0.25 + i * 0.05); });
  }
}

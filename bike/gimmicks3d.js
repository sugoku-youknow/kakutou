// バイクバトル: ステージのしかけ 7 つの見た目と音（2026-12-23）
// 動きの式と当たり判定は index.html の「ステージのしかけ」。ここは時間 t から形を決めるだけなので、ホストもゲストも同じに見える
import * as THREE from "three";
import { PI, TAU, clamp, lerp, rng, Kit, stageMat, rbox, cyl, sph, torus, ring, cone, tube, rod, ext, lathe, star, blob, nzTex, NZL } from "./stagekit.js";
import { PAL, town } from "./stages3d.js";

const ST = 1 / TAU, rnd = () => Math.random(), rs = () => Math.random() - 0.5;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

const CLT = {}; const cloudTex = (lo = 120) => {   // もくもくの雲（明るさ = 影、アルファ = 形）。lo = いちばん暗い所
  if (CLT[lo]) return CLT[lo]; const c = document.createElement("canvas"), S = 192; c.width = c.height = S; const g = c.getContext("2d"), r = rng(5), e = Math.round((255 - lo) * 0.13);
  for (let i = 0; i < 90; i++) { const k = i / 90, a = r() * TAU, d = Math.sqrt(r()) * S * 0.29 * (1 - k * 0.25), x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d * 0.9 + S * 0.05 - k * S * 0.07, q = S * (0.075 + r() * 0.10), L = Math.round(lo + (255 - lo) * clamp(k * 0.75 + (0.5 - (y / S)) * 0.7 + 0.12, 0, 1)), h = g.createRadialGradient(x - q * 0.2, y - q * 0.3, 0, x, y, q);
    h.addColorStop(0, `rgba(${L},${L},${L},.95)`); h.addColorStop(0.55, `rgba(${L - e},${L - e},${L - e},.62)`); h.addColorStop(1, `rgba(${L - e * 2},${L - e * 2},${L - e * 2},0)`); g.fillStyle = h; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); }
  return CLT[lo] = new THREE.CanvasTexture(c);
};

export function buildGim3D(X) {   // X: { st, AR, DR, GM, group, sf, F: 動きの式, fx: 音・つぶ }
  const { st, AR, DR, GM, group, sf, F, fx } = X, { spawnPart, TX, thump, noiseHit, hsh } = fx, P = PAL[st], C = i => P[((i % P.length) + P.length) % P.length], mat = stageMat(sf);
  const make = (fn, y0 = -1e9) => { const k = new Kit(sf); k.sec = 1; k.y0 = y0; fn(k); const g = new THREE.Group(); k.build(g, mat); return g; };
  const put = (g, x, y, z, ry = 0) => { g.position.set(x, y, z); g.rotation.y = ry; group.add(g); return g; };
  const flat = (geo, color, op) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); m.renderOrder = 6; m.visible = false; return m; };
  const v1 = new THREE.Vector3(), near = (o, x, y, z) => Math.hypot(o.cam.x - x, o.cam.y - y, o.cam.z - z), vol = (d, r) => clamp(1 - d / r, 0, 1);
  const V = { st, tick() {}, reset() {}, mist: cloudTex(214) }, mist = V.mist;

  if (st === 0) {   // ---------- 回転クッションバー
    const R1 = GM.barR, R0 = DR - 2, n = Math.max(6, Math.round((R1 - 1.2 - R0) / 3.2)), L = (R1 - 1.2 - R0) / n;
    const roll = make(k => {
      for (let i = 0; i < n; i++) { const x = R0 + L * (i + 0.5); k.add(new THREE.CapsuleGeometry(0.52, L - 1.06, 8, 26).rotateZ(PI / 2).translate(x, 0, 0), "vinyl", 0xfff8ee, { c2: 0xf0463f, f: (a, b, c) => Math.atan2(c, b) * ST + a * 0.34, ao: 0 }); k.add(torus(0.36, 0.11, 8, 24).rotateY(PI / 2).translate(R0 + L * (i + 1), 0, 0), "vinyl", 0xffc83d, { ao: 0 }); }
      k.add(sph(0.95, 32, 22).translate(R1 - 0.35, 0, 0), "vinyl", 0xffc83d, { c2: 0xfff8ee, f: (a, b, c) => Math.atan2(c, b) * ST * 4, ao: 0 });
    });
    const fix = make(k => {   // 根もとの台車と、先を支える車輪
      k.add(rbox(3, 1.3, 1.9, 0.3, 3).translate(DR + 0.6, 0.1, 0), "vinyl", 0x7d6bf0, { ao: 0 }); for (const s of [-1, 1]) { k.add(cyl(0.34, 0.34, 0.3, 20).rotateX(PI / 2).translate(DR + 1.3, -0.68, s * 0.8), "rubber", 0x3a3644, { ao: 0 }); k.add(sph(0.16, 12, 8).translate(DR + 2.12, 0.1, s * 0.6), "metal", 0xdfe4ec, { me: 1, ao: 0 }); }
      k.add(rod([R1 - 1.35, -0.3, 0], [R1 - 1.35, -0.62, 0], 0.09, 10), "metal", 0xdfe4ec, { me: 1, ao: 0 }); k.add(cyl(0.3, 0.3, 0.22, 20).rotateX(PI / 2).translate(R1 - 1.35, -0.72, 0), "rubber", 0x3a3644, { ao: 0 });
    });
    const arms = [0, 1].map(j => { const a = new THREE.Group(), r = j ? roll.clone() : roll; a.add(r, j ? fix.clone() : fix); a.position.y = 1.02; group.add(a); return { a, r, last: 0 }; });
    group.add(make(k => {   // バーがとどく所のしるし・根もとのレール
      k.add(new THREE.RingGeometry(R1 + 0.9, R1 + 1.6, 200, 1).rotateX(-PI / 2).translate(0, 0.07, 0), "vinyl", 0xffc83d, { c2: 0x3a3150, f: (x, y, z) => Math.atan2(z, x) * ST * 72, ao: 0 });
      k.add(ring(DR + 1.3, 0.12, 128, 8).translate(0, 0.1, 0), "metal", 0xdfe4ec, { me: 1, ao: 0 });
    }));
    V.tick = o => {
      const A = F.barA(o.t);
      arms.forEach((q, j) => {
        const a = A + j * PI; q.a.rotation.y = -a; q.r.rotation.x = a * 9; if (!o.me || !o.me.alive) { q.last = 0; return; }
        const c = Math.cos(a), s = Math.sin(a), al = o.me.x * c + o.me.z * s, la = o.me.z * c - o.me.x * s, side = al > 0 && al < R1 + 1 && Math.abs(la) < 14 ? Math.sign(la) : 0;
        if (side && q.last && side !== q.last) noiseHit(0.4, 0.3, "bandpass", 1400, 260);   // ブンッと通りすぎる
        q.last = side;
      });
    };
  } else if (st === 1) {   // ---------- クッキーの型ぬき
    const R = F.PR.R, H = F.PR.H, N = 96, ear = a => { const c = 0.80 * R, e = 0.32 * R; let r = 0.90 * R; for (const b of [PI * 0.25, PI * 0.75]) { const d = c * Math.cos(a - b), q = e * e - c * c + d * d; if (q > 0 && d > 0) r = Math.max(r, d + Math.sqrt(q)); } return r; };
    const KIND = [a => R * (0.94 + 0.06 * Math.cos(a * 8)), a => R * (0.87 + 0.15 * Math.cos((a - PI / 2) * 5)), ear, a => R * (0.975 + 0.025 * Math.cos(a * 22))];
    const pts = (f, k) => { const p = []; for (let i = 0; i < N; i++) { const a = i / N * TAU, r = f(a) * k; p.push([Math.cos(a) * r, Math.sin(a) * r]); } return p; };
    const slab = (f, k, h, bv) => { const g = ext(pts(f, k), h, bv).rotateX(-PI / 2); g.computeBoundingBox(); return g.translate(0, -g.boundingBox.min.y, 0); };
    const wall = (f, a, b, h) => { const s = new THREE.Shape(pts(f, b).map(p => new THREE.Vector2(...p))); s.holes.push(new THREE.Path(pts(f, a).reverse().map(p => new THREE.Vector2(...p)))); return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 4 }).rotateX(-PI / 2); };
    const ICE = [0xff9cc4, 0xffe08a, 0xf6d7b0, 0x9fe6d2], SPR = [0xff4f6b, 0x37a0ff, 0xffffff, 0x8a63ff, 0x5ac85a];
    const cookie = KIND.map((f, j) => make(k => {
      const r = rng(31 + j); k.add(slab(f, 0.99, H, 0.28), "biscuit", (x, y, z) => { const t = smooth(0.2, 1.6, y); return new THREE.Color(0xb9793c).lerp(new THREE.Color(0xf3c887), t).getHex(); }, { ao: 0 });
      if (j === 2) { for (const s of [-1, 1]) { k.add(sph(0.62, 20, 14).scale(1, 0.45, 1).translate(s * 1.9, H + 0.06, -1.0), "choco", 0x8a5232, { ao: 0, sc: 3 }); k.add(cyl(0.95, 1.05, 0.2, 28).translate(s * 0.565 * R, H + 0.05, -0.565 * R), "cream", 0xffb0c8, { ao: 0 }); } k.add(cyl(1.9, 2.1, 0.26, 40).scale(1.15, 1, 0.9).translate(0, H + 0.08, 1.4), "cream", 0xfff2dc, { ao: 0 }); k.add(sph(0.6, 20, 14).scale(1.2, 0.5, 0.9).translate(0, H + 0.25, 0.9), "choco", 0x7a4326, { ao: 0, sc: 3 }); }
      else { k.add(slab(f, 0.8, 0.34, 0.12).translate(0, H - 0.08, 0), "cream", ICE[j], { ao: 0 }); for (let i = 0; i < 46; i++) { const a = r() * TAU, d = Math.sqrt(r()) * f(a) * 0.70; k.at(Math.cos(a) * d, H + 0.3, -Math.sin(a) * d, r() * PI, () => k.add(new THREE.CapsuleGeometry(0.11, 0.42, 3, 8).rotateZ(PI / 2), "vinyl", SPR[i % 5], { ao: 0 })); } }
    }));
    const cutter = KIND.map(f => make(k => {
      k.add(wall(f, 1.02, 1.055, 3.4), "metal", 0xf0f3f8, { me: 1, ao: 0, ro: 0.8 }); k.add(wall(f, 1.0, 1.10, 0.35).translate(0, 3.3, 0), "vinyl", 0xf2475f, { ao: 0 });
      for (const q of [0, PI / 2]) k.at(0, 3.5, 0, q, () => k.add(tube([[-R * 0.95, 0, 0], [-R * 0.6, 1.5, 0], [0, 2.1, 0], [R * 0.6, 1.5, 0], [R * 0.95, 0, 0]], 0.26, 36, 12), "metal", 0xdfe4ec, { me: 1, ao: 0 }));
      k.add(cyl(1.3, 1.5, 1.1, 36).translate(0, 5.9, 0), "vinyl", 0xf2475f, { ao: 0 }); k.add(cyl(0.62, 0.62, 34, 24).translate(0, 23, 0), "metal", 0xe6b850, { me: 1, ao: 0 });
    }));
    const hz = new THREE.RingGeometry(R + 0.7, R + 1.35, 72, 1).rotateX(-PI / 2), spots = GM.press.map((q, i) => {
      const j = i % 4, ck = put(cookie[j].clone(), q.x, 0, q.z, q.rot), ct = put(cutter[j].clone(), q.x, 0, q.z, q.rot), sh = flat(new THREE.ShapeGeometry(new THREE.Shape(pts(KIND[j], 1.04).map(p => new THREE.Vector2(...p)))).rotateX(-PI / 2), 0xd01028, 0.5), hr = flat(hz, 0xff2a3a, 0.9);
      sh.position.set(q.x, 0.06, q.z); sh.rotation.y = q.rot; hr.position.set(q.x, 0.07, q.z); group.add(sh, hr); ck.visible = ct.visible = false; return { q, ck, ct, sh, hr };
    });
    V.tick = o => {
      for (const s of spots) s.ck.visible = s.ct.visible = s.sh.visible = s.hr.visible = false;
      F.prEach(o.t, (i, u) => {
        const s = spots[i], q = s.q, d = near(o, q.x, 1, q.z), W = F.PR.W;
        if (u < 0) { const k = 1 + u / W; s.sh.visible = s.hr.visible = true; s.sh.scale.setScalar(0.35 + 0.65 * smooth(0, 0.8, k)); s.sh.material.opacity = 0.3 + 0.4 * k; s.hr.material.opacity = Math.floor(o.t * (k > 0.6 ? 9 : 5)) % 2 ? 0.95 : 0.35; }
        if (u > -W && u < 1.7) { s.ct.visible = true; s.ct.position.y = u < -0.26 ? 17 + 9 * (1 - smooth(-W, -W + 1.2, u)) + Math.sin(o.t * 9) * 0.15 : u < 0 ? 17 * (1 - ((u + 0.26) / 0.26) ** 2) : u < 0.55 ? 0 : 30 * smooth(0.5, 1.7, u); }
        if (u >= 0) { s.ck.visible = true; s.ck.position.y = -(H + 0.6) * (1 - F.prH(u)); if (u > F.PR.KEEP - 0.6) s.ck.position.x = q.x + Math.sin(o.t * 50) * 0.05; else s.ck.position.x = q.x; }
        if (o.hit(u)) {
          if (d < 130) { thump(95, 32, 0.45, 0.6 * vol(d, 130)); noiseHit(0.35, 0.4 * vol(d, 130), "lowpass", 1800, 200); o.shake(0.5 * vol(d, 45)); }
          if (d < 110) for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, r = R + 0.8; spawnPart(TX.puff, k % 3 ? 0xf1cf9a : 0xfff4e2, false, q.x + Math.cos(a) * r, 0.5, q.z + Math.sin(a) * r, Math.cos(a) * (5 + rnd() * 4), 2 + rnd() * 3, Math.sin(a) * (5 + rnd() * 4), 0.7, 1.1, 2.8, 5, 1); }
        }
        if (o.hit(u + 0.26) && d < 60) noiseHit(0.26, 0.2 * vol(d, 60), "bandpass", 500, 2600);
        if (o.hit(u - F.PR.KEEP) && d < 60) noiseHit(0.5, 0.15 * vol(d, 60), "lowpass", 500, 120);
      });
    };
  } else if (st === 2) {   // ---------- 組みかわる町
    const H = GM.town.map(q => { const g = put(make(k => town(k, q, C), 0), q.x, 0, q.z); return { q, g, bz: 0 }; });
    group.add(make(k => { for (const q of GM.town) k.at(q.x, 0, q.z, 0, () => {   // 建物が出入りする区画のふた
      k.add(rbox(q.w + 1.2, 0.07, q.d + 1.2, 0.02).translate(0, 0.035, 0), "studs", C(q.c)); for (const s of [-1, 1]) { k.add(rbox(q.w + 1.9, 0.12, 0.34, 0.05).translate(0, 0.06, s * (q.d / 2 + 0.78)), "wood", 0xf6c94a, { c2: 0x3a3448, f: x => x * 0.42, ao: 0 }); k.add(rbox(0.34, 0.12, q.d + 1.9, 0.05).translate(s * (q.w / 2 + 0.78), 0.06, 0), "wood", 0xf6c94a, { c2: 0x3a3448, f: (x, y, z) => z * 0.42, ao: 0 }); } }); }, 0));
    const n = GM.town.length, bl = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), Math.max(1, n)), M = new THREE.Matrix4();
    bl.renderOrder = 6; bl.frustumCulled = false; bl.count = 0; group.add(bl);
    V.tick = o => {
      const t = o.t, N = F.twN(t), left = F.twLeft(t), u = F.twU(t), warn = left < F.TW.W; let c = 0;
      for (const h of H) {
        const q = h.q, k = F.twK(q, t), mv = k > 0 && k < 1; h.g.visible = k > 0.001; h.g.position.y = -(q.h + 5.4) * (1 - k);
        const sh = mv ? 0.07 : warn && k === 1 && !F.twOn(q, N + 1) ? 0.035 : 0; h.g.position.x = q.x + (sh ? Math.sin(t * 61 + q.x) * sh : 0); h.g.position.z = q.z + (sh ? Math.cos(t * 53 + q.z) * sh : 0);
        if (warn && k === 0 && F.twOn(q, N + 1) || u < F.TW.SH && F.twOn(q, N) && !F.twOn(q, N - 1)) bl.setMatrixAt(c++, M.makeScale(q.w + 1, 1, q.d + 1).setPosition(q.x, 0.13, q.z));
        if (mv && rnd() < 0.3 && near(o, q.x, 1, q.z) < 50) { const e = rnd() < 0.5, x = q.x + (e ? rs() * q.w : (rnd() < 0.5 ? -1 : 1) * (q.w / 2 + 0.6)), z = q.z + (e ? (rnd() < 0.5 ? -1 : 1) * (q.d / 2 + 0.6) : rs() * q.d); spawnPart(TX.puff, 0xf3e2c6, false, x, 0.4, z, (x - q.x) * 0.4, 1.2 + rnd(), (z - q.z) * 0.4, 0.7, 0.9, 2.2, 0, 0.9); }
      }
      bl.count = c; if (c) bl.instanceMatrix.needsUpdate = true; bl.material.opacity = Math.floor(t * (left < 1.2 || u < 1 ? 9 : 5)) % 2 ? 0.8 : 0.25;
      if (!o.me) return;
      for (const e of [3, 2, 1]) if (o.hit(e - left)) { thump(1040, 1030, 0.14, 0.12); thump(780, 775, 0.2, 0.1); }
      if (o.hit(u)) { noiseHit(2.2, 0.32, "lowpass", 320, 90); thump(70, 40, 1.6, 0.35); o.shake(0.16); }
      if (o.hit(u - 2.15)) { thump(120, 45, 0.3, 0.4); o.shake(0.14); }
    };
  } else if (st === 3) {   // ---------- 大波にのれ
    const NL = 56, B = [[-30, 0], [-22, 0.04], [-15, 0.15], [-10, 0.36], [-7, 0.62], [-5, 0.86], [-3.4, 1], [-2, 1.02], [-0.7, 0.98], [0.5, 0.87], [1.1, 0.74], [0.4, 0.70], [-0.9, 0.62], [-1.9, 0.46], [-2.1, 0.30], [-1.4, 0.14], [0.2, 0.05], [2.4, 0]], NP = B.length, nv = (NL + 1) * NP;
    const g = new THREE.BufferGeometry(), pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), al = new Float32Array(nv), idx = [];
    for (let i = 0; i < NL; i++) for (let j = 0; j < NP - 1; j++) { const a = i * NP + j, b = a + NP; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setAttribute("al", new THREE.BufferAttribute(al, 1)); g.setIndex(idx);
    const U = { uTime: { value: 0 }, uNz: { value: nzTex() }, uK: { value: 1 } }, m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.14, side: THREE.DoubleSide, transparent: true });
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U);
      sh.vertexShader = "attribute float al; varying float vAl; varying vec2 vQ; varying float vHy;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vAl=al; vQ=uv; vHy=position.y/5.2;");
      sh.fragmentShader = "varying float vAl; varying vec2 vQ; varying float vHy; uniform float uTime,uK; float fo;\n" + NZL + sh.fragmentShader
        .replace("#include <map_fragment>", `float n1=nz(vec2(vQ.x*.55,vQ.y*9.-uTime*2.6)),n2=nz(vec2(vQ.x*1.7+9.,vQ.y*22.-uTime*5.)),n3=nz(vec2(vQ.x*5.,vQ.y*50.-uTime*8.)); float n=n1*.5+n2*.32+n3*.18;
          vec3 cw=mix(vec3(.004,.17,.33),vec3(.02,.50,.62),smoothstep(.05,.62,vHy)); cw=mix(cw,vec3(.24,.86,.80),smoothstep(.55,1.,vHy)*.8);
          fo=smoothstep(.50,.62,n+.42*smoothstep(.30,.42,vQ.y)*smoothstep(.70,.60,vQ.y)-.12); fo=max(fo,smoothstep(.42,.60,n+.34*smoothstep(.88,.99,vQ.y))); fo=max(fo,.85*smoothstep(.55,.70,n+.20*smoothstep(.28,.06,vQ.y)));
          diffuseColor.rgb=mix(cw,vec3(.93,.98,1.),clamp(fo,0.,1.)); diffuseColor.a=vAl*mix(.94,1.,fo);`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(.10,.8,clamp(fo,0.,1.));")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=cw*.30*smoothstep(.45,1.,vHy)*(1.-fo);"); };
    m.customProgramCacheKey = () => "bigwave";
    const w = new THREE.Mesh(g, m); w.frustumCulled = false; w.visible = false; w.castShadow = false; w.receiveShadow = true; w.renderOrder = 7; group.add(w);
    const gull = make(k => { k.add(sph(0.5, 14, 10).scale(0.8, 0.7, 1.6), "vinyl", 0xffffff, { ao: 0 }); k.add(cone(0.14, 0.5, 8).rotateX(PI / 2).translate(0, 0, 0.95), "vinyl", 0xffb02e, { ao: 0 }); }), wing = s => make(k => k.add(rbox(2.2, 0.08, 0.8, 0.04).translate(s * 1.1, 0, 0), "vinyl", 0xf4f4f4, { ao: 0 })), W0 = [wing(-1), wing(1)];
    const gulls = Array.from({ length: 6 }, (_, k) => { const q = new THREE.Group(), a = W0.map(x => x.clone()); q.add(gull.clone(), ...a); group.add(q); return { g: q, w: a, r: AR * 0.35 + k * 11, y: 18 + (k % 3) * 6, v: (k % 2 ? 1 : -1) * (0.12 + k * 0.02), a0: k * 1.1 }; });
    let roar = 0;
    V.tick = o => {
      for (const q of gulls) { const a = q.a0 + o.clk * q.v, s = Math.sign(q.v); q.g.position.set(Math.cos(a) * q.r, q.y + Math.sin(o.clk * 0.7 + q.a0) * 2, Math.sin(a) * q.r); q.g.rotation.y = Math.atan2(-Math.sin(a) * s, Math.cos(a) * s); const f = Math.sin(o.clk * 7 + q.a0) * 0.55; q.w[0].rotation.z = -f; q.w[1].rotation.z = f; }
      const S = F.waveSt(o.t); w.visible = !!S && S.u > 0; U.uTime.value = o.t; if (!S) return;
      const { dx, dz, s, u } = S, cam = o.cam, dist = Math.abs(cam.x * dx + cam.z * dz - s); roar -= o.dt;
      if (o.me && roar <= 0) { roar = 0.22; const v = u < 0 ? 0.05 + 0.10 * (1 + u / F.WV.W) : 0.12 + 0.34 * vol(dist, 90); noiseHit(0.5, v, "lowpass", u < 0 ? 260 : 700, u < 0 ? 180 : 300); if (u > 0) o.shake(0.12 * vol(dist, 40)); }
      if (u < 0) { if (rnd() < 0.7) { const la = rs() * 2 * AR * 0.9, a = -Math.sqrt(AR * AR - la * la) - 1; spawnPart(mist, 0xe8fbff, false, dx * a + dz * la, 1 + 4 * (1 + u / F.WV.W), dz * a - dx * la, dx * 5, 5 + rnd() * 6, dz * 5, 0.9, 1.6, 4, 9, 0.95); } return; }
      const Hh = F.WV.H * S.k;
      for (let i = 0; i <= NL; i++) { const v = i / NL * 2 - 1; for (let j = 0; j < NP; j++) {
        const [bz, by] = B[j], x0 = v * AR, wob = (Math.sin(x0 * 0.13 + o.t * 1.7) * 0.8 + Math.sin(x0 * 0.31 - o.t * 2.3) * 0.45) * (j > 3 ? 1 : j / 4), a = clamp(s + bz * (0.55 + 0.45 * S.k) + wob, -AR - 1.5, AR - 0.6), la = v * Math.sqrt(Math.max(0, (AR - 0.4) ** 2 - a * a)), y = by * Hh * (0.93 + 0.09 * Math.sin(x0 * 0.09 + o.t * 1.1) + 0.05 * Math.sin(x0 * 0.41 + o.t * 2.9)) + 0.06, p = i * NP + j;
        pos[p * 3] = dx * a + dz * la; pos[p * 3 + 1] = y; pos[p * 3 + 2] = dz * a - dx * la; uv[p * 2] = v * AR / 5; uv[p * 2 + 1] = j / (NP - 1); al[p] = smooth(0, 2.2, j) * smooth(0, 0.12, S.k); } }
      for (const n of ["position", "uv", "al"]) g.attributes[n].needsUpdate = true; g.computeVertexNormals();
      const cl = cam.x * dz - cam.z * dx;   // しぶき（カメラの近くだけ）
      if (dist < 110) for (let k = 0; k < 2; k++) { const la = clamp(cl + rs() * 90, -AR, AR), lim = Math.sqrt(Math.max(0, AR * AR - s * s)); if (Math.abs(la) > lim) continue; const low = k && rnd() < 0.5, a = s + (low ? 1.5 : 0.4); spawnPart(mist, 0xf4fdff, false, dx * a + dz * la, low ? 0.6 : Hh * 0.95, dz * a - dx * la, dx * (30 + rnd() * 8) + rs() * 4, low ? 3 + rnd() * 3 : 2 + rnd() * 5, dz * (30 + rnd() * 8) + rs() * 4, 0.6, 1.8, 4.6, 12, 0.8); }
    };
  } else if (st === 4) {   // ---------- ワープの鏡
    const COL = [0xff4fb4, 0x35d0ff], hw = 3.45, h0 = 2.3, sp = new THREE.Shape(); sp.moveTo(-hw, 0.1); sp.lineTo(hw, 0.1); sp.lineTo(hw, h0); sp.absarc(0, h0, hw, 0, PI, false); sp.lineTo(-hw, 0.1);
    const line = r => { const p = [[-r, 0.1, 0], [-r, h0 * 0.5, 0]]; for (let i = 0; i <= 14; i++) { const a = PI - i / 14 * PI; p.push([Math.cos(a) * r, h0 + Math.sin(a) * r, 0]); } p.push([r, h0 * 0.5, 0], [r, 0.1, 0]); return p; };
    const fr = COL.map(c => make(k => {
      k.add(tube(line(3.85), 0.4, 90, 16), "metal", 0xf0c050, { me: 1, ao: 0 }); for (const z of [-0.4, 0.4]) k.add(tube(line(3.52).map(p => [p[0], p[1], z]), 0.1, 90, 8), "vinyl", c, { em: 1.2, ao: 0 });
      for (let i = 0; i <= 16; i++) { const a = i / 16 * PI; for (const z of [-0.36, 0.36]) k.add(sph(0.15, 10, 8).translate(Math.cos(a) * 3.92, h0 + Math.sin(a) * 3.92, z), "vinyl", i % 2 ? c : 0xffe9b0, { em: 1.3, ao: 0 }); }
      for (const s of [-1, 1]) { k.add(rbox(1.5, 0.7, 1.7, 0.12, 2).translate(s * 4, 0.35, 0), "wood", 0x7a3f8a); k.add(rbox(1.15, 0.5, 1.3, 0.1, 2).translate(s * 4, 0.9, 0), "metal", 0xf0c050, { me: 1 }); k.add(sph(0.42, 20, 14).translate(s * 4, 1.45, 0), "vinyl", c, { em: 0.9, ao: 0 }); }
      k.add(star(0.95, 0.4).translate(0, h0 + 4.85, -0.2), "vinyl", c, { em: 0.9, ao: 0 });
    }, 0));
    const mk = c => new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color(c) }, uF: { value: 0 }, uNz: { value: nzTex() } },
      vertexShader: "varying vec2 q; varying vec3 vN,vP; void main(){ q=position.xy; vN=normalMatrix*normal; vec4 mv=modelViewMatrix*vec4(position,1.); vP=mv.xyz; gl_Position=projectionMatrix*mv; }",
      fragmentShader: `varying vec2 q; varying vec3 vN,vP; uniform float uT,uF; uniform vec3 uC;\n${NZL}
        void main(){ vec2 c=q-vec2(0.,2.6); float r=length(c),an=atan(c.y,c.x); float d=q.y<${h0.toFixed(2)}?${hw.toFixed(2)}-abs(q.x):${hw.toFixed(2)}-length(q-vec2(0.,${h0.toFixed(2)}));
          float sw=nz(vec2(an*2.5465+r*1.1-uT*.7+64.,r*1.6-uT*1.4+64.)),s2=nz(vec2(an*5.093-r*1.7+uT*.5+64.,r*3.-uT*2.2+64.)); float rp=.5+.5*sin(r*5.-uT*5.);
          float df=pow(1.-abs(dot(normalize(vN),normalize(-vP))),1.5);
          float st=smoothstep(.965,1.,sin((q.x+q.y*.8)*.55-uT*.9))*.55+smoothstep(.985,1.,sin((q.x+q.y*.8)*.55-uT*.9+.45))*.4;
          vec3 k=mix(uC*.10+vec3(.01,.01,.04),uC*.42,smoothstep(.30,.72,sw)); k+=uC*smoothstep(.55,.9,s2)*.35+(uC*.4+.25)*st+uC*rp*.05+uC*df*.12; k+=uC*.75*smoothstep(.6,.0,d)+(uC*.5+.2)*smoothstep(1.5,.0,r)*.5; k=mix(k,uC*.5+vec3(1.3),uF);
          gl_FragColor=vec4(k,mix(.90,1.,uF)); #include <colorspace_fragment>
        }`.replace("; #include", ";\n#include") });
    const geo = new THREE.ShapeGeometry(sp, 24), gs = GM.warps.map(q => { put(fr[q.pair].clone(), q.x, 0, q.z, q.h); const m = new THREE.Mesh(geo, mk(COL[q.pair])); m.position.set(q.x, 0, q.z); m.rotation.y = q.h; m.renderOrder = 7; group.add(m); return { q, m, f: 0 }; });
    V.warp = i => { for (const j of [i, GM.warps[i].to]) { gs[j].f = 1; const q = gs[j].q, c = COL[q.pair]; for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, x = Math.cos(a) * 2.6, y = 2.6 + Math.sin(a) * 2.4; spawnPart(TX.glow, k % 3 ? c : 0xffffff, true, q.x + Math.cos(q.h) * x, y, q.z - Math.sin(q.h) * x, Math.cos(q.h) * x * 2 + rs() * 6, rs() * 6, -Math.sin(q.h) * x * 2 + rs() * 6, 0.6, 0.9, 0.2, 0, 1); } } };
    V.tick = o => { for (const s of gs) { s.f = Math.max(0, s.f - o.dt * 2.6); s.m.material.uniforms.uT.value = o.clk + s.q.pair * 7; s.m.material.uniforms.uF.value = s.f * s.f * 0.85; if (rnd() < 0.10 && near(o, s.q.x, 2, s.q.z) < 70) { const x = rs() * 6; spawnPart(TX.glow, COL[s.q.pair], true, s.q.x + Math.cos(s.q.h) * x, 0.5 + rnd() * 4, s.q.z - Math.sin(s.q.h) * x, rs() * 2, 1 + rnd(), rs() * 2, 0.9, 0.35, 0.1, 0, 0.9); } } };
  } else if (st === 5) {   // ---------- グラインドレール
    const RC = [0xf0702a, 0x2fa9bd, 0xe0508c];
    group.add(make(k => GM.rails.forEach((R, i) => {
      const at = (s, dy = 0) => { const j = clamp(Math.round(s), 0, R.n - 1); return [R.x[j], R.y[j] + dy, R.z[j]]; }, line = (dy, st0) => { const p = []; for (let s = 0; s < R.n - 1; s += st0) p.push(at(s, dy)); p.push(at(R.n - 1, dy)); return p; }, c = RC[i % 3], top = -0.12;
      k.add(tube(line(top, 3), 0.17, Math.round(R.L * 1.1), 12), "metal", 0xf2f5fa, { me: 1, ro: 0.7, ao: 0 }); k.add(tube(line(top - 0.5, 4), 0.1, Math.round(R.L * 0.7), 8), "vinyl", c, { ao: 0, em: 0.12 });
      for (let s = 2; s < R.n - 2; s += 3) { const a = at(s, top), b = at(s + 1.5, top - 0.5); k.add(rod(a, b, 0.055, 6), "vinyl", c, { ao: 0 }); k.add(rod(b, at(s + 3, top), 0.055, 6), "vinyl", c, { ao: 0 }); }
      for (let s = 3; s < R.n - 2; s += 9) { const a = at(s, top - 0.5); k.add(rod([a[0], 0, a[2]], a, 0.12, 10), "metal", 0xc9ced8, { me: 1 }); k.add(cyl(0.42, 0.55, 0.14, 20).translate(a[0], 0.07, a[2]), "metal", 0x8b929e, { me: 0.8 }); }
      for (const s of [0, R.n - 1]) { const a = at(s, top), b = at(s ? s - 1 : 1, top); k.at(a[0], a[1], a[2], Math.atan2(b[0] - a[0], b[2] - a[2]), () => { k.add(torus(0.62, 0.13, 12, 32), "vinyl", c, { em: 0.35, ao: 0 }); k.add(sph(0.26, 18, 12), "vinyl", 0xffd23a, { em: 0.4, ao: 0 }); }); k.add(rod([a[0], 0, a[2]], a, 0.12, 10), "metal", 0xc9ced8, { me: 1 }); }
    }), 0));
    let gs = 0;
    V.tick = o => {
      gs -= o.dt;
      for (const b of o.bikes) if (b.alive && b.rl) {
        const bx = b.x - Math.sin(b.h) * 0.7, bz = b.z - Math.cos(b.h) * 0.7; if (near(o, bx, b.y, bz) < 90) for (let k = 0; k < 3; k++) spawnPart(TX.glow, k ? 0xffb53a : 0xfff2b0, true, bx + rs() * 0.3, b.y + 0.1, bz + rs() * 0.3, -Math.sin(b.h) * b.spd * 0.35 + rs() * 7, 1 + rnd() * 5, -Math.cos(b.h) * b.spd * 0.35 + rs() * 7, 0.3 + rnd() * 0.25, 0.5, 0.08, 18, 1);
        if (b === o.me && gs <= 0) { gs = 0.07; const f = 1700 + b.spd * 45; noiseHit(0.13, 0.13, "bandpass", f, f * 1.12); }
      }
    };
  } else if (st === 6) {   // ---------- なだれ
    const NL = 48, NV = 24, nv = (NL + 1) * (NV + 1), g = new THREE.BufferGeometry(), pos = new Float32Array(nv * 3), idx = [];
    for (let i = 0; i < NL; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    const U = { uNz: { value: nzTex() } }, m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, side: THREE.DoubleSide });
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); sh.vertexShader = "varying vec3 vW;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vW=(modelMatrix*vec4(position,1.)).xyz;");
      sh.fragmentShader = "varying vec3 vW;\n" + NZL + "float sh2(vec2 p){ return nz(p*.16)*.62+nz(p*.47+7.)*.28+nz(p*1.6+3.)*.10; }\n" + sh.fragmentShader
        .replace("#include <map_fragment>", "float h0=sh2(vW.xz),hx=sh2(vW.xz+vec2(.25,0.)),hz=sh2(vW.xz+vec2(0.,.25)); diffuseColor.rgb=mix(vec3(.40,.62,.95),vec3(.86,.94,1.),smoothstep(.28,.60,h0));")
        .replace("#include <normal_fragment_maps>", "normal=normalize(normal+(viewMatrix*vec4(-(hx-h0)*2.6,0.,-(hz-h0)*2.6,0.)).xyz);"); };
    m.customProgramCacheKey = () => "avalanche";
    const w = new THREE.Mesh(g, m); w.frustumCulled = false; w.visible = false; w.castShadow = w.receiveShadow = true; w.renderOrder = 3; group.add(w);
    const NB = 46, rk = make(k => k.add(blob(1, 0.22, 2, 5), "snow", 0xffffff, { ao: 0 })).children[0], bi = new THREE.InstancedMesh(rk.geometry, mat, NB), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), p0 = new THREE.Vector3(), s0 = new THREE.Vector3(); bi.castShadow = true; bi.frustumCulled = false; bi.visible = false; group.add(bi);
    // 先頭の雪けむり（全体に 1 まいの Points。つぶの数は変わらない）
    const NC = 320, cg = new THREE.BufferGeometry(), cp = new Float32Array(NC * 3), cs = new Float32Array(NC), cc = new Float32Array(NC); cg.setAttribute("position", new THREE.BufferAttribute(cp, 3)); cg.setAttribute("sz", new THREE.BufferAttribute(cs, 1)); cg.setAttribute("sd", new THREE.BufferAttribute(cc, 1));
    const cm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: cloudTex() }, uA: { value: 1 }, uH: { value: 400 } },
      vertexShader: "attribute float sz,sd; varying float vS,vR,vF; uniform float uH; void main(){ vS=sd; vR=sd*40.; vec4 mv=modelViewMatrix*vec4(position,1.); vF=smoothstep(2.,9.,-mv.z); gl_Position=projectionMatrix*mv; gl_PointSize=min(sz*uH/max(1.,-mv.z),900.); }",
      fragmentShader: "uniform sampler2D map; uniform float uA; varying float vS,vR,vF; void main(){ vec2 p=gl_PointCoord-.5; float w=(vS-.5)*1.1,c=cos(w),s=sin(w); if(fract(vS*7.3)>.5) p.x=-p.x; vec2 q=vec2(p.x*c-p.y*s,-(p.x*s+p.y*c))+.5; vec4 m=texture2D(map,clamp(q,0.,1.)); float a=m.a*uA*vF; if(a<.01) discard; vec3 k=mix(vec3(.30,.50,.84),vec3(1.05),smoothstep(.40,.92,m.r/max(m.a,.01)*m.a+vS*.10)); gl_FragColor=vec4(k,a);\n#include <colorspace_fragment>\n}" });
    const cl0 = new THREE.Points(cg, cm); cl0.frustumCulled = false; cl0.visible = false; cl0.renderOrder = 8; group.add(cl0);
    const HC = Array.from({ length: NC }, (_, i) => [81, 82, 83, 84, 85, 86, 87].map(k => hsh(i, k))); HC.forEach((q, i) => { cc[i] = q[6]; });
    let rum = 0, fixed = -1;
    V.reset = () => { fixed = -1; };
    V.tick = o => {
      const S = F.avSt(o.t); w.visible = bi.visible = !!S && S.u > 0; cl0.visible = false; if (!S) { fixed = -1; return; }
      const { dx, dz, u } = S, TF = F.avTF(), cam = o.cam, P3 = (a, la, y, k) => { pos[k] = dx * a + dz * la; pos[k + 1] = y; pos[k + 2] = dz * a - dx * la; }; rum -= o.dt;
      const cl = cam.x * dz - cam.z * dx, ca = cam.x * dx + cam.z * dz, fd = u > 0 ? Math.abs(F.avEdge(S, cl) - ca) : 60;
      if (o.me && rum <= 0 && u < TF) { rum = 0.2; const v = u < 0 ? 0.06 + 0.10 * (1 + u / F.AV.W) : (0.1 + 0.32 * vol(fd, 90)) * (0.3 + S.v / 30); noiseHit(0.5, v, "lowpass", 340, 110); o.shake(u < 0 ? 0.05 : 0.16 * vol(fd, 50)); }
      if (u < 0) { if (rnd() < 0.6) { const la = rs() * 1.7 * AR, a = -Math.sqrt(Math.max(0, AR * AR - la * la)) - 2; spawnPart(mist, 0xffffff, false, dx * a + dz * la, 4 + rnd() * 5, dz * a - dx * la, dx * 6, -1 + rnd() * 2, dz * 6, 1.3, 3, 9, 2, 0.9); } return; }
      const flow = clamp(S.v / 14, 0, 1), mel = S.k, still = u > TF && mel >= 1; if (still && fixed === S.c) { bi.visible = false; return; }
      for (let i = 0; i <= NL; i++) { const la = (i / NL * 2 - 1) * (AR - 0.5), a0 = -Math.sqrt(Math.max(0, (AR - 0.4) ** 2 - la * la)), a1 = Math.max(a0, Math.min(F.avEdge(S, la), -a0));
        for (let j = 0; j <= NV; j++) { const f = j / NV, v = 1 - (1 - f) ** 1.7, a = lerp(a0, a1, v), d = a1 - a, lump = Math.sin(a * 0.31 + la * 0.23) * Math.sin(la * 0.37 - a * 0.17) * 0.34 + Math.sin(a * 0.9 + la * 1.1) * 0.07;
          const lobe = 2.7 * flow * smooth(0, 1.6, d) * smooth(13, 3, d), body = (0.62 + lump) * smooth(0, 3.5, d), bank = 2.6 * smooth(9, 0, a - a0) * smooth(0, 6, d); P3(a, la, (lobe + body + bank) * (mel >= 1 ? 1 : Math.max(0, mel * 1.12 - 0.12)) - (mel < 1 ? 0.25 * (1 - mel) : 0) + (d < 0.05 ? -0.1 : 0.02), (i * (NV + 1) + j) * 3); } }
      g.attributes.position.needsUpdate = true; g.computeVertexNormals(); fixed = still ? S.c : -1;
      bi.visible = flow > 0.05;
      if (flow > 0.02) { cl0.visible = true; cm.uniforms.uA.value = Math.min(1, flow * 1.4) * 0.92; cm.uniforms.uH.value = o.vh;
        for (let i = 0; i < NC; i++) { const q = HC[i], p = (o.t * (0.5 + 0.5 * q[0]) + q[1]) % 1, la = (q[2] * 2 - 1) * AR * 0.98, a = Math.min(F.avEdge(S, la) + 3 - p * 13 - 4 * q[3], Math.sqrt(AR * AR - la * la)), y = 0.6 + Math.sin(p * PI) * (2 + 6.5 * q[4]); cp[i * 3] = dx * a + dz * la; cp[i * 3 + 1] = y; cp[i * 3 + 2] = dz * a - dx * la; cs[i] = (6 + 9 * q[5]) * smooth(0, 0.2, p) * smooth(1, 0.7, p) * (0.5 + 0.5 * flow); }
        cg.attributes.position.needsUpdate = cg.attributes.sz.needsUpdate = true; }
      if (bi.visible) { for (let i = 0; i < NB; i++) { const la = (hsh(i, 71, S.c) * 2 - 1) * AR * 0.92, e = F.avEdge(S, la), a = e - 1 + 4 * hsh(i, 72, S.c) * flow, r = 0.45 + 0.9 * hsh(i, 73, S.c), ok = a * a + la * la < (AR - 2) ** 2 && a < Math.sqrt(AR * AR - la * la); p0.set(dx * a + dz * la, r * 0.8 + Math.abs(Math.sin(o.t * (5 + 3 * hsh(i, 74)) + i)) * 1.8 * flow, dz * a - dx * la); bi.setMatrixAt(i, M.compose(p0, Q.setFromEuler(E.set(o.t * 9 * dz + i, i, -o.t * 9 * dx)), s0.setScalar(ok ? r * smooth(0, 0.3, flow) : 0))); } bi.instanceMatrix.needsUpdate = true; }
      if (flow > 0.05 && fd < 120) for (let k = 0; k < 1; k++) { const la = clamp(cl + rs() * 110, -AR * 0.95, AR * 0.95), a = F.avEdge(S, la) + rs() * 4; if (a * a + la * la > AR * AR) continue; spawnPart(mist, 0xffffff, false, dx * a + dz * la, 1 + rnd() * 2.5, dz * a - dx * la, dx * S.v * 0.8 + rs() * 5, 2 + rnd() * 5, dz * S.v * 0.8 + rs() * 5, 0.75, 1.6, 5, 2, 0.85 * flow); }
    };
  }
  return V;
}

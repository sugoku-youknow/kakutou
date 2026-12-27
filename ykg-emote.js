// ykg-emote.js（2026-12-27 作成）: 3D キャラが出るゲームで共通の「エモート」。種類・動き・ボタンの絵・選ぶ窓・音をここにまとめる。
// 使っているゲーム: シールドファイト / ゆび卓球 / バイクバトル / ジェンガ / 障害物レース / 広場（素因数バトルには入れない = ユーザーの決定）
//   YkgEmote.LIST[1〜10] = { n: 名前, T: 長さ（秒）, face: 顔（h / c）, loop: true = 広場では動くまで続く, ic: 絵 }
//   YkgEmote.pose(rig, k, t)   … race/chars3d.js の形の人形（rig.body / rig.parts）に動きをつける。いつもの姿勢を作ったあとに毎フレーム呼ぶ。終わっていたら false
//   YkgEmote.ui({ host, btn, skin, onPick, can, vars }) … ボタン btn をおすと、10 個の絵の窓を host の中に出す。{ open, close, toggle, shown, key(e) }
//   YkgEmote.tune(tone, k)     … 音。tone(はじめの高さ, 終わりの高さ, 長さ, 波の形, 大きさ, おくらせる秒)。自分の tone が無いゲームは sound() を 1 回呼んでおき、play(k)
// 読めなかったとき（電波が悪いなど）は window.YkgEmote が無いだけで、ゲームはそのまま遊べるようにしておくこと
(function () {
  if (window.YkgEmote) return;
  const { sin, cos, abs, max, min, floor, PI } = Math, TAU = PI * 2;
  const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v, sm = k => { k = clamp(k); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k, hop = u => 4 * clamp(u) * (1 - clamp(u));

  // ---------- 絵 ----------
  const INK = "#3b3029", SK = "#ffd968", RED = "#f0503c", BLU = "#6cc6f2";
  const S = d => `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const limb = (d, c = SK) => `<path d="${d}" stroke-width="8.4"/><path d="${d}" stroke="${c}" stroke-width="3.8"/>`;                       // ふち取りのある手足
  const go = (d, c = RED, w = 3.4) => `<path d="${d}" stroke="${c}" stroke-width="${w}"/>`;                                            // 動きの線・矢じり
  const ball = (x, y, r = 7, c = SK) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const FACE = (e, m) => S(`<circle cx="24" cy="24" r="18" fill="${SK}"/>${e}${m}`);
  const LIST = [null,
    { n: "わらう", T: 2.6, face: "h", ic: FACE('<path d="M12 21c2-5 7-5 9 0M27 21c2-5 7-5 9 0"/>', `<path d="M13 27h22c0 15-22 15-22 0z" fill="${RED}"/>`) },
    { n: "なく", T: 3, face: "c", ic: FACE('<path d="M12 19c2 4 6 4 8 0M28 19c2 4 6 4 8 0"/>', `<path d="M17 36c3-6 11-6 14 0"/><path d="M14 24c-5 7-6 12-1 13 5 0 5-6 1-13zM34 24c5 7 6 12 1 13-5 0-5-6-1-13z" fill="${BLU}" stroke-width="2.4"/>`) },
    { n: "はくしゅ", T: 2.6, face: "h", ic: S(`<g transform="rotate(-24 17 30)"><path d="M10 43V24c0-9 13-9 13 0v5c5-3 7 2 4 5l-6 9z" fill="${SK}"/></g><g transform="translate(48 0) scale(-1 1) rotate(-24 17 30)"><path d="M10 43V24c0-9 13-9 13 0v5c5-3 7 2 4 5l-6 9z" fill="${SK}"/></g>${go("M24 4v7M12 7l4 6M36 7l-4 6", RED, 3.6)}`) },
    { n: "ぐるぐるパンチ", T: 5.2, face: "h", loop: true, ic: S(`${go("M7 25A17 17 0 0 1 36 12M41 23A17 17 0 0 1 12 36")}${go("M37 4v9h-9M11 44v-9h9")}<rect x="9" y="17" width="16" height="14" rx="6.500" fill="${SK}"/><path d="M14 17v6M19 17v6" stroke-width="2.200"/><rect x="23" y="19" width="16" height="14" rx="6.500" fill="${SK}"/><path d="M28 19v6M33 19v6" stroke-width="2.200"/>`) },
    { n: "コサック", T: 4.9, face: "h", loop: true, ic: S(`${limb("M19 33L30 31L42 25")}${limb("M18 33L8 35L10 43")}${limb("M19 21v11", BLU)}${limb("M12 25h14")}${ball(19, 12, 8)}${go("M36 34c4-1 7-3 9-6M34 40c5-1 9-3 12-6")}`) },
    { n: "ブレイクダンス", T: 4.5, face: "h", loop: true, ic: S(`${limb("M24 19L10 7M24 19L38 7")}${limb("M24 20v9", BLU)}${limb("M24 28l-11 9M24 28l11 9")}${ball(24, 36, 7.5)}${go("M9 26C1 34 8 46 24 46s23-12 15-20M34 27l5-1 2 5")}`) },
    { n: "ウィンドミル", T: 4.6, face: "h", loop: true, ic: S(`${go("M5 27A19 19 0 0 1 28 6M43 21A19 19 0 0 1 20 42")}${go("M27 -1l2 7-7 3M21 49l-2-7 7-3")}${limb("M27 26L40 14M27 26L42 33")}${limb("M20 25l7 1", BLU)}${ball(13, 24, 7)}`) },
    { n: "れんぞくバク転", T: 4.32, face: "h", ic: S(`${limb("M10 41c-3-17 2-26 12-27")}${limb("M22 14c9 0 15 5 16 12", BLU)}${limb("M38 26l-1 15M38 26l6 13")}${ball(33, 32, 6)}${go("M41 9C32 0 17 0 8 9M8 2v8h8")}`) },
    { n: "きりもみ宙返り", T: 3.2, face: "h", ic: S(`${limb("M27 24L14 38M31 27L22 42")}${limb("M31 20l-4 6", BLU)}${ball(36, 13, 7.5)}${go("M6 31C3 22 14 14 25 17c10 3 18 10 15 16-3 5-10 3-12 0M6 31l-3-6M6 31l6-3")}`) },
    { n: "たつまきスピン", T: 5.2, face: "h", loop: true, ic: S(`${ball(24, 11, 8)}<path d="M6 21c0 6 36 6 36 0M11 29c0 5 26 5 26 0M16 36.500c0 4 16 4 16 0M21 43c1 2.500 5 2.500 6 0" stroke-width="8"/><path d="M6 21c0 6 36 6 36 0M11 29c0 5 26 5 26 0M16 36.500c0 4 16 4 16 0M21 43c1 2.500 5 2.500 6 0" stroke="${BLU}" stroke-width="3.600"/>`) },
  ];
  LIST.forEach((o, i) => { if (o) o.k = i; });
  const FACE_IC = S(`<circle cx="24" cy="24" r="18" fill="${SK}"/><path d="M17 18v3M31 18v3" stroke-width="5"/><path d="M14 28c4 8 16 8 20 0"/>`);   // ボタンの顔

  // ---------- 動き ----------
  // f(R, B, t, H, T): R(部品, x, y, z) = 部品の角度 / B = 体ぜんたい / t = 始めてからの秒 / H = 背の高さ / T = 長さ
  // 数を返したら「体のいちばん低い所が、地面からその高さ」に来るように置き直す（キャラの体形がちがっても、めりこまず浮かない）
  const arms = (R, x, z = 0) => { R("armL", x, 0, -z); R("armR", x, 0, z); }, legs = (R, x, z = 0) => { R("legL", x, 0, -z); R("legR", x, 0, z); };
  const squash = (B, k) => B.scale.set(1 + k * 0.6, 1 - k, 1 + k * 0.6);
  const io = (t, T, d) => sm(t / d) * (1 - sm((t - T + d) / d)), kick = (t, T, d) => sin(PI * clamp(t / d)) + sin(PI * clamp((t - T + d) / d));   // 入りと終わり（さかさになる・もどる）と、そのときの跳ね
  const rot = (B, ...a) => { const q = B.quaternion, k = q.clone(); q.identity(); for (let i = 0; i < a.length; i += 2) { const s = sin(a[i + 1] / 2); k.set(a[i] === "x" ? s : 0, a[i] === "y" ? s : 0, a[i] === "z" ? s : 0, cos(a[i + 1] / 2)); q.multiply(k); } };
  const at = (B, c, x, y, z = 0) => { const v = B.position.set(0, c, 0).applyQuaternion(B.quaternion); B.position.set(x - v.x, y - v.y, z - v.z); };
  const MOVE = [null,
    (R, B, t) => { const s = sin(t * 19); B.position.y = abs(s) * 0.04; B.rotation.set(-0.24 + s * 0.05, 0, 0); arms(R, -0.9, -0.42 + s * 0.05); R("head", -0.28 + s * 0.08); legs(R, 0.2); },
    (R, B, t) => { const s = sin(t * 9); B.rotation.set(0.3, 0, s * 0.03); B.position.y = s * 0.012; arms(R, -2.15, -0.5); R("head", 0.38, 0, s * 0.06); R("earL", -0.5); R("earR", -0.5); R("tail", -0.4); },
    (R, B, t) => { const c = 0.5 + 0.5 * cos(t * 17), i = sm(t / 0.15); B.position.y = abs(sin(t * 8.5)) * 0.03; B.rotation.x = 0.06; arms(R, -1.4 * i, (-0.85 + 0.6 * c) * i); R("head", 0.05, 0, sin(t * 4.2) * 0.1); R("tail", 0.2, sin(t * 8) * 0.5); },
    (R, B, t) => {
      const a = t * 14, q = t * 1.15, s = floor(q) % 2 ? -1 : 1, i = q % 1, k = s * (sm(i / 0.3) * 2 - 1), h = hop(i / 0.3); B.position.set(k * 0.2, h * 0.22 + abs(sin(t * 7.2)) * 0.04, 0); B.rotation.set(0.05, k * 0.65, -k * 0.2); squash(B, 0.1 * max(0, 1 - abs(i - 0.36) * 9));
      R("armL", -1.4 + sin(a) * 0.95, 0, 0.45 + cos(a) * 0.3); R("armR", -1.4 - sin(a) * 0.95, 0, -0.45 + cos(a) * 0.3); R("legL", k > 0 ? 0.1 : 0, 0, k > 0 ? -0.45 : 0); R("legR", k > 0 ? 0 : 0.1, 0, k > 0 ? 0 : 0.45); R("head", 0, -k * 0.3, k * 0.15); R("tail", 0.2, k * 0.8); },
    (R, B, t) => { const s = sin(t * 9), h = abs(s); B.position.set(0, -0.09 + h * 0.2, 0); squash(B, 0.15 - h * 0.1); B.rotation.set(-0.2, 0, s * 0.12); R("legL", s > 0 ? -1.6 * s : 0.3 * s, 0, -0.18); R("legR", s < 0 ? 1.6 * s : -0.3 * s, 0, 0.18); R("armL", -1.4, 0, 0.85); R("armR", -1.55, 0, -0.85); R("head", 0.1, 0, -s * 0.16); R("tail", 0.6, s * 0.6); },
    (R, B, t, H, T) => { const k = io(t, T, 0.45), a = t * 9 * sm(t / 0.45), w = sin(t * 6) * 0.25; rot(B, "x", PI * k, "y", a); at(B, H / 2, 0, H / 2); arms(R, 0, 1.75 * k); R("legL", w * k, 0, -0.95 * k); R("legR", -w * k, 0, 0.95 * k); R("tail", 0.7 * k); R("earL", 0, 0, 0.5 * k); R("earR", 0, 0, -0.5 * k); return 0.3 * kick(t, T, 0.45); },
    (R, B, t, H, T) => { const k = io(t, T, 0.4), a = t * 7.5, s = sin(a); rot(B, "y", -a * 0.9 * k, "x", -1.42 * k, "y", a * k); at(B, H * 0.45, 0, H * 0.45); arms(R, -0.4 * k, 1.1 * k); R("legL", -0.35 * s * k, 0, -1.0 * k); R("legR", 0.35 * s * k, 0, 1.0 * k); R("tail", 0.7 * k); return 0; },
    (R, B, t, H) => { const u = t / 0.72 % 1, a = -TAU * u; rot(B, "x", a); at(B, H / 2, 0, H / 2); arms(R, -2.9 * sm(u / 0.15) * (1 - sm((u - 0.8) / 0.2)), 0.15); legs(R, -0.35 * sin(a)); R("head", -0.3 * sin(PI * u)); R("tail", 0.6); return 0.3 * abs(sin(a)); },
    (R, B, t, H) => {
      const p = t % 1.65, u = clamp((p - 0.35) / 0.8), pre = sm(p / 0.26) * (1 - sm((p - 0.35) / 0.06)), land = sm((p - 1.15) / 0.05) * (1 - sm((p - 1.2) / 0.28)), c = H / 2, e = sm(u) * 0.5 + u * 0.5, f = u > 0 && u < 1 ? sm(hop(u) * 3) : 0;
      rot(B, "y", TAU * 2 * e, "x", -TAU * e); at(B, c, 0, c + hop(u) * 0.95); squash(B, 0.2 * pre + 0.18 * land); arms(R, 0.8 * pre - 0.6 * f, 0.3 + 0.9 * land - 0.2 * f); legs(R, 0, 0.05); R("tail", 0.7 * f); },
    (R, B, t) => {
      const p = t % 2.6, u = sm(p / 0.8) * (1 - sm((p - 1.9) / 0.45)), a = TAU * 9 * sm(p / 2.4), pr = p * 5, l = hop((p - 2.35) / 0.25); rot(B, "y", pr, "x", 0.3 * u, "y", a - pr); at(B, 0, sin(pr) * 0.12 * u, 0.6 * u, cos(pr) * 0.12 * u); arms(R, 0, 0.1 + 1.5 * u); R("legL", -0.6 * u, 0, -0.15); R("legR", 0.35 * u, 0, 0.15);
      B.scale.set(1 - 0.06 * u + 0.08 * l, 1 + 0.1 * u - 0.14 * l, 1 - 0.06 * u + 0.08 * l); R("tail", 0.8 * u); R("earL", 0, 0, 0.5 * u); R("earR", 0, 0, -0.5 * u); },
  ];
  // 体の外がわの点を、部品ごとに集めておく（はじめの 1 回だけ）。色のついた形（体・手足）だけを見る = 影・ふち取り・持ち物の光は数えない
  const DIR = []; for (let i = 0; i < 40; i++) { const y = 1 - (i + 0.5) / 20, q = Math.sqrt(1 - y * y), a = i * 2.39996; DIR.push([cos(a) * q, y, sin(a) * q]); }
  function kit(rig) {
    if (rig._ek) return rig._ek; const M4 = rig.body.matrix.constructor, P = rig.parts, node = new Map(), L = []; for (const n in P) node.set(P[n].g, n);
    for (const n in P) { const g = P[n].g, up = node.has(g.parent) ? g.parent : null, pts = []; const walk = (o, M) => { for (const c of o.children) { if (node.has(c) || c.userData.keep) continue; if (c.matrixAutoUpdate) c.updateMatrix(); const m = new M4().multiplyMatrices(M, c.matrix), A = c.isMesh && c.geometry.attributes.color && c.geometry.attributes.position; if (A) { const S = new Set(); for (const d of DIR) { let b = -1e9, k = 0; for (let i = 0; i < A.count; i++) { const v = A.getX(i) * d[0] + A.getY(i) * d[1] + A.getZ(i) * d[2]; if (v > b) { b = v; k = i; } } S.add(k); } const e = m.elements; for (const i of S) { const x = A.getX(i), y = A.getY(i), z = A.getZ(i); pts.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); } } walk(c, m); } }; if (rig.touch) pts.push(...(rig.touch[n] || [])); else walk(g, new M4()); L.push({ g, up, pts, m: new M4() }); }
    L.sort((a, b) => (a.up ? 1 : 0) - (b.up ? 1 : 0)); const by = new Map(L.map(l => [l.g, l])), nodes = [rig.body, ...L.map(l => l.g)];
    const k = rig._ek = { L, by, nodes, snap: nodes.map(o => ({ q: o.quaternion.clone(), p: o.position.clone(), s: o.scale.clone() })), H: 0 }; k.H = min(1.75, max(0.6, edge(rig, 1))); return k; }
  // side = -1: いちばん低い所 / 1: いちばん高い所（人形の足もとから見た高さ）
  function edge(rig, side) {
    const K = rig._ek, B = rig.body; B.updateMatrix(); let y = -1e9; for (const l of K.L) { l.g.updateMatrix(); l.m.multiplyMatrices(l.up ? K.by.get(l.up).m : B.matrix, l.g.matrix); const e = l.m.elements, P = l.pts; for (let i = 0; i < P.length; i += 3) y = max(y, side * (e[1] * P[i] + e[5] * P[i + 1] + e[9] * P[i + 2] + e[13])); }
    return y < -1e8 ? 0 : side * y; }
  // o.loop: 動くまで続ける（終わらない） / o.w: 強さ（1 → 0。途中でやめるとき、すっと元の姿勢にもどす） / rig.touch: 部品ごとの外がわの点（骨で動く人形など、形から集められないとき）
  const amt = (k, t, o) => { const E = LIST[k], T = o && o.loop && E && E.loop ? Infinity : E ? E.T : 0; return !E || !(t >= 0) || t >= T ? 0 : sm(min(1, t / 0.14, (T - t) / 0.2) * (o && o.w != null ? clamp(o.w) : 1)); };   // 今、エモートの形がどれだけ出ているか
  function pose(rig, k, t, o) {
    const E = LIST[k], T = o && o.loop && E && E.loop ? Infinity : E ? E.T : 0; if (!E || !(t >= 0) || t >= T) return false;
    const K = kit(rig), P = rig.parts, B = rig.body; K.nodes.forEach((n, i) => { const s = K.snap[i]; s.q.copy(n.quaternion); s.p.copy(n.position); s.s.copy(n.scale); });
    B.position.set(0, 0, 0); B.rotation.set(0, 0, 0); B.scale.set(1, 1, 1); for (const n in P) if (!/^(wing|spear|jaw)/.test(n)) P[n].g.rotation.set(0, 0, 0);
    const y = MOVE[k]((n, x = 0, yy = 0, z = 0) => { if (P[n]) P[n].g.rotation.set(x, yy, z); }, B, t, K.H, T); if (typeof y === "number") B.position.y += y - edge(rig, -1);
    const u = amt(k, t, o); if (u < 1) { K.nodes.forEach((n, i) => { const s = K.snap[i]; const q = n.quaternion.clone(); n.quaternion.copy(s.q).slerp(q, u); n.position.lerpVectors(s.p, n.position.clone(), u); n.scale.lerpVectors(s.s, n.scale.clone(), u); }); }
    return true; }

  // ---------- 音 ----------
  const TUNE = [null,
    f => { for (let i = 0; i < 4; i++) f(760 - i * 40, 640 - i * 40, 0.07, "triangle", 0.13, i * 0.1); },
    f => { f(620, 380, 0.3, "triangle", 0.12, 0); f(560, 340, 0.34, "triangle", 0.11, 0.32); },
    f => { for (let i = 0; i < 6; i++) f(1500 + (i % 2) * 300, 700, 0.035, "square", 0.045, i * 0.085); },
    f => { [523, 659, 784, 659, 523, 784].forEach((v, i) => f(v, v, 0.08, "square", 0.045, i * 0.11)); },
    f => { [330, 392, 440, 392, 330, 494, 440].forEach((v, i) => f(v, v, 0.1, "square", 0.045, i * 0.12)); },
    f => { [196, 196, 392, 233, 196].forEach((v, i) => f(v, v * 0.98, 0.1, "sawtooth", 0.05, i * 0.12)); },
    f => { for (let i = 0; i < 3; i++) f(240 + i * 60, 520 + i * 80, 0.16, "triangle", 0.11, i * 0.15); },
    f => { for (let i = 0; i < 3; i++) f(360, 760 + i * 120, 0.13, "triangle", 0.12, i * 0.17); },
    f => { f(280, 240, 0.12, "sine", 0.12, 0); f(320, 1500, 0.36, "sine", 0.12, 0.14); },
    f => { f(300, 1300, 0.6, "sine", 0.11, 0); f(1300, 500, 0.5, "sine", 0.08, 0.6); },
  ];
  const tune = (tone, k) => { try { if (TUNE[k]) TUNE[k](tone); } catch (e) {} };
  // 自分で音を作れないゲーム（ジェンガ・ゆび卓球・広場）用。音を消す設定は YkgSfx と同じ。iPhone は指をはなした時にしか音の準備ができないので、sound() を呼んでおくと、そこで準備する
  let ac = null, want = false; const wake = () => { const S = window.YkgSfx; if (!want || (S && S.muted)) return; try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended" && !document.hidden) ac.resume().catch(() => {}); } catch (e) {} };
  function sound() { if (want) return; want = true; for (const n of ["pointerup", "touchend", "click", "keydown"]) addEventListener(n, wake, true); document.addEventListener("visibilitychange", () => { if (ac && document.hidden && ac.state === "running") ac.suspend().catch(() => {}); }); }
  function play(k) { const S = window.YkgSfx; wake(); if (!ac || (S && S.muted) || document.hidden) return; tune((f0, f1, d, type, v, w) => { const t = ac.currentTime + (w || 0), o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * 0.6, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d + 0.03); }, k); }

  // ---------- 選ぶ窓 ----------
  const CSS = `
.ye-p,.ye-p *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
.ye-p{position:absolute;left:var(--ye-left,50%);right:var(--ye-right,auto);top:var(--ye-top,auto);bottom:var(--ye-bottom,20px);translate:var(--ye-tx,-50%) 0;z-index:var(--ye-z,30);display:grid;grid-template-columns:repeat(5,var(--ye-w,56px));gap:7px;padding:9px;background:var(--ye-paper);border:3px solid var(--ye-line);border-radius:18px;pointer-events:auto;touch-action:none;box-shadow:0 5px 0 rgba(0,0,0,.22);animation:yeIn .16s cubic-bezier(.2,1.4,.4,1)}
.ye-p[hidden]{display:none!important}
@keyframes yeIn{from{opacity:0;transform:scale(.9)}}
.ye-p button{-webkit-appearance:none;appearance:none;position:relative;margin:0;padding:0;width:var(--ye-w,56px);height:52px;display:grid;place-items:center;border:3px solid var(--ye-line);border-radius:13px;background:var(--ye-cell);cursor:pointer;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.ye-p button:active{background:var(--ye-on)}
.ye-p svg{width:42px;height:42px;display:block;overflow:visible;pointer-events:none}
.ye-p b{position:absolute;left:4px;top:1px;font:900 11px/1 sans-serif;color:var(--ye-line);opacity:.6;pointer-events:none}
.ye-b svg{width:70%;height:70%;display:block;overflow:visible;pointer-events:none}`;
  const SKIN = { paper: ["#fffaf0", "#3b3029", "#fff", "#ffd23a"], sf: ["#fff6df", "#1c1a19", "#fff", "#ffd23a"], pp: ["#17344f", "#0b1c2d", "#f4f8fb", "#ffd968"], jg: ["#e9c793", "#7a4a1e", "#fff8ea", "#ffd968"], bk: ["#ffffff", "#2b2f3a", "#eef6ff", "#ffd23a"], pz: ["#fff7f2", "#3a2c4e", "#fff", "#ffd968"] };
  let styled = false; function style() { if (styled) return; styled = true; const s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s); }
  function ui(o) {
    style(); const p = document.createElement("div"); p.className = "ye-p"; p.hidden = true; p.setAttribute("role", "menu"); const c = SKIN[o.skin] || SKIN.paper; ["paper", "line", "cell", "on"].forEach((n, i) => p.style.setProperty("--ye-" + n, c[i])); for (const k in o.vars || {}) p.style.setProperty(k, o.vars[k]);
    p.innerHTML = LIST.map((e, i) => e ? `<button type="button" data-e="${i}" data-nosfx aria-label="${e.n}">${e.ic}</button>` : "").join(""); o.host.appendChild(p);
    const can = () => !o.can || o.can(), BT = [].concat(o.btn || []); let keys = false;
    const api = { el: p, get shown() { return !p.hidden; },
      open() { if (!can()) return; for (const [i, b] of [...p.children].entries()) { const q = b.querySelector("b"); if (keys && !q) b.insertAdjacentHTML("beforeend", `<b>${(i + 1) % 10}</b>`); else if (!keys && q) q.remove(); } p.hidden = false; for (const b of BT) b.classList.add("on"); },
      close() { if (p.hidden) return; p.hidden = true; for (const b of BT) b.classList.remove("on"); }, toggle() { if (p.hidden) api.open(); else api.close(); },
      pick(k) { api.close(); if (LIST[k] && can()) o.onPick(k); },
      // キーボード: T で開く・とじる、1〜9 と 0 で選ぶ（窓が開いているときだけ）。使ったら true
      key(e) { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return false; if (e.code === "KeyT") { keys = true; api.toggle(); return true; } if (!p.hidden && /^(Digit|Numpad)\d$/.test(e.code)) { api.pick(+e.code.slice(-1) || 10); return true; } if (!p.hidden && e.code === "Escape") { api.close(); return true; } return false; } };
    // さわった時点で反応させる（スティックをおしたままだと click が来ないことがある）。ゲームの操作には伝えない
    const eat = e => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); };
    p.addEventListener("pointerdown", e => { eat(e); keys = false; const b = e.target.closest("button"); if (b) api.pick(+b.dataset.e); }); p.addEventListener("click", e => { e.stopPropagation(); const b = e.target.closest("button"); if (b && !e.detail) api.pick(+b.dataset.e); });
    for (const n of ["touchstart", "touchmove", "mousedown"]) p.addEventListener(n, eat, { passive: false });
    for (const b of BT) { b.classList.add("ye-b"); b.setAttribute("data-nosfx", ""); if (!b.innerHTML.trim()) b.innerHTML = FACE_IC; if (!b.getAttribute("aria-label")) b.setAttribute("aria-label", "エモート");
      if (o.wire !== false) { b.addEventListener("pointerdown", e => { eat(e); keys = false; api.toggle(); }); b.addEventListener("click", e => { e.stopPropagation(); if (!e.detail) api.toggle(); }); for (const n of ["touchstart", "touchmove", "mousedown"]) b.addEventListener(n, eat, { passive: false }); } }
    return api; }

  window.YkgEmote = { LIST, N: LIST.length - 1, FACE_IC, pose, amt, tune, sound, play, ui, style, sm, clamp, hop, ok: k => Number.isInteger(k) && k > 0 && k < LIST.length };
})();

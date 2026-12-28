// シールドファイト: 試合の状態 → 3D キャラの姿（2026-12-23）。試合の計算・当たり判定・通信には何もしない（読むだけ）
// 使い方（index.html から）: SF3D.frame(dt, now) を 1 フレームに 1 回 → SF3D.get(p) があれば SF3D.blit(cx, p)。読み込めない端末では window.SF3D が無く、前の 2D の絵のまま
import { topOf, Anim, initGL, warm, renderAll, renderTo, boneCopy, lost } from "./rig3d.js?v=4";
import { build, has } from "./fighters3d.js?v=4";
import * as Rig from "./rig3d.js?v=4";
import { makeProps } from "./props3d.js?v=1";

const waiting = [], recs = new Map(), IDMAP = i => (CHARS[i] || CHARS[0]).id, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const S = { ready: false, q: 1, list: [], t: 0 };
const VIS = { berserker: { shield: false } };

// ---------- 形を作る順番待ち（1 フレームに 1 体ずつ。画面が止まらないように） ----------
const built = {}, queue = [], hot = new Set();
const want = (id, first) => {
  if (built[id] || bad.has(id)) return; const k = queue.indexOf(id); if (!first) { if (k < 0) queue.push(id); return; }
  hot.add(id); if (k !== 0) { if (k > 0) queue.splice(k, 1); queue.unshift(id); }   // 急ぐものは、もう並んでいても先頭へ移す
};
function buildNow(id) { if (!built[id]) { try { built[id] = build(id); } catch (e) { console.error("3D", id, e); built[id] = null; bad.add(id); } } return built[id]; }
const bad = new Set(); let prepT = 0;
// 1 コマに 9 ミリ秒ぶんまで、形を作り、待っている絵を描く。試合中は、出ている人の形だけ（一覧の絵の残りは、試合のあと）
function pump() {
  const t0 = performance.now(), left = () => performance.now() - t0 < 9; paintWaiting(left);
  if (game.ph !== "lobby" && window.Prop3) { if (game.ph !== "play") Prop3.prep(left); else if (++prepT % 3 === 0) { let n = 1; Prop3.prep(() => n-- > 0); } }   // 飛び道具などの絵は、開始の合図の間に作っておく。試合中に残っていたら、3 コマに 1 枚だけ（重くしない）
  while (queue.length && left() && (hot.has(queue[0]) || game.ph === "lobby")) { const id = queue.shift(); hot.delete(id); if (!built[id] && !bad.has(id)) buildNow(id); paintWaiting(left); }
}

// ---------- 状態を読む ----------
function rec(key, p, id) {
  let r = recs.get(key);
  if (!r || r.id !== id) { r = { id, A: new Anim(), bones: null, x: p.x, y: p.y, vx: 0, vy: 0, castT: 0, sp: null, tick: 0 }; recs.set(key, r); }
  return r;
}
function feetOn(p) { const w = PLW * szOf(p), y = p.y + PLH * szOf(p); return platforms().some(s => y > s.y - 3.5 && y < s.y + 6 && p.x + w > s.x && p.x < s.x + s.w); }
function stateOf(r, p, i, chd, now) {
  const clone = p.isClone, id = chd.id, ak = ATKS[p.ak] || ATKS[0], s = r.s || (r.s = {}), al = p.al, host = role !== "client";
  s.vx = r.vx; s.vy = r.vy; s.f = p.f; s.ground = host && p.ground !== undefined ? !!p.ground : r.gnd;
  s.stun = p.s | 0; s.hurt = p.s > 0 || p.hf > 0 || p.st > 0 || p.dz > 0 || p.dr > 0 || (p.hd > 0); s.shout = 0;
  const gs = al ? grabState(p) : 0, atkOn = p.a > 0 || p.ach > 0, other = (chd.atk | 0) === 5, fist = !!chd.fist && !clone;   // 5: スパッタリー（剣を持たず、両手の銃）
  s.guns = other;
  s.sword = al && !other && !fist && !(p.nsw > 0) && !(p.a > 0 && p.ak === 4) && !gs; s.shield = !chd.noShield && (host ? shieldUp(p) : !!p.sg) && al; s.push = p.bf > 0 ? -Math.min(4, p.bf * 0.5) : 0;
  s.dash = p.sp > 0 && s.ground; s.back = s.dash && r.vx * p.f < -1; s.guard = p.cn > 0; s.kneel = p.dz > 0; s.held = p.hd > 0; s.grab = gs; s.shake = p.fz > 0 || p.mb > 0 || p.vbT > 0;
  s.pose = null; s.wide = 0; s.atk = null; s.swing = null; s.tool = null; s.hold = null; s.cast = 0;
  if (al && atkOn) {
    const a = Math.max(1, p.a | 0);
    if (p.ak === 4) s.tool = [6, 33];
    else if (p.ak === AXE_AK) { s.swing = a < ak.on ? -1.4 * (a / ak.on) : a <= ak.off ? -1.4 + 2.6 * Math.min(1, (a - ak.on + 1) / 4) : 1.2 - Math.min(1, (a - ak.off) / Math.max(1, ak.total - ak.off)); s.shout = a >= ak.on && a <= ak.off; }
    else if (s.sword || other) {
      const act = a >= ak.on && a <= ak.off && !(p.ach > 0), T = r.atk || (r.atk = {});
      T.ext = swordTip(a, ak); T.h = 30 - (ak.lowY || 0); T.wind = a < ak.on || p.ach > 0; T.act = act; T.back = !!ak.back; T.charge = p.ach > 0; T.k = T.wind ? Math.min(1, a / ak.on * 1.5) : act ? 1 : clamp(1 - (a - ak.off) / Math.max(1, ak.total - ak.off), 0, 1);
      s.atk = T; s.shout = act; if (p.ach > 0) { T.ext = 0; T.k = 1; }
    }
  }
  if (fist && al && !gs && s.stun <= 0 && !s.kneel && !s.held) {
    if (atkOn) { if (!(r.fa > 0) || p.a < r.fa) r.fn = (r.fn | 0) + 1; r.fa = p.a; s.pose = fistPose(Math.max(1, p.a), ak, r.fn, s.ground); s.wide = 1; s.shield = false; s.shout = p.a >= ak.on && p.a <= ak.off; }
    else { r.fa = 0; if (s.ground && Math.abs(s.vx) < 0.5 && !s.dash && !s.guard) s.pose = FIST_IDLE; }
  }
  if (al && !atkOn) {
    if (p.ks > 0) s.hold = id === "archer" ? "bow" : id === "tengu" || id === "teleporter" ? "one" : "gen";
    if (id === "hadou" && p.hw > 0 && p.hwr) s.hold = "up"; if (id === "wizard" && (p.mgr || p.mc > 0 || p.bm > 0)) s.hold = "book"; if (p.ws > 0) s.hold = "gen"; if (s.hold) s.shield = s.shield && s.hold === "gen" && false;
    if (r.castT > 0) { s.cast = 1; r.castT = 0; }
  }
  s.win = al && !clone && (game.ph === "round" || game.ph === "match") && game.win >= 0 && (game.wt ? tgOf(i) === game.wt : i === game.win) && s.ground;
  s.em = clone ? null : emoOf(i); if (s.em) { s.em.sh = s.shield && !s.win; s.win = false; }   // エモート（index.html）
  s.prop = PROPS[id] ? (sk, B, t) => PROPS[id](sk, B, t, p, r) : null;
  return s;
}
// 格闘家の姿勢（角度の意味は rig3d の CH）。n: 何発目か（パンチと蹴りを交互に）
const FIST_IDLE = { aRx: -0.95, eR: -1.75, aRz: 0.12, lRx: -0.32, lLx: 0.26, kR: 0.4, kL: 0.32, hy: -1.4, ty: 0.3 };
const FIST_YAW = 1.5;   // 蹴る足が横へ伸びて見えるように、体を横へ向ける
const FIST = {
  punch: [{ ty: 0.95, aRx: -0.3, eR: -2.1, aRz: -0.3, aLx: -1.2, eL: -1.4, ox: -3, hy: -1.6, lRx: 0.2, lLx: -0.4, kR: 0.5, kL: 0.4 }, { ty: -0.75, aRx: -1.62, eR: 0, aRz: 0.32, aLx: 0.5, eL: -1.9, ox: 13, tx: 0.26, hx: -0.1, hy: -2.4, lRx: -0.95, kR: 0.7, lLx: 0.85, kL: 0.1 }],
  kick: [{ lRx: -1.1, kR: 1.9, tx: -0.1, ox: -2, aRx: -0.8, eR: -1.7, aLx: -0.8, eL: -1.7, hy: -1 }, { lRx: -1.68, kR: 0, lLx: 0.22, kL: 0.2, tx: -0.42, hx: 0.3, ox: 11, aRx: 0.5, eR: -1.3, aLx: -0.6, eL: -1.7, ty: -0.35 }],
  air: [{ lRx: -1.2, kR: 2, lLx: -0.3, kL: 1.4, aRx: -0.9, eR: -1.6, aLx: -0.9, eL: -1.6 }, { lRx: -1.5, kR: 0, lLx: 0.3, kL: 1.9, tx: -0.3, ox: 9, aRx: 0.7, eR: -0.6, aLx: 0.6, eL: -0.6 }],
  back: [{ lLx: -0.8, kL: 1.8, tx: 0.2 }, { lLx: 1.5, kL: 0, lRx: -0.5, kR: 1.5, tx: 0.85, hx: -0.5, ox: -9, aRx: -0.9, eR: -1.2, aLx: -0.9, eL: -1.2 }],
  ft1: [{ lRx: -1.2, kR: 2.1, lLx: 0.2, kL: 0.9, hy: -3, tx: 0.2, ox: -4, aRx: -0.6, eR: -1.9, aLx: -0.6, eL: -1.9 }, { lRx: -1.62, kR: 0, lLx: -0.7, kL: 2.2, tx: -0.55, hx: 0.42, ox: 9, oy: 7, aRx: 0.9, eR: -0.3, aLx: 0.8, eL: -0.5, ty: -0.4 }],
  ft2: [{ hy: -5, kR: 1.2, kL: 1.2, lRx: -0.9, lLx: -0.6, tx: 0.45, aRx: 0.6, aLx: 0.6 }, { lRx: -2.5, kR: 0, lLx: 0.35, kL: 0.3, tx: -0.42, hx: -0.1, roll: -0.25, ox: 5, aRx: 0.9, eR: -0.4, aLx: 0.7, eL: -0.6, sy: 1.05 }],
  ft3: [{ lRx: -2.75, kR: 0, lLx: 0.15, kL: 0.2, tx: -0.35, ox: 2, aRx: -0.5, eR: -1.5, aLx: -0.5, eL: -1.5 }, { lRx: -1.05, kR: 0, lLx: 0.5, kL: 0.9, tx: 0.42, hx: 0.05, ox: 10, aRx: 0.9, eR: -0.5, aLx: 0.9, eL: -0.5 }],
};
function fistPose(a, ak, n, ground) {
  const q = FIST[ak.ft ? "ft" + ak.ft : ak.back ? "back" : ak.air || !ground ? "air" : n % 2 ? "punch" : "kick"], end = ak.off + (ak.total - ak.off) * 0.45;
  return a > end ? Object.assign({ pk: 0.25 }, FIST_IDLE) : Object.assign({ pk: a < ak.on - 2 ? 0.45 : 0.75, yaw: FIST_YAW, gl: 0 }, q[a < ak.on - 2 ? 0 : 1]);   // 当たる 2 コマ前から伸ばす
}
// 持ち物: 状態で大きさが変わるもの
const PROPS = {
  mitsuba(k, B, t, p, r) { const T = r.s && r.s.atk, v = T ? (T.wind ? -0.5 * T.k : T.act ? 1.5 : 1.5 * T.k) : p.ws > 0 ? -0.6 : 0; r.tw = (r.tw || 0) + (v - (r.tw || 0)) * 0.4; if (Math.abs(r.tw) > 0.01) k.rot("x1", r.tw * 0.75, r.tw * 0.35, 0); },   // しっぽの刀も、攻撃に合わせて振る
  yani(k, B, t, p) { const play = game.ph !== "lobby" && !p.isClone && !p.menu, wd = play && withdrawn(p), left = play ? cigLeft(p) : 1; k.s[B.prop].setScalar(wd ? 0.001 : 1); if (!wd) k.s[B.prop].z = 0.3 + 0.7 * left; k.s[B.x3].setScalar(wd ? 0.001 : 1); },
  wizard(k, B, t, p, r) { const on = p.menu ? 1 : (p.bd === undefined ? BOOK_MAX : p.bd) > 0 ? 1 : 0; r.book = (r.book === undefined ? on : r.book + (on - r.book) * 0.2); k.s[B.prop].setScalar(Math.max(0.001, r.book)); },
  gobg(k, B, t, p) { k.t[B.x1].y = p.gk > GOB_THROW_CD - 14 ? 4 : 0; k.t[B.x2].y = p.gq > GOB_THROW_CD - 14 ? 4 : 0; },   // 槍を投げた子が、ぴょんと跳ねる
  hadou(k, B, t, p) { const c = p.menu ? 0.7 : p.hw > 0 ? 0.001 : 0.5 + 0.12 * Math.sin(t * 9); k.s[B.prop].setScalar(c); },
};
function lookOf(r, p, i, chd, col, now) {
  const L = r.look || (r.look = {}), au = r.au || (r.au = []); au.length = 0; L.main = col; L.shield = p.bf > 0 ? "#ffffff" : p.sh > 0.66 || p.sh === undefined ? "#e2e8f0" : p.sh > 0.33 ? "#fcd34d" : "#f87171";
  L.glow = chd.id === "monado" ? (p.mnA ? MN_COLS[p.mnA - 1] : "#38bdf8") : chd.id === "wizard" ? ((p.bd === undefined ? BOOK_MAX : p.bd) <= 3 ? "#ff3b3b" : "#9a4a2f") : "#38bdf8";
  L.flash = p.hf > 0 && p.hf % 4 < 2 ? ["#ffffff", 0.85] : p.rw > 0 ? ["#60a5fa", 0.35] : chd.id === "killua" && p.kr ? ["#bae6fd", 0.18 + 0.1 * Math.sin(now / 50)] : p.fz > 0 && p.s <= 0 ? ["#94a3b8", 0.25] : null;
  if (p.al) {
    const pl = 0.5 + 0.5 * Math.sin(now / 90), up = Math.max(p.ub | 0, p.ybt | 0), b = p.bz > 0 ? "#ff4a2a" : p.cn > 0 ? "#facc15" : p.gt > 0 ? "#fbbf24" : up > 0 && (up > 90 || Math.floor(now / 110) % 2) ? "#fde047" : p.rw > 0 ? "#93c5fd" : p.mnA && chd.id === "monado" ? MN_COLS[p.mnA - 1] : p.kr ? "#7dd3fc" : grabState(p) === 2 ? "#ffffff" : p.ach > 0 ? (chd.id === "samurai" ? SAM_COL[samLv(p.ach) - 1] : "#7dd3fc") : null, team = tgOf(i);
    if (b) au.push([b, 2.6 + 1.0 * pl]); if (team) au.push([TEAM_COLORS[team], 1.5]); if (p.isClone && !team) au.push(["#ffd1e6", 1.2]);
  }
  L.aura = au.length ? au : null; return L;
}
function boxOf(s, p) {                             // 描く範囲（足もとの中心から。1 = ゲームの 1px）
  let l = 44, r = 48, u = 88, d = 12;
  if (s.stun > 0 || s.kneel) { l = r = 66; u = 100; d = 30; }
  else if (s.atk) { const e = 26 + Math.max(16, s.atk.ext); if (s.atk.back) { l = Math.max(48, e); } else r = Math.max(48, e); l = Math.max(l, 50); }
  else if (s.wide) { l = 62; r = 78; u = 104; d = 18; }
  else if (s.swing != null) { r = 78; u = 96; d = 16; } else if (s.win || s.grab || s.hold) u = 104;
  if (s.em) { l = r = 74; u = 128; d = 16; }
  return { l, r, u, d };
}

// ステージの光（game.st の順: 天空・ふわふわ浮島・ワープ遺跡・ばねばね工場・終点）。背景の絵の太陽や窓の向き・色にそろえる
const MOODS = [
  { key: [1.05, 1.02, 0.95], amb: [0.6, 0.62, 0.78], gnd: [0.82, 0.78, 0.78], rim: [0.62, 0.56, 0.42], rd: [-0.8, 0.6, 0] },
  { key: [1.04, 1.03, 0.94], amb: [0.58, 0.63, 0.72], gnd: [0.66, 0.74, 0.54], rim: [0.52, 0.5, 0.38], rd: [-0.6, 0.8, 0] },
  { key: [1.08, 0.98, 0.86], amb: [0.62, 0.5, 0.66], gnd: [0.82, 0.62, 0.54], rim: [0.8, 0.5, 0.26], rd: [-0.9, 0.35, 0] },
  { key: [1.03, 0.99, 0.92], amb: [0.58, 0.53, 0.6], gnd: [0.74, 0.62, 0.5], rim: [0.5, 0.45, 0.36], rd: [0.1, 1, 0] },
  { key: [0.98, 0.98, 1.06], amb: [0.5, 0.48, 0.74], gnd: [0.56, 0.48, 0.82], rim: [0.36, 0.56, 0.95], rd: [0.75, 0.5, 0] },
];

// ---------- 1 フレーム ----------
let slow = 16.7, tick = 0, lostT = 0; S.off = false;
S.frame = (dt, now) => {
  S.list.length = 0; if (!lost) pump(); lostT = lost ? lostT + dt : 0; if (lostT > 360 !== S.off) { S.off = !S.off; if (S.off) for (const w of waiting.splice(0)) if (w.o.fail) w.o.fail(); }   // 3D が 6 秒もどらない端末は、前の 2D の絵にする
  if (show && !lost) showTick(dt);
  if (lost || document.body.classList.contains("ym")) return;
  slow += (Math.min(60, dt * 16.667) - slow) * 0.02; tick++;                      // 遅い端末では、細かさを落とし、キャラの絵の作り直しを 1 コマおきにする（位置は毎コマ動く）
  S.q = clamp(S.q + (slow > 23 ? -0.004 : slow < 18.5 ? 0.002 : 0), 0.55, 1);
  const half = S.q < 0.75, dpr = window.devicePixelRatio || 1, fz = role === "client" ? game.hsf : game.hs > 0, adt = fz ? 0 : dt; S.t += dt; const job = S.list;
  const one = (p, i, key) => {
    if (!p || p.c === false || (!p.al && (p.yr || key[0] === "c"))) { recs.delete(key); return; }
    const chIdx = (game.ph === "lobby" && !p.isClone && i !== myId && !solo) ? 0 : p.ch, chd = CHARS[chIdx] || CHARS[0], id = chd.id; if (!has(id)) return;
    const F = built[id] || (bad.has(id) ? null : buildNow(id)); if (!F) return;   // まだ形がない人は、この場で作る（試合の最初に、別の絵が見えないように）
    const r = rec(key, p, id); r.p = p; r.i = i;
    if (role !== "client" && p.vx !== undefined) { r.vx = p.vx; r.vy = p.vy; } else if (dt > 0) { let dx = (p.x - r.x) / dt, dy = (p.y - r.y) / dt; if (Math.abs(dx) > 60 || Math.abs(dy) > 60) dx = dy = 0; r.vx += (dx - r.vx) * 0.5; r.vy += (dy - r.vy) * 0.5; r.gnd = r.vy > -1 && feetOn(p); }
    r.x = p.x; r.y = p.y; const s = stateOf(r, p, i, chd, now), sz = szOf(p); if (r.sz && r.sz !== sz) r.A.land = 1; r.sz = sz;
    r.acc = (r.acc || 0) + adt; r.tick = tick; if (half && r.sprite && (tick + key.charCodeAt(1)) % 2) { r.skip = true; } else {
      r.skip = false; r.A.step(F, s, Math.min(4, r.acc)); r.acc = 0; if (!r.bones) r.bones = new Float32Array(F.skel.out.length); r.bones.set(F.skel.out); r.box = boxOf(s, p);
    }
    const col = p.isClone ? CLONE_COLOR : chIdx !== p.ch ? COLORS[i] : colOf(i);
    job.push(r); r.F = F; r.look = lookOf(r, p, i, chd, col, now); r.px = clamp(cam.s * dpr * sz, 0.6, 3.2) * S.q; r.mirror = p.f < 0;
  };
  for (let i = 0; i < MAX_PLAYERS; i++) { one(game.cl[i], i, "c" + i); one(game.p[i], i, "p" + i); }
  Rig.mood(MOODS[game.ph === "lobby" ? 0 : game.st | 0] || MOODS[0]); if (!renderAll(job)) for (const r of job) r.sprite = null;
};
const keyOf = p => { const i = game.p.indexOf(p); if (i >= 0) return "p" + i; const j = game.cl.indexOf(p); return j >= 0 ? "c" + j : null; };
S.get = p => { const r = recs.get(keyOf(p)); return r && r.sprite && r.tick === tick ? r : null; };
// 体の絵を写す。座標は当たり判定の左上（drawPlayer と同じ）
S.blit = (c, p) => { const r = p.i3 || S.get(p); if (!r) return false; put(c, r.sprite, p.x + PLW / 2, p.y + PLH, p.f); return true; };
function put(c, sp, fx, fy, f) { const b = sp.box; c.save(); c.translate(fx, fy); if (f < 0) c.scale(-1, 1); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high"; c.drawImage(sp.cv, sp.x, sp.y, sp.w, sp.h, -b.l, -b.u, b.l + b.r, b.u + b.d); c.restore(); }
S.cast = (ch, x, y) => { let best = null, bd = 90; for (const r of recs.values()) if (r.p && r.p.ch === ch) { const d = Math.hypot(r.p.x + 20 - x, r.p.y + 30 - y); if (d < bd) { bd = d; best = r; } } if (best) best.castT = 1; return best; };
S.near = (x, y) => { let best = null, bd = 80; for (const r of recs.values()) if (r.p && r.p.al) { const z = szOf(r.p), d = Math.hypot(r.p.x + 20 * z - x, r.p.y + 30 * z - y); if (d < bd) { bd = d; best = r; } } return best; };
S.recs = recs;

// ---------- 残像: 今の姿を 1 色にして写しておく ----------
const NG = 28, slots = [], ghosts = [];
S.ghost = (p, col, life = 14, a = 0.4) => {
  const r = S.get(p); if (!r) return false; const sp = r.sprite, sl = slots[S.gi = ((S.gi || 0) + 1) % NG] || (slots[S.gi] = document.createElement("canvas")), k = Math.min(1, 200 / Math.max(sp.w, sp.h)), w = Math.max(1, Math.round(sp.w * k)), h = Math.max(1, Math.round(sp.h * k));
  if (sl.width !== w || sl.height !== h) { sl.width = w; sl.height = h; } const g = sl.getContext("2d"); g.globalCompositeOperation = "copy"; g.drawImage(sp.cv, sp.x, sp.y, sp.w, sp.h, 0, 0, w, h); g.globalCompositeOperation = "source-atop"; g.globalAlpha = 0.72; g.fillStyle = col; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
  for (let i = ghosts.length - 1; i >= 0; i--) if (ghosts[i].cv === sl) ghosts.splice(i, 1);
  ghosts.push({ cv: sl, box: sp.box, w, h, x: p.x + PLW * r.sz / 2, y: p.y + PLH * r.sz, f: p.f, sz: r.sz, t: 0, life, a }); return true;
};
S.drawGhosts = (c, dt) => {
  for (let i = ghosts.length - 1; i >= 0; i--) { const g = ghosts[i]; g.t += dt; if (g.t >= g.life) { ghosts.splice(i, 1); continue; } c.save(); c.globalAlpha = g.a * (1 - g.t / g.life); c.translate(g.x, g.y); c.scale(g.sz, g.sz); put(c, { cv: g.cv, x: 0, y: 0, w: g.w, h: g.h, box: g.box }, 0, 0, g.f); c.restore(); }
};

// ---------- 一覧・選択画面の絵 ----------
const PA = {}, posed = {};
function portraitBones(id) {
  if (posed[id]) return posed[id]; const F = built[id], A = new Anim(); A.ph = 1.4; A.blink = 999; const r = { }, p = { menu: 1, bd: 9, hw: 0, cw: 0 };
  const s = { vx: 0, vy: 0, f: 1, ground: true, sword: false, guns: id === "splat", shield: false, stun: 0, prop: PROPS[id] ? (k, B, t) => PROPS[id](k, B, t, p, r) : null, pose: Object.assign({ yaw: 0.42, ty: 0, hyw: 0.3 }, PORTRAIT[id] || PORTRAIT.def) };
  for (let i = 0; i < 40; i++) A.step(F, s, 1); return posed[id] = boneCopy(F);
}
const PORTRAIT = { def: { aRx: -0.25, eR: -0.9, aRz: -0.35, aLx: 0.1, aLz: 0.3, eL: -0.3 }, hadou: { aLx: -1.0, eL: -1.0, aRx: 0.1, aRz: -0.35 }, wizard: { aLx: -0.7, eL: -0.9 }, wrestler: { aRx: -0.5, eR: -1.9, aRz: -0.75, aLx: -0.5, eL: -1.9, aLz: 0.75 }, berserker: { aRx: -0.4, eR: -1.6, aRz: -0.7, aLx: -0.4, eL: -1.6, aLz: 0.7 }, splat: { aRx: -1.1, eR: -0.7, aRz: 0.1, aLx: -0.9, eL: -1.1, aLz: -0.1 }, ghost: { aRx: -1.2, aLx: -1.2, eR: -0.3, eL: -0.3 }, fighter: { aRx: -0.9, eR: -1.9, aRz: 0.05, aLx: -0.7, eL: -1.9, aLz: 0.1 }, mitsuba: { aLx: -0.5, eL: -0.6, aLz: 0.5 }, nao: { aRx: -2.6, aRz: -0.5, eR: -0.2 }, camp: { aRx: -2.5, aRz: -0.5, eR: -0.3 } };
// 3D では描けないキャラか（形を作るのに失敗した・3D がずっと止まっている）。このときだけ、前の 2D の絵を使う
S.failed = idx => { const id = IDMAP(idx); return S.off || !has(id) || bad.has(id); };
// cv いっぱいに、体 h 個分の高さで描く。まだ描けないときは空のままにして、描けるようになったら描く（o.keep: 画面に出していない絵も待つ / o.done・o.fail: 描けた・描けなかったとき）
S.portrait = (cv, idx, col, o) => {
  const id = IDMAP(idx); if (S.failed(idx)) return false;
  for (let i = waiting.length - 1; i >= 0; i--) if (waiting[i].cv === cv) waiting.splice(i, 1);
  if (!built[id] || lost) { const c = cv.getContext("2d"); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); c.restore(); waiting.push({ cv, idx, col, o, id }); want(id, !!o.first); return "wait"; }
  paint(cv, id, col, o); return true;
};
// ---------- 1 体を大きく見せる（キャラ説明） ----------
function actor(id, over) { const p = { menu: 1, bd: 9, hw: 0, cw: 0 }, r = {}, chd = CHARS.find(c => c.id === id) || CHARS[0], guns = (chd.atk | 0) === 5; return { A: new Anim(), chd, r, s: Object.assign({ vx: 0, vy: 0, f: 1, ground: true, sword: !guns && !chd.fist, guns, shield: !chd.noShield, stun: 0, prop: PROPS[id] ? (k, B, t) => PROPS[id](k, B, t, p, r) : null }, over) }; }
function paintActor(cv, id, col, a, b, line) { const c = cv.getContext("2d"), W = cv.width, H = cv.height, s = Math.min(W / (b.l + b.r), H / (b.u + b.d)), w = (b.l + b.r) * s, h = (b.u + b.d) * s; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H); c.translate((W - w) / 2, H - h); renderTo(c, built[id], built[id].skel.out, { main: col, glow: id === "wizard" ? "#9a4a2f" : "#38bdf8", line: line || 1 }, b, w, h); c.setTransform(1, 0, 0, 1, 0, 0); }
// 好きな姿勢の 1 枚（over: rig3d の Anim.step に渡す状態。n: 姿勢が決まるまで進める回数）
S.still = (cv, idx, col, b, over, n = 40, line) => { const id = IDMAP(idx), F = built[id] || buildNow(id); if (!F) return false; const a = actor(id, over); a.A.blink = 999; for (let i = 0; i < n; i++) a.A.step(F, a.s, 1); paintActor(cv, id, col, a, b, line); return true; };
// cv が画面にある間、ゆっくり動かして見せる。ときどき攻撃をする（S.showHit() ですぐに）
let show = null; S.show = (cv, idx, col, b) => { const id = IDMAP(idx); if (S.failed(idx)) return false; show = Object.assign(actor(id), { cv, id, col, b, t: 0, acc: 0 }); return true; }; S.showHit = () => { if (show) show.t = 170; };
function showTick(dt) {
  const w = show; if (!w.cv.isConnected) { show = null; return; } w.acc += dt; if (w.acc < 1.6) return; const F = built[w.id] || buildNow(w.id); if (!F) return;
  const ak = ATKS[w.chd.atk | 0] || ATKS[0], st = Math.min(4, w.acc); w.acc = 0; w.t += st; const a = Math.floor(w.t - 170); w.s.atk = null; w.s.shout = 0; w.s.pose = w.chd.fist ? FIST_IDLE : null; if (a === 1 || (a > 0 && !(w.fa > 0))) w.fn = (w.fn | 0) + 1; w.fa = a;
  if (a > ak.total) w.t = 0; else if (a > 0) { const act = a >= ak.on && a <= ak.off, T = w.T || (w.T = {}); T.ext = swordTip(a, ak); T.h = 30 - (ak.lowY || 0); T.wind = a < ak.on; T.act = act; T.back = false; T.charge = false; T.k = T.wind ? Math.min(1, a / ak.on * 1.5) : act ? 1 : clamp(1 - (a - ak.off) / Math.max(1, ak.total - ak.off), 0, 1); w.s.atk = T; w.s.shout = act; if (w.chd.fist) { w.s.pose = fistPose(a, ak, w.fn, true); w.s.atk = null; } }
  w.A.step(F, w.s, st); paintActor(w.cv, w.id, w.col, w, w.b);
}
const fitBox = (F, b, W, H) => { const u = clamp(topOf(F) + 2, 62, 84), v = u + b.d, h = v * W / H / 2; return { l: h, r: h, u, d: b.d }; };   // 頭のてっぺん（帽子）に合わせて、顔をできるだけ大きく
function paint(cv, id, col, o) {
  const c = cv.getContext("2d"), W = cv.width, H2 = cv.height, b = o.box.fit ? fitBox(built[id], o.box, W, H2) : o.box, s = Math.min(W / (b.l + b.r), H2 / (b.u + b.d)), w = (b.l + b.r) * s, h = (b.u + b.d) * s; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H2);
  const x = (W - w) / 2, y = H2 - h; c.translate(x, y); renderTo(c, built[id], portraitBones(id), { main: col, glow: id === "wizard" ? "#9a4a2f" : "#38bdf8", line: o.line || 1 }, b, w, h); c.restore();
}
function paintWaiting(left) {
  for (let i = 0; i < waiting.length && left(); i++) {
    const w = waiting[i], ok = built[w.id]; if (!ok && !bad.has(w.id)) continue; waiting.splice(i--, 1); if (!w.o.keep && !w.cv.isConnected) continue;
    if (!ok) { if (w.o.fail) w.o.fail(); continue; }
    paint(w.cv, w.id, w.col, w.o); if (w.o.done) w.o.done(); if (w.cv.isConnected && w.cv.animate) w.cv.animate([{ opacity: 0 }, { opacity: 1 }], 160);
  }
}
S.BOX = { cell: { l: 36, r: 36, u: 69, d: -21 }, panel: { l: 34, r: 34, u: 78, d: 6 }, chip: { l: 32, r: 32, u: 78, d: 8 } };

try {
  initGL(); await warm(buildNow("normal")); S.ready = true; try { window.Prop3 = makeProps(Rig); } catch (e) { console.error("小物の 3D", e); } window.SF3D = S; window.sf3dFail = false;
  sf3dReady(); for (const c of CHARS) want(c.id, false);                  // 待っている一覧の絵を描く。残りのキャラの形も、メニューの間に作っておく
} catch (e) { console.error("3D の準備に失敗（2D の絵で続ける）", e); sf3dFailed(); }

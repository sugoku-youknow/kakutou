// 通信（PeerJS）。ホスト = 試合の進行（match.js）を持つ人。みんなの位置は「落としてよい通り道」、ほかは順番どおりの通り道で送る
import { Match } from "./match.js";
import { Client, Relay, enc, dec } from "./client.js";
const UCH = 8, now = () => performance.now(), copy = m => JSON.parse(JSON.stringify(m)), open = c => !!c && c.readyState === "open";
function lossy(conn, onBin, onMsg) { try { const pc = conn && conn.peerConnection; if (!pc || !pc.createDataChannel) return null; const ch = pc.createDataChannel("race-u", { negotiated: true, id: UCH, ordered: false, maxRetransmits: 0 }); ch.binaryType = "arraybuffer"; ch.onmessage = e => { if (typeof e.data === "string") { let m; try { m = JSON.parse(e.data); } catch (x) { return; } onMsg(m); } else onBin(e.data); }; return ch; } catch (e) { return null; } }
const bin = (ch, conn, b) => { if (open(ch)) { if (ch.bufferedAmount < 6000) ch.send(b); } else if (conn && conn.open) conn.send({ t: "b", d: Array.from(new Uint8Array(b)) }); };
export class Net {
  // party = { role, code, name, spec } / onPos(L) = 位置が届いた / away() = 続けられないとき（ゲーム一覧へ）
  constructor({ party, av, onS, onE, onPos, onNote, away, rounds, picks }) {
    Object.assign(this, { party, av, onPos, onNote: onNote || (() => {}), away }); this.host = party.role === "host"; this.id = "race-party-" + party.code; this.conns = new Map(); this.relay = new Relay(); this.tries = 0; this.dead = false;
    this.cl = new Client({ now, onS, onE, send: m => this.up(m) }); const ids = window.ykgId || {}; this.hello = { t: "hello", name: party.name, av, spec: !!party.spec, tab: ids.tab, dev: ids.dev };
    if (this.host) { this.M = new Match({ now, rounds, picks, alone: () => !!(window.ykgNet && window.ykgNet.cut), send: (pid, m) => this.down(pid, m) }); const pid = this.M.join({ ...this.hello, spec: false }); this.cl.pid = pid; this.pid = pid; this.M.welcome(pid); this.tm = setInterval(() => { this.M.tick(); this.spread(); }, 33); this.listen(); } else this.seek();
  }
  // ---------- ホスト ----------
  listen() {
    if (typeof Peer !== "function") { this.onNote("通信の部品を読みこめませんでした"); return; } this.onNote("部屋をつくっています…"); const p = this.peer = new Peer(this.id);
    p.on("open", () => { this.tries = 0; this.onNote(""); });
    p.on("error", e => { if (this.peer !== p || this.dead) return; if (e.type === "unavailable-id" && ++this.tries < 90) { p.destroy(); setTimeout(() => { if (!this.dead) this.listen(); }, 1000); return; } if (e.type !== "peer-unavailable") this.onNote("通信エラー（" + e.type + "）"); });
    p.on("connection", c => { c.on("open", () => { c.u = lossy(c, b => this.got(c, b), m => this.hear(c, m)); }); c.on("data", m => this.hear(c, m)); c.on("close", () => { if (c.pid !== undefined && this.conns.get(c.pid) === c) { this.conns.delete(c.pid); this.relay.delete(c.pid); this.M.drop(c.pid); } }); });
  }
  hear(c, m) {
    if (!m || typeof m !== "object") return;
    if (m.t === "hello") { if (c.pid !== undefined) return; const pid = this.M.join(m), old = this.conns.get(pid); c.pid = pid; this.conns.set(pid, c); if (old && old !== c) { old.pid = undefined; setTimeout(() => { try { old.close(); } catch (e) {} }, 100); } c.send({ t: "wel", pid }); this.M.welcome(pid); return; }
    if (c.pid === undefined || this.conns.get(c.pid) !== c) return; if (m.t === "p") { const a = { t: "q", a: m.a, h: now() }; if (open(c.u)) c.u.send(JSON.stringify(a)); else c.send(a); } else if (m.t === "b") this.got(c, new Uint8Array(m.d).buffer); else this.M.on(c.pid, m);
  }
  got(c, b) { if (c.pid === undefined || this.conns.get(c.pid) !== c) return; const L = []; for (const o of dec(b)) { o.pid = c.pid; if (this.keep(o)) L.push(o); } if (L.length) this.onPos(L); }
  keep(o) { if (!this.relay.keep(o)) return false; this.M.pos(o.pid, o); return true; }
  // みんなの位置をまとめて 1 つにして配る（1 秒 30 回）
  spread() { const L = this.relay.take(); if (!L.length) return; for (const [pid, c] of this.conns) { const l = L.filter(o => o.pid !== pid); if (l.length) bin(c.u, c, enc(l)); } }
  down(pid, m) { if (pid === this.pid || this.pid === undefined) { const c = copy(m); queueMicrotask(() => this.cl.recv(c)); } else { const c = this.conns.get(pid); if (c && c.open) try { c.send(m); } catch (e) {} } }
  // ---------- ゲスト ----------
  seek() {
    if (typeof Peer !== "function") { this.onNote("通信の部品を読みこめませんでした"); return; } this.onNote("ホストをさがしています…"); const p = this.peer = new Peer();
    p.on("open", () => { const c = this.hc = p.connect(this.id, { reliable: true });
      setTimeout(() => { if (this.hc === c && !c.open && !this.dead) { if (++this.tries < 60) { try { p.destroy(); } catch (e) {} this.seek(); } else this.away(); } }, 2500);
      c.on("open", () => { c.ok = true; this.tries = 0; this.onNote(""); c.u = lossy(c, b => this.onPos(dec(b)), m => this.cl.recv(m)); c.send(this.hello); });
      c.on("data", m => { if (m && m.t === "b") this.onPos(dec(new Uint8Array(m.d).buffer)); else this.cl.recv(m); }); c.on("close", () => { if (this.hc === c && c.ok && !this.dead) this.away(); }); });
    p.on("error", e => { if (this.peer !== p || this.dead || e.type === "peer-unavailable") return; try { p.destroy(); } catch (x) {} if (++this.tries < 60) setTimeout(() => { if (!this.dead) this.seek(); }, 1200); else this.away(); });
  }
  up(m) { if (this.host) { if (m.t === "p") { const a = { t: "q", a: m.a, h: m.a }; queueMicrotask(() => this.cl.recv(a)); } else { const c = copy(m); queueMicrotask(() => this.M.on(this.pid, c)); } return; } const c = this.hc; if (!c || !c.open) return; if (m.t === "p" && open(c.u)) c.u.send(JSON.stringify(m)); else c.send(m); }
  sendPos(o) { if (this.host) this.keep(o); else if (this.hc && this.hc.open) { const q = this.pk; this.pk = o; bin(this.hc.u, this.hc, enc(q && o.T > q.T && o.T - q.T < 0.3 ? [q, o] : [o])); } }   // 1つ前の位置もいっしょに送る（1回抜けても、動きが欠けない）
  close() { this.dead = true; clearInterval(this.tm); try { this.peer && this.peer.destroy(); } catch (e) {} }
}

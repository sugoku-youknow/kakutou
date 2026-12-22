// 将棋バトル: 保存と通信を受け持つ部品（Firebase Realtime Database）。
// 画面の側（index.html）は、ここの openStore() が返すものだけを使う。テスト用のにせもの（_mockup/shogibattle/mock-store.js）も同じ形。
//
// 保存の形:
//   rooms/r1〜r4 = { gid: 対局の番号, st: "wait"（相手待ち）/ "play"（対局中）/ "end"（終わった）, s: 先手 { u, n, a }, g: 後手 { u, n, a },
//                    ply: 手数, mv: 指し手（"7g7f 3c3d "）, at: 最後に動いた時刻, res: { w: 勝った側, why: 理由 }, of: 引き分けを提案した人 }
//   prev/r1〜r4  = その部屋の、ひとつ前の対局（rooms と同じ形）
//   chat/部屋/対局の番号/… = { u, n, a, x: 文, k: 何手目を見て書いたか, t: 時刻, re: { n, x } 返信先 }
//   here/部屋/… = いま見ている人 { u, n, a }
const V = "https://www.gstatic.com/firebasejs/12.6.0/";

export async function openStore(cfg) {
  const [A, U, D] = await Promise.all([import(V + "firebase-app.js"), import(V + "firebase-auth.js"), import(V + "firebase-database.js")]);
  const app = A.initializeApp(cfg);
  // 本人の見分け: この端末に残る「名前なしの登録」（匿名認証）。同じ端末で開けば、いつも同じ番号（uid）になる
  const auth = U.initializeAuth(app, { persistence: [U.indexedDBLocalPersistence, U.browserLocalPersistence] });
  await auth.authStateReady();
  if (!auth.currentUser) await U.signInAnonymously(auth);
  const uid = auth.currentUser.uid;
  const db = D.getDatabase(app), ref = p => D.ref(db, p);

  let offset = 0, online = false;
  D.onValue(ref(".info/serverTimeOffset"), s => { offset = s.val() || 0; });
  const connFns = new Set();
  D.onValue(ref(".info/connected"), s => { online = !!s.val(); if (online) putHere(); connFns.forEach(f => f(online)); });

  // いま見ている人。つながり直すたびに入れ直し、切れたらサーバーの側で消してもらう
  let here = null, hereRef = null;
  function putHere() {
    if (!here || !online) return;
    const r = hereRef = D.push(ref("here/" + here.room));
    // 「切れたら消す」の予約は、まだ何もない場所を消す書きこみとして決まり（database.rules.json の here）を通る
    D.onDisconnect(r).remove().then(() => { if (hereRef === r) return D.set(r, here.me); }).catch(e => console.warn("here", e));
  }

  return {
    uid, TS: D.serverTimestamp(),
    now: () => Date.now() + offset,
    online: () => online,
    onConn(f) { connFns.add(f); f(online); },
    onRooms: (cb, err) => D.onValue(ref("rooms"), s => cb(s.val() || {}), err),
    onChat: (room, gid, cb) => D.onValue(D.query(ref(`chat/${room}/${gid}`), D.limitToLast(300)), s => {
      const out = []; s.forEach(c => { out.push({ id: c.key, ...c.val() }); }); cb(out);
    }, () => cb([])),
    onHere: (room, cb) => D.onValue(ref("here/" + room), s => cb(Object.values(s.val() || {})), () => cb([])),
    enter(room, me) { this.leave(); here = { room, me }; putHere(); },
    leave() {
      const r = hereRef; here = hereRef = null;
      if (r) { D.onDisconnect(r).cancel().catch(() => {}); D.remove(r).catch(() => {}); }
    },
    // 部屋の中身を、ほかの人と重ならないように書きかえる。fn(いまの中身) が新しい中身を返す（undefined = やめる、null = 空きにする）。
    // Firebase は、まだ中身を知らないとき最初に null で fn を呼ぶことがあるので、空きから始める操作（fromNull）以外は null のまま返して読み直しを待つ
    async tx(room, fn, fromNull) {
      let did = false;
      const r = await D.runTransaction(ref("rooms/" + room), cur => {
        did = false;
        if (cur === null && !fromNull) return null;
        const v = fn(cur);
        if (v === undefined) return undefined;
        did = true; return v;
      }, { applyLocally: false });
      return r.committed && did;
    },
    getPrev: async room => (await D.get(ref("prev/" + room))).val(),
    setPrev: (room, v) => D.set(ref("prev/" + room), v),
    say: (room, gid, m) => D.set(D.push(ref(`chat/${room}/${gid}`)), { ...m, u: uid, t: D.serverTimestamp() }),
    dropChat: (room, gid) => D.remove(ref(`chat/${room}/${gid}`)),
    newId: () => D.push(ref("rooms")).key,
    // アプリを裏から戻したとき: 切れたままの古いつながりを使い続けないように、つなぎ直す
    reconnect() { D.goOffline(db); D.goOnline(db); },
  };
}

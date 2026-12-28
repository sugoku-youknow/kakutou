// you know games（ミニゲーム集。もとはシールドファイト）のサービスワーカー。中のゲームもこれ 1 つで受け持つ。
// 2026-11-09: オフラインでも開けるように、ファイルを保存（キャッシュ）するようにした。
//   - このサイトのファイル（ページ・js・画像など）: いつもネットから新しい版を取り寄せ（index.html を更新すればすぐ反映）、
//     取れたら保存しておく。ネットにつながらないときだけ、保存しておいた分を使う。
//   - 外のライブラリ（three.js・PeerJS・Matter.js。URL に版が入っていて中身が変わらない）: 保存した分を先に使う。
//   - PeerJS の中継サーバーとの通信などには手を出さない。
// ページ本体は、ブラウザが保存している分（GitHub Pages は 10 分）も使わず、毎回サーバーに新しい版がないか確かめる（2026-10-18）
// 2026-12-28: シールドファイトに、全キャラのスキルコンボとキャラ紹介の説明を入れた版（この行が変わると、端末がファイルを取り直す）
const CACHE = "ykg-v1";
const CDN_HOSTS = ["cdn.jsdelivr.net", "unpkg.com", "cdnjs.cloudflare.com", "www.gstatic.com"];   // gstatic: Firebase の部品（将棋バトル）
// 入れたときに先に保存しておくもの（取れなかったものは飛ばす。あとで開いたときにも保存される）
const PRE = [
  "./", "index.html", "manifest.json", "party-beacon.js?v=18", "ykg-sfx.js?v=2", "ykg-ui.js?v=1", "ykg-emote.js?v=1", "icon-192.png?v=3", "apple-touch-icon.png?v=3",
  "shieldfight/", "shieldfight/icon.png", "shieldfight/home.webp?v=1", "shieldfight/train.webp?v=1", "shieldfight/chars.webp?v=1", "shieldfight/fx2.js?v=3", "shieldfight/stages.js?v=1", "shieldfight/look3d.js?v=3", "shieldfight/rig3d.js?v=3", "shieldfight/fighters3d.js?v=3", "shieldfight/props3d.js?v=1", "jenga/", "jenga/chars3d.js", "jenga/room3d.js", "tameru/", "shougi/", "soinsu/", "soinsu/tex3d.js?v=1", "soinsu/school3d.js?v=1", "soinsu/cast3d.js?v=1", "kaitaku/", "pingpong/", "pingpong/hall3d.js?v=5", "pingpong/boom.js?v=3", "pingpong/chars3d.js?v=1", "tank/", "bike/", "bike/bikekit.js", "bike/bikes3d.js", "bike/riders3d.js?v=2", "bike/chars3d.js", "bike/face3d.js", "bike/stagekit.js", "bike/stages3d.js", "bike/gimmicks3d.js",
  "shogibattle/", "shogibattle/config.js", "shogibattle/rules.js", "shogibattle/store.js",
  "race/", "race/main.js?v=22", "race/sim.js?v=22", "race/way.js?v=22", "race/scene.js?v=22", "race/scene2.js?v=22", "race/course.js?v=22", "race/course2.js?v=22", "race/gim.js?v=22", "race/parts2.js?v=22", "race/scene4.js?v=22", "race/scene3.js?v=22", "race/parts.js?v=22", "race/play.js?v=22", "race/pad.js?v=22", "race/client.js?v=22", "race/match.js?v=22", "race/net.js?v=22", "race/online.js?v=22", "race/actor.js?v=22", "race/chars3d.js?v=22", "race/face.js?v=22", "race/icons.js?v=22", "race/moves.js?v=22", "race/shop.js?v=22", "race/shopview.js?v=22", "race/goods3d.js?v=22", "race/parts3.js?v=22", "race/parts4.js?v=22", "race/scene5.js?v=22", "race/gim3.js?v=22", "race/gim4.js?v=22", "race/course4.js?v=22", "race/scene6.js?v=22", "race/course3.js?v=22", "race/gim5.js?v=22", "race/parts5.js?v=22", "race/routes.js?v=22", "race/water.js?v=22",
  "plaza/plaza.css?v=3", "plaza/vote.js?v=1", "plaza/plaza.js?v=5", "plaza/world.js?v=1", "plaza/actor.js?v=2", "plaza/kit.js?v=1", "plaza/props.js?v=1", "race/chars3d.js", "race/face.js",
  "gomu/", "gomu/style.css", "gomu/js/main.js", "gomu/js/look.js", "gomu/js/game.js", "gomu/js/board.js", "gomu/js/network.js", "gomu/js/physics.js", "gomu/js/cpu.js",
  "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
  "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/geometries/RoundedBoxGeometry.js",
  "https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.12.0/rapier.es.js",
  "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js",
  "https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/matter-js/0.19.0/matter.min.js",
];
self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(PRE.map(u =>
    fetch(new Request(u, u.startsWith("http") ? { mode: "cors" } : { cache: "no-cache" })).then(r => { if (r.ok) return Promise.resolve(unwrap(r)).then(x => c.put(u, x)); })))));
});
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

// 転送（例: /リポジトリ名 → /リポジトリ名/）を経た応答をそのまま返すと、Safari がページを開けないので、中身だけの応答に作り直す
function unwrap(r) {
  if (!r.redirected) return r;
  return r.blob().then(b => new Response(b, { status: r.status, statusText: r.statusText, headers: r.headers }));
}
const save = (req, r) => { if (r && r.ok && r.type !== "opaque") { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)).catch(() => {}); } return r; };
const fromCache = req => caches.match(req).then(r => r || caches.match(req, { ignoreSearch: true }));

let slowAt = 0; const oldPages = new Set();   // oldPages: 保存した分で開いたページ
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  if (url.origin !== self.location.origin) {
    if (!CDN_HOSTS.includes(url.hostname)) return;   // PeerJS の中継サーバーなど: 手を出さない
    e.respondWith(caches.match(req.url).then(hit => hit || fetch(req.url, { mode: "cors", credentials: "omit" }).then(r => save(req.url, r))));
    return;
  }
  const page = req.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith(".html");
  // 2026-12-27: 電波がとても弱くて返事が来ないときは、6 秒で保存した分に切りかえる（一度そうなったら、30 秒の間は 1.5 秒で）。
  // 古いページと新しい部品を混ぜない: 保存した分で開いたページの部品は、同じ保存した分から出す。番号（?v=）の無い部品は中身が変わっているかもしれないので、時間では切りかえない
  if (!page && oldPages.has(e.clientId)) { e.respondWith(caches.match(req).then(hit => hit || fetch(req.url, { cache: "no-cache", credentials: "same-origin" }).then(r => save(req, r)).catch(() => fromCache(req).then(h => h || Response.error())))); return; }
  let late = false; const old = () => { late = true; if (e.resultingClientId) oldPages.add(e.resultingClientId); };
  const net = page ? fetch(req.url, { cache: "no-cache", credentials: "same-origin" }).then(unwrap) : fetch(req.url, { cache: "no-cache", credentials: "same-origin" });   // js・css も毎回新しい版を確かめる（ゴム弾きの js が古いまま残ったので）
  const got = net.then(r => page && late ? r : save(req, r)).catch(() => { if (page) old(); return fromCache(req).then(hit => hit || (page ? fromCache(new Request(url.pathname)) : null)).then(hit => hit || Response.error()); });
  if (!page && !/[?&]v=/.test(url.search)) { e.respondWith(got); return; }
  e.waitUntil(got.catch(() => {}));
  e.respondWith(new Promise(done => {
    let end = false; const fin = r => { if (!end) { end = true; clearTimeout(t); done(r); } };
    const t = setTimeout(() => caches.match(req, { ignoreSearch: page }).then(hit => { if (hit && !end) { slowAt = Date.now(); if (page) old(); fin(hit); } }).catch(() => {}), Date.now() - slowAt < 30000 ? 1500 : 6000);
    got.then(fin);
  }));
});

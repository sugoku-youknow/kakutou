import { Network } from './network.js';
import { Game, TEAM_NAMES } from './game.js';
import { BALL_RADIUS_PX, ZONE_COLORS, defaultBallsPer, clampBalls } from './board.js';
import { hasPhysics, MAX_PULL_DISTANCE } from './physics.js';
import { cssTextures, markSvg, markPath, puckSprite, puckShadow, paintBoard, paintMat, drawBar, drawBand, drawSnap, drawAim, drawFinger, cutLetters } from './look.js';
import { getBoardConfig } from './board.js';

// 2026-11-09: オフラインのとき（または ?offline=1 で試すとき）は、通信を使う画面（部屋を作る・入る・パーティ）を出さず、CPU と対戦だけにする
const isOffline = () => !navigator.onLine || /[?&]offline=1/.test(location.search);

// パーティ（you know games のゲーム一覧で作るグループ）から開いたとき（?party=1）は、番号を入れずに自動で部屋を作る・入る
const PARTY = (() => {
  if (isOffline()) return null;   // 2026-11-09: オフラインではパーティに入れないので、ふつうのロビー（CPU と対戦）を出す
  try { if (!new URLSearchParams(location.search).has('party')) return null; const j = JSON.parse(sessionStorage.getItem('ykg-party') || 'null'); return j && /^\d$/.test(j.code) ? j : null; } catch (e) { return null; }
})();
const toGames = () => { ykgToGames(); };
// パーティの成績: 勝ち負けが決まったら、ゲーム一覧で集計するために置いておく（ホストだけ）
function partyReport(w, l) {
  if (!PARTY || PARTY.role !== 'host') return;
  try { const a = JSON.parse(sessionStorage.getItem('ykg-results') || '[]'); a.push({ game: 'gomu', w, l }); sessionStorage.setItem('ykg-results', JSON.stringify(a)); } catch (e) {}
}

const network = new Network(PARTY);
const game = new Game(network);
const nameOf = (id, i) => network.playerNames.get(id) || game.playerNames.get(id) || `プレイヤー${(i ?? 0) + 1}`;
window.__gomu = { game, network };   // 2026-11-09: 動作確認用（画面が隠れていても JS から動かせるように）
// 2026-11-13: 音と振動（../ykg-sfx.js）。読みこめなかったときは鳴らさないだけ
const sfx = (name, ...a) => { if (window.YkgSfx && window.YkgSfx[name]) window.YkgSfx[name](...a); };
const $ = (id) => document.getElementById(id);
const escHtml = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
try { cssTextures(); } catch (e) { console.error(e); }   // 2026-12-24: 木目とマットの絵を CSS へ
const TEAM_COL = ['#d24a34', '#3f7fd1'];
const CROWN = '<svg class="crown" viewBox="0 0 28 21" aria-hidden="true"><path d="M2.5 18.500L1.200 5.200l7 5.200L14 1.500l5.800 8.900 7-5.200-1.300 13.300z" fill="#f4c33a" stroke="#6b3d08" stroke-width="1.600" stroke-linejoin="round"/><path d="M4 14.800h20" stroke="#fff0b8" stroke-width="1.500"/></svg>';

// ---- 2026-11-09: 部屋の参加者（人 → CPU の順）と、CPU・チーム戦の設定 ----------------
function memberIds() {
  const hostId = network.isHost ? network.selfId : network.prefix + network.roomCode;
  const ids = !network.isHost && network.rosterOrder ? [...network.rosterOrder] : [hostId, ...[...network.peers].filter((id) => id !== hostId)];
  if (network.isHost) ids.push(...network.cpus.keys());
  if (!network.isHost && !ids.includes(network.selfId)) ids.push(network.selfId);
  const players = ids.filter((id) => !network.spectators.has(id));
  const specs = ids.filter((id) => network.spectators.has(id));
  return { players, specs };
}
const seatCount = () => Math.min(memberIds().players.length, 4);
const teamLabel = (id) => (network.teamMode && network.teams.has(id) ? TEAM_NAMES[network.teams.get(id)] : '');
// チーム戦: まだチームがない人を、少ない方のチームへ入れる（席のない人のチームは消す）
function fillTeams() {
  if (!network.isHost || !network.teamMode) return;
  const seats = memberIds().players.slice(0, 4);
  for (const id of [...network.teams.keys()]) if (!seats.includes(id)) network.teams.delete(id);
  for (const id of seats) {
    if (network.teams.has(id)) continue;
    const a = [...network.teams.values()].filter((t) => t === 0).length, b = network.teams.size - a;
    network.teams.set(id, a <= b ? 0 : 1);
  }
}
// スタートできるか（できないときは理由）
function startProblem() {
  const n = seatCount();
  if (n < 2) return 'あと1人必要です（CPUも入れられます）';
  if (network.teamMode && n === 4) {
    const a = memberIds().players.slice(0, 4).filter((id) => network.teams.get(id) === 0).length;
    if (a !== 2) return 'チームを2人ずつにしてください';
  }
  if (!hasPhysics()) return 'ゲームの部品が読みこめていません（通信を確認してください）';
  return '';
}

// 2026-11-09: 玉の数（1人あたり）の部品。value: null = おまかせ（2人 4こ・3〜4人 3こ）/ n: いまの人数
function ballsControlHtml(value, n) {
  const eff = clampBalls(value ?? defaultBallsPer(Math.max(2, n)));
  const beads = Array.from({ length: eff }, (_, i) => `<i style="left:min(${(i * 12.4).toFixed(1)}%, ${i * 17}px)"></i>`).join('');
  return `<div class="seg yl-row bp-row"><button class="seg-btn" data-bp="-1" aria-label="へらす" ${eff <= 1 ? 'disabled' : ''}>−</button><span class="bp-val"><span class="beads">${beads}</span>${eff}</span>`
    + `<button class="seg-btn" data-bp="1" aria-label="ふやす" ${eff >= 8 ? 'disabled' : ''}>＋</button><button class="seg-btn ${value == null ? 'on' : ''}" data-bp="auto">おまかせ</button></div>`;
}
function nextBalls(value, n, op) {
  if (op === 'auto') return null;
  return clampBalls((value ?? defaultBallsPer(Math.max(2, n))) + (+op));
}

// ホストの設定（CPU を入れる・外す / チーム戦）。パーティでは ykgLobby の「設定」に、ふつうの部屋では待機画面に出す
const hostSettingsEl = document.createElement('div');
hostSettingsEl.className = 'host-settings';
let addLevel = 'normal';
function renderHostSettings() {
  if (!network.isHost || network.local) return;
  fillTeams();
  const n = seatCount(), full = n >= 4;
  const lv = [['weak', 'よわい'], ['normal', 'ふつう'], ['strong', 'つよい']];
  const esc = escHtml;
  let h = `<div class="opt-label">${PARTY ? 'CPUを入れる' : 'CPU'}</div><div class="seg yl-row">${lv.map(([v, l]) => `<button class="seg-btn ${addLevel === v ? 'on' : ''}" data-lv="${v}">${l}</button>`).join('')}<button class="seg-btn" data-add="1" ${full ? 'disabled' : ''}>＋CPU</button></div>`;
  if (network.cpus.size && PARTY) h += `<div class="hs-list">${[...network.cpus].map(([id, c]) => `<button class="seg-btn" data-rm="${id}">${esc(c.name)} ×</button>`).join('')}</div>`;
  h += `<div class="opt-label">${PARTY ? '玉の数（1人）' : '玉の数'}</div>${ballsControlHtml(network.ballsPer, n)}`;
  h += `<div class="opt-label">${PARTY ? 'チーム戦（4人のとき）' : 'チーム戦'}</div><div class="seg yl-row"><button class="seg-btn ${network.teamMode ? '' : 'on'}" data-tm="0">なし</button><button class="seg-btn ${network.teamMode ? 'on' : ''}" data-tm="1">2対2</button></div>`;
  if (network.teamMode) {
    const seats = memberIds().players.slice(0, 4);
    if (PARTY) h += `<div class="hs-list">${seats.map((id, i) => `<button class="seg-btn t${network.teams.get(id) ?? 0}" data-team="${id}">${esc(nameOf(id, i))}：${TEAM_NAMES[network.teams.get(id) ?? 0]}</button>`).join('')}</div>`;
    h += `<p class="hs-sub">${n === 4 ? (PARTY ? '名前' : 'あか・あおの札') + 'を押すと、チームが変わります' : '4人そろうとチーム戦になります（今は' + n + '人）'}</p>`;
  }
  hostSettingsEl.innerHTML = h;
}
const onHostTap = (e) => {
  const b = e.target.closest('button'); if (!b || b.disabled || !network.isHost) return;
  if (b.dataset.lv) addLevel = b.dataset.lv;
  else if (b.dataset.add) { if (seatCount() < 4) network.addCpu(addLevel); }
  else if (b.dataset.rm) network.removeCpu(b.dataset.rm);
  else if (b.dataset.tm) network.setTeamMode(b.dataset.tm === '1');
  else if (b.dataset.team) network.setTeam(b.dataset.team, network.teams.get(b.dataset.team) === 0 ? 1 : 0);
  else if (b.dataset.bp) network.setBallsPer(nextBalls(network.ballsPer, seatCount(), b.dataset.bp));
  fillTeams(); network._sendRoster();
  renderPlayerList();
};
hostSettingsEl.addEventListener('click', onHostTap);
document.getElementById('player-list').addEventListener('click', onHostTap);   // 2026-12-24: ふつうの部屋では、名札の × と チームの札を直接押す

// ---- 画面切り替え ----------------------------------------------------
const screens = {
  lobby: document.getElementById('screen-lobby'),
  waiting: document.getElementById('screen-waiting'),
  game: document.getElementById('screen-game'),
  ended: document.getElementById('screen-ended'),
};
function showScreen(name) {
  Object.entries(screens).forEach(([key, el]) => el.classList.toggle('hidden', key !== name));
  document.body.dataset.screen = name;
  if (name !== 'game' && window.YkgUI) YkgUI.close('move');
  if (corner) { if (name === 'lobby' || name === 'waiting') { screens[name].querySelector('.top').appendChild(corner); corner.refresh(); } }
  requestAnimationFrame(paintArts);
  // パーティ: 待機画面のかわりに、全部のゲームで同じ構図の待ち合わせ画面（party-beacon.js の ykgLobby）を出す
  if (PARTY && window.ykgLobby) { if (name === 'waiting') partyLobby(); else ykgLobby.close(); }
}
// 2026-12-24: ホームなどの右上（全部のゲームで同じ並び）と、はじめの画面の中の切りかえ
const corner = window.YkgUI ? YkgUI.corner({ skin: 'gm', items: { sound: true, help: () => openHelp() } }) : null;
function showSub(sub) {
  screens.lobby.dataset.sub = sub;
  document.getElementById('lobby-error').textContent = '';
  requestAnimationFrame(paintArts);
}
let lobbyReady = false;   // パーティ: 部屋を作った・入った
const LOBBY_RULES = '自分の陣地の玉をゴムで弾いて相手の陣地へ送る。先に陣地の玉を0個にした人の勝ち。指2本で同時に撃てる。\n制限時間は2人90秒・3〜4人120秒。時間切れは玉がいちばん少ない人の勝ち（3〜4人は半分を過ぎると真ん中が開く）。';
function partyLobby() {
  if (!PARTY || !window.ykgLobby || document.body.dataset.screen !== 'waiting') return;
  const { players, specs } = lobbyReady ? memberIds() : { players: [], specs: [] };
  const members = lobbyReady ? [
    ...players.map((id, i) => ({ name: nameOf(id, i), tag: [i === 0 ? 'ホスト' : i >= 4 ? (network.cpuIds.has(id) ? '休み' : '観戦') : '', network.cpuIds.has(id) ? 'CPU' : '', i < 4 ? teamLabel(id) : ''].filter(Boolean).join('・'), me: id === network.selfId })),
    ...specs.map((id) => ({ name: nameOf(id), tag: '観戦', me: id === network.selfId })),
  ] : [{ name: playerName, tag: network.isHost || PARTY.role === 'host' ? 'ホスト' : '', me: true }];
  const n = Math.min(players.length, 4);
  const opts = { rules: LOBBY_RULES, members, settings: null };
  if (PARTY.role === 'host') {
    const prob = lobbyReady ? startProblem() : '';
    if (lobbyReady) { renderHostSettings(); opts.settings = hostSettingsEl; }
    opts.button = { label: 'スタート', disabled: !lobbyReady || !!prob, onClick: () => { try { game.startAsHost(); } catch (e) { console.error(e); } } };
    opts.status = !lobbyReady ? '部屋を準備しています…' : prob || `${n}人で遊びます${network.teamMode && n === 4 ? '（チーム戦）' : ''}`;
  } else {
    opts.button = null;
    opts.wait = !lobbyReady ? 'ホストにつないでいます…' : PARTY.spec || network.spectators.has(network.selfId) ? '観戦: ホストがスタートするのを待っています…' : 'ホストがスタートするのを待っています…';
    opts.status = '';
  }
  ykgLobby.open(opts);
}

// ---- ロビー ----------------------------------------------------------
const lobbyError = document.getElementById('lobby-error');
const playerNameInput = document.getElementById('input-player-name');
try { playerNameInput.value = localStorage.getItem('gomu-name') || (localStorage.getItem('ykg-name') || '').slice(0, 10); } catch (e) {}   // まだ書いていなければ、ゲーム一覧の名前
playerNameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') playerNameInput.blur(); });
$('go-cpu').addEventListener('click', () => showSub('cpu'));
$('go-friend').addEventListener('click', () => {
  if (!playerNameInput.value.trim()) { lobbyError.textContent = 'なまえを書いてください'; playerNameInput.focus(); return; }
  showSub('friend');
});
$('btn-sub-back').addEventListener('click', () => showSub('home'));
// 部屋の番号: 木の札 0〜9
const codeInput = $('input-room-code'), codePad = $('code-pad');
codePad.innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => `<button type="button" class="seg-btn" data-n="${n}">${n}</button>`).join('');
const markCode = () => codePad.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.n === codeInput.value.trim()));
codePad.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { codeInput.value = b.dataset.n; markCode(); } });
codeInput.addEventListener('input', markCode);
let playerName = '';

async function hostRoom(name, code) {
  const c = await network.createRoom(name, code);
  lobbyReady = true;
  document.getElementById('room-code-display').textContent = PARTY ? 'パーティ' : c;
  setupWaitingScreen(true);
  showScreen('waiting');
}
async function joinRoom(name, code) {
  await network.joinRoom(code, name);
  lobbyReady = true;
  document.getElementById('room-code-display').textContent = PARTY ? 'パーティ' : code;
  setupWaitingScreen(false);
  showScreen('waiting');
}

let linking = false;   // つないでいる途中と、もう入ったあと（ボタンが見えない）の 2 度押しを受けつけない（2026-12-27。前は、同じ人が 2 人入っていた）
document.getElementById('btn-create-room').addEventListener('click', async (ev) => {
  if (linking || !ev.currentTarget.offsetParent) return;
  lobbyError.textContent = '';
  playerName = playerNameInput.value.trim();
  if (!playerName) { lobbyError.textContent = 'なまえを書いてください'; showSub('home'); lobbyError.textContent = 'なまえを書いてください'; return; }
  try { localStorage.setItem('gomu-name', playerName); } catch (e) {}
  if (isOffline()) { lobbyError.textContent = 'オフラインです。CPUと対戦で遊べます。'; return; }
  linking = true;
  try { await hostRoom(playerName); }
  catch (e) { console.error(e); lobbyError.textContent = '部屋を作れませんでした。電波をたしかめてください'; }
  finally { linking = false; }
});

document.getElementById('btn-join-room').addEventListener('click', async (ev) => {
  if (linking || !ev.currentTarget.offsetParent) return;
  lobbyError.textContent = '';
  playerName = playerNameInput.value.trim();
  if (!playerName) { lobbyError.textContent = 'なまえを書いてください'; showSub('home'); lobbyError.textContent = 'なまえを書いてください'; return; }
  try { localStorage.setItem('gomu-name', playerName); } catch (e) {}
  const code = document.getElementById('input-room-code').value.trim();
  if (!/^[0-9]$/.test(code)) { lobbyError.textContent = '番号をえらんでください'; return; }
  if (isOffline()) { lobbyError.textContent = 'オフラインです。CPUと対戦で遊べます。'; return; }
  lobbyError.textContent = 'つないでいます…'; linking = true;
  try { await joinRoom(playerName, code); lobbyError.textContent = ''; }
  catch (e) { console.error(e); lobbyError.textContent = '部屋が見つかりません。番号をたしかめてください'; }
  finally { linking = false; }
});

// ---- 待機画面 ----------------------------------------------------------
function renderPlayerList() {
  if (network.local) return;
  if (network.isHost) renderHostSettings();
  const list = document.getElementById('player-list');
  const { players, specs } = memberIds();
  document.getElementById('player-count').textContent = Math.min(players.length, 4);
  list.innerHTML = '';
  // 2026-12-24: 名札（マスキングテープ）。席の色としるしは、始まったときの陣地と同じ
  const teamOn = network.teamMode && Math.min(players.length, 4) === 4, host = network.isHost && !PARTY;
  const zoneOf = (id, i) => { if (!teamOn) return i; const t = network.teams.get(id) ?? 0, same = players.slice(0, 4).filter((x) => (network.teams.get(x) ?? 0) === t); return Math.min(1, same.indexOf(id)) * 2 + t; };
  players.forEach((id, i) => {
    const li = document.createElement('li'), cpu = network.cpuIds.has(id), seat = i < 4, tl = seat ? teamLabel(id) : '';
    const [short, lv] = cpu ? nameOf(id, i).split('・') : [nameOf(id, i), ''];   // CPU の強さは小さい字で分ける（名札に全部は入らない）
    const sub = !seat ? (cpu ? '休み' : '観戦') : i === 0 ? 'ホスト' : tl ? '' : lv || '';
    li.innerHTML = (seat ? `<span class="mk" style="--c:${teamOn ? TEAM_COL[network.teams.get(id) ?? 0] : ZONE_COLORS[i]}">${markSvg(zoneOf(id, i))}</span>` : '') + `<span class="n">${escHtml(short)}</span>`
      + (tl ? (host ? `<button class="team-chip t${network.teams.get(id)}" data-team="${id}">${tl}</button>` : `<span class="team-chip t${network.teams.get(id)}">${tl}</span>`) : '') + (sub ? `<small>${sub}</small>` : '')
      + (host && cpu ? `<button class="rm" data-rm="${id}" aria-label="外す">×</button>` : '');
    if (id === network.selfId) li.classList.add('me');
    if (!seat) li.classList.add('spec');
    list.appendChild(li);
  });
  specs.forEach((id) => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="n">${escHtml(nameOf(id))}</span><small>観戦</small>`;
    li.classList.add('spec');
    if (id === network.selfId) li.classList.add('me');
    list.appendChild(li);
  });
  for (let i = players.length; i < 4; i++) { const li = document.createElement('li'); li.className = 'none'; li.textContent = 'あき'; list.appendChild(li); }
  waitNames = players.slice(0, 4).map((id, i) => nameOf(id, i)); requestAnimationFrame(paintArts);
  const startBtn = document.getElementById('btn-start-game');
  const prob = network.isHost ? startProblem() : '';
  if (network.isHost) startBtn.disabled = !!prob;
  const bpNote = network.ballsPer != null ? `玉は1人${network.ballsPer}こ` : '';
  document.getElementById('start-note').textContent = network.isHost ? (prob || '') : [network.teamMode ? 'チーム戦（2対2）' : '', bpNote].filter(Boolean).join('・');
  partyLobby();
}

function setupWaitingScreen(isHost) {
  document.getElementById('btn-start-game').classList.toggle('hidden', !isHost);
  document.getElementById('guest-wait-note').classList.toggle('hidden', isHost);
  document.getElementById('room-code-card').classList.toggle('hidden', !!PARTY);
  const slot = document.getElementById('host-settings-slot');
  if (isHost && !PARTY && hostSettingsEl.parentNode !== slot) slot.appendChild(hostSettingsEl);
  renderPlayerList();
}
network.onPlayerName = renderPlayerList;
network.onPeerJoin = (id) => { renderPlayerList(); if (game.phase === 'playing' || game.phase === 'countdown') game.sendCurrentTo(id); };
network.onPeerLeave = (id) => { renderPlayerList(); game.playerLeft(id); };
network.onHostLost = () => {
  if (PARTY) { toGames(); return; }
  alert('ホストとの接続が切れました'); location.reload();
};
game.onResult = (w, l) => partyReport(w, l);
// 2026-11-13: 玉がぶつかった音（物理を計算しているホストだけ）。強いときだけ、0.08 秒に 1 回まで
let lastBounce = 0;
game.onImpact = (v) => {
  const now = performance.now();
  if (v < 2.5 || now - lastBounce < 80) return;
  lastBounce = now; sfx('bounce');
};

document.getElementById('btn-start-game').addEventListener('click', () => {
  try { game.startAsHost(); } catch (e) { console.error(e); }
});
const leave = () => { if (PARTY) { toGames(); return; } network.onHostLost = () => {}; network.leave();   /* 自分でぬけたときは「切れました」を出さない */ location.reload(); };
document.getElementById('btn-leave-waiting').addEventListener('click', leave);
document.getElementById('btn-back-to-lobby').addEventListener('click', () => {
  if (network.local) { startCpuGame(); return; }   // CPU と対戦: 同じ設定でもう一回
  if (PARTY && network.isHost) { setupWaitingScreen(true); showScreen('waiting'); game.phase = 'lobby'; return; }   // ホスト: もう一回（同じ部屋で）
  if (PARTY) { setupWaitingScreen(false); showScreen('waiting'); game.phase = 'lobby'; return; }
  setupWaitingScreen(network.isHost); showScreen('waiting'); game.phase = 'lobby';   // 2026-12-27: ふつうの部屋でも、同じ部屋でもう一回（前はページを開き直して、みんな追い出されていた）
});
document.getElementById('btn-games').addEventListener('click', toGames);
document.getElementById('btn-games-end').addEventListener('click', () => { if (PARTY) toGames(); else if (network.local) location.reload(); else leave(); });

// ---- ゲーム画面: キャンバス描画 ---------------------------------------
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
// 2026-11-09: 指ごとに別々に引っ張れるように（2 本の指で 2 つの玉を同時に撃てる）。pointerId -> { ballId, originX, originY, pointerX, pointerY }
const drags = new Map();
let view = { k: 1, scale: 1, rotation: 0, ox: 0, oy: 0 };   // k: 盤面 1 単位 → キャンバスのピクセル（dpr 込み）/ scale: → 画面の CSS ピクセル / 盤面の回転 / ox・oy: 盤の中心（キャンバスの左上から、CSS ピクセル）
const base = document.getElementById('board-base'), baseCtx = base.getContext('2d');   // 2026-12-24: 動かないもの（マットと盤）は下のキャンバスに 1 回だけ描く

// 自分の陣地が手前（下）に来るように回す（観戦の人は回さない）
function getBoardRotation(config) {
  if (game.myZone === undefined || game.myZone === null) return 0;
  if (config.playerCount === 2) return game.myZone === 0 ? Math.PI : 0;
  const wedgeAngle = (Math.PI * 2) / config.playerCount;
  return Math.PI / 2 - (wedgeAngle * game.myZone - Math.PI / 2);
}

// キャンバスを、見えている大きさ × 画面の密度（dpr）で作る（引き伸ばさないのでくっきり）
function resizeCanvas() {
  const config = game.config; if (!config) return;
  const wrap = document.querySelector('.board-wrap');
  const availW = wrap.clientWidth || window.innerWidth, availH = wrap.clientHeight || window.innerHeight * 0.7;
  const scale = Math.min(availW / config.bounds.width, availH / config.bounds.height);
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  canvas.width = Math.round(availW * dpr);
  canvas.height = Math.round(availH * dpr);
  view = { k: scale * dpr, dpr, scale, rotation: getBoardRotation(config), ox: availW / 2, oy: availH / 2 };
  paintBase();
}
let resizeT = 0;
window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (document.body.dataset.screen === 'game') { buildHud(); resizeCanvas(); } else paintArts(); }, 80); });

const idOfZone = (z) => [...game.zoneAssignment.entries()].find(([, zone]) => zone === z)?.[0];
const zoneName = (z) => game.playerNames.get(idOfZone(z)) || `プレイヤー${z + 1}`;
function paintBase() {
  const config = game.config, wrap = document.querySelector('.board-wrap').getBoundingClientRect(), scr = screens.game.getBoundingClientRect(); if (!config || !scr.width) return;
  const S = Math.min(window.devicePixelRatio || 1, 3), W = scr.width, H = scr.height;
  base.width = Math.round(W * S); base.height = Math.round(H * S);
  const cx = wrap.left - scr.left + view.ox, cy = wrap.top - scr.top + view.oy, half = config.bounds.height / 2 * view.scale, props = [];
  // 盤の上下があいていたら、道具を置く
  const up = cy - half - (wrap.top - scr.top), dn = wrap.bottom - scr.top - (cy + half);
  if (up > 46) props.push({ kind: 'pencil', x: W * 0.8, y: wrap.top - scr.top + up * 0.42 }, { kind: 'blank', x: W * 0.13, y: wrap.top - scr.top + up * 0.4 });
  if (dn > 46) props.push({ kind: 'bands', x: W * 0.15, y: cy + half + dn * 0.55 });
  paintMat(baseCtx, W, H, S, props);
  const n = config.playerCount, zs = [...Array(n).keys()];
  paintBoard(baseCtx, { cx: cx * S, cy: cy * S, k: view.scale * S, rot: view.rotation, config, colors: zs.map((z) => game.zoneColor(z)), names: zs.map((z) => (z === game.myZone ? 'あなた' : zoneName(z))), myZone: game.myZone, innerOpen: game.innerOpen, starts: (game.ballDefs || []).map((d) => ({ x: d.x, y: d.y })) });
}

const fx = { inner: 0, wasOpen: false, zone: new Map(), chips: [], snaps: [] };   // 見た目だけの動き（外れる仕切り・木くず・ゴムのふるえ）
function toScreen(x, y) { const { k, rotation: r, dpr, ox, oy } = view, c = Math.cos(r), s = Math.sin(r); return [ox * dpr + k * (x * c - y * s), oy * dpr + k * (x * s + y * c)]; }
function vecToScreen(x, y) { const c = Math.cos(view.rotation), s = Math.sin(view.rotation); return [x * c - y * s, x * s + y * c]; }

function drawBoard(now) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (game.innerOpen !== fx.wasOpen) { fx.wasOpen = game.innerOpen; if (game.innerOpen) fx.inner = now; paintBase(); }   // 真ん中が開いた: 盤を描き直して、外した仕切りを持ち上げる
}
function drawInnerLift(now) {
  const t = (now - fx.inner) / 700; if (!fx.inner || t >= 1 || !game.config) return;
  ctx.save(); ctx.globalAlpha = 1 - t * t;
  for (const w of game.config.dividerWalls) if (w.inner) { const out = 1 + t * 0.9, [x, y] = toScreen(w.x * out, w.y * out); drawBar(ctx, x, y - 26 * t * view.k, w.angle + view.rotation + t * 0.5, w.w, view.k * (1 + t * 0.35), true, w); }
  ctx.restore();
}

function drawBalls(now) {
  const { k } = view, sh = puckShadow(k), R2 = BALL_RADIUS_PX, zoneOf = game.config.zoneOfPoint, balls = game.getRenderBalls();
  const held = new Set([...drags.values()].map((d) => d.ballId));
  for (const b of balls) { const [x, y] = toScreen(b.x, b.y); b.sx = x; b.sy = y; ctx.drawImage(sh, x - sh.width / 2 + 3.4 * k, y - sh.height / 2 + 5.6 * k); }
  balls.forEach((b, i) => {
    const def = game.ballDefs[i], z = zoneOf(b.x, b.y), old = fx.zone.get(b.id);
    const mine = game.myZone != null && z === game.myZone;   // 今さわれる玉は白いふち
    const sp = puckSprite(b.color, def.zone, mine, k);
    ctx.save(); ctx.translate(b.sx, b.sy); if (held.has(b.id)) ctx.scale(1.05, 1.05); ctx.drawImage(sp, -sp.width / 2, -sp.height / 2); ctx.restore();
    if (old !== undefined && old !== z && game.phase === 'playing' && fx.chips.length < 60) for (let j = 0; j < 7; j++) { const a = Math.random() * 6.28, v = 40 + Math.random() * 70; fx.chips.push({ x: b.sx, y: b.sy, vx: Math.cos(a) * v * k, vy: Math.sin(a) * v * k, a, w: (2 + Math.random() * 3) * k, c: j % 2 ? '#f3d9a6' : b.color, t: now }); }
    fx.zone.set(b.id, z);
  });
  for (let i = fx.chips.length - 1; i >= 0; i--) {   // 陣地をこえたとき: 小さい木くず
    const c = fx.chips[i], t = (now - c.t) / 420; if (t >= 1) { fx.chips.splice(i, 1); continue; }
    const e = 1 - (1 - t) * (1 - t); ctx.save(); ctx.globalAlpha = 1 - t; ctx.translate(c.x + c.vx * e * 0.42, c.y + c.vy * e * 0.42); ctx.rotate(c.a + t * 5); ctx.fillStyle = c.c; ctx.fillRect(-c.w / 2, -c.w / 5, c.w, c.w / 2.5); ctx.restore();
  }
}

function drawPulls(now) {
  const { k } = view;
  for (let i = fx.snaps.length - 1; i >= 0; i--) { const q = fx.snaps[i], t = (now - q.t) / 260; if (t >= 1) { fx.snaps.splice(i, 1); continue; } const [x, y] = toScreen(q.x, q.y); ctx.save(); ctx.translate(x, y); ctx.scale(k, k); drawSnap(ctx, q.ux, q.uy, t, q.len); ctx.restore(); }
  if (!drags.size) return;
  const balls = game.getRenderBalls();
  for (const d of drags.values()) {
    const ball = balls.find((b) => b.id === d.ballId); if (!ball) continue;
    d.originX = ball.x; d.originY = ball.y;
    drawPull(ball.x, ball.y, d.pointerX - ball.x, d.pointerY - ball.y, now);
  }
}
// ゴムとねらい。dx・dy: 引っぱった向き（盤の単位）
function drawPull(bx, by, dx, dy, now) {
  const L = Math.hypot(dx, dy); if (L < 1) return;
  const [x, y] = toScreen(bx, by), [ux, uy] = vecToScreen(dx / L, dy / L), len = Math.min(L, MAX_PULL_DISTANCE);
  ctx.save(); ctx.translate(x, y); ctx.scale(view.k, view.k);
  drawAim(ctx, ux, uy, len, MAX_PULL_DISTANCE, L < 6);
  drawBand(ctx, ux, uy, len, MAX_PULL_DISTANCE, now);
  ctx.restore();
}
// はじまる前の 3 秒: 自分の玉を 1 つ、指で引っぱって見せる（文字のかわりの絵）
function drawDemo(now) {
  if (game.myZone == null || game.phase !== 'countdown') return;
  const c = game.config, w = Math.PI * 2 / c.playerCount, a = w * game.myZone - Math.PI / 2 - w / 2;
  const gate = c.kind === 'rect' ? { x: 0, y: 0 } : { x: Math.cos(a) * 97, y: Math.sin(a) * 97 };
  let b = null, best = Infinity; for (const d of game.ballDefs) if (d.zone === game.myZone) { const q = Math.hypot(d.x - gate.x, d.y - gate.y); if (q < best) { best = q; b = d; } }
  if (!b) return;
  const t = ((now - fx.demoAt) % 1500) / 1500, e = t < 0.55 ? 1 - Math.pow(1 - t / 0.55, 3) : 1, out = t > 0.8 ? 1 - (t - 0.8) / 0.2 : 1, L = 8 + 62 * e;
  const dx = (b.x - gate.x) / best * L, dy = (b.y - gate.y) / best * L, [ux, uy] = vecToScreen(dx / L, dy / L), [x, y] = toScreen(b.x, b.y);
  ctx.save(); ctx.globalAlpha = out; drawPull(b.x, b.y, dx, dy, now); const f = Math.max(L, 23); drawFinger(ctx, x + ux * f * view.k, y + uy * f * view.k, view.k * 0.95); ctx.restore();
}

// ---- 札（陣地ごとの玉の数・残り時間）。作るのは始まったとき、あとは変わったところだけ書きかえる --------
const hud = { rails: [], teams: null, tEl: document.getElementById('timer'), shown: null };
function buildHud() {
  const wrap = $('zone-counts'), my = $('my-rail'), ts = $('team-score'); if (!game.config) return;
  const n = game.config.playerCount, total = (game.ballDefs || []).length, zs = [...Array(n).keys()], spec = game.isSpectator;
  const order = game.myZone == null ? zs : zs.slice(1).map((i) => (game.myZone + i) % n);   // 自分から時計回り
  screens.game.classList.toggle('many', n > 2 || spec);
  wrap.innerHTML = ''; my.innerHTML = ''; hud.rails = []; hud.teams = null; hud.shown = null;
  const mkRail = (z, box) => {
    const el = document.createElement('div'); el.className = 'rail'; el.style.setProperty('--c', game.zoneColor(z));
    el.innerHTML = `<span class="mk">${markSvg(z)}</span><span class="nm">${z === game.myZone ? 'あなた' : escHtml(zoneName(z).replace(/^(CPU\d?)・(よわい|ふつう|つよい)$/, '$1'))}</span><span class="wire"></span><b class="num"></b>${CROWN}`;
    box.appendChild(el);
    const wire = el.querySelector('.wire');
    hud.rails[z] = { el, num: el.querySelector('.num'), wire, beads: [], c: null };
  };
  // ビーズの数と間かく（はばに入るだけ）は、並べおわってから決める
  const strung = () => hud.rails.forEach((r) => { const big = r.el.parentNode === my && !r.el.classList.contains('ally'), bw = big ? 14 : 10, W = r.wire.clientWidth, m = Math.max(1, Math.min(total, big ? 16 : 12, Math.floor((W - 6) / (bw * 0.62)))); r.wire.innerHTML = '<i></i>'.repeat(m); Object.assign(r, { beads: [...r.wire.children], bw, m, step: Math.min(bw + 1, (W - bw - 6) / Math.max(1, m - 1)) }); });
  // 4人は、向かいの人を上の段の真ん中に。チーム戦の味方（向かい）は、下の自分の札のとなりに
  order.forEach((z, i) => { if (game.teams && game.myZone != null && game.teams[z] === game.teams[game.myZone]) return; mkRail(z, wrap); if (n === 4 && !game.teams && !spec && i === 1) hud.rails[z].el.classList.add('far'); });
  const ally = game.teams && game.myZone != null ? order.find((z) => game.teams[z] === game.teams[game.myZone]) : undefined;
  my.classList.toggle('two', ally !== undefined);
  if (game.myZone != null) { mkRail(game.myZone, my); if (ally !== undefined) { mkRail(ally, my); hud.rails[ally].el.classList.add('ally'); } } else my.innerHTML = '<span class="watch">観戦</span>';
  ts.classList.toggle('hidden', !game.teams);
  strung();
  if (game.teams) {
    const mt = game.teamOfZone(game.myZone);
    ts.innerHTML = [0, 1].map((t) => `<div class="tcard" style="--c:${TEAM_COL[t]}"><span>${TEAM_NAMES[t]}</span>${t === mt ? '<small>味方</small>' : ''}<b></b>${CROWN}</div>`).join('');
    hud.teams = [...ts.children].map((el) => ({ el, num: el.querySelector('b'), c: null }));
  }
}
function pop(el) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
function updateHud(counts) {
  if (!game.config || !hud.rails.length) return;
  const min = Math.min(...counts), unique = !game.teams && counts.filter((c) => c === min).length === 1;   // いちばん少ない人が 1 人のときだけ王冠
  counts.forEach((c, z) => {
    const r = hud.rails[z]; if (!r) return;
    const lead = c === min && unique; if (lead !== r.lead) { r.lead = lead; r.el.classList.toggle('lead', lead); }
    if (c === r.c) return;
    if (r.c != null) pop(r.num);
    r.c = c; r.num.textContent = c;
    r.beads.forEach((b, i) => { const on = i < c; b.className = on ? '' : 'off'; b.style.left = on ? `${i * r.step}px` : `calc(100% - ${(r.m - 1 - i) * r.step + r.bw}px)`; });
  });
  if (hud.teams) { const tt = game.teamTotals(counts); hud.teams.forEach((q, t) => { q.el.classList.toggle('lead', tt[t] < tt[1 - t]); if (q.c !== tt[t]) { q.c = tt[t]; q.num.textContent = tt[t]; } }); }
  const t = Math.ceil(game.timeLeftMs / 1000), txt = game.sudden ? 'サドンデス' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  if (txt !== hud.shown) {
    hud.shown = txt; const el = hud.tEl; el.firstElementChild.textContent = txt;
    el.classList.toggle('hot', game.sudden || t <= 15); el.classList.toggle('sudden', game.sudden);
    el.classList.remove('tick'); if (t <= 10 && t > 0 && !game.sudden) { void el.offsetWidth; el.classList.add('tick'); }
  }
}
// 2026-11-13: 玉の数と残り時間の音（ホストは 1/60 秒ごと、ゲストは届くたびに呼ばれるので、変わったときだけ鳴らす）
const sfxState = { mine: null, sec: null, sudden: false, coinAt: 0 };
function resetSfxState() { sfxState.mine = null; sfxState.sec = null; sfxState.sudden = false; }
function countSounds(counts) {
  if (game.phase !== 'playing' || !game.config) return;
  if (game.myZone != null) {
    const mine = game.teams ? game.teamTotals(counts)[game.teamOfZone(game.myZone)] : counts[game.myZone];
    const now = performance.now();
    // 自分（のチーム）の玉が減った = 相手の陣地へ送れた。境目で行ったり来たりしても鳴りすぎないように 0.3 秒あける
    if (sfxState.mine != null && mine < sfxState.mine && now - sfxState.coinAt > 300) { sfxState.coinAt = now; sfx('coin'); }
    sfxState.mine = mine;
  }
  const t = Math.ceil(game.timeLeftMs / 1000);
  if (sfxState.sec != null && t !== sfxState.sec && !game.sudden) {
    if (t === 10) sfx('warn');                  // 残り 10 秒
    else if (t >= 1 && t <= 5) sfx('tick', true);   // 残り 5 秒からは 1 秒ごと
  }
  sfxState.sec = t;
  if (game.sudden && !sfxState.sudden) sfx('warn');   // サドンデスが始まった
  sfxState.sudden = game.sudden;
}
game.onCounts = (c) => { countSounds(c); updateHud(c); };

// ---- 入力: 自陣の玉をドラッグして引っ張り、離すと発射 ------------------
function canvasPointToBoard(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const s = view.scale;   // 盤面 1 単位あたりの画面のピクセル（CSS）
  const sx = (clientX - rect.left - view.ox) / s, sy = (clientY - rect.top - view.oy) / s;
  const cos = Math.cos(view.rotation), sin = Math.sin(view.rotation);
  return { x: cos * sx + sin * sy, y: -sin * sx + cos * sy };
}

canvas.addEventListener('pointerdown', (e) => {
  if (game.phase !== 'playing' || game.isSpectator || game.paused) return;
  const p = canvasPointToBoard(e.clientX, e.clientY);
  const mine = new Set(game.getMyZoneBallIds());
  if (e.pointerType === 'touch' && e.isPrimary) dropFingers([]);   // 1 本目の指 = ほかの指はもう画面にない
  const busy = new Set([...drags.values()].map((d) => d.ballId));   // ほかの指がつかんでいる玉はつかまない
  let closest = null, closestDist = Infinity;
  game.getRenderBalls().forEach((b) => {
    if (!mine.has(b.id) || busy.has(b.id)) return;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < closestDist) { closestDist = d; closest = b; }
  });
  const reach = BALL_RADIUS_PX * (game.config.playerCount > 2 ? 3.5 : 2.5);   // 3〜4人の盤面は玉が小さく見えるので、つかめる範囲を広く
  if (closest && closestDist <= reach) {
    drags.set(e.pointerId, { touch: e.pointerType === 'touch', cx: e.clientX, cy: e.clientY, ballId: closest.id, originX: closest.x, originY: closest.y, pointerX: p.x, pointerY: p.y });
    sfx('pick');   // 2026-11-13: 玉をつかんだ
    try { canvas.setPointerCapture(e.pointerId); } catch (x) {}
  }
});
canvas.addEventListener('pointermove', (e) => {
  const d = drags.get(e.pointerId); if (!d) return;
  const p = canvasPointToBoard(e.clientX, e.clientY);
  d.pointerX = p.x; d.cx = e.clientX;
  d.pointerY = p.y; d.cy = e.clientY;
});
function endDrag(e) {
  const d = drags.get(e.pointerId); if (!d) return;
  drags.delete(e.pointerId);
  const pull = { x: d.originX - d.pointerX, y: d.originY - d.pointerY };
  if (e.type !== 'pointercancel' && game.phase === 'playing') {
    // 指ごとに別の発射として送る。2026-11-13: 撃てたら「シュッ」、撃てなかったら（引っ張りが短い・連打・陣地の外）「ポッ」
    const L = Math.hypot(pull.x, pull.y);
    if (game.requestLaunch(d.ballId, pull)) {
      sfx('shot');
      const [ux, uy] = vecToScreen(-pull.x / L, -pull.y / L); fx.snaps.push({ x: d.originX, y: d.originY, ux, uy, len: Math.min(L, MAX_PULL_DISTANCE), t: performance.now() });
    } else sfx('miss');
  }
}
// 2026-12-27: 指を離した知らせ（pointerup）が届かないことがある。前は、その玉が「つかんだまま」になって、試合の終わりまで動かせなかった。
// touch のイベントに毎回入っている「今さわっている指の全部」とくらべて、もうない指の玉は放す（発射はしない）
// 今さわっている指（touches）と組になるものを、近い順に外していって、残った「もう画面にない指」の番号を返す。L: [番号, x, y] のリスト
function lostFingers(L, touches) {
  const left = L.slice();
  for (const t of touches) { let k = -1, b = Infinity; left.forEach((p, i) => { const d = Math.hypot(p[1] - t.clientX, p[2] - t.clientY); if (d < b) { b = d; k = i; } }); if (k >= 0) left.splice(k, 1); }
  return left.map(p => p[0]);
}
function dropFingers(touches) { for (const id of lostFingers([...drags].filter(([, d]) => d.touch).map(([id, d]) => [id, d.cx, d.cy]), touches)) drags.delete(id); }
for (const ev of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) window.addEventListener(ev, (e) => { if (drags.size) dropFingers(Array.from(e.touches).filter((t) => t.target === canvas)); }, { capture: true, passive: true });
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

// ---- 描画ループ --------------------------------------------------------
function frame() {
  const now = performance.now();
  if (game.phase === 'playing' && game.config) {
    if (!network.isHost) game.smoothRenderPositions();
    drawBoard(now);
    drawBalls(now);
    drawPulls(now);
    drawInnerLift(now);
    if (network.isHost) updateHud(game.counts);
  } else if (game.phase === 'countdown' && game.config) {
    drawBoard(now);   // 2026-11-12: カウントダウン中も盤面と玉（はじめの位置）を見せる（前は真っ白だった）
    drawBalls(now);
    drawDemo(now);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- ゲームの段階変化に応じて画面を切り替える ---------------------------
let countTimer = 0;
function paintCount(box, n) {   // 切りぬいた板の数字
  const c = document.createElement('canvas'), S = Math.min(3, window.devicePixelRatio || 1); c.width = c.height = 170 * S;
  const g = c.getContext('2d'); g.translate(85 * S, 82 * S); g.scale(S, S); cutLetters(g, String(n), 118, [['#c8402c', '#e2703a', '#3f7fc4'][n - 1] || '#c8402c'], S, 3 + n);
  box.innerHTML = ''; box.appendChild(c); box.setAttribute('aria-label', n);
}
game.onPhaseChange = (phase) => {
  if (phase === 'countdown' || phase === 'ended') drags.clear();   // 2026-11-12: 試合の終わり・始まりに、つかんでいた玉を放す（次の試合でつかめなくなるのを防ぐ）
  if (phase === 'countdown') {
    fx.wasOpen = false; fx.inner = 0; fx.zone.clear(); fx.chips.length = 0; fx.snaps.length = 0; fx.demoAt = performance.now() + 250;
    showScreen('game');
    buildHud();
    resizeCanvas();
    updateHud(game.counts);
    const countdown = $('countdown'), wrap = document.querySelector('.board-wrap').getBoundingClientRect();
    countdown.style.top = `${wrap.top + wrap.height / 2 - screens.game.getBoundingClientRect().top - (game.config.kind === 'rect' ? 0 : wrap.height * 0.02)}px`;
    countdown.classList.remove('hidden');
    let count = 3;
    paintCount(countdown, count);
    resetSfxState();
    sfx('count', count);   // 2026-11-13: 3・2・1 の音と、スタートの音
    clearInterval(countTimer);
    const timer = countTimer = setInterval(() => {
      count--;
      if (count > 0) { paintCount(countdown, count); sfx('count', count); }
      else { clearInterval(timer); countdown.classList.add('hidden'); if (game.phase === 'countdown' || game.phase === 'playing') sfx('go'); }
    }, 1000);
  } else if (phase === 'playing') {
    resetSfxState();   // 2026-11-13: 前の試合の数・時間を忘れる（途中から来た観戦の人のため）
    if (document.body.dataset.screen !== 'game') { fx.wasOpen = false; fx.inner = 0; fx.zone.clear(); showScreen('game'); buildHud(); resizeCanvas(); }
  } else if (phase === 'ended') {
    // 2026-12-24: 大きい板の字は短く（勝ち! / 負け… / 引き分け / ○○の勝ち）。くわしくは下の札で
    const msg = $('ended-message'), counts = game.finalCounts || [], draw = game.teams ? new Set(game.winnerZones.map((z) => game.teams[z])).size !== 1 : game.winnerZones.length > 1;
    const won = game.myZone != null && game.winnerZones.includes(game.myZone), watch = game.myZone == null;
    let head, sub = '';
    if (draw && (won || watch || game.teams)) head = 'ひきわけ';   // 3〜4 人で 2 人が同率 1 位のとき、負けた人は「負け…」（2026-12-27）
    else if (watch) head = game.teams ? `${TEAM_NAMES[game.teams[game.winnerZones[0]]]}の勝ち` : 'おしまい';
    else head = won ? '勝ち!' : '負け…';
    if (game.teams) { const tt = game.teamTotals(counts); sub = `あか ${tt[0]} ／ あお ${tt[1]}`; }
    else if (!counts.some((c) => c === 0)) sub = game.timeLeftMs > 1500 ? '相手が退出' : '時間切れ';   // 残り時間があるのに終わった = 相手が抜けた
    if (!watch) sfx(draw && (won || game.teams) ? 'draw' : won ? 'win' : 'lose');   // 2026-11-13: 観戦の人は鳴らさない
    endHead = { text: head, colors: head === 'ひきわけ' ? ['#e0a83a', '#3f7fc4', '#e2703a', '#4caf7d'] : won || watch ? ['#e2703a', '#e0a83a', '#c8402c', '#4caf7d'] : ['#56779c', '#6b86a6', '#56779c'] };
    $('ended-text').textContent = head;
    msg.innerHTML = '';
    const orderZ = counts.map((_, z) => z).sort((a, b) => (game.winnerZones.includes(b) - game.winnerZones.includes(a)) || counts[a] - counts[b] || a - b);
    orderZ.forEach((z) => {
      const row = document.createElement('div'), win = game.winnerZones.includes(z), c = counts[z];
      row.className = 'result-row' + (win ? ' win' : ''); row.style.setProperty('--c', game.zoneColor(z));
      row.innerHTML = `<span class="mk">${markSvg(z)}</span>${win ? CROWN : ''}<span class="nm">${z === game.myZone ? 'あなた' : escHtml(zoneName(z))}</span><span class="ps"></span><b>${c}<small>こ</small></b>`;
      const ps = row.querySelector('.ps'); ps.classList.toggle('many', c > 4); const defs = game.ballDefs || [], left = game.getRenderBalls().map((b, i) => [b, defs[i]]).filter(([b]) => game.config.zoneOfPoint(b.x, b.y) === z).slice(0, 7);   // 陣地に残った玉をならべる
      const list = left.length === Math.min(c, 7) ? left.map(([b, d]) => [b.color, d.zone]) : Array.from({ length: Math.min(c, 7) }, () => [game.zoneColor(z), z]);
      for (const [col, mk] of list) { const sp = puckSprite(col, mk, false, 2), q = document.createElement('canvas'); q.width = sp.width; q.height = sp.height; q.getContext('2d').drawImage(sp, 0, 0); ps.appendChild(q); }
      msg.appendChild(row);
    });
    if (sub) { const p = document.createElement('p'); p.textContent = sub; msg.appendChild(p); }
    document.getElementById('btn-back-to-lobby').firstElementChild.textContent = network.local ? 'もう一回' : network.isHost ? 'もう一回' : '待機画面へ';
    document.getElementById('btn-games-end').classList.remove('hidden');
    document.getElementById('btn-games-end').firstElementChild.textContent = network.local ? 'メニューへ' : PARTY ? 'ゲーム一覧へ' : '部屋をぬける';
    showScreen('ended');
  }
};

// ---- 2026-11-09: CPU と対戦（ロビー）とオフライン表示 ------------------
const cpuOpt = { count: 1, level: 'normal', team: false, balls: null };
function renderCpuCard() {
  document.querySelectorAll('#cpu-count .seg-btn').forEach((b) => b.classList.toggle('on', +b.dataset.v === cpuOpt.count));
  document.querySelectorAll('#cpu-level .seg-btn').forEach((b) => b.classList.toggle('on', b.dataset.v === cpuOpt.level));
  const teamOk = cpuOpt.count === 3;   // チーム戦は 4 人（あなた＋CPU3人）のときだけ
  const cb = document.getElementById('cpu-team');
  cb.disabled = !teamOk; cb.checked = teamOk && cpuOpt.team;
  document.getElementById('cpu-team-row').classList.toggle('off', !teamOk);
  document.getElementById('cpu-balls').innerHTML = ballsControlHtml(cpuOpt.balls, cpuOpt.count + 1);
  requestAnimationFrame(paintArts);
}
document.getElementById('cpu-balls').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.disabled) { cpuOpt.balls = nextBalls(cpuOpt.balls, cpuOpt.count + 1, b.dataset.bp); renderCpuCard(); } });
document.getElementById('cpu-count').addEventListener('click', (e) => { const b = e.target.closest('.seg-btn'); if (b) { cpuOpt.count = +b.dataset.v; renderCpuCard(); } });
document.getElementById('cpu-level').addEventListener('click', (e) => { const b = e.target.closest('.seg-btn'); if (b) { cpuOpt.level = b.dataset.v; renderCpuCard(); } });
document.getElementById('cpu-team').addEventListener('change', (e) => { cpuOpt.team = e.target.checked; renderCpuCard(); });
function startCpuGame() {
  if (!hasPhysics()) { lobbyError.textContent = 'ゲームの部品が読みこめませんでした。通信できるときに一度開いてください。'; return; }
  if (!network.local) {
    playerName = playerNameInput.value.trim() || 'あなた';
    try { if (playerNameInput.value.trim()) localStorage.setItem('gomu-name', playerName); } catch (e) {}
    network.startLocal(playerName);
  }
  // CPU を入れ直す（もう一回のときも同じ設定で）
  for (const id of [...network.cpus.keys()]) network.removeCpu(id);
  network.cpuSeq = 0;   // 名前は毎回 CPU1 から
  network.teams.clear();
  const ids = [];
  for (let i = 0; i < cpuOpt.count; i++) ids.push(network.addCpu(cpuOpt.level));
  network.teamMode = cpuOpt.team && cpuOpt.count === 3;
  network.ballsPer = cpuOpt.balls;
  if (network.teamMode) { network.teams.set(network.selfId, 0); network.teams.set(ids[0], 0); network.teams.set(ids[1], 1); network.teams.set(ids[2], 1); }
  try { game.startAsHost(); } catch (e) { console.error(e); lobbyError.textContent = 'はじめられませんでした。'; }
}
document.getElementById('btn-cpu-start').addEventListener('click', () => { lobbyError.textContent = ''; startCpuGame(); });
renderCpuCard();

// ---- 2026-12-24: 題字・はじめの画面の盤・設定の見本（人数と玉の数で変わる） ------------
let endHead = null, waitNames = [];
function fit(c) { const r = c.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return null; const S = Math.min(3, window.devicePixelRatio || 1); c.width = Math.round(r.width * S); c.height = Math.round(r.height * S); const g = c.getContext('2d'); return { g, S, w: r.width, h: r.height }; }
// 盤の見本。balls: [{x,y,z,mine}]
function miniBoard(c, n, o) {
  const f = fit(c); if (!f) return; const config = getBoardConfig(n), b = config.bounds;
  const land = n === 2 && (o.land || Math.min(f.w / b.height, f.h / b.width) > Math.min(f.w / b.width, f.h / b.height));   // 2 人の盤は、大きく見える向きで
  const k = Math.min(f.w * (o.over || 0.94) / (land ? b.height : b.width), (f.h - 12) / (land ? b.width : b.height)) * f.S, rot = (land ? -Math.PI / 2 : Math.PI) + (o.tilt || 0), cx = c.width / 2, cy = c.height / 2 - 3 * f.S;
  const starts = []; for (let z = 0; z < n; z++) config.ballStartPositions(z, o.per).forEach((p) => starts.push({ ...p, z }));
  paintBoard(f.g, { cx, cy, k, rot, config, colors: o.colors, names: o.names, myZone: o.my, starts, innerOpen: false });
  const cs = Math.cos(rot), sn = Math.sin(rot), P = (x, y) => [cx + k * (x * cs - y * sn), cy + k * (x * sn + y * cs)], list = o.balls || starts, sh = puckShadow(k);
  for (const q of list) { const [x, y] = P(q.x, q.y); f.g.drawImage(sh, x - sh.width / 2 + 3.4 * k, y - sh.height / 2 + 5.6 * k); }
  for (const q of list) { const [x, y] = P(q.x, q.y), sp = puckSprite(o.colors[q.z], q.z, !!q.mine, k); f.g.drawImage(sp, x - sp.width / 2, y - sp.height / 2); }
  if (o.pull) { const [x, y] = P(o.pull.x, o.pull.y), [ux, uy] = [o.pull.ux * cs - o.pull.uy * sn, o.pull.ux * sn + o.pull.uy * cs]; f.g.save(); f.g.translate(x, y); f.g.scale(k, k); drawAim(f.g, ux, uy, o.pull.len, 90, false); drawBand(f.g, ux, uy, o.pull.len, 90, 0); drawFinger(f.g, ux * o.pull.len, uy * o.pull.len, 1.25); f.g.restore(); }
}
const TEAM_ZONE = ['#e0523d', '#3f7fd1', '#f0905a', '#5fb4e8'];
function paintArts() {
  const scr = document.body.dataset.screen, sub = screens.lobby.dataset.sub;
  try {
    if (scr === 'lobby' && sub === 'home') {
      const lg = $('logo'); lg.style.height = `${Math.round(lg.clientWidth * 0.42)}px`; const f = fit(lg);
      if (f) { const u = f.w / 360; f.g.scale(f.S * u, f.S * u); f.g.save(); f.g.translate(180, 48); cutLetters(f.g, 'ゴム弾き', 74, ['#e2703a', '#3f7fc4', '#c8402c', '#4a9d6e'], f.S * u, 8); f.g.restore(); f.g.save(); f.g.translate(180, 117); cutLetters(f.g, '陣取りバトル', 43, ['#fff3d6'], f.S * u, 21); f.g.restore(); }
      miniBoard($('home-art'), 2, { per: 4, over: 1.16, tilt: -0.1, land: true, my: 1, colors: ZONE_COLORS, balls: [{ x: -78, y: -176, z: 1 }, { x: 34, y: -150, z: 0 }, { x: 88, y: -72, z: 1 }, { x: -22, y: -58, z: 0 }, { x: -92, y: 66, z: 0, mine: 1 }, { x: 8, y: 92, z: 1, mine: 1 }, { x: 84, y: 152, z: 1, mine: 1 }, { x: -66, y: 186, z: 0, mine: 1 }], pull: { x: 8, y: 92, ux: 0.1, uy: 0.995, len: 78 } });
    }
    if (scr === 'lobby' && sub === 'cpu') { const n = cpuOpt.count + 1, tm = cpuOpt.team && n === 4; miniBoard($('cpu-art'), n, { per: clampBalls(cpuOpt.balls ?? defaultBallsPer(n)), my: 0, colors: tm ? TEAM_ZONE : ZONE_COLORS, names: ['あなた', 'CPU1', 'CPU2', 'CPU3'].slice(0, n).map((x, z, a) => (tm ? [a[0], a[2], a[1], a[3]][z] : x)) }); }
    if (scr === 'lobby' && sub === 'friend') miniBoard($('friend-art'), 2, { per: 4, my: 0, land: true, colors: ZONE_COLORS, names: [playerNameInput.value.trim() || 'あなた', '？'] });
    if (scr === 'waiting' && !PARTY) { const n = Math.max(2, seatCount()), tm = network.teamMode && n === 4; miniBoard($('wait-art'), n, { per: clampBalls(network.ballsPer ?? defaultBallsPer(n)), my: undefined, colors: tm ? TEAM_ZONE : ZONE_COLORS, names: tm ? null : waitNames }); }
    if (scr === 'ended' && endHead) { const c = $('ended-art'); c.style.height = `${Math.round(c.clientWidth * 0.36)}px`; const f = fit(c); if (f) { const m = [...endHead.text].length, sz = Math.min(f.h * 0.72, f.w * 0.94 / m); f.g.scale(f.S, f.S); f.g.translate(f.w / 2, f.h * 0.48); cutLetters(f.g, endHead.text, sz, endHead.colors, f.S, 12); } }
  } catch (e) { console.error(e); }
}
// 字の形（Google Fonts）が届いたら、板の字とテープを描き直す
try { Promise.all([document.fonts.load('900 60px "M PLUS Rounded 1c"', 'ゴム弾き陣取りバトル勝ち負けひわ123！…'), document.fonts.load('20px "Yusei Magic"', 'あなたCPU123')]).then(() => { paintArts(); if (document.body.dataset.screen === 'game') paintBase(); }).catch(() => {}); } catch (e) {}

// ---- 2026-12-24: 試合中の ≡（全部のゲームで同じ並び）と、あそびかた ----------------------
function openMenu() {
  if (window.YkgUI && YkgUI.active) return;
  drags.clear();
  if (network.local) game.setPaused(true);   // CPU と対戦のときだけ止める
  YkgUI.open({ host: screens.game, skin: 'gm', exitNote: PARTY ? 'ゲーム一覧へ' : 'さいしょの画面へ',
    items: { sound: true, help: () => openHelp(true), restart: network.local ? () => startCpuGame() : undefined, exit: leave },
    onClose: (how) => { if (how !== 'move') game.setPaused(false); } });
}
if (window.YkgUI) screens.game.appendChild(YkgUI.menuButton({ skin: 'gm', onTap: openMenu }));
// CPU と対戦: ほかのアプリへ行ったら、≡ を開いて止める（2026-12-27）
document.addEventListener('visibilitychange', () => { if (document.hidden && network.local && !game.paused && (game.phase === 'playing' || game.phase === 'countdown')) openMenu(); });
function openHelp(inGame) {
  const el = $('help'), P = (d, o = '') => `<svg viewBox="0 0 112 80" aria-hidden="true"${o}>${d}</svg>`;
  const puck = (x, y, c, r = 9) => `<circle cx="${x + 1.5}" cy="${y + 2.500}" r="${r}" fill="#0003"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="#4a2c10" stroke-width="1.500"/><circle cx="${x}" cy="${y}" r="${r - 3}" fill="none" stroke="#fff8" stroke-width="1.200"/>`;
  const box = '<rect x="6" y="5" width="100" height="70" fill="#f6c39a"/><rect x="6" y="5" width="50" height="70" fill="#a9c8ea"/><rect x="6" y="5" width="100" height="70" fill="none" stroke="#c98d4b" stroke-width="5"/><path d="M56 7v20M56 53v20" stroke="#c98d4b" stroke-width="5"/>';
  el.innerHTML = `<div class="sheet"><h2>あそびかた</h2><div class="bd">
    <div class="st">${P('<path d="M50 27l37 10M50 53l37-10" stroke="#8a5718" stroke-width="4.500" stroke-linecap="round"/><path d="M50 27l37 10M50 53l37-10" stroke="#e0a245" stroke-width="2.800" stroke-linecap="round"/><circle cx="50" cy="27" r="4" fill="#b58a35"/><circle cx="50" cy="53" r="4" fill="#b58a35"/>' + puck(46, 40, '#e2703a', 12) + '<g fill="#b5381f"><circle cx="28" cy="40" r="2"/><circle cx="20" cy="40" r="2"/><path d="M5 40l9-5.500v11z"/></g><circle cx="90" cy="40" r="7" fill="#fff6e4" stroke="#33302c" stroke-width="1.800"/><path d="M96 45q8 5 12 16" stroke="#33302c" stroke-width="1.800" fill="none"/>')}<div>自分の陣地の玉（<em>白いふち</em>）を引っぱって、はなす。指2本で2つ同時もできる</div></div>
    <div class="st">${P(box + puck(82, 57, '#e2703a') + puck(33, 27, '#e2703a') + '<path d="M75 52L43 32" stroke="#b5381f" stroke-width="2.200" stroke-dasharray="4 4"/>')}<div>すきまを通して、相手の陣地へ送る</div></div>
    <div class="st">${P(box + puck(20, 20, '#3f7fc4', 7) + puck(38, 26, '#e2703a', 7) + puck(22, 42, '#3f7fc4', 7) + puck(40, 54, '#e2703a', 7) + puck(22, 62, '#3f7fc4', 7) + '<path d="M70 50L67 31l8 6 7-11 7 11 8-6-3 19z" fill="#f4c33a" stroke="#6b3d08" stroke-width="1.800" stroke-linejoin="round"/>')}<div>先に自分の陣地を<em>0こ</em>にした人の勝ち。時間切れなら、いちばん少ない人の勝ち（同じ数ならサドンデス）</div></div>
    <div class="st">${P('<path d="M56 4L88 17 101 40 88 63 56 76 24 63 11 40 24 17z" fill="#e9d2a4" stroke="#c98d4b" stroke-width="5" stroke-linejoin="round"/><path d="M24 17l11 8M88 17l-11 8M24 63l11-8M88 63l-11-8" stroke="#c98d4b" stroke-width="5"/><path d="M47 34l18 12M65 34L47 46" stroke="#7a4d2c" stroke-width="5" opacity=".35"/><path d="M56 40m-15 0a15 11 0 1 0 30 0a15 11 0 1 0-30 0" fill="none" stroke="#b5381f" stroke-width="2.200" stroke-dasharray="4 4"/>')}<div>時間は2人90秒、3〜4人120秒。3〜4人は、<em>半分をすぎると真ん中が開く</em>。チーム戦は、向かいの人が味方</div></div>
    </div><button class="btn big cl"><span>とじる</span></button></div>`;
  el.classList.remove('hidden');
  const close = () => { el.classList.add('hidden'); if (inGame) game.setPaused(false); };
  el.querySelector('.cl').addEventListener('click', close);
  el.onclick = (e) => { if (e.target === el) close(); };
}

function applyOffline() {
  const off = isOffline();
  document.querySelectorAll('.online-only').forEach((el) => el.classList.toggle('hidden', off));
  document.getElementById('offline-note').classList.toggle('hidden', !off);
}
window.addEventListener('online', applyOffline);
window.addEventListener('offline', applyOffline);
applyOffline();

// ---- パーティ: 自動で部屋を作る・入る -----------------------------------
if (PARTY) {
  playerName = String(PARTY.name || 'ゲスト').slice(0, 12);
  document.body.classList.add('party');
  const back = document.createElement('button');
  back.id = 'ykgBack'; back.textContent = 'ゲーム一覧';
  back.addEventListener('click', () => { if (confirm('ゲーム一覧へ戻りますか？' + (PARTY.role === 'host' ? '（みんなも一覧へ戻ります）' : ''))) toGames(); });
  document.body.appendChild(back);
  showScreen('waiting');
  setupWaitingScreen(PARTY.role === 'host');
  const go = PARTY.role === 'host' ? hostRoom(playerName, PARTY.code) : joinRoom(playerName, PARTY.code);
  go.catch((e) => { console.error(e); alert('部屋につながりませんでした（ゲーム一覧へ戻ります）'); toGames(); });
} else showScreen('lobby');

// アプリとして入れたときに使うサービスワーカー（ミニゲーム集で 1 つ。1 つ上のフォルダにある）
try { if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) navigator.serviceWorker.register('../sw.js').catch(() => {}); } catch (e) {}

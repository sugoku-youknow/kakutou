// ykg-ui.js（2026-12-23 作成）: ミニゲーム集で共通の「ボタンの置き場所」と「試合中のメニュー」。
// 決まり（どのゲームでも同じ。変えるときは全部のゲームで変える）:
//   左上 … 出る・もどる。ホーム=ゲーム一覧 / 途中の画面=← / 試合中=≡（メニュー）
//   右上 … 角から順に 音 → ボタン配置 → 上下反対（ないものは詰める）
//   ≡ の中 … つづける → （そのゲームだけの設定） → 音・ボタン配置・上下反対・あそびかた → 退出（いちばん下）
// 場所・順番・絵はここで決め、見た目（素材と色）だけを skin でゲームごとに変える。
//   skin: sf=漫画の紙 / tk=鉄板 / kt=木と金 / jg=積み木 / pp=競技場の表示板 / bk=おもちゃ
// 使い方: <script src="../ykg-ui.js?v=1"></script>
//   YkgUI.menuButton({ skin, onTap })                       … 試合中の左上の ≡ ボタン（要素を返す）
//   YkgUI.corner({ skin, items:{ sound, layout, flip } })    … ホームなどの右上のボタンの列（要素を返す。refresh() で書き直す）
//   YkgUI.open({ host, skin, items:{...}, extra, onClose })  … メニューを開く。YkgUI.close() / YkgUI.active
//     items: sound（true = YkgSfx、または { get muted(), toggle() }）, layout, flip, help, full, restart（関数 か { label, fn }）, exit（関数）, labels（文字の差しかえ）
//     exitNote: 退出の行き先（小さい文字） / onClose(how): how = "resume"（つづける）/ "move"（別の画面へ）
//   読めなかったとき（電波が悪いなど）は、各ゲームの <script> のすぐ後ろにある小さい代わり（確認だけ出して退出できる）が使われる
(function () {
  if (window.YkgUI) return;
  const S = (d, o) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${(o && o.w) || 2.4}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICON = {
    menu: S('<path d="M4 6.5h16M4 12h16M4 17.5h16"/>', { w: 3 }),
    back: S('<path d="M21 12H4M10.5 5.5L4 12l6.5 6.5"/>', { w: 3 }),
    snd: S('<path d="M3 9.2h4l5.2-4.4v14.4L7 14.8H3z" fill="currentColor"/><path d="M15.8 9q2.4 3 0 6M18.6 6.4q4.6 5.6 0 11.2"/>'),
    mute: S('<path d="M3 9.2h4l5.2-4.4v14.4L7 14.8H3z" fill="currentColor"/><path d="M16 9l5.4 6M21.4 9L16 15"/>'),
    layout: S('<path d="M7 6.5h10a5 5 0 0 1 4.8 4l.9 4.7a2.7 2.7 0 0 1-4.8 2L16.5 15h-9l-1.4 2.2a2.7 2.7 0 0 1-4.8-2l.9-4.7a5 5 0 0 1 4.8-4z" fill="currentColor" stroke="none"/><path d="M8.2 8.7v4M6.2 10.7h4" stroke="var(--yu-hole,#222)" stroke-width="1.7"/><circle cx="15" cy="12" r="1.25" fill="var(--yu-hole,#222)" stroke="none"/><circle cx="17.7" cy="9.5" r="1.25" fill="var(--yu-hole,#222)" stroke="none"/>'),
    flip: S('<rect x="8" y="4.5" width="8" height="15" rx="1.8"/><path d="M4.6 13.5V6.4M2.4 8.8l2.2-2.6 2.2 2.6M19.4 10.5v7.1M17.2 15.2l2.2 2.6 2.2-2.6"/>', { w: 2.1 }),
    help: S('<path d="M12 6.2C9.8 4.7 6.4 4.5 3 5.2v13.2c3.4-.7 6.8-.5 9 1 2.2-1.5 5.6-1.7 9-1V5.2c-3.4-.7-6.8-.5-9 1z" fill="currentColor" stroke="none"/><path d="M12 6.5v12.6" stroke="var(--yu-hole,#222)" stroke-width="1.5"/>'),
    exit: S('<path d="M13 3.5h6.5v17H13"/><path d="M14 12H3.5M8 7.5L3.5 12 8 16.5"/>'),
    again: S('<path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4"/><path d="M18.6 2.8v4.6H14"/>'),
  };
  ICON.full = S('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', { w: 2.8 });
  const LABEL = { layout: "ボタン配置", flip: "上下反対", help: "あそびかた", full: "全画面" };
  const sat = "var(--sat,env(safe-area-inset-top))", sal = "var(--sal,env(safe-area-inset-left))", sar = "var(--sar,env(safe-area-inset-right))";

  const CSS = `
.yu,.yu *,.yu-mb,.yu-c,.yu-c *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
.yu button,.yu-mb,.yu-c button{-webkit-appearance:none;appearance:none;margin:0;font-family:inherit;letter-spacing:normal;text-transform:none;text-shadow:none;cursor:pointer;touch-action:manipulation;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;min-width:0;min-height:0;max-width:none}
/* 左上の ≡ */
.yu-mb{position:absolute;left:calc(${sal} + 8px);top:calc(${sat} + 8px);width:46px;height:44px;padding:0;display:grid;place-items:center;line-height:0;z-index:5;pointer-events:auto}
.yu-mb[hidden],.yu-c[hidden]{display:none!important}
.yu-mb svg{width:24px;height:24px;display:block}
/* 右上の列（角が 音） */
.yu-c{position:absolute;right:calc(${sar} + 10px);top:calc(${sat} + 8px);display:flex;flex-direction:row-reverse;gap:7px;z-index:5;pointer-events:auto}
.yu-c button{width:58px;height:50px;padding:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;font-size:10px;font-weight:900;line-height:1.2;white-space:nowrap}
.yu-c svg{width:24px;height:22px;display:block}
.yu-c.bar{gap:5px;top:calc(${sat} + 3px)}.yu-c.bar button{width:52px;height:37px;font-size:8.5px;gap:0}.yu-c.bar svg{width:19px;height:18px}
/* メニュー */
.yu{position:absolute;inset:0;z-index:2147483250;display:flex;align-items:center;justify-content:center;padding:calc(${sat} + 26px) 14px calc(var(--sab,env(safe-area-inset-bottom)) + 12px);pointer-events:auto;overflow:hidden;animation:yuBg .16s ease-out}
@keyframes yuBg{from{opacity:0}}
.yu-p{position:relative;width:min(400px,100%);max-height:100%;display:flex;flex-direction:column;gap:11px;padding:30px 18px 16px;animation:yuIn .24s cubic-bezier(.2,1.3,.4,1)}
@keyframes yuIn{from{transform:translateY(26px) scale(.96)}}
.yu-s{display:flex;flex-direction:column;gap:11px;min-height:0;overflow-y:auto;overscroll-behavior:contain;margin:0 -6px -6px;padding:2px 6px 8px}
.yu-t{position:absolute;left:50%;top:0;transform:translate(-50%,-50%);white-space:nowrap;font-weight:900;font-size:19px;line-height:1;display:flex;gap:3px;z-index:1}
.yu-go,.yu-ex,.yu-ag{display:flex;align-items:center;justify-content:center;gap:9px;width:100%;flex:none;font-weight:900;line-height:1.1}
.yu .yu-go{height:52px;padding:0 12px;font-size:21px}
.yu .yu-ag,.yu .yu-ex{height:44px;padding:0 12px;font-size:16px}
.yu-ex svg,.yu-ag svg{width:21px;height:21px;flex:none}
.yu-ex small{font-size:11px;font-weight:700;opacity:.78}
.yu-r{display:flex;gap:8px;flex:none}
.yu .yu-r button{flex:1 1 0;height:62px;padding:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:11.5px;font-weight:900;line-height:1.1;white-space:nowrap}
.yu-r svg{width:27px;height:25px;display:block}
.yu-x{display:flex;flex-direction:column;gap:7px;flex:none;text-align:left}
.yu-x:empty{display:none}
.yu button:active,.yu-mb:active,.yu-c button:active{transform:translateY(2px)}

/* ---- 鉄板（タンクファイト）: 四すみのネジ・橙の印字 ---- */
.yu-tk{--yu-hole:#2c3028}
.yu.yu-tk{background:#0c0e09b8;color:#eef0e6}
.yu-tk .yu-p{background:radial-gradient(circle at 12px 12px,#a9ad9f 0 2px,#23261f 2.5px 4.5px,#0000 5px),radial-gradient(circle at calc(100% - 12px) 12px,#a9ad9f 0 2px,#23261f 2.5px 4.5px,#0000 5px),radial-gradient(circle at 12px calc(100% - 12px),#a9ad9f 0 2px,#23261f 2.5px 4.5px,#0000 5px),radial-gradient(circle at calc(100% - 12px) calc(100% - 12px),#a9ad9f 0 2px,#23261f 2.5px 4.5px,#0000 5px),linear-gradient(#ffffff12,#0003),var(--mt,none) 0 0/260px auto,#474d43;border-radius:5px;box-shadow:inset 0 1px 0 #ffffff55,inset 0 0 0 1px #0008,0 5px 0 #11140e,0 18px 34px #000c}
.yu-tk .yu-t{padding:9px 20px;color:#ffb52e;letter-spacing:.14em;background:repeating-linear-gradient(-45deg,#ffb52e 0 7px,#1b1e16 7px 14px) 0 100%/100% 4px no-repeat,#1b1e16;border-radius:3px;box-shadow:0 0 0 1px #000,0 4px 8px #0009}
.yu-tk .yu-go{border:0;border-radius:4px;color:#fff;text-shadow:0 1px 2px #0008;background:linear-gradient(#d44a37,#99261a);box-shadow:inset 0 1px 0 #ffffff66,0 4px 0 #4d120c,0 8px 12px #0008}
.yu-tk .yu-r button,.yu-tk .yu-ag,.yu-tk .yu-ex,.yu-mb.yu-tk,.yu-c.yu-tk button{border:0;border-radius:5px;color:#eef0e6;background:linear-gradient(#ffffff14,#0002),var(--mt,none) 0 0/260px auto,#4d5349;box-shadow:inset 0 1px 0 #ffffff45,inset 0 0 0 1px #0006,0 3px 0 #11140e,0 7px 12px #0009}
.yu-tk .yu-r svg,.yu-mb.yu-tk svg,.yu-tk .yu-ex svg,.yu-c.yu-tk svg{color:#ffb52e}

/* ---- 木と金（カイタク島）: 赤いリボンの題字・金の二重のふち ---- */
.yu-kt{--yu-hole:#2a1c12}
.yu.yu-kt{background:#1a0c06a8;color:#f6e7c4}
.yu-kt .yu-p{background:radial-gradient(ellipse at 50% 0,#ffffff14,#0000 60%),linear-gradient(#43301f,#24180f);border:3px solid #d9b25a;border-radius:10px;outline:1px solid #8a6526;outline-offset:-9px;box-shadow:0 0 0 2px #1d140c,0 16px 34px #000c;padding:32px 20px 18px}
.yu-kt .yu-t{padding:9px 30px;color:#ffe9b0;letter-spacing:.16em;background:linear-gradient(#b3402f,#7a2418);clip-path:polygon(0 0,100% 0,calc(100% - 11px) 50%,100% 100%,0 100%,11px 50%)}
.yu-kt .yu-go{border:2px solid #fff0b8;border-radius:8px;color:#3a1e08;background:linear-gradient(#ffe08a,#e0a02c);box-shadow:0 0 0 1px #6a4410,0 4px 8px #0009}
.yu-kt .yu-r button,.yu-kt .yu-ag,.yu-kt .yu-ex,.yu-mb.yu-kt,.yu-c.yu-kt button{border:2px solid #d9b25a;border-bottom-color:#8a6526;border-radius:8px;color:#f6e7c4;background:linear-gradient(#3b2b1f,#1e150e);box-shadow:inset 0 1px 0 #ffffff26,0 3px 6px #000a}
.yu-kt .yu-r svg,.yu-mb.yu-kt svg,.yu-c.yu-kt svg{color:#e8b84a}
.yu-kt .yu-ex{background:linear-gradient(#6e2a1c,#431208)}

/* ---- 積み木（ジェンガ）: 木の板と釘・色つきの積み木の題字 ---- */
.yu-jg{--yu-hole:#fff;font-family:"M PLUS Rounded 1c",system-ui,-apple-system,"Hiragino Sans",sans-serif}
.yu.yu-jg{background:rgba(60,34,12,.5);color:#4a2e14}
.yu-jg .yu-p{background:radial-gradient(circle at 14px 14px,#b98a52 0 3px,#4a2e14 3.5px 5px,#0000 5.5px),radial-gradient(circle at calc(100% - 14px) 14px,#b98a52 0 3px,#4a2e14 3.5px 5px,#0000 5.5px),repeating-linear-gradient(0deg,transparent 0 26px,rgba(140,90,40,.12) 26px 28px),#e8c48c;border:4px solid #4a2e14;border-radius:20px;box-shadow:0 6px 0 #4a2e14,inset 0 0 0 5px #f0d4a4,0 18px 30px rgba(0,0,0,.35);padding:36px 18px 18px}
.yu-jg .yu-t i{font-style:normal;width:40px;height:42px;display:grid;place-items:center;border-radius:8px;border:3px solid #4a2e14;box-shadow:0 4px 0 #4a2e14;color:#fff;font-size:23px;text-shadow:0 1px 0 rgba(0,0,0,.25);background:#e4503a}
.yu-jg .yu-t i:nth-child(1){transform:rotate(-5deg)}.yu-jg .yu-t i:nth-child(2){background:#3d9be0;transform:translateY(-3px)}.yu-jg .yu-t i:nth-child(3){background:#f2b01e;transform:rotate(3deg)}.yu-jg .yu-t i:nth-child(4){background:#6db85c;transform:translateY(-2px) rotate(-2deg)}
.yu-jg button,.yu-mb.yu-jg,.yu-c.yu-jg button{color:#4a2e14;background:#fff;border:3px solid #4a2e14;border-radius:12px;box-shadow:0 4px 0 #4a2e14}
.yu-jg .yu-go{background:#f2c33a;border-radius:16px}
.yu-jg .yu-ex svg{color:#e4503a}
.yu-jg button:active,.yu-mb.yu-jg:active,.yu-c.yu-jg button:active{transform:translateY(3px);box-shadow:0 1px 0 #4a2e14}

/* ---- 競技場の表示板（ゆび卓球）: 電光の題字・黄色の細いふち・ななめの板 ---- */
.yu-pp{--yu-hole:#0b0f1c}
.yu.yu-pp{background:#04060cb0;color:#fff}
.yu-pp .yu-p{background:radial-gradient(#ffffff0a 1px,#0000 1.3px) 0 0/5px 5px,linear-gradient(#0e1428,#080b15);border:1.5px solid #ffd23f;border-radius:4px;box-shadow:0 0 0 4px #05070d,0 0 0 5px #2a3350,0 18px 36px #000c}
.yu-pp .yu-t{padding:8px 22px;font-size:18px;color:#ff9a2a;letter-spacing:.2em;text-shadow:0 0 10px #ff7a00;background:radial-gradient(#ffffff0d 1px,#0000 1.3px) 0 0/4px 4px,#05070c;border:2px solid #333a4a;border-radius:3px}
.yu-pp .yu-go{border:0;color:#141006;background:linear-gradient(#ffe36a,#ffc21a);clip-path:polygon(5% 0,100% 0,95% 100%,0 100%);letter-spacing:.08em}
.yu-pp .yu-r button,.yu-pp .yu-ag,.yu-mb.yu-pp,.yu-c.yu-pp button{border:1.5px solid #ffd23f;border-radius:7px;color:#fff;background:rgba(11,15,28,.86);box-shadow:0 0 0 1px #0008,0 5px 12px #0009}
.yu-pp .yu-r svg,.yu-mb.yu-pp svg,.yu-c.yu-pp svg{color:#ffd23f}
.yu-pp .yu-ex{border:0;color:#fff;background:linear-gradient(#a02532,#6f1621);clip-path:polygon(5% 0,100% 0,95% 100%,0 100%)}

/* ---- おもちゃ（バイクバトル）: 白い板と太いふち ---- */
.yu-bk{--yu-hole:#2a2140}
.yu.yu-bk{background:#2a214070;color:#2a2140}
.yu-bk .yu-p{background:linear-gradient(#fff,#eef1f8);border:4px solid #2a2140;border-radius:22px;box-shadow:0 7px 0 #2a2140,0 20px 34px #0006;padding-top:34px}
.yu-bk .yu-t{padding:10px 24px;color:#fff;background:#ff5fa2;border:4px solid #2a2140;border-radius:14px;box-shadow:0 4px 0 #2a2140;transform:translate(-50%,-50%) rotate(-2.5deg)}
.yu-bk button,.yu-mb.yu-bk,.yu-c.yu-bk button{border:3px solid #2a2140;border-radius:13px;box-shadow:0 4px 0 #2a2140;color:#2a2140;background:linear-gradient(#fff,#e4e8f0)}
.yu-bk .yu-go{color:#fff;background:linear-gradient(#ff9a3d,#ff6a1f)}
.yu-bk .yu-r [data-k=sound],.yu-c.yu-bk [data-k=sound]{--yu-hole:#2f8fd6;color:#fff;background:linear-gradient(#5ec0f5,#2f8fd6)}
.yu-bk .yu-r [data-k=layout],.yu-c.yu-bk [data-k=layout]{--yu-hole:#8a4fd8;color:#fff;background:linear-gradient(#b98af0,#8a4fd8)}
.yu-bk .yu-r [data-k=flip],.yu-c.yu-bk [data-k=flip]{color:#fff;background:linear-gradient(#ffc14d,#f0962a)}
.yu-bk .yu-r [data-k=help],.yu-c.yu-bk [data-k=help]{--yu-hole:#36a35a;color:#fff;background:linear-gradient(#6fd58a,#36a35a)}
.yu-bk .yu-ex svg{color:#e8437f}
.yu-bk button:active,.yu-mb.yu-bk:active,.yu-c.yu-bk button:active{transform:translateY(3px);box-shadow:0 1px 0 #2a2140}

/* ---- 漫画の紙（シールドファイト）: 太い黒線・ななめの板 ---- */
.yu-sf{--yu-hole:#15171c;font-family:"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic UI","Meiryo",sans-serif}
.yu.yu-sf{background:#15171c8c;color:#15171c}
.yu-sf .yu-p{background:repeating-linear-gradient(118deg,#eef1f6 0 46px,#e2e7ef 46px 66px);border:5px solid #15171c;border-radius:4px;box-shadow:9px 9px 0 #15171c66;padding:32px 24px 18px;clip-path:none}
.yu-sf .yu-t{padding:9px 28px 10px;color:#ffcc2e;font-size:21px;font-style:italic;letter-spacing:.1em;background:#15171c;clip-path:polygon(14px 0,100% 0,calc(100% - 14px) 100%,0 100%)}
.yu-sf button{border:4px solid #15171c;border-radius:6px;color:#fff;transform:skewX(-9deg)}
.yu-sf button>*{transform:skewX(9deg)}
.yu-sf .yu-go{background:linear-gradient(172deg,#f0574c 55%,#c9372e 56%);font-style:italic;font-size:23px}
.yu-sf .yu-r [data-k=sound]{--yu-hole:#2fa6f5;background:#2fa6f5}
.yu-sf .yu-r [data-k=layout]{--yu-hole:#a548e6;background:#a548e6}
.yu-sf .yu-r [data-k=flip]{background:#f58312}
.yu-sf .yu-r [data-k=help],.yu-sf .yu-r [data-k=full]{--yu-hole:#17ab9d;background:#17ab9d}
.yu-c.yu-sf{gap:6px}.yu-c.yu-sf button{border-width:3px}
.yu-c.yu-sf [data-k=sound]{--yu-hole:#2fa6f5;background:#2fa6f5}.yu-c.yu-sf [data-k=layout]{--yu-hole:#a548e6;background:#a548e6}.yu-c.yu-sf [data-k=flip]{background:#f58312}.yu-c.yu-sf [data-k=full]{background:#17ab9d}
.yu-sf .yu-ag{background:#fff;color:#15171c}
.yu-sf .yu-ex{background:#ffcc2e;color:#15171c}
.yu-sf button:active{transform:skewX(-9deg) translateY(2px)}
.yu-mb.yu-sf{color:#fff;background:#15171cd9;border:2px solid #ffffffd9;border-radius:6px;transform:skewX(-9deg)}
.yu-mb.yu-sf svg{transform:skewX(9deg)}
.yu-mb.yu-sf:active{transform:skewX(-9deg) translateY(2px)}
`;
  function css() {
    if (document.getElementById("ykgUiCss")) return;
    const st = document.createElement("style"); st.id = "ykgUiCss"; st.textContent = CSS;
    (document.head || document.documentElement).insertBefore(st, document.head ? document.head.firstChild : null);   // いちばん前に入れて、ゲームの側で上書きできるように
  }
  const sndOf = s => (s && typeof s === "object") ? s : { get muted() { return !!(window.YkgSfx && YkgSfx.muted); }, toggle() { if (window.YkgSfx) YkgSfx.toggle(); } };
  const paintSnd = (b, s) => { b.innerHTML = (s.muted ? ICON.mute : ICON.snd) + `<span>${s.muted ? "音：オフ" : "音：オン"}</span>`; b.setAttribute("aria-pressed", s.muted ? "false" : "true"); };
  function toolBtn(k, items, after) {
    const b = document.createElement("button"); b.type = "button"; b.dataset.k = k;
    if (k === "sound") {
      const s = sndOf(items.sound); b.setAttribute("data-nosfx", ""); paintSnd(b, s);
      b.addEventListener("click", e => { e.stopPropagation(); s.toggle(); paintSnd(b, s); });
      b.refresh = () => paintSnd(b, s);
    } else {
      b.innerHTML = (ICON[k] || "") + `<span>${(items.labels && items.labels[k]) || LABEL[k] || ""}</span>`;
      b.addEventListener("click", e => { e.stopPropagation(); if (after) after(k); items[k](); });
    }
    return b;
  }
  const ORDER = ["sound", "layout", "flip", "help", "full"];
  let cur = null;
  const U = window.YkgUI = {
    icon: k => ICON[k] || "",
    get active() { return !!cur; },
    menuButton(o) {
      css();
      const b = document.createElement("button");
      b.type = "button"; b.className = "yu-mb yu-" + o.skin; b.innerHTML = ICON.menu; b.setAttribute("aria-label", "メニュー");
      b.addEventListener("click", e => { e.stopPropagation(); b.blur(); if (o.onTap) o.onTap(); });
      return b;
    },
    corner(o) {
      css();
      const el = document.createElement("div"); el.className = "yu-c yu-" + o.skin;
      el.refresh = () => { el.innerHTML = ""; for (const k of ORDER) if (o.items[k]) el.appendChild(toolBtn(k, o.items)); };
      el.refresh();
      return el;
    },
    open(o) {
      css(); U.close(true);
      const it = o.items || {}, el = document.createElement("div");
      el.className = "yu yu-" + o.skin; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "メニュー");
      const p = document.createElement("div"); p.className = "yu-p";
      p.innerHTML = `<div class="yu-t">${o.skin === "jg" ? [..."メニュー"].map(c => `<i>${c}</i>`).join("") : "<span>メニュー</span>"}</div>`;
      const s = document.createElement("div"); s.className = "yu-s"; p.appendChild(s);
      const big = (cls, html, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.innerHTML = html; b.addEventListener("click", e => { e.stopPropagation(); fn(); }); s.appendChild(b); return b; };
      big("yu-go", "<span>つづける</span>", () => U.close());
      if (o.extra) { const x = document.createElement("div"); x.className = "yu-x"; x.appendChild(o.extra); s.appendChild(x); }
      const r = document.createElement("div"); r.className = "yu-r";
      // 音は開いたまま切りかえる。ほかは、メニューを閉じてから開く（上下反対は開いたまま = 向きをすぐ確かめられる）
      for (const k of ORDER) if (it[k]) r.appendChild(toolBtn(k, it, kk => { if (kk !== "flip" && kk !== "full") U.close(kk === "layout" || kk === "help" ? "move" : undefined); }));
      if (r.children.length) s.appendChild(r);
      if (it.restart) { const g = it.restart; big("yu-ag", (g.icon === "" ? "" : ICON.again) + `<span>${g.label || "さいしょから"}</span>`, () => { U.close("move"); (g.fn || g)(); }); }
      if (it.exit) big("yu-ex", ICON.exit + `<span>退出</span>${o.exitNote ? `<small>${o.exitNote}</small>` : ""}`, () => { U.close("move"); it.exit(); });
      el.appendChild(p);
      el.addEventListener("click", e => { if (e.target === el) U.close(); });
      for (const ev of ["pointerdown", "touchstart", "mousedown"]) el.addEventListener(ev, e => e.stopPropagation(), { passive: true });   // 下のゲームに指が届かないように
      (o.host || document.body).appendChild(el);
      cur = { el, onClose: o.onClose };
      return el;
    },
    // how: なし = つづける（試合にもどる）/ "move" = 別の画面へ進む / true = 開き直し
    close(how) {
      if (!cur) return;
      const c = cur; cur = null; c.el.remove();
      if (how !== true && c.onClose) c.onClose(how || "resume");
    },
  };
  css();
  addEventListener("keydown", e => { if (cur && e.key === "Escape") { e.stopPropagation(); e.preventDefault(); U.close(); } }, true);
})();

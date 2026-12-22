// 将棋バトルの保存場所（Firebase）の設定。ゲーム本体と、ゲーム一覧の「あなたの番」の印の両方で使う。
// null にすると、ゲームは「準備中」と出て、ゲーム一覧の印は何もしない。
// （ここの apiKey は公開してよいもの。書きこみの制限は database.rules.json の決まりで行う）
window.SGB_CONFIG = {
  apiKey: "AIzaSyDn4MYa_llNcC2mRtBgJETMqaSqPMHaREs",
  authDomain: "shogi-bb4ce.firebaseapp.com",
  databaseURL: "https://shogi-bb4ce-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "shogi-bb4ce",
  appId: "1:560280163489:web:70a7230e5cae965f4ecce0",
};

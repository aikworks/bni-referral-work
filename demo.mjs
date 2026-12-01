export const demoAnswers = [
  "町の花屋の店主です。配達から戻ってから注文メールを見落としていたことに気づき、相談に来ました。",
  "母の日の前は注文メールが増え、配達のあとにまとめて確認しています。",
  "花材の卸の担当者です。朝の仕入れのときに店主とよく話します。",
];

const speech = {
  opening: "町の花屋さんに、配達中でも注文メールを見逃しにくい通知の設定をお手伝いしています。",
  introduction: "今週ご紹介いただきたいのは、配達先から戻るまで注文メールを確認できずに困っている花屋の店主です。",
  closing: "お心当たりがあれば、ぜひ私におつなぎください。よろしくお願いします。",
};

const patterns = [
  { title: "母の日の注文が重なる", person: "町の花屋の店主", cue: "母の日の前は注文メールが多くて、見落としが心配" },
  { title: "ネット注文を始める", person: "ネット注文を始めた花屋の店主", cue: "注文メールが届いても、配達中だと気づけない" },
  { title: "店番をスタッフに任せる", person: "スタッフに店番を任せる花屋の店主", cue: "私の休みの日も、注文メールを店で確認したい" },
  { title: "端末を買い替える", person: "仕事用のスマホを買い替えた花屋の店主", cue: "新しいスマホにしたら、注文メールの通知が来ない" },
];

const turns = [
  { message: "その店主が注文メールを見落としやすいのは、どんな時期や場面ですか？" },
  { message: "その困りごとを、店主から日頃聞けそうなのはどんな立場の人でしょうか？" },
  {
    message: "花屋の店主と、その方の話を普段から聞ける人が見えてきました。",
    result: {
      egg: "配達で店を空ける間に、注文メールを見落として困っている町の花屋の店主。",
      goose: "朝の仕入れで店主と顔を合わせる花材の卸の担当者。",
      gooseStatus: "grounded",
    },
  },
];

export function demoReply(path, body) {
  if (path === "health") return { ready: true };
  if (body.feature === "baseSpeech") return { speech };
  if (body.feature === "referralPatterns") return { patterns };
  return turns[body.messages.length / 2 - 1];
}

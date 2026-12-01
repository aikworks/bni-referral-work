export const stages = ["お客様を思い出す", "金の卵を深める", "金のガチョウを考える", "結果を確認"];
export const firstQuestion = "あなたの仕事で「助かった」と言ってくれたのは、どんなお客様ですか？";

export const hints = [
  "例：予約の電話に手が回らなくなっていた、小さな美容室の店長。まだお客様がいなければ、今後助けたい人でも大丈夫です。",
  "その人が相談してきた時の様子を、覚えている範囲で。",
  "職種や立場だけで大丈夫です。思い当たらなければ「まだ分からない」と書けます。",
];

export function formatResult({ egg, goose, gooseStatus }) {
  const gooseLabel = gooseStatus === "hypothesis" ? "金のガチョウ（仮説）" : "金のガチョウ";
  return `金の卵\n${egg}\n\n${gooseLabel}\n${goose}`;
}

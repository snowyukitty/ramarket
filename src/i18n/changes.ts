// Copy for "what changed since the previous observation" (src/lib/movement.ts).
import type { Locale } from './index.ts';

export interface ChangesPack {
  title: string;
  lede: string;
  none: string;
  firstLook: string;
  summary: string;
  homeLine: string;
  homeLink: string;
  restocked: string;
  soldOut: string;
  cheaper: string;
  dearer: string;
  stock: Record<'in_stock' | 'out_of_stock' | 'ended' | 'unknown', string>;
  subtotalNote: string;
  notComparable: string;
  previous: string;
  latest: string;
}

const zh: ChangesPack = {
  title: '與上次觀測相比',
  lede: '同一商品頁兩次觀測之間的變化：庫存狀態與到手價。只比較同一個商品，不跨商品、不跨通路。',
  none: '這一期重新觀測的商品，價格與庫存都和上次相同。',
  firstLook: '目前每個商品只觀測過一次；下一期資料發布後，這裡會列出變化。',
  summary: '重新觀測 {reobserved} 個商品，其中 {changed} 個有變化。',
  homeLine: '與上次觀測相比：{restocked} 個補貨、{soldOut} 個售完、{cheaper} 個降價、{dearer} 個漲價。',
  homeLink: '看變化',
  restocked: '補貨',
  soldOut: '售完',
  cheaper: '降價',
  dearer: '漲價',
  stock: { in_stock: '有貨', out_of_stock: '缺貨', ended: '已結束', unknown: '庫存不明' },
  subtotalNote: '兩次的運費都未知，比較的是已知小計',
  notComparable: '兩次的費用條件不同，不比較價格',
  previous: '上次',
  latest: '這次',
};

const ja: ChangesPack = {
  title: '前回の観測との比較',
  lede: '同じ商品ページを 2 回観測したときの変化（在庫状況と支払総額）。同じ商品どうしだけを比べ、商品や販売先をまたいだ比較はしません。',
  none: '今回再観測した商品は、価格・在庫とも前回と同じでした。',
  firstLook: 'どの商品もまだ 1 回しか観測していません。次回のデータ公開後に、ここへ変化を表示します。',
  summary: '{reobserved} 商品を再観測し、うち {changed} 商品に変化がありました。',
  homeLine: '前回の観測と比べて：再入荷 {restocked}、売り切れ {soldOut}、値下がり {cheaper}、値上がり {dearer}。',
  homeLink: '変化を見る',
  restocked: '再入荷',
  soldOut: '売り切れ',
  cheaper: '値下がり',
  dearer: '値上がり',
  stock: { in_stock: '在庫あり', out_of_stock: '在庫なし', ended: '終了', unknown: '在庫不明' },
  subtotalNote: '2 回とも送料不明のため、判明分の小計で比較',
  notComparable: '費用の条件が異なるため価格は比較しません',
  previous: '前回',
  latest: '今回',
};

const en: ChangesPack = {
  title: 'Since the previous observation',
  lede: 'What changed between two observations of the same store page: stock and landed price. Only an offer is compared with itself, never across offers or stores.',
  none: 'Every offer observed again this time had the same price and stock as before.',
  firstLook: 'Each offer has been observed only once so far; changes will appear here after the next snapshot.',
  summary: '{reobserved} {reobserved:offer was|offers were} observed again; {changed} changed.',
  homeLine: 'Since the previous observation: {restocked} restocked, {soldOut} sold out, {cheaper} cheaper, {dearer} dearer.',
  homeLink: 'See changes',
  restocked: 'Restocked',
  soldOut: 'Sold out',
  cheaper: 'Cheaper',
  dearer: 'Dearer',
  stock: { in_stock: 'In stock', out_of_stock: 'Out of stock', ended: 'Ended', unknown: 'Stock unknown' },
  subtotalNote: 'Shipping unknown both times: known subtotals compared',
  notComparable: 'Cost terms differ between the two observations; price not compared',
  previous: 'Before',
  latest: 'Now',
};

export function changesLabels(locale: Locale): ChangesPack {
  return locale === 'ja' ? ja : locale === 'en' ? en : zh;
}

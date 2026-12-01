// Copy for "what changed since the previous observation" (src/lib/movement.ts).
import type { Locale } from './index.ts';

export interface ChangesPack {
  title: string;
  lede: string;
  none: string;
  firstLook: string;
  summary: string;
  homeLine: string;
  homeParts: Record<'restocked' | 'soldOut' | 'ended' | 'cheaper' | 'dearer', string>;
  sep: string;
  homeLink: string;
  restocked: string;
  soldOut: string;
  ended: string;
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
  homeLine: '與上次觀測相比：{parts}。',
  homeParts: { restocked: '{n} 個補貨', soldOut: '{n} 個售完', ended: '{n} 個刊登結束', cheaper: '{n} 個降價', dearer: '{n} 個漲價' },
  sep: '、',
  homeLink: '看變化',
  restocked: '補貨',
  soldOut: '售完',
  ended: '刊登結束',
  cheaper: '降價',
  dearer: '漲價',
  stock: { in_stock: '有貨', out_of_stock: '缺貨', ended: '已結束', unknown: '庫存不明' },
  subtotalNote: '兩次都有費用未知，比較的是已知金額',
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
  homeLine: '前回の観測と比べて：{parts}。',
  homeParts: { restocked: '再入荷 {n}', soldOut: '売り切れ {n}', ended: '出品終了 {n}', cheaper: '値下がり {n}', dearer: '値上がり {n}' },
  sep: '、',
  homeLink: '変化を見る',
  restocked: '再入荷',
  soldOut: '売り切れ',
  ended: '出品終了',
  cheaper: '値下がり',
  dearer: '値上がり',
  stock: { in_stock: '在庫あり', out_of_stock: '在庫なし', ended: '終了', unknown: '在庫不明' },
  subtotalNote: '2 回とも費用の一部が不明のため、判明分の金額で比較',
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
  homeLine: 'Since the previous observation: {parts}.',
  homeParts: { restocked: '{n} restocked', soldOut: '{n} sold out', ended: '{n} {n:listing|listings} ended', cheaper: '{n} cheaper', dearer: '{n} dearer' },
  sep: ', ',
  homeLink: 'See changes',
  restocked: 'Restocked',
  soldOut: 'Sold out',
  ended: 'Listing ended',
  cheaper: 'Cheaper',
  dearer: 'Dearer',
  stock: { in_stock: 'In stock', out_of_stock: 'Out of stock', ended: 'Ended', unknown: 'Stock unknown' },
  subtotalNote: 'Some costs unknown both times: known amounts compared',
  notComparable: 'Cost terms differ between the two observations; price not compared',
  previous: 'Before',
  latest: 'Now',
};

/** The home-page line, naming only the kinds of change that happened. */
export function changeLine(C: ChangesPack, sum: Record<keyof ChangesPack['homeParts'], number>, fill: (t: string, v: Record<string, number | string>) => string): string {
  const keys = ['restocked', 'soldOut', 'ended', 'cheaper', 'dearer'] as const;
  const parts = keys.filter((k) => sum[k] > 0).map((k) => fill(C.homeParts[k], { n: sum[k] }));
  return fill(C.homeLine, { parts: parts.join(C.sep) });
}

export function changesLabels(locale: Locale): ChangesPack {
  return locale === 'ja' ? ja : locale === 'en' ? en : zh;
}

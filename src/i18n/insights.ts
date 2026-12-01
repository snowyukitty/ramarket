import type { Locale } from './index.ts';
import type { InsightKind } from '../lib/insights.ts';

interface Pack {
  title: string;
  lede: string;
  disclaimer: string;
  evidence: string;
  tone: Record<'positive' | 'caution' | 'watch' | 'info', string>;
  head: Record<InsightKind, string>;
  body: Record<InsightKind, string>;
  basis: { sold_median: string; in_stock: string };
  bandTitle: string;
  bandDesc: string;
  bandSold: string;
  bandMedian: string;
  bandInStock: string;
  bandOos: string;
  bandC2c: string;
  watchTitle: string;
  watchLede: string;
  watchCoverage: string;
  watchCoverageDesc: string;
  watchRestock: string;
  watchRestockDesc: string;
  watchFeed: string;
  watchFeedDesc: string;
  watchCadence: string;
  watchCadenceBody: string;
  cell: Record<'in_stock' | 'out_of_stock' | 'unknown' | 'ended' | 'sold' | 'none', string>;
  openStore: string;
  noLink: string;
  nav: string;
  subtotal: string;
  pendingGroup: string;
  soldEvidence: string;
  bandExcluded: string;
  observedOn: string;
  soldCount: string;
  restockExactOnly: string;
  cheapestExcluded: string;
  medianShort: string;
  bestExcluded: string;
  restockPendingHead: string;
  restockPendingBody: string;
}

const zh: Pack = {
  title: '觀察與建議',
  lede: '以下每一條都由本期資料自動導出，附上依據與樣本數；資料更新時會一起更新。',
  disclaimer: '這些是對快照的觀察，不是個人購買建議；行動前請重開賣場確認。',
  evidence: '依據',
  tone: { positive: '划算', caution: '留意', watch: '追蹤', info: '須知' },
  head: {
    best_value_in_stock: '{gb} GB：觀測時有貨且到手價已知的最低零售價',
    cheapest_per_gb_overall: '觀測時有貨且到手價已知的零售中，每 GB 最低為 {gb} GB',
    retail_above_sold: '{gb} GB：觀測時有貨且到手價已知的最低零售價，高於本容量已知成交的最高價',
    restock_watch: '{gb} GB：{count} 個觀測時缺貨品的到手價低於{basis}',
    two_dimm_ceiling: '{cpu} 官方上限：2 條比 4 條快',
    unknown_costs: '{gb} GB：{count} 筆到手價未知',
  },
  body: {
    best_value_in_stock: '{sku} 在 {store} 觀測時有貨，到手 {price}（每 GB {perGb}）。本級距共 {n} 個零售商品觀測時有貨。',
    cheapest_per_gb_overall: '比較 {tiers} 個容量的 {n} 筆報價，{sku}（{gb} GB）每 GB {perGb} 最低。缺貨的報價不在比較範圍內。',
    retail_above_sold: '最低有貨價 {retail} 高於本容量收錄的 {n} 筆成交中的最高價 {soldMax}，比成交中位數 {soldMedian} 高 {premium}。成交與零售可能是不同型號，按容量彙整。',
    restock_watch: '觀測時缺貨、到手價已知且低於{basis} {reference} 的有 {count} 筆（最低 {lowest}）；另有 {pending} 筆已知小計較低，但總額待確認。',
    two_dimm_ceiling: 'AMD 公布的 {cpu} 規格：2 條 DDR5-{twoDimm}，4 條 DDR5-{fourDimm}。其他 CPU 請查各自的規格頁。',
    unknown_costs: '這些刊登的運費或稅費不明，未計入精確排名與中位數；實際成本可能更高。',
  },
  basis: { sold_median: '已知成交中位數', in_stock: '觀測時有貨且到手價已知的最低零售價' },
  bandTitle: '價格帶：成交區間與零售標價',
  bandDesc: '每列一個容量級距，橫軸為每 GB 日圓。淡藍色帶為成交價區間、直線為成交中位數；紅點為觀測時有貨的零售價，空心為觀測時缺貨，赭色為二手刊登。',
  bandSold: '成交區間',
  bandMedian: '成交中位數',
  bandInStock: '零售・有貨',
  bandOos: '零售・缺貨',
  bandC2c: '二手刊登',
  watchTitle: '監控看板',
  watchLede: '我們追蹤哪些型號、在哪些通路，以及最近一次觀測到的狀態與日期。歷史紀錄全部保留。',
  watchCoverage: '追蹤矩陣',
  watchCoverageDesc: '列為型號、欄為通路；格子顯示最近一次觀測的狀態與價格。',
  watchRestock: '補貨追蹤清單',
  watchRestockDesc: '觀測時缺貨的零售商品，依容量分組；組內到手價已知者依每 GB 價格排序，總額待確認者另列。可自行開啟賣場確認是否補貨。',
  watchFeed: '訂閱更新',
  watchFeedDesc: '每份新快照都會出現在 Atom feed，可用任何 RSS 閱讀器訂閱。',
  watchCadence: '更新方式',
  watchCadenceBody: '價格由人工整理後發布，沒有自動爬取，也沒有固定的更新頻率。每筆的核驗方式（實頁核驗、搜尋核驗等）以證據等級標示；每格與每筆都標示觀測日期，未重新核對的項目保留原本的日期。',
  cell: { in_stock: '觀測時有貨', out_of_stock: '觀測時缺貨', unknown: '庫存不明', ended: '刊登已結束', sold: '僅成交', none: '' },
  openStore: '開啟賣場',
  noLink: '個人賣場不提供連結',
  nav: '監控',
  subtotal: '已知小計・總額待確認',
  pendingGroup: '總額待確認（不排序）',
  soldEvidence: '成交樣本',
  bandExcluded: '{n} 筆總額未知，未繪製',
  observedOn: '{date} 觀測',
  soldCount: '成交 {n}',
  restockExactOnly: '觀測時缺貨、到手價已知且低於{basis} {reference} 的有 {count} 筆（最低 {lowest}）。',
  restockPendingHead: '{gb} GB：{pending} 個觀測時缺貨品的已知小計低於{basis}',
  bestExcluded: '另有 {excluded} 筆觀測時有貨但到手價未知，未納入此比較。',
  medianShort: '中位',
  cheapestExcluded: '另有 {excluded} 筆有貨但到手價未知，未納入比較。',
  restockPendingBody: '這些缺貨品的已知小計低於{basis} {reference}，但總額待確認，尚無法判斷是否真的較低。',
};

const ja: Pack = {
  title: '観察と提案',
  lede: '以下はすべて今回のデータから自動で導いたもので、根拠とサンプル数を添えています。データ更新とともに更新されます。',
  disclaimer: 'スナップショットについての観察であり、個人向けの購入助言ではありません。行動前に販売ページを確認してください。',
  evidence: '根拠',
  tone: { positive: 'お得', caution: '注意', watch: '追跡', info: '参考' },
  head: {
    best_value_in_stock: '{gb} GB：観測時在庫あり・支払総額判明の小売最安値',
    cheapest_per_gb_overall: '観測時在庫あり・支払総額判明の小売で GB 単価最安は {gb} GB',
    retail_above_sold: '{gb} GB：観測時在庫あり・支払総額判明の小売最安値が、この容量の成約最高値を上回る',
    restock_watch: '{gb} GB：観測時在庫なし {count} 件の支払総額が{basis}を下回る',
    two_dimm_ceiling: '{cpu} の公称上限：2 枚の方が 4 枚より速い',
    unknown_costs: '{gb} GB：{count} 件は支払総額が不明',
  },
  body: {
    best_value_in_stock: '{sku} は {store} で観測時在庫あり、支払総額 {price}（GB 単価 {perGb}）。この容量帯で在庫ありの小売は {n} 件。',
    cheapest_per_gb_overall: '{tiers} 容量・{n} 件を比較し、{sku}（{gb} GB）が GB 単価 {perGb} で最安。在庫なしの価格は比較に含めていません。',
    retail_above_sold: '在庫ありの最安値 {retail} は、この容量で収録した成約 {n} 件の最高値 {soldMax} を上回り、成約中央値 {soldMedian} より {premium} 高い。成約と小売は型番が異なる場合があり、容量単位で集計しています。',
    restock_watch: '観測時在庫なしで支払総額が判明し{basis} {reference} を下回るのは {count} 件（最安 {lowest}）。ほかに判明分の小計は低いが総額未確認のものが {pending} 件。',
    two_dimm_ceiling: 'AMD が公表する {cpu} の仕様：2 枚で DDR5-{twoDimm}、4 枚で DDR5-{fourDimm}。他の CPU は各仕様ページを確認してください。',
    unknown_costs: '送料または税が不明なため、順位と中央値から除外しています。実際の費用はさらに高い可能性があります。',
  },
  basis: { sold_median: '既知の成約中央値', in_stock: '観測時在庫あり・支払総額判明の小売最安値' },
  bandTitle: '価格帯：成約レンジと小売表示価格',
  bandDesc: '各行が容量帯、横軸は GB あたりの円。淡い帯が成約価格の範囲、縦線が成約中央値。赤点は観測時在庫ありの小売、中抜きは在庫なし、黄土色は中古出品。',
  bandSold: '成約レンジ',
  bandMedian: '成約中央値',
  bandInStock: '小売・在庫あり',
  bandOos: '小売・在庫なし',
  bandC2c: '中古出品',
  watchTitle: '監視ボード',
  watchLede: 'どの型番を、どの販売先で追跡し、直近にいつどの状態で観測したか。履歴はすべて残します。',
  watchCoverage: '追跡マトリクス',
  watchCoverageDesc: '行が型番、列が販売先。各セルに直近の状態と価格を表示します。',
  watchRestock: '再入荷チェックリスト',
  watchRestockDesc: '観測時に在庫なしだった小売商品を容量別に、支払総額が判明したものは GB 単価順に、総額未確認のものは別に並べています。',
  watchFeed: '更新を購読',
  watchFeedDesc: '新しいスナップショットは Atom フィードに掲載されます。',
  watchCadence: '更新方法',
  watchCadenceBody: '価格は人手で整理してから公開します。自動収集はせず、更新頻度も固定ではありません。各行の確認方法（販売ページ確認・検索結果確認など）は証拠グレードで示し、各セル・各行に観測日を表示します。再確認していない項目は元の日付のままです。',
  cell: { in_stock: '観測時在庫あり', out_of_stock: '観測時在庫なし', unknown: '在庫不明', ended: '出品終了', sold: '成約のみ', none: '' },
  openStore: '販売ページ',
  noLink: '個人出品のためリンクなし',
  nav: '監視',
  subtotal: '判明分の小計・総額未確認',
  pendingGroup: '総額未確認（順位なし）',
  soldEvidence: '成約サンプル',
  bandExcluded: '総額不明 {n} 件は未描画',
  observedOn: '{date} 観測',
  soldCount: '成約 {n}',
  restockExactOnly: '観測時在庫なしで支払総額が判明し{basis} {reference} を下回るのは {count} 件（最安 {lowest}）。',
  restockPendingHead: '{gb} GB：観測時在庫なし {pending} 件の判明分小計が{basis}を下回る',
  bestExcluded: '在庫ありで支払総額不明の {excluded} 件はこの比較に含めていません。',
  medianShort: '中央',
  cheapestExcluded: '在庫ありで支払総額不明の {excluded} 件は比較に含めていません。',
  restockPendingBody: '判明分の小計は{basis} {reference} を下回りますが、総額は未確認のため実際に安いかは判断できません。',
};

const en: Pack = {
  title: 'Observations and suggestions',
  lede: 'Each item below is derived automatically from this snapshot, with its evidence and sample size; it updates with the data.',
  disclaimer: 'These are observations about the snapshot, not personal purchase advice. Reopen the store page before acting.',
  evidence: 'Evidence',
  tone: { positive: 'Value', caution: 'Caution', watch: 'Watch', info: 'Note' },
  head: {
    best_value_in_stock: '{gb} GB: lowest retail price in stock when observed with a known landed price',
    cheapest_per_gb_overall: 'Among retail in stock when observed with a known landed price, {gb} GB was cheapest per GB',
    retail_above_sold: '{gb} GB: the lowest retail price in stock when observed (known landed) was above the highest known sale',
    restock_watch: '{gb} GB: {count} {count:offer|offers} out of stock when observed, landed price below the {basis}',
    two_dimm_ceiling: '{cpu} official ceiling: two DIMMs run faster than four',
    unknown_costs: '{gb} GB: {count} {count:offer|offers} with unknown landed price',
  },
  body: {
    best_value_in_stock: '{sku} at {store} was in stock when observed at {price} landed ({perGb} per GB). {n} retail {n:offer|offers} in this tier {n:was|were} in stock.',
    cheapest_per_gb_overall: 'Comparing {n} {n:offer|offers} across {tiers} {tiers:capacity|capacities}, {sku} ({gb} GB) is lowest at {perGb} per GB. Out-of-stock prices are outside the comparison.',
    retail_above_sold: 'The lowest in-stock price {retail} is above the highest of {n} recorded {n:sale|sales} of this capacity ({soldMax}) and {premium} above their median ({soldMedian}). Sales and retail may be different parts; they are pooled by capacity.',
    restock_watch: '{count} {count:offer was|offers were} out of stock with a known landed price below the {basis} of {reference} (lowest {lowest}); {pending} more {pending:has|have} a lower known subtotal but an unconfirmed total.',
    two_dimm_ceiling: 'AMD lists for the {cpu}: two DIMMs DDR5-{twoDimm}, four DIMMs DDR5-{fourDimm}. Check your own CPU specification page.',
    unknown_costs: 'Shipping or tax is unknown, so these are excluded from exact rankings and medians; the real cost may be higher.',
  },
  basis: { sold_median: 'median known sale', in_stock: 'lowest known landed retail price among offers in stock when observed' },
  bandTitle: 'Price bands: sales range vs retail listings',
  bandDesc: 'One row per capacity; the axis is yen per GB. The pale band is the range of confirmed sales and the line their median. Red dots are retail in stock when observed, hollow marks out of stock, ochre secondhand asking prices.',
  bandSold: 'Sales range',
  bandMedian: 'Median sale',
  bandInStock: 'Retail · in stock',
  bandOos: 'Retail · out of stock',
  bandC2c: 'Secondhand asking',
  watchTitle: 'Watch board',
  watchLede: 'Which parts we follow, at which stores, and what we saw when we last looked. All history is kept.',
  watchCoverage: 'Tracking matrix',
  watchCoverageDesc: 'Rows are parts, columns are stores; each cell shows the latest observed state and price.',
  watchRestock: 'Restock checklist',
  watchRestockDesc: 'Retail offers that were out of stock when observed, by capacity: known landed totals ranked by price per GB, unconfirmed totals listed separately.',
  watchFeed: 'Subscribe',
  watchFeedDesc: 'Every new snapshot appears in the Atom feed.',
  watchCadence: 'How updates happen',
  watchCadenceBody: 'Prices are compiled by hand before publication, with no automated collection and no fixed schedule. How each row was checked (page or search verified, and so on) is shown by its evidence grade; every cell and row shows its observation date, and items not re-checked keep their old date.',
  cell: { in_stock: 'In stock when seen', out_of_stock: 'Out when seen', unknown: 'Stock unknown', ended: 'Listing ended', sold: 'Sales only', none: '' },
  openStore: 'Open store',
  noLink: 'No link for personal listings',
  nav: 'Watch',
  subtotal: 'Known subtotal · total unconfirmed',
  pendingGroup: 'Total unconfirmed (not ranked)',
  soldEvidence: 'Sales sample',
  bandExcluded: '{n} with unknown total, not plotted',
  observedOn: 'observed {date}',
  soldCount: '{n} sold',
  restockExactOnly: '{count} {count:offer was|offers were} out of stock with a known landed price below the {basis} of {reference} (lowest {lowest}).',
  restockPendingHead: '{gb} GB: {pending} {pending:offer|offers} out of stock when observed with a known subtotal below the {basis}',
  bestExcluded: '{excluded} more in-stock {excluded:offer|offers} with unknown landed price {excluded:is|are} not in this comparison.',
  medianShort: 'med.',
  cheapestExcluded: '{excluded} in-stock {excluded:offer|offers} with unknown landed price {excluded:is|are} not compared.',
  restockPendingBody: 'Their known subtotals are below the {basis} of {reference}, but the totals are unconfirmed, so they may not be cheaper.',
};

export function insightLabels(locale: Locale): Pack {
  return locale === 'ja' ? ja : locale === 'en' ? en : zh;
}

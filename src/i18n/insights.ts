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
  cell: Record<'in_stock' | 'out_of_stock' | 'unknown' | 'sold' | 'none', string>;
  openStore: string;
  noLink: string;
  nav: string;
}

const zh: Pack = {
  title: '觀察與建議',
  lede: '以下每一條都由本期資料自動導出，附上依據與樣本數；資料更新時會一起更新。',
  disclaimer: '這些是對快照的觀察，不是個人購買建議；行動前請重開賣場確認。',
  evidence: '依據',
  tone: { positive: '划算', caution: '留意', watch: '追蹤', info: '須知' },
  head: {
    best_value_in_stock: '{gb} GB：觀測時有貨的最低價',
    cheapest_per_gb_overall: '每 GB 最便宜的是 {gb} GB',
    retail_above_sold: '{gb} GB：零售有貨價高於所有成交紀錄',
    restock_watch: '{gb} GB：{count} 個缺貨品的標價低於參考價',
    two_dimm_ceiling: '128 GB 想維持官方速度：插兩條',
    unknown_costs: '{gb} GB：{count} 筆到手價未知',
  },
  body: {
    best_value_in_stock: '{sku} 在 {store} 觀測時有貨，到手 {price}（每 GB {perGb}）。本級距共 {n} 個零售商品觀測時有貨。',
    cheapest_per_gb_overall: '在所有觀測時有貨的零售商品中，{sku}（{gb} GB）的每 GB 價格最低：{perGb}。',
    retail_above_sold: '最低有貨價 {retail} 高於 {n} 筆成交的最高價 {soldMax}，比成交中位數 {soldMedian} 高 {premium}。二手成交可作為比價參考。',
    restock_watch: '最低的缺貨標價為 {lowest}，低於{basis} {reference}。這類商品補貨時可能是較好的機會，詳見監控看板。',
    two_dimm_ceiling: 'AMD 官方：2 條 DDR5-{twoDimm}，4 條 DDR5-{fourDimm}。同樣 128 GB，2×64 GB 能維持較高的官方上限。',
    unknown_costs: '這些刊登的運費或稅費不明，未計入精確排名與中位數；實際成本可能更高。',
  },
  basis: { sold_median: '成交中位數', in_stock: '最低有貨價' },
  bandTitle: '價格帶：成交區間與零售標價',
  bandDesc: '每列一個容量級距，橫軸為每 GB 日圓。淡藍色帶為成交價區間、直線為成交中位數；紅點為觀測時有貨的零售價，空心為觀測時缺貨，赭色為二手刊登。',
  bandSold: '成交區間',
  bandMedian: '成交中位數',
  bandInStock: '零售・有貨',
  bandOos: '零售・缺貨',
  bandC2c: '二手刊登',
  watchTitle: '監控看板',
  watchLede: '我們追蹤哪些型號、在哪些通路、最近一次看到什麼狀態。每次更新都會重新核對全部項目，並保留歷史。',
  watchCoverage: '追蹤矩陣',
  watchCoverageDesc: '列為型號、欄為通路；格子顯示最近一次觀測的狀態與價格。',
  watchRestock: '補貨追蹤清單',
  watchRestockDesc: '觀測時缺貨的零售商品，依每 GB 價格排序。可自行開啟賣場確認是否補貨。',
  watchFeed: '訂閱更新',
  watchFeedDesc: '每份新快照都會出現在 Atom feed，可用任何 RSS 閱讀器訂閱。',
  watchCadence: '更新方式',
  watchCadenceBody: '價格由人逐筆開頁核對後發布；沒有自動爬取，也不保證固定更新頻率。每筆都標示觀測時間。',
  cell: { in_stock: '有貨', out_of_stock: '缺貨', unknown: '不明', sold: '成交', none: '' },
  openStore: '開啟賣場',
  noLink: '個人賣場不提供連結',
  nav: '監控',
};

const ja: Pack = {
  title: '観察と提案',
  lede: '以下はすべて今回のデータから自動で導いたもので、根拠とサンプル数を添えています。データ更新とともに更新されます。',
  disclaimer: 'スナップショットについての観察であり、個人向けの購入助言ではありません。行動前に販売ページを確認してください。',
  evidence: '根拠',
  tone: { positive: 'お得', caution: '注意', watch: '追跡', info: '参考' },
  head: {
    best_value_in_stock: '{gb} GB：観測時在庫ありの最安値',
    cheapest_per_gb_overall: 'GB 単価が最も安いのは {gb} GB',
    retail_above_sold: '{gb} GB：小売の在庫あり価格がすべての成約価格を上回る',
    restock_watch: '{gb} GB：在庫なし {count} 件の表示価格が参考価格を下回る',
    two_dimm_ceiling: '128 GB で公称速度を保つなら 2 枚構成',
    unknown_costs: '{gb} GB：{count} 件は支払総額が不明',
  },
  body: {
    best_value_in_stock: '{sku} は {store} で観測時在庫あり、支払総額 {price}（GB 単価 {perGb}）。この容量帯で在庫ありの小売は {n} 件。',
    cheapest_per_gb_overall: '在庫ありの小売のうち、{sku}（{gb} GB）の GB 単価が最安：{perGb}。',
    retail_above_sold: '在庫ありの最安値 {retail} は成約 {n} 件の最高値 {soldMax} を上回り、成約中央値 {soldMedian} より {premium} 高い。中古の成約価格も比較の参考になります。',
    restock_watch: '在庫なしの最低表示価格は {lowest} で、{basis} {reference} を下回ります。再入荷時の候補として監視ボードに掲載しています。',
    two_dimm_ceiling: 'AMD 公式：2 枚で DDR5-{twoDimm}、4 枚で DDR5-{fourDimm}。同じ 128 GB でも 2×64 GB の方が公称上限が高い。',
    unknown_costs: '送料または税が不明なため、順位と中央値から除外しています。実際の費用はさらに高い可能性があります。',
  },
  basis: { sold_median: '成約中央値', in_stock: '在庫ありの最安値' },
  bandTitle: '価格帯：成約レンジと小売表示価格',
  bandDesc: '各行が容量帯、横軸は GB あたりの円。淡い帯が成約価格の範囲、縦線が成約中央値。赤点は観測時在庫ありの小売、中抜きは在庫なし、黄土色は中古出品。',
  bandSold: '成約レンジ',
  bandMedian: '成約中央値',
  bandInStock: '小売・在庫あり',
  bandOos: '小売・在庫なし',
  bandC2c: '中古出品',
  watchTitle: '監視ボード',
  watchLede: 'どの型番を、どの販売先で、直近どの状態で観測したか。更新のたびに全項目を再確認し、履歴を残します。',
  watchCoverage: '追跡マトリクス',
  watchCoverageDesc: '行が型番、列が販売先。各セルに直近の状態と価格を表示します。',
  watchRestock: '再入荷チェックリスト',
  watchRestockDesc: '観測時に在庫なしだった小売商品を GB 単価順に並べています。販売ページで再入荷を確認できます。',
  watchFeed: '更新を購読',
  watchFeedDesc: '新しいスナップショットは Atom フィードに掲載されます。',
  watchCadence: '更新方法',
  watchCadenceBody: '価格は人が一件ずつ確認してから公開します。自動収集はせず、更新頻度は固定ではありません。各行に観測時刻を表示します。',
  cell: { in_stock: '在庫あり', out_of_stock: '在庫なし', unknown: '不明', sold: '成約', none: '' },
  openStore: '販売ページ',
  noLink: '個人出品のためリンクなし',
  nav: '監視',
};

const en: Pack = {
  title: 'Observations and suggestions',
  lede: 'Each item below is derived automatically from this snapshot, with its evidence and sample size; it updates with the data.',
  disclaimer: 'These are observations about the snapshot, not personal purchase advice. Reopen the store page before acting.',
  evidence: 'Evidence',
  tone: { positive: 'Value', caution: 'Caution', watch: 'Watch', info: 'Note' },
  head: {
    best_value_in_stock: '{gb} GB: lowest price in stock when observed',
    cheapest_per_gb_overall: '{gb} GB is the cheapest per GB',
    retail_above_sold: '{gb} GB: in-stock retail is above every confirmed sale',
    restock_watch: '{gb} GB: {count} out-of-stock offers listed below the reference',
    two_dimm_ceiling: 'For 128 GB at the official speed, use two DIMMs',
    unknown_costs: '{gb} GB: {count} offers with unknown landed price',
  },
  body: {
    best_value_in_stock: '{sku} at {store} was in stock when observed at {price} landed ({perGb} per GB). {n} retail offers in this tier were in stock.',
    cheapest_per_gb_overall: 'Among in-stock retail offers, {sku} ({gb} GB) has the lowest price per GB: {perGb}.',
    retail_above_sold: 'The lowest in-stock price {retail} is above the highest of {n} confirmed sales ({soldMax}) and {premium} above the median sale ({soldMedian}). Secondhand sales are a useful reference.',
    restock_watch: 'The cheapest out-of-stock listing is {lowest}, below the {basis} of {reference}. These are listed on the watch board in case they restock.',
    two_dimm_ceiling: 'AMD official: two DIMMs DDR5-{twoDimm}, four DIMMs DDR5-{fourDimm}. For the same 128 GB, 2×64 GB keeps the higher official ceiling.',
    unknown_costs: 'Shipping or tax is unknown, so these are excluded from exact rankings and medians; the real cost may be higher.',
  },
  basis: { sold_median: 'median sale', in_stock: 'lowest in-stock price' },
  bandTitle: 'Price bands: sales range vs retail listings',
  bandDesc: 'One row per capacity; the axis is yen per GB. The pale band is the range of confirmed sales and the line their median. Red dots are retail in stock when observed, hollow marks out of stock, ochre secondhand asking prices.',
  bandSold: 'Sales range',
  bandMedian: 'Median sale',
  bandInStock: 'Retail · in stock',
  bandOos: 'Retail · out of stock',
  bandC2c: 'Secondhand asking',
  watchTitle: 'Watch board',
  watchLede: 'Which parts we follow, at which stores, and what we saw last. Every update re-checks every item and keeps the history.',
  watchCoverage: 'Tracking matrix',
  watchCoverageDesc: 'Rows are parts, columns are stores; each cell shows the latest observed state and price.',
  watchRestock: 'Restock checklist',
  watchRestockDesc: 'Retail offers that were out of stock when observed, cheapest per GB first. Open the store to check for a restock.',
  watchFeed: 'Subscribe',
  watchFeedDesc: 'Every new snapshot appears in the Atom feed.',
  watchCadence: 'How updates happen',
  watchCadenceBody: 'Prices are checked by hand before publication. There is no automated collection and no fixed schedule; every row shows when it was observed.',
  cell: { in_stock: 'In stock', out_of_stock: 'Out', unknown: 'Unknown', sold: 'Sold', none: '' },
  openStore: 'Open store',
  noLink: 'No link for personal listings',
  nav: 'Watch',
};

export function insightLabels(locale: Locale): Pack {
  return locale === 'ja' ? ja : locale === 'en' ? en : zh;
}

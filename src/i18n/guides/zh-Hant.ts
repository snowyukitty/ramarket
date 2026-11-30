import type { GuidePack } from './types.ts';

export const guides: GuidePack = {
  kicker: '技術說明',
  indexTitle: '技術說明',
  indexLede: '買 DDR5 之前值得先弄清楚的三件事。每張圖都由公式或官方規格計算，不是照片。',
  keyPoints: '重點',
  fullArticle: '閱讀繁體中文全文',
  summaryNote: '本頁是繁體中文全文的摘要。',
  sourceAmd: '來源：AMD Ryzen 9 9950X 產品規格',
  checkedOn: '（{date} 查閱）',
  disclaimer: '本頁為一般技術說明，不構成購買建議；實際相容性以各廠商官方資料為準。',
  items: {
    'udimm-vs-sodimm': {
      title: '桌機 UDIMM 與筆電 SODIMM：怎麼一眼分辨',
      desc: '尺寸、針腳數與型號尾碼，避開最常見的誤買。',
      lede: '桌機用的 UDIMM 和筆電用的 SODIMM 都寫「DDR5」，容量與時脈也可能相同，但尺寸、針腳數與防呆缺口都不一樣，互相插不進去。',
      figure: {
        aria: 'UDIMM 133.35 mm 288 針 與 SODIMM 69.6 mm 262 針 等比例對照',
        caption: '等比例示意：DDR5 UDIMM 寬約 133.35 mm、288 針；DDR5 SODIMM 寬約 69.6 mm、262 針。',
        labels: { udimm: '桌機 UDIMM', sodimm: '筆電 SODIMM' },
      },
      points: [
        'Crucial 的桌機款型號以 U5 結尾（例如 CT2K64G56C46U5），筆電款以 S5 結尾。',
        '標題或規格寫著 SO-DIMM、ノート用、Laptop 的，都不是桌機用。',
        '伺服器用的 RDIMM 雖然也是 288 針，但不能用在一般桌機主機板上。',
        '本站對尺寸未確認的紀錄標示「規格未確認」，不納入統計。',
      ],
    },
    'jedec-vs-expo': {
      title: 'JEDEC 與 EXPO／XMP：同樣 5600，延遲為什麼不同',
      desc: '用首字延遲公式比較原生規格與超頻設定檔。',
      lede: '盒子上的 5600 是每秒傳輸次數（MT/s），CL 是讀取第一筆資料要等的時脈數。兩者合起來的首字延遲（ns）＝ CL × 2000 ÷ MT/s，才是反應時間。',
      figure: {
        aria: '首字延遲比較',
        caption: '由公式計算，數值越小越快。',
        labels: { jedec5600: 'DDR5-5600 CL46（JEDEC）', expo5600: 'DDR5-5600 CL40（EXPO／XMP）', expo6000: 'DDR5-6000 CL30（EXPO／XMP）' },
      },
      points: [
        'JEDEC 是業界標準：原生 5600 的套組不用設定就以 5600 CL46、1.1 V 運作。',
        'EXPO／XMP 是需要在 BIOS 手動開啟的超頻設定檔，電壓較高，能否穩定取決於 CPU、主機板與 BIOS。',
        '重視穩定就選 JEDEC 原生速度；想開 EXPO，先查主機板的相容清單。',
        '大容量（例如 2×64 GB）時，主機板與 CPU 的實際上限往往比記憶體標示更重要。',
      ],
    },
    'am5-2dimm-vs-4dimm': {
      title: 'AM5 插兩條還是插四條：官方速度上限差很多',
      desc: 'AMD 官方：2 條 DDR5-5600，4 條 DDR5-3600。',
      lede: '從 64 GB 升到 128 GB，最直覺的作法是插滿四個插槽。但 AMD 對 Ryzen 9 9950X 公布的記憶體速度上限，會因為插的條數大幅改變。',
      figure: {
        aria: 'AMD 官方：2 條 DDR5-5600，4 條 DDR5-3600',
        caption: '深藍為 AMD 產品頁公布的上限（以 Ryzen 9 9950X 為例：2x1R／2x2R DDR5-5600，4x1R／4x2R DDR5-3600）。',
        labels: { two: '2 條（每通道 1 條）· 單／雙面', four: '4 條（每通道 2 條）· 單／雙面', hatch: '斜線區＝手動調校的非保證區（因 CPU、主機板與 BIOS 而異）' },
      },
      points: [
        '同樣 128 GB，2×64 GB 能維持官方 5600 上限；4×32 GB 的官方上限只有 3600。',
        '四條跑得比官方上限更快的案例存在，但屬於手動調校、不保證的範圍。',
        '升級試算可以比較 2×64（換掉舊模組並賣出）與 4×32（保留舊模組）的實際現金成本。',
      ],
    },
  },
};

import type { GuidePack } from './types.ts';

export const guides: GuidePack = {
  kicker: 'Technical guides',
  indexTitle: 'Technical guides',
  indexLede: 'Three things to understand before buying DDR5. Each diagram is drawn from a formula or official specifications. None are photos.',
  keyPoints: 'Key points',
  fullArticle: 'Read the full article in Traditional Chinese',
  summaryNote: 'This page summarizes an article written in Traditional Chinese.',
  sourceAmd: 'Source: AMD Ryzen 9 9950X product specifications',
  checkedOn: ' (checked on {date})',
  disclaimer: 'This page provides general technical information and does not offer purchase advice. Refer to each manufacturer\'s official specifications for compatibility.',
  items: {
    'udimm-vs-sodimm': {
      title: 'How to tell desktop UDIMMs and laptop SODIMMs apart at a glance',
      desc: 'Size, pin count, and model number suffixes help you avoid buying the wrong module.',
      lede: 'Desktop UDIMMs and laptop SODIMMs both carry the DDR5 label and can have the same capacity and clock speed. Their dimensions, pin counts, and notch positions differ, so neither fits the other\'s slot.',
      figure: {
        aria: 'To scale: UDIMM (133.35 mm, 288 pins) and SODIMM (69.6 mm, 262 pins)',
        caption: 'Shown to scale. A DDR5 UDIMM is about 133.35 mm wide and has 288 pins. A DDR5 SODIMM is about 69.6 mm wide and has 262 pins.',
        labels: { udimm: 'Desktop UDIMM', sodimm: 'Laptop SODIMM' },
      },
      points: [
        'Crucial desktop model numbers end in U5, as in CT2K64G56C46U5. Its laptop model numbers end in S5.',
        'SO-DIMM, ノート用 (notebook), or Laptop in a listing title or specifications means the module is not for desktops.',
        'Server RDIMMs also have 288 pins, but they do not work in standard desktop motherboards.',
        'We label entries with an unconfirmed form factor “Specs unconfirmed” and exclude them from our statistics.',
      ],
    },
    'jedec-vs-expo': {
      title: 'JEDEC and EXPO/XMP: Why latency differs at 5600',
      desc: 'Compare standard settings and overclocking profiles using the first-word latency formula.',
      lede: 'The 5600 on the box is the transfer rate in millions of transfers per second (MT/s). CL is the number of clock cycles it takes to read the first word of data. Together they give the response time: first-word latency (ns) = CL × 2000 ÷ MT/s.',
      figure: {
        aria: 'First-word latency comparison',
        caption: 'Values are calculated using the formula. Lower is faster.',
        labels: { jedec5600: 'DDR5-5600 CL46 (JEDEC)', expo5600: 'DDR5-5600 CL40 (EXPO/XMP)', expo6000: 'DDR5-6000 CL30 (EXPO/XMP)' },
      },
      points: [
        'JEDEC is the industry standard. A native 5600 kit runs at 5600 CL46 and 1.1 V without manual setup.',
        'EXPO/XMP overclocking profiles require manual activation in the BIOS and use higher voltage. Stability depends on the CPU, motherboard, and BIOS.',
        'For stability, use the native JEDEC speed. Before enabling EXPO, check the motherboard\'s memory compatibility list.',
        'At high capacities such as 2×64 GB, the limits of the motherboard and CPU often matter more than the speed on the memory label.',
      ],
    },
    'am5-2dimm-vs-4dimm': {
      title: 'How the AM5 speed limit changes from two modules to four',
      desc: 'AMD lists DDR5-5600 for 2 modules and DDR5-3600 for 4.',
      lede: 'Filling all four slots is an obvious way to go from 64 GB to 128 GB. AMD\'s published memory speed limit for the Ryzen 9 9950X changes substantially with the number of modules installed.',
      figure: {
        aria: 'AMD speed limits: DDR5-5600 for 2 modules and DDR5-3600 for 4',
        caption: 'Dark blue shows the limits on AMD\'s product page. For the Ryzen 9 9950X, AMD lists DDR5-5600 for 2x1R/2x2R and DDR5-3600 for 4x1R/4x2R.',
        labels: { two: '2 DIMMs (1 per ch.) · 1R/2R', four: '4 DIMMs (2 per ch.) · 1R/2R', hatch: 'Hatched: manual tuning, not guaranteed (varies by CPU, board, BIOS)' },
      },
      points: [
        'At 128 GB, 2×64 GB retains the official 5600 limit. With 4×32 GB, the official limit is 3600.',
        'Some four-module setups run above the official limit with manual tuning. Those speeds are not guaranteed.',
        'The upgrade calculator compares out-of-pocket costs for 2×64 (replace and sell the old modules) and 4×32 (keep the old modules).',
      ],
    },
  },
};

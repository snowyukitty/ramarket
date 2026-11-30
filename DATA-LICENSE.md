# Data license

The compiled snapshot files under `data/` are licensed under the
[Creative Commons Attribution 4.0 International License (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/).

Attribution: "ramarket — RAM market observatory for Japan (https://ramarket.pages.dev)".

Scope and limits:

- The license covers the compilation of dated observations (prices, availability
  codes, evidence grades, timestamps) recorded by ramarket contributors. It does not
  grant rights in product names, trademarks, or any merchant's own content.
- Rows are included only for stores and record kinds that
  `contracts/public-sources.v1.json` marks as eligible for downloads. Stores marked
  point-in-time only (for example Amazon Japan) appear on the site as dated single
  references and are excluded from downloadable snapshots and historical series.
- Observations are historical. They are not live prices, stock claims, or offers.

// Static Atom feed: one entry per published snapshot, summarised from the
// same selectors as the site. Generated at build time; no server code.
import { TIERS, siteData } from '../data/site.ts';
import { deriveInsights } from '../lib/insights.ts';
import { tierSummary } from '../lib/selectors.ts';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function GET(): Response {
  const { view, contracts, snapshotId, allSnapshots } = siteData();
  const site = 'https://ramarket.pages.dev';
  const tiers = TIERS.map((gb) => tierSummary(view, gb)).filter((s) => s.retailOffers + s.sold.n > 0);
  const lines = tiers.map((s) => `${s.gb} GB: ${s.retailInStock}/${s.retailOffers} retail in stock; sold median ${s.sold.median === null ? 'n/a' : `JPY ${s.sold.median.toLocaleString('en-US')}`} (n=${s.sold.n})`);
  const notes = deriveInsights(view, contracts, TIERS).filter((i) => i.tone === 'caution' || i.tone === 'watch').map((i) => `${i.kind}${i.gb ? ` (${i.gb} GB)` : ''}`);
  const latest = `<entry>
    <id>${site}/data/${allSnapshots[0] ?? `snapshots/${snapshotId}.json`}</id>
    <title>Snapshot ${esc(snapshotId)}</title>
    <updated>${view.generatedAt}</updated>
    <link href="${site}/"/>
    <summary>${esc([...lines, ...(notes.length ? [`watch: ${notes.join(', ')}`] : [])].join(' · '))}</summary>
  </entry>`;
  const older = allSnapshots.slice(1).map((p) => `<entry><id>${site}/data/${p}</id><title>${esc(p.replace('snapshots/', '').replace('.json', ''))}</title><updated>${p.slice(10, 20)}T00:00:00Z</updated><link href="${site}/data/${p}"/></entry>`);
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>${site}/feed.xml</id>
  <title>ramarket — RAM market observatory for Japan</title>
  <updated>${view.generatedAt}</updated>
  <link rel="self" href="${site}/feed.xml"/>
  <link href="${site}/"/>
  <author><name>ramarket contributors</name></author>
  ${[latest, ...older].join('\n  ')}
</feed>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/atom+xml; charset=utf-8' } });
}

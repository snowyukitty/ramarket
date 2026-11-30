<script lang="ts">
  // Upgrade net-cost calculator. All arithmetic is the tested src/lib/money.ts;
  // this island only collects inputs and renders results + a waterfall.
  import { CalcError, formatHundredths, upgrade, type ResaleInput } from '../lib/money.ts';

  interface Labels {
    [key: string]: string;
  }
  let { labels, presets }: { labels: Labels; presets: Array<{ id: string; targetGb: number; qty: number }> } = $props();

  let preset = $state(presets[0]?.id ?? 'custom');
  let price = $state('128000');
  let qty = $state('1');
  let targetGb = $state('128');
  let existingGb = $state('64');
  let shipState = $state<'included' | 'known_extra' | 'unknown'>('included');
  let shipAmount = $state('');
  let shipScope = $state<'per_order' | 'per_item'>('per_order');
  let resaleOn = $state(false);
  let resalePrice = $state('20000');
  let feePct = $state('10');
  let sellerShip = $state('800');
  let points = $state('');
  let coupon = $state('');

  function applyPreset(id: string) {
    const p = presets.find((x) => x.id === id);
    if (p) {
      targetGb = String(p.targetGb);
      qty = String(p.qty);
    }
  }

  const int = (s: string): number | null => (s.trim() === '' ? null : Number(s.replace(/[,\s¥]/g, '')));

  let result = $derived.by(() => {
    try {
      const fee = int(feePct);
      const resale: ResaleInput = {
        enabled: resaleOn,
        priceMinor: int(resalePrice),
        feeBp: fee === null ? null : Math.round(fee * 100),
        sellerShippingMinor: int(sellerShip),
      };
      const r = upgrade({
        cost: {
          subtotalMinor: int(price) ?? NaN,
          qty: int(qty) ?? NaN,
          shippingState: shipState,
          shippingMinor: shipState === 'known_extra' ? int(shipAmount) : null,
          shippingScope: shipState === 'known_extra' ? shipScope : null,
        },
        resale,
        targetGb: int(targetGb) ?? NaN,
        existingGb: int(existingGb) ?? 0,
      });
      return { ok: true as const, r };
    } catch (e) {
      return { ok: false as const, code: e instanceof CalcError ? e.code : 'price.invalid' };
    }
  });

  const yen = (n: number | null) => (n === null ? '—' : `¥${n.toLocaleString('en-US')}`);
  const perGb = (h: number | null | 'n/a') => (h === null ? '—' : h === 'n/a' ? 'N/A' : `¥${formatHundredths(h)}`);

  // Waterfall geometry (cash only; benefits are never part of it).
  let bars = $derived.by(() => {
    if (!result.ok || result.r.landed === null) return null;
    const L = result.r.landed;
    const R = resaleOn ? result.r.resale : 0;
    const N = result.r.net;
    const max = Math.max(L, 1);
    return { L, R, N, max };
  });
</script>

<div class="grid gap-6 md:grid-cols-2">
  <form class="space-y-4" onsubmit={(e) => e.preventDefault()} aria-describedby="calc-note">
    <fieldset class="space-y-2">
      <legend class="kicker">{labels.config}</legend>
      <div class="flex flex-wrap gap-2">
        {#each presets as p (p.id)}
          <label class="cursor-pointer rounded-sm border px-3 py-1 text-sm hairline {preset === p.id ? 'border-[var(--color-ink)] font-semibold' : ''}">
            <input class="sr-only" type="radio" name="preset" value={p.id} bind:group={preset} onchange={() => applyPreset(p.id)} />
            <span class="num">{p.id}</span>
          </label>
        {/each}
      </div>
    </fieldset>

    <div class="grid grid-cols-2 gap-3">
      <label class="block text-sm">{labels.price}<input class="calc-input num" inputmode="numeric" bind:value={price} /></label>
      <label class="block text-sm">{labels.qty}<input class="calc-input num" inputmode="numeric" bind:value={qty} /></label>
      <label class="block text-sm">{labels.targetGb}<input class="calc-input num" inputmode="numeric" bind:value={targetGb} /></label>
      <label class="block text-sm">{labels.existingGb}<input class="calc-input num" inputmode="numeric" bind:value={existingGb} /></label>
    </div>

    <fieldset class="space-y-2">
      <legend class="kicker">{labels.shipping}</legend>
      <select class="calc-input" bind:value={shipState} aria-label={labels.shipping}>
        <option value="included">{labels.shipIncluded}</option>
        <option value="known_extra">{labels.shipExtra}</option>
        <option value="unknown">{labels.shipUnknown}</option>
      </select>
      {#if shipState === 'known_extra'}
        <div class="grid grid-cols-2 gap-3">
          <label class="block text-sm">{labels.shipAmount}<input class="calc-input num" inputmode="numeric" bind:value={shipAmount} /></label>
          <label class="block text-sm">{labels.shipScope}
            <select class="calc-input" bind:value={shipScope}>
              <option value="per_order">{labels.perOrder}</option>
              <option value="per_item">{labels.perItem}</option>
            </select>
          </label>
        </div>
      {/if}
    </fieldset>

    <fieldset class="space-y-2">
      <label class="flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={resaleOn} /> {labels.resale}</label>
      {#if resaleOn}
        <div class="grid grid-cols-3 gap-3">
          <label class="block text-sm">{labels.resalePrice}<input class="calc-input num" inputmode="numeric" bind:value={resalePrice} /></label>
          <label class="block text-sm">{labels.feePct}<input class="calc-input num" inputmode="decimal" bind:value={feePct} /></label>
          <label class="block text-sm">{labels.sellerShip}<input class="calc-input num" inputmode="numeric" bind:value={sellerShip} placeholder={labels.unknownPlaceholder} /></label>
        </div>
      {/if}
    </fieldset>

    <fieldset class="space-y-2">
      <legend class="kicker">{labels.benefits}</legend>
      <div class="grid grid-cols-2 gap-3">
        <label class="block text-sm">{labels.points}<input class="calc-input num" inputmode="numeric" bind:value={points} /></label>
        <label class="block text-sm">{labels.coupon}<input class="calc-input num" inputmode="numeric" bind:value={coupon} /></label>
      </div>
    </fieldset>
  </form>

  <section aria-live="polite" class="space-y-4">
    {#if !result.ok}
      <p class="border border-[var(--color-vermilion)] p-3 text-sm text-[var(--color-vermilion)]" role="alert">{labels[`err_${result.code}`] ?? labels.err_generic}</p>
    {:else}
      <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <dt class="kicker">{labels.landed}</dt><dd class="num text-right text-lg" data-testid="landed">{result.r.landed === null ? labels.unknownCost : yen(result.r.landed)}</dd>
        {#if resaleOn}<dt class="kicker">{labels.resaleNet}</dt><dd class="num text-right" data-testid="resale">{result.r.resale === null ? labels.unknownCost : yen(result.r.resale)}</dd>{/if}
        <dt class="kicker">{labels.net}</dt><dd class="num text-right text-2xl" data-testid="net">{result.r.net === null ? '—' : yen(result.r.net)}</dd>
        <dt class="kicker">{labels.perTargetGb}</dt><dd class="num text-right" data-testid="per-target">{perGb(result.r.perTargetGbHundredths)}</dd>
        <dt class="kicker">{labels.perAddedGb}</dt><dd class="num text-right" data-testid="per-added">{perGb(result.r.perAddedGbHundredths)}</dd>
      </dl>
      {#if bars}
        <svg viewBox="0 0 320 120" class="w-full" role="img" aria-label={labels.waterfall}>
          <rect x="10" y={100 - (bars.L / bars.max) * 80} width="80" height={(bars.L / bars.max) * 80} fill="#C8553D" />
          <text x="50" y="114" text-anchor="middle" font-size="10" fill="#4A5058">{labels.landedShort}</text>
          {#if resaleOn && bars.R !== null}
            <rect x="120" y={100 - (bars.L / bars.max) * 80} width="80" height={(Math.max(bars.R, 0) / bars.max) * 80} fill="#2F4B7C" />
            <text x="160" y="114" text-anchor="middle" font-size="10" fill="#4A5058">{labels.resaleShort}</text>
          {/if}
          {#if bars.N !== null}
            <rect x="230" y={100 - (Math.max(bars.N, 0) / bars.max) * 80} width="80" height={(Math.max(bars.N, 0) / bars.max) * 80} fill="#1B1F24" />
            <text x="270" y="114" text-anchor="middle" font-size="10" fill="#4A5058">{labels.netShort}</text>
          {/if}
        </svg>
      {/if}
      {#if int(points) || int(coupon)}
        <p class="border-l-2 border-[var(--color-ochre)] pl-3 text-sm" data-testid="benefits">
          {labels.benefitsNote}
          {#if int(points)}<span class="num"> · {int(points)?.toLocaleString('en-US')} pt</span>{/if}
          {#if int(coupon)}<span class="num"> · ¥{int(coupon)?.toLocaleString('en-US')}</span>{/if}
        </p>
      {/if}
    {/if}
    <p id="calc-note" class="text-xs text-[var(--color-ink-soft)]">{labels.note}</p>
  </section>
</div>

<style>
  .calc-input {
    display: block;
    width: 100%;
    margin-top: 0.25rem;
    border: 1px solid var(--color-rule);
    background: #fff;
    padding: 0.4rem 0.5rem;
    border-radius: 2px;
  }
</style>

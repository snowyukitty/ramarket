// ramarket Open Graph card (1200 x 630 still), drawn with codebrush.
//
//   node "<codebrush>/codebrush.mjs" render brand/og-card.mjs --out work/og-NN
//   then copy work/og-NN/hero.png to public/og.png
//
// Seen as a link preview at roughly 500 x 260, so the kit and the wordmark
// must read at that size; the painted texture only rewards a full-size view.
// Code-drawn, not hand-made. Lettering is outlined Noto Serif TC / JP (SIL OFL
// 1.1, outlined by `iconflow brand outline` into brand/*.svg), never live text.
//
// 1 INTENTION
// A two-stick DDR5 kit stands on the paper like a specimen under observation;
// behind it, a pale price band with one vermilion tick: a dated observation.
// The viewer should notice the kit first, then the single observed price.
// Keep: (a) each stick's gold contact edge sits ON its own shadow, no gap;
//       (b) the left text column stays flat paper: no wash crosses x < 600.
// Must not look like: a stock product photo, a bar chart, or a price tag.

const {createPainter, place, handEdge, pressed, mix, deepen} = await import(new URL('wash.mjs', process.env.CODEBRUSH_LIBRARY_URL));
import {readFileSync} from 'node:fs';

export const SIZE = {width: 1200, height: 630};

// 2 PALETTE — the site's own tokens. Ink belongs to the kit (the focus).
const C = {paper: '#f7f5f0', ink: '#1b1f24', chip: '#353c46', gold: '#b8860b', indigo: '#2f4b7c', vermilion: '#c8553d', slate: '#5b6770', rule: '#c9c3b6', soft: '#4a5058'};

// 3 PARTS — a DIMM in its own coordinates: origin at the centre of the contact
// edge, y up is negative. 4:1 like a real module; key notch off-centre.
const W = 420, H = 106, NOTCH = [-62, -30], NOTCH_D = 26, BAND = 24;
const STICK = [[-W / 2, -H], [W / 2, -H], [W / 2, -H * 0.55], [W / 2 - 10, -H * 0.5], [W / 2, -H * 0.45], [W / 2, 0],
  [NOTCH[1], 0], [NOTCH[1], -NOTCH_D], [NOTCH[0], -NOTCH_D], [NOTCH[0], 0], [-W / 2, 0], [-W / 2, -H * 0.45], [-W / 2 + 10, -H * 0.5], [-W / 2, -H * 0.55]];
const CONTACTS = [
  [[-W / 2, -BAND], [NOTCH[0], -BAND], [NOTCH[0], 0], [-W / 2, 0]],
  [[NOTCH[1], -BAND], [W / 2, -BAND], [W / 2, 0], [NOTCH[1], 0]],
];
const CHIPS = [-166, -80, 14, 100].map((x) => [[x, -H + 18], [x + 66, -H + 18], [x + 66, -BAND - 20], [x, -BAND - 22]]);
const SHADOW = [[-W / 2 - 6, -3], [W / 2 + 30, -6], [W / 2 + 54, 10], [-W / 2 + 14, 14]];

// 4 POSE — a still. The back stick stands higher and a little left (the pair
// reads as a kit, not a stack); the front one overlaps its lower right.
const POSE = {
  back: {at: [858, 418], angle: -0.035},
  front: {at: [902, 482], angle: 0.02},
  band: {top: 150, bottom: 236, left: 640, right: 1150},
  observed: 990,
};

// Outlined lettering from brand/*.svg: absolute M L Q H V Z only.
function svgShape(file) {
  const src = readFileSync(new URL(file, import.meta.url), 'utf8');
  const [, vb] = src.match(/viewBox="([^"]+)"/);
  const [minX, minY, w, h] = vb.split(/\s+/).map(Number);
  const d = [...src.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]).join(' ');
  return {minX, minY, w, h, d};
}
function fillShape(ctx, shape, {x, y, height, color}) {
  const k = height / shape.h;
  ctx.save();
  ctx.translate(x - shape.minX * k, y - shape.minY * k);
  ctx.scale(k, k);
  ctx.beginPath();
  const t = shape.d.match(/[MLQHVZ]|-?\d*\.?\d+(?:e-?\d+)?/gi);
  let i = 0, cx = 0, cy = 0, cmd = '';
  const n = () => Number(t[i++]);
  while (i < t.length) {
    if (/[MLQHVZ]/i.test(t[i])) cmd = t[i++];
    if (cmd === 'M') { cx = n(); cy = n(); ctx.moveTo(cx, cy); cmd = 'L'; }
    else if (cmd === 'L') { cx = n(); cy = n(); ctx.lineTo(cx, cy); }
    else if (cmd === 'H') { cx = n(); ctx.lineTo(cx, cy); }
    else if (cmd === 'V') { cy = n(); ctx.lineTo(cx, cy); }
    else if (cmd === 'Q') { const a = n(), b = n(); cx = n(); cy = n(); ctx.quadraticCurveTo(a, b, cx, cy); }
    else if (cmd === 'Z') { ctx.closePath(); }
  }
  ctx.fillStyle = color;
  ctx.fill('nonzero');
  ctx.restore();
  return shape.w * k;
}

// The approved favicon mark, same geometry as master.svg, drawn flat.
function drawMark(ctx, {x, y, size}) {
  const k = size / 1024;
  ctx.save();
  ctx.translate(x, y); ctx.scale(k, k); ctx.translate(512, 512);
  ctx.beginPath();
  ctx.moveTo(-416, -256); ctx.lineTo(416, -256); ctx.quadraticCurveTo(448, -256, 448, -224); ctx.lineTo(448, -128);
  ctx.arc(448, -64, 64, -Math.PI / 2, Math.PI / 2, true); ctx.lineTo(448, 256); ctx.lineTo(-64, 256); ctx.lineTo(-64, 64);
  ctx.lineTo(-192, 64); ctx.lineTo(-192, 256); ctx.lineTo(-448, 256); ctx.lineTo(-448, 0);
  ctx.arc(-448, -64, 64, Math.PI / 2, -Math.PI / 2, true); ctx.lineTo(-448, -224); ctx.quadraticCurveTo(-448, -256, -416, -256); ctx.closePath();
  ctx.fillStyle = C.ink; ctx.fill();
  ctx.fillStyle = C.gold; ctx.fillRect(-448, 128, 256, 128); ctx.fillRect(-64, 128, 512, 128);
  ctx.fillStyle = C.chip;
  for (const cx of [-384, -176, 32, 240]) ctx.fillRect(cx, -192, 160, 192);
  ctx.restore();
}

// 5 PAINT
export function render(ctx, {seed}, env) {
  const {width, height} = SIZE;
  ctx.fillStyle = C.paper; ctx.fillRect(0, 0, width, height);
  const paint = createPainter(ctx, env, {width, height, seed, paper: C.paper, tooth: 1024});
  const b = POSE.band;

  // Price band: a pale indigo glaze, soft so it sits behind the kit; it fades
  // out before x = 600 so the text column stays flat paper (relationship b).
  paint.wash([[b.left, b.top], [b.right, b.top + 6], [b.right - 8, b.bottom], [b.left + 10, b.bottom - 4]],
    {color: mix(C.indigo, C.paper, 0.25), density: 0.26, soft: 6, grain: 0.18, fade: [[b.left + 40, 0], [b.left - 20, 0]]});
  // Axis under the band in pencil, ticks every 64 px: an instrument, not a chart.
  const axisY = b.bottom + 22;
  paint.graphite([pressed([[b.left + 10, axisY], [(b.left + b.right) / 2, axisY + 1], [b.right, axisY]], 0.25, 0.55)], {color: C.soft, size: 2, bite: 0.5, opacity: 0.8});
  const ticks = [];
  for (let x = b.left + 26; x < b.right; x += 64) ticks.push(pressed([[x, axisY - 7], [x, axisY + 7]], 0.3, 0.5));
  paint.graphite(ticks, {color: C.soft, size: 1.6, bite: 0.5, opacity: 0.7});
  // The one observation: a vermilion tick through the band.
  // A median line in the band, as on the site's price-band figure.
  const mid = (b.top + b.bottom) / 2;
  paint.wash(handEdge([[b.left + 150, mid - 2], [b.left + 300, mid - 2], [b.left + 300, mid + 2], [b.left + 150, mid + 2]], seed, 'median', 0.2),
    {color: C.indigo, density: 0.9, pooling: 0.2, grain: 0.1});
  // The one observation: a square-ended vermilion bar through the band (not a needle).
  const o = POSE.observed;
  paint.wash(handEdge([[o - 4, b.top - 14], [o + 4, b.top - 14], [o + 4, b.bottom + 14], [o - 4, b.bottom + 14]], seed, 'observed', 0.3),
    {color: C.vermilion, density: 0.95, pooling: 0.5, poolColor: deepen(C.vermilion, 0.35), grain: 0.1, knockout: true});

  // Each stick: shadow first (the stick's gold edge then glazes onto it,
  // relationship a), then body, chips and contacts, back to front.
  for (const [key, pose] of [['back', POSE.back], ['front', POSE.front]]) {
    const shadow = place(SHADOW, pose);
    paint.wash(shadow, {color: C.slate, density: 0.62, soft: 7, grain: 0.2});
    const body = handEdge(place(STICK, pose), seed, `stick-${key}`, 0.8);
    paint.wash(body, {color: C.ink, density: key === 'front' ? 0.95 : 0.85, pooling: 0.8, rim: 6, poolColor: deepen(C.ink, 0.5), knockout: true, grain: 0.1,
      blooms: [{at: place([[60, -80]], pose)[0], radius: 90, strength: 0.28, lift: true}]});
    for (const [i, chip] of CHIPS.entries()) {
      paint.wash(handEdge(place(chip, pose), seed, `chip-${key}-${i}`, 0.5), {color: mix(C.chip, C.indigo, 0.25), density: 0.75, pooling: 0.4, grain: 0.12});
    }
    for (const [i, c] of CONTACTS.entries()) {
      paint.wash(handEdge(place(c, pose), seed, `gold-${key}-${i}`, 0.4), {color: C.gold, density: 0.95, pooling: 0.6, poolColor: deepen(C.gold, 0.4), grain: 0.15, knockout: true});
    }
    // One pencil line along the top edge only, on the lit side.
    paint.graphite([pressed(place([[-W / 2 + 6, -H - 1], [W / 2 - 6, -H - 2]], pose), 0.15, 0.5)], {color: C.ink, size: 1.6, bite: 0.6, opacity: 0.6});
  }

  // Lettering and mark last, flat and crisp: they are type, not paint.
  drawMark(ctx, {x: 64, y: 92, size: 148});
  fillShape(ctx, svgShape('wordmark.svg'), {x: 72, y: 262, height: 88, color: C.ink});
  fillShape(ctx, svgShape('tagline.svg'), {x: 74, y: 392, height: 38, color: C.ink});
  fillShape(ctx, svgShape('tagline-ja.svg'), {x: 74, y: 452, height: 26, color: C.soft});
  fillShape(ctx, svgShape('tagline-en.svg'), {x: 74, y: 496, height: 24, color: C.soft});
  // A hairline rule between name and taglines, as on the site.
  ctx.fillStyle = C.ink; ctx.fillRect(74, 368, 480, 2);

  // 6 CROPS
  return {crops: {
    contact: {x: 600, y: 360, width: 520, height: 160},   // gold edges on their shadows?
    observed: {x: 900, y: 120, width: 260, height: 180},  // the vermilion tick and the band
    type: {x: 40, y: 60, width: 560, height: 480},        // lettering crisp, paper flat
  }};
}

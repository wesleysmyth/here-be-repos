// Puts chart, letters and movers together as one SVG file: the points as a picture inside it, the letters as text with their font, the ship and the monsters as paths.
import { draw } from "./chart.js";
import { Quill, ROOF } from "./ink.js";
import { Stamps } from "./stamps.js";
import { FONTS, WIDTHS } from "./font.js";
import { voyageOf } from "./voyage.js";

export const PAPERS = {
  // paper, ink and a second ink
  parchment: [
    [243, 231, 203],
    [44, 29, 18],
    [157, 44, 31],
  ],
  night: [
    [18, 32, 45],
    [236, 225, 196],
    [227, 137, 107],
  ],
};
const ADDRESS = "wesleysmyth.github.io/here-be-repos";
const measure = (text, px, style) => {
  let wide = 0;
  for (const c of text) wide += WIDTHS[style][c] ?? 0.62;
  return wide * px;
};

// The colour of a tone from 0, the ink, to 255, the paper. In red it passes through the second ink.
function mix([back, front, second], tone, red) {
  const between = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return !red
    ? between(front, back, tone / 255)
    : tone <= ROOF
      ? between(front, second, tone / ROOF)
      : between(second, back, (tone - ROOF) / (255 - ROOF));
}

const table = new Uint32Array(256).map((_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
  return n;
});
function crc(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = table[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
async function deflate(bytes) {
  return new Uint8Array(
    await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer(),
  );
}
const TONES = 16; // sixteen from ink to paper, and as many in red
function pngOf({ w, h, px, red }, paper) {
  const step = 255 / (TONES - 1),
    colours = [];
  for (const second of [0, 1]) for (let t = 0; t < TONES; t++) colours.push(...mix(paper, t * step, second));
  return pack(w, h, (i) => Math.round(px[i] / step) + (red[i] ? TONES : 0), colours);
}
const veilOf = ({ w, h, px }) =>
  pack(
    w,
    h,
    (i) => px[i],
    new Array(768).fill(255),
    Array.from({ length: 256 }, (_, i) => i),
  ); // all of it white, and only how solid it is counts
async function pack(w, h, point, colours, veil) {
  const rows = new Uint8Array((w + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rows[y * (w + 1) + x + 1] = point(y * w + x);
  const number = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const chunk = (name, body) => {
    const inner = new Uint8Array(4 + body.length);
    inner.set([...name].map((c) => c.charCodeAt(0)));
    inner.set(body, 4);
    return [number(body.length), inner, number(crc(inner))];
  };
  const parts = [
    [137, 80, 78, 71, 13, 10, 26, 10],
    ...chunk("IHDR", [...number(w), ...number(h), 8, 3, 0, 0, 0]),
    ...chunk("PLTE", colours),
    ...(veil ? chunk("tRNS", veil) : []),
    ...chunk("IDAT", await deflate(rows)),
    ...chunk("IEND", []),
  ];
  const all = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
}
function base64(bytes) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
}

const SWAY = {
  // how each of them moves: the ship rolls, the serpent and the whale rise and sink, the kraken's arms lean
  ship: ["rotate(-2.2deg)", "rotate(2.2deg)", 3.1],
  serpent: ["translateY(0)", "translateY(-2.5px)", 2.3],
  whale: ["translateY(-1.5px)", "translateY(1px)", 3.7],
  kraken: ["skewX(-2.5deg)", "skewX(2.5deg)", 2.9],
};
const safe = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export async function svgOf(sheet, { w = 1660, h = 934, paper = "parchment", address = true, voyage = true } = {}) {
  // voyage: the chart uncovers itself when it is opened
  const colours = PAPERS[paper],
    strip = address ? Math.max(14, Math.round(Math.sqrt(w * h) * 0.0165)) : 0,
    map = draw(sheet, w, h - strip, measure);
  const css = (tone, red) =>
      "#" +
      mix(colours, tone, red)
        .map((v) => v.toString(16).padStart(2, "0"))
        .join(""),
    paperCss = css(255, 0),
    ink = css(0, 0),
    second = css(ROOF, 1);
  const texts = map.texts.map(
    (t) =>
      `<text x="${t.x}" y="${(t.y + t.px * 0.8).toFixed(1)}" font-size="${t.px}"${t.style === "title" ? ' class="t"' : t.below ? ' class="below"' : ""}>${safe(t.text)}</text>`,
  );
  if (strip)
    texts.push(
      `<text x="${w / 2}" y="${(h - strip * 0.42).toFixed(1)}" font-size="${(strip * 0.82).toFixed(1)}">${ADDRESS}</text>`,
    );
  const trip = voyage && map.voyage ? voyageOf(map, h, colours[0]) : null;
  const [ships, monsters] = [true, false].map((afloat) =>
    map.movers
      .filter((m) => (m.name === "ship") === afloat)
      .map((m) => {
        const quill = new Quill(css);
        Stamps[m.name](quill, m.x, m.y, m.size, m.u, m.bow);
        return `<g class="${m.name}" style="transform-origin:${m.x.toFixed(1)}px ${m.y.toFixed(1)}px">${quill}</g>`;
      })
      .join(""),
  );
  const sway = [...new Set(map.movers.map((m) => m.name))]
    .map((name) => {
      const [from, to, long] = SWAY[name];
      return `@keyframes ${name}{from{transform:${from}}to{transform:${to}}}.${name}{animation:${name} ${long}s ease-in-out infinite alternate}`;
    })
    .join("");
  const face = (data, weight) =>
    `@font-face{font-family:Chart;font-style:italic;font-weight:${weight};src:url(data:font/woff2;base64,${data})}`;
  const names = sheet.isles.map((i) => i.name).join(", "),
    label = safe(`An old sea chart of the repositories of ${sheet.title}: ${names}`);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}"><style>${face(FONTS.name, 400)}${face(FONTS.title, 700)}` +
    `text{font-family:Chart,Georgia,serif;font-style:italic;text-anchor:middle;fill:${ink}}.t{font-weight:700;fill:${second}}path{stroke-linecap:round;stroke-linejoin:round}${sway}${trip?.css ?? ""}@media(prefers-reduced-motion:reduce){*{animation:none!important}.fog{display:none}}</style>` +
    `<rect width="${w}" height="${h}" fill="${paperCss}"/><image width="${w}" height="${h - strip}" href="data:image/png;base64,${base64(await pngOf(map, colours))}"/><g transform="translate(.5 .5)">${monsters}</g>${texts.join("")}` +
    `${trip ? trip.years + trip.fog("data:image/png;base64," + base64(await veilOf(trip.moments))) : ""}<g transform="translate(.5 .5)">${trip ? trip.ship(ships) : ships}</g></svg>\n`
  );
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { inflateSync, crc32 } from "node:zlib";
import { svgOf } from "../src/svg.js";
import { draw } from "../src/chart.js";
import { WIDTHS } from "../src/font.js";

const isles = ["one", "two"].map((name, i) => ({
  key: "ann/" + name,
  name,
  land: 3,
  kind: "fire",
  town: 3 * i,
  year: 2024 + i,
  wreck: false,
  current: i === 1,
}));
const sheet = {
  seed: "ann",
  above: "The known waters of",
  title: "ann",
  below: "2 islands",
  warning: "here be dragons",
  isles,
  route: isles,
};
const picture = (svg) => Buffer.from(svg.match(/data:image\/png;base64,([^"]+)/)[1], "base64");

test("the picture inside is a sound PNG of the right size", async () => {
  const png = picture(await svgOf(sheet, { w: 800, h: 450 })),
    found = {};
  assert.equal(png.subarray(0, 8).toString("latin1"), "\x89PNG\r\n\x1a\n");
  for (let at = 8; at < png.length;) {
    const long = png.readUInt32BE(at),
      name = png.toString("latin1", at + 4, at + 8),
      body = png.subarray(at + 8, at + 8 + long);
    assert.equal(png.readUInt32BE(at + 8 + long), crc32(png.subarray(at + 4, at + 8 + long)), name);
    found[name] = body;
    at += 12 + long;
  }
  assert.deepEqual(Object.keys(found), ["IHDR", "PLTE", "IDAT", "IEND"]);
  const w = found.IHDR.readUInt32BE(0),
    h = found.IHDR.readUInt32BE(4),
    rows = inflateSync(found.IDAT);
  assert.equal(w, 800);
  assert.equal(rows.length, (w + 1) * h);
  assert.ok(rows.every((v) => v < found.PLTE.length / 3));
  assert.ok(rows.some((v) => v >= 16)); // red roofs
});

test("what comes from GitHub can't leave its place in the file", async () => {
  // a name with markup is not possible today, and must stay harmless if it ever is
  const evil = '"><script>alert(1)</script>&',
    svg = await svgOf(
      { ...sheet, title: evil, isles: isles.map((i) => ({ ...i, name: evil })), route: [] },
      { w: 800, h: 450 },
    );
  assert.ok(!svg.includes("<script") && !svg.includes('""'));
});

test("nothing is loaded from elsewhere, or GitHub would show a chart with holes", async () => {
  const svg = await svgOf(sheet);
  const sources = [...svg.matchAll(/(?:href="|url\()([^#].{4})/g)].map((m) => m[1]);
  assert.deepEqual(sources, ["data:", "data:", "data:", "data:"]); // two fonts, the picture and the fog
  assert.deepEqual([...new Set(svg.match(/https?:\/\/[^"\s<]+/g))], ["http://www.w3.org/2000/svg"]);
});

test("the ship and the monsters lie still for people who asked for less motion", async () => {
  assert.match(
    await svgOf(sheet),
    /prefers-reduced-motion:reduce\)\{\*\{animation:none!important\}\.fog\{display:none\}\}/,
  );
});

test("the night chart has other colours and the same coasts", async () => {
  const [day, night] = await Promise.all([svgOf(sheet), svgOf(sheet, { paper: "night" })]),
    rows = (svg) => {
      const png = picture(svg),
        at = png.indexOf("IDAT");
      return inflateSync(png.subarray(at + 4, at + 4 + png.readUInt32BE(at - 4)));
    };
  assert.notEqual(day, night);
  assert.deepEqual(rows(day), rows(night));
});

// The small picture of the fog: for each of its points the second in which the fog begins to lift there, and null where there never is any.
const fogOf = (svg) => {
  const [, x, y, wide, high, data] = svg.match(
      /<image display="none" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*href="data:image\/png;base64,([^"]+)"/,
    ),
    png = Buffer.from(data, "base64"),
    w = png.readUInt32BE(16),
    h = png.readUInt32BE(20),
    at = png.indexOf("IDAT");
  const rows = inflateSync(png.subarray(at + 4, at + 4 + png.readUInt32BE(at - 4))),
    slope = Number(svg.match(/<feFuncA type="linear" slope="([\d.]+)"/)[1]),
    [, to, dur] = svg.match(/attributeName="intercept" from="0" to="(-[\d.]+)" dur="([\d.]+)s"/).map(Number),
    points = [];
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const solid = (rows[j * (w + 1) + i + 1] / 255) * slope;
      points.push({
        x: +x + ((i + 0.5) / w) * wide,
        y: +y + ((j + 0.5) / h) * high,
        lifts: solid === 0 ? null : ((solid - 1) / -to) * dur,
      });
    }
  return { points, over: dur };
};
const longOf = (svg) => Number(svg.match(/animation:sail ([\d.]+)s/)[1]),
  onPaper = (sheet) =>
    draw(sheet, 1660, 914, (text, px, style) => [...text].reduce((sum, c) => sum + (WIDTHS[style][c] ?? 0.62), 0) * px);
test("the fog lies on the whole sea when the ship sets sail, and never on the title", async () => {
  // one hole in it, and the chart gives itself away
  const { points } = fogOf(await svgOf(sheet)),
    { plate, sea } = onPaper(sheet);
  assert.ok(points.length > 5000);
  for (const { x, y, lifts } of points) {
    assert.ok(x > sea[0] && y > sea[1] && x < sea[2] && y < sea[3]);
    if (x < plate[2] && y < plate[3]) assert.equal(lifts, null, `fog on the title at ${x}, ${y}`);
    else if (x > plate[2] + 25 || y > plate[3] + 25) assert.ok(lifts >= -0.05, `a hole at ${x}, ${y}: ${lifts}`);
  }
});
test("the fog lifts first where the ship comes in, and is gone soon after it has arrived", async () => {
  const svg = await svgOf(sheet),
    { points, over } = fogOf(svg),
    [x, y] = onPaper(sheet).voyage.way[0],
    long = longOf(svg);
  for (const p of points)
    if (p.lifts !== null && Math.hypot(p.x - x, p.y - y) < 100) assert.ok(p.lifts < 0.1, `${p.lifts} at the door`);
  assert.ok(points.some((p) => p.lifts > long / 2));
  assert.ok(over > long && over < long + 2, `${over} after a voyage of ${long}`);
  assert.ok(long >= 3 && long <= 10, `${long} seconds`);
});
test("who can't play the voyage sees the finished chart", async () => {
  // GitHub's app and most programs that make a PNG of it don't move anything
  const svg = await svgOf(sheet),
    css = svg.match(/<style>(.*?)<\/style>/s)[1],
    plain = css.replace(/@keyframes [^{]+\{(?:[^{}]*\{[^}]*\})*\}/g, "");
  assert.match(
    svg,
    /<g class="fog"><image display="none" [^>]*><set attributeName="display" to="inline" dur="[\d.]+s"\/><\/image><\/g>/,
  );
  assert.match(plain, /\.year\{opacity:0;/);
  assert.ok(!/\.(sail|below)\{[^}]*(transform:|opacity:)/.test(plain));
});
test("the years go by while it sails, one after the other", async () => {
  const many = Array.from({ length: 12 }, (_, i) => ({
    ...isles[0],
    key: "ann/" + i,
    name: "boat-" + i,
    year: 2010 + i - (i % 2),
    current: i === 11,
  }));
  const svg = await svgOf({ ...sheet, isles: many, route: [] }),
    long = longOf(svg);
  const years = [
    ...svg.matchAll(/class="year"[^>]*animation-delay:([\d.]+)s;animation-duration:([\d.]+)s">([^<]+)</g),
  ].map(([, from, lasts, text]) => ({ from: Number(from), to: Number(from) + Number(lasts), text }));
  assert.deepEqual(
    years.map((y) => y.text),
    [2010, 2012, 2014, 2016, 2018, 2020].map((year) => "anno " + year),
  );
  years.forEach(({ from }, k) =>
    assert.ok(Math.abs(from - (k ? years[k - 1].to : 0)) < 1e-9, `nothing is written there before ${years[k].text}`),
  );
  assert.ok(Math.abs(years.at(-1).to - long) < 1e-9);
});
test("the ship sails bow first, there and back", async () => {
  const many = {
      ...sheet,
      isles: Array.from({ length: 12 }, (_, i) => ({
        ...isles[0],
        key: "ann/" + i,
        name: "boat-" + i,
        current: i === 11,
      })),
      route: [],
    },
    { bow } = onPaper(many).movers.find((m) => m.name === "ship");
  const stations = [
      ...(await svgOf(many)).matchAll(/%\{transform:translate\((-?[\d.]+)px,(-?[\d.]+)px\) scaleX\((-?1)\)\}/g),
    ].map((m) => ({ x: Number(m[1]), heads: Number(m[3]) * bow })),
    headings = new Set();
  stations.slice(1).forEach(({ x, heads }, k) => {
    const go = x - stations[k].x;
    if (Math.abs(go) > 60 && heads === stations[k].heads) {
      assert.equal(heads, Math.sign(go), `from ${stations[k].x} to ${x}`);
      headings.add(heads);
    }
  });
  assert.equal(headings.size, 2);
});
test("an island is in sight soon after the ship has called there", async () => {
  // half an island looks like a mistake
  const map = onPaper(sheet),
    svg = await svgOf(sheet),
    { points } = fogOf(svg),
    long = longOf(svg);
  const miles = map.voyage.way.map((p, k, way) => (k ? Math.hypot(p[0] - way[k - 1][0], p[1] - way[k - 1][1]) : 0)),
    sum = (n) => miles.slice(0, n + 1).reduce((a, b) => a + b, 0),
    called = (sum(map.voyage.calls[0]) / sum(miles.length)) * long,
    [x1, y1, x2, y2] = map.isles[0].box;
  for (const { x, y, lifts } of points)
    if (x > x1 && x < x2 && y > y1 && y < y2)
      assert.ok(lifts < called + 1, `${lifts} for a ship that came at ${called}`);
});
test("a picture that has to stand still has no fog at all", async () => {
  const svg = await svgOf(sheet, { voyage: false });
  assert.ok(!/class="fog"|sail|anno/.test(svg));
  assert.deepEqual(picture(svg), picture(await svgOf(sheet)));
});

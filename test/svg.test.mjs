import { test } from "node:test";
import assert from "node:assert/strict";
import { inflateSync, crc32 } from "node:zlib";
import { svgOf } from "../src/svg.js";

const isles = ["one", "two"].map((name, i) => ({ key: "ann/" + name, name, land: 3, kind: "fire", town: 3 * i, wreck: false, current: i === 1 }));
const sheet = { seed: "ann", above: "The known waters of", title: "ann", below: "2 islands", warning: "here be dragons", isles, route: isles };
const picture = (svg) => Buffer.from(svg.match(/data:image\/png;base64,([^"]+)/)[1], "base64");

test("the picture inside is a sound PNG of the right size", async () => {
  const png = picture(await svgOf(sheet, { w: 800, h: 450 })), found = {};
  assert.equal(png.subarray(0, 8).toString("latin1"), "\x89PNG\r\n\x1a\n");
  for (let at = 8; at < png.length;) {
    const long = png.readUInt32BE(at), name = png.toString("latin1", at + 4, at + 8), body = png.subarray(at + 8, at + 8 + long);
    assert.equal(png.readUInt32BE(at + 8 + long), crc32(png.subarray(at + 4, at + 8 + long)), name);
    found[name] = body; at += 12 + long;
  }
  assert.deepEqual(Object.keys(found), ["IHDR", "PLTE", "IDAT", "IEND"]);
  const w = found.IHDR.readUInt32BE(0), h = found.IHDR.readUInt32BE(4), rows = inflateSync(found.IDAT);
  assert.equal(w, 800);
  assert.equal(rows.length, (w + 1) * h);
  assert.ok(rows.every((v) => v < found.PLTE.length / 3));
  assert.ok(rows.some((v) => v >= 16)); // red roofs
});

test("what comes from GitHub can't leave its place in the file", async () => { // a name with markup is not possible today, and must stay harmless if it ever is
  const evil = '"><script>alert(1)</script>&', svg = await svgOf({ ...sheet, title: evil, isles: isles.map((i) => ({ ...i, name: evil })), route: [] }, { w: 800, h: 450 });
  assert.ok(!svg.includes("<script") && !svg.includes('""'));
});

test("nothing is loaded from elsewhere, or GitHub would show a chart with holes", async () => {
  const svg = await svgOf(sheet);
  const sources = [...svg.matchAll(/(?:href="|url\()(.{5})/g)].map((m) => m[1]);
  assert.deepEqual(sources, ["data:", "data:", "data:"]); // two fonts and the picture
  assert.deepEqual([...new Set(svg.match(/https?:\/\/[^"\s<]+/g))], ["http://www.w3.org/2000/svg"]);
});

test("the ship and the monsters lie still for people who asked for less motion", async () => {
  assert.match(await svgOf(sheet), /prefers-reduced-motion:reduce\)\{g\{animation:none!important\}\}/);
});

test("the night chart has other colours and the same coasts", async () => {
  const [day, night] = await Promise.all([svgOf(sheet), svgOf(sheet, { paper: "night" })]), rows = (svg) => { const png = picture(svg), at = png.indexOf("IDAT"); return inflateSync(png.subarray(at + 4, at + 4 + png.readUInt32BE(at - 4))); };
  assert.notEqual(day, night);
  assert.deepEqual(rows(day), rows(night));
});

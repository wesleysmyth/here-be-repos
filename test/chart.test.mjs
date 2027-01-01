import { test } from "node:test";
import assert from "node:assert/strict";
import { hash, isleOf } from "../src/isle.js";
import { draw, linesOf } from "../src/chart.js";
import { LANDS } from "../src/stamps.js";
import { WIDTHS } from "../src/font.js";

const measure = (text, px, style) => [...text].reduce((sum, c) => sum + (WIDTHS[style][c] ?? 0.62), 0) * px;
const kinds = Object.keys(LANDS),
  W = 1660,
  H = 914;
const fleet = (n, more = () => ({})) => {
  const isles = Array.from({ length: n }, (_, i) => ({
    key: "ann/project-" + i,
    name: "project-" + i,
    land: 1 + ((i * 7) % 13),
    kind: kinds[i % kinds.length],
    town: i % 6,
    wreck: false,
    current: i === n - 1,
    ...more(i),
  }));
  return {
    seed: "ann",
    above: "The known waters of",
    title: "ann",
    below: `${n} islands`,
    warning: "here be dragons",
    isles,
    route: isles.filter((i) => !i.wreck).slice(-5),
  };
};
const apart = (a, b) => a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1];

test("a name always has the same coast", () => {
  // somebody who knows their islands wants to find them again in every later version
  const mark = (name) =>
    hash(
      isleOf(name)
        .coast.map((p) => p.map((v) => v.toFixed(2)).join())
        .join(" "),
    ) >>> 0;
  assert.deepEqual(["torvalds/linux", "nodejs/node", "a/b", "wesleysmyth/portolan.koplugin"].map(mark), MARKS);
});
const MARKS = [3772395561, 2899928480, 139964899, 869967808];

test("a long name breaks where a person would break it", () => {
  const lines = (name, room) => linesOf(name, (text) => text.length, room);
  assert.deepEqual(lines("short", 10), ["short"]);
  assert.deepEqual(lines("llama.cpp-deepseek-v4", 13), ["llama.cpp-", "deepseek-v4"]);
  assert.deepEqual(lines("wesleysmyth.github.io", 14), ["wesleysmyth.", "github.io"]);
  assert.deepEqual(lines("TouchBarSimulator", 10), ["TouchBar", "Simulator"]);
  assert.deepEqual(lines("suspense-experimental-github-demo", 16), ["suspense-", "experimental-", "github-demo"]); // three lines rather than half a word
  assert.deepEqual(lines("abcdefghijklmnop", 10), ["abcdefgh", "ijklmnop"]);
  const cut = lines("a".repeat(100), 10);
  assert.equal(cut.length, 2);
  assert.ok(cut.every((line) => line.length <= 10) && cut[1].endsWith("…"));
});

for (const n of [1, 2, 3, 5, 9, 14, 23, 40])
  test(`${n} of them find room, and no name lies on another, on a ship or outside the frame`, () => {
    const map = draw(
      fleet(n, (i) => ({ wreck: i % 7 === 3 })),
      W,
      H,
      measure,
    );
    const names = map.isles.map((i) => i.name),
      ship = map.movers.find((m) => m.name === "ship"),
      hull = [ship.x - ship.size * 1.5, ship.y - ship.size * 1.6, ship.x + ship.size * 1.5, ship.y + ship.size * 0.8];
    for (const [i, a] of names.entries()) {
      assert.ok(
        a[0] > map.margin * 0.7 &&
          a[1] > map.margin * 0.7 &&
          a[2] < W - map.margin * 0.7 &&
          a[3] < H - map.margin * 0.7,
        "outside: " + map.isles[i].isle.name,
      );
      assert.ok(apart(a, map.plate), "on the title: " + map.isles[i].isle.name);
      assert.ok(apart(a, hull), "under the ship: " + map.isles[i].isle.name);
      for (const b of names.slice(i + 1)) assert.ok(apart(a, b), "on another name: " + map.isles[i].isle.name);
    }
  });

test("a town stands on its island, not in the sea", () => {
  const map = draw(
    fleet(18, (i) => ({ town: 5, land: i === 4 ? 0.01 : 1 })),
    W,
    H,
    measure,
  ); // even where the repository is tiny
  assert.ok(
    map.isles[4].place.size > 10 * map.u,
    `a citadel of ${map.isles[4].place.size / map.u} on the smallest island`,
  ); // a famous one-file project gets land for its town
  for (const { place, box, isle } of map.isles)
    assert.ok(
      place.box[0] >= box[0] && place.box[2] <= box[2] && place.size > 4.5 * map.u,
      `${isle.name} ${place.size / map.u}`,
    );
});

test("the same chart twice is the same picture", () => {
  const a = draw(fleet(12), W, H, measure),
    b = draw(fleet(12), W, H, measure);
  assert.deepEqual(a.px, b.px);
  assert.deepEqual(a.texts, b.texts);
});

test("the dotted line stays on the water", () => {
  const map = draw(fleet(16), W, H, measure);
  assert.ok(map.dots.length > 10);
  for (const [x, y] of map.dots) for (const { loops } of map.isles) assert.ok(!within(loops[0], x, y));
});

for (const n of [1, 2, 5, 16, 23, 40])
  test(`the ship calls at every living island of ${n} in their order, keeps to the water and ends where it lies`, () => {
    const map = draw(
        fleet(n, (i) => ({ wreck: i % 7 === 3 })),
        W,
        H,
        measure,
      ),
      ship = map.movers.find((m) => m.name === "ship"),
      { way, calls } = map.voyage;
    assert.deepEqual(way.at(-1), [ship.x, ship.y]);
    assert.ok(
      way[0][0] < map.margin || way[0][1] < map.margin || way[0][0] > W - map.margin || way[0][1] > H - map.margin,
      "it comes from outside: " + way[0],
    );
    const living = map.isles.filter((i) => i.shape);
    assert.equal(calls.length, living.length);
    living.forEach((isle, k) => {
      const [x, y] = way[calls[k]],
        [x1, y1, x2, y2] = isle.box,
        near = 40 * map.u;
      assert.ok(
        x > x1 - near && x < x2 + near && y > y1 - near && y < y2 + near,
        `${isle.isle.name} is not where the ship calls`,
      );
      assert.ok(k === 0 || calls[k] > calls[k - 1]);
    });
    for (const [x, y] of way)
      for (const { loops, isle } of map.isles) assert.ok(!loops || !within(loops[0], x, y), "aground on " + isle.name);
  });
test("without a ship there is no voyage", () => {
  assert.equal(
    draw(
      fleet(8, () => ({ current: false })),
      W,
      H,
      measure,
    ).voyage,
    null,
  );
});
function within(loop, x, y) {
  let odd = false,
    p = loop.at(-1);
  for (const q of loop) {
    if (p[1] <= y !== q[1] <= y && x < p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0])) odd = !odd;
    p = q;
  }
  return odd;
}

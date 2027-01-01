import { test } from "node:test";
import assert from "node:assert/strict";
import { chartOf, kindOf, townOf } from "../src/repos.js";

const now = Date.parse("2027-01-01T00:00:00Z"),
  days = (n) => new Date(now - n * 864e5).toISOString();
const repo = (name, more = {}) => ({
  name,
  full_name: "ann/" + name,
  size: 100,
  stargazers_count: 0,
  language: "Go",
  created_at: days(900),
  pushed_at: days(10),
  open_issues_count: 0,
  ...more,
});
const chart = (list, more) => chartOf("ann", list, { now, ...more }),
  names = (sheet) => sheet.isles.map((i) => i.name);
const isle = (sheet, name) => sheet.isles.find((i) => i.name === name);

test("only somebody's own public work is on the chart", () => {
  const sheet = chart([repo("mine"), repo("fork", { fork: true }), repo("secret", { private: true }), repo("Ann")]);
  assert.deepEqual(names(sheet), ["mine"]); // "Ann" is the repository of the profile page itself, where the chart will be shown
  assert.deepEqual(names(chart([repo("mine"), repo(".github"), repo("site")], { home: "ann/Site" })), ["mine"]); // nor what only serves the account, nor where the Action itself pushes every night: the ship would never leave that place
  assert.equal(chart([repo("fork", { fork: true })]), null);
  assert.equal(chart([]), null);
});

test("the title doesn't claim to have counted more than it saw", () => {
  // GitHub was asked for the first thousand only
  assert.equal(chart([repo("a", { stargazers_count: 7 })]).below, "1 island · 7 stars");
  assert.equal(
    chart(Object.assign([repo("a", { stargazers_count: 7 })], { more: true })).below,
    "1+ islands · 7+ stars",
  );
});

test("a project somebody left behind is a wreck, a finished one that people like is not", () => {
  const sheet = chart([
    repo("now", { pushed_at: days(1) }),
    repo("left", { pushed_at: days(800) }),
    repo("liked", { pushed_at: days(3000), stargazers_count: 10 }),
    repo("closed", { archived: true, stargazers_count: 5000 }),
    repo("rest", { pushed_at: days(700) }),
  ]);
  assert.deepEqual(
    sheet.isles
      .filter((i) => i.wreck)
      .map((i) => i.name)
      .sort(),
    ["closed", "left"],
  );
});

test("the ship lies where the owner pushed last, and that place is never a wreck", () => {
  const sheet = chart([
    repo("old", { pushed_at: days(2000) }),
    repo("older", { pushed_at: days(3000) }),
    repo("closed", { pushed_at: days(5), archived: true }),
  ]);
  assert.equal(isle(sheet, "old").current, true);
  assert.equal(isle(sheet, "old").wreck, false);
  assert.equal(sheet.isles.filter((i) => i.current).length, 1);
});

test("a fleet of nothing but archived repositories is all wrecks and has no ship", () => {
  const sheet = chart([repo("a", { archived: true }), repo("b", { archived: true })]);
  assert.ok(sheet.isles.every((i) => i.wreck && !i.current));
  assert.deepEqual(sheet.route, []);
});

test("the voyage goes from the first repository to the newest", () => {
  const sheet = chart([
    repo("third", { created_at: days(1) }),
    repo("first", { created_at: days(90) }),
    repo("second", { created_at: days(50) }),
  ]);
  assert.deepEqual(names(sheet), ["first", "second", "third"]);
});

test("the dotted line follows the last five pushes and ends at the ship", () => {
  const sheet = chart([1, 2, 3, 4, 5, 6, 7].map((n) => repo("r" + n, { pushed_at: days(n) })));
  assert.deepEqual(
    sheet.route.map((i) => i.name),
    ["r5", "r4", "r3", "r2", "r1"],
  );
  assert.ok(sheet.route.at(-1).current && sheet.route.every((i) => sheet.isles.includes(i)));
});

test("of a large fleet the known and living repositories find room, and the title still counts all", () => {
  const many = Array.from({ length: 60 }, (_, n) => repo("small" + n, { pushed_at: days(100 + n) })),
    gone = Array.from({ length: 9 }, (_, n) => repo("gone" + n, { archived: true }));
  const sheet = chart([
    ...many,
    ...gone,
    repo("famous", { stargazers_count: 4000, pushed_at: days(1500) }),
    repo("newest", { pushed_at: days(0), size: 0 }),
  ]);
  assert.equal(sheet.isles.filter((i) => !i.wreck).length, 18);
  assert.equal(sheet.isles.filter((i) => i.wreck).length, 5);
  assert.ok(isle(sheet, "famous") && isle(sheet, "newest").current);
  assert.equal(sheet.below, "62 islands · 9 wrecks · 4,000 stars");
});

test("the title leaves out what there is none of", () => {
  assert.equal(chart([repo("one")]).below, "1 island");
  assert.equal(
    chart([repo("one", { stargazers_count: 1 }), repo("gone", { archived: true })]).below,
    "1 island · 1 wreck · 1 star",
  );
});

test("towns grow with each digit of the stars", () => {
  assert.deepEqual(
    [0, 1, 9, 10, 99, 100, 999, 1000, 9999, 10000, 400000].map(townOf),
    [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5],
  );
});

test("languages have their landscape, and an unknown one gets grass", () => {
  assert.deepEqual(
    [
      "TypeScript",
      "Jupyter Notebook",
      "C++",
      "Rust",
      "C#",
      "Visual Basic .NET",
      "Swift",
      "PHP",
      "Go",
      "Klingon",
      null,
    ].map(kindOf),
    ["woods", "desert", "rock", "fire", "pines", "pines", "alps", "prairie", "grass", "grass", "grass"],
  );
});

test("the serpent warns of issues only if there are any", () => {
  assert.equal(chart([repo("a")]).warning, "here be dragons");
  assert.equal(chart([repo("a", { open_issues_count: 3 })]).warning, "here be issues");
});

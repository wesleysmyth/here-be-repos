// Draws the pictures of the README and the page again. node docs/make.mjs
import { writeFileSync } from "node:fs";
import { reposOf } from "../src/github.js";
import { chartOf } from "../src/repos.js";
import { svgOf } from "../src/svg.js";

const save = (name, text) => writeFileSync(new URL(name, import.meta.url), text);
const sheet = chartOf("denoland", await reposOf("denoland", { token: process.env.GITHUB_TOKEN }));
save("sample.svg", await svgOf(sheet));
save("sample-dark.svg", await svgOf(sheet, { paper: "night" }));
const isles = [
  ["JavaScript", "woods"],
  ["Python", "desert"],
  ["C, C++", "rock"],
  ["Rust", "fire"],
  ["Java, C#", "pines"],
  ["Swift", "alps"],
  ["Ruby, PHP", "prairie"],
  ["Go and others", "grass"],
].map(([name, kind], i) => ({ key: "land/" + i, name, kind, land: 1, town: 0, wreck: false, current: false }));
save(
  "landscapes.svg",
  await svgOf(
    { seed: "lands", above: "What grows on", title: "languages", below: "8 landscapes", isles, route: [] },
    { w: 1660, h: 640, address: false },
  ),
);

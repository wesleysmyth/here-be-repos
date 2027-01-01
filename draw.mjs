#!/usr/bin/env node
// node draw.mjs LOGIN [night] > map.svg     GITHUB_TOKEN is used if it is set. Instead of a login it takes a .json file with the API's answer
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { reposOf } from "./src/github.js";
import { chartOf } from "./src/repos.js";
import { svgOf } from "./src/svg.js";

const [who, paper = "parchment"] = process.argv.slice(2);
if (!who) {
  console.error("usage: node draw.mjs LOGIN [parchment|night] > map.svg");
  process.exit(2);
}
try {
  const saved = who.endsWith(".json"),
    list = saved ? JSON.parse(readFileSync(who, "utf8")) : await reposOf(who, { token: process.env.GITHUB_TOKEN }),
    login = list[0]?.owner?.login || (saved ? basename(who, ".json") : who);
  const sheet = chartOf(login, list);
  if (!sheet) throw new Error(`${login} has no public repositories yet, apart from forks.`);
  process.stdout.write(await svgOf(sheet, { paper }));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

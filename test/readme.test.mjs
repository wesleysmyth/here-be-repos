import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { workflow, readmeLines } from "../src/snippets.js";

test("the README shows what the page and the Action hand out", () => {
  // people paste from either, and nobody would notice that one of them is old
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  assert.ok(readme.includes("```yaml\n" + workflow() + "```"));
  assert.ok(readme.includes("```html\n" + readmeLines("YOU") + "\n```"));
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { reposOf, Trouble } from "../src/github.js";

const answer = (status, body, headers = {}) => ({
  status,
  ok: status < 300,
  headers: new Headers(headers),
  json: async () => body,
});
const asked = (...answers) => {
  const calls = [];
  return {
    calls,
    get: async (url, options) => {
      calls.push({ url, ...options });
      return answers[Math.min(calls.length, answers.length) - 1];
    },
  };
};

test("a name that can't exist is not even asked for", async () => {
  // whatever is typed ends up in an address
  for (const name of ["", "a b", "../orgs", "x".repeat(40), "ann?x=1", "ann/boat", "ann#", "ann%2f"]) {
    const { calls, get } = asked(answer(200, []));
    await assert.rejects(reposOf(name, { get }), Trouble, name);
    assert.equal(calls.length, 0, name);
  }
});

test("names from GitHub's early days still count", async () => {
  // nobody could take "a-" or "a--b" today, but these accounts exist
  for (const name of ["a-", "a--b", "-a", "A_b"])
    assert.equal((await reposOf(name, asked(answer(200, [{ full_name: name + "/boat" }])))).length, 1, name);
});

test("a full page is followed by the next, up to the limit, and the list says if it was cut", async () => {
  const page = (from, n) =>
      answer(
        200,
        Array.from({ length: n }, (_, i) => ({ full_name: "ann/" + (from + i) })),
      ),
    two = asked(page(0, 100), page(100, 1)),
    many = asked(page(0, 100), page(100, 100), page(200, 100), page(300, 100));
  const whole = await reposOf("ann", two),
    cut = await reposOf("ann", { ...many, pages: 3 });
  assert.equal(whole.length, 101);
  assert.equal(whole.more, false);
  assert.match(two.calls[1].url, /page=2$/);
  assert.equal(cut.length, 300);
  assert.equal(cut.more, true);
});

test("a repository that comes twice is one island", async () => {
  // somebody pushed between two pages
  const first = Array.from({ length: 100 }, (_, i) => ({ full_name: "ann/" + i }));
  assert.equal(
    (await reposOf("ann", asked(answer(200, first), answer(200, [{ full_name: "ann/99" }, { full_name: "ann/100" }]))))
      .length,
    101,
  );
});

test("the token goes along only if there is one", async () => {
  const { calls, get } = asked(answer(200, []));
  await reposOf("ann", { get });
  await reposOf("ann", { get, token: "t" });
  assert.deepEqual(
    calls.map((c) => c.headers.authorization),
    [undefined, "Bearer t"],
  );
});

test("troubles come in words a visitor can use", async () => {
  await assert.rejects(reposOf("ann", asked(answer(404, {}))), /knows nobody called ann/);
  const soon = String(Math.floor(Date.now() / 1000) + 600);
  await assert.rejects(
    reposOf("ann", asked(answer(403, {}, { "x-ratelimit-remaining": "0", "x-ratelimit-reset": soon }))),
    /try again in (9|10|11) minutes/,
  );
  await assert.rejects(reposOf("ann", asked(answer(502, {}))), /error \(502\)/);
});

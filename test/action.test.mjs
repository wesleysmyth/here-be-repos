import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const sha = (kind, text) =>
  createHash("sha1")
    .update(`${kind} ${Buffer.byteLength(text)}\0${text}`)
    .digest("hex");
const TOKEN = "secret-token-of-the-test";
// A stand-in for GitHub with one repository in it, as far as the Action asks for it. `refuse` answers 403 to everything that writes.
async function hub({
  branches = {},
  refuse = false,
  rule = "",
  repos = [
    {
      name: "boat",
      full_name: "ann/boat",
      size: 9,
      stargazers_count: 12,
      language: "Go",
      created_at: "2026-01-01T00:00:00Z",
      pushed_at: "2026-12-30T00:00:00Z",
    },
  ],
} = {}) {
  const things = {},
    writes = [];
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const part of request) body += part;
    const { method, url } = request,
      data = body && JSON.parse(body),
      send = (status, value) => {
        response.writeHead(status, { "content-type": "application/json" });
        response.end(JSON.stringify(value));
      };
    assert.equal(request.headers.authorization, "Bearer " + TOKEN);
    if (method !== "GET") {
      if (refuse) return send(403, {});
      writes.push(method + " " + url);
    }
    const path = url.replace("/repos/ann/ann", "");
    if (url.startsWith("/users/ann/repos")) return send(200, repos);
    if (method === "GET" && path === "") return send(200, { default_branch: "main" });
    if (method === "GET" && path.startsWith("/git/ref/heads/")) {
      const commit = branches[path.slice(15)];
      return commit ? send(200, { object: { sha: commit } }) : send(404, {});
    }
    if (method === "GET" && path.startsWith("/git/trees/")) {
      const thing = things[path.slice(11)];
      return send(200, { tree: things[thing.tree].tree });
    }
    if (path === "/git/blobs") {
      const id = sha("blob", data.content);
      things[id] = data;
      return send(201, { sha: id });
    }
    if (path === "/git/trees") {
      const id = sha("tree", body);
      things[id] = { tree: data.tree };
      return send(201, { sha: id });
    }
    if (path === "/git/commits") {
      const id = sha("commit", body + writes.length);
      things[id] = data;
      return send(201, { sha: id });
    }
    if (method === "POST" && path === "/git/refs") {
      branches[data.ref.replace("refs/heads/", "")] = data.sha;
      return send(201, {});
    }
    if (method === "PATCH" && rule) return send(422, { message: rule });
    if (method === "PATCH") {
      assert.equal(data.force, true);
      branches[path.slice(16)] = data.sha;
      return send(200, {});
    }
    send(500, {});
  }).listen(0, "127.0.0.1");
  await new Promise((ready) => server.once("listening", ready));
  const run = async (inputs = {}) => {
    const folder = mkdtempSync(join(tmpdir(), "repos-")),
      summary = join(folder, "summary.md");
    writeFileSync(summary, "");
    const child = spawn(process.execPath, [fileURLToPath(new URL("../src/action.js", import.meta.url))], {
      env: {
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`,
        GITHUB_REPOSITORY: "ann/ann",
        GITHUB_STEP_SUMMARY: summary,
        INPUT_USER: "ann",
        INPUT_BRANCH: "map",
        INPUT_TOKEN: TOKEN,
        ...inputs,
      },
    });
    let said = "";
    child.stdout.on("data", (d) => {
      said += d;
    });
    child.stderr.on("data", (d) => {
      said += d;
    });
    const code = await new Promise((done) => child.on("close", done));
    const written = readFileSync(summary, "utf8");
    rmSync(folder, { recursive: true });
    assert.ok(!said.includes(TOKEN) && !written.includes(TOKEN));
    return { code, said, summary: written };
  };
  return { run, branches, things, writes, repos, close: () => server.close() };
}

test("it draws both charts into a branch of their own, and says what to paste", async () => {
  const github = await hub();
  try {
    const first = await github.run();
    assert.equal(first.code, 0, first.said);
    const commit = github.things[github.branches.map],
      files = github.things[commit.tree].tree;
    assert.deepEqual(commit.parents, []); // always a single commit: a chart for each night of a year would be a hundred megabytes of history
    assert.deepEqual(
      files.map((f) => f.path),
      ["map.svg", "map-dark.svg"],
    );
    for (const file of files) assert.match(github.things[file.sha].content, /^<svg .*boat.*<\/svg>\n$/s);
    assert.match(first.summary, /<a href="https:\/\/wesleysmyth\.github\.io\/here-be-repos\/\?user=ann">/);
    assert.match(first.summary, /src="https:\/\/raw\.githubusercontent\.com\/ann\/ann\/map\/map\.svg"/);
  } finally {
    github.close();
  }
});

test("the voyage is on, and can be switched off", async () => {
  const github = await hub(),
    latest = () => github.things[github.things[github.things[github.branches.map].tree].tree[0].sha].content;
  try {
    assert.equal((await github.run()).code, 0);
    assert.match(latest(), /class="fog"/);
    assert.equal((await github.run({ INPUT_VOYAGE: "false" })).code, 0);
    assert.doesNotMatch(latest(), /class="fog"/);
  } finally {
    github.close();
  }
});

test("a night without news writes nothing, a new star replaces the commit", async () => {
  const github = await hub();
  try {
    await github.run();
    const before = github.branches.map,
      writes = github.writes.length,
      second = await github.run();
    assert.match(second.said, /Nothing has changed/);
    assert.equal(github.writes.length, writes);
    github.repos[0].stargazers_count = 13;
    assert.equal((await github.run()).code, 0);
    assert.notEqual(github.branches.map, before);
    assert.deepEqual(github.things[github.branches.map].parents, []);
  } finally {
    github.close();
  }
});

test("if GitHub refuses, its own words are passed on", async () => {
  // "422" alone helps nobody
  const github = await hub({ rule: "Cannot force-push to this branch" });
  try {
    await github.run();
    github.repos[0].stargazers_count = 13;
    const { code, said } = await github.run();
    assert.equal(code, 1);
    assert.match(said, /^::error::GitHub answered 422 .*Cannot force-push to this branch/m);
  } finally {
    github.close();
  }
});

test("it never touches a branch with somebody's work in it", async () => {
  // it replaces the whole branch, so a wrong name would cost them that work
  const github = await hub({ branches: { main: "m1", docs: "d1", folder: "f1" } });
  try {
    github.things.d1 = { tree: "t1" };
    github.things.t1 = {
      tree: [
        { path: "map.svg", type: "blob", sha: "x" },
        { path: "thesis\n::set-env::.md", type: "blob", sha: "y" },
      ],
    };
    github.things.f1 = { tree: "t2" };
    github.things.t2 = { tree: [{ path: "map.svg", type: "tree", sha: "z" }] };
    const main = await github.run({ INPUT_BRANCH: "main" }),
      docs = await github.run({ INPUT_BRANCH: "docs" }),
      folder = await github.run({ INPUT_BRANCH: "folder" }),
      odd = await github.run({ INPUT_BRANCH: "../main" });
    assert.equal(main.code, 1);
    assert.match(main.said, /main branch of ann\/ann/);
    assert.equal(docs.code, 1);
    assert.match(docs.said, /^::error::[^\n]*holds other files, such as thesis%0A::set-env::\.md[^\n]*\n$/);
    assert.equal(folder.code, 1);
    assert.match(folder.said, /holds other files/);
    assert.equal(odd.code, 1);
    assert.deepEqual(github.writes, []);
    assert.deepEqual(github.branches, { main: "m1", docs: "d1", folder: "f1" });
  } finally {
    github.close();
  }
});

test("without the right to write it says which line is missing", async () => {
  const github = await hub({ refuse: true });
  try {
    const { code, said } = await github.run();
    assert.equal(code, 1);
    assert.match(said, /::error::.*permissions: contents: write/);
  } finally {
    github.close();
  }
});

test("somebody without repositories gets a sentence, not a stack trace", async () => {
  const github = await hub({ repos: [] });
  try {
    const { code, said } = await github.run();
    assert.equal(code, 1);
    assert.match(said, /^::error::ann has no public repositories yet/);
  } finally {
    github.close();
  }
});

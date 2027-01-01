// The GitHub Action. Draws the chart for light and for dark pages and keeps both files in a branch of their own. That branch always has a single commit, so your repository doesn't grow.
import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";
import { reposOf, Trouble } from "./github.js";
import { chartOf } from "./repos.js";
import { svgOf } from "./svg.js";
import { readmeLines } from "./snippets.js";

const { env } = process,
  input = (name) => (env["INPUT_" + name.toUpperCase()] || "").trim();
const api = env.GITHUB_API_URL || "https://api.github.com",
  home = env.GITHUB_REPOSITORY,
  token = input("token"),
  branch = input("branch") || "map",
  user = input("user") || home.split("/")[0],
  voyage = input("voyage") !== "false";

async function ask(method, path, body) {
  // null if there is no such thing
  const answer = await fetch(`${api}/repos/${home}${path}`, {
    method,
    signal: AbortSignal.timeout(30000),
    headers: { accept: "application/vnd.github+json", authorization: "Bearer " + token },
    ...(body && { body: JSON.stringify(body) }),
  });
  if (answer.status === 404 && method === "GET") return null;
  if (answer.status === 403)
    throw new Trouble(
      `GitHub does not let this workflow write to ${home}. Does it have "permissions: contents: write"?`,
    );
  if (!answer.ok)
    throw new Trouble(
      `GitHub answered ${answer.status} to ${method} ${path}: ${(await answer.json().catch(() => ({}))).message || "no reason given"}`,
    );
  return answer.json();
}
const blobOf = (text) => {
  const bytes = Buffer.from(text);
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}; // the name git gives to a file with this content

try {
  if (!/^[\w][\w./-]*$/.test(branch) || branch.includes(".."))
    throw new Trouble(`"${branch}" can't be the name of a branch.`);
  const sheet = chartOf(user, await reposOf(user, { token, api }), { home });
  if (!sheet) throw new Trouble(`${user} has no public repositories yet, apart from forks.`);
  const files = {
    "map.svg": await svgOf(sheet, { paper: "parchment", voyage }),
    "map-dark.svg": await svgOf(sheet, { paper: "night", voyage }),
  };

  // The branch is replaced as a whole, so it must be ours: not the main one, and with no other files in it.
  if (branch === (await ask("GET", "")).default_branch)
    throw new Trouble(`"${branch}" is the main branch of ${home}. The pictures need a branch of their own.`);
  const ref = await ask("GET", `/git/ref/heads/${branch}`),
    there = ref ? (await ask("GET", `/git/trees/${ref.object.sha}`)).tree : [];
  const foreign = there.find((file) => file.type !== "blob" || !Object.hasOwn(files, file.path));
  if (foreign)
    throw new Trouble(
      `The branch "${branch}" holds other files, such as ${foreign.path}. Please choose another name for the branch.`,
    );

  if (
    ref &&
    Object.entries(files).every(([path, text]) => there.some((file) => file.path === path && file.sha === blobOf(text)))
  )
    console.log("Nothing has changed since the last time.");
  else {
    const tree = [];
    for (const [path, text] of Object.entries(files))
      tree.push({
        path,
        mode: "100644",
        type: "blob",
        sha: (await ask("POST", "/git/blobs", { content: text, encoding: "utf-8" })).sha,
      });
    const commit = await ask("POST", "/git/commits", {
      message: `The known waters of ${user}`,
      tree: (await ask("POST", "/git/trees", { tree })).sha,
      parents: [],
    });
    if (ref) await ask("PATCH", `/git/refs/heads/${branch}`, { sha: commit.sha, force: true });
    else await ask("POST", "/git/refs", { ref: `refs/heads/${branch}`, sha: commit.sha });
    console.log(`Drew ${sheet.isles.length} of ${sheet.below}.`);
  }
  if (env.GITHUB_STEP_SUMMARY)
    appendFileSync(
      env.GITHUB_STEP_SUMMARY,
      `Your chart is in the branch \`${branch}\`. These lines show it in a README:\n\n\`\`\`html\n${readmeLines(user, home, branch)}\n\`\`\`\n`,
    );
} catch (error) {
  if (!(error instanceof Trouble)) throw error;
  console.log("::error::" + error.message.replace(/[%\r\n]/g, encodeURIComponent)); // or a file name with a line break in it could give orders to the runner
  process.exitCode = 1;
}

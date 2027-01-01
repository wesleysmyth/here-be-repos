// Asks GitHub for the public repositories of an account. Works in a browser and in Node, with or without a token.
export class Trouble extends Error {} // something to tell the reader in these words
export async function reposOf(login, { token = "", pages = 10, get = fetch, api = "https://api.github.com" } = {}) {
  if (!/^[\w-]{1,39}$/.test(login)) throw new Trouble("A name on GitHub has only letters, digits and hyphens.");
  let more = false;
  const list = new Map(); // by name, for a push meanwhile moves the list on, and a repository may come twice
  for (let page = 1; page === 1 || more; page++) {
    const answer = await get(`${api}/users/${login}/repos?type=owner&sort=pushed&per_page=100&page=${page}`, {
      signal: AbortSignal.timeout(30000),
      headers: { accept: "application/vnd.github+json", ...(token && { authorization: "Bearer " + token }) },
    });
    if (answer.status === 404) throw new Trouble(`GitHub knows nobody called ${login}.`);
    if ((answer.status === 403 || answer.status === 429) && answer.headers.get("x-ratelimit-remaining") === "0") {
      const minutes = Math.max(1, Math.ceil((answer.headers.get("x-ratelimit-reset") * 1000 - Date.now()) / 60000));
      throw new Trouble(
        `GitHub answers only sixty questions an hour for each network. Please try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      );
    }
    if (!answer.ok) throw new Trouble(`GitHub answered with an error (${answer.status}). Please try again later.`);
    const some = await answer.json();
    for (const repo of some) list.set(repo.full_name, repo);
    more = some.length === 100;
    if (page === pages) break;
  }
  return Object.assign([...list.values()], { more }); // more: there are others, which nobody asked for
}

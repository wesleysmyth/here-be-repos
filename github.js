// Asks GitHub for the public repositories of an account. Works in a browser and in Node, with or without a token.
export class Trouble extends Error {} // something to tell the reader in these words
export async function reposOf(login, { token = "", pages = 10, get = fetch, api = "https://api.github.com" } = {}) {
  if (!/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(login)) throw new Trouble("That is not a name GitHub would allow.");
  const list = new Map(); // by name, for a push meanwhile moves the list on, and a repository may come twice
  for (let page = 1; page <= pages; page++) {
    const answer = await get(`${api}/users/${login}/repos?type=owner&sort=pushed&per_page=100&page=${page}`, { signal: AbortSignal.timeout(30000), headers: { accept: "application/vnd.github+json", ...(token && { authorization: "Bearer " + token }) } });
    if (answer.status === 404) throw new Trouble(`GitHub knows nobody called ${login}.`);
    if ((answer.status === 403 || answer.status === 429) && answer.headers.get("x-ratelimit-remaining") === "0") {
      const minutes = Math.max(1, Math.ceil((answer.headers.get("x-ratelimit-reset") * 1000 - Date.now()) / 60000));
      throw new Trouble(`GitHub answers only sixty questions an hour for each network. Please try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`);
    }
    if (!answer.ok) throw new Trouble(`GitHub answered with an error (${answer.status}). Please try again later.`);
    const some = await answer.json();
    for (const repo of some) list.set(repo.full_name, repo);
    if (some.length < 100) break;
  }
  return [...list.values()];
}

// The web page: a name goes in, a chart comes out, and the steps to put it on a profile.
import { reposOf, Trouble } from "./github.js";
import { chartOf } from "./repos.js";
import { svgOf } from "./svg.js";
import { workflow, readmeLines } from "./snippets.js";

const $ = (id) => document.getElementById(id),
  W = 1660,
  H = 934;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches,
  picture = (voyage) => svgOf(sheet, { w: W, h: H, paper: night ? "night" : "parchment", voyage: voyage && !still }),
  addressOf = (svg) => URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
let sheet = null,
  night = matchMedia("(prefers-color-scheme: dark)").matches,
  shown = "",
  turn = 0;
const say = (text) => {
  $("said").textContent = text;
};
// The clock of the chart runs from the moment it is loaded, seen or not. So it waits until the page has been drawn, which in a tab in the background is when somebody comes to look.
const seen = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));

async function show(voyage) {
  const mine = ++turn,
    svg = await picture(voyage);
  if (voyage && !still) await seen();
  if (mine !== turn) return; // somebody asked for another one meanwhile
  const old = shown;
  shown = addressOf(svg);
  $("map").src = shown;
  $("map").alt = `The repositories of ${sheet.title} as an old sea chart: ${sheet.isles.map((i) => i.name).join(", ")}`;
  $("paper").textContent = night ? "Day" : "Night";
  if (old) URL.revokeObjectURL(old);
}
async function drawFor(login) {
  say(`Asking GitHub for the repositories of ${login} …`);
  $("ask").querySelector("button").disabled = true;
  try {
    const list = await reposOf(login),
      name = list[0]?.owner?.login || login,
      found = chartOf(name, list);
    if (!found) {
      say(`${name} has no public repositories yet, apart from forks. An empty sea is hard to draw.`);
      return;
    }
    sheet = found;
    await show(true);
    say("");
    // GitHub shows a person's profile from the repository of the same name, and an organisation's from the folder "profile" in ".github".
    const club = list[0].owner.type === "Organization",
      place = club ? ".github" : name,
      home = `${name}/${place}`,
      there = list.find((r) => r.full_name.toLowerCase() === home.toLowerCase());
    $("lines").textContent = readmeLines(name, home);
    $("workflow").href =
      `https://github.com/${home}/new/${there?.default_branch || "main"}?filename=.github/workflows/map.yml&value=${encodeURIComponent(workflow())}`;
    $("workflow").textContent = `Add the workflow to ${home}`;
    $("create").href = `https://github.com/new?name=${place}&owner=${name}`;
    $("missing").hidden = !!there;
    $("file").textContent = club ? "profile/README.md" : "README.md";
    $("tools").hidden = $("profile").hidden = false;
    document.title = `The known waters of ${name}`;
  } catch (error) {
    say(error instanceof Trouble ? error.message : "That did not work. Is there a connection to GitHub?");
    if (!(error instanceof Trouble)) console.error(error);
  } finally {
    $("ask").querySelector("button").disabled = false;
  }
}
function save(url, kind) {
  Object.assign(document.createElement("a"), { href: url, download: `${sheet.title}-map.${kind}` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
async function copy(button, text) {
  const before = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied";
  } catch {
    button.textContent = "Please copy by hand";
  }
  setTimeout(() => {
    button.textContent = before;
  }, 1800);
}

$("ask").addEventListener("submit", (event) => {
  event.preventDefault();
  const login = $("user")
    .value.trim()
    .replace(/^@|^https?:\/\/github\.com\//gi, "")
    .replace(/\/.*$/, "");
  history.pushState(null, "", "?user=" + encodeURIComponent(login));
  drawFor(login);
});
$("again").hidden = still;
$("again").addEventListener("click", () => show(true));
$("paper").addEventListener("click", () => {
  night = !night;
  show(false);
});
$("svg").addEventListener("click", async () => save(addressOf(await picture(true)), "svg"));
$("png").addEventListener("click", async () => {
  const finished = new Image(W, H),
    canvas = Object.assign(document.createElement("canvas"), { width: W, height: H }),
    url = addressOf(await picture(false)); // or the fog would be on it
  finished.src = url;
  await finished.decode();
  canvas.getContext("2d").drawImage(finished, 0, 0, W, H);
  URL.revokeObjectURL(url);
  save(URL.createObjectURL(await new Promise((done) => canvas.toBlob(done))), "png");
});
$("link").addEventListener("click", () =>
  copy($("link"), `https://wesleysmyth.github.io/here-be-repos/?user=${sheet.title}`),
);
$("copy").addEventListener("click", () => copy($("copy"), $("lines").textContent));
// Whoever comes by a link sees somebody's chart and wants their own next, so the field stays empty for them.
function fromAddress() {
  const login = new URLSearchParams(location.search).get("user");
  if (login) drawFor(login.trim());
}
addEventListener("popstate", fromAddress);
fromAddress();

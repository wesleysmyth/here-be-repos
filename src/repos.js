// Turns the list of somebody's repositories, as GitHub's REST API gives it, into what the chart wants to know.
const YEAR = 365.25 * 864e5;
const LANDSCAPES = {
  // the languages that grow on it. What is not listed gets grass
  woods:
    "JavaScript, TypeScript, HTML, CSS, SCSS, Sass, Less, Vue, Svelte, Astro, CoffeeScript, EJS, Handlebars, Pug, MDX",
  desert: "Python, Jupyter Notebook, R, Julia, MATLAB, Cython, Mojo, SAS, Stata, Wolfram Language",
  rock: "C, C++, Assembly, Zig, Fortran, Ada, Cuda, D, Odin, Nim, V, VHDL, Verilog, SystemVerilog",
  fire: "Rust, WebAssembly, OCaml, Haskell, Elm, PureScript, Gleam, ReScript, F#, Lean, Rocq Prover, Agda, Idris",
  pines: "Java, Kotlin, Scala, Groovy, Clojure, C#, Visual Basic .NET, PowerShell, Gradle",
  alps: "Swift, Objective-C, Objective-C++, Dart, GDScript, GLSL, HLSL, ShaderLab, Metal, WGSL",
  prairie: "Ruby, PHP, Perl, Elixir, Erlang, Crystal, Raku, Hack, Blade, Twig, Tcl",
};
const KIND = new Map(
  Object.entries(LANDSCAPES).flatMap(([kind, languages]) => languages.split(", ").map((language) => [language, kind])),
);
export const kindOf = (language) => KIND.get(language) || "grass";
// The more stars, the larger the town: a tent, a hamlet, a town, a town with a wall, a citadel.
export const townOf = (stars) => (stars > 0 ? Math.min(5, String(stars).length) : 0);

// `most` islands and `sunken` wrecks find room. now: a time in milliseconds. home: the repository that shows the chart, if it is none of the usual ones.
export function chartOf(login, list, { now = Date.now(), most = 18, sunken = 5, home = "" } = {}) {
  const serving = [`${login}/${login}`, `${login}/.github`, home].map((name) => name.toLowerCase());
  const own = list
    .filter((r) => !r.fork && !r.private && !serving.includes(`${login}/${r.name}`.toLowerCase()))
    .map((r) => {
      const pushed = Date.parse(r.pushed_at || r.created_at),
        stars = r.stargazers_count || 0,
        town = townOf(stars);
      return {
        key: r.full_name || login + "/" + r.name,
        name: r.name,
        land: Math.max(1, r.size || 0) ** 0.35,
        kind: kindOf(r.language),
        town,
        stars,
        pushed,
        made: Date.parse(r.created_at),
        year: new Date(r.created_at).getUTCFullYear(),
        issues: r.open_issues_count || 0,
        away: Math.max(0, now - pushed) / YEAR,
        archived: !!r.archived,
      };
    });
  if (own.length === 0) return null;
  const newest = (a, b) => b.pushed - a.pushed || (a.name < b.name ? -1 : 1),
    live = own.filter((r) => !r.archived).sort(newest),
    here = live[0];
  // A wreck: archived, or nobody came for two years and hardly anybody lives there. Where the owner was last is never one.
  const wrecks = new Set(own.filter((r) => r !== here && (r.archived || (r.away > 2 && r.stars < 10))));
  const worth = (r) => 1.5 * Math.log2(r.stars + 1) + 1.5 * Math.log2(r.land) - 2 * Math.min(4, r.away),
    best = (a, b) => worth(b) - worth(a) || newest(a, b);
  const shown = [here, ...own.filter((r) => r !== here && !wrecks.has(r)).sort(best)].filter(Boolean).slice(0, most),
    sunk = [...wrecks].sort(best).slice(0, sunken);
  const isles = [...shown, ...sunk]
    .sort((a, b) => a.made - b.made || (a.name < b.name ? -1 : 1))
    .map((r) => ({ ...r, wreck: wrecks.has(r), current: r === here }));
  const route = isles
      .filter((r) => !r.wreck)
      .sort(newest)
      .slice(0, 5)
      .reverse(),
    stars = own.reduce((sum, r) => sum + r.stars, 0),
    islands = own.length - wrecks.size;
  const count = (n, one) =>
    n.toLocaleString("en-US") + (list.more ? "+ " : " ") + one + (n === 1 && !list.more ? "" : "s");
  const below = [
    islands && count(islands, "island"),
    wrecks.size && count(wrecks.size, "wreck"),
    stars && count(stars, "star"),
  ]
    .filter(Boolean)
    .join(" · ");
  return {
    seed: login,
    above: "The known waters of",
    title: login,
    below,
    warning: own.some((r) => r.issues) ? "here be issues" : "here be dragons",
    isles,
    route,
  };
}

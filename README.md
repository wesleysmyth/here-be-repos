# Here be repos

**Your GitHub repositories as an old sea chart, for your profile page.**

<a href="https://wesleysmyth.github.io/here-be-repos/?user=denoland">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/sample-dark.svg">
    <img alt="The repositories of Deno as an old sea chart: islands with walled towns and a citadel, volcanoes, five wrecks, a ship at the end of a dotted line, a whale, a kraken, and a serpent with the words 'here be issues'" src="docs/sample.svg">
  </picture>
</a>

Every repository is an island. Stars build towns on it, your ship lies where you pushed last, and the projects you left behind are shipwrecks. This one shows the waters of [Deno](https://github.com/denoland).

**[Draw yours in the browser.](https://wesleysmyth.github.io/here-be-repos/)** Type a GitHub name, that is all. No login.

## Put it on your profile

**1.** In the repository that has your own name (`YOU/YOU`), add the file `.github/workflows/map.yml`. The page above has a link that opens it filled in.

```yaml
name: Here be repos
on:
  schedule:
    - cron: "23 4 * * *" # every night
  workflow_dispatch:
  push:
    paths: [.github/workflows/map.yml]
permissions:
  contents: write # for the branch "map", which holds the two pictures
jobs:
  map:
    runs-on: ubuntu-latest
    steps:
      - uses: wesleysmyth/here-be-repos@v1
```

**2.** When it has run, put these lines into your README, with your name for `YOU`:

```html
<a href="https://wesleysmyth.github.io/here-be-repos/?user=YOU">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YOU/YOU/map/map-dark.svg">
    <img alt="My repositories as an old sea chart" src="https://raw.githubusercontent.com/YOU/YOU/map/map.svg">
  </picture>
</a>
```

The Action is on the [GitHub Marketplace](https://github.com/marketplace/actions/here-be-repos). It draws the chart again every night, in your own repository. The two pictures lie in a branch of their own that always has a single commit, so your repository doesn't grow. The Action refuses to write to your main branch, or to a branch with anything else in it.

## How to read it

| On the chart | On GitHub |
|---|---|
| Island | A repository. Its coast comes from its name, so it looks the same every time. The larger the repository, the more land |
| Tent, hamlet, town, town with a wall, citadel | 1, 10, 100, 1,000, 10,000 stars and more |
| Fog | It lifts when the chart opens, while the ship sails past your islands in the order in which you founded them |
| Ship | Where you pushed last. The dotted line is its way there, over your last five repositories |
| Wreck | Archived, or no push for two years and fewer than ten stars |
| Landscape | The main language, see below |
| Order | Your first repository is at the top left. From there it goes back and forth, row by row, to the newest |
| "here be issues" | There are open ones, somewhere. GitHub counts pull requests, too |

![Eight islands, one for each landscape: woods for JavaScript and TypeScript, desert for Python, rock for C and C++, volcanoes for Rust, pines for Java and C#, high mountains for Swift, cactus for Ruby and PHP, and grass for Go and everything else](docs/landscapes.svg)

## Good to know

- Only public repositories of your own are on the chart. Forks are left out, and so are the repositories that only serve your account: `YOU/YOU`, `.github`, and the one the Action runs in.
- There is room for 18 islands and 5 wrecks. If you have more, stars, size and recent work decide. The title counts all of them. With more than 1,000 repositories it counts the 1,000 you pushed to last, and says so with a plus.
- Organisations work as well. GitHub shows their profile from the file `profile/README.md` in the repository `.github`, so the workflow goes there, and in the two addresses of the pictures the second `YOU` is `.github`. The page above fills that in, too.
- GitHub switches scheduled workflows off when nothing has happened in a public repository for 60 days. If your chart stands still, switch it on again on the *Actions* tab.
- The voyage takes 3 to 10 seconds. In most browsers it begins when the page loads, so put the chart near the top. Whoever scrolls down later finds the finished chart. At the end the ship rocks a little and the monsters breathe. For people whose system asks for less motion there is no fog and everything lies still, and where a picture can't move, the finished chart shows.
- `v1` moves along with new versions. If you would rather decide yourself, name a commit instead of it.
- Inputs of the Action: `user` (without it, the owner of the repository), `branch` (without it, `map`) and `voyage`. With `voyage: false` there is no fog, and the finished chart is there at once.
- On the command line: `node draw.mjs YOU > map.svg`, or `node draw.mjs YOU night > map-dark.svg`.

## How it works

Plain JavaScript without any packages or build step. The page, the Action and the command line run the same files, which are in [`src`](src).

- `isle.js` seeds dice with the name, makes a landscape of noise and lets the sea fill it up. Marching squares find the coast.
- `layout.js` puts the islands in rows, then pushes them apart until nothing overlaps.
- `chart.js` and `stamps.js` draw: ripples along the shores, mountains, towns, and the way of the ship, which sails around islands and names.
- `voyage.js` lays the fog and works out when each part of it lifts: as soon as the news of the ship can have got there.
- `svg.js` packs it all into one file: the drawing as a small PNG with 32 colours, the names as text with their font, and the things that move as paths.
- `repos.js` decides what is an island, a wreck or a citadel. If you see it differently, start there.

`node --test` runs the tests.

The pen comes from [Portolan](https://github.com/wesleysmyth/portolan.koplugin), which draws the books you have read, on an e-reader or [in the browser](https://wesleysmyth.github.io/portolan.koplugin/).

Licence: [MIT](LICENSE). The font is Noto Serif, under the [SIL Open Font License](fonts/LICENSE).

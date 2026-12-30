// What people paste: the workflow and the lines for the README. The page, the Action and the README of this project all show the same.
export const PAGE = "https://wesleysmyth.github.io/here-be-repos/";
export const workflow = () => `name: Here be repos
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
`;
export const readmeLines = (user, home = `${user}/${user}`, branch = "map") => {
  const raw = `https://raw.githubusercontent.com/${home}/${branch}`;
  return `<a href="${PAGE}?user=${user}">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="${raw}/map-dark.svg">
    <img alt="My repositories as an old sea chart" src="${raw}/map.svg">
  </picture>
</a>`;
};

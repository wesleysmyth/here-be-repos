// Writes font.js: the two fonts as text, and how wide each letter is. usage: node fonts/make.mjs WIDTHS.json   (measured in a browser at 1000 px)
import { readFileSync, writeFileSync } from "node:fs";
const all = JSON.parse(readFileSync(process.argv[2], "utf8")),
  data = (name) => readFileSync(new URL(`${name}.woff2`, import.meta.url)).toString("base64");
const widths = (style) =>
  "{ " +
  Object.entries(all[style])
    .filter(([c]) => c <= "~" || "·…".includes(c))
    .map(([c, w]) => `${JSON.stringify(c)}: ${w}`)
    .join(", ") +
  " }";
writeFileSync(
  new URL("../src/font.js", import.meta.url),
  `// Made by fonts/make.mjs. Noto Serif Italic, see fonts/LICENSE. Widths are parts of the height.\nexport const WIDTHS = {\n  name: ${widths("name")},\n  title: ${widths("title")},\n};\nexport const FONTS = {\n  name: "${data("Italic")}",\n  title: "${data("BoldItalic")}",\n};\n`,
);

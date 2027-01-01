// The voyage: fog lies on the sheet and lifts where the ship comes by, on its way past the islands in the order in which they were founded.
// What the file shows without any of this is the finished chart. Only the animations put the fog in front of it, so whoever can't play them never sees an empty sheet.
const { abs, ceil, floor, hypot, max, min, round, sqrt } = Math;
const SPEED = 0.5,
  SIGHT = 0.11,
  DRIFT = 0.03; // in sheets, or sheets in a second: the ship, how far it can see, and how fast the fog goes beyond that
const SHORTEST = 3,
  LONGEST = 10,
  KNOWN = 0.8,
  CLEAR = 1.2,
  AHEAD = 0.5,
  FADE = 0.9,
  TURN = 0.12; // seconds: the voyage, a whole island after the ship has called there, the whole sea after its last call, how early the fog goes and how long that takes
const GRAIN = 110; // points of the fog on the length of a sheet. The browser makes it smooth

// Every other point of the way lies closer than `slack` to the straight lines between the ones that are kept.
function thin(way, slack, from = 0, to = way.length - 1) {
  const [ax, ay] = way[from],
    [bx, by] = way[to],
    long = hypot(bx - ax, by - ay);
  let far = slack,
    at = 0;
  for (let k = from + 1; k < to; k++) {
    const [x, y] = way[k],
      off = long > 0 ? abs((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / long : hypot(x - ax, y - ay);
    if (off > far) {
      far = off;
      at = k;
    }
  }
  return at ? [...thin(way, slack, from, at), ...thin(way, slack, at, to)] : [to];
}

// map: what draw() gave back. h: the height of the whole sheet. paper: its colour. Returns the parts for the SVG: css, the moments of the fog as a small picture, fog(), which wraps it, years, and ship(), which wraps the ship.
export function voyageOf(map, h, paper) {
  const {
      w,
      u,
      plate,
      sea,
      voyage: { way, calls },
    } = map,
    size = sqrt(w * h),
    ship = map.movers.find((m) => m.name === "ship"),
    at = [0];
  for (let k = 1; k < way.length; k++) at.push(at[k - 1] + hypot(way[k][0] - way[k - 1][0], way[k][1] - way[k - 1][1]));
  const long = max(SHORTEST, min(LONGEST, at.at(-1) / (SPEED * size))),
    time = at.map((mile) => (mile / at.at(-1)) * long),
    s = (v) => String(+v.toFixed(1));

  // The fog is one small picture. It holds for every place the moment when the fog lifts there: as soon as the first news of the ship gets there, from whatever point of the way that is.
  // An island is known as a whole soon after the ship has called there, and everything soon after its last call. A filter compares the moments with the clock.
  const [x1, y1, x2, y2] = sea,
    across = round(((x2 - x1) / size) * GRAIN),
    down = round(((y2 - y1) / size) * GRAIN),
    lifts = new Float64Array(across * down).fill(Infinity),
    living = map.isles.filter((i) => i.shape);
  const spread = (k, [left, top, right, foot], within) => {
    // within: so many seconds until the farthest corner is clear
    const [x, y] = way[k],
      sight = within ? 0 : SIGHT,
      speed = within ? hypot(max(x - left, right - x), max(y - top, foot - y)) / size / within : DRIFT,
      from = (v, low, n, wide) => max(0, floor(((v - low) / wide) * n)),
      to = (v, low, n, wide) => min(n - 1, ceil(((v - low) / wide) * n));
    for (let j = from(top, y1, down, y2 - y1); j <= to(foot, y1, down, y2 - y1); j++)
      for (let i = from(left, x1, across, x2 - x1); i <= to(right, x1, across, x2 - x1); i++) {
        const dx = x1 + ((i + 0.5) / across) * (x2 - x1) - x,
          dy = y1 + ((j + 0.5) / down) * (y2 - y1) - y,
          when = time[k] + max(0, sqrt(dx * dx + dy * dy) / size - sight) / speed,
          at = j * across + i;
        if (when < lifts[at]) lifts[at] = when;
      }
  };
  for (let k = 0; k < way.length; k += 3) spread(k, sea);
  living.forEach(({ box }, i) => spread(calls[i], box, KNOWN));
  spread(way.length - 1, sea, CLEAR);
  const last = lifts.reduce((a, b) => max(a, b), 0) + FADE - AHEAD,
    moments = lifts.map((when, at) => {
      const x = x1 + (((at % across) - 0.5) / across) * (x2 - x1),
        y = y1 + ((floor(at / across) - 0.5) / down) * (y2 - y1); // of the point before it, or the edge of the title would be in the haze
      return x < plate[2] && y < plate[3] ? 0 : max(1, round((max(FADE, when - AHEAD + FADE) / last) * 255)); // none on the title, ever
    });

  // The ship: moved away from its last place, and turned round when it sails the other way.
  const place = (t) => {
    let k = time.findIndex((v) => v >= t);
    if (k < 1) return way[k < 0 ? way.length - 1 : 0];
    const part = (t - time[k - 1]) / (time[k] - time[k - 1] || 1);
    return way[k].map((v, i) => way[k - 1][i] + (v - way[k - 1][i]) * part);
  };
  const kept = [0, ...thin(way, 1.2 * u)],
    turns = [];
  let bow = 0;
  for (let i = 1; i < kept.length; i++) {
    const go = way[kept[i]][0] - way[kept[i - 1]][0],
      next = abs(go) < 8 * u ? bow : go > 0 ? 1 : -1;
    if (next !== bow) turns.push([bow ? time[kept[i - 1]] : 0, next]);
    bow = next;
  }
  if (bow !== ship.bow) turns.push([long - TURN, ship.bow]);
  const bowAt = (t) => turns.findLast(([when]) => when <= t)?.[1] ?? turns[0]?.[1] ?? ship.bow;
  const stations = [
    ...kept.map((k) => time[k]).filter((t) => !turns.slice(1).some(([when]) => abs(when - t) < TURN)),
    ...turns.slice(1).flatMap(([when]) => [max(0, when - TURN), min(long, when + TURN)]),
  ].sort((a, b) => a - b);
  const frames = [...new Set(stations)].map((t) => {
    const [x, y] = place(t);
    return `${+((t / long) * 100).toFixed(2)}%{transform:translate(${s(x - ship.x)}px,${s(y - ship.y)}px) scaleX(${bowAt(t) * ship.bow})}`;
  });

  // While it sails, the year of the next island stands where the numbers will be.
  const years = [];
  living.forEach(({ isle: { year } }, k) => {
    const from = k ? +time[calls[k - 1]].toFixed(1) : 0,
      last = years.at(-1);
    if (last?.year === year) return;
    if (last) last.to = from;
    if (year) years.push({ year, from, to: +s(long) });
  });
  const line = map.texts.find((t) => t.below);
  return {
    css:
      `.sail{animation:sail ${s(long)}s linear}@keyframes sail{${frames.join("")}}` +
      (years.length
        ? `.year{opacity:0;animation:year 1s}@keyframes year{from,to{opacity:1}}.below{animation:wait ${s(long)}s}@keyframes wait{from,to{opacity:0}}`
        : ""),
    moments: { w: across, h: down, px: moments },
    // Without a player of animations there is no fog: it is only displayed for as long as the voyage takes.
    fog: (href) =>
      `<defs><clipPath id="sheet"><path d="M${s(x1)} ${s(y1)}H${s(x2)}V${s(y2)}H${s(x1)}Z"/></clipPath><filter id="lift" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feComponentTransfer>` +
      ["R", "G", "B"]
        .map((c, i) => `<feFunc${c} type="linear" slope="0" intercept="${+(paper[i] / 255).toFixed(4)}"/>`)
        .join("") +
      `<feFuncA type="linear" slope="${+(last / FADE).toFixed(3)}" intercept="0"><animate attributeName="intercept" from="0" to="${+(-last / FADE).toFixed(3)}" dur="${s(last)}s"/></feFuncA></feComponentTransfer></filter></defs>` +
      `<g class="fog"><image display="none" x="${s(x1)}" y="${s(y1)}" width="${s(x2 - x1)}" height="${s(y2 - y1)}" preserveAspectRatio="none" filter="url(#lift)" href="${href}"><set attributeName="display" to="inline" dur="${s(last)}s"/></image></g>`,
    years: years
      .map(
        ({ year, from, to }) =>
          `<text class="year" x="${line.x}" y="${s(line.y + line.px * 0.8)}" font-size="${line.px}" style="animation-delay:${s(from)}s;animation-duration:${s(to - from)}s">anno ${year}</text>`,
      )
      .join(""),
    ship: (inner) =>
      `<g clip-path="url(#sheet)"><g class="sail" style="transform-origin:${s(ship.x)}px ${s(ship.y)}px">${inner}</g></g>`,
  };
}

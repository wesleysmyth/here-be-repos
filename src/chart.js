// Draws the chart: a list of islands goes in, points on paper, texts and the things that move come out. Nothing here knows about GitHub.
import { dice, hash, noise, cell, rowsOf, isleOf } from "./isle.js";
import { pack } from "./layout.js";
import { Ink } from "./ink.js";
import { Stamps, LANDS, CREATURES, TOWNS, town, waves } from "./stamps.js";

const { floor, ceil, max, min, sqrt, abs, sin, cos, PI: pi } = Math;
const up = (a, b) => a - b,
  sq = (x) => x * x;
const loopsOf = (shape) => [shape.coast, ...shape.islets, ...shape.lakes];

// ---- plan ----
const FULL_SHEET = 32,
  SMALLEST_LETTERS = 13;
const unit = (w, h, n = 0) => sqrt((w * h) / (758 * 1024)) * min(1, sqrt(FULL_SHEET / n)); // a crowded chart is drawn finer, as if on larger paper
const letters = (n, u) => max(SMALLEST_LETTERS, floor((n <= 8 ? 20 : n <= 16 ? 18.5 : n <= 24 ? 17 : 14.5) * u + 0.5));
const LARGEST_TOWN = [0, 17, 15, 14, 13, 13],
  LEAST_LAND = [0, 0, 0.55, 0.8, 1.05, 1.3]; // a town needs some ground to stand on, by its level

// A name in one line, or in two or three. It breaks behind a hyphen, dot or underscore and between small and capital letters, and anywhere else only if it must.
export function linesOf(name, measure, room) {
  if (measure(name) <= room) return [name];
  const marks = Array.from(name),
    pieces = (...at) => [0, ...at].map((from, k) => marks.slice(from, at[k]).join("")),
    all = marks.slice(1).map((_, i) => i + 1);
  const wise = all.filter(
    (i) =>
      (/[-._]/.test(marks[i - 1]) && !/[-._]/.test(marks[i])) ||
      (/[a-z0-9]/.test(marks[i - 1]) && /[A-Z]/.test(marks[i])),
  );
  const twice = wise.flatMap((i) => wise.filter((k) => k > i).map((k) => pieces(i, k)));
  for (const [cuts, limit] of [
    [wise.map((i) => pieces(i)), room * 1.15],
    [twice, room * 1.15],
    [all.map((i) => pieces(i)), room],
  ]) {
    let best = null,
      width = Infinity;
    for (const cut of cuts) {
      const wide = max(...cut.map((piece) => measure(piece)));
      if (wide <= limit && wide < width) {
        best = cut;
        width = wide;
      }
    }
    if (best) return best;
  }
  const fitting = (text) => {
    let n = text.length;
    while (n > 1 && measure(text.slice(0, n) + "…") > room) n--;
    return text.slice(0, n) + "…";
  };
  let first = all.length;
  while (first > 1 && measure(pieces(first)[0]) > room) first--;
  const [head, rest] = pieces(first);
  return [head, fitting(rest)];
}
function frame(w, h, u) {
  const ink = new Ink(w, h),
    m = floor(min(w, h) * 0.055),
    a = floor(m * 0.3),
    b = floor(m * 0.52),
    c = floor(m * 0.68);
  const box = (d, thick) => {
    thick = max(1, floor(thick + 0.5)) - 1;
    ink.bar(d, d, w - 1 - d, d + thick);
    ink.bar(d, h - 1 - d - thick, w - 1 - d, h - 1 - d);
    ink.bar(d, d, d + thick, h - 1 - d);
    ink.bar(w - 1 - d - thick, d, w - 1 - d, h - 1 - d);
  };
  const steps = (long) => 2 * floor((long - 2 * b) / (52 * u) / 2 + 0.5) + 1,
    across = steps(w),
    down = steps(h);
  for (let k = 0; k < across; k += 2) {
    const x1 = b + ((w - 1 - 2 * b) * k) / across,
      x2 = b + ((w - 1 - 2 * b) * (k + 1)) / across;
    ink.bar(x1, a, x2, b);
    ink.bar(x1, h - 1 - b, x2, h - 1 - a);
  }
  for (let k = 0; k < down; k += 2) {
    const y1 = b + ((h - 1 - 2 * b) * k) / down,
      y2 = b + ((h - 1 - 2 * b) * (k + 1)) / down;
    ink.bar(a, y1, b, y2);
    ink.bar(w - 1 - b, y1, w - 1 - a, y2);
  }
  box(a, 1.3 * u);
  box(b, 1.1 * u);
  box(c, 2.2 * u);
  const sea = c + max(1, floor(2.2 * u + 0.5)); // inside of the innermost line
  return [ink, m, [sea, sea, w - sea, h - sea]];
}
function planTitle(sheet, x, y, w, u, measure) {
  const small = max(SMALLEST_LETTERS, floor(14 * u + 0.5)),
    widest = measure(sheet.title, 1, "title"),
    large = floor(min(40 * u, (w * 0.32) / widest) + 0.5);
  const lines = [
    { text: sheet.above, px: small, style: "name" },
    { text: sheet.title, px: large, style: "title" },
    { text: sheet.below, px: small, style: "name", below: true },
  ];
  let wide = 0;
  for (const l of lines) wide = max(wide, measure(l.text, l.px, l.style));
  const pad = 13 * u;
  let at = y + pad;
  for (const l of lines) {
    l.x = floor(x + pad + wide / 2 + 0.5);
    l.y = floor(at + 0.5);
    at = at + l.px * (l.style === "title" ? 1.16 : 1.34);
  }
  return [[x, y, x + wide + 2 * pad, at + pad - small * 0.3], lines];
}
function planIsle(isle, weight, look, measure) {
  const { u, px } = look,
    lines = linesOf(isle.name, (t) => measure(t, px, "name"), look.nameRoom);
  let wide = 0;
  for (const l of lines) wide = max(wide, measure(l, px, "name"));
  const s = isle.wreck ? null : isleOf(isle.key),
    item = { isle, lines, nameW: wide, nameH: lines.length * px * 1.18, shape: s };
  item.plan = (scale) => {
    const plan = { scale: scale * weight };
    let x1, y1, x2, y2, nameY;
    if (s) {
      const k = plan.scale,
        middle = ((s.box[0] + s.box[2]) / 2) * k;
      x1 = s.box[0] * k;
      y1 = s.box[1] * k;
      x2 = s.box[2] * k;
      y2 = s.box[3] * k;
      let low = -Infinity;
      for (const loop of loopsOf(s))
        for (const p of loop) if (abs(p[0] * k - middle) < wide / 2 + 4 * u) low = max(low, p[1] * k);
      plan.nameX = middle;
      nameY = low + 5.5 * u;
    } else {
      x1 = -1.7 * look.wreck;
      y1 = -1.6 * look.wreck;
      x2 = 1.7 * look.wreck;
      y2 = 0.95 * look.wreck;
      plan.nameX = 0;
      nameY = y2 + 3 * u;
    }
    plan.nameY = nameY;
    x1 = min(x1, plan.nameX - wide / 2);
    x2 = max(x2, plan.nameX + wide / 2);
    y2 = max(y2, nameY + item.nameH);
    if (isle.current && s) {
      // the ship lies off the landing place, far enough from every shore
      const [lx, ly] = s.at(0);
      let away = look.ship * 1.6 + 5 * u,
        aground;
      do {
        away = away + 4 * u;
        aground = false;
        plan.shipX = lx * plan.scale - s.heading[0] * away;
        plan.shipY = ly * plan.scale - s.heading[1] * away;
        for (const loop of loopsOf(s))
          for (const p of loop) {
            const x = (p[0] * plan.scale - plan.shipX) / look.ship,
              y = (p[1] * plan.scale - plan.shipY) / look.ship;
            aground = aground || (x > -1.75 && x < 1.75 && y > -2 && y < 1);
          }
        aground =
          aground ||
          (plan.shipY - look.ship * 2 < nameY + item.nameH &&
            plan.shipY + look.ship * 1.1 > nameY &&
            abs(plan.shipX - plan.nameX) < wide / 2 + look.ship * 1.7); // nor on its name
      } while (aground);
      x1 = min(x1, plan.shipX - look.ship * 1.6);
      x2 = max(x2, plan.shipX + look.ship * 1.6);
      y1 = min(y1, plan.shipY - look.ship * 1.7);
      y2 = max(y2, plan.shipY + look.ship * 1.1);
    }
    plan.x1 = x1 - look.gap;
    plan.y1 = y1 - look.gap;
    plan.x2 = x2 + look.gap;
    plan.y2 = y2 + look.gap * 0.6;
    return plan;
  };
  item.box = (scale) => {
    const p = item.plan(scale);
    return [p.x2 - p.x1, p.y2 - p.y1];
  };
  return item;
}
function planSheet(sheet, w, h, margin, u, measure) {
  const n = sheet.isles.length,
    inner = margin * 0.8,
    area = [inner, inner, w - 1 - inner, h - 1 - inner];
  const [plate, lines] = planTitle(sheet, inner + 5 * u, inner + 5 * u, w, u, measure);
  const usual = sheet.isles.map((i) => i.land).sort(up)[floor((n - 1) / 2)] || 1;
  for (const tight of [1, 0.8, 0.6, 0.45, 0.3]) {
    const look = {
      u,
      px: letters(n, u),
      ship: (n <= 4 ? 19 : 15) * u,
      wreck: (n <= 4 ? 22 : 15) * u,
      creature: (n <= 4 ? 36 : 27) * u,
      nameRoom: (n <= 12 ? 190 : 150) * u * (0.5 + 0.5 * tight),
      gap: (n <= 12 ? 9 : 5.5) * u * tight,
    };
    const items = sheet.isles.map((i) =>
      planIsle(i, sqrt(max(1 / 3.2, LEAST_LAND[i.town], min(3.2, i.land / usual))), look, measure),
    );
    const r = (n <= 4 ? 70 : n <= 8 ? 60 : n <= 24 ? 50 : 40) * u * (0.6 + 0.4 * tight);
    items.splice(n - floor(n * 0.4), 0, { compass: r, box: () => [r * 2 + 16 * u, r * 2.2 + 16 * u] });
    const found = pack(items, area, [[area[0], area[1], plate[2] + 8 * u, plate[3] + 8 * u]]);
    if (found) return { items, plate, lines, look, ...found };
  }
  throw new Error("This picture is too small for so many islands.");
}

// ---- sea ----
function smooth(loop, spacing) {
  for (let i = 0; i < 3; i++) {
    let long = 0;
    const n = loop.length;
    for (let k = 0; k < n; k++) {
      const p = loop[k],
        q = loop[(k + 1) % n];
      long = long + sqrt((p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]));
    }
    if (long / n <= spacing) break;
    const finer = [];
    for (let k = 0; k < n; k++) {
      const p = loop[k],
        q = loop[(k + 1) % n];
      finer.push(
        [p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25],
        [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75],
      );
    }
    loop = finer;
  }
  return loop;
}
function survey(isles, names, w, h, margin, u) {
  const step = max(2, floor(3.2 * u + 0.5)),
    gw = ceil(w / step) + 2,
    gh = ceil(h / step) + 2,
    size = gw * gh;
  const owner = new Int16Array(size),
    quiet = new Uint8Array(size),
    far = new Float64Array(size).fill(1e9),
    sx = new Float32Array(size),
    sy = new Float32Array(size);
  isles.forEach((isle, k) => {
    if (!isle.loops) return;
    let low = Infinity,
      high = -Infinity;
    const loops = isle.loops.map((loop) =>
      loop.map((p) => {
        const x = p[0] / step,
          y = p[1] / step;
        low = min(low, y);
        high = max(high, y);
        for (let iy = floor(y); iy <= floor(y) + 1; iy++)
          for (let ix = floor(x); ix <= floor(x) + 1; ix++) {
            const at = iy * gw + ix,
              dx = ix * step - p[0],
              dy = iy * step - p[1],
              d = sqrt(dx * dx + dy * dy);
            if (d < far[at]) {
              far[at] = d;
              sx[at] = p[0];
              sy[at] = p[1];
            }
          }
        return [x, y];
      }),
    );
    rowsOf(loops, floor(low), ceil(high), (y, a, b) => {
      for (let x = a; x <= b; x++) owner[y * gw + x] = k + 1;
    });
  });
  const hush = (box) => {
    for (let y = max(0, floor(box[1] / step)), ye = min(gh - 1, ceil(box[3] / step)); y <= ye; y++)
      for (let x = max(0, floor(box[0] / step)), xe = min(gw - 1, ceil(box[2] / step)); x <= xe; x++)
        quiet[y * gw + x] = 1;
  };
  const rim = margin * 0.75;
  hush([0, 0, w, rim]);
  hush([0, h - rim, w, h]);
  hush([0, 0, rim, h]);
  hush([w - rim, 0, w, h]);
  names.forEach(hush);
  const sweep = (from, to, by, neighbours) => {
    for (let y = from; by > 0 ? y <= to : y >= to; y += by)
      for (let x = by > 0 ? 1 : gw - 2; by > 0 ? x <= gw - 2 : x >= 1; x += by) {
        const i = y * gw + x;
        for (const by2 of neighbours) {
          const j = i + by2;
          if (far[j] < 1e9) {
            const dx = x * step - sx[j],
              dy = y * step - sy[j],
              d = sqrt(dx * dx + dy * dy);
            if (d < far[i]) {
              far[i] = d;
              sx[i] = sx[j];
              sy[i] = sy[j];
            }
          }
        }
      }
  };
  sweep(1, gh - 1, 1, [-1, -gw, -gw - 1, -gw + 1]);
  sweep(gh - 2, 0, -1, [1, gw, gw + 1, gw - 1]);
  const index = (x, y) => {
    const ix = floor(x / step + 0.5),
      iy = floor(y / step + 0.5);
    return ix < 0 || iy < 0 || ix >= gw || iy >= gh ? -1 : iy * gw + ix;
  };
  return {
    step,
    gw,
    gh,
    owner,
    far,
    quiet,
    hush,
    ownerAt: (x, y) => {
      const i = index(x, y);
      return i < 0 ? 0 : owner[i];
    },
    farAt: (x, y) => {
      const i = index(x, y);
      return i < 0 ? 0 : far[i];
    },
    quietAt: (x, y) => {
      const i = index(x, y);
      return i < 0 || quiet[i] === 1;
    },
  };
}
function drawWinds(ink, map, compass, margin, u) {
  const step = 4 * u,
    edge = margin * 0.8;
  for (let k = 0; k <= 31; k++) {
    const dx = sin((k * pi) / 16),
      dy = -cos((k * pi) / 16);
    for (let d = compass.r * 1.12; ; d = d + step) {
      const x = compass.x + dx * d,
        y = compass.y + dy * d;
      if (x < edge || y < edge || x > ink.w - 1 - edge || y > ink.h - 1 - edge) break;
      const x2 = x + dx * step,
        y2 = y + dy * step;
      if (map.ownerAt(x, y) === 0 && map.farAt(x, y) > 26 * u && !map.quietAt(x, y) && !map.quietAt(x2, y2))
        ink.line(x, y, x2, y2, (k % 4 === 0 ? 1.0 : 0.7) * u, k % 4 === 0 ? 165 : 195);
    }
  }
}
function drawRipples(ink, map, u, roll) {
  const { gw, gh, far, owner, quiet, step } = map,
    breaks = noise(roll),
    level = new Float64Array(gw * gh);
  [
    [4.6, 70, 1.0, 0.16],
    [9.4, 110, 0.9, 0.32],
    [15.2, 145, 0.8, 0.42],
    [22, 180, 0.8, 0.5],
  ].forEach((ring, at) => {
    const k = at + 1;
    for (let i = 0; i < gw * gh; i++) level[i] = ring[0] * u - far[i];
    const draw = (ax, ay, bx, by) => {
      const x = ax * step,
        y = ay * step;
      if (breaks(x / (30 * u) + k * 7, y / (12 * u)) > ring[3])
        ink.line(x, y, bx * step, by * step, ring[2] * u, ring[1]);
    };
    for (let y = 1; y <= gh - 3; y++)
      for (let x = 1; x <= gw - 3; x++) {
        const i = y * gw + x,
          a = level[i] > 0;
        if (
          (a !== level[i + 1] > 0 || a !== level[i + gw] > 0 || a !== level[i + gw + 1] > 0) &&
          owner[i] === 0 &&
          owner[i + 1] === 0 &&
          owner[i + gw] === 0 &&
          owner[i + gw + 1] === 0 &&
          quiet[i] + quiet[i + 1] + quiet[i + gw] + quiet[i + gw + 1] === 0
        )
          cell(level, gw, x, y, draw);
      }
  });
}
const DASH = 5.4,
  STEP = 10;

// ---- land ----
function drawCoast(ink, isle, u) {
  isle.loops.forEach((loop, at) => {
    const lake = at >= isle.loops.length - isle.shape.lakes.length;
    loop.forEach((p, i) => {
      const q = loop[(i + 1) % loop.length],
        dx = q[0] - p[0],
        dy = q[1] - p[1],
        long = sqrt(dx * dx + dy * dy);
      if (long > 0) ink.line(p[0], p[1], q[0], q[1], (lake ? 1.1 : 1.5 + 1.0 * max(0, ((dy - dx) / long) * 0.7)) * u); // the light comes from the top left
    });
  });
}
// A town stands where the shore is farthest away, and grows as large as it may there.
function placeTown(map, isle, n, u) {
  const [aside, above, below] = TOWNS[isle.isle.town],
    [x1, y1, x2, y2] = isle.box;
  let best = { far: 0 };
  for (let y = y1; y <= y2; y += map.step)
    for (let x = x1; x <= x2; x += map.step) {
      const far = map.farAt(x, y);
      if (far > best.far && map.ownerAt(x, y) === n) best = { x, y, far };
    }
  const size = min(LARGEST_TOWN[isle.isle.town] * u, (best.far * 1.2) / sqrt(sq(aside) + sq((above + below) / 2))),
    y = best.y + ((above - below) / 2) * size;
  return {
    x: best.x,
    y,
    size,
    box: [best.x - aside * size, y - above * size, best.x + aside * size, y + below * size],
  };
}
function drawLand(ink, map, isle, n, u) {
  const { shape: s, scale } = isle,
    roll = dice((s.seed + 1) | 0),
    relief = noise(roll),
    size = max(8 * u, min(20 * u, scale * 0.19));
  const kinds = LANDS[isle.isle.kind],
    spots = [],
    wide = (s.box[2] - s.box[0]) * scale,
    tall = (s.box[3] - s.box[1]) * scale,
    built = isle.place?.box;
  const dry = (x, y) => map.ownerAt(x, y) === n && map.farAt(x, y) > 2.5 * u;
  for (let tries = floor(max(240, min(2600, ((wide * tall) / (size * size)) * 9))); tries > 0; tries--) {
    const x = isle.x + s.box[0] * scale + roll() * wide,
      y = isle.y + s.box[1] * scale + roll() * tall,
      rx = (x - isle.x) / scale,
      ry = (y - isle.y) / scale;
    const high = relief(rx * 2.7 + 9, ry * 2.7 + 9) * 0.55 + relief(rx * 6.1 + 20, ry * 6.1 + 4) * 0.45;
    const kind = high > 0.53 ? kinds[0] : high < 0.46 ? kinds[1] : null,
      reach = kind === kinds[0] ? 1 : 0.75;
    if (
      !kind ||
      !dry(x, y) ||
      !dry(x - size * 0.6 * reach, y) ||
      !dry(x + size * 0.65 * reach, y) ||
      !dry(x, y - size * 0.6 * reach) ||
      !dry(x, y - size * 1.3 * reach)
    )
      continue;
    if (
      built &&
      x > built[0] - size * 0.7 * reach - 2 * u &&
      x < built[2] + size * 0.7 * reach + 2 * u &&
      y > built[1] - 2 * u &&
      y - size * 1.25 * reach < built[3] + 2 * u
    )
      continue;
    if (
      spots.some((o) => {
        const near = size * (kind === o.kind ? 0.88 : 1.05) * (reach < 1 && o.reach < 1 ? 0.8 : 1);
        return sq(o.x - x) + sq((o.y - y) * 1.5) < near * near;
      })
    )
      continue;
    spots.push({ x, y, kind, reach, size: size * min(1.12, 0.62 + high * 0.75) });
  }
  spots.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));
  for (const p of spots) Stamps[p.kind](ink, p.x, p.y, kinds[0] === p.kind ? p.size : size, u, roll);
}

// ---- the way over the sea ----
const LAND = 400,
  WRITTEN = 45,
  OFFING = 13,
  SHY = 0.22; // what a step costs that should not be taken, where one over the open sea costs 1; closer to the shore than OFFING, each point of nearness adds SHY
function newQueue() {
  // gives back first whatever was put in with the smallest number
  const things = [0],
    numbers = [0];
  let n = 0;
  return {
    put(thing, number) {
      let at = ++n;
      while (at > 1) {
        const above = floor(at / 2);
        if (numbers[above] <= number) break;
        things[at] = things[above];
        numbers[at] = numbers[above];
        at = above;
      }
      things[at] = thing;
      numbers[at] = number;
    },
    take() {
      if (n === 0) return -1;
      const first = things[1],
        thing = things[n],
        number = numbers[n];
      let at = 1;
      n--;
      while (2 * at <= n) {
        let below = 2 * at;
        if (below < n && numbers[below + 1] < numbers[below]) below++;
        if (numbers[below] >= number) break;
        things[at] = things[below];
        numbers[at] = numbers[below];
        at = below;
      }
      things[at] = thing;
      numbers[at] = number;
      return first;
    },
  };
}
function soften(way, open) {
  // turns the corners of the grid into bends. A point stays where it is if the bend would leave the open water
  for (let round = 0; round < 3; round++)
    way = way.map((p, i) => {
      const reach = min(2, i, way.length - 1 - i);
      let x = 0,
        y = 0;
      for (let k = i - reach; k <= i + reach; k++) {
        x = x + way[k][0];
        y = y + way[k][1];
      }
      const q = [x / (2 * reach + 1), y / (2 * reach + 1)];
      return open(q) ? q : p;
    });
  return way;
}
// Returns a function that finds the way from one point to another. The land number `home` is walked across like open sea, all other land is sailed around.
function pilot(map, u) {
  const { gw, gh, owner, quiet, far, step } = map,
    wide = floor(gw / 2),
    high = floor(gh / 2),
    size = wide * high; // four cells of the map are one place here
  const price = new Float64Array(size),
    land = new Int16Array(size),
    spent = new Float64Array(size),
    before = new Int32Array(size),
    done = new Uint8Array(size);
  for (let y = 0; y < high; y++)
    for (let x = 0; x < wide; x++) {
      const at = y * wide + x;
      let most = 1;
      for (let cy = 2 * y; cy <= 2 * y + 1; cy++)
        for (let cx = 2 * x; cx <= 2 * x + 1; cx++) {
          const i = cy * gw + cx;
          if (owner[i] !== 0) {
            land[at] = owner[i];
            most = LAND;
          }
          most = max(most, quiet[i] === 1 ? WRITTEN : 1 + (OFFING - far[i] / u) * SHY);
        }
      price[at] = floor(most * 64 + 0.5) / 64; // or, between two ways of the same length, the last digit of a sine would decide, and that is another one on every machine
    }
  const cell = (v) => floor(v / step + 0.5),
    open = (p) => {
      const i = cell(p[1]) * gw + cell(p[0]);
      return owner[i] === 0 && quiet[i] === 0;
    };
  const place = (p) =>
    max(1, min(high - 2, floor(cell(p[1]) / 2))) * wide + max(1, min(wide - 2, floor(cell(p[0]) / 2)));
  return (from, to, home) => {
    const start = place(from),
      goal = place(to),
      goalX = goal % wide,
      goalY = floor(goal / wide),
      queue = newQueue();
    spent.fill(1e18);
    done.fill(0);
    spent[start] = 0;
    before[start] = -1;
    queue.put(start, 0);
    for (let here = queue.take(); here !== -1 && here !== goal; here = queue.take()) {
      if (done[here]) continue; // a place found again on a better way is in the queue twice
      done[here] = 1;
      const x = here % wide,
        y = floor(here / wide);
      for (let ny = max(1, y - 1); ny <= min(high - 2, y + 1); ny++)
        for (let nx = max(1, x - 1); nx <= min(wide - 2, x + 1); nx++) {
          const there = ny * wide + nx,
            total =
              spent[here] +
              (home !== 0 && land[there] === home ? 1 : price[there]) * (nx !== x && ny !== y ? 1.4142 : 1);
          if (total < spent[there]) {
            spent[there] = total;
            before[there] = here;
            queue.put(there, total + sqrt(sq(nx - goalX) + sq(ny - goalY)));
          }
        }
    }
    const back = [];
    for (let at = before[goal]; at > -1 && before[at] > -1; at = before[at])
      back.push([((at % wide) * 2 + 0.5) * step, (floor(at / wide) * 2 + 0.5) * step]);
    return soften([from, ...back.reverse(), to], open);
  };
}
// The last calls of the ship: a dotted line over the sea from one landing place to the next.
const landing = ({ shape, x, y, scale }) => {
  const p = shape.at(0);
  return [x + p[0] * scale, y + p[1] * scale];
};
function drawRoute(ink, map, find, isles, route, u) {
  const all = [];
  let before = [];
  const free = (x, y) =>
    map.ownerAt(x, y) === 0 &&
    !map.quietAt(x, y) &&
    map.farAt(x, y) >= 3 * u &&
    !before.some((p) => sq(p[0] - x) + sq(p[1] - y) < sq(10 * u)); // two ways side by side become one
  for (let i = 1; i < route.length; i++) {
    const from = isles.findIndex((isle) => isle.isle === route[i - 1]),
      to = isles.findIndex((isle) => isle.isle === route[i]);
    const way = find(landing(isles[from]), landing(isles[to]), from + 1);
    let behind = 7 * u;
    before = [...all];
    for (let k = 1; k < way.length; k++) {
      const p = way[k - 1],
        q = way[k],
        long = sqrt(sq(q[0] - p[0]) + sq(q[1] - p[1])),
        pieces = ceil(long / u);
      for (let piece = 1; piece <= pieces; piece++) {
        const x = p[0] + ((q[0] - p[0]) * piece) / pieces,
          y = p[1] + ((q[1] - p[1]) * piece) / pieces;
        behind = behind + long / pieces;
        if (behind >= 7 * u && free(x, y)) {
          ink.disc(x, y, 3.0 * u, 255);
          ink.disc(x, y, 1.45 * u, 0);
          all.push([x, y]);
          behind = 0;
        }
      }
    }
  }
  return all;
}
// The way of the ship from the edge of the sheet past every living island, in the order of the list, to where it lies on the chart. calls: at which point of the way it is at which of them.
function planVoyage(map, find, isles, ship, plate, u) {
  const { step, gw, gh } = map;
  const stops = isles
    .filter((isle) => isle.shape)
    .map((isle) => {
      if (isle.isle.current) return [ship.x, ship.y];
      const [hx, hy] = isle.shape.heading,
        [lx, ly] = landing(isle); // off the landing place, and in a strait where it is widest
      let best = { room: -1 };
      for (let off = 3; off <= 27 && best.room < 9 * u; off += 3) {
        const x = lx - hx * off * u,
          y = ly - hy * off * u,
          room = map.ownerAt(x, y) === 0 ? map.farAt(x, y) : 0;
        if (room > best.room) best = { x, y, room };
      }
      return [best.x, best.y];
    });
  const [x, y] = stops[0],
    away = ship.size * 0.4,
    right = (gw - 2) * step - away,
    foot = (gh - 2) * step - away;
  const doors = [
    [away, y, x, y < plate[3]],
    [right, y, right - x],
    [x, away, y, x < plate[2]],
    [x, foot, foot - y],
  ]
    .filter((door) => !door[3])
    .sort((a, b) => a[2] - b[2]); // not through the title
  const way = [doors[0].slice(0, 2)],
    calls = [],
    last = stops[stops.length - 1];
  for (const stop of last[0] === ship.x && last[1] === ship.y ? stops : [...stops, [ship.x, ship.y]]) {
    way.push(...find(way[way.length - 1], stop, 0).slice(1));
    calls.push(way.length - 1);
  }
  return { way, calls: calls.slice(0, stops.length) };
}
// Monsters swim where the most open water is. The first is always a serpent, and says what to beware of, if there is room for the words.
function findCreatures(map, boxes, w, h, margin, look, warning, wide, roll) {
  const { u, px } = look,
    kinds = [],
    found = [],
    edge = margin * 0.8,
    stride = 3 * map.step;
  CREATURES.slice(1).forEach((name, i) => kinds.splice(floor(roll() * (i + 1)), 0, name));
  for (const name of [CREATURES[0], ...kinds]) {
    let best = { room: 0 };
    for (let y = edge + 20 * u; y <= h - edge - 20 * u; y += stride)
      for (let x = edge + 20 * u; x <= w - edge - 20 * u; x += stride) {
        let room = min(x - edge, w - 1 - edge - x, (y - edge) * 1.3, (h - 1 - edge - y) * 1.3, map.farAt(x, y) - 8 * u);
        if (room > best.room && map.ownerAt(x, y) === 0) {
          for (const b of boxes) {
            const dx = max(0, b[0] - x, x - b[2]),
              dy = max(0, b[1] - y, y - b[3]);
            room = min(room, sqrt(dx * dx + sq(dy * 1.35)) - 3 * u);
            if (room <= best.room) break;
          }
          for (const c of found) room = min(room, sqrt(sq(x - c.atX) + sq(y - c.atY)) - c.room * 1.6);
          if (room > best.room) best = { atX: x, atY: y, room };
        }
      }
    const size = min(look.creature, best.room / 2.05);
    if (size < 10.5 * u) break;
    best.name = name;
    best.size = size;
    best.x = best.atX - size * 0.1;
    best.y = best.atY + size * 0.5;
    if (found.length === 0 && warning && px * 0.9 <= size * 0.92 && (wide * 0.9) / 2 <= best.room) {
      best.y -= px * 0.5;
      best.says = {
        text: warning,
        x: floor(best.atX + 0.5),
        y: floor(best.y + size * 0.42 + 0.5),
        px: floor(px * 0.9 + 0.5),
        style: "name",
      };
    }
    best.box = [
      best.x - size * 1.75,
      best.y - size * 1.65,
      best.x + size * 2.1,
      best.says ? best.says.y + px * 1.2 : best.y + size * 0.4,
    ];
    if (best.says) {
      best.box[0] = min(best.box[0], best.atX - wide * 0.45);
      best.box[2] = max(best.box[2], best.atX + wide * 0.45);
    }
    found.push(best);
  }
  return found;
}

const SEA = { ship: [0, 0.62, 1.35], serpent: [0.3, 0.1, 1.5], whale: [0, 0.1, 1.5], kraken: [0, 0.1, 1.4] }; // the waves around each, from its middle and in its size

// sheet: { seed, above, title, below, warning, isles, route }. An island: { key, name, land, kind, town, wreck, current }. Its coast comes from the key, `land` is its size against
// the others, `kind` one of LANDS, `town` 0 to 5. The route is a list of islands out of the same list.
// measure(text, px, style) gives the width of a text. Texts and movers are not in the points: they come back as lists, a mover as the name of a stamp and where it stands.
export function draw(sheet, w, h, measure) {
  const u = unit(w, h, sheet.isles.length),
    [ink, margin, sea] = frame(w, h, u),
    { items, scale, places, plate, lines: texts, look } = planSheet(sheet, w, h, margin, u, measure);
  const isles = [],
    boxes = [plate],
    names = [],
    movers = [];
  let compass = null;
  items.forEach((item, i) => {
    const [left, top] = places[i];
    if (item.compass) {
      const [bw, bh] = item.box();
      compass = { x: left + bw / 2, y: top + bh / 2 + item.compass * 0.1, r: item.compass };
      boxes.push([left, top, left + bw, top + bh]);
      return;
    }
    const plan = item.plan(scale),
      isle = {
        isle: item.isle,
        shape: item.shape,
        scale: plan.scale,
        x: left - plan.x1,
        y: top - plan.y1,
        box: [left, top, left + plan.x2 - plan.x1, top + plan.y2 - plan.y1],
      };
    const nx = isle.x + plan.nameX,
      ny = isle.y + plan.nameY;
    item.lines.forEach((text, k) =>
      texts.push({ text, x: floor(nx + 0.5), y: floor(ny + k * look.px * 1.18 + 0.5), px: look.px, style: "name" }),
    );
    isle.name = [nx - item.nameW / 2 - 2 * u, ny - 1 * u, nx + item.nameW / 2 + 2 * u, ny + item.nameH];
    names.push(isle.name);
    boxes.push(isle.name);
    if (item.shape)
      isle.loops = loopsOf(item.shape).map((loop) =>
        smooth(
          loop.map((p) => [isle.x + p[0] * isle.scale, isle.y + p[1] * isle.scale]),
          3.4 * u,
        ),
      );
    else {
      const r = look.wreck,
        box = [isle.x - 1.7 * r, isle.y - 1.6 * r, isle.x + 1.7 * r, isle.y + r];
      boxes.push(box);
      names.push(box);
    }
    if (plan.shipX !== undefined) {
      const x = isle.x + plan.shipX,
        y = isle.y + plan.shipY,
        size = look.ship,
        box = [x - size * 1.6, y - size * 1.7, x + size * 1.6, y + size];
      movers.push({ name: "ship", x, y, size, u, bow: item.shape.heading[0] >= 0 ? 1 : -1 });
      boxes.push(box);
      names.push(box);
    }
    isles.push(isle);
  });
  names.push([plate[0] - 3 * u, plate[1] - 3 * u, plate[2] + 3 * u, plate[3] + 3 * u]);
  names.push([compass.x - compass.r, compass.y - compass.r * 1.2, compass.x + compass.r, compass.y + compass.r]);
  const map = survey(isles, names, w, h, margin, u),
    roll = dice(hash(sheet.seed));
  const creatures = findCreatures(
    map,
    boxes,
    w,
    h,
    margin,
    look,
    sheet.warning,
    measure(sheet.warning || "", look.px, "name"),
    roll,
  );
  for (const c of creatures) {
    map.hush(c.box);
    boxes.push(c.box);
    movers.push({ name: c.name, x: c.x, y: c.y, size: c.size, u });
    if (c.says) texts.push(c.says);
  }
  drawWinds(ink, map, compass, margin, u);
  drawRipples(ink, map, u, roll);
  const find = pilot(map, u),
    dots = drawRoute(ink, map, find, isles, sheet.route || [], u),
    ship = movers.find((m) => m.name === "ship");
  isles.forEach((isle, k) => {
    if (!isle.shape) return Stamps.wreck(ink, isle.x, isle.y, look.wreck, u);
    if (isle.isle.town) isle.place = placeTown(map, isle, k + 1, u);
    drawLand(ink, map, isle, k + 1, u);
    drawCoast(ink, isle, u);
    if (isle.place) town(ink, isle.place.x, isle.place.y, isle.place.size, u, isle.isle.town);
  });
  for (const m of movers) {
    const [dx, dy, wide] = SEA[m.name];
    waves(ink, m.x + dx * m.size, m.y + dy * m.size, wide * m.size, u);
  }
  Stamps.compass(ink, compass.x, compass.y, compass.r, u);
  Stamps.plate(ink, plate[0], plate[1], plate[2], plate[3], u);
  return {
    w,
    h,
    px: ink.px,
    red: ink.red,
    texts,
    movers,
    isles,
    dots,
    plate,
    margin,
    sea,
    u,
    voyage: ship ? planVoyage(map, find, isles, ship, plate, u) : null,
  };
}

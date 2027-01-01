// The coasts. A name always gives the same island: it seeds the dice, the dice make a landscape of noise, and the sea fills it up to a line.
// The order of the dice must never change, or everybody's islands change with it.
const { floor, ceil, max, min, sqrt, abs, sin, cos, PI: pi } = Math;
const pow = Math.pow;

// ---- dice ----
const utf8 = new TextEncoder();
export function hash(text) {
  let h = 5381;
  for (const byte of utf8.encode(text)) h = ((h << 5) + h) ^ byte;
  return h | 0;
}
export function dice(seed) {
  let s = seed !== 0 ? seed | 0 : 1;
  const roll = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
  for (let i = 0; i < 8; i++) roll();
  return roll;
}
export function noise(roll) {
  const grid = new Float64Array(1024);
  for (let i = 0; i < 1024; i++) grid[i] = roll();
  return (x, y) => {
    const ix = floor(x),
      iy = floor(y);
    let fx = x - ix,
      fy = y - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const left = ix & 31,
      right = (ix + 1) & 31,
      up = (iy & 31) * 32,
      down = ((iy + 1) & 31) * 32;
    const a = grid[up + left],
      b = grid[up + right],
      c = grid[down + left],
      d = grid[down + right];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

// ---- contour ----
const JOINS = [
  null,
  [[1, 4]],
  [[2, 1]],
  [[2, 4]],
  [[3, 2]],
  [
    [1, 4],
    [3, 2],
  ],
  [[3, 1]],
  [[3, 4]],
  [[4, 3]],
  [[1, 3]],
  [
    [2, 1],
    [4, 3],
  ],
  [[2, 3]],
  [[4, 2]],
  [[1, 2]],
  [[4, 1]],
];
function cross(side, x, y, i, wide, tl, tr, bl, br) {
  if (side === 1) return [x + tl / (tl - tr), y, i * 2];
  if (side === 2) return [x + 1, y + tr / (tr - br), (i + 1) * 2 + 1];
  if (side === 3) return [x + bl / (bl - br), y + 1, (i + wide) * 2];
  return [x, y + tl / (tl - bl), i * 2 + 1];
}
export function cell(grid, wide, x, y, visit) {
  const i = y * wide + x,
    tl = grid[i],
    tr = grid[i + 1],
    bl = grid[i + wide],
    br = grid[i + wide + 1];
  const kind = (tl > 0 ? 1 : 0) + (tr > 0 ? 2 : 0) + (br > 0 ? 4 : 0) + (bl > 0 ? 8 : 0);
  if (kind === 0 || kind === 15) return;
  for (const [from, to] of JOINS[kind]) {
    const [ax, ay, a] = cross(from, x, y, i, wide, tl, tr, bl, br),
      [bx, by, b] = cross(to, x, y, i, wide, tl, tr, bl, br);
    visit(ax, ay, bx, by, a, b);
  }
}
function findLoops(grid, wide, high) {
  const after = new Map(),
    point = new Map(),
    order = [];
  const visit = (ax, ay, _bx, _by, a, b) => {
    after.set(a, b);
    point.set(a, [ax, ay]);
    order.push(a);
  };
  for (let y = 0; y <= high - 2; y++) for (let x = 0; x <= wide - 2; x++) cell(grid, wide, x, y, visit);
  const loops = [];
  for (const start of order)
    if (after.has(start)) {
      const loop = [];
      let at = start;
      while (after.has(at)) {
        loop.push(point.get(at));
        const next = after.get(at);
        after.delete(at);
        at = next;
      }
      loops.push(loop);
    }
  return loops;
}
function areaOf(loop) {
  let sum = 0;
  for (let i = 0; i < loop.length; i++) {
    const p = loop[i],
      q = loop[(i + 1) % loop.length];
    sum = sum + p[0] * q[1] - q[0] * p[1];
  }
  return sum / 2;
}
const up = (a, b) => a - b;
export function rowsOf(loops, y1, y2, span) {
  const rows = [];
  for (let y = y1; y <= y2; y++) rows.push([]);
  for (const loop of loops) {
    let p = loop[loop.length - 1];
    for (const q of loop) {
      let from = p,
        to = q;
      if (from[1] > to[1]) {
        from = q;
        to = p;
      }
      for (let y = max(y1, ceil(from[1])), end = min(y2, ceil(to[1]) - 1); y <= end; y++)
        rows[y - y1].push(from[0] + ((y - from[1]) / (to[1] - from[1])) * (to[0] - from[0]));
      p = q;
    }
  }
  for (let y = y1; y <= y2; y++) {
    const xs = rows[y - y1].sort(up);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const a = ceil(xs[i]),
        b = floor(xs[i + 1]);
      if (a <= b) span(y, a, b);
    }
  }
}
function inside(loop, x, y) {
  let odd = false,
    p = loop[loop.length - 1];
  for (const q of loop) {
    if (p[1] <= y !== q[1] <= y && x < p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0])) odd = !odd;
    p = q;
  }
  return odd;
}

// ---- isle ----
const SIDE = 76,
  REACH = 1.55,
  CRUMB = 0.012,
  WIDEST = 2.1,
  TALLEST = 1.9,
  SHORTEST_WAY = 0.75;
function terrain(roll) {
  const rough = noise(roll);
  const turn = (roll() - 0.5) * 1.5,
    long = 1.02 + roll() * 0.26,
    wild = 1.9 + roll() * 1.1;
  const c = cos(turn),
    s = sin(turn),
    step = (2 * REACH) / (SIDE - 1),
    grid = new Float64Array(SIDE * SIDE).fill(-1);
  for (let iy = 1; iy <= SIDE - 2; iy++)
    for (let ix = 1; ix <= SIDE - 2; ix++) {
      const x = ix * step - REACH,
        y = iy * step - REACH,
        u = (x * c + y * s) / long,
        v = (y * c - x * s) * long,
        d2 = u * u + v * v;
      if (d2 < 2.4) {
        const a = x * 2.1 + 16,
          b = y * 2.1 + 16;
        const r =
          rough(a, b) * 0.53 +
          rough(a * 2.1 + 7, b * 2.1) * 0.28 +
          rough(a * 4.3, b * 4.3 + 5) * 0.14 +
          rough(a * 8.7 + 3, b * 8.7) * 0.05;
        const steep = max(0, d2 - 0.8);
        grid[iy * SIDE + ix] = 0.62 - d2 * 0.95 - steep * steep * 1.6 + (r - 0.5) * wild;
      }
    }
  return grid;
}
function pieces(loops) {
  const land = [],
    water = [];
  for (const loop of loops) {
    const area = areaOf(loop);
    (area > 0 ? land : water).push({ loop, area: abs(area) });
  }
  const larger = (a, b) => b.area - a.area;
  land.sort(larger);
  water.sort(larger);
  const coast = land[0];
  if (!coast) return null;
  const kept = { coast: coast.loop, islets: [], lakes: [], area: coast.area };
  for (let i = 1; i < min(3, land.length); i++)
    if (land[i].area > CRUMB * coast.area) {
      kept.islets.push(land[i].loop);
      kept.area = kept.area + land[i].area;
    }
  for (const lake of water)
    if (lake.area > CRUMB * coast.area && inside(coast.loop, lake.loop[0][0], lake.loop[0][1])) {
      kept.lakes[0] = lake.loop;
      kept.area = kept.area - lake.area;
      break;
    }
  return kept;
}
const loopsOf = (shape) => [shape.coast, ...shape.islets, ...shape.lakes];
function rescale(shape) {
  const by = 1 / sqrt(shape.area),
    middle = (SIDE - 1) / 2,
    box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const loop of loopsOf(shape))
    for (const p of loop) {
      p[0] = (p[0] - middle) * by;
      p[1] = (p[1] - middle) * by;
      box[0] = min(box[0], p[0]);
      box[1] = min(box[1], p[1]);
      box[2] = max(box[2], p[0]);
      box[3] = max(box[3], p[1]);
    }
  shape.box = box;
}
function findWay(shape, roll) {
  const solid = shape.lakes[0] ? [shape.coast, shape.lakes[0]] : [shape.coast],
    FINE = 40,
    [x0, y0, x1, y1] = shape.box;
  const step = max(x1 - x0, y1 - y0) / FINE,
    dry = new Uint8Array((FINE + 1) * (FINE + 1));
  rowsOf(
    solid.map((loop) => loop.map((p) => [(p[0] - x0) / step, (p[1] - y0) / step])),
    0,
    FINE,
    (y, a, b) => {
      for (let x = max(0, a); x <= min(FINE, b); x++) dry[y * (FINE + 1) + x] = 1;
    },
  );
  const onLand = (x, y) => {
    const ix = floor((x - x0) / step + 0.5),
      iy = floor((y - y0) / step + 0.5);
    return ix >= 0 && iy >= 0 && ix <= FINE && iy <= FINE && dry[iy * (FINE + 1) + ix] === 1;
  };
  const trulyOnLand = (x, y) => solid.every((loop, i) => inside(loop, x, y) === (i === 0));
  const flip = roll() < 0.5 ? 1 : -1;
  const bend = 0.05 + roll() * 0.07,
    phase = roll() * 2 * pi;
  const straight = [];
  for (let iy = 4; iy <= FINE - 4; iy += 4)
    for (let ix = 4; ix <= FINE - 4; ix += 4) {
      const hx = x0 + ix * step,
        hy = y0 + iy * step;
      if (onLand(hx, hy))
        for (let turn = 0; turn <= 11; turn++) {
          const ax = cos((turn * pi) / 12) * flip,
            ay = sin((turn * pi) / 12) * flip;
          let back = 0,
            forth = 0;
          while (onLand(hx - ax * (back + step), hy - ay * (back + step))) back = back + step;
          while (onLand(hx + ax * (forth + step), hy + ay * (forth + step))) forth = forth + step;
          straight.push({ hx, hy, ax, ay, back, forth, order: straight.length });
        }
    }
  straight.sort((a, b) => {
    const la = a.back + a.forth,
      lb = b.back + b.forth;
    return abs(la - lb) > 1e-9 ? lb - la : a.order - b.order;
  });
  for (const curve of [bend, 0])
    for (const w of straight.slice(0, 60)) {
      const shore = (dir, reach) => {
        let near = 0,
          far = reach + step;
        if (trulyOnLand(w.hx + w.ax * far * dir, w.hy + w.ay * far * dir)) return null;
        for (let i = 0; i < 12; i++) {
          const mid = (near + far) / 2;
          if (trulyOnLand(w.hx + w.ax * mid * dir, w.hy + w.ay * mid * dir)) near = mid;
          else far = mid;
        }
        return near;
      };
      const back = shore(-1, w.back),
        forth = shore(1, w.forth);
      if (back === null || forth === null) continue;
      const from = -back,
        to = forth - (back + forth) * 0.13;
      const at = (t) => {
        const d = from + (to - from) * t,
          off = curve * sin(t * 2.2 * pi + phase) * min(1, 6 * t, 6 * (1 - t));
        return [w.hx + w.ax * d - w.ay * off, w.hy + w.ay * d + w.ax * off];
      };
      let good = to - from >= SHORTEST_WAY;
      for (let i = 1; good && i <= 60; i++) {
        const [x, y] = at(i / 60),
          beside = min(0.03, i * 0.002);
        good =
          trulyOnLand(x, y) &&
          trulyOnLand(x - w.ay * beside, y + w.ax * beside) &&
          trulyOnLand(x + w.ay * beside, y - w.ax * beside);
      }
      if (good) {
        shape.at = at;
        shape.heading = [w.ax, w.ay];
        shape.along = (x, y) => ((x - w.hx) * w.ax + (y - w.hy) * w.ay - from) / (to - from);
        return true;
      }
    }
  return false;
}
const known = new Map();
export function isleOf(name) {
  if (known.has(name)) return known.get(name);
  const roll = dice(hash(name));
  let shape, box;
  do {
    shape = pieces(findLoops(terrain(roll), SIDE, SIDE));
    if (shape) rescale(shape);
    box = shape && shape.box;
  } while (!(box && box[2] - box[0] < WIDEST && box[3] - box[1] < TALLEST && findWay(shape, roll)));
  shape.seed = hash(name);
  known.set(name, shape);
  return shape;
}

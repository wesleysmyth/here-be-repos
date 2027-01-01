// Everything that is drawn with a few strokes: mountains and trees, towns, ships and monsters. All of it stands on the point x, y.
import { ROOF } from "./ink.js";

const { floor, max, min, sqrt, abs, sin, cos, pow, PI: pi } = Math;
const shaped = (x, y, size, ...flat) => {
  const points = [];
  for (let i = 0; i < flat.length; i += 2) points.push([x + flat[i] * size, y + flat[i + 1] * size]);
  return points;
};
function limb(ink, line, from, to, pen) {
  const one = [],
    other = [],
    last = line.length - 1;
  line.forEach((p, i) => {
    const a = line[max(0, i - 1)],
      b = line[min(last, i + 1)],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      d = sqrt(dx * dx + dy * dy),
      half = (from + ((to - from) * i) / last) / 2;
    one.push([p[0] - (dy / d) * half, p[1] + (dx / d) * half]);
    other.push([p[0] + (dy / d) * half, p[1] - (dx / d) * half]);
  });
  ink.fill([...one, ...other.slice().reverse()], 255);
  ink.path(one, pen);
  ink.path(other, pen);
  ink.line(one[last][0], one[last][1], other[last][0], other[last][1], pen);
}
export function waves(ink, x, y, wide, u) {
  const n = max(2, floor(wide / (9 * u))),
    step = (wide * 2) / n;
  for (let k = 0; k < n; k++) {
    const a = x - wide + k * step;
    ink.path(
      [
        [a, y],
        [a + step * 0.28, y - 2.2 * u],
        [a + step * 0.56, y],
      ],
      0.9 * u,
      40,
    );
  }
}
export const Stamps = {
  peak(ink, x, y, size, u, roll) {
    const h = size * (0.95 + roll() * 0.35),
      wl = size * (0.55 + roll() * 0.2),
      wr = size * (0.6 + roll() * 0.25),
      px = x + (roll() - 0.5) * size * 0.2;
    const left = [[x - wl, y]],
      right = [[px, y - h]];
    for (let k = 1; k <= 3; k++) {
      left.push([x - wl + ((px - x + wl) * k) / 4 + (roll() - 0.5) * size * 0.09, y - (h * k) / 4]);
      right.push([px + ((x + wr - px) * k) / 4 + (roll() - 0.5) * size * 0.09, y - h * (1 - k / 4)]);
    }
    left.push([px, y - h]);
    right.push([x + wr, y]);
    ink.fill([...left, ...right], 255);
    ink.path(left, 1.1 * u);
    ink.path(right, 1.7 * u);
    for (let k = 1; k <= 6; k++) {
      const t = k / 7,
        sx = px + (x + wr - px) * t * 0.96,
        sy = y - h * (1 - t),
        l = size * (0.14 + 0.18 * t);
      ink.line(sx, sy, sx - l * 0.55, sy + l, 0.8 * u, 30);
    }
  },
  hill(ink, x, y, size, u, roll) {
    const arc = [],
      tall = 0.4 + roll() * 0.12;
    for (let k = 0; k <= 10; k++) {
      const a = (pi * k) / 10;
      arc.push([x - cos(a) * size * 0.62, y - sin(a) * size * tall]);
    }
    ink.fill(arc, 255);
    ink.path(arc, 1.2 * u);
    for (let k = 1; k <= 3; k++) {
      const a = pi * (0.62 + k * 0.09),
        sx = x - cos(a) * size * 0.56,
        sy = y - sin(a) * size * tall * 0.92;
      ink.line(sx, sy, sx - size * 0.05, sy + size * 0.16, 0.8 * u, 40);
    }
  },
  pine(ink, x, y, size, u, roll) {
    const s = size * (0.75 + roll() * 0.25);
    ink.line(x, y - s * 0.2, x, y, 1.1 * u);
    for (let k = 0; k <= 1; k++) {
      const foot = y - s * (0.16 + k * 0.32),
        half = s * (0.27 - k * 0.07);
      ink.outline(
        [
          [x - half, foot],
          [x, foot - s * 0.5],
          [x + half, foot],
        ],
        0.9 * u,
      );
      ink.line(x + half * 0.25, foot - s * 0.28, x + half * 0.55, foot - s * 0.04, 0.9 * u, 30);
    }
  },
  tree(ink, x, y, size, u, roll) {
    const r = size * (0.24 + roll() * 0.06);
    ink.line(x, y - r * 0.9, x, y, 1.2 * u);
    ink.disc(x, y - r * 1.7, r + 0.5 * u, 0);
    ink.disc(x, y - r * 1.7, r - 0.55 * u, 255);
    ink.line(x + r * 0.35, y - r * 2.2, x + r * 0.5, y - r * 1.4, 0.9 * u, 30);
    ink.line(x + r * 0.05, y - r * 1.8, x + r * 0.15, y - r * 1.2, 0.8 * u, 60);
  },
  palm(ink, x, y, size, u, roll) {
    const lean = (roll() - 0.5) * 0.5,
      s = size * (0.8 + roll() * 0.2),
      tx = x + lean * s,
      ty = y - s * 0.8;
    ink.path(
      [
        [x, y],
        [x + lean * s * 0.3, y - s * 0.4],
        [tx, ty],
      ],
      1.3 * u,
    );
    for (let k = -2; k <= 2; k++) {
      const out = k * 0.24 + (k === 0 ? 0.06 : 0);
      ink.path(
        [
          [tx, ty],
          [tx + out * s * 0.8, ty - s * (0.2 - abs(k) * 0.035)],
          [tx + out * s * 1.35, ty + s * (abs(k) * 0.09 - 0.1)],
        ],
        1.0 * u,
      );
    }
    ink.line(x - s * 0.18, y, x + s * 0.18, y, 0.9 * u, 40);
  },
  dune(ink, x, y, size, u, roll) {
    const arc = [],
      tall = size * (0.18 + roll() * 0.08);
    for (let k = 0; k <= 10; k++) arc.push([x + (k / 5 - 1) * size * 0.6, y - sin(pi * pow(k / 10, 1.4)) * tall]);
    ink.path(arc, 1.0 * u);
    for (let k = 1; k <= 4; k++) ink.disc(x + size * (0.02 + k * 0.11), y - tall * (0.62 - k * 0.12), 0.35 * u, 60);
  },
  tuft(ink, x, y, size, u, roll) {
    const s = size * (0.34 + roll() * 0.1);
    for (let k = -2; k <= 2; k++)
      ink.line(x + k * s * 0.16, y, x + k * s * 0.42, y - s * (1 - abs(k) * 0.2), 0.9 * u, 20);
    ink.line(x - s * 0.9, y, x + s * 0.9, y, 0.8 * u, 60);
  },
  wreck(ink, x, y, size, u) {
    const tilt = (...flat) =>
      shaped(0, 0, size, ...flat).map(([a, b]) => [x + a * 0.94 - b * 0.34, y + a * 0.34 + b * 0.94]);
    ink.path(tilt(-0.2, -0.2, -0.25, -1.45), 1.4 * u);
    ink.path(tilt(-0.7, -1.0, 0.25, -1.08), 1.2 * u);
    ink.path(tilt(-0.68, -1.0, -0.55, -0.55, -0.3, -0.7, -0.24, -0.62), 0.9 * u);
    ink.path(tilt(0.45, -0.2, 0.47, -0.75, 0.7, -0.95), 1.3 * u);
    ink.outline(tilt(-1.15, -0.3, -0.7, 0.35, 0.75, 0.35, 1.15, -0.32, 0.75, -0.16, -0.7, -0.16), 1.3 * u);
    ink.path(tilt(-0.9, 0.02, 0.95, 0.02), 0.8 * u, 60);
    ink.fill(tilt(0.1, 0.05, 0.35, 0, 0.42, 0.24, 0.18, 0.28), 0);
    ink.outline(shaped(x, y, size, 0.75, 0.72, 0.95, 0.2, 1.2, 0.05, 1.4, 0.35, 1.55, 0.72), 1.1 * u);
    waves(ink, x, y + size * 0.78, size * 1.5, u);
  },
  ship(ink, x, y, size, u, bow) {
    const at = (...flat) => shaped(0, 0, size, ...flat).map(([a, b]) => [x + a * bow, y + b]);
    ink.fill(at(-1.0, -0.12, -0.72, 0.42, 0.62, 0.42, 1.05, -0.2, 0.7, 0, -0.62, 0, -0.68, -0.12), 0);
    ink.path(at(0.9, -0.12, 1.4, -0.42), 1.1 * u);
    for (const [m, wide] of [
      [-0.42, 0.4],
      [0.24, 0.5],
    ]) {
      ink.path(at(m, 0, m, -1.62), 1.1 * u);
      ink.fill(at(m, -1.62, m - 0.34, -1.52, m, -1.42), 0);
      for (let k = 0; k <= 1; k++) {
        const top = -1.38 + k * 0.62,
          half = wide * (0.72 + k * 0.28);
        ink.outline(
          at(
            m - half * 0.85,
            top,
            m + half * 0.85,
            top,
            m + half * 1.1,
            top + 0.3,
            m + half,
            top + 0.54,
            m,
            top + 0.45,
            m - half,
            top + 0.54,
            m - half * 0.8,
            top + 0.3,
          ),
          1.0 * u,
        );
      }
    }
  },
  serpent(ink, x, y, size, u) {
    const hump = (at, r, thick) => {
      const arc = [];
      for (let k = 0; k <= 14; k++) {
        const a = (pi * k) / 14;
        arc.push([x + size * (at - cos(a) * r), y - size * sin(a) * r * 1.15]);
      }
      limb(ink, arc, thick * size, thick * size, 1.1 * u);
      for (let k = 3; k <= 11; k += 2) {
        const a = (pi * k) / 14,
          cx = x + size * (at - cos(a) * (r + thick * 0.2)),
          cy = y - size * sin(a) * (r + thick * 0.2) * 1.15;
        ink.line(cx, cy, cx + size * 0.05, cy + size * 0.07, 0.8 * u, 50);
      }
    };
    limb(ink, shaped(x, y, size, 1.28, 0.02, 1.34, -0.3, 1.5, -0.5, 1.72, -0.52), 0.15 * size, 0.03 * size, 1.1 * u);
    ink.outline(shaped(x, y, size, 1.66, -0.5, 1.74, -0.78, 1.86, -0.55, 2.02, -0.42, 1.76, -0.42), 1.0 * u);
    hump(0.92, 0.26, 0.17);
    hump(0.16, 0.34, 0.21);
    const neck = [];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      neck.push([x + size * (-0.62 - 0.2 * sin(t * pi * 1.15) - 0.1 * t), y - size * 1.12 * t]);
    }
    limb(ink, neck, 0.26 * size, 0.16 * size, 1.1 * u);
    for (let k = 1; k <= 9; k += 2)
      ink.line(
        neck[k][0] + size * 0.1,
        neck[k][1] - size * 0.02,
        neck[k][0] + size * 0.17,
        neck[k][1] - size * 0.08,
        0.9 * u,
      );
    ink.outline(
      shaped(
        x,
        y,
        size,
        -0.52,
        -1.05,
        -0.5,
        -1.26,
        -0.66,
        -1.36,
        -0.86,
        -1.32,
        -1.16,
        -1.16,
        -1.14,
        -1.08,
        -0.92,
        -1.08,
        -1.1,
        -0.98,
        -1.04,
        -0.92,
        -0.74,
        -0.94,
      ),
      1.1 * u,
    );
    ink.disc(x - size * 0.76, y - size * 1.2, 0.9 * u, 0);
  },
  whale(ink, x, y, size, u) {
    ink.outline(
      shaped(
        x,
        y,
        size,
        -1.12,
        0.02,
        -1.18,
        -0.3,
        -1.02,
        -0.58,
        -0.66,
        -0.76,
        -0.2,
        -0.76,
        0.28,
        -0.56,
        0.72,
        -0.26,
        0.98,
        -0.3,
        1.1,
        -0.62,
        0.82,
        -0.94,
        1.02,
        -0.92,
        1.18,
        -0.8,
        1.36,
        -0.98,
        1.56,
        -1.0,
        1.32,
        -0.62,
        1.28,
        -0.26,
        1.06,
        0.02,
      ),
      1.3 * u,
    );
    ink.path(shaped(x, y, size, -1.17, -0.2, -0.9, -0.12, -0.66, -0.2), 1.0 * u);
    ink.disc(x - size * 0.6, y - size * 0.36, 1.1 * u, 0);
    for (let k = 0; k <= 3; k++)
      ink.path(shaped(x, y, size, -0.9 + k * 0.17, -0.06, -0.85 + k * 0.17, 0.01), 0.8 * u, 50);
    for (const side of [-1, 1])
      ink.path(
        shaped(
          x,
          y,
          size,
          -0.46,
          -0.8,
          -0.46 + side * 0.06,
          -1.12,
          -0.46 + side * 0.2,
          -1.26,
          -0.46 + side * 0.34,
          -1.2,
          -0.46 + side * 0.38,
          -1.06,
        ),
        1.0 * u,
      );
  },
  kraken(ink, x, y, size, u) {
    for (const arm of [
      [-0.95, 1.0, -1],
      [-0.35, 1.5, -1],
      [0.3, 1.35, 1],
      [0.95, 0.85, 1],
    ]) {
      const line = [];
      let px = x + arm[0] * size,
        py = y + size * 0.04,
        heading;
      for (let k = 0; k <= 22; k++) {
        line.push([px, py]);
        const t = k / 22;
        heading = -pi / 2 - arm[2] * 0.35 * sin(t * pi) + arm[2] * 4.4 * pow(max(0, t - 0.35), 1.6);
        px = px + (cos(heading) * size * arm[1]) / 17;
        py = py + (sin(heading) * size * arm[1]) / 17;
      }
      limb(ink, line, 0.26 * size, 0.03 * size, 1.1 * u);
      for (let k = 1; k <= 9; k += 2) ink.disc(line[k][0] - arm[2] * size * 0.04, line[k][1], 0.55 * u, 30);
    }
  },
  compass(ink, x, y, r, u) {
    for (let k = 0; k <= 71; k++)
      ink.disc(x + sin((k * pi) / 36) * r * 0.78, y - cos((k * pi) / 36) * r * 0.78, 0.45 * u, 0);
    for (const star of [
      [8, 1 / 16, 0.46],
      [4, 1 / 8, 0.68],
      [4, 0, 1],
    ])
      for (let k = 0; k < star[0]; k++) {
        const a = (star[1] + k / star[0]) * 2 * pi,
          tip = r * star[2],
          waist = r * 0.17 * (0.5 + star[2] * 0.5);
        const t = [x + sin(a) * tip, y - cos(a) * tip];
        ink.outline([[x, y], [x + sin(a - pi / 4) * waist, y - cos(a - pi / 4) * waist], t], 0.9 * u);
        ink.outline([[x, y], t, [x + sin(a + pi / 4) * waist, y - cos(a + pi / 4) * waist]], 0.9 * u, 0);
      }
    ink.disc(x, y, r * 0.07, 0);
    ink.disc(x, y, r * 0.07 - 1.1 * u, 255);
    ink.outline(shaped(x, y - r * 1.02, r * 0.11, 0, 0, -0.7, -0.75, 0, -1.9, 0.7, -0.75), 0.9 * u);
  },
  plate(ink, x1, y1, x2, y2, u) {
    for (const [d, thick] of [
      [0, 1.7 * u],
      [3.6 * u, 0.8 * u],
    ]) {
      const r = 8 * u,
        outline = [];
      for (let corner = 0; corner <= 3; corner++) {
        const right = corner === 1 || corner === 2,
          low = corner >= 2,
          cx = right ? x2 - d : x1 + d,
          cy = low ? y2 - d : y1 + d;
        for (let k = 0; k <= 6; k++) {
          const a = (pi / 2) * (corner + 1) - ((pi / 2) * k) / 6;
          outline.push([cx + cos(a) * r, cy + sin(a) * r]);
        }
      }
      ink.outline(outline, thick);
    }
  },
  volcano(ink, x, y, size, u, roll) {
    const h = size * (1.0 + roll() * 0.25),
      w = size * 0.85,
      lip = size * 0.2;
    const left = [
        [x - w, y],
        [x - w * 0.55, y - h * 0.4],
        [x - lip, y - h],
      ],
      right = [
        [x + lip, y - h],
        [x + w * 0.5, y - h * 0.42],
        [x + w, y],
      ];
    ink.fill([...left, ...right], 255);
    ink.path(left, 1.1 * u);
    ink.path(right, 1.7 * u);
    ink.outline(
      [
        [x - lip, y - h],
        [x - lip * 0.4, y - h + lip * 0.5],
        [x + lip * 0.5, y - h + lip * 0.35],
        [x + lip, y - h],
        [x, y - h - lip * 0.3],
      ],
      0.9 * u,
      ROOF,
      1,
    );
    ink.path(
      [
        [x + lip * 0.1, y - h + lip * 0.4],
        [x - lip * 0.2, y - h * 0.72],
        [x + lip * 0.3, y - h * 0.5],
      ],
      1.3 * u,
      20,
    );
    for (let k = 1; k <= 5; k++) {
      const t = k / 6,
        sx = x + lip + (w - lip) * t * 0.8,
        sy = y - h * (1 - t);
      ink.line(sx, sy, sx - size * 0.1, sy + size * 0.22, 0.8 * u, 30);
    }
    ink.path(
      [
        [x, y - h - lip * 0.6],
        [x + lip * 0.7, y - h - lip * 1.4],
        [x + lip * 0.1, y - h - lip * 2.2],
        [x + lip * 1.1, y - h - lip * 3],
      ],
      0.9 * u,
      70,
    );
  },
  cactus(ink, x, y, size, u, roll) {
    const s = size * (0.75 + roll() * 0.25),
      side = roll() < 0.5 ? -1 : 1;
    for (const [thick, tone] of [
      [0.2 * s + 1.8 * u, 0],
      [0.2 * s, 255],
    ]) {
      ink.path(
        [
          [x, y],
          [x, y - s * 0.85],
        ],
        thick,
        tone,
      );
      ink.path(
        [
          [x, y - s * 0.3],
          [x + side * s * 0.3, y - s * 0.34],
          [x + side * s * 0.3, y - s * 0.62],
        ],
        thick * 0.8,
        tone,
      );
      ink.path(
        [
          [x, y - s * 0.42],
          [x - side * s * 0.26, y - s * 0.46],
          [x - side * s * 0.26, y - s * 0.7],
        ],
        thick * 0.8,
        tone,
      );
    }
    ink.line(x, y - s * 0.12, x, y - s * 0.76, 0.7 * u, 90);
    ink.line(x - s * 0.3, y, x + s * 0.3, y, 0.9 * u, 40);
  },
};

// ---- towns ----
function house(ink, x, y, s, u) {
  ink.outline(shaped(x, y, s, -0.48, 0, -0.48, -0.55, 0.48, -0.55, 0.48, 0), 0.9 * u);
  ink.outline(shaped(x, y, s, -0.66, -0.5, -0.36, -1.02, 0.36, -1.02, 0.66, -0.5), 0.9 * u, ROOF, 1);
  ink.fill(shaped(x, y, s, -0.1, 0, -0.1, -0.3, 0.12, -0.3, 0.12, 0), 40);
}
function tower(ink, x, y, s, u, high) {
  ink.outline(shaped(x, y, s, -0.27, 0, -0.27, -high, 0.27, -high, 0.27, 0), 0.9 * u);
  ink.outline(shaped(x, y, s, -0.42, -high, 0, -high - 0.85, 0.42, -high), 0.9 * u, ROOF, 1);
  ink.fill(shaped(x, y, s, -0.07, -high + 0.5, -0.07, -high + 0.2, 0.08, -high + 0.2, 0.08, -high + 0.5), 30);
}
function battlements(x, y, s, half, high) {
  // a wall with teeth, as a shape
  const teeth = 2 * floor(half * 2.2 + 0.5) + 1,
    shape = [[x - half * s, y]];
  for (let k = 0; k < teeth; k++) {
    const top = high + (k % 2 === 0 ? 0.16 : 0),
      a = x + ((2 * k) / teeth - 1) * half * s,
      b = x + ((2 * (k + 1)) / teeth - 1) * half * s;
    shape.push([a, y - top * s], [b, y - top * s]);
  }
  return [...shape, [x + half * s, y]];
}
function wall(ink, x, y, s, u, half) {
  ink.outline(battlements(x, y, s, half, 0.55), 1.0 * u);
  ink.fill(shaped(x, y, s, -0.2, 0, -0.2, -0.24, 0, -0.42, 0.2, -0.24, 0.2, 0), 20);
}
function keep(ink, x, y, s, u) {
  ink.outline(battlements(x, y, s, 0.8, 1.9), 1.1 * u);
  for (const at of [-0.4, 0, 0.4])
    ink.fill(shaped(x + at * s, y, s, -0.07, -1.25, -0.07, -1.55, 0.08, -1.55, 0.08, -1.25), 30);
  ink.line(x, y - 2.0 * s, x, y - 3.05 * s, 1.1 * u);
  ink.fill(shaped(x, y, s, 0, -3.05, 0.75, -2.82, 0, -2.58), ROOF, 1);
}
// How far a town reaches from the middle of its foot, in sizes: to each side, up and down.
export const TOWNS = [null, [0.65, 1.0, 0.1], [1.5, 1.5, 0.15], [2.1, 2.7, 0.2], [2.5, 2.7, 0.45], [2.5, 3.8, 0.45]];
export function town(ink, x, y, s, u, level) {
  const at = (what, dx, dy, ...more) => what(ink, x + dx * s, y + dy * s, s, u, ...more);
  if (level === 1) {
    ink.outline(shaped(x, y, s, -0.6, 0, 0, -0.95, 0.6, 0), 1.0 * u, ROOF, 1);
    ink.line(x, y - 0.95 * s, x + 0.1 * s, y, 0.9 * u);
    return;
  }
  if (level === 2) {
    at(house, 0.08, -0.4);
    at(house, -0.8, 0);
    at(house, 0.8, 0.05);
    return;
  }
  if (level === 5) {
    at(keep, 0, -0.75);
    at(tower, -1.15, -0.6, 1.5);
    at(tower, 1.15, -0.6, 1.5);
  } else {
    at(house, -1.05, -0.62);
    at(tower, 0, -0.55, 1.25);
    at(house, 1.05, -0.62);
  }
  at(house, -1.45, 0);
  at(house, -0.5, 0.1);
  at(house, 0.5, 0.1);
  at(house, 1.4, 0);
  if (level >= 4) {
    at(wall, 0, 0.4, 1.95);
    at(tower, -2.05, 0.42, 0.95);
    at(tower, 2.05, 0.42, 0.95);
  }
}

// ---- landscapes ----
export const LANDS = {
  // what stands on the heights and what in the lowlands
  rock: ["peak", "hill"],
  fire: ["volcano", "tuft"],
  woods: ["hill", "tree"],
  pines: ["peak", "pine"],
  desert: ["dune", "palm"],
  prairie: ["dune", "cactus"],
  grass: ["hill", "tuft"],
  alps: ["peak", "tuft"],
};
export const CREATURES = ["serpent", "whale", "kraken"];

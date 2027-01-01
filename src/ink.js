// Two pens with the same strokes. Ink puts points on paper, Quill writes the paths of an SVG, for the parts of the chart that move.
const { floor, ceil, max, min, sqrt } = Math;
const up = (a, b) => a - b;
export const ROOF = 90; // the tone at which the second colour is pure. Darker is on its way to the ink, lighter on its way to the paper

export class Ink {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h).fill(255);
    this.red = new Uint8Array(w * h);
  }
  dot(x, y, strength, tone) {
    if (strength <= 0 || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    if (strength > 1) strength = 1;
    const i = y * this.w + x,
      was = this.px[i];
    this.px[i] = was + (tone - was) * strength + 0.5;
  }
  line(x1, y1, x2, y2, thick, tone = 0, strength = 1) {
    let r = thick / 2;
    const dx = x2 - x1,
      dy = y2 - y1,
      len2 = dx * dx + dy * dy;
    if (r < 0.5) {
      strength = strength * r * 2;
      r = 0.5;
    }
    for (let y = max(0, floor(min(y1, y2) - r)), ye = min(this.h - 1, ceil(max(y1, y2) + r)); y <= ye; y++)
      for (let x = max(0, floor(min(x1, x2) - r)), xe = min(this.w - 1, ceil(max(x1, x2) + r)); x <= xe; x++) {
        let t = len2 > 0 ? ((x - x1) * dx + (y - y1) * dy) / len2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = x - x1 - t * dx,
          ey = y - y1 - t * dy,
          d2 = ex * ex + ey * ey;
        if (d2 < (r + 0.5) * (r + 0.5)) this.dot(x, y, min(1, r + 0.5 - sqrt(d2)) * strength, tone);
      }
  }
  path(shape, thick, tone, strength) {
    for (let i = 1; i < shape.length; i++)
      this.line(shape[i - 1][0], shape[i - 1][1], shape[i][0], shape[i][1], thick, tone, strength);
  }
  disc(cx, cy, r, tone) {
    for (let y = floor(cy - r), ye = ceil(cy + r); y <= ye; y++)
      for (let x = floor(cx - r), xe = ceil(cx + r); x <= xe; x++) {
        const dx = x - cx,
          dy = y - cy;
        this.dot(x, y, r + 0.5 - sqrt(dx * dx + dy * dy), tone);
      }
  }
  bar(x1, y1, x2, y2) {
    x1 = max(0, floor(x1 + 0.5));
    y1 = max(0, floor(y1 + 0.5));
    x2 = min(this.w - 1, floor(x2 + 0.5));
    y2 = min(this.h - 1, floor(y2 + 0.5));
    for (let y = y1; y <= y2; y++) if (x2 >= x1) this.px.fill(0, y * this.w + x1, y * this.w + x2 + 1);
  }
  fill(shape, tone, red = 0) {
    let x1 = Infinity,
      y1 = Infinity,
      x2 = -Infinity,
      y2 = -Infinity;
    for (const p of shape) {
      x1 = min(x1, p[0]);
      y1 = min(y1, p[1]);
      x2 = max(x2, p[0]);
      y2 = max(y2, p[1]);
    }
    x1 = max(0, floor(x1));
    x2 = min(this.w - 1, ceil(x2));
    if (x1 > x2) return;
    const cover = new Float32Array(x2 - x1 + 1);
    for (let y = max(0, floor(y1)), ye = min(this.h - 1, ceil(y2)); y <= ye; y++) {
      cover.fill(0);
      for (let layer = 1; layer <= 4; layer++) {
        const level = y - 0.5 + (layer - 0.5) / 4,
          xs = [];
        let p = shape[shape.length - 1];
        for (const q of shape) {
          if (p[1] <= level !== q[1] <= level) xs.push(p[0] + ((level - p[1]) / (q[1] - p[1])) * (q[0] - p[0]));
          p = q;
        }
        xs.sort(up);
        for (let i = 0; i + 1 < xs.length; i += 2) {
          const a = xs[i],
            b = xs[i + 1];
          for (let x = max(x1, floor(a)), xe = min(x2, ceil(b)); x <= xe; x++) {
            const part = min(b, x + 0.5) - max(a, x - 0.5);
            if (part > 0) cover[x - x1] = cover[x - x1] + part / 4;
          }
        }
      }
      for (let x = x1; x <= x2; x++) {
        this.dot(x, y, cover[x - x1], tone);
        if (cover[x - x1] > 0.5) this.red[y * this.w + x] = red;
      }
    }
  }
  outline(shape, thick, body = 255, red = 0) {
    this.fill(shape, body, red);
    this.path(shape, thick);
    const p = shape[shape.length - 1],
      q = shape[0];
    this.line(p[0], p[1], q[0], q[1], thick);
  }
}

const short = (v) => String(+v.toFixed(1)),
  run = (shape) => shape.map((p) => short(p[0]) + " " + short(p[1])).join("L");
export class Quill {
  constructor(colour) {
    this.colour = colour;
    this.parts = [];
  } // colour(tone, red) names a colour
  stroke(d, thick, tone) {
    const pen = `fill="none" stroke="${this.colour(tone, 0)}" stroke-width="${short(max(0.7, thick))}"`,
      last = this.parts[this.parts.length - 1];
    if (last && last.pen === pen) last.d += d;
    else this.parts.push({ pen, d });
  }
  line(x1, y1, x2, y2, thick, tone = 0) {
    this.stroke(
      "M" +
        run([
          [x1, y1],
          [x2, y2],
        ]),
      thick,
      tone,
    );
  }
  path(shape, thick, tone = 0) {
    this.stroke("M" + run(shape), thick, tone);
  }
  fill(shape, tone, red = 0) {
    this.parts.push({ pen: `fill="${this.colour(tone, red)}"`, d: "M" + run(shape) + "Z" });
  }
  disc(x, y, r, tone) {
    this.parts.push({
      pen: `fill="${this.colour(tone, 0)}"`,
      d: `M${short(x - r)} ${short(y)}a${short(r)} ${short(r)} 0 1 0 ${short(2 * r)} 0a${short(r)} ${short(r)} 0 1 0 ${short(-2 * r)} 0Z`,
    });
  }
  outline(shape, thick, body = 255, red = 0) {
    this.fill(shape, body, red);
    this.stroke("M" + run(shape) + "Z", thick, 0);
  }
  toString() {
    return this.parts.map(({ pen, d }) => `<path ${pen} d="${d}"/>`).join("");
  }
}

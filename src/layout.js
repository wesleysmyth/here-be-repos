// Finds a place for every island: in rows like a ship that sweeps the sea, then pushed apart until nothing overlaps. Arrays count from 1 here.
const { floor, max, min, sqrt, abs } = Math;

function setOut(n, w, area, fixed, rows) {
  const wide = area[2] - area[0],
    tall = area[3] - area[1];
  let taken = 0,
    sum = 0;
  for (const f of fixed) taken = taken + f[2] - f[0];
  for (let i = 1; i <= n; i++) sum = sum + w[i];
  const share = (taken + sum) / rows,
    x = new Float64Array(n + 1),
    y = new Float64Array(n + 1);
  let i = 1,
    gone = 0;
  for (let row = 1; row <= rows; row++) {
    const first = i;
    let width = row === 1 ? taken : 0;
    while (i <= n && n - i >= rows - row && (row === rows || i === first || gone + width + w[i] / 2 <= share * row)) {
      width = width + w[i];
      i++;
    }
    gone = gone + width;
    let at = row === 1 ? taken : 0;
    for (let k = first; k <= i - 1; k++) {
      let along = (at + w[k] / 2) / width;
      if (row % 2 === 0) along = 1 - along;
      x[k] = area[0] + along * wide;
      y[k] = area[1] + ((row - 0.5) / rows) * tall;
      at = at + w[k];
    }
  }
  return [x, y];
}
function settle(n, w, h, area, fixed, rows) {
  const [left, top, right, bottom] = area,
    [x, y] = setOut(n, w, area, fixed, rows);
  const hold = (i) => {
    x[i] = max(left + w[i] / 2, min(right - w[i] / 2, x[i]));
    y[i] = max(top + h[i] / 2, min(bottom - h[i] / 2, y[i]));
  };
  for (let i = 1; i <= n; i++) {
    if (w[i] > right - left || h[i] > bottom - top) return null;
    hold(i);
  }
  let before = Infinity;
  for (let round = 1; round <= 400; round++) {
    let overlap = 0;
    for (let i = 1; i <= n; i++) {
      for (const f of fixed) {
        const dx = x[i] - (f[0] + f[2]) / 2,
          dy = y[i] - (f[1] + f[3]) / 2;
        const ox = (w[i] + f[2] - f[0]) / 2 - abs(dx),
          oy = (h[i] + f[3] - f[1]) / 2 - abs(dy);
        if (ox > 0 && oy > 0) {
          overlap = overlap + min(ox, oy);
          if (ox < oy) x[i] = x[i] + (dx < 0 ? -ox : ox);
          else y[i] = y[i] + (dy < 0 ? -oy : oy);
          hold(i);
        }
      }
      for (let j = i + 1; j <= n; j++) {
        const dx = x[j] - x[i],
          dy = y[j] - y[i],
          ox = (w[i] + w[j]) / 2 - abs(dx),
          oy = (h[i] + h[j]) / 2 - abs(dy);
        if (ox > 0 && oy > 0) {
          overlap = overlap + min(ox, oy);
          if (ox < oy) {
            const by = (dx < 0 ? -ox : ox) * 0.51;
            x[i] = x[i] - by;
            x[j] = x[j] + by;
          } else {
            const by = (dy < 0 ? -oy : oy) * 0.51;
            y[i] = y[i] - by;
            y[j] = y[j] + by;
          }
          hold(i);
          hold(j);
        }
      }
    }
    if (overlap < 0.005) return [x, y];
    if (round % 40 === 0) {
      if (overlap > before * 0.6) return null;
      before = overlap;
    }
  }
  return null;
}
export function pack(items, area, fixed) {
  const n = items.length,
    wide = area[2] - area[0],
    tall = area[3] - area[1],
    w = new Float64Array(n + 1),
    h = new Float64Array(n + 1);
  let room = wide * tall;
  for (const f of fixed) room = room - (f[2] - f[0]) * (f[3] - f[1]);
  const fill = 0.82 - 0.36 / sqrt(n);
  for (let scale = sqrt(room); scale > 4; scale = scale * 0.96) {
    let used = 0,
      sumW = 0,
      sumH = 0;
    for (let i = 1; i <= n; i++) {
      [w[i], h[i]] = items[i - 1].box(scale);
      used = used + w[i] * h[i];
      sumW = sumW + w[i];
      sumH = sumH + h[i];
    }
    if (used < room * fill) {
      const ideal = sqrt((((n * tall) / wide) * sumW) / sumH);
      for (const off of [0.5, 0, 1]) {
        const found = settle(n, w, h, area, fixed, max(1, min(n, floor(ideal + off))));
        if (found)
          return {
            scale,
            places: items.map((_, k) => [found[0][k + 1] - w[k + 1] / 2, found[1][k + 1] - h[k + 1] / 2]),
          };
      }
    }
  }
  return null;
}

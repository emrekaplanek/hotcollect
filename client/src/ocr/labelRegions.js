// Mean ink contrast divided by how uneven the surrounding background is.
function contrastToNoise(gray, contrast, width, box, threshold) {
  let ink = 0,
    inkSum = 0,
    count = 0,
    sum = 0,
    squares = 0;
  for (let y = box.top; y <= box.bottom; y++)
    for (let x = box.left; x <= box.right; x++) {
      const i = y * width + x;
      if (contrast[i] > threshold) {
        ink++;
        inkSum += contrast[i];
      } else if (contrast[i] < threshold / 2) {
        count++;
        sum += gray[i];
        squares += gray[i] * gray[i];
      }
    }
  if (!ink || !count) return 0;
  const mean = sum / count;
  const deviation = Math.sqrt(Math.max(0, squares / count - mean * mean));
  return inkSum / ink / (6 + deviation);
}
// Geometry only: find small, horizontally grouped ink components, not a specific card/model.
export function labelRegions({ data, width, height }) {
  const boxes = [];
  const stride = width + 1,
    integral = new Float64Array((width + 1) * (height + 1)),
    gray = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    let sum = 0;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      gray[i] =
        0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
      sum += gray[i];
      integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1] + sum;
    }
  }
  const contrast = new Int16Array(width * height),
    radius = Math.max(4, Math.round(height * 0.012));
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const l = Math.max(0, x - radius),
        r = Math.min(width, x + radius + 1),
        t = Math.max(0, y - radius),
        b = Math.min(height, y + radius + 1);
      contrast[y * width + x] =
        (integral[b * stride + r] -
          integral[t * stride + r] -
          integral[b * stride + l] +
          integral[t * stride + l]) /
          ((r - l) * (b - t)) -
        gray[y * width + x];
    }
  for (const threshold of [15, 30, 45]) {
    const seen = new Uint8Array(width * height);
    const parts = [];
    const from = Math.floor(height * 0.4),
      to = Math.ceil(height * 0.985);
    scan: for (let y = from; y < to; y++)
      for (let x = 0; x < width; x++) {
        if (parts.length >= 800) break scan;
        const start = y * width + x;
        if (seen[start]) continue;
        seen[start] = 1;
        const dark = (i) => contrast[i] > threshold;
        if (!dark(start)) continue;
        const queue = [start];
        let left = x,
          right = x,
          top = y,
          bottom = y;
        for (let at = 0; at < queue.length; at++) {
          const i = queue[at],
            px = i % width,
            py = Math.floor(i / width);
          left = Math.min(left, px);
          right = Math.max(right, px);
          top = Math.min(top, py);
          bottom = Math.max(bottom, py);
          for (const [nx, ny] of [
            [px - 1, py],
            [px + 1, py],
            [px, py - 1],
            [px, py + 1],
          ]) {
            if (nx < 0 || nx >= width || ny < from || ny >= to) continue;
            const n = ny * width + nx;
            if (seen[n]) continue;
            seen[n] = 1;
            if (dark(n)) queue.push(n);
          }
        }
        const w = right - left + 1,
          h = bottom - top + 1;
        if (
          h >= 3 &&
          h <= Math.max(14, height * 0.035) &&
          w <= h * 24 &&
          queue.length >= 4 &&
          w * h < width * height * 0.008
        )
          parts.push({ left, right, top, bottom, h });
      }
    parts.sort((a, b) => a.left - b.left);
    const groups = [];
    for (const p of parts) {
      const g = groups.find(
        (g) =>
          p.left - g.right <= Math.max(g.h, p.h) * 3 &&
          p.left >= g.right - Math.max(g.h, p.h) &&
          Math.abs((p.top + p.bottom - g.top - g.bottom) / 2) <=
            Math.max(g.h, p.h) * 0.55,
      );
      if (g) {
        g.right = Math.max(g.right, p.right);
        g.top = Math.min(g.top, p.top);
        g.bottom = Math.max(g.bottom, p.bottom);
        g.count++;
      } else groups.push({ ...p, count: 1 });
    }
    for (const g of groups) {
      const w = g.right - g.left + 1,
        h = g.bottom - g.top + 1;
      if (
        // Under five pixels there are only edges, no letters that OCR can read.
        h < 5 ||
        h > Math.max(12, height * 0.025) ||
        (g.count < 5 && w / h < 7 && w * h > width * height * 0.003) ||
        w < width * 0.06 ||
        w > width * 0.85 ||
        w / h < 4
      )
        continue;
      const pad = Math.max(2, Math.round(h * 0.35));
      const b = {
        x: Math.max(0, g.left - pad),
        y: Math.max(0, g.top - pad),
        width: Math.min(width, g.right + pad + 1) - Math.max(0, g.left - pad),
        height: Math.min(height, g.bottom + pad + 1) - Math.max(0, g.top - pad),
        // Printed names sit on a plain part of the card; car and artwork edges do not.
        score:
          (Math.min(g.count, 12) + Math.min(w / h, 12)) *
          contrastToNoise(gray, contrast, width, g, threshold),
      };
      if (
        !boxes.some(
          (a) =>
            Math.abs(a.x - b.x) < h &&
            Math.abs(a.y - b.y) < h * 0.6 &&
            Math.abs(a.width - b.width) < h * 2,
        )
      )
        boxes.push(b);
    }
  }
  return boxes.sort((a, b) => b.score - a.score).slice(0, 14);
}

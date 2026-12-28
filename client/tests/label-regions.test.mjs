import { test } from "node:test";
import assert from "node:assert/strict";
import { labelRegions } from "../src/ocr/labelRegions.js";
function sample(shift = 0) {
  const width = 240,
    height = 300,
    data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const gray = Math.round(130 + (80 * x) / width);
      const i = (y * width + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = gray;
    }
  for (let n = 0; n < 10; n++)
    for (let y = 210 + shift; y < 218 + shift; y++)
      for (let x = 50 + n * 8; x < 54 + n * 8; x++) {
        const i = (y * width + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = 20;
      }
  return { width, height, data };
}
test("finds a tiny line against uneven lighting without any text dictionary", () => {
  const regions = labelRegions(sample());
  assert.ok(
    regions.some(
      (b) =>
        b.x <= 50 &&
        b.x + b.width >= 126 &&
        b.y <= 210 &&
        b.y + b.height >= 218,
    ),
  );
  assert.ok(regions.length <= 14);
});
test("follows text geometry when its position changes", () => {
  const regions = labelRegions(sample(20));
  assert.ok(regions.some((b) => b.y <= 230 && b.y + b.height >= 238));
});
test("a blank image produces no invented text regions", () => {
  assert.deepEqual(
    labelRegions({
      width: 240,
      height: 300,
      data: new Uint8ClampedArray(240 * 300 * 4).fill(255),
    }),
    [],
  );
});
test("a name on a plain label outranks busier artwork above it", () => {
  const image = sample();
  for (let y = 130; y < 160; y++)
    for (let x = 20; x < 220; x++) {
      const i = (y * image.width + x) * 4;
      const v = (x * 37 + y * 91) % 200;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = v;
    }
  const [first] = labelRegions(image);
  assert.ok(first.y <= 210 && first.y + first.height >= 218);
});

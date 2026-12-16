import { test } from "node:test";
import assert from "node:assert/strict";
import { candidatesFromBlocks } from "../src/ocr/cardText.js";
function blocks(...lines) {
  return [
    {
      paragraphs: [
        {
          lines: lines.map(([text, confidence = 95]) => ({
            text,
            words: text.split(" ").map((text) => ({ text, confidence })),
          })),
        },
      ],
    },
  ];
}
test("codes are high confidence whole tokens; series positions, years and branding are not models", () => {
  const r = candidatesFromBlocks(
    blocks(
      ["HOT WHEELS"],
      ["2/10"],
      ["2025"],
      ["© 2020 Mattel"],
      ["HW SCREEN TIME"],
      ["CFH97"],
      ["\'68 COPO CAMARO"],
      ["HWT05", 30],
      ["XCFH97_1"],
    ),
  );
  assert.deepEqual(r.codes, ["CFH97"]);
  assert.deepEqual(r.models, ["\'68 COPO CAMARO"]);
});
test("unreadable and low confidence text produces no candidates", () => {
  assert.deepEqual(candidatesFromBlocks(), {
    codes: [],
    models: [],
    lines: [],
  });
  assert.deepEqual(
    candidatesFromBlocks(blocks(["Nissan Skyline", 20], ["CFH97", 20])),
    { codes: [], models: [], lines: [] },
  );
});

test("bilingual labels use only the model-side confidence", () => {
  const line = {
    text: "HONDA CIVIC CUSTOM / PERSONNALISE 3+",
    words: [
      { text: "HONDA", confidence: 90 },
      { text: "CIVIC", confidence: 91 },
      { text: "CUSTOM", confidence: 80 },
      { text: "/", confidence: 40 },
      { text: "PERSONNALISE", confidence: 25 },
      { text: "3+", confidence: 10 },
    ],
  };
  assert.deepEqual(
    candidatesFromBlocks([{ paragraphs: [{ lines: [line] }] }]).models,
    ["HONDA CIVIC CUSTOM"],
  );
});
test("short genuine model names are kept, while low-confidence edge noise is dropped", () => {
  const b = blocks(["BMW M3"]);
  b[0].paragraphs[0].lines[0].words.unshift({ text: "?", confidence: 10 });
  assert.deepEqual(candidatesFromBlocks(b).models, ["BMW M3"]);
});

test("partly read lines keep an anchor word for the catalog's fuzzy step", () => {
  const r = candidatesFromBlocks([
    {
      paragraphs: [
        {
          lines: [
            {
              text: "‘87 CHEVY CO 3+",
              words: [
                { text: "‘87", confidence: 46 },
                { text: "CHEVY", confidence: 86 },
                { text: "CO", confidence: 23 },
                { text: "3+", confidence: 88 },
              ],
            },
            {
              text: "HOT WHEELS",
              words: [
                { text: "HOT", confidence: 95 },
                { text: "WHEELS", confidence: 95 },
              ],
            },
            {
              text: "ab CO",
              words: [
                { text: "ab", confidence: 95 },
                { text: "CO", confidence: 30 },
              ],
            },
          ],
        },
      ],
    },
  ]);
  assert.deepEqual(r.lines, [{ text: "‘87 CHEVY CO", anchor: "CHEVY" }]);
});

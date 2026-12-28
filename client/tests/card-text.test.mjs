import { test } from "node:test";
import assert from "node:assert/strict";
import {
  candidatesFromBlocks,
  catalogSteps,
  lastSteps,
  looseLines,
} from "../src/ocr/cardText.js";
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
  // "HW …" can be the car as well as a series, so it is kept but tried last.
  assert.deepEqual(r.models, ["\'68 COPO CAMARO", "HW SCREEN TIME"]);
  assert.ok(r.lines.every((l) => !/HW/.test(l.text)));
});
test("unreadable and low confidence text produces no candidates", () => {
  assert.deepEqual(candidatesFromBlocks(), {
    codes: [],
    models: [],
    lines: [],
    loose: [],
  });
  const weak = candidatesFromBlocks(
    blocks(["Nissan Skyline", 19], ["CFH97", 20]),
  );
  assert.deepEqual(weak, { codes: [], models: [], lines: [], loose: [] });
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

test("a slash inside a name stays, a translation or series position after a slash does not", () => {
  const models = (text) => candidatesFromBlocks(blocks([text])).models;
  assert.deepEqual(models("24/SEVEN"), ["24/SEVEN"]);
  assert.deepEqual(models("1970 DODGE CHARGER R/T"), [
    "1970 DODGE CHARGER R/T",
  ]);
  assert.deepEqual(models("DODGE VIPER RT/10"), ["DODGE VIPER RT/10"]);
  assert.deepEqual(models("HONDA CIVIC CUSTOM/PERSONNALISE"), [
    "HONDA CIVIC CUSTOM",
  ]);
  assert.deepEqual(models("6/10"), []);
});
test("a slashed name scored near zero is rescued only by clearly read letters", () => {
  const read = (confidence) =>
    candidatesFromBlocks([
      {
        paragraphs: [
          {
            lines: [
              {
                text: "24/SEVEN",
                words: [
                  {
                    text: "24/SEVEN",
                    confidence: 0,
                    symbols: [..."24/SEVEN"].map((text) => ({
                      text,
                      confidence,
                    })),
                  },
                ],
              },
            ],
          },
        ],
      },
    ]);
  assert.deepEqual(read(95).models, ["24/SEVEN"]);
  assert.deepEqual(read(95).lines, [{ text: "24 SEVEN", anchor: "SEVEN" }]);
  assert.deepEqual(read(40), {
    codes: [],
    models: [],
    lines: [],
    loose: [],
  });
});
test("the brand in front of a name is dropped, and a clear short make can anchor", () => {
  const r = candidatesFromBlocks(
    blocks(["Hot Wheels BMW M3 GTZ"], ["HOT WHEELS PREMIUM"]),
  );
  assert.deepEqual(r.models, ["BMW M3 GTZ"]);
  assert.deepEqual(r.lines, [{ text: "BMW M3 GTZ", anchor: "BMW" }]);
  assert.deepEqual(candidatesFromBlocks(blocks(["BMW M3 GTZ", 85])).lines, []);
});

test("a series label is not a name, a name that contains the word is", () => {
  const { models } = candidatesFromBlocks(
    blocks(
      ["SILVER SERIES"],
      ["MERCEDES-BENZ SLS AMG COUPE BLACK SERIES"],
      ["Land Rover Series II"],
    ),
  );
  assert.deepEqual(models, [
    "MERCEDES-BENZ SLS AMG COUPE BLACK SERIES",
    "Land Rover Series II",
  ]);
  // A trade mark sign read as letters is dropped, a name that ends in "TM" is not.
  assert.deepEqual(
    candidatesFromBlocks(blocks(["HW ARMORED TRUCKTM"], ["KTM X-BOW"])).models,
    ["KTM X-BOW", "HW ARMORED TRUCK"],
  );
});
test("unclear lines are kept for the last comparison, short ones only from a label area", () => {
  const read = blocks(["SCOGPA DI FUES0", 30], ["BATWING", 5], ["—— |", 60]);
  assert.deepEqual(
    looseLines(read).map((l) => l.text),
    ["SCOGPA DI FUES0"],
  );
  assert.deepEqual(
    looseLines(read, 5, 0).map((l) => l.text),
    ["SCOGPA DI FUES0", "BATWING"],
  );
});
test("catalog steps try the fullest name first and a lone make last", () => {
  const read = candidatesFromBlocks(
    blocks(["NISSAN", 96], ["1998 NISSAN MAXIMA", 70], ["SKYLINE GT-R (R", 90]),
  );
  const steps = catalogSteps(read);
  assert.deepEqual(steps[0], {
    mode: "model",
    params: { ocrModel: "1998 NISSAN MAXIMA" },
  });
  assert.deepEqual(steps.at(-1).params, {
    ocrModel: "SKYLINE GT-R (R",
    ocrPrefix: true,
  });
  assert.ok(
    !steps.some((s) => s.mode === "prefix" && s.params.ocrModel === "NISSAN"),
  );
  const last = lastSteps([read]);
  assert.equal(last[0].mode, "loose");
  assert.ok(last[0].params.ocrLoose.split("|").length <= 24);
  assert.deepEqual(last.at(-1), {
    mode: "prefix",
    params: { ocrModel: "NISSAN", ocrPrefix: true },
  });
  assert.deepEqual(lastSteps([]), []);
});

test("a short name that reads well but is misspelt is compared as a whole, a series label is not", () => {
  const steps = catalogSteps(
    candidatesFromBlocks(blocks(["MOD HILL"], ["HW SCREEN TIME"])),
  );
  assert.deepEqual(
    steps.filter((s) => s.mode === "loose").map((s) => s.params.ocrLoose),
    ["MOD HILL"],
  );
});

test("what is left of a year in front of the name is compared before the bare name", () => {
  const read = candidatesFromBlocks(
    blocks(["CHEVY SILVERADO", 80], ["3 CHEVY SILVERADO", 70]),
  );
  assert.deepEqual(
    catalogSteps(read)
      .slice(0, 3)
      .map((s) => [s.mode, Object.values(s.params)[0]]),
    [
      ["model", "3 CHEVY SILVERADO"],
      ["loose", "3 CHEVY SILVERADO"],
      ["model", "CHEVY SILVERADO"],
    ],
  );
  // Words in front are not a year.
  assert.deepEqual(
    catalogSteps(
      candidatesFromBlocks(
        blocks(["CHEVY SILVERADO", 80], ["MY CHEVY SILVERADO", 70]),
      ),
    )
      .slice(0, 2)
      .map((s) => s.mode),
    ["model", "model"],
  );
});

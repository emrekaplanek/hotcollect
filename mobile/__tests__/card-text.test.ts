import { candidatesFromLines, catalogSteps, lastSteps, looseLines, type Line } from "@/lib/card-text";
/** The same cases as client/tests/card-text.test.mjs. */
const lines = (...rows: [string, number?][]): Line[] => rows.map(([text, confidence = 95]) => ({ text, words: text.split(" ").map((t) => ({ text: t, confidence })) }));
test("codes are high confidence whole tokens; series positions, years and branding are not models", () => {
  const r = candidatesFromLines(lines(["HOT WHEELS"], ["2/10"], ["2025"], ["© 2020 Mattel"], ["HW SCREEN TIME"], ["CFH97"], ["'68 COPO CAMARO"], ["HWT05", 30], ["XCFH97_1"]));
  expect(r.codes).toEqual(["CFH97"]);
  expect(r.models).toEqual(["'68 COPO CAMARO", "HW SCREEN TIME"]);
});
test("unreadable and low confidence text produces no candidates", () => {
  const none = { codes: [], models: [], lines: [], loose: [] };
  expect(candidatesFromLines()).toEqual(none);
  expect(candidatesFromLines(lines(["Nissan Skyline", 19], ["CFH97", 19]))).toEqual(none);
});
test("bilingual labels use only the model-side confidence", () => {
  const words = [["HONDA", 90], ["CIVIC", 91], ["CUSTOM", 80], ["/", 40], ["PERSONNALISE", 25], ["3+", 10]].map(([text, confidence]) => ({ text: String(text), confidence: Number(confidence) }));
  expect(candidatesFromLines([{ text: "HONDA CIVIC CUSTOM / PERSONNALISE 3+", words }]).models).toEqual(["HONDA CIVIC CUSTOM"]);
});
test("short genuine names are kept, low-confidence edge noise is dropped", () => {
  const [line] = lines(["BMW M3"]);
  line.words.unshift({ text: "?", confidence: 10 });
  expect(candidatesFromLines([line]).models).toEqual(["BMW M3"]);
});
test("partly read lines keep an anchor word", () => {
  const words = [["‘87", 46], ["CHEVY", 86], ["CO", 23], ["3+", 88]].map(([text, confidence]) => ({ text: String(text), confidence: Number(confidence) }));
  expect(candidatesFromLines([{ text: "‘87 CHEVY CO 3+", words }, ...lines(["HOT WHEELS"])]).lines).toEqual([{ text: "‘87 CHEVY CO", anchor: "CHEVY" }]);
});
test("a slash inside a name stays, a translation or series position after a slash does not", () => {
  const models = (text: string) => candidatesFromLines(lines([text])).models;
  expect(models("24/SEVEN")).toEqual(["24/SEVEN"]);
  expect(models("1970 DODGE CHARGER R/T")).toEqual(["1970 DODGE CHARGER R/T"]);
  expect(models("DODGE VIPER RT/10")).toEqual(["DODGE VIPER RT/10"]);
  expect(models("HONDA CIVIC CUSTOM/PERSONNALISE")).toEqual(["HONDA CIVIC CUSTOM"]);
  expect(models("6/10")).toEqual([]);
  expect(candidatesFromLines(lines(["24/SEVEN"])).lines).toEqual([{ text: "24 SEVEN", anchor: "SEVEN" }]);
});
test("the brand in front of a name is dropped, and a clear short make can anchor", () => {
  const r = candidatesFromLines(lines(["Hot Wheels BMW M3 GTZ"], ["HOT WHEELS PREMIUM"]));
  expect(r.models).toEqual(["BMW M3 GTZ"]);
  expect(r.lines).toEqual([{ text: "BMW M3 GTZ", anchor: "BMW" }]);
  expect(candidatesFromLines(lines(["BMW M3 GTZ", 85])).lines).toEqual([]);
});
test("a series label is not a name, a name that contains the word is; trademark signs are dropped", () => {
  const { models } = candidatesFromLines(lines(["SILVER SERIES"], ["MERCEDES-BENZ SLS AMG COUPE BLACK SERIES"], ["HW ARMORED TRUCK™M"]));
  expect(models).toEqual(["MERCEDES-BENZ SLS AMG COUPE BLACK SERIES", "HW ARMORED TRUCK"]);
  expect(candidatesFromLines(lines(["HW ARMORED TRUCKTM"], ["KTM X-BOW"])).models).toEqual(["KTM X-BOW", "HW ARMORED TRUCK"]);
});
test("unclear lines are kept for the whole-name comparison", () => {
  expect(looseLines(lines(["SCOGPA DI FUES0", 30], ["BMW MI", 60], ["—— |", 60])).map((l) => l.text)).toEqual(["BMW MI", "SCOGPA DI FUES0"]);
});
test("catalog steps try the fullest name first, lines around one word and lone words last", () => {
  const read = candidatesFromLines(lines(["NISSAN", 96], ["1998 NISSAN MAXIMA", 70]));
  const steps = catalogSteps(read);
  expect(steps[0]).toEqual({ mode: "model", params: { ocrModel: "1998 NISSAN MAXIMA" } });
  expect(steps.some((s) => s.mode === "fuzzy" || s.mode === "prefix")).toBe(false);
  expect(lastSteps([read]).map((s) => s.mode)).toEqual(["loose", "fuzzy", "prefix"]);
  expect(lastSteps([])).toEqual([]);
});
test("a short name that reads well but is misspelt is compared as a whole, a series label is not", () => {
  const steps = catalogSteps(candidatesFromLines(lines(["MOD HILL"], ["HW SCREEN TIME"])));
  expect(steps.filter((s) => s.mode === "loose").map((s) => s.params.ocrLoose)).toEqual(["MOD HILL"]);
});
test("what is left of a year in front of the name is compared before the bare name", () => {
  const steps = catalogSteps(candidatesFromLines(lines(["CHEVY SILVERADO", 80], ["3 CHEVY SILVERADO", 70])));
  expect(steps.slice(0, 3).map((s) => [s.mode, Object.values(s.params)[0]])).toEqual([["model", "3 CHEVY SILVERADO"], ["loose", "3 CHEVY SILVERADO"], ["model", "CHEVY SILVERADO"]]);
  // Words in front are not a year.
  const words = catalogSteps(candidatesFromLines(lines(["CHEVY SILVERADO", 80], ["MY CHEVY SILVERADO", 70])));
  expect(words.slice(0, 2).map((s) => s.mode)).toEqual(["model", "model"]);
});

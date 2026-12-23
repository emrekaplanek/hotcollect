import { candidatesFromLines, type Line } from "@/lib/card-text";
/** The same cases as client/tests/card-text.test.mjs. */
const lines = (...rows: [string, number?][]): Line[] => rows.map(([text, confidence = 95]) => ({ text, words: text.split(" ").map((t) => ({ text: t, confidence })) }));
test("codes are high confidence whole tokens; series positions, years and branding are not models", () => {
  const r = candidatesFromLines(lines(["HOT WHEELS"], ["2/10"], ["2025"], ["© 2020 Mattel"], ["HW SCREEN TIME"], ["CFH97"], ["'68 COPO CAMARO"], ["HWT05", 30], ["XCFH97_1"]));
  expect(r.codes).toEqual(["CFH97"]);
  expect(r.models).toEqual(["'68 COPO CAMARO"]);
});
test("unreadable and low confidence text produces no candidates", () => {
  const none = { codes: [], models: [], lines: [] };
  expect(candidatesFromLines()).toEqual(none);
  expect(candidatesFromLines(lines(["Nissan Skyline", 20], ["CFH97", 20]))).toEqual(none);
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

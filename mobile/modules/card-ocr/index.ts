import { requireNativeModule } from "expo";

export type Box = { x0: number; y0: number; x1: number; y1: number };
export type Word = { text: string; confidence: number; bbox?: Box };
export type Line = { text: string; confidence?: number; bbox?: Box; words: Word[] };
/** Left, top, right and bottom as fractions of the photo. */
export type Area = readonly [number, number, number, number];
/** `light`: light or coloured print on a dark card, turned into dark on white. `turned`: a name printed bottom to top. */
export type Mode = "plain" | "light" | "turned";
type Native = {
  /** Reads one area of the photo, enlarged by `scale`. Nothing is stored, logged or sent. */
  recognize(base64: string, area: Area, scale: number, mode: Mode): Promise<Line[]>;
  /** Average brightness of the photo, 0 to 255. */
  brightness(base64: string): Promise<number>;
};
export default requireNativeModule<Native>("CardOcr");

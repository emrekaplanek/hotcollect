import { requireNativeModule } from "expo";

export type Box = { x0: number; y0: number; x1: number; y1: number };
export type Word = { text: string; confidence: number; bbox?: Box };
export type Line = { text: string; confidence?: number; bbox?: Box; words: Word[] };
type Native = {
  /** Reads a horizontal band (fractions of the height), enlarged by `scale`. Nothing is stored, logged or sent. */
  recognize(base64: string, top: number, bottom: number, scale: number): Promise<Line[]>;
  /** Average brightness of the photo, 0 to 255. */
  brightness(base64: string): Promise<number>;
};
export default requireNativeModule<Native>("CardOcr");

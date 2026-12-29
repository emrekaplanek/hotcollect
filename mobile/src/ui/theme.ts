import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/** The same tokens as client/src/tokens.css. */
const light = {
  bg: "#eef0f2", surface: "#ffffff", text: "#1c1f24", muted: "#595e67", line: "#d9dde1", hover: "#e7eaed", photo: "#ffffff", photoInk: "#595e67",
  accent: "#f97316", accentText: "#ae4205", accentSoft: "#fff0e5", onAccent: "#25170e", gold: "#d4af37", goldInk: "#7b5b00", goldSoft: "#fbf3d9",
  success: "#197b3c", owned: "#15803d", error: "#bd2323", errorSoft: "#fdeaea", shade: "rgba(20,22,26,0.45)",
};
const dark: typeof light = {
  bg: "#15171b", surface: "#1c1f24", text: "#f3f2ee", muted: "#a5a6ae", line: "#34373e", hover: "#282c33", photo: "#e6e8eb", photoInk: "#4f545c",
  accent: "#f97316", accentText: "#ffa46b", accentSoft: "#36261e", onAccent: "#25170e", gold: "#d4af37", goldInk: "#e9c95b", goldSoft: "#332c17",
  success: "#69d68d", owned: "#15803d", error: "#ff9292", errorSoft: "#3a2224", shade: "rgba(0,0,0,0.6)",
};
export type Colors = typeof light;
export type ThemeChoice = "system" | "light" | "dark";
export const palettes = { light, dark };
export const resolveTheme = (choice: ThemeChoice, system: "light" | "dark" | null | undefined) =>
  choice === "system" ? (system === "dark" ? "dark" : "light") : choice;

export const radius = { s: 8, m: 14, l: 20 };
export const space = { s: 8, m: 14, l: 20, xl: 28 };
export const TOUCH = 44;
export const fonts = {
  regular: "Inter_400Regular", medium: "Inter_500Medium", bold: "Inter_700Bold",
  display: "PlusJakartaSans_800ExtraBold", heading: "PlusJakartaSans_700Bold",
};

export function useReducedMotion() {
  const [reduced, set] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => live && set(v));
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", set);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

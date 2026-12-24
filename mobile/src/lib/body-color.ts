/** Same table and rules as client/src/bodyColor.js: catalog colour names become a swatch, unknown names get none. */
const COLORS: [RegExp, string][] = [
  [/gunmetal/, "#4c5359"], [/zamac|plated|chrome|raw/, "#a9afb5"], [/silver|aluminium|aluminum/, "#bcc2c8"], [/navy|indigo/, "#1f2f5c"],
  [/turquoise|aqua/, "#22b3b8"], [/teal/, "#0f7f82"], [/burgundy|maroon|wine/, "#6f1a2b"], [/lavender|lilac/, "#ab9bd3"], [/lime/, "#8fc926"],
  [/olive/, "#6f7434"], [/seafoam|mint/, "#8fd3b6"], [/magenta|fuchsia/, "#c8207e"], [/pink/, "#ec6fa6"], [/purple|violet/, "#6d3fa3"],
  [/copper|bronze/, "#a8653a"], [/tan|beige|sand|khaki/, "#c9ae84"], [/brown/, "#6e4a30"], [/gold/, "#c79b3b"], [/ivory|cream/, "#efe6cf"],
  [/orange/, "#ee6c14"], [/yellow/, "#f2c50f"], [/blue/, "#2563c4"], [/green/, "#23854a"], [/red|rosso/, "#cf2027"], [/gr[ae]y/, "#858b92"],
  [/black|nero/, "#1b1d20"], [/white|pearl/, "#fbfbfa"],
];
const mix = (hex: string, target: number, share: number) =>
  "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - share) + target * share).toString(16).padStart(2, "0")).join("");
const shade = (hex: string, name: string) =>
  /\b(light|baby|sky|pale|powder|racing blue)\b/.test(name) ? mix(hex, 255, 0.42) : /\bdark\b/.test(name) ? mix(hex, 0, 0.38) : hex;

/** One colour, or two for a two-tone body; empty when the name is not recognised. */
export const swatch = (value: unknown): string[] =>
  String(value || "").toLowerCase().split(/\band\b|[/,&+]/).flatMap((name) => {
    const found = COLORS.find(([pattern]) => pattern.test(name));
    return found ? [shade(found[1], name)] : [];
  }).slice(0, 2);

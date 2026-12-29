// Catalog colour names ("Metalflake Dark Blue") turned into a small swatch, because
// colour is what tells two variants of the same casting apart. The name always stays
// next to it; a name that is not recognised simply gets no swatch.
const COLORS = [
  [/gunmetal/, "#4c5359"],
  [/zamac|plated|chrome|raw/, "#a9afb5"],
  [/silver|aluminium|aluminum/, "#bcc2c8"],
  [/navy|indigo/, "#1f2f5c"],
  [/turquoise|aqua/, "#22b3b8"],
  [/teal/, "#0f7f82"],
  [/burgundy|maroon|wine/, "#6f1a2b"],
  [/lavender|lilac/, "#ab9bd3"],
  [/lime/, "#8fc926"],
  [/olive/, "#6f7434"],
  [/seafoam|mint/, "#8fd3b6"],
  [/magenta|fuchsia/, "#c8207e"],
  [/pink/, "#ec6fa6"],
  [/purple|violet/, "#6d3fa3"],
  [/copper|bronze/, "#a8653a"],
  [/tan|beige|sand|khaki/, "#c9ae84"],
  [/brown/, "#6e4a30"],
  [/gold/, "#c79b3b"],
  [/ivory|cream/, "#efe6cf"],
  [/orange/, "#ee6c14"],
  [/yellow/, "#f2c50f"],
  [/blue/, "#2563c4"],
  [/green/, "#23854a"],
  [/red|rosso/, "#cf2027"],
  [/gr[ae]y/, "#858b92"],
  [/black|nero/, "#1b1d20"],
  [/white|pearl/, "#fbfbfa"],
];
const shade = (hex, name) =>
  /\b(light|baby|sky|pale|powder|racing blue)\b/.test(name)
    ? `color-mix(in srgb, ${hex}, white 42%)`
    : /\bdark\b/.test(name)
      ? `color-mix(in srgb, ${hex}, black 38%)`
      : hex;
export function swatch(value) {
  const parts = String(value || "")
    .toLowerCase()
    .split(/\band\b|[/,&+]/)
    .map((name) => {
      const found = COLORS.find(([pattern]) => pattern.test(name));
      return found && shade(found[1], name);
    })
    .filter(Boolean)
    .slice(0, 2);
  if (!parts.length) return null;
  return parts.length === 1
    ? parts[0]
    : `linear-gradient(135deg, ${parts[0]} 50%, ${parts[1]} 50%)`;
}

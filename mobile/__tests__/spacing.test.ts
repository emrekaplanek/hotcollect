import { parse } from "@babel/parser";
import traverse from "@babel/traverse";
import fs from "fs";
import path from "path";

const root = path.resolve(__dirname, "..");
const texts: Record<string, string> = {};
const folder = path.join(root, "../localization/tr-TR");
for (const name of fs.readdirSync(folder)) Object.assign(texts, JSON.parse(fs.readFileSync(path.join(folder, name), "utf8")));

/** Translated texts are stored without spaces at their ends, so JSX must put the space between a text and its neighbour. */
function joined(file: string, code: string) {
  const found: string[] = [];
  const edge = (node: any, end: boolean): string | null => {
    if (node?.type === "JSXText") return node.value.trim() || !/\n/.test(node.value) ? (end ? node.value.slice(-1) : node.value[0]) : null;
    if (node?.type !== "JSXExpressionContainer") return null;
    const e = node.expression;
    if (e.type === "JSXEmptyExpression") return null;
    if (e.type === "StringLiteral") return end ? e.value.slice(-1) : e.value[0];
    if (e.type === "CallExpression" && e.callee.name === "_t") { const text = texts[e.arguments[0].value] ?? "x"; return end ? text.slice(-1) : text[0]; }
    // A condition or a template can bring its own space; only plain values are certain.
    return ["Identifier", "MemberExpression", "CallExpression"].includes(e.type) ? "x" : null;
  };
  const check = (children: any[]) => {
    const list = children.filter((c) => !(c.type === "JSXText" && !c.value.trim() && /\n/.test(c.value)));
    list.forEach((right, i) => {
      const left = list[i - 1];
      const isText = (n: any) => n?.type === "JSXExpressionContainer" && n.expression.type === "CallExpression" && n.expression.callee.name === "_t";
      if (!left || (!isText(left) && !isText(right))) return;
      const a = edge(left, true), b = edge(right, false);
      if (a && b && /[\p{L}\p{N}.,:;!?)}]/u.test(a) && /[\p{L}\p{N}({]/u.test(b)) found.push(`${file}:${right.loc.start.line}`);
    });
  };
  traverse(parse(code, { sourceType: "module", plugins: ["jsx", "typescript"] }), { JSXElement: (p) => check(p.node.children), JSXFragment: (p) => check(p.node.children) });
  return found;
}

test("the check sees a text joined to a number", () => {
  expect(joined("a", '<T>{_t("m_da08cfed")}{number(1)}</T>')).toEqual(["a:1"]);
  expect(joined("a", '<T>{_t("m_da08cfed")}{" "}{number(1)}</T>')).toEqual([]);
});
test("no translated text is joined to the text or number next to it", () => {
  const files = (fs.readdirSync(path.join(root, "src"), { recursive: true }) as string[]).filter((n) => n.endsWith(".tsx"));
  expect(files.length).toBeGreaterThan(30);
  expect(files.flatMap((n) => joined(n, fs.readFileSync(path.join(root, "src", n), "utf8")))).toEqual([]);
});

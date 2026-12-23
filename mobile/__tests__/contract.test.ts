import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
import contract from "../../contracts/mobile-1.0.0.json";

/** The backend promises only what the contract lists, so a call outside it would break without any warning. */
const files = (folder: string): string[] => readdirSync(folder).flatMap((name) => (statSync(join(folder, name)).isDirectory() ? files(join(folder, name)) : /\.tsx?$/.test(name) ? [join(folder, name)] : []));
const shape = (path: string) => path.replace(/\$\{[^}]*\}/g, "{}").split("?")[0];
test("every address in the app is in the contract", () => {
  const known = new Set(contract.routes.map((r) => r.split(" ")[1].replace("/api/v1", "")));
  // One literal of the app may stand for several addresses, for example /garages/{id}/${kind}.
  const serves = (path: string) => [...known].some((k) => k === path || new RegExp("^" + path.split("{}").map((p) => p.replace(/[.*+?^$()|[\]\\]/g, "\\$&")).join("[^?]*") + "$").test(k));
  const found = files(join(__dirname, "../src")).flatMap((file) =>
    [...readFileSync(file, "utf8").matchAll(/(?:request|useResource|call|apiImage)(?:<[^(]*?>)?\((?:`([^`]*)`|"([^"]*)")(\s*\+)?/g)].map((m) => shape(m[1] ?? m[2]) + (m[3] ? "{}" : "")));
  expect(found.length).toBeGreaterThan(80);
  expect([...new Set(found)].filter((path) => path !== "/api/v1{}" && !serves(path))).toEqual([]);
});

// The rules of the ten exercise types: when one is finished, and what was missed.
import type { Values } from "./answers";
import type { Exercise } from "./paper";

export const VERDICTS = ["Supported", "Weak", "Not tested"];

export const hash = (s: string) => {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 9973;
  return h;
};

export type Placed = Record<string, string>;
export const placed = (a: Values) => (a.m || {}) as Placed;
/** The places to fill, by the id of the part that belongs there. */
export const places = (x: Exercise) => (x.type === "map" ? x.blanks : x.type === "match" ? x.items.map((i) => i.id) : []);
/** A bet that was never moved counts as the middle of its scale. */
export const bet = (a: Values, i: number, t: { min: number; max: number }) => (a[`p${i}`] as number | undefined) ?? (t.min + t.max) / 2;

export function finished(x: Exercise, a: Values): boolean {
  switch (x.type) {
    case "choice": return a.i != null;
    case "map":
    case "match": return places(x).every((id) => placed(a)[id] === id);
    case "derive": return x.steps.every((_, i) => a[`s${i}`] != null);
    case "judge": return x.claims.every((_, i) => a[`c${i}`] != null);
    case "visual": return a.answered !== undefined;
    case "predict":
    case "compute":
    case "code":
    case "write": return !!a.ok;
    default: return false;
  }
}

/** What the student got wrong the first time, in the words of the exercise. Feeds the blindspots. */
export function misses(x: Exercise, a: Values): string[] {
  if (!finished(x, a)) return [];
  switch (x.type) {
    case "choice": return a.i === x.answer ? [] : [x.q];
    case "derive": return x.steps.filter((s, i) => a[`s${i}`] !== s.answer).map((s) => s.q);
    case "judge": return x.claims.filter((c, i) => a[`c${i}`] !== c.verdict).map((c) => c.text);
    case "compute": return a.shown || a.missed ? [x.q] : [];
    case "predict": return x.items.filter((t, i) => Math.abs(bet(a, i, t) - t.actual) > (t.max - t.min) * 0.15).map((t) => t.label);
    default: return [];
  }
}

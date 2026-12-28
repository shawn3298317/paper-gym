"use client";
import { useState, type ReactNode } from "react";
import type { Values } from "@/lib/answers";
import { hash, placed } from "@/lib/exercises";

/** Putting parts in their places. Choose a part, then a place. A filled place gives its part back. */
export function useParts(ids: string[], a: Values, put: (v: Values) => void) {
  const [held, hold] = useState<string | null>(null);
  const at = placed(a), used = new Set(Object.values(at));
  const left = ids.filter((id) => !used.has(id)).sort((x, y) => hash(x) - hash(y));
  const done = ids.every((id) => at[id] === id), full = !left.length;
  return {
    at, left, done, held,
    hold: (id: string) => hold(held === id ? null : id),
    wrong: (place: string) => full && at[place] !== place,
    tap(place: string) {
      if (done) return;
      const next = { ...at };
      if (next[place]) delete next[place];
      else if (held) next[place] = held;
      else return;
      hold(null);
      put({ m: next });
    },
  };
}

export function Tray({ parts, name, finish }: { parts: ReturnType<typeof useParts>; name: (id: string) => string; finish: ReactNode }) {
  const { left, held, done } = parts;
  const hint = done ? finish : !left.length ? "The orange ones are misplaced. Choose one to take it out." : held ? `Now choose the place for ${name(held)}.` : "Choose a part, then its place.";
  return (
    <div className={`mt-8 rounded-[14px] bg-brand px-5 py-5 text-white sm:px-7 ${done ? "" : "sticky bottom-3 z-10 shadow-xl"}`}>
      <p role="status" className="text-[17px] font-medium">{hint}</p>
      {left.length > 0 && (
        <div className="mt-3.5 flex flex-wrap gap-2.5">
          {left.map((id) => (
            <button key={id} type="button" data-part={id} aria-pressed={held === id} onClick={() => parts.hold(id)}
              className={`min-h-12 rounded-[10px] border-2 border-white px-4 py-2 text-left font-semibold transition-colors ${held === id ? "bg-white text-[#2438c9]" : "hover:bg-brand-deep"}`}>
              {name(id)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

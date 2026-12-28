"use client";
import type { ReactNode } from "react";
import type { Values } from "@/lib/answers";
import type { Exercise } from "@/lib/paper";
import { Option, type Tone } from "@/components/ui";

/** What every exercise type gets. `put` saves; there is no other way to keep something. */
export interface Play<X extends Exercise> { x: X; a: Values; put: (v: Values) => void; done: boolean }

export const Question = ({ children }: { children: ReactNode }) =>
  <h2 className="max-w-[34em] text-[clamp(20px,2.4vw,26px)] leading-tight font-semibold tracking-tight">{children}</h2>;

export const Because = ({ children }: { children: ReactNode }) =>
  <p className="arrive max-w-[66ch] text-[17px] whitespace-pre-wrap">{children}</p>;

export const inputClass = "w-full rounded-[10px] border-[1.5px] border-field bg-page px-3.5 py-2.5 disabled:border-line disabled:text-soft";

export function Options({ name, options, chosen, right, pick }: { name: string; options: string[]; chosen?: number; right: number; pick: (i: number) => void }) {
  const answered = chosen != null;
  return (
    <div className="flex max-w-[820px] flex-col gap-2.5">
      {options.map((text, i) => {
        const tone: Tone = !answered ? null : i === right ? "good" : i === chosen ? "bad" : null;
        const tag = tone === "good" ? (chosen === right ? "Your answer, right" : "Right") : tone === "bad" ? "Your answer" : "";
        return <Option key={i} text={text} tone={tone} tag={tag} disabled={answered} onClick={() => pick(i)} {...{ [`data-${name}`]: i }} />;
      })}
    </div>
  );
}

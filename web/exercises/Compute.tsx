import { useState } from "react";
import { Button, Equation } from "@/components/ui";
import type { Compute as X } from "@/lib/paper";
import { Because, inputClass, Question, type Play } from "./kit";

export function Compute({ x, a, put }: Play<X>) {
  const [hint, setHint] = useState("");
  const text = String(a.t ?? "");
  const check = () => {
    const v = parseFloat(text.replace(/,/g, ""));
    if (isNaN(v)) return setHint("Type a number first.");
    if (Math.abs(v - x.answer) <= x.tol) return put({ ok: 1 });
    put({ missed: 1 });
    setHint(x.hints?.find((h) => Math.abs(h.near - v) <= x.tol)?.text || "Not yet. Try again, or show the working.");
  };
  return (
    <div className="flex flex-col gap-5">
      {x.setup && <Equation className="rounded-[10px] bg-panel px-5 py-4 text-xl not-italic">{x.setup}</Equation>}
      <Question>{x.q}</Question>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (!a.ok) check(); }}>
        <label htmlFor="num" className="text-soft">Work it out on paper, then type it</label>
        <div className="flex flex-wrap items-center gap-3">
          <input id="num" type="text" inputMode="decimal" autoComplete="off" value={text} disabled={!!a.ok} onChange={(e) => { setHint(""); put({ t: e.target.value }); }} className={`h-13 max-w-[220px] text-2xl tabular-nums ${inputClass}`} />
          {!a.ok && <><Button type="submit" look="primary" size="lg" data-num>Check</Button><Button size="lg" data-shown onClick={() => put({ ok: 1, shown: 1 })}>Show the working</Button></>}
          {!!a.ok && <strong className={`font-semibold ${a.shown ? "text-soft" : "text-good"}`}>{a.shown ? `The answer is ${x.answer}` : "Right"}</strong>}
        </div>
      </form>
      <p role="status" className="max-w-[60ch] font-medium text-bad empty:hidden">{a.ok ? "" : hint}</p>
      {!!a.ok && <Because>{x.why}</Because>}
    </div>
  );
}

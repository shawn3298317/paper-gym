import { useState } from "react";
import { Button, Equation } from "@/components/ui";
import type { Derive as X } from "@/lib/paper";
import { Because, Options, Question, type Play } from "./kit";

export function Derive({ x, a, put }: Play<X>) {
  const at = (i: number) => a[`s${i}`] as number | undefined;
  const first = x.steps.findIndex((_, i) => at(i) == null);
  const reach = first === -1 ? x.steps.length - 1 : first;
  const [open, setOpen] = useState(reach);
  const now = Math.min(open, reach), step = x.steps[now], chosen = at(now);
  const row = (i: number) => {
    const s = x.steps[i];
    return (
      <li key={i}>
        <button type="button" onClick={() => setOpen(i)}
          className="flex w-full flex-wrap items-baseline gap-x-5 gap-y-1 rounded-[10px] bg-panel px-[18px] py-3.5 text-left hover:bg-panel-deep">
          <span className="min-w-0 flex-[1_1_240px] text-soft">{s.q}</span>
          {s.eq && <span className="min-w-0 font-paper text-xl italic">{s.eq}</span>}
          <span className={`text-[15px] font-semibold ${at(i) === s.answer ? "text-good" : "text-bad"}`}>{at(i) === s.answer ? "Right" : "Missed"}</span>
        </button>
      </li>
    );
  };
  const answered = x.steps.map((_, i) => i).filter((i) => at(i) != null);
  const before = answered.filter((i) => i < now), after = answered.filter((i) => i > now);
  return (
    <div>
      <p className="mb-5 text-soft">Line {now + 1} of {x.steps.length}</p>
      {before.length > 0 && <ol aria-label="Lines before this one" className="mb-8 flex flex-col gap-3">{before.map(row)}</ol>}
      <div key={now} className="flex flex-col gap-5">
        <Question>{step.q}</Question>
        <Options name={`s${now}`} options={step.options} chosen={chosen} right={step.answer} pick={(i) => { setOpen(now); put({ [`s${now}`]: i }); }} />
        {chosen != null && (
          <div className="arrive flex flex-col items-start gap-4 border-t border-line pt-6">
            {step.eq && <Equation className="max-w-full text-[clamp(20px,2.6vw,28px)]">{step.eq}</Equation>}
            <Because>{step.why}</Because>
            {now < x.steps.length - 1 && <Button look="primary" size="lg" data-next onClick={() => setOpen(now + 1)}>Next line</Button>}
          </div>
        )}
      </div>
      {after.length > 0 && <ol aria-label="Lines after this one" className="mt-8 flex flex-col gap-3">{after.map(row)}</ol>}
    </div>
  );
}

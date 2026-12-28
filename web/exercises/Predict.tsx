import { Button } from "@/components/ui";
import { bet } from "@/lib/exercises";
import type { Predict as X } from "@/lib/paper";
import { Because, type Play } from "./kit";

const show = (n: number) => (+n.toFixed(2)).toLocaleString("en-US");

export function Predict({ x, a, put }: Play<X>) {
  const locked = !!a.ok;
  return (
    <div>
      <ul>
        {x.items.map((t, i) => {
          const guess = bet(a, i, t), at = (v: number) => `${Math.min(100, Math.max(0, ((v - t.min) / (t.max - t.min)) * 100))}%`;
          const near = Math.abs(guess - t.actual) <= (t.max - t.min) * 0.15;
          return (
            <li key={i} className="flex flex-wrap items-center gap-x-9 gap-y-2 border-t border-line py-5">
              <label htmlFor={`p${i}`} className="min-w-0 flex-[1_1_280px] text-lg font-medium">{t.label}</label>
              <div className="min-w-0 flex-[3_1_380px]">
                {locked ? (
                  <div className="relative h-11 rounded-md bg-panel" role="img" aria-label={`The paper says ${show(t.actual)}, you bet ${show(guess)}`}>
                    <div className="h-full rounded-md bg-brand" style={{ width: at(t.actual) }} />
                    <div className="absolute -inset-y-1 -ml-0.5 w-[5px] rounded-[3px] bg-guess ring-2 ring-page" style={{ left: at(guess) }} />
                  </div>
                ) : (
                  <input id={`p${i}`} data-p={i} type="range" min={t.min} max={t.max} step={(t.max - t.min) / 100} value={guess}
                    onChange={(e) => put({ [`p${i}`]: +e.target.value })} className="block h-11 w-full accent-brand" />
                )}
              </div>
              <div className="flex-[0_0_170px] tabular-nums">
                <strong className="block text-2xl leading-tight font-semibold">{show(locked ? t.actual : guess)}</strong>
                <span className={`text-[15px] ${!locked ? "text-soft" : near ? "text-good" : "text-bad"}`}>{locked ? `You bet ${show(guess)}` : `${show(t.min)} to ${show(t.max)}`}</span>
              </div>
            </li>
          );
        })}
      </ul>
      {locked ? <div className="border-t border-line pt-7"><Because>{x.after}</Because></div> : <Button look="primary" size="lg" className="mt-4" data-ok onClick={() => put({ ok: 1 })}>Lock my bets</Button>}
    </div>
  );
}

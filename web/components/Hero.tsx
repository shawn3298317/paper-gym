"use client";
import { describe, isRunning } from "@/lib/compile";
import { Act, isStarted, minutesLeft, type Row } from "./PaperRow";

const open = (r: Row) => !r.read && !!r.card && minutesLeft(r.card) > 0;

/** The one thing to do next: go on with a started paper, or start the first one that is ready. */
export function Hero({ rows, add }: { rows: Row[]; add: (source: string) => Promise<boolean> }) {
  const row = rows.find((r) => open(r) && isStarted(r.card!)) || rows.find(open) || rows.find((r) => !r.read && r.source);
  if (!row) return null;
  const card = row.card, steps = card?.steps || [], next = steps.find((s) => !s.done);
  return (
    <section className="bg-brand text-white">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-[72px] gap-y-10 px-5 pt-9 pb-14 sm:px-10">
        <div className="flex min-w-0 flex-[1_1_420px] flex-col items-start gap-4">
          <p className="text-brand-soft">{`Paper ${rows.indexOf(row) + 1} on your path: ${row.name}${next ? `. About ${next.minutes} minutes` : ""}`}</p>
          <h1 className="text-[clamp(34px,5vw,52px)] leading-[1.05] font-semibold tracking-tight">{next ? next.title : row.name}</h1>
          <p className="line-clamp-4 max-w-[48ch] text-lg text-brand-soft">{next?.intro || row.look}</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-1">
            <Act row={row} add={add} look="onBrand" size="lg" />
            <span className="text-brand-soft">
              {card && isRunning(card.compile) ? describe(card.compile) : card && next ? `${minutesLeft(card)} minutes left on this paper` : "Claude turns the paper into exercises in about 5 minutes"}
            </span>
          </div>
        </div>
        {steps.length > 0 && (
          <ol aria-label="Exercises in this paper" className="flex min-w-0 flex-[1_1_380px] flex-col">
            {steps.map((s) => (
              <li key={s.id} className={`flex items-center gap-4 border-t border-white/25 py-2.5 last:border-b ${s === next ? "font-semibold" : ""}`}>
                <span aria-hidden="true" className={`size-3 flex-none rounded-[3px] ${s.done ? "bg-white" : s === next ? "bg-live" : "ring-[1.5px] ring-white/60 ring-inset"}`} />
                <span className="min-w-0 flex-1">{s.title}</span>
                <span className="text-brand-soft tabular-nums">{s.done ? "Done" : `${s.minutes} min`}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

import { useState } from "react";
import { Arrow } from "@/components/ui";
import type { MapExercise as X } from "@/lib/paper";
import type { Play } from "./kit";
import { Tray, useParts } from "./parts";

export function Machine({ x, a, put }: Play<X>) {
  const parts = useParts(x.blanks, a, put);
  const node = (id: string) => x.nodes.find((n) => n.id === id);
  const [look, setLook] = useState(x.nodes[0].id);
  // The data runs along the first row and back along the second, so that every arrow is short.
  const columns = x.nodes.length > 5 ? Math.ceil(x.nodes.length / 2) : x.nodes.length;
  const spot = (i: number) => (i < columns ? { c: i, r: 0 } : { c: 2 * columns - 1 - i, r: 1 });
  const turn = (i: number) => (i === columns - 1 ? "down" : i < columns ? "right" : "left");
  const ends = x.loop && [x.loop.from, x.loop.to].map((id) => spot(x.nodes.findIndex((n) => n.id === id)));
  const drawn = ends && ends[0].r === 1 && ends[1].r === 0 ? ends.map((s) => `${((s.c + 0.5) / columns) * 100}%`) : null;
  const seen = node(look) || x.nodes[0];

  return (
    <div>
      <div className="overflow-x-auto p-1 pb-2">
        <div className="relative grid gap-x-11 gap-y-[72px] max-md:grid-cols-1 max-md:gap-y-10 md:auto-rows-fr md:grid-cols-(--cols)"
          style={{ "--cols": `repeat(${columns}, minmax(150px, 1fr))` } as React.CSSProperties}>
          {drawn && (
            <svg aria-hidden="true" className="absolute top-1/2 left-0 h-[72px] w-full -translate-y-1/2 text-link max-md:hidden">
              <defs><marker id="tip" viewBox="0 0 12 14" refX="9" refY="7" markerWidth="5" markerHeight="6" orient="auto"><path d="M2 2l8 5-8 5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></marker></defs>
              <line x1={drawn[0]} y1="66" x2={drawn[1]} y2="8" stroke="currentColor" strokeWidth="2.5" markerEnd="url(#tip)" />
            </svg>
          )}
          {x.nodes.map((n, i) => {
            const blank = x.blanks.includes(n.id), id = blank ? parts.at[n.id] : n.id, shown = id ? node(id) : undefined;
            const wrong = blank && parts.wrong(n.id), { c, r } = spot(i), way = turn(i), last = i === x.nodes.length - 1;
            const skin = !shown ? "border-dashed border-field text-soft hover:border-link" : wrong ? "border-bad bg-bad-tint" : blank ? "border-link bg-tint" : "border-ink bg-ink text-page";
            return (
              <div key={n.id} className="relative md:col-start-(--c) md:row-start-(--r)" style={{ "--c": c + 1, "--r": r + 1 } as React.CSSProperties}>
                <button type="button" onClick={() => (blank && !parts.done ? parts.tap(n.id) : setLook(n.id))} aria-label={shown ? undefined : `Empty place ${i + 1}`}
                  {...(blank && !parts.done ? { "data-slot": n.id } : { "data-look": n.id })}
                  className={`flex min-h-[84px] w-full flex-col items-start justify-center gap-1 rounded-xl border-2 p-3.5 text-left transition-colors md:h-full md:min-h-[136px] ${skin} ${parts.done && look === n.id ? "ring-3 ring-live ring-offset-2 ring-offset-page" : ""}`}>
                  <span className="text-lg leading-tight font-semibold">{shown ? shown.title : "What goes here?"}</span>
                  {shown && <span className="text-[15px] leading-snug">{shown.sub}</span>}
                </button>
                {!last && (
                  <>
                    <Arrow className={`absolute text-soft max-md:hidden ${way === "right" ? "top-1/2 -right-[38px] -translate-y-1/2" : way === "left" ? "top-1/2 -left-[38px] -translate-y-1/2 rotate-180" : "-bottom-[46px] left-[calc(50%-16px)] rotate-90"}`} />
                    <Arrow className="absolute -bottom-[30px] left-[calc(50%-16px)] rotate-90 text-soft md:hidden" />
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {x.loop && (
        <p className="mt-2 font-medium text-link">
          {drawn ? "Blue arrow" : "Then it starts again"}{parts.done ? `, from ${node(x.loop.from)?.title} to ${node(x.loop.to)?.title}` : ""}: {x.loop.label}
        </p>
      )}
      <Tray parts={parts} name={(id) => node(id)?.title || id} finish="That is the whole machine. Choose any box to look inside." />
      {parts.done && (
        <div className="arrive mt-6 rounded-[14px] bg-panel px-5 py-5 sm:px-7" aria-live="polite">
          <h2 className="text-xl font-semibold">{seen.title}</h2>
          <dl className="mt-3 grid gap-x-10 gap-y-4 sm:grid-cols-3">
            {([["Receives", seen.receives], ["Does", seen.does], ["Passes on", seen.passes]] as const).map(([word, text]) => text && (
              <div key={word}><dt className="text-[15px] text-soft">{word}</dt><dd>{text}</dd></div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}

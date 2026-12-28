"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { PaperView } from "@/lib/usePaper";
import type { Exercise } from "@/lib/paper";
import { Unsaved } from "./SiteHeader";
import { Button } from "./ui";

export const CHECK = "@check", END = "@end";

export interface Step { id: string; title: string; minutes: number; done: boolean }

export function PaperHeader({ view, steps, parked, at, go, asking, toggleAsk }: { view: PaperView; steps: Step[]; parked: Exercise[]; at: string; go: (id: string) => void; asking: boolean; toggleAsk: () => void }) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const { session, reply } = view, studio = reply?.studio;
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!menu.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); menu.current?.querySelector("button")?.focus(); } };
    addEventListener("pointerdown", away);
    addEventListener("keydown", key);
    return () => { removeEventListener("pointerdown", away); removeEventListener("keydown", key); };
  }, [open]);

  const left = steps.filter((s) => !s.done && s.id !== CHECK && s.id !== END).reduce((n, s) => n + s.minutes, 0);
  const spent = Math.round(Object.values(session?.state.log || {}).reduce((a, b) => a + b, 0) / 60);
  const pick = (id: string) => { setOpen(false); go(id); };
  const line = (s: { id: string; title: string }, note: string, done = false) => (
    <li key={s.id}>
      <button type="button" data-go={s.id} aria-current={at === s.id ? "step" : undefined} onClick={() => pick(s.id)}
        className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-1.5 text-left hover:bg-panel ${at === s.id ? "bg-panel-deep font-semibold" : ""}`}>
        <span aria-hidden="true" className={`size-3 flex-none rounded-[3px] ${done ? "bg-link" : "ring-[1.5px] ring-field ring-inset"}`} />
        <span className="min-w-0 flex-1">{s.title}</span>
        <span className="text-[15px] font-normal text-soft">{done ? "Done" : note}</span>
      </button>
    </li>
  );

  return (
    <header id="bar" className="sticky top-0 z-20 flex flex-wrap items-center gap-x-2 gap-y-1 sm:gap-x-6 border-b border-line bg-page px-5 py-2 sm:px-10 sm:py-3">
      <Link href="/" data-home className="inline-flex h-11 items-center font-medium text-link hover:underline">All papers</Link>
      <nav id="nav" aria-label="Exercises in this paper" className="order-last flex min-w-0 flex-[1_1_100%] gap-1.5 lg:order-none lg:flex-[1_1_420px]">
        {steps.map((s) => (
          <button key={s.id} type="button" data-go={s.id} title={s.title} aria-current={at === s.id ? "step" : undefined} onClick={() => go(s.id)}
            style={{ flexGrow: s.minutes }} className="group flex h-9 min-w-0 basis-0 items-center lg:h-11">
            <span className={`h-2.5 flex-1 rounded-[3px] transition-colors ${s.done ? "bg-link" : "bg-line group-hover:bg-edge"} ${at === s.id ? "ring-2 ring-link ring-offset-3 ring-offset-page" : ""}`} />
            <span className="sr-only">{s.title}{s.done ? ", done" : ""}</span>
          </button>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-2 max-sm:[&_button]:px-3">
        {session?.offline && <Unsaved />}
        <div ref={menu} className="relative">
          <Button aria-expanded={open} data-contents onClick={() => setOpen(!open)}>{left ? `${left} min left` : "All done"}
            <svg aria-hidden="true" width="12" height="8" viewBox="0 0 12 8"><path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </Button>
          {open && (
            <div className="arrive absolute right-0 mt-2 max-h-[75vh] w-[min(400px,calc(100vw-40px))] overflow-y-auto rounded-xl border border-line bg-page p-3 shadow-2xl max-sm:-right-26">
              <p className="px-3 pt-1 text-lg leading-snug font-semibold">{studio?.short}</p>
              <p className="flex flex-wrap items-center gap-x-4 px-3 text-[15px] text-soft">
                <span>{spent} min spent</span>
                {studio?.url && <a href={studio.url} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center font-medium text-link hover:underline">arXiv</a>}
                {reply?.pdf && <a href={`${session?.source.url}/pdf`} target="_blank" className="inline-flex min-h-11 items-center font-medium text-link hover:underline">PDF</a>}
              </p>
              <ul>{steps.map((s) => line(s, s.id === END ? "" : `${s.minutes} min`, s.done))}</ul>
              {parked.length > 0 && <><p className="mt-3 px-3 text-[15px] text-soft">Parked</p><ul>{parked.map((x) => line(x, `${x.minutes} min`))}</ul></>}
            </div>
          )}
        </div>
        <Button look="dark" aria-expanded={asking} data-ask onClick={toggleAsk}>Ask Claude</Button>
      </div>
    </header>
  );
}

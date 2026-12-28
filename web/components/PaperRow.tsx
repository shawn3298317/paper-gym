"use client";
import { useState } from "react";
import { describe, isRunning, stepOf } from "@/lib/compile";
import type { PaperCard } from "@/lib/paper";
import { Button, LinkButton } from "./ui";

export interface Row {
  key: string;
  name: string;
  look: string;
  gate?: string;
  /** The arXiv id. A paper without one can only be read outside the app. */
  source?: string;
  url?: string;
  card?: PaperCard;
  read: boolean;
  marked?: boolean;
  mark?: (on: boolean) => void;
}

export const paperHref = (id: string) => `/paper/?id=${encodeURIComponent(id)}`;
export const minutesLeft = (c: PaperCard) => c.steps.filter((s) => !s.done).reduce((n, s) => n + s.minutes, 0);
export const isStarted = (c: PaperCard) => c.done > 0 || c.minutes > 0;

function status({ card: c, read, marked, source }: Row) {
  if (c?.compile && describe(c.compile)) return describe(c.compile);
  if (c?.steps.length) {
    const done = c.steps.filter((s) => s.done).length;
    if (done === c.steps.length) return `Finished, ${done} of ${done} done`;
    return isStarted(c) ? `${done} of ${c.steps.length} done, ${minutesLeft(c)} min left` : `Ready, ${minutesLeft(c)} min`;
  }
  if (read && marked) return "Read";
  if (c?.error && c.compile) return `Needs attention: ${c.error}`;
  return source ? "Not compiled yet" : "A blog post, read it outside the app";
}

function Bar({ card: c }: { card: PaperCard }) {
  const running = isRunning(c.compile) && c.compile;
  if (!running && !c.steps.length) return null;
  return (
    <div className="flex gap-1" aria-hidden="true">
      {running
        ? [0, 1, 2].map((i) => <span key={i} className={`h-2.5 flex-1 rounded-[3px] ${i <= stepOf(running) ? "bg-live" : "bg-line"} ${i === stepOf(running) ? "motion-safe:animate-pulse" : ""}`} />)
        : c.steps.map((s) => <span key={s.id} style={{ flexGrow: s.minutes }} className={`h-2.5 basis-0 rounded-[3px] ${s.done ? "bg-link" : "bg-line"}`} />)}
    </div>
  );
}

export function Act({ row, add, look = "plain", size }: { row: Row; add: (source: string) => Promise<boolean>; look?: "plain" | "primary" | "onBrand"; size?: "lg" }) {
  const [busy, setBusy] = useState(false);
  const c = row.card, label = (word: string) => ({ "aria-label": `${word}: ${row.name}` });
  if (c && (c.steps.length || isRunning(c.compile))) {
    const word = isRunning(c.compile) && !c.steps.length ? "Details" : !minutesLeft(c) ? "Review" : isStarted(c) ? "Continue" : "Start";
    return <LinkButton href={paperHref(c.id)} look={word === "Continue" && look === "plain" ? "primary" : look} size={size} data-open={c.id} {...label(word)}>{word}</LinkButton>;
  }
  const source = row.source;
  if (!source) return <a href={row.url} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center justify-center rounded-[9px] border-[1.5px] border-edge px-4 font-medium hover:border-ink" {...label("Read")}>Read</a>;
  return (
    <Button look={look} size={size} disabled={busy} {...label("Compile")} onClick={async () => { setBusy(true); await add(source); setBusy(false); }}>
      {busy ? "Starting" : "Compile"}
    </Button>
  );
}

export function PaperRow({ n, row, add }: { n: number; row: Row; add: (source: string) => Promise<boolean> }) {
  const { card, mark } = row;
  return (
    <li className="flex flex-wrap items-center gap-x-7 gap-y-2.5 border-t border-line py-3.5">
      <span className={`w-7 flex-none text-[19px] font-semibold tabular-nums ${card?.steps.length ? "text-link" : "text-soft"}`}>{n}</span>
      <div className="min-w-0 flex-[1_1_400px]">
        <h4 className="text-lg leading-snug font-semibold">{row.name}</h4>
        <p className="mt-0.5 max-w-[75ch] text-soft">{row.look}</p>
        {row.gate && <p className="mt-1.5 max-w-[75ch]"><strong className="font-semibold">Before you move on:</strong> {row.gate}</p>}
      </div>
      <div className="flex min-w-0 flex-[0_1_250px] flex-col gap-1.5">
        {card && <Bar card={card} />}
        <span className="text-[15px] text-soft">{status(row)}</span>
        {mark && (row.marked || !row.read) && (
          <button type="button" onClick={() => mark(!row.marked)} aria-label={`${row.marked ? "Mark as unread" : "Mark as read"}: ${row.name}`}
            className="-my-1 min-h-8 self-start text-[15px] font-medium text-link hover:underline">{row.marked ? "Mark as unread" : "Mark as read"}</button>
        )}
      </div>
      <div className="flex w-28 flex-none flex-col"><Act row={row} add={add} /></div>
    </li>
  );
}

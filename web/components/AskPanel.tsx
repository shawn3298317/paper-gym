"use client";
import { useEffect, useRef, useState } from "react";
import { describe, isRunning } from "@/lib/compile";
import type { PaperView } from "@/lib/usePaper";
import { inputClass } from "@/exercises/kit";
import { Button, Chip } from "./ui";

const KINDS = [["ask", "Ask"], ["change", "Change this"], ["visual", "New visual"]];

export interface Draft { text: string; kind: string; thread: string | null }

export function AskPanel({ view, anchor, about, titleOf, draft, setDraft, close }: { view: PaperView; anchor: string | null; about: string; titleOf: (id: string | null) => string; draft: Draft; setDraft: (d: Draft) => void; close: () => void }) {
  const { threads, rev } = view, agent = rev?.agent;
  const box = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { box.current?.focus(); }, []);
  const send = async () => {
    const text = draft.text.trim();
    if (!text || busy) return;
    setBusy(true);
    if (await view.send(text, draft.kind, anchor, draft.thread)) setDraft({ ...draft, text: "", thread: null });
    setBusy(false);
  };
  const doing = isRunning(rev?.compile) ? describe(rev?.compile) : agent?.busy ? "Claude is working on it" : agent?.on ? "" : "The agent is off. Messages wait here.";
  return (
    <div className="arrive">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold">Ask Claude</h2>
        <button type="button" onClick={close} className="min-h-11 px-2 font-medium text-link hover:underline">Close</button>
      </div>
      <div role="group" aria-label="What you want" className="mt-2 flex flex-wrap gap-1.5">
        {KINDS.map(([kind, word]) => <Chip key={kind} on={draft.kind === kind} onClick={() => setDraft({ ...draft, kind })}>{word}</Chip>)}
      </div>
      <label htmlFor="msg" className="mt-4 block text-soft">{draft.thread ? "Reply" : `About: ${about}`}</label>
      <textarea id="msg" ref={box} rows={5} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} className={`mt-1.5 ${inputClass}`}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }} />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button look="primary" data-send disabled={busy || !draft.text.trim()} onClick={send}>{busy ? "Sending" : "Send"}</Button>
        {draft.thread && <Button onClick={() => setDraft({ ...draft, thread: null })}>Cancel reply</Button>}
        <span role="status" className="text-[15px] text-soft">{doing}</span>
      </div>
      <div className="mt-6" aria-live="polite">
        {threads.length === 0 && <p className="text-soft">Ask a question, or ask for a clearer exercise, a new one or a visual. You can keep working while you wait.</p>}
        {[...threads].reverse().map((t) => {
          const failed = t.events.at(-1)?.from === "error";
          return (
            <article key={t.id} className="border-t border-line py-4">
              <p className="text-[15px] text-soft"><strong className={`font-semibold ${t.open ? "text-ink" : failed ? "text-bad" : "text-good"}`}>{t.open ? (agent?.busy ? "Working" : "Waiting") : failed ? "Not applied" : "Answered"}</strong> {titleOf(t.anchor)}</p>
              {t.events.map((e, i) => <p key={i} className={`mt-2 whitespace-pre-wrap ${e.from === "me" ? "rounded-[10px] bg-panel px-3.5 py-2.5" : ""}`}>{e.text}</p>)}
              <button type="button" onClick={() => { setDraft({ ...draft, thread: t.id }); box.current?.focus(); }} className="min-h-11 font-medium text-link hover:underline">Reply</button>
            </article>
          );
        })}
      </div>
    </div>
  );
}

"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { call, type Question, type Source } from "./answers";
import { describe } from "./compile";
import { finished } from "./exercises";
import { usePoll, useSession } from "./hooks";
import type { Exercise, PaperReply, Rev, Thread } from "./paper";

const paperSource = (id: string): Source<PaperReply> => ({
  id,
  url: `/api/papers/${encodeURIComponent(id)}`,
  questions: (r) => r.studio?.exercises ?? null,
  state: (r) => r.state,
  finished: (q, v) => finished(q as Question as Exercise, v),
});

export interface Toast { text: string; undo?: boolean }

/** One open paper: its answers, its messages, and what Claude is doing with it. */
export function usePaper(id: string) {
  const source = useMemo(() => paperSource(id), [id]);
  const session = useSession(source);
  const [live, setLive] = useState<{ id: string; rev: Rev; threads: Thread[] } | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const reply = session?.reply ?? null;
  const rev = live?.id === id ? live.rev : reply?.rev;
  const threads = live?.id === id ? live.threads : reply?.threads || [];

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 9000);
    return () => clearTimeout(t);
  }, [toast]);

  usePoll(async () => {
    if (!session || session.closed) return;
    if (!session.reply) return void (session.error && await session.load());
    try {
      const { body: next } = await call<Rev>(`${source.url}/rev`);
      if (session.closed) return;
      session.reached(true);
      let messages = threads;
      if (next.events !== rev?.events) messages = (await call<Thread[]>(`${source.url}/messages`)).body;
      if (next.studio !== rev?.studio) {
        await session.flush();
        const first = !session.questions;
        await session.refresh();
        if (!first) setToast({ text: "Claude updated this paper.", undo: next.undo });
      }
      if (!session.closed && (JSON.stringify([next.agent, next.studio, next.events, describe(next.compile)]) !== JSON.stringify([rev?.agent, rev?.studio, rev?.events, describe(rev?.compile)]))) setLive({ id, rev: next, threads: messages });
    } catch {
      session.reached(false);
    }
  }, 2000);

  // Time counts while you work: something moved in the last two minutes, and the page is visible.
  const active = useRef(0);
  useEffect(() => {
    const act = () => { active.current = Date.now(); };
    act();
    const events = ["pointermove", "pointerdown", "keydown", "scroll"];
    events.forEach((e) => addEventListener(e, act, { passive: true }));
    const t = setInterval(() => {
      if (!session?.questions || session.closed || document.hidden || Date.now() - active.current > 120000) return;
      const d = new Date();
      session.spend([d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"), 15);
    }, 15000);
    return () => { events.forEach((e) => removeEventListener(e, act)); clearInterval(t); };
  }, [session]);

  return {
    session, reply, rev, threads, toast, setToast,
    async send(text: string, kind: string, anchor: string | null, thread: string | null) {
      try {
        await call(`${source.url}/messages`, "POST", { text, kind, anchor, thread });
        const messages = (await call<Thread[]>(`${source.url}/messages`)).body;
        if (rev) setLive({ id, rev, threads: messages });
        return true;
      } catch (e) {
        setToast({ text: `Message not sent: ${e instanceof Error ? e.message : e}` });
        return false;
      }
    },
    async undo() {
      const { body } = await call<{ ok?: boolean }>(`${source.url}/undo`, "POST", {});
      if (!body.ok) return setToast({ text: "Nothing to undo, or Claude is still working." });
      setToast(null);
      await session?.refresh();
    },
    async compile() {
      try {
        const { ok, body } = await call<{ error?: string }>(`${source.url}/compile`, "POST", {});
        if (!ok) setToast({ text: body.error || "The compile did not start." });
      } catch (e) {
        setToast({ text: e instanceof Error ? e.message : String(e) });
      }
    },
  };
}
export type PaperView = ReturnType<typeof usePaper>;

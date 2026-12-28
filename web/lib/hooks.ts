"use client";
import { useEffect, useReducer, useRef, useState } from "react";
import { Desk, type Session, type Source } from "./answers";

let shared: Desk | undefined;

/** Opens the answers of `source` while the component is on screen, and draws again after every change. */
export function useSession<Reply>(source: Source<Reply>): Session<Reply> | null {
  const [session, setSession] = useState<Session<Reply> | null>(null);
  const [, draw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const desk = (shared ??= new Desk());
    const s = desk.open(source);
    s.onchange = draw;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the session exists only in the browser, from this effect on
    setSession(s);
    return () => {
      s.onchange = () => {};
      if (desk.current === (s as unknown)) desk.leave();
    };
  }, [source]);
  return session?.source === source ? session : null;
}

/** Calls `f` now and then every `ms` while the page is visible. A slow call never overlaps the next one. */
export function usePoll(f: () => Promise<unknown>, ms: number) {
  const latest = useRef(f);
  useEffect(() => { latest.current = f; });
  useEffect(() => {
    let busy = false;
    const run = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try { await latest.current(); } catch {} finally { busy = false; }
    };
    run();
    const t = setInterval(run, ms);
    return () => clearInterval(t);
  }, [ms]);
}

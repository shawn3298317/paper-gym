"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { hash } from "@/lib/exercises";
import { frozeLastTime, runVisual } from "@/lib/sandbox";
import { Button, Notice } from "./ui";

const DARK = "(prefers-color-scheme: dark)";
const onScheme = (f: () => void) => { const m = matchMedia(DARK); m.addEventListener("change", f); return () => m.removeEventListener("change", f); };

interface Props { paper: string; exercise: string; name: string; title: string; code: string; saved: unknown; save: (v: unknown) => void; answer: (v: unknown) => void; report: (detail: string) => void }

export function Visual({ paper, exercise, name, title, code, saved, save, answer, report }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const now = useRef({ saved, save, answer });
  useEffect(() => { now.current = { saved, save, answer }; });
  const dark = useSyncExternalStore(onScheme, () => matchMedia(DARK).matches, () => false);
  const key = `gym-visual:${paper}:${exercise}:${hash(code)}`;
  const [forced, force] = useState(false);
  const [trouble, setTrouble] = useState<{ key: string; froze?: boolean; detail: string } | null>(null);
  const problem = trouble?.key === key ? trouble : null;

  useEffect(() => {
    if (!host.current) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the mark is in this browser's storage
    if (!forced && frozeLastTime(key)) return setTrouble({ key, froze: true, detail: "" });
    return runVisual(host.current, key, `Visual: ${title}`, code, now.current.saved, {
      save: (v) => now.current.save(v),
      answer: (v) => now.current.answer(v),
      stopped: (detail) => setTrouble({ key, detail }),
    });
  }, [key, forced, dark, title, code]);

  const headline = problem?.froze ? "This visual froze the page last time." : "This visual stopped working.";
  return (
    <div className="mt-8">
      <div ref={host} />
      {problem && (
        <Notice className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-3">
          <p className="flex-1 basis-72"><strong className="font-semibold">{headline}</strong> {problem.detail} The rest of the paper still works.</p>
          {problem.froze && <Button onClick={() => { setTrouble(null); force(true); }}>Show it anyway</Button>}
          <Button onClick={() => report(`The visual "${name}" fails: ${problem.detail || headline} Please fix it.`)}>Ask Claude to fix it</Button>
        </Notice>
      )}
    </div>
  );
}

"use client";
// The reading path, the scenarios and the reference pages. The content is in library/atlas.json, which stays out of git.
import { call, type Session, type Source, type Values } from "./answers";
import { hash } from "./exercises";
import { usePoll, useSession } from "./hooks";
import type { PaperCard } from "./paper";
import { useCallback, useState } from "react";

export interface AtlasPaper { id: string; title: string; arxiv?: string; url?: string; urlLabel?: string; date: string; authors: string; track: string; field?: string; pillar?: string; note: string; ev?: string; isNew?: boolean }
export interface Drill { id: string; tag: string; t: string; s: string; o: { t: string; q: 0 | 1 | 2; w: string }[]; p: string; a: string; c: [string, string[]][] }
export interface Box { title: string; lines: string[]; strong?: boolean }
export interface Diagram { title: string; sub: string; flat?: boolean; columns: Box[][]; note: string }
export interface Atlas {
  PAPERS: AtlasPaper[];
  RANK: string[];
  L1_PLAN: { id: string; role: string; why: string; paces: [string, string][]; unlock: string }[];
  L2_CORE: [string, string][];
  L2_VERTICALS: Record<string, { note: string; ids: [string, string][] }>;
  L3_STOPS: [number, number, string, string][];
  DRILLS: Drill[];
  REGIMES: { key: string; label: string; def: string; flags: string; why: string }[];
  ALGOS: { name: string; src: string; arxiv: string; gran: string; clip: string; status: string }[];
  PARETO_NODES: { name: string; x: number; y: number; info: string }[];
  CONFLICT: string;
  MODEL_FIXES: { title: string; prior: string; now: string }[];
  DIAGRAMS: Diagram[];
  FIELDS: [string, string][];
  PILLARS: string[];
  MATRIX_DETAILS: Record<string, { mechanism: string; metrics: string; complements: string; mopd: string }>;
  STAGES: { title: string; what: string; exit: string }[];
  DEFAULTS: [string, string][];
  RULES: [string, string][];
  FIXES: [string, string, string, string[]][];
  AUDIT_LIMITS: string;
}

export interface AtlasReply { atlas: Atlas | null; state: unknown }
export type AtlasSession = Session<AtlasReply>;

export const drillQuestion = (d: Drill) => ({ id: `drill/${d.id}`, sig: `2-${hash(JSON.stringify([d.o, d.c]))}` });
export const FIELD = { id: "field", sig: "2-field" };

const source: Source<AtlasReply> = {
  id: "@atlas",
  url: "/api/atlas",
  questions: (r) => (r.atlas ? [FIELD, ...r.atlas.DRILLS.map(drillQuestion)] : []),
  state: (r) => r.state,
  finished: (_, v) => !!v.shown,
};

const shortTitle = (p: AtlasPaper) => p.title.split(" (")[0].split(":")[0];

/** Everything the path pages share: the atlas, your progress in it, and the papers on this computer. */
export function useAtlas() {
  const session = useSession(source);
  const [cards, setCards] = useState<PaperCard[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setCards((await call<PaperCard[]>("/api/papers")).body);
      setError("");
      session?.reached(true);
      if (session?.error) await session.load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      session?.reached(false);
    }
  }, [session]);
  usePoll(load, 2000);

  const atlas = session?.reply?.atlas ?? null;
  const byArxiv = new Map((cards || []).map((c) => [c.id, c]));
  const papers = new Map((atlas?.PAPERS || []).map((p) => [p.id, p]));
  const card = (p: AtlasPaper) => (p.arxiv ? byArxiv.get(p.arxiv) : undefined);
  const finishedCard = (c?: PaperCard) => !!c && c.steps.length > 0 && c.steps.every((s) => s.done);
  // Read means marked by hand, or every exercise on your path finished. Only the mark is stored here.
  const marked = (id: string) => !!session?.state.done[id];
  const isRead = (id: string) => marked(id) || finishedCard(card(papers.get(id) as AtlasPaper));
  const missed = new Set<string>();
  if (session && atlas)
    for (const d of atlas.DRILLS) {
      const v = session.answer(drillQuestion(d));
      if (v.shown) d.c.forEach(([, ids], i) => { if (!hits(v)[i]) ids.forEach((id) => missed.add(id)); });
    }
  return {
    session, atlas, cards, error, papers, card, marked, isRead, missed, reload: load,
    ready: !!session?.reply && !!cards,
    name: (id: string) => { const p = papers.get(id); return p ? shortTitle(p) : id; },
    read: atlas ? atlas.PAPERS.filter((p) => isRead(p.id)).length : 0,
  };
}
export type AtlasView = ReturnType<typeof useAtlas>;

export const hits = (v: Values) => (v.hit || {}) as Record<number, boolean>;

/** Takes the code that the old atlas page copied. It only adds: progress you already have here stays. */
export function importProgress(session: AtlasSession, atlas: Atlas, text: string): { papers: number; drills: number } {
  const code = JSON.parse(text) as { done?: unknown; dr?: Record<string, Values> };
  if (!code || typeof code !== "object" || (!Array.isArray(code.done) && !code.dr)) throw Error("not a progress code");
  const known = new Set(atlas.PAPERS.map((p) => p.id));
  const papers = (Array.isArray(code.done) ? code.done : []).filter((id): id is string => known.has(id) && !session.state.done[id]);
  papers.forEach((id) => session.mark(id, true));
  let drills = 0;
  for (const d of atlas.DRILLS) {
    const from = code.dr?.[d.id], q = drillQuestion(d);
    if (!from || typeof from !== "object" || Object.keys(session.answer(q)).length) continue;
    const { pick, text: words, shown, hit } = from;
    session.put(q, { ...(typeof pick === "number" ? { pick } : {}), ...(typeof words === "string" && words ? { text: words } : {}), ...(shown ? { shown: 1 } : {}), ...(hit && typeof hit === "object" ? { hit } : {}) });
    drills++;
  }
  return { papers: papers.length, drills };
}

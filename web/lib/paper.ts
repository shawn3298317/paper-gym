// The shapes that gym.py sends. CONTRACT.md describes the exercises.

export interface Evidence { where: string; quote?: string }

interface Base {
  id: string;
  sig: string;
  title: string;
  minutes: number;
  intro?: string;
  next?: string;
  visual?: string;
  parked?: boolean;
  evidence?: Evidence[];
}

export interface MapNode { id: string; kind: string; title: string; sub: string; receives?: string; does?: string; passes?: string }
export interface MatchItem { id: string; title: string; sub: string; text: string; gap: string }
export interface PredictItem { label: string; actual: number; min: number; max: number }
export interface DeriveStep { q: string; options: string[]; answer: number; eq?: string; why: string }
export interface Claim { text: string; verdict: number; why: string }

export type Choice = Base & { type: "choice"; q: string; options: string[]; answer: number; why: string };
export type MapExercise = Base & { type: "map"; nodes: MapNode[]; blanks: string[]; loop?: { from: string; to: string; label: string } };
export type Match = Base & { type: "match"; items: MatchItem[] };
export type Predict = Base & { type: "predict"; items: PredictItem[]; after: string };
export type Derive = Base & { type: "derive"; steps: DeriveStep[] };
export type Judge = Base & { type: "judge"; claims: Claim[] };
export type Compute = Base & { type: "compute"; q: string; setup?: string; answer: number; tol: number; hints?: { near: number; text: string }[]; why: string };
export type Code = Base & { type: "code"; stub: string; tests: string; reference: string };
export type Write = Base & { type: "write"; prompt: string; reference: string };
export type Visual = Base & { type: "visual" };
export type Exercise = Choice | MapExercise | Match | Predict | Derive | Judge | Compute | Code | Write | Visual;

export interface Studio {
  title: string;
  short: string;
  url?: string;
  check?: { id: string; q: string }[];
  exercises: Exercise[];
  visuals: Record<string, string>;
}

export type Stage = "queued" | "compiling" | "reviewing" | "done" | "failed" | "stopped";
export interface Job { stage: Stage; note: string; seconds: number }
export interface Rev { studio: string; events: number; agent: { on?: boolean; busy?: boolean }; undo?: boolean; compile?: Job | null }
export interface Thread { id: string; anchor: string | null; kind: string; open: boolean; events: { from: string; text: string }[] }
export interface PaperReply { studio: Studio | null; errors: string[]; warnings: string[]; threads: Thread[]; rev: Rev; pdf: boolean; state: unknown }
export interface PaperCard { id: string; title: string; short: string; total: number; done: number; minutes: number; error: string | null; compile: Job | null; steps: { id: string; title: string; minutes: number; intro: string; done: boolean }[] }

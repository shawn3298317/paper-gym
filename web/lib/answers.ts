// Keeps the student's answers. The promise: an answer you typed never disappears unless you replaced or cleared it
// yourself, and the paper shows your newest one. `.claude/skills/answer-saving/check.mjs` runs this file as it is, in
// every order of events within a bound. Run it before and after any change here. This file has no interface code.

export type Values = Record<string, unknown>;
export interface Answer { sig: string; v: Values; old?: Values[] }
export type Stamps = Record<string, number>;
export interface State {
  n?: number;
  cur?: string;
  a: Record<string, Answer>;
  done: Record<string, number>;
  park: Record<string, number>;
  check: Record<string, string>;
  log: Record<string, number>;
  at: Stamps;
}
type Kind = "a" | "done" | "park" | "check";

export interface Question { id: string; sig: string; parked?: boolean }
/** What a document of answers belongs to: a paper, or the atlas with its scenarios. */
export interface Source<Reply> {
  /** Names the document in this browser's storage. */
  id: string;
  /** The address of the document. Its answers live at `${url}/state`. */
  url: string;
  questions(reply: Reply): Question[] | null;
  state(reply: Reply): unknown;
  finished(question: Question, values: Values): boolean;
}

const KINDS: Kind[] = ["a", "done", "park", "check"];
const copy = <T,>(o: T): T => JSON.parse(JSON.stringify(o));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const distinct = (...list: (Values | null | undefined)[]): Values[] =>
  [...new Map(list.filter((v): v is Values => !!v && Object.keys(v).length > 0).map((v) => [JSON.stringify(v), v])).values()];

export async function call<T>(url: string, method = "GET", body?: unknown): Promise<{ ok: boolean; body: T }> {
  const r = await fetch(url, { method, headers: { "X-Gym": "1", "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok && r.status !== 409) throw Error(j.error || String(r.status));
  return { ok: r.ok, body: j };
}

/**
 * Bring the unsaved writes in `mine` into `theirs`. `known` holds the stamps both sides last agreed on.
 * A write replaces what it had seen. If neither side had seen the other's, the later one wins, the loser joins the
 * earlier answers, and a clear never removes an answer. A merged entry gets its own stamp, a random part of a
 * millisecond later, so that no two versions share one.
 */
export function merge(mine: State, known: Stamps, theirs: State): State {
  const out: State = { ...copy(theirs), cur: mine.cur };
  for (const day in mine.log) out.log[day] = Math.max(mine.log[day], out.log[day] || 0);
  for (const key in mine.at) {
    const cut = key.indexOf("/"), kind = key.slice(0, cut) as Kind, id = key.slice(cut + 1);
    const mineAt = mine.at[key], theirsAt = theirs.at[key] || 0, knownAt = known[key] || 0;
    const m = mine[kind][id], t = theirs[kind][id];
    if (mineAt === knownAt) continue;
    if (same(m, t)) {
      out.at[key] = Math.max(mineAt, theirsAt);
      continue;
    }
    let value: unknown = m, at = mineAt;
    if (theirsAt !== knownAt) {
      const won = t === undefined || (m !== undefined && mineAt > theirsAt);
      const loser = won ? t : m;
      value = won ? m : t;
      if (loser !== undefined && kind === "a") {
        const kept = value as Answer, lost = loser as Answer;
        value = { ...kept, old: distinct(lost.v, ...(kept.old || []), ...(lost.old || [])).filter((o) => !same(o, kept.v)) };
      }
      if (loser && kind === "check" && !(value as string).includes(loser as string)) value = `${loser}\n${value}`;
      at = (value === undefined ? Math.max(mineAt, theirsAt) : won ? mineAt : theirsAt) + Math.random() / 2;
    }
    out.at[key] = at;
    const entries = out[kind] as Record<string, unknown>;
    if (value === undefined) delete entries[id];
    else entries[id] = value;
  }
  return out;
}

/** The answers of one open document in one tab. Every change goes through a method here, so every change is saved. */
export class Session<Reply = unknown> {
  readonly source: Source<Reply>;
  /** Where unsaved work sits in this browser until the server has it. No two sessions share one. */
  readonly key: string;
  reply: Reply | null = null;
  questions: Question[] | null = null;
  state: State = normal({}, []);
  error = "";
  offline = false;
  /** Goes up with every change, for the interface. */
  version = 0;
  /** The student went elsewhere. What is unsaved still gets saved, but nothing new is loaded. */
  closed = false;
  onchange: () => void = () => {};
  /** The save counter and the stamps at the last save or load. */
  private seen: { n: number; at: Stamps } = { n: 0, at: {} };
  private dirty = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private saving: Promise<void> = Promise.resolve();
  private found: [string, string][] = [];

  constructor(source: Source<Reply>) {
    this.source = source;
    this.key = `gym:${source.id}:${Math.random().toString(36).slice(2)}`;
  }

  get unsaved() { return this.dirty > 0; }

  changed() {
    this.version++;
    this.onchange();
  }

  // ---- open and save

  async load() {
    try {
      const { body } = await call<Reply>(this.source.url);
      if (this.closed) return;
      this.questions = this.source.questions(body);
      if (this.questions) {
        this.state = normal(this.source.state(body), this.questions);
        this.seen = { n: this.state.n || 0, at: copy(this.state.at) };
        if (this.recover()) this.save();
      }
      this.reply = body;
      this.error = "";
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    }
    this.changed();
  }

  /** The questions changed on the server. The answers here stay as they are. */
  async refresh() {
    const { body } = await call<Reply>(this.source.url);
    const questions = this.source.questions(body);
    if (this.closed || !questions) return;
    if (!this.questions) return this.load();
    this.questions = questions;
    this.state = normal(this.state, questions);
    this.reply = body;
    this.changed();
  }

  /** Take in what other sessions left in this browser. */
  private recover() {
    try {
      for (const k of Object.keys(localStorage)) {
        if (!k.startsWith(`gym:${this.source.id}:`)) continue;
        const text = localStorage.getItem(k);
        if (text === null) continue;
        try {
          const o = JSON.parse(text);
          this.adopt(normal(o.S, this.questions), o.at, this.state);
          this.found.push([k, text]);
        } catch {} // unreadable: leave it where it is
      }
    } catch {} // no storage in this browser
    return this.found.length;
  }

  private stash() {
    try {
      if (this.dirty) localStorage.setItem(this.key, JSON.stringify({ S: this.state, at: this.seen.at }));
      else {
        localStorage.removeItem(this.key);
        for (const [k, text] of this.found.splice(0)) if (localStorage.getItem(k) === text) localStorage.removeItem(k);
      }
    } catch {} // full or disabled storage: the server still gets every save
  }

  private save() {
    this.dirty++;
    this.stash();
    this.timer ??= setTimeout(() => this.flush(), 500);
    this.changed();
  }

  /** Save now. Resolves when the server has everything, or when it cannot be reached. */
  flush() {
    return (this.saving = this.saving.then(() => this.send()));
  }

  private async send() {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    while (this.dirty) {
      const at = this.dirty, sent = copy(this.state);
      try {
        const { ok, body } = await call<{ n: number }>(`${this.source.url}/state`, "PUT", { ...sent, base: this.seen.n });
        if (ok) {
          this.seen = { n: body.n, at: sent.at };
          if (this.dirty === at) this.dirty = 0;
          this.stash();
        } else {
          const theirs = normal(body, this.questions);
          this.adopt(this.state, this.seen.at, theirs);
          this.seen = { n: theirs.n || 0, at: theirs.at };
        }
        this.offline = false;
        this.changed();
      } catch {
        this.offline = true;
        this.changed();
        return;
      }
    }
  }

  /** The page is going away. The browser finishes this request after the page is gone. */
  lastSave() {
    if (this.dirty) fetch(`${this.source.url}/state`, { method: "PUT", keepalive: true, headers: { "X-Gym": "1" }, body: JSON.stringify({ ...this.state, base: this.seen.n }) });
  }

  /** The server answered, or not. Try again if something is unsaved. */
  reached(yes: boolean) {
    if (yes && this.dirty) return void this.flush();
    if (this.offline === !yes) return;
    this.offline = !yes;
    this.changed();
  }

  private adopt(mine: State, known: Stamps, theirs: State) {
    this.state = merge(mine, known, theirs);
    for (const q of this.questions || []) {
      if (this.isDone(q)) this.state.done[q.id] = 1;
      else if (!this.state.a[q.id]) delete this.state.done[q.id];
    }
  }

  // ---- read

  /** The question changed after it was answered. */
  isStale(q: Question) {
    const e = this.state.a[q.id];
    return !!e && e.sig !== q.sig;
  }

  /** The answer to show. An outdated one is only offered through `earlier`. */
  answer(q: Question): Values {
    return this.isStale(q) ? {} : this.state.a[q.id]?.v || {};
  }

  isDone(q: Question) {
    return !this.isStale(q) && !!this.state.a[q.id] && this.source.finished(q, this.state.a[q.id].v);
  }

  /** Answers that another tab or a new version of the question pushed aside, newest first. */
  earlier(q: Question) {
    const e = this.state.a[q.id];
    return e ? distinct(this.isStale(q) ? e.v : null, ...(e.old || [])) : [];
  }

  // ---- write

  // Every write is stamped with its time, a clear included.
  private touch(kind: Kind, id: string) {
    const key = `${kind}/${id}`;
    this.state.at[key] = Math.max(Date.now(), (this.state.at[key] || 0) + 0.5);
  }

  private set(kind: Kind, id: string, value: unknown) {
    const entries = this.state[kind] as Record<string, unknown>;
    if (value === undefined) delete entries[id];
    else entries[id] = value;
    this.touch(kind, id);
  }

  put(q: Question, values: Values) {
    const old = this.earlier(q);
    this.set("a", q.id, { sig: q.sig, v: { ...this.answer(q), ...values }, ...(old.length ? { old } : {}) });
    if (this.isDone(q)) this.set("done", q.id, 1);
    this.save();
  }

  clear(q: Question) {
    this.set("a", q.id, undefined);
    this.set("done", q.id, undefined);
    this.save();
  }

  /** Swap the newest earlier answer with the one on screen. */
  bringBack(q: Question) {
    const [v, ...rest] = this.earlier(q);
    if (!v) return;
    const old = distinct(...rest, this.answer(q));
    this.set("a", q.id, { sig: q.sig, v, ...(old.length ? { old } : {}) });
    this.set("done", q.id, this.isDone(q) ? 1 : undefined);
    this.save();
  }

  mark(id: string, done: boolean) {
    this.set("done", id, done ? 1 : undefined);
    this.save();
  }

  park(q: Question, parked: boolean) {
    this.set("park", q.id, parked ? 1 : 0);
    this.save();
  }

  note(id: string, text: string) {
    this.set("check", id, text);
    this.save();
  }

  visit(id: string) {
    if (this.state.cur === id) return;
    this.state.cur = id;
    this.save();
  }

  spend(day: string, seconds: number) {
    this.state.log[day] = (this.state.log[day] || 0) + seconds;
    this.save();
  }
}

/** One form for every copy of the state, so that a difference between two copies is always something the student did. */
function normal(raw: unknown, questions: Question[] | null): State {
  const o = (raw || {}) as State;
  for (const k of [...KINDS, "log", "at"] as const) (o as unknown as Record<string, object>)[k] = o[k] || {};
  for (const q of questions || []) {
    const e = o.a[q.id];
    if (q.parked && !e && !(q.id in o.park)) o.park[q.id] = 1;
    // The first version stamped wording too, so its stamps cannot tell what changed, and they count as current.
    if (e && !e.sig.startsWith("2-")) e.sig = q.sig;
  }
  return o;
}

/** The sessions of one tab: at most one open, and any earlier ones that are still saving. */
export class Desk {
  current: Session<never> | null = null;
  readonly live = new Set<Session<never>>();
  private left: Promise<unknown> = Promise.resolve();

  constructor() {
    addEventListener("pagehide", () => this.live.forEach((s) => s.lastSave()));
  }

  open<Reply>(source: Source<Reply>): Session<Reply> {
    this.leave();
    const s = new Session(source), entry = s as unknown as Session<never>;
    this.current = entry;
    this.live.add(entry);
    // Wait for the last save of the document before, which may be this one.
    this.left.then(() => { if (!s.closed) return s.load(); });
    return s;
  }

  leave() {
    const s = this.current;
    if (!s) return;
    this.current = null;
    s.closed = true;
    this.left = s.flush().then(() => this.live.delete(s));
  }
}

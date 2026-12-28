"use client";
import { useEffect, useState } from "react";
import { isWide, Play } from "@/exercises";
import { inputClass } from "@/exercises/kit";
import type { Session } from "@/lib/answers";
import { describe, isRunning } from "@/lib/compile";
import { misses } from "@/lib/exercises";
import type { Exercise, PaperReply } from "@/lib/paper";
import { usePaper, type PaperView } from "@/lib/usePaper";
import { AskPanel, type Draft } from "./AskPanel";
import { Boundary } from "./Boundary";
import { CHECK, END, PaperHeader, type Step } from "./PaperHeader";
import { SiteHeader } from "./SiteHeader";
import { Button, LinkButton, Notice } from "./ui";
import { Visual } from "./Visual";

type Open = Session<PaperReply>;
const Title = ({ children }: { children: string }) => <h1 className="text-[clamp(30px,4vw,40px)] leading-[1.1] font-semibold tracking-tight">{children}</h1>;
const Intro = ({ children }: { children: string }) => <p className="mt-2.5 max-w-[64ch] text-[17px] whitespace-pre-wrap text-soft">{children}</p>;

export function Paper({ id }: { id: string }) {
  const view = usePaper(id);
  const { session, reply } = view, studio = reply?.studio;
  const [asking, setAsking] = useState(false);
  const [draft, setDraft] = useState<Draft>({ text: "", kind: "ask", thread: null });

  useEffect(() => { document.title = studio ? `${studio.short} | Paper gym` : "Paper gym"; }, [studio]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "/" || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "") || !studio) return;
      e.preventDefault();
      setAsking(true);
      document.getElementById("msg")?.focus();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [studio]);

  if (!session || !reply) return session?.error ? <Missing title="This paper could not be opened" text={session.error} /> : <main aria-busy="true" />;
  if (!studio) return <Bare id={id} view={view} />;

  const exercises = studio.exercises, { state } = session;
  const parked = exercises.filter((x) => state.park[x.id]), path = exercises.filter((x) => !state.park[x.id]);
  const isDone = (x: Exercise) => !!state.done[x.id] && !session.isStale(x);
  const at = state.cur === END || state.cur === CHECK || exercises.some((x) => x.id === state.cur) ? (state.cur as string) : CHECK;
  const x = exercises.find((e) => e.id === at);
  const steps: Step[] = [
    { id: CHECK, title: "Before you start", minutes: 3, done: !!state.done[CHECK] },
    ...path.map((e) => ({ id: e.id, title: e.title, minutes: e.minutes, done: isDone(e) })),
    { id: END, title: "Blindspots", minutes: 2, done: false },
  ];
  const go = (to: string) => { session.visit(to); scrollTo(0, 0); };
  const after = path.findIndex((e) => e.id === at);
  const next = path.slice(after + 1).find((e) => !isDone(e)) || path.find((e) => !isDone(e) && e.id !== at);
  const titleOf = (anchor: string | null) => exercises.find((e) => e.id === anchor)?.title || "The whole paper";
  const wide = !!x && isWide(x) && !asking;

  return (
    <>
      <PaperHeader view={view} steps={steps} parked={parked} at={at} go={go} asking={asking} toggleAsk={() => setAsking(!asking)} />
      <div className="mx-auto flex max-w-[1240px] flex-wrap gap-x-20 gap-y-12 px-5 pt-8 pb-20 sm:px-10 sm:pt-12">
        <main id="main" key={at} className={`min-w-0 ${wide ? "flex-[1_1_100%]" : "flex-[999_1_560px]"}`}>
          {reply.errors.length > 0 && <Notice className="mb-6">The newest edit does not follow the contract, so you see the last good version.</Notice>}
          {reply.warnings.length > 0 && (
            <details className="mb-6 text-[15px] text-soft">
              <summary>Not checked against the paper ({reply.warnings.length})</summary>
              <ul className="mt-2 list-disc pl-5">{reply.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            </details>
          )}
          {at === CHECK && <Check session={session} questions={studio.check || []} start={() => { session.mark(CHECK, true); go((path.find((e) => !isDone(e)) || path[0] || exercises[0]).id); }} />}
          {at === END && <Blindspots session={session} exercises={exercises} parked={parked} go={go} left={path.filter((e) => !isDone(e)).length} />}
          {x && (
            <ExercisePage id={id} x={x} session={session} code={x.visual ? studio.visuals[x.visual] || "" : ""} next={next} go={go}
              park={() => {
                const away = !state.park[x.id];
                session.park(x, away);
                if (away) go(path.find((e) => e.id !== x.id && !isDone(e))?.id || END);
              }}
              report={async (text) => { if (await view.send(text, "visual", x.id, null)) setAsking(true); }} />
          )}
        </main>
        {(x || asking) && (
          <aside id="side" aria-label={asking ? "Ask Claude" : "In the paper"} className="min-w-0 flex-[1_1_320px] lg:max-w-[420px]">
            {asking
              ? <AskPanel view={view} anchor={x ? x.id : null} about={titleOf(x ? x.id : null)} titleOf={titleOf} draft={draft} setDraft={setDraft} close={() => setAsking(false)} />
              : x && <InThePaper x={x} done={session.isDone(x)} pdf={reply.pdf ? `${session.source.url}/pdf` : null} />}
          </aside>
        )}
      </div>
      <ToastBar view={view} />
    </>
  );
}

function ExercisePage({ id, x, session, code, next, go, park, report }: { id: string; x: Exercise; session: Open; code: string; next?: Exercise; go: (id: string) => void; park: () => void; report: (text: string) => void }) {
  const done = session.isDone(x), a = session.answer(x), has = !!session.state.a[x.id];
  // Answers can change from outside: cleared, brought back, or merged from another tab. The page then starts fresh.
  const [round, setRound] = useState(0);
  return (
    <article>
      <Title>{x.title}</Title>
      {x.intro && <Intro>{x.intro}</Intro>}
      {session.isStale(x) && <Notice className="mt-5">This question changed after you answered it.</Notice>}
      {session.earlier(x).length > 0 && <Button className="mt-5" data-earlier onClick={() => { session.bringBack(x); setRound(round + 1); }}>Bring back my earlier answer</Button>}
      <div id="ex" className="mt-8">
        <Boundary key={`${x.sig} ${round}`} fallback={<Notice>This exercise could not be shown. The others still work. Ask Claude to fix it.</Notice>}>
          <Play x={x} a={a} done={done} put={(v) => session.put(x, v)} />
        </Boundary>
      </div>
      {x.visual && (x.type === "visual" || done) && (
        <Visual paper={id} exercise={x.id} name={x.visual} title={x.title} code={code} saved={a.vis} report={report}
          save={(v) => session.put(x, { vis: v })} answer={(v) => { if (session.answer(x).answered === undefined) session.put(x, { answered: v }); }} />
      )}
      <footer id="foot" className="mt-10 border-t border-line pt-6">
        {done && x.next && <p className="mb-5 max-w-[66ch] text-soft">{x.next}</p>}
        <div className="flex flex-wrap items-center gap-3">
          {done && <Button look="primary" size="lg" data-go={next ? next.id : END} onClick={() => go(next ? next.id : END)}>{next ? `Next: ${next.title}, about ${next.minutes} min` : "See your blindspots"}</Button>}
          {has && <Button data-again onClick={() => { session.clear(x); setRound(round + 1); }}>Clear my answer</Button>}
          <Button data-park onClick={park}>{session.state.park[x.id] ? "Bring back to my path" : "Park it for later"}</Button>
        </div>
      </footer>
    </article>
  );
}

/** The passage behind the exercise. It waits for your answer, except where it only says which section to look in. */
function InThePaper({ x, done, pdf }: { x: Exercise; done: boolean; pdf: string | null }) {
  const evidence = x.evidence || [];
  if (!evidence.length) return null;
  const early = x.type === "map" || x.type === "match";
  return (
    <div className="lg:sticky lg:top-24">
      <h2 className="mb-3.5 text-[17px] font-semibold">In the paper</h2>
      {!done && !early && <p className="text-soft">The passage appears here after you answer.</p>}
      {(done || early) && evidence.map((e, i) => {
        const page = /\bp(?:age|\.)?\s*(\d+)/i.exec(e.where)?.[1];
        return (
          <figure key={i} className="mb-6">
            {done && e.quote && <blockquote className="arrive mb-3 rounded border border-line px-5 py-5 font-paper text-[19px] leading-[1.6] shadow-[0_14px_30px_-18px_#14161c]"><span className="bg-mark box-decoration-clone">{e.quote}</span></blockquote>}
            <figcaption className="text-soft">{e.where}</figcaption>
            {pdf && page && <a href={`${pdf}#page=${page}`} target="_blank" className="inline-flex min-h-11 items-center font-medium text-link hover:underline">Open the PDF at this page</a>}
          </figure>
        );
      })}
    </div>
  );
}

function Check({ session, questions, start }: { session: Open; questions: { id: string; q: string }[]; start: () => void }) {
  return (
    <>
      <Title>Before you start</Title>
      <Intro>Three minutes, from memory, after your own read. No peeking.</Intro>
      <div className="mt-8 flex max-w-[820px] flex-col gap-7">
        {questions.map((c) => (
          <div key={c.id}>
            <label htmlFor={`k-${c.id}`} className="text-lg font-semibold">{c.q}</label>
            <textarea id={`k-${c.id}`} data-k={c.id} rows={3} value={session.state.check[c.id] || ""} onChange={(e) => session.note(c.id, e.target.value)} className={`mt-2 ${inputClass}`} />
          </div>
        ))}
      </div>
      <Button look="primary" size="lg" className="mt-8" data-start onClick={start}>Start</Button>
    </>
  );
}

function Blindspots({ session, exercises, parked, go, left }: { session: Open; exercises: Exercise[]; parked: Exercise[]; go: (id: string) => void; left: number }) {
  const missed = exercises.map((x) => ({ x, list: misses(x, session.answer(x)) })).filter((m) => m.list.length);
  return (
    <>
      <Title>Your blindspots</Title>
      <Intro>{missed.length ? "What you missed the first time. Read these parts again, or ask about them." : left ? "Nothing missed so far." : "Nothing missed. You are done with this paper."}</Intro>
      <ul className="mt-8">
        {missed.map(({ x, list }) => (
          <li key={x.id} className="flex flex-wrap items-start gap-x-9 gap-y-4 border-t border-line py-6">
            <div className="min-w-0 flex-[1_1_420px]">
              <h2 className="text-xl font-semibold">{x.title}</h2>
              <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5">{list.map((t) => <li key={t} className="max-w-[66ch]">{t}</li>)}</ul>
              {!!x.evidence?.length && <p className="mt-3 text-soft">Read again: {x.evidence.map((e) => e.where).join("; ")}</p>}
            </div>
            <Button data-go={x.id} onClick={() => go(x.id)} aria-label={`Open ${x.title}`}>Open it</Button>
          </li>
        ))}
      </ul>
      {parked.length > 0 && (
        <section className="mt-4 border-t border-line pt-6">
          <h2 className="text-xl font-semibold">Parked for later</h2>
          <ul className="mt-3 flex flex-wrap gap-2.5">{parked.map((x) => <li key={x.id}><Button onClick={() => go(x.id)}>{x.title}</Button></li>)}</ul>
        </section>
      )}
      <LinkButton href="/" look="primary" size="lg" className="mt-8">Back to your path</LinkButton>
    </>
  );
}

function Missing({ title, text }: { title: string; text: string }) {
  return (
    <>
      <SiteHeader at="" />
      <main id="main" className="mx-auto max-w-[1240px] px-5 py-12 sm:px-10">
        <Title>{title}</Title>
        <Notice className="mt-5 max-w-[720px]">{text}</Notice>
        <LinkButton href="/" className="mt-6">All papers</LinkButton>
      </main>
    </>
  );
}

/** A paper without exercises yet. It opens by itself when the compile is done. */
function Bare({ id, view }: { id: string; view: PaperView }) {
  const job = view.rev?.compile, running = isRunning(job);
  const [asked, setAsked] = useState(false);
  return (
    <>
      <SiteHeader at="" />
      <main id="main" className="mx-auto max-w-[1240px] px-5 py-12 sm:px-10">
        <Title>{id}</Title>
        <div id="job" role="status" className="mt-4 text-lg">
          {describe(job) && <p>{running && <span aria-hidden="true" className="mr-3 inline-block size-3 rounded-[3px] bg-live motion-safe:animate-pulse" />}{describe(job)}</p>}
          <p className="mt-1 text-soft">{running ? "The paper opens here when it is ready." : "This paper has no exercises yet. Claude can write them in about 5 minutes."}</p>
        </div>
        {!running && view.reply?.errors[0] && <p className="mt-3 text-[15px] text-soft">{view.reply.errors.join("\n")}</p>}
        <div className="mt-6 flex gap-3">
          {!running && <Button look="primary" size="lg" disabled={asked} onClick={async () => { setAsked(true); await view.compile(); setTimeout(() => setAsked(false), 3000); }}>{asked ? "Starting" : "Compile"}</Button>}
          <LinkButton href="/" size="lg">All papers</LinkButton>
        </div>
      </main>
      <ToastBar view={view} />
    </>
  );
}

function ToastBar({ view }: { view: PaperView }) {
  const { toast } = view;
  return (
    <div id="toast" role="status" className="fixed inset-x-0 bottom-5 z-30 flex justify-center px-5 empty:hidden">
      {toast && (
        <div className="arrive flex items-center gap-4 rounded-[10px] bg-ink px-5 py-3 text-page shadow-xl">
          <span>{toast.text}</span>
          {toast.undo && <button type="button" data-undo onClick={view.undo} className="min-h-8 font-semibold underline">Undo</button>}
        </div>
      )}
    </div>
  );
}

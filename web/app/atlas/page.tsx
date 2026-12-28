"use client";
import { useState } from "react";
import { FitMap, GateCurves } from "@/components/LossCharts";
import { PathPage } from "@/components/PathPage";
import { Act } from "@/components/PaperRow";
import { Arrow, Button, Chip, Notice } from "@/components/ui";
import { inputClass } from "@/exercises/kit";
import { call } from "@/lib/answers";
import { importProgress, type Atlas, type AtlasSession, type AtlasView, type Diagram } from "@/lib/atlas";

const TABS = ["Losses", "Systems", "Fields", "All papers", "Playbook", "Corrections"];
const H2 = ({ children }: { children: string }) => <h2 className="text-2xl font-semibold tracking-tight">{children}</h2>;

export default function Page() {
  return <PathPage at="Atlas">{(view, atlas, session) => <AtlasTabs view={view} atlas={atlas} session={session} />}</PathPage>;
}

function AtlasTabs({ view, atlas, session }: { view: AtlasView; atlas: Atlas; session: AtlasSession }) {
  const [tab, setTab] = useState(TABS[0]);
  return (
    <main className="mx-auto max-w-[1240px] px-5 pt-11 pb-[72px] sm:px-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-x-10 gap-y-4">
        <h1 className="text-[40px] leading-[1.1] font-semibold tracking-tight">Atlas</h1>
        <div role="group" aria-label="Part of the atlas" className="flex flex-wrap gap-1.5">{TABS.map((t) => <Chip key={t} on={t === tab} onClick={() => setTab(t)}>{t}</Chip>)}</div>
      </div>
      {tab === "Losses" && <Losses atlas={atlas} />}
      {tab === "Systems" && <div className="flex flex-col gap-14">{atlas.DIAGRAMS.map((d) => <Flow key={d.title} d={d} />)}</div>}
      {tab === "Fields" && <Fields atlas={atlas} view={view} />}
      {tab === "All papers" && <AllPapers atlas={atlas} view={view} session={session} />}
      {tab === "Playbook" && <Playbook atlas={atlas} />}
      {tab === "Corrections" && <Corrections atlas={atlas} view={view} session={session} />}
    </main>
  );
}

function Losses({ atlas }: { atlas: Atlas }) {
  const [key, setKey] = useState("agent");
  const now = atlas.REGIMES.find((r) => r.key === key) || atlas.REGIMES[0];
  return (
    <>
      <section>
        <H2>What are you training?</H2>
        <div role="group" aria-label="Training setup" className="mt-3.5 flex flex-wrap gap-1.5">{atlas.REGIMES.map((r) => <Chip key={r.key} on={r === now} onClick={() => setKey(r.key)}>{r.label}</Chip>)}</div>
        <div aria-live="polite" className="mt-4 flex flex-wrap gap-x-14 gap-y-5 rounded-[14px] bg-brand px-5 py-6 text-white sm:px-8 sm:py-7">
          <div className="min-w-0 flex-[1_1_380px]"><h3 className="text-[clamp(24px,3vw,30px)] leading-tight font-semibold tracking-tight">{now.def}</h3><p className="mt-3 text-[17px]">{now.why}</p></div>
          <div className="min-w-0 flex-[1_1_320px]"><h4 className="mt-1 mb-1.5 font-medium text-brand-soft">Settings</h4><ul className="flex flex-col gap-1 font-mono text-[15px] leading-relaxed">{now.flags.split(" · ").map((f) => <li key={f}>{f}</li>)}</ul></div>
        </div>
      </section>
      <section className="mt-12 grid gap-x-14 gap-y-10 lg:grid-cols-2">
        <div className="min-w-0"><H2>How hard each token still pushes</H2><div className="mt-3.5"><GateCurves /></div></div>
        <div className="min-w-0"><H2>Where each loss fits</H2><div className="mt-6"><FitMap nodes={atlas.PARETO_NODES} /></div></div>
      </section>
      <section className="mt-12">
        <H2>The eight losses</H2>
        <ul className="mt-3 grid gap-x-14 lg:grid-cols-2">
          {atlas.ALGOS.map((a) => (
            <li key={a.name} className="border-t border-line py-4">
              <h3 className="text-lg font-semibold">{a.name} <span className="text-base font-normal text-soft">{a.gran}</span></h3>
              <p className="mt-1">{a.status}</p>
              <p className="mt-1.5 text-[15px] text-soft">{a.clip}</p>
              <a href={`https://arxiv.org/abs/${a.arxiv}`} target="_blank" rel="noopener" className="inline-flex min-h-9 items-center text-[15px] font-medium text-link hover:underline">{a.src}</a>
            </li>
          ))}
        </ul>
        <p className="mt-4 max-w-[80ch]"><strong className="font-semibold">Where the papers disagree:</strong> {atlas.CONFLICT}</p>
      </section>
    </>
  );
}

function Flow({ d }: { d: Diagram }) {
  return (
    <section>
      <H2>{d.title}</H2>
      <p className="mt-1 text-soft">{d.sub}</p>
      <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-stretch">
        {d.columns.map((boxes, i) => (
          <div key={i} className="contents">
            {i > 0 && !d.flat && <Arrow className="flex-none rotate-90 self-center text-soft lg:rotate-0" />}
            <div className="flex min-w-0 flex-1 flex-col justify-center gap-3">
              {boxes.map((b) => (
                <div key={b.title} className={`rounded-xl px-4 py-3.5 ${d.flat ? "flex-1" : ""} ${b.strong ? "bg-brand text-white" : "bg-panel"}`}>
                  <h3 className="text-[17px] leading-snug font-semibold">{b.title}</h3>
                  <ul className={`mt-1.5 flex flex-col gap-1 text-[15px] leading-snug ${b.strong ? "text-brand-soft" : "text-soft"}`}>{b.lines.map((l) => <li key={l}>{l}</li>)}</ul>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 max-w-[80ch]">{d.note}</p>
    </section>
  );
}

function Fields({ atlas, view }: { atlas: Atlas; view: AtlasView }) {
  const cells = atlas.PAPERS.filter((p) => p.track === "4x4 Matrix");
  const [id, setId] = useState(() => cells.find((p) => p.field === "Game Dev")?.id || cells[0].id);
  const paper = view.papers.get(id), detail = atlas.MATRIX_DETAILS[id];
  return (
    <>
      <div className="overflow-x-auto p-1">
        <div className="grid min-w-[860px] grid-cols-[130px_repeat(4,minmax(0,1fr))] items-stretch gap-2.5">
          <span />
          {atlas.PILLARS.map((p) => <h2 key={p} className="font-semibold">{p}</h2>)}
          {atlas.FIELDS.map(([field, sub]) => (
            <div key={field} className="contents">
              <h3 className="self-center text-[17px] leading-tight font-semibold">{field}<span className="mt-1 block text-sm font-normal text-soft">{sub}</span></h3>
              {atlas.PILLARS.map((pillar) => {
                const p = cells.find((c) => c.field === field && c.pillar === pillar);
                return p ? <button key={pillar} type="button" aria-pressed={p.id === id} onClick={() => setId(p.id)} className={`min-h-[84px] rounded-[10px] px-3.5 py-3 text-left leading-snug font-semibold transition-colors ${p.id === id ? "bg-brand text-white" : "bg-panel hover:bg-panel-deep"}`}>{view.name(p.id)}</button> : <span key={pillar} />;
              })}
            </div>
          ))}
        </div>
      </div>
      {paper && detail && (
        <section aria-live="polite" className="mt-9 flex flex-wrap gap-x-16 gap-y-6">
          <div className="min-w-0 flex-[3_1_460px]"><h2 className="text-[28px] leading-tight font-semibold tracking-tight">{paper.title}</h2><p className="mt-2.5 text-[17px]">{detail.mechanism}</p><p className="mt-3.5 text-[17px]">{detail.metrics}</p></div>
          <div className="min-w-0 flex-[2_1_300px]"><h3 className="mt-1.5 text-lg font-semibold">What to copy</h3><p className="mt-1">{detail.mopd}</p><h3 className="mt-5 text-lg font-semibold">Runner-up</h3><p className="mt-1">{detail.complements}</p></div>
        </section>
      )}
    </>
  );
}

function AllPapers({ atlas, view, session }: { atlas: Atlas; view: AtlasView; session: AtlasSession }) {
  const [q, setQ] = useState(""), [track, setTrack] = useState(""), [unread, setUnread] = useState(false), [told, setTold] = useState("");
  const tracks = [...new Set(atlas.PAPERS.map((p) => p.track))].sort();
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = atlas.RANK.map((id, i) => ({ n: i + 1, p: view.papers.get(id)! })).filter(({ p }) => {
    const text = [p.title, p.arxiv, p.authors, p.track, p.field, p.pillar, p.note].join(" ").toLowerCase();
    return words.every((w) => text.includes(w)) && (!track || p.track === track) && (!unread || !view.isRead(p.id));
  });
  const add = async (source: string) => {
    try { await call("/api/papers", "POST", { source }); setTold(""); await view.reload(); return true; }
    catch (e) { setTold(e instanceof Error ? e.message : String(e)); return false; }
  };
  return (
    <>
      <div className="mb-5 flex flex-wrap items-end gap-x-5 gap-y-3">
        <div className="flex-[1_1_300px]"><label htmlFor="q" className="font-medium">Search</label><input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} className={`mt-1.5 h-12 ${inputClass}`} /></div>
        <div><label htmlFor="track" className="font-medium">Topic</label><select id="track" value={track} onChange={(e) => setTrack(e.target.value)} className={`mt-1.5 h-12 ${inputClass}`}><option value="">All topics</option>{tracks.map((t) => <option key={t}>{t}</option>)}</select></div>
        <Chip on={unread} onClick={() => setUnread(!unread)}>Unread only</Chip>
        <span role="status" className="flex min-h-11 items-center text-soft">{found.length} of {atlas.PAPERS.length} papers</span>
      </div>
      {told && <Notice className="mb-5">{told}</Notice>}
      <ol>
        {found.map(({ n, p }) => {
          const read = view.isRead(p.id), marked = view.marked(p.id), card = view.card(p);
          return (
            <li key={p.id} className="flex flex-wrap items-start gap-x-7 gap-y-2.5 border-t border-line py-4">
              <span className="w-8 flex-none text-lg font-semibold text-soft tabular-nums">{n}</span>
              <div className="min-w-0 flex-[1_1_440px]">
                <h2 className="text-lg leading-snug font-semibold"><a href={p.arxiv ? `https://arxiv.org/abs/${p.arxiv}` : p.url} target="_blank" rel="noopener" className="hover:text-link hover:underline">{p.title}</a></h2>
                <p className="mt-0.5 max-w-[80ch]">{p.note}</p>
              </div>
              <div className="flex-[0_0_200px] text-[15px] text-soft">
                <p>{p.track}</p><p>{p.authors}, {p.date}</p>
                <p>{p.ev === "full" ? "Read in part for the atlas" : p.ev === "abstract" ? "Abstract checked" : "Not rechecked"}</p>
                {read && !marked ? <p className="font-medium text-good">Exercises finished</p>
                  : <button type="button" aria-label={`${marked ? "Mark as unread" : "Mark as read"}: ${p.title}`} onClick={() => session.mark(p.id, !marked)} className="min-h-8 font-medium text-link hover:underline">{marked ? "Read. Mark as unread" : "Mark as read"}</button>}
              </div>
              <div className="flex w-28 flex-none flex-col"><Act add={add} row={{ key: p.id, name: view.name(p.id), look: "", source: p.arxiv, url: p.url, card, read }} /></div>
            </li>
          );
        })}
      </ol>
      {!found.length && <p className="border-t border-line py-6 text-lg text-soft">No paper matches. Try fewer words.</p>}
    </>
  );
}

function Playbook({ atlas }: { atlas: Atlas }) {
  return (
    <>
      <H2>Game dev build: grader first, training last</H2>
      <p className="mt-1 text-[17px] text-soft">Five stages, each with an exit test.</p>
      <ol className="mt-5">
        {atlas.STAGES.map((s) => (
          <li key={s.title} className="flex flex-wrap gap-x-10 gap-y-2 border-t border-line py-5">
            <h3 className="flex-[1_1_240px] text-xl font-semibold">{s.title}</h3>
            <p className="flex-[2_1_340px]">{s.what}</p>
            <p className="flex-[2_1_300px]"><strong className="font-semibold">You are done when:</strong> {s.exit}</p>
          </li>
        ))}
      </ol>
      <div className="mt-9"><H2>Four rules before you spend serious GPU hours</H2></div>
      <ol className="mt-4 grid gap-4 lg:grid-cols-2">{atlas.RULES.map(([title, text]) => <li key={title} className="rounded-[14px] bg-panel px-6 py-5"><h3 className="text-lg font-semibold">{title}</h3><p className="mt-1.5">{text}</p></li>)}</ol>
      <div className="mt-12"><H2>Defaults for any field</H2></div>
      <ul className="mt-3 grid gap-x-14 lg:grid-cols-2">{atlas.DEFAULTS.map(([title, text]) => <li key={title} className="border-t border-line py-5"><h3 className="text-lg font-semibold">{title}</h3><p className="mt-1">{text}</p></li>)}</ul>
    </>
  );
}

function Corrections({ atlas, view, session }: { atlas: Atlas; view: AtlasView; session: AtlasSession }) {
  const pair = (before: string, now: string) => (
    <><p className="flex-[1_1_300px] text-soft"><strong className="block text-[15px] font-semibold">Before</strong>{before}</p><p className="flex-[2_1_380px]"><strong className="block text-[15px] font-semibold">Now</strong>{now}</p></>
  );
  return (
    <>
      <H2>Three fixes to your mental model</H2>
      <ul className="mt-4">{atlas.MODEL_FIXES.map((f) => <li key={f.title} className="flex flex-wrap gap-x-10 gap-y-2.5 border-t border-line py-5"><h3 className="flex-[1_1_220px] text-lg leading-snug font-semibold">{f.title}</h3>{pair(f.prior, f.now)}</li>)}</ul>
      <div className="mt-10"><H2>What the second edition changed</H2></div>
      <ul className="mt-4">
        {atlas.FIXES.map(([title, before, now, ids]) => (
          <li key={title} className="flex flex-wrap gap-x-10 gap-y-2.5 border-t border-line py-5">
            <h3 className="flex-[1_1_220px] text-lg leading-snug font-semibold">{title}{ids.length > 0 && <span className="mt-1 block text-[15px] font-normal text-soft">{ids.map(view.name).join(", ")}</span>}</h3>{pair(before, now)}
          </li>
        ))}
      </ul>
      <p className="mt-2 max-w-[80ch] border-t border-line pt-5 text-soft">{atlas.AUDIT_LIMITS}</p>
      <Import atlas={atlas} session={session} />
    </>
  );
}

function Import({ atlas, session }: { atlas: Atlas; session: AtlasSession }) {
  const [text, setText] = useState(""), [told, setTold] = useState("");
  return (
    <section className="mt-12 rounded-[14px] bg-panel px-5 py-6 sm:px-7">
      <H2>Bring your progress over from the old atlas</H2>
      <p className="mt-1.5 max-w-[70ch]">On the old page choose “Copy my progress”, then paste the code here. It only adds: what you already did here stays.</p>
      <label htmlFor="code" className="mt-4 block font-medium">Progress code</label>
      <textarea id="code" rows={3} value={text} onChange={(e) => { setText(e.target.value); setTold(""); }} className={`mt-1.5 max-w-[820px] font-mono text-sm ${inputClass}`} />
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <Button look="primary" disabled={!text.trim()} data-import onClick={() => {
          try {
            const { papers, drills } = importProgress(session, atlas, text);
            setTold(papers || drills ? `Added ${papers} papers and ${drills} scenarios.` : "Nothing new in this code.");
            setText("");
          } catch { setTold("This is not a progress code. Copy it again from the old page."); }
        }}>Add my progress</Button>
        <span role="status">{told}</span>
      </div>
    </section>
  );
}

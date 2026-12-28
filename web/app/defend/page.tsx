"use client";
import { useState } from "react";
import { PathPage } from "@/components/PathPage";
import { Button, Option, type Tone } from "@/components/ui";
import { inputClass } from "@/exercises/kit";
import { drillQuestion, hits, type Atlas, type AtlasSession, type AtlasView, type Drill } from "@/lib/atlas";

const GRADE = ["Breaks", "Defensible", "Strong"], TONES: Tone[] = ["bad", "mid", "good"];
const count = (d: Drill, hit: Record<number, boolean>) => d.c.filter((_, i) => hit[i]).length;

export default function Page() {
  return <PathPage at="Defend">{(view, atlas, session) => <Defend view={view} atlas={atlas} session={session} />}</PathPage>;
}

function Defend({ view, atlas, session }: { view: AtlasView; atlas: Atlas; session: AtlasSession }) {
  const answer = (d: Drill) => session.answer(drillQuestion(d));
  const [at, setAt] = useState(() => (atlas.DRILLS.find((d) => !answer(d).shown) || atlas.DRILLS[0]).id);
  const d = atlas.DRILLS.find((x) => x.id === at) || atlas.DRILLS[0];
  const next = atlas.DRILLS[(atlas.DRILLS.indexOf(d) + 1) % atlas.DRILLS.length];
  const open = (id: string) => { setAt(id); scrollTo({ top: 0 }); };
  return (
    <div className="mx-auto flex max-w-[1240px] flex-wrap gap-x-16 gap-y-10 px-5 pt-11 pb-[72px] sm:px-10">
      <nav aria-label="Scenarios" className="flex-[1_1_260px] lg:max-w-[340px]">
        <h1 className="text-[32px] leading-[1.1] font-semibold tracking-tight">Defend your design</h1>
        <p className="mt-1.5 mb-4 text-soft">Points you miss move their papers up your path.</p>
        <ul className="max-lg:max-h-72 max-lg:overflow-y-auto">
          {atlas.DRILLS.map((x) => {
            const v = answer(x);
            return (
              <li key={x.id}>
                <button type="button" aria-current={x.id === d.id ? "true" : undefined} onClick={() => open(x.id)} className={`block min-h-15 w-full rounded-[9px] px-3.5 py-2 text-left ${x.id === d.id ? "bg-panel-deep" : "hover:bg-panel"}`}>
                  <span className="block font-semibold">{x.t}</span>
                  <span className="block text-[15px] text-soft">{x.tag}{v.shown ? `, ${count(x, hits(v))} of ${x.c.length} points` : v.pick != null ? ", in progress" : ""}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      <main className="min-w-0 flex-[999_1_560px]"><Scenario key={d.id} view={view} d={d} session={session} next={() => open(next.id)} /></main>
    </div>
  );
}

function Scenario({ view, d, session, next }: { view: AtlasView; d: Drill; session: AtlasSession; next: () => void }) {
  const q = drillQuestion(d), v = session.answer(q), hit = hits(v);
  const pick = v.pick as number | undefined, picked = pick != null, shown = !!v.shown;
  const missed = [...new Set(d.c.flatMap(([, ids], i) => (hit[i] ? [] : ids)))].filter((id) => !view.isRead(id));
  const all = count(d, hit) === d.c.length;
  return (
    <article>
      <h2 className="text-[clamp(28px,3.6vw,36px)] leading-[1.12] font-semibold tracking-tight">{d.t}</h2>
      <p className="mt-3 mb-6 max-w-[64ch] text-lg">{d.s}</p>
      <div className="flex flex-col gap-2.5">
        {d.o.map((o, i) => (
          <Option key={i} text={o.t} disabled={picked} data-pick={i} onClick={() => session.put(q, { pick: i })}
            tone={pick === i ? TONES[o.q] : null} tag={shown || pick === i ? GRADE[o.q] + (pick === i ? ", your pick" : "") : ""} why={shown || pick === i ? o.w : undefined} />
        ))}
      </div>
      {picked && (
        <div className="arrive mt-7 rounded-[14px] bg-brand px-5 py-6 text-white sm:px-7">
          <h3 className="mb-1.5 font-medium text-brand-soft">Pushback</h3>
          <p className="max-w-[44ch] text-[22px] leading-snug font-medium">{d.p}</p>
        </div>
      )}
      {picked && (!shown || !!v.text) && (
        <div className="mt-6">
          <label htmlFor="defense" className="mb-2 block font-medium">{shown ? "Your defense" : "Your defense, in two or three sentences"}</label>
          <textarea id="defense" rows={4} value={String(v.text ?? "")} onChange={(e) => session.put(q, { text: e.target.value })} className={inputClass} />
          {!shown && <Button look="primary" size="lg" className="mt-3.5" data-compare onClick={() => session.put(q, { shown: 1 })}>Compare with a strong answer</Button>}
        </div>
      )}
      {shown && (
        <div className="arrive">
          <h3 className="mt-8 mb-1.5 text-xl font-semibold">A strong answer</h3>
          <p className="max-w-[66ch] text-[17px]">{d.a}</p>
          <h3 className="mt-7 mb-2 text-xl font-semibold">Which points did you make?</h3>
          <ul>
            {d.c.map(([text, ids], i) => (
              <li key={i} className="border-t border-line">
                <label className="flex min-h-15 cursor-pointer items-center gap-3.5 py-2">
                  <input type="checkbox" checked={!!hit[i]} onChange={() => session.put(q, { hit: { ...hit, [i]: !hit[i] } })} className="size-6 flex-none accent-brand" />
                  <span className="min-w-0 flex-1"><span className="block text-[17px]">{text}</span><span className="block text-[15px] text-soft">{ids.map(view.name).join(", ")}</span></span>
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-3.5 flex flex-wrap items-center gap-x-7 gap-y-3.5 border-t border-line pt-5">
            <p className="flex-1 basis-80 text-[17px]">{all ? <><strong className="font-semibold">Nothing missed.</strong> Your path stays as it is.</> : missed.length ? <><strong className="font-semibold">Moved up your path:</strong> {missed.map(view.name).join(", ")}.</> : "You have read the papers behind the points you missed."}</p>
            <Button data-again onClick={() => session.clear(q)}>Try again</Button>
            <Button look="primary" onClick={next}>Next scenario</Button>
          </div>
        </div>
      )}
    </article>
  );
}

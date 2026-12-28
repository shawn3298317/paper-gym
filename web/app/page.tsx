"use client";
import { useState } from "react";
import { SiteHeader, Unsaved } from "@/components/SiteHeader";
import { Hero } from "@/components/Hero";
import { PaperRow, type Row } from "@/components/PaperRow";
import { Button, Chip, Notice } from "@/components/ui";
import { call } from "@/lib/answers";
import { FIELD, useAtlas, type AtlasView } from "@/lib/atlas";
import type { PaperCard } from "@/lib/paper";

interface Part { name: string; sub: string; rows: Row[]; fields?: string[]; folded?: boolean }

const cardRow = (c: PaperCard): Row => ({ key: c.id, name: c.short || c.id, look: c.short ? c.title : "", source: c.id, card: c, read: false });

/** The ranked list in parts. A paper appears once, in the first part that names it. */
function buildPath(view: AtlasView, field: string): Part[] {
  const { atlas, cards, papers } = view;
  const used = new Set<string>();
  const parts: Part[] = [];
  if (atlas) {
    const row = (id: string, look?: string, gate?: string): Row | null => {
      const p = papers.get(id);
      if (!p || used.has(id)) return null;
      used.add(id);
      return { key: id, name: view.name(id), look: look || p.note, gate, source: p.arxiv, url: p.url, card: view.card(p), read: view.isRead(id), marked: view.marked(id), mark: (on) => view.session?.mark(id, on) };
    };
    const rows = (list: (Row | null)[]) => list.filter((r): r is Row => !!r);
    const first = rows(atlas.L1_PLAN.map((p) => row(p.id, `${p.role}. ${p.why}`, p.unlock)));
    parts.push({ name: "Start here", sub: `${first.length} papers: ceiling, agents, graders`, rows: first });
    const missed = rows(atlas.RANK.filter((id) => view.missed.has(id) && !view.isRead(id)).map((id) => row(id)));
    if (missed.length) parts.push({ name: "Moved up", sub: "You missed a point about these in Defend", rows: missed });
    parts.push({ name: "The core", sub: "The papers every field builds on", rows: rows(atlas.L2_CORE.map(([id, look]) => row(id, look))) });
    const lane = atlas.L2_VERTICALS[field];
    parts.push({ name: "Your field", sub: lane.note, rows: rows(lane.ids.map(([id, look]) => row(id, look))), fields: Object.keys(atlas.L2_VERTICALS) });
    for (const [from, to, name, sub] of atlas.L3_STOPS) parts.push({ name, sub, rows: rows(atlas.RANK.slice(from, to).map((id) => row(id))), folded: true });
  }
  const listed = new Set(atlas?.PAPERS.filter((p) => used.has(p.id)).map((p) => p.arxiv));
  const others = (cards || []).filter((c) => !listed.has(c.id));
  if (others.length) parts.push({ name: atlas ? "Your other papers" : "Your papers", sub: "", rows: others.map(cardRow) });
  return parts.filter((p) => p.rows.length);
}

function AddPaper({ add }: { add: (source: string) => Promise<boolean> }) {
  const [text, setText] = useState(""), [busy, setBusy] = useState(false);
  return (
    <form className="flex min-w-0 flex-[0_1_420px] gap-2" onSubmit={async (e) => {
      e.preventDefault();
      if (!text.trim() || busy) return;
      setBusy(true);
      if (await add(text)) setText("");
      setBusy(false);
    }}>
      <label htmlFor="add" className="sr-only">arXiv id or link</label>
      <input id="add" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a paper: arXiv id or link" autoComplete="off"
        className="h-11 min-w-0 flex-1 rounded-lg bg-white px-3.5 text-[#14161c] placeholder:text-[#565c69]" />
      <Button type="submit" className="border-0 bg-[#14161c]! text-white hover:opacity-85" disabled={busy}>{busy ? "Adding" : "Add"}</Button>
    </form>
  );
}

export default function Library() {
  const view = useAtlas();
  const { session, atlas, cards } = view;
  const [told, setTold] = useState("");
  const chosen = session?.answer(FIELD).field as string | undefined;
  const field = atlas && chosen && atlas.L2_VERTICALS[chosen] ? chosen : Object.keys(atlas?.L2_VERTICALS || {})[0];
  const parts = view.ready ? buildPath(view, field) : [];
  const rows = parts.flatMap((p) => p.rows);

  const add = async (source: string) => {
    try {
      await call("/api/papers", "POST", { source });
      setTold("");
      await view.reload();
      return true;
    } catch (e) {
      setTold(e instanceof Error ? e.message : String(e));
      return false;
    }
  };

  return (
    <>
      <SiteHeader at="Path" blue><AddPaper add={add} /></SiteHeader>
      {view.ready && <Hero rows={rows} add={add} />}
      <main id="lib" className="mx-auto max-w-[1240px] px-5 pt-10 pb-16 sm:px-10">
        <div role="status">{told && <Notice className="mb-6">{told}</Notice>}</div>
        {view.error && !cards && <Notice>The app cannot reach gym.py: {view.error}</Notice>}
        {session?.offline && <p className="mb-4"><Unsaved /></p>}
        {view.ready && !rows.length && <p className="text-lg text-soft">No papers yet. Paste an arXiv link above to add the first one.</p>}
        {atlas && (
          <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
            <h2 className="text-[28px] font-semibold tracking-tight">Your path</h2>
            <p className="text-soft">{view.read} of {atlas.PAPERS.length} papers read. You can stop at the end of any part.</p>
          </div>
        )}
        {parts.map((part, i) => {
          const start = parts.slice(0, i).reduce((n, p) => n + p.rows.length, 0) + 1;
          const list = <ol className="mt-2" start={start}>{part.rows.map((r, j) => <PaperRow key={r.key} n={start + j} row={r} add={add} />)}</ol>;
          if (part.folded) return (
            <details key={part.name} className="group mt-9 border-t border-line pt-5">
              <summary className="flex min-h-11 list-none flex-wrap items-center gap-x-6 gap-y-1 rounded-lg [&::-webkit-details-marker]:hidden">
                <h3 className="text-xl font-semibold">{part.name}</h3>
                <span className="flex-1 basis-64 text-soft">{part.sub}</span>
                <span className="font-medium text-link"><span className="group-open:hidden">Show {part.rows.length} papers</span><span className="hidden group-open:inline">Hide</span></span>
              </summary>
              {list}
            </details>
          );
          return (
            <section key={part.name} className="mt-9">
              <div className="flex min-h-11 flex-wrap items-center gap-x-6 gap-y-2">
                <h3 className="text-xl font-semibold">{part.name}</h3>
                <span className="flex-1 basis-52 text-soft">{part.sub}</span>
                {part.fields && (
                  <div role="group" aria-label="Choose a field" className="flex flex-wrap gap-1.5">
                    {part.fields.map((f) => <Chip key={f} on={f === field} onClick={() => session?.put(FIELD, { field: f })}>{f}</Chip>)}
                  </div>
                )}
              </div>
              {list}
            </section>
          );
        })}
      </main>
    </>
  );
}

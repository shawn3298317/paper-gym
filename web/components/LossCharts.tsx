"use client";
import { useState } from "react";
import type { Atlas } from "@/lib/atlas";
import { Chip } from "./ui";

type Gate = (r: number, good: boolean) => number;
/** The factor in front of A·∇log π for a token whose ratio is r. A good token has a positive advantage. */
const CURVES: { name: string; color: string; dash?: string; gate: Gate }[] = [
  { name: "GRPO", color: "var(--color-soft)", dash: "7 5", gate: (r, good) => (good ? r <= 1.2 : r >= 0.8) ? r : 0 },
  { name: "DAPO", color: "light-dark(#b0267a, #f08cc6)", gate: (r, good) => (good ? r <= 1.28 : r >= 0.8) ? r : 0 },
  { name: "CISPO", color: "var(--color-link)", gate: (r) => Math.min(r, 5) },
  { name: "SAPO", color: "light-dark(#8f6900, #f0c060)", gate: (r, good) => { const k = 1 / (1 + Math.exp(-(good ? 1 : 1.05) * (r - 1))); return 4 * k * (1 - k) * r; } },
  { name: "SAO", color: "var(--color-ink)", dash: "3 4", gate: (r) => (r > 0.2 && r < 4 ? r : 0) },
];
const X = (r: number) => 40 + (r / 6) * 508, Y = (v: number) => 280 - (v / 6) * 264;
const path = (f: (r: number) => number) => Array.from({ length: 481 }, (_, i) => `${i ? "L" : "M"}${X(i / 80).toFixed(1)} ${Y(f(i / 80)).toFixed(1)}`).join("");

export function GateCurves() {
  const [on, setOn] = useState<Record<string, boolean>>({ DAPO: true, CISPO: true, SAO: true });
  const [good, setGood] = useState(true);
  return (
    <div>
      <div role="group" aria-label="Losses on the chart" className="mb-3 flex flex-wrap gap-1.5">
        {CURVES.map((c) => (
          <button key={c.name} type="button" aria-pressed={!!on[c.name]} onClick={() => setOn({ ...on, [c.name]: !on[c.name] })}
            className={`inline-flex min-h-11 items-center gap-2 rounded-[9px] border-[1.5px] px-3.5 font-medium ${on[c.name] ? "border-ink bg-panel-deep" : "border-edge text-soft hover:border-ink"}`}>
            <svg aria-hidden="true" width="24" height="6"><line x1="0" y1="3" x2="24" y2="3" style={{ stroke: c.color }} strokeWidth="4" strokeDasharray={c.dash} /></svg>{c.name}
          </button>
        ))}
      </div>
      <svg viewBox="0 0 560 330" className="w-full" role="img" aria-label={`Gradient weight against the ratio r, for ${good ? "good" : "bad"} tokens: ${CURVES.filter((c) => on[c.name]).map((c) => c.name).join(", ") || "no loss chosen"}`}>
        {[0, 1, 2, 3, 4, 5, 6].map((n) => (
          <g key={n} className="fill-soft text-[14px]">
            <line x1="40" x2="548" y1={Y(n)} y2={Y(n)} className="stroke-line" />
            <text x="30" y={Y(n) + 5} textAnchor="end">{n}</text>
            <text x={X(n)} y="302" textAnchor="middle">{n}</text>
          </g>
        ))}
        {CURVES.filter((c) => on[c.name]).map((c) => <path key={c.name} d={path((r) => c.gate(r, good))} fill="none" style={{ stroke: c.color }} strokeWidth="3" strokeDasharray={c.dash} />)}
        <text x="294" y="324" textAnchor="middle" className="fill-soft text-[14px]">Ratio r, where 1 means the policy has not changed</text>
      </svg>
      <div role="group" aria-label="Which tokens" className="mt-3 flex flex-wrap gap-1.5">
        <Chip on={good} onClick={() => setGood(true)}>Good tokens</Chip>
        <Chip on={!good} onClick={() => setGood(false)}>Bad tokens</Chip>
      </div>
      <p className="mt-4 max-w-[66ch] text-soft">For good tokens a hard clip drops to zero just past 1+ε. CISPO holds at its cap (5 here, for illustration), SAPO fades, and SAO keeps full weight inside its band and masks outside it.</p>
    </div>
  );
}

/** Where each loss fits. The places are an editor's judgment, not measurements. */
export function FitMap({ nodes }: { nodes: Atlas["PARETO_NODES"] }) {
  const [at, setAt] = useState("CISPO");
  const chosen = nodes.find((n) => n.name === at) || nodes[0];
  return (
    <div>
      <div className="relative ml-7 aspect-[16/10] border-b-2 border-l-2 border-edge">
        <span className="absolute top-1/2 -left-7 -translate-y-1/2 rotate-180 text-[15px] text-soft [writing-mode:vertical-rl]">Higher reported ceiling</span>
        {nodes.map((n) => (
          <button key={n.name} type="button" aria-pressed={n === chosen} onClick={() => setAt(n.name)} style={{ left: `${n.x * 92}%`, bottom: `${n.y * 86}%` }}
            className={`absolute min-h-9 -translate-x-1/2 rounded-full border-[1.5px] px-3 text-[15px] font-semibold ${n === chosen ? "z-10 border-brand bg-brand text-white" : "border-edge bg-page hover:border-ink"}`}>{n.name}</button>
        ))}
      </div>
      <p className="mt-1.5 text-center text-[15px] text-soft">Tolerates more drift, staleness and uneven rollouts</p>
      <p className="mt-3" aria-live="polite"><strong className="font-semibold">{chosen.name}.</strong> {chosen.info}</p>
      <p className="mt-1.5 text-[15px] text-soft">Placed by judgment, not from data.</p>
    </div>
  );
}

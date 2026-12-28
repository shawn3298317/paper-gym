import { VERDICTS } from "@/lib/exercises";
import type { Judge as X } from "@/lib/paper";
import { inputClass, type Play } from "./kit";

export function Judge({ x, a, put }: Play<X>) {
  return (
    <ol className="flex flex-col">
      {x.claims.map((c, i) => {
        const reason = String(a[`r${i}`] ?? ""), chosen = a[`c${i}`] as number | undefined, judged = chosen != null, ready = !!reason.trim();
        return (
          <li key={i} className="flex flex-col gap-3 border-t border-line py-7">
            <h2 className="max-w-[60ch] text-xl leading-snug font-semibold">{c.text}</h2>
            <label htmlFor={`r${i}`} className="-mb-1.5 text-soft">Your reason, in a few words</label>
            <input id={`r${i}`} data-r={i} type="text" autoComplete="off" value={reason} disabled={judged} onChange={(e) => put({ [`r${i}`]: e.target.value })} className={`max-w-[640px] ${inputClass}`} />
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Your verdict">
              {VERDICTS.map((word, j) => {
                const tone = !judged ? "border-edge enabled:hover:border-link" : j === c.verdict ? "border-good bg-good-tint" : j === chosen ? "border-bad bg-bad-tint" : "border-edge opacity-50";
                return <button key={word} type="button" disabled={judged || !ready} aria-pressed={chosen === j} onClick={() => put({ [`c${i}`]: j })} {...{ [`data-c${i}`]: j }}
                  className={`min-h-11 rounded-[9px] border-[1.5px] px-4 font-medium transition-colors ${!judged && !ready ? "opacity-45" : ""} ${tone}`}>{word}</button>;
              })}
              {!judged && !ready && <span className="text-[15px] text-soft">Write a reason first</span>}
            </div>
            {judged && <p className="arrive max-w-[66ch]"><strong className={`font-semibold ${chosen === c.verdict ? "text-good" : "text-bad"}`}>{VERDICTS[c.verdict]}.</strong> {c.why}</p>}
          </li>
        );
      })}
    </ol>
  );
}

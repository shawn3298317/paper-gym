import type { Match as X } from "@/lib/paper";
import type { Play } from "./kit";
import { Tray, useParts } from "./parts";

export function Match({ x, a, put }: Play<X>) {
  const parts = useParts(x.items.map((i) => i.id), a, put);
  const gap = (id: string) => x.items.find((i) => i.id === id)?.gap || id;
  return (
    <div>
      <ol className="border-b border-line">
        {x.items.map((item) => {
          const id = parts.at[item.id], wrong = parts.wrong(item.id);
          return (
            <li key={item.id} className="flex flex-wrap items-stretch gap-x-9 gap-y-3 border-t border-line py-5">
              <div className="min-w-0 flex-[1_1_360px]">
                <h2 className="text-lg font-semibold">{item.title} <span className="font-normal text-soft">{item.sub}</span></h2>
                <p className="mt-1 max-w-[62ch]">{item.text}</p>
              </div>
              <button type="button" data-slot={item.id} disabled={parts.done} onClick={() => parts.tap(item.id)} aria-label={id ? undefined : `Empty place next to ${item.title}`}
                className={`min-h-16 flex-[1_1_300px] rounded-xl border-2 px-4 py-3 text-left transition-colors ${!id ? "border-dashed border-field text-soft enabled:hover:border-link" : wrong ? "border-bad bg-bad-tint" : "border-link bg-tint font-medium"}`}>
                {id ? gap(id) : "What goes here?"}
              </button>
            </li>
          );
        })}
      </ol>
      <Tray parts={parts} name={gap} finish="All in the right place." />
    </div>
  );
}

import { Button } from "@/components/ui";
import type { Write as X } from "@/lib/paper";
import { inputClass, Question, type Play } from "./kit";

export function Write({ x, a, put }: Play<X>) {
  const text = String(a.t ?? "");
  return (
    <div className="flex flex-col items-start gap-5">
      <Question>{x.prompt}</Question>
      <textarea id="wr" data-w rows={7} aria-label="Your answer" value={text} onChange={(e) => put({ t: e.target.value })} className={`max-w-[820px] ${inputClass}`} />
      {a.ok
        ? <div className="arrive max-w-[820px] rounded-[14px] bg-panel px-5 py-5 sm:px-7"><h2 className="text-xl font-semibold">Compare with this</h2><p className="mt-2 max-w-[66ch] whitespace-pre-wrap">{x.reference}</p></div>
        : <Button look="primary" size="lg" data-ok disabled={!text.trim()} onClick={() => put({ ok: 1 })}>Compare</Button>}
    </div>
  );
}

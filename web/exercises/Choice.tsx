import type { Choice as X } from "@/lib/paper";
import { Because, Options, Question, type Play } from "./kit";

export function Choice({ x, a, put }: Play<X>) {
  const chosen = a.i as number | undefined;
  return (
    <div className="flex flex-col gap-5">
      <Question>{x.q}</Question>
      <Options name="i" options={x.options} chosen={chosen} right={x.answer} pick={(i) => put({ i })} />
      {chosen != null && <Because>{x.why}</Because>}
    </div>
  );
}

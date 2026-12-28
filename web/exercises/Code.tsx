import { useState } from "react";
import { Button } from "@/components/ui";
import type { Code as X } from "@/lib/paper";
import type { Play } from "./kit";

const Block = ({ children }: { children: string }) => <pre className="overflow-x-auto rounded-[10px] bg-panel px-5 py-4 font-mono text-sm leading-relaxed whitespace-pre">{children}</pre>;

export function Code({ x, a, put }: Play<X>) {
  const [told, setTold] = useState("");
  const all = `${x.stub}\n${x.tests}`;
  const copy = () => navigator.clipboard.writeText(all).then(() => setTold("Copied. Paste it into a file and run it."), () => setTold("The browser did not allow copying. Select the text instead."));
  return (
    <div className="flex flex-col gap-4">
      <Block>{all}</Block>
      <div className="flex flex-wrap items-center gap-3">
        <Button look="primary" size="lg" data-copy onClick={copy}>Copy the stub and tests</Button>
        {!a.ok && <Button size="lg" data-ok onClick={() => put({ ok: 1 })}>My tests pass</Button>}
        {!a.ref && <Button size="lg" data-ref onClick={() => put({ ref: 1 })}>Show the reference</Button>}
        <span role="status" className="text-soft">{told}</span>
      </div>
      {!!a.ref && <><h2 className="mt-3 text-xl font-semibold">Reference</h2><Block>{x.reference}</Block></>}
    </div>
  );
}

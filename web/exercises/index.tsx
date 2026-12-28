"use client";
import type { Exercise } from "@/lib/paper";
import type { Play } from "./kit";
import { Choice } from "./Choice";
import { Code } from "./Code";
import { Compute } from "./Compute";
import { Derive } from "./Derive";
import { Judge } from "./Judge";
import { Machine } from "./Machine";
import { Match } from "./Match";
import { Predict } from "./Predict";
import { Write } from "./Write";

/** These need the full width, so the passage from the paper goes below them. */
export const isWide = (x: Exercise) => x.type === "map" || x.type === "match" || x.type === "predict";

export function Play({ x, ...rest }: Play<Exercise>) {
  switch (x.type) {
    case "choice": return <Choice x={x} {...rest} />;
    case "map": return <Machine x={x} {...rest} />;
    case "match": return <Match x={x} {...rest} />;
    case "predict": return <Predict x={x} {...rest} />;
    case "derive": return <Derive x={x} {...rest} />;
    case "judge": return <Judge x={x} {...rest} />;
    case "compute": return <Compute x={x} {...rest} />;
    case "code": return <Code x={x} {...rest} />;
    case "write": return <Write x={x} {...rest} />;
    case "visual": return null; // the visual itself is drawn by the paper page
    default: throw Error("unknown exercise type");
  }
}

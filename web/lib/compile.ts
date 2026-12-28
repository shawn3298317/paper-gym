// A compile runs in a process of its own. The server reports it as {stage, note, seconds}.
import type { Job, Stage } from "./paper";

const TEXT: Partial<Record<Stage, string>> = {
  queued: "Waiting to compile",
  compiling: "Claude is compiling this paper",
  reviewing: "Claude is reviewing its own draft",
  failed: "The last compile failed",
  stopped: "The last compile stopped before it finished",
};
const RUNNING: Stage[] = ["queued", "compiling", "reviewing"];

export const isRunning = (job?: Job | null) => !!job && RUNNING.includes(job.stage);
export const stepOf = (job: Job) => RUNNING.indexOf(job.stage);

export function describe(job?: Job | null): string {
  const text = job && TEXT[job.stage];
  if (!text) return "";
  if (isRunning(job)) return `${text}, ${job.seconds < 60 ? "under a minute" : `${Math.floor(job.seconds / 60)} min`} so far`;
  return job.note ? `${text}: ${job.note}` : text;
}

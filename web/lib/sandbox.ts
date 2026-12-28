// Each visual runs alone: opaque origin, no network, no access to this page. CONTRACT.md has the rules it can rely on.

const COLORS = { ink: "ink", dim: "soft", line: "line", bg: "page", panel: "panel", blue: "link", green: "good", amber: "bad", red: "bad" };

function colors(): Record<string, string> {
  const probe = document.createElement("i");
  document.body.append(probe);
  const out: Record<string, string> = {};
  for (const [name, role] of Object.entries(COLORS)) {
    probe.style.color = name === "amber" ? "light-dark(#8a5806,#f0c060)" : `var(--color-${role})`;
    out[name] = getComputedStyle(probe).color;
  }
  probe.remove();
  return out;
}

/** The page inside the frame. `code` defines mount(el, gym). */
function page(code: string, saved: unknown): string {
  const c = colors();
  const json = (v: unknown) => JSON.stringify(v ?? null).replace(/</g, "\\u003c");
  const src = code.replace(/<\/(script)/gi, "<\\/$1").replace(/<!(--)/g, "<\\!$1");
  return `<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';img-src data:"><meta name="viewport" content="width=device-width"><style>*{box-sizing:border-box}body{margin:0;padding:3px;font:16px/1.5 system-ui,sans-serif;color:${c.ink};background:${c.bg}}button,input{font:inherit}</style><div id="el"></div><script>const send=(k,v)=>parent.postMessage({gym:k,v},'*');addEventListener('message',()=>send('pong'));addEventListener('error',e=>send('error',e.message));addEventListener('unhandledrejection',e=>send('error',String(e.reason)));for(const k in{RTCPeerConnection:0,webkitRTCPeerConnection:0})delete window[k];</script><script>${src}\n</script><script>const el=document.getElementById('el');new ResizeObserver(()=>send('height',Math.ceil(el.getBoundingClientRect().height)+8)).observe(el);mount(el,{saved:${json(saved)},save:v=>send('save',v),answer:v=>send('answer',v??true),color:${json(c)}});</script>`;
}

// A visual that loops forever can take the page with it. The mark is refreshed while the page is alive, so an old one
// means that the page froze.
const mark = (key: string, at?: number) => {
  try {
    if (at === undefined) return Number(localStorage.getItem(key)) || 0;
    if (at) localStorage.setItem(key, String(at));
    else localStorage.removeItem(key);
  } catch {}
  return 0;
};
export const frozeLastTime = (key: string) => { const at = mark(key); return at > 0 && Date.now() - at > 3000; };

export interface Listener { save: (v: unknown) => void; answer: (v: unknown) => void; stopped: (detail: string) => void }

/** Puts a visual into `host` and watches it. Returns a function that takes it away. */
export function runVisual(host: HTMLElement, key: string, title: string, code: string, saved: unknown, on: Listener): () => void {
  const frame = document.createElement("iframe");
  frame.title = title;
  frame.setAttribute("sandbox", "allow-scripts");
  frame.className = "block min-h-20 w-full border-0";
  frame.srcdoc = page(code, saved);

  let heard = Date.now(), beat = heard, failed = false;
  const hear = (e: MessageEvent) => {
    if (e.source !== frame.contentWindow || !e.data || typeof e.data !== "object") return;
    const { gym: kind, v } = e.data as { gym?: string; v?: unknown };
    if (kind === "pong") heard = Date.now();
    if (kind === "height" && Number.isFinite(v)) frame.style.height = `${Math.min(1600, Math.max(80, v as number))}px`;
    if (kind === "error" && !failed) { failed = true; on.stopped(String(v).slice(0, 300)); }
    if ((kind === "save" || kind === "answer") && JSON.stringify(v ?? null).length <= 20000) on[kind](v);
  };
  const unmark = () => mark(key, 0);
  const stop = () => {
    clearInterval(timer);
    removeEventListener("message", hear);
    removeEventListener("pagehide", unmark);
    unmark();
    frame.remove();
  };
  const timer = setInterval(() => {
    const now = Date.now();
    if (document.hidden || now - beat > 3000) heard = now;
    beat = now;
    mark(key, document.hidden ? 0 : now);
    if (now - heard > 6000) { stop(); on.stopped("It stopped responding."); }
    else frame.contentWindow?.postMessage("ping", "*");
  }, 1000);
  mark(key, heard);
  addEventListener("message", hear);
  addEventListener("pagehide", unmark);
  host.append(frame);
  return stop;
}

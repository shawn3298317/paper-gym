// Runs the real player code from player/index.html in every order of events within a bound, and looks for a lost answer.
// Usage: node check.mjs [--deep | --wide | --bound JSON] [--minutes N] [--mutants | --mutant NAME] [--kind a|check] [--player FILE]
// Node 18 or later. No packages. See SKILL.md in this folder.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? undefined : process.argv[i + 1] ?? true; };
const FILE = arg('--player') || join(HERE, '../../../player/index.html');

// ---------------------------------------------------------------- the real code, with a stand-in for the page
// Each mutant breaks one guard in the player or the server. The check must find a lost answer in every one.
export const MUTANTS = {
  'clear-beats-unseen-answer': ['won=t===undefined||m!==undefined&&mt>tt', 'won=mt>tt'],
  'loser-is-dropped': ["if(l!==undefined&&k==='a')", "if(false)"],
  'no-browser-copy': ['if(dirty)localStorage.setItem(', 'if(false)localStorage.setItem('],
  'browser-copy-removed-unread': ['if(localStorage.getItem(o)===text)', 'if(true)'],
  'typing-during-a-save-forgotten': ['if(dirty===at)dirty=0', 'dirty=0'],
  'older-answer-wins': ['mt>tt,l=won', 'mt<tt,l=won'],
  'typing-during-a-conflict-forgotten': ['adopt(S,seen.at,theirs)', 'adopt(sent,seen.at,theirs)'],
  'conflict-takes-server-copy': ['adopt(S,seen.at,theirs)', 'S=theirs'],
  'server-accepts-stale-save': 'server',
  'merges-share-a-stamp': ['won?mt:tt)+Math.random()/2', 'won?mt:tt)+.001'],
};

function factory(mutant) {
  let src = readFileSync(FILE, 'utf8').split('<script>\n')[1].split('</script></body>')[0];
  const swap = (a, b) => { if (src.split(a).length !== 2) throw Error(`expected exactly one ${JSON.stringify(a)} in the player; update check.mjs`); src = src.replace(a, () => b); };
  if (Array.isArray(MUTANTS[mutant])) swap(...MUTANTS[mutant]);
  // Drawing does not write answers, so it is switched off. Everything else runs as shipped.
  swap('\nroute();\n}', '\ndraw=side=nav=bar=foot=toast=()=>{};hook(()=>({S,P,pid,seen,dirty,timer:!!timer,stashed}));route();\n}');
  return new Function('document', 'localStorage', 'fetch', 'setTimeout', 'clearTimeout', 'setInterval', 'addEventListener', 'location', 'matchMedia', 'scrollTo', 'Date', 'Math', 'hook', src);
}

const PAPER = { short: 's', exercises: [{ id: 'q', type: 'write', sig: '2-q', title: 'Q', minutes: 1, prompt: '' }] };
const REV = { studio: 's', events: 0, agent: {} };
const copy = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
const settled = () => new Promise(r => setImmediate(r));
const element = () => ({ innerHTML: '', className: '', textContent: '', hidden: false, style: {}, dataset: {}, isConnected: true, contains: () => false, focus() {}, insertAdjacentHTML() {} });

class World {
  constructor(run, kind, order, serverMutant) {
    Object.assign(this, { run, kind, order, serverMutant, now: 1.7e12, draws: 0, tabs: [], opened: 0, left: {}, writes: [], replaced: new Set() });
    this.server = { n: 1, cur: 'q' };
    this.store = Object.defineProperties({}, {
      getItem: { value: k => this.store[k] ?? null }, setItem: { value: (k, v) => { this.store[k] = String(v); } }, removeItem: { value: k => { delete this.store[k]; } },
    });
  }
  // The fraction a merge adds to a stamp. Always different, and tried in rising and in falling order.
  random() { const x = ++this.draws / 4096; return this.order === 'rising' ? x : 1 - x; }
  // Mirrors ("PUT", "state") in App.go, gym.py. One lock covers it, so it is one step here.
  save(body) {
    if (!this.serverMutant && (this.server.n || 0) !== (body.base || 0)) return { status: 409, j: copy(this.server) };
    const { base, ...state } = body;
    this.server = { ...state, n: (this.server.n || 0) + 1 };
    return { status: 200, j: { n: this.server.n } };
  }
  open() {
    let name;
    const w = this, tab = { id: ++this.opened, wire: [], on: {}, every: {}, timer: null, queued: false };
    class Clock extends Date { static now() { return w.now; } }
    const doc = { hidden: false, activeElement: null, body: element(), querySelector: element, querySelectorAll: () => [], getElementById: () => null, createElement: element, addEventListener: (e, f) => { tab.on[e] = f; } };
    const fetch = (url, o = {}) => {
      const path = url.replace('/api/papers', '');
      if (o.keepalive) { w.save(JSON.parse(o.body)); return new Promise(() => {}); }
      if (path === '') return reply(200, []);
      if (path.endsWith('/rev')) return reply(200, REV);
      if (path.endsWith('/state')) return new Promise((yes, no) => tab.wire.push({ what: 'save', body: JSON.parse(o.body), yes, no }));
      return new Promise((yes, no) => tab.wire.push({ what: 'load', answer: { status: 200, j: { studio: copy(PAPER), errors: [], warnings: [], threads: [], rev: REV, state: copy(w.server) } }, yes, no }));
    };
    const reply = (status, j) => Promise.resolve({ ok: status < 400, status, json: async () => copy(j) });
    tab.deliver = m => m.yes({ ok: m.answer.status < 400, status: m.answer.status, json: async () => copy(m.answer.j) });
    tab.location = { hash: '#p' };
    this.run(doc, this.store, fetch, (f, ms) => { if (ms !== 500) throw Error(`the player uses a new timer of ${ms} ms; add it to events in check.mjs`); tab.timer = f; return 1; }, id => { if (id === 1) tab.timer = null; }, (f, ms) => { tab.every[ms] = f; },
      (e, f) => { tab.on[e] = f; }, tab.location, () => ({ addEventListener() {} }), () => {}, Clock, Object.create(Math, { random: { value: () => { const x = w.random(); name ??= x; return x; } } }), get => { tab.get = get; });
    tab.copy = `gym:p:${name.toString(36).slice(2)}`; // the key this tab's browser copy has, see TAB in the player
    this.tabs.push(tab);
    return tab;
  }
  // What the student sees in a tab: the answer first, then the earlier answers behind the button.
  shown(S) {
    if (this.kind === 'check') return S.check?.t ? S.check.t.split('\n') : [];
    const e = S.a?.q; return e ? [e.v.t, ...(e.old || []).map(v => v.t)] : [];
  }
}

// ---------------------------------------------------------------- events
function events(w, bound) {
  const out = [], can = k => (w.left[k] || 0) < bound[k];
  if (w.opened < bound.tabs && w.tabs.length < bound.live) out.push(['open']);
  for (const { id, wire, timer, get, queued } of w.tabs) {
    const s = get(), ready = s.pid && s.P && s.S.a;
    if (ready && can('writes')) out.push(['write', id]);
    if (ready && w.kind === 'a' && can('clears') && s.S.a.q) out.push(['clear', id]);
    if (bound.whole) { if (ready && s.dirty) out.push(['sync', id]); } else if (timer && !(queued && wire.length)) out.push(['timer', id]);
    if (!bound.whole && ready && s.dirty && !timer && !wire.length) out.push(['poll', id]);
    if (!bound.whole) wire.forEach((m, i) => {
      if (m.what === 'save' && !m.answer) { out.push(['arrive', id, i]); if (can('faults')) out.push(['refused', id, i]); }
      if (m.answer) { out.push([m.what === 'load' ? 'loaded' : 'reply', id, i]); if (m.what === 'save' && can('faults')) out.push(['reply lost', id, i]); }
    });
    if (ready && can('leaves')) out.push(['leave', id]);
    if (!s.pid && !wire.length) out.push(['return', id]);
    out.push(['close', id], ['kill', id]);
  }
  return out;
}

async function finish(w, tab) {
  for (let i = 0; i < 60; i++) {
    const m = tab.wire[0], s = tab.get();
    if (m) await step(w, [m.answer ? 'reply' : 'arrive', tab.id, 0]);
    else if (tab.timer || (s.dirty && s.P)) await step(w, [tab.timer ? 'timer' : 'poll', tab.id]);
    else return true;
  }
  return false;
}

async function step(w, [what, id, i]) {
  const tab = w.tabs.find(t => t.id === id), m = tab?.wire[i], spend = k => { w.left[k] = (w.left[k] || 0) + 1; }, gone = () => { w.tabs = w.tabs.filter(t => t !== tab); };
  w.now += 10; // two events never share a millisecond, and the clock never runs backwards
  if (what === 'open') w.open();
  if (what === 'sync') await finish(w, tab);
  if (what === 'write') {
    spend('writes'); const v = `v${w.writes.length + 1}`, seen = w.shown(tab.get().S);
    (w.kind === 'check' ? seen : seen.slice(0, 1)).forEach(x => w.replaced.add(x)); w.writes.push(v);
    tab.on.input({ target: { value: v, dataset: w.kind === 'check' ? { k: 't' } : { w: '' } } });
  }
  if (what === 'clear') { spend('clears'); w.shown(tab.get().S).forEach(x => w.replaced.add(x)); const b = { dataset: { again: '' } }; tab.on.click({ target: { closest: () => b } }); }
  if (what === 'timer') { const f = tab.timer; tab.timer = null; tab.queued = tab.wire.length > 0; f(); }
  if (what === 'poll') tab.every[2000]();
  if (what === 'arrive') m.answer = w.save(m.body);
  if (what === 'reply' || what === 'loaded') { tab.wire.splice(i, 1); tab.deliver(m); }
  if (what === 'refused' || what === 'reply lost') { spend('faults'); tab.wire.splice(i, 1); m.no(Error('network')); }
  if (what === 'leave') { spend('leaves'); tab.location.hash = ''; tab.on.hashchange(); }
  if (what === 'return') { tab.location.hash = '#p'; tab.on.hashchange(); }
  if (what === 'close') { gone(); tab.on.pagehide(); }
  if (what === 'kill') gone();
  await settled();
  if (w.whole && (what === 'open' || what === 'return')) { const t = tab || w.tabs.at(-1); while (t.wire[0]) await step(w, ['reply', t.id, 0]); }
  if (tab && !tab.wire.length) tab.queued = false;
}

const SAY = {
  open: () => 'You open the paper in a new tab', write: (t, v) => `You type "${v}" in tab ${t}`, clear: t => `You press "Clear my answer" in tab ${t}`,
  timer: t => `Tab ${t} starts a save, half a second after the change`, sync: t => `Tab ${t} saves`, poll: t => `Tab ${t} tries the save again`, arrive: t => `The save from tab ${t} reaches gym.py`,
  loaded: t => `The paper appears in tab ${t}`, reply: t => `Tab ${t} gets the reply`, refused: t => `The save from tab ${t} never reaches gym.py`, 'reply lost': t => `gym.py saves for tab ${t}, but the reply is lost`,
  leave: t => `You go to "All papers" in tab ${t}`, return: t => `You open the paper again in tab ${t}`, close: t => `You close tab ${t}, and its last save gets through`, kill: t => `Tab ${t} dies without a last save`,
};
const tell = path => { let v = 0; return path.map((e, i) => `  ${i + 1}. ${SAY[e[0]](e[1], e[0] === 'write' ? `v${++v}` : '')}.`).join('\n'); };

// ---------------------------------------------------------------- the property
// Let every open tab finish saving, then open the paper once more. That is what the student would find.
async function verdict(w) {
  const calm = async () => { for (const t of [...w.tabs, ...w.tabs]) if (!await finish(w, t)) return false; return true; };
  if (!await calm()) return 'SavingEnds: a tab never finishes saving';
  await step(w, ['open']);
  if (!await calm()) return 'SavingEnds: the reopened tab never finishes saving';
  const found = w.shown(w.server), kept = w.writes.filter(v => !w.replaced.has(v)), last = w.writes.at(-1);
  const lost = kept.find(v => !found.includes(v));
  if (lost) return `NothingLost: "${lost}" is gone. You never replaced or cleared it. Found: ${JSON.stringify(found)}`;
  if (kept.includes(last) && (w.kind === 'check' ? !found.includes(last) : found[0] !== last)) return `NewestShown: "${last}" is your newest answer, but the paper shows "${found[0]}"`;
  return null;
}

// ---------------------------------------------------------------- the search
// Two situations count as the same when they differ only in ways the code cannot notice:
// - the size of the stamps, because the code only compares them (`touch` adds .5 where the clock here adds 10);
// - the save counter, because gym.py only asks whether it is current, and a stale one never becomes current again;
// - which number a tab has.
function fingerprint(w) {
  const now = w.server.n, fresh = n => (n || 0) === now, bare = ({ n, base, ...o }) => o;
  const keys = Object.keys(w.store), stash = keys.map(k => { const o = JSON.parse(w.store[k]); return { S: bare(o.S), at: o.at }; });
  const tabs = w.tabs.map(t => {
    const s = t.get();
    return {
      home: !s.pid, P: !!s.P, S: bare(s.S), at: s.seen.at, fresh: fresh(s.seen.n), dirty: !!s.dirty, timer: !!t.timer, queued: t.queued, own: keys.indexOf(t.copy),
      wire: t.wire.map(m => ({ what: m.what, body: m.body && [bare(m.body), fresh(m.body.base)], got: m.answer && [m.answer.status, fresh(m.answer.j.n ?? m.answer.j.state?.n), bare(m.answer.j.state || m.answer.j)] })),
      stashed: s.stashed.map(([k, text]) => w.store[k] === text ? keys.indexOf(k) : 'changed'),
    };
  });
  const all = copy({ server: bare(w.server), tabs, stash, left: w.left, opened: w.opened, replaced: [...w.replaced].sort() });
  const maps = [], walk = o => { if (o && typeof o === 'object') for (const k in o) k === 'at' && o[k] ? maps.push(o[k]) : walk(o[k]); };
  walk(all);
  const rank = new Map([...new Set(maps.flatMap(Object.values))].sort((a, b) => a - b).map((v, i) => [v, i]));
  for (const at of maps) for (const k in at) at[k] = rank.get(at[k]);
  all.tabs = all.tabs.map(t => JSON.stringify(t)).sort();
  return createHash('sha1').update(JSON.stringify(all)).digest('base64');
}

async function search(kind, order, bound, mutant, minutes) {
  const stop = Date.now() + minutes * 60000;
  const run = factory(mutant), seen = new Set(), queue = [];
  const visit = async path => {
    const w = new World(run, kind, order, MUTANTS[mutant] === 'server');
    w.whole = bound.whole;
    for (const e of path) await step(w, e);
    const key = fingerprint(w);
    if (seen.has(key)) return;
    seen.add(key);
    queue.push([path, events(w, bound)]);
    return verdict(w);
  };
  let bad = await visit([]);
  for (let head = 0; head < queue.length; head++) {
    const [path, next] = queue[head]; queue[head] = null;
    if (Date.now() > stop) return { states: seen.size, steps: path.length };
    for (const e of next) if (bad = await visit([...path, e])) return { bad, path: [...path, e], states: seen.size };
  }
  return { states: seen.size };
}

// `whole` treats a save as one step. That leaves room for more tabs and answers, and misses what happens during a save.
const base = { live: 2, tabs: 2, writes: 2, clears: 0, faults: 0, leaves: 0, whole: false };
const WIDE = { ...base, live: 3, tabs: 4, writes: 3, clears: 1, whole: true };
const SCOPES = {
  quick: [{ ...base, clears: 1 }, { ...base, tabs: 3, clears: 1, whole: true }],
  deep: [{ ...base, clears: 1 }, { ...base, faults: 1 }, { ...base, leaves: 1 }, { ...base, tabs: 3 }, { ...base, tabs: 1, writes: 3, clears: 1, faults: 2, leaves: 2 }, { ...base, tabs: 3, writes: 3, clears: 1, whole: true }],
  wide: [WIDE],
};
const bounds = arg('--bound') ? [{ ...base, ...JSON.parse(arg('--bound')) }] : SCOPES[['deep', 'wide'].find(n => arg(`--${n}`)) || 'quick'];
const JOBS = bounds.flatMap(bound => (arg('--kind') ? [arg('--kind')] : ['a', 'check']).flatMap(kind => ['rising', 'falling'].map(order => ({ bound, kind, order }))));
const scope = b => `${b.live} tabs open at once and ${b.tabs} in all, ${b.writes} answers, ${b.clears} clears, ${b.faults} lost connections, ${b.leaves} trips to "All papers", ${b.whole ? 'each save in one step' : 'each save in its real steps'}`;


// One process per job, two at a time.
async function all(mutant) {
  // Merges can only share a stamp when three tabs are open.
  const todo = mutant === 'merges-share-a-stamp' ? [{ bound: WIDE, kind: 'a', order: 'rising' }] : [...JOBS], out = [];
  const lane = async () => {
    for (let job; (job = todo.shift());) out.push({ ...job, ...await new Promise((yes, no) => execFile(process.execPath, [fileURLToPath(import.meta.url), '--job', JSON.stringify({ ...job, mutant, minutes: Number(arg('--minutes') || (arg('--wide') ? 5 : 60)) }), '--player', FILE], { maxBuffer: 1e8 }, (e, text) => e ? no(e) : yes(JSON.parse(text)))) });
  };
  await Promise.all([lane(), lane()]);
  return out;
}

if (arg('--server-trace')) {
  // Saves with current, stale and missing counters, and what the stand-in for gym.py answers. server.py compares them with the real one.
  const w = new World(() => {}, 'a', 'rising'); w.server = {};
  console.log(JSON.stringify(Array.from({ length: 200 }, (_, i) => {
    const b = { a: { q: { v: { t: `v${i}` } } }, n: 99 };
    if (i % 7) b.base = Math.max(0, (w.server.n || 0) - (i % 5 === 0) - (i % 11 === 0));
    const r = w.save(copy(b));
    return [b, r.status, r.j];
  })));
} else if (arg('--job')) {
  const j = JSON.parse(arg('--job')), t = Date.now();
  console.log(JSON.stringify({ ...await search(j.kind, j.order, j.bound, j.mutant, j.minutes), seconds: (Date.now() - t) / 1000 }));
} else if (arg('--mutants')) {
  let missed = 0;
  for (const name of Object.keys(MUTANTS)) {
    const bad = (await all(name)).filter(r => r.bad).sort((a, b) => a.path.length - b.path.length)[0];
    if (!bad) missed++;
    console.log(bad ? `caught ${name}: ${bad.bad.split(':')[0]}, ${bad.path.length} steps` : `MISSED ${name}`);
  }
  process.exitCode = missed ? 1 : 0;
} else {
  const res = await all(arg('--mutant')), bad = res.filter(r => r.bad).sort((a, b) => a.path.length - b.path.length)[0];
  for (const b of bounds) {
    console.log(scope(b));
    for (const r of res.filter(r => r.bound === b)) console.log(`  ${r.bad ? 'FAIL ' : 'ok   '} ${r.kind === 'a' ? 'answers to exercises' : '"Before you start" text'}, merge stamps ${r.order}: ${r.states} situations, ${r.seconds.toFixed(1)} s${r.steps ? `. Out of time: complete up to ${r.steps} steps` : ''}`);
  }
  if (bad) console.log(`\n${bad.bad}\n${tell(bad.path)}\n  Then every open tab finishes saving, and you open the paper again.\n`);
  process.exitCode = bad ? 1 : 0;
}

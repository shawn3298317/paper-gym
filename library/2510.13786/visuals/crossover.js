// Two fitted curves from Table 1. Move the budget and see which run is ahead.
function mount(el, gym) {
  const c = gym.color; let s = gym.saved || { x: 16, r0: 40, big: false };
  const BASE = { n: 'ScaleRL', A: .610, B: 1.92, M: 2542 };
  const LONG = { n: '32k tokens', A: .645, B: 1.89, M: 11272 }, BIG = { n: 'Batch 2048', A: .645, B: 1.70, M: 10909 };
  const part = (p, C) => 1 / (1 + Math.pow(p.M / C, p.B)), rate = (p, C) => s.r0 / 100 + (p.A - s.r0 / 100) * part(p, C);
  el.innerHTML = `<label for="x">Budget: <b id="n"></b> GPU-hours</label><input id="x" type="range" min="2" max="100" step="1" style="width:100%;height:34px">
<label for="r0">Pass rate at the start: <b id="m"></b> in 100</label><input id="r0" type="range" min="20" max="45" step="1" style="width:100%;height:34px">
<svg id="g" viewBox="0 0 320 190" width="100%" role="img" aria-label="Pass rate against compute for the two runs"></svg><div id="v" aria-live="polite"></div>
<p><button id="k"></button></p><p style="margin:6px 0"><small>Ceilings, slopes and midpoints are from Table 1. The paper does not report the starting rate, so that slider is an illustration, and it assumes both runs start level.</small></p>`;
  const q = id => document.getElementById(id);
  q('k').style.cssText = `min-height:42px;padding:6px 14px;border-radius:9px;border:1.5px solid ${c.line};background:${c.bg};color:${c.ink}`;
  const px = C => 30 + Math.log(C / 1500) / Math.log(100000 / 1500) * 280, py = r => 165 - (r - .2) / .5 * 155;
  const draw = () => {
    const alt = s.big ? BIG : LONG, C = s.x * 1000, a = rate(BASE, C), b = rate(alt, C);
    const line = (p, col, dash) => {
      let d = ''; for (let i = 0; i <= 60; i++) { const X = 1500 * Math.pow(100000 / 1500, i / 60); d += (i ? 'L' : 'M') + px(X).toFixed(1) + ' ' + py(rate(p, X)).toFixed(1); }
      return `<path d="${d}" fill="none" stroke="${col}" stroke-width="2.5" ${dash ? 'stroke-dasharray="6 4"' : ''}/>`;
    };
    let cross = 0; for (let X = 1500; X <= 200000 && !cross; X += 250) if (rate(alt, X) > rate(BASE, X)) cross = X;
    const ticks = [2, 8, 32, 100].map(t => `<text x="${px(t * 1000)}" y="183" text-anchor="middle" font-size="11" fill="${c.dim}">${t}k</text>`).join('');
    const rows = [.2, .4, .6].map(r => `<line x1="30" x2="310" y1="${py(r)}" y2="${py(r)}" stroke="${c.line}"/><text x="25" y="${py(r) + 4}" text-anchor="end" font-size="11" fill="${c.dim}">${r * 100}</text>`).join('');
    q('g').innerHTML = rows + ticks + line(BASE, c.blue) + line(alt, c.amber, true)
      + `<line x1="${px(C)}" x2="${px(C)}" y1="10" y2="165" stroke="${c.dim}"/><circle cx="${px(C)}" cy="${py(a)}" r="4.5" fill="${c.blue}"/><circle cx="${px(C)}" cy="${py(b)}" r="4.5" fill="${c.amber}"/>`;
    q('n').textContent = C.toLocaleString('en-US'); q('m').textContent = s.r0; q('x').value = s.x; q('r0').value = s.r0;
    const row = (p, r, col, mark) => `<div style="margin:4px 0"><b style="color:${col}">${mark}</b> ${p.n}: <b>${(r * 100).toFixed(1)}</b> in 100, with ${Math.round(part(p, C) * 100)} of every 100 points of its gain made</div>`;
    q('v').innerHTML = row(BASE, a, c.blue, '──') + row(alt, b, c.amber, '╌╌') + `<div style="margin:8px 0">${a >= b ? BASE.n : alt.n} is ahead here. ${cross ? `The curves cross near <b>${(Math.round(cross / 1000) * 1000).toLocaleString('en-US')}</b> GPU-hours.` : ''}</div>`;
    q('k').textContent = s.big ? 'Compare with 32k tokens' : 'Compare with batch 2048';
  };
  const set = v => { s = { ...s, ...v }; draw(); gym.save(s); };
  q('x').oninput = e => set({ x: +e.target.value }); q('r0').oninput = e => set({ r0: +e.target.value }); q('k').onclick = () => set({ big: !s.big });
  draw();
}

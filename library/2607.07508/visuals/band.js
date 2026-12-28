// Weight on A * grad log pi, for a PPO clip and for SAO's band.
function mount(el, gym) {
  const c = gym.color; let s = gym.saved || { r: 5, bad: true, code: true };
  el.innerHTML = '<label for="r">Ratio r, now against rollout: <b id="n"></b></label><input id="r" type="range" min="0.1" max="8" step="0.1" style="width:100%;height:34px"><div id="v"></div><p><button id="t"></button> <button id="k"></button></p><p style="margin:6px 0"><small>SAO bands are the paper\'s settings. The PPO clip of 0.2 is a common default, used here as an illustration.</small></p>';
  const q = id => document.getElementById(id);
  q('t').style.cssText = q('k').style.cssText = `min-height:42px;padding:6px 14px;border-radius:9px;border:1.5px solid ${c.line};background:${c.bg};color:${c.ink}`;
  const draw = () => {
    const [lo, hi] = s.code ? [.2, 4] : [.7, 6], sao = s.r > lo && s.r < hi ? s.r : 0;
    const clipped = s.bad ? s.r < .8 : s.r > 1.2, ppo = clipped ? 0 : s.r;
    const whyPpo = clipped ? `Clipped: a ${s.bad ? 'bad token is already much less' : 'good token is already much more'} likely.`
      : s.bad && s.r > 1.2 ? 'Not clipped: PPO only stops pushing a bad token once it is less likely.'
      : !s.bad && s.r < .8 ? 'Not clipped: PPO only stops pushing a good token once it is more likely.' : 'Not clipped: close to the rollout policy.';
    const whySao = sao ? 'Inside the band: keeps weight r.' : 'Outside the band: dropped, whether good or bad.';
    q('n').textContent = s.r.toFixed(1); q('r').value = s.r;
    q('v').innerHTML = [['PPO clip, 0.2', ppo, whyPpo], [`SAO band, ${lo} to ${hi}`, sao, whySao]].map(([l, v, w]) => `<div style="margin:8px 0">${l}: <b>${v.toFixed(1)}</b><div style="background:${c.panel};border-radius:5px;height:22px"><div style="width:${v / 8 * 100}%;height:22px;border-radius:5px;background:${c.blue}"></div></div><small>${w}</small></div>`).join('');
    q('t').textContent = s.bad ? 'Bad token' : 'Good token'; q('k').textContent = s.code ? 'Coding band' : 'Math band';
  };
  const set = x => { s = { ...s, ...x }; draw(); gym.save(s); };
  q('r').oninput = e => set({ r: +e.target.value }); q('t').onclick = () => set({ bad: !s.bad }); q('k').onclick = () => set({ code: !s.code });
  draw();
}

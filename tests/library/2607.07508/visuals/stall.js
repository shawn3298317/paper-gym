// Eight attempts at one prompt. The slider changes how uneven their lengths are.
function mount(el, gym) {
  const c = gym.color, D = [.12, .2, .28, .36, .47, .58, .74, 1];
  let s = gym.saved || { sp: 100 };
  el.innerHTML = '<div id="v"></div><label for="sp">How uneven are the attempts? <b id="n"></b></label><input id="sp" type="range" min="0" max="100" style="width:100%;height:34px"><p style="margin:6px 0">At zero, the group costs nothing. Bars are an illustration, not data from the paper.</p>';
  const draw = () => {
    const d = D.map(x => 1 - (1 - x) * s.sp / 100), idle = Math.round((1 - d.reduce((a, b) => a + b) / 8) * 100);
    const bars = wait => d.map(x => `<div style="height:14px;margin:3px 0;border-radius:3px;background:linear-gradient(90deg,${c.blue} ${x * 100}%,${wait ? c.red + ' ' + x * 100 + '%' : 'transparent ' + x * 100 + '%'});opacity:.85"></div>`).join('');
    document.getElementById('v').innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px"><div><b>GRPO waits for the slowest</b>${bars(true)}<small>Red: finished, but not trainable yet</small></div><div><b>SAO trains on arrival</b>${bars(false)}</div></div>`;
    document.getElementById('n').textContent = idle + '% waiting';
  };
  const i = document.getElementById('sp'); i.value = s.sp;
  i.oninput = () => { s = { sp: +i.value }; draw(); gym.save(s); };
  draw();
}

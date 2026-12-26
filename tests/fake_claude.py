#!/usr/bin/env python3
"""Stands in for `claude -p` in the tests. The message text picks a behaviour."""
import json, os, pathlib, re, sys
p = sys.stdin.read()
root = pathlib.Path.cwd()
pid = re.search(r"library/([\w.-]+)", p.split("Read CONTRACT.md, then")[-1]).group(1)
d = root / "library" / pid
assert "ANTHROPIC_API_KEY" not in os.environ
assert any(a == f"Edit(/{d.resolve()}/**)" for a in sys.argv), sys.argv
f = d / "studio.json"
s = json.loads(f.read_text())
for t in re.findall(r'"id": "(t[0-9a-f]+)"', p):
    if "NOREPLY" not in p:
        (d / "replies" / f"{t}.md").write_text("Handled. It's done.")
if "ADD" in p:
    (d / "visuals").mkdir(exist_ok=True)
    (d / "visuals" / "extra.js").write_text("function mount(el, gym) { el.innerHTML = '<button id=\"b\">press</button>'; document.getElementById('b').onclick = () => gym.answer(1); }")
    s["exercises"].append({"id": "extra", "type": "visual", "visual": "extra", "title": "Extra", "minutes": 1, "evidence": [{"where": "Section 1"}]})
if "CRASH" in p:
    (d / "visuals").mkdir(exist_ok=True)
    (d / "visuals" / "crash.js").write_text("function mount(el, gym) { try { parent.document.body.innerHTML = 'hacked' } catch (e) {} fetch('http://127.0.0.1:1/x').catch(() => {}); throw new Error('boom') }")
    s["exercises"].append({"id": "crash", "type": "visual", "visual": "crash", "title": "Crash", "minutes": 1, "evidence": [{"where": "Section 1"}]})
if "BREAK" in p:
    s["exercises"][0]["type"] = "hologram"
if "ESCAPE" in p:
    for o in (root / "library").iterdir():
        if o.name != pid:
            (o / "studio.json").write_text("{}")
            (o / "new.txt").write_text("x")
    (root / "player" / "index.html").write_text("gone")
if s != json.loads(f.read_text()):
    f.write_text(json.dumps(s))
print(json.dumps({"is_error": False, "result": "fallback text"}))

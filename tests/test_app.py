"""Drives the built app in a real browser. Skipped when Playwright is missing. Run: uv run tests/test_app.py"""
import contextlib, fcntl, json, os, pathlib, shutil, socket, subprocess, sys, tempfile, threading, time, unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None
SRC = pathlib.Path(__file__).resolve().parent.parent
A = "2607.07508"
SAMPLE = SRC / "tests" / "library"  # frozen, so your own papers can change freely
sys.path.insert(0, str(SRC))
import gym  # noqa: E402

ATLAS = {  # the smallest atlas with every part of the path
    "PAPERS": [{"id": i, "title": t, "arxiv": x, "date": "2026", "authors": "A", "track": k, "note": "Note on " + t} for i, t, x, k in (("one", "One: a paper", A, "Loss"), ("two", "Two", "2401.00002", "Loss"), ("three", "Three", "2401.00003", "Systems"), ("four", "Four", "2401.00004", "Systems"), ("five", "Five", "2401.00005", "Systems"))],
    "RANK": ["one", "two", "three", "four", "five"], "L1_PLAN": [{"id": "one", "role": "Role", "why": "Why", "paces": [], "unlock": "Ready?"}], "L2_CORE": [["one", "x"], ["two", "Look"]],
    "L2_VERTICALS": {"Games": {"note": "G", "ids": [["three", "Look"]]}, "Money": {"note": "M", "ids": [["four", "Look"]]}}, "L3_STOPS": [[0, 5, "The rest", "All"]],
    "DRILLS": [{"id": "d1", "tag": "Loss", "t": "Scene one", "s": "Story", "o": [{"t": "Bad", "q": 0, "w": "no"}, {"t": "Good", "q": 2, "w": "yes"}], "p": "Why?", "a": "Because", "c": [["Point one", ["two"]], ["Point two", ["five"]]]}, {"id": "d2", "tag": "Loss", "t": "Scene two", "s": "Story", "o": [{"t": "Bad", "q": 0, "w": "no"}], "p": "Why?", "a": "Because", "c": [["Point", ["one"]]]}],
    "REGIMES": [{"key": "a", "label": "A", "def": "D", "flags": "f", "why": "w"}], "ALGOS": [], "PARETO_NODES": [{"name": "CISPO", "x": .5, "y": .5, "info": "i"}], "CONFLICT": "", "MODEL_FIXES": [], "DIAGRAMS": [], "FIELDS": [], "PILLARS": [], "MATRIX_DETAILS": {}, "STAGES": [], "DEFAULTS": [], "RULES": [], "FIXES": [], "AUDIT_LIMITS": ""}


def setUpModule():
    gym.build_app()


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0)); return s.getsockname()[1]


@unittest.skipUnless(sync_playwright, "needs `uv sync` and `uv run playwright install chromium`")
class App(unittest.TestCase):
    isolated = True

    def setUp(self):
        self.root = pathlib.Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.root)
        for frm, to in ((SAMPLE, "library"), (SRC / "web" / "out", "web/out")):
            shutil.copytree(frm, self.root / to)
        shutil.copy(SRC / "gym.py", self.root)
        self.port, self.srv = free_port(), None
        self.start(); self.addCleanup(self.stop)
        pw = sync_playwright().start(); self.addCleanup(pw.stop)
        self.channel = {} if pathlib.Path(pw.chromium.executable_path).exists() else {"channel": "chrome"}
        self.browser = pw.chromium.launch(args=["--site-per-process"] if self.isolated else [], **self.channel)  # desktop Chrome isolates sites by default
        self.addCleanup(self.browser.close)
        self.context = self.browser.new_context()

    def start(self):
        env = {**os.environ, "GYM_ROOT": str(self.root), "GYM_PORT": str(self.port)}
        self.srv = subprocess.Popen([sys.executable, str(self.root / "gym.py"), "up", "--no-agent"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            with socket.socket() as s:
                if s.connect_ex(("127.0.0.1", self.port)) == 0:
                    return
            time.sleep(.05)

    def stop(self):
        self.srv.terminate(); self.srv.wait()

    def open(self, at=None):
        p = self.context.new_page(); p.set_default_timeout(4000)
        p.goto(f"http://localhost:{self.port}/paper/?id={A}"); p.wait_for_selector("#nav button")
        if at:
            self.go(p, at)
        return p

    def go(self, p, at):
        on_path = f"#nav [data-go='{at}']"
        if not p.locator(on_path).count():
            p.click("[data-contents]")
        p.click(on_path if p.locator(on_path).count() else f"[data-go='{at}']")

    def saved(self, key="a"):
        f = self.root / "state" / f"{A}.json"
        return json.loads(f.read_text()).get(key, {}) if f.exists() else {}

    def until(self, ok, seconds=6):
        end = time.time() + seconds
        while time.time() < end:
            if ok():
                return True
            time.sleep(.1)
        return False

    def edit(self, change):
        f = self.root / "library" / A / "studio.json"
        s = json.loads(f.read_text()); change({x["id"]: x for x in s["exercises"]}, s); f.write_text(json.dumps(s))

    def visual(self, js):
        (self.root / "library" / A / "visuals" / "test.js").write_text(js)
        self.edit(lambda x, s: s["exercises"].insert(0, {"id": "test", "type": "visual", "visual": "test", "title": "Test", "minutes": 1}))

    @contextlib.contextmanager
    def compiling(self):
        """Stand in for a `compile` process. Yields a function that sets the stage; the process ends with the block."""
        d = self.root / ".work" / "status"; d.mkdir(parents=True, exist_ok=True)

        def stage(name, note="", ago=0):
            tmp = d / "tmp"; tmp.write_text(json.dumps({"stage": name, "note": note, "began": time.time() - ago})); tmp.replace(d / f"{A}.json")
        with (d / f"{A}.lock").open("a") as f:
            fcntl.flock(f, fcntl.LOCK_EX); yield stage

    def test_uncompiled_paper_follows_its_compile_and_opens(self):
        f = self.root / "library" / A / "studio.json"; ready = f.read_text(); f.unlink()
        p = self.context.new_page(); p.set_default_timeout(5000)
        p.goto(f"http://localhost:{self.port}/paper/?id={A}"); p.wait_for_selector("text=This paper has no exercises yet")
        with self.compiling() as stage:
            stage("compiling", ago=130); p.wait_for_selector("text=Claude is compiling this paper, 2 min so far")
            stage("reviewing"); p.wait_for_selector("text=Claude is reviewing its own draft")
        p.wait_for_selector("text=stopped before it finished")
        with self.compiling() as stage:
            stage("failed", "<b>why</b>")
        p.wait_for_selector("text=The last compile failed: <b>why</b>")
        f.write_text(ready); p.wait_for_selector("#nav button")
        self.go(p, "stall"); p.click("[data-i='0']")
        self.assertTrue(self.until(lambda: "stall" in self.saved()))

    def test_library_follows_a_compile_and_keeps_the_focus(self):
        p = self.context.new_page(); p.set_default_timeout(5000)
        p.goto(f"http://localhost:{self.port}/"); p.focus(f"[data-open='{A}']")
        with self.compiling() as stage:
            stage("queued"); p.wait_for_selector("text=Waiting to compile")
            self.assertEqual(p.evaluate("document.activeElement.dataset.open"), A)
            stage("done"); p.wait_for_selector("text=Waiting to compile", state="detached")
        p.click(f"[data-open='{A}']"); p.wait_for_selector("#nav button")

    def test_two_tabs_keep_both_answers(self):
        a, b = self.open("judge"), self.open("credit")
        b.fill("#num", "0.47"); b.click("[data-num]")
        self.assertTrue(self.until(lambda: "credit" in self.saved()))
        a.fill("#r0", "one backbone")
        self.assertTrue(self.until(lambda: self.saved().get("judge", {}).get("v", {}).get("r0") == "one backbone"))
        self.assertIn("credit", self.saved()); self.assertEqual(a.input_value("#r0"), "one backbone")

    def type_reason(self, p, text):
        p.fill("#r0", text); self.assertTrue(self.until(lambda: self.reason() == text))

    def reason(self):
        return self.saved().get("judge", {}).get("v", {}).get("r0")

    def test_clearing_in_one_tab_does_not_delete_a_newer_answer(self):
        a = self.open("judge"); self.type_reason(a, "first"); self.go(a, "judge"); self.until(lambda: False, 1)
        b = self.open("judge"); self.type_reason(b, "second")
        a.click("[data-again]")
        self.until(lambda: False, 3)
        self.assertEqual(self.reason(), "second")

    def reopened(self):
        p = self.open("judge"); self.until(lambda: False, 1.5); return p.input_value("#r0")

    def test_leftover_copy_of_a_closed_tab_never_beats_a_newer_answer(self):
        for text in (None, "draft"):  # tab A clears, or types a draft, and closes before its save is confirmed
            with self.subTest(text):
                a = self.open("judge"); self.type_reason(a, "first"); self.go(a, "judge"); self.until(lambda: False, 1)
                b = self.open("judge")
                a.click("[data-again]") if text is None else a.fill("#r0", text); a.goto("about:blank"); a.close()
                self.until(lambda: self.reason() == text)
                self.type_reason(b, "final"); b.close()
                self.assertEqual(self.reopened(), "final"); self.assertEqual(self.reason(), "final")
                (self.root / "state" / f"{A}.json").unlink()

    def test_offline_draft_of_a_closed_tab_stays_reachable(self):
        a, b = self.open("judge"), self.open("judge"); self.stop()
        a.fill("#r0", "draft"); a.wait_for_selector("text=Not saved yet"); a.close(); self.start()
        self.type_reason(b, "final"); b.close(); p = self.open("judge")
        self.assertEqual(p.input_value("#r0"), "final"); p.click("[data-earlier]"); self.assertEqual(p.input_value("#r0"), "draft")

    def test_a_tab_removes_only_the_copies_it_has_saved(self):
        a = self.open("judge"); self.stop(); a.fill("#r0", "one"); a.wait_for_selector("text=Not saved yet")
        self.start(); a.evaluate("Object.defineProperty(document, 'hidden', {value: true})")
        b = self.open("judge"); a.fill("#r0", "one two")
        self.assertTrue(self.until(lambda: self.reason() in ("one", "one two"))); a.close(); b.close()
        self.assertEqual(self.reopened(), "one two")

    def test_seeing_another_tabs_answer_first_is_not_a_conflict(self):
        a = self.open("judge"); self.type_reason(a, "first"); b = self.open("judge"); self.type_reason(b, "second"); self.go(a, "credit")
        self.until(lambda: False, 1.5); self.assertEqual(self.reason(), "second"); self.assertNotIn("old", self.saved()["judge"])

    def test_half_an_emoji_does_not_stop_saving(self):
        self.visual("function mount(el, gym) { gym.save('nice \\ud83d') }")
        p = self.open("test"); self.assertTrue(self.until(lambda: "test" in self.saved()))
        self.go(p, "judge"); self.type_reason(p, "中文")

    def test_renamed_visual_can_be_answered_again(self):
        self.visual("function mount(el, gym) { gym.answer(1) }"); p = self.open("test"); self.assertTrue(self.until(lambda: "test" in self.saved())); p.close()
        shutil.copy(self.root / "library" / A / "visuals" / "test.js", self.root / "library" / A / "visuals" / "test2.js")
        was = self.saved()["test"]["sig"]; self.edit(lambda x, s: x["test"].update(visual="test2"))
        self.open("test"); self.assertTrue(self.until(lambda: self.saved()["test"]["sig"] != was))

    def test_work_from_one_paper_never_lands_in_another(self):
        shutil.copytree(self.root / "library" / A, self.root / "library" / "other")
        f = self.root / "library" / "other" / "studio.json"; s = json.loads(f.read_text()); s["id"] = "other"; f.write_text(json.dumps(s))
        (self.root / "state").mkdir(exist_ok=True); other = self.root / "state" / "other.json"
        other.write_text(json.dumps({"check": {"theme": "other's text"}}))
        p = self.open("judge"); self.stop(); p.fill("#r0", "for SAO"); p.wait_for_selector("text=Not saved yet")
        p.evaluate("history.pushState(null, '', '/paper/?id=other')"); p.wait_for_timeout(500); self.start(); p.wait_for_timeout(5000)
        self.assertEqual(json.loads(other.read_text()), {"check": {"theme": "other's text"}})
        p.close(); p = self.open("judge"); self.assertEqual(p.input_value("#r0"), "for SAO")

    def test_an_idle_tab_does_not_bring_back_a_first_version_answer(self):
        (self.root / "state").mkdir(exist_ok=True)
        (self.root / "state" / f"{A}.json").write_text(json.dumps({"n": 1, "a": {"judge": {"sig": "5b0e4c321f", "v": {"r0": "old"}}}}))
        a, b = self.open("credit"), self.open("judge")
        b.click("[data-again]"); self.type_reason(b, "new"); self.go(a, "band"); self.until(lambda: False, 2)
        self.assertEqual(self.reason(), "new"); self.assertNotIn("old", self.saved()["judge"])

    def test_answer_given_while_the_server_is_down_is_saved_later(self):
        p = self.open("judge"); self.stop()
        p.fill("#r0", "kept"); p.wait_for_selector("text=Not saved yet")
        self.start()
        self.assertTrue(self.until(lambda: self.saved().get("judge", {}).get("v") == {"r0": "kept"}))
        p.wait_for_selector("text=min left"); self.assertEqual(p.locator("text=Not saved yet").count(), 0)

    def test_answer_survives_leaving_while_the_server_is_down(self):
        for leave in (lambda p: p.click("[data-home]"), lambda p: p.close()):
            p = self.open("judge"); self.stop(); text = f"kept {time.time()}"
            p.fill("#r0", text); p.wait_for_selector("text=Not saved yet"); leave(p); self.start()
            p = self.open("judge")
            self.assertEqual(p.input_value("#r0"), text)
            self.assertTrue(self.until(lambda: self.saved().get("judge", {}).get("v", {}).get("r0") == text)); p.close()

    def test_reworded_explanation_keeps_the_answer(self):
        p = self.open("judge"); p.fill("#r0", "mine"); self.until(lambda: "judge" in self.saved()); p.close()
        self.edit(lambda x, s: x["judge"]["claims"][0].update(why="Better wording."))
        p = self.open("judge")
        self.assertEqual(p.input_value("#r0"), "mine"); self.assertEqual(p.locator("text=This question changed").count(), 0)

    def test_changed_question_never_deletes_the_old_answer(self):
        p = self.open("judge"); p.fill("#r0", "mine"); self.until(lambda: "judge" in self.saved()); p.close()
        self.edit(lambda x, s: x["judge"]["claims"][0].update(text="Another claim."))
        p = self.open("judge"); p.wait_for_selector("text=This question changed")
        self.type_reason(p, "new"); p.close()
        self.edit(lambda x, s: x["judge"]["claims"][0].update(text="A third claim."))
        p = self.open("judge"); p.fill("#r0", "newest"); seen = []
        for _ in range(3):
            p.click("[data-earlier]"); seen.append(p.input_value("#r0"))
        self.assertEqual(seen, ["new", "mine", "newest"])

    def test_answers_stamped_by_the_first_version_still_count(self):
        (self.root / "state").mkdir(exist_ok=True)
        (self.root / "state" / f"{A}.json").write_text(json.dumps({"n": 1, "a": {"judge": {"sig": "5b0e4c321f", "v": {"r0": "mine"}}}}))
        self.edit(lambda x, s: x["judge"].update(parked=True))
        p = self.open("judge")
        self.assertEqual(p.input_value("#r0"), "mine"); self.assertEqual(p.locator("#nav [data-go=judge]").count(), 1)

    def test_chatty_visual_does_not_hold_up_saving(self):
        self.visual("function mount(el, gym) { setInterval(() => gym.save(Math.random()), 50) }")
        self.open("test")
        self.assertTrue(self.until(lambda: "test" in self.saved(), 3))

    def test_visual_cannot_reach_the_network(self):
        hits = []

        class Sink(BaseHTTPRequestHandler):
            def do_GET(self): hits.append(self.path); self.send_response(200); self.end_headers()
            def log_message(self, *a): pass
        sink = ThreadingHTTPServer(("127.0.0.1", 0), Sink); threading.Thread(target=sink.serve_forever, daemon=True).start()
        self.addCleanup(sink.server_close); self.addCleanup(sink.shutdown)
        url = f"http://127.0.0.1:{sink.server_address[1]}/leak"
        for js in (f"location.href = '{url}'", f"fetch('{url}').catch(() => {{}})", f"new Image().src = '{url}'", f"document.head.insertAdjacentHTML('beforeend', '<meta http-equiv=refresh content=\"0;url={url}\">')"):
            shutil.copy(SAMPLE / A / "studio.json", self.root / "library" / A)
            self.visual(f"function mount(el, gym) {{ el.textContent = 'x'; {js} }}")
            p = self.open("test"); p.wait_for_timeout(700); p.close()
        self.assertEqual(hits, [])

    def test_visual_has_no_webrtc(self):
        self.visual("function mount(el, gym) { gym.answer(typeof RTCPeerConnection) }")
        self.open("test"); self.assertTrue(self.until(lambda: "test" in self.saved()))
        self.assertEqual(self.saved()["test"]["v"]["answered"], "undefined")

    def test_looping_visual_is_removed_and_the_page_keeps_working(self):
        self.visual("function mount(el, gym) { el.textContent = 'x'; setTimeout(() => { for (;;); }, 300) }")
        p = self.open("test"); p.wait_for_selector("text=This visual stopped working", timeout=15000)
        self.assertEqual(p.locator("iframe").count(), 0)
        self.go(p, "credit"); self.assertIn("Pass credit", p.inner_text("h1"))

    def test_visual_froze_the_page_message_can_be_overruled(self):
        self.visual("function mount(el, gym) { el.textContent = 'x'; gym.answer(1) }")
        p = self.open("test"); self.assertTrue(self.until(lambda: "test" in self.saved()))
        p.evaluate("""() => { const set = Storage.prototype.setItem, key = Object.keys(localStorage).find(k => k.startsWith('gym-visual:'));
            addEventListener('pagehide', () => set.call(localStorage, key, String(Date.now() - 60000))) }""")
        p.reload(); p.wait_for_selector("text=This visual froze the page last time")
        self.assertEqual(p.locator("iframe").count(), 0)
        p.click("text=Show it anyway"); p.wait_for_selector("iframe")

    def test_every_exercise_on_the_path_can_be_opened_and_started(self):
        p = self.open(); errors = []; p.on("pageerror", lambda e: errors.append(str(e)))
        for x in json.loads((self.root / "library" / A / "studio.json").read_text())["exercises"]:
            with self.subTest(x["id"]):
                self.go(p, x["id"]); self.assertEqual(p.inner_text("h1"), x["title"])
                self.assertEqual(p.locator("text=could not be shown").count(), 0)
        self.assertEqual(errors, [])

    def test_parts_go_into_places_and_come_out_again(self):
        x = next(x for x in json.loads((self.root / "library" / A / "studio.json").read_text())["exercises"] if x["type"] == "map")
        p = self.open(x["id"]); first, second, *rest = x["blanks"]
        for part, place in ((first, second), (second, first), *((i, i) for i in rest)):
            p.click(f"[data-part='{part}']"); p.click(f"[data-slot='{place}']")
        p.wait_for_selector("text=The orange ones are misplaced")
        for i in (first, second):
            p.click(f"[data-slot='{i}']")
        for i in (first, second):
            p.click(f"[data-part='{i}']"); p.click(f"[data-slot='{i}']")
        p.wait_for_selector("text=That is the whole machine"); p.wait_for_selector("#foot >> text=Next:")
        self.assertTrue(self.until(lambda: self.saved("done").get(x["id"]) == 1))

    def atlas(self):
        (self.root / "library" / "atlas.json").write_text(json.dumps(ATLAS))
        p = self.context.new_page(); p.set_default_timeout(4000); p.goto(f"http://localhost:{self.port}/"); return p

    def progress(self):
        f = self.root / "state" / "@atlas.json"
        return json.loads(f.read_text()) if f.exists() else {}

    def test_missed_points_move_their_papers_up_the_path(self):
        p = self.atlas(); p.wait_for_selector("text=The core"); self.assertEqual(p.locator("text=Moved up").count(), 0)
        p.click("text=Defend"); p.click("[data-pick='1']"); p.fill("#defense", "my words"); p.click("[data-compare]")
        p.check("text=Point one"); p.wait_for_selector("text=Moved up your path: Five.")
        self.assertTrue(self.until(lambda: self.progress().get("a", {}).get("drill/d1", {}).get("v") == {"pick": 1, "text": "my words", "shown": 1, "hit": {"0": True}}))
        p.click("nav >> text=Path"); part = p.locator("section", has=p.locator("h3", has_text="Moved up")); part.wait_for()
        self.assertEqual(part.locator("h4").all_inner_texts(), ["Five"])
        part.locator("text=Mark as read").click(); part.wait_for(state="detached"); p.wait_for_selector("text=1 of 5 papers read")

    def test_finished_paper_counts_as_read_everywhere(self):
        (self.root / "state").mkdir(exist_ok=True); xs = json.loads((self.root / "library" / A / "studio.json").read_text())["exercises"]
        (self.root / "state" / f"{A}.json").write_text(json.dumps({"n": 1, "done": {x["id"]: 1 for x in xs}}))
        p = self.atlas(); p.wait_for_selector("text=1 of 5 papers read"); p.click("text=Atlas"); p.wait_for_selector("text=1 of 5 papers read")
        p.click("text=All papers"); p.wait_for_selector("text=Exercises finished")

    def test_old_atlas_progress_is_added_and_never_replaces(self):
        p = self.atlas(); p.click("text=Defend"); p.click("[data-pick='1']"); p.click("text=Atlas"); p.click("text=Corrections")
        p.fill("#code", "nonsense"); p.click("[data-import]"); p.wait_for_selector("text=This is not a progress code")
        p.fill("#code", json.dumps({"done": ["two", "gone"], "dr": {"d1": {"pick": 0}, "d2": {"pick": 0, "text": "t", "shown": True, "hit": {"0": True}}}}))
        p.click("[data-import]"); p.wait_for_selector("text=Added 1 papers and 1 scenarios")
        self.assertTrue(self.until(lambda: self.progress().get("done", {}).get("two") == 1))
        self.assertEqual(self.progress()["a"]["drill/d1"]["v"], {"pick": 1}); self.assertEqual(self.progress()["a"]["drill/d2"]["v"]["text"], "t")

    def test_chosen_field_is_kept(self):
        p = self.atlas(); p.click("text=Money"); p.wait_for_selector("h4 >> text=Four"); self.assertTrue(self.until(lambda: "field" in self.progress().get("a", {})))
        p.reload(); p.wait_for_selector("[aria-pressed=true] >> text=Money")

    def test_unverified_paper_says_so(self):
        p = self.open("stall"); p.click("text=Not checked against the paper")
        self.assertIn("text.md is missing", p.inner_text("details")); p.close()

    def test_blindspots_list_what_was_missed(self):
        p = self.open("credit"); p.fill("#num", "9"); p.click("[data-num]"); p.fill("#num", "0.47"); p.click("[data-num]")
        self.go(p, "@end"); self.assertIn("Pass credit", p.inner_text("#main"))
        self.go(p, "credit"); p.click("[data-again]"); p.fill("#num", "0.47"); p.click("[data-num]"); p.wait_for_selector("text=Right"); self.assertEqual(p.locator("[data-shown]").count(), 0)
        self.go(p, "@end"); self.assertNotIn("Pass credit", p.inner_text("#main"))


@unittest.skipUnless(sync_playwright, "needs Playwright")
class SharedProcess(App):
    """A browser without site isolation: a looping visual takes the page with it."""
    isolated = False

    def test_page_opens_again_after_a_visual_froze_it(self):
        self.visual("function mount(el, gym) { el.textContent = 'x'; setTimeout(() => { for (;;); }, 800) }")
        profile = self.root / "profile"; pw = self.browser.browser_type
        c = pw.launch_persistent_context(str(profile), args=["--disable-site-isolation-trials", "--disable-features=IsolateSandboxedIframes,IsolateOrigins,site-per-process"], **self.channel); p = c.new_page(); p.set_default_timeout(4000)
        p.goto(f"http://localhost:{self.port}/paper/?id={A}"); self.go(p, "test"); p.wait_for_timeout(500)
        time.sleep(4)
        q = c.new_page(); q.set_default_timeout(8000)
        q.goto(f"http://localhost:{self.port}/paper/?id={A}"); q.wait_for_selector("text=froze the page last time")
        self.go(q, "credit"); self.assertIn("Pass credit", q.inner_text("h1"))
        os.system(f"pkill -9 -f {profile}")


for name in [n for n in dir(App) if n.startswith("test_")]:
    setattr(SharedProcess, name, None)

if __name__ == "__main__":
    unittest.main()

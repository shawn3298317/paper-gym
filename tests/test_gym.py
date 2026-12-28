"""Run with: python3 tests/test_gym.py. Works on a temporary copy; never touches your papers."""
import contextlib, http.client, io, json, os, pathlib, shutil, signal, subprocess, sys, tempfile, threading, time, unittest, zipfile
SRC = pathlib.Path(__file__).resolve().parent.parent
SAMPLE = SRC / "tests" / "library"  # frozen, so your own papers can change freely
TMP = pathlib.Path(tempfile.mkdtemp())
ROOT = TMP / "gym"
shutil.copytree(SRC, ROOT, ignore=shutil.ignore_patterns(".venv", "history", "threads", "state", ".work", "*.pdf", ".git", "__pycache__", "node_modules", ".next"))
fake = ROOT / "tests" / "fake_claude.py"
fake.chmod(0o755)
os.environ.update(GYM_ROOT=str(ROOT), GYM_CLAUDE=str(fake), GYM_PORT="0", ANTHROPIC_API_KEY="must-not-leak")
sys.path.insert(0, str(SRC))
import gym
A, B = "2607.07508", "other"


def reset():
    gym.STATE.mkdir(exist_ok=True)
    shutil.rmtree(gym.LIB); shutil.copytree(SAMPLE, gym.LIB)
    b = gym.LIB / B
    shutil.copytree(gym.LIB / A, b)
    s = json.loads((b / "studio.json").read_text()); s["id"] = B
    (b / "studio.json").write_text(json.dumps(s))
    for d in (gym.THREADS, gym.HIST, gym.WORK):
        shutil.rmtree(d, ignore_errors=True); d.mkdir()


def ask(text, pid=A):
    t = gym.post(pid, "me", text)["thread"]
    gym.handle(pid)
    return t


def edit(pid, change):
    f = gym.LIB / pid / "studio.json"
    s = json.loads(f.read_text()); change(s, {x["id"]: x for x in s["exercises"]}); f.write_text(json.dumps(s))


def tree(d):
    return {str(f.relative_to(d)): f.read_bytes() for f in d.rglob("*") if f.is_file()}


def last(pid=A):
    return gym.threads(pid)[0]["events"][-1]


@contextlib.contextmanager
def during_run(action):
    """Do something in the app while the agent is working."""
    real = gym.run_claude

    def run(*a, **k):
        out = real(*a, **k); action(); return out
    gym.run_claude = run
    try:
        yield
    finally:
        gym.run_claude = real


@contextlib.contextmanager
def server():
    srv = gym.ThreadingHTTPServer(("127.0.0.1", 0), gym.App); port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()

    def call(m, path, body=None, **h):
        c = http.client.HTTPConnection("127.0.0.1", port); c.request(m, path, json.dumps(body) if body is not None else None, {"X-Gym": "1", **h})
        r = c.getresponse(); return r.status, json.loads(r.read())
    try:
        yield call
    finally:
        srv.shutdown(); srv.server_close()


class T(unittest.TestCase):
    setUp = lambda self: reset()

    def test_sample_paper_meets_contract(self):
        for d in SAMPLE.iterdir():
            if (d / "studio.json").exists():
                self.assertEqual(gym.check(d.name, d).broken, [], d.name)

    def test_change_reply_and_undo(self):
        n = len(gym.read_json(gym.LIB / A / "studio.json")["exercises"])
        ask("ADD please")
        self.assertEqual(len(gym.read_json(gym.LIB / A / "studio.json")["exercises"]), n + 1)
        self.assertEqual(gym.threads(A)[0]["events"][-1]["text"], "Handled. It's done.")
        self.assertFalse(gym.threads(A)[0]["open"])
        self.assertTrue(gym.undo(A))
        self.assertEqual(len(gym.read_json(gym.LIB / A / "studio.json")["exercises"]), n)
        self.assertFalse((gym.LIB / A / "visuals" / "extra.js").exists())
        self.assertFalse(gym.undo(A))

    def test_broken_edit_is_undone_and_reported(self):
        was = (gym.LIB / A / "studio.json").read_bytes()
        ask("BREAK it")
        self.assertEqual((gym.LIB / A / "studio.json").read_bytes(), was)
        e = gym.threads(A)[0]["events"][-1]
        self.assertEqual(e["from"], "error"); self.assertIn("hologram", e["text"])

    def test_agent_cannot_change_anything_but_its_paper(self):
        was = {d: tree(ROOT / d) for d in ("web", "library/other", "state")}
        source = gym.LIB / A / "text.md"; source.write_text("the paper")
        ask("ESCAPE")
        self.assertEqual({d: tree(ROOT / d) for d in was}, was)
        self.assertEqual(source.read_text(), "the paper")

    def test_agent_gets_its_own_rules_and_not_the_development_ones(self):
        seen = {}

        def look(cmd, cwd, **k):
            seen.update(cmd=cmd, settings=(cwd / ".claude" / "settings.json").read_text(), claude_md=(cwd / "CLAUDE.md").exists())
            return real(cmd, cwd=cwd, **k)
        real, gym.subprocess.run = gym.subprocess.run, look
        try:
            ask("why?")
        finally:
            gym.subprocess.run = real
        self.assertIn("--safe-mode", seen["cmd"]); self.assertNotIn("Bash", seen["cmd"][seen["cmd"].index("--tools") + 1]); self.assertIn((SRC / "agent" / "rules.md").read_text(), seen["cmd"]); self.assertFalse(seen["claude_md"])
        denied = json.loads(seen["settings"])["permissions"]["deny"]
        for path in ("web/**", "library/atlas.json", "tests/**", "state/**", "threads/**", "history/**", "gym.py", "CONTRACT.md", ".claude/**"):
            self.assertIn(f"Edit(/{path})", denied)

    def test_agent_does_not_run_without_its_settings(self):
        f = ROOT / "agent" / "settings.json"; was = f.read_text(); f.unlink()
        try:
            ask("ADD")
        finally:
            f.write_text(was)
        self.assertEqual(last()["from"], "error"); self.assertNotIn('"extra"', (gym.LIB / A / "studio.json").read_text())

    def test_undo_and_edits_elsewhere_survive_a_run(self):
        ask("ADD", B)
        note = gym.LIB / B / "notes.md"
        with during_run(lambda: (gym.undo(B), note.write_text("mine"))):
            ask("ADD")
        self.assertNotIn('"extra"', (gym.LIB / B / "studio.json").read_text())
        self.assertEqual(note.read_text(), "mine")

    def test_my_edit_to_the_same_paper_is_not_overwritten(self):
        with during_run(lambda: edit(A, lambda s, x: s.update(short="MINE"))):
            ask("ADD")
        self.assertEqual(gym.read_json(gym.LIB / A / "studio.json")["short"], "MINE")
        self.assertEqual(last()["from"], "error"); self.assertIn("changed while", last()["text"])

    def test_live_paper_is_whole_at_every_moment_of_a_run(self):
        was, seen = tree(gym.LIB / A), []
        with during_run(lambda: seen.append(tree(gym.LIB / A))):
            ask("ADD")
        self.assertEqual(seen, [was])

    def test_undo_after_a_rejected_edit_goes_to_the_last_good_change(self):
        was = (gym.LIB / A / "studio.json").read_bytes()
        ask("ADD"); good = gym.rev(A)["studio"]
        ask("BREAK")
        self.assertEqual(gym.rev(A)["studio"], good)
        self.assertTrue(gym.undo(A)); self.assertEqual((gym.LIB / A / "studio.json").read_bytes(), was)

    def killed_at_every_step(self, action):
        """Run `action` once per file operation, killed at that operation. Yields after each kill, then stops when it completes."""
        ops = [(gym.os, "replace"), (gym.os, "unlink"), (gym.os, "rmdir"), (gym.shutil, "copyfile"), (pathlib.Path, "unlink")]
        real = {o: getattr(*o) for o in ops}
        for n in range(200):
            left = [n]

            def dying(f):
                def run(*a, **k):
                    if not left[0]:
                        raise KeyboardInterrupt
                    left[0] -= 1; return f(*a, **k)
                return run
            for o in ops:
                setattr(*o, dying(real[o]))
            try:
                action(); finished = True
            except KeyboardInterrupt:
                finished = False
            finally:
                for o in ops:
                    setattr(*o, real[o])
            yield n
            if finished:
                return
        self.fail("never finished")

    def two_versions(self):
        """Live is version 2. History holds version 1, which had one visual more."""
        v1 = gym.contents(gym.LIB / A)
        snap = gym.snapshot(A); snap.rename(snap.with_suffix(""))
        edit(A, lambda s, x: (s.update(short="TWO"), [e.pop("visual", None) for e in s["exercises"]]))
        shutil.rmtree(gym.LIB / A / "visuals")
        return v1, gym.contents(gym.LIB / A)

    def test_a_killed_undo_can_be_repeated_and_ends_right(self):
        reset(); v1, v2 = self.two_versions()
        for n in self.killed_at_every_step(lambda: gym.undo(A)):
            with self.subTest(n):
                gym.undo(A); self.assertEqual(gym.contents(gym.LIB / A), v1)
                self.assertFalse(gym.undo(A)); self.assertEqual(gym.contents(gym.LIB / A), v1)
            reset(); self.two_versions()

    def test_a_killed_publish_is_rolled_back_or_complete(self):
        v1 = gym.contents(gym.LIB / A); draft = TMP / "draft"
        shutil.rmtree(draft, ignore_errors=True); shutil.copytree(gym.LIB / A, draft)
        s = json.loads((draft / "studio.json").read_text()); s["short"] = "NEW"; (draft / "studio.json").write_text(json.dumps(s))
        (draft / "visuals" / "band.js").write_text("function mount(el, gym) {} // new")
        v2 = gym.contents(draft)
        for n in self.killed_at_every_step(lambda: gym.publish(A, draft, v1)):
            with self.subTest(n):
                self.assertEqual(gym.check(A).broken, [])
                gym.settle(A); now = gym.contents(gym.LIB / A); self.assertIn(now, (v1, v2))
                self.assertEqual(gym.undo(A), now == v2); self.assertEqual(gym.contents(gym.LIB / A), v1)
            reset()

    def test_a_killed_publish_is_rolled_back_at_the_next_start(self):
        v1 = gym.contents(gym.LIB / A); gym.snapshot(A); edit(A, lambda s, x: s.update(short="HALF"))
        gym.settle_all(); self.assertEqual(gym.contents(gym.LIB / A), v1); self.assertFalse(gym.rev(A)["undo"])

    def test_visual_that_is_not_text_is_refused(self):
        (gym.LIB / A / "visuals" / "band.js").write_bytes(b"function mount(el, gym) {} // \xff")
        self.assertTrue(gym.check(A).broken)

    def test_plain_answer_stands_when_i_edit_the_paper_meanwhile(self):
        with during_run(lambda: edit(A, lambda s, x: s.update(short="MINE"))):
            ask("why?")
        self.assertEqual(last()["from"], "claude")

    def test_repair_is_accepted_when_it_uncovers_an_older_gap(self):
        (gym.LIB / A / "text.md").write_text("no numbers here")
        edit(A, lambda s, x: x["bet"].update(minutes="five"))

        def repair(d, *a, **k):
            f = d / "studio.json"; f.write_text(f.read_text().replace('"five"', "5")); return True, "fixed"
        real, gym.run_claude = gym.run_claude, repair
        try:
            ask("fix it")
        finally:
            gym.run_claude = real
        self.assertEqual(last()["from"], "claude"); self.assertEqual(gym.check(A).broken, [])

    def test_a_crash_in_a_run_is_reported_once(self):
        def boom():
            raise RuntimeError("boom")
        with during_run(boom):
            ask("ADD")
        self.assertEqual(last()["from"], "error"); self.assertIn("boom", last()["text"])
        self.assertFalse(gym.threads(A)[0]["open"])

    def test_old_faults_do_not_block_a_question(self):
        edit(A, lambda s, x: x["stall"].update(type="hologram"))
        ask("why?")
        self.assertEqual(last()["from"], "claude")

    def test_message_sent_during_a_run_stays_open_and_appears_once(self):
        with during_run(lambda: gym.post(A, "me", "second", thread=gym.threads(A)[0]["id"])):
            ask("first")
        self.assertEqual([e["text"] for e in gym.threads(A)[0]["events"]], ["first", "second", "Handled. It's done."])
        self.assertTrue(gym.threads(A)[0]["open"])
        gym.handle(A)
        self.assertFalse(gym.threads(A)[0]["open"])

    def test_any_text_can_be_a_message(self):
        for text in ("a\u2028b", "a\u0085b", "\ud83d", "中文"):
            gym.post(A, "me", text); self.assertEqual(gym.threads(A)[-1]["events"][0]["text"], text)

    def test_half_written_message_does_not_hide_the_rest(self):
        gym.post(A, "me", "one")
        with (gym.THREADS / f"{A}.jsonl").open("a") as f:
            f.write('{"thread": "t1", "te')
        gym.post(A, "me", "two")
        self.assertEqual([t["events"][0]["text"] for t in gym.threads(A)], ["one", "two"])

    def test_question_only_leaves_no_snapshot_and_uses_fallback(self):
        ask("NOREPLY why?")
        self.assertEqual(gym.threads(A)[0]["events"][-1]["text"], "fallback text")
        self.assertFalse(gym.undo(A))

    def test_broken_paper_does_not_hide_others(self):
        (gym.LIB / B / "studio.json").write_text("{nope")
        gym.good.clear()
        self.assertIsNone(gym.studio(B)[0]); self.assertIsNotNone(gym.studio(A)[0])

    def test_last_good_version_keeps_showing(self):
        self.assertIsNotNone(gym.studio(A)[0])
        (gym.LIB / A / "studio.json").write_text("{half written")
        s, err = gym.studio(A)
        self.assertIsNotNone(s); self.assertTrue(err)

    def proven_paper(self):
        """SAO with every quote and claim in place, against a small stand-in for the paper."""
        numbers = "97.3 95.0 90.6 84.2 79.8 29.8 27.0 74.8 74.5 69.8 55.3 93.5"
        (gym.LIB / A / "text.md").write_text(f"Scores were {numbers}. The group must wai-\nt.")

        def fill(s, x):
            for e in s["exercises"]:
                e["evidence"] = [{"where": "1", "quote": "group must wait"}]
        edit(A, fill)
        self.claims([{"claim": "c", "where": "1", "quote": "group must wait", "strength": "weak"}])

    def claims(self, v):
        (gym.LIB / A / "claims.json").write_text(json.dumps(v))

    def test_a_fully_quoted_paper_passes(self):
        self.proven_paper()
        self.assertEqual(gym.check(A), ([], [], []))

    def test_every_missing_or_false_piece_of_evidence_is_reported(self):
        good = {"claim": "c", "where": "1", "quote": "group must wait", "strength": "weak"}
        cases = {
            "stall: evidence at 1 has no quote": lambda: edit(A, lambda s, x: x["stall"]["evidence"][0].pop("quote")),
            "stall: no evidence listed": lambda: edit(A, lambda s, x: x["stall"].pop("evidence")),
            "stall: quote not found": lambda: edit(A, lambda s, x: x["stall"]["evidence"][0].update(quote="never said this")),
            "stall: keep quotes to 25 words": lambda: edit(A, lambda s, x: x["stall"]["evidence"][0].update(quote="a " * 26)),
            "stall: keep quotes to 25 words, and": lambda: edit(A, lambda s, x: x["stall"]["evidence"][0].update(quote="...")),
            "bet: 94.1 does not appear": lambda: edit(A, lambda s, x: x["bet"]["items"][0].update(actual=94.1)),
            "judge: 28.8 does not appear": lambda: edit(A, lambda s, x: x["judge"]["claims"][0].update(why="28.8 against 27.0")),
            "stall: 41% does not appear": lambda: edit(A, lambda s, x: x["stall"].update(why="It wastes 41% of the time.")),
            "apply: 12.5 does not appear": lambda: edit(A, lambda s, x: x["apply"].update(reference="It got 12.5.")),
            "claims.json is missing": lambda: (gym.LIB / A / "claims.json").unlink(),
            "claims.json is not valid JSON": lambda: (gym.LIB / A / "claims.json").write_text("{"),
            "claims must be a list with": lambda: self.claims([]),
            "claims must be a list with ": lambda: self.claims({}),
            "claim 'c': claim.quote is missing": lambda: self.claims([{k: v for k, v in good.items() if k != "quote"}]),
            "claim 'c': strength must be": lambda: self.claims([{**good, "strength": "strong"}]),
            "claim 'c': quote not found": lambda: self.claims([{**good, "quote": "never said this"}]),
        }
        for want, damage in cases.items():
            with self.subTest(want):
                reset(); self.proven_paper(); damage(); r = gym.check(A)
                self.assertEqual(r.broken, []); self.assertEqual(len(r.unproven), 1, r.unproven); self.assertIn(want, r.unproven[0])
                self.assertIsNotNone(gym.studio(A)[0])

    def test_the_app_hears_what_was_not_verified(self):
        with server() as call:
            w = call("GET", f"/api/papers/{A}")[1]["warnings"]
            self.assertTrue(any("text.md is missing" in m for m in w)); self.assertTrue(any("has no quote" in m for m in w))
            self.proven_paper()
            self.assertEqual(call("GET", f"/api/papers/{A}")[1]["warnings"], [])

    def test_unquoted_edit_is_refused_only_when_there_is_a_text_to_quote(self):
        ask("ADD"); self.assertEqual(last()["from"], "claude")
        reset(); self.proven_paper()
        ask("ADD"); self.assertEqual(last()["from"], "error"); self.assertIn("has no quote", last()["text"])

    def test_adding_a_claim_does_not_blame_the_old_ones(self):
        old = [{"claim": "one", "where": "1", "strength": "weak"}]
        self.claims(old); before = gym.check(A)
        self.claims([{"claim": "two", "where": "1", "strength": "weak", "quote": "x"}, *old])
        self.assertEqual(gym.added(before, gym.check(A), True), [])

    def test_numbers_must_match_in_full(self):
        text = "It cost 1,000 steps at .05, a change of \u22123.2, from 50% to 93.5%. The score was 95.0."
        for n in ("1000", "0.05", "3.2", "-3.2", "50", "93.5", "93.50", "95"):
            self.assertTrue(gym.in_paper(n, text), n)
        for n in ("5", "93", "100", "1", "9.5", "3.5"):
            self.assertFalse(gym.in_paper(n, text), n)

    def test_quotes_match_across_pdf_ligatures(self):
        self.assertEqual(gym.quote_faults("an efficient fix", "an e\ufb03cient \ufb01x"), [])

    def test_size_limits_are_reported_but_do_not_block(self):
        self.proven_paper()
        edit(A, lambda s, x: [e.update(parked=False, minutes=9) for e in s["exercises"]])
        self.assertEqual(gym.check(A).unproven, [])
        self.assertEqual(len(gym.oversize(gym.read_json(gym.LIB / A / "studio.json"))), 3)

    def test_malformed_shapes_report_not_crash(self):
        p = gym.LIB / A / "studio.json"
        for x in (None, 3, {}, {"id": "a", "type": "map", "nodes": [1], "blanks": []}, {"id": "a", "type": "judge", "claims": [{}]}, {"id": "a", "type": ["x"]}):
            s = {"contract": 1, "id": A, "title": "t", "short": "s", "exercises": [x]}
            p.write_text(json.dumps(s)); self.assertTrue(gym.check(A).broken, x)

    def test_wrong_value_types_are_refused(self):
        bad = {
            "minutes": lambda s, x: x["stall"].update(minutes=float("nan")),
            "minutes ": lambda s, x: x["stall"].update(minutes="<b>4</b>"),
            "id": lambda s, x: x["stall"].update(id="constructor"),
            "huge": lambda s, x: x["stall"].update(minutes=10 ** 400),
            "node id": lambda s, x: x["map"]["nodes"][0].update(id="constructor"),
            "check id": lambda s, x: s.update(check=[{"id": "constructor", "q": "q"}]),
            "intro": lambda s, x: x["stall"].update(intro=["x"]),
            "hints": lambda s, x: x["credit"].update(hints=3),
            "tol": lambda s, x: x["credit"].update(tol=float("inf")),
            "min": lambda s, x: x["bet"]["items"][0].update(min="0", actual="1", max="2"),
            "actual": lambda s, x: x["bet"]["items"][0].pop("actual"),
            "verdict": lambda s, x: x["judge"]["claims"][0].update(verdict=True),
            "sub": lambda s, x: x["map"]["nodes"][0].update(sub=5),
            "quote": lambda s, x: x["stall"].update(evidence=[{"where": "1", "quote": ["a", "b"]}]),
            "check": lambda s, x: s.update(check=[{"id": "a", "q": 1}]),
        }
        (gym.LIB / A / "text.md").write_text("95.0 90.6 79.8")
        for name, change in bad.items():
            with self.subTest(name):
                shutil.copy(SAMPLE / A / "studio.json", gym.LIB / A); edit(A, change)
                self.assertTrue(gym.check(A).broken)

    def test_failed_compile_keeps_the_live_paper(self):
        (gym.LIB / B / "text.md").write_text("95.0 90.6 79.8"); was = tree(gym.LIB / B)
        with contextlib.redirect_stdout(None):
            self.assertFalse(gym.compile_papers([B]))
        self.assertEqual(tree(gym.LIB / B), was)

    def compile_seen(self, runs, pid=B):
        """Compile with `runs` as the results of the agent. Returns the stage the app shows during each run, and after."""
        (gym.LIB / pid / "text.md").write_text("95.0 90.6 79.8"); seen, left = [], list(runs)

        def run(d, *a, **k):
            seen.append(gym.progress(pid)["stage"]); r = left.pop(0)
            if isinstance(r, BaseException):
                raise r
            return r
        real, gym.run_claude = gym.run_claude, run
        try:
            with contextlib.redirect_stdout(None):
                gym.compile_papers([pid])
        finally:
            gym.run_claude = real
        return seen, gym.progress(pid)

    def test_app_sees_each_stage_of_a_compile(self):
        self.assertIsNone(gym.progress(B))
        seen, end = self.compile_seen([(True, ""), (True, "")])
        self.assertEqual(seen, ["compiling", "reviewing"]); self.assertEqual(end["stage"], "done")

    def test_failed_compile_says_why(self):
        self.assertEqual(self.compile_seen([(False, "Stopped after 40 minutes.")])[1]["stage"], "failed")
        self.assertIn("Stopped after 40 minutes.", gym.progress(B)["note"])
        end = self.compile_seen([RuntimeError("boom")])[1]
        self.assertEqual(end["stage"], "failed"); self.assertIn("boom", end["note"])

    def test_compile_without_the_agent_rules_is_reported(self):
        f = ROOT / "agent" / "rules.md"; was = f.read_text(); f.unlink()
        (gym.LIB / B / "text.md").write_text("x")
        try:
            with contextlib.redirect_stdout(None):
                self.assertFalse(gym.compile_papers([B]))
        finally:
            f.write_text(was)
        self.assertEqual(gym.progress(B)["stage"], "failed")

    def test_one_crash_does_not_stop_the_other_papers(self):
        for p in (A, B):
            (gym.LIB / p / "text.md").write_text("95.0 90.6 79.8")

        def run(d, *a, **k):
            if d.name == A:
                raise RuntimeError("boom")
            return True, ""
        real, gym.run_claude = gym.run_claude, run
        try:
            with contextlib.redirect_stdout(None):
                self.assertFalse(gym.compile_papers([A, B]))
        finally:
            gym.run_claude = real
        self.assertEqual([gym.progress(p)["stage"] for p in (A, B)], ["failed", "done"])

    def test_killed_compile_shows_as_stopped_and_can_run_again(self):
        (gym.LIB / B / "text.md").write_text("x")
        code = "import gym,time; gym.run_claude=lambda *a,**k: time.sleep(60); gym.compile_papers(['other'])"
        p = subprocess.Popen([sys.executable, "-c", code], cwd=SRC)
        try:
            end = time.time() + 10
            while (gym.progress(B) or {}).get("stage") != "compiling" and time.time() < end:
                time.sleep(.05)
            self.assertEqual(gym.progress(B)["stage"], "compiling")
            with contextlib.redirect_stdout(io.StringIO()) as out:
                self.assertFalse(gym.compile_papers([B]))
            self.assertIn("already", out.getvalue()); self.assertEqual(gym.progress(B)["stage"], "compiling")
        finally:
            p.send_signal(signal.SIGKILL); p.wait()
        self.assertEqual(gym.progress(B)["stage"], "stopped")
        self.assertEqual(self.compile_seen([(True, ""), (True, "")])[1]["stage"], "done")

    def test_damaged_status_file_does_not_hide_papers(self):
        gym.STATUS.mkdir(parents=True); (gym.STATUS / f"{B}.json").write_text("{bad")
        with server() as call:
            code, papers = call("GET", "/api/papers")
            self.assertEqual((code, len(papers)), (200, 2)); self.assertEqual(call("GET", f"/api/papers/{B}/rev")[0], 200)

    def test_app_is_told_about_a_compile(self):
        (gym.LIB / B / "studio.json").unlink(); gym.good.clear()
        with server() as call:
            def run(d, *a, **k):
                lib = {p["id"]: p["compile"] for p in call("GET", "/api/papers")[1]}
                self.assertIsNone(lib[A]); self.assertEqual(lib[B]["stage"], "compiling")
                self.assertEqual(call("GET", f"/api/papers/{B}/rev")[1]["compile"]["stage"], "compiling")
                return False, "no"
            real, gym.run_claude = gym.run_claude, run
            (gym.LIB / B / "text.md").write_text("x")
            try:
                with contextlib.redirect_stdout(None):
                    gym.compile_papers([B])
            finally:
                gym.run_claude = real
            self.assertEqual(call("GET", f"/api/papers/{B}")[1]["rev"]["compile"]["note"][:2], "no")

    def test_paper_published_while_it_is_read_still_reaches_the_page(self):
        f, real = gym.LIB / B / "studio.json", gym.studio
        was = gym.rev(B)["studio"]

        def read(pid):
            old = real(pid)
            f.write_text(f.read_text("utf8") + "\n", "utf8")  # a compile publishes right after the read
            return old
        gym.studio = read
        try:
            with server() as call:  # the old paper with the new version number would never be replaced
                self.assertEqual(call("GET", f"/api/papers/{B}")[1]["rev"]["studio"], was)
        finally:
            gym.studio = real

    def test_waiting_for_a_busy_paper_does_not_delay_the_others(self):
        gym.STATUS.mkdir(parents=True, exist_ok=True); gym.report(A, "failed", "an old run")
        seen, real, run = [], gym.claim, gym.run_claude

        def claim(pid):
            if pid == B:
                seen.append(gym.progress(A)["stage"]); return None
            return real(pid)
        gym.claim, gym.run_claude = claim, lambda *a, **k: (False, "no")
        try:
            with contextlib.redirect_stdout(None):
                gym.compile_papers([A, B])
        finally:
            gym.claim, gym.run_claude = real, run
        self.assertEqual(seen, ["queued"])

    def test_damaged_answers_file_does_not_hide_other_papers(self):
        (gym.STATE / f"{B}.json").write_text("{bad")
        with server() as call:
            code, papers = call("GET", "/api/papers")
            self.assertEqual(code, 200)
            self.assertEqual({p["id"]: bool(p["error"]) for p in papers}, {A: False, B: True})
        (gym.STATE / f"{B}.json").unlink()

    def test_library_counts_exercises_only(self):
        f = gym.STATE / f"{B}.json"; f.write_text(json.dumps({"done": {"@check": 1, "stall": 1, "gone": 1}}))
        with server() as call:
            self.assertEqual({p["id"]: p["done"] for p in call("GET", "/api/papers")[1]}[B], 1)
        f.unlink()

    def test_stamps_never_change_for_the_same_question(self):
        """A new stamp format marks every saved answer as out of date."""
        x = {"type": "judge", "claims": [{"text": "a", "verdict": 1, "why": "b"}]}
        self.assertEqual(gym.signature(x), "2-970912aaac")
        self.assertEqual(gym.signature({"type": "choice", "q": "a", "options": ["b", "c"], "answer": 0, "why": "d"}), "2-345bdccf9b")

    def test_backup_has_the_answers_but_not_the_environment(self):
        (gym.STATE / f"{A}.json").write_text("{}")
        (ROOT / ".venv").mkdir(); (ROOT / ".venv" / "lib.py").write_text("x")
        with tempfile.TemporaryDirectory() as out, contextlib.redirect_stdout(None):
            gym.backup(out)
            names = zipfile.ZipFile(next(pathlib.Path(out).iterdir())).namelist()
        shutil.rmtree(ROOT / ".venv"); (gym.STATE / f"{A}.json").unlink()
        self.assertIn(f"state/{A}.json", names)
        self.assertEqual([n for n in names if n.startswith(".venv")], [])

    def test_bad_ids(self):
        for i in ("../x", "a/b", "", ".."):
            self.assertRaises(ValueError, gym.paper_dir, i)

    def test_library_lists_the_exercises_on_your_path(self):
        xs = gym.read_json(gym.LIB / A / "studio.json")["exercises"]; later = next(x for x in xs if x.get("parked"))
        first, second = [x for x in xs if not x.get("parked")][:2]
        gym.STATE.mkdir(exist_ok=True)
        (gym.STATE / f"{A}.json").write_text(json.dumps({"n": 1, "done": {first["id"]: 1}, "park": {second["id"]: 1}}))
        with server() as call:
            steps = next(p for p in call("GET", "/api/papers")[1] if p["id"] == A)["steps"]
        self.assertEqual(steps[0], {"id": first["id"], "title": first["title"], "minutes": first["minutes"], "intro": first.get("intro", ""), "done": True})
        self.assertNotIn(second["id"], [s["id"] for s in steps]); self.assertNotIn(later["id"], [s["id"] for s in steps])

    def test_atlas_progress_is_saved_like_answers(self):
        with server() as call:
            self.assertEqual(call("GET", "/api/atlas"), (200, {"atlas": None, "state": {}}))
            (gym.LIB / "atlas.json").write_text('{"RANK": ["x"]}')
            self.assertEqual(call("PUT", "/api/atlas/state", {"done": {"x": 1}, "base": 0}), (200, {"n": 1}))
            self.assertEqual(call("PUT", "/api/atlas/state", {"done": {}, "base": 0})[0], 409)
            self.assertEqual(call("GET", "/api/atlas"), (200, {"atlas": {"RANK": ["x"]}, "state": {"done": {"x": 1}, "n": 1}}))
            self.assertEqual({p["id"] for p in call("GET", "/api/papers")[1]}, {A, B})

    def test_compile_starts_from_the_app_only_with_the_agent_on(self):
        ran, popen, add = [], gym.subprocess.Popen, gym.add
        gym.subprocess.Popen = lambda cmd, **k: ran.append(cmd[2:])
        try:
            with server() as call:
                self.assertEqual(call("POST", f"/api/papers/{B}/compile", {})[0], 409); self.assertEqual(ran, [])
                gym.agent["on"] = True
                self.assertEqual(call("POST", f"/api/papers/{B}/compile", {})[0], 409)  # nothing to read yet
                (gym.LIB / B / "text.md").write_text("x")
                self.assertEqual(call("POST", f"/api/papers/{B}/compile", {})[0], 200); self.assertEqual(ran, [["compile", B]])
        finally:
            gym.subprocess.Popen, gym.add, gym.agent["on"] = popen, add, False

    def test_paper_is_added_from_a_link(self):
        ran, popen, add = [], gym.subprocess.Popen, gym.add
        gym.subprocess.Popen, gym.agent["on"] = (lambda cmd, **k: ran.append(cmd[2:])), True
        gym.add = lambda pid: ((gym.LIB / pid).mkdir(), (gym.LIB / pid / "text.md").write_text("x"))
        try:
            with server() as call:
                self.assertEqual(call("POST", "/api/papers", {"source": "https://arxiv.org/pdf/2503.14476v2"}), (200, {"id": "2503.14476"}))
                self.assertEqual(ran, [["compile", "2503.14476"]])
                self.assertEqual(call("POST", "/api/papers", {"source": A}), (200, {"id": A}))
                self.assertEqual(len(ran), 1, "a compiled paper is not compiled again")
                for bad in ("hello", "", "../../etc", None):
                    self.assertEqual(call("POST", "/api/papers", {"source": bad})[0], 400)

                def refuse(pid):
                    sys.exit("arXiv did not return a PDF.")
                gym.add = refuse
                self.assertEqual(call("POST", "/api/papers", {"source": "2503.99999"}), (400, {"error": "arXiv did not return a PDF."}))
        finally:
            gym.subprocess.Popen, gym.add, gym.agent["on"] = popen, add, False

    def test_failed_download_leaves_no_empty_paper(self):
        real = gym.urllib.request.urlopen

        def offline(*a, **k):
            raise OSError("offline")
        gym.urllib.request.urlopen = offline
        try:
            with self.assertRaises(SystemExit):
                gym.add("2503.99999")
        finally:
            gym.urllib.request.urlopen = real
        self.assertFalse((gym.LIB / "2503.99999").exists())

    def test_only_built_files_are_served(self):
        web = gym.WEB; (web / "paper").mkdir(parents=True, exist_ok=True)
        (web / "index.html").write_text("home"); (web / "paper" / "index.html").write_text("paper"); (web / "a.js").write_text("js")
        (gym.ROOT / "secret.txt").write_text("no")

        def get(path):
            c = http.client.HTTPConnection("127.0.0.1", port); c.request("GET", path); r = c.getresponse()
            return r.status, r.getheader("Content-Type"), r.read()
        srv = gym.ThreadingHTTPServer(("127.0.0.1", 0), gym.App); port = srv.server_address[1]
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        try:
            self.assertEqual(get("/"), (200, "text/html; charset=utf-8", b"home"))
            self.assertEqual(get("/paper/?id=x")[2], b"paper"); self.assertEqual(get("/paper?id=x")[2], b"paper")
            self.assertTrue(get("/a.js")[1].startswith("text/javascript"))
            c = http.client.HTTPConnection("127.0.0.1", port); c.request("HEAD", "/a.js"); r = c.getresponse()
            self.assertEqual((r.status, r.getheader("Content-Length"), r.read()), (200, "2", b""))
            for path in ("/../../secret.txt", "/%2e%2e/%2e%2e/secret.txt", "/..%2f..%2fsecret.txt", "/nothing", "/%00"):
                self.assertEqual(get(path)[0], 404, path)
        finally:
            srv.shutdown(); srv.server_close()

    def test_server_is_local_only_and_tabs_do_not_overwrite(self):
        with server() as call:
            self.assertEqual(call("GET", "/api/papers", Host="evil.example")[0], 403)
            self.assertEqual(call("POST", f"/api/papers/{A}/messages", {"text": "x"}, **{"X-Gym": "0"})[0], 403)
            self.assertEqual(call("GET", "/api/papers/..%2f..")[0], 400)
            n = call("GET", f"/api/papers/{A}")[1]["state"].get("n", 0)
            self.assertEqual(call("PUT", f"/api/papers/{A}/state", {"a": {}, "base": n})[1], {"n": n + 1})
            self.assertEqual(call("PUT", f"/api/papers/{A}/state", {"a": {}, "base": n})[0], 409)


if __name__ == "__main__":
    try:
        unittest.main()
    finally:
        shutil.rmtree(TMP)

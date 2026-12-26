"""Run with: python3 tests/test_gym.py. Works on a temporary copy; never touches your papers."""
import http.client, json, os, pathlib, shutil, sys, tempfile, unittest
SRC = pathlib.Path(__file__).resolve().parent.parent
TMP = pathlib.Path(tempfile.mkdtemp())
ROOT = TMP / "gym"
shutil.copytree(SRC, ROOT, ignore=shutil.ignore_patterns("history", "threads", "*.pdf", ".git", "__pycache__"))
fake = ROOT / "tests" / "fake_claude.py"
fake.chmod(0o755)
os.environ.update(GYM_ROOT=str(ROOT), GYM_CLAUDE=str(fake), GYM_PORT="0", ANTHROPIC_API_KEY="must-not-leak")
sys.path.insert(0, str(SRC))
import gym
A, B = "2607.07508", "other"


def reset():
    shutil.rmtree(gym.LIB); shutil.copytree(SRC / "library", gym.LIB)
    b = gym.LIB / B
    shutil.copytree(gym.LIB / A, b)
    s = json.loads((b / "studio.json").read_text()); s["id"] = B
    (b / "studio.json").write_text(json.dumps(s))
    for d in (gym.THREADS, gym.HIST):
        shutil.rmtree(d, ignore_errors=True); d.mkdir()


def ask(text, pid=A):
    t = gym.post(pid, "me", text)["thread"]
    before = gym.outside({pid})
    gym.handle(pid)
    return t, gym.guard(before, {pid})


class T(unittest.TestCase):
    setUp = lambda self: reset()

    def test_all_papers_meet_contract(self):
        for d in (SRC / "library").iterdir():
            if (d / "studio.json").exists():
                self.assertEqual(gym.check(d.name)[0], [], d.name)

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

    def test_edits_outside_the_paper_are_reverted(self):
        was = gym.outside({A})
        _, bad = ask("ESCAPE")
        self.assertEqual(gym.outside({A}), was)
        self.assertIn("player/index.html", bad); self.assertEqual(gym.check(B)[0], [])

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

    def test_quotes_and_numbers_are_verified(self):
        p = gym.LIB / A
        (p / "text.md").write_text("Scores were 95.0 and 90.6 and 79.8. The group must wai-\nt.")
        s = gym.read_json(p / "studio.json")
        s["exercises"][0]["evidence"] = [{"where": "1", "quote": "group must wait"}]
        (p / "studio.json").write_text(json.dumps(s)); self.assertEqual(gym.check(A)[0], [])
        s["exercises"][0]["evidence"][0]["quote"] = "never said this"
        next(x for x in s["exercises"] if x["type"] == "predict")["items"][0]["actual"] = 94.1
        (p / "studio.json").write_text(json.dumps(s))
        self.assertEqual(len(gym.check(A)[0]), 2)

    def test_malformed_shapes_report_not_crash(self):
        p = gym.LIB / A / "studio.json"
        for x in (None, 3, {}, {"id": "a", "type": "map", "nodes": [1], "blanks": []}, {"id": "a", "type": "judge", "claims": [{}]}, {"id": "a", "type": ["x"]}):
            s = {"contract": 1, "id": A, "title": "t", "short": "s", "exercises": [x]}
            p.write_text(json.dumps(s)); self.assertTrue(gym.check(A)[0], x)

    def test_bad_ids(self):
        for i in ("../x", "a/b", "", ".."):
            self.assertRaises(ValueError, gym.paper_dir, i)

    def test_server_is_local_only_and_tabs_do_not_overwrite(self):
        import threading
        srv = gym.ThreadingHTTPServer(("127.0.0.1", 0), gym.App); port = srv.server_address[1]
        threading.Thread(target=srv.serve_forever, daemon=True).start()

        def call(m, path, body=None, **h):
            c = http.client.HTTPConnection("127.0.0.1", port); c.request(m, path, json.dumps(body) if body is not None else None, h)
            r = c.getresponse(); return r.status, json.loads(r.read())
        self.assertEqual(call("GET", "/api/papers", Host="evil.example")[0], 403)
        self.assertEqual(call("POST", f"/api/papers/{A}/messages", {"text": "x"})[0], 403)
        self.assertEqual(call("GET", "/api/papers/..%2f..")[0], 400)
        n = call("GET", f"/api/papers/{A}")[1]["state"].get("n", 0); h = {"X-Gym": "1"}
        self.assertEqual(call("PUT", f"/api/papers/{A}/state", {"a": {}, "base": n}, **h)[1], {"n": n + 1})
        self.assertEqual(call("PUT", f"/api/papers/{A}/state", {"a": {}, "base": n}, **h)[0], 409)
        srv.shutdown(); srv.server_close()


if __name__ == "__main__":
    try:
        unittest.main(exit=False)
    finally:
        shutil.rmtree(TMP)

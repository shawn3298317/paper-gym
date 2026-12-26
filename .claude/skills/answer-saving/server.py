"""Checks that `save` in check.mjs answers like PUT /api/papers/<id>/state in gym.py. Uses a temporary folder."""
import http.client, json, os, pathlib, subprocess, sys, tempfile, threading
HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent.parent
trace = json.loads(subprocess.run(["node", HERE / "check.mjs", "--server-trace"], check=True, capture_output=True, text=True).stdout)
with tempfile.TemporaryDirectory() as tmp:
    os.environ["GYM_ROOT"] = tmp
    sys.path.insert(0, str(ROOT)); sys.dont_write_bytecode = True
    import gym
    (gym.LIB / "p").mkdir(parents=True)
    srv = gym.ThreadingHTTPServer(("127.0.0.1", 0), gym.App); port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    for i, (body, status, answer) in enumerate(trace):
        c = http.client.HTTPConnection("127.0.0.1", port)
        c.request("PUT", "/api/papers/p/state", json.dumps(body), {"X-Gym": "1"})
        r = c.getresponse(); got = json.loads(r.read())
        if (r.status, got) != (status, answer):
            sys.exit(f"FAIL  save {i}: gym.py answers {r.status} {got}, check.mjs answers {status} {answer}. Update `save` in check.mjs.")
    srv.shutdown()
print(f"ok    gym.py and check.mjs agree on {len(trace)} saves, {sum(s == 409 for _, s, _ in trace)} of them refused as stale")

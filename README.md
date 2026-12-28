# Paper gym

You need [uv](https://docs.astral.sh/uv/), `pdftotext`, and Claude Code signed in with your normal account.

    brew install uv poppler node
    uv sync                      # Python, NumPy and Playwright, into .venv
    uv run gym.py up             # builds the app when it changed, then open http://localhost:8765

The server uses only the standard library, so `python3 gym.py ...` also works with Python 3.10 or later. NumPy is for the coding exercises. Save your solution to a file and run it with `uv run solution.py`.

SAO is included as a worked example. Its quotes are not filled in yet, so `check` fails for it and the app shows a notice. Run `python3 gym.py add 2607.07508` to download the paper, then ask for the quotes in the app.

Add a paper with the box at the top of the app, or add a batch:

    python3 gym.py add 2510.13786 2606.16062 2503.14476
    python3 gym.py compile 2510.13786 2606.16062 2503.14476

The app shows each compile as it runs: waiting, compiling, reviewing, and then the paper, or why it failed. The paper opens by itself when it is ready.

Leave comments in the app while it runs. The agent waits without using any model, picks up a message within a few seconds, edits a private copy of that paper, and replies in the same thread. The change goes live only if it passes the checker and you did not edit the paper in the meantime. Undo restores the version before the last change.

- The agent follows `agent/rules.md` and `agent/settings.json`. It does not get your own Claude Code instructions, plugins or hooks, and it has no shell. `CLAUDE.md` is for sessions that develop the app.
- `library/atlas.json` holds your reading path, scenarios and reference pages. It is not in git, so copy it to a new computer yourself or restore it from a backup. Without it the app lists only your papers.
- Data: `library/` content, `state/` answers, `threads/` messages, `history/` snapshots, `.work/` copies the agent is editing and drafts from failed compiles.
- Backup: `python3 gym.py backup ~/Backups` or `python3 gym.py backup gs://your-bucket/gym`. PDFs are left out.
- Tests: `uv run tests/test_gym.py`. Browser tests: `uv run playwright install chromium` once, then `uv run tests/test_app.py`. They use an installed Chrome when Chromium is missing.
- `ANTHROPIC_API_KEY` is removed from the agent's environment, so it uses your Claude login. If Claude Code ever makes `--bare` the default for `-p`, that login stops working there; the agent will show an error in the thread.
- Another port: `GYM_PORT=9000 python3 gym.py up`

## Git

Studio files are committed. PDFs, extracted text, snapshots, and your answers and messages (`state/`, `threads/`) stay on this computer; use `backup` for those.

    git add -A && git commit -m "Study session" && git push

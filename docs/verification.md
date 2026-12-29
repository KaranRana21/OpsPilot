# Verification run

Tested with Python 3.12.16, FastAPI 0.141.1, uvicorn 0.52.1, httpx 0.28.1 and Node 24.24.0 in development sandbox. Requirements use compatible ranges; dependency installation from clean internet-connected environment not verified.

- `python -m unittest discover -s tests -v`: 18/18 passed; includes direct ID isolation, analyst gating, concurrent replay, rejection, document/ticket injection, trusted source boundaries, persistence, input limits, tenant-local ranking, four mocked provider contracts.
- `python evaluate.py`: 24/24 authored offline cases, 12 expected actions and 12 expected abstentions; all cited evidence tenant-owned in this set. Benchmark 100 retrieval iterations with 1,000 synthetic filler documents. See generated JSON output for exact latency. Not production or distributed load testing.
- `python tests/http_smoke.py`: passed against a real ephemeral uvicorn server via localhost HTTP; static assets, tenant identity, triage, role denial, approval, sandbox execution, replay, audit, isolation, quarantine.
- `node --check opspilot/static/app.js` and Python compile: passed.
- Browser smoke attempted; packaged browser executable missing (/usr/lib/chromium/chromium and Playwright bundled Chromium absent). Included repeatable script but did not verify rendered layout or click flow. CI workflow is provided, not run remotely.
- Docker image build, external live model calls, deployment, load and independent customer evaluation not verified.

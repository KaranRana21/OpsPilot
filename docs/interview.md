# Explain it without bluffing

## Portfolio bullet (only after studying/running yourself)

Developed OpsPilot, a sandbox incident-triage prototype using FastAPI, SQLite and tenant-local BM25 retrieval, with evidence snapshots, human approval, allowlisted diagnostics and audit events; authored reproducible offline safety cases and tested the approved-execution workflow.

Add verified test counts as **prototype test coverage**, not client outcome metrics. Do not claim production AI deployment, measured customer savings or cloud usage.

## Questions to prepare

1. **Why not just connect a model to server tools?** Explain capability boundaries, deterministic policy, trust level of evidence, and separate approval.
2. **What is BM25?** Discuss saturation, inverse document frequency, document length normalization, and why ranking statistics are scoped to tenant. Show the code.
3. **How do you prevent hallucinations?** You don't prove factual correctness via ID validation; show citation-validation and fallback and propose independent entailment evaluation.
4. **How do you stop duplicate action execution?** Transactional state check, saved result, serialized SQLite write. External calls would require idempotency/outbox/reconciliation.
5. **How would this scale?** PostgreSQL RLS, migration strategy, async worker and event queue, hybrid search, quotas, tracing, provider budgets, controlled rollout.
6. **What could go wrong?** Prompt injection bypass, stale docs, tenant auth bugs, leaked bearer, provider timeout and model drift. Discuss controls and known gaps.
7. **How would FDE discovery change implementation?** Client-approved runbook versions, auth/role mapping, measurable acceptance criteria, shadow pilot and rollback, safe handoff.
8. **What did you personally learn?** Run the evaluation, modify a case, describe a failure and fix it. Implement one improvement yourself; defend tradeoff and show diff. Avoid claiming generated code as unsupervised production ownership.

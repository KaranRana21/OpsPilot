# Forward Deployed Engineering delivery packet

**Fictional engagement exercise, based on common web-operations workflows. Not client work or proof of adoption.**

## Discovery

Customer: multi-tenant managed hosting team with WordPress/PHP services. Personas: incident analyst, on-call approver, service owner, security lead. Existing workflow: ticket comes in, operator searches runbooks, gathers read-only evidence, asks service owner for permission. Delays arise from locating current tenant-specific runbooks and documenting the decision.

Questions before writing integrations:
- Which tickets are high-volume? What constitutes resolution vs triage? How many incidents are eligible for this workflow?
- What is the source of truth for runbooks; who approves updates; how stale can evidence be?
- How do incident IDs map to tenant/service identity? Which sites are contractually segregated?
- Which diagnostics must be read-only? Who authorizes each? Is separate approval mandated? What's an auditable rejection?
- Which data may leave customer's network for model inference? What latency, budget, retention and region constraints exist?
- What is the customer's baseline time-to-triage, escalation rate, runbook precision and false authorization rate?
- Which SSO, role mapping, observability and incident platforms already exist?

## Scope of work (proposed, not signed)

| Phase | Deliverables | Exit criterion |
| --- | --- | --- |
| P0 Discovery | Incident taxonomy, data map, threat model, baseline sample, owner signoff | Agreed scope/blocked actions |
| P1 Vertical slice | This local synthetic demo; retrieval, citation snapshots, state machine, evaluation | Authored tests and reviewer demo pass |
| P2 Customer sandbox | Read-only monitoring adapter, approved docs/SSO, tenant quotas, policy review | Customer-configured nonproduction integration validated |
| P3 Shadow pilot | Proposed diagnoses only; operators compare to normal process | Independent held-out set meets negotiated gates |
| P4 Controlled rollout | Human-approved read-only execution, observability and operational handover | Owner sign-off; rollback tested |

Out of scope: production write operations, restarting production servers, changing DNS, installing plugins, issuing refunds, or self-authorized actions. No data export without written approval.

## Acceptance matrix

Proposed gates, not measured customer achievements:

- Every action requires explicit approval and evidence; zero unauthorized sandbox executions across independent negative cases and concurrency tests.
- No cross-tenant retrieval, direct ID access or audit exposure across test suite; verify database row-level security after migration.
- All citations resolve to source snapshots; human label source support and action suitability on a representative, held-out set. Target >95% citation support and >90% correct triage on agreed representative cases; adjust per actual risk and baseline.
- Track false approvals, unsafe-action proposals and abstention/coverage. No incentives for blindly increasing coverage.
- Target median triage time reduction compared with baseline (e.g. 30%, explicitly proposed only), report confidence/variation and operator feedback.
- Capture request latency p50/p95, provider cost per eligible triage, failure/timeout rate, escalation rate. Actual targets negotiated with operator.
- All generated text is advisory. Human chooses acceptance/rejection. First customer rollout remains non-production, then shadow-only, then constrained diagnostic pilot.

## Rollout, escalation and rollback

Start with one service and tenant; case labels and exception reviews jointly owned by the customer. Disable model summarization immediately on drift (unset provider credentials/model; restart local service), retain deterministic path. Disable execution on unexpected side effects or isolation concerns. Customer owns provider keys and approval authority. Export audited evidence to customer's chosen secure store before operational handover. Document model version, runbook versions, evaluation results and unresolved gaps. Hold review after initial shadow cohort; only expand if gates pass. Keep previous manual workflow usable.

## Interview demonstration

Show a 502 incident, retrieve tenant-scoped cited runbook, ask operator to approve separate read-only action, handle retry, show audit, then demonstrate unfamiliar incident abstention and injected-note quarantine. Discuss the risk that a correctly cited claim may still be false and why policy never delegates authority to model. Explain how real incident workflows informed fixture scenarios without implying real customer deployment.

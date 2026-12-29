# Architecture decisions and threat model

## Request path

```mermaid
flowchart LR
   UI[Browser workspace] --> API[FastAPI + server-side identity]
   API --> DB[(SQLite tenant data)]
   API --> R[Scoped BM25 retrieval]
   R --> DB
   R --> P[Deterministic policy]
   P -->|No trusted evidence| A[Abstention]
   P -->|Allowed evidence/action| M[Optional model summary]
   M --> V[Schema + citation validation]
   V --> Q[Pending proposal]
   A --> DB
   Q --> DB
   H[Approver identity] --> D[Approve or reject]
   D --> DB
   H --> E[Request execution separately]
   E --> T[Transactional fixed synthetic diagnostic]
   T --> DB
```

- **Retrieval:** tokenize and BM25-rank the isolated corpus inside the current tenant. No global term statistics. Implementation optimizes clarity, not millions of documents. Query title/symptoms; require two matched action signals and two matched runbook tokens, plus trusted fixture hint. Untrusted docs can appear as citations on an abstention but cannot authorize tools.
- **Evidence:** store source text snapshot, identifier, BM25 score and matched terms when a proposal is created. Documents cannot mutate from the API. Citation IDs only accepted from the actual retrieved set.
- **LLM gateway:** opt-in summarizer is outside policy. Network output cannot modify action enum, evidence IDs, identity, state or tool arguments. Fallback on malformed/unavailable provider. No secrets in model input; incident/evidence contents may be sensitive in a future customer deployment, so never enable for unapproved data.
- **State machine:** pending → approved/rejected; approved → executed; abstained terminal. Approval and execution separate. `BEGIN IMMEDIATE` locks the SQLite writer; verify state inside transaction and append audit event within same commit. Replays of executed proposal return saved output, preventing duplicate simulated observation records. Repeated triage can create multiple proposals (not deduplicated).
- **Storage:** tenant IDs are set by server-side token mapping, not request body; resource reads and updates scope tenant. Parameterized SQL, closed connections and FK constraints. SQLite WAL, no distributed coordination claims.
- **Tools:** four allowlisted diagnostic functions use fixed synthetic observations; do not access network, filesystem, command shell, client stores or production. They illustrate approval boundaries, not actual infrastructure checking.

## Threats, controls, residual risks

| Threat | Existing control | Residual risk / production requirement |
| --- | --- | --- |
| IDOR / tenant leak | Server identity, scoped SQL, BM25 corpus scoped before rank | Database row-level security, tenant onboarding, integration isolation |
| Prompt injection | Heuristic quarantine, untrusted ingestion cannot authorize, no model tool calls, citation ID validation | Regex bypass possible; adversarial evaluation and entailment required; never treat LLM text as authority |
| Hallucinated citations | Strict returned IDs subset of supplied evidence | Correct IDs don't prove claim truth; human must verify |
| Unauthorized action | Approver role, explicit decision, allowable transition | Real SSO, role policy, distinct human separation, scoped credentials |
| Concurrent retries | Serialized SQLite write, saved result, one audit event | For external side effects use idempotency keys, outbox, reconciliation, transactional counterexamples |
| Audit tampering | No update/delete API; transactionally logged | External immutable audit sink, retention and signed export |
| Browser content injection | Dynamic textContent, CSP, no external scripts | Security review, origin separation for real auth |
| Public demo identity | Server defaults bind localhost in instructions | Never expose demo keys/instance; OIDC and TLS mandatory |
| Resource exhaustion | Body field length limits | Gateway body cap, rate limits, per-tenant quotas, pagination, ingestion queue |
| Stale or poisoned runbook | Fixture trust limited to seeded known docs | Verified provenance, reviewer version approval, expiration, document ACL/revocation |
| Provider data/cost | Opt-in, explicit endpoint, bounded response, timeout | Customer data contract, residency, budget/rate limits, redaction, egress allowlist |

## Tradeoffs

Kept a single deployable service to make reviewer setup reliable. SQLite is chosen for a durable, inspectable local prototype; scale-up requires PostgreSQL and asynchronous processing. Client is framework-free JavaScript and semantic HTML because this project prioritizes AI policy/application boundaries and reproducibility rather than a heavy build chain. Model integration deliberately limits agency: correctness and safety first; unrestricted shell access would be an anti-feature. No claim of security compliance, production uptime, or real customer impact.

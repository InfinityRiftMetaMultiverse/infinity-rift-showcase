# Approval-Gated AI Agent Runner (Temporal + Python + Claude)

**What it does:** runs an LLM-planned sequence of tool calls as a durable Temporal workflow. Low-risk steps (read, search, draft) execute automatically; anything that touches the outside world (send email, update CRM, post publicly, spend money) parks in `WAITING_APPROVAL` until a human sends an `approve` signal bound to the exact step hash. Approvals expire after 24 h, denials stop the run, every transition is written to an append-only audit sink, and each tool execution carries an idempotency key so a retry can never double-send.

**Why Temporal:** workflow state (plan, approvals, audit) survives worker crashes and redeploys; `wait_condition` with a timeout gives free durable timers; signals and queries give an operator UI something real to call. The model never executes side effects — activities do, with retry policies and non-retryable error classes.

**Autonomy matrix** (`AUTONOMY` in `workflows.py`): L3 and below auto-execute, L4+ need a human. Change one dict to retune.

**Files:** `workflows.py` (workflow, activities, matrix) · `test_workflows.py` (3 tests on Temporal's time-skipping test server: approve path, deny path, expiry path) · `worker.py` / `start.py` (stubs to run against `temporal server start-dev`).

```bash
pip install temporalio pytest pytest-asyncio
pytest -q
```

Built by Ethan Paulson · [infinityrift.ai](https://infinityrift.ai) · [LinkedIn](https://www.linkedin.com/in/ethan-paulson-mba/)

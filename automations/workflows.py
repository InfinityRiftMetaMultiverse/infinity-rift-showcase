"""Approval-gated AI agent runner on Temporal.

A long-running workflow that lets an LLM agent plan and execute tool steps, but
pauses on any step whose risk class requires a human, waits for an approval
signal (with expiry), executes exactly once (idempotency keys), and writes an
audit record for every transition. Mirrors an L0–L5 autonomy matrix.

Run:  temporal server start-dev
      python worker.py
      python start.py "Draft and send the weekly dealer digest"
Test: pytest -q
"""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from datetime import timedelta
from typing import Optional

from temporalio import workflow, activity
from temporalio.common import RetryPolicy

# --- Authority matrix -------------------------------------------------------
# L3 and below execute automatically; L4+ require a signed approval.
AUTONOMY = {
    "search": 3, "read_crm": 3, "draft_text": 3, "write_file": 3,
    "send_email": 4, "update_crm": 4, "post_public": 5, "spend_money": 5,
}
AUTO_LIMIT = 3
APPROVAL_TTL = timedelta(hours=24)


@dataclass
class Step:
    tool: str
    args: dict
    idempotency_key: str = ""
    status: str = "PLANNED"      # PLANNED → WAITING_APPROVAL → APPROVED/DENIED → DONE/FAILED/EXPIRED
    result: Optional[str] = None
    approver: Optional[str] = None


@dataclass
class Approval:
    step_hash: str
    approver: str
    decision: str  # "approve" | "deny"


@dataclass
class RunState:
    goal: str
    steps: list[Step] = field(default_factory=list)
    audit: list[dict] = field(default_factory=list)
    paused: bool = False


def step_hash(step: Step) -> str:
    """Hash binds an approval to the exact tool + args; a changed step needs a new approval."""
    return hashlib.sha256(json.dumps({"tool": step.tool, "args": step.args}, sort_keys=True).encode()).hexdigest()[:16]


# --- Activities (side effects live here, never in the workflow) --------------
@activity.defn
async def plan_steps(goal: str) -> list[dict]:
    """Ask the model for a plan as structured JSON. Goal text is untrusted data."""
    # In production: call Claude with a JSON schema; here a deterministic stub keeps tests offline.
    return [
        {"tool": "read_crm", "args": {"segment": "dealers_active"}},
        {"tool": "draft_text", "args": {"template": "weekly_digest"}},
        {"tool": "send_email", "args": {"to": "dealers@example.com", "subject": "Weekly digest"}},
    ]


@activity.defn
async def execute_tool(tool: str, args: dict, idempotency_key: str) -> str:
    """Executes a tool exactly once per idempotency key (dedupe store is the tool adapter's job)."""
    return f"{tool} ok [{idempotency_key}]"


@activity.defn
async def write_audit(record: dict) -> None:
    """Append-only audit sink (DB/Langfuse/S3). No PII in payloads; hashes only."""
    activity.logger.info("AUDIT %s", json.dumps(record, sort_keys=True))


# --- Workflow ----------------------------------------------------------------
@workflow.defn
class AgentRunWorkflow:
    def __init__(self) -> None:
        self.state = RunState(goal="")
        self._approvals: dict[str, Approval] = {}

    @workflow.signal
    def approve(self, approval: Approval) -> None:
        self._approvals[approval.step_hash] = approval

    @workflow.signal
    def pause(self) -> None:
        self.state.paused = True

    @workflow.signal
    def resume(self) -> None:
        self.state.paused = False

    @workflow.query
    def status(self) -> dict:
        return {
            "goal": self.state.goal,
            "paused": self.state.paused,
            "steps": [s.__dict__ for s in self.state.steps],
        }

    async def _audit(self, event: str, step: Optional[Step] = None, **extra) -> None:
        rec = {"event": event, "run": workflow.info().workflow_id, "t": workflow.now().isoformat(), **extra}
        if step:
            rec.update(tool=step.tool, step_hash=step_hash(step), status=step.status)
        self.state.audit.append(rec)
        await workflow.execute_activity(write_audit, rec, start_to_close_timeout=timedelta(seconds=10))

    @workflow.run
    async def run(self, goal: str) -> dict:
        self.state.goal = goal
        plan = await workflow.execute_activity(
            plan_steps, goal, start_to_close_timeout=timedelta(seconds=60),
            retry_policy=RetryPolicy(maximum_attempts=3),
        )
        run_id = workflow.info().workflow_id
        for i, p in enumerate(plan):
            step = Step(tool=p["tool"], args=p["args"], idempotency_key=f"{run_id}:{i}")
            if step.tool not in AUTONOMY:
                step.status = "FAILED"; step.result = "unknown_tool"
                self.state.steps.append(step); await self._audit("REJECTED_UNKNOWN_TOOL", step)
                continue
            self.state.steps.append(step)
            await self._audit("PLANNED", step, level=AUTONOMY[step.tool])

        for step in self.state.steps:
            if step.status == "FAILED":
                continue
            await workflow.wait_condition(lambda: not self.state.paused)
            level = AUTONOMY[step.tool]
            if level > AUTO_LIMIT:
                step.status = "WAITING_APPROVAL"
                await self._audit("WAITING_APPROVAL", step, level=level)
                h = step_hash(step)
                try:
                    await workflow.wait_condition(lambda: h in self._approvals, timeout=APPROVAL_TTL)
                except TimeoutError:
                    step.status = "EXPIRED"; await self._audit("APPROVAL_EXPIRED", step)
                    break
                a = self._approvals[h]
                step.approver = a.approver
                if a.decision != "approve":
                    step.status = "DENIED"; await self._audit("DENIED", step, approver=a.approver)
                    break
                step.status = "APPROVED"; await self._audit("APPROVED", step, approver=a.approver)

            step.result = await workflow.execute_activity(
                execute_tool, args=[step.tool, step.args, step.idempotency_key],
                start_to_close_timeout=timedelta(minutes=5),
                retry_policy=RetryPolicy(maximum_attempts=3, non_retryable_error_types=["NonRetryable"]),
            )
            step.status = "DONE"
            await self._audit("DONE", step)

        return self.status()

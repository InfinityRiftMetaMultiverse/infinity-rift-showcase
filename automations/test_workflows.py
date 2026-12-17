import asyncio
import uuid

import pytest
from temporalio.client import Client
from temporalio.testing import WorkflowEnvironment
from temporalio.worker import Worker

from workflows import AgentRunWorkflow, Approval, execute_tool, plan_steps, step_hash, write_audit, Step


@pytest.mark.asyncio
async def test_high_risk_step_waits_then_runs_on_approval():
    async with await WorkflowEnvironment.start_time_skipping() as env:
        client: Client = env.client
        async with Worker(client, task_queue="agent", workflows=[AgentRunWorkflow],
                          activities=[plan_steps, execute_tool, write_audit]):
            handle = await client.start_workflow(AgentRunWorkflow.run, "weekly digest",
                                                 id=f"run-{uuid.uuid4()}", task_queue="agent")
            # Let L3 steps run and the L4 send_email step park.
            for _ in range(50):
                st = await handle.query(AgentRunWorkflow.status)
                if any(s["status"] == "WAITING_APPROVAL" for s in st["steps"]):
                    break
                await asyncio.sleep(0.05)
            waiting = [s for s in st["steps"] if s["status"] == "WAITING_APPROVAL"]
            assert waiting and waiting[0]["tool"] == "send_email"
            h = step_hash(Step(tool=waiting[0]["tool"], args=waiting[0]["args"]))
            await handle.signal(AgentRunWorkflow.approve, Approval(step_hash=h, approver="ethan", decision="approve"))
            result = await handle.result()
            assert [s["status"] for s in result["steps"]] == ["DONE", "DONE", "DONE"]
            assert result["steps"][2]["approver"] == "ethan"


@pytest.mark.asyncio
async def test_denied_step_stops_run():
    async with await WorkflowEnvironment.start_time_skipping() as env:
        client: Client = env.client
        async with Worker(client, task_queue="agent", workflows=[AgentRunWorkflow],
                          activities=[plan_steps, execute_tool, write_audit]):
            handle = await client.start_workflow(AgentRunWorkflow.run, "weekly digest",
                                                 id=f"run-{uuid.uuid4()}", task_queue="agent")
            for _ in range(50):
                st = await handle.query(AgentRunWorkflow.status)
                if any(s["status"] == "WAITING_APPROVAL" for s in st["steps"]):
                    break
                await asyncio.sleep(0.05)
            s = [s for s in st["steps"] if s["status"] == "WAITING_APPROVAL"][0]
            h = step_hash(Step(tool=s["tool"], args=s["args"]))
            await handle.signal(AgentRunWorkflow.approve, Approval(step_hash=h, approver="ethan", decision="deny"))
            result = await handle.result()
            assert result["steps"][2]["status"] == "DENIED"


@pytest.mark.asyncio
async def test_approval_expires_without_human():
    async with await WorkflowEnvironment.start_time_skipping() as env:
        client: Client = env.client
        async with Worker(client, task_queue="agent", workflows=[AgentRunWorkflow],
                          activities=[plan_steps, execute_tool, write_audit]):
            handle = await client.start_workflow(AgentRunWorkflow.run, "weekly digest",
                                                 id=f"run-{uuid.uuid4()}", task_queue="agent")
            result = await handle.result()  # time-skipping jumps past the 24h TTL
            assert result["steps"][2]["status"] == "EXPIRED"

@pytest.mark.asyncio
async def test_pause_blocks_action_after_approval():
    async with await WorkflowEnvironment.start_time_skipping() as env:
        async with Worker(env.client, task_queue="agent", workflows=[AgentRunWorkflow],
                          activities=[plan_steps, execute_tool, write_audit]):
            h = await env.client.start_workflow(AgentRunWorkflow.run, "weekly digest",
                                                id=f"run-{uuid.uuid4()}", task_queue="agent")
            async def await_step(state):
                for _ in range(100):
                    steps = (await h.query(AgentRunWorkflow.status))["steps"]
                    if steps and steps[-1]["status"] == state:
                        return steps[-1]
                    await asyncio.sleep(0.02)
                raise AssertionError(state)
            item = await await_step("WAITING_APPROVAL")
            await h.signal(AgentRunWorkflow.pause)
            digest = step_hash(Step(tool=item["tool"], args=item["args"]))
            await h.signal(AgentRunWorkflow.approve, Approval(digest,"reviewer","approve"))
            await await_step("APPROVED")
            assert (await h.query(AgentRunWorkflow.status))["paused"]
            await h.signal(AgentRunWorkflow.resume)
            assert (await h.result())["steps"][-1]["status"] == "DONE"

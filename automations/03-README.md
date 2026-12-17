# Approval-gated workflow with Temporal

A deterministic three-step plan reads a fixture, drafts a digest and waits for approval before a simulated email step. The test suite covers approval, denial, timeout and pause. No email, CRM update or payment leaves this example.

## Run

Use Python 3.11 or later. Download the [automation directory](https://github.com/InfinityRiftMetaMultiverse/infinity-rift-showcase/tree/main/automations) and start in that directory.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python -m pytest -q
```

The first run fetches Temporal’s time-skipping test server. Use a local development machine. No cloud account, API keys or persistent worker is required.

## Trust boundary

A signal names the reviewer and binds a decision to a step hash. Production adapters must authenticate that reviewer, verify authorization, deduplicate activity retries using the supplied key and persist audit events separately. The example uses a fixed plan and stubbed actions, with a 24-hour approval window.

Built by Ethan Paulson · [Infinity Rift](https://infinityrift.com/)

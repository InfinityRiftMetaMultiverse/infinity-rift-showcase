# Lead Intake → AI Qualification → GHL CRM (n8n)

**What it does:** accepts a web-form lead by webhook, validates and normalizes it, requires explicit consent, scores it with Claude using a structured-JSON prompt that treats the lead text as untrusted data, upserts the contact into GoHighLevel with score/consent/idempotency custom fields, routes hot leads to a Slack alert and warm leads into a nurture delay, and returns a 200 with the idempotency key. Every external call has timeouts and retries; failures land in a dead-letter record and an ops alert instead of vanishing.

**Why it's built this way**

- Consent is a hard gate, not a tag. No consent → 400, nothing stored.
- Idempotency key = hash(email + day), stored on the contact, so a double-submit never double-routes.
- The LLM output is parsed defensively with a deterministic fallback scorer; the pipeline never drops a lead because a model returned prose instead of JSON.
- The system prompt forbids credit/financing decisions (ECOA boundary) — the model only ranks urgency and fit.
- No secrets in the export: credentials are n8n credential references; location IDs and Slack URLs come from `$env`.
- Dead-letter records carry an email hash, not the email.

**Import:** n8n → Workflows → Import from file → select `lead-qualification-pipeline.n8n.json`. Create two Header Auth credentials (`x-api-key` for Anthropic, `Authorization: Bearer …` for GHL), set `GHL_LOCATION_ID`, `SLACK_WEBHOOK_URL`, `SLACK_OPS_WEBHOOK_URL` as environment variables, activate.

**Test payload**

```json
{"first_name":"Test","last_name":"Lead","email":"test@example.com","phone":"9035550100",
 "budget":"150000","timeline":"within 30 days","land_status":"own land","source":"website",
 "message":"Looking for a 3-bed double-wide","consent":true,
 "consent_text":"I agree to be contacted by SMS/email about my home search."}
```

Built by Ethan Paulson · [infinityrift.com](https://infinityrift.com) · [LinkedIn](https://www.linkedin.com/in/ethan-paulson-mba/)

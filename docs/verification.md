# Verification

Run `npm test` before review and `npm run build` before serving. Verify both a 390 px phone viewport and a desktop with WebGL 2.

| Exercise | Expected behavior |
| --- | --- |
| Guided Rift Run lap | Eight gates clear. Pausing, resuming and takeover work. |
| Idle flight | Shields deplete and restart becomes available. |
| Connector conflict | Export stops until dimensions are valid. |
| Dubai comparison | Restore the city, visit three towers, change time of day, then open a dated source. |
| Labor Hand | Accept a negotiated offer, complete the job and verify the displayed rating. |
| CoolFlow | Select the same slot for two inquiries. Confirm one visit, then try to confirm the other. Expect a conflict and one booking. Reset the shift and return to the CoolFlow card in the gallery. |
| GrantForge | Save and reload, export a CSV, remove the shortlist item, then repeat offline with the snapshot. |

Read the separate automation instructions before importing a workflow. Use a sandbox workspace and fictional contacts. No client credentials are required for the browser exercises.

## Grant search

Run **node api/search.test.cjs** from the repository root. The test replaces the upstream request with synthetic responses and checks pagination after filtering, applicant type, sort order and invalid input. It needs no network or credentials.

On [the live demo](https://grantforge.infinityrift.com/), search for a program by name. Toggle **Match the phrase in the title**. A title match checks the literal phrase in the first 100 returned notices in the chosen order. A broad topic can appear only in descriptions. A zero title count does not rule out relevant programs. Inspect the scan count and try **Search full notices** from an empty result. Counts and deadlines vary with the upstream feed. Always check the agency notice.

The static copy falls back to a dated education snapshot. The live deployment maps the relative search path to the server function in [the search adapter](../api/search.cjs). The public demo does not submit applications.

To test a failed save, block site storage in a temporary browser profile and add a notice. The pending change should remain visible on this page. Restore storage, select **Retry save** and reload to confirm the shortlist persisted.

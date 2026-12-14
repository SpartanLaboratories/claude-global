Work order for job `{{JOB}}` in the publishing lane, `{{LANE}}`, {{AS}}, in your **consider** mode: a part of the landing `{{PARENT}}`, queued when the Triage Officer placed the landing with its parts at the start and run because its `land` listed release candidates (R-10177 (Compound and complex)). The landing's own lane holds its other jobs until you record this one.

The landing's outcome, as its executor recorded it:

{{PARENT_RESULT}}

**What the job is.** The release consideration of R-10128 (What you do), **At a landing**, from the main checkout `{{MAIN}}` at the merge commit: the candidate, the grade, the request's `publish` flag, the namespace's usage from the ledger (this month's `published` events and any `publish-usage` statement, which `desk.js find published` lists) and its deferred queue, under your brief's rule. Record each ledger event the service names (`publish-candidate` first, then `published`, `publish-deferred`, `publish-failed` or `publish-dropped`) with `desk.js append`. A `publish-failed` goes to the Coordinator, for the user (R-149, **What goes to the Coordinator**).

**Its outcome** (R-149, **Each job**). Your full report in your usual shape, headed `# Full report — {{JOB}}`, its status block under `## Status`, its `json:` line `{"result": {"release": {"status": "published" | "deferred" | "failed" | "none", "coordinates": [...], "urls": [...], "reason": "<why, for deferred or failed>"}}}`. {{RECORD}}. It has no reply: the landing's `done` carries `result.release`, sent by its post-merge job.

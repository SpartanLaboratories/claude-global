Work order for job `{{JOB}}` in the lane `unique`, {{AS}}: a request from a session that the desk could route by no rule, `{{FOR}}`, which waits in `unique` under its own id until you place it; its requester has its Received line.

What it is:

{{REQUEST}}

{{BRIEF}}

Class it by the test of R-10177 (Compound and complex), and do what your brief (R-148 (Triage Officer)) says for its class. A request that only needed placing, or the one job of a compound request whose outcome answers its requester, you place under its own id: `node ~/.claude/admin-team/desk/desk.js place '{{FOR}}' --lane <lane> --member <member> [--after <job>,...] --token {{TOKEN}}`, which holds the requester's Accepted line with the lane and place. A compound request's other parts are the team's own requests: queue each with `desk.js enqueue` before the jobs that come after it, `--parent '{{FOR}}'`, with `--reads <job>` for the job whose outcome it reads and `--after` for those it only comes after; then place the request `--after` the parts its own job waits for, and queue the parts that come after it. A complex one you answer with `desk.js reply '{{FOR}}' --state <state>`, sent as it prints it. What the test finds needs the user goes to the Coordinator at once, with `desk.js reply '{{FOR}}' --state needs-user --waiting-on '<what>'` for its requester.

**Its outcome** (R-149, **Each job**). Your full report, headed `# Full report — {{JOB}}`, its status block under `## Status`, its `json:` line `{"class": "compound" | "complex" | "user", "placed": "{{FOR}}" | null, "queued": ["<job>", ...], "replied": ["<id>", ...], "toCoordinator": "<what, or none>"}`. {{RECORD}}; it refuses a `done` while the request still waits unplaced and unanswered. This job has no reply of its own.

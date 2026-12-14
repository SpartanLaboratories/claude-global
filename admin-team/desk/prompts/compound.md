Work order for job `{{JOB}}` in the lane `unique`, {{AS}}: the classing at its start of work whose follow-ups the rules fix, `{{FOR}}`, which waits in `unique` under its own id until you place it; its requester has its Received line.

What it is:

{{REQUEST}}

{{BRIEF}}

Identify it as compound work by the test of R-10177 (Compound and complex), and place it with its parts as regular requests: `node ~/.claude/admin-team/desk/desk.js place '{{FOR}}' --token {{TOKEN}}`, with `--skip <key>,...` for each part the rules exclude from the start (for a landing: `org-work-board` for a repository not on the org work board, R-1242 (Service: dashboards), **Org work board**; `graph` for a repository with no graph, R-1247 (Service: graphify)). It places the work in the lane its row gives, under its own id, and each part in its lane, in the order of their dependencies, the work's own job where its settings put it; it holds the requester's Accepted line, with the lane and place. Run it with `--dry` first to see what it would place. A part whose need or input only an earlier part's outcome gives (a release consideration with no candidate, the boards a merge changed, the paths an edit changed) you place as it is: the desk drops or completes it when that outcome is recorded. Where the test finds the work complex, or needing the user, do what your brief (R-148 (Triage Officer)) says for that class instead, and place nothing.

**Its outcome** (R-149, **Each job**). Your full report, headed `# Full report — {{JOB}}`, its status block under `## Status`, its `json:` line `{"class": "compound" | "complex" | "user", "placed": "{{FOR}}", "queued": ["<job>", ...], "left": ["<part>: <the rule>", ...], "toCoordinator": "<what, or none>"}`. {{RECORD}}; it refuses a `done` while the work still waits unplaced. This job has no reply: the work's own replies are its requester's, from its lanes.

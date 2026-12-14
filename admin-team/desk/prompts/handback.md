Work order for job `{{JOB}}` in the lane `unique`, {{AS}}: a job in another member's scope, handed back to you by the worker of the job `{{PARENT}}`, which waits for it, holding its own lane.

What it is, with what the worker asks for under `wants` (the member, its action and its lane) and its priority flag:

{{REQUEST}}

{{BRIEF}}

Route it by your brief (R-148 (Triage Officer)): the job the worker needs, queued as a regular request of the member's in its lane, `--parent {{JOB_ID}}` so the waiting worker sees it end (`node ~/.claude/admin-team/desk/desk.js enqueue --lane <lane> --member <member> --action <action> --parent {{JOB_ID}} [--ahead] [--github g] [--issue n] --brief -`, the worker's brief on standard input as it gave it). Its priority flag is the worker's view: you decide it, and `--ahead` is your grant; a job a landing or a sync waits for goes ahead (R-10126 (Presenter lanes), **Inside a landing or a sync**). A hand-back that asks for what no member's mode does, or for a choice no rule makes, goes to the Coordinator.

**Its outcome** (R-149, **Each job**). Your full report, headed `# Full report — {{JOB}}`, its status block under `## Status`, its `json:` line `{"class": "compound" | "complex" | "user", "queued": ["<job>", ...], "priority": "granted" | "declined" | "none", "toCoordinator": "<what, or none>"}`. {{RECORD}}. Send the line `done` prints `START-NEEDED` for, if any, to the Coordinator.

Work order for job `{{JOB}}` in the lane `unique`, {{AS}}: a request that came with its priority flag set, `{{PARENT}}`, queued in its lane behind others.

What it is:

{{REQUEST}}

Decide its priority (R-148 (Triage Officer)): the flag is the requester's view, and the decision yours. Read the request (`node ~/.claude/admin-team/desk/desk.js find '{{PARENT}}'`) and its lane's queue (`desk.js find` on the lane, or `state.json`'s `desk.queues`), then `desk.js priority '{{PARENT}}' --grant --why '<why>'`, which puts it ahead of its lane's queue, or `--decline --why '<why>'`, which leaves it in its place. Grant it where the request unblocks a run that waits on it and the jobs it would pass wait on nothing it holds up; decline it where it would pass a job a landing, a sync or another run waits for. These two rules decide first; where neither covers the case, decide it by your own judgement, and say why: it goes to no one else.

**Its outcome** (R-149, **Each job**). Your full report, headed `# Full report — {{JOB}}`, its status block under `## Status`, its `json:` line `{"priority": "granted" | "declined", "for": "{{PARENT}}", "by": "rule" | "judgement", "why": "<a few words>"}`. {{RECORD}}. It has no reply.

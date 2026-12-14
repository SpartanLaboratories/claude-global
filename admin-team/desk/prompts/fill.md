Work order for job `{{JOB}}` in the lane `{{LANE}}`, {{AS}}, in your **plan-board** mode, filling one board: `{{BOARD}}`. One fill runs on a board at a time: you.

The board's folder is `{{FOLDER}}` in the worktree `{{WORKTREE}}` (branch `{{BRANCH}}`); the main checkout is `{{MAIN}}`. The fast path has applied each event below already; what it left is yours. Several events may have folded into this one fill: fill once, onto the latest `plan.json`, for all of them.

{{EVENTS}}

Fill the board through `fill.js` onto the latest `plan.json` (a board the fast path could not lay, you lay with `new.js`), re-embed, check, and regenerate the live repository work board, as the `plan-board` row of the team's brief and your own rules have it. Write nothing but the board's three files and the main checkout's `docs/plans/.live/`; the live board reads the tracker through `gh`, read only. Commit nothing. If the cause of an event's enrichment is one no fill can act on (a template not verified since it changed, say), fill nothing for it and say so. A call the permission system refuses is not retried by another route: stop and report it.

**Its outcome** (R-149, **Each job**). Your full report in your usual shape (R-1181), headed `# Full report — {{JOB}}`, its status block under `## Status`, its `json:` line `{"filled": "<what, in a few words>", "left": "<what you left off and why, or none>", "check": "<result>", "result": {"paths": [...]}, "skillFixes": [...], "issueDefects": [...]}`. {{RECORD}}: it answers every event folded in, and you send each reply it prints. An event it names to raise again (one held for this fill) you do not raise: the Coordinator's next turn does.

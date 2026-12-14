Work order for job `{{JOB}}` in the lane `{{LANE}}`, {{AS}}, in your **state-boards** mode.

The request, verbatim:

{{REQUEST}}

**The team's steps around it** (R-149, **The team's steps**; R-1242, its `state-boards` row): before you start, raise the issue board's `state-boards` step: `node ~/.claude/admin-team/desk/desk.js raise state-boards --github {{GITHUB}} --issue {{ISSUE}} --folder {{FOLDER}} --worktree {{WORKTREE}} --main {{MAIN}} --why '{{JOB}}'`; for a grade-1 run, which has no issue board, raise `seed` in its place (Seeding) and no step after; for a tracking issue's own landing on the route line, raise `seed` with no unit mark into its worktree first, then the step (R-1242, **Seeding**). Just before you record the outcome, raise the step again with `--facts '{"done":true}'`.

**What the job is.** The `state-boards` row of the team's brief (R-1242, its table) and your own rules for the mode: the changed systems' state boards as built, the supersystem and repository state boards, `systems.json`, the README pointer, the template splice, the tracking board re-embed and the repository work board, all stamped with `system/scripts/apply-state.js` as-is at the request's `branch` @ `head`. The worktree is `{{WORKTREE}}`. Commit nothing.

Write nothing outside the worktree's board paths, its README's dashboard pointer and the main checkout's `docs/plans/.live/`. A call the permission system refuses is not retried by another route: stop and report it.

**Its outcome** (R-149, **Each job**). Your full report in your usual shape (R-1181), headed `# Full report — {{JOB}}`, its status block under `## Status`, its `json:` line `{"reply": "done" | "stopped", "result": {"paths": [...], "stamp": "<branch> @ <sha>", "checks": "<result>", "issueDefects": [...], "skillFixes": [...]}, "comment": "<the work's state, in a few words>"}`. {{RECORD}}, and send the reply it prints.

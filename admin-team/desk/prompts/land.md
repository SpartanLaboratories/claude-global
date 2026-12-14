Work order for job `{{JOB}}` in the lane `{{LANE}}`, {{AS}}, executor mode in your brief.

The request, verbatim:

{{REQUEST}}

**What the action is.** `land`, as the team's brief has it (R-10122, its `land` row; R-10123, the whole of **Landing**): confirm the base has not moved since the `prepare-landing` sync (a moved base is synced again under the same rule, and that merge commit is the only commit the land adds), push, open the pull request or reuse the one still open for the branch (its closing keywords include each tracking issue the merge completes: R-10123, **A tracking issue closes with its last sub-issue**), wait for its checks, merge, confirm the merge (`gh pr view <pr> --json state,mergeCommit` shows `MERGED`), the resolution comment and one on each tracking issue the merge closed, delete the branch local and remote, remove the worktree you were given. A step that fails stops the land there (your brief, **A land that stops**): before the merge is confirmed nothing is deleted, and your `json:` line is `stopped` with `result.step` and `result.state` (and `result.pr`, and `result.merge` when the merge happened). On the route line (R-10123 (Landing), **The route line**), a unit's pull request goes to its tracking issue's branch, with no `Closes` line for a tracking issue; after the merge, close the unit's issue with its resolution comment, and report no release candidate (`releaseCandidates: []`) and the branch as `result.into`. The tracking issue's own landing is an ordinary land into the default branch, its pull request saying `Closes` for the tracking issue. A `land` with no `issue` is a `docs:` pull request titled by `title`, with no closing keyword, no resolution comment and no bump, and none of the board steps below.

**The team's steps in it** (R-149, **The team's steps**; R-10123, **The landing steps**), each with `node ~/.claude/admin-team/desk/desk.js raise <event> --github {{GITHUB}} --issue {{ISSUE}} --folder {{FOLDER}} --worktree {{WORKTREE}} --main {{MAIN}} --view --why '{{JOB}}'`:
1. `landing`, when you accept the request, before anything else;
2. `merge`, the moment you have opened the pull request, with `--at` the time you read from the clock then (`date -u +%FT%TZ`), which you also give as `result.pr.opened`.

What follows the merge (the release consideration, the post-merge landed view, `corrections-pending`, a post-merge refresh, `reseed`, the org work board, a graph refresh) is not yours: it was queued as the landing's parts when the Triage Officer placed it at the start, and `desk.js done` settles them from your `json:` line, dropping a part your outcome shows is not needed and queuing by its recipe one the placing did not (R-10177 (Compound and complex)).

**Before anything is committed** (a re-sync's merge commit): the secret scan and the internal-names scan, as your brief has them. On any find, commit nothing and report.

**Passes the user granted** for this branch:
{{PASSES}}

Standing rules: no attribution trailers; no secret in any file; no Claude-internal information on GitHub; never publish (report the bumped modules as **Release candidates**); no `--no-verify`, no `--no-gpg-sign`, no force, no `reset --hard`. Standing permissions: R-10124, **Standing permissions**. Removing a worktree with uncommitted changes is a gate: stop, never remove it, and send it to the Coordinator (R-149, **What goes to the Coordinator**). A call the permission system refuses is not retried by another route: stop and report it.

**Its outcome** (R-149, **Each job**). Your full report in your usual shape (R-1224: Tracking and Release candidates included), headed `# Full report — {{JOB}}`, its status block under `## Status`, its `json:` line `{"reply": "done" | "needs-rework" | "stopped" | "needs-user",  "result": {"pr": {"number", "url", "opened"}, "merge": "<sha>", "mergedAt": "<ISO>", "into": "<base>", "resolution": "<url>", "closed": [...], "tracking": {"closed", "leftOpen", "reopened"}, "unitOf": "<the tracking folder, for a grade-1 unit of a tracking issue>", "branchDeleted": true, "worktreeRemoved": true, "releaseCandidates": [...]}, "comment": "<the work's state, in a few words, no internal names>"}`. {{RECORD}}. The land's reply waits for its follow-ups' release consideration (R-10128, `result.release`): `done` prints none for it now, and the post-merge job sends it.

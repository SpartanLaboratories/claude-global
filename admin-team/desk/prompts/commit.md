Work order for job `{{JOB}}` in the lane `{{LANE}}`, {{AS}}, executor mode in your brief.

The request, verbatim:

{{REQUEST}}

**The team's step before it.** When the request is a run's document-landing commit (its `paths` carry the issue board), raise the board's `document-landing` task done before the scan (R-10123 (Landing), **The landing steps**): `node ~/.claude/admin-team/desk/desk.js raise document --github {{GITHUB}} --issue {{ISSUE}} --folder {{FOLDER}} --worktree {{WORKTREE}} --main {{MAIN}} --facts '{"tasks":[{"id":"document-landing","state":"done"}]}' --why '{{JOB}}'`. A refused raise blocks the commit: commit nothing and record `needs-rework` with `result.unfinished` naming the unfinished tasks (The landing steps). Any other commit has no step of the team's.

**What the action is.** `commit`: commit exactly `paths` on `branch` in `{{WORKTREE}}` and push, as the team's brief has the action (R-10122, its `commit` row) and your guidelines the commit (R-1222).

**Before anything is committed:** the secret scan and the internal-names scan over what you are about to commit, as your brief has them (R-1221, **Internal-names scan**; R-1122 says what the scan reads). **On any find, commit nothing**: report each `file:line` with its text and the list's wording to say instead, or that the list has none. If the scan cannot run (its exit 2), commit nothing and report its message.

**Passes the user granted** for this branch (the scan does not count them, each at the line where its text stands now):
{{PASSES}}

**Leave alone** every file not named in `paths`: commit by the paths named, never with `-a` or `add .`. If the paths show no change against the head, commit nothing and say so.

Standing rules: no attribution trailers; no secret in any file; no Claude-internal information on GitHub; never publish; no `--no-verify`, no `--no-gpg-sign`, no force, no `reset --hard`. Your own scratch files, inside your own scratch folder (R-149, **Each job**), you may write, copy, change in place and delete from the shell; that goes outside no limit and is not reported. Standing permissions: R-10124, **Standing permissions**. Nothing here needs a gate. A call the permission system refuses is not retried by another route: stop and report it.

**Its outcome** (R-149, **Each job**). Your full report in your usual shape (R-1224), headed `# Full report — {{JOB}}`, its status block under `## Status`, its `json:` line the protocol's reply fields (R-1251): `{"reply": "done" | "needs-rework", "result": {"commits": [...], "head": "<sha>", "pushed": true | false, "scan": "<finds or 0>", "finds": [{"file", "line", "text", "sayInstead"}]}, "comment": "<the work's state, or what the status needs said, in a few words, no internal names>"}`. {{RECORD}}, and send the reply it prints.

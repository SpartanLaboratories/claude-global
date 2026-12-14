Work order for job `{{JOB}}` in the lane `{{LANE}}`, {{AS}}, executor mode in your brief.

The request, verbatim:

{{REQUEST}}

**What the action is.** `prepare-landing`, as the team's brief has it (R-10122, its `prepare-landing` row; R-10123, **Synced at `prepare-landing`**): commit what of the change set is not yet committed, sync `branch` with its base (a clean merge proceeds whatever files both touch; on a conflict the team cannot resolve itself, stop with the files named; generated board files and a `CHANGELOG.md` where both sides only added entries are the exceptions R-10127, **Board-file conflicts**, and R-1221, Conflicts at a sync, give), commit the bump the grade calls for (R-116), push. On the route line (R-10123 (Landing), **The route line**; whether the issue is a unit on it you learn from its parent, as that bullet says): a unit's base is its tracking issue's branch, which you first sync with the default branch under the same rule and push, then sync `branch` with it, and you commit no bump; the tracking issue's own landing syncs its branch with the default branch and commits the one bump the branch's change calls for (R-25), a major one for a breaking change. No PR, no boards. A regeneration of board files the sync needs is the presenter's job, in another member's scope: hand it back to the Triage Officer (`desk.js handback '{{JOB}}' --token {{TOKEN}} --member presenter --action regenerate-boards --lane presenter:{{GITHUB}} --priority --brief -`, on stdin the files, the merge commit and the worktree, as R-10127 (Board lanes), **Board-file conflicts**, has the job) and wait for it (`desk.js wait '<the hand-back>'`) before you commit the result (R-10126 (Presenter lanes), **Inside a landing or a sync**).

**Before anything is committed:** the secret scan and the internal-names scan, as your brief has them (R-1221, **Internal-names scan**). On any find, commit nothing and report each `file:line` with its text and the list's wording to say instead, or that the list has none. A scan that cannot run (exit 2) commits nothing.

**Passes the user granted** for this branch:
{{PASSES}}

Standing rules: no attribution trailers; no secret in any file; no Claude-internal information on GitHub; never publish; no `--no-verify`, no `--no-gpg-sign`, no force, no `reset --hard`. Standing permissions: R-10124, **Standing permissions**. A call the permission system refuses is not retried by another route: stop and report it.

**Its outcome** (R-149, **Each job**). Your full report in your usual shape (R-1224: its Head, Versions and Overlap blocks included), headed `# Full report — {{JOB}}`, its status block under `## Status`, its `json:` line the protocol's reply fields (R-1251): `{"reply": "done" | "needs-rework", "result": {"head": "<the code-landing commit>", "versions": ["<module>:<version>", ...], "overlap": [...], "conflicts": [...], "finds": [...]}, "comment": "<the work's state, or what the status needs said, in a few words, no internal names>"}`. A conflict you cannot resolve by the rules named is `needs-rework` with the files, and goes on your `issues:` line for the Triage Officer to class. {{RECORD}}, and send the reply it prints.

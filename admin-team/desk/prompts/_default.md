Work order for job `{{JOB}}` in the lane `{{LANE}}`, {{AS}}. The desk has no template for this action: the request and the team's brief are your whole brief.

The request, verbatim:

{{REQUEST}}

{{BRIEF}}

**What the action is.** The row or the section of the team's brief, `~/.claude/agents/admin-team/GUIDANCE.md`, that names the action or the mode, read in full, with the rules your own brief gives the mode. The worktree, where the action has one: `{{WORKTREE}}`. A request under a temporary grant (`permissionReason`) you match against its section under Temporary permissions (R-10124 (Gates and standing grants), **Matched by the executor**); with no match, record it `rejected` and send it to the Coordinator.

**Passes the user granted** that hold for it:
{{PASSES}}

Standing rules: no attribution trailers; no secret in any file; no Claude-internal information on GitHub; never publish; no `--no-verify`, no `--no-gpg-sign`, no force, no `reset --hard`. Your own scratch files, inside your own scratch folder (R-149, **Each job**), you may write, copy, change in place and delete from the shell; that goes outside no limit and is not reported. Standing permissions: R-10124, **Standing permissions**. A gate goes to the Coordinator (R-149, **What goes to the Coordinator**). A call the permission system refuses is not retried by another route: stop and report it.

**Its outcome** (R-149, **Each job**). Your full report in the shape your brief's report section gives, headed `# Full report — {{JOB}}`, its status block under `## Status`, its `json:` line the protocol's reply fields (R-1251) for a request from a session (`{"reply", "result", "comment"}`, and `"blocks": true` on a `rejected` for a group violation or a missing grant), or those the brief above names for a request of the Coordinator's; work that follows this job in another member's scope that no part queued goes on it as `"followUp": ["<what>", ...]` (R-149, **Work in other lanes**). {{RECORD}}, and send the reply it prints, if any.

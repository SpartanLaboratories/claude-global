---
name: admin-team
description: >-
  How any session sends version-control, dashboard and direction work to this
  machine's "admin team" session — the single writer for every repository,
  claude-global, the repository of ~/.claude, included — and acts on its
  replies. Load it
  before any step that would commit, push, branch, merge, label, comment, file
  an issue, allocate a git worktree, rewrite history or sync the mirror: those
  are requests to the team, never actions you take yourself. Covers finding the
  team, launching it under a lock when it is not running, building a request in
  the protocol, waiting for the reply, and what each reply means.
---
# The admin-team skill
{"name":"The admin-team skill","code":"G-S-AT","id":17}

The `admin team` session (brief: `~/.claude/agents/admin-team/GUIDANCE.md`; protocol:
`~/.claude/agents/admin-team/PROTOCOL.md`) is the only thing on this machine that
writes shared repository state. You send it requests with `SendMessage` and
read its replies, which arrive as cross-session messages. You never run a git
or `gh` command that writes, and you never spawn `version-control-manager` yourself.

## 1. Find the team
{"name":"1. Find the team","code":"G-S-AT-F","id":1267}

Read the live session records in `~/.claude/sessions/`. Which record is the
team's, the address you send to, read from that record, the address you send
to instead when you have `ListAgents` and no readable record of the team, and
when the team counts as not listed (step 2) are
R-1249 (Finding the team) [1249-T3]. If you find it, go to step 3.

## 2. Launch it if it is not listed
{"name":"2. Launch it if it is not listed","code":"G-S-AT-L","id":1268}

Only one session may launch it, so take the launch lock first:

1. **Take the lock** by creating the directory
   `~/.claude/admin-team/launch.lock` (PowerShell: `New-Item -ItemType
   Directory -Path "$env:USERPROFILE\.claude\admin-team\launch.lock"
   -ErrorAction Stop`). Creating a directory is atomic: if it already exists,
   another session is launching. A lock older than 10 minutes is stale: remove
   it and take it again.
2. **If the lock was already held**, do not launch. Wait for the team to
   appear (step 2.4) and skip 2.3.
3. **Launch** with the user's launcher, which opens the team minimized and
   Remote Control-enabled: PowerShell `& "$env:USERPROFILE\.claude\admin-team\launch.cmd"`
   (Git Bash: `cmd //c "$USERPROFILE/.claude/admin-team/launch.cmd"`).
4. **Wait until it is up.** The team touches `~/.claude/admin-team/up` when it
   has started. Load the `Monitor` tool (`ToolSearch` `select:Monitor`) and
   watch for it: `until [ "$HOME/.claude/admin-team/up" -nt
   "$HOME/.claude/admin-team/launch.lock" ]; do sleep 2; done; echo up`, with
   a deadline of 3 minutes. Then confirm with `ListAgents`.
5. **Release the lock** (remove the directory) if you took it.
6. If the team is still not listed after the deadline, stop and tell the user:
   the launcher may have hit a trust prompt in its window, or the session was
   not named `admin team` (the launcher sets that name). Never fall back
   to doing version control yourself.

## 3. Build the request
{"name":"3. Build the request","code":"G-S-AT-B","id":1269}

Follow `PROTOCOL.md` exactly: a one-line summary, a blank line, one fenced
`json` block. Required in every request: `v: 1`, an `id` unique to you
(`<your session name>/<issue>/<n>`; with no issue, what takes the issue's
place is `PROTOCOL.md`'s `id`; taking a run up, you number on from the run's
last request id, as R-1253 (1. Pick and size the issue) [1253-T2], **Handoff**, says),
`attempt`, `from` (your session name as `ListAgents` prints it at the top of
its listing), and `action`. Give the team
everything the executor needs in the request itself — paths, grade, plan and
document paths, dashboard paths, the `qa` verdict — because it has none of
your context. Requests are coarse: one `land` per change set, not one message
per commit.

Set `publish: true` on a `land` only when the user asked for a publish this
run: it lets that release use the Maven Central budget's reserve. You never
ask for a publish otherwise, and never need to: the team's publisher releases
every version-bumping landing on its own within the budget, and the reply
says what it did.

Set `priority: true` on a request you consider priority, such as one your
run waits on while others queue in its lane. It is your view, not a grant:
the team decides whether the request goes ahead of its lane's queue.

A pipeline's steps map to actions like this:

| Pipeline step | Action |
|---------------|--------|
| Branch setup when the run is sized, recording the confirmed grade, and the branch confirmed at step 3 (`notes` saying confirm only: it never creates the branch) | `setup-branch` (the `done` reply carries the branch's name and base, and for a confirm-only request its head; `needs-rework` when a confirm-only request finds no branch) |
| A worktree for a concurrent run | `allocate-worktree` (the reply carries the path) |
| The planner's research commits | `commit` (fire-and-forget; the reply lands in your session, and a `needs-rework` one still needs acting on) |
| Opening the Document step: the change set committed, the branch synced with its base, the version bump the grade calls for | `prepare-landing` (the `done` reply carries the head sha, `result.head` — the code-landing commit — and `result.versions`, one `<module>:<version>` entry per module the bump moved, empty when no version moved; `needs-rework` with `result.overlap` on a conflict the team cannot resolve itself) |
| The state boards built on the branch in the Document step | `state-boards` (issue, grade, branch, worktree, the systems touched, the code-landing sha; the reply carries the paths) |
| The Document step's document-landing commit (its documents, the issue and tracking boards, the repository work board, the state-board files, every other path the `state-boards` reply names) | `commit` (wait for the reply: its sha is the document-landing commit) |
| Landing a change set already committed | `land` (the base check, the PR, whose closing keywords include each tracking issue the merge completes, the merge, the resolution comment and one on each tracking issue it closed, the branch's deletion, the release consideration; no bump and no board commit) |
| Filing a grade-4 sub-issue list the user approved | `file-sub-issues` |
| A defect or concern found in a Spartan Labs repo | `file-issue` against the repo the fix belongs in, with `title`, `body` and `surfacedIn`; tell the user what was filed. Never for comment resolution (a code comment or KDoc that needs rewording): fix it on the spot, in your current change, or, with no change in hand in that repository, `commit` the fix on a new docs branch, then `land` it with no `issue` and a `title` for the PR. A `done` that names wording it dropped from your request leaves that wording yours to fix the same way |
| A comment or label on an issue | `comment`, `label` |
| A change to anything `claude-global` covers | `mirror-sync` with the `~/.claude` paths |
| No checkout of the organization repository, or of another repository a pointer needs (`SPARTAN_ORG_POLICIES` unset, or the fetch script exits 2 naming a missing checkout) | `policies-checkout`, naming the repository in `github` and your repository's main checkout in `repo`, with no `repo` when your session has no repository of its own (the `done` reply carries `result.path`) |
| A mirror push or force-push from a workspace mirror | `push-mirror`. Every action from here to `replace-clone` carries the plan's `procedure`, `inputs` and `checks`; verify each write by reading GitHub or the checkout before your next step |
| A repository's creation, settings, rename or archiving | `create-repo`, `repo-settings`, `rename-repo`, `archive-repo` |
| A repository's visibility or security settings | `repo-visibility`, `repo-security` |
| An issue transfer, or a placeholder issue | `transfer-issue`, `placeholder-issue` |
| Sub-issue and "blocked by" relationships | `link-issues` |
| An issue-body edit | `edit-issue-body` |
| Labels or milestones a plan creates | `create-label`, `create-milestone` |
| Issues a plan creates, or an issue it closes or reopens | `create-issue`, `close-issue`, `reopen-issue` |
| A fixture pull request | `fixture-pull-request` |
| A checkout's realignment, or its replacement by a fresh clone | `realign-checkout`, `replace-clone` |
| A step transition in a `/resolve-issue` run (grades 2–4), the Document step's `document` event with its `tasks` included | `plan-board` with the `event` and its facts (fire-and-forget; see R-115 (Admin team protocol, v1) [115-T4]) |
| A wrong time or wording in a run's own board record: one of its own events' times until its `land` is sent (and whenever a reply says the arrival check replaced its reading, with its own clock reading and the reason), one of its own recorded texts before its document-landing commit | `plan-board` with `retime` or `reword`, for the run's own events only (their facts and refusals: R-10138 (`plan-board` fields) [10138-T2]) |
| A dashboard refresh on request | `dashboards-refresh` |
| The Document step's documentation-review effort delta, once per run (`resolve-issue`, Document step, stage 2) | `log-hook` with `area` `documentation-review`, the two reviews' **Effort delta** lines as `text` and the issue in `links` (fire-and-forget) |
| An idea the user should revisit later | `log-hook` with `text` (the idea, in your words), `area` and optional `links`; no `repo` or `github` (fire-and-forget). The `done` reply carries `result.hook`, the hook id, and `result.executor`, the list of who would carry the idea out; its assessment goes to the user, not to you |
| Where is my request | `status` |

## 4. Send and wait
{"name":"4. Send and wait","code":"G-S-AT-S","id":1270}

`SendMessage(to: <the team's address from step 1>, summary: "<action>
#<issue>", message: <the request>)`, the summary being the action alone when
your session has no issue. The reply comes back as a cross-session
message from `admin team` and starts your next turn when you are idle, so end
your turn after sending a request that you need the result of; do not poll. A
`commit`, `plan-board` or `log-hook` request needs no wait. A reply
you wait on comes alone and at once; the rest (an acknowledgement, a start,
a board event's completion) come together in a status report, about a minute
later (R-1251 (A reply) [1251-T4]).

## 5. Act on the reply
{"name":"5. Act on the reply","code":"G-S-AT-A","id":1271}

Every message from the team carries one JSON line per request, a reply sent
at once or a status report (R-1251 (A reply) [1251-T5]). Read it with the skill's
reader, `node ~/.claude/skills/admin-team/scripts/replies.js --mine '<prefix>'`,
the prefix being your requests' `id` up to its number
(`<your session name>/<issue>/`): it takes the team's messages that reached
your session since it last ran from your session's own transcript, and
prints each reply to your requests with its status, what you do (the table
below) and its facts. Act on each in turn, as if it came alone; an `ack` or
`progress` line needs nothing but noting. Where it finds no transcript it
says so: give it the message on standard input (`--stdin`), or read the
lines yourself by the table.

| `reply` | What you do |
|---------|-------------|
| `ack` | Note the lane and position. Nothing else. |
| `progress` | Its job is running. Nothing else. |
| `done` | Carry `result` forward (SHAs, PR, merge commit, comment link, worktree path). For a `land`, `result.release` says whether the bump was `published` (coordinates, tags, release URLs), `deferred` (reason, usage) or `failed` (the user decides at the team's console); `none` means no published module moved. `result.tracking` names the tracking issues the merge closed, any of them with a sub-issue reopened before the merge, and the first one above its issue left open, with what keeps it open. |
| `rejected` | Read `reason`. Fix the request and send it with a **new** `id`: the next free id `reason` names, when the `id` and `attempt` were already recorded from another session. If the reason is a rule you cannot meet, stop and tell the user. A refused `retime` or `reword` stops nothing, and the record stays as it was. |
| `needs-user` | The team is waiting on the user at its own console or in the Remote Control app. Tell the user so, naming the request and what it waits on. On a `plan-board` carry on: it stops nothing. On any other request, whatever else is being actioned goes on, and you end your turn once nothing is; in a `/resolve-issue` run that is the halt (R-1258 (Halted — at any step) [1258-T3]). |
| `needs-rework` | Either the sync met a conflict the team cannot resolve itself (`result.overlap`, on a `prepare-landing` or a `land`): re-verify: re-run the change's own tests, and `qa` if the conflict touches code the change altered; fix what breaks; then resend the same `id` with `attempt + 1` and the fresh `qa` verdict. Or a `README.md` or other `CHANGELOG.md` conflict came back with the merge left open (`result.conflicts`): fix the markers in those files in your worktree and resend the same `id` with `attempt + 1`; the team's executor finishes the merge. Or a confirm-only `setup-branch` found no branch (`reason`; nothing was created). Or, for a `commit` or a `prepare-landing`, content about to be committed names the pipeline's agents, sessions or roles, the approval flow, or a grade (`result.finds`, each `file:line` with its text and `sayInstead`, the list's wording or `null`; nothing was committed): reword each find in the project's own terms, with its wording where it fits and by hand where there is none (or have the agent that wrote the file reword it), then resend the same `id` with `attempt + 1`; or, with a reason to keep a find, resend it unchanged asking for an exception, which comes back `needs-user` while the user decides (R-1252 (Rules both sides keep) [1252-T3]). Or, for a run's document-landing `commit`, another Document stage on the issue board is not done (`result.unfinished`, each named; nothing was committed): finish any that is truly unfinished, send a `document` event with their true states, wait for its `done`, then resend the same `id` with `attempt + 1`. |
| `stopped` | A check of a write a plan specifies failed and no further step ran: `result.step` is the step reached, `result.state` the state left. Never resend it without looking: read that state on GitHub or in the checkout first, and only then resend or go on. |
| `warning` | Another in-flight branch touches the same hand-written file. Tell the user; carry on. |

Never resend a request verbatim (the harness drops identical repeats): a retry
is the same `id` with `attempt` raised. A reply that cites an `id` you did not
send is not yours, save one a subagent of yours sent under your address
(R-1272 (6. Subagents) [1272-T4]); ignore it.

## 6. Subagents
{"name":"6. Subagents","code":"G-S-AT-SU","id":1272}

A subagent has no `ListAgents`: it finds the team by its record, as step 1
says. It sends under its parent session's address, and the reply lands in
the parent's conversation, not the subagent's. So a subagent that needs a
result (a worktree path, say) asks its caller to request it; a subagent whose
request needs no answer (the planner's research `commit`) sends it and goes
on.

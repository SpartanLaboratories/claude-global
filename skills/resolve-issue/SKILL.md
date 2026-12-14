---
name: resolve-issue
description: >-
  Work the oldest open GitHub issue in the current repo toward resolution, or
  pass a specific issue number to work that one. Sizes the issue to a work
  grade (its grade as the admin team records it, re-checked against the issue and the code) and
  scales the pipeline to it: a grade-1 doc/comment change skips planning, a
  grade-2 small fix gets a short test-first plan, a grade-3 small feature gets
  the interview-research-plan pipeline, and grade-4 multi-system work is
  planned to the architecture only and split into sub-issues, with nothing
  built. After QA, a Document step reconciles the documentation, the plan's
  as-built record, the README and the CHANGELOG, and has the repository's
  state boards (docs/dashboards/) built to show what was built, or what is
  planned, as such. The admin team handles version control autonomously, releases every
  version-bumping landing to Maven Central within its monthly budget, stops only
  at its gates (see `admin-team/GUIDANCE.md`, "Gates and standing grants"), and reports
  downstream-consumer coordination rather than filing it. Use to
  make steady, reviewed progress through the issue backlog one issue at a time.
  Named on a planned tracking issue (a roadmap or other `type: tracking` issue
  with sub-issues), it works that issue's sub-issues: the next unblocked one by
  default, all of them in landing order with `consecutive`, each in a session
  of its own, or every unblocked one at once with `concurrent`. Prompt flags
  given with it answer chosen prompts in advance with their recommendations;
  `--no-implement` pauses it before each pass of the build for the user to
  build it, and it goes on from what it finds built.
argument-hint: "[issue-number] [consecutive|concurrent] [--no-questions] [--no-signoff] [--accept-grade] [--accept-escalation] [--unattended] [--confirm-before-land] [--no-implement] [--confidence-threshold <number|letter>] [--chain <tracking-issue>]"
disable-model-invocation: true
allowed-tools: Bash(gh issue list *), Bash(gh issue view *), Bash(gh pr list *), Bash(gh repo view *), Bash(git status *), Bash(git log *), Bash(git branch *), Bash(git diff *), Bash(gh api graphql *)
---
# The resolve-issue skill
{"name":"The resolve-issue skill","code":"G-S-RI","id":16}

Work **one** GitHub issue toward resolution using the project's agents — or,
named on a planned tracking issue, its sub-issues
(see R-1254 (Tracking issues and run modes) [1254-T1]). Follow the steps in order.
Within a run, wait for each spawned agent to
finish before starting the next. A chain's members are sessions, not agents
of one run: under `concurrent`, several run at once (**Chain members**, in `chains/RULES.md`). All version control runs through the
**`admin team` session**: load the `admin-team` skill and send it requests
(it launches the team if it is not running). The team's executor acts
autonomously except at the team's gates
(see R-10124 (Gates and standing grants) [10124-T3]), which the user confirms at the team's console; a request
waiting on one comes back `needs-user`; a **Maven
publish** is the team's own decision within its monthly budget, never yours
to ask for; a **downstream-consumer issue** is never filed (reported
instead), and **sub-issues** are filed only from a list the user approved,
in advance with `--no-signoff` (see R-1256 (Prompt flags) [1256-T2]) or when asked. You
yourself never commit, push, merge, tag, publish, label, or file/comment on an
issue, and never spawn `version-control-manager`.

**Reference files.** Three sets of rules sit in folders beside this file, under
`~/.claude/skills/resolve-issue/`, and a run reads each one only when it applies, at the point
named here:

- `chains/RULES.md` (Tracking issues and run modes; Chain members): when the target is a tracking
  issue, a mode word is given, or the invocation carries `--chain <n>`. Read it in step 1, once the
  target is known and before it is sized.
- `flags/RULES.md` (Prompt flags): when the invocation carries any prompt flag. Read it in step 1,
  before the step-1 report.
- `board-events/RULES.md` (Plan-board events): at grades 2–4, before the first plan-board fact of
  step 2. A grade-1 run never reads it.

A pointer in this file to one of those sections is answered by that file.

The grades are defined in R-143 (Work grades) [143-T2]. This
skill runs a different pipeline per grade:

| Step | Grade 1 — no impact | Grade 2 — small fix | Grade 3 — small feature | Grade 4 — multi-system |
|------|---------------------|---------------------|-------------------------|------------------------|
| 2. Plan | skipped | `planner` (grade 2, Sonnet) | `planner` (grade 3) | `planner` (grade 4) |
| 3. Branch | confirm the branch | confirm the branch; `branch-cut` | confirm the branch; `branch-cut` | confirm the branch; `branch-cut` |
| 4. Implement | `implementer` from the issue text | `implementer`, test-first | `implementer` | **skipped** |
| 5. QA | `qa grade:1` | `qa grade:2` | `qa grade:3` | **skipped** |
| 6. Document | `admin team`: `prepare-landing` (sync, no bump); documentation review and reconcile; Dokka check; README only; `admin team`: `state-boards` | `admin team`: `prepare-landing` (sync, version bump if any); documentation review and reconcile; Dokka check; `planner` reconciles the plan; README and CHANGELOG; `admin team`: `state-boards` | `admin team`: `prepare-landing` (sync, version bump if any); documentation review and reconcile; Dokka check; `planner` reconciles the plan; README and CHANGELOG; `admin team`: `state-boards` | `admin team`: `prepare-landing` (sync, no bump); architecture and `consequences.md` confirmed final; `admin team`: `state-boards` draws the planned systems |
| 7. Land | `admin team`: `land` | `admin team`: `land` | `admin team`: `land` | `admin team`: `land` (docs PR with `Refs`) then `file-sub-issues` (on the route line, `file-sub-issues` with `into` alone) |

**No internal names in committed content.** Every document and board this run commits (plans,
research, architecture, `consequences.md`, `final-implementation.md`, the issue board) never names
the pipeline's agents, sessions or roles, never refers to the approval flow, and never states a
grade, as R-126 (Internal names — what committed content never names) [126-T21] lists them with
what is fine. That
covers the text you send in `plan-board` facts (`detail`, `open`, `questions`, `reason`), which
lands on the committed issue board. In
every text a `plan-board` fact carries (detail, notes, `waitingOn`, questions and options, open
points, a qa pass's note, remediation stage names, tests), name a test by its set ("the
integration tests", "component tests"), never by a number.
Carry the rule in every brief to an agent that writes a document. Before it sends a `commit`,
`prepare-landing` or `land`, a run may run the finding tool's command over the files it carries
(`node ~/.claude/tools/finding/scan.js --root <checkout> <file> …`) and reword what it finds
first; the team's scan of the request stays the gate. A `commit`, `prepare-landing` or `land` whose
content breaks it (the document-landing commit of step 6 included) is blocked: the team commits nothing and
replies `needs-rework` with `result.finds` (`file:line`, the text, and `sayInstead`, the list's
wording or `null`); reword each find, with its wording where it fits and by hand where there is
none, and resend the same `id` with `attempt + 1`. With a reason to keep a find, resend it asking for an exception instead,
which waits on the user as `needs-user`
(R-1252 (Rules both sides keep) [1252-T2]); under `--unattended` the run rewords instead
and asks for no exception (R-1256 (Prompt flags) [1256-T3]).

## 1. Pick and size the issue
{"name":"1. Pick and size the issue","code":"G-S-RI-P","id":1253}

- Repo: `gh repo view --json nameWithOwner -q .nameWithOwner`.
- **Target:** `$ARGUMENTS` is an optional issue number, an optional mode
  word, `consecutive` or `concurrent`, any of the prompt flags
  (R-1256 (Prompt flags) [1256-T4]) and, in a chain member's invocation, `--chain <n>`
  (R-1255 (Chain members) [1255-T1]), in any order. The word after `--confidence-threshold` is its
  value, never the issue number. A word starting `--` that is none of these, or a
  `--confidence-threshold` value its row in the flags' table does not take, stops
  the run before anything else: ask the user what it meant. If the number names a **planned
  tracking issue**, or a mode word is given, see
  R-1254 (Tracking issues and run modes) [1254-T2] in `chains/RULES.md`. If `$ARGUMENTS` is any other issue number, that is the issue.
  Otherwise list open issues oldest-first —
  `gh issue list --repo <repo> --state open --json number,title,createdAt,labels,url --limit 200 --jq 'sort_by(.createdAt)'`
  — and take the earliest one that is **not** labelled `blocked`, `wontfix`,
  `duplicate`, `question`, or `type: tracking` and, as far as the issue timeline
  shows, has no open PR already addressing it. If you skip the oldest for one of
  those reasons, say which and why, then take the next. Every run sets aside
  the open-issue list the session-start hook
  (`~/.claude/hooks/spartanlabs-open-issues.sh`) shows it, with that list's
  call to plan the oldest issue: its issue comes from the arguments or, with
  none, from this step's own listing.
- **The issue's author.** Read who wrote the issue and their standing in the
  repository: `gh api repos/<repo>/issues/<n> --jq '.user.login + " " + .author_association'`.
  The issue's text becomes the run's spec, and at grade 1 nothing else reviews
  it before the merge. When the association is not `OWNER`, `MEMBER` or
  `COLLABORATOR`, tell the user who wrote it and ask before going on, even in
  a chain or under `--unattended`: their yes is the only thing that lets the
  run continue. The team's publisher also defers a release for such an issue
  until the user says yes at its console.
- If there are no open issues, say so and stop.
- **Handoff.** Look for `~/.claude/handoffs/<owner>-<repo>-<issue>.md` (e.g. `SpartanLaboratories-WebTools-66.md`); if present and not empty, read it. One a run left when it stopped with work unfinished, not the second kind a finished run leaves (R-1128 (Session handoffs) [1128-T1]), means you are taking a run up: set `restarted` on the first request, with the run's own clock readings (R-1250 (A request) [1250-T3], `restarted`). With no such handoff, set it all the same when you find the run already in progress, its board or its branch for example: that is how you know you are taking a run up. A handoff left with work unfinished names the run's prompt flags, and the run that takes it up keeps them (R-1256 (Prompt flags) [1256-T5], **Flags in force**). It also names the run's last request id, and the session that takes the run up numbers its requests on from it; a clash that still arrives comes back `rejected`, naming the next free id, and is resent under it (R-1250 (A request) [1250-T4], `id`). A handoff left at an implementation pause (step 4, **Built by the user**) is one left with work unfinished: the run that takes it up goes on from the pause, as that section says.
- Read the chosen issue in full: `gh issue view <n> --repo <repo> --comments`.
  An issue that is only partly done (an earlier tier/stage landed, more is
  open) still counts — this run's goal is the **next step**, not necessarily
  the whole issue.
- **Follow-ups.** Read every non-empty handoff of the same repository
  (`~/.claude/handoffs/<owner>-<repo>-*.md`), the run's own for what a
  finished run on the issue left in it, and
  the `consequences.md` of every landed sibling (a sub-issue of the issue's
  parent whose work has landed), for the follow-ups they leave open. A
  finished run's handoff holds only what cannot be committed and points at
  its `consequences.md` where it wrote one, which holds the rest (R-1128 (Session handoffs) [1128-T2]).
  List the follow-ups in the report below, each with your recommendation
  whether it falls inside this run; the user says which do, and those go into
  the planner's brief (step 2), or at grade 1, which has no planner, into the
  implementer's (step 4). A grade-1 run can take only a follow-up that is
  itself grade-1 work, which needs no plan (R-143 (Work grades) [143-T11]); every other
  stays open, and you recommend it outside the run.
  An item of a finished run's handoff that this run acts on or records
  durably it clears as R-1128 (Session handoffs) [1128-T3] says.
- **Size it.** Ask the admin team for the issue's recorded grade (a `status`
  request naming the issue; grades are kept in its local state, never on GitHub),
  then re-check it yourself
  against the issue text and the code it names: which files and systems it
  touches, whether it changes executable code at all, public API, persisted or
  shared state, or a wire format, and whether it spans more than one system.
  Settle on a grade with that evidence, one line per point.
- Tell the user the invocation as you parsed it (its issue number, mode word
  and flags, each as given or as absent), the issue number, title, the
  **grade** (the recorded grade and your check), the prompt flags in force
  (or that none is), the follow-ups found, each with your recommendation
  (**Follow-ups**, or that none was), for the user to say which fall inside
  this run, and a one-line statement
  of what you intend to do this run, and **confirm
  before proceeding** — this run creates branches and commits and posts a
  comment (`--unattended` gives that go-ahead in advance: R-1256 (Prompt flags) [1256-T6]). If
  no grade is recorded or your check **disagrees** with it, say
  so plainly with the evidence and ask which grade to use; never pick for the
  user, unless `--accept-grade` answers it (R-1256 (Prompt flags) [1256-T7]). The confirmed
  grade is the run's grade.
- Check `git status` is clean. If it is not, stop and ask the user to settle
  the working tree first; a run taken up at an implementation pause
  (**Handoff**) reads the change the tree holds instead (step 4, **Built by
  the user**).
- **Branch.** Every run, at every grade, creates its topic branch now: send the
  admin team a `setup-branch` request (the `admin-team` skill) with the issue
  reference, the **grade** and the note "set up the branch only, and
  record the confirmed grade if it differs", and carry forward the branch name
  and base its `done` reply reports. A research commit that reaches the team
  before the branch exists still gets one from the team's executor, as a
  backstop.

## Escalation — at any step
{"name":"Escalation — at any step","code":"G-S-RI-E","id":1257}

Any agent may report `ESCALATE — grade`: the work is bigger than its grade (a
grade-1 change needs code, a grade-2 fix changes public API or state, a grade-3
feature needs a second system). When one does, **stop**, relay the evidence and
the grade it proposes, and ask the user. On a new grade, resume from step 2 at
that grade, carrying forward whatever is still valid (the branch, any plan).
Never finish bigger work under a smaller grade, and never re-grade without the
user; `--accept-escalation` is the user's answer in advance (R-1256 (Prompt flags) [1256-T10]).
The same applies to the **diff check** in step 4.

A grade-1 run has no board until it escalates. On resuming at the new grade,
send `sized` first, as step 1 would have at that grade (the folder, the
grade, the baseline and the step the board starts at), with the escalation in
its `detail`, then go on from step 2; the `escalated` event is for a run that
already has a board.

## Halted — at any step
{"name":"Halted — at any step","code":"G-S-RI-H","id":1258}

A run is **halted** when nothing is being actioned. That is the whole test: no
kind of wait (a planner halt, a `qa` stop, a `needs-user` reply) halts a run by
itself.

- One action is being worked on and it waits on the user: nothing is being
  actioned, so the run is halted.
- Several lanes of work run in parallel and one item waits on the user: the
  other lanes are still being actioned, so there is no halt.
- Those lanes come to a stopping point and only the lane waiting on the user
  remains: nothing is being actioned, so the run is halted then.

Send the `halted` event when the run becomes halted, not when the wait begins
(see R-1264 (Plan-board events (grades 2–4, every run)) [1264-T1] in `board-events/RULES.md`).

## 2. Plan — `planner` (grades 2–4)
{"name":"2. Plan — `planner` (grades 2–4)","code":"G-S-RI-PL","id":1259}

**Grade 1 skips this step.** The issue text is the spec.

Spawn `planner` with the repo-qualified issue reference (`<owner>/<repo>#<n>`),
the issue text, the confirmed **grade**, the topic branch step 1 created, and
the follow-ups the user put
inside this run (step 1, **Follow-ups**). For grade 2, pass
`model: "sonnet"`; grades 3 and 4 use the planner's own model. The planner
scales its pipeline to the grade (see R-1226 (Work grades) [1226-T1]) and writes
into the issue's folder under `docs/plans/` (see R-138 (Planning documents) [138-T4]).

A **grade-3 sub-issue of a grade-4 plan** gets the planner's detailed re-pass:
pass the parent issue reference and the path to its `architecture.md`. The
planner re-validates the unit's slice against the code as it is now, including
siblings that have landed, and writes a full implementation plan; steps 3–7
then implement it in the same run as for any grade-3 issue. A re-pass that
finds the parent architecture no longer fits halts with a proposed amendment —
relay it to the user and wait (`--no-signoff` approves it: R-1256 (Prompt flags) [1256-T11]).

At grade 3 the planner opens the plan step's stages on the board itself
(`plan-stage`, R-1264 (Plan-board events (grades 2–4, every run)) [1264-T2]): write, check/accept, write consequences
and report, after a sub-issue's re-pass, which the board opens with the
pass. At grade 4 it opens the architecture step's: write, which the board
opens at `researched`, again for a design sent back or reconsidered, then
check/accept and report; your sign-off opens the last, write consequences.
A halt keeps the stage it falls in. The report is the planner's `COMPLETE` (grade 3)
or `HALT — architecture` (grade 4), your relay of it and any halt it causes;
your `plan-accepted` closes it at grade 3, your `architecture-signed-off` at
grade 4, and `plan-accepted` closes write consequences. At your relay, read
the report's **Plan stages not sent** first: when it lists `report`, send
`plan-stage` `report` yourself, with the detail it gives and the relay's `at`;
then send each other stage it lists as a `late-update`; and only then
`halted`, `architecture-signed-off` or `plan-accepted`, whichever the report
leads to. `architecture-signed-off` and `plan-accepted` each carry a
`detail`: one plain sentence giving the result of the stage each closes. It
lands on the committed board, so "No internal names in committed content"
(above) holds for it. `plan-accepted` also carries the board verdicts block
of the planner's report that leads to it (`verdicts`, R-1264 (Plan-board events (grades 2–4, every run)) [1264-T3]):
the block of its last report, the one returned once the answers to whatever
it put to the user are folded in, so it rests on the plan as accepted. Copy
it as it stands, never editing it, and send no `verdicts` when that report
carries no block.

**`planner` halts and hands work back to you.** Its report leads with one of
these shapes; route on it:

- **`HALT — interview`** — it has questions about the user's intent that must
  be answered before any design happens. Relay the question list to the user
  **verbatim**, with the recommendations attached, and wait. Never answer on
  the user's behalf, and never pick the recommended option to keep things
  moving; a prompt flag that covers the halt is the user's answer given in
  advance (R-1256 (Prompt flags) [1256-T12]). Once the user answers, **resume the same planner** with
  `SendMessage` (its context is intact) carrying the answers — do not spawn a
  fresh `planner`, which would lose the interview and the research.
- **`HALT — research`** — research overturned an answer or raised a new
  decision. Relay it as for the interview and resume the same planner.
- **`HALT — architecture`** (grade 4) — the grand design needs sign-off. Relay
  the architecture document path, the decomposition, the proposed sub-issues,
  the route the architecture states for them, standard or the route line
  (R-1254 (Tracking issues and run modes) [1254-T10], **The route line**), with the
  breaking change that decides it, and any open decisions, sending first
  what its **Plan stages not sent** calls for (above); wait for the user to
  approve it, as proposed or with changes, or to have it reconsidered
  (`--no-signoff`: R-1256 (Prompt flags) [1256-T13]); then
  resume the same planner with `SendMessage`. An approval is the sign-off:
  send `architecture-signed-off` at it, before you resume the planner. A
  design to be reconsidered is no sign-off: send none, and the planner
  redrafts it and returns a new `HALT — architecture`.
- **`ESCALATE — grade`** — see R-1257 (Escalation — at any step) [1257-T2] above.
- **`COMPLETE`** — the plan is drafted (grades 2–3), or the architecture is
  signed off and the sub-issue list is final (grade 4). Continue to step 3.
- **`VERIFIED`** — the report on verifying an existing plan (below): route
  on its verdict as that paragraph says.
- **`RECONCILED`** — the reconcile-plan stage is done (step 6, stage 4).

A halt is not a failure and not a reason to fill in the gap yourself.

Always run this step for the issue at hand, even when a **broader/epic plan**
already exists that covers it as one item among several (e.g. a phase/epic
plan listing issues #46–#50). That parent plan is input for `planner`, not a
substitute for an issue-specific plan — pass it along as context, but still
have `planner` produce a plan for this issue's own scope at this issue's grade.

If instead an **issue-specific plan document already exists** for this exact
issue (its own doc, scoped to just this issue, not a multi-issue epic plan),
do not have `planner` redo the design from scratch. Spawn `planner` to
**verify** the existing draft instead: re-check its factual/codebase claims
against current `master` and sanity-check its design decisions, then report `VERIFIED`
with a verdict (`sound`, `needs edits` or `unsound`) plus any concrete
additions or modifications — not a rewritten plan
document. The verification runs no research and sends no `researched`; the
run's `sized` names `plan` as its next step, and its `detail` says it is
checking the existing plan and names the plan document it is based on (for
example "Checking the existing plan, `plan.md`, against master."): it is the
board's one signal of a verification
(R-1197 (3. Work in progress) [1197-T27], `wip.plan`). Only fall back
to a full replan if verification turns up the draft being unsound or badly
stale.

When this verification pass comes back with recommended additions or
modifications, **relay them to the user and wait for a decision before**
**having anything applied to the plan document.** Do not have `planner` (or
anyone) edit the plan file on the strength of its own recommendation alone —
the user may accept a delta, reject it in favor of an existing convention, or
want it applied differently. Only after the user decides, resume `planner`
to make the agreed edit (`--no-questions` decides in advance: R-1256 (Prompt flags) [1256-T14]).
The `plan-accepted` that follows carries the board verdicts block of the
planner's last report, as for any plan (above).

- If the returned **Considerations** list is non-empty, **stop**: relay it to
  the user and wait (`--no-questions`: R-1256 (Prompt flags) [1256-T15]). Do not guess a design.
  Once the user answers, resume the same planner with `SendMessage` carrying
  the answers, to fold them into the plan, and send `plan-accepted` when it
  returns `COMPLETE` with no Considerations left.
- Otherwise keep the plan document path (grades 2–3), or the architecture
  document path and the approved sub-issue list (grade 4), plus the recommended
  approach.

## 3. Branch — confirm the branch, `branch-cut`
{"name":"3. Branch — confirm the branch, `branch-cut`","code":"G-S-RI-B","id":1260}

Confirm the topic branch step 1 created: send the admin team a
`setup-branch` request with the issue reference, the **grade**, the `branch`
and the note "confirm only", and carry forward the name, base and head its
`done` reply reports. The team records the grade only if it changed since
step 1 (an escalation) and never creates the branch here: a `needs-rework`
reply means the branch does not exist and nothing was created. Then, at grades 2–4, send the `branch-cut` event with the
branch and the plan's stages (R-1264 (Plan-board events (grades 2–4, every run)) [1264-T4] in `board-events/RULES.md`). A run whose branch
already exists still sends `branch-cut` after `plan-accepted`, with its stages.
Under `--no-implement`, step 4 opens with the pause (**Built by the user**).

**Grade 4:** go straight to step 6 (Document): its `prepare-landing` sync (no
bump), the confirmation that the architecture and `consequences.md` are final,
and its `state-boards` stage, which draws the planned systems dashed.

## 4. Implement — `implementer` (grades 1–3)
{"name":"4. Implement — `implementer` (grades 1–3)","code":"G-S-RI-I","id":1261}

- **Grade 1:** spawn `implementer` with the issue text as its spec, the
  follow-ups the user put inside this run (step 1, **Follow-ups**), the work
  grade, and "comment and documentation changes only — no executable line may
  change; if the issue needs one, stop and report `ESCALATE — grade`; commit
  nothing".
- **Grade 2:** spawn `implementer` with the plan document path, the grade,
  and "implement it on the current branch, **test-first**: write the regression
  test, run it and record it failing, then fix; commit nothing".
- **Grade 3:** spawn `implementer` with the plan document path, the grade,
  and "implement it on the current branch; commit nothing".
- **Grades 2–3, a plan with a stage table:** also give `implementer` the fields
  its board events need (R-1153 (Board events (when you run inside a /resolve-issue run)) [1153-T3]).

**Its model and effort.** `implementer`'s file sets Opus at medium effort.
Each time the run spawns it, in this step or a later one, compare the run's
own model and effort with those and pass the higher of each: the run's
`model` where its model is the higher, its `effort` where its effort is.

**Built by the user (`--no-implement`, grades 2 and 3).** The run starts no
implementation pass before the user has built: it pauses first, and spawns
`implementer` only for what the user leaves.

- **When it pauses.** Before the first build, once step 3 has sent
  `branch-cut`; after a re-plan an escalation sends the run back to; before a
  re-pass on a **Not done / blocked** list, once the plan's re-pass has
  settled it; and before each fix pass of step 5, the on-the-spot pass for
  minor fixes and a remediation pass alike. Building what the user left,
  right after the check (below), is the same pass and brings no second
  pause. The Document step's passes change documents and do not pause.
- **The pause.** Write the run's handoff (R-1128 (Session handoffs) [1128-T6]),
  since the session may stop while it waits: the pause, what
  the pass would build, the flags in force, the plan document, the branch,
  its base, any worktree and the run's last request id. Tell the user, in
  the run's session, where to build (the checkout, or the worktree's path),
  what the pass would build
  (the plan's stages, the items the re-passed plan settles, or the review's
  fixes), and that their commits on the branch are theirs to make and are
  read as part of the change. At the first build of a grade-2 fix, add that
  the plan's regression test comes first, and that its failing run before
  the fix, when kept, goes in the word that hands the work back. Send
  `halted` once the run is halted (R-1258 (Halted — at any step) [1258-T1]), with
  `waitingOn` what the pass would build ("the implementation of the plan",
  "the fixes the review asks for"), never the flag. Where a plan re-pass
  gates part of the fixes (step 5), one pause covers them all: the user may
  make the rest at once, and the run tells them when the re-pass has settled
  the others; it is halted once the re-pass ends.
- **Taking it up.** The run takes the work up on the user's word in its own
  session, or as a new run on the issue that reads the handoff (step 1,
  **Handoff**, which sets `restarted`). Either way, send `resumed` with the
  gist of the user's word, clear the handoff, then:
  1. **The check.** Spawn `implementer` with the plan document path, the
     grade, what the pass was to build, the change set as it stands (`git
     diff --merge-base <base-branch> --stat`, the untracked files from `git
     status --porcelain`, and the commits on the branch past its base, `git
     log <base-branch>..HEAD`) and "what the pass was to build is in place in
     whole, in part or not at all: change nothing and send no board event;
     report each stage of the plan's stage table (each file-by-file item,
     where it has none; each fix, at a fix pass) as built, partly built (what
     is in place and what is left) or not started, with `path:line`
     evidence, and each deviation from the plan".
  2. **The record.** For each stage reported built, oldest first, send its
     `late-update` (R-1264 (Plan-board events (grades 2–4, every run)) [1264-T5] in `board-events/RULES.md`): the board draws it done with
     no time. At a fix pass with every fix made, send the event the pass
     would end with, an `implementation-stage` with `remediation`, its fixes
     done. Put each deviation to the user for its reasoning, one halt for
     them all; it carries no recommendation, so it waits under any flag.
  3. **The rest.** Where there is a deviation to log or something left,
     resume the same `implementer` with `SendMessage`: to log each deviation
     in `final-implementation.md`, with the reasoning the user gave, and to
     build the rest of what the pass was to build on what is in place, as the
     grade's brief above says, changing nothing in place save as the plan
     requires, and reporting a clash between the plan and what is in place
     under **Not done / blocked**; at grade 2, with the fix already in place,
     it runs the regression test against the base and records that failing
     run instead (its brief's grade-2 rule for a fix built before its test). It sends the board events of what it builds, as on any
     build.

  Then the rest of this step applies as to any build: a **Not done /
  blocked** list, an escalation, and the diff check over the whole change
  set, the user's part included. At a fix pass, the rest of step 5 applies
  instead.
- **The commit.** Once `implementer` has built what the user left, with no
  **Not done / blocked** list and no escalation, and after the diff check
  (at a fix pass, before the next `qa` pass or step 6), send the admin team
  a `commit` request (the `admin-team` skill) with the issue, the branch,
  the worktree and `paths`, every path of the change set not yet committed
  (the code and tests, what the user left uncommitted, and the plan
  documents), and wait for its `done`. The team scans it as any commit; a
  find is reworded and the request resent. With nothing built after the
  check, nothing is committed here: what is uncommitted rides the next such
  commit, or the code-landing commit (step 6, stage 0).

**Substages laid out during a stage.** The run may add substages to a stage
in the plan's stage table, or nest substages under one of its substages, when
they only lay out work the plan already holds; anything else goes back to
`planner` for a re-pass. Either way it then sends `implementation-stage`
(R-1264 (Plan-board events (grades 2–4, every run)) [1264-T6] in `board-events/RULES.md`).

Then:

- If its report has a **Not done / blocked** list, **stop**: relay it and offer
  the user either one `planner` re-pass to resolve the gap or to hand back as
  is. Do not fill in the missing design yourself.
- If it reports `ESCALATE — grade`, see R-1257 (Escalation — at any step) [1257-T3].
- **Diff check.** Run `git diff --merge-base <base-branch> --stat`, with the
  untracked files from `git status --porcelain`, and read the diff against
  the grade: grade 1 touches only comments, KDoc and Markdown; grade 2 changes
  no public signature, persisted or shared state, or wire format, and stays in
  one component; grade 3 stays inside one system. If the diff crosses its
  grade, **stop and ask the user** with the evidence, as for an escalation
  (`--accept-escalation`: R-1256 (Prompt flags) [1256-T16]).

## 5. QA — `qa` (grades 1–3)
{"name":"5. QA — `qa` (grades 1–3)","code":"G-S-RI-Q","id":1262}

Spawn `qa` with `grade:<N>` over the change set (`git diff --merge-base
<base-branch>` plus untracked files), the plan document path (or, for grade 1,
the issue text) and, for grade 2, the recorded fail-before/pass-after test
run: `implementer`'s or, for a fix the user built (step 4, **Built by the
user**), the one the user gave; for a fix the user
built before its test, the run against the base that `implementer` recorded. QA
gates the **tests and the code** only — the test-inspector and the code-reviewer
(grade 1: the code-reviewer alone, checking that the diff is comments and
documentation only and matches the issue); documentation is reviewed in step 6.
Keep its gate verdict, the test-inspector **Test run** block, the code review,
and the path to the visual test report. At grades 2–3, just before each pass,
this one and every re-run, send the `qa-pass` event with `verdict: "running"`
(R-1264 (Plan-board events (grades 2–4, every run)) [1264-T7] in `board-events/RULES.md`).

- **PASS** -> step 6.
- **CHANGES REQUESTED, every fix minor** — each is easily made and has no
  fallout: a misplaced or misnamed test, a small mechanical code fix that
  changes no behaviour, public API or design. Route on the tags in the
  report's **Severity** section; an untagged finding is `other`. Fix them on
  the spot (a short `implementer` pass), then re-run the change's own tests
  (the test-inspector's run, not a full `qa` pass). If they pass, record what
  was fixed for step 8 and go on to step 6 **without another `qa` pass**; if
  they fail, the fixes were not minor after all: go on as for a remediation
  pass (below), which counts toward the three `qa` passes.
- **CHANGES REQUESTED, otherwise** -> do a remediation pass: `implementer` for a
  code or test gap; `planner` then `implementer` if the plan itself is wrong.
  When the plan re-pass gates only part of the fixes, split them: the fixes
  the re-pass could change wait for it, and the rest go to `implementer` at
  once, beside the re-pass (the board shows both stages current). Judge
  the split each time; when in doubt, a fix waits.
  Then re-run `qa`, without asking the user. **At most three `qa` passes** in
  all, so at most two remediation loops; a pass whose fixes are all minor ends
  the loop as above. If the third pass still fails, stop and hand the user the
  findings, the report path, and the branch as it stands.

Under `--no-implement`, each fix pass, on the spot or a remediation, opens
with the pause and ends with the commit of step 4, **Built by the user**.

## 6. Document (every grade)
{"name":"6. Document (every grade)","code":"G-S-RI-D","id":1263}

Runs after the last `qa` verdict — `PASS`, or `CHANGES REQUESTED` with every
fix minor and fixed on the spot — and at grade 4 straight after step 3. From
its first stage on, only documents change on the branch, and the Dokka
configuration a level-2 documentation finding needs at grades 2–3 (stage 2). Report it on the issue
board with the `document` event (see R-1264 (Plan-board events (grades 2–4, every run)) [1264-T8] in `board-events/RULES.md`): send it when
the step starts and at every stage change, so each stage's state stays current,
with `tasks` giving the id, name and state of every stage the grade and the
repository apply to; a stage they do not, such as the Dokka check where Dokka
is not used, stays out of the list and does not count. The stages, in this
order (the grades that skip one are named on it), which follows the
documentation levels: the inline documentation and the API reference (stages 1
to 3), then the plan documents, README and CHANGELOG (stages 4 and 5), then the
boards (stage 6):

0. **Open — `admin team`: `prepare-landing`.** Send a `prepare-landing` request
   (the `admin-team` skill) with the fields a `land` carries: the issue, the
   **grade**, the branch and worktree, the change set (`paths`), the `qa`
   verdict as the `qa` field of R-1250 (A request) [1250-T5] writes it
   (`NONE` for grade 4), `publish` (true only if the user asked for a publish
   this run). The team's executor commits the change set,
   syncs the branch with its base (a merge, the repository's way), decides
   and commits the version bump the grade calls for (none at grades 1 and 4,
   and none for a unit landing into its tracking issue's branch; a tracking
   issue's own landing commits the one its branch's change calls for:
   R-1254 (Tracking issues and run modes) [1254-T11], **The tracking issue's landing**),
   and replies `done` with the head sha, `result.head` — the **code-landing
   commit** — and `result.versions`, one `<module>:<version>` entry per module
   the bump moved, empty when no version moved. Carry both forward: every
   state board is stamped at the sha, and stage 5 files the CHANGELOG entry
   under the versions.
   **A sync that merged base commits is re-tested.** Note the branch's head
   before you send the request. When the sync merged the base into the branch
   (`git log --merges --format=%H <noted head>..<result.head>` lists a merge),
   re-run the change's own tests on the merged head (the test-inspector's run,
   as for a conflict below) before stage 1, even though the merge had no
   conflict: the `qa` verdict was given before the base's commits were in. A
   failure stops the run: relay the failing tests, the merge and the branch to
   the user, since from here on only documents change on the branch.
   A `needs-rework` reply with `result.overlap` means a conflict the team
   cannot resolve itself, in the files it names: re-verify with the change's
   own tests (the test-inspector's run), and `qa` if the conflict touches
   code the change
   altered, fix what breaks, then resend the same `id` with `attempt + 1` and
   the fresh `qa` verdict. A `needs-rework` reply with `result.conflicts` means
   a `README.md` or `CHANGELOG.md` conflict with the merge left open: fix the
   markers in those files in the worktree and resend the same `id` with
   `attempt + 1`; the team's executor finishes the merge.
   A `done` reply can carry `result.overlap` too: files both the base and
   the branch changed that merged cleanly. That is information, not a
   conflict, and nothing is resent for it.
1. **Documentation review** (grades 1–3). Spawn `documentation-reviewer` over
   the change set (`git diff --merge-base <base-branch>` plus untracked
   files), with no `model` or `effort`: its file sets them. It runs on Haiku
   in two passes over every file, the first at medium effort and the second
   at extra high, each reviewing the inline documentation (documentation
   level 1) before the generated API reference (documentation level 2), and
   reports every finding of either pass, with the **Effort delta** between
   them; keep its report.
2. **Reconcile documentation** (grades 1–3). Spawn `implementer` for a short
   pass that applies the findings to the inline documentation (KDoc, line
   comments), to any document the findings name and, for a level-2 finding,
   to the Dokka configuration it names (grades 2–3), changing **no
   behaviour, API or test**. Grade 1 changes no build file, so at grade 1 a
   finding that needs a Dokka configuration change is an `ESCALATE — grade`
   (**Escalation — at any step**). Then spawn `documentation-reviewer` once more, over the same
   change set (`git diff --merge-base <base-branch>` plus untracked files),
   which now holds the reconcile's edits; it runs its two passes again.
   Findings left after that second review are fixed on the spot (a short
   `implementer` pass, or wording directly) with no further review.
   **The effort delta — `admin team`: `log-hook`.** Once the second review's
   report is in, send the admin team one `log-hook` (fire-and-forget), at
   every grade that runs this stage: `area` `documentation-review`; `text`
   the issue, then each review's **Effort delta** lines as its report gives
   them, the first review's labelled `first review` and the second's `second
   review`; `links` the issue as `owner/repo#n`. Nothing in the run waits on
   it, and nothing in it changes the run.
3. **Dokka check** (grades 1–3, only where the repository applies the
   `org.jetbrains.dokka` plugin in a build file or convention plugin). Run the repository's Dokka task — `dokkaGenerate`
   (or the `dokkaGeneratePublicationHtml` the repository's CI runs) under
   Dokka 2, `dokkaHtml` under Dokka 1. It must complete cleanly: no warnings,
   none about undocumented public API or unresolved KDoc links among them.
   Nothing from it is committed; its output is build output. A failure goes
   back to stage 2, then the check runs again.
4. **Reconcile plan** (grades 2–4). Resume the **same `planner`** with
   `SendMessage` (its context is intact) to reconcile the plan with the build,
   per its "When resumed in the Document step's reconcile-plan stage"
   paragraph: `final-implementation.md` (the state of the build, not the run's
   steps: no qa pass or remediation named in it; every deviation from the plan,
   with its secondary links), `consequences.md` (the known gaps the build leaves open,
   the outcome of the plan's assumptions and follow-ups, the sibling units), the
   earlier plan's `consequences.md` for a fix to earlier work, the parent's link
   line for a sub-issue, the "did not hold in the build" notes in
   `research/README.md`, and every open point this run raised settled — as a
   deviation in `final-implementation.md`, or as a follow-up or known gap in
   `consequences.md`. **No open point is committed open**, whatever raised it.
   The planner returns `RECONCILED`, listing the documents it reconciled
   and where each open point was settled; one it lists as unsettled goes
   back to it before stage 5.
   At **grade 4** the planner wrote `consequences.md` at sign-off; the stage only
   confirms the architecture and `consequences.md` are final.
5. **README and CHANGELOG** (grades 1–3). Spawn `implementer` for a short pass
   from the plan's **Documentation impact** section and the as-built record
   (`final-implementation.md`): the README delta R-135 (READMEs and CHANGELOGs) [135-T5]
   calls for, proportional (none when the change leaves
   the project's external shape as it was), and a CHANGELOG entry in the Keep a
   Changelog layout (`### Added` / `### Changed` / `### Fixed` / `### Removed`
   / `### Deprecated` / `### Security`) — under `## [X.Y.Z] - <date>` when
   `prepare-landing` bumped a version (pass `implementer` the entries of its
   `done` reply's `result.versions`), in a repository whose modules carry
   their own versions under one `## [<artifactId> <version>] - <date>`
   section per published module the bump moved, else under
   `## [Unreleased]`, or, for a unit landing into its tracking issue's
   branch, under
   `## [Unmerged: #<tracking issue>]` (R-135 (READMEs and CHANGELOGs) [135-T6]) — creating
   `CHANGELOG.md` if the repository has none. **Grade 1** updates the README
   only, no CHANGELOG entry.
6. **State boards — `admin team`: `state-boards`.** Send a `state-boards`
   request with the issue, the **grade**, the branch and worktree, the
   systems the change touched and the code-landing sha. The team's presenter
   builds, on the branch: the changed systems' state boards as built, the
   supersystem and repository state boards, `systems.json`, the README's
   dashboard pointer, the template splice, the tracking board re-embed and the
   repository work board, all stamped "as-is at `<branch>` @ `<code-landing
   sha>`"; at grade 4 the planned systems drawn dashed. The team raises the
   issue board's `state-boards` stage itself, also making the commit stage
   (`document-landing`) current, and replies `done` with the paths. At
   **grade 1**, which has no issue board, the team raises no stage: it first
   seeds the repository's pending corrections onto the branch, and the reply's
   paths include them.
   A reply reporting `BLOCKED — system unresolved`: **stop** and ask the user
   which system the work belongs to; resend the same `id` with `attempt + 1`
   and the answer.

Then the **document-landing commit**. First finish any stage that is truly
unfinished (and, under `--confirm-before-land`, halt: R-1256 (Prompt flags) [1256-T17]), then
send the final `document` event, with each stage in its true
state, and wait for its `done` before sending the `commit`: the team commits
nothing while another stage on the issue board is not done (a grade-1 run has
no issue board, so it sends no such event and the check does not apply). Then
send a `commit` request carrying every document the step wrote or changed (the
reconciled plan documents, the README and CHANGELOG), any Dokka configuration
stage 2 changed, the issue's board files,
its tracking board's, the repository work board, the state-board files and
every other path the `state-boards` reply names (at grade 1, the boards seeded
onto the branch); the executor splits them per its guidelines, `docs:` type, and the Dokka
configuration as its own `build:` commit. Its `done` reply's
sha is the **document-landing commit**. The team closes the board's commit stage
before it commits; send no `document` event after the `commit` request, because
it would dirty the worktree, save the one the reply below calls for. A
`needs-rework` with `result.unfinished` means another stage on the board is not
done, naming each, and nothing was committed: finish any that is truly
unfinished, send a `document` event with their true states, wait for its
`done`, then resend the same `id` with `attempt + 1`. A
`needs-rework` with `result.finds` means a file names the pipeline or a work
grade: reword each `file:line`, with its `sayInstead` where it fits and by hand
where it is `null` (or have the agent that wrote it reword it), and resend the
same `id` with `attempt + 1`. Then step 7.

The presenter is not a pipeline step: it runs as a service of the `admin team`
session, building the state boards on the run's `state-boards` request (stage 6)
and keeping the **issue board** true from the `plan-board` events you send at
each step transition (see R-1264 (Plan-board events (grades 2–4, every run)) [1264-T9] in `board-events/RULES.md`).

## 7. Land it — `admin team`: `land`
{"name":"7. Land it — `admin team`: `land`","code":"G-S-RI-L","id":1265}

Under `--confirm-before-land`, the run has already halted once before the
document-landing commit (R-1256 (Prompt flags) [1256-T18]). The change set is already committed: the code-landing commit (step 6, stage 0)
and the document-landing commit (end of step 6). Send the admin team a `land`
request with the issue, the **grade**, the branch and worktree, the change set
(`paths`, as for `prepare-landing`), the code-landing sha (`head`), the `qa` verdict as for `prepare-landing` (step 6,
stage 0), the plan or architecture document, every `.md` file created or
updated this run (for the resolution comment's links), and `publish: true`
only if **the user asked for a
publish this run** (it lets the release use the budget's reserve; every
version-bumping landing is considered for release regardless). The team:
checks the base has not moved since the `prepare-landing` sync (if it has, it
re-syncs; `needs-rework` on a conflict it cannot resolve itself); opens the PR, whose closing
keywords also close the issue's tracking issue when this landing closes the last of its
open sub-issues, and each tracking issue above it that closes in turn
(R-1254 (Tracking issues and run modes) [1254-T5], **The end of a chain**; `result.tracking`); waits for the PR's
checks to pass; merges; posts the
**issue-resolution comment** (steps taken + links to any plan/design docs); deletes the branch and any worktree
it allocated; considers the release — its publisher releases a moved
published-module version to Maven Central when the monthly budget allows
(`result.release.status` in the reply: `published`, `deferred`, `failed` or `none`);
and shows the landed state in the live view. No board commit and no version
bump happen in the land. Wait for the reply: a `needs-rework` means
a conflict the team cannot resolve itself — re-verify and resend the same
`id` with
`attempt + 1` (with `result.conflicts`, fix the markers as in step 6, stage 0).
A `needs-rework` with `result.checks` means a check on the pull request
failed and nothing was merged: treat each failed check as a qa finding, fix it
with a `implementer` pass, have the team commit the fix (a `commit` request),
run `qa` again, then resend the `land` with the same `id` and `attempt + 1`;
a `needs-user` means a gate is waiting on the user at the team's console.
A `stopped` means a step of the land failed: without `result.merge` nothing was
merged or deleted, so look at `result.state` and resend the `land` with the
same `id` and `attempt + 1` (it reuses the open pull request); with
`result.merge` the merge happened and the team's follow-ups run, so finish
only what `result.step` names was left (a comment, a deletion) and say so in
step 8.
A clean re-sync inside the `land` merges new base commits with no re-test (the
team never runs a change's tests). The `land` waits for the pull request's
checks before it merges, and they are then the only test of the merged
result, so say so in step 8 when the reply reports a re-sync, and say when
the reply reports that no check ran.

**Grade 4** lands the planning documents only: a `docs:` PR that says
`Refs #<n>` — never `Closes` — and no version bump. After the `done` reply,
send a `file-sub-issues` request with the **user-approved** list and
`approval`: `sign-off`, or `no-signoff` when the flag approved it: the team
files each as a sub-issue of this issue, records its proposed grade in its own state (never on GitHub), and
its landing-order dependencies as *blocked by* links, labels this issue
`type: tracking`, and adds a comment listing the sub-issues. The issue stays
open until the landing of its last sub-issue closes it
(R-1254 (Tracking issues and run modes) [1254-T6], **The end of a chain**). If the user has not approved the list,
neither at the sign-off nor in advance with `--no-signoff` (R-1256 (Prompt flags) [1256-T19]),
send nothing and the list goes back to the user.

**On the route line**, the route the user approved with the list
(R-1254 (Tracking issues and run modes) [1254-T12], **The route line**), the plan does
not land: its documents are committed on this run's branch (step 6), and the
run sends `file-sub-issues` with `into` in place of the `land`: the tracking
issue's branch, `feat/issue-<n>-<slug>`, `<slug>` the one in this run's
branch name, which the team cuts from this branch's head before it files the
list, then deleting this branch (R-10123 (Landing) [10123-T21], **The route line**). The
approval that files the list puts its units on that route. Its units then run
as any sub-issue does; the team cuts each from that branch and lands it
there, the last included, and the tracking issue's own landing takes the
branch into the default branch
(R-1254 (Tracking issues and run modes) [1254-T13], **The tracking issue's landing**).

- Relay the `done` reply's **result** as-is.
- Surface a `needs-user` reply to the user: a gate waits at the team's
  console.
- A `done` reply whose `result.release.status` is `failed` has landed the
  change; only the publish failed. Tell the user, with the reply's reason,
  that the team asks at its console whether to retry or drop it; the run
  sends nothing more about it.
- Any downstream-consumer coordination the executor flagged rather than filed
  is in the result.
- Do not re-run or second-guess the team's completed steps.
- **An upstream defect.** The land files no issue. When the work exposed a
  defect in a repository this project depends on (upstream), send the admin
  team a `file-issue` request after the `done` reply: `github`, the
  repository the fix belongs in; `title` and `body`, the problem and a
  proposed fix; `surfacedIn`, this repository and issue (`owner/repo#n`).
  Its `done` carries `result.issue` and `result.filed` (`false` when an open
  issue already covers it). A defect in a downstream consumer is never filed
  (step 8).

## 8. Report
{"name":"8. Report","code":"G-S-RI-R","id":1266}

- The issue, its **grade**, and whether it is now **resolved**, a **step
  taken** (with what remains), or — grade 4 — **planned**, with the sub-issues
  filed and their grades.
- For a sub-issue, the tracking issues its landing closed (`result.tracking`),
  or none.
- The plan or architecture document and any other `.md` files, with their
  merged links.
- Under `--no-implement`, what each implementation check found (each stage
  or fix built, partly built or not started) and what the run built after it.
- The `qa` verdict, the code review's verdict, and the visual test-report path.
- The documentation review's final verdict, the Dokka check's result where it
  ran, and the README and CHANGELOG changes (or that none was needed).
- The code-landing and document-landing commits, by sha.
- The dashboards `presenter` created or updated, with their merged links, and
  anything it reported as not shown.
- The commits / PR / merge / issue comment that landed, by reference, and any
  upstream issue the run's `file-issue` filed, or the open one it found
  (`result.issue`, `result.filed`).
- The release outcome from `result.release`: published (coordinates, tags,
  release URLs), deferred (reason and the month's usage), failed, or none.
- Anything handed back to the user: `implementer` blockers, escalations,
  unresolved planner open decisions, a failed publish waiting on the user's
  retry or drop at the admin team's console, and any downstream-consumer
  coordination the land's result flagged.
- Every board correction a subagent sent that the team refused after that
  agent had finished, with the agent its `id` names and the team's reason:
  its record stands as it was
  (R-1264 (Plan-board events (grades 2–4, every run)) [1264-T11], **Correcting your own record**).
- The **decisions taken by default** under the run's prompt flags, each as
  R-1256 (Prompt flags) [1256-T20] lists it, its readings included, or that none was taken. They stay in this report:
  never on a board or in a document.
- If the work exposed a defect in a repo that *consumes* the project (downstream),
  report it as coordination — do not file it: `file-issue` files upstream
  only (step 7).

A run that finishes (resolved, a step taken, or planned) leaves a handoff,
`~/.claude/handoffs/<owner>-<repo>-<issue>.md`, only when something it leaves
cannot be committed: the second kind R-1128 (Session handoffs) [1128-T7]
describes, holding only that and pointing at the run's
`consequences.md`, where every follow-up that can be committed is, when it
wrote one.

Do not start a second issue. One issue per `/resolve-issue` — except in the
`consecutive` and `concurrent` modes above, which work every sub-issue of one
planned tracking issue (each in a member of its own).

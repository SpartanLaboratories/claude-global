# Resolve-issue — tracking issues and chains
{"name":"Resolve-issue — tracking issues and chains","code":"G-S-RI-CH","id":36}

These rules apply when `/resolve-issue` is named on a tracking issue, given a mode word (`consecutive` or
`concurrent`), or invoked as a chain member with `--chain <n>`. A run on a single issue never reads
them. The steps they refer to are in the skill's `SKILL.md`.

## Tracking issues and run modes
{"name":"Tracking issues and run modes","code":"G-S-RI-CH-T","id":1254}

A **planned tracking issue** is an open issue labelled `type: tracking` (a
roadmap or a grade-4 plan) that has open sub-issues. A tracking issue with no
sub-issues yet is not planned: work it as an ordinary issue, at its grade.

- **Order.** The landing order comes from the sub-issues' *blocked by* links;
  ties keep the order of the tracking issue's sub-issue list. A sub-issue is
  **unblocked** when every issue blocking it is closed. Read both from
  the GraphQL `subIssues` and `blockedBy` connections, which `gh issue view
  --json` does not offer, in one call:
  `gh api graphql -f query='query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){issue(number:$n){subIssues(first:100){nodes{number state blockedBy(first:50){nodes{number state}}}}}}}' -f o=<owner> -f r=<repo> -F n=<n>`.
- **`/resolve-issue <n>`** on a planned tracking issue: run steps 1–8 on its
  **next** unblocked sub-issue in landing order — one sub-issue, one run.
- **`/resolve-issue <n> consecutive`**: run steps 1–8 on every open sub-issue in
  landing order, one after another, each in a session of its own
  (R-1255 (Chain members) [1255-T2]). Each lands before the next one starts.
- **`/resolve-issue <n> concurrent`**: start steps 1–8 at once on every open,
  unblocked sub-issue. Whenever one lands, start every sub-issue it unblocked.
  Keep going until every sub-issue is done, and then, on the route line,
  through the tracking issue's landing (**The tracking issue's landing**).
- **A mode word with no number** takes the oldest open planned tracking issue.
- **Nested plans.** A sub-issue that is itself a planned tracking issue is
  expanded into its own sub-issues, in the same mode, by the session that
  holds the chain. A sub-issue that turns out to be grade 4 is planned as
  usual; once the user approves its sub-issues (or `--no-signoff` does) and
  they are filed, they take its place in the chain (the chain session finds them when it next reads the order).
- **The end of a chain.** The landing of a tracking issue's last open
  sub-issue closes it: the admin team's `land` gives that landing's pull
  request a closing keyword for the tracking issue beside the issue's own,
  and one for each tracking issue above it that the same merge leaves with
  every sub-issue closed, so a nested plan's last landing also closes the
  plan it is a unit of when nothing else of that plan is open (step 7). A
  sub-issue still open keeps its tracking issue open, whether or not it is
  a unit of the plan, and the land's reply names it. On the route line the
  last unit's landing closes no tracking issue: the tracking issue's own
  landing does (**The tracking issue's landing**).
- **The route line.** A plan whose units, landed one by one on the default
  branch, would leave it in a breaking intermediate state takes the route
  line: its units land into the tracking issue's branch, which merges into
  the default branch at the tracking issue's own landing once they all have
  (**The tracking issue's landing**, below), so the default branch never
  holds a break half made and nothing half made is released. A breaking
  intermediate state is a landed unit's change to a published API that forces
  a major version (R-150 (Versioning) [150-T10]) while later units are still to land,
  even when that break is complete in itself; an internal change, or one to
  an Experimental seam, is none. The architecture states which route its
  units take (step 2, `HALT — architecture`), and on the route line plans the
  final review of their combined change as a unit of its own; the user
  approves the route with the sub-issue list, at the sign-off or in advance
  with `--no-signoff`. Step 7 hands the list to the admin team with `into`,
  the tracking issue's branch, `feat/issue-<n>-<slug>`, which the team cuts
  from the head of the plan's branch, the plan's documents committed on it,
  and then deletes the plan's branch. Every other plan takes the standard
  route: the plan lands, and each unit lands on the default branch.
- **A break found mid-run.** The route line is a safety, not a permission. A
  unit's run on the standard route that finds, once one unit or more has
  landed, that its own change or a later unit's would leave the default
  branch in a breaking intermediate state moves the units still open onto
  the route line on its own, before its `prepare-landing`, asking no
  approval, and tells the user: it sends the admin team a `setup-branch` for
  the tracking issue with `into`, the tracking issue's branch,
  `feat/issue-<n>-<slug>`, to cut from the default branch as it then stands,
  and amends the plan to say so. Every unit still open lands into that branch
  from then on, this one included, and the amendment lands with this unit.
  The units already landed stay on the default branch.
- **Publishing on the route line.** Nothing is published from the tracking
  issue's branch: a unit's landing into it is no release candidate. The
  tracking issue's own landing, which merges the branch into the default
  branch, is the release candidate for every version the branch moved,
  considered as any landing's is (R-1243 (Service: publishing) [1243-T5]).
- **The tracking issue's landing.** On the route line every unit, the last
  included, lands into the tracking issue's branch, and the branch reaches
  the default branch in a landing of the tracking issue's own, once no unit
  is left open: a run of its own on the tracking issue, which
  `/resolve-issue <n>` on a tracking issue on the route line with no open
  sub-issue starts, and which a chain starts last, as a member, under either
  mode, once every sub-issue has landed (R-1255 (Chain members) [1255-T3], "When a
  member ends"). It runs on that branch, and only these steps:
  - step 1 as any run, save the `sized` event (its board is the tracking
    board, already laid) and its **Branch** (the branch exists);
  - step 3's confirm-only `setup-branch` on the branch;
  - step 6: `prepare-landing`, whose sync of the branch with the default
    branch is the landing's only check (the final review is a unit's, landed
    into the branch before it), and which commits the one bump the branch's
    change calls for (R-150 (Versioning) [150-T11]), a major one for a breaking change,
    the units landed into the branch having bumped nothing; README and
    CHANGELOG for the release, the units' entries under
    `## [Unmerged: #<n>]` renamed to that version's heading,
    `## [X.Y.Z] - <date>`, or, in a repository whose modules carry their own
    versions, filed under the sections of the module versions the bump sets
    (R-135 (READMEs and CHANGELOGs) [135-T7]); and
    `state-boards`, the systems drawn as released, each stage reported on the
    tracking board with `document`;
  - step 7: a `land` into the default branch whose pull request says `Closes`
    for the tracking issue, and for each tracking issue above it the merge
    completes, and whose release consideration takes every version the
    branch moved (R-1243 (Service: publishing) [1243-T6]);
  - step 8.

  A finding the landing meets that is fixed on the spot is fixed in it; any
  other finding, and a conflict at its sync the team cannot resolve, goes to
  the user, and its fix is a unit of its own, filed under the tracking issue
  and landed into the branch first.
- **Flags.** The prompt flags given apply to every run in the chain, nested
  plans and the sub-issues filed into it included (R-1256 (Prompt flags) [1256-T8]); each
  member is started with them.
- **Isolation.** `consecutive` works in the main checkout, one sub-issue at a
  time: each member runs there, and the chain session changes nothing in the
  checkout while one runs. `concurrent` gives each in-flight sub-issue its
  own git worktree: its member's first request, `allocate-worktree`, to the
  admin team, whose
  reply carries the path (a short one — Windows' 260-character path limit
  breaks deep repos under long paths), passed as the repo to every agent of
  that run. The team removes the worktree once the run lands.
- **Landing one at a time** is the admin team's job: its lane lands one
  change set at a time, brings each branch up to date with its base (the
  default branch; on the route line, the tracking issue's branch, which it
  first brings up to date with the default branch) when the
  run's Document step opens (`prepare-landing`), and checks the base has not
  moved again before each merge. The state boards and README are brought up to
  date on the branch in the Document step, not inside the land. A
  `needs-rework` reply means a conflict at the sync the team cannot resolve
  itself, or its
  content names the pipeline or a grade: re-verify or reword per the
  skill and resend.
- **Halts.** When one run waits on the user, only what depends on it waits.
  `consecutive` waits at that sub-issue, whose member asks the user in its
  own session, in the app or over Remote Control; `concurrent` keeps running
  every member that does not depend on it and starts nothing it blocks
  until it lands; each member asks its questions in its own session, as
  under `consecutive`, saying which sub-issue it is for.
- **Per sub-issue,** steps 1–8 apply unchanged, including the grade re-check:
  a recorded grade the check disagrees with is still the user's call, unless
  `--accept-grade` answers it. Invoking a mode
  is the user's go-ahead for every run in the chain, so no per-issue
  "shall I proceed"; a member takes it from its `--chain`.
- **Report** each sub-issue's step 8 as it lands (the member's, from its result
  file). When the chain ends or everything left is
  waiting on the user, add a chain summary: what landed, what is in flight,
  what waits and on what, what remains, whether the tracking issue closed
  (or which sub-issues keep it open: **The end of a chain**), the decisions
  taken by default in each run (R-1256 (Prompt flags) [1256-T9]) and any member whose stop was
  refused, or that the app started and the user has not archived, with its
  id, for the user to stop or archive.

## Chain members
{"name":"Chain members","code":"G-S-RI-CH-C","id":1255}

Under `consecutive` and `concurrent`, the session the user invoked holds the
chain and runs no sub-issue itself, so its context keeps the order and the members' reports,
never a run's work. Each sub-issue runs in a **member**: a session of its
own, started for it in the main checkout, that runs steps 1–8 on it alone.
Under `concurrent`, several members run at once, each in the worktree it
allocates (**Isolation**).

- **The chain folder** is `docs/plans/.live/chain/<n>/` in the main checkout,
  `<n>` the tracking issue. Before it writes there, the chain session checks
  that git ignores it (`git check-ignore -q docs/plans/.live/chain`) and, if
  not, adds the line `docs/plans/.live/` to `.git/info/exclude`, as the admin
  team does for its live view. At the chain's start it writes `chain.md`
  there: the mode, the prompt flags in force, and one line per member as it
  starts one (the sub-issue, the member's session name and its id).
- **Starting a member.** For the next open, unblocked sub-issue in landing
  order (under `concurrent`, for every open, unblocked sub-issue with no
  member yet, at the chain's start and after each landing), once `git
  status` is clean in the main checkout, start the member as a linked session of
  the desktop app, nested under the chain session in its sidebar, with the
  app's session tool `mcp__ccd_session__start_session`: `initiation`
  `user_asked`, `context` `fresh`, `use_worktree` false (the main checkout),
  the member's session name `<owner>-<repo>-<sub-issue>` (its handoff key,
  R-1128 (Session handoffs) [1128-T4]) as its `title`, the
  `prompt` `/resolve-issue <sub-issue> --chain <n> <flags>` with the chain's
  flags, and a `background` naming the chain on `<n>` it is a member of. The
  member's id is the `local_…` session id the tool returns.
- **Where the app's session tool is not available** (a chain run from a
  terminal or over Remote Control), run the member launcher instead from the
  main checkout with the member's session name, the sub-issue,
  the tracking issue and the chain's flags as one argument, empty when none is
  in force. Git Bash: `cmd //c "$USERPROFILE/.claude/skills/resolve-issue/launch-member.cmd"
  <name> <sub-issue> <n> "<flags>"`. It starts the member with `claude --bg`,
  with no window and Remote Control-enabled, running `/resolve-issue
  <sub-issue> --chain <n> <flags>`, and prints `backgrounded · <id> · <name>`.
  The member's id is that line's `<id>`; without the line, it is the
  `jobId` in the member's record in `~/.claude/sessions/` (the one whose
  `name` is the member's), or the `id` of its entry in `claude agents --json`.
  If that launch is refused, stop the chain and show the user the command.
- **A member** is a run invoked with `--chain <n>`. Before anything else it
  checks that its issue is an open sub-issue of `<n>`, or `<n>` itself for the
  tracking issue's landing (R-1254 (Tracking issues and run modes) [1254-T14],
  **The tracking issue's landing**), and that the chain folder
  holds `chain.md`; if either fails, it stops and asks the user. Otherwise it
  runs steps 1–8 on its issue as any run does (under `concurrent`, after its
  `allocate-worktree` request, in the worktree the reply names:
  **Isolation**), with the invocation as its
  step-1 go-ahead ("Per sub-issue"), and does nothing else: it expands no
  nested plan, starts no other issue, and sets aside the session-start
  hook's open-issue list as every run does (step 1, **Target**). A wait it
  makes in a Bash command stops at the Bash tool's 10 minutes, so a longer one is a loop of
  waits of at most 10 minutes, each armed again until what it waits for
  arrives. At step 8 it writes its report to `<sub-issue>.md` in the chain
  folder and then, as that file's last line, `ended: landed`, `ended: planned`
  (grade 4, its sub-issues filed) or `ended: stopped` (handed back to the user,
  or abandoned), with a reason in a few words. That line is the last thing it
  does, after its handoff when it stops with work unfinished
  (R-1128 (Session handoffs) [1128-T5]): the chain session ends it once it
  reads the line ("When a member ends").
- **Waiting.** The chain session waits for that line, one wait per running
  member, with the `Monitor` tool
  (loaded with `ToolSearch` `select:Monitor`, as the `admin-team` skill
  loads it): `until grep -q '^ended:'
  "docs/plans/.live/chain/<n>/<sub-issue>.md" 2>/dev/null; do sleep 15; done;
  echo ended`, with a deadline of 30 minutes, armed again after each one as
  below; never
  a Bash `sleep`, which the Bash tool stops at 10 minutes. For a member the
  app started, the app's note that the member ended a turn wakes the chain
  session too, and either one wakes it to read the member's file: a turn end
  with no `ended:` line is a member waiting on the user, not done, and the
  `Monitor` wait stays armed, since the app sends no note after a turn the
  user drove in the member or a turn that failed. When the deadline passes
  with no `ended:` line, check that the member is alive: for a member the app
  started, its row, under its id, in `mcp__ccd_session_mgmt__list_sessions`
  with `{"linked": true}`, with `live` true; for one the launcher started, an
  entry in `claude agents --json` with the member's `name`, `kind`
  `background` and a `pid`. Either means it is still running or waiting on
  the user, so arm the same wait again. Neither means its process is gone: it
  stopped before ending, so tell the user and halt the chain, which goes on
  at the user's word once the sub-issue is taken up (a new run on it finds
  the run in progress: step 1, **Handoff**).
- **When a member ends,** end its session, since a member has no tool that
  ends its own, where that needs no answer from the user: for one the
  launcher started, run `claude stop <id>` with its id: its conversation is
  kept, and `claude attach <id>` reopens it; never remove it with `claude
  rm`. If the stop is refused, tell the user and go on: the chain summary
  names the member ("Report"). Then relay its report. After `landed` or
  `planned`, read the order again (a grade-4 member's filed sub-issues take
  its place, "Nested plans") and start the next member (under `concurrent`,
  every one the landing unblocked), or, with no open sub-issue left and no
  member running, end the chain with its summary: the last landing has
  closed the tracking issue ("The end of a chain"). On the route line, with
  no open sub-issue left and no member running, start a member for the
  tracking issue's landing first (`/resolve-issue <n> --chain <n> <flags>`),
  and end the chain once it has ended `landed`. After `stopped`, under
  `consecutive` the chain ends with its summary, since each sub-issue lands
  before the next one starts; under `concurrent` the members that do not
  depend on it go on ("Halts"). Only then, for a member the app started, ask
  the user whether to archive it, and on their yes archive it with
  `mcp__ccd_session_mgmt__archive_session` and its id ("Starting a member").
  The question holds nothing up: the chain goes on while it waits.
- **The chain session sends the admin team nothing about a sub-issue.** Each
  run's requests come from its member alone, sent through the `admin-team`
  skill as any run sends them (the team's record and address:
  R-1249 (Finding the team) [1249-T2]), so the team
  never takes a member for a new session taking a run up.
- **A chain taken up.** The chain folder is the chain's state, and the chain
  session leaves no handoff. A session invoked again with the chain's mode on
  the same tracking issue reads `chain.md` (its flags, unless the invocation names
  others, as "Flags in force" says) and the members' files. A member with no
  `ended:` line that `claude agents --json` still lists as running
  ("Waiting") is waited on, never started again; one with neither is a member
  that stopped before ending, as "Waiting" says. A member whose file has its
  `ended:` line and that is still listed has not been stopped: stop it and
  relay its report, as "When a member ends" says.

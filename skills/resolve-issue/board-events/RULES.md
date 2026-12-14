# Resolve-issue — plan-board events
{"name":"Resolve-issue — plan-board events","code":"G-S-RI-BE","id":38}

These rules apply to every run at grades 2–4, from the first plan-board fact of step 2 to the land.
A grade-1 run sends none and never reads them. The steps they refer to are in the skill's `SKILL.md`.

## Plan-board events (grades 2–4, every run)
{"name":"Plan-board events (grades 2–4, every run)","code":"G-S-RI-BE-E","id":1264}

At each of these moments send the admin team a `plan-board` request (the
`admin-team` skill; fire-and-forget) with the `event` and the facts you have.
The presenter keeps the issue's board — `docs/plans/<…>/<issue>-<slug>/dashboard.html`
— and the repository work board true from it. Grade 1 has no plan folder and
sends none.

| Moment | `event` | Facts |
|--------|---------|-------|
| Step 1 sized (the run's first action after sizing), or a grade-1 run resumed at a higher grade (its first action there: **Escalation — at any step**) | `sized` | the request's `folder` and `grade`, and in `facts`: `baseline`, the baseline sha; `systems`, the issue's systems if known; `step`, the step the board starts at (`interview`, `research` or `plan`); when the run verifies an existing plan (step 2), a `detail` saying it is checking the existing plan and naming the plan document it is based on |
| The run is halted (see R-1258 (Halted — at any step) [1258-T2]) | `halted` | what waits on the user; for every question it puts to the user, in any step, `questions`: each question's text (and its options, if any); then `resumed` with the answer's gist |
| Research questions being drafted (sent by the planner itself) | `research-planning` | `drafted`: questions drafted so far |
| A research batch spawned (sent by the planner itself) | `research-started` | `researching`: per question, its slug and the board Row ids it bears on (`[]` for none) |
| A researcher returned (sent by the planner itself) | `research-returned` | `returned`: the question slug and its findings path |
| Verification of the findings starts (sent by the planner itself) | `verification-started` | — |
| Research verified, or nothing to research (sent by the planner itself, when R-10108 (2.2 Research) [10108-T1], "Board events during research", says) | `researched` | the research README path; none when nothing was researched |
| Grade-4 sign-off: the user approves the architecture, as proposed or with changes (step 2); it closes the architecture stage report and opens write consequences, the board staying at its architecture step until `plan-accepted` | `architecture-signed-off` | the architecture path, the approved unit list; `detail`: one plain sentence giving the result of the stage it closes |
| A plan stage opens, on a grade-3 plan a `plan-writer` drafts, or an architecture stage at grade 4 (sent by the planner itself, when R-10111 (Board events at the plan step) [10111-T6] says; `report` by the run where step 2 says) | `plan-stage` | `stage`: the stage it opens (`write`, `check`, `consequences` or `report`, or the pass's first stage to go back to it, `re-pass` on a sub-issue; at grade 4 `write`, `check` or `report`); `detail`: one plain sentence giving the result of the stage it closes |
| A plan or architecture stage passed over, recorded late with no time (sent by the planner itself for one it finds it passed over, and by the run for those step 2 says, never `report`); an implementation stage the check found built during an implementation pause (sent by the run: step 4, **Built by the user**) | `late-update` | `event`: `plan-stage`, or `implementation-stage` for an implementation stage, which also carries `stages`, every stage's id and name with its state as it then stands; `stage`: the stage; `detail`: one plain sentence giving its result; no `at` |
| The plan accepted: planner COMPLETE, or its `VERIFIED` report on verifying an existing plan, once whatever its report put to the user is answered (step 2); at grade 4 it closes write consequences | `plan-accepted` | the plan path, consequences path; `verdicts`: the board verdicts block of the planner's report that leads to the event, copied as it stands (step 2; R-10120 (The board verdicts block) [10120-T5]), left out when the report carries none; `detail`: one plain sentence giving the result of the stage it closes |
| Step 3 done | `branch-cut` | branch, worktree, `stages`: every stage of the plan, its id and name |
| A stage of the plan's stage table ends; each implementer report on a plan without one, and each remediation report | `implementation-stage` | the stage, `stages`: every stage's id and name with its state (`done`, `current`, `todo`), `final-implementation.md` path, deviations; a closing check stage's entry in `stages` also carries `result` (`passed` or `failed`), and the stage's report goes in `detail`, as its end report, written by whoever carries the stage out; during a remediation loop also `remediation`: the qa pass it answers, the route (`on-the-spot` / `remediation` / `re-plan-then-remediation`) and its stages with their state; `tests`: the test classes the stage added or amended (`added`/`amended`: class, module, testSet, path, tests, rows). It names no `step`. A stage's end is sent by `implementer` for the stages it builds (R-1153 (Board events (when you run inside a /resolve-issue run)) [1153-T4]), and by the run for a stage it carries out itself, when the stage ends and before its next request. When `implementer` returns, the run sends no `implementation-stage` for a stage it reported: only the events its report lists under **Events not sent**, and its own (a remediation's report, a halt, an escalation) |
| The plan's stage table revised while a stage runs (substages added, or a substage given substages of its own) | `implementation-stage` | `stages` as they stand, none closed, so the board reads the revised table and its nested substages; `detail`, the run's latest report. It names no `step` |
| Each substage the plan's stage table names completes, at any depth (one event per substage, however long the list) | `step-complete` | `stage`, the stage's id; `stepId`, the substage's id; no `detail` and no report. It names no `step`. The run sends it for a substage it carries out itself, when the substage completes and before its next request; `implementer` sends it for its own (R-1153 (Board events (when you run inside a /resolve-issue run)) [1153-T5]), and the run sends only those its report lists under **Events not sent**, once it returns |
| Just before each `qa` pass is spawned | `qa-pass` | `qa: {pass: N, verdict: "running"}`, `at` |
| Each qa verdict | `qa-pass` | pass number, verdict, finding counts by kind (test, code) and by `severity` (`minor` — easily made, no fallout — and `other`), the route step 5 takes from them, `rows`: the board Row ids the findings touch, report path; `tests`: what the qa run ran (`ran`: class, module, passed, failed, skipped) and the counts of the untouched modules' tests (`other.byModule`) from the test-inspector report |
| Step 6 starts, each stage change in it, and once more before the document-landing commit | `document` | `tasks`: every applicable stage's id and name with its state (`done`, `current`, `todo`), like `implementation-stage`'s `stages` — ids `documentation-review`, `reconcile-documentation`, `dokka-check`, `reconcile-plan`, `readme-changelog`, `state-boards` (the board adds `document-landing`, which the run need not send); once `prepare-landing` replied, the code-landing sha |
| An escalation | `escalated` | the proposed grade and evidence |
| The run is abandoned | `cancelled` | the reason |

**Progress reviews.** Every agent in this run's tree writes a progress note every 10 minutes
it runs (its agent file, "Progress review every 10 minutes"):
`docs/plans/.live/progress/<issue>/<name>.js` in the checkout, git-ignored, deleted when the
agent finishes. The board's step Panel shows the notes live; they need no event. When you
brief a subagent, give it the issue number so it can name the file.

On **every** event but `late-update` also send `at` (the ISO time the moment
happened, so a queued event keeps its true time; read it from the clock with
`date -u +%FT%TZ` at that moment, never rounded or estimated), and `open`
whenever an open point is raised or resolved:
`[{text, raised, ref?, resolved?}]` — e.g. a plan inconsistency the
implementer raises for the planner, or an item left to the maintainer; read
`raised` and `resolved` from the clock the same way, at the moment the point is
raised or resolved. During a remediation loop, `implementation-stage` also
carries `rows`: the board Row ids the fixes touch.

**Correcting your own record.** The run corrects its own events on its own
board, never the team's, through two more events: `retime` for an event's
recorded time, until it sends `land`, and `reword` for its recorded text, until
the document-landing commit. When the team's reply says the arrival check
replaced an event's `at`, send a `retime` with your own clock reading and the
reason. Their facts and limits: R-10138 (`plan-board` fields) [10138-T1]. Only
the agent that sent an event corrects it: you correct the events you sent, never
one the implementer or the planner sent. The implementer and the planner may
each correct the board events they sent themselves, those of any launch of
that agent in this run, the same two ways
(R-1153 (Board events (when you run inside a /resolve-issue run)) [1153-T6]; R-10108 (2.2 Research) [10108-T2],
"Board events during research"); the team's reply to one lands in your
conversation, as every reply to a subagent's request does
(R-1272 (6. Subagents) [1272-T1]), and its `id` names the agent that sent it
(`implementer-` or `planner-` before the event). When that reply is `rejected`
and the agent is still running, pass its reason to the agent with
`SendMessage`: it sends a fixed correction or lets the record stand. When the
agent has already finished, the record stays as it was and no agent is
launched again for it: note the refused correction, the agent its `id` names
and the reason in the run's report (R-1266 (8. Report) [1266-T1]).

The team raises the issue board's `state-boards` stage itself inside the
`state-boards` request of step 6, the commit stage (`document-landing`) inside
that request and the `commit` after it, and `landed` itself inside `land`; the
board's landing steps are `landing → merge → landed`. When the presenter fixes
a defect in the `dashboards` skill during any of this, the team syncs those
files to the `.github` mirror itself; step 8 mentions them if the `done`
reply lists them.

**Boards at the start of a run.** When a run is sized, the team lays its
board in seconds, so it can be viewed as the work begins, with its Gap and
Considered filled behind it; no board is laid ahead of a run. It also seeds the
run's boards with the previous landing's landed state — the parent tracking board
(its filed units, its unit landed, the next one up) and the previously landed sibling's issue
board as `landed` — from the main checkout's live view, so the run's branch
carries them and they ride its document-landing commit. A grade-1 run sends no
`sized` unless it escalates (**Escalation — at any step**), and its landing carries the repository's pending corrections all the
same: the team seeds them onto its branch when it accepts its `state-boards`
request, and the document-landing commit carries the paths the reply names
(R-10127 (Board lanes) [10127-T9], Seeding). There is no separate corrections work
in any landing.

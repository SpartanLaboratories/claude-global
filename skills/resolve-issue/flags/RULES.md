# Resolve-issue — prompt flags
{"name":"Resolve-issue — prompt flags","code":"G-S-RI-FL","id":37}

These rules apply when the invocation carries any prompt flag (`--no-questions`, `--no-signoff`,
`--accept-grade`, `--accept-escalation`, `--unattended`, `--confirm-before-land`, `--no-implement`,
`--confidence-threshold`). A run with none of them asks each prompt as the steps say and never reads
them. The steps they refer to are in the skill's `SKILL.md`.

## Prompt flags
{"name":"Prompt flags","code":"G-S-RI-FL-F","id":1256}

A prompt flag is the user's answer, given in advance for this run, to the
prompts it covers: the run takes the prompt's recommendation instead of
waiting. The global `CLAUDE.md` makes this an exception to
R-1125 (Never Guess Intent — Ask) [1125-T2] and to its grade re-check and escalation rules. With no flag,
every prompt waits on the user as the steps say.

| Flag | The prompts it answers with their recommendation |
|------|--------------------------------------------------|
| `--no-questions` | The planner's `HALT — interview` (the grade-2 intent check included) and `HALT — research`; a non-empty **Considerations** list, the one an architecture brings included (step 2); a verification pass's recommended additions and modifications (step 2), each applied as recommended. The run resumes the same planner with the recommendations as the answers, as it would with the user's. |
| `--no-signoff` | `HALT — architecture`: the design is approved as proposed, and with it the sub-issue list it proposes and the route it states (R-1254 (Tracking issues and run modes) [1254-T15], **The route line**), which is no Must ask prompt, so step 7 files that list with no second halt. A re-pass's proposed amendment to its parent architecture (step 2) is approved as proposed. An architecture's Considerations stay questions: without `--no-questions` the run waits on them alone. |
| `--accept-grade` | The step-1 grade question: when the recorded grade and the run's check disagree, or none is recorded, the run's check is the run's grade. |
| `--accept-escalation` | An `ESCALATE — grade` that proposes a higher grade, and the step-4 diff check: the run resumes at the grade the evidence shows (R-1257 (Escalation — at any step) [1257-T1]). An escalation into grade 4 then goes to the architecture, where `--no-signoff` decides whether the run waits. |
| `--unattended` | All four above, the step-1 go-ahead ("confirm before proceeding"), and step 1's follow-ups: each falls inside this run or not as the run recommends. A find the admin team blocks for internal names is reworded, never resent asking for an exception. It never skips step 1's question about an issue written by someone outside the repository. |
| `--confirm-before-land` | None: it adds one halt (below). It combines with any of the others. |
| `--no-implement` | None: it adds a halt before each pass of the build, for the user to build it (below). It combines with any of the others. |
| `--confidence-threshold <value>` | None: it sets the run's threshold for a recommendation's evaluation (below), 0.70 without it. Its value is a number from 0.00 to 1.00, a reading below it being too low, or a letter, A, B, C, D or F, a lowercase one taken as its capital, that letter or better being enough (A is 0.90, B 0.80, C 0.70, D 0.60, F any reading). It combines with any of the others. |

- **A recommendation, or a wait.** A flag answers only a prompt that carries a
  recommendation; a prompt with none waits on the user under any flag. The
  planner's and the interviewer's briefs require one on every question,
  Consideration and proposal they return. The run's own prompts carry theirs:
  its grade check and its call on each follow-up at step 1, the grade an
  escalation or the diff check proposes.
- **Must ask.** A question, Consideration or proposal marked **Must ask**
  waits on the user under any flag. The interviewer, the planner and the run
  mark one that turns on:
  - a breaking change, or whether one is acceptable;
  - a possible loss of data;
  - a release or publish timing call;
  - a seam's stability tier its author is not confident of
    (R-10029 (Placing a seam) [10029-T1]);
  - a recommendation Jev's evaluation puts below the run's threshold, or one
    it could not evaluate, which the run marks (**A recommendation's
    evaluation**, below).

  The mark is in a report only, never in a document or a board-event fact.
- **A recommendation's evaluation.** The run has a recommendation evaluated
  with the general confidence tool,
  `node ~/.claude/tools/jev/confidence/confidence.js` (its header says how):
  the question, its options, the facts its author lists and the context its
  author names, as text, never which option is recommended or the reasons
  for it; with two facts or more, the tool's deciding-fact question goes in
  its `extra`, for Jev to pick the fact that would most change the answer.
  A recommendation that joins two or more options of its question is a
  combined option, added to them as an option of its own, lettered after
  the last (`d: a and c`); one that is another answer altogether is added
  the same way. The question is put with it among its options, and it is
  evaluated as any other option, the tool told which options it joins. A
  recommendation on a question with no options is sent as a proposal of its
  own, its text without its reasons, and has a Noul and a Score only. The
  run evaluates at two moments, never ahead of them:
  - **Before a flag takes a recommendation.** Each recommendation a flag
    would take is evaluated before the flag takes it, however many come at
    once. The run marks it **Must ask** when the recommended option's
    reading is below the run's threshold (0.70, below which a reading's
    letter is D or F, unless `--confidence-threshold` sets another): until
    the user picks one of Jev's three readings, the lowest of those asked of
    the Choice (asked in both orders), the Noul and the Score; or when the
    Noul on whether any option fits is below it; or when the tool gives no
    number (the key missing, TypeSafe unreachable or refusing, the month's
    cap reached).
  - **As it brings a question to the user.** Every question the run brings
    to the user with a recommendation, whether no flag covers it or a mark
    makes it wait, is put with its evaluation: each reading from 0.00 to
    1.00 with its letter (A 0.90 and up, B 0.80 to 0.89, C 0.70 to 0.79, D
    0.60 to 0.69, F below 0.60) and the model that gave it, and the one
    thing that would change it, as its author gave it, tagged with the
    author (`interviewer`, `planner`, or `run` for the run's own), and as
    Jev picks it among the facts, tagged `Jev`; when both name the same
    fact, it is one line with both tags. With one fact, Jev's line is that
    fact; with none, there is no Jev line. A recommendation evaluated
    before a flag would take it is put with that evaluation, not evaluated
    again. Of the questions put together that have no evaluation yet, the
    first five in the order put are evaluated and the rest are put with no
    number; a question put with no number says why. A question with no
    recommendation is put with no number.

  Every call counts against the tool's one cap of $5 a calendar month
  (UTC), whoever makes it.
- **Stops no flag removes.** Under any flags, the run still stops at:
  - a prompt with no recommendation: `implementer`'s **Not done / blocked**
    list (step 4), a third failed `qa` pass (step 5), `BLOCKED — system
    unresolved` (step 6, stage 6);
  - a prompt marked **Must ask**;
  - a move into or out of grade 4 at the step-1 check against the recorded
    grade, and an `ESCALATE — grade` that proposes grade 3 for a one-unit
    architecture. A mid-run escalation into grade 4 is not one: under
    `--accept-escalation` it goes on to the architecture, where
    `--no-signoff` decides whether the run waits (the flag's row above);
  - a working tree that is not clean (step 1);
  - the admin team's `needs-user` replies (its gate), which wait at its
    console. A failed publish is not one: the `land` replies `done` with
    `result.release.status` `failed`, and the team asks the user at its
    console whether to retry or drop it (step 7);
  - the harness's permission prompts.

  In a chain, each stops only its own sub-issue
  (R-1254 (Tracking issues and run modes) [1254-T3], **Halts**).
- **What a default leaves behind.** A prompt a flag answers is no halt: the run
  sends no `halted` or `resumed` for it, and no board-event fact, document or
  comment names the prompt, the flag or the default; the choice shows only as
  the design, the grade or the work it settles. The run keeps, for step 8, the
  **decisions taken by default**: each prompt, the options it offered, the
  recommendation taken with its readings (each with its letter, and the
  model that gave them), the flag that took it, and where the choice now
  shows.
- **Flags in force.** The step-1 report names the flags in force, with
  `--confidence-threshold`'s value. A handoff the run leaves with work
  unfinished names them, and a run that takes it up keeps them; flags named in
  the invocation that takes it up replace them. In a chain they apply to every
  sub-issue run (R-1254 (Tracking issues and run modes) [1254-T4], **Flags**).
- **`--confirm-before-land`.** Once step 6's stages are done, before its final
  `document` event and the document-landing commit, the run halts and puts the
  decisions taken by default to the user (or says none was taken), as for any
  halt; its `halted` event names the landing as what waits, never a default.
  The user's answer lands the run as it stands, or names decisions to reopen:
  each goes back to the step that took it as the user's answer there, and the
  run resumes from that step, carrying forward what is still valid, as on an
  escalation.
- **`--no-implement`.** At grades 2 and 3, the run halts before each
  implementation pass it would start, for the user to build what the pass
  would, then takes the work up again from what it finds built (step 4,
  **Built by the user**). At grades 1 and 4 it has no effect, and the step-1
  report says so.

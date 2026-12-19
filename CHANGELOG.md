# Changelog

Changes to what a Claude Code session does with this configuration: a rule, a step, an agent, a
skill or a setting. Wording and formatting add no entry. Entries go under a heading dated with
the day the change lands, in the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
groups; there is no version.

## 2026-12-19

### Changed

- Three ways an admin team member runs a command no longer go outside its job's limits: a
  read-only command, or a later stage of its pipe, with no `timeout` of its own (the Bash tool's
  own time limit serves; a command that writes, or a long run, keeps any timeout its brief sets);
  an empty or no-op inline `node -e` or `node -p`; and a read-only `sed -n` or an `echo` to the
  screen, which now stand on any list of the commands a job may run on its own. A member no
  longer reports them, the Coordinator's briefs no longer ask for them, and the Archivist no
  longer counts them as encounters of "A member's job goes outside the limits its prompt set on
  how commands are run"; every other limit a brief sets stands (`shared/status-block.md`, **The
  block**; `agents/admin-team/LANE-WORKER.md`, **Each job**; `agents/admin-team/GUIDANCE.md`,
  **Member reports**; `agents/admin-team/archivist.md`, **log-encounter**).

## 2026-12-16

### Changed

- A `prepare-landing` sync or a `sync-branch` that git refuses because the merge would overwrite
  untracked generated work-board files no longer stops: as with ones left with uncommitted
  changes, the executor saves a copy of each, deletes them and merges, and the Presenter rebuilds
  them from the merged state (`agents/admin-team/version-control-manager.md`,
  **Conflicts at a sync**; `agents/admin-team/GUIDANCE.md`, **Synced at `prepare-landing`** and
  **Board-file conflicts**).

## 2026-12-14

### Added

- The console agenda: the admin team puts what waits on the user in one repeating order. Every
  blocking question comes first, as soon as it is ready; then one question of the featured
  category, five backlogged questions, the head of the user's hook queue (its questions, or its
  work started once it is decided), one task a script could do, and an ask for a job for the
  direction manager and for the presenter when either has none. The user sets how many questions
  are put at once (one, a batch or a number) and which category is featured, and stops and
  resumes the agenda; a stop holds back only the agenda's own steps. `admin-team/agenda.js`
  prints the agenda, and `admin-team/repeats.js` counts the repeated work the mechanization check
  takes its task from (`agents/admin-team/GUIDANCE.md`, Questions, **The question quantity** and
  **The console agenda**; `agents/admin-team/archivist.md`, The questions, `category`).
- `desk.js enqueue --carries` names the change of the user's that a job carries out, which the
  console agenda reads; `desk.js append` stamps each line it writes `via: "append"`, which
  `repeats.js` counts; `desk.js state` prints the agenda's setting and next item.

### Changed

- The questions prepped and evaluated ahead follow the console agenda: every blocking question
  and the questions of the agenda's next step that has questions are evaluated, and those of the
  step after it prepped, in place of the first five and the next five places of the blocking
  order. `questions.js readiness` names each question's step, and the questions pane shows the
  readiness of the questions in that window (`agents/admin-team/GUIDANCE.md`, Questions,
  **The window**; `agents/admin-team/archivist.md`, **Readiness**).
- The questions are put in the agenda's order, as many at once as the user sets, in place of one
  at a time in the blocking order (`agents/admin-team/GUIDANCE.md`, Questions).

## 2026-12-13

### Added

- The repository starts with the configuration as it stood on this day. Earlier changes are in
  the history of `claude/` in
  [`SpartanLaboratories/.github`](https://github.com/SpartanLaboratories/.github).
- Every name and location the user states is a draft: a session gives its take on it and a
  recommendation (`CLAUDE.md`, Never Guess Intent).
- The term SPD names the organization repository's three rulesets, S, P and D, together; its one
  long form is "SPD ruleset" (`nomenclature/vocabulary.md`, The rulesets).
- The direction manager runs the internal consistency triggers of `structure/consistency.md` in
  [`SpartanLaboratories/.github`](https://github.com/SpartanLaboratories/.github) at the user's
  command, as one cluster in its lane: it makes the changes a trigger allows, editing a page of S,
  P or D as a working copy that lands only on its base, and reports the rest as questions for the
  user. What G adds to that page (who makes each response, how the triggers read on G's pages, and
  the word lists the run's scripts read) is the new `skills/ice/RULES.md`
  (`agents/admin-team/direction-manager.md`, Modes, **ice**; `agents/admin-team/GUIDANCE.md`,
  Service: direction; `agents/admin-team/version-control-manager.md`, **A vocabulary working
  copy**).

### Changed

- A `mirror-sync` lands its paths in this repository, from a fresh clone on a branch, by a pull
  request, and then brings the live checkout's `main` up to the merge without touching a file; it
  commits to `SpartanLaboratories/.github` only the files of S, P and D it carries. Its request
  names `SpartanLaboratories/claude-global` as `github`.
- The rule check reads G from the job's clone of this repository, and G's register gives this
  repository's address as its `url`.
- The admin team's settings no longer allow copying G into a scratch folder for the rule check.
- The internal consistency page, `structure/consistency.md` in
  [`SpartanLaboratories/.github`](https://github.com/SpartanLaboratories/.github), is a direction
  document beside `Structure.md`, and changes only as they do, through the direction manager
  (`agents/admin-team/direction-manager.md`, The direction documents;
  `agents/admin-team/GUIDANCE.md`, How the team works and Service: direction;
  `agents/admin-team/archivist.md`, The idea hooks, **Executors**).
- A hook the user creates by hand at the admin team's console is asked at once, whatever its
  priority, and the team reports back to the user once every answer on it is logged
  (`agents/admin-team/GUIDANCE.md`, Hooks; `agents/admin-team/archivist.md`, `log-hook` step 3).
- A question, or a part of one, whose recommended option is a Gold Star is settled on that option
  without being put to the user, who is told of each afterwards in one line; a question that asks
  for the user's consent is still put: a temporary permission or a deny rule's lift, the removal
  of a worktree with uncommitted changes, and anything that deletes or publishes what cannot be
  undone (`agents/admin-team/GUIDANCE.md`, Questions; `agents/admin-team/archivist.md`,
  `close-question`).

### Removed

- The admin team's presenter no longer has the Artifact tool (`agents/admin-team/presenter.md`).

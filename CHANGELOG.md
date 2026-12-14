# Changelog

Changes to what a Claude Code session does with this configuration: a rule, a step, an agent, a
skill or a setting. Wording and formatting add no entry. Entries go under a heading dated with
the day the change lands, in the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
groups; there is no version.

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

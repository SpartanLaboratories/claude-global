# Status block
{"name":"Status block","code":"G-P-SB","id":147,"pointerMark":8}

How a member of the admin team ends a job: a short status block, and its full report kept apart,
where the Coordinator reads it only when it must. The team's desk files the full report and indexes
the block (R-1321 (The desk and the lane workers) [1321-T1]).

## The block
{"name":"The block","code":"G-P-SB-B","id":1313}

A job's status block is ten lines at most, in this order, each line one line long, a line with
nothing to say left out save the first:

```
<job id> · <mode> · <outcome in a few words>
changed: <what you changed: files, commits, boards, records, by count and kind>
check: <the checks you ran and what they gave>
blocked: <what is blocked and on what>
user: <what needs the user: each question or gate by a few words, its options in the full report>
refused: <each call the permission system refused, in a few words>
issues: <each issue the team predicted that you met, each hook or term you need, by a few words>
json: <one line of JSON: the fields your job's prompt names, and nothing else>
```

Three ways of running a command go outside no limit your prompt sets, whatever it says, so they
go on no line of the block and in no report:

- **A read-only command with no `timeout` of its own**, or a later stage of its pipe with none:
  the Bash tool's own time limit serves. A command that writes, or a long run such as a build, a
  test run or a script that writes, keeps any timeout your prompt sets.
- **An empty or no-op inline `node -e` or `node -p`** (`node -e ""`, `node -e 0`, `node -e 1`),
  alone or as a stage of a pipe, where your prompt bars inline `node`. An inline `node` that does
  anything stays under that bar.
- **A read-only `sed -n` (never `-i`), or an `echo` to the screen**, where your prompt lists the
  commands a job may run on its own: both are on that list.

Every other limit your prompt sets on how you run commands stands as it is written.

The `json:` line is the block's machine-read part: the desk reads it to record the outcome and to
build the reply a request gets. Give exactly the fields your job's prompt names, with the values
your full report holds; a field you have no value for is left out, never guessed.

## The full report
{"name":"The full report","code":"G-P-SB-F","id":1314}

Your full report is the report your own brief's report section shapes, whole, with nothing left
out because the block is short, headed `# Full report — <job id>`. It reaches no one directly:
the desk files it into `~/.claude/admin-team/reports/`. Write it to no file yourself.

- **A job in a lane you work** (R-149 (Lane worker) [149-T11]): the report ends with the job's block under a
  line `## Status`, and you give it to `desk.js done` on standard input, which records it.
- **A job that holds no lane**, spawned for it alone: the report ends with the job's block under
  a line `## Status`, and you give it to `desk.js full-report '<job id>'` on standard input,
  before you hand back; your hand-back, the one message your caller receives, is the block alone,
  and the desk files the report when the Coordinator records the job.

## What the block never carries
{"name":"What the block never carries","code":"G-P-SB-N","id":1315}

The block carries no question's options, recommendation, context or facts, no diff, no finding
with its text and no list longer than its line holds: they are in the full report, which the
Coordinator reads where it must. A block that cannot say in ten lines what the caller has to act
on names the full report's section on its `user:` or `blocked:` line instead.

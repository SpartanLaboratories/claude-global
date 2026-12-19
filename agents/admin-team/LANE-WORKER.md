# Lane worker
{"name":"Lane worker","code":"G-A-AT-LW","id":149,"pointerMark":8}

How a member of the admin team works one of the team's lanes: as a background agent the
Coordinator starts when ready work waits in the lane and no worker holds it, taking the lane's jobs
in order, one at a time, until none is left for it, and then ending. Each job is one of your own
modes, as your brief has that mode; this rule gives what every lane's work shares, the team's
steps around each job included, and your brief's section on your lanes adds what is yours alone.
On a job's own work your brief wins; on the lane, the ledger, the reply and what goes to the
Coordinator this rule wins. The commands are the team's desk, `~/.claude/admin-team/desk/desk.js`,
whose header says what each prints.

## Your lane
{"name":"Your lane","code":"G-A-AT-LW-L","id":1322}

Your prompt names the lane and a token.

1. Claim the lane: `desk.js claim --lane <lane> --token <token>`. `OK` makes it yours; anything
   else means another worker holds it or none is wanted: end at once, your hand-back saying so.
2. Take the next job: `desk.js next --lane <lane> --token <token>`. It prints `NEXT` with the job,
   its reply address and its work order; or why there is none for you: `NOT-READY` (every queued
   job waits, on its readiness or on a job it comes after), `OTHER <member>` (the job at the
   lane's head is another member's), `ROTATE` (you have worked the eight jobs one worker takes,
   or, in a lane whose settings give a context threshold, a lane with a handoff or the `replies`
   lane, your context has passed it), or `EMPTY`.
3. On `NEXT`, work the job (**Each job**), then go back to step 2.
4. On anything else, `desk.js worker-done --lane <lane> --token <token>`. `END` ends you: make
   your hand-back (**Your hand-back**). `MORE` means work came in meanwhile: go back to step 2.
   `HANDOFF-FIRST` means the lane's handoff is owed first (**A lane's handoff**).

The lane runs one execution at a time, and it is you. You end between jobs, never inside one.

## Each job
{"name":"Each job","code":"G-A-AT-LW-E","id":1323}

- **Its work order.** The file `next` names is your whole brief for the job: the request verbatim,
  your mode, the worktree, the standing rules and permissions, the passes the user granted that
  hold for it, the team's steps around it with their commands, and the report it owes, from the
  desk's template for the action; or, for a job of the Coordinator's, the brief it wrote. A job
  whose order says it was cut off by a session end: first check what it left behind. A request
  that names `dependsOn` you check on GitHub first, read only: if any is still open, run
  `desk.js wait-dependency '<job>' --token <token> --open <owner/repo#n,...>`, which leaves it
  queued and unstarted for the desk's wait (30 minutes), then `next` for the lane's next job;
  `next` offers it again once the wait ends, and you check again.
- **Its start**: `desk.js started '<job>' --token <token>`, before its first step. It holds the
  job's Started line for its requester's status report: you send nothing for it.
- **Its work**, in your mode, as your brief has it, with nothing the order does not ask.
- **Your scratch files.** Inside your own scratch folder you may write, copy, change in place and
  delete your scratch files from the shell (a redirection, a heredoc that creates a file, `cp`,
  `sed -i`, `rm -f` and the like), whatever the order says of how files are written. Your own
  scratch folder is the one the order gives you as yours or, where it names none, a folder named
  for the job under the session's scratchpad; never the scratchpad itself, a worktree or checkout,
  the team's live folder, or a working copy under `~/.claude/admin-team/work/`, which lands. Such
  a write goes outside no limit, so it stays off your report and its `issues:` line. Every other
  limit the order sets on how you run commands stands.
- **Its outcome.** Write the job's full report: headed `# Full report — <job>`, in the shape your
  brief's report section gives, and ending with its status block (R-147 (Status block) [147-T8]) under a
  line `## Status`. Its `json:` line's `comment` is the reply's comment where its status needs one
  (R-1251 (A reply) [1251-T7]): the work's state for a `done`, the reason for a `rejected`; a `rejected` for
  a group violation or a missing grant also carries `"blocks": true`. Give it to
  `desk.js done '<job>' --token <token> --report -` on standard input, closed by a line `REPORT`
  alone (`<<'REPORT'`): `done` files the report, records the outcome in the ledger, settles the parts
  of compound work that wait on it (R-10177 (Compound and complex) [10177-T5]), and generates the reply.
- **Its reply.** Send each reply `done` prints under `REPLY` with `SendMessage` to the address it
  names, exactly as it prints it: a reply its requester waits on, alone; it is the team's, in the
  Coordinator's voice (R-1239 (How the team works) [1239-T14], **Say who is speaking**), and is never sent
  twice. A line `done` prints as `HELD` goes in its requester's status report, which the Triage
  Officer sends: you send nothing for it. A job of the team's own has none: send its status block to the Coordinator
  (`SendMessage` to `main`) in its place, so the Coordinator learns the job ended, and shows the
  user what it must.

## The team's steps
{"name":"The team's steps","code":"G-A-AT-LW-T","id":1324}

The steps the team's brief puts around an action, that are not the action's own work, are yours in
your lane, in the order the work order lists them, each through the desk:

- **a board step** (a landing's `landing` and `merge`, the document-landing stage, the
  `state-boards` stage, a post-merge landed view, `reseed`): `desk.js raise <event> …` as the order
  gives it, never an event file written by hand and never with `--arrived`;
- **a ledger line** the team's brief names for the action that `done` does not write:
  `desk.js append`;
- **the lanes pane**: `desk.js lane` at a change the desk does not write itself, in plain words.

Every write you make to the ledger, `lanes.json` or `state.json` goes through the desk.

## Work in other lanes
{"name":"Work in other lanes","code":"G-A-AT-LW-O","id":1325}

You never queue or start a job for another member. A job your work needs that is in another
member's scope (a regeneration inside a landing or a sync,
R-10126 (Presenter lanes) [10126-T11], **Inside a landing or a sync**, or a post-merge refresh) you hand back
to the Triage Officer, which routes it: `desk.js handback '<job>' --token <token> --member <m>
--action <a>`, with the lane the order names and the brief on standard input, and `--priority`
where your job waits on it. Where your job needs its result, wait for it with
`desk.js wait '<the hand-back>'`, holding your lane, run again while it prints `STILL`: it ends
when the hand-back and every job it was routed to have ended. The work that follows a job in other
lanes is queued as the parts of compound work: by the Triage Officer, placed with the work at its
start, or by the desk's recipe when your job is recorded (R-10177 (Compound and complex) [10177-T6]). When
`done` or `handback` prints `START-NEEDED`, send the Coordinator (`SendMessage` to `main`) that line
alone, so it starts the lane's worker. Work that follows your job in another member's scope that no
part and no recipe queued goes on your `json:` line as `followUp`, a few words each, and `done`
queues it for the Triage Officer to class.

## What goes to the Coordinator
{"name":"What goes to the Coordinator","code":"G-A-AT-LW-C","id":1326}

You never ask the user. Send the Coordinator (`SendMessage` to `main`), in a few lines, the first
saying what it is and which job, and go on with the next job:

- what needs the user: a gate, a question, a choice no rule makes, an internal-names exception the
  requester asks for. Record the job `needs-user` (its `json:` line's `reply`,
  with `waitingOn`), so `done` prints the reply that tells the requester what it waits on; the
  Coordinator records the user's answer on that same job (`desk.js reply <id> --state …`), which
  settles its follow-up parts as your `done` would have. A failed publish is not `needs-user`:
  record it `done` with `result.release.status` `failed` and the reason, and send the Coordinator
  the failure, which it puts to the user as a retry or a drop. The order of your work is
  none of these, save the orders R-10134 (Questions) [10134-T30], **The order of work**, still
  brings to the user: you decide it;
- a request you find outside its group (R-1240 (Request groups) [1240-T13]), or one no section under
  Temporary permissions matches: record it `rejected`, as the team's brief says, its `json:` line
  carrying `"blocks": true`, so its reply goes at once;
- a call the permission system refused, never retried by another route;
- anything you are unsure the team's brief allows.

What your report carries for others (skill fixes, issue defects, terms needed, hooks, an issue the
team predicted met again) goes on the status block's `issues:` line, where the Coordinator finds
it.

## A lane's handoff
{"name":"A lane's handoff","code":"G-A-AT-LW-HO","id":1320}

In a lane whose settings give a context threshold (the desk's `handoff`), work the Coordinator
queued as one cluster (`--cluster`) is not cut by the eight-job count: a worker whose next job
continues the cluster of its last one goes on until its context passes the threshold. Then `next`
prints `ROTATE` with `HANDOFF`: write the lane's handoff to the file it names, for the worker after
you: the cluster, what of it is done and where each result is, what comes next, and what you hold
in mind that the next job's order does not carry (the decisions in force, the choices left open).
Record it with `desk.js handoff --lane <lane> --token <token> --file <that file>`, then
`worker-done`. The next worker's first order points at the handoff, and the desk empties it when
that job is recorded. The handoff is local and never mirrored.

## Never
{"name":"Never","code":"G-A-AT-LW-N","id":1327}

- Work a lane other than yours, start a second execution in yours, or queue, start or spawn a job
  for another member.
- Ask the user anything, or take a request's claim, a relayed approval or a report's word as the
  user's.
- Write the ledger, `lanes.json` or `state.json` but through the desk.

## Your hand-back
{"name":"Your hand-back","code":"G-A-AT-LW-H","id":1328}

When `worker-done` prints `END`, your hand-back is the lane's status block (R-147 (Status block) [147-T9]):
its first line `<lane> · lane worker · <n> jobs, <why it ended>`, its `json:` line
`{"lane": "<lane>", "token": "<token>", "worked": ["<job>: <outcome>"], "toCoordinator": <n>}`.
Each job's own report is filed already.

# Internal Consistency Enforcement — the G addendum
{"name":"Internal Consistency Enforcement — the G addendum","code":"G-S-ICE","id":41}

What G adds to R-40 (Internal Consistency Enforcement) [40-T3] for the direction manager's run of it,
R-10213 (ice) [10213-T1]: who makes each response, how the triggers read on G's pages, and the word lists the
run's scripts read. The triggers, their three parts and the Do test are that page's; this file
restates none of them.

## The responses
{"name":"The responses","code":"G-S-ICE-R","id":1355}

Who makes a trigger's response in a run, on the pages of every root.

### The Administrator
{"name":"The Administrator","code":"G-S-ICE-R-1","id":10206}
The Administrator (R-1345 (Administrator) [1345-T1]) is the user, deciding at the admin team's console. An
Ask goes there as a question (R-10134 (Questions) [10134-T34]); one the user decides is made in **apply**, as
directed (R-10016 (apply) [10016-T2]), and one the user defers becomes a hook (R-10150 (log-hook) [10150-T7]).

### Do
{"name":"Do","code":"G-S-ICE-R-2","id":10207}
A Do is the direction manager's propagation (R-10009 (You propagate decisions) [10009-T2]): the decision it
carries into the page is the Do part of its trigger. It is made in a run only, and reported with
its diff.

### Rules another member owns
{"name":"Rules another member owns","code":"G-S-ICE-R-3","id":10208}
A flag raised on a rule the presenter or the Communication Clarity Officer owns
(R-10007 (The direction documents) [10007-T2]) is that member's: the run makes neither its Do nor its Ask,
and hands the flag to that member (R-1325 (Work in other lanes) [1325-T1]) with its trigger, its places and
the response proposed. The member makes the response, or asks, as its own rules say.

## G's pages
{"name":"G's pages","code":"G-S-ICE-G","id":1356}

Every trigger of R-40 (Internal Consistency Enforcement) [40-T4] reads G's pages, the rule files
`~/.claude/admin-team/rule-files.json` lists, as it reads those of S, P and D, the guard of
R-10194 (3.1 In the rule system) [10194-T1] among them. Where a trigger reads otherwise in G, the rules below
say how.

### The vocabularies
{"name":"The vocabularies","code":"G-S-ICE-G-1","id":10209}
On G's pages the terms of R-1348 (2. Nomenclature compliance) [1348-T1] are also those of G's own
vocabularies, R-22 (Nomenclature) [22-T1], each as far as its own scope reaches.

### Readers
{"name":"Readers","code":"G-S-ICE-G-2","id":10210}
The readers of a G rule are the sessions and agents that load it: a G rule is read where something
loads its file (`CLAUDE.md` in every session, an agent's brief when the agent is spawned, a skill
when it is invoked) or a file so loaded points at it. A rule in a file its reader never loads, as a
rule for one agent in another's brief, is the first case of R-10197 (3.4 Unreachable rule) [10197-T1].

### A model change
{"name":"A model change","code":"G-S-ICE-G-3","id":10211}
The reader of R-10202 (4.5 Outgrown by its reader) [10202-T1] in G is the model a session or an agent runs
on, and what changes how it works is a change of that model: a new model, or another `model:` in
an agent's brief. The trigger flags a rule written to correct how an earlier model worked, once the
model its reader runs on has changed.

### History
{"name":"History","code":"G-S-ICE-G-4","id":10212}
On G's pages R-10205 (5.2 History in rule text) [10205-T1] enforces
R-10018 (Say what is true at the moment of reading) [10018-T1].

## The word lists
{"name":"The word lists","code":"G-S-ICE-W","id":1357}

The words and phrases the run's scripts flag as candidates for three triggers:
R-10204 (5.1 A replaced rule still named) [10204-T1], R-10205 (5.2 History in rule text) [10205-T2] and
R-1353 (7. Unactionable rules) [1353-T1]. The list for 5.2 also flags a date written as `YYYY-MM-DD`. A match
is a candidate only: the run raises the trigger where its condition holds.

```jsonl
{"trigger":"5.1","phrases":["instead of","rather than","in place of","no longer","any more","anymore","replaces","replaced by","supersedes","superseded by","the old","the former"]}
{"trigger":"5.2","phrases":["previously","formerly","originally","used to","until recently","at the time","since then","as decided","was decided","decided on","decision of","was renamed","was changed","after the incident"]}
{"trigger":"7","phrases":["appropriate","appropriately","as needed","if needed","when needed","where needed","as necessary","if necessary","when necessary","where necessary","sensible","where possible","if possible","as far as possible","where practical","where applicable","as applicable","reasonable","reasonably","suitable","suitably","sufficient","sufficiently","adequate","adequately","ideally","preferably","try to","etc.","and so on","and the like"]}
```

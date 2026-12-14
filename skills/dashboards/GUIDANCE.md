# Dashboard guidance — the rules both sets share
{"name":"Dashboard guidance — the rules both sets share","code":"G-S-DB","id":18}

These rules apply to every board the presenter makes: a system board, a supersystem or
repository state board, an issue board, a tracking board, the repository work board, the org work board. A
ruleset (R-20 (State boards — the ruleset) [20-T1], R-19 (Issue boards — the ruleset) [19-T1]) adds to them and never loosens
them. A change to any of them is weighed for every dashboard type (§11).

**Dashboards and boards.** The board terms (the umbrella "dashboard", its two groups, each board's name, "board"
and never "page", the kind ids `plan-board`, `work-board` and `org-work-board`) are in
R-1117 (Dashboards and boards) [1117-T1]. The state boards follow R-20 (State boards — the ruleset) [20-T2], the work boards
R-19 (Issue boards — the ruleset) [19-T2].

## 1. Colour coding
{"name":"1. Colour coding","code":"G-S-DB-CC","id":1182}

Colour means one thing per board, and the same thing on every board of a repo.

**Categorical: one colour per system.** Every live system in `docs/dashboards/systems.json` holds
one colour slot, assigned in registry order (twelve slots; a system's parts inherit its parent's
colour). An archived system holds no slot; a live system keeps its place's slot, archived places
still counted, so archiving one moves no other system's colour; a freed slot goes to the next
system with none, and with none free a system is drawn neutral (`system/scripts/palette.js`
`colourSlots()`); a thirteenth live top-level system with none free is drawn neutral too: re-parent
it or add a slot. A system keeps that colour on **every Tab of every board**: its Card and Rows on the system,
supersystem and repository state boards, its Rows on every issue board and on the repository work board. A reader who
learns the colour once can follow the system everywhere. On a system board the three sides
(`--server`, `--client`, `--wire`) are slots 1 to 3.

**The plain system: Internal Tooling** (the user's decision of 2026-11-09, for every repository). A system named Internal Tooling (a supersystem) and all its subsystems are drawn in the theme's plain ink (`--ink`: black on a light board, the plain ink of a dark one), on every Tab of every board. It takes no colour slot and no place among the top-level systems, so no other system's colour moves for it (`system/scripts/palette.js` `colourSlots()`, `isPlainName()`). The name is the rule; the registry records no flag. On its own system board the three sides draw in the ink, told apart by their labels (`apply-state.js` writes `state.colour` from the registry); every Legend names it. An archived one is drawn as any archived system.

**The org work board.** It holds several repositories at once, so a system colour there means one thing per repository Panel, not
per board: each repository Panel draws its repository's own colours, the same colour in two Panels may be two systems, and each
Panel's Legend names them (R-1204 (10. The org work board) [1204-T1]).

**Status spectra are reserved.** Wherever a view needs two colour schemes and a yellow–orange–red
or green–yellow–red spectrum fits a status, that spectrum carries the status, and every other
colour indicator on the view avoids it. The issue boards colour an option's status green, yellow
and red, and the Consequences Tab colours compatibility yellow and red (orange where useful), so the
system palette leaves out green, yellow, orange, amber, red and pink: its twelve slots are blues,
teals, indigos and purples, the same on every board and in both themes
(`system/scripts/palette.js` holds them; hex per slot, light / dark):

| Slot | Name | Light | Dark |
|------|------|-------|------|
| 1 | blue | `#2a78d6` | `#3987e5` |
| 2 | purple | `#653184` | `#8a44d8` |
| 3 | teal | `#0d7680` | `#1f8089` |
| 4 | indigo | `#1d2660` | `#b4bef5` |
| 5 | orchid | `#9656aa` | `#a86fb8` |
| 6 | sky | `#1a9ec7` | `#31b5f4` |
| 7 | harbour | `#203d4b` | `#9ae2f4` |
| 8 | violet | `#7700c7` | `#c790d0` |
| 9 | lagoon | `#008a81` | `#11978e` |
| 10 | cobalt | `#7780f8` | `#245eff` |
| 11 | iris | `#271ea9` | `#8365bd` |
| 12 | fjord | `#09534e` | `#00c7ba` |

Every slot is at least 3:1 against its theme's Card surface, and the slots were chosen for their
distance from each other in normal vision and under protanopia, deuteranopia and tritanopia, and
from the accent and the neutrals. Slots 7 to 12 hold that distance inside the same hue band by lightness as much as by hue (the closest pair is CIEDE2000 10.8 light and 9.4 dark in normal vision, 5.7 and 5.2 under the three deficiencies, the 5.2 a pair of the first six); the Legend names every system either way. A system colour is in a status spectrum when it is chromatic
(HSL saturation 0.15 or more) and its hue is outside 175°–295°; `check.js` and `check-board.js` fail
such a slot, and warn on a slot that is not the shared palette's.

**Status: green, yellow, red, with a glyph and a label.** The status tokens (`--good`,
`--warning`, `--serious`, `--critical`) are reserved for outcomes, and never carry meaning
alone: every status colour sits beside a glyph and a word. What each set colours is fixed in
its ruleset; the shared scale is:

| Colour | Meaning | Examples |
|--------|---------|----------|
| **green** (`--good`) | accepted, done as decided, passing | an accepted option; an `as-planned` part; a passing qa gate; a `check` stage that passed; a plan or architecture check round that accepted what it checked; a `complete` unit (qa passed, drawn outlined: not merged yet) and a `landed` one (merged); an impact reconciled as built |
| **yellow** (`--warning`) | in between: partly adopted, amended, waiting | a `partial` option; an `amended` part; an option left `deferred` at plan time; a halt, "waiting on you"; a plan or architecture check round that sent what it checked back for revision ("↺ sent back", R-1197 (3. Work in progress) [1197-T1], "The plan stages"); an impact partly reconciled |
| **red** (`--critical`) | declined, dropped, failing | a `declined` option; a `dropped` part; a failing gate; a `check` stage that failed |
| **orange** (`--serious`) | changed course | a `deviated` part (the decision itself changed) |
| **accent** (`--accent`) | being worked on: the in-progress mark | an `in-progress` part (a current stage builds it; a unit whose run is under way), solid, beside the FullPulse |
| **strong neutral** (`--ink-2`, solid) | partly done, no outcome yet | a `partially-built` part: a finished stage built part of it, a later stage builds the rest; a finished `work` stage, a remediation's stage or a Document stage, "✓ done", which is no outcome (R-1197 (3. Work in progress) [1197-T2], "The stage list") |
| **neutral** (ink/grey) | no outcome yet, or not applicable | a `pending` part; a `deferred` part (with its issue); an impact still planned (dashed); an issue closed as not planned or as a duplicate ("closed · not planned", "closed · duplicate": never landed; issue boards and the repository work board only, §7); a `bug` label ("▲ bug": a Label, not an outcome); counts and facts |

**The exception: compatibility on the Consequences Tab** (named the Impact Tab before admin-team/dashboards-skill/35; its ids, its
`#impact.<entry>` deep links and its data key `impact` are kept, the document it reads is `consequences.md`, `impact.md` in an older folder;
since the user's direction of 2026-11-20 the As built Tab's third sub-Tab, beside **Who feels it**, which draws the same entries as entry Chips on
its party Orbits, in the same colours, R-10097 (The As built Tab's sub-Tabs) [10097-T1]: what this file says of the Consequences Tab holds for both).
On an issue board's Consequences Tab, red and
yellow mean **compatibility**, not outcomes, because what a reader needs from that Tab first is
whether the change breaks them. **Red** (`--critical`) is a breaking change: a `breaking`
downstream effect, a `removed` surface, a required adaptation that breaks a consumer that does
not make it. **Yellow** (`--warning`) is a deprecation or another non-breaking change worth
noting: a `deprecated` or `changed` surface, a `behaviour` change, a required adaptation that
does not break, a lettered or strict-version requirement and the like. Every other entry keeps
**its system's colour slot**. The Cards and their effect, need and API-change Badges take these
colours, always with a glyph and a word. Nothing else on that Tab is red or yellow. Everywhere
else the scale above holds.

**No planning information on the Consequences Tab.** The Tab shows only the current best-known impact:
no Pill for its standing (planned, as built, amended), no list of changes from the planned impact,
and one solid Card style for every entry, whether the impact is still the plan's or reconciled.
Nothing on that Tab is dashed. The plan-versus-build story stays on the As built Tab, and that
includes the impact's: the As built Tab shows how the impact differed from the plan
(`impact.changes`, and on a tracking board each unit's own), each change a solid Card in its
system's colour linking the Consequences Card it changed, never in the Consequences Tab's compatibility red or
yellow. Those changes accumulate as the work lands, on a tracking board as each unit lands, while the
impact is partly reconciled; it is reconciled whole at the landing, a tracking board's at its last
unit's. Every landed unit records its effect on the initiative's impact — the changes it made, or an
explicit "no change" — so "None so far" is said from a record, never from an absence. The data keeps
only the impact's basis (`plan` or `as-built`); the **reconciliation state** — planned, partly
reconciled, as built — is derived from the data, never stored, by one rule in each runtime, and shows
as a Chip on the As built Tab and on the repository work board, never on the Consequences Tab: planned neutral and
dashed, partly reconciled yellow, as built green, each with its glyph and word
(R-10094 (Consequences) [10094-T1]).

**Test sets: a neutral ramp.** On an issue board's Tests Tab (R-1196 (2. The four columns) [1196-T1]) a test class is coloured by its test set, the
named test sets gating to uat in their order, as a ramp of neutrals from the faintest (gating) to the full ink (uat), in either theme, each
with its set's name, never a number: the sets are an order, not systems or outcomes, so they take neither a system slot nor a status colour, and the class's latest result
keeps the status scale (passed green, failed red, each with its glyph and word).

**Dependencies: a DualStatePill, the status scale and a neutral ramp** (admin-team/dashboards-skill/30; the build state redefined by dashboards-skill/35). A
dependency on the repository work board ("Depends on"), on an issue board's WIP Panel ("depends on") and in a tracking board's unit inspector
carries one dependency DualStatePill of two states. Its **build state** says whether the dependency's **code** is there — the code is the blocker,
never the GitHub issue — and takes the status scale, with its glyph and word: `blocking` yellow (⊘: its code is not merged yet), `clear`
green (✓: its code is merged, in a plan or not; an issue still open whose pull request has merged reads clear), `pre-built` neutral (◼:
outside the plan and merged before the plan started — the plan's outcome does not apply to it; it takes precedence where clear fits too),
`dropped` red (✕: closed as not planned — the dependent waits on code that will never arrive, and its plan needs another look). A
dependency closed as a duplicate takes the state of the issue it duplicates. Its **locality** is an order, near to far, so it takes a **neutral ramp**, faintest to full ink, never
a system slot or a status colour, each with its glyph and word: `local-repository` (⌂ repo), `local-organization` (◇ org),
`local-parent-org` (△ parent org), `external-<name>` (↗ external · name). The same ramp, in the same words, gives a party's locality on a
system or supersystem board's reach Tab (R-1207 (3. Tabs) [1207-T2]): ⌂ repo, ◇ org, ↗ external; the organization's sub-organizations stand on its
Orbit, told by no word of their own until one is decided. What an issue holds up ("Blocks · enables") takes the status
scale: `blocks` yellow (⊘: still open), `enables` green (→: done). A state no rule fits is not drawn (R-1199 (5. The repository work board) [1199-T1]).

**Visibility: a neutral ramp** (admin-team/dashboards-skill/35). A system's visibility (`systems.json` `visibility`, R-1211 (7. The registry) [1211-T1]) —
who consumes it — is an order, near to far, so it takes a neutral ramp, as a dependency's locality does, each with its glyph and word:
`internal-repo` (⌂ internal · repo, the faintest), `internal-org` (◇ internal · org), `public` (↗ public, the full ink), and `unset`
(? visibility not set, dashed edge: no record yet). It groups the repository and supersystem state boards' Systems Tab, one group per
visibility with its Chip as the heading and its Legend entry, and is a candidate grouping on another Tab where it fits; a system board
names its own in a header Tag. Never a system slot or a status colour: a Card keeps its system's colour inside its group.

**Archived: solid, faded, tagged** (admin-team/dashboards-skill/35). A system no longer developed (`status` `archived`) is drawn neutral, with no colour of its own, on every board type: solid
(never dashed: dashed is planned), faded and desaturated, with a neutral Tag "⊟ archived" and its Legend entry; on the Systems Tab it
leaves the visibility grouping for an Archived group of its own, last. Its Guarantees Rows and its Rows on the repository work board carry
the same Tag; its own board's header says it ("status ⊟ archived").

**The decision not to run another qa pass: a neutral mark** (admin-team/dashboards-skill/31). A qa pass whose findings were fixed in
place, with no further pass (its `on-the-spot` route), carries a small neutral mark beside its verdict Pill, with its glyph and words:
"✎ fixed in place · no additional review" ("fixing" while the fixes are being made). It is a decision, not an outcome: it takes no status colour,
and the pass keeps its own verdict Pill (R-1199 (5. The repository work board) [1199-T2], "Quality Reviews").

**Steps: four kinds of work** (admin-team/dashboards-skill/34, in place of dashboards-skill/32's neutral ramp). An issue board's Timeline
Tile (R-10093 (The Timeline Tab) [10093-T1]; every issue board's since dashboards-skill/34, a board in flight its steps so far) draws the time
of each visit of a run step (sizing, research, plan, …, qa, remediation, document, landing, merge; a tracking board's own steps), each visit an entry of the Tile's Legend with its start → end and its duration (admin-team/dashboards-skill/32),
coloured by the **kind of work** its step is, four hue families, each named in the Tile's own Legend of families with the steps it drew:

| Family | Its steps | Hue | Light: first → last | Dark: first → last |
|--------|-----------|-----|---------------------|--------------------|
| **planning** | sizing, interview, research, architecture, plan; a tracking board's sub-issues (its last planning, after its plan lands), an older board's boards | blue | `#5596de` → `#1d5cab` | `#3a7fd0` → `#80b6f0` |
| **build** | branch, implementation (a tracking board's: its units' runs) | teal | `#1f9294` → `#0c5c61` | `#1a8a8c` → `#4cc4c2` |
| **checking** | qa, remediation | purple | `#b67ad0` → `#84409f` | `#a35cbd` → `#d095e6` |
| **landing** | document, landing, merge (the Document step, the land's preparation on the branch, and the land's two steps, admin-team/dashboards-skill/35; an older board's landing, state-boards and merge, or its landing alone) | deep indigo (light) · pale indigo (dark) | `#2e3d99` → `#1d2870` | `#b8c4fa` → `#d4dcfd` |

The steps of a family take **distinct shades of it**, lighter to darker in the steps line's order on a light surface (darker to lighter on a
dark one: the first step nearest the surface, the last the strongest), mixed between its two ends (`--wk-<family>-a`, `-b`); a family of one
step takes the middle of its two ends; a step's repeats (Quality Review 2, Correction of Quality Review 2) share its shade. The colour is the Bar's
segment and the **mark in front of each step line**: filled for a visit the Bar draws, outlined for one it does not (a bound not recorded),
and the Tile's Legend says so. The families stay clear of the status colours and the research scale (no green, yellow, orange, red or pink:
every shade is in the system palette's hues, 175°–295°) and of the accent (the in-progress FullPulse), and every shade is at least 3:1 against its
theme's Card surface. They share that hue band with the system slots, as nothing else is left once the statuses and the accent are reserved;
the Tile's Legend of families says what they mean there, and a system's colour is never read off the Timeline Tile. A step outside the four
(none today) keeps the neutral ink, as "other". The same families colour the runs drawn on one clock on the repository work board, the
org work board and the tracking board (R-1199 (5. The repository work board) [1199-T11], "The runs on one clock"; the display build's wave B), each
visit's segment at its step's shade as its run's record gives it (`family`, `shade`); the work boards, which have no other use for them,
carry the same values on that figure alone, light and dark. A time not in the record is drawn "—", never guessed; a visit without both times is not drawn.
The time the run waited on the user, from a blocking question to its answer, and a stretch when the run was not running are no visit's and
no figure's, and are not mentioned: no line of the visits Legend, no mark, no segment of the Bar and nothing in the sub-line; their time
simply drops out (R-10092 (The KPI Tiles) [10092-T1], "Waits on the user are not active time", "A run not running is not active time").
An **approximate** time — on a board backfilled at the user's request only, the time a step's update reached the team (`asBuilt.approx`) — is
drawn "≈", never as a recorded one, and never crosses a recorded time (R-1196 (2. The four columns) [1196-T2]). The running step of a board in flight runs to
"now", its time and the figure "so far", except while the run waits on the user, when none runs. The same colours draw each KPI Tile's
**Tracer** (§12): from the Tile up to the part of the Timeline
Tile it belongs to, in its steps' kind of work, labelled with their time.
The Tile's figure is the sum of the visits its Bar draws, never baseline to built: a visit left out of the Bar is left out of the sum
(admin-team/dashboards-skill/28).

**Work in progress and the next one up: two accent marks.** The accent colour marks two things
and nothing else, each with its own look and its own Legend entry (the charging Arrow, below, is
the in-progress mark of a connector):

- **In progress** — the thing currently being worked on (an issue board's `wip.current`, an active
  run on the repository work board; on an issue board its as-built Pill reads `▶ in progress` in the accent, solid) carries a **FullPulse**: a solid accent Ring inside its edge, a faint
  accent wash, and an interior that breathes in and out (a slow CSS animation, ~2 s). Under
  `prefers-reduced-motion` the FullPulse holds still at its middle strength, so the mark stays as
  distinct without moving. While the run waits on the user it stops to the Ring alone. A
  tracking board's unit in progress carries its own run's live state, mirrored from its board
  (R-1197 (3. Work in progress) [1197-T3]), and its mark stops to the Ring alone while that unit's run waits on the
  user, even when the rest of the board works on.
- **Up next** — the next unit of a tracking issue (`wip.next`), named but not started, carries a
  **still outer Ring**, an accent outline outside its edge, plus a static **UP NEXT**
  Tag. It never animates and never reads as building or active; a blocker that has not landed
  adds a yellow "blocked by #n" Pill, the blocked Pill (a unit not filed yet as an issue named "unit k · its slug", plain
  text, until it is filed: R-1197 (3. Work in progress) [1197-T4], `unit.blockedBy`).

Two more marks belong to the work in progress on an issue board, and to nothing else
(R-1197 (3. Work in progress) [1197-T5]): the **charging Arrow**, the connector into a Verdict Cell whose verdict the plan
step is writing, a battery of accent segments filling left to right (held still, filled, while the
run waits on the user and under `prefers-reduced-motion`); and the **live indicator**'s dot in the
header of an issue board or the live repository work board, ink, never a status or accent colour, a **FillPulse**
while the view is live and changing, which holds still after a quiet spell, while the run waits on the
user, when its data cannot be read and under `prefers-reduced-motion`. Nothing else animates but a Switch's knob (§12),
which slides in a short transition when it is clicked and jumps under `prefers-reduced-motion`. The
in-progress mark is exact: it marks every Cell being worked on, however many, and nothing else; a whole column carries it
only while the Rows being worked on are unknown, or while the work touches no Row (an implementation stage that builds no Row
marks the whole As built column, R-1197 (3. Work in progress) [1197-T6]). No check limits how many carry it. While a tracking board files its units as
sub-issues, each unit Row's label carries its own FullPulse while its issue (on an older board, then its board) is being made, and
stops when that one is done (R-1197 (3. Work in progress) [1197-T7]; admin-team/dashboards-skill/28). **A column at work is one FullPulse on the
column itself** — its band and head on a board's Timeline, round the Cards on its As built Tab — never each of its Cells lit; held
still as the Ring alone while the run waits on the user, static under `prefers-reduced-motion`, with its own Legend entry. A
layout that draws no column (a board's Timeline at phone width stacks its Rows) puts the mark on each of that column's Cells.

**Research state: the research scale.** On an issue board, a Row the run's research questions name
carries a **Ring** (its Considered Cell's border, never a fill) in a status spectrum of its own, from
red to green: **red** planning (the question is being drafted), **orange** researching, **orange
with a check** returned (awaiting verification), **yellow** verifying, **green** complete (kept until
the plan is accepted). A Pill in the Cell's head says the state with its glyph and word, and the
Design Tab's Legend names each state it drew. The research Ring and the in-progress FullPulse coexist: the
FullPulse is the activity, the Ring the research's progress (R-1197 (3. Work in progress) [1197-T8]).

**Line and fill encodings.** Solid = built, done, decided. **Dashed = planned or pending**, on
every Tab of every board but one, and dashed means nothing else. The exception is an issue board's
Consequences Tab, which draws nothing dashed (above). No ruleset may use a dash for anything else:
diagram furniture is solid — sequence lifelines and boundary frames faint and solid, a return message
a thin solid line told by its open arrowhead — and only a planned lifeline, message, element or
relationship is dashed. `check-board.js` fails a dashed element that marks nothing planned or pending,
on every Tab of every kind of board, every C4 view included, and a `workspace.dsl` style that dashes
a tag other than `Planned`. Dotted = standalone or conditional where a ruleset uses it. Filled vs
outlined only where the Legend says what it means.

**Themes.** Every colour is a token on `:root`, redefined for dark mode; status and system
colours are validated for contrast in both themes (the `dataviz` skill's validator). Dark mode
is selected, never computed by flipping. Every dashboard type — system, supersystem and repository
boards, issue boards, tracking boards, the repository work board — carries a **theme Switch** in its header, right
of the breadcrumb: a Switch (§12) with ☀ light at its left end and ☾ night at its right, its knob at the palette shown
(checked while night). Until it is clicked the board follows the system setting (`prefers-color-scheme`); a click picks
the other palette and remembers the choice across boards and reloads (`localStorage` key `dashboards-theme`, shared by
every dashboard of the same origin, applied in the board's head before its first paint). It only selects one of the two
palettes the board already defines (`:root[data-theme]`); it adds no colour, and the Switch itself is drawn in the neutrals.

The elements these colours apply to are named in §12, one name per function.

## 2. Legends
{"name":"2. Legends","code":"G-S-DB-L","id":1183}

Every Tab, Panel or board shows a visible Legend (`class="legend"`) listing exactly the encodings
it uses — the system swatches present, each status colour with its glyph and word, dashed,
dotted, the in-progress FullPulse, the up-next Ring — and nothing it doesn't. A Legend that promises
an encoding the Panel never draws is a defect; so is an encoding with no Legend entry.

**Figures.** A Tile that counts states carries a segmented Bar of them, wherever it stands: an issue board's row of KPI Tiles (a tracking board's as much) is a Panel too, and every Tile carries a
segmented Bar of what its figure counts (by group, verdict, state or qa pass, R-10092 (The KPI Tiles) [10092-T2]), in the colour coding of §1 (a system's colour, a status
colour, a neutral; dashed for what is pending), and **each Tile carries the Legend of its own Bar, inside the Tile**, naming exactly the
segments that Bar drew: no Legend row is shared under the Tiles, so every Tile keeps its full share of the row. The
repository work board's Runs Tile (every run by its state) and its Landed Tile (landed, merged, complete, and the closed ones it does not count) carry one
too, each with its Legend inside the Tile. An issue board's Timeline Tile, at the top of its Timeline Tab with the KPI Tiles below it, carries
the time per step visit (§1, "Steps"), coloured by its kind of work, and two Legends: the families it drew, each with its steps' shades, then one entry per visit with its step's mark, its start →
end and its duration, a visit without both times left out of the Bar, its mark outlined, and named in its sub-line; its figure is the sum of
the visits the Bar draws. A Tile that counts one state (the repository work board's Active, Waiting, Up next, Not started) has
nothing to segment and carries none, and so do the state boards' Tiles: they are counted facts, read from the code where the board's
figures give them and written by hand otherwise, not states, so there is nothing a Bar would divide. The one Bar among them, the Types
Tile's StatBar of the public share (R-1207 (3. Tabs) [1207-T3]), carries its words inside the Tile. The definitions of the figures, one each, stand
in one Legend under the strip, since each would repeat in every Tile (the display build's wave S). The keys of the change since the
previous stamp and of the line over the stamps, which every figure's Tile carries alike, stand in that Legend too.

**Sections.** The Guarantees and the Context are Panels too: each carries a Legend under its guarantee Cards or its Cards, generated from what
they draw (the system swatches, a planned Row dashed, a gap, the test-set Bars' one neutral series, the Badges and their meaning, a
tracking issue's chain StepBar's states, a board's unit states), and none where they draw no encoding.

**Ledes.** The Legend says what the encodings mean, so a Tab's lede does not: it is at most one
short line, and only for what the graphic and its Legend do not show (what to click, a fact the
picture cannot carry), or nothing. This holds on every board: the issue boards' Tabs, the system,
supersystem and repository state boards' Tabs, the repository work board's.

## 3. A board is a template plus data
{"name":"3. A board is a template plus data","code":"G-S-DB-T","id":1184}

A board is never hand-edited. Its content lives in a data file beside it (`workspace.dsl`,
`systems.json` and `state.json` for system boards; `plan.json` for an issue board; `board.json` for the work
board), embedded **verbatim** into the board by the set's `embed.js`. To change a board, change
the data and re-embed; to change the look, change the template and re-embed every board that
uses it. The set's checker fails a board whose embedded copy differs from its data file.

**Go off the template.** A new board or board starts as a copy of its template (the repository's
`_template/` if it keeps one, else this skill's) and changes only what its facts require: the
data file, and on a system board the `MODEL`, the hand-written Panels and the header. Anything
else it changes is a divergence (§7). An issue board or the repository work board is its template plus its
data, byte for byte (`new.js`, `board.js`, or a copy and `embed.js`). A system board keeps the
template's CSS, Tab set and renderer script.

**The displays block.** Every template carries one block of script, the same text in each (`/* displays:begin` … `/* displays:end */`),
through which the displays added in the templates' code slots draw (the marked regions of a template's or a script's code, each written
by one owner; R-1215 (Files) [1215-T1], `verify/slots.js`; no board element, and not a SlotBar's slot): a display registers itself with its
host (`addDisplay()`), is drawn only while its host is shown and again once it is shown after a redraw, and an error in it draws one line
in its place, "This part could not be drawn from the board's data; the rest of the board is unaffected.", while the rest of the board
stands. The board keeps one selection across a live redraw: a key, or a list of keys (a day of the flow choosing its issues), that any
display may mark and choose; every element of a chosen key is marked, and the display that chose them shows them in the inspector. An
issue is chosen by one key on every board and in every display, its repository in full and its number, "<owner>/<name>#<n>"
(`issueKey()`); other kinds of key take a prefix of their own ("day:2026-11-03"; an issue or tracking board's Row, "row:<id>", `rowKey()`, the same Row in every display there). A display adds to
what an existing renderer draws only where the renderer asks (`hook()`), each addition guarded alike; on a state board the component
map's entry in the inspector is one such place, so a display can say there what the part it shows is on its own Tab. The Tabs the
displays bring are added by the renderer at load, only where a display in them has something to draw and the Tab's label is decided;
their labels are in the template's labels block, beside its names block, and where they go in its places block. A board made from a
template carries the block, its code slots and their markers as the template has them; a divergence never writes in a code slot.

**The footer.** Every board ends with one line: "Corresponds to `<source>`." and the authority sentence,
and nothing more. The source is the data file the board renders from: an issue board's
`<folder>/plan.json`, the repository work board's `docs/plans/board.json` (`docs/plans/.live/board.json` for the
live view), a system board's `workspace.dsl`, a supersystem or repository state board's
`docs/dashboards/systems.json` and `workspace.dsl`. The authority sentence is "Code and the Markdown
beside this board are authoritative on any conflict." on an issue board and the repository work board, and "Code is
authoritative on any conflict." on a system, supersystem or repository state board. A plan or tracking board
adds "Columns 1 to 3 are written once; column 4 records every difference."; no other board has columns.
No baseline, landed-state or "maintained by" clause: the header and the WIP Panel carry the stamps. A
system board's divergence list stays in the footer's comment (§7). `check-board.js` fails a footer that
is not in this form.

## 4. Facts
{"name":"4. Facts","code":"G-S-DB-F","id":1185}

A dashboard tells the truth about a named commit. Facts come from the code, the documents in
the repo, the issue tracker and the pipeline's own reports — never from memory of what a
system "usually" does, and never invented to fill a Panel. An empty Cell that says "not yet
documented" is correct; a plausible guess is not. A system board shows the code as built at the commit it names
(R-1214 (10. State boards on a branch: the data-only path) [1214-T1]); anything planned is drawn dashed and tagged, and never as built. An issue board's first three
columns are written once and never rewritten to match what happened; the fourth records every
difference.

**No grades.** The rule covers only the **grades** of the `/resolve-issue` pipeline (grade 1 to 4, the size of an issue's work:
R-10023 (grade) [10023-T2]), in every form, and nothing else. A dashboard never shows an
issue's grade: no "grade 3", "a grade-3 change", "graded" or "re-graded", in a Chip, a Badge, a column, a chain node, a Legend, a lede
or any text the presenter writes. Say what the work is instead: one system, a bug fix, docs only, a tracking issue. The grades stay in
force everywhere else.
No open work board holds a grade (`check.js` fails `GRADE ON THE BOARD`: the field `level`, its old key, or `grade`) and state boards
hold none; a closed work board keeps any it holds (R-1179 (Diverging, checking, fixing) [1179-T1], "Closed work boards"), and no board renders them,
the Source Tab included (`plan/scripts/levels.js`). A pipeline fact that names one ("inside grade 3", "a grade-3 re-pass", "Label
grade: 3") is reworded before it is written — the scope phrase becomes the unit's or the
issue's scope, the grade is elided before its noun, the label dropped — and left out only where a grade would remain
(`system/scripts/levelrefs.js` `scrubLevels()`, which `apply-event.js` and `apply-state.js` run); a quotation (a plan excerpt) elides
it with "…" instead, as a quote is never reworded. An unnumbered mention is one too: "the recorded grade", "graded" and "the grade
re-check" read "the recorded sizing", "sized" and "the sizing re-check" (dashboards-skill/33); no other kind of level is a grade, so a
log level's, a C4 level's and a documentation level's words are not touched, nor the old test levels a landed document keeps. **A test
set is called by its name, never by a number** (R-10025 (set) [10025-T1];
admin-team/dashboards-skill/35): a set written by its old number ("L2 test", "tests (L3)", "regression test (L2)", "L2 component test",
"L4a deterministic") is written by its set's name by the fast path ("component test", "tests (integration)", "deterministic"; "L4",
the three project-wide sets together, "project-wide"; `levelrefs.js` `nameTestLevels()`), and `check.js` warns on one a board still
carries (`TEST SET BY NUMBER`), as `check-board.js` does on one a state board shows or carries.

**No internal names** (dashboards-skill/33). Nothing a board shows or its data carries — its text, its Labels, its data blocks, its
comments, the fixed text of its template — names the pipeline's agents, sessions or roles, refers to the approval flow or states a
grade (above), as R-126 (Internal names — what committed content never names) [126-T14] lists them with what is fine. Say what
happened instead: "accepted", "a plan re-pass", "the fixes", "the land is accepted and being merged". Fine on a board as well are the
steps' own names (research, architecture, plan) and a halt's "waiting on you". How a name the list bars is found, and what only
resembles one, is the baseline's, R-1120 (Matching a term) [1120-T1], which the board
scripts apply through the finding tool, `~/.claude/tools/finding/`, the code the commit scan runs: `system/scripts/namerefs.js` and
`levelrefs.js` hold no copy of the list and keep only the board's part (a board's data walked, its comments read as the commit scan
reads an HTML file's, a fact reworded). The data follows: the remediation routes' ids are `on-the-spot`,
`remediation` and `re-plan-then-remediation` (the older `rookie-dev` and `planner-then-rookie-dev` are read alike), the template's
placeholder mark is `fill:` (a `presenter:` mark is migrated by the splice), a progress note is labelled by the work it reports ("research
· <slug>", "code check"; a Quality Review's three checks "documentation check", "code check", "test check", dashboards-skill/52).
`apply-event.js` rewords a pipeline fact through `system/scripts/namerefs.js` `scrubNames()` before it
writes it — the agent phrase dropped ("accepted by the admin team" → "accepted"), a possessive made the article ("the planner's re-pass"
→ "the re-pass"), a role's work named as the work ("a planner re-pass" → "a plan re-pass", "code-reviewer" → "code check",
"documentation-reviewer" → "documentation check", "qa's test-inspector" → "the review's test check": the progress notes' labels), an aside
on the approval flow dropped — and leaves the text out, telling the presenter (`enrich: yes`), where a barred name would remain.
`board.js`, `org-board.js`
and `fill.js` are writers under the same rule (`namerefs.js` `cleanWritten()`): `fill.js` rewords the text it is given and refuses, naming the
field and the name, a text that would still hold a barred name, for the presenter to reword; `board.js` and `org-board.js` pass the
prose a work board copies from a board's data (a Row's detail, a pass's note, a chain unit's name) through `cleanWorkBoard()`, whatever wrote
it and however long ago, and a text it cannot reword gives way ("Waiting on you." on a halted Row, nothing elsewhere). `check.js` and
`check-board.js` warn on any name left in a board (`INTERNAL NAME`), never failing it: text a board already stores is corrected through
`fill.js` (`wip.waitingOn`, `wip.detail`, `trailFix`; R-10099 (The fast path) [10099-T1], "A fill merges, so events keep applying"). An
issue's title is quoted verbatim and left out of the scan. The pipeline's names stay in force everywhere else: in these rules, the
scripts' summaries and the template's code (the progress notes' file names are the agents' own, and the template holds only the stems that map them to the work they report, never a file's name). The org work board keeps no rewording table
of its own: a source of its text that carries a name is fixed at that source (R-1204 (10. The org work board) [1204-T2]).

**A qa pass is named "Quality Review N"** (admin-team/dashboards-skill/quality-review-label, admin-team/dashboards-skill/board-wording).
A board shows the qa step as "Quality Review" and names each pass of it "Quality Review N" ("Quality Review 1 · approved", "Answering
Quality Review 2"), never "qa pass N" or an ordinal; a pass named with no number is a "review" ("no additional review", "the next review",
"the review approved"), and what a pass returns is its "findings" ("Quality Review 1: 18 findings"). **Its findings line** orders the
count, then the severities, then the kinds (admin-team/dashboards/call-5): "18 findings (2 minor, 16 other; 3 documentation, 15 code)",
the severities minor, then other (a qa report's own words after them, as it wrote them), the kinds documentation, test, code, each zero
left out, the count the kinds' sum (the severities' where no kind is counted); a pass that counted none reads "0 findings" in its card.
One line wherever a pass's findings are worded — the trail entry and the detail `apply-event.js` writes, the step Panel's Quality Review
card, the WIP Panel's Quality Review Pills, a tracking board's mirror of a unit's run — from `passnames.js` `findingsWords()` and the
templates' copy of it; the order before it ("18 findings (3 documentation, 15 code; 2 minor, 16 other)") is an older wording, reworded
by every rewrite as below. **Its checks** go by the check (dashboards-skill/52): "documentation check", "code check", "test check" — the
labels of the progress notes that report them and the words `scrubNames()` writes for the agents that run them; the documentation check's
label before it, "documentation review" as the scripts wrote it (lowercase: "the documentation review pass"), is an older wording,
reworded by every rewrite as below, and the Document step's stage "Documentation review" is a stage's name, not it. The step that acts on the findings is
named by its route: a "Correction" for the `on-the-spot` and `remediation` routes, a "Resolution" for `re-plan-then-remediation` (a route
not recorded yet reads "Correction"); the one answering Quality Review 1 stands bare, a later one names the pass it answers ("Correction of
Quality Review 2"), and none is called a "loop". A halt during it names it by its route alone, with no pass: "Halted at Correction",
"Halted at Resolution", "Held still at Correction", never "Halted at the Resolution of Quality Review 2" (admin-team/dashboards/call-3);
every other halt names its step as before ("Halted at Quality Review", "Halted at the plan"), and a resume, an escalation and the step
Panel's heading keep the visit's name ("Resumed at the Correction of Quality Review 2"). Every other step goes by its name ("Implementation", "Document", "State boards"), the
Document step's commit stage by "Document commit", and an open point's "raised" by the step that raised it ("raised during Implementation,
stage 3", "raised at Document"). The ids stay as they are: `qa`, `remediation`, `state-boards` and `document-landing` in the data and the
events. The names are the scripts' and the templates', never free text's (`plan/scripts/passnames.js`, the templates' names block):
`apply-event.js` composes every name it writes and rewords an older wording ("qa pass N", "no new qa pass", "qa next", "Halted at qa",
"Remediation for …", "the remediation loop", "Halted at the Correction of Quality Review 2", "Document-landing commit", a findings line
with its kinds before its severities, "the documentation review pass") in any text it takes from the facts, every rewrite of a board
(`lib.js` `resolveBoard()`: `apply-event.js`, `embed.js`, `fill.js`, `new.js`) rewords the older wording the board already holds, and
`board.js` rewords the repository work board it generates. `plan/scripts/check.js` fails a board not landed, and the repository work
board, that still holds an older wording (`BOARD WORDING`), and warns on a landed one, kept as it landed. An
issue's title, quoted verbatim, code and the data's keys and ids (the `qa-pass` event) are left as they are.

**An issue's title is quoted verbatim** (admin-team/dashboards-skill/28). Wherever a board shows an issue's title — an issue board's issue
line, a roadmap item, a follow-up, a work-board Row, group, roadmap item or unscheduled issue, a state board's Context and its "last amended
by" note — it is the issue's own, never reworded and never elided; on the org work board a private repository's name in it is elided (R-1204 (10. The org work board) [1204-T3]). Grades are internal to the pipeline and never part of an issue, so
a title that names one is a **defect in the issue**, not in the board: `plan/scripts/check.js` (on `plan.json` and `board.json`) and
`system/scripts/check-board.js` (a state board's Context titles and `lastAmended.title`, and in its browser pass every title the board marks
`data-issue-title`) flag it, `ISSUE TITLE NAMES A GRADE: #n`, as a warning and never fail the board for it, and `apply-event.js` and
`apply-state.js` name it in their summary's `issue defects`; the admin team retitles it on GitHub, removing the grade. The rule above
holds for everything else on the board, the quoted titles' text aside (`levelrefs.js` `issueTitleRefs()`, `titleSkip()`). **A slug
made from the title** is left out the same way (the user's decision of 2026-11-14, batch-8/q-54): a plan folder's name, `<number>-<slug>`,
wherever a path puts it — the board's slug, the plan folder, a board's path and a link to a board or into a folder, a report's copy, a path
a text cites — is no grade to any scan of one (`levelrefs.js` `maskSlugs()`: `check.js`, the feature probes, the browser pass, and the
fast path's rewording, which writes a fact that cites such a path as it is), and is flagged nowhere: the title it was made from carries
the flag. **The slug inside a branch's name** is left out too (the user's decision of 2026-11-14, batch-8/branch-slug): the `<number>-<slug>`
a branch carries after its issue (`<type>/issue-<n>-<slug>`, or `issue-<n>-<slug>` in a repository whose pattern has no type) or after its
type (`<type>/<n>-<slug>`), wherever the branch stands — a board's branch, a tracker's, a state board's as-is stamp, a fact that names it;
the rest of the branch, and a branch that carries no issue number, are read as any text is. The same token in prose with no path around
it, a file's name and an anchor are no slug, and a grade there is found as anywhere else. The C4
model's levels and the documentation levels are no grade: the rule does not touch them ("Level 1 · System Context", "level-1
KDoc"), nor the old test levels a landed document keeps and a board quotes ("Level 2 — component", "L1 gating"), which the fast
path writes by their set's name wherever it writes a fact (above). `plan/scripts/check.js` fails a board whose text names a grade,
and the browser pass, on a board that gets one (a divergence, §8), fails a board that shows one (`GRADE REFERENCE`;
R-126 (Internal names — what committed content never names) [126-T15] §3 holds the forms and the finding tool finds them, the
grade's forms only, never an old test level's, a documentation level's or a C4 level's label; `system/scripts/levelrefs.js` keeps the
board's part: the slugs and the titles left out, the extent a quote elides, the rewording). On a board that gets no browser pass, `check.js`'s scan of
the data holds an issue board and the repository work board; a grade in a state board's text is found by the admin team's scan of
the commit that carries it, which blocks that commit.

## 5. Context, roadmap, work
{"name":"5. Context, roadmap, work","code":"G-S-DB-CR","id":1186}

Below the main content, a section headed **Context** (never "secondary") holds the roadmap
with each item's issues mapped under it, the unscheduled issues no roadmap item claims, and
the plans and documents. System boards and issue boards link each other both ways: a system
board's Context lists the issue boards that amended it; an issue board names its systems and
links their boards; the repository state board links the repository work board.

**An issue's number and its title.** Where an issue's number and its title appear together — a
unit Row, a roadmap item, a work-board Row or group heading, the WIP Panel's unit lines, the
inspector's unit entry — they are **two links**: the number opens the GitHub issue, and the
title opens the issue's own board, or stays plain text while it has none. An issue's title is quoted verbatim (§4); a unit's name, the
presenter's, is not a quotation. A tracking board's
unit Row is the example: `1. #61 Shared build logic`, where `#61` opens issue 61 on GitHub and
"Shared build logic" opens its board. Where **only one link fits** — a bare `#n` in text, a
chain node, a "blocked by #n" Pill, a deferred Badge, the "part of #n" Chip — the `#n` opens the
issue's board when one exists and the GitHub issue while none does. A small "GitHub ↗" link
sits beside such a lone `#n` only where the board offers no other way to reach the issue, on an issue board (a system board has none, §7). A link
never points at a file that is not there (R-1195 (1. Files) [1195-T1]), nor at a private claude.ai page, which
no reader but its owner can open.

**Links to the shared boards, and the live views first.** The template-fixed links of every board — the repository work board, the repository state board
`docs/dashboards/index.html`, a system's board, `docs/plans/README.md` — point only at files that exist: an issue board and the repository work board
take them from their data (`plan.json` `links`, `board.json` `links`, which `embed.js` and `board.js` set from the files on disk), a state
board from its hand-written HTML and its `WORK_BOARD` line, and the words stay plain text while the file is not there; `check.js` and
`check-board.js` fail a dead one (`DEAD LINK`). Every link to the repository work board opens the **live view first**: the live repository work board on this
machine (`docs/plans/.live/index.html`, named by the marker `docs/plans/.live/index.js` that `board.js --live` writes in each checkout of the
repository), else the committed `docs/plans/index.html` (on GitHub or another clone), else plain text. Every Markdown document a board
links opens its **rendered copy** when one is on disk (`docs/plans/.live/docs/`, R-1195 (1. Files) [1195-T2]), else the `.md`; a "(§n)" reference
opens the copy at that section. Every link to an issue's board opens the **newest board of that issue on this machine** first (a run's
board in its worktree, a landed issue's live view copy), named by the marker `docs/plans/.live/boards.js` that `board.js --live` writes in
each checkout, and an issue or tracking board that is an older copy says so and links the newest (R-1195 (1. Files) [1195-T3], "The newest board on
this machine"); a board with no marker (a clone elsewhere) keeps its data's links.

**A state board is as-is.** The part of a system, supersystem or repository state board above its Context — the header, the Tabs, the Guarantees —
shows the code at a named commit and names no issue: no "#n", no "last amended by" Chip, no "planned by #n"; a planned part links its
issue board by name ("its plan") where one exists. The issues are in the Context Panel: its roadmap and issue lists, and the last
amendment, said there ("last amended by #n title").

The rule holds on every board. The issue boards and the repository work board take their board links from their
data (`embed.js`, `board.js`); a system, supersystem or repository state board takes them from its `BOARDS`
map, filled when the board is written, and its hand-written HTML marks a title link
`<a data-board="N">` and a lone `#n` `<a data-issue="N">`, which the board resolves at load
(R-1210 (6. Context on a system board) [1210-T1]). Where the board's Context lists an issue's number and its title — the roadmap,
the unscheduled issues, the "last amended by" note — they are the two links of this section.

## 6. Boards are self-contained
{"name":"6. Boards are self-contained","code":"G-S-DB-SC","id":1187}

Inline CSS, JS and SVG; no external resources (an issue board's or the live repository work board's own
sidecar, `plan.js` or `board.js` beside the board, is its data, not a resource: the board renders
without it and re-reads it only while its run is live, R-1195 (1. Files) [1195-T4]; nor are a live work board's spoken clips, which it reads from
its checkout's git-ignored `docs/plans/.live/sounds/`: the board renders, and chimes, without them, "Sound" below); a face a board sets is embedded in its style as a `data:` URI,
subset to the characters the boards write, with its copyright and licence named beside it (the issue and tracking boards' Barlow and
Barlow Condensed, SIL Open Font License 1.1, the licence's text in `templates/fonts/OFL.txt`); light and dark; no horizontal scroll at
phone width (diagrams scroll inside their own frame); every control reachable by keyboard (every tablist: Left and Right, Home and End, one
Tab in the Tab order, a roving tabindex);
under 16 MB. On a wide desktop screen (over 1500 px) every board — system, supersystem and repository
state boards, issue and tracking boards, the repository work board — uses most of the window rather than a fixed measure,
so the issue boards' timeline columns, the Cards, the Guarantees, the C4 canvas and the tables get room;
prose keeps its own line length, and a diagram drawn to a fixed aspect grows to at most 1280 px wide,
so it is never smaller than in the 1280 px layout and never outgrows the screen.
**The header.** Every dashboard type — system, supersystem and repository state boards, issue and tracking
boards, the repository work board — lays its header out the same way. The topbar runs across the top: the
breadcrumb, and right of it the live indicator (issue boards and the repository work board: the live repository work board follows the runs, the committed one
reads "not live · as of" its generation; a state board has none), on a work board while it follows a live run the sound Switch ("Sound",
below), the inspector Switch (below) and the
theme Switch. From 940 px wide the rest is two halves: the **intro** — the title (on an issue board `#n · title`, its `#n` the link
to the GitHub issue), on an issue board the issue line (the issue's title on GitHub, and nothing else), and the
function paragraph — fills the **left half**, the function stretched across it rather than held to a
prose measure; the **Tags** stand in the **right half** beside it, each a small Card with its label
over its value, growing to fill its line, a long one (a tracking board's chain, three systems or
more) across the half (on an issue or tracking board, in its timetable look, R-10096 (The Tabs) [10096-T1], "The look", the Tags are the cells of a
ruled facts table, two to a line under a heavy rule, each its label over its value, a long one across both: the same Tags in the same
order, drawn as a table rather than as Cards). Under 940 px the two stack, intro first, and the Tags wrap as Chips with the
label before the value. A Tag is a fact with its label (`<span class="ck">label</span> value`); one
fact is one Tag (the board's systems are one Tag, each system with its swatch), and no Tag repeats what the KPI Tiles count or what
the footer names (an issue board and the repository work board carry no "board" Tag: their source is in the footer and the Source Tab's data view); a board's
hand-written header keeps the same form (R-1206 (2. The sources of a system board) [1206-T1]).

**The inspector Switch** (admin-team/dashboards-skill/inspector-switch). Every board with an inspector — system, supersystem and
repository state boards, issue and tracking boards, and the repository and org work boards while a display on them can open entries in
the inspector — carries an **inspector Switch** in its topbar, left of the theme Switch and in
its look (a Switch, §12): the word "inspector", then the track, its knob right and its track filled while the inspector is shown. The
inspector is shown when a board opens until the Switch hides it; the choice is remembered across boards and reloads as the theme's
is (`localStorage` key `dashboards-inspector`, shared by every dashboard of the same origin, applied in the board's head before its
first paint; on the work boards, by the inspector's own script before the board's first render, and nothing of the inspector is drawn
before it). Hidden, the inspector leaves the stage and the Tab's content takes its width. Clicking an item while it is hidden — a
Cell, a Card, a component, a thread, a step, anything that writes into the inspector, a Tab aside — shows it again and flips the
Switch to shown. **The inspector's Hide Button** (admin-team/dashboards/inspector-hide-button, the user's decision of 2026-11-07): the
inspector itself carries a Button (R-1116 (2. Specific elements) [1116-T1], Button) in its head, right of its heading — an eye struck through, an inline SVG drawn in the
current text colour, and the word "Hide" beside it, in the boards' neutrals (never the accent or a status colour), its accessible name
"Hide the inspector". It hides the inspector exactly as the Switch does, driving the same remembered state, so the Switch is always in
step (unchecked once it is hidden); the focus moves to the inspector Switch in the topbar, which, or an item clicked, shows it again. The
Switch stays. A board whose inspector was drawn before the Button gets it from its renderer, its heading wrapped with it. The repository
and org work boards carry both only while their inspector stands (R-1199 (5. The repository work board) [1199-T6], "The inspector").

**Sound** (the user's decisions of 2026-12-13). The work boards are the issue and tracking boards, the repository work board and the org
work board. While one follows a live run on this machine, it announces each step and each stage a run completes (`plan/RULES.md` §3,
"Sound"). It plays a chime it makes itself with the browser's audio, then a recorded voice naming what completed: for a step, the
repository and the steps, "WebTools has completed Research. Now starting Plan.". The board stores no
sound file for the chime, and no generated chime or effect is ever stored or committed. The voice clips are speech only, in one voice. They
are kept in `templates/sounds/` with their transcripts in `sounds.json`, whose words are checked as a board's are (§4), and the voice and
the model they were made with. A board reads them
only from its checkout's git-ignored `docs/plans/.live/sounds/` (`plan/scripts/sounds.js`). They are never embedded, never committed and
never mirrored, so a board elsewhere, such as a clone, plays the chime at most. The three templates' sound code has one source,
`templates/sounds/board-sound.js`, which `plan/scripts/sounds.js --templates` writes into each; `verify/cases-sound.js` fails a template
whose copy differs from it.
**A repository's name clip** is made as soon as a repository with none is seen (the user's decision of 2026-12-13). `board.js --live`
names it in its summary (`live: sound: no name clip for …`), and `org-board.js` lists it under `noNameClip`, each with the clip's file and
its words, the repository's name. The presenter reports it under **Not done / blocked** with that file and those words, and the
admin team's Coordinator makes it at once in the same voice and model (the presenter has no voice tool); the presenter then lists it in `sounds.json`. Until it exists the board skips
the clip and speaks the rest.
**The sound Switch** stands in the topbar left of the inspector Switch, or of the theme Switch where there is none, and in their look: the
word "sound", then the track, its knob right while the sound is on. It is there only while the board follows a live run: a committed or
published board follows nothing and carries none. It is on when a board opens until it is turned off, and the choice is remembered across
boards and reloads as the theme's is (`localStorage` key `dashboards-sound`). A browser plays nothing before the first click or key press on
the page. Until then the board stays silent, the Switch's knob faded and its title saying why. After it, the board plays for as long as the
tab is open, a hidden tab included, though perhaps late where the browser slows a hidden tab's timers.
**Once across the boards.** One completion reaches the issue board, its tracking board and the live repository work board together. The
first board open on this machine that is able to play it claims it, and every other board leaves it (`localStorage` key
`dashboards-sound-said`, by repository, issue, and step or stage, for three minutes). A board whose sound is off, or whose page has not
been clicked, claims nothing. Boards opened from different origins, such as a file and a local server, do not share the claim. The state
boards have no sound: they follow no run.

**Sidecars.** An issue board's `plan.js` (and the repository work board's `board.js`) is committed with its board: a clone opened from disk then polls it
while the run is live, as the board on this machine does; the committed repository work board, which is not live, reads it but never polls.

Each template is checked for this once, in a browser, by the user, from what the presenter's
report lists (§8); a board inherits it from its template, and gets a browser pass only where it
diverges (§8).

**Times.** The data keeps every time as a UTC ISO stamp (`2026-10-23T01:55:00Z`), as now. A board
shows each one in the viewer's own time zone, with the zone's abbreviation ("23 Oct 2026, 03:55
CEST", or the locale's equivalent), as a `<time>` whose `datetime` and `title` hold the exact UTC
value. This covers every time a board shows: the WIP Panel's since and updated, the units' run
mirrors, the trail, milestones, the repository work board's generated stamp, and an as-is stamp where it
carries a time. A date alone stays a date. Hand-written HTML (a system board's header or Panels)
writes a time as `<time datetime="…Z">…</time>` and the board localises it. The checks never depend
on the machine's time zone: they compare against the UTC source, and the browser pass, on a board
that gets one (§8), fails a zoned ISO stamp left as plain text outside code and the Source Tab (a work board's data view and, on an issue board, its
plan's forms).

## 7. Divergence
{"name":"7. Divergence","code":"G-S-DB-D","id":1188}

The global template is the general one; a repository may keep its own under
`docs/dashboards/_template/` or `docs/plans/_template/`. When a board may diverge from a template,
and how it declares and records the divergence, is the presenter's rule (R-1179 (Diverging, checking, fixing) [1179-T2],
"Divergence"); §8 holds how the checks treat a diverging board.

**Type divergences** are the rules' own, declared here for a whole board type rather than on a board: on **system, supersystem and
repository state boards** an issue's state reads open or closed and never the tracker's reason ("closed · not planned", "closed · duplicate" are
the issue boards' and the repository work board's), there is no "GitHub ↗" beside a lone `#n` (the number opens the board, or GitHub while there is
none), and nothing above the Context Panel names an issue (§5, "A state board is as-is"): a state board is as-is, not as planned or created.

## 8. Checks
{"name":"8. Checks","code":"G-S-DB-C","id":1189}

**The template is verified once, in the skill; a board is checked only where it deviates.** A
template is verified by `verify/verify-templates.js`, which runs the checks that need no browser
over the fixtures covering its states and, when they pass, records the template's hash in
`verify/verified.json` (a repository's `_template/` records its own beside it). Run it after
every template change; until it has run, a changed template counts as a divergence on every
board made from it.
It also runs in parts, so that no one command runs longer than a caller may wait on it: `verify-templates.js --part k/n --parts <dir>`
runs the k-th of n shares of its checks, each part one command of its own, and `--parts <dir>` alone then records the template, as a whole
run does, only once every part has passed on the same files (the fingerprint of the skill's files and of the templates under test).

**No placeholder is recorded.** A Tab label still undecided holds a placeholder in a working copy, `⟦T-n⟧`, which cannot pass for a
name; `verify-templates.js` records no template that holds one, and `verify/slots.js labels --check` fails on one, so none reaches a
placing. A join writes the decided labels and nulls the rest (`labels --set`) before its verification; a Tab whose label is null is never
added. The mark-class browser fixture leaves the code slots' CSS out (`verify/cases-mark-classes.js`), so a code slot filled keeps it
current. **A display's feature probe passes a board drawn before it** (below, "Features"): a board drawn before the display's code slots,
or before the hook it draws through, passes until that board's next re-render (`features.js` `drawnBefore()`), and a display that draws
through no hook passes a board whose script slot for it stands empty (`slotEmpty()`); an in-flight board takes the feature at its next
event, and a closed board is kept as it closed (§11, "Re-rendering"). The probes of one wave share one skill step, which the wave's join
sets (`PRP_SINCE`, `verify/slots.js since`), and `since --check` fails while a wave whose probe slots are filled still holds its
placeholder.

**A skill or template change gets no browser pass from the presenter.** For a change to this
skill (a template, a script, a template's `verify/verify-templates.js` run), the presenter runs
no headless or other browser pass. Its report lists exactly what the user should check in a
browser: which file to open, what to click, what they should see. The user verifies. A template
is recorded as verified when the presenter's checks that need no browser succeed; the user's
browser check follows separately.

Every board, before it is committed, passes its set's checker in `--auto` mode
(`plan/scripts/check.js <folder> --auto`; `system/scripts/check-board.js <board> --auto`), and
gets a browser pass before landing only when it diverges from its template:

| The board | Checked |
|---|---|
| any board | its data and its rules (`check.js`), the embedded copy matching its data file (on an issue board and the repository work board, its live sidecar too), no dead `href="#"`, no external resource, no grade in its text (§4: its data, and its rendered text on a browser pass), no system colour in a status spectrum (§1); a warning, never a failure, on an internal name left in its data, its comments or its text (§4, `INTERNAL NAME`) and on an element name the glossary does not hold (§12, "The names, checked": `TERM BANNED WORD`, `TERM UNKNOWN NAME`, `TERM CLASS`) |
| a board that is a verified template plus its data: an issue board, the repository work board or the org work board, or a system, supersystem or repository state board whose CSS, Tabs and script — before `MODEL` (less its board-filled lines, such as `REPO` and `SRC`) and after it — are the verified template's | nothing more: no browser pass |
| a board that diverges — declared, undeclared, made from an older template — or whose template changed since it was verified, save a work board that declares no divergence and is its template's last verified version plus its data, read from the local cache: `check.js` warns on the unverified template and gives that board no browser pass (R-1202 (8. What `check.js` enforces) [1202-T6]) | the full pass: light, dark, 520 px, a 390 px frame, a 1920 x 1080 desktop |

While a sweep of a rule that can fail boards is in its warning stage in a repository, that rule's check warns, naming the sweep, on a text
the sweep found already on a board, and fails only a text it did not (§11, "A rule that can fail boards").

A difference nobody declared is a warning: re-render the board from the template, or declare it
(§7). `--browser` (plan) and a plain `check-board.js` run still force a pass when wanted.

**Features.** A board is also held to every feature its template has, whatever its pass: `system/scripts/features.js` keeps one detector per
template feature, tagged with the skill step that added it and the board types it applies to (and, for each type it does not fit, why).
`check-board.js` (`--auto`, `--auto --no-browser` and its plain passes) and `check.js --auto` run the static ones on every board — the theme
Switch, drawn as a Switch (§12), and its script before the first paint, the inspector Switch, the inspector's Hide Button, the dark palette, the labelled Tags, the 1500 px layout, the `BOARDS` map, the live
indicator present or absent by type, the sound of a live work board (`board-sound`, on the issue, tracking, repository and org work boards), one-line ledes, reduced motion wherever anything animates, a tabindex on every role=button, the
tablist's keys, the state block, the as-is header, the Legends of Guarantees and Context, the work-board link, the links from the data,
the Markdown copies, the progress notes, every progress note drawn, whatever its name, a tracking board's steps, the KPI Bars, the neutral bug Badge, the chain, core subsystems, the display build's wave S on the state boards (each passing a board drawn before it: the public-surface Tab's seams and table, `surface-display`; the public surface rolled up by part and by module, `surface-rollups`; the reach Tab's display, `reach-display`; the Tiles read from the code, on the repository state board its systems side by side, `figure-tiles`; and, apart, their change since the previous stamp with their line over the recorded stamps, `figure-change`; R-1213 (9. Checks) [1213-T1]), the Tiles'
Legends inside each Tile, no "board" Tag, the title's `#n`, "since" said once by the step Panel, the larger charging Arrow, the landing
step, the Tests Tab, the Timeline Tile's Legend of step visits and its kinds of work, approximate bounds, the Timeline Tab and its Tracers, the landing's
steps, the Design Tab, a sub-issue's roadmap naming its parent, a reference's section number before its excerpt, no grade in the board's data, the
Document step, the dependency's build state from its code (dropped included), the issue tree (each repository's issues nested by the real sub-issue chain, every level with children collapsible, on the repository work board and the org work board; R-1199 (5. The repository work board) [1199-T3]), the Consequences Tab, the build outputs' live copies, a fix's "fix
to #n", the structure map's recorded height, a
issue board's finished steps clickable, each unit Row's label carrying its own FullPulse while it is filed, the Timeline Tile's figure the sum of
its visits, an issue's title quoted and marked, every Quality Review and the one running, each by its number, every name from the template's names block (the
steps, the Quality Reviews and what follows them; §4), the classes that carry their element's type (`.kpi-tile`, `.verdict-pill`, `.legend`,
`.c4-legend`), the marks' classes (`.fullpulse`, `.upnext-ring`, `.fillpulse`), the dependency DualStatePills, the CodeLabel, an option's signature beneath its name, a step's files nested by their folders, the Verdict's section Chip and count Labels, a unit's PR and merge Chips, the StepBar, the Timeline Tile's Legend naming a split Quality Review's, Correction's or Resolution's parts by their pass and part ("Quality Review 1 · visit 2") and a finished step's Panel and its brief heading them alike, the Consequences Tab's version Badge reading "nothing published" where `release.nothingPublished` is set (on the Tab, a unit's Card and its inspector, with its Legend entry) and reading "rides <version>, unreleased" in place of the version where `release.rides` is set (the same, `release-rides`), and the display build's wave A (each passing a board drawn before it, above): each Quality Review's findings under its slot of the Quality Reviews SlotBar and beside its Pill in a Quality Reviews column, the repository work board's and the org work board's in each repository Panel (`review-findings`; the severities leading under each slot, `review-cells-severities`, dated by its own skill step), the ABI dumps' change at the head of Consequences → API changes with each API changes Card's two tier Badges (`dump-change`, issue and tracking boards), what waits on the unit chosen on a tracking board's Landing Order, by its longest chain of waits, in the inspector and on the graph together (`waits-landing-order`), the issues on a work board filed and landed over time (the repository work board on Runs, the org work board one per repository Panel, the dates shared; `flow-work`), and Final state's ShareBar of the as-built statements by their state with its figure in words, a Button per part and its one-line Legend (`statements-sharebar`), and the display build's wave B (each passing a board drawn before it, or whose script slot for it stands empty): each Row against the implementation stages on As built's fourth sub-Tab (`rows-by-stage`), the change's lines by folder from `asBuilt.footprint` on the same sub-Tab (`change-folders`), the Tests Tab's first sub-Tab, the Rows against the test sets of their linked classes (`tests-rows-sets`), the landed runs side by side on the repository work board and a tracking board (`run-rows`), the runs on one clock on the repository and org work boards and a tracking board (`run-clock`), the work boards' Tab of the open issues ranked by how many wait on each, on the org work board across repositories (`waits-ranked-tab`), and a tracking board's units filed and landed over time on its Tab of its units' runs (`flow-units`) — and
the browser pass, on a board that gets one, the layout ones (the header's halves, the wide board, the Legends shown). A missing feature fails, as `FEATURE MISSING:
<feature> (template since dashboards-skill/N)`, **through a declared divergence too**: a divergence adds or argues a removal; it never
excuses a board that lags its template. A landed or cancelled issue board is the exception: it is kept as it landed and never
re-rendered (§11), so its newer features are reported, not failed. `verify/verify-templates.js` holds every template to every detector that applies to it and needs no browser. The fix is
the splice (§11). On the data-only path (`apply-state.js`) the misses are notes and `enrich: yes`, never a refused stamp.
The org work board is a kind of its own (`org-work-board`, R-1204 (10. The org work board) [1204-T4]), held to the features `features.js` names for it: of those above, the
theme Switch, drawn as a Switch, and its script before the first paint, the dark palette, the 1500 px layout, one-line ledes, reduced motion, a tabindex on
every role=button, the tablist's keys, the Legend of Context, the CodeLabel, the classes that carry their element's type and no grade in its data; and its own,
a repository Panel per repository with its Legend and an organization Panel per sub-organization, its links by where it is opened, its live view following
the sibling checkouts and announcing what their runs complete (`board-sound`), each Quality Review's findings in its Panels' Quality Reviews column (`review-findings`; the block of the cells under a SlotBar, the same text as the other work boards' though it draws no SlotBar, leading with the severities, `review-cells-severities`, dated by its own skill step), each repository Panel's issues filed
and landed on the shared dates (`flow-work`), every repository's runs on one clock (`run-clock`), the runs landed per repository by ISO week
(`landings-by-week`) and the open issues ranked by how many wait on each across the repositories (`waits-ranked-tab`).

Then the presenter looks once at the screenshots of the boards that had a browser pass, for what
a script cannot see: a Legend that doesn't match its Panel, clipped Labels, overlaps, a Card off
the frame — on a diverging board, where it diverges. No per-tab screenshot sweep unless the
divergence is in that Tab. Fix what you see; don't loop past a second look.

## 9. Defects and conventions
{"name":"9. Defects and conventions","code":"G-S-DB-DC","id":1190}

The presenter fixes dashboard **defects** at its own discretion — on any board, and in this
skill's templates, examples and scripts — where they live, and reports each skill fix so the
`.github` mirror is synced. The **conventions** (this file and the rulesets) are the user's: a
rule that seems wrong is proposed in the report, not changed.

A **mistake the team made on a board** is corrected by the presenter the same way, without asking
the user, who is told afterwards from its report; a run's own record, what a run sent wrongly in
its own events, is corrected only through the routes `plan/RULES.md` §2 and §4 give (§11, "The
decision of 2026-12-13"; `plan/RULES.md` §2, "A team mistake").

## 10. Hygiene
{"name":"10. Hygiene","code":"G-S-DB-H","id":1191}

Nothing committed carries a credential, a machine-local path, a user name or personal data.
Dashboards live in public repositories.

A comment in this skill's code (its scripts, its templates, its verify files and its JSON files' `$comment` keys) says what the code does
and cites the rule it rests on by file and section (`plan/RULES.md` §4, `GUIDANCE.md` §8), never a reference a reader cannot open: a job
id, written with the team's prefix or without it, a dated decision, a question, hook, predicted-issue or ledger id (a ledger id of the
team's own work written bare among them), a step of that work by its number, or wording that credits a decision to the user; a test's label says
what it checks, with none of them; an id that is data (a note selector, a `since` value, a checker's message) stays, as the data list of
`verify/commentscan.js`, the scanner `verify/cases-prp-wc-comments.js` runs over the skill, names it.

## 11. One change, every dashboard type
{"name":"11. One change, every dashboard type","code":"G-S-DB-O","id":1192}

Every convention change or improvement made for one dashboard type is considered for every other
type — system boards, supersystem and repository state boards, issue boards, tracking boards, the repository
work board and the org work board — and applied wherever it fits: in this file when it is shared, in each ruleset, template,
script and check it touches, with `verify/verify-templates.js` run after the template changes. Where
it does not fit a type, the reason is stated. The presenter's report names, for each change, the
types it was applied to and the types it was judged not to fit, with the reason, and the boards
already in repositories that the change would re-render.

**Re-rendering: who brings which board onto the template, and when.** A template change reaches the boards at these moments, and no
other:

| Board | Brought onto the current template |
|---|---|
| system, supersystem and repository state boards; the committed repository work board | at the **Document step's state-boards stage**, on the issue's branch before its land, where each landing does it (`system/scripts/splice.js` for a state board: the template's CSS, script before MODEL and renderer carried onto the board, three ways for a declared divergence; `board.js --refresh-template` for the repository work board); before admin-team/dashboards-skill/35, at the pre-merge refresh inside the land. The committed repository work board also at a run's **`sized`** (or a grade-1 run's `seed`) that seeds the previous landing's state, in that run's tree (`board.js --refresh-template`; R-10101 (Seeding at sized) [10101-T1]). A run's branch may also take the committed repository work board's re-render mid-run, ahead of the Document step; its state boards wait for the state-boards task (`~/.claude/agents/admin-team/GUIDANCE.md`, Service: dashboards, "New dashboard rules reach old dashboards") |
| the live repository work board | at **every event** (`board.js --live --refresh-template`: it is the template plus its data, never committed) |
| the org work board | at **every landing in a repository on the board**, when it is regenerated and committed (R-1204 (10. The org work board) [1204-T5]) |
| an issue's board that is in flight, and its tracking board | at **its own events** (`apply-event.js` re-renders a board that is not the verified template plus its data) |
| a closed work board: an issue board or a tracking board whose issue is closed | **never** (R-1179 (Diverging, checking, fixing) [1179-T3], "Closed work boards") |

**A board being updated.** Whenever the presenter applies a template, or a template or convention change, to an issue board or a tracking
board (a re-render that brings an old board onto new rules, a splice, a rebuild after a sync, and the like), the update runs uninterrupted: the
presenter holds that board alone through the team's desk before it starts (`desk.js hold --boards <owner/repo#issue> --why <why>`), marks it
(`plan/scripts/updating.js <folder> --on`, so its live indicator reads `LIVE · updating`, plan/RULES.md §3, "Live updates"), does the update,
clears the mark (`--off`) and releases the hold (`desk.js release --boards <owner/repo#issue>`) once the board's update is complete. Only the
board being updated is held. Its run's live events are acknowledged at once and held, the run that sends them is never blocked, and they are
applied in their order on release. A board with no live label (a state board, the repository and org work boards, regenerated whole) is updated
without a mark.

**A rule that can fail boards: the sweep and its warning stage** (the user's decision, q-411). A rule that can fail boards is one whose check
fails a board that breaks it or whose writers refuse to write one, a failure and not a warning. Such a rule is placed with its sweep, in the
same job, and the sweep reaches every board type the rule applies to: issue boards, tracking boards, the repository work board, the org work
board, and system, supersystem and repository state boards. Widening what an existing rule matches is a new placement, with a sweep of its
own (below, "A widening's sweep").

- **What the sweep checks.** Every committed board and every view copy of the repositories on the org work board (R-1204 (10. The org work board) [1204-T6], its
  repositories less every private one): each repository's tracked boards, read in a checkout of its default branch, and the view copies in
  its main checkout's `docs/plans/.live/view/`. Where a run holds boards in flight that the committed boards no longer show as it carries
  them (a view copy's text carried onto its branch by a seeding, once that copy is gone), the sweep also reads that run's checkout, its
  boards as its working tree holds them, only to record what they already carry: it fixes nothing there, the run's own writers carry them.
- **What it fixes, and what it lists.** It fixes what the boards' own tools can fix: the fix the rule's own writers make in place (for the
  private repositories, a quotation's name cut to "…"), written into the board's data, its embedded copy and its sidecar as the writers write
  them. Everything else it finds it lists for the user's decision, each by its board and where it stands, with why. The fixes in a
  repository's tracked boards land through a docs-only landing of that repository, through the team's version control; a view copy is
  git-ignored, and its fixes need no landing.
- **The warning stage.** From the sweep until its stage ends in a repository, the rule's writers refuse only a text they would newly write: a
  text already on a board is written, with a warning that names the sweep, and the checks warn on it, naming the sweep, where they would fail
  it. A text is already on a board when the sweep found it there: the same text, wherever a writer now puts it (a view copy's, carried
  onto a run's branch by a seeding, among them), known by its mark in the sweep's record, never by the text itself. A repository where the
  sweep found nothing has no stage.
- **How the stage ends.** By a sweep of the repository's default branch after its docs-only landing that finds nothing, neither a text the
  writers fix nor a listed one; a sweep that still finds either keeps the stage standing, for the texts it found. Only where that sweep cannot
  be run is the stage ended by hand, with its reason, which the record keeps beside the time. Once the stage ends, the rule refuses and fails
  every text that breaks it again.
- **Closed boards.** Each such rule says whether it binds closed boards: an issue board or a tracking board whose issue is closed, which is
  otherwise kept as it closed (above). It says so in one line of its own section, which the sweep reads: `- **Binds closed boards: yes.**`
  (or `no.`); where that line cannot be read, the sweep is refused and writes nothing. Where a rule does not bind them, its sweep skips them.
- **A widening's sweep.** It keeps only the texts the widening newly fails: the finder runs with the widening and without it, and a text it
  finds without the widening, which the rule refused before, is listed apart as refused before the widening and never kept, so the writers
  go on refusing it. It runs at the widening's own placement, never while the repository's stage of another placement of the rule stands.
- **The tools.** A rule that can fail boards gives its finder to `system/scripts/sweeplib.js` (`RULES`) when it is placed: the texts of a
  board's data that break it, which of them its writers fix in place, and the lines of a page's own text outside its data; the section whose
  line says whether it binds closed boards; and each widening of what it matches, with the option that leaves the widening out. Its writers
  and its checks split their finds by the sweep's record (`sweeplib.js` `split()`). `system/scripts/sweep.js` runs a sweep for one
  repository (`run`, with `--fix` for the fixes, `--main` for the view copies, `--run` for a run's checkout, `--widening <id>` for a
  widening's sweep, and `--binds-closed` optional, refused where it disagrees with the rule's line), ends a stage by hand with its reason
  (`landed --reason <why>`), lists the sweeps and each repository's stage, standing, ended (by a sweep, or by hand with its reason) or none
  (`status`), and the repositories on the org work board (`repos`). The record is this machine's, outside every mirrored path
  (`~/.claude/cache/dashboards/sweeps.json`); under the verification only a case's own. The finders given so far: the private repositories'
  (R-1195 (1. Files) [1195-T5], "Private repositories"), whose widenings are a name in lower case with hyphens on its own
  (`lower-case-hyphened`) and any other lower-case name on its own, in parts joined by an underscore or a dot with a letter somewhere in
  the name or in one part that holds both a lower-case letter and a digit (`lower-case-joined-or-digit`), and any name found on its own
  as a part of a longer word too, where a hyphen, an underscore, a dot or a slash borders it (`inside-joined-word`). Verified by
  `verify/cases-sweep.js` and `verify/cases-prp-wc-sweep.js`.

Weighed for every type: the sweep checks every board type a rule applies to, as above. It fixes in place on issue boards, tracking boards,
the repository work board, the org work board and view copies, whose data a writer rewrites with its embedded copy and sidecar. On a
system, supersystem or repository state board it fixes nothing and lists every find: a quotation there is cut at the board's next stamp
(`system/scripts/apply-state.js`), and its hand-written text is reworded by hand. The live repository work board is regenerated from the
boards at every event, so it is not swept.

**Finished steps, clickable** (admin-team/dashboards-skill/24): applied to issue boards and tracking boards (a tracking board for its
own steps and for each unit in progress through its mirror), where the progress strip is (R-1197 (3. Work in progress) [1197-T9], "Finished steps"). Not to
the repository work board, which has no progress strip — one Row per run, its step as text, the run's steps on its own board — and not to system,
supersystem and repository state boards, which show the code at a commit and no run's steps. The highlight of the step shown is an ink Ring,
never the accent (§1).

**The decisions of admin-team/dashboards-skill/28**, each weighed for every type:

- **The Timeline Tile's figure is the sum of the phases its Bar draws** (§1, "Steps"; R-1196 (2. The four columns) [1196-T3]; since dashboards-skill/32 the visits its Bar draws): applied to issue boards and
  tracking boards (one Tile, one rule: `lib.js` `timelineTotal()`, the template's `timelineTotal()`). Not to the repository work board, which has no
  Timeline Tile (one Row per run), nor to system, supersystem and repository state boards, whose Tiles are hand-written counted facts and show no
  run's phases.
- **An issue's title is quoted verbatim; one that names a grade is flagged as the issue's defect** (§4): applied to every type — plan
  and tracking boards (the issue line, the roadmap, the follow-ups), the repository work board (its Rows, groups, roadmap and unscheduled issues), and
  system, supersystem and repository state boards (the Context's titles and the "last amended by" note), each title marked `data-issue-title`.
- **A board at research with no Rows is a defect** (`NO ROWS AT RESEARCH`, R-1197 (3. Work in progress) [1197-T10], R-1202 (8. What `check.js` enforces) [1202-T1]; a warning while its foundation's Gap is being written): applied to issue boards and sub-issues'
  boards. Not to a tracking board, whose Rows are its units, written from its architecture at the sign-off, after its research (it has no
  Rows at research by design); not to the repository work board or the state boards, which have no research step.
- **Each unit Row's label carries its own FullPulse while it is filed (on an older board, then while its board is created)** (R-1197 (3. Work in progress) [1197-T11], R-1198 (4. Events: what updates a board) [1198-T1]): applied to
  tracking boards, the only type with those steps. Not to the repository work board, which marks runs and shows filing as the tracking issue's own
  step on its Row (a unit's Row there carries the FullPulse only once its run is under way), nor to the state boards, which show no run.

**The decisions of admin-team/dashboards-skill/30**, each weighed for every type:

- **The repository work board drops its board-link and branch columns** (the title is the link to the board; the branch shows in the state column
  while there is one): the repository work board only. Not to issue or tracking boards, which have no such columns (the branch is a header Tag, and a
  unit's title links its board already), nor to the state boards, which list no runs.
- **Every qa pass is shown, the pass running included** (the defect: a pass in progress was recorded nowhere `board.js` or the board read):
  applied to the repository work board (`lib.js` `qaShown()`, a unit's from its own run, not the tracking board's `wip`), to issue boards (the Quality Reviews Tile,
  the WIP Panel's Quality Review Pills) and to tracking boards (each unit's run mirror). Not to the state boards, which show no run.
- **Each Quality Review by its number** ("Quality Review 1 · approved"): applied to the repository work board's Quality Reviews Cell and to issue
  and tracking boards' Quality Review Pills and Quality Reviews Tile, as the step Panel's prose names each ("Answering Quality Review 1", a remediation
  stage "Quality Review 2"; §4, "A qa pass is named "Quality Review N""). Not to the state boards: no Quality Reviews.
- **Depends on, with a build state and a locality; Blocks · enables** (§1, "Dependencies"): applied to the repository work board (two columns), to
  issue boards (the WIP Panel's `wip.blockers`) and to tracking boards (each unit's dependencies and the units it holds up, in its
  inspector). Not to system, supersystem and repository state boards: a state board is as-is and names no issue above its Context, and its Context
  lists issues open or closed, not their dependencies.

**The decisions of admin-team/dashboards-skill/31**, each weighed for every type:

- **The decision not to run another qa pass, shown** (§1; R-1199 (5. The repository work board) [1199-T4], "Quality Reviews"): applied to the repository work board's Quality Reviews column, plan
  boards (the Quality Reviews Tile's sub-line, the WIP Panel's Quality Review Pills) and tracking boards (each unit's run line, unit Card and inspector), all from
  one rule (`lib.js` `qaShown()`, `qaInPlace()`, and the templates' copies). Not to the state boards: they show no run. A landed board is
  never re-rendered (§11, above); the repository work board shows
  it for every Row whose pass records the route.
- **The Runs Tab's content larger, but Now** (R-1199 (5. The repository work board) [1199-T5], "Its columns"): the repository work board only, the one dashboard with a runs
  table. Not to issue or tracking boards: their Rows are a timeline grid whose sizes the board's own rules set, and a tracking board's
  units already read at the grid's size; not to the state boards, which list no runs.

**The decisions of admin-team/dashboards-skill/32**, each weighed for every type:

- **The Timeline Tile: one line per visit of a run step, from the record only** (§1, "Steps"; R-10092 (The KPI Tiles) [10092-T3], "The Timeline Tile's
  Legend"): its start → end and its duration in minutes, hours and minutes, or days and hours, never "same day"; a time from the
  board's snapshots, its sizing stamp and qa passes, the merge's time and the branch's step commits from git, a neighbour's bound, else
  "—"; the Bar one segment per timed visit, its Legend one entry per visit; a landed board's Timeline as wide as the KPI Tiles below it. Applied to issue boards
  and tracking boards (a tracking board's own steps: sizing to its plan's landing and the filing of its units, then its units' runs as `implementation`), one rule in
  `lib.js` `timelineSteps()` and the template. Not to the repository work board: its Landed Tile counts runs and says no time, so it has no "same
  day" to replace, and each run's steps are on its own board. Not to system, supersystem and repository state boards: their Tiles are counted
  facts written by hand and show no run. A landed board is not re-rendered for it (§11, above).

**The decisions of admin-team/dashboards-skill/34**, each weighed for every type:

- **The Timeline Tile coloured by kind of work** (§1, "Steps"; R-10092 (The KPI Tiles) [10092-T4]): planning, build, checking and landing,
  four hue families, a shade per step, on the Bar and on a mark in front of each step line, with a Legend of the families. Applied to issue
  boards and to tracking boards, whose own steps take the family of their work (sizing, interview, research, architecture, sub-issues, and an older board's boards,
  planning; its plan's landing landing; implementation, its units' runs, build; a tracking board runs no qa of its own, so it draws no checking),
  one rule in `lib.js` `TL_FAMILIES`, `tlFamily()`, `tlShade()` and the template. Not to the repository work board: it has no Timeline Tile
  (one Row per run, its step as text; its Landed Tile counts runs). Not to system, supersystem and repository state boards: their Tiles are
  counted facts written by hand and show no run's steps. A landed board is not re-rendered for it.
- **Approximate bounds** (§1; R-10092 (The KPI Tiles) [10092-T5], rule 5): applied to issue and tracking boards, the boards with a Timeline Tile, and used only
  where the user asks for a board to be backfilled (WebTools #63's was, from the times its updates reached the team). Not to the repository
  work board or the state boards: no Timeline Tile.
- **The landing in three steps: landing, state boards, merge** (R-1197 (3. Work in progress) [1197-T12], R-1198 (4. Events: what updates a board) [1198-T2]): applied to issue boards and to tracking boards, whose
  plan's own landing is a planning-docs landing with its small pre-merge refresh (§11, "The landing flow"), so it takes the same three steps
  before `implementation`. The repository work board shows each run's step as its board records it (its state column), and counts
  `state-boards` and `merge` as active steps; nothing else changes there. Not to the state boards: no run steps. A board that landed before
  keeps its line, its landing spanning to the merge.
- **A sub-issue's roadmap named, never "no tracking parent"** (the defect: every unit board under a tracking issue kept `roadmap` null):
  applied to issue boards (`lib.js` `fillRoadmap()` at every embed, from the repository work board's data, else the parent tracking board;
  the Card naming the parent while unset). A tracking board draws its roadmap from its own units; one nested under another tracking issue
  names the parent's roadmap item it is too (admin-team/dashboards/tracking-step-plan: the same fill, its Roadmap item Card), and either
  board's item links its section of the parent's `roadmap.md` where that document names it (`lib.js` `roadmapDocItem()`). The repository work
  board had its own: without the tracker (`board.js --no-gh`) a tracking issue's roadmap item listed no units; it now lists the tracking
  board's units. The state boards list the repository roadmap from the tracker and have no parent to miss.
- **The four columns' Tab named Design** (R-10096 (The Tabs) [10096-T2]), so it does not clash with the Timeline Tile: applied to issue
  and tracking boards, the boards with that Tab; `#timeline` and `#p-timeline` still open it. The repository work board and the state boards
  have no such Tab.
- **The Timeline Tab** (R-10093 (The Timeline Tab) [10093-T2]): right after Design, the Timeline Tile at its top and the KPI Tiles below it
  (the KPI Tiles leave the board's head), each Tile's Tracer (§12) up to its steps, on every issue board, a board in flight showing its steps
  so far, the running one to now. Applied to tracking boards with their own steps and Tiles: Units sizing and research, Options research and
  the architecture, Verdicts the architecture, As built implementation (its units' runs), and Quality Reviews no Tracer (a tracking board runs no
  qa of its own). Not to the repository work board: one Row per run, its Tiles count runs and no step's time, each run's steps on its own
  board. Not to the state boards: hand-written counted Tiles and no run.

**The landing flow** (dashboards-skill/33; the Document step of admin-team/dashboards-skill/35). The run's last steps are `document`, then the land in
two steps, `landing` and `merge`, then `landed` (dashboards-skill/34's three landing steps, `landing`, `state-boards`, `merge`, stay on a board that
reached its landing before the change):

1. **The Document step**, on the issue's branch, between qa (or remediation) and the land: its stages — `documentation-review`,
   `reconcile-documentation`, `dokka-check`, `reconcile-plan` (the reconciled `final-implementation.md` and `consequences.md`),
   `readme-changelog`, `state-boards` and `document-landing` — each done, current or to do, several at once where they run in parallel (the `document` event,
   R-1198 (4. Events: what updates a board) [1198-T3]). The **state boards are built in it**: when the team accepts the run's `state-boards` request it raises that stage
   itself, and the presenter's `state-boards` mode writes the changed systems' state boards as built, the supersystem and repository state
   boards, `systems.json`, the README's pointer, the splice onto the current template, the tracking board's re-embed, the committed
   repository work board (`board.js --refresh-template`) and, for a tracking issue, its planned systems drawn dashed — every state board
   stamped "as-is at `<branch>` @ `<code-landing sha>`", the sha the request gives: the branch's last code commit, after the sync and the
   bump (`apply-state.js` `facts.document`). Only documents change after it, so nothing is restamped at the land, save a rebuild a re-sync needs (R-1214 (10. State boards on a branch: the data-only path) [1214-T2]); the boards land in the
   same merge. The team makes `document-landing` (shown "Document commit") current when the state boards finish and closes it just before the document-landing commit, which carries it closed.
2. **The land**: `landing` (the land accepted; every open point resolved by then, as none is committed open, R-1197 (3. Work in progress) [1197-T13]) and
   `merge`, then `landed`. The board is committed by now, so both are raised into the view copies (`apply-event.js --view`), before the merge from the
   run's worktree or after it from the main checkout, with their real times and no tracked file written (R-10102 (The live view of a landing) [10102-T1]).
3. **The post-merge refresh**, after the merge, in the main checkout at the merge commit, for viewing only: the live view under the
   git-ignored `docs/plans/.live/` (`board.js --live`) shows the issue landed and, for a sub-issue, its unit landed and the next one up, in
   view copies of the boards under `docs/plans/.live/view/` (`apply-event.js --view`; R-10102 (The live view of a landing) [10102-T2]). It
   writes no tracked file, so nothing is left uncommitted.
4. That landed state — the issue board `landed` at its merge, the tracking board's filed units, its unit landed and next up, the repository work board — is
   **seeded at the next run's `sized`**: a run sized in a worktree branched after the landing starts those boards from the main checkout's
   view copies (`apply-event.js`, R-10101 (Seeding at sized) [10101-T2]), so its branch carries the landed state in its document-landing commit.
   A merge that marks an issue landed on its own board does so for its parent too: both are seeded together. There is never a follow-up
   docs pull request. A grade-1 run, which has no board and sends no `sized`, carries the same landed state through the team-raised `seed` at its
   `state-boards` request (the seeding alone, its unit marked `complete` on its tracking board where it is one; R-10101 (Seeding at sized) [10101-T3]); after its merge the
   post-merge refresh marks that unit landed on its tracking board's view copy through the team-raised `unit-landed` (R-10102 (The live view of a landing) [10102-T3]),
   and at a tracking issue's last unit the tracking board lands with it once its impact is reconciled (R-1197 (3. Work in progress) [1197-T14]).
   A `sized` during the refresh seeds the copies as they stand and is not delayed; the team's `reseed`, at the end of every post-merge refresh, brings the
   finished state to those boards, and does nothing when nothing raced. Until a later landing commits the state, a tracked board opened on this machine follows its fresher view
   copy in place, labelled the live view (R-1195 (1. Files) [1195-T6]).
5. **The org work board** is regenerated and committed at every landing in a repository on the board (R-1204 (10. The org work board) [1204-T7]; the admin team's brief, Service: dashboards).

A **planning-docs landing** — a docs pull request that resolves no issue (a plan folder, a roadmap document) — takes a small state-boards
refresh on its branch: the committed repository work board, and the repository state board where the repository has one.

**The decisions of admin-team/dashboards-skill/35**, each weighed for every type:

- **A dependency's build state from its code** (§1, "Dependencies"): blocking until the dependency's code is merged, clear once it is (an open
  issue whose pull request merged included), pre-built outside the plan and merged before it, dropped when closed as not planned, a duplicate
  taking its canonical issue's state. Applied to the repository work board (`board.js`, `lib.js` `depBuild()`, the tracker's merged pull
  requests and duplicates), to issue boards (the WIP Panel's `wip.blockers`, as recorded) and to tracking boards (a unit's dependency on a
  unit: blocking, clear once it lands, dropped where the board dropped it). Not to the state boards: they name no issue's dependencies.
- **Remediation stages in parallel** (R-1197 (3. Work in progress) [1197-T15]): issue and tracking boards (a unit's run mirror); the implementation stages keep
  at most one current. Not to the repository work board or the state boards: no step Panel.
- **Open points: a build output linked live, none committed open** (R-1197 (3. Work in progress) [1197-T16], `wip.open`): issue and tracking boards (a unit's
  mirror carries its points). The repository work board shows no open point; the state boards no run.
- **A test set by its name, never a number** (§4): every type, as the grade rule is (the fast path's facts on issue and tracking boards; the checks on every board; the Tests Tab's and the state boards' Test sets Card's labels).
- **Consequences** (§1; R-1196 (2. The four columns) [1196-T4]): the issue and tracking boards' Tab and the documents they read; the repository work board's
  reconciliation Chip keeps its words (it names the impact, the data the Tab draws). Not to the state boards: no such Tab.
- **A fix to an earlier plan's work** (R-1195 (1. Files) [1195-T7]): issue boards ("fix to #n") and the repository work board (its Row's "fix to #n");
  a tracking board lists it as any issue its board names. A landed board it fixes is kept as it landed (§11, "Re-rendering"): the link runs
  from the fix. Not to the state boards: they name no issue above their Context.
- **The Document step** (R-1197 (3. Work in progress) [1197-T17], R-1198 (4. Events: what updates a board) [1198-T4]): issue boards and tracking boards (whose plan's land takes it before its landing); the
  repository work board shows it as a run's step and counts it active. Not to the state boards: no run steps.
- **State boards built in the Document step; seeding at sized**: the state boards and the committed repository work board are written in the
  Document step; the issue and tracking boards' landed state is seeded at the next run's sized (or a grade-1 run's seed).
- **The test report's neutral path** (`build/reports/tests/index.html`): issue boards (a qa pass's test report, plain text, linked to its copy
  in the live view) and the state boards' Test sets guarantee Card (plain text: a build output, never committed, and a state board has no
  live view). Not to the repository work board: it shows no qa report.
- **The structure map's height recorded** (R-1206 (2. The sources of a system board) [1206-T2]): system boards only, the type with a hand-placed structure map.
- **The Systems Tab by visibility; archived** (§1, "Visibility", "Archived"; R-1207 (3. Tabs) [1207-T1], R-1211 (7. The registry) [1211-T2]): the repository and supersystem
  state boards' Systems Tab (grouped by visibility, a system's parts inside its Panel, an Archived group apart: the WebTools repository
  board's renderer, promoted to the template, so no board diverges for it), their Guarantees Rows (an archived Row faded and tagged), the
  registry (`visibility`, `status` `archived`, checked by `check-board.js`); a system board's header (its visibility Tag, an archived
  status Chip) and its On your classpath Card (who consumes it); the repository work board (a Row whose system is archived carries the
  Tag; visibility does not group runs, so it is not shown there); an issue board's systems Tag ("· archived"). Visibility is not drawn on
  the issue boards: they show a run, not who consumes a system.

**The decisions of dashboards-skill/33** (the global conventions: boards never pages, no internal names in committed content, the pre-merge landing flow), each weighed for every type:

- **The element vocabulary of §12** ("bubble" retired): applied to every type. On the state boards the Guarantees' sub-areas are
  **guarantee Cards** (`.guarantee-cards`, `.guarantee-card`; the splice migrates a board's `bubble` classes); on the issue and tracking
  boards the WIP Panel's blocks are **Cards** (`.wipcards`, `.wipcard`: the phase Card, the unit Card, the up-next Card, the "waiting on
  you" Card), the Landing Order inspector's sections **Cards** (`.icards`, `.icard`), a dependency's two-part mark a **dependency DualStatePill**
  (`.dep-pill`, `depPill()`), the step Panel's facts **info Cards**; on the repository work board the dependency DualStatePill too. Wording and
  class names only: no layout or behaviour changed.
- **Boards, never pages** (above): applied to every type, in the text, the Labels ("Repository work board", "Board" in a supersystem
  board's inspector), the scripts (`check-board.js`) and the data keys — `systems[].board` (the registry's, `plan.json`'s and
  `board.json`'s; `page` read alike), `links.repoBoard` and `links.boards` (`repoPage` and `pages` written only for a board whose
  template reads no other, `lib.js` `linkKeys()`). The `.page` wrapper class is the browser's page, not a board's name, and keeps its
  name; so do the kind ids (above).
- **No internal names** (§4): applied to every type — the issue and tracking boards' step Panels, Legends and progress notes, the
  repository work board's Labels, the state boards' fixed text and comments, and every board's data through the warnings.
- **The landing flow** (above): the state boards and the committed repository work board are written at the pre-merge refresh, the
  issue and tracking boards' landed state at the next landing's; the live repository work board at the post-merge refresh. Not to an
  issue board in flight, which keeps its own events.
- **The fast path owns the Timeline** (R-10099 (The fast path) [10099-T2], "The fast path owns the Timeline"): every input of the Timeline Tile, its
  Legends, the Timeline Tab's KPI Tiles and their Tracers written by `apply-event.js` at the event (the merge's time from the facts, git
  or the pull request, recorded at the next run's seeding where none could tell it; the run's start at the foundation it lays, or at one laid after its failed run),
  never an enrichment, and the running visit kept to the clock on the board between events. Applied to issue boards and tracking boards,
  the boards with a Timeline Tile. Not to the repository work board, which draws no Timeline (its runs' since and qa passes already come
  from the boards it reads at each regeneration, the same fast path), nor to the state boards, whose stamp and figures are the data-only
  path's and the code's (R-1214 (10. State boards on a branch: the data-only path) [1214-T3]) and show no run's steps.
- **Waits on the user are not active time** (§1, "Steps"; R-10092 (The KPI Tiles) [10092-T6], "Waits on the user are not active time"): applied to issue
  boards and tracking boards, the boards with a Timeline Tile. Not to the repository work board, which draws no Timeline, nor to the state
  boards, which show no run's steps.
- **A run not running is not active time** (§1, "Steps"; R-10092 (The KPI Tiles) [10092-T7], "A run not running is not active time"; admin-team/board/timeline-outages): applied to
  issue boards and tracking boards, the boards with a Timeline Tile; a tracking board takes its own, raised on its own folder, and as with a wait on
  the user a unit's stretch is recorded on the unit's board and is not subtracted from the tracking board's `implementation`, which is the wall time of its
  units' runs. A unit's finished visits, mirrored into the tracking board's step Panel, read the same. Not to the repository work board: one Row per
  run, it draws no Timeline and sums no step's time, and its `since` and `updated` follow the boards at each regeneration. Not to the state boards,
  which show no run's steps. Landed boards are not re-rendered for it.

**The decision of admin-team/dashboards-skill/quality-review-label**, weighed for every type:

- **A qa pass is named "Quality Review N"** (§4; R-10099 (The fast path) [10099-T3]): applied to issue boards (the step Panel, the
  remediation's stages, the Tests Tab's results, the trail and every fact text), to tracking boards (their own text and each unit's run
  mirror) and to the repository work board's data (`board.js` rewords `board.json`, which `check.js` fails while it holds an older wording,
  `BOARD WORDING`: "qa pass N", an unnumbered "qa pass", "qa" for the step, "Remediation for …" or a "remediation loop", "Document-landing
  commit"). A landed board keeps the wording it landed with, and `check.js` only warns on it. Not to the state boards: no qa
  passes.

**The decisions of admin-team/dashboards/code-label-and-sigblock** (dated dashboards-skill/42), each weighed for every type:

- **The CodeLabel** (§12, "Code"): applied to every type — system boards, supersystem and repository state boards, issue and
  tracking boards, the repository work board (committed and live) — in each of the four templates' CSS, one rule, and held by the
  `code-label` feature probe. Not to the rendered Markdown copies (`mdcopy.js`), which are not boards and already draw a code span on a
  fill, as GitHub does.
- **An option's signature beneath its short name** (R-10090 (An option's signature) [10090-T1]): applied to issue boards and tracking
  boards, the boards with a Considered column — the Considered Cell (and the inspector's "Weighed against" list, the same Button), the
  inspector and the Decisions table — and held by the `option-signature` probe. Not to the repository work board (one Row per run, no
  options) nor to the state boards (as-is: no options weighed). Boards written after it use the field; an option written before keeps
  its name as it is, and draws as before.
- **A name's code spans drawn as code**: the issue board's header title (a title taken from a unit Row's name) and a state board's
  "last amended by" title join the sites that already drew a Row's name through `codeOnly()`. The repository work board draws only issue
  titles, already through `pair()`. A landed board keeps its rendering (§11, "Re-rendering"), so a board drawn before shows its older
  look.

**The decision of admin-team/dashboards/step-file-tree** (dated dashboards-skill/43), weighed for every type:

- **A step's files nested by their folders** (R-10091 (A step's files) [10091-T1]): the module a heading, its source set a level under
  it (`src/` left out), the folder path one line holding its files, each file a CodeLabel; every folder line of a step's file list a Disclosure and one under
  the As built inspector's Files opening and closing the same way, open at load, a closed one counting its files. Applied to issue boards and tracking boards — the Verdict inspector's Steps and the As built inspector's
  Files, the only file lists they draw — and held by the `file-tree` probe. Not to system boards: a component's source files in the
  inspector are a few names under the system's one source root, each a link to its source, with no module or source set to nest. Not
  to supersystem and repository state boards: a system's code paths are its registry's folders, one line, not a list of files. Not to the
  repository work board: one Row per run, no file list. A landed board keeps its rendering (§11, "Re-rendering"); a board in flight takes
  it at its next event.

**The decision of admin-team/dashboards/gap-marks** (dated dashboards-skill/44), weighed for every type:

- **The Gap Cell's marks** (R-10088 (The Gap Cell) [10088-T1]): the evidence count Label in the Cell's head (muted at zero), the bold
  lead (the summary's first sentence), the where Chip and the baseline Chip in its foot, every one derived from the Row's data. Applied to
  issue boards and tracking boards, the boards with a Gap column (a tracking board's unit Rows draw the same Cell), and held by the
  `gap-marks` probe. Not to the state boards: as-is, they show the code at a commit, not the gaps a run found; the gap a guarantee Card
  states (`.gap`, R-1209 (5. Guarantees) [1209-T1]) is what the board could not establish at its own stamped commit, with no evidence list, no
  baseline and no Row to place it. Not to the repository work board: one Row per run, no Gap column. With it, a Row's `where`
  draws its `` `code` `` spans as CodeLabels on the Row label and the As built Card, never as literal backticks, and the inspector's
  `where` drops them inside its one CodeLabel (§12, "Code"). A landed board keeps its rendering (§11, "Re-rendering"); a board in
  flight takes it at its next event.

**The decision of admin-team/dashboards/halt-questions** (the user's decision of 2026-11-07, dated dashboards-skill/45), weighed for every type:

- **The questions a halt puts to you, in any step** (R-1197 (3. Work in progress) [1197-T18], `wip.asked`; R-1198 (4. Events: what updates a board) [1198-T5], the `halted` / `resumed` row): each with the
  options it offers, answered or waiting on you, in the list the interview's questions use, in the step Panel of the step it halted in;
  on the visit the halt ended, so a finished step shows them; answered when the halt ends. Applied to issue boards and to tracking boards:
  a tracking board's own halt in its Panel and its "waiting on you" Card (with their options, as no Panel of its own is drawn while it
  waits), and each unit's run through its mirror, in the unit's step Panel and, by their text, in the "waiting on you" Card. Held by the
  `halt-questions` probe. Not to the repository work board: one Row per run, its wait one line ("Waiting on you: …"); the questions and
  their options are on the run's own board, which the Row opens. Not to the state boards: as-is, no run and no halt. A halt recorded before
  it keeps what it recorded, never backfilled; a landed board keeps its rendering (§11, "Re-rendering"), and a board in flight takes it at
  its next event.

**The decision of admin-team/dashboards/call-3** (the user's decision of 2026-11-06, "Call 3 (b)", dated dashboards-skill/50), weighed for every type:

- **A halt during a fix step names it by its route alone** (§4, "A qa pass is named "Quality Review N""): "Halted at Correction",
  "Halted at Resolution", never the pass it answers ("Halted at the Resolution of Quality Review 2"); every other halt reads as before
  ("Halted at Quality Review", "Halted at the plan"), and so does what is no halt: a resume, an escalation, the step Panel's heading, the
  progress strip. Applied to issue boards and tracking boards: the halt's trail entry `apply-event.js` writes (`passnames.js`
  `haltWords()`), the step Panel's wait line ("⏸ Held still at Correction: …"), a unit's run line on a tracking board ("waiting on you at
  Resolution") and the "waiting on you" Card's "resumes at" (the names block's `haltLabel()`, which is `passnames.js` `haltName()`).
  Every rewrite of a board rewords the wording before it in its data, and `check.js` fails it on a board in flight (`BOARD WORDING`).
  Held by the `halt-fix-step` probe. Not to the repository work board: a halted Row shows the step "Waiting on you" and one line of what
  it waits on, never the step it halted in, and the text it carries comes from `board.json`, which `board.js` rewords as it generates it.
  Not to the state boards: as-is, no run and no halt. A landed board keeps its rendering and its wording (§11, "Re-rendering"; `check.js`
  warns); a board in flight takes it at its next event.

**The decision of admin-team/dashboards/call-5** (the user's decision of 2026-11-06, "Call 5", dated dashboards-skill/51), weighed for every type:

- **A Quality Review's findings line: the count, then the severities, then the kinds** (§4, "A qa pass is named "Quality Review N""):
  "18 findings (2 minor, 16 other; 3 documentation, 15 code)", each zero left out. Applied to issue boards and tracking boards: the
  detail and the trail entry `apply-event.js` writes at a returned pass (`passnames.js` `findingsWords()`), the step Panel's Quality
  Review card (one line where it drew "by kind:" and "by severity:" apart, the kinds abbreviated), the WIP Panel's Quality Review Pills,
  and a tracking board's step Panel of a unit's run (its mirror, `unit.live`), drawn with the same card. The text a board carries in the order before it is
  reworded by every rewrite and failed in flight (`BOARD WORDING`). Held by the `findings-line` probe. To the repository work board and
  the org work board: the detail a Row carries is reworded by `board.js` as it generates `board.json`, and the findings beside each pass's
  Pill in the Quality Reviews column, which the display build adds (A3, "Each Quality Review's findings", below), are drawn in this order
  too, held by the `review-findings` probe. Under a Quality Reviews SlotBar (the Tile's, and each landed run's
  where the landed runs stand side by side) each slot draws its pass's count, then its severities, then its kinds, each on a line of its own (A3),
  not this line, so the severities lead in its cells too, held by the `review-cells-severities` probe. Not to the state boards: as-is, no run and no Quality Review.

**Two defects with it** (dated dashboards-skill/51):

- **A run's step by its name where a line still showed its id**: the "waiting on you" Card's "resumes at" ("its run resumes at
  Implementation", never "implementation"; a fix step by its route alone, as call-3 set out) and a tracking board's chain summary ("#47
  in progress (Plan)", a unit at its fix step named as its run Pill names it, "in progress (Correction of Quality Review 2)"). Applied to
  issue boards and tracking boards (the names block's `stepLabel()`, `haltLabel()`), and to the repository work board's chain summary,
  which named every unit's fix step "Correction": `board.js` now records the route of a unit at its fix step in the chain
  (`chain.current[].route`), so it reads "in progress (Resolution)" where the route is a re-plan. Held by the `run-step-names` probe. Not
  to the state boards: no run.

  A landed board keeps its rendering and its wording (§11, "Re-rendering"; `check.js` warns); a board in flight takes both at its next
  event, the committed repository work board at the Document step's state-boards stage.

**The decision of dashboards-skill/52** (the user's decision of 2026-11-06), weighed for every type:

- **A Quality Review's checks by the check: "documentation check", "code check", "test check"** (§4, "A qa pass is named "Quality
  Review N"", "Its checks"): the documentation check's label was "documentation review"; the code check and the test check already read
  so. None of the three was an agent's name (the note files are named by their agents, the labels never were), so it serves the one
  wording of the three checks, not the internal-names rule. Applied to issue boards and tracking boards: the step Panel's progress notes
  (the names block's `NOTE_WORK`, which is `passnames.js` `NOTE_WORK`; a tracking board labels each unit's notes the same), and the
  trail and the details `apply-event.js` writes (`namerefs.js` `scrubNames()`: "documentation-reviewer" → "documentation check"). The
  label before it in a board's text ("the documentation review pass", lowercase as the scripts wrote it) is reworded by every rewrite and
  failed in flight (`BOARD WORDING`); the Document step's stage "Documentation review" (`lib.js` `DOC_TASKS`) is a stage's name and keeps
  it. Held by the `check-labels` probe and `verify/cases-check-labels.js`. To the repository work board as text only: it shows no
  progress notes, and the text a Row carries comes from `board.json`, which `board.js` rewords as it generates it. Not to the state
  boards: as-is, no run and no Quality Review. A landed board keeps its rendering and its wording (§11, "Re-rendering"; `check.js`
  warns); a board in flight takes both at its next event.

**The decision of admin-team/dashboards/inspector-hide-button** (the user's decision of 2026-11-07, dated dashboards-skill/46), weighed for every type:

- **The inspector's Hide Button** (§6, "The inspector Switch"): an eye struck through and the word "Hide" right of the inspector's
  heading, hiding the inspector through the inspector Switch's one remembered state (`dashboards-inspector`), the Switch kept in step and
  the focus moved to it. Applied to every board with an inspector: system boards, supersystem and repository state boards (their renderer
  adds it to an inspector drawn before it, so a board brought onto the template by the splice carries it without its HTML being rewritten),
  issue boards and tracking boards (on a tracking board's Landing Order Tab too, where the inspector stands under the graph). Held by the
  `inspector-hide` probe. The repository and org work boards carry it with their inspector since the display build's wave A, as they
  carry the inspector Switch (R-1199 (5. The repository work board) [1199-T7], "The inspector"). A landed board keeps its rendering (§11, "Re-rendering"); a board in flight takes it at its next event, a state
  board at the Document step's state-boards stage.

**The user's nomenclature decisions of 2026-11-07** (dated dashboards-skill/48), weighed for every type:

- **The marks named by R-139 (UI elements — one name per element) [139-T5], their classes carrying the type word** (§1; R-1119 (Board UI) [1119-T1]): "glow" retired;
  the in-progress mark a FullPulse (`.fullpulse`; a whole column's `.col-fullpulse`, each of its Cells at phone width `.colcell-fullpulse`;
  the Ring alone, `.held`, while its run waits), the up-next mark a still outer Ring (`.upnext-ring`), the live indicator's dot a FillPulse
  (`.fillpulse`). Class names only, drawn as before. Applied to issue boards, tracking boards and the repository work board, committed and
  live, and held by the `mark-classes` probe. Not to the state boards: they draw no work in progress, no unit up next and no live
  indicator. A board drawn before keeps the older classes in its own CSS and draws the same; a landed board keeps its rendering (§11,
  "Re-rendering"), a board in flight takes them at its next event, the committed repository work board at the Document step's
  state-boards stage.
- **The marks' visible wording** (the user's decision of 2026-11-07, admin-team/dashboards/visible-glow-wording): no "glow" a reader
  sees on any board. The Legend entries name the FullPulse ("FullPulse, breathing", "FullPulse around a whole column"), the Ring alone
  and the still outer Ring; a landed board's Legend says "nothing in a FullPulse"; the repository work board's Active now Tile says "in a
  FullPulse below"; the research StepBar's aria-label names a StepBar; the supersystem template's sample thread note names the Context
  Panel. Internal identifiers a reader never sees keep their names (`glowCls`, `cellGlow`, `colGlowCls`, `KEY_GLOW`, `KEY_COLGLOW`,
  `GLOW_MAP`, `researchGlow()`, `filingGlow()`, the probe id `unit-filing-glow`). Applied to the issue and tracking boards, the
  repository work board and the supersystem board, the worked example included; the system board's template had no such wording. Held
  by `verify/cases-mark-classes.js`, with `verify/fixtures/mark-classes/`, a static browser fixture of every mark class. A board drawn
  before keeps its wording until it is rebuilt, as above.

**The decisions of dashboards-skill/53** (the user's approval of 2026-11-06 of the Design Tab's review, proposals 4, 6 and 7, run together
on 2026-11-07), each weighed for every type:

- **The Verdict's section Chip** (R-10089 (Statements) [10089-T1]): a Verdict statement ends with its reference as a neutral, solid Chip,
  "§R2", with the gap's kind Chip's look, never the link blue; a click opens the section's excerpt as the "(§4.2)" reference does, and a marked
  one reads "§42?", named in the Legend. Applied to issue boards and tracking boards (a unit Row's verdict statements too): the Verdict Cell
  and the Verdict inspector, which draws the Cell's list. Held by the `section-chip` probe. As built statements carry it too since the user's decision of 2026-11-08 (below). Not to the repository work board (one Row per run, no Verdict column) nor to the state boards (as-is: no
  decisions, no plan sections to cite).
- **The Verdict Cell's count Labels** (R-10089 (Statements) [10089-T2], "The Verdict Cell's count Labels"): its steps, tests and risks, each a count
  Label as the Gap Cell's evidence is, the figure in ink and muted at zero. Applied to issue boards and tracking boards. Held by the
  `verdict-count-labels` probe. The As built Cell's "2 changes · 3 commits" takes them since the user's decision of 2026-11-08 (below). Not to
  the repository work board, whose counts are its KPI Tiles' figures and its Rows' chain summaries, nor to the state boards, whose Tiles are
  counted facts: neither has a Cell foot of counts.
- **A unit's landing on its As built Cell: the PR Chip and the merge Chip** (R-1197 (3. Work in progress) [1197-T19], "The units' landings"): copied from the
  unit's own board into `unit.landing` by `embed.js` (`lib.js` `mirrorUnitLandings()`, at every embed of the tracking board, as `unit.tests`
  is), or read from the Row's `asBuilt.pr` and `asBuilt.merge` for a unit with no board, which `unit-landed` writes; drawn above the
  summary. Applied to tracking boards, the only type with unit Rows. Held by the `landing-chips` probe; `check.js` fails a `unit.landing` not
  in its form and warns on one that lags the unit's board. Not to issue boards: their Rows are parts of one change, which lands once, in
  the header's landed fact. Not to the repository work board: one Row per run, the run's pull request and merge on its own board. Not to
  the state boards: as-is, no run's landing. The fast path's plain fact of a landing ("#66 landed through PR #89 as 8122af7.") still
  writes the summary of a unit with none; the Chips stand beside it.

**The As built marks** (the user's decision of 2026-11-08, ledger 2026-11-09T02:11:59Z: extend the Verdict marks to As built), weighed for every type:

- **The section Chip on As built statements**: the Cell, the As built Tab's Card and the inspector, in place of the parenthesised "(§4.2)" in the link blue. **The changes and commits count Labels** on the As built Cell's foot. **The PR and merge Chips** on the As built Tab's Card and the inspector, as well as the Cell. Held by the `as-built-marks` probe. Applied to issue boards and tracking boards, the only types with As built statements and a changes line; the PR and merge Chips to tracking boards alone, as issue-board Rows carry no landing of their own. Not to the repository work board or the org work board, whose Rows have no As built Cell, nor to the state boards, as-is and without statements.
- **`UNQUOTED PATH`** (R-1201 (7. Writing) [1201-T1]): `check.js` warns on a path-shaped token outside a `` `code` `` span in a Row's evidence,
  statements or summaries; it never fails, so a landed board's data stands, and the board guesses no path in prose. Applied to issue
  boards and tracking boards, whose data holds those texts. Not to the repository work board: its text is issue titles, quoted verbatim
  (§4), and each run's step. Not to the state boards: their text is markup written from the code with its paths set in `<code>` by hand,
  and `check-board.js` reads no Markdown spans to tell a quoted path from an unquoted one.

A landed board keeps its rendering (§11, "Re-rendering"); a board in flight takes the three marks at its next event, and the warning at its
next check.

**The decision of dashboards-skill/54** (the user's decisions of 2026-11-06 and 2026-11-07: the chain indicator a Bar kind named StepBar,
labelled chevrons in order, each done, current or to come; the WIP strip's container a Panel and the strip itself the StepBar), weighed
for every type:

- **The StepBar** (R-1116 (2. Specific elements) [1116-T2], StepBar; R-1119 (Board UI) [1119-T2]; R-1197 (3. Work in progress) [1197-T20], "The strip is a
  StepBar"): the steps of a sequence in order, each a chevron with its name inside, on a line of its own; done solid in the strong
  neutral, current solid, ink and bold, to come dashed and muted; an ordered list, the current step `aria-current="step"`, each state
  said in words to a screen reader; tokens only, so light and dark follow the board's palette; wrapping inside itself at 390 px, a long
  name inside its chevron, never widening the board. One CSS block, the same in the four templates. Applied to issue boards (the
  progress strip, the step names inside, the current step carrying the FullPulse, the Ring alone while the run waits on you, as the
  strip's dot did; a finished step's Button inside its chevron, the one shown ringed in ink), to tracking boards (their own steps on the
  phase's Card and each unit's run on its Card, the same StepBar), to the repository work board (a tracking issue's units, one chevron per
  unit with its name, on a row of their own under its Row, in place of the thin Bar of units landed; unmarked, as the unit at work
  carries its FullPulse on its own Row; `board.js` writes `chain.units`) and to system, supersystem and repository state boards (a
  tracking issue's chain on the roadmap, one chevron per unit with its name under the roadmap item, in place of the thin Bar; unmarked, as
  a state board draws no work in progress; the names written into the chain's markup, R-1210 (6. Context on a system board) [1210-T2]). Held by the `stepbar`
  probe and `verify/cases-stepbar.js`, with the StepBar's marks in the `verify/fixtures/mark-classes/` fixture. Since the user's decisions of 2026-11-08 (R-1197 (3. Work in progress) [1197-T21], "The chain is a StepBar") the step Panel's research indicator and a tracking board's own chain are StepBars too: on the phase's Card (the unit's name inside, its system swatch and its marks) and in the header's chain Chip under its sentence, in place of the thin Bar (unmarked, each chevron the unit's issue number). The phase Card keeps its thin Bar and count line. Held by the `stepbar-chains` probe. Only issue and tracking boards hold a step Panel or a tracking board's chain: not to the repository work board, the org work board or the state boards, whose chains were StepBars already.
  A landed board keeps its rendering (§11, "Re-rendering"); a board in flight takes it at its next event, the live repository work board
  at its next regeneration, the committed one and the state boards at the Document step's state-boards stage (the splice; a state board's
  chain markup gains its units' names when the state-boards job next writes its roadmap, its units numbered until then).

- **The element names, checked** (the user's decision of 2026-11-09; §12, "The names, checked"): applied to the issue boards, the tracking boards, the repository work board and the org work board through `check.js`, and to the system, supersystem and repository state boards through `check-board.js`. Every type shares the one scan.

**The decisions of 2026-11-13** (dashboards/reword-event, dashboards/run-sent-corrections; admin-team/dashboards-skill/reword-event), weighed for every type:

- **`reword`: one event's recorded text reworded** (R-1198 (4. Events: what updates a board) [1198-T6], the reword row): every place the record holds the passage, the copies with it, one
  `notes.corrections` entry that keeps the withdrawn wording off the board; before the board's Document commit, for a run's own events only. Applied to issue
  boards and tracking boards, whose `wip` holds a run's reports, questions and details (a tracking board's own run, before its plan's Document commit), and to a
  tracking board's mirror of a unit's run, which follows its unit's board at the re-embed. Not to the repository work board or the org work board: they
  store no run's text of their own, only what `board.js` and `org-board.js` copy from the boards at each regeneration, so a reword reaches them at their
  next one. Not to system, supersystem and repository state boards: they record no run's events, and their text is the code's at a commit, rewritten by
  the state-boards job.
- **A run corrects its own record** (`retime` and `reword` sent by the run, R-1198 (4. Events: what updates a board) [1198-T7], their rows): its own events only, a `reword` until its
  Document commit, a `retime` until its land is sent; the presenter keeps its right to have either raised. Applied to issue boards and tracking boards
  (a tracking board's own run sends them for its own events; a unit's run corrects its own board, never its tracking board, whose mirror follows). Not to
  the repository work board, the org work board or the state boards, for the reasons above.

**The decision p58** (p58/resolution, p58/q-222-source), weighed for every type:

- **The verdicts at plan acceptance, on the fast path** (R-10100 (The verdicts at plan acceptance) [10100-T1]): the run sends each Row's
  Verdict statements, with their references into the plan, and the options of a Row whose Considered Cell is empty, in `plan-accepted`'s
  `facts.verdicts`; `apply-event.js` writes them, a Row's entry whole or not at all, and the fill behind the event only enriches. Applied to
  issue boards, where it ends a stage's wait on that fill when it leaves that fill no Row (the admin team's brief, Board-fill lanes), and to tracking boards, whose unit Rows take their statements the same way, their
  references into the architecture, though nothing there waits on them. Not to the repository work board or the org work board, which hold
  no Verdict column (one Row per run, copied from the boards at each regeneration), nor to the state boards, which are as-is and cite no
  plan.

**The decisions of 2026-11-20** (the user's, console/board-look-into-template, console/board-look-keep-new-features and
console/board-as-built-subtabs), each weighed for every type:

- **The timetable look** (R-10096 (The Tabs) [10096-T3], "The look"): applied to the issue board template, so to issue boards and tracking boards. Whether
  the system, supersystem and repository state boards, the repository work board and the org work board take it is the user's open decision,
  not yet taken: until it is, they keep their look, and the two sets of boards look different side by side.
- **The As built Tab's sub-Tabs, Who feels it among them** (R-10097 (The As built Tab's sub-Tabs) [10097-T2]): issue boards and tracking
  boards, the only types with an As built Tab and an impact. Not to the repository work board, one Row per run whose impact is on the run's
  own board (its reconciliation Chip stays on the Row), nor to the state boards, which show the code at a commit and no change's impact.

**The display build's wave A** (the user's direction console/prp-apply-to-templates: the prototyped displays into the templates, with
the presenter's recommendations; dated by the skill step its join sets, `PRP_SINCE.A`), each weighed for every type. A landed board keeps
its rendering (§11, "Re-rendering"); a board in flight takes each at its next event, the live repository work board at its next event,
the committed one at its next regeneration and the org work board at its next landing, as the table above says; none re-renders a state
board.

- **The displays block, the one selection and the code slots** (§3, "The displays block"; §8, "No placeholder is recorded"): in all five
  templates, so on every type, as the code the displays draw through. Nothing a reader sees changes with it alone.
- **The inspector on the work boards** (R-1199 (5. The repository work board) [1199-T8], "The inspector"; R-1204 (10. The org work board) [1204-T20]): the
  side Panel that shows what the board's one selection chose, on the repository work board and the org work board, with the inspector
  Switch and the Hide Button of every board with an inspector, and one remembered state with theirs, sticky beside the Tab panels from
  1500 px and after the display used below. Not on the state boards, issue boards or tracking boards, which have their own inspector
  already. Held by `verify/cases-prp-work-inspector.js`.
- **Each Quality Review's findings** (R-10092 (The KPI Tiles) [10092-T8]; R-1199 (5. The repository work board) [1199-T9], "Quality Reviews"; R-1204 (10. The
  org work board) [1204-T21]): applied to issue boards and tracking boards (under the Quality Reviews Tile's SlotBar), to the repository work board
  and to the org work board (beside each pass in the Quality Reviews column, in each repository Panel on the org work board). Beside a
  pass the findings are a Quality Review's findings line, in call-5's order (above): the count, then the severities, then the kinds, each
  zero left out, "18 findings (2 minor, 16 other; 3 documentation, 15 code)", "4 findings (4 minor)"; under a SlotBar's slot, its count,
  then its severities, then its kinds, each zero left out ("3" over "minor 1 · other 2" over "test 2 · code 1"). A tracking
  board's own Tile records no pass (its passes are its units'), so every slot there reads "not used"; its units' passes take the same
  counts where a display draws their SlotBar, through the same function (`slotBarFindings()`). Not to system, supersystem and repository
  state boards, which show the code at a commit and run no review. The Tile's figure stays the number of passes on every board. Held by
  the `review-findings` probe, and the severities under a slot by the `review-cells-severities` probe, dated by its own skill step.
- **No verdict recorded** (R-10092 (The KPI Tiles) [10092-T9], "No verdict recorded"): a review recorded as running on a board that has landed or
  was cancelled drawn solid and neutral, "–" and "no verdict recorded", on the Quality Reviews Tile of issue boards and tracking boards
  and in the Quality Reviews column of the repository and org work boards. Not to the state boards: no review.
- **The ABI dumps' change and an API entry's two tiers** (R-10094 (Consequences) [10094-T2], "The ABI dumps' change, `impact.dump`", "The two
  tiers of an API entry", "The ABI dumps' change, at the head of API changes"; R-1198 (4. Events: what updates a board) [1198-T16], `landed`;
  R-1202 (8. What `check.js` enforces) [1202-T3]): the record at each issue board's landing and its warnings, and its figures, its members' Bar,
  the new classes by kind, the check's mark, the new top-level types named by an entry and the interfaces and abstract classes new in the
  dump, at the head of Consequences → API changes, applied to the issue boards; the two tier Badges, each API changes Card's only tier,
  applied to the issue boards and the tracking boards. Held by the `dump-change` probe. A tracking board records no dump change of its
  own and draws its units' figures instead (below). Not to the repository work board or the org work board: one Row per run, each run's
  dump change on its own board. Not to the state boards: they show the code at a commit, not a change to it.
- **The units' dump figures and the classes after each unit's merge** (R-1197 (3. Work in progress) [1197-T30], "The units' dump figures";
  R-10094 (Consequences) [10094-T3], "On a tracking board, the classes after each unit's merge"): tracking boards, mirrored from each unit's own
  record at every embed. Not the issue board (its own dump change is the issue board's form, from its own `impact.dump`); not the
  repository or org work board (a change's surface belongs on its own board); not the state boards (as-is, no change). Held by
  `verify/cases-prp-s4-unit-dump.js`; no feature probe was laid for it.
- **What waits on a unit, by its longest chain of waits** (R-10096 (The Tabs) [10096-T4], "What waits on a unit"): on tracking boards, for the unit
  chosen on Landing Order, in the inspector and on the graph together. Not on issue boards that are no tracking board (a sub-issue's
  reach is its tracking board's; a lone issue's "blocks · enables" already lists what it holds up), nor on the state boards (they show
  the code at a commit, not an issue's waits). The repository and org work boards take it with wave B, on a Tab of their own
  (below). Held by the `waits-landing-order` probe.
- **The issues filed and landed over time** (R-1199 (5. The repository work board) [1199-T10], "The issues filed and landed over time"; R-1204
  (10. The org work board) [1204-T22], "Each repository's issues filed and landed"): applied to the repository work board and the org work board.
  The tracking board takes it with wave B, over its units' mirrored dates (below). Judged not to fit an issue board (one issue: one point filed, one
  landed) nor the system, supersystem and repository state boards (they show the code at a commit, no run). Held by the `flow-work`
  probe.
- **The as-built statements by their state** (R-10097 (The As built Tab's sub-Tabs) [10097-T3], Final state): on issue boards. Not on tracking
  boards: their unit Rows carry no as-built statements (each unit's are on its own board), and a sum across the units' boards would need
  a mirror of each unit's statements that no board keeps; not on the repository or org work board: one Row per run, each run's
  statements on its own board; not on the state boards: no As built Tab, a state board shows the code at a commit. Held by the
  `statements-sharebar` probe.
- **The plan document views** (R-1195 (1. Files) [1195-T12], "The plan document views"): the annotated plan and the redline in the rendered copy of
  an issue board's `plan.md`, and with the plan itself in the board's Source Tab ("The Source Tab", committed with the board), the only boards with a plan; not over a tracking board's architecture (issue plans first, q-546); not the
  repository or org work boards nor the state boards, which have no plan. A closed board's copy is rendered from its folder like every
  copy, as a cache of this machine, and changes nothing committed. Held by `verify/cases-prp-plan-document.js`.

**The display build's wave S** (the user's direction console/prp-apply-to-templates, with the presenter's recommendations: PRP3 Q1, Q3
to Q8, PRP1 C6, PRP2 F (a); dated by the skill step its join sets, `PRP_SINCE.S`), each weighed for every type. A state board takes each at
its next Document step's state-boards stage, when the splice brings it onto the template, and draws it once `apply-state.js` has written
its block at a stamp; a board stamped before keeps what it draws until then (§11, "Re-rendering").

- **The public surface and the public-surface Tab** (R-1206 (2. The sources of a system board) [1206-T3], "The public surface"; R-1207 (3. Tabs) [1207-T4],
  "The public-surface Tab", "The public surface rolled up"; R-1211 (7. The registry) [1211-T3], `published`, `unreleased`, `referenceSite`):
  - **System boards and supersystem boards**: the Tab, from the data, wherever the state block holds a surface; on a supersystem board,
    before the seams by part and the table with each type's part, one Row per part and the seams passed between parts (seams only:
    every other public type is in the table). A system board draws no rollup: it draws one system.
  - **The repository state board**: not the seams and the table; the same block gives it, on the same Tab, one Row per published module,
    with the repositories of the organization found using it from the consumers block's repository form.
  - **Issue boards and tracking boards**: not the Tab: an issue's API changes are drawn on its Consequences from its entries; their API
    changes Cards take the same two tier Badges (R-10094 (Consequences) [10094-T5], "The two tiers of an API entry"), so the form is one.
  - **The repository work board and the org work board**: not: they show runs, not a system at rest.

  Held by the `surface-display` and `surface-rollups` probes and `verify/cases-prp-s1-gen.js`, `verify/cases-prp-s1-view.js`,
  `verify/cases-prp-s2-rollups.js`.
- **Who reaches a system at rest, and the reach Tab** (R-1206 (2. The sources of a system board) [1206-T4], "Who reaches the system"; R-1207 (3.
  Tabs) [1207-T5], "The reach Tab"; R-1214 (10. State boards on a branch: the data-only path) [1214-T12], "Who reaches it"):
  - **System boards and supersystem boards**: the reach Tab, from the data, wherever the state block records the reach in a system's
    form.
  - **The repository state board**: not the Tab: the block's repository form gives its module table one column, the consumers found in
    the organization.
  - **Issue boards and tracking boards**: not: an issue's downstream parties are drawn on its Who feels it sub-Tab, from its entries.
  - **The repository work board and the org work board**: not: they show runs, not a system at rest.

  Held by the `reach-display` probe and `verify/cases-prp-c6-gen.js`, `verify/cases-prp-c6-view.js`.
- **The figures read from the code, as Tiles and side by side** (R-1206 (2. The sources of a system board) [1206-T5], "The figures"; R-1207 (3.
  Tabs) [1207-T6], "The KPI Tiles", "Core Tabs"): the KPI Tiles Source, Types, Seams, ABI dump and Tests drawn from `state.json` `figures`, before
  the hand-written Tiles they take over, each figure defined once in the Legend under the strip; on the repository state board the systems
  side by side on the Systems Tab. Applied to system and supersystem boards (the Tiles) and the repository state board (the systems side by
  side). Not to issue and tracking boards (their Tiles count the run's own Rows, stages and tests), nor to the work boards (they show runs,
  not a system at rest). Held by the `figure-tiles` probe and `verify/cases-prp-a4-gen.js`, `verify/cases-prp-a4-view.js`.
- **Their change since the previous stamp and the line over the stamps** (R-1206 (2. The sources of a system board) [1206-T6], "The stamp
  history"; R-1207 (3. Tabs) [1207-T7], "The change since the previous stamp and the line over the stamps"), apart: on every Tile the figures draw,
  from `state.json` `figureStamps`. Applied to system and supersystem boards; not to the repository state board's systems side by side
  (its form has no stamp history), nor to the work and issue boards, for the reasons above. Held by the `figure-change` probe.

**The display build's wave B** (the user's direction console/prp-apply-to-templates, with the presenter's recommendations: q-580, q-582
(c), q-583 (a), P1-a to P1-f, P2-A to P2-i; dated by the skill step its join sets, `PRP_SINCE.B`), each weighed for every type. A landed
board keeps its rendering (§11, "Re-rendering"); a board in flight takes each at its next event, an open tracking board its mirrors at its
next embed, the live repository work board at its next event, the committed one at its next regeneration (its data then carries the
records) and the org work board at its next landing; none re-renders a state board.

- **Each Row against the implementation stages** (R-10097 (The As built Tab's sub-Tabs) [10097-T4], item 4; R-1197 (3. Work in progress) [1197-T31], "The
  stage list"): issue boards, from the first event. Not to tracking boards (a tracking board has no stages of its own; its units' stages
  are on their boards), not to the repository or org work boards (one Row per run, no stages), not to the state boards (as-is: no run).
  Held by the `rows-by-stage` probe.
- **The change's footprint** (R-10094 (Consequences) [10094-T7], "The change's footprint at the landing, `asBuilt.footprint`"; R-10097 (The As built
  Tab's sub-Tabs) [10097-T5], item 4; R-1198 (4. Events: what updates a board) [1198-T17], `landed`; R-1202 (8. What `check.js` enforces) [1202-T4]): **issue boards**,
  recorded at each board's landing and drawn on As built's fourth sub-Tab. Not tracking boards: each unit's own board carries its change,
  and a sum of overlapping merges would mislead. Not the repository work board or the org work board: they show runs, and each run's issue
  board carries its change. Not the state boards: they show the code at a commit, not a change to it. Held by the `change-folders` probe.
- **The Rows against the test sets** (R-10095 (The Tests Tab) [10095-T1], "The first sub-Tab: the Rows against the test sets"): issue boards and
  tracking boards (over the units, from `unit.tests`). Not the repository work board or the org work board: one Row per run, no Rows of a
  change to set against tests. Not the state boards: as is, no Rows. Held by the `tests-rows-sets` probe.
- **A run's record in the data** (`run`; R-1199 (5. The repository work board) [1199-T12], "A run's record"; R-1197 (3. Work in progress) [1197-T32], "The
  units' run records"; R-1204 (10. The org work board) [1204-T23], "The runs' records"; R-1202 (8. What `check.js` enforces) [1202-T5]): the repository work
  board's Rows, the org work board's Rows (passed through) and a tracking board's unit Rows (`unit.run`, and `unit.runs` for a unit that
  is itself a tracking board). Not an issue board (its own Timeline is the record it is copied from), not the state boards (no run).
- **The landed runs side by side** (R-1199 (5. The repository work board) [1199-T13], "The landed runs side by side"; R-10097 (The As built Tab's
  sub-Tabs) [10097-T6], "The Tab of its units' runs"): the repository work board (its Tab of the landed record) and a tracking board (its Tab of its
  units' runs). Not an issue board (a comparison with other runs would freeze at its landing), not the org work board for now (two
  repositories hold runs; its across-run view is the runs on one clock), not the state boards (no run). Held by the `run-rows` probe.
- **The runs on one clock** (R-1199 (5. The repository work board) [1199-T14], "The runs on one clock"; R-1204 (10. The org work board) [1204-T24]; R-10092
  (The KPI Tiles) [10092-T10], "Time on one clock", "The cut"; §1, "Steps"): the repository work board, the org work board (grouped by
  repository) and the tracking board (its units' runs). Judged not to fit an issue board (one run: its Timeline Tile is the one-run form)
  nor the system, supersystem and repository state boards (they show the code at a commit: no run). Held by the `run-clock` probe.
- **The runs landed by week** (R-1204 (10. The org work board) [1204-T25], "The runs landed by week"): the **org work board**. Judged not to fit the
  **repository work board** (a repository lands a run or two a week: its issues filed and landed on Runs say more), a **tracking board**
  (its units land a run or two a week, which its chain and its flow say better), an **issue board** (one run), nor the **system,
  supersystem and repository state boards** (they show the code at a commit, not runs landing). Nothing to backfill: it reads the
  landing dates the board already holds. Held by the `landings-by-week` probe.
- **What waits on an issue, ranked** (R-1199 (5. The repository work board) [1199-T15], "The Tab of the open issues ranked by what waits on them";
  R-1204 (10. The org work board) [1204-T26]): the repository work board, and the org work board across repositories. Wave A put the same reading
  on tracking boards, for the unit chosen on Landing Order; not on issue boards that are no tracking board, nor on the state boards.
  Held by the `waits-ranked-tab` probe.
- **A tracking board's units filed and landed over time** (R-10097 (The As built Tab's sub-Tabs) [10097-T7], "The Tab of its units' runs"; R-1197
  (3. Work in progress) [1197-T33], "The units' dates"): the tracking board, over its units, from the units' dates mirrored at every embed, which
  completes wave A's figure on the work boards. Not an issue board (one issue: one point filed, one landed), nor the state boards. Held
  by the `flow-units` probe.

**The decision of 2026-12-13** (the user's, console/board-correction-standing), weighed for every type:

- **A team mistake on a board, corrected without asking** (`plan/RULES.md` §2, "A team mistake"; §9): applied to every type, a closed board
  included, the user told afterwards. Its trace differs by what the board keeps. Issue boards and tracking boards keep their record in
  `plan.json`: through a route where one reaches the mistake, else the record rebuilt and written in place, held and marked as above ("A board
  being updated"), with one `notes.corrections` entry. The repository work board and the org work board keep no record of their own: they are
  corrected by regenerating them from the corrected boards, which carry the trace. The system, supersystem and repository state boards record
  no run's events: the wrong fact is rewritten from the code at the board's stamp, and the presenter's report holds the trace. A run's own
  record is not a team mistake on any type.

## 12. Elements — one name per function
{"name":"12. Elements — one name per function","code":"G-S-DB-E","id":1193}

The names of a board's elements and how the boards use them are R-139 (UI elements — one name per element) [139-T6]
and R-1119 (Board UI) [1119-T3]; the look follows §1 and §2. The vocabularies, and a board element none of their terms
describes, are R-1180 (Hard boundaries) [1180-T1], "The vocabularies are rule files you reference" and "A term you
need"; until its term is decided, such an element is never named here.

**The names, checked** (the user's decision of 2026-11-09). The glossary is the only home of the names, and `system/scripts/termrefs.js` holds none of them: it parses the first Cell of every `| **Term** | … |` row of `ui.md` and `boards.md`, keying on the row and never on what follows a heading; the lines of the JSON-lines blocks after the tables (`{"term":"Card","not":["Bubble"]}`, a line for a term with something the table does not say, chiefly the words it rules out, with its `"allow"` and its `"case"`); `boards.md`'s compound-names paragraph; and its CSS class list. A ruled-out word comes only from what those files already rule out, and is found as the baseline says (R-10048 (A board term's ruled-out words) [10048-T1]), by the finding tool, `~/.claude/tools/finding/`, which also finds the two files and reads their rows and term lines; the scan reads `ui.md` and `boards.md` alone, never `vocabulary.md`, and `termrefs.js` keeps the board's part, the type words, the compound names, the class list and the three warnings. `check.js` and `check-board.js` warn, and never fail, on three things: `TERM BANNED WORD`, a ruled-out word used; `TERM UNKNOWN NAME`, a capitalised element name in neither list, a CamelCase word or a Capitalised compound ending in a type word of `ui.md`'s section 2; `TERM CLASS`, a class naming an element's kind without its type word (a listed compound's or class's subject, or a retired word of a `ui.md` term), unless it always stands beside a class that carries a type word. The scan reads the text a board shows and its generated data, and leaves out a quoted issue title, an option's signature, code and data keys, as the wording checks do, and a statement's plan excerpt, its heading and its paragraph: a quotation held to its source is that document's text, as the baseline says, while the statement's own words are read; text a script draws in the browser is read through the data it draws from. `verify/cases-termrefs.js` holds it.

**Code** (admin-team/dashboards/code-label-and-sigblock, dated dashboards-skill/42). What is a **CodeLabel**, a kind of Label in
R-139 (UI elements — one name per element) [139-T7], and where it stays plain are R-10039 (Deviated) [10039-T1], "CodeLabel". On every board a CodeLabel
has the surface-2 fill (`--surface-2`), a hairline border (`--hair`), 1 × 4 px padding and a 3 px radius, in both themes, so code reads
as code and never as bold text; inside bold text (`b`, `strong`, an inspector's or a Row's `.name`, `.nm`, a definition term, a table
head) it keeps the normal weight. Where it stays plain, inside an element that is a Label or a figure already (the Badge and the Tag by
q-111, as R-10039 (Deviated) [10039-T2] reads since), it is plain mono text: the templates select those elements by the type word each class
carries (R-1119 (Board UI) [1119-T4]), a Tag's only where `tag` is a whole part of the class (`.tag-next`, `.tag-kind`, `.archtag`), so `.stage`,
`.outage` and the `.tags` row are not taken. An option's signature (R-10090 (An option's signature) [10090-T2]) is a
**CodeBlock** beneath the option's name (`code.codeblock`). A step's files nested by their folders (R-10091 (A step's files) [10091-T2]) draw each file as a CodeLabel and their
folder lines as plain text; the folder lines of a step's file list are Disclosures (R-10041 (As-is) [10041-T1], Disclosure), and until R-139 (UI elements — one name per element) [139-T8] has a term for the nesting as a whole, and a vocabulary one for the folder lines under the As built inspector's Files, these rules name those only by what they are. A Row's name, an option's and a title taken from either draw their `` `code` `` spans as CodeLabels wherever they are
drawn, never as literal backticks; an attribute (an `aria-label`, a `title`) takes the text with its backticks dropped.

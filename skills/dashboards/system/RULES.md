# State boards — the ruleset
{"name":"State boards — the ruleset","code":"G-S-DB-S","id":20}

The state boards are the system board, the supersystem board and the repository state board (R-18 (Dashboard guidance — the rules both sets share) [18-T3], "Dashboards and
boards"; the org project board and the intra-org dependency board are planned). A system board shows a system **as it is**: what it does and how it is built, drawn from the code
at a named commit. Under that comes what a consumer can rely on (the Guarantees), and under that
the Context. The supersystem and repository state boards bind systems together and show how they
interact. R-18 (Dashboard guidance — the rules both sets share) [18-T4] applies throughout — colour coding, Legends, dashed means planned, themes,
self-contained boards, facts, Context, divergence, checks, defects and hygiene are stated there
and not repeated here. This file holds what is specific to the state boards.

## 1. Files
{"name":"1. Files","code":"G-S-DB-S-F","id":1205}

```
docs/dashboards/
├── index.html                 the repository state board (all systems, their interactions)
├── state.json                 the repository state board's stamp, embedded in index.html (§2)
├── systems.json               the registry — every system, its slug, function, paths, status, stamps
├── workspace.dsl              the repository-level C4 model, embedded in index.html
├── <supersystem-slug>/        a group of systems, when a repository has more than one group
│   ├── index.html
│   ├── state.json
│   └── workspace.dsl
├── <system-slug>/
│   ├── index.html             the system board
│   ├── state.json             the board's stamp: as-is commit, version, last amendment; its surface, reach and figures (§2)
│   └── workspace.dsl          the system's C4 model, embedded verbatim in index.html
└── _template/                 optional: the repository's own copies of the templates below
```

This set ships, under `skills/dashboards/system/`:

| Path | What it is |
|---|---|
| `../templates/state/system.html` | The system board: renderer CSS/JS plus documented placeholders for one system — the six core Tabs with their Legends, the guarantee Cards, the Context Cards. Copy it; never fill it in place. |
| `../templates/state/supersystem.html` | The supersystem / repository state board: the Systems Tab from the registry, the six core Tabs as repository-level scaffolds in per-system colours, the C4 views from the DSL, Guarantees with one Row per system, Context. |
| `../templates/state/systems.json` | The registry's shape, with built and planned examples. |
| `../templates/state/state.json` | A board's state: the stamp, version and last amendment its header draws (§2). |
| `examples/webtools-udp/` | A complete system board and DSL for WebTools' `webtools-udp` — read it to see every Panel, Legend and guarantee Card filled with real facts. |
| `scripts/embed.js` | Embeds `workspace.dsl` (block `dsl`), `systems.json` (block `systems`) or `state.json` (block `state`) verbatim into a board; `--check` verifies. |
| `scripts/apply-state.js` | The data-only path of a state board (§10): restamps the boards a branch touches, marks parts built or planned in the DSL and the registry, re-embeds, checks without a browser; the presenter runs it in its `state-boards` mode. |
| `scripts/statelib.js` | The state, DSL and registry reading and editing `apply-state.js` writes through and `check-board.js` checks with (not a command). |
| `scripts/surfacelib.js`, `scripts/consumerslib.js`, `scripts/figureslib.js`, `scripts/dumplib.js` | What `apply-state.js` reads at a stamp for a board's state (§2, §10; not commands): the public surface (`surface`), who reaches a system (`consumers`), the figures and their stamp history (`figures`, `figureStamps`), each read with git; `dumplib.js` reads a module's ABI dump for the surface, the figures and an issue board's dump change. `check-board.js` checks each block's form. |
| `scripts/check-board.js` | The browser checker for **every** board, state and work boards alike (§9); it warns on an internal name a board carries (R-1185 (4. Facts) [1185-T23], `namerefs.js`); `--auto` checks only what a board adds to its template; `--auto --no-browser` runs every check that needs no browser and names the pass it defers. |
| `scripts/deviation.js` | How far a board deviates from its template (used by `--auto`; not a command). |
| `scripts/features.js` | The per-board feature probes: one detector per template feature, its skill step and the board types it fits (R-1189 (8. Checks) [1189-T5], "Features"; not a command). |
| `scripts/splice.js` | Brings a state board onto its current template: the template's CSS, script before MODEL and renderer carried onto the board, three ways for a declared divergence, the board-filled lines and the board's own content kept, old Chips relabelled, a missing state block added, the names of dashboards-skill/33 migrated (§8). The Document step's state-boards stage runs it; `--verified` splices onto the template's recorded verified version instead of the file on disk, for a template being edited. Its merge bases come through `scripts/history.js`, which rebuilds a recorded version missing from the local `verify/history/` cache from the git history of `claude-global`, then of the `.github` mirror (`--history-repo <clone>`, else `gh api`) and warns on one it cannot find (§8). |
| `scripts/termrefs.js` | The element names checked (R-1193 (12. Elements — one name per function) [1193-T5], "The names, checked"): it holds none of them. `docs/nomenclature/ui.md` in SpartanUI and `policy/nomenclature/boards.md` in `.github`, the only home of the names, are found and read by the finding tool, `../../../tools/finding/`, each in its repository's checkout (the organization repository's, which `SPARTAN_ORG_POLICIES` names; SpartanUI's beside it, or where `SPARTAN_CHECKOUT_SPARTANUI` names) before its old home `~/.claude/nomenclature/`, where a pointer is not taken, and the tool finds a ruled-out word over those two files alone as the baseline says (R-1121 (On a board) [1121-T1]). This file keeps the board's part: the terms of their table rows and the JSON-lines blocks after the tables merged by term, the type words, the compound names and the class list. `check.js` and `check-board.js` print its three warnings. `verify/cases-termrefs.js` holds it. |
| `scripts/namerefs.js` | The internal names a board never carries (R-1185 (4. Facts) [1185-T24]), the board's part only: the finding tool, `../../../tools/finding/`, reads the list's one home, R-126 (Internal names — what committed content never names) [126-T16] §1 and §2, and finds its words as the baseline says (R-1120 (Matching a term) [1120-T2]; a shortened role name, R-1121 (On a board) [1121-T2]), and this file holds no copy of the list (`verify/cases-internal-names.js`). It walks a board's data, reads a board's comments as the commit scan reads an HTML file's, and keeps `scrubNames()`, which `apply-event.js` runs on every fact text, the writers' one rule and the warnings `check.js` and `check-board.js` give (not a command). `scripts/levelrefs.js` does the same for the grade's forms (§3 of the list). |
| `scripts/palette.js` | The shared system palette (twelve slots, light and dark), `colourSlots()` (the slot each system holds), and the status-hue rule that `check.js` and `check-board.js` apply (R-1182 (1. Colour coding) [1182-T23]; not a command). |
| `../verify/verify-templates.js` | Verifies every template once with the fixtures in `../verify/fixtures/` and records its hash in `../verify/verified.json`; run it after any template change. |

## 2. The sources of a system board
{"name":"2. The sources of a system board","code":"G-S-DB-S-SO","id":1206}

A system board is driven by three sources that the presenter keeps in step (R-1184 (3. A board is a template plus data) [1184-T4]): its structure, its behaviour and
its stamp.
Everything else on the board is either rendered from them or is a hand-written Panel of verified
facts.

1. **`workspace.dsl` — structure.** A Structurizr workspace with hierarchical identifiers: the
   consumer as a `person`, the repository as the `softwareSystem`, each system as a `container`,
   the system's types grouped as `component`s with tags `Public`, `Internal`, `Standalone` or
   `Planned`, relationships with a short description, the four views (`systemContext`,
   `container`, `component`, one `dynamic` view for the defining interaction) and the `styles`
   block. The board parses it at load and renders the C4 Tab from it: edit the file, then
   `node scripts/embed.js workspace.dsl index.html dsl`. Identifiers are stable across runs; new
   elements get new identifiers. The parser covers this subset only — stay inside it (no
   `!include`, no `properties`, no `deployment` views, one element per line, relationships as
   `a -> b "description"`). In the `styles` block only `Planned` has a dashed border;
   `Standalone` is dotted, `Internal` solid; `check-board.js` fails a dashed style on any other tag.

2. **The board's `MODEL` — behaviour.** A JS object in the board with:
   - `sides`: the names of the board's colour groups — the three hue slots `server`, `client` and
     `wire` (blue, purple, teal: slots 1 to 3 of the shared palette, R-1182 (1. Colour coding) [1182-T24]) plus
     `consumer` and `external` — which the inspector and the generated Legends print;
   - `structure`: the hand-placed component map (lanes, notes, nodes with positions on a
     canvas 1000 wide and `h` high, its height recorded on the board as `structure.h`: 612 by default, grown when the system needs
     the room up to **at most 812** (1000×812; admin-team/dashboards-skill/35), the renderer setting the map's viewBox from it and
     `check-board.js` failing a taller one, `STRUCTURE CANVAS TOO TALL`; a system that needs more is split into subsystems under a
     supersystem board; nesting is ownership; `pub`/`int` and the side are the visual encodings;
     `kind` `standalone` draws a dotted Box, `planned` a dashed, faded one; each node's `d` block
     is what the inspector shows);
   - `threads`: every thread by name, its owning side, when it is created, what runs on it, what
     it sends;
   - `flows`: one or more decision-path variants, each with its controls, a node grid, edges
     and a `rules(state)` function returning the lit path, the outcome and the controls that do
     not matter for it (the example's two variants are the server and client datagram paths);
     an end's `status` (good, warning, serious, critical or neutral) picks its status colour, drawn
     with its glyph (✓, !, !!, ✕; none for neutral) beside its level's word, or beside the status's
     own word where the end has no level (none for neutral); an end with no status, or with any other
     value, takes it from its level, DELIVER good, WARN serious, any other neutral; on a supersystem
     board an end that lands on a system takes that system's colour, with no glyph; `planned: true`
     dashes a node;
   - `sequence`: the lifelines (a name, or `{n, side}` to give the header its side's hue), phases
     and steps of the defining interaction;
   - `c4`: the map from map-node ids to DSL element ids, which cross-links the two views;
   - `words`: the board's own words where the template names neutrally, each key optional and
     falling back to the template's word: `chip`, a chip's inspector kicker (TAG); `sends`, the
     heading of what a thread sends (Sends); `threads`, the supersystem board's Threads legend,
     `eager`, `lazy`, `cond` and `process` (created at start-up, created on first use, only under a
     condition, a process of its own, not a thread).

   The supersystem board's `MODEL` has the same shapes with a registry slug (`sys`) where a system
   board has a side, plus `structure.deps` for the dependency Arrows.

3. **`state.json` — the stamp.** `{slug, version, asIs {ref, sha, date}, lastAmended {issue, title, sha}, written {sha}}`, and `colour: "plain"` on a system under Internal Tooling (R-1182 (1. Colour coding) [1182-T25]; `apply-state.js` writes it from the registry),
   beside the board and embedded verbatim (`node scripts/embed.js state.json index.html state`; `../templates/state/state.json` is its shape).
   The header's version, as-is and "written at" Chips are drawn from it, and the last amendment's note in the Context Panel (the part
   of the board above Context names no issue, R-1186 (5. Context, roadmap, work) [1186-T5]): the presenter writes those facts here and never in the HTML. `asIs` is the commit the board shows (§10); the date
   is a date, or a UTC time the board shows in the viewer's zone. `lastAmended.title` is the issue's title, quoted verbatim (its slug while
   none is given), the link to its issue board (R-1186 (5. Context, roadmap, work) [1186-T6]).
   `written.sha` is the commit at which the presenter last wrote the board's prose and figures (the function sentence, the KPI Tiles
   written by hand, the Panels, the Guarantees, the Context); the presenter sets it to `asIs.sha` whenever it writes them, and while the two differ the
   header shows "written at <sha>", so a restamp never claims prose nobody read again. The state agrees with the board's registry entry
   (§7) on `asIs`, the last amendment's issue and, on a system board, the version; `check-board.js` fails a difference. A supersystem or
   repository state board keeps the same file, its version `null`.

   Beside the stamp, the display build's wave S adds four blocks, each written by `apply-state.js` at the stamp (§10) and never by hand;
   a board stamped before them holds none until its next stamp, and every text in them is cut of a private repository's name before it is
   written (R-1195 (1. Files) [1195-T14], "Private repositories").

   **The public surface** (`surface`): on a board that draws a system with a published or unreleased artifact (its registry entry's, or
   an ancestor's, `published` version or `unreleased: true`, §7), every public top-level declaration of those systems at the stamped
   commit. `computed` names the commit it was read at and that it was read with git; `modules` each module that holds one (its
   explicit-API mode, its version, its ABI dump's raw lines, blank lines included, classes and members, or `null` with no dump); `types`
   every declaration, its functions and properties among them, the kind telling them apart, each with its system (the registry's longest
   matching path), its source set, its kind, modifiers, file and line, its page in the generated reference relative to the site root
   (Dokka's HTML layout: the module's project, the package, the name with each capital written "-" and its lower case, a classifier's
   `index.html` in its folder, a function's or property's `.html`; none where the package or the project is not known), its tier and
   where it was read, its supertypes, and what the dump says of it; `functions` the top-level functions and properties again, each with
   its place and whether the dump holds it; `referenceSite` the site root the board links to (§7); `taken` the seams of systems the board
   does not draw (public interfaces, abstract or open classes, not sealed) that a member of its systems takes, each with those members and
   its own tier. **A tier is only what the code marks**, never defaulted (R-131 (Stability tiers) [131-T3]), and `tierFrom` says where it was read:
   the KDoc's tier sentence (`sentence`: a bold "Stable Core", "Supported Extension" or "Experimental", with a qualifier in brackets,
   quoted verbatim to the end of its paragraph, with its line), else `@SupportedExtension` (`supported-extension`), else an opt-in marker
   the repository declares with `@RequiresOptIn` on the declaration (`opt-in`, "Experimental"), else a subclass gate,
   `@SubclassOptInRequired` (`subclass-gate`, "Experimental (subclass)" on a class, "(implement)" on an interface), each with the line of
   the annotation that marks it and no sentence quoted; a marker's own KDoc, which defines its tier, is no tier of the marker's; with
   none, the tier and `tierFrom` are `null`, which the board reads "? not marked". A declaration with no visibility modifier is public,
   as Kotlin has it, and Kotlin source is read so that a backticked name is one name, its braces, parentheses and quotes starting
   nothing. Where the module keeps an ABI dump, the dump says whether a declaration is in it, its nested classes and members, the classes
   that name it as a supertype and the members of other classes that take it or return it; where no dump covers a declaration (a module
   with no dump, a test fixture), its implementations and the members that take it are read from the source and marked so, and `inDump`
   is `null` ("not checked"), or `false` for a test fixture, which the dump never covers. **A surface that could not be read** is written
   in its error form, `computed: {sha, from: null, error}` with nothing else recorded, the reason as a board may say it (no path, no git
   output), and the board draws it as "not recorded". A board that draws no such system, or no public declaration, holds no `surface`.

   **Who reaches the system** (`consumers`), on a system board and a supersystem board: `computed` (`sha`, the stamped commit; `from`,
   what was read: "git", or "git and the sibling checkouts"), `checkedAt` (when the organization's checkouts were read, their own time
   base, said on the board beside the stamp), `inside` (the systems of this repository with a relationship into it in the C4 model, each
   `{slug, element, status, rel}`: the registry's slug or null, the DSL element, built or planned, the relationship's words quoted),
   `artifact` (its module's published artifact, `{module, coordinates, version, unreleased, visibility}`, or null where the module
   publishes nothing), `org` (each checkout of the organization's repositories on this machine, `{repo, sha, found}`, read at its own
   default branch; `found` the places it reaches the system: a build file naming the artifact's coordinates, an import of one of its
   public types, a class or object naming one as its supertype with the members it overrides), `outside` (the persons and software
   systems outside the repository with a relationship into it in the C4 model, `{kind, name, rel}`, and `repo`, its name, on a software
   system that is one of the organization's public repositories: an outside party still, drawn on the organization's Orbit, dashed, where
   no find stands for it) and `scanned` (`{read, noCheckout, noCheckoutPublic}`: how many of the organization's repositories were read
   and how many have no checkout on this machine, a private one counted in both and never named, the public ones with no checkout by
   name). A private repository is never named in it. Where it could not be read it is left out, and the board says the reach was not
   recorded. The repository state board, which embeds only its own state, records the **repository form** of the same block:
   `computed`, `checkedAt`, `scanned`, and `systems`, one row per system of the registry whose module publishes an artifact, `{slug,
   org, repos, inside, outside}`: how many repositories reach it (a private one counted), the public ones by name, and how many entries
   its own board's `inside` and `outside` hold. The two forms are told apart by the `systems` list.

   **The figures** (`figures`), on a system or supersystem board, read with git at the stamped commit for the systems the board draws:
   on a system board, the system and the entries under it drawn on its board; on a supersystem board, itself and every entry under it.
   Each file goes to its system by the registry's longest matching path. Each figure has one definition, and the board's Legend says it:
   `source` counts the Kotlin files of the main and test-fixture source sets and their raw lines, blank lines included; `types` counts the
   top-level types (classes, interfaces, objects, enums and annotation classes, but not a typealias), each `public` (no visibility
   modifier, as Kotlin has it, or `public`) or `internal` (`internal` or `private`), the public share public over the two together;
   `seams` counts the public top-level interfaces and abstract or open classes, none sealed and none in a test-fixture set: what a
   consumer may implement or subclass; `dump` is the ABI dump of each module holding that source, its raw lines, blank lines included, its
   classes and its members, summed over the modules, `null` with no dump; `tests` is `{classes, tests}`, the `@Test` annotations of the
   Kotlin files in a test source set (`test`, or a set named `…Test`) and the top-level classes that hold one, filled only where the
   registry's paths cover such files and `null` where they cover none. `computed` names the commit the figures were read at, and says
   they were read with git. Source and tests are read as the public surface reads Kotlin, so the public types and the seams agree with
   the surface. A board whose systems hold no Kotlin source or test file holds no `figures` and keeps its hand-written Tiles. The figures
   hold no path and no name. The repository state board holds the other form of `figures`, each system it draws side by side:
   `{computed, systems: [{slug, source, types, seams, dump, tests}]}`, each system that holds Kotlin listed once, in the registry's order,
   with its own five figures as defined above, its dump over the modules that hold its own source and its tests `null` where its own
   paths cover no test file. The two forms keep one block name and are told apart by the `systems` list; a system or supersystem board
   never holds the repository form, nor the repository state board the other.

   **The stamp history** (`figureStamps`, apart from the figures, on a system or supersystem board only) is a list of points, one per
   recorded stamp, oldest first, every one kept: each gives the stamp's commit and date and all five figures read at it, `{sha, date,
   source, types, seams, dump, tests}`. `apply-state.js` builds it at the stamp from the `state.json` that HEAD commits (the last stamp
   recorded), never from a stamp written since and not committed, so the same request twice writes the same history. It adds this stamp's
   point last and replaces a point already at this commit; at the Document step's state boards it also replaces a committed stamp of this
   same branch (a rebuild after a sync). When figures were recorded before and no history was, the history starts with a point at their
   own stamp; when no figures are read at a stamp, the history stays as recorded, with no point for that stamp. The board draws the change
   since the previous stamp, and the line over the stamps, only from the points up to the one at the figures' own commit, the figures
   standing for that point; a history with no point at the figures' commit draws nothing (§9 warns that it is behind).

   **The standard system's latest stable release** (`standardReleases`, the user's decisions of 2026-12-13 and 2026-12-17), on any state
   board that draws an intended adoption state (§7): `checkedAt`, when GitHub was read (said on the Adoption state card, as `consumers`
   says its own, §5), and `repos`, one entry per standard repository an intended record names, holding one entry per standard system
   read in it, by the record's `artifact`: `{tag}` (the tag of that system's latest stable release, §7; `null` where it has published
   none) or `{error}` (the reason it was not read, as a board may say it). A system board reads its own record's standard (a part its
   parent's), a supersystem or repository state board those of the records its Adoption state card draws (§5). `apply-state.js` reads it
   at every stamp, one listing of each standard repository's releases for the whole stamp;
   the same reading as the board held keeps its `checkedAt`, so the same stamp twice writes nothing. A board that draws no intended record
   holds none. Only the stamp writes it.

**Planned parts** are drawn from the data, never from a hand-written mark, so the data-only path (§10) can mark one built:

- On a system board, a structure node mapped to a DSL element through `MODEL.c4` (or carrying its own `part`), and a thread, flow
  node, lifeline or sequence step carrying `part: "<element id>"`, are planned while that element carries the `Planned` tag.
- On a supersystem or repository state board, an item with `sys` (a structure Box, a thread, a flow's end, a lifeline) is planned while the
  registry's entry for that system is `planned`, and one with `part` while its DSL element is; a dependency Arrow while either end is.
- A hand-written element about a planned part — a thread, a lifecycle step, a Guarantees Row — carries `data-part="<element id>"`, or
  on a supersystem or repository state board `data-part="sys:<slug>"`, and the renderer gives it the class `planned` while the data says so.
- A planned DSL element names, before `Planned`, the tag it takes once built (`"Internal,Planned"`): marking it built removes
  `Planned`.
- **Built or planned is the code's** (§7, §10): a system with code paths in the registry is built while one of them is present at the
  stamped commit; a part with code paths of its own (its entry's `partPaths`) likewise; a supersystem once every core subsystem is.
  `apply-state.js` writes what the code says, and `check-board.js` fails a board whose drawn status disagrees with it.
- A literal `kind: "planned"` or `planned: true` still draws an item that no data stands for. `check-board.js` fails a `part` or
  `data-part` that names no element of the board's DSL and no system of its registry (`PART UNKNOWN`).

Hand-written Panels (threads list, send-paths matrix, lifecycles Cards, the guarantee Cards,
the Context Cards) and the header (function sentence, version, as-is stamp, last amended)
complete the board. The template marks every placeholder with a `<!-- fill: … -->` comment (a board made before dashboards-skill/33
carries `<!-- presenter: … -->`, which names an internal role, R-1185 (4. Facts) [1185-T25]: the splice migrates it to `fill:`).

**Board links** (R-1186 (5. Context, roadmap, work) [1186-T7]). The script's `BOARDS` constant maps an issue's number to its plan
board, relative to the board (`{"38":"../../plans/38-handshake-empty-name/dashboard.html"}` on a system board,
`../plans/…` on the repository state board), for every issue the board names whose board is in the repository. The
presenter fills it from the folders on disk when it writes the board, as plain JSON on its one line (a
board-filled line, §9). The renderer links through it (`ilink(n)`: a lone `#n` opens the board when one
exists, else the GitHub issue; `pair(n, title)`: the number opens the GitHub issue, the title the
board). Hand-written HTML writes the number of a pair as a plain GitHub link and its title as
`<a data-board="N">title</a>`, and a lone `#n` as `<a data-issue="N">#N</a>`; `linkIssues()` resolves both
at load and leaves a title plain text while its issue has no board. Nobody writes a board's path
anywhere else on the board.
**The repository work board** (R-1186 (5. Context, roadmap, work) [1186-T8]): the script's `WORK_BOARD` line, a board-filled line like `BOARDS`, names the committed repository work board
relative to the board (`"committed"`, or `null` while `docs/plans/index.html` is not there; `check-board.js` fails a dead one) and the live
view's marker (`"live"`, `docs/plans/.live/index.js`). A hand-written `<a data-workboard>` opens the live view when its marker loads, else
the committed board, else stays plain text; the renderer adds a line for it to the Plans and documents Card when the board has none.
The header names the ref and short SHA the board reflects, drawn from `state.json` (above), and no issue: the last amendment is said in the
Context Panel; every count on the board is counted. Each Chip is a Tag, its label then its value,
`<span class="chip"><span class="ck">version</span> <b>2.0.0a</b></span>` (a bare value such as the platform gets its label,
"platform"); the template's CSS shows the intro (crumbs, title, function) on the left half of a wide screen and the Tags as Cards in
the right half beside it, and stacks them under 940 px (R-1187 (6. Boards are self-contained) [1187-T8], "The header"). A system board also carries its **visibility** as a Tag ("visibility public", "internal · org", "internal · repo", the registry's, §7) and, when the system is archived, a "status ⊟ archived" Tag (admin-team/dashboards-skill/35); and, where it records one, its **system type** as a Tag ("system type Traditional › Common › Networking", its path from the top, §7), drawn from state.json before the as-is stamp, never hand-written: `apply-state.js` copies `systemType`, `propertySheet` and `adoption` into state.json at the stamp, inherited values resolved, as it copies `colour`, and `check-board.js` fails a copy that differs from the registry (`STATE DISAGREES WITH REGISTRY`) or is out of its form (`STATE INVALID`). A board written before the labels keeps its
Chips, which the same CSS lays out alike, until the splice (§8) relabels them where their content says what they are (a version, the
as-is stamp, the C4 model, the systems count), removes an old "last amended by" Chip and reports any other for the presenter to label. The header also carries the **inspector Switch** and the
**theme Switch** (R-1187 (6. Boards are self-contained) [1187-T9], "The inspector Switch"; R-1182 (1. Colour coding) [1182-T26], Themes; R-10040 (Subtyped) [10040-T1], "Switch"), which the template's renderer adds right of the
breadcrumb, and the inspector its **Hide Button** right of its heading (R-1187 (6. Boards are self-contained) [1187-T10]), which the template's markup carries and the
renderer adds to an inspector drawn before it; the presenter writes nothing for them. A system, supersystem or repository state board has **no
live indicator**: it shows the code at a named commit and has no run to follow (R-1197 (3. Work in progress) [1197-T23],
"Live updates").

## 3. Tabs
{"name":"3. Tabs","code":"G-S-DB-S-T","id":1207}

**Order on the board:** function first (the Tabs), then the Guarantees Panel, then Context.

**The KPI Tiles** (the display build's wave S). Above the Tabs, a system or supersystem board shows its KPI Tiles: counted facts, each
with its basis in its sub-line. Where the board's `state.json` holds its `figures` (§2), the renderer draws the Tiles those figures give,
in one strip and in this order: **Source** (the files, their lines under), **Types** (the public top-level types, the internal ones
under, and a neutral StatBar of the public share with its words inside the Tile), **Seams**, **ABI dump** (its lines, its classes and
members under; "none", said as a gap, where the code keeps no dump) and **Tests** (the test classes, their tests under), the last only
where the registry's paths cover test files: with tests not counted there is no Tests Tile. Only a hand-written Tile under one of those
labels is taken over and hidden; every other hand-written Tile (Threads, Open issues, Contracts, any of the board's own) stays, after them
in the same strip. A one-line lede over the strip names the commit the figures were read at, and one Legend under the strip gives each
figure's one definition, in the words of §2, says where the other Tiles are written by hand, and, where the registry's paths cover no
test file, that the tests are not counted from the code. A board with no `figures`, or figures in no form, keeps its hand-written Tiles
as they stand. Nothing on the Tiles takes a status colour.

**The change since the previous stamp and the line over the stamps** (the display build's wave S). Each Tile the figures draw also
carries its change since the previous recorded stamp and a line over the recorded stamps (§2, "The stamp history"): the change states
each count the Tile states ("+1 file · +90 lines since <sha> · <date>", "no change since <sha>", "new since", "gone since"; on the first
recorded stamp "nothing to compare"); the line puts a point per recorded stamp, oldest first and evenly spaced, the current one hollow,
the Tile's large figure from zero at the foot, with no axis and no projection; the Legend under the strip keys both.

**Core Tabs.** Every board carries six — Structure, C4 model, Threads, Decision path, Sequence,
Lifecycles — each adapted to the board's level and named for what it shows (the example's
Decision path is its "Datagram path"). Repository and supersystem boards put a **Systems** Tab
first and adapt the six (the Systems Tab, admin-team/dashboards-skill/35: the systems grouped by visibility, far to near, each system with
parts a Panel holding its own Card and its parts' Cards, so a subsystem sits inside its supersystem, never beside it; an archived system
in an Archived group apart; planned Cards name their planning units with their issue boards, their planned placement, and a built Card its
version, the Maven Central latest and a new, unreleased one; the renderer the WebTools repository state board carried as a divergence, now
the template's; on the repository state board, after the Cards and the Cards' Legend, its systems side by side with their own
Legend, drawn from the repository form of its `figures` (§2): one Row per system in its system's colour, a Cell per figure (Source, Types, Seams, ABI dump, Tests), each with a neutral
bar as long as its share of the largest in its column and its count beside it, a figure the code does not give said in words ("no ABI
dump", "not counted"), a lede naming the commit the figures were read at, and a Legend giving each figure's definition and what its bar
measures; it scrolls inside itself when narrow, and no stamp history goes with it): Structure shows how the systems compose and depend on each other;
Threads the threads and processes across systems; Decision path a cross-system decision, such as
which module a consumer picks; Sequence a cross-system interaction; Lifecycles the lifecycles
that span systems, such as source to release.

The tablist takes Left and Right, Home and End, with one Tab in the Tab order (a roving tabindex). A Tab's lede is one short line, and only for what its graphic and Legend do not show (R-1183 (2. Legends) [1183-T10]):
what to click, a fact the picture cannot carry. On a wide desktop the board uses most of the window
(R-1187 (6. Boards are self-contained) [1187-T11]): the inspector widens to 360 px, the Guarantees run five to a row, and a diagram
drawn to a fixed aspect (Structure, the decision path, the sequence) grows to at most 1280 px wide; the
C4 canvas, the thread columns, the lifecycle Cards and the Context take the rest. The inspector stays
beside every Tab and scrolls inside itself when its entry is taller than the window.

**The public-surface Tab** (the display build's wave S; its label "API & seams", from the template's labels block). A system board, a
supersystem board and the repository state board carry one more Tab, after the core Tabs, added by the renderer when the board's state
block holds a surface (`state.json` `surface`, §2) that a display on it can draw; no surface, no Tab, and no board declares it, so the
splice brings it onto every board made from the template. It replaces the optional Extension points Tab (below); the Extension points
guarantee Card stays (§5). On a system board and a supersystem board it draws, from the surface alone, with at least one public
declaration:

- **a line of counts**, each count a filter Chip (pressed, only its Rows show in the table and the seams that do not match fade; pressed
  again, it lets go), beside the plain facts (types and top-level functions, a tier sentence on n of N declarations, the ABI dump's file
  and lines or "not checked: no ABI dump", explicit-API mode on or off);
- **the seams** (an interface, or an abstract or open class, not sealed), one Row each: its supplied implementations at its left, each
  pointing into it with a hollow-headed Arrow, more than three nested leaves folded into one Chip that a click or Enter unfolds; its Card
  in the middle with two neutral tier Badges ("call · …", "implement · …" or "subclass · …", §5) and its opt-in marker under them; the
  members it is passed to at its right with filled Arrows; for an abstract or open class the members a subclass overrides, dot-ended;
  what the build does not check in a gap line under the Card; after them, the seams of other systems that its members take, each a grey
  Card owned elsewhere with the members here that take it;
- **then the table**: every public top-level declaration, one Row each, grouped (seams, supplied implementations, values and
  configuration, closed sets, markers, top-level functions and properties, test fixtures, told by their source set), its columns the
  kind, the call tier, the extend tier, the opt-in marker, whether the ABI dump holds it ("✓ in the dump", "source only", "not checked")
  and its page in the generated reference, as a path relative to the reference's root.

A tier read from a marker the code carries (an opt-in marker, a subclass gate, `@SupportedExtension`) rather than a KDoc sentence is
marked in its Cell and named in the inspector; an opt-in marker makes every use Experimental, a subclass gate and `@SupportedExtension`
speak of extending only. Under 760 px the seams stack as Cards and each Row becomes a Card with labelled lines. A Row, a seam's Card or a
Chip opens it in the inspector: the type's tier sentence quoted with its markup drawn and its `file:line` at the stamp, or the marker it
was read from, its marker, what the dump holds of it, its implementations with where each was read, the members that take it and that
return it, the members a subclass overrides, what is not checked, its reference page, and a Button that shows it on the component map;
choosing a component on the component map lists, in its entry, the public types it holds, each a Button opening it on this Tab (the hook into
the component map's entry, R-1184 (3. A board is a template plus data) [1184-T7], "The displays block"). On a supersystem board the seams stand by part, in registry order, each part named, and the
table has each type's part. Where the surface records the API reference's root (`referenceSite`, §7: the system's, else its parent's,
else the repository's), one Chip links it; nothing links a page inside the reference, whose path the table gives under that root. A
surface the stamp could not read is drawn as one line, "not recorded at <sha>: <error>", the Tab shown.

**The public surface rolled up** (the display build's wave S). Before the seams and the table, the same Tab carries the surface rolled
up, drawn from the state block's surface alone and, on the repository state board, from its consumers and figures blocks in their
repository form (§2). On a **supersystem board**: one Row per part, every system under it in registry order (the supersystem's own
declarations that no part holds in a Row before them, a system the registry places elsewhere that holds one in a Row after them), each
told apart by its name: its public types counted apart from its top-level functions and properties, each counted by kind in its
inspector entry; its seams (an interface, or an abstract or open class, not sealed, not a test fixture) and how many an opt-in gates to
extend; its sealed types; how many of its declarations the ABI dump holds and how many are source only, or "not checked: no ABI dump";
its tiers marked, n of N; and the parts whose seams its members take, each with how many members, a system the board does not draw
marked "outside". Under the Rows, the seams one part owns that another part's members take, and only seams: the owning parts at the
left, the taking parts at the right, one Arrow per pair from the owning part to the taking part, its width and its number the members
that take them, a member taking two seams of one part counted once; with none, one line says so. A part chosen marks every seam of it,
and an Arrow chosen its seams and the members that take them, in the seams and the table below, through the keys that display gives
them (`api.key`; with it absent, only the part's or the Arrow's own marks); the inspector gives the part's or the pair's entry, each seam
with the members that take it and where each was read. A system board draws no rollup: it draws one system. On the **repository state
board** this is the Tab's one display, and the board takes the Tab only from it, where its surface holds a module or a surface the stamp
could not read: one Row per published module (each module of the surface, and a top-level system with a published or unreleased
artifact that no module holds): its audience (the registry's visibility, its Chip), its version (the registry's) and the Maven Central
latest the registry records, or "Central latest not read" while it records none (no board script reads the network), "unreleased" where
it says so; its public types apart from its functions; its seams and how many are gated; its tiers marked, n of N; explicit-API mode
("✓ on", "✕ off"); its ABI dump ("✓ n lines", raw lines, or "✕ none", in bold for a public module); and the repositories of the
organization found using it, from the consumers block's repository form, the public ones by name, a private one counted and never named
("at least n" where several of its systems were scanned), "none found", or "not scanned"; the scan's time base said in the Legend. A
system with no public declaration reads "no public surface" across its Row, never a zero; a planned part's Row is dashed and reads
"planned: nothing built yet"; an archived one is solid, faded and neutral with its ⊟ archived Tag. Under 760 px each Row is a Card with
labelled lines and the Arrows a list of Buttons. A surface the stamp could not read is said once: on a supersystem board by the seams'
display, on the repository state board by this one, "not recorded at <sha>: <error>", the Tab shown.

**The reach Tab** (the display build's wave S; its label "Reach", from the template's labels block). A system board and a supersystem
board carry one more Tab, after the core Tabs, added by the renderer when the board's state block records who reaches the system in a
system's form (`state.json` `consumers`, §2); no block, no Tab, and no board declares it, so the splice brings it onto every board made
from the template. It draws, from the block alone, four Orbits round the system, near to far: the systems of this repository with a
relationship into it in the C4 model; its published artifact, with its audience; the organization's repositories whose code reaches it
(a build file naming its artifact, an import of one of its public types, a class naming one as its supertype), and those the C4 model
names as a party outside the repository, which stand on the organization's Orbit, dashed, "named in the C4 model", where no find stands
for them; then, labelled "external", the persons and systems outside the organization the C4 model names. Each party is one entry Chip,
numbered as its line in the list beside, in the neutral inks (a system board has no system slots), with its state in words (built or
planned, released or unreleased, found in code, named in the C4 model) and its locality as a neutral-ramp Badge, the dependency ramp's
words (⌂ repo, ◇ org, ↗ external; R-1182 (1. Colour coding) [1182-T32], "Dependencies"); the artifact carries its audience instead, a Tag on the visibility
ramp (a system's visibility is a Tag wherever a board draws it). Only a planned party is dashed: a planned system, or a repository the
C4 model names whose code shows no use. Each line quotes the relationship's words or the find in its form (a build file's line, an
`import`, a class and the members it overrides), with its `file:line`, and names where it was read: the C4 model, the build files and
the registry, at the board's stamp; a repository's code at its own commit, its default branch. Over the Orbits one line says the time
base: the stamp the C4 model and the build files were read at; how many of the organization's repositories were read and how many have
no checkout on this machine ("n read, m with no checkout here"), the public ones by name and the rest counted, a private repository
never named; that each was read at its own default branch, when, not at this stamp; and the ones read where no use was found. An Orbit
with no party says so on its arc and in the list; a part the stamp did not record says "not recorded". More parties than an Orbit holds
stagger on two radii. Under 900 px the list stands under the Orbits. A Chip or a line opens the party in the inspector: its Orbit and
number, its state and locality, each relationship with its C4 element, or every find in its form with its time base, or the artifact's
coordinates, version and audience. The repository state board does not draw it: its module table reads the block's repository form.

Where a display of these Tabs draws nothing, it gives the Tab no default text in the inspector; another display marks the same elements
through that display's own keys (its `api.key`), never a copy of their form.

**Optional Tabs.** Add one after the core Tabs wherever content for it exists, on any board.
Candidates:

- **Dependencies** — the module and artifact graph, `api` vs `implementation`, coordinates and
  versions, third-party libraries.
- **Runtime** — threads, child processes, sockets and ports, and who opens and closes each.
- **Build & release** — source → build → tests by set → sign and publish → Maven Central, with
  each module's version.
- **Choose-a-module path** — the consumer's decision tree for which artifact to depend on.
- **Trust boundaries** — where untrusted input enters and what checks it.
- **Failure model** — how failures reach a consumer, and what retries.
- **Test sets** — test classes per module per named test set.
- **Wire & stored formats** — what crosses a boundary or persists, and its layout.
- **Environment** — what the host must provide: the JDK floor, browsers, ports, network.

Others at the presenter's discretion. There is no optional Extension points Tab any more: the public-surface Tab draws the
public seams from the data on every board with a surface (above). Failure model and Test sets are also
guarantee Cards: the guarantee Card is the summary and always stays; the Tab is for content that
needs a diagram the summary cannot hold. The Extension points guarantee Card stays the summary of what the public-surface Tab draws. Optional Tabs have no scaffold — build them from the
core Tabs' renderers and CSS.

## 4. Each Tab's colour plan
{"name":"4. Each Tab's colour plan","code":"G-S-DB-S-CP","id":1208}

R-1182 (1. Colour coding) [1182-T27] and R-1183 (2. Legends) [1183-T11] set the rule (one colour per system, status colours with glyph and word,
dashed = planned, a Legend on every Tab). The groupings the system templates use:

| Tab | System board | Repository / supersystem board |
|---|---|---|
| Systems | — | grouped by **visibility** (§7: public, internal · org, internal · repo, unset; an Archived group apart), each group headed by its visibility Chip, a neutral ramp near to far with its Legend; or, through the Tab's **group by** switch ("group by system type", shown once any system records a type; the user's decision of 2026-12-13), by **system type**, nested along the type tree (the user's decision of 2026-12-13): a system under its own type's heading, that heading inside its direct supertype's group, and so on up to Traditional or Novel, every level drawn and a type with no system under it left out, at each level the systems of that type itself before its subtypes in the tree's order, a nested group indented and ruled at the left, each heading the type's name and path and the count of the systems under it, its subtypes' included; a part with its top-level system, a system with no type last, the choice held for the page only; each Card in its system's colour; built solid, planned a dashed outline, archived a solid faded Card with its ⊟ archived Tag; a system's parts inside its Panel |
| Structure | side (hue) × public / internal (fill) | the system; nesting is composition |
| C4 model | element kind from the DSL `styles`, incl. External and Planned | the same |
| Threads | the owning side | the owning system |
| Decision path | an end's `status`, else the outcome level it lands on | the system an end lands on, else its `status`, else the level |
| Sequence | the lifeline's owner: a side, the consumer, outside | the owning system, the consumer, outside |
| Lifecycles | phase: start · run · stop | phase, named for the lifecycle (build · verify · release) |
| the public-surface Tab | a type's Row, Chip and Card in the side of the component that holds it on the component map (`MODEL.structure`: the smallest component whose files list its file, else the one titled with its name), grey on none; tiers never coloured | its part's colour (its supersystem's slot, so every part the same), the parts told apart by name; a part's Row and its Cards on either side of the Arrows likewise, told apart by name; on the repository state board a module's Row in its system's slot, an archived one neutral; counts, tiers and the Arrows never coloured |
| the reach Tab | neutral: each party in the ink, dashed and faded only when planned; locality a neutral ramp, near to far (⌂ repo, ◇ org, ↗ external); the artifact's audience a Tag on the visibility ramp | the same: neutral, whatever the parts' colours |

- The C4 Tab's Legend is `.c4-legend`; every other Tab's is `.legend`.
- On a system board the groups are the hue slots `--server`, `--client` and `--wire` (slots 1 to 3
  of the shared palette); name them in `MODEL.sides` and the Structure Legend.
- On a supersystem or repository state board each top-level system takes a slot `--sys-1` … `--sys-12`
  in registry order (`sysColour(slug)`: a top-level system is one whose parent is not itself a
  system on the board; a child takes the slot of the highest live system on its parent chain; an archived system holds
  no slot and is drawn neutral; a live system keeps its place's slot, archived places still counted;
  a freed slot goes to the next system with none, and with none free a system is drawn neutral; a
  thirteenth live top-level system with none free is drawn neutral too: re-parent it or add a slot;
  `palette.js` `colourSlots()`), and every hand-written element about a system carries `data-sys="<slug>"` so
  `paintSystems()` colours it. The issue boards use the same slots (R-19 (Issue boards — the ruleset) [19-T3]), so a system
  has one colour on both sets.
- The slots' values are the shared palette's (R-1182 (1. Colour coding) [1182-T28], `scripts/palette.js`), and no
  system colour falls in a status spectrum: no green, yellow, orange, amber, red or pink, since the
  status tokens carry outcomes (the Decision path's ends) and compatibility. A board never redefines
  a slot.
- Further tokens on `:root`: the ordinal phase ramp `--ph-1` … `--ph-3` (classes `.ph1` …
  `.ph3`), used by Lifecycles. A single series (the test-class Bars) is neutral ink, not a hue.
- Nothing built is drawn dashed, and a dash means planned and nothing else (R-1182 (1. Colour coding) [1182-T29]):
  standalone is dotted, a lazily started thread an outlined Pill, the DSL's `Internal` style solid,
  and the diagram furniture solid — the sequence's and the C4 dynamic view's lifelines faint and
  solid, a return message a thin solid line told by its open arrowhead, the C4 boundary frame a
  faint solid outline. A planned lifeline, message, relationship or element is dashed on every view,
  the C4 dynamic view's included. `check-board.js` fails any other dash (§9).
- A planned system appears on supersystem and repository state boards only, dashed and faded, never with a board of its own; it names no issue
  above the Context Panel: its Systems Card links its issue board by name ("its plan") where one exists, and the issue that plans it is
  on the Context's roadmap. It gets a board when its implementing issue lands.
- A supersystem's subsystems are marked **core** (the greater system cannot exist without it) or **optional** on the Systems Tab, with
  their Legend entries, as the registry's `core` says (§7); one not classified yet says so.

## 5. Guarantees
{"name":"5. Guarantees","code":"G-S-DB-S-G","id":1209}

Every board carries a Guarantees Panel (`.guarantees`) below the Tab stage and above Context. It is
always visible, whatever Tab is open, and is never a Tab. It holds named guarantee Cards, each a
compact titled Card (`.guarantee-card`) of three to five short lines read from the code, its KDoc and
its build. The seven standard ones:

- **Failure model** — how failures reach a consumer (e.g. `kotlin.Result`), what the system
  retries itself and what it surfaces.
- **Extension points** — the public seams with their stability tier (Stable Core / Supported
  Extension / Experimental) and opt-in marker. A seam's tier is two: for calling and for implementing or subclassing, drawn as two
  neutral tier Badges ("call · Stable Core", "implement · Experimental", "subclass · …"), the form the issue boards' API changes Cards
  take (R-10094 (Consequences) [10094-T6], "The two tiers of an API entry"). A tier is only what the code marks: no tier sentence reads "? not
  marked", never Stable Core by default; a sentence qualified "(implement)" or "(subclass)" that says nothing of calling reads "call · ?
  not stated"; a type nothing can implement (a final class, an object, a sealed type, an enum) reads `closed` for its second tier. The
  Card is the summary of what the public-surface Tab draws (§3).
- **Test sets** — test classes per named test set, read from the package layout and labelled
  by the set's name, never a number ("gating", "component", "integration", "deterministic",
  "e2e", "nonfunctional", "uat"; R-1185 (4. Facts) [1185-T26]); name the test report,
  `build/reports/tests/index.html`, where one exists, as plain text: a build output, never committed, so never a link on a state
  board, which has no live view (admin-team/dashboards-skill/35; an issue board links its copy in the live view, R-1197 (3. Work in progress) [1197-T24]).
- **Compatibility & versioning** — the current version; how versions move (a trailing letter for
  a bug fix, the third number for an addition); what is checked (an ABI dump where one exists);
  the deprecation policy (deprecate, don't break — or "legacy: may break freely" where that
  applies).
- **Thread safety** — which public types are safe to share across threads or coroutines, and
  which are confined.
- **Resources to close** — what a consumer must close or stop, and what leaks if they don't.
- **On your classpath** — the `api` dependencies a consumer inherits.

Add a guarantee Card where the system has another guarantee worth stating. A fact that cannot be
established is said in the Card as a gap (`.gap`). Under the Cards stands the Guarantees' Legend, generated from what they draw (the
system swatches, a planned Card, Row, item or Badge dashed and faded, its dash in the muted neutral, a gap, the test-set Bars' one neutral series, a tier Badge): nothing hand-written. On repository and supersystem boards each
guarantee Card covers every system, one Row each (`.gtbl`, the system's swatch first); a planned system's
Row is tied to it (`data-part="sys:<slug>"`), dashed while the registry says planned, and says only that nothing is built yet; an
archived system's Row, tied the same way, is solid and faded with its ⊟ archived Tag (admin-team/dashboards-skill/35), and states what
its last release still guarantees.

**The system type's cards** (§7). A system board draws, from state.json, the **property sheet** of a type that has one (in this slice,
Networking), headed by the type's name, each **property** by its name (Data Format, API Style, Protocol; never its registry key) with its
value or a gap; and, on a system of a Traditional type, the **Adoption state** card: the state's glyph and word, the standard system
(its artifact, then its version where one is recorded, §7), on an intended or delinquent one what it was worked out from (the standard
system's latest stable release as the stamp read it, "the standard has published no stable release", or a gap where the stamp did not read
it or its tag names no version, §7), then the justification of a declined one or the additions of an augmented one, each with its
augmentation class's neutral Badge, a planned one dashed, its ref a link where the standard records it; and at the card's foot, where it
drew an intended or delinquent record whose release the stamp read, when the stamp read it ("the standard's latest stable release read
<time>", the `checkedAt` of §2, as the consumers reading says its own; the user's decision of 2026-12-17). The glyphs are in the neutral ramp, never a status glyph: standard ≡,
augmented ≡+, declined ⊘, unstandardized ∅, intended →≡, and delinquent ≢ (worked out from the standard system's latest stable release, §7), which alone is marked in the warning colour (the user's
decision of 2026-12-13). A system, a supersystem included, has one type and so adopts one standard (the user's decision of 2026-12-13):
once any system records a type, a supersystem board draws the Adoption state card with its own single state, as a system board does,
where its type is Traditional (one with none recorded a gap), then a list, "subsystems with an adoption state of their own", of only the
live subsystems under it, at any depth, that record an adoption state of their own; the repository state board, which is not a system,
lists the live systems that record one, and where none does but a system of a Traditional type is drawn, says so as a gap. A part that
only takes its parent's state is not listed, nor a Novel system, which has none, nor an archived one; the card is drawn only with
something in it, and the standard systems' latest stable releases are read for exactly what it draws (`systemtypes.js` `adoptionRows()`, the template's
`stAdoptionRows()`, held alike). Before it the board draws the property sheet
of each type that has one, one Row for each system of that type only: unlike the other Cards, which give every system a Row. The
Guarantees' Legend names the states drawn and the augmentation class Badge. All of it is drawn by the template's script; nothing is
hand-written.

## 6. Context on a system board
{"name":"6. Context on a system board","code":"G-S-DB-S-C","id":1210}

R-1186 (5. Context, roadmap, work) [1186-T9] sets the section (headed exactly **Context**). On system boards its Cards are:

- **Roadmap** — each roadmap item with the issues mapped to it, each issue with its number,
  title, quoted verbatim, and state, open or closed (the tracker's reason for a closed issue is the issue boards' and the repository work board's: a type divergence,
  R-1188 (7. Divergence) [1188-T1]), never its grade (R-1185 (4. Facts) [1185-T27]: a title that names one is a defect in the issue, quoted as it stands and
  flagged by `check-board.js`, `ISSUE TITLE NAMES A GRADE: #n`, never reworded or elided); the number opens the GitHub issue and
  the title the issue's board where one exists (R-1186 (5. Context, roadmap, work) [1186-T10]; the title written
  `<a data-board="N">`, §2 "Board links"); no GitHub ↗. A tracking issue shows its chain, written `<span class="chainprog"
  data-landed="n" data-total="m">` holding one `<span data-unit="done|current|todo">` per unit in landing order with the unit's name (its
  tracking board's Row name; landed, in progress or to come; units dropped, deferred or left for later out of it, as they are out of m),
  from its tracking board: the renderer draws "chain n of m landed" in the item and, on a line of its own under it, a **StepBar**
  (dashboards-skill/54; R-1116 (2. Specific elements) [1116-T5], StepBar; R-1197 (3. Work in progress) [1197-T25], "The strip is a StepBar"), one chevron per unit with its name inside,
  done solid, current bold, to come dashed, unmarked (a state board draws no work in progress); a chain written before the names
  (`data-landed` and `data-total` alone) is drawn with its units numbered until the next state-boards job writes them. The last
  amendment, drawn from `state.json`, opens the section as the same pair ("last amended by #n title"). A roadmap item is a tracking issue with its sub-issues,
  or an entry in a roadmap document the repository keeps, with the issues it names. On a system
  board, list the items that claim an issue touching the system, those issues under them, and how
  many of the item's issues touch other systems.
- **Unscheduled issues** — only the open issues that no roadmap item claims (on a system board,
  those touching the system).
- **Plans and documents** — the plans that shaped the system and its reference documents. The
  issue boards (`docs/plans/<issue>-<slug>/dashboard.html`) that amended the system are linked
  here, and the repository work board (`<a data-workboard>`, live first, §2).

Date both issue lists. A bug Badge is neutral, told by its ▲ and its word. Under the Cards stands the Context's Legend, generated
from what they draw (the system Badges, the issue's state, the bug Badge, a planned Badge, the chain StepBar's states).

## 7. The registry
{"name":"7. The registry","code":"G-S-DB-S-R","id":1211}

`systems.json` lists every system and supersystem: `slug`, `name`, `kind`
(`system` | `supersystem` | `repo`), `parent`, `status` (`built` | `planned` | `archived`: a system no longer developed, its code still in
the tree, admin-team/dashboards-skill/35), `visibility` (on every system and supersystem: `public`, consumed by another organization;
`internal-org`, consumed only by other repositories of the same GitHub organization; `internal-repo`, consumed only inside the repository;
a part, a subsystem among them, takes its parent system's where it records none; the user's decision, recorded by the presenter at the
repository's next `state-boards` stage; a system with none yet stands in an "unset" group on the Systems Tab and `check-board.js` warns,
`VISIBILITY UNSET`, an archived one excepted; admin-team/dashboards-skill/35), `function`, `paths`,
`version`, `core` (on a subsystem of a supersystem: `true` where the greater system cannot exist without it, `false` where it is
optional or additive; from the parent's architecture, its decomposition, recorded by the presenter at `architecture-signed-off` or the
Document step's state boards; never guessed), `partPaths` (`{"<element id>": ["<code path>", …]}`: a part of the system's board with code paths of its
own), `asIs {ref, sha, date}`, `lastAmended {issue, sha}`, `board` (the system's board, relative to `docs/dashboards/`; a registry written before
dashboards-skill/33 says `page`, which every script and template reads alike: rename it at the Document step's state boards, where every state
board is spliced onto the template that reads `board`), `dsl`, and for a planned system `plannedBy {issue, architecture}` (and `units`, each
with its `subIssue`) and `c4`, a map from each DSL that draws it (its path under `docs/dashboards/`) to its element there,
`{"workspace.dsl": "repo.gamma"}`, which `apply-state.js` marks with it; `published` (the version of the system's artifact on Maven
Central, or `null`) and `unreleased` (`true` for an artifact built and not yet published), which a part, a subsystem among them, takes
from its parent where it records neither: a system with either has a published or unreleased artifact, and its board records its public
surface (§2); and `referenceSite`, the API reference's published root, an absolute `https://` URL ending in `/`, which the presenter
writes from the link the repository's README commits to its reference site: on the repository's entry, and on a system's entry only where
that module publishes a reference of its own (the system's then wins, and a part takes its parent's); absent or `null` where no site
root is committed, and then no link is drawn. `check-board.js` fails a malformed one (`REGISTRY INVALID`, §9). The supersystem and repository state boards embed a verbatim
copy (`node scripts/embed.js systems.json index.html systems`).

**System type and adoption state** (the user's decisions of 2026-12-13). The terms are R-151 (Systems — the system types and the
adoption state) [151-T3]; the record is R-1341 (The system type and adoption state of each system) [1341-T2], and the principle R-10184 (Adopt the standard system) [10184-T1]. Three
fields, apart from `kind`, which they do not replace; a part takes its parent system's where it records none, as `visibility`; the
repository's own entry records none of them. The tree, its property sheets with their properties' names, the states and the augmentation
classes are `scripts/systemtypes.js`'s, and the two state templates carry the same values in one block (`verify/cases-system-types.js`
holds them equal):
- `systemType`: one node of the tree, any node, not only a leaf: `traditional` (Traditional), `novel` (Novel), `meta` (Meta, under
  Traditional), `build`, `failure`, `logging`, `testing` (under Meta), `primitive` and `common` (under Traditional), `networking`
  (Networking, under Common). A board draws it as its path from the top ("Traditional › Common › Networking").
- `propertySheet`, the system's property sheet: `{key: value}`, only the properties its type's property sheet lists, each a non-empty
  string. In this slice only Networking has a property sheet: **Data Format** (`dataFormat`), **API Style** (`apiStyle`) and
  **Protocol** (`protocol`); a board and a message name each property by its term, its key at most beside it.
- `adoption`: only on a system whose type falls under Traditional: `state`, one of `standard`, `augmented`, `declined`,
  `unstandardized`, `intended`; `standard` `{repo: "owner/repo", artifact, version}`, on every state but `unstandardized`, where it is
  absent: `artifact` names the standard system within its repository, as its release tags carry it before the version
  (`<artifact>-<version>`, `webtools-udp` for `webtools-udp-2.0.1a`; the user's decision of 2026-12-17), and `version` is optional on
  `intended` (the user's decision of 2026-12-17) and required on every other state;
  `justification` on `declined` and only there; `additions`, non-empty, on `augmented` and only there, each `{what,
  augmentationClass, ref?}`, its `augmentationClass` one of `unconsidered`, `planned`, `partial`, `excluded` (where the standard
  system stands on that addition, not where the repository's own code does), its `ref` required on `planned` (the standard's issue or
  plan) and on `excluded` (where the exclusion is recorded). **delinquent** is never recorded: the board works it out, a recorded
  `intended` whose standard system's **latest stable release**, read from GitHub at each stamp (`state.json` `standardReleases`, §2; the
  user's decisions of 2026-12-13 and 2026-12-17), is at 1.0 or above, and draws it in place of intended. A **stable release** is a
  published GitHub release that is no draft and no pre-release; the standard system's are those whose tag names it, `<artifact>-<version>`
  (a `v` before the version taken, the artifact matched whatever its case), and the latest is the one published last. A bare
  `<version>` or `v<version>` tag, which a repository with one version for all its modules gives each release, names every system in
  that repository, so it counts for each artifact the record may name there. The repository's other systems' releases count for none:
  `webtools-udp-2.0.1a` is no release of `webtools-http`. At 1.0 or above is the version the tag names at 1.0 or above with no
  pre-release suffix, a trailing letter being a bug fix (the organization's versioning, `1.5.2a`): `1.0`, `v1.2.0`, `2.0.1a` and
  `2.0.0+build.7` are, any 0.x, `1.0.0-SNAPSHOT` and `1.0.0-rc.1` are not, and a system that has published no stable release is below
  1.0. Where the stamp did not read it (GitHub could not be read, the standard repository could not be, a board stamped before this rule,
  a record that names no artifact) or the tag names no version, the board draws the recorded intended with a gap saying so, never
  delinquent on a guess, and `check-board.js` warns (`STANDARD RELEASE NOT READ`, §9) until a stamp reads it. The version a record
  names (`standard.version`) decides nothing about delinquent: on standard, augmented and declined it is the standard's version the
  repository uses or declines, and on intended, where it may be left out, the one the record was made against; each board draws it
  beside the standard as recorded.
The names these fields had before the user's decision of 2026-12-13 (`systemTypeFacts`, an addition's `classifier`, the properties
`format` and `api`) are refused (`REGISTRY INVALID`, `STATE INVALID`), never read in place of the new ones.
No repository's registry is filled by this rule: a system's type and state are recorded by later board work, from the repository's facts.

**Status is the code's.** A system's `status` is derived from the system itself: built while one of its `paths` (relative to the
repository root) is present in the tree at the stamped commit, planned while none is; a system with no `paths` keeps the status it has
(a planned system's paths are recorded when its architecture names them). A `partPaths` element is built, and loses its `Planned` tag,
the same way. A **supersystem** is built when every one of its **core** subsystems is built, planned otherwise; its optional ones do not
count; while a subsystem is not classified (`core` unset), or none is core, the code decides nothing for it and `apply-state.js` asks the
presenter (`enrich: yes`). There is no partly built state: its board draws each subsystem solid or dashed by that subsystem's own status.
**Archived is the user's**: an `archived` system keeps that status whatever its code paths say (the code decides only between built and
planned), counts as built for its supersystem's rule, and its board keeps its last stamp; `check-board.js` fails a status or a visibility
outside these values, or a system type, its property sheet or an adoption record out of their form (`REGISTRY INVALID`). Its order sets the colour slots
for both sets of boards, an archived system's place still counted though it holds no slot (R-1182 (1. Colour coding) [1182-T30]): reordering it recolours every system board and every issue board, so
append rather than reorder.

## 8. Workflow
{"name":"8. Workflow","code":"G-S-DB-S-W","id":1212}

1. Identify the system from the plan or architecture and the diff; add it to the registry if new.
   When the system is genuinely unclear, stop: `BLOCKED — system unresolved`, with the
   candidates.
2. Copy `../templates/state/system.html` to `docs/dashboards/<slug>/index.html` (or start from the
   repository's `_template/`, or the existing board on an update) and write `workspace.dsl`. An existing board is first brought onto the
   current template with `node scripts/splice.js <board>` (the Document step's state-boards stage does it for every state board it touches, and the
   repository state board and the supersystem boards): read its report, settle any conflict it names, fill any new board-filled line it names.
   The splice merges from the template versions `verify/verified.json` records; their text is cached in `verify/history/`, which
   is local and kept out of the `.github` mirror. A version missing from the cache is rebuilt on demand (`scripts/history.js`)
   from the git history of `SpartanLaboratories/claude-global` at `skills/dashboards/<template path>`, then of the mirror at
   `claude/skills/dashboards/<template path>`, and for a version still missing at the path its cached copy once had there,
   `claude/skills/dashboards/verify/history/<its file>` (a repository not made yet, or still empty, is passed over), from a local
   clone of either given with `--history-repo <path>`, else through `gh api`, matched by its recorded LF-normalised sha256 and
   written back into the cache.
   A version nothing matches is a `WARNING` in the report (say so in yours); with none left to read, the splice is two-way, the
   board against the current template alone, so check the parts it replaced.
   **Go off the template** (R-1184 (3. A board is a template plus data) [1184-T5]): change only what the facts require — the DSL, the
   `MODEL`, the hand-written Panels, the header — and leave the template's CSS, Tab set and
   renderer script as they are. Anything beyond that (an optional Tab, a removed core Tab, a
   change to the renderer or CSS) is a divergence: how it is declared and recorded is the presenter's rule
   (R-1179 (Diverging, checking, fixing) [1179-T10], "Divergence").
3. Fill the DSL, then the `MODEL`, then the hand-written Panels and header, from the code and the
   architecture documents, and `state.json` with the stamp (`written.sha` the commit you read). Tie every planned part to its data
   (§2, "Planned parts"). Re-embed the DSL and the state.
   The footer stays the template's one line, "Corresponds to `workspace.dsl`. Code is
   authoritative on any conflict." (a supersystem or repository state board: `docs/dashboards/systems.json`
   and `workspace.dsl`); no baseline, stamp or "maintained by" clause (R-1184 (3. A board is a template plus data) [1184-T6]).
4. Set each Tab's colour plan and Legend (§4).
5. Fill the guarantee Cards from the code: the `Result` and exception types and what retries;
   the public open and abstract types and interfaces, with their tier and opt-in markers; the
   test classes per `testing.<set>` package and the test report, `build/reports/tests/index.html`, named as plain text where
   present (§5); the version, what the build checks and the deprecation policy; the KDoc's thread
   contracts; the `stop` / `close` members and what they free; the `api` dependencies from the
   build file or the published POM.
6. Map the Context: the open issues (`gh issue list --state open`); for each tracking issue its
   sub-issues (the GraphQL `subIssues` and `parent` fields, read with `gh api graphql`: `gh issue view --json` does not offer them); the repository's roadmap document,
   if it keeps one. Each issue a roadmap item claims goes under that item; the open issues no
   item claims are the unscheduled ones. Link the issue boards that amended the system. Fill `BOARDS`
   with every issue the board names whose `docs/plans/…/dashboard.html` exists in the tree (§2, "Board
   links").
7. Add an optional Tab wherever content for one exists (a declared divergence, step 2).
8. Update the parents: the system's Card and its place on every Tab of the supersystem and
   repository state boards, their Guarantees Rows and registry copies; the supersystem DSL if an
   inter-system relationship changed.
9. Check (§9) with `--auto`, look once at the screenshots it took (a diverging board's), fix.
10. Report the paths, the as-is stamp, the divergences (with the argument for any removal) and
    the gaps; the admin team commits the files.

## 9. Checks
{"name":"9. Checks","code":"G-S-DB-S-CH","id":1213}

```
node scripts/check-board.js docs/dashboards/<slug>/index.html --auto [--out <dir>]
node scripts/embed.js docs/dashboards/<slug>/workspace.dsl docs/dashboards/<slug>/index.html dsl --check
node scripts/embed.js docs/dashboards/systems.json docs/dashboards/index.html systems --check
node scripts/embed.js docs/dashboards/<slug>/state.json docs/dashboards/<slug>/index.html state --check
node scripts/check-board.js docs/dashboards/<slug>/index.html --auto --no-browser
node scripts/check-board.js docs/dashboards/<slug>/index.html [--tab t-c4] [--out <dir>] [--theme dark] [--width 520] [--frame 390]
```

**`--auto` is the usual mode** (R-1189 (8. Checks) [1189-T6]). The template is verified once, in the skill,
by `verify/verify-templates.js`; `--auto` compares the board with it (`scripts/deviation.js`): its
`<style>` blocks, its Tab ids in order, its script before `MODEL` (from the main `<script>` to
`const MODEL = {`: the helpers, and on a supersystem or repository state board the Systems renderer),
and its renderer script (everything after `MODEL`'s closing `};`, less the `DEFAULT_INSPECT`
line, which is the board's own text). The script before `MODEL` is compared less its
**board-filled lines**: the `REPO` and `SRC` constants, and any other `const` whose line in the
template carries a `// fill:` comment (the `BOARDS` map; `// presenter:` on a template older than dashboards-skill/33), which is how a
template marks a line filled per board; those lines are left out by name on both sides, so a board's own value there is never a
difference. A board whose four are the verified template's is the verified template plus its data
and gets **no browser pass**: the checks without a browser cover it. A board that differs in any of
them — declared with
`<meta name="template-divergence">` or not, or made from an older template — or whose template
changed since it was verified gets the **full pass**: light, dark, 520 px, a 390 px frame and a
1920 x 1080 desktop. An
undeclared difference is reported as one to declare or undo. `verify/verify-templates.js` tests
this comparison on each system template. The plain form below the
embeds runs one pass of the named mode, for looking at a single Tab.

`check-board.js` needs a local Chrome or Edge (it searches the usual install paths; set `CHROME=`
to point at another). It clicks every Tab and exits non-zero on a script error, a Panel that does
not render, a Tab without a visible Legend (`.legend`, or `.c4-legend` on the C4 Tab), a board without a
visible Guarantees Panel holding at least one guarantee Card, a Context Panel whose heading is not
exactly "Context", a dead `href="#"` link, a horizontal scroll, a **dash that marks nothing
planned** (`DASHED NOT PLANNED`: a dashed border, outline or SVG stroke, a dash of 3 px or more, on an
element that is not, and is not inside, one classed `planned`, `dashed` or `pln`, on every Tab and every
C4 view; and, without a browser, a `workspace.dsl` element style with `border dashed` on a tag other than
`Planned`; issue boards and the repository work board are held to the same rule with their own pending classes), a **system colour in a status
spectrum** (`scripts/palette.js`: a `--sys-N`, `--server`, `--client` or `--wire` token, or its
`-soft` fill, chromatic with a hue outside 175°–295°, read from the board's CSS on every run,
`--auto` included, and as the browser computes it in the theme of the pass), or a **git-ignored
system folder**. A slot that is not the shared palette's value is a warning.

**The board's data.** Without a browser, on every pass (`--auto` and `--auto --no-browser` included), `check-board.js` fails a board
whose own code or data does not read: an inline script that does not compile, its `MODEL` among them (`SCRIPT DOES NOT COMPILE`, the
board's line named), and a JSON data block that does not parse (`DATA DOES NOT PARSE`); such a board draws nothing, and a board that is
its verified template plus its data gets no browser pass to show it. Compiling runs none of the code. It fails a state
block that is not JSON or not in its form (`STATE UNREADABLE`, `STATE INVALID`), one that is not the `state.json` beside the board
(`STATE EMBED DIFFERS`), a state naming a system the registry does not list or disagreeing with its registry entry on the stamp, the
last amendment or the version (`STATE UNKNOWN SYSTEM`, `STATE DISAGREES WITH REGISTRY`), an embedded `workspace.dsl` or `systems.json`
that is not its file (`DSL EMBED DIFFERS`, `REGISTRY EMBED DIFFERS`), a part reference naming nothing (`PART UNKNOWN`, §2), a structure map taller than 1000×812 (`STRUCTURE CANVAS TOO TALL`, §2), and on a supersystem or repository state board a registry status other than built, planned or archived, or a visibility other than public, internal-org or internal-repo, or a system type, its property sheet or an adoption record out of their form (`REGISTRY INVALID`, §7: a type not in the tree, or on the repository's own entry; a property sheet with no type, a property its type's property sheet does not list or an empty value; a state not one of the five recorded, delinquent recorded by hand, an adoption state on a system of no Traditional type, a standard missing, present on unstandardized or not owner/repo, a standard with no `artifact`, or with no `version` on a state but intended, a justification or additions on the wrong state, an addition with no `what`, an augmentation class outside the four, or a planned or excluded one with no `ref`), warning on a system with no visibility (`VISIBILITY UNSET`, an archived one excepted; admin-team/dashboards-skill/35), with no system type of its own or inherited (`SYSTEM TYPE UNSET`), of a Traditional type with no adoption state (`ADOPTION STATE UNSET`), each an archived one excepted, and on a property its type's property sheet lists with no value (`PROPERTY MISSING`, drawn as a gap). On any state board it fails a standard system's latest stable release (`standardReleases`, §2) out of its form (`STATE INVALID`: only the stamp writes it) and warns on an intended record the board draws with no reading of its standard system's latest stable release, a failed one or a tag that names no version (`STANDARD RELEASE NOT READ`, drawn as intended with a gap, an archived system excepted; the next stamp reads it again). It fails a
public surface not in its form (`STATE INVALID`: only `apply-state.js` writes one, §2; its error form is in its form, and warned,
`SURFACE NOT RECORDED`) and, on a supersystem or repository state board every entry's, on a system board its own entry's, its ancestors'
and the repository's, a `referenceSite` that is not an absolute `https://` URL ending in `/` (`REGISTRY INVALID`, §7); it warns on a
surface read at another commit than the board's stamp (`SURFACE STALE`), on one that maps a declaration to a system the registry does
not list (`SURFACE SYSTEM UNKNOWN`), and on one held by a board that draws no system with a published or unreleased artifact (`SURFACE
WITHOUT AN ARTIFACT`); the next stamp reads it again. It fails a reach block (`consumers`, §2) that is not in its form, or a system's
form on the repository state board or the repository form on a system's board (`STATE CONSUMERS INVALID`, the field named; only the
stamp writes it, so a malformed block is a defect of the writer, never of a board in flight). It fails figures not in their form
(`STATE INVALID`: only `apply-state.js` writes them, §2), the repository state board's form on a system or supersystem board and the
other form on the repository state board among them, and warns on figures read at another commit than the board's stamp (`FIGURES
STALE`); the next stamp reads them again. It fails a stamp history not in its form, a commit in it twice and a point missing one of the
five figures among them (`STATE INVALID`), and warns on one whose last point is not the board's stamp (`FIGURE STAMPS BEHIND`). A board
with no state block, on a template older than it, gets a note. A system, supersystem or repository state board whose state records no
reach gets a note ("consumers not recorded"); one whose reach was read at an earlier stamp than the board's gets a note too, until the
next stamp reads it again. `--auto --no-browser` runs these, the palette, the DSL's dashes, the
board links and the git-ignore check, and names the browser pass the board would get (none for the verified template plus its data, the
full pass for a divergence), which it leaves to the presenter's next look.

**Issue titles, quoted verbatim** (R-1185 (4. Facts) [1185-T28], R-1186 (5. Context, roadmap, work) [1186-T11]; admin-team/dashboards-skill/28). A title the board quotes — the Context's
`<a data-board="N">title</a>` and the state's `lastAmended.title` — is the issue's own and is never reworded or elided, but for a private
repository's name, cut to "…" (R-1195 (1. Files) [1195-T8], "Private repositories"). Grades are never
part of an issue, so one that names a grade is a defect in the issue, not in the board: on every pass,
without a browser and in it, `check-board.js` flags it, `ISSUE TITLE NAMES A GRADE: #n`, as a warning (the browser pass reads a title by
its `data-issue-title` mark, which `linkIssues()` keeps on the resolved link or plain text, and leaves its text out of the grade scan), and never fails the
board for it; the admin team retitles it on GitHub, removing the grade.

**No private repository** (R-1195 (1. Files) [1195-T9], "Private repositories"). On every pass, without a browser and in it, `check-board.js` fails
(`PRIVATE REPOSITORY`) a board whose data blocks or page name a private repository of the organizations: a state board's hand-written
panels, its DSL and registry copies and its links included, landed or not; where the list cannot be read it fails, saying why
(`PRIVATE REPOSITORIES UNREAD`). `apply-state.js` cuts the name to "…" in the last amendment's title and refuses a state whose other text
names one, nothing written. While a sweep of the rule is in its warning stage in the repository (R-1192 (11. One change, every dashboard type) [1192-T13], "A rule that can fail
boards"), a text the sweep found already on the board is a warning naming the sweep, in the check and in `apply-state.js`'s notes, and only a
text it did not find fails or is refused; a sweep lists a state board's finds and fixes none on it.

**No dead board link.** On a system, supersystem or repository state board, `check-board.js` reads the `BOARDS`
map and fails (`DEAD BOARD LINK`) an entry whose file does not exist relative to the board, and
(`BOARDS UNREADABLE`) a map that is not plain JSON. The same holds for `WORK_BOARD`'s committed board and for every relative `href` of the
board's HTML, when the board sits in a repository's `docs/` (`DEAD LINK`).

**Features and the code.** Every pass, `--auto --no-browser` included, fails a template feature the board lacks (`FEATURE MISSING`,
R-1189 (8. Checks) [1189-T7]; `--features-as-notes`, which `apply-state.js` passes, prints them as notes instead) and a status the code contradicts
(`STATUS DISAGREES WITH CODE`: a system or a `partPaths` part against its code paths at the board's stamped commit, a supersystem against
its core subsystems), and warns on a supersystem's subsystem not classified core or optional (`SUBSYSTEM UNCLASSIFIED`). A board with no `BOARDS` line (a template older than
the rule) gets a note; re-render it from the template. The display build's wave S adds the state boards' feature probes, each passing a
board drawn before its display until that board's next re-render (R-1189 (8. Checks) [1189-T14], "No placeholder is recorded"): `surface-display`
(the public-surface Tab's seams and table, through the component map's hook, `structure-inspector`), `surface-rollups` (the surface
rolled up, a supersystem board's; no hook, so a board whose script slot for it stands empty passes too), `reach-display` (the reach Tab's
display and its CSS), `figure-tiles` (the Tiles read from the code, and the repository state board's systems side by side) and,
apart, `figure-change` (their change since the previous stamp and the line over the stamps).

**No git-ignored system folder.** On a system, supersystem or repository state board, `check-board.js`
finds the `docs/dashboards/systems.json` the board belongs to and runs `git check-ignore
--no-index` on the registry itself and on every entry's `board` (or `page`) and `dsl`; it fails (`GIT-IGNORED`,
with the `.gitignore` rule that matched) when any of them is ignored in its repository, since the
file would never be committed. A repository `.gitignore` written for build output is the usual
cause: `build/` swallows `docs/dashboards/build/`. Give the system a slug, and so a folder, that no rule
ignores (WebTools' `build` became `gradle-build`), or add a negation for the folder. Files are
tested, not folders, because git reports every path ending in `/` as matched; `--no-index` tests
the rules alone, so a tracked file under an ignored folder still fails. Outside a git work tree
the check is skipped with a note. `--theme dark` sets
`data-theme="dark"`; `--width` sets the window (headless Chrome lays nothing out narrower than
about 512 px); `--frame <px>` loads the board inside an iframe of that width, the harness for
real phone widths. It never modifies the board: it writes a wrapper copy and a screenshot, named
for the Tab, theme and width, into the output directory.

The same script checks issue boards and the repository work board: a board that declares
`<meta name="dashboard" content="plan-board">` or `content="work-board"` is held to those sets'
rules instead of the Guarantees rule (R-19 (Issue boards — the ruleset) [19-T4]).

## 10. State boards on a branch: the data-only path
{"name":"10. State boards on a branch: the data-only path","code":"G-S-DB-S-B","id":1214}

A state board — a system, supersystem or repository state board — shows a branch's work once, in the **Document step**: its
**state-boards stage** (admin-team/dashboards-skill/35; the presenter's `state-boards` mode) builds on the branch the boards of the systems
the branch touches, and the shared boards (the supersystems above them, the repository state board, `systems.json`) as far as those
systems appear on them, each stamped "as-is at `<branch>` @ `<sha>`" at the **code-landing sha** the request gives — the branch's last
code commit, after the sync and the version bump. Only documents change after it, so nothing is restamped at the land, save a rebuild a re-sync needs (below), and they land with
the merge (R-1192 (11. One change, every dashboard type) [1192-T14], "The landing flow"). Nothing else changes: the board shows the code at the commit it names, built solid and
planned dashed.

**A rebuild at a sync.** When a sync rebuilds state boards from the merged code and documents (the admin team's brief, Board-file conflicts), each system
keeps its own side's commit: a system the base changed, the code-landing commit of the landing that changed it; one this run changed, this run's. The
repository and supersystem boards take this run's code-landing commit, for now (at a `prepare-landing` sync, before that commit exists, the state-boards
stage that follows stamps them). The merge commit is never the stamp.

The presenter writes their data alone. At the Document step's state-boards stage (`facts.document`; `premerge`, the older pre-merge
refresh, read alike; a `state-boards` request, `state-pages`, its older name, read alike), it runs:

    node ~/.claude/skills/dashboards/system/scripts/apply-state.js --event <request.json> --worktree <path> [--repo <owner/repo>]

`--event` is the request (its JSON, or the message with its fenced json block), `--worktree` the worktree the branch is checked out
in. It reads `issue`, `branch` and `folder` from the request and these facts, every one optional:

| Fact | What |
|---|---|
| `systems` | the registry slugs the branch touches; by default the issue board's `systems` (`<folder>/plan.json`). A slug the registry does not list stops it: `BLOCKED — system unresolved`, nothing written |
| `sha` | the commit the boards now show (default: the worktree's HEAD); at the Document step's state boards the code-landing sha, required (the branch's last code commit, after the sync and the bump); at a restamp after the merge (`landed`) `merge` (or `sha`), the merge commit |
| `ref` | at the Document step's state boards the branch (default: the request's `branch`); at a restamp after the merge, the default branch the merge is on (required there) |
| `built`, `planned` | only for what has no code paths recorded (the code decides the rest, below): what the stage built (or, rarely, set back to planned): a registry slug; `"#<issue>"`, every system that issue alone plans (`plannedBy.issue`, or every unit's `subIssue`); `"<dsl path>:<element id>"` (paths under `docs/dashboards/`), or `{dsl, id, tag}` to give a component its built tag. A system marked takes its `c4` elements with it (§7) |
| `version` | `{"<slug>": "<version>"}`, a version a system's build moved to |
| `title` | the issue's title for the "last amended by" note (in the Context Panel), quoted verbatim (without it, the verbatim title already on record for the same issue, the board's `state.json` first, else another board's in scope, else the issue board's own `issueTitle` (the request's folder's `plan.json`, for the same issue); only with none of these the folder's name less its number, which the summary notes as not the issue's own); a title that names a grade is a defect in the issue (R-1185 (4. Facts) [1185-T29]): written as it stands, never reworded or elided, and flagged `ISSUE TITLE NAMES A GRADE: #n` in the summary's `issue defects` and notes, for the admin team to retitle on GitHub, removing the grade |
| `document` | `true` at the Document step's state-boards stage (admin-team/dashboards-skill/35): every board in scope stamped "`<branch>` @ `<sha>`" at the code-landing sha `facts.sha` (refused without it), since they land with the merge as stamped |
| `premerge` | the older name (dashboards-skill/33's pre-merge refresh), read as `document`; its `sha` defaults to the worktree's HEAD |
| `landed` | `true` on a `state-boards` request that restamps after the merge, as the `landed` event does: the older flow, for a landing that refreshed no state board before its merge |
| `enrich` | reasons the team already knows need the presenter, passed through |

**Built or planned, from the code.** At every request it reads the registry's code paths at the stamped commit (git's tree at that commit,
or the files on disk outside a git work tree): a system with a path present is built, with none present planned, whatever the facts say
(a fact the code contradicts is noted); a `partPaths` part likewise; then each supersystem, built once every core subsystem is. A system
whose status changes is touched and stamped. An unclassified subsystem leaves its supersystem's status and asks the presenter.

**The public surface, from the code** (the display build's wave S). At every stamp it reads, for each board in scope that draws a
system with a published or unreleased artifact, the public surface at the stamped commit with git (§2): the modules (each folder with a
Gradle build file; an included build, with a settings file of its own, left out), their build files (explicit-API mode, from the
module's own build file or a convention plugin it applies; the version, the module's own, else its coordinates', else the root build's),
their ABI dumps and their main and test-fixture Kotlin sources. The registry is the one being written, never git's at the stamp (a
registry the document-landing commit writes names systems the stamped commit's does not). **It never fails the stamp**: where git cannot
read the commit or a dump does not parse, the surface is written in its error form (§2) in place of any read at an earlier stamp, so no
board shows another commit's surface as this one's and the board says it was not recorded; the summary's notes give the whole reason
(`warning: SURFACE NOT RECORDED`), and the stamp goes on; a board whose systems no longer have an artifact drops its surface, and the
notes say so.

**Who reaches it** (the display build's wave S). The organization's repositories are those of
`templates/work/org-board.repositories.json` (`DASHBOARDS_REPOSITORIES` names another file, as `org-board.js --config` does); their
checkouts are the sibling folders of the repository's main checkout (a worktree's main checkout, from git), as `org-board.js` reads them
(`DASHBOARDS_CHECKOUTS` names another folder, as `org-board.js --checkouts` does). A checkout reaches the system where a build file names
its artifact's coordinates, where it imports one of the system's public top-level types (its package, or a package one part apart, the
type's package at the stamp then said with it), and where a class or object in such a file names an imported type as its supertype. The
repository's own older artifact (`<group>:<repository>`) is listed only beside an import. These are read at each checkout's own commit
and time, not at the board's stamp: the block says both. A reading that fails for any reason records nothing, adds a note to the summary
("consumers not recorded (…)"), and never fails the stamp.

An event that moves no code (any plan-board event but `implementation-stage` and `landed`) is skipped, and a repository with no
`docs/dashboards/systems.json` has nothing to stamp. It reads git (HEAD, the commit's time) and never writes it, and reads GitHub, read
only, for the releases of each standard repository an intended adoption state names, to pick each standard system's latest stable release (§2, §7); it writes only under
`docs/dashboards/`, every file through a temporary file and a rename, and on any failure puts every file back (exit 1). The same
request twice changes nothing (`duplicate`). Its summary names the stamp, the systems, what it applied, the files it wrote, the
check, the time, and `enrich: yes|no` with `why`, which tell the presenter what is left to write. Committing what it wrote is the admin team's.

| The script decides (from the request) | The presenter adds (from the code and documents), when `enrich: yes` |
|---|---|
| the stamp of each touched system, its supersystems and the repository: the registry's `asIs` and `lastAmended` (an entry merely carried by the branch's earlier stamp, not named by the facts or the board, is restamped and keeps its last amendment: its issue did not change it), each board's `state.json` (`asIs`, `lastAmended`, `version`; `written` kept), and its `figures` (§2; on the repository state board each system side by side), read with git at the stamped commit and the registry being written (a failed read, where git cannot read the commit or a dump does not parse, records nothing and drops the older figures too, so no board shows another commit's figures as this one's; a warning says why, `FIGURES NOT RECORDED`, the board keeps its hand-written Tiles, and the stamp goes on; a public-type or seam count that differs from the public surface read at the same commit is warned on, `FIGURES DISAGREE WITH THE SURFACE`), and apart from them the figures' stamp history (`figureStamps`, §2), on the committed history; the DSL's as-is line and its views' "as built at" commit | the prose and figures at the new commit — the function sentence, the KPI Tiles the board's `figures` do not generate (Threads, Open issues and any other the figures do not take over; every Tile on a board with no `figures`), the Panels, the Guarantees, the Context — and `written.sha` once it has read them again; until then the header says "written at <sha>" |
| a part marked built or planned: its DSL element's `Planned` tag (and its built tag), a system's registry `status`; every board draws it from that data (§2, "Planned parts") | what the boards say of the part: its descriptions and labels, its threads, lifecycle and Guarantees text, its code paths in the registry; a part no element draws yet; a board for a newly built system, when the repository gives it one |
| a system's `version` (`facts.version`) | the Compatibility & versioning Card's wording |
| the public surface of each board in scope that draws a system with a published or unreleased artifact (`state.json` `surface`, §2), read with git at the stamped commit; its error form, and a warning, where it cannot be read | the registry's `published`, `unreleased` and `referenceSite` (§7), from the build and the README; a tier sentence in the code is the code's, never the board's |
| who reaches each stamped system and supersystem (`state.json` `consumers`, §2), and on the repository state board its repository form: the C4 model's relationships into it (every `workspace.dsl` the registry ties it to, and the repository's), its module's artifact from the build files at the stamped commit, and the organization's checkouts on this machine, each read at its own default branch as last fetched (`origin/HEAD`, else `main` or `master`) with git only, never a working tree's state and never fetched; the repository itself left out, a private repository read and counted but never named, a repository with no checkout here counted (by name where public); every name and path it writes run through the private-repositories elision; the same reading at the next stamp keeps its `checkedAt`, so the same request twice still writes nothing | — (nothing: the board draws it from the data; a reading that fails is noted in the summary, nothing is recorded, and the stamp goes on) |
| the latest stable release of each standard system an intended adoption state the board draws names (`state.json` `standardReleases`, §2, §7), picked from its repository's releases read from GitHub at each stamp, once per repository for the whole stamp; a reading that fails is recorded in its error form and warned on (`STANDARD RELEASE NOT READ`), and the stamp goes on; the same reading at the next stamp keeps its `checkedAt` | — (nothing: the board works delinquent out from it; the registry's adoption record stays the presenter's, from the repository's facts) |
| the embedded copies (state, DSL, registry) of every board that carries them; `check-board.js --auto --no-browser` on each board it wrote | the browser pass the check names as deferred, on a board that diverges, at the presenter's next look (the Document step's state boards) |
| — | a board on a template older than the state block, brought onto the template (its CSS, its script before `MODEL` and its renderer, the stamp Chips, the state block); the script leaves such a board alone but for its embedded registry copy, and stamps only its registry entry |

`enrich: yes` whenever a part's status changes (its prose is the presenter's), a version moves, a part named is not in its DSL, a built component has no
`Public`, `Internal` or `Standalone` tag, a built part sits inside a parent still planned (a DSL element or a registry entry), a board
in scope is on a template older than the state block or missing from disk, at the Document step's state boards a board's Panels were written before the
branch's last stamp, or the request passes reasons of its own; `no` otherwise — a stage that only moves the stamp. A failed run
leaves the whole request to the presenter.

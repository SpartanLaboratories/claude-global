// Shared helpers for the plan-set scripts (new.js, embed.js, check.js, board.js). Not a command.
"use strict";
const fs = require("fs"), path = require("path");
const LV = require("./levels.js");
/* the qa passes by name, "Quality Review N" (passnames.js) */
const PN = require("./passnames.js");

/* The repository root: --root <dir>, else the current directory. It must hold docs/ (a plan set lives under docs/plans/); with o.make (new.js, which
   lays a board), a repository's root with no docs/ yet (one holding only a README) has docs/plans/ made instead, the root known by its .git. */
function repoRoot(args, o) {
  const i = args.indexOf("--root");
  const root = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : process.cwd());
  if (!fs.existsSync(path.join(root, "docs"))) {
    if (!(o && o.make && fs.existsSync(path.join(root, ".git")))) throw new Error(`${root} has no docs/ folder: run from the repository root or pass --root <repo>`);
    fs.mkdirSync(path.join(root, "docs", "plans"), { recursive: true });
  }
  return root;
}
/* Every write of a board's files goes through a temporary file and a rename, so a reader (a board's live re-load, board.js, a fill, an event) never
   sees half a file. On Windows a rename over a file another process holds open is refused (EPERM, EBUSY or EACCES: a browser's re-load, board.js,
   a fill or an event reading the board, the virus scanner reading the new file), so renameInto() retries it: a short pause at first, growing to
   200 ms, each with a random part so the retries never fall into step with a reader's own rhythm, for up to RENAME_BUDGET_MS in all (15 s;
   DASHBOARDS_RENAME_BUDGET_MS sets another, for the verify cases). The write stays atomic: the file is the old one or the new one, never part of
   either. Once the budget is spent the temporary file is removed and the error thrown, nothing written, as before. The old budget, 3 s, let an
   event applied while a fill read the same board fail now and then (verify/cases-atomic-write.js). The longer one makes
   that rarer, never impossible: a reader that reopens the file every few milliseconds can hold off a replace for longer than any budget, and
   moving the old file aside first, which would carry the write through, lets a reader without the boards' lock find no file for a moment, so
   renameInto() does not do it. Returns the retries it took.
   The pause alone did not keep a reader out (dashboards verify-flake): on Windows a sleeping process wakes on the system's timer tick (about
   15.6 ms by default), whatever the pause asked for, so a writer and a reader that polls the file every few milliseconds wake on the same tick,
   and the writer's every retry lands while the reader holds the file; the jitter, in whole milliseconds, moves no retry off that tick. About one
   write in twenty-five against such a reader was starved for the whole budget. So after each pause the rename is tried again and again for a few
   milliseconds without sleeping (a busy wait in fractions of a millisecond, process.hrtime), which reaches the part of the tick when the reader
   has let go. */
const RENAME_CODES = ["EPERM", "EBUSY", "EACCES"], RENAME_BUDGET_MS = 15000, RENAME_PROBE_MS = 6;
const renameBudget = () => { const v = Number(process.env.DASHBOARDS_RENAME_BUDGET_MS); return Number.isFinite(v) && v > 0 ? v : RENAME_BUDGET_MS; };
const hrMs = () => Number(process.hrtime.bigint()) / 1e6;
function renameInto(tmp, file) {
  const budget = renameBudget(), t0 = Date.now();
  for (let i = 0; ; i++) {
    /* the first try alone; after each pause, a probe: a try every 0.2 to 0.5 ms for a random 2 to RENAME_PROBE_MS ms, off the timer's tick */
    const until = i === 0 ? 0 : hrMs() + 2 + Math.random() * (RENAME_PROBE_MS - 2);
    for (;;) {
      try { fs.renameSync(tmp, file); return i; }
      catch (e) {
        if (!RENAME_CODES.includes(e.code) || Date.now() - t0 >= budget) { try { fs.unlinkSync(tmp); } catch (x) { /* gone */ } throw e; }
        if (hrMs() >= until) break;
        const gap = hrMs() + 0.2 + Math.random() * 0.3; while (hrMs() < gap) { /* a busy wait: a sleep would wake on the tick again */ }
      }
    }
    sleepMs(Math.max(1, Math.round(Math.min(200, 5 * Math.pow(1.5, Math.min(i, 12))) * (0.5 + Math.random()))));
  }
}
const sleepMs = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function atomicWrite(file, data) {
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.tmp`);
  fs.writeFileSync(tmp, data);
  return renameInto(tmp, file);
}
/* The boards' short lock, one per tree (docs/plans/.live/.boards.lock, git-ignored with .live/): held across one read, merge and write of a board's
   files, by apply-event.js for its run (about a second), by fill.js and the embed.js and new.js commands for theirs, never while a fill is being
   composed. So an event never waits on a fill's minutes, and neither overwrites what the other wrote since it read. A holder that died, or one
   older than LOCK_STALE_MS, is taken over; a holder alive past LOCK_WAIT_MS refuses (throws), nothing written. Released at process exit. */
const LOCK_WAIT_MS = 60000, LOCK_STALE_MS = 300000, HELD_LOCKS = new Map();
function lockTree(root, what) {
  const dir = path.join(root, "docs", "plans", ".live"), file = path.join(dir, ".boards.lock");
  if (HELD_LOCKS.has(file)) return () => {};
  const madeDir = !fs.existsSync(dir), t0 = Date.now(); fs.mkdirSync(dir, { recursive: true });
  for (;;) {
    try { fs.writeFileSync(file, JSON.stringify({ pid: process.pid, at: new Date().toISOString(), what: what || null }), { flag: "wx" }); break; }
    catch (e) {
      if (e.code === "ENOENT") { fs.mkdirSync(dir, { recursive: true }); continue; }
      if (e.code !== "EEXIST" && e.code !== "EPERM" && e.code !== "EACCES") throw e;
      let h = null, age = 0; try { age = Date.now() - fs.statSync(file).mtimeMs; h = JSON.parse(fs.readFileSync(file, "utf8")); } catch (x) { /* being written, or just gone */ }
      let dead = age > LOCK_STALE_MS || (h === null && age > 5000);
      if (!dead && h && Number.isInteger(h.pid)) { try { process.kill(h.pid, 0); } catch (x) { dead = x.code === "ESRCH"; } }
      if (dead) { try { fs.unlinkSync(file); } catch (x) { /* another took it over */ } continue; }
      if (Date.now() - t0 > LOCK_WAIT_MS) throw new Error(`the boards in ${root} are locked by ${h ? `process ${h.pid}${h.what ? ` (${h.what})` : ""}` : "another process"}: nothing written`);
      sleepMs(25);
    }
  }
  const release = () => { if (!HELD_LOCKS.has(file)) return; HELD_LOCKS.delete(file); try { fs.unlinkSync(file); } catch (e) { /* gone */ } if (madeDir) { try { fs.rmdirSync(dir); } catch (e) { /* not empty */ } } };
  if (!HELD_LOCKS.size) process.on("exit", () => [...HELD_LOCKS.values()].forEach(r => r()));
  HELD_LOCKS.set(file, release);
  return release;
}
const opt = (args, name, dflt) => { const i = args.indexOf("--" + name); return i >= 0 && args[i + 1] != null && !args[i + 1].startsWith("--") ? args[i + 1] : dflt; };
const flag = (args, name) => args.includes("--" + name);

/* ---------- The plan's stage table (plan/RULES.md §3, "The stage table"): the Markdown table a plan carries, its columns id, name, brief, kind and steps.
   The fast path copies it onto wip.stages at branch-cut, the brief verbatim. A step in the steps column is "<step-id>" or "<step-id>: <its name>",
   separated by ";" or "," (by ";" alone in a cell that holds one, so a step's name may hold a comma); a cell that says "below" takes the nested list under "**Steps of <id>**" after the table (stepsBelow()). Returns { stages: [{ id, name, brief, kind, steps: [{ id, name, steps? }] }], problems: [...] } for the first such table outside a
   fenced block, or null when the text has none. */
const STAGE_TABLE_COLS = ["id", "name", "brief", "kind", "steps"], STAGE_KINDS = ["work", "check"], STAGE_STEP_ID = /^[A-Za-z0-9][\w.-]*$/;
const mdRowCells = l => { const out = []; let c = ""; const s = l.trim(); for (let i = 0; i < s.length; i++) { if (s[i] === "\\" && s[i + 1] === "|") { c += "|"; i++; } else if (s[i] === "|") { out.push(c.trim()); c = ""; } else c += s[i]; } out.push(c.trim()); if (out[0] === "") out.shift(); if (out[out.length - 1] === "") out.pop(); return out; };
function stageTable(md) {
  const lines = String(md == null ? "" : md).split(/\r?\n/), problems = []; let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], f = l.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) { if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !f[2].trim()) fence = null; continue; }
    if (f && !(f[1][0] === "`" && f[2].includes("`"))) { fence = f[1]; continue; }
    if (!/^\s*\|/.test(l)) continue;
    const head = mdRowCells(l).map(c => c.toLowerCase());
    if (!STAGE_TABLE_COLS.every(c => head.includes(c)) || !/^[\s|:-]+$/.test(lines[i + 1] || "")) continue;
    const stages = [];
    for (let j = i + 2; j < lines.length && /^\s*\|/.test(lines[j]); j++) {
      const cells = mdRowCells(lines[j]), get = c => (cells[head.indexOf(c)] || "").trim();
      const id = get("id").replace(/`/g, ""), name = get("name"), brief = get("brief"), kind = get("kind").replace(/`/g, "").toLowerCase();
      if (!id || !name) { problems.push(`line ${j + 1}: a row with no id or no name`); continue; }
      if (!STAGE_KINDS.includes(kind)) problems.push(`${id}: its kind ${JSON.stringify(kind)} is neither work nor check`);
      const raw = get("steps");
      /* a step made of steps: "below" in the cell, the steps in the list under "**Steps of <id>**" after the table (stepsBelow()) */
      if (raw.replace(/`/g, "").trim().toLowerCase() === "below") { stages.push({ id, name, ...(brief ? { brief } : {}), ...(STAGE_KINDS.includes(kind) ? { kind } : {}), steps: [], below: true }); continue; }
      const steps = /^[—–-]*$/.test(raw) ? [] : raw.split(raw.includes(";") ? /\s*(?:;|<br\s*\/?>)\s*/i : /\s*(?:,|<br\s*\/?>)\s*/i).map(x => x.replace(/`/g, "").trim()).filter(Boolean).flatMap(x => { const m = /^([^:\s]+)(?:\s*:\s*(.+))?$/.exec(x); if (!m || !STAGE_STEP_ID.test(m[1])) { problems.push(`${id}: the substage ${JSON.stringify(x)} is not "<step-id>" or "<step-id>: <its name>"`); return []; } return [{ id: m[1], name: (m[2] || m[1]).trim() }]; });
      stages.push({ id, name, ...(brief ? { brief } : {}), ...(STAGE_KINDS.includes(kind) ? { kind } : {}), steps });
    }
    let end = i + 2; while (end < lines.length && /^\s*\|/.test(lines[end])) end++;
    const lists = stepsBelow(lines, end, problems);
    stages.forEach(s => { const k = stageKey(s.id);
      if (s.below) { delete s.below; const L = lists.get(k); if (L) { s.steps = L.steps; L.used = true; } else problems.push(`${s.id}: its steps cell says "below", and no list under "**Steps of ${s.id}**" follows the table`); } });
    lists.forEach(L => { if (L.used) return; const st = stages.find(s => stageKey(s.id) === L.key);
      problems.push(st ? `${st.id}: a list under "**Steps of ${L.said}**" (line ${L.line}), and its steps cell is not "below": the list is left unread` : `the list under "**Steps of ${L.said}**" (line ${L.line}) names no stage of the table: left unread`); });
    return { stages, problems };
  }
  return null;
}
/* Steps nest (plan/RULES.md §3, "The stage table"; the plan writing brief's step 5): after the table and before the next heading, a line
   "**Steps of <stage-id>**" and a Markdown list under it, each item "`<step-id>`" or "`<step-id>`: <its name>", an item indented under another one of
   its steps, to any depth. The depth is the indent beyond the list's first item, two spaces a level (a tab four spaces); an item deeper than one level
   under the one before it is read one level under it, and named. Returns a Map of stage key -> { key, said, line, steps: [{ id, name, steps? }] }; an
   item out of form, an id twice in one stage and a jump of depth are named in problems, and read as far as they hold (an item that cannot be read is
   left out with its own steps). A lazy continuation line (indented, no marker) adds to the item before it, as Markdown reads it. */
const STEPS_OF = /^\s*\*\*\s*Steps of\s+(.+?)\s*:?\s*\*\*\s*:?\s*$/i, STEP_ITEM = /^([ \t]*)[-*+]\s+(.*)$/, HEADING = /^ {0,3}#{1,6}(\s|$)/;
const indentOf = s => [...s].reduce((n, ch) => n + (ch === "\t" ? 4 : 1), 0);
function stepsBelow(lines, from, problems) {
  const out = new Map(); let fence = null;
  for (let j = from; j < lines.length; j++) {
    const l = lines[j], f = l.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) { if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !f[2].trim()) fence = null; continue; }
    if (f && !(f[1][0] === "`" && f[2].includes("`"))) { fence = f[1]; continue; }
    if (HEADING.test(l)) break;
    const m = STEPS_OF.exec(l); if (!m) continue;
    const said = m[1].replace(/`/g, "").trim(), key = stageKey(said), L = { key, said, line: j + 1, steps: [] };
    if (out.has(key)) { problems.push(`${said}: a second list under "**Steps of ${said}**" (line ${j + 1}): left unread`); continue; }
    out.set(key, L);
    const seen = new Set(), stack = []; let base = null, prev = -1, last = null, k = j + 1;
    for (; k < lines.length; k++) {
      const t = lines[k];
      if (!t.trim()) continue;
      if (HEADING.test(t) || STEPS_OF.test(t)) break;
      const it = STEP_ITEM.exec(t);
      if (!it) { if (last && /^[ \t]+\S/.test(t)) { last.node && (last.node.name = (last.node.name + " " + t.trim()).trim()); continue; } break; }
      const ind = indentOf(it[1]); if (base == null) base = ind;
      let d = Math.max(0, Math.floor((ind - base) / 2));
      if (d > prev + 1) { problems.push(`${said}: line ${k + 1}: an item indented ${d - prev} levels under the one before it, read as one level under it`); d = prev + 1; }
      const text = it[2].trim(), q = /^`([^`]+)`(?:\s*:\s*(.*))?$/.exec(text), b = q ? null : /^([^:\s`]+)(?:\s*:\s*(.+))?$/.exec(text);
      let node = null;
      const parent = d > 0 ? stack[d - 1] : undefined;
      if (d > 0 && !parent) problems.push(`${said}: line ${k + 1}: a substage under an item that was not read: left out`);
      else if (!q && !b) problems.push(`${said}: line ${k + 1}: the item ${JSON.stringify(text)} is not "\`<step-id>\`" or "\`<step-id>\`: <its name>": left out with its substages`);
      else {
        const id = (q ? q[1] : b[1]).trim(), name = ((q ? q[2] : b[2]) || "").trim() || id;
        if (!STAGE_STEP_ID.test(id)) problems.push(`${said}: line ${k + 1}: the substage id ${JSON.stringify(id)} is not an id: left out with its substages`);
        else if (seen.has(stageKey(id))) problems.push(`${said}: line ${k + 1}: the substage ${id} twice in the stage: the second left out with its substages`);
        else {
          if (!q) problems.push(`${said}: line ${k + 1}: the substage id ${id} is not in backticks ("\`<step-id>\`: <its name>"): read as it stands`);
          seen.add(stageKey(id)); node = { id, name };
          if (parent) (parent.steps = parent.steps || []).push(node); else L.steps.push(node);
        }
      }
      stack.length = d; stack[d] = node; prev = d; last = { node };
    }
    if (base == null) problems.push(`${said}: "**Steps of ${said}**" (line ${j + 1}) has no list under it`);
    j = k - 1;
  }
  return out;
}
/* ---------- The record of a substage (plan/RULES.md §3, "The record of a substage"): from the run's step-complete events, a substage done with its time,
   { id, name, steps?, state: "done", finished }, at any depth of its stage's substages. ---------- */
const stepKids = s => s && Array.isArray(s.steps) ? s.steps.filter(x => x != null && typeof x === "object" && !Array.isArray(x)) : [];
function walkSteps(list, fn, up = []) { (Array.isArray(list) ? list : []).forEach(s => { if (s == null || typeof s !== "object" || Array.isArray(s)) return; fn(s, up); walkSteps(s.steps, fn, [...up, s]); }); }
const stepDone = s => !!s && s.state === "done";
const laterTime = (a, b) => !a ? b : !b ? a : Date.parse(b) > Date.parse(a) ? b : a;
/* a step's form, its fields in their order: { id, name, steps?, state?, finished? } (steps left out when empty; state only "done", with its time) */
function stepShape(s) {
  const kids = stepKids(s).map(stepShape);
  return { id: s.id, name: s.name, ...(kids.length ? { steps: kids } : {}), ...(stepDone(s) && s.finished ? { state: "done", finished: s.finished } : {}) };
}
/* the records made whole: a done step's steps not yet done take its time; a step whose steps are all done is done, with the latest of their times.
   Returns the number of steps it marked. */
function settleSteps(list) {
  let n = 0;
  const down = (L, at) => L.forEach(s => { if (at && !stepDone(s)) { s.state = "done"; s.finished = at; n++; } down(stepKids(s), stepDone(s) ? s.finished : null); });
  down(stepKids({ steps: list }), null);
  const up = s => { const K = stepKids(s); if (!K.length) return; K.forEach(up); if (!stepDone(s) && K.every(stepDone)) { s.state = "done"; s.finished = K.reduce((a, k) => laterTime(a, k.finished), null); n++; } };
  stepKids({ steps: list }).forEach(up);
  return n;
}
/* fresh steps (the plan's table read again, or an event's) take the records the board holds, by the step's id at any depth (case and backticks aside, as a
   stage's); a step the fresh list drops takes its record with it. Returns the steps in their form. */
function carrySteps(fresh, old) {
  const rec = new Map(); walkSteps(old, s => { if (stepDone(s) && s.finished) rec.set(stageKey(s.id), s.finished); });
  const out = (Array.isArray(fresh) ? fresh : []).filter(s => s && typeof s === "object").map(s => JSON.parse(JSON.stringify(s)));
  walkSteps(out, s => { delete s.state; delete s.finished; const f = rec.get(stageKey(s.id)); if (f) { s.state = "done"; s.finished = f; } });
  settleSteps(out);
  return out.map(stepShape);
}
/* a step's name by its id, at any depth of a stage's steps, or null */
function stepNameOf(list, id) { let n = null; walkSteps(list, s => { if (n == null && stageKey(s.id) === stageKey(id) && typeof s.name === "string" && s.name.trim()) n = s.name; }); return n; }
/* the record of one step-complete on its stage: the step stageKey(id) names, at any depth, done at `at`, every step under it not yet done with it, and each
   step it lies under whose steps are now all done. Returns { found, marked: [ids] }; a step already done keeps its first time (marked empty). */
function completeStep(stage, id, at) {
  let hit = null; walkSteps(stage && stage.steps, (s, up) => { if (!hit && stageKey(s.id) === stageKey(id)) hit = { s, up }; });
  if (!hit) return { found: false, marked: [] };
  const marked = [], mark = s => { if (!stepDone(s)) { s.state = "done"; s.finished = at; marked.push(s.id); } };
  mark(hit.s); walkSteps(hit.s.steps, mark);
  [...hit.up].reverse().forEach(p => { if (!stepDone(p) && stepKids(p).every(stepDone)) mark(p); });
  if (marked.length) stage.steps = stage.steps.map(stepShape);
  return { found: true, marked };
}
/* The section of a plan a stage's heading opens ("#### S3 — The walk"), as a link from the board's folder, or null when no heading names the stage. */
function stageRef(md, file, id) {
  const re = new RegExp("^(?:stage\\s+)?" + reEsc(id) + "(?![\\w.-])", "i"), h = mdHeadings(md).find(x => re.test(String(x.text).replace(/`/g, "").trim()));
  return h ? `${file}#${h.slug}` : null;
}
/* The stage table of a board's folder: its plan.md, else every plan-<unit>.md in name order, an id's first row kept. Each row also carries ref, its section of
   the plan. null when no plan there has the table. */
function planStageTable(dir) {
  let names = []; try { names = fs.readdirSync(dir).filter(n => /^plan(-[\w.-]+)?\.md$/.test(n)).sort((a, b) => (a === "plan.md" ? -1 : b === "plan.md" ? 1 : a < b ? -1 : 1)); } catch (e) { return null; }
  let got = null;
  names.forEach(n => { let md = null; try { md = fs.readFileSync(path.join(dir, n), "utf8"); } catch (e) { return; }
    const T = stageTable(md); if (!T) return; got = got || { stages: [], problems: [] }; got.problems.push(...T.problems);
    T.stages.forEach(s => { if (!got.stages.some(x => x.id === s.id)) { const ref = stageRef(md, n, s.id); got.stages.push({ ...s, ...(ref ? { ref } : {}) }); } }); });
  return got;
}
/* A stage's row of the table, by its id read as the table and the events may write it: case and backticks aside ("S0" in the plan, "s0" in the facts). */
const stageKey = id => String(id == null ? "" : id).replace(/`/g, "").trim().toLowerCase();
const stageRow = (table, id) => (Array.isArray(table) ? table : []).find(y => y && stageKey(y.id) === stageKey(id)) || null;
/* What a row of the table writes onto its stage: the kind, the steps, the plan section, and the brief verbatim or not at all. nope(text) names why a brief cannot be
   shown (a sizing, an internal name, an older wording of a review), or null; the brief is then left off and said through enrich. */
function stageTableFields(T, nope, enrich) {
  const f = { ...(T.kind ? { kind: T.kind } : {}), ...(T.steps && T.steps.length ? { steps: T.steps } : {}), ...(T.ref ? { ref: T.ref } : {}) };
  if (T.brief) { const bad = nope ? nope(T.brief) : null; if (bad) { if (enrich) enrich.push("the plan's stage table: " + T.id + "'s brief names " + bad + ", which a board never shows: left off the board; the plan is reworded"); } else f.brief = T.brief; }
  return f;
}
/* A board whose stages carry nothing of the table though its plan has one (its branch-cut read no row: the ids' case, before stageRow() matched them) catches it up:
   every stage the table names takes its row. Returns the number of stages written; 0 where any stage already holds a field of the table, or the plan has none. */
const STAGE_TABLE_FIELDS = ["brief", "kind", "steps", "ref"];
function catchUpStageTable(w, dir, nope, enrich) {
  const sg = w && Array.isArray(w.stages) ? w.stages.filter(x => x != null && typeof x === "object") : [];
  if (!sg.length || sg.some(x => STAGE_TABLE_FIELDS.some(k => x[k] != null))) return 0;
  const T = planStageTable(dir); if (!T || !T.stages.length) return 0;
  let n = 0; sg.forEach(x => { const r = stageRow(T.stages, x.id); if (r) { Object.assign(x, stageTableFields(r, nope, enrich)); n++; } });
  return n;
}
/* The record of one stage, remediation stage or Document stage, from the events (plan/RULES.md §3, "The record of a stage"): started when it first goes current, finished and
   its report when it goes done, a reopened one losing what its end recorded. x is the entry as this event leaves it, old as the board held it (or undefined), now the event's time, report the
   event's own detail (wip.detail, or nothing when it says none). The same event twice writes the same record: only a change of state stamps. */
function stampItem(x, old, now, report) {
  const was = old && old.state;
  if (old) ["started", "finished", "report", "result"].forEach(k => { if (old[k] != null && x[k] == null) x[k] = old[k]; });
  /* a stage recorded late (plan/RULES.md §3, "The late update of an implementation stage") stays late only while it stays done */
  if (x.state !== "done") delete x.late;
  if (x.state === "todo") { delete x.started; delete x.finished; delete x.report; delete x.result; return x; }
  if (x.state === "current") { if (!x.started && now) x.started = now; if (was === "done" || was === "todo") { delete x.finished; delete x.report; delete x.result; } return x; }
  if (x.state === "done" && was !== "done") { if (now) x.finished = now; if (report) x.report = report; else delete x.report; }
  return x;
}
/* A board whose stages were recorded before the record: what its frozen visits and last event say ("S2 reported done; S3 current", plan/scripts/apply-event.js's note), written only
   where a stage has nothing yet. */
function backfillStages(w) {
  const sg = Array.isArray(w.stages) ? w.stages.filter(isObj) : []; if (!sg.length) return [];
  const H = historyOf(w), V = [...(Array.isArray(H.implementation) ? H.implementation : []), { event: w.event, detail: w.detail }], out = [], of = id => sg.find(x => x.id === id);
  V.forEach(v => { const e = v && v.event; if (!isObj(e) || e.name !== "implementation-stage" || !isTime(e.at)) return;
    const m = /^(\S+) reported done(?:; (\S+) current)?/.exec(String(e.note || "")); if (!m) return;
    const d = of(m[1]), c = m[2] && of(m[2]);
    /* a stage recorded late has no time (plan/RULES.md §3, "The late update of an implementation stage"): an event that named it done after
       its late update gives it none (KotlinBottools #64, event 64/31: s1 recorded late, then "s1 reported done; s2 current") */
    if (d && d.state === "done" && !d.finished && d.late !== true) { d.finished = e.at; out.push(`${d.id} finished`); if (!d.report && typeof v.detail === "string" && v.detail.trim() && !/^Implementation( at | done|\.)/.test(v.detail)) { d.report = v.detail; out.push(`${d.id} report`); } }
    if (c && c.state !== "todo" && !c.started) { c.started = e.at; out.push(`${c.id} started`); } });
  return out;
}
/* The registry's colour slots, computed exactly as the system boards compute them (templates/state/supersystem.html, sysColour;
   system/scripts/palette.js colourSlots()): the systems in registry order without the repo entry; a top-level system is one whose parent is
   not itself such a system; tops take slots 1..6 by their place, a child takes its top-level ancestor's slot; an archived system holds no slot
   (0, neutral), and the slot its place frees goes to the next system with none, a thirteenth top-level system first; with none left it is 0 too.
   The repo entry itself, when a row names it, is neutral (slot 0). */
/* A system's board, as the registry (docs/dashboards/systems.json) and the boards' systems entries record it (plan/RULES.md §1, "Links to the shared boards"): the key
   "board"; a file written before reads "page" alike, so an older registry, plan.json or board.json still loads. */
const boardPath = s => s && typeof s === "object" ? (typeof s.board === "string" && s.board.trim() ? s.board : typeof s.page === "string" && s.page.trim() ? s.page : null) : null;
/* The shared links' keys (plan/RULES.md §1, "Links to the shared boards"): repoBoard and boards, read by the current template; repoPage and pages on a board whose
   template is older (it reads only those), so an embed never takes a link from a board that is kept as it was (a landed board). */
const LINK_KEYS = { now: { repo: "repoBoard", systems: "boards" }, old: { repo: "repoPage", systems: "pages" } };
const linkKeys = html => typeof html === "string" && !/sharedLink\("repoBoard"\)/.test(html) && /sharedLink\("repoPage"\)/.test(html) ? LINK_KEYS.old : LINK_KEYS.now;
/* a link of plan.links or board.json links, by its current key or its older one */
const linkOf = (links, k) => { if (!links || typeof links !== "object") return undefined; const o = { repoBoard: "repoPage", boards: "pages" }[k]; return links[k] !== undefined ? links[k] : o ? links[o] : undefined; };
function registry(root) {
  const p = path.join(root, "docs", "dashboards", "systems.json");
  if (!fs.existsSync(p)) return null;
  const reg = JSON.parse(fs.readFileSync(p, "utf8"));
  const all = reg.systems || [], systems = all.filter(s => s.kind !== "repo");
  const by = slug => systems.find(s => s.slug === slug), colours = require(path.resolve(__dirname, "..", "..", "system", "scripts", "palette.js")).colourSlots(systems);
  const boardOf = s => boardPath(s) ? "docs/dashboards/" + boardPath(s) : null;
  const info = slug => {
    const s = by(slug);
    if (!s) { const r = all.find(x => x.slug === slug); return r ? { slug, name: r.name, slot: 0, top: r.name, status: r.status || "built", board: boardOf(r) } : null; }
    const t = colours.holder(slug), p = colours.plain(slug);
    return { slug, name: s.name, slot: colours.slot(slug), top: p ? p.name : t ? t.name : s.name, status: s.status, board: boardOf(s), ...(p ? { plain: true } : {}) };
  };
  return { reg, info };
}

/* GitHub's heading anchors (github-slugger): lower case, punctuation dropped, spaces to hyphens, duplicates numbered. */
/* The heading text the anchor is made from: an HTML tag is dropped, but only outside a code span, whose text GitHub keeps as written
   (`<cm>Foo.kt` gives "73-cmfookt", as GitHub renders it; mdcopy.js slugOf() is the same rule). */
const slugText = t => String(t).split(/(`+[^`]*`+)/).map((x, i) => i % 2 ? x : x.replace(/<[^>]+>/g, "")).join("");
function headingSlugs(md) { return new Set(mdHeadings(md).map(h => h.slug)); }
/* Every heading of a Markdown text outside fenced blocks: [{ slug, level, text, line }], line the 0-based line index. */
function mdHeadings(md) {
  // A fence closes only on a line of the same character, at least as long as its opener, with nothing after it (CommonMark):
  // a ``` inside a ```` block (a diff of a Markdown file, say) is content, not a close.
  const seen = {}, out = []; let fence = null;
  String(md).split(/\r?\n/).forEach((l, line) => {
    const f = l.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) { if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !f[2].trim()) fence = null; return; }
    if (f && !(f[1][0] === "`" && f[2].includes("`"))) { fence = f[1]; return; }
    const m = l.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/); if (!m) return;
    let s = slugText(m[2]).toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "").replace(/ /g, "-");
    const base = s; if (seen[base] != null) { seen[base]++; s = base + "-" + seen[base]; } else seen[base] = 0;
    out.push({ slug: s, level: m[1].length, text: m[2], line });
  });
  return out;
}

/* ---------- Statements' references and their excerpts (plan/RULES.md §2, "Statements") ----------
   A statement's ref is a relative link to a section of a Markdown file in the tree, "plan.md#5-design" (GitHub's heading anchor).
   sectionOf() reads that section: its heading, its first paragraph (the first block of prose under the heading, fenced code and tables
   skipped, a quote block's ">" marks dropped, Markdown links and emphasis reduced to their text, one line, at most 600 characters) and a hash of the whole section, from
   its heading to the next heading of the same or a higher level, line endings and trailing spaces normalised. The paragraph is what the
   board shows, so a sizing in it (GUIDANCE.md §4) is elided ("…"), and so is a clause naming an internal name (elideNamed(),
   below); the hash is of the section as written. */
const STMT_REF = /^((?:\.\.\/|\.\/)?(?:[\w.-]+\/)*[\w.-]+\.md)#([\w\p{L}\p{N}-]+)$/u;
const parseRef = ref => { const m = typeof ref === "string" ? STMT_REF.exec(ref.trim()) : null; return m ? { file: m[1], anchor: m[2] } : null; };
/* The verdicts at plan acceptance (plan/RULES.md §4, "The verdicts at plan acceptance"): one entry of plan-accepted's facts.verdicts, held to
   what the check asks of what the fast path writes from it, and shaped as the board stores it. Written whole or not at all, so the entry is
   read here and nothing is written: the caller writes what it returns. clean(text, field) is the caller's rewording of a text from the
   facts, null where the text cannot be written; code(signature, field), optional, why an option's signature, which is code and never reworded,
   cannot be written, else null; dir is the board's folder, from which a reference's file is read. Returns
   { verdict, options, notes } (options null when the entry gives none), or { why } when the entry cannot be written. */
const VERDICT_KINDS = ["build", "leave"], VERDICT_LISTS = ["bullets", "numbered"], OPTION_VERDICTS = ["accepted", "declined", "partial", "deferred"];
const VERDICT_FIELDS = ["row", "kind", "list", "statements", "options"], STATEMENT_FIELDS = ["text", "ref", "label"];
const OPTION_FIELDS = ["id", "name", "verdict", "why", "chosen", "summary", "wins", "signature", "link"];
const OPTION_ID = /^[a-z0-9][a-z0-9-]*$/;
const optionIdOf = name => (String(name).toLowerCase().replace(/`[^`]*`/g, m => m.slice(1, -1)).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "")) || "option";
function verdictEntry(e, dir, clean, code) {
  if (!e || typeof e !== "object" || Array.isArray(e)) return { why: "the entry is not an object" };
  const notes = [], odd = Object.keys(e).filter(k => !VERDICT_FIELDS.includes(k));
  if (odd.length) notes.push(`fields not read: ${odd.join(", ")}`);
  if (!VERDICT_KINDS.includes(e.kind)) return { why: `kind is build or leave (got ${JSON.stringify(e.kind == null ? null : e.kind)})` };
  if (e.list != null && !VERDICT_LISTS.includes(e.list)) return { why: `list is numbered, or left out (got ${JSON.stringify(e.list)})` };
  if (!Array.isArray(e.statements) || !e.statements.length) return { why: "no statement: a verdict is one statement or more" };
  const statements = [];
  for (let j = 0; j < e.statements.length; j++) {
    const s = e.statements[j], at = `statements[${j}]`;
    if (!s || typeof s !== "object" || Array.isArray(s)) return { why: `${at} is not { text, ref }` };
    const so = Object.keys(s).filter(k => !STATEMENT_FIELDS.includes(k)); if (so.length) notes.push(`${at}: fields not read: ${so.join(", ")}`);
    if (typeof s.text !== "string" || !s.text.trim()) return { why: `${at} has no text` };
    const text = clean(s.text, `${at}.text`); if (text == null) return { why: `${at}.text cannot be written as it stands (see the summary's enrich line)` };
    const R = parseRef(s.ref);
    if (!R) return { why: `${at}.ref ${JSON.stringify(s.ref == null ? null : s.ref)} is not a relative link to a Markdown section (<file>.md#<heading-anchor>)` };
    const file = path.resolve(dir, R.file);
    if (!fs.existsSync(file)) return { why: `${at}.ref names ${R.file}, which is not there from the board's folder` };
    if (!headingSlugs(fs.readFileSync(file, "utf8")).has(R.anchor)) notes.push(`${at}.ref ${s.ref.trim()}: ${R.file} has no heading #${R.anchor} (written; its section Chip is marked until the reference is corrected)`);
    const st = { text, ref: s.ref.trim() };
    if (s.label != null) { if (typeof s.label !== "string" || !s.label.trim()) return { why: `${at}.label is the reference's label ("§4.2"), or left out` }; st.label = s.label.trim(); }
    statements.push(st);
  }
  const verdict = { kind: e.kind, ...(e.list != null ? { list: e.list } : {}), statements };
  if (e.options == null) return { verdict, options: null, notes };
  if (!Array.isArray(e.options) || !e.options.length) return { why: "options is a list of the options weighed, or left out" };
  const options = [], seen = new Set(); let chosen = 0;
  for (let j = 0; j < e.options.length; j++) {
    const o = e.options[j], at = `options[${j}]`;
    if (!o || typeof o !== "object" || Array.isArray(o)) return { why: `${at} is not an option` };
    const oo = Object.keys(o).filter(k => !OPTION_FIELDS.includes(k)); if (oo.length) notes.push(`${at}: fields not read: ${oo.join(", ")}`);
    if (typeof o.name !== "string" || !o.name.trim()) return { why: `${at} has no name` };
    if (!OPTION_VERDICTS.includes(o.verdict)) return { why: `${at}.verdict is one of ${OPTION_VERDICTS.join(", ")} (got ${JSON.stringify(o.verdict == null ? null : o.verdict)})` };
    if (o.verdict !== "accepted" && (typeof o.why !== "string" || !o.why.trim())) return { why: `${at} is ${o.verdict}: it needs why` };
    if (o.chosen != null && typeof o.chosen !== "boolean") return { why: `${at}.chosen is true or false` };
    if (o.signature != null && (typeof o.signature !== "string" || !o.signature.trim())) return { why: `${at}.signature is the code as written, or left out` };
    const sigNo = o.signature != null && code ? code(o.signature, `${at}.signature`) : null; if (sigNo) return { why: `${at}.signature ${sigNo}` };
    if (o.link != null && (typeof o.link !== "string" || !o.link.trim())) return { why: `${at}.link is a relative link, or left out` };
    const id = o.id != null ? o.id : optionIdOf(o.name);
    if (typeof id !== "string" || !OPTION_ID.test(id)) return { why: `${at}.id ${JSON.stringify(id)} is not kebab-case` };
    if (seen.has(id)) return { why: `${at}.id ${id} is given twice${o.id == null ? " (derived from its name: give each option its id)" : ""}` };
    seen.add(id);
    const opt = { id };
    for (const k of ["name", "summary", "why", "wins"]) {
      if (o[k] == null) continue;
      if (typeof o[k] !== "string") return { why: `${at}.${k} is a text` };
      if (!o[k].trim()) continue;
      const t = clean(o[k], `${at}.${k}`); if (t == null) return { why: `${at}.${k} cannot be written as it stands (see the summary's enrich line)` };
      opt[k] = t;
    }
    opt.verdict = o.verdict;
    if (o.chosen === true) opt.chosen = true;
    if (o.signature != null) opt.signature = o.signature.trim();
    if (o.link != null) opt.link = o.link.trim();
    if (o.verdict === "accepted" || (o.verdict === "partial" && o.chosen === true)) chosen++;
    options.push(opt);
  }
  if (chosen !== 1) return { why: `exactly one option is accepted, or partial with chosen (found ${chosen})` };
  return { verdict, options, notes };
}
function sectionOf(md, anchor) {
  const hs = mdHeadings(md), i = hs.findIndex(h => h.slug === anchor); if (i < 0) return null;
  const h = hs[i], lines = String(md).replace(/\r\n/g, "\n").split("\n"), end = (hs.slice(i + 1).find(x => x.level <= h.level) || { line: lines.length }).line;
  const body = lines.slice(h.line, end).map(l => l.replace(/\s+$/, "")), text = body.join("\n").replace(/\n+$/, "");
  const hash = require("crypto").createHash("sha256").update(text).digest("hex").slice(0, 12);
  /* the first paragraph: up to the first heading of any level below this one */
  const own = lines.slice(h.line + 1, (hs[i + 1] || { line: lines.length }).line);
  /* a quote block's ">" marks (nested ones too) are dropped and its lines read as any others, so the excerpt quotes its words, never its
     markup; a line of marks alone is a blank line. A fence opened inside a quote closes inside it, or where the quote ends; one opened
     outside a quote closes outside one. */
  const QUOTE = /^ {0,3}(?:>[ \t]?)+/;
  let para = [], fence = null, fenceQuoted = false;
  for (const raw of own) {
    const quoted = QUOTE.test(raw), l = quoted ? raw.replace(QUOTE, "") : raw;
    if (fence && fenceQuoted && !quoted) fence = null;
    if (fence) { const c = (fenceQuoted ? l : raw).match(/^ {0,3}(`{3,}|~{3,})(.*)$/); if (c && c[1][0] === fence[0] && c[1].length >= fence.length && !c[2].trim()) fence = null; continue; }
    const f = l.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (f) { if (para.length) break; fence = f[1]; fenceQuoted = quoted; continue; }
    if (!l.trim()) { if (para.length) break; continue; }
    /* a table, a comment or a thematic break (a "---" rule) is no prose: it ends a paragraph and is never the excerpt */
    if (/^\s*\|/.test(l) || /^\s*<!--/.test(l) || /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/.test(l)) { if (para.length) break; continue; }
    para.push(l.trim().replace(/^(?:[-*+]|\d+[.)])\s+/, () => para.length ? "· " : ""));
  }
  let p = para.join(" ").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/__([^_]+)__/g, "$1").replace(/\s+/g, " ").trim();
  const { levelSpans, elideSpans } = require(path.resolve(__dirname, "..", "..", "system", "scripts", "levelrefs.js"));
  p = elideSpans(p, levelSpans(p));
  p = elideNamed(p);
  /* a private repository's name, cut to "…" in the quotation as in every quoted text (plan/RULES.md §1, "Private repositories"; privaterefs.js) */
  /* with no list to be had, nothing is elided here: a writer's guard (resolveBoard()) then writes nothing, and a check reads the hash alone */
  const PR = require(path.resolve(__dirname, "..", "..", "system", "scripts", "privaterefs.js")), privates = (() => { try { return PR.privatesOf(); } catch (e) { return new Set(); } })();
  p = PR.elidePrivate(p, privates).text;
  if (p.length > 600) p = p.slice(0, 600).replace(/\s+\S*$/, "") + " …";
  return { heading: PR.elidePrivate(h.text.replace(/\s+/g, " ").trim(), privates).text, paragraph: p, hash };
}
/* An excerpt's clauses that name the pipeline's agents or the approval flow (GUIDANCE.md §4; namerefs.js), each cut to "…": the clause
   runs from the last sentence, clause or list boundary before the name (". ", "; ", "· ", "! ", "? ") to the next one after it; a ";"
   or " ·" that ends it stays, a "." goes with it. A quote is never reworded, so the clause goes rather than the name alone, and the
   rest still reads as written: "It exists and holds the research commits; <a clause that names an agent>."
   becomes "It exists and holds the research commits; …". Every copy elides the same way, embed.js --refresh-excerpts included. */
function elideNamed(p) {
  const { nameSpans } = require(path.resolve(__dirname, "..", "..", "system", "scripts", "namerefs.js"));
  const spans = nameSpans(p); if (!spans.length) return p;
  const BEFORE = /(?:[.;!?]|·)\s+/g, ranges = [];
  spans.forEach(s => {
    let start = 0, m; BEFORE.lastIndex = 0;
    while ((m = BEFORE.exec(p)) && m.index < s.index) if (m.index + m[0].length <= s.index) start = m.index + m[0].length;
    const after = /[.;!?](?=\s|$)|\s·(?=\s|$)/g; after.lastIndex = s.end;
    const a = after.exec(p), end = a ? (a[0] === "." ? a.index + 1 : a.index) : p.length;
    const last = ranges[ranges.length - 1];
    if (last && start <= last.end) last.end = Math.max(last.end, end); else ranges.push({ start, end });
  });
  for (let i = ranges.length - 1; i >= 0; i--) p = p.slice(0, ranges[i].start) + "…" + p.slice(ranges[i].end);
  return p.replace(/…(?:\s*…)+/g, "…");
}
/* The label a reference shows, "(§4.2)": the statement's own label, else the heading's leading section number ("4.2", "A-3", "T-1", or a
   letter before a number: "R2", "R2.1"), else the heading itself (shortened); until an excerpt is copied, the section number its anchor
   names (refNumber, below: read from the referenced file's headings, or from the anchor alone and marked "?"), else the anchor.
   The board derives it the same way (stmtLabel()). */
const HEAD_NUM = /^((?:\d+\.)*\d+|[A-Z]\d+(?:\.\d+)*|[A-Z][A-Za-z0-9]?-[A-Za-z0-9]+)\.?(?=\s|$)/;
function refLabel(s) {
  if (s && typeof s.label === "string" && s.label.trim()) return s.label.trim();
  const h = s && s.excerpt && s.excerpt.heading, m = h && HEAD_NUM.exec(h);
  if (m) return "§" + m[1];
  if (h) return "§ " + (h.length > 32 ? h.slice(0, 31).replace(/\s+\S*$/, "") + "…" : h).replace(/`/g, "");
  const n = refNumberShown(s); if (n) return n.label + (n.from === "anchor" ? "?" : "");
  const r = parseRef(s && s.ref); return r ? "§ " + r.anchor : "§";
}
/* The section number a reference's anchor names, before its excerpt is copied (plan/RULES.md §2, "Statements"). GitHub's anchor drops the
   dots of a numbered heading ("4.2 The fix" → "42-the-fix"), so "42-…" may be §4.2 or §42. When the referenced Markdown is reachable
   from the board's folder, its headings decide: the numbered heading whose number, its dots dropped, leads the anchor ("4.2" for
   "42-…"; "A-3" for "a-3-…"), the one sharing most of the anchor where several do; heading numbers win. Only when the file is not there
   (or none of its numbered headings fits) is the anchor's leading number taken as it stands, and marked: { label: "§42", from: "anchor" },
   which the board shows "§42?". Returns { label, from: "headings" | "anchor" }, or null when the anchor leads with no number. */
function refNumberOf(dir, ref) {
  const r = parseRef(ref); if (!r) return null;
  const file = path.resolve(dir, r.file), root = treeRoot(dir) || path.resolve(dir);
  let md = null; if (!path.relative(root, file).startsWith("..")) { try { md = fs.readFileSync(file, "utf8"); } catch (e) { /* not there */ } }
  if (md != null) {
    const shared = (a, b) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i; };
    const fits = mdHeadings(md).map(h => { const m = HEAD_NUM.exec(String(h.text).replace(/<[^>]+>/g, "").trim()); return m ? { num: m[1], key: m[1].toLowerCase().replace(/\./g, ""), slug: h.slug } : null; })
      .filter(c => c && (r.anchor === c.key || r.anchor.startsWith(c.key + "-")));
    if (fits.length) { fits.sort((a, b) => shared(b.slug, r.anchor) - shared(a.slug, r.anchor) || b.key.length - a.key.length); return { label: "§" + fits[0].num, from: "headings" }; }
  }
  const lead = /^(\d+)(?=-|$)/.exec(r.anchor);
  return lead ? { label: "§" + lead[1], from: "anchor" } : null;
}
/* the refNumber a statement carries for its current reference (embed.js writes it; a stale one, for another ref, is not shown), else the
   anchor's leading number, marked: what the board shows when no file could be read */
function refNumberShown(s) {
  const ref = s && typeof s.ref === "string" ? s.ref.trim() : "", n = s && s.refNumber;
  if (n && typeof n === "object" && n.ref === ref && typeof n.label === "string" && /^§/.test(n.label)) return { label: n.label, from: n.from === "headings" ? "headings" : "anchor" };
  const r = parseRef(ref), lead = r && /^(\d+)(?=-|$)/.exec(r.anchor); return lead ? { label: "§" + lead[1], from: "anchor" } : null;
}
/* Every statement on a board that carries a reference: { s, at, row, col, i, j, cell } (i the Row's index, j the statement's, cell
   "verdict" or "asBuilt"). */
function statementRefs(plan) {
  const out = [];
  (Array.isArray(plan && plan.rows) ? plan.rows : []).forEach((r, i) => {
    if (!r || typeof r !== "object") return;
    stmtList(r.verdict).forEach((s, j) => out.push({ s, at: `rows[${i}] (${r.id}).verdict.statements[${j}]`, row: r, col: "verdict", i, j, cell: "verdict" }));
    stmtList(r.asBuilt).forEach((s, j) => out.push({ s, at: `rows[${i}] (${r.id}).asBuilt.statements[${j}]`, row: r, col: "built", i, j, cell: "asBuilt" }));
  });
  return out.filter(x => x.s.ref != null);
}
/* One statement named for its excerpt alone to be re-copied (embed.js --refresh-excerpt): "<row id>.verdict.statements[<j>]" or
   "<row id>.asBuilt.statements[<j>]", or with "rows[<i>]" for the row id, or as check.js names it, "rows[<i>] (<row id>).verdict.statements[<j>]".
   Returns a test of a statementRefs() entry, or null when the text names no statement in any of these forms. */
function statementPick(sel) {
  const m = /^(?:rows\[(\d+)\](?: \(([^()]*)\))?|([A-Za-z0-9][\w.-]*?))\.(verdict|asBuilt)\.statements\[(\d+)\]$/.exec(String(sel == null ? "" : sel).trim());
  if (!m) return null;
  const i = m[1] != null ? Number(m[1]) : null, id = m[2] != null ? m[2] : m[3], cell = m[4], j = Number(m[5]);
  return x => x.cell === cell && x.j === j && (i == null || x.i === i) && (id == null || (x.row && x.row.id) === id);
}
/* The section a reference names, read from the tree: { file (absolute), section } or { error }. The file must be a Markdown file in the
   board's tree (never outside it). */
function readRef(dir, ref) {
  const r = parseRef(ref); if (!r) return { error: "not a relative link to a Markdown section (<file>.md#<heading-anchor>)" };
  const file = path.resolve(dir, r.file), root = treeRoot(dir) || path.resolve(dir);
  if (path.relative(root, file).startsWith("..")) return { error: `${r.file} is outside the board's tree` };
  let md; try { md = fs.readFileSync(file, "utf8"); } catch (e) { return { error: `${r.file} does not exist from this folder` }; }
  const section = sectionOf(md, r.anchor);
  return section ? { file, section } : { error: `${r.file} has no heading #${r.anchor}` };
}
/* Copy each statement's excerpt (embed.js runs it before embedding, and apply-event.js with it): a statement whose reference resolves and
   that has no excerpt, or one copied from another reference (excerpt.ref differs), gets the section's heading, first paragraph and hash.
   An excerpt already copied for the same reference is kept, so a verdict is written once: when the plan section changes later, check.js
   warns (excerptDrift()) and a fill decides; opts.refresh true re-copies every excerpt (embed.js --refresh-excerpts), and a list of
   statements (statementPick()) re-copies theirs alone (embed.js --refresh-excerpt <statement>), as a fill decides per statement which still
   rests on its changed section. A listed statement that is not on the board, or whose reference names no section, throws, so nothing is
   written. Returns one line per change, and one for each listed excerpt that was current already. */
function copyExcerpts(plan, dir, opts) {
  const changes = [], R = opts && opts.refresh, all = statementRefs(plan);
  const picks = Array.isArray(R) ? R.map(sel => { const t = statementPick(sel);
    if (!t) throw new Error(`the statement ${JSON.stringify(sel)} is not named as <row id>.verdict.statements[<n>], <row id>.asBuilt.statements[<n>], or with rows[<i>] for the row id`);
    const hit = all.filter(t); if (!hit.length) throw new Error(`no statement ${sel} with a reference is on the board`);
    hit.forEach(x => { const g = readRef(dir, String(x.s.ref).trim()); if (g.error) throw new Error(`${x.at}: its reference ${String(x.s.ref).trim()} names no section (${g.error}), so its excerpt cannot be re-copied`); });
    return t; }) : null;
  const refresh = picks ? (x => picks.some(t => t(x))) : (() => !!R);
  all.forEach(x => {
    const ref = String(x.s.ref).trim();
    copyOne(x, ref, refresh(x));
    /* the reference's section number until an excerpt is copied (refNumberOf()); gone once one is */
    const e2 = x.s.excerpt, has = e2 && typeof e2 === "object" && e2.ref === ref, want = has ? null : refNumberOf(dir, ref), next2 = want ? { ref, ...want } : null;
    if (JSON.stringify(x.s.refNumber === undefined ? null : x.s.refNumber) === JSON.stringify(next2)) return;
    if (next2) { x.s.refNumber = next2; changes.push(`${x.at}: no excerpt of ${ref} yet; its section number ${next2.label} read from ${next2.from === "headings" ? "the file's headings" : "the anchor alone (marked: the file is not there)"}`); }
    else { delete x.s.refNumber; changes.push(`${x.at}: its section number dropped: the excerpt names it`); }
  });
  function copyOne(x, ref, again) {
    const e = x.s.excerpt;
    if (!again && e && typeof e === "object" && e.ref === ref) return;
    const got = readRef(dir, ref); if (got.error) return;
    /* the excerpt names a qa pass as the board does, "Quality Review N" (passnames.js); its hash is the section's, as written */
    const next = { ref, heading: PN.renamePassText(got.section.heading), paragraph: PN.renamePassText(got.section.paragraph), hash: got.section.hash };
    if (JSON.stringify(e || null) === JSON.stringify(next)) { if (again && picks) changes.push(`${x.at}: excerpt of ${ref} current already (${got.section.hash}): nothing re-copied`); return; }
    x.s.excerpt = next; changes.push(`${x.at}: excerpt of ${ref} ${e ? "re-copied" : "copied"} (${got.section.hash})`);
  }
  return changes;
}
/* The references whose section has changed, or gone, since the excerpt was copied (check.js warns on each): [{ at, ref, kind, want }],
   kind "missing" (no excerpt yet), "changed" (the section's hash differs, with pick, the statement as embed.js --refresh-excerpt names
   it), "gone" (the file or the heading is not there). */
function excerptDrift(plan, dir) {
  return statementRefs(plan).map(x => {
    const ref = String(x.s.ref).trim(), got = readRef(dir, ref), e = x.s.excerpt;
    if (got.error) return { at: x.at, ref, kind: "gone", why: got.error };
    if (!e || typeof e !== "object" || e.ref !== ref) return { at: x.at, ref, kind: "missing" };
    return e.hash !== got.section.hash ? { at: x.at, ref, kind: "changed", have: e.hash, want: got.section.hash, heading: got.section.heading, pick: `rows[${x.i}].${x.cell}.statements[${x.j}]` } : null;
  }).filter(Boolean);
}
/* Everything embed.js resolves from the folders on disk before it embeds an issue board: the issue links and the units' runs
   (linkIssueBoards()) and the statements' excerpts (copyExcerpts()); last, every qa pass the board names is named "Quality Review N"
   (passnames.js renamePasses()), whatever wrote it. First, an open board drops any sizing it holds (levels.js dropWorkLevels()) and stores
   its test sets by name (testslib.js storeSets()). Last of all, no private repository is named (plan/RULES.md §1, "Private repositories";
   privaterefs.js guardBoard()): an issue's title or an excerpt that names one has the name cut to "…", and any other text that names one
   throws, so nothing is written, but for a text a sweep of the rule keeps in its warning stage, warned in a line of its own (GUIDANCE.md §11,
   "A rule that can fail boards"). Returns one line per change. */
function resolveBoard(plan, dir, opts) { const lines = [...LV.dropWorkLevels(plan), ...require("./testslib.js").storeSets(plan), ...clearFoundation(plan), ...fillRoadmap(plan, dir), ...linkIssueBoards(plan, dir), ...refreshSystems(plan, dir), ...linkShared(plan, dir), ...copyExcerpts(plan, dir, opts), ...PN.renamePasses(plan)];
  return [...lines, ...require(path.resolve(__dirname, "..", "..", "system", "scripts", "privaterefs.js")).guardBoard(plan, "plan-board", `${plan && plan.folder ? plan.folder + "/" : ""}plan.json`)]; }
/* ---------- The foundation (plan/RULES.md §4, "The foundation") ----------
   A board's first state, laid at sized: by apply-event.js on the fast path, by new.js on the fallback when the fast path failed. foundationPlan() is the
   one laying: step null lays it not started, for the sized event to start in place (the fast path); a step lays it started (new.js).
   STEPS_BY_LEVEL, read at the laying from the level the request (or the team's local state) tells and never kept on the board (levels.js): a
   tracking issue runs its own steps up to its architecture, the Document step before its plan's land, the land's two steps, landing and merge
   (plan/RULES.md §3), then "sub-issues", its units filed after the merge; then "implementation" spans its units' runs, each on its
   own board laid at its own sized, from the first unit's start until the last unit lands, and "landed" follows (§3). A small fix runs no research
   (nothing is sent for it), so its line has no research step and its sized names plan; a small feature's line has the interview and the research. */
const STEPS_BY_LEVEL = {
  2: ["sizing", "plan", "branch", "implementation", "qa", "remediation", "document", "landing", "merge", "landed"],
  3: ["sizing", "interview", "research", "plan", "branch", "implementation", "qa", "remediation", "document", "landing", "merge", "landed"],
  4: ["sizing", "interview", "research", "architecture", "document", "landing", "merge", "sub-issues", "implementation", "landed"]};
/* The route line of a tracking board (plan/RULES.md §3, "The units' own runs" and "Branches"; §4, the steps-line row): its units are filed with
   nothing landing on the default branch first, each lands into one branch, the last included, and that branch merges into the default branch at
   the tracking issue's own landing, so its Document step, landing and merge come after its units' runs. Never laid: the team-raised steps-line puts a board on it, writing
   wip.steps and wip.line { name, into, at }. oneBranch() is the one test every reader takes, so a board with neither keeps every path as before. */
const ONE_BRANCH_STEPS = ["sizing", "interview", "research", "architecture", "sub-issues", "implementation", "document", "landing", "merge", "landed"];
const STEPS_LINES = { "one-branch": ONE_BRANCH_STEPS };
/* a branch's name as git takes one (git check-ref-format, its plain rules): no space or control character, none of ~ ^ : ? * [ \, no "..", "@{",
   "//", no leading "-" or "/", no trailing "/", "." or ".lock" */
const isBranchName = v => typeof v === "string" && v.length > 0 && v.length <= 255 && /^[\x21-\x7e]+$/.test(v) && !/[~^:?*[\\]|\.\.|@\{|\/\/|^[-/]|\/$|\.$|\.lock$/.test(v);
function oneBranch(plan) {
  const w = plan && plan.wip;
  return !!plan && plan.kind === "tracking" && isObj(w) && isObj(w.line) && w.line.name === "one-branch" && Array.isArray(w.steps) && JSON.stringify(w.steps) === JSON.stringify(ONE_BRANCH_STEPS);
}
/* the branch a route-line board's units land into, or null */
const lineInto = plan => oneBranch(plan) && isBranchName(plan.wip.line.into) ? plan.wip.line.into : null;
/* on the route line, whether the board stands before its units' runs (the step shown, or `step`, before implementation): the plan's own Document
   stages are recorded there, inside the sub-issues step */
const lineBeforeUnits = (plan, step) => { const L = plan.wip.steps, s = step || shownStep(plan.wip); return !s || (L.includes(s) && L.indexOf(s) < L.indexOf("implementation")); };
/* the units a tracking board counts (dropped, deferred and left-for-later ones aside) */
const countedUnits = plan => ((plan && plan.rows) || []).filter(r => r && r.unit && !["dropped", "deferred"].includes(((r.asBuilt || {}).state) || "pending") && !leftForLater(r));
/* The default branch as git in `root` names it (plan/RULES.md §4, the steps-line row): origin/HEAD's branch, else origin/main or origin/master where
   the tree holds one; null where git cannot tell */
function defaultBranchOf(root) {
  const git = (...a) => { try { return require("child_process").spawnSync("git", ["-C", path.resolve(root), ...a], { encoding: "utf8", windowsHide: true, timeout: 8000 }); } catch (e) { return { status: 1, stdout: "" }; } };
  const h = git("symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD");
  if (h.status === 0 && /^origin\/\S+$/.test(String(h.stdout).trim())) return String(h.stdout).trim().slice("origin/".length);
  return ["main", "master"].find(b => git("rev-parse", "--verify", "--quiet", `refs/remotes/origin/${b}`).status === 0) || null;
}
/* Where a merge commit sits, by git in `root`: "default" when the default branch (origin/<def>) holds it, "elsewhere" when it does not, null
   where git cannot tell (the commit or the branch not in this tree) */
function mergePlace(root, sha, def) {
  if (!/^[0-9a-f]{7,40}$/i.test(String(sha || "")) || !isBranchName(def)) return null;
  const git = (...a) => { try { return require("child_process").spawnSync("git", ["-C", path.resolve(root), ...a], { encoding: "utf8", windowsHide: true, timeout: 8000 }); } catch (e) { return { status: 2 }; } };
  if (git("rev-parse", "--verify", "--quiet", `${sha}^{commit}`).status !== 0 || git("rev-parse", "--verify", "--quiet", `refs/remotes/origin/${def}`).status !== 0) return null;
  const r = git("merge-base", "--is-ancestor", sha, `refs/remotes/origin/${def}`);
  return r.status === 0 ? "default" : r.status === 1 ? "elsewhere" : null;
}
/* a system's entry on a board: the registry's, else (a slug the registry does not know) the slug itself, in the neutral colour, with no board */
const systemEntry = (reg, slug) => (reg && reg.info(slug)) || { slug, name: slug, slot: 0, top: slug, status: "built", board: null };
function foundationPlan(skeleton, o) {
  const plan = JSON.parse(JSON.stringify(skeleton)); delete plan.$comment;
  const step = o.step || null, now = o.now;
  Object.assign(plan, {
    repo: o.repo || plan.repo,
    issue: o.issue, slug: o.name, folder: o.rel, kind: o.kind,
    title: o.title != null ? o.title : plan.title,
    issueTitle: o.issueTitle !== undefined ? o.issueTitle : plan.issueTitle,
    function: o.function != null ? o.function : plan.function,
    status: "planned",
    // the run's start: the plan phase's first bound on a landed board's Timeline tile (plan/RULES.md §2, "The KPI tiles"); a board not started takes it from its sized event
    sized: step ? now : null,
    // parent.board is set by embed.js (and apply-event.js), from the folders on disk: "../dashboard.html" only when the parent folder holds a board
    parent: o.parent || null,
    ...(o.fixOf ? { fixOf: o.fixOf } : {}),
    branch: o.branch || null,
    baseline: o.baseline,
    asBuilt: null,
    systems: o.systems,
    wip: { step, since: now, updated: now, detail: "", steps: STEPS_BY_LEVEL[o.level] || STEPS_BY_LEVEL[o.kind === "tracking" ? 4 : 3], current: !step || step === "research" ? [] : glowFor(step) /* the step-to-column map, plan/RULES.md §3; a new board has no rows, and during research planning a board with no rows glows nothing */, questions: [] /* the research questions, each with its state, from research-started (plan/RULES.md §3) */, research: null /* the research phase, from research-planning */, interview: [] /* the interview questions, answered or waiting */, plan: null /* the plan pass: writing, or a re-pass */, stages: [] /* the implementation stages, from plan.md */, remediation: null, open: [] /* the open points raised during the run, until resolved */, event: step ? { name: "sized", at: now } : null /* the last event (plan/RULES.md §4) */, history: step ? { sizing: [{ since: null, ended: now, endedBy: "sized", to: step }] } : {} /* the finished steps, frozen as they end (plan/RULES.md §3, "Finished steps"): sizing ends here */, next: null, qa: [], qaMax: 3, waitingOn: null, resume: null, blockers: { waitsOn: [], blocks: [] }, landing: null },
    // impact is written at plan acceptance from consequences.md (impact.md in an older folder) and reconciled at the landing (plan/RULES.md
    // §2, Consequences); until then the Consequences tab says that nothing is recorded yet
    milestones: [], trail: [], rows: [], impact: null, tests: null, roadmap: null, followUps: [], documents: [], notes: {}
  });
  return plan;
}
/* What a foundation laid on the fast path has still to be written (plan/RULES.md §4, "The foundation"), read from the data, so a fill needs
   no second write to say it is done: plan.foundation { at, function?, considered? } records the laying, function the stand-in sentence the
   function was laid with, considered that the Considered column comes at sized too (a sub-issue of a signed-off tracking plan). The function
   is unwritten while it is still that sentence; the Gap column while the board has no rows; the Considered column, where it comes at sized,
   while no row has an option. A tracking board has no column to write at sized: its rows are its units, written at the architecture's sign-off.
   The template's fillingOf() is the same rule for the columns. */
function foundationFilling(plan) {
  const F = plan && plan.foundation; if (!F || typeof F !== "object") return { function: false, columns: [] };
  const rows = Array.isArray(plan.rows) ? plan.rows : [], columns = [];
  if (plan.kind !== "tracking") { if (!rows.length) columns.push("gap"); if (F.considered && !rows.some(r => r && Array.isArray(r.options) && r.options.length)) columns.push("considered"); }
  return { function: typeof F.function === "string" && plan.function === F.function, columns };
}
/* the marker goes once everything it names is written, at the embed that follows the fill */
function clearFoundation(plan) {
  if (!plan || plan.foundation == null) return [];
  const f = foundationFilling(plan); if (f.function || f.columns.length) return [];
  delete plan.foundation; return ["foundation: every part written, plan.foundation cleared"];
}
/* The issue on the tracker, for a foundation with no title or function of its own: its title and body, {} where it cannot tell (DASHBOARDS_GH: the verify cases' stub). */
function ghIssue(repo, n) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(String(repo || "")) || !Number.isInteger(n) || n <= 0) return {};
  const gh = process.env.DASHBOARDS_GH || "gh", viaNode = /\.js$/i.test(gh);
  try {
    const r = require("child_process").spawnSync(viaNode ? process.execPath : gh, [...(viaNode ? [gh] : []), "issue", "view", String(n), "--repo", repo, "--json", "title,body"], { encoding: "utf8", timeout: 8000, windowsHide: true });
    if (r.status !== 0 || !r.stdout) return {};
    const j = JSON.parse(r.stdout); return j && typeof j === "object" ? { title: typeof j.title === "string" ? j.title : null, body: typeof j.body === "string" ? j.body : null } : {};
  } catch (e) { return {}; }
}
/* An issue body's first plain paragraph, on one line: no heading, list, table, quote, fence or comment, none that only leads into a list; cut at a sentence's end within limit, and left out when no sentence ends there. */
function firstParagraph(body, limit) {
  const max = limit || 420;
  const p = String(body || "").replace(/\r\n/g, "\n").split(/\n\s*\n/).map(x => x.trim()).find(x => x && !/^(#|[-*+] |\d+[.)] |>|\||```|<!--)/.test(x) && !x.includes("\n|") && !/:$/.test(x));
  if (!p) return null;
  const one = p.replace(/\s+/g, " ");
  if (one.length <= max) return one;
  const cut = one.slice(0, max), end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("; "));
  return end > 40 ? cut.slice(0, end + 1).replace(/;$/, ".") : null;
}
/* An issue board's systems, kept current with the registry while its run is in flight (the defect: the entries were a snapshot taken at
   sized, so a system the run builds stayed "planned" with no board, its header said "· planned" and its board was never linked, even once
   the pre-merge refresh had built it and given it a board). At every embed of a board that is neither landed nor cancelled (status built or
   abandoned: kept as it landed, GUIDANCE.md §11), each entry takes the registry's status and board (under the key the entry already uses,
   "board" or the older "page") and colour slot (an archived system holds none, palette.js colourSlots()); its slug and name are left as they are. Returns the changes, one line each. */
function refreshSystems(plan, dir) {
  if (!plan || !Array.isArray(plan.systems) || ["built", "abandoned"].includes(plan.status)) return [];
  const root = treeRoot(dir); if (!root) return [];
  let R = null; try { R = registry(root); } catch (e) { return []; } if (!R) return [];
  const out = [];
  plan.systems.forEach(s => { if (!s || typeof s.slug !== "string") return; const i = R.info(s.slug); if (!i) return;
    if (typeof i.status === "string" && s.status !== i.status) { out.push(`systems ${s.slug}: status ${s.status} → ${i.status}`); s.status = i.status; }
    const key = Object.prototype.hasOwnProperty.call(s, "board") || !Object.prototype.hasOwnProperty.call(s, "page") ? "board" : "page", b = i.board || null;
    if ((s[key] || null) !== b) { out.push(`systems ${s.slug}: ${key} ${s[key] || null} → ${b}`); s[key] = b; }
    if (Number.isInteger(i.slot) && (s.slot || 0) !== i.slot) { out.push(`systems ${s.slug}: slot ${s.slot || 0} → ${i.slot}`); s.slot = i.slot; }
    /* a plain system's top is what the boards read its plain ink from (palette.js isPlainName()) */
    if (i.plain && s.top !== i.top) { out.push(`systems ${s.slug}: top ${s.top || null} → ${i.top}`); s.top = i.top; } });
  return out;
}
/* An issue board's roadmap (plan/RULES.md §5, "An issue board's Context"; without it every unit board under a tracking issue would keep
   roadmap null, and its Context say "no tracking parent"): a sub-issue's board whose plan.roadmap is unset
   takes the repository roadmap item that claims it, through its parent tracking issue. The first source that names it: the repository
   work board's data (docs/plans/.live/board.json of this tree, then of the main checkout, then the committed docs/plans/board.json),
   its titles the tracker's, verbatim; else the parent tracking board in the folder above (its issueTitle, its units in landing order,
   each unit's title its own board's issueTitle where that board is in the tree, else none); else the parent's roadmap.md alone (its item
   for this issue, roadmapDocItem(), the issue's own title; no other item, since the document names none by number). The item claiming the
   board carries its section of the parent's roadmap.md (ref, section) wherever that document names it. Filled once, while unset (embed.js,
   so new.js and every event). A tracking board takes one only when it is nested under another tracking issue (it has a parent), and
   not once it is closed: its own roadmap is its units, this one names the parent's roadmap item it is (KotlinBottools #2;
   plan/RULES.md §2, "The Context's roadmap"). Returns { roadmap, from } or null. */
function roadmapFor(plan, dir) {
  if (!plan || !isObj(plan.parent) || !Number.isInteger(plan.parent.issue)) return null;
  if (plan.kind === "tracking" && ["built", "abandoned"].includes(plan.status)) return null;
  const n = plan.parent.issue, me = plan.issue, root = treeRoot(dir), roots = [], doc = roadmapDocItem(plan, dir);
  const mark = r => { const it = doc && r.roadmap.items.find(i => i.issue === me); if (it) Object.assign(it, doc); return r; };
  if (root) roots.push(root);
  try { const common = require("child_process").execFileSync("git", ["-C", path.resolve(dir), "rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], windowsHide: true }).trim();
    const main = path.dirname(common); if (main && !roots.some(r => path.resolve(r) === path.resolve(main))) roots.push(main); } catch (e) { /* not a git tree */ }
  const files = [...roots.map(r => path.join(r, "docs", "plans", ".live", "board.json")), ...roots.map(r => path.join(r, "docs", "plans", "board.json"))];
  for (const f of files) { let b = null; try { b = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { continue; }
    const m = (Array.isArray(b.roadmap) ? b.roadmap : []).find(x => x && x.issue === n && (x.items || []).some(i => i && i.issue === me));
    if (m) return mark({ from: path.relative(root || path.resolve(dir), f).split(path.sep).join("/"), roadmap: { issue: n, title: m.title || null, asOf: b.asOf || (b.generated || "").slice(0, 10) || null,
      items: m.items.filter(i => i && Number.isInteger(i.issue)).map(i => ({ issue: i.issue, title: i.title || null, ...(i.state ? { state: i.state } : {}), ...(i.stateReason ? { stateReason: i.stateReason } : {}) })) } }); }
  const up = parentFolder(dir, plan); let tp = null;
  if (up) { try { tp = JSON.parse(fs.readFileSync(path.join(up, "plan.json"), "utf8")); } catch (e) { tp = null; } }
  const units = tp ? (tp.rows || []).filter(r => r && r.unit && Number.isInteger(r.unit.issue)).sort((a, b) => (a.unit.n || 0) - (b.unit.n || 0)) : [];
  if (units.some(r => r.unit.issue === me)) {
    const titleOf = u => { const sp = subIssuePlan(up, u); return sp && typeof sp.issueTitle === "string" && sp.issueTitle ? sp.issueTitle : null; };
    return mark({ from: "the parent tracking board", roadmap: { issue: n, title: tp.issueTitle || null, asOf: ((tp.wip || {}).updated || "").slice(0, 10) || null, items: units.map(r => ({ issue: r.unit.issue, title: titleOf(r.unit) })) } });
  }
  if (!doc) return null;
  return { from: "the parent's roadmap.md", roadmap: { issue: n, title: tp && typeof tp.issueTitle === "string" && tp.issueTitle ? tp.issueTitle : null, asOf: null,
    items: [{ issue: me, title: typeof plan.issueTitle === "string" && plan.issueTitle ? plan.issueTitle : null, ...doc }] } };
}
/* The item of the parent's roadmap.md that claims a board, or null: roadmap.md in the parent's folder (the folder above the board's
   tracked folder, named <parent>-<slug>), and in it the one heading whose own text (to the next heading) links into the board's folder
   ("](<folder>/…)"), else the one heading that is the issue's title, or its title before the first ": ". Several headings that fit, or
   none, name nothing: nothing is guessed. Returns { ref, section }: the section, relative to the board's folder, with GitHub's anchor
   ("../roadmap.md#phase-0--history-rewrite"), and its heading, its code spans' backticks dropped; a heading that names a sizing or an
   internal name gives the ref alone (GUIDANCE.md §4). */
function roadmapDocItem(plan, dir) {
  if (!plan || !isObj(plan.parent) || !Number.isInteger(plan.parent.issue)) return null;
  const root = treeRoot(dir), own = root && typeof plan.folder === "string" && plan.folder ? path.join(root, ...plan.folder.split("/")) : path.resolve(dir);
  const up = path.dirname(own), base = path.basename(own);
  if (!path.basename(up).startsWith(plan.parent.issue + "-")) return null;
  let md; try { md = fs.readFileSync(path.join(up, "roadmap.md"), "utf8"); } catch (e) { return null; }
  const lines = md.replace(/\r\n/g, "\n").split("\n"), all = mdHeadings(md);
  const ownText = (h, i) => lines.slice(h.line + 1, (all[i + 1] || { line: lines.length }).line).join("\n");
  const esc = base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), linksIn = new RegExp(`\\]\\((?:\\./)?${esc}/`);
  const cands = all.map((h, i) => ({ h, i })).filter(x => x.h.level >= 2);
  let hit = cands.filter(x => linksIn.test(ownText(x.h, x.i)));
  if (hit.length !== 1) {
    const t = typeof plan.issueTitle === "string" ? plan.issueTitle.replace(/\s+/g, " ").trim() : "", head = t.split(": ")[0].trim();
    const plain = x => x.h.text.replace(/`/g, "").replace(/\s+/g, " ").trim(), byTitle = t ? (hit.length ? hit : cands).filter(x => plain(x) === t || plain(x) === head) : [];
    hit = byTitle.length === 1 ? byTitle : [];
  }
  if (hit.length !== 1) return null;
  const h = hit[0].h, section = h.text.replace(/`/g, "").replace(/\s+/g, " ").trim();
  const { levelRefs } = require(path.resolve(__dirname, "..", "..", "system", "scripts", "levelrefs.js"));
  const { nameRefs } = require(path.resolve(__dirname, "..", "..", "system", "scripts", "namerefs.js"));
  return { ref: `../roadmap.md#${h.slug}`, ...(section && !levelRefs(section).length && !nameRefs(section).length ? { section } : {}) };
}
function fillRoadmap(plan, dir) { if (!plan || plan.roadmap) return []; const r = roadmapFor(plan, dir); if (!r) return [];
  plan.roadmap = r.roadmap; return [`roadmap: unset → #${r.roadmap.issue} and its ${r.roadmap.items.length} items, from ${r.from}`]; }
/* The shared boards a board links (GUIDANCE.md §5; plan/RULES.md §1, "Links"), from the files on disk: the committed repository work board
   (workBoard, docs/plans/index.html), the repository state board (repoBoard, docs/dashboards/index.html) and each of the board's systems'
   boards (boards, by slug; repoPage and pages on a board whose template is older, linkKeys()), each relative to the board's folder and present only while its file exists, so the board never links a
   missing file. embed.js writes them at every embed; check.js fails one whose file is gone. */
function sharedLinks(plan, dir) {
  const root = treeRoot(dir); if (!root || !plan) return {};
  let html = null; try { html = fs.readFileSync(path.join(path.resolve(dir), "dashboard.html"), "utf8"); } catch (e) { /* no board yet: the current keys */ }
  const K = linkKeys(html);
  const rel = f => path.relative(path.resolve(dir), path.join(root, ...f.split("/"))).split(path.sep).join("/"), want = {};
  if (fs.existsSync(path.join(root, "docs", "plans", "index.html"))) want.workBoard = rel("docs/plans/index.html");
  if (fs.existsSync(path.join(root, "docs", "dashboards", "index.html"))) want[K.repo] = rel("docs/dashboards/index.html");
  const boards = {}; (Array.isArray(plan.systems) ? plan.systems : []).forEach(s => { const b = boardPath(s); if (s && typeof s.slug === "string" && b && !/^[a-z]+:/i.test(b) && fs.existsSync(path.join(root, ...b.split("/")))) boards[s.slug] = rel(b); });
  if (Object.keys(boards).length) want[K.systems] = boards;
  return want;
}
function linkShared(plan, dir) { if (!plan) return []; const want = sharedLinks(plan, dir); if (JSON.stringify(plan.links === undefined ? null : plan.links) === JSON.stringify(want)) return [];
  const was = plan.links; plan.links = want; return [`links: ${was === undefined ? "unset" : JSON.stringify(was)} → ${JSON.stringify(want)}`]; }

/* The embedded block of a board: <script type="application/json" id="<id>"> … </script>. */
const openTag = id => `<script type="application/json" id="${id}">`;
function readBlock(html, id) {
  const OPEN = openTag(id), a = html.indexOf(OPEN), b = a < 0 ? -1 : html.indexOf("</script>", a + OPEN.length);
  if (a < 0 || b < 0) return null;
  return html.slice(a + OPEN.length, b);
}
function writeBlock(html, id, json) {
  const OPEN = openTag(id), a = html.indexOf(OPEN);
  if (a < 0) throw new Error(`no <script type="application/json" id="${id}"> block`);
  const b = html.indexOf("</script>", a + OPEN.length);
  if (b < 0) throw new Error(`unterminated ${id} block`);
  // "</script" inside a JSON string would end the block early; "<\/script" is the same string once parsed.
  /* the block takes the page's line endings, its two boundaries and its lines alike, so a CRLF page stays CRLF throughout */
  const eol = /\r\n/.test(html.slice(0, a) + html.slice(b)) ? "\r\n" : "\n";
  const body = eol + json.replace(/<\/script/gi, "<\\/script").replace(/\s*$/, "").replace(/\r?\n/g, eol) + eol;
  return html.slice(0, a + OPEN.length) + body + html.slice(b);
}

/* Every plan.json under docs/plans/, with its folder relative to the repository root. */
function findPlans(root) {
  const base = path.join(root, "docs", "plans"), found = [];
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).forEach(d => {
    if (!d.isDirectory() || d.name.startsWith("_") || d.name.startsWith(".") || d.name === "research" || d.name === "superseded") return;
    const p = path.join(dir, d.name);
    if (fs.existsSync(path.join(p, "plan.json"))) found.push({ dir: p, folder: path.relative(root, p).split(path.sep).join("/") });
    walk(p);
  });
  if (fs.existsSync(base)) walk(base);
  return found;
}

/* A sub-issue's own board, seen from its tracking board's folder `dir` (plan/RULES.md §1, "Links to a sub-issue"): the unit's
   folder when it is a relative folder holding dashboard.html, else the folder directly inside the tracking folder named
   <issue>-<slug> that holds one. Returns { board, folder } as paths relative to `dir` ("61-build-logic/dashboard.html",
   "61-build-logic/"), or null when no board exists in this tree, so a board link is made only to a file that exists. */
function subIssueBoard(dir, unit) {
  if (!unit || !Number.isInteger(unit.issue) || unit.issue <= 0) return null;
  const f = typeof unit.folder === "string" && unit.folder.trim() && !/^[a-z][a-z0-9+.-]*:/i.test(unit.folder)
    ? unit.folder.trim().replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/?$/, "/") : null;
  if (f && fs.existsSync(path.join(dir, f, "dashboard.html"))) return { board: viewLink(dir, f + "dashboard.html"), folder: f };
  let names = [];
  try { names = fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory() && d.name.startsWith(unit.issue + "-")).map(d => d.name).sort(); } catch (e) { /* no folder */ }
  const hit = names.find(n => fs.existsSync(path.join(dir, n, "dashboard.html")));
  return hit ? { board: viewLink(dir, hit + "/dashboard.html"), folder: hit + "/" } : null;
}

/* Link every unit of a tracking board to its sub-issue's board, from the folders on disk (embed.js runs it before embedding, so
   nobody writes these links by hand): unit.board becomes the board's relative path when it exists in this tree, and null when
   it does not (a link to a file that is not there would be dead); unit.folder is filled in when it was unset. Returns one line
   per change; an issue board, or a tracking board whose links are already right, returns []. */
function linkSubIssueBoards(plan, dir) {
  const changes = [];
  if (!plan || plan.kind !== "tracking") return changes;
  (plan.rows || []).forEach(r => {
    const u = r.unit; if (!u || !Number.isInteger(u.issue)) return;
    const hit = subIssueBoard(dir, u), want = hit ? hit.board : null;
    if ((u.board || null) !== want && (want || "board" in u)) {
      changes.push(`#${u.issue}: unit.board ${u.board ? JSON.stringify(u.board) : "unset"} → ${want ? JSON.stringify(want) : "null (no board in this tree)"}`);
      u.board = want;
    }
    if (hit && !u.folder) { u.folder = hit.folder; changes.push(`#${u.issue}: unit.folder unset → "${hit.folder}"`); }
  });
  return changes;
}

/* The live run of a tracking board's units (plan/RULES.md §3, "The units' own runs"). While a tracking board is live, each unit in
   its wip.current whose sub-issue has a board in this tree carries unit.live: a mirror of that board's run state, its wip as the
   pipeline last left it (step, since, updated, detail, steps, waitingOn, resume, qa, qaMax) plus
   its status and branch. Nobody writes it by hand: embed.js writes it from the sub-issue's plan.json at every embed of the tracking
   board, and every embed of a sub-issue's board re-embeds its parent's (embed.js), so the mirror follows each event of the unit's
   run. A unit that is not in progress, or has no board, or a tracking board that has landed or was cancelled, carries none. */
const trackingLive = plan => !["built", "abandoned"].includes(plan.status) && !["landed", "cancelled"].includes((plan.wip || {}).step);
function unitRun(sub) {
  const w = (sub && sub.wip) || {};
  const run = { step: w.step || null, since: w.since || null, updated: w.updated || w.since || null, detail: w.detail || "",
    steps: Array.isArray(w.steps) ? w.steps : [], waitingOn: w.waitingOn || null, resume: w.resume || null,
    qa: Array.isArray(w.qa) ? w.qa : [], qaMax: w.qaMax || null, status: sub.status || null, branch: sub.branch || null };
  Object.assign(run, panelFacts(sub));
  /* the finished steps the unit's board kept no snapshot of, reconstructed from what survives on it (its trail, milestones, stages,
     qa passes), so the tracking board shows them as the unit's own board does (plan/RULES.md §3, "Finished steps") */
  const recon = reconstructSteps(sub); if (Object.keys(recon).length) run.recon = recon;
  return run;
}
/* ---------- Finished steps (plan/RULES.md §3, "Finished steps") ----------
   When a step ends, apply-event.js freezes the step panel's facts into wip.history.<step>, an array of the step's visits, oldest first:
   { since, ended, endedBy, to, held, event, detail, open, …the step's own facts }. A visit ends when the step the panel shows (a halt's or an
   escalation's resume step, else wip.step) changes, or, at remediation, when the qa pass it answers changes (each remediation loop is a
   visit of its own); every qa verdict is a visit of qa, the pass it returned, even when the run reached it from remediation. The step's
   own facts, per step (HISTORY_FIELDS): the interview's questions, the research phase and questions, a tracking board's architecture
   stages, the plan's pass, the branch, the
   stage list, the qa passes of the visit, the remediation loop (with the pass it answers), a tracking board's units filed or with a
   board. Each is taken as it stood when the step ended: after the ending event, unless that event cleared it or replaced it with the
   next visit's (a new remediation loop), then before. Deterministic and idempotent: the same event twice freezes nothing more. */
const HISTORY_FIELDS = { sizing: [], interview: ["interview"], research: ["research", "questions"], architecture: ["architecture"], plan: ["plan"], branch: ["branch"],
  implementation: ["stages"], qa: ["qa"], remediation: ["remediation", "qa"], "sub-issues": ["units"], boards: ["units"], document: ["document"], landing: [], "state-boards": [], merge: [] };
const HISTORY_STEPS = Object.keys(HISTORY_FIELDS);
/* The run's steps (plan/RULES.md §3): the Document step between qa (or remediation) and the land, then the land in two steps,
   landing and merge, then landed. "state-boards" is no step of a new run: the state boards are the Document step's state-boards stage; a
   board that met the older three landing steps (landing, state-boards, merge) keeps them where its run reached its
   landing before the change (documentSteps()). */
const STEP_ORDER = ["sizing", "interview", "research", "architecture", "plan", "branch", "implementation", "qa", "remediation", "document", "landing", "merge", "landed"];
/* The Document step's stages (plan/RULES.md §3, §4, "document"): the ids the pipeline sends in facts.tasks,
   each with the name a board shows when the event gives none, in the order a board lists them. The team raises the state-boards stage
   itself when it accepts the run's state-boards request, inside the Document step, and the document-landing stage, the step's last, itself
   (TEAM_TASKS): current once the state boards finish, done just before the commit, so the committed board does not read that commit as in
   progress. A run's list need not name it (apply-event.js mergeTasks()). Another id is kept with the name the event gives. */
const DOC_TASKS = [["documentation-review", "Documentation review"], ["reconcile-documentation", "Reconcile the documentation"], ["dokka-check", "Dokka check"],
  ["reconcile-plan", "Reconcile the plan and its consequences"], ["readme-changelog", "README and CHANGELOG"], ["state-boards", PN.TASK_NAME["state-boards"]], ["document-landing", PN.TASK_NAME["document-landing"]]];
const DOC_TASK_NAMES = Object.fromEntries(DOC_TASKS);
const DOC_LANDING_TASK = "document-landing", TEAM_TASKS = ["state-boards", DOC_LANDING_TASK];
/* The land (plan/RULES.md §3): landing (the land accepted), merge (the pull request merged), then landed; on an older line
   a third step, state-boards (the pre-merge refresh), stood between them. LANDING_STEPS keeps the three of the older
   line, as a board that landed in it (or reached its landing in it) keeps them. */
const LANDING_STEPS = ["landing", "state-boards", "merge"];
/* A steps line brought up to the current one at any event of a board in flight (apply-event.js), from where its run stands (cur, the step
   the panel shows): a line with "landing" alone, or with the older three landing steps, takes the Document step before its
   landing and merge after it, and loses state-boards, while its run has not reached its landing; a run already at its landing (or past it)
   keeps the three landing steps (a line with landing alone takes state-boards and merge, as the older line had them), so a step it visited
   stays on its line. A board that landed before keeps its line. */
function documentSteps(steps, cur) {
  if (!Array.isArray(steps)) return steps; const i = steps.indexOf("landing"); if (i < 0) return steps;
  const reached = !!cur && steps.includes(cur) && steps.indexOf(cur) >= i;
  const old = steps.includes("state-boards");
  if (reached || (old && cur === "state-boards")) {
    if (LANDING_STEPS.slice(1).every(s => steps.includes(s)) || steps.includes("document")) return steps;
    const out = steps.filter(s => !LANDING_STEPS.slice(1).includes(s)), j = out.indexOf("landing"); out.splice(j + 1, 0, ...LANDING_STEPS.slice(1)); return out;
  }
  if (steps.includes("document") && steps.includes("merge") && !old) return steps;
  const out = steps.filter(s => s !== "state-boards" && s !== "document" && s !== "merge"), j = out.indexOf("landing");
  out.splice(j, 0, "document"); out.splice(j + 2, 0, "merge"); return out;
}
/* the older name: an older line brought up (the older three landing steps once the run has reached its landing, else the
   Document step and the two landing steps) */
const landingSteps = (steps, cur) => documentSteps(steps, cur);
const isObj = v => v != null && typeof v === "object" && !Array.isArray(v);
const nonEmpty = v => Array.isArray(v) ? v.length > 0 : isObj(v);
const clone = v => v == null ? v : JSON.parse(JSON.stringify(v));
/* the step the panel shows: the one a halt or an escalation stopped in, else wip.step */
const shownStep = w => w && ["halted", "escalated"].includes(w.step) ? (w.resume || null) : (w && w.step) || null;
/* whether a land step's visit is on the record, running or frozen: the visit that starts at `at`, or with no `at` any visit of the step (plan/RULES.md §4, "The live view of a landing": raised again, it changes nothing, whichever events came since) */
const landVisit = (w, step, at) => { const x = w || {}, H = x.history && Array.isArray(x.history[step]) ? x.history[step] : []; return at ? (x.step === step && x.since === at) || H.some(v => v && v.since === at) : x.step === step || H.length > 0; };
/* a visit's key: the step shown, and at remediation the qa pass its loop answers */
const visitKey = w => { const s = shownStep(w); return !s ? null : s === "remediation" ? `remediation#${(w.remediation && w.remediation.pass) || ""}` : s; };
const FINAL_QA = ["approved", "changes-requested"];
const historyOf = w => isObj(w && w.history) ? w.history : {};
const frozenPasses = H => new Set((Array.isArray(H.qa) ? H.qa : []).flatMap(v => (Array.isArray(v && v.qa) ? v.qa : []).filter(p => p && FINAL_QA.includes(p.verdict)).map(p => p.pass)));
const unitCount = (plan, step) => { const units = (Array.isArray(plan.rows) ? plan.rows : []).filter(r => r && r.unit);
  return { done: units.filter(r => step === "sub-issues" ? Number.isInteger(r.unit.issue) && r.unit.issue > 0 : typeof r.unit.board === "string" && !!r.unit.board.trim()).length, total: units.length }; };
const lastEnded = H => Object.values(H).flatMap(vs => Array.isArray(vs) ? vs : []).map(v => v && v.ended).filter(x => typeof x === "string" && !isNaN(Date.parse(x))).sort((x, y) => Date.parse(x) - Date.parse(y)).pop() || null;
const openOf = w => (Array.isArray(w.open) ? w.open : []).filter(x => x && typeof x.text === "string" && x.text.trim() && !x.resolved);
/* ---------- The waits on the user (plan/RULES.md §2, "Waits on the user are not active time") ----------
   The time the run waits on the user is waiting, not active time: no visit's duration and no Timeline figure counts it. A wait is the run
   waiting on the user, whatever event put it there: no list of event types defines one (waitsOnUser(), below). wip.waits records each wait,
   oldest first: { step, since, ended, by } — the step the run waited in, when it began to wait, when the answer came (null while it waits)
   and by, the event that marked it: the event that put the board into its record of the wait (today a halt or an escalation), the wait
   running until the event that takes the board out of it, resumed or any other; or "open-points" (a resumed on a board that recorded no
   wait, after an event that left open points unresolved, or with a resumed that resolves one: the question was put at the board's last
   event, and the wait runs from that event's time to the resumed's). The visit running when the
   question is put ends there (held: "ended, waiting on you"), and the step's next visit starts at the answer, so a step a wait
   interrupts has two visits, "plan · visit 1" and "plan · visit 2", as a step the run comes back to has. A wait is a fact of the
   record, never guessed: a resumed with neither a stop before it nor an open point records none. waitSteps() writes them, freezeSteps()
   splits the visits around them, timelineSteps() leaves them out of the bar and the figure, and the Timeline mentions them nowhere, since
   time that is not counted is not mentioned (the halt stays, as the outcome of the visit it ends); the template's copy is the same rule. */
const isStopped = s => s === "halted" || s === "escalated";
/* the board records the run waiting on the user: the one test every wait is read by, whatever event put the board there. The record is the
   board stopped on the user (wip.step halted or escalated, what it waits on in wip.waitingOn), which the events that say the run waits put it
   in and the event that takes it out ends; a waitingOn left standing on a board out of its stop (an older event's) is no wait */
const waitsOnUser = w => isObj(w) && isStopped(w.step);
/* a wait's by: the event that marked it, any event the board takes, or "open-points" */
const waitByOk = x => typeof x === "string" && /^[a-z][a-z-]*[a-z]$/.test(x);
const waitsOf = w => (Array.isArray(w && w.waits) ? w.waits : []).filter(x => isObj(x) && isTime(x.since));
const openWait = w => { const ws = waitsOf(w), l = ws[ws.length - 1]; return l && !isTime(l.ended) ? l : null; };
/* ---------- A stretch when the run was not running (plan/RULES.md §2, "A run not running is not active time") ----------
   A stretch when a run's session was down is neither active time nor a wait on the user: wip.outages records each, oldest first: { step,
   since, ended, reason } — the step the run was in, when it stopped, when it came back and why, in plain words. Recorded only when a restart
   is known (a request that reports one, or a run's request from a different session), raised by the team with the run-restarted event, its bounds from the facts alone; never
   inferred from a gap between events, with no threshold. Its bounds as a wait's: the visit running at its start ends there (outage: its reason, or true), and
   the step's next visit starts at its end, numbered as a step the run comes back to; never a bar segment, never summed, and its time is
   never folded into the waits'. outageSteps() writes it, freezeVisit() starts the next visit after it, timelineSteps() leaves it out of the
   bar and the figure, and no board mentions it (no line, no mark, no note, the visit it ended read as plainly ended); the
   template's copy is the same rule. */
const outagesOf = w => (Array.isArray(w && w.outages) ? w.outages : []).filter(x => isObj(x) && isTime(x.since) && isTime(x.ended));
const hasOutage = (w, since, ended) => isTime(since) && isTime(ended) && outagesOf(w).some(x => Date.parse(x.since) === Date.parse(since) && Date.parse(x.ended) === Date.parse(ended));
/* The stretch O { since, ended, reason } written into post.wip (post is changed in place; pre the board before the event). What it falls in:
   a wait on the user (the wait is cut in two around it; no visit runs then), the visit still running (frozen at its start, wip.since its
   end), a visit already closed (cut in two: the first part ends at its start and keeps only what names its pass, the plan's pass, the
   remediation it answers and, a qa visit's included, the qa pass it ran, as it stood at the cut: running, its verdict, findings and route
   being the second part's (plan/RULES.md §4, the run-restarted row); the second keeps the
   visit's snapshot and its end), or a gap between visits (the record alone). A recorded time strictly inside it says the run was active: refused, as
   the facts and the record disagree. Returns { lines, step } or { refused }. */
/* a qa visit's passes as they stood when a stretch cut it: each pass by its number, running (its verdict came at the visit's end) */
const passAtCut = q => { const ps = (Array.isArray(q) ? q : []).filter(p => p && Number.isInteger(p.pass)); return ps.length ? { qa: ps.map(p => ({ pass: p.pass, verdict: "running" })) } : {}; };
function outageSteps(pre, post, O, ev) {
  const b = post.wip, T = x => Date.parse(x), s = T(O.since), e = T(O.ended), within = t => isTime(t) && T(t) > s && T(t) < e;
  const H = historyOf(b), cur = shownStep(b), stop = waitsOnUser(b), mark = O.reason || true, lines = [];
  const entries = Object.keys(H).flatMap(st => (Array.isArray(H[st]) ? H[st] : []).filter(isObj).map(V => ({ st, V })));
  const hit = [...entries.flatMap(({ st, V }) => [[V.since, `a visit of ${st} starts`], [V.ended, `a visit of ${st} ends`]]),
    ...waitsOf(b).flatMap(W => [[W.since, "a wait on the user starts"], [W.ended, "a wait on the user ends"]]),
    ...outagesOf(b).flatMap(x => [[x.since, "another stretch starts"], [x.ended, "another stretch ends"]]),
    ...(stop ? [] : [[b.since, `the running visit of ${cur} starts`]])].filter(([t]) => within(t));
  if (hit.length) return { refused: `the record holds the run active between ${O.since} and ${O.ended}: ${hit[0][1]} at ${hit[0][0]}` };
  if (outagesOf(b).some(x => T(x.since) < e && s < T(x.ended))) return { refused: `${O.since} → ${O.ended} overlaps a stretch already recorded` };
  let step = null;
  /* a stop from before the waits were recorded began at the stop's since */
  if (stop && !openWait(b) && isTime(b.since) && T(b.since) <= s) b.waits = [...(Array.isArray(b.waits) ? b.waits : []), { step: cur, since: b.since, ended: null, by: b.step }];
  const WS = Array.isArray(b.waits) ? b.waits : [], W = WS.find(x => isObj(x) && isTime(x.since) && T(x.since) <= s && (!isTime(x.ended) || e <= T(x.ended)));
  if (W) {
    step = W.step || cur;
    WS.splice(WS.indexOf(W), 1, ...[...(T(W.since) < s ? [{ ...W, ended: O.since }] : []), ...(!isTime(W.ended) || e < T(W.ended) ? [{ ...W, since: O.ended }] : [])]);
    lines.push(`wip.waits: cut around the stretch (${step || "the run"})`);
  } else if (!stop && cur && HISTORY_STEPS.includes(cur) && (!isTime(b.since) || T(b.since) <= s)) {
    step = cur; const V = freezeVisit(pre, post, cur, ev, O.since); delete V.held; V.outage = mark;
    if (V.since !== V.ended) { b.history = H; (H[cur] = Array.isArray(H[cur]) ? H[cur] : []).push(V); lines.push(`wip.history.${cur} + visit ${H[cur].length} (ended ${O.since}, the run not running)`); }
    b.since = O.ended; lines.push(`wip.since ${O.ended} (the next visit starts as the run came back)`);
  } else {
    /* the first visit that ended at or after the stretch's end, when it began by the stretch's start, holds it */
    const hold = entries.filter(x => isTime(x.V.ended) && T(x.V.ended) >= e).sort((x, y) => T(x.V.ended) - T(y.V.ended))[0];
    if (hold && (!isTime(hold.V.since) || T(hold.V.since) <= s)) {
      const { st, V } = hold, { held, ...rest } = V; step = st;
      const lead = !(isTime(V.since) && T(V.since) === s), tail = T(V.ended) !== e || !lead;
      const parts = !tail ? [{ ...rest, ended: O.since, outage: mark }] : [...(lead ? [{ since: V.since == null ? null : V.since, ended: O.since, endedBy: ev, to: st, ...(V.plan ? { plan: V.plan } : {}), ...(V.remediation ? { remediation: V.remediation } : {}), ...(st === "qa" ? passAtCut(V.qa) : {}), outage: mark }] : []), { ...V, since: O.ended }];
      H[st].splice(H[st].indexOf(V), 1, ...parts); lines.push(`wip.history.${st}: a closed visit cut around the stretch`);
    } else { const before = entries.filter(x => isTime(x.V.ended) && T(x.V.ended) <= s).sort((x, y) => T(y.V.ended) - T(x.V.ended))[0]; step = before ? before.st : cur; }
  }
  b.outages = [...(Array.isArray(b.outages) ? b.outages : []), { step: step || null, since: O.since, ended: O.ended, reason: O.reason || null }].sort((x, y) => T(x.since) - T(y.since));
  lines.push(`wip.outages + ${step || "the run"}: run not running ${O.since} → ${O.ended}, not counted`);
  return { lines, step };
}
/* ---------- One event's recorded time corrected (the team-raised retime; plan/RULES.md §4, the retime row) ----------
   A run that sent a wrong time for an event (KotlinBottools #2's sizing, sent as midnight) leaves it in every place the event stamped it: the
   run's start (plan.sized), the visits it ended and started (wip.history, wip.since), the snapshots' event stamps, the waits it bounds, the
   questions it stamped, the Tests Tab's results, the foundation. retimePlan() moves every one of those that holds the old time to the new one,
   and on a day change its trail entry's date; nothing else. It refuses, changing nothing, where the record does not hold the old time, where
   another event is named at that same time (their stamps cannot be told apart) or two research questions hold it and the retime names
   neither (o.question, which then moves that question's stamps alone), where the old time is a bound of a stretch when the run was
   not running (those bounds are that event's own facts), and where the new time crosses any other recorded time (a visit's or a wait's bound,
   a stretch's, another event's, a question's, the merge's) or, on a day change, a trail entry's date: a retime corrects a time, it never
   reorders the record. The bounds are strict: the new time may meet a neighbour's, never pass it. `parentOf` (a sub-issue's number) applies
   it to that sub-issue's tracking board: there the event is the unit's, so the board need not name it, and it changes nothing where the
   board holds no such time. Returns { refused } or { lines, moved, words }: the paths moved and what they are, in words, for the
   correction's entry. The board's unit rows (their mirrors, rebuilt at every embed) and its asBuilt (git's facts) are never moved. */
/* backfill-start writes no time of its own: the unit's start it records is the unit's sized, retimed on the unit's board (its parentOf move); steps-line
   neither (its time is wip.line.at, the line's, which no visit or trail entry is bounded by) */
const RETIME_NOT = ["run-restarted", "reseed", "seed", "unit-landed", "retime", "reword", "late-update", "backfill-start", "steps-line"];
/* the trail entry an event writes (apply-event.js), by its label; on a tracking board, a unit's entry by its number */
const RETIME_TRAIL = { sized: /^(?:sized|run started|re-?sized)\b/i, halted: /^halted\b/i, resumed: /^resumed\b/i, escalated: /^escalated\b/i,
  "research-planning": /^research planning\b/i, "research-started": /^research started\b/i, "research-returned": /^research returned\b/i,
  "verification-started": /^verification started\b/i, researched: /^(?:research verified|nothing to research)\b/i, "architecture-signed-off": /^architecture signed off\b/i,
  "sub-issues-filed": /^\d+ of \d+ units? filed\b/i, "boards-created": /^\d+ of \d+ unit boards? created\b/i, "plan-stage": /^(?:plan|architecture) stage:/i, "plan-accepted": /^(?:plan accepted|architecture final)\b/i,
  "branch-cut": /^(?:planning )?branch\b/i, "implementation-stage": /^(?:[\w.-]+ done; |[\w.-]+ current: |implementation\b|correction\b|resolution\b)/i,
  "qa-pass": /^(?:quality review \d+|qa pass \d+)/i, document: /^document\b/i, "state-boards": /^(?:document|state boards)\b/i, landing: /^landing\b/i,
  merge: /^merg(?:e|ing)\b/i, landed: /^(?:landed|the plan landed)\b/i, cancelled: /^cancelled\b/i };
const RETIME_PARENT_TRAIL = { sized: n => new RegExp(`^#${n} started\\b`), "qa-pass": n => new RegExp(`^#${n} complete\\b`), landed: n => new RegExp(`^(?:#${n} landed\\b|landed: every unit, the last #${n}\\b)`, "i") };
/* every time the record holds: { obj, key, path, at, fixed }; fixed: a stretch's bounds and the merge, never moved */
function recordTimes(plan) {
  const out = [], one = (o, k, p) => { const x = o[k];
    if (typeof x === "string") { if (isTime(x)) out.push({ obj: o, key: k, path: p, at: x, fixed: /^wip\.outages\[/.test(p) }); }
    else if (x && typeof x === "object") all(x, p); };
  const all = (v, p) => Array.isArray(v) ? v.forEach((x, i) => one(v, i, `${p}[${i}]`)) : Object.keys(v).forEach(k => one(v, k, `${p}.${k}`));
  if (isTime(plan.sized)) out.push({ obj: plan, key: "sized", path: "sized", at: plan.sized, fixed: false });
  if (isObj(plan.foundation)) all(plan.foundation, "foundation");
  if (isObj(plan.wip)) all(plan.wip, "wip");
  if (isObj(plan.tests)) all(plan.tests, "tests");
  if (isObj(plan.asBuilt) && isTime(plan.asBuilt.at)) out.push({ obj: plan.asBuilt, key: "at", path: "asBuilt.at", at: plan.asBuilt.at, fixed: true });
  return out;
}
/* the times the record names an event at: { name, at, where } */
function namedTimes(plan) {
  const w = (plan && plan.wip) || {}, H = historyOf(w), out = [], add = (name, at, where) => { if (typeof name === "string" && name && isTime(at)) out.push({ name, at, where }); };
  add("sized", plan.sized, "sized");
  if (isObj(w.event)) add(w.event.name, w.event.at, "wip.event");
  Object.keys(H).forEach(st => (Array.isArray(H[st]) ? H[st] : []).forEach((v, i) => { if (!isObj(v)) return;
    if (isObj(v.event)) add(v.event.name, v.event.at, `wip.history.${st}[${i}].event`); add(v.endedBy, v.ended, `wip.history.${st}[${i}].ended`); }));
  (Array.isArray(w.waits) ? w.waits : []).forEach((x, i) => { if (isObj(x) && waitByOk(x.by) && x.by !== "open-points") add(x.by, x.since, `wip.waits[${i}].since`); });
  (Array.isArray(w.qa) ? w.qa : []).forEach((q, i) => { if (isObj(q)) add("qa-pass", q.at, `wip.qa[${i}].at`); });
  (Array.isArray(w.questions) ? w.questions : []).forEach((q, i) => { if (isObj(q)) { add("research-started", q.started, `wip.questions[${i}].started`); add("research-returned", q.returned, `wip.questions[${i}].returned`); } });
  return out;
}
/* a recorded time, in words, for a refusal */
function timeWords(path) {
  let m;
  if (path === "sized") return "the run's start (sized)";
  if (path === "asBuilt.at") return "the merge (asBuilt.at)";
  if (path === "wip.since") return "the running visit's start (wip.since)";
  if (path === "wip.event.at") return "the board's last event (wip.event)";
  if (path === "wip.updated") return "the board's last update (wip.updated)";
  if ((m = /^wip\.history\.([\w-]+)\[(\d+)\]\.(since|ended)$/.exec(path))) return `the ${m[3] === "since" ? "start" : "end"} of ${m[1]} · visit ${+m[2] + 1} (${path})`;
  if ((m = /^wip\.waits\[\d+\]\.(since|ended)$/.exec(path))) return `the ${m[1] === "since" ? "start" : "end"} of a wait on the user (${path})`;
  if (/^wip\.outages\[/.test(path)) return `a stretch when the run was not running (${path})`;
  return path;
}
function retimePlan(plan, o) {
  const T = Date.parse, f = T(o.from), t = T(o.to), lo = Math.min(f, t), hi = Math.max(f, t), lines = [], words = [];
  const times = recordTimes(plan), named = namedTimes(plan), atOf = x => T(x.at);
  const where = o.parentOf ? `the tracking board #${plan.issue}: ` : "";
  const bound = times.find(x => x.fixed && /^wip\.outages\[/.test(x.path) && atOf(x) === f);
  if (bound) return { refused: `${where}${o.from} is also a bound of a stretch when the run was not running (${bound.path}), which is that stretch's own fact: the event's time cannot be told from it` };
  /* research questions stamped at one time (two research-returned events that arrived together): o.question, a question's id, tells its
     stamps apart from the others', in wip.questions and in the visits' snapshots alike; the times the questions share with no one of them
     (the board's last event, its update, a visit's bound) stay. Without it, two questions holding the old time are refused (.github#20) */
  const qKey = o.event === "research-started" ? "started" : o.event === "research-returned" ? "returned" : null;
  const qOf = x => qKey && x.key === qKey && /(?:^|\.)questions\[\d+\]\.(?:started|returned)$/.test(x.path) && isObj(x.obj) && typeof x.obj.question === "string" ? x.obj.question : null;
  const atF = times.filter(x => !x.fixed && atOf(x) === f), qAtF = [...new Set(atF.map(qOf).filter(Boolean))];
  const Q = o.question == null ? null : String(o.question).trim();
  if (Q != null && !qKey) return { refused: `${where}a research question is named (${Q}), but ${o.event} stamps none: only a retime of research-started or research-returned names one` };
  if (Q != null && !o.parentOf && !qAtF.includes(Q)) return { refused: `${where}the record holds no ${o.event} of the research question ${Q} at ${o.from}${qAtF.length ? `: the questions stamped then are ${qAtF.join(", ")}` : ""}` };
  if (Q == null && !o.parentOf && qAtF.length > 1) return { refused: `${where}${qAtF.length} research questions hold their ${qKey === "started" ? "start" : "return"} at ${o.from} (${qAtF.join(", ")}): their stamps cannot be told apart; name the one this retime corrects (facts.question)` };
  const moved = Q != null ? atF.filter(x => qOf(x) === Q) : atF;
  if (!o.parentOf && o.event === "sized" && isTime(plan.sized) && T(plan.sized) !== f) return { refused: `the record holds the sizing at ${plan.sized} (sized), not at ${o.from}` };
  const others = Q != null ? [] : named.filter(x => T(x.at) === f && x.name !== o.event && x.name !== "run-restarted");
  if (others.length) return { refused: `${where}${others[0].name} is recorded at the same time, ${o.from} (${others[0].where}): the two events' stamps cannot be told apart` };
  if (!o.parentOf) {
    const mine = named.filter(x => x.name === o.event), seen = [...new Set(mine.map(x => x.at))];
    if (!moved.length) return { refused: `the record holds no time ${o.from}${seen.length ? `: ${o.event} is recorded at ${seen.join(", ")}` : ""}` };
    lines.push(Q != null ? `${o.event} of ${Q} at ${o.from} confirmed by ${moved.map(x => x.path).join(", ")}` : mine.some(x => T(x.at) === f) ? `${o.event} at ${o.from} confirmed by ${mine.filter(x => T(x.at) === f).map(x => x.where).join(", ")}` : `${o.from} found in the record, which names no event there (${o.event} as the request says)`);
  }
  if (!moved.length) return { lines, moved: [], words };
  const cross = times.filter(x => !moved.includes(x) && atOf(x) > lo && atOf(x) < hi).sort((a, b) => f < t ? atOf(a) - atOf(b) : atOf(b) - atOf(a))[0];
  if (cross) return { refused: `${where}${o.to} crosses ${timeWords(cross.path)} at ${cross.at}: a retime never reorders the record` };
  /* the trail holds a day: on a day change the event's entry takes the new one, never past a neighbour's */
  const day0 = o.from.slice(0, 10), day1 = o.to.slice(0, 10), tr = Array.isArray(plan.trail) ? plan.trail : [];
  let trailAt = -1;
  if (day0 !== day1) {
    const re = o.parentOf ? (RETIME_PARENT_TRAIL[o.event] ? RETIME_PARENT_TRAIL[o.event](o.parentOf) : null) : RETIME_TRAIL[o.event] || null;
    const mine = re ? tr.map((x, i) => [x, i]).filter(([x]) => isObj(x) && x.date === day0 && re.test(String(x.label || "").replace(/`/g, "").trim())) : [];
    if (mine.length > 1) return { refused: `${where}the trail holds ${mine.length} entries of ${o.event} on ${day0}: which one is this event's cannot be told` };
    if (mine.length) {
      trailAt = mine[0][1];
      const pass = [...tr.slice(0, trailAt).filter(x => isObj(x) && String(x.date || "") > day1), ...tr.slice(trailAt + 1).filter(x => isObj(x) && x.date && String(x.date) < day1)][0];
      if (pass) return { refused: `${where}${o.to} moves its trail entry past "${String(pass.label || "").slice(0, 60)}" of ${pass.date}: a retime never reorders the record` };
    } else lines.push(`${where}the trail holds no entry of ${o.event} on ${day0}: no date moved`);
  }
  moved.forEach(x => { x.obj[x.key] = o.to; });
  lines.push(`${where}${moved.length} recorded time${moved.length === 1 ? "" : "s"} ${o.from} → ${o.to}: ${moved.map(x => x.path).join(", ")}`);
  if (trailAt >= 0) { tr[trailAt].date = day1; lines.push(`${where}trail: "${String(tr[trailAt].label || "").slice(0, 40)}" ${day0} → ${day1}`); }
  /* what moved, in words (the correction's entry) */
  const P = moved.map(x => x.path), steps = [];
  P.forEach(p => { const m = /^wip\.history\.([\w-]+)\[\d+\]\.(?:since|ended)$/.exec(p); const s = m ? m[1] : p === "wip.since" ? shownStep(plan.wip) : null; if (s && !steps.includes(s)) steps.push(s); });
  if (P.includes("sized")) words.push("the run's start");
  if (steps.length) words.push(`the visit${steps.length === 1 ? "" : "s"} it bounds (${steps.join(", ")})`);
  if (P.some(p => /^wip\.waits\[/.test(p))) words.push("a wait on you");
  if (P.some(p => /^wip\.(?:history\.[\w-]+\[\d+\]\.)?(?:questions|asked|interview)\[/.test(p))) words.push(Q != null ? `the time of the question ${Q}` : "the questions' times");
  if (P.some(p => /^wip\.(?:history\.[\w-]+\[\d+\]\.)?qa\[/.test(p))) words.push("the review's time");
  if (P.some(p => /^tests\./.test(p))) words.push("the tests' results");
  if (trailAt >= 0) words.push("its trail entry");
  return { lines, moved: P, words };
}
/* the event a retime corrects, as the correction's entry names it (no internal name, no sizing) */
const RETIME_WORDS = { sized: "The sizing", halted: "The halt", resumed: "The return from the halt", escalated: "The escalation", "research-planning": "The start of the research questions",
  "research-started": "The research's start", "research-returned": "A research question's return", "verification-started": "The verification's start", researched: "The research's verification",
  "architecture-signed-off": "The architecture's sign-off", "plan-stage": "A plan stage's opening", "sub-issues-filed": "The filing of the units as sub-issues", "boards-created": "The creation of the units' boards", "plan-accepted": "The plan's acceptance",
  "branch-cut": "The branch cut", "implementation-stage": "An implementation stage's report", "step-complete": "A substage's completion", "qa-pass": `A ${PN.PASS_NAME}`, document: "A Document step report", landing: "The land's acceptance",
  "state-boards": "The state boards' stage", merge: "The merge", landed: "The landing", cancelled: "The cancellation" };
const retimeWords = (ev, tracking) => tracking && ev === "plan-accepted" ? "The architecture's final" : RETIME_WORDS[ev] || `The ${ev} event`;
/* the correction's entry: what was recorded and why, what it is now, and what moved with it */
const retimeWhat = (head, words) => { const w = (words || []).filter(Boolean), list = w.length < 3 ? w.join(" and ") : `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}`;
  const many = w.length > 1 || /^the visits\b|\b(?:times|results)$/.test(w[0] || "");
  return `${head}${list ? `; ${list} move${many ? "" : "s"} with it` : ""}.`; };
/* ---------- The events whose record is the team's (plan/RULES.md §4, the retime and reword rows) ----------
   A run's own events are every event but these: the team raises them itself (a stretch when the run was not running, the corrections, the Document
   step's two team stages, the land's steps, the filing of a tracking plan's units, the seedings, a unit's start backfilled). A run never retimes or rewords one of them; the
   team, when a board correction asks for it, may retime one (not run-restarted, reseed, seed, unit-landed, backfill-start, steps-line: RETIME_NOT), and rewords none (their text is
   composed by the scripts from the team's facts, never a run's report). The
   event's name marks it the team's, as this list does, since the board stores no sender per event. */
const TEAM_RECORDS = ["run-restarted", "retime", "reword", "state-boards", "landing", "merge", "landed", "sub-issues-filed", "reseed", "seed", "unit-landed", "backfill-start", "steps-line"];
/* ---------- One event's recorded text reworded (reword; plan/RULES.md §4, the reword row) ----------
   A run's report, a halt's question or what it waits on, as the event wrote it, is held in several places at once: the report closing several
   stages is each of those stages' report, the remediation's steps repeat the report that closed them, the step's detail is the report, and each
   finished visit's snapshot keeps its own copy. rewordPlan() finds the event's own places by the stamps the event wrote (o.event its name, o.at
   the time the record holds for it):
     - a report: any record in wip (a stage, a substage, a remediation stage, a Document stage, in wip or a snapshot) whose `finished` is that time;
     - the detail (and what it waits on, wip.waitingOn) of wip, or of a visit's snapshot, whose `event` is { name, at } that event;
     - a question's text and options: any record in wip (wip.asked, wip.interview, a snapshot's asked) whose `asked` is that time;
     - a Quality Review's note, for qa-pass: wip.qa (or a snapshot's) whose `at` is that time;
     - its own trail entry: the one entry on that time's date with the label the event writes, while the record names the event at that time
       or holds another of its places;
   and the copies of what one of those places held, whole (the same string anywhere in wip or the trail), and the event's
   event note where it holds the passage. Every place that holds o.from takes o.to (every occurrence; an empty o.to takes the passage out with
   one adjacent run of spaces). Nothing else: no time, no step, no state; the rows (columns 1 to 3, written once, and the fills' column 4),
   the title, the function, the notes, the impact, the tests and the open points (wip.open, corrected through fill.js) are never searched.
   Refused, changing nothing: when the record holds no such event's places; when none of them holds o.from (the refusal says where o.from is
   held instead); when the trail holds two or more entries of the event on that date and only they hold it (which one is the event's cannot
   be told); when another event is named at the same time and a place found by its time alone holds it (whose text it is cannot be told);
   when a text would be left empty. Returns { refused } or { lines, paths, words, was }: was the texts reworded, as they read before. */
const REWORD_PLACE = { report: "the report", detail: "the detail it wrote", waitingOn: "what it waited on", question: "a question it put", option: "an option of a question it put", note: "the review's note", trail: "its trail entry" };
function rewordPlan(plan, o) {
  const w = isObj(plan.wip) ? plan.wip : {}, T = o.at, E = o.event, from = o.from, to = o.to, anchors = [];
  const walk = (v, p, fn) => { if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}[${i}]`, fn)); else if (isObj(v)) { fn(v, p); Object.keys(v).forEach(k => walk(v[k], `${p}.${k}`, fn)); } };
  walk(w, "wip", (x, p) => {
    if (x.finished === T && typeof x.report === "string") anchors.push({ obj: x, key: "report", path: `${p}.report`, kind: "report", byTime: true, label: x.id || x.name || null, snap: /^wip\.history\./.test(p) });
    if (isObj(x.event) && x.event.name === E && x.event.at === T) {
      if (typeof x.detail === "string") anchors.push({ obj: x, key: "detail", path: `${p}.detail`, kind: "detail", byTime: false, snap: /^wip\.history\./.test(p) });
      if (p === "wip" && typeof x.waitingOn === "string") anchors.push({ obj: x, key: "waitingOn", path: `${p}.waitingOn`, kind: "waitingOn", byTime: false });
    }
    if (x.asked === T && typeof x.text === "string") { anchors.push({ obj: x, key: "text", path: `${p}.text`, kind: "question", byTime: true, snap: /^wip\.history\./.test(p) });
      (Array.isArray(x.options) ? x.options : []).forEach((s, i) => { if (typeof s === "string") anchors.push({ obj: x.options, key: i, path: `${p}.options[${i}]`, kind: "option", byTime: true, snap: /^wip\.history\./.test(p) }); }); }
    if (E === "qa-pass" && x.at === T && Number.isInteger(x.pass) && typeof x.note === "string") anchors.push({ obj: x, key: "note", path: `${p}.note`, kind: "note", byTime: true, snap: /^wip\.history\./.test(p) });
  });
  const named = namedTimes(plan), others = [...new Set(named.filter(x => x.at === T && x.name !== E && x.name !== "run-restarted").map(x => x.name))];
  /* the event's own trail entry, one of its places even where nothing else of its record holds the passage any more (a halt's waiting text,
     cleared from wip by its resumed: GeneralTools #7). The trail holds a date and no time, so the entry is found as retimePlan() finds it: by the
     label the event writes (RETIME_TRAIL), on the date of the time the record names the event at, while the record names the event at that time
     or holds another of its places; the one such entry on that date is the event's own, and two or more cannot be told apart, so none is */
  const tr = Array.isArray(plan.trail) ? plan.trail : [], re = RETIME_TRAIL[E] || null;
  const ofDay = re && (anchors.length || named.some(x => x.name === E && x.at === T))
    ? tr.map((x, i) => [x, i]).filter(([x]) => isObj(x) && typeof x.label === "string" && x.date === T.slice(0, 10) && re.test(x.label.replace(/`/g, "").trim())) : [];
  if (ofDay.length === 1) anchors.push({ obj: ofDay[0][0], key: "label", path: `trail[${ofDay[0][1]}].label`, kind: "trail", byTime: false });
  const hits = anchors.filter(a => a.obj[a.key].includes(from));
  if (!hits.length) {
    const held = ofDay.filter(([x]) => x.label.includes(from));
    if (ofDay.length > 1 && held.length) return { refused: `the trail holds ${ofDay.length} entries of ${E} on ${T.slice(0, 10)}, and ${held.map(([, i]) => `trail[${i}].label`).join(", ")} hold${held.length === 1 ? "s" : ""} ${JSON.stringify(from.length > 60 ? from.slice(0, 59) + "…" : from)}: which one is this event's cannot be told` };
    /* where the passage is held instead, in words, for the refusal */
    const where = []; const look = (v, p) => { if (typeof v === "string") { if (v.includes(from)) where.push(p); } else if (Array.isArray(v)) v.forEach((x, i) => look(x, `${p}[${i}]`)); else if (isObj(v)) Object.keys(v).forEach(k => look(v[k], p ? `${p}.${k}` : k)); };
    look(plan, "");
    const why = p => /^rows\b/.test(p) ? "a Row's text (columns 1 to 3 are written once; column 4 is the presenter's, through fill.js)" : /^wip\.open\b/.test(p) ? "an open point (corrected through fill.js, wip.open)"
      : /^(?:title|issueTitle|function|notes|impact|milestones|tests|links|systems|roadmap)\b/.test(p) ? "no run's recorded text" : "the record of another event (name that event and the time the record holds for it)";
    const of = anchors.length ? `the record of ${E} at ${T} (${anchors.length} place${anchors.length === 1 ? "" : "s"}) holds no ${JSON.stringify(from.length > 60 ? from.slice(0, 59) + "…" : from)}` : `the record holds no text of ${E} at ${T}${named.some(x => x.name === E) ? ` (${E} is recorded at ${[...new Set(named.filter(x => x.name === E).map(x => x.at))].slice(0, 4).join(", ")})` : ""}`;
    return { refused: `${of}${where.length ? `; it is held at ${where.slice(0, 3).join(", ")}${where.length > 3 ? ` and ${where.length - 3} more` : ""}: ${why(where[0])}` : anchors.length ? "; it is held nowhere in the record" : ""}` };
  }
  if (others.length && hits.some(a => a.byTime)) return { refused: `${others[0]} is recorded at the same time, ${T}, as ${E}: whose text a place found by that time holds cannot be told` };
  /* the replacement: every occurrence; an empty to takes the passage out with one adjacent run of spaces */
  const rep = s => { if (to !== "") return s.split(from).join(to);
    let r = s, i; while ((i = r.indexOf(from)) >= 0) { let a = i, b = i + from.length; if (/\s/.test(r[b] || "")) { while (/\s/.test(r[b] || "")) b++; } else if (a > 0 && /\s/.test(r[a - 1])) { while (a > 0 && /\s/.test(r[a - 1])) a--; } r = r.slice(0, a) + r.slice(b); }
    return r; };
  const whole = new Set(hits.map(a => a.obj[a.key])), places = new Map();
  hits.forEach(a => places.set(a.path, a));
  /* the copies, whole, anywhere in wip; the event's trail entry and its event notes where they hold the passage */
  walk(w, "wip", (x, p) => Object.keys(x).forEach(k => { const v = x[k]; if (typeof v === "string" && whole.has(v) && !places.has(`${p}.${k}`)) places.set(`${p}.${k}`, { obj: x, key: k, path: `${p}.${k}`, kind: "copy" });
    if (Array.isArray(v)) v.forEach((s, i) => { if (typeof s === "string" && whole.has(s) && !places.has(`${p}.${k}[${i}]`)) places.set(`${p}.${k}[${i}]`, { obj: v, key: i, path: `${p}.${k}[${i}]`, kind: "copy" }); });
    if (k === "event" && isObj(v) && v.name === E && v.at === T && typeof v.note === "string" && v.note.includes(from)) places.set(`${p}.event.note`, { obj: v, key: "note", path: `${p}.event.note`, kind: "copy" }); }));
  tr.forEach((x, i) => { if (!isObj(x) || typeof x.label !== "string") return;
    if (whole.has(x.label) || (re && x.date === T.slice(0, 10) && re.test(x.label.replace(/`/g, "").trim()) && x.label.includes(from))) places.set(`trail[${i}].label`, { obj: x, key: "label", path: `trail[${i}].label`, kind: "copy" }); });
  const L = [...places.values()].filter(a => typeof a.obj[a.key] === "string" && a.obj[a.key].includes(from));
  const emptied = L.find(a => !rep(a.obj[a.key]).trim());
  if (emptied) return { refused: `${emptied.path} would be left empty: a reword changes a passage of a text, never the whole of it (send the text it should read)` };
  L.forEach(a => { a.obj[a.key] = rep(a.obj[a.key]); });
  /* what was reworded, in words (the correction's entry): the places of the board as it stands, the snapshots' copies counted with them, and the
     trail entry with them too, named only where it alone held the passage */
  const live = hits.filter(a => !a.snap && a.kind !== "trail"), snaps = hits.filter(a => a.snap), shown = live.length ? live : snaps.length ? snaps : hits, kinds = [];
  const ids = [...new Set(shown.filter(a => a.kind === "report" && a.label).map(a => a.label))];
  shown.forEach(a => { const k = a.kind === "report" ? (ids.length ? `the report that closed ${listWords(ids)}` : REWORD_PLACE.report) : REWORD_PLACE[a.kind]; if (k && !kinds.includes(k)) kinds.push(k); });
  return { lines: [`${L.length} place${L.length === 1 ? "" : "s"} reworded: ${L.map(a => a.path).join(", ")}`], paths: L.map(a => a.path), words: kinds, was: [...whole] };
}
const listWords = w => w.length < 3 ? w.join(" and ") : `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}`;
/* a reword's passages as the correction's entry keeps them: a digest, so the entry identifies the reword (and a reword raised again is a
   duplicate) without carrying the withdrawn wording back onto the board */
const rewordDigest = s => "sha256:" + require("crypto").createHash("sha256").update(String(s)).digest("hex").slice(0, 12);
/* the correction's entry: which text of which event, why, and what the passage reads now */
const rewordWhat = (ev, tracking, at, places, reason, to) => {
  const clock = `${at.slice(0, 10)} ${at.slice(11, 19)} UTC`;
  return `${retimeWords(ev, tracking)} of ${clock} is reworded${places.length ? ` in ${listWords(places)}` : ""}${reason ? `: ${reason.replace(/[\s.;:,]+$/, "")}` : ""}. ${to ? `The passage now reads "${to.trim()}"${/[.!?]$/.test(to.trim()) ? "" : "."}` : "The passage is taken out."}`; };
/* a board's Document commit recorded: its document-landing stage done (a reword comes before it) */
const docCommitDone = w => !!(isObj(w) && isObj(w.document) && Array.isArray(w.document.tasks) && w.document.tasks.some(t => isObj(t) && t.id === DOC_LANDING_TASK && t.state === "done"));
/* a board's land sent: the land's first step recorded, or the board closed (a run's retime comes before it) */
const landSent = (plan, w) => ["built", "abandoned"].includes(plan && plan.status) || ["landing", "merge", "landed", "cancelled"].includes(w && w.step) || (isObj(w) && ["landing", "merge"].includes(w.resume))
  || ["landing", "merge"].some(s => (historyOf(w)[s] || []).length);
/* a visit's start: the end of the visit before it (visits follow each other), or the answer that ended a wait since, or the end of a
   stretch when the run was not running, whichever is later, never after the visit's own end; with none (a board older than the snapshots),
   the fallback, the panel's "since" */
const visitStart = (H, waits, ended, fallback) => { const t = Date.parse(ended);
  const c = [lastEnded(H), ...waits.map(x => x.ended)].filter(x => typeof x === "string" && !isNaN(Date.parse(x)) && !(Date.parse(x) > t)).sort((x, y) => Date.parse(x) - Date.parse(y)).pop();
  return c || fallback || null; };
/* The waits the event opens or closes, written into post.wip.waits (post is changed in place). Returns { opened, closed, endedBy, lines }:
   the wait opened (the visit running ends now), or the wait closed, with the event that put its question (its visit ends at the wait's
   start, where no visit ended there yet). */
function waitSteps(pre, post, ev, now, facts) {
  const a = (pre && pre.wip) || {}, b = post.wip, out = { opened: null, closed: null, endedBy: null, lines: [] };
  /* the run waits on the user from the event after which the board records it, whatever that event is, until the event that takes it out */
  const was = waitsOnUser(a), is = waitsOnUser(b), add = W => { b.waits = [...(Array.isArray(b.waits) ? b.waits : []), W]; return W; };
  let W = openWait(b);
  if (!was && is) {
    /* a stop opens a wait at its event, unless one is open already */
    if (!W) { out.opened = add({ step: shownStep(b), since: now, ended: null, by: ev }); out.lines.push(`wip.waits + ${out.opened.step || "the run"} (${ev}: waiting on the user from ${now})`); }
  } else if (was && !is) {
    /* the event that takes the board out of a stop ends its wait; a stop from before the waits began at the stop's since */
    if (!W && isTime(a.since) && !(Date.parse(a.since) > Date.parse(now))) W = add({ step: shownStep(a), since: a.since, ended: null, by: a.step });
    if (W) { W.ended = now; out.closed = W; out.endedBy = a.step; }
  } else if (!was && !is && ev === "resumed" && !W) {
    /* a question put with the open points of the board's last event, answered by this resumed */
    const e = a.event, resolves = Array.isArray(facts && facts.open) && facts.open.some(x => x && x.resolved);
    if (e && e.name && e.name !== "resumed" && isTime(e.at) && Date.parse(e.at) < Date.parse(now) && (openOf(a).length || resolves) && !waitsOf(b).some(x => x.since === e.at)) {
      /* a stretch when the run was not running recorded since the question (run-restarted leaves wip.event alone, so e is still the run's
         own event) cuts the wait around it, a time being one or the other: the wait is its parts between the stretches, and a visit a
         stretch froze since the question is no active time. The one the question interrupted ends at it, held; one wholly inside goes. */
      const T = Date.parse, q = T(e.at), n = T(now), OG = outagesOf(b).filter(x => T(x.since) >= q && T(x.ended) <= n).sort((x, y) => T(x.since) - T(y.since));
      if (OG.length) {
        const H = historyOf(b), cut = new Set(OG.map(x => T(x.since)));
        Object.keys(H).forEach(s => { if (!Array.isArray(H[s])) return; H[s] = H[s].filter(v => {
          if (!isObj(v) || !v.outage || !isTime(v.ended) || !cut.has(T(v.ended))) return true;
          if (isTime(v.since) && T(v.since) >= q) { out.lines.push(`wip.history.${s}: a visit ${v.since} → ${v.ended} dropped (the run waited on the user then)`); return false; }
          v.ended = e.at; v.endedBy = e.name; v.held = true; delete v.outage; out.lines.push(`wip.history.${s}: a visit ends at the question ${e.at}, held`); return true; }); });
        const bounds = [[e.at, OG[0].since], ...OG.map((x, i) => [x.ended, i + 1 < OG.length ? OG[i + 1].since : now])].filter(([s0, e0]) => T(e0) > T(s0));
        bounds.forEach(([s0, e0], i) => { const W = add({ step: shownStep(a), since: s0, ended: e0, by: "open-points" }); if (!i) out.closed = W; });
        if (!out.closed) out.closed = { step: shownStep(a), since: e.at, ended: now, by: "open-points" };
        out.lines.push(`wip.waits: cut around ${OG.length} stretch${OG.length === 1 ? "" : "es"} when the run was not running`);
      } else out.closed = add({ step: shownStep(a), since: e.at, ended: now, by: "open-points" });
      out.endedBy = e.name;
    }
  }
  if (out.closed) out.lines.push(`wip.waits: ${out.closed.step || "the run"} waited on the user ${out.closed.since} → ${now} (${out.closed.by}), not counted`);
  return out;
}
/* One visit of a step, frozen: pre the board before the event that ends it, post after. */
function freezeVisit(pre, post, step, ev, now) {
  const a = (pre && pre.wip) || {}, b = (post && post.wip) || {}, H = historyOf(b);
  /* the visit began when the visit before it ended (visits follow each other: a halt inside a step is no visit of its own), or at the
     answer that ended a wait since (plan/RULES.md §2, "Waits on the user are not active time"); with no visit frozen before it (a board older than the snapshots),
     when the panel's "since" says */
  const V = { since: visitStart(H, [...waitsOf(b), ...outagesOf(b)], now, a.since), ended: now, endedBy: ev, to: shownStep(b) || b.step || null };
  if (waitsOnUser(a)) V.held = true;
  if (a.event && a.event.name) V.event = clone(a.event);
  if (typeof a.detail === "string" && a.detail.trim()) V.detail = a.detail;
  const open = openOf(a); if (open.length) V.open = clone(open);
  const pick = k => nonEmpty(b[k]) ? b[k] : nonEmpty(a[k]) ? a[k] : null;
  /* on the route line the sub-issues visit also holds the plan's own Document stages, recorded inside that step (plan/RULES.md §3, "The units'
     own runs"); HISTORY_FIELDS itself stays as every other board reads it */
  const fields = (HISTORY_FIELDS[step] || []).concat(step === "sub-issues" && oneBranch(post || pre) ? ["document"] : []);
  fields.forEach(k => {
    let v = null;
    if (k === "branch") v = (post && post.branch) || (pre && pre.branch) || null;
    else if (k === "units") v = unitCount(post || pre, step);
    else if (k === "qa" && step === "qa") { const seen = frozenPasses(H); v = (pick("qa") || []).filter(p => p && !seen.has(p.pass)); }
    else if (k === "qa") { const M = V.remediation; v = M ? (pick("qa") || []).filter(p => p && p.pass === M.pass) : null; }
    else if (k === "remediation") v = b.remediation && a.remediation && b.remediation.pass === a.remediation.pass ? b.remediation : a.remediation || null;
    else v = pick(k);
    if (nonEmpty(v) || (typeof v === "string" && v)) V[k] = clone(v);
  });
  return V;
}
/* Freeze what the event ended into post.wip.history (post is changed in place). Returns one line per visit frozen. */
function freezeSteps(pre, post, ev, now, facts) {
  const a = (pre && pre.wip) || {}, b = post.wip = isObj(post.wip) ? post.wip : {}, out = [];
  const push = (step, V) => { if (!HISTORY_STEPS.includes(step)) return; b.history = historyOf(b); (b.history[step] = Array.isArray(b.history[step]) ? b.history[step] : []).push(V);
    out.push(`wip.history.${step} + visit ${b.history[step].length}${step === "qa" && V.qa && V.qa.length ? ` (qa pass ${V.qa.map(p => p.pass).join(", ")})` : step === "remediation" && V.remediation ? ` (qa pass ${V.remediation.pass})` : ""}`); };
  const ka = visitKey(a), kb = visitKey(b), sa = shownStep(a);
  /* the waits on the user (plan/RULES.md §2, "Waits on the user are not active time"): the event that puts a blocking question ends the visit running, held; the one
     that brings the answer starts the next visit, the wait between them counted by neither */
  const WT = waitSteps(pre, post, ev, now, facts); out.push(...WT.lines);
  /* the run's start: a board laid before its run (or at sizing) records sizing once, ended by the sized event */
  /* sizing is one visit, the run's start, kept once: a later sized (or a board already holding it) freezes no second */
  if (!sa || sa === "sizing") { if (ev === "sized" && !(Array.isArray(historyOf(b).sizing) ? historyOf(b).sizing : []).some(v => v && !v.outage)) push("sizing", { since: sa === "sizing" && a.since ? a.since : null, ended: now, endedBy: "sized", to: shownStep(b) }); }
  else if (WT.opened) { const V = freezeVisit(pre, post, sa, ev, now); V.held = true; if (V.since !== V.ended) push(sa, V); }
  else if (WT.closed) {
    /* the visit the question interrupted ends at the question, unless it was frozen there (a stop's own event froze it) or had no time */
    const W = WT.closed, st = W.step;
    if (st && st !== "sizing" && !(historyOf(b)[st] || []).some(v => v && v.ended === W.since)) {
      const V = freezeVisit(pre, post, st, WT.endedBy, W.since); V.held = true;
      if (!V.since || Date.parse(V.since) < Date.parse(W.since)) push(st, V);
    }
    /* the next visit starts at the answer */
    if (!waitsOnUser(b) && b.since !== now) { b.since = now; out.push(`wip.since ${now} (the next visit starts at the answer)`); }
  }
  else if (ka && ka !== kb) push(sa, freezeVisit(pre, post, sa, ev, now));
  /* a qa verdict the run reached from another step (remediation, implementation): the pass is a visit of qa of its own */
  const Q = facts && facts.qa, pass = Q && Number.isInteger(Q.pass) ? Q.pass : null, entry = pass != null ? (Array.isArray(b.qa) ? b.qa : []).find(p => p && p.pass === pass) : null;
  if (ev === "qa-pass" && entry && FINAL_QA.includes(entry.verdict) && sa !== "qa" && !frozenPasses(historyOf(b)).has(pass)) {
    const V = { since: null, ended: now, endedBy: "qa-pass", to: shownStep(b) || b.step || null };
    if (a.event && a.event.name) V.event = clone(a.event);
    const open = openOf(a); if (open.length) V.open = clone(open);
    V.qa = [clone(entry)]; push("qa", V);
  }
  return out;
}
/* ---------- The questions put to you at a halt (plan/RULES.md §3, wip.asked) ----------
   A halt in any step may put questions to the user, each with the options it offers (the halted event's facts.questions). An interview's go
   into wip.interview, the interview's own field; a halt in any other step records its into wip.asked, oldest first, each { step, text,
   options, answer, asked, answered }: the step it halted in, the question, the options it offers (left out when it offers none), the answer's
   gist (null until a fill writes it), when it was put and when it was answered. The step panel draws both lists alike, in the panel of the step
   they were put in. A halt's questions ride on the visit the halt ended (a snapshot's `asked`): the held visit of their step that ended last at
   or before they were put, with no visit of any step ending between them (the run waited all along), so a finished step shows them. The
   event that ends the halt's wait, resumed or any other but cancelled, marks every waiting question answered at its time (`answered`), the
   interview's and the snapshots' with them; an answer's gist stays a fill's. Written by apply-event.js alone (a gist by fill.js), never by
   hand; syncAsked() keeps the snapshots in step with the live lists, deterministic and idempotent. A halt recorded before this rule keeps
   what it recorded: nothing is backfilled. */
const qAnswered = q => isObj(q) && ((typeof q.answer === "string" && !!q.answer.trim()) || isTime(q.answered));
const askedOf = w => (Array.isArray(w && w.asked) ? w.asked : []).filter(q => isObj(q) && typeof q.text === "string" && !!q.text.trim());
/* every waiting question of the run, the interview's and a halt's, marked answered at `now`; returns the lines */
function answerQuestions(w, now) {
  const n = { interview: 0, asked: 0 };
  ["interview", "asked"].forEach(k => (Array.isArray(w[k]) ? w[k] : []).forEach(q => { if (isObj(q) && typeof q.text === "string" && q.text.trim() && !qAnswered(q)) { q.answered = now; n[k]++; } }));
  return Object.entries(n).filter(([, c]) => c).map(([k, c]) => `wip.${k}: ${c} question${c === 1 ? "" : "s"} answered at ${now}`);
}
/* the held visit a halt's question rides on, or null */
function askedVisit(H, q) {
  const T = Date.parse, at = T(q.asked), vs = Array.isArray(H[q.step]) ? H[q.step] : [];
  const V = vs.filter(v => isObj(v) && v.held && isTime(v.ended) && T(v.ended) <= at).sort((a, b) => T(a.ended) - T(b.ended)).pop();
  if (!V) return null;
  const between = Object.values(H).flatMap(x => Array.isArray(x) ? x : []).some(v => isObj(v) && v !== V && isTime(v.ended) && T(v.ended) > T(V.ended) && T(v.ended) <= at);
  return between ? null : V;
}
/* the snapshots kept in step with the live lists: each of a halt's questions on the visit it rides on (added, or brought up to its answer),
   and the interview's answers on the interview's snapshots; returns the lines */
function syncAsked(w) {
  const H = historyOf(w), out = [];
  askedOf(w).forEach(q => {
    if (typeof q.step !== "string" || !isTime(q.asked)) return;
    const V = askedVisit(H, q); if (!V) return;
    const { step, ...rest } = q, list = V.asked = Array.isArray(V.asked) ? V.asked : [];
    const i = list.findIndex(x => isObj(x) && x.text === q.text && x.asked === q.asked);
    if (i < 0) { list.push(clone(rest)); out.push(`wip.history.${step}: a visit holds "${q.text.slice(0, 40)}"`); }
    else if (JSON.stringify(list[i]) !== JSON.stringify(rest)) { list[i] = clone(rest); out.push(`wip.history.${step}: "${q.text.slice(0, 40)}" brought up to its answer`); }
  });
  const iv = (Array.isArray(w.interview) ? w.interview : []).filter(isObj);
  (Array.isArray(H.interview) ? H.interview : []).forEach((V, j) => { if (!isObj(V) || !Array.isArray(V.interview)) return;
    V.interview.forEach(x => { if (!isObj(x)) return; const live = iv.find(q => q.text === x.text); if (!live) return;
      ["answer", "answered"].forEach(k => { if (live[k] != null && x[k] !== live[k]) { x[k] = clone(live[k]); out.push(`wip.history.interview[${j}]: "${String(x.text).slice(0, 40)}" ${k}`); } }); }); });
  return out;
}
/* The steps of a board the strip draws as finished (their dots become buttons): every step before the one shown, every step on a board
   that has landed (but "landed" itself), and any step other than the one shown that holds a finished visit (a remediation loop while the
   run is back at qa). A cancelled board draws no steps; a board not started has none finished. R is a wip, or a unit's mirror. */
function finishedSteps(R, status) {
  const w = R || {}, steps = Array.isArray(w.steps) && w.steps.length ? w.steps : STEP_ORDER, H = historyOf(w);
  if (w.step === "cancelled" || status === "abandoned") return [];
  if (w.step === "landed" || status === "built") return steps.filter(s => s !== "landed");
  const cur = shownStep(w), i = cur ? steps.indexOf(cur) : -1;
  return steps.filter((s, j) => s !== "landed" && ((i >= 0 && j < i) || (s !== cur && Array.isArray(H[s]) && H[s].length > 0)));
}
/* ---------- A finished step with no snapshot: reconstructed from what survives (plan/RULES.md §3, "Finished steps") ----------
   A board whose steps ended before the snapshots (or a step moved by hand) shows a reduced panel for them, labelled "reconstructed from
   the history": the trail entries and milestones that name the step, and what the board still holds of it — the interview's questions
   (wip.interview), a halt's questions in the step (wip.asked), the research questions the trail names (sent, returned with their findings), the branch, the stage list (wip.stages),
   the qa passes (wip.qa; at remediation the passes that requested changes), the units filed or with a board, the run's start (sized).
   A trail entry or milestone names its step by its leading words (trailStep()); a milestone that names none goes by its column (gap:
   research; considered: the architecture on a tracking board, else the plan; verdict: the plan; built: the landing). The template's
   reconStep() is the same rule. */
const TRAIL_STEP_WORDS = [["filing the units", "sub-issues"], ["creating the units", "boards"], ["the interview", "interview"], ["interview", "interview"], ["research", "research"], ["the architecture", "architecture"], ["architecture", "architecture"],
  ["the plan", "plan"], ["plan", "plan"], ["the branch", "branch"], ["branch", "branch"], ["implementation", "implementation"], ["quality review", "qa"], ["qa", "qa"], ["the correction", "remediation"], ["the resolution", "remediation"], ["correction", "remediation"], ["resolution", "remediation"], ["remediation", "remediation"], ["the document step", "document"], ["document", "document"], ["the landing", "landing"], ["landing", "landing"], ["the state boards", "state-boards"], ["state boards", "state-boards"], ["the merge", "merge"], ["merge", "merge"], ["sizing", "sizing"]];
const TRAIL_STEP_RE = [[/^(run started|sized|sizing|re-?sized)\b/i, "sizing"], [/^interview/i, "interview"], [/^(research|verification|findings|nothing to research)/i, "research"], [/^architecture/i, "architecture"],
  [/^(\d+ of \d+ units? filed|sub-issues filed)/i, "sub-issues"], [/^\d+ of \d+ unit boards? created/i, "boards"], [/^plan\b/i, "plan"], [/^branch\b/i, "branch"], [/^(S\d+\b|implementation\b|stage\b)/i, "implementation"],
  [/^(?:qa pass|quality review)/i, "qa"], [/^(?:remediation|correction|resolution)\b/i, "remediation"], [/^document\b/i, "document"], [/^state boards\b/i, "state-boards"], [/^merg(?:e|ing)\b/i, "merge"], [/^(landing|landed)\b/i, "landing"]];
function trailStep(label) {
  const s = String(label == null ? "" : label).replace(/`/g, "").replace(/\s+/g, " ").trim();
  const m = /^(?:halted|resumed|escalated)\s+(?:at|in|during)\s+(.+)$/i.exec(s);
  if (m) { const t = m[1].toLowerCase(), hit = TRAIL_STEP_WORDS.find(([x]) => t.startsWith(x)); return hit ? hit[1] : null; }
  const hit = TRAIL_STEP_RE.find(([re]) => re.test(s)); return hit ? hit[1] : null;
}
const MILESTONE_STEP = { gap: "research", verdict: "plan", built: "landing" };
/* a tracking board has no plan step of its own: its plan lands at its landing step, so an entry naming the plan is its landing's */
const boardStep = (plan, s) => plan && plan.kind === "tracking" && s === "plan" ? "landing" : s;
/* a small fix's line has no research step (STEPS_BY_LEVEL): what the research step would hold there (its gap milestone) is its plan step's */
const lineStep = (plan, s) => s === "research" && plan && plan.wip && Array.isArray(plan.wip.steps) && plan.wip.steps.length && !plan.wip.steps.includes("research") ? "plan" : s;
const milestoneStep = (plan, m) => boardStep(plan, lineStep(plan, trailStep(m && m.label) || (m && m.column === "considered" ? (plan.kind === "tracking" ? "architecture" : "plan") : MILESTONE_STEP[m && m.column] || null)));
const okDay = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z)?$/.test(v) && !isNaN(Date.parse(v));
function reconstructStep(plan, step) {
  const w = (plan && plan.wip) || {}, R = { reconstructed: true, ended: null, trail: [], milestones: [] };
  const later = d => { if (okDay(d) && (R.ended == null || Date.parse(d) > Date.parse(R.ended))) R.ended = d; };
  (Array.isArray(plan.trail) ? plan.trail : []).forEach(t => { if (!t || typeof t.label !== "string" || !t.label.trim() || boardStep(plan, trailStep(t.label)) !== step) return;
    R.trail.push({ date: t.date || null, label: t.label, ...(typeof t.ref === "string" && t.ref.trim() ? { ref: t.ref } : {}) }); later(t.date); });
  (Array.isArray(plan.milestones) ? plan.milestones : []).forEach(m => { if (!m || typeof m.label !== "string" || !m.label.trim() || milestoneStep(plan, m) !== step) return;
    R.milestones.push({ date: m.date || null, label: m.label, ...(typeof m.ref === "string" && m.ref.trim() ? { ref: m.ref } : {}), ...(typeof m.note === "string" && m.note.trim() ? { note: m.note } : {}) }); later(m.date); });
  if (step === "sizing" && okDay(plan.sized)) { R.sized = plan.sized; later(plan.sized); }
  if (step === "interview" && nonEmpty(w.interview)) R.interview = clone(w.interview);
  /* the questions a halt in the step put to the user (plan/RULES.md §3, wip.asked) */
  { const a = askedOf(w).filter(q => q.step === step).map(({ step: s0, ...q }) => clone(q)); if (a.length) R.asked = a; }
  if (step === "research") { const qs = [];
    R.trail.forEach(t => { const s = t.label.replace(/\s+/g, " "), sent = /^research started:/i.test(s), back = /^research returned:/i.test(s); if (!sent && !back) return;
      (s.match(/`([a-z0-9][a-z0-9-]*)`/g) || []).map(x => x.slice(1, -1)).forEach(q => { let have = qs.find(x => x.question === q); if (!have) { have = { question: q, findings: null }; qs.push(have); }
        if (back && t.ref) have.findings = t.ref; }); });
    if (qs.length) R.questions = qs; }
  if (step === "branch" && typeof plan.branch === "string" && plan.branch.trim()) R.branch = plan.branch;
  /* the plan stages, from the trail lines that name them (plan/RULES.md §3, "Where it shows"), with no time */
  if (step === "plan" && plan.kind !== "tracking") { const ps = planStagesFromTrail(R.trail.map(t => t.label), !!plan.parent); if (ps) R.planStages = ps; }
  /* a tracking board's architecture stages, the same way (plan/RULES.md §3, "A multi-system run's architecture step") */
  if (step === "architecture" && plan.kind === "tracking") { const as = archStagesFromTrail(R.trail.map(t => t.label)); if (as) R.archStages = as; }
  if (step === "implementation" && nonEmpty(w.stages)) R.stages = clone(w.stages);
  if (step === "document" && isObj(w.document) && nonEmpty(w.document.tasks)) R.document = clone(w.document);
  if (step === "qa" || step === "remediation") { const qa = (Array.isArray(w.qa) ? w.qa : []).filter(p => p && (step === "qa" || p.verdict === "changes-requested"));
    if (qa.length) R.qa = clone(qa); qa.forEach(p => later(p.at || p.date)); }
  if (["sub-issues", "boards"].includes(step) && (Array.isArray(plan.rows) ? plan.rows : []).some(r => r && r.unit)) R.units = unitCount(plan, step);
  return R;
}
/* { step: reconstruction } for every finished step that has no snapshot */
function reconstructSteps(plan) {
  const w = (plan && plan.wip) || {}, H = historyOf(w), out = {};
  finishedSteps(w, plan && plan.status).filter(s => !(Array.isArray(H[s]) && H[s].length)).forEach(s => { out[s] = reconstructStep(plan, s); });
  return out;
}
/* The step panel's facts of a board's run (plan/RULES.md §3, "The step panel"), as a unit's mirror carries them so the tracking
   board can draw that unit's step panel: only the fields the board records (none is written empty, so a mirror stays as small as
   the run): the last event, the interview's questions, a halt's questions (asked), the research phase and questions, the plan's pass, the implementation
   stages, the remediation's stages; at the plan step the verdicts written of the rows, in implementation and remediation the
   deviations recorded (the rows' as-built changes); and rowNames, the names of the rows the questions and stages name. */
/* wip.history, the finished steps' snapshots (plan/RULES.md §3, "Finished steps"), rides along so the tracking board shows the unit's
   finished steps as its own board does; an empty history is left out. */
const PANEL_FIELDS = ["event", "interview", "asked", "research", "questions", "plan", "stages", "remediation", "document", "open", "history"];
function panelFacts(sub) {
  const w = (sub && sub.wip) || {}, out = {}, has = v => Array.isArray(v) ? v.length > 0 : v != null && typeof v === "object" && (v !== w.history || Object.values(v).some(x => Array.isArray(x) && x.length));
  PANEL_FIELDS.forEach(k => { if (has(w[k])) out[k] = w[k]; });
  const rows = Array.isArray(sub && sub.rows) ? sub.rows : [], step = ["halted", "escalated"].includes(w.step) ? w.resume : w.step;
  if (step === "plan" && rows.length) out.verdicts = { written: rows.filter(r => r && verdictWritten(r.verdict)).length, total: rows.length };
  if (["implementation", "remediation"].includes(step) && rows.length) out.deviations = rows.reduce((n, r) => n + (Array.isArray(((r || {}).asBuilt || {}).changes) ? r.asBuilt.changes.length : 0), 0);
  /* the names of the rows the questions and stages name, so the tracking board names them as the unit's own board does */
  const named = new Set([...(out.questions || []), ...(out.stages || [])].flatMap(x => Array.isArray(x && x.rows) ? x.rows : []));
  const names = rows.filter(r => r && named.has(r.id) && typeof r.name === "string").map(r => [r.id, r.name]);
  if (names.length) out.rowNames = Object.fromEntries(names);
  return out;
}
/* The plan.json of a unit's sub-issue board, seen from the tracking board's folder `dir`, or null (no board, or one that does not
   parse, or a board of another issue). */
function subIssuePlan(dir, unit) {
  const hit = subIssueBoard(dir, unit); if (!hit) return null;
  try { const p = JSON.parse(fs.readFileSync(path.join(viewedFolder(path.join(dir, hit.folder)), "plan.json"), "utf8")); return p && p.issue === unit.issue ? p : null; } catch (e) { return null; }
}
/* What each unit's mirror should be now: [{ row, unit, inCur, want, have }] for every unit row, want null when it carries none. */
function unitRuns(plan, dir) {
  if (!plan || plan.kind !== "tracking") return [];
  const live = trackingLive(plan), cur = Array.isArray((plan.wip || {}).current) ? plan.wip.current : [];
  return (plan.rows || []).filter(r => r.unit && Number.isInteger(r.unit.issue)).map(r => {
    const inCur = unitInRun(cur, r.id), sub = live && inCur ? subIssuePlan(dir, r.unit) : null;
    return { row: r, unit: r.unit, inCur, want: sub ? unitRun(sub) : null, have: r.unit.live || null };
  });
}
/* The tracking board a sub-issue's board mirrors into (plan/RULES.md §3): the enclosing folder, when it is the parent's
   <issue>-<slug>/ and holds both plan.json and dashboard.html (parentBoard), else null. */
function parentFolder(dir, plan) {
  if (!plan || !plan.parent || !parentBoard(dir, plan.parent)) return null;
  const up = path.dirname(path.resolve(dir));
  return fs.existsSync(path.join(up, "plan.json")) ? up : null;
}
/* Write each unit's mirror (embed.js runs it before embedding). Returns one line per change. */
function mirrorUnitRuns(plan, dir) {
  const changes = [];
  unitRuns(plan, dir).forEach(x => {
    if (JSON.stringify(x.have) === JSON.stringify(x.want)) return;
    if (x.want) { x.unit.live = x.want; changes.push(`#${x.unit.issue}: run mirrored from its board, step ${x.want.step}, updated ${x.want.updated}${x.have ? ` (was step ${x.have.step}, updated ${x.have.updated})` : ""}`); }
    else if ("live" in x.unit) { delete x.unit.live; changes.push(`#${x.unit.issue}: run mirror cleared (${x.inCur ? "no board of its own in this tree, or the tracking board is not live" : "not in progress"})`); }
  });
  return changes;
}
/* The units' tests (plan/RULES.md §2, "The Tests tab"): on a tracking board each unit row carries unit.tests, its own board's tests block
   (testslib.js testsMirror(), with the names of the rows its classes verify), so the tracking board's Tests tab sums the units' tests. Nobody
   writes it by hand: embed.js writes it from the unit's plan.json in the same tree at every embed of the tracking board, landed units
   included, and clears it where the unit's board is not in the tree or records no tests. Returns [{ row, unit, want, have }]. */
function unitTests(plan, dir) {
  if (!plan || plan.kind !== "tracking") return [];
  const TL = require("./testslib.js");
  /* the mirror as the tracking board keeps it: its qa passes named "Quality Review N" (resolveBoard() renames them after the mirroring), so a
     landed unit's board that still says "qa pass N" neither re-mirrors at every embed nor warns as differing; on an open tracking board its
     test sets stored by name (testslib.js setsIn()), so a landed unit's board that stores the old numbers does not either */
  const open = !LV.boardClosed(plan);
  const mirrored = sub => { const m = JSON.parse(JSON.stringify(TL.testsMirror(sub))); PN.renamePassesIn(m); if (open) TL.setsIn(m); return m; };
  return (plan.rows || []).filter(r => r && r.unit && Number.isInteger(r.unit.issue)).map(r => { const sub = subIssuePlan(dir, r.unit); return { row: r, unit: r.unit, want: sub ? mirrored(sub) : null, have: r.unit.tests || null }; });
}
function mirrorUnitTests(plan, dir) {
  const changes = [];
  unitTests(plan, dir).forEach(x => {
    if (JSON.stringify(x.have) === JSON.stringify(x.want)) return;
    if (x.want) { x.unit.tests = x.want; changes.push(`#${x.unit.issue}: tests mirrored from its board`); }
    else if ("tests" in x.unit) { delete x.unit.tests; changes.push(`#${x.unit.issue}: tests mirror cleared (no board of its own in this tree, or it records no tests)`); }
  });
  return changes;
}
/* The units' landings (plan/RULES.md §3, "The units' landings"): on a tracking board each unit row whose own board has
   landed carries unit.landing { pr?, merge? }, that board's pull request and merge commit, as its own landed fact reads them: the pair from
   its asBuilt when asBuilt records either (a landed tracking board's asBuilt is its last unit's merge), else from its wip.landing (a tracking
   plan's own merge), never one from each, which the As built cell draws as the PR chip and the merge chip. Nobody writes it by hand: embed.js copies it from
   the unit's plan.json in the same tree (its view copy where fresher) at every embed of the tracking board, and clears it where the unit's
   board is not in the tree, has not landed or records neither. A unit with no board of its own keeps its landing on its row (asBuilt.merge,
   asBuilt.pr, written by unit-landed) and carries no mirror. Returns [{ row, unit, want, have }]. */
const landingPair = s => { const pr = s && Number.isInteger(s.pr) && s.pr > 0 ? s.pr : null, merge = s && typeof s.merge === "string" && /^[0-9a-f]{7,40}$/i.test(s.merge) ? s.merge : null; return pr || merge ? { ...(pr ? { pr } : {}), ...(merge ? { merge } : {}) } : null; };
function unitLandingOf(sub) {
  if (!sub || !LV.boardLanded(sub)) return null;
  /* a unit that landed into a branch other than the default carries that branch with its pair (plan/RULES.md §3, "The units' landings"; the route line) */
  const own = landingPair(sub.asBuilt);
  if (own && isBranchName(sub.asBuilt.into)) own.into = sub.asBuilt.into;
  return own || landingPair(sub.wip && sub.wip.landing);
}
function unitLandings(plan, dir) {
  if (!plan || plan.kind !== "tracking") return [];
  return (plan.rows || []).filter(r => r && r.unit && Number.isInteger(r.unit.issue)).map(r => ({ row: r, unit: r.unit, want: unitLandingOf(subIssuePlan(dir, r.unit)), have: r.unit.landing || null }));
}
function mirrorUnitLandings(plan, dir) {
  const changes = [];
  unitLandings(plan, dir).forEach(x => {
    if (JSON.stringify(x.have) === JSON.stringify(x.want)) return;
    if (x.want) { x.unit.landing = x.want; changes.push(`#${x.unit.issue}: landing mirrored from its board${x.want.pr ? `, PR #${x.want.pr}` : ""}${x.want.merge ? `, merge ${x.want.merge.slice(0, 7)}` : ""}`); }
    else if ("landing" in x.unit) { delete x.unit.landing; changes.push(`#${x.unit.issue}: landing mirror cleared (no board of its own in this tree, or it has not landed or records no landing)`); }
  });
  return changes;
}
const stampMs = s => { const t = Date.parse(String(s || "")); return isNaN(t) ? null : t; };
/* The mirrors that lag their sub-issue's board (check.js warns on each): "missing" (in progress with a board, no mirror), "older"
   (unit.live.updated earlier than the board's wip.updated), "differs" (not older, other content), "orphan" (a mirror embed.js
   would clear). */
function staleUnitRuns(plan, dir) {
  return unitRuns(plan, dir).map(x => {
    if (JSON.stringify(x.have) === JSON.stringify(x.want)) return null;
    if (!x.want) return { ...x, kind: "orphan" };
    if (!x.have) return { ...x, kind: "missing" };
    const h = stampMs(x.have.updated), w = stampMs(x.want.updated);
    return { ...x, kind: (h != null && w != null ? h < w : String(x.have.updated || "") < String(x.want.updated || "")) ? "older" : "differs" };
  }).filter(Boolean);
}

/* The repository root of the tree that holds a folder: the first ancestor with docs/plans, or null. A view copy's folder (below) is
   held by the tree whose docs/plans/.live/view/ it is in. */
function treeRoot(dir) {
  const v = viewParts(dir); if (v) return v.root;
  for (let d = path.resolve(dir); ; d = path.dirname(d)) { if (fs.existsSync(path.join(d, "docs", "plans"))) return d; if (path.dirname(d) === d) return null; }
}
/* The live view's copies of boards (plan/RULES.md §4, "The live view of a landing"): the post-merge refresh shows a landed issue's board,
   and its parent tracking board's unit landed, without writing a tracked file, in a copy of each board under the main checkout's
   git-ignored docs/plans/.live/view/<the board's folder under docs/plans/>/ (plan.json, dashboard.html, plan.js). The copy's
   dashboard.html carries <base href="<the tracked folder>/" data-live-view> right after <head>, so every relative link (the Markdown,
   the parent's and the units' boards, the live markers) resolves as from the tracked board; deviation.js reads the line as no
   difference from the template. The copy is read in place of the tracked board (board.js --live, apply-event.js --view) only while it
   is fresher (planStamp(): the later stamp wins, the tracked board on a tie), so once the next landing commits the landed state the copy
   is stale, and board.js --live removes it. */
const VIEW = ["docs", "plans", ".live", "view"];
function viewParts(dir) {
  const parts = path.resolve(dir).split(path.sep);
  for (let i = parts.length - VIEW.length; i >= 1; i--) if (VIEW.every((s, k) => parts[i + k] === s)) return { root: parts.slice(0, i).join(path.sep) + (i === 1 ? path.sep : ""), rel: parts.slice(i + VIEW.length) };
  return null;
}
/* the folder a view copy's <base> line names, or null (no copy, no line) */
function viewBaseFolder(dir) {
  let html; try { html = fs.readFileSync(path.join(dir, "dashboard.html"), "utf8"); } catch (e) { return null; }
  const m = html.match(/<base href="([^"]*)" data-live-view>/); if (!m) return null;
  try { return /^file:/i.test(m[1]) ? path.resolve(require("url").fileURLToPath(m[1])) : path.resolve(dir, m[1]); } catch (e) { return null; }
}
/* the tracked folder a view copy's folder stands for, or null when the folder is no view copy: the board where it lives. That is the main
   checkout's folder, or, for a land step raised before the merge (plan/RULES.md §4, "The live view of a landing"), the same folder in the
   worktree its <base> line names while that worktree holds the board: until the merge the board lives only there. */
function viewSource(dir) {
  const v = viewParts(dir); if (!v) return null;
  const own = path.join(v.root, "docs", "plans", ...v.rel), b = viewBaseFolder(dir);
  return b && path.resolve(b) !== path.resolve(own) && b.endsWith(path.sep + path.join("docs", "plans", ...v.rel)) && fs.existsSync(path.join(b, "plan.json")) ? b : own;
}
/* the view copy's folder of a tracked board's folder, in the tree `root` (default: the folder's own tree) */
function viewDirOf(dir, root) {
  const own = treeRoot(dir), rel = path.relative(path.join(own, "docs", "plans"), path.resolve(dir));
  return path.join(root || own, ...VIEW, ...(rel ? rel.split(path.sep) : []));
}
const VIEW_BASE_RE = /<base [^>]*data-live-view[^>]*>\r?\n/;
/* While a view copy is resolved (embed.js, apply-event.js --view) or checked (check.js), its links to a neighbouring board (the parent,
   a unit, any other issue) open that board's own view copy where a fresh one exists, so the live view stays one view: the landed
   issue's copy opens its tracking board's copy, and back. The link is written from the tracked folder the copy's <base> names; from a
   worktree (a land step raised before the merge) it stays that worktree's, and the marker boards.js opens the newest. Off otherwise: a
   tracked board never links into .live/. A tracking board's mirror of a unit's run reads the unit's copy the same way, in the main
   checkout's view (root): a unit at its land step moves in the view alone (viewedFolder()). */
const VIEW_LINKS = { on: false, root: null };
const setViewLinks = (on, root) => { VIEW_LINKS.on = !!on; VIEW_LINKS.root = on && root ? root : null; };
/* the folder a board's data is read from while a view copy is resolved: its fresh view copy, else the folder itself */
function viewedFolder(dir) { if (!VIEW_LINKS.on) return dir; const v = viewOf(dir, VIEW_LINKS.root || undefined); return v && v.fresh ? v.dir : dir; }
function viewLink(from, rel) {
  if (!VIEW_LINKS.on || !rel || /^[a-z][a-z0-9+.-]*:/i.test(rel)) return rel;
  const target = path.resolve(from, rel), dir = path.dirname(target);
  if (viewParts(dir)) return rel;
  const v = viewOf(dir); if (!v || !v.fresh || !fs.existsSync(path.join(v.dir, path.basename(target)))) return rel;
  return path.relative(path.resolve(from), path.join(v.dir, path.basename(target))).split(path.sep).join("/");
}
/* the href of a view copy's <base> line: relative, or a file URL where none exists (a worktree on another drive; the copy is git-ignored and never committed) */
function viewBaseHref(viewDir, trackedDir) {
  const rel = path.relative(viewDir, trackedDir);
  return path.isAbsolute(rel) ? require("url").pathToFileURL(path.resolve(trackedDir) + path.sep).href : rel.split(path.sep).join("/") + "/";
}
/* a board's HTML as its view copy: the <base> line naming the tracked folder, right after <head> (replacing one there) */
function withViewBase(html, viewDir, trackedDir) {
  const href = viewBaseHref(viewDir, trackedDir), eol = /\r\n/.test(html) ? "\r\n" : "\n";
  const h = html.replace(VIEW_BASE_RE, ""), m = h.match(/<head[^>]*>\r?\n/);
  if (!m) throw new Error("the board has no <head> line to carry the view copy's <base>");
  return h.slice(0, m.index + m[0].length) + `<base href="${href}" data-live-view>` + eol + h.slice(m.index + m[0].length);
}
/* How fresh a board's data is: its wip.updated (else since, else asBuilt.date), or on a tracking board a later unit.live.updated it
   mirrors (board.js keeps the freshest copy of each board by it) */
const planStamp = plan => { const w = (plan && plan.wip) || {};
  return [String(w.updated || w.since || ((plan && plan.asBuilt) || {}).date || ""), ...((plan && plan.rows) || []).map(r => String((((r && r.unit) || {}).live || {}).updated || ""))].sort().pop(); };
const readPlanIn = d => { try { return JSON.parse(fs.readFileSync(path.join(d, "plan.json"), "utf8")); } catch (e) { return null; } };
/* The view copy of a tracked board's folder, in the tree `root`: { dir, fresh } when one exists (fresh: its data is later than the
   tracked board's), else null. */
function viewOf(dir, root) {
  const v = viewDirOf(dir, root), vp = readPlanIn(v); if (!vp) return null;
  const tp = readPlanIn(dir); return { dir: v, fresh: !tp || planStamp(vp) > planStamp(tp) };
}
/* A view copy of an issue's board that has not landed yet (plan/RULES.md §4, "Seeding at sized"): its land under way (at landing or merge), or merged with
   parts still to resolve (landed raised, status not built, its enrichment under way). A sized seeds the second as it stands, and the event reseed brings the finished state
   when the refresh ends; the copy stays until then, as the enrichment's target. A tracking board has no landing of its own to wait for: its copy is held by its units'. */
const notYetLanded = plan => !!plan && plan.kind !== "tracking" && !["built", "abandoned"].includes(plan.status);
/* merged, its parts still to resolve: the copy an enrichment is writing, kept however fresh its tracked board reads until it has landed */
const landedPending = plan => notYetLanded(plan) && ((plan.wip || {}).event || {}).name === "landed";
/* what is still to write of a landed unit on its tracking board, from the sub-issue's board and documents: only the plain fact as its summary, no reconciled impact entry, no
   effect recorded on the initiative's impact. Nothing left, no enrichment (apply-event.js), and no reason to keep its copies (board.js --live).
   A summary that still reads as at the unit's filing ("Filed as #n…", "Not filed yet…") is one still to write too: applyParent() keeps a
   summary it did not write itself, so a landing would otherwise leave it as it stood before the unit's run (KotlinBottools #2's row for #27). */
const FILING_TIME = /^(?:Filed as #\d+\b|not filed yet\b)/i;
/* A unit's start on its tracking board (plan/RULES.md §4, the sized row, "Also on the tracking board"): once its run has started, a summary that
   still reads as at its filing (FILING_TIME) gives way to this plain fact, which the approving review's and the landing's plain facts replace in
   turn (apply-event.js applyParent()). A unit that is itself a tracking issue takes it at its planning run's start as every unit does, and the
   catch-up below never gives it (unitIsTracking()): its own board moves it (trackingUnitMove()). */
const startedSummary = n => `#${n}'s run has started; it is not merged yet.`;
const STARTED_SUMMARY = /^#\d+'s run has started; it is not merged yet\.$/;
/* Whether a unit of the tracking board in `dir` is itself a tracking issue: true where its Row mirrors its own units' runs (unit.runs) or its board
   in this tree is a tracking board, false where its board in this tree is of another kind, null where nothing here tells (no board of its own here). */
function unitIsTracking(dir, row) {
  const u = row && row.unit; if (!u) return null;
  if (Array.isArray(u.runs)) return true;
  const sub = dir ? subIssuePlan(dir, u) : null;
  return sub ? sub.kind === "tracking" : null;
}
/* The catch-up of the start's plain fact (plan/RULES.md §4, the sized row): on a live tracking board, every filed unit in progress (in wip.current,
   pending or in progress) whose summary still reads as at its filing, and that is known not to be itself a tracking issue, takes the start's plain
   fact; a summary written otherwise is kept. Returns one line per summary written. */
function startedSummaries(plan, dir) {
  const out = [];
  if (!plan || plan.kind !== "tracking" || !trackingLive(plan)) return out;
  const cur = (plan.wip || {}).current;
  (Array.isArray(plan.rows) ? plan.rows : []).forEach(r => {
    if (!r || !r.unit || !unitFiled(r) || !unitInRun(cur, r.id)) return;
    const ab = r.asBuilt && typeof r.asBuilt === "object" ? r.asBuilt : null;
    if (!["pending", "in-progress"].includes((ab && ab.state) || "pending") || !FILING_TIME.test(String((ab && ab.summary) || "").trim())) return;
    if (unitIsTracking(dir, r) !== false) return;
    const want = startedSummary(r.unit.issue);
    r.asBuilt = { ...(ab || { state: "pending" }), summary: want };
    out.push(`${r.id}: asBuilt.summary "${want}" (its run had started, its summary still read as at its filing)`);
  });
  return out;
}
/* A unit that is itself a tracking issue (plan/RULES.md §3, "Next is the next one up", "A unit that is itself a tracking issue"): started at its
   planning run's sizing like every unit; once its plan has landed (its own board's wip.landing records the plan's merge) and while none of its own
   units has started, pending again and out of its parent's wip.current, the plan's merge never counting as its landing; in progress again from its
   first own unit's start. trackingUnitPhase() reads that from the unit's own board: "planning", "plan-landed" or "units". */
function trackingUnitPhase(sub) {
  if (!sub || sub.kind !== "tracking") return null;
  const w = sub.wip || {}, units = (Array.isArray(sub.rows) ? sub.rows : []).filter(r => r && r.unit);
  if (units.some(r => unitInRun(w.current, r.id) || ["in-progress", "complete", ...UNIT_LANDED].includes(((r.asBuilt || {}).state) || "pending"))) return "units";
  const L = w.landing && typeof w.landing === "object" ? w.landing : null;
  return L && (L.merge || L.pr) ? "plan-landed" : "planning";
}
/* its own first unit to start: the first "#m started" its trail records among its units, else the first started unit in Row order */
function firstUnitOf(sub) {
  const units = (Array.isArray(sub && sub.rows) ? sub.rows : []).filter(r => r && r.unit && Number.isInteger(r.unit.issue)), w = (sub && sub.wip) || {};
  const started = units.filter(r => unitInRun(w.current, r.id) || ["in-progress", "complete", ...UNIT_LANDED].includes(((r.asBuilt || {}).state) || "pending"));
  const issues = new Set(started.map(r => r.unit.issue));
  const t = (Array.isArray(sub && sub.trail) ? sub.trail : []).map(x => (String((x && x.label) || "").match(/^#(\d+) started$/) || [])[1]).map(Number).find(n => issues.has(n));
  return t || (started[0] ? started[0].unit.issue : null);
}
/* the issues as a list: "#39 to #42" for three or more in a run, else "#39 and #41", "#39, #41 and #44" */
function issueList(ns) {
  const a = ns.map(n => `#${n}`), run = ns.length > 2 && ns.every((n, i) => i === 0 || n === ns[i - 1] + 1);
  return run ? `#${ns[0]} to #${ns[ns.length - 1]}` : a.length < 3 ? a.join(" and ") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`;
}
/* its summary once its plan has landed, while none of its units has started: "Filed as #27; its plan landed through PR #38; its units #39 to #42
   are filed and none has started. #39 starts first." (before its units are filed: "…; its units are filed next.") */
function planLandedSummary(sub) {
  const L = ((sub && sub.wip) || {}).landing || {}, how = Number.isInteger(L.pr) ? ` through PR #${L.pr}` : typeof L.merge === "string" ? ` as ${L.merge.slice(0, 7)}` : "";
  const units = (Array.isArray(sub.rows) ? sub.rows : []).filter(r => r && r.unit), filed = units.filter(unitFiled), head = `Filed as #${sub.issue}; its plan landed${how}`;
  if (!filed.length) return `${head}; its units are filed next.`;
  const list = issueList(filed.map(r => r.unit.issue)), nx = nextUnit(sub);
  return `${head}; ${filed.length === units.length ? `its units ${list} are filed` : `${filed.length} of its ${units.length} units ${filed.length === 1 ? "is" : "are"} filed (${list})`} and none has started.${nx && unitFiled(nx) ? ` #${nx.unit.issue} starts first.` : ""}`;
}
/* its summary from its first own unit's start */
const firstUnitSummary = (n, m) => `#${n}'s first unit, #${m}, has started; #${n} lands with its last unit.`;
const FIRST_UNIT_SUMMARY = /^#\d+'s first unit, #\d+, has started; #\d+ lands with its last unit\.$/;
/* The move of such a unit's Row on its parent tracking board `plan`, from its own board `sub` as it stands: at "plan-landed" out of wip.current, its
   summary the plan's landing; at "units" into wip.current, its summary the first unit's start. A summary is replaced only where it is one the
   events write before (empty, as at its filing, the start's plain fact, or the plan's landing); one written otherwise is a fill's and kept. A unit
   complete, landed, dropped or deferred is left alone. Returns one line per change. */
function trackingUnitMove(plan, row, sub) {
  const out = [], phase = trackingUnitPhase(sub), w = plan.wip = plan.wip || {};
  if (!row || !row.unit || !phase || phase === "planning" || !trackingLive(plan)) return out;
  const ab = row.asBuilt && typeof row.asBuilt === "object" ? row.asBuilt : null, st = (ab && ab.state) || "pending";
  if (!["pending", "in-progress"].includes(st)) return out;
  const s0 = String((ab && ab.summary) || "").trim(), cur = Array.isArray(w.current) ? w.current.map(String) : [], cell = row.id + ".built";
  if (phase === "plan-landed") {
    if (unitInRun(cur, row.id)) { w.current = cur.filter(a => { const p = a.split("."); return p[0] !== row.id || p[1] === "units"; }); out.push(`${row.id} pending again, out of wip.current (#${sub.issue}'s plan has landed and none of its units has started)`); }
    const want = planLandedSummary(sub);
    if (s0 !== want && (!s0 || FILING_TIME.test(s0) || STARTED_SUMMARY.test(s0))) { row.asBuilt = { ...(ab || { state: "pending" }), summary: want }; out.push(`${row.id}'s summary "${want}"`); }
  } else {
    if (!unitInRun(cur, row.id)) { w.current = [...cur, cell]; out.push(`${row.id} in progress (#${sub.issue}'s first unit has started)`); }
    const m = firstUnitOf(sub);
    if (m && (!s0 || FILING_TIME.test(s0) || STARTED_SUMMARY.test(s0))) { const want = firstUnitSummary(sub.issue, m); row.asBuilt = { ...(ab || { state: "pending" }), summary: want }; out.push(`${row.id}'s summary "${want}"`); }
  }
  return out;
}
/* The catch-up of that move (plan/RULES.md §3, "A unit that is itself a tracking issue"): on a live tracking board, each filed unit whose own board in
   this tree is a tracking board moves as its board stands; wip.next follows. Returns one line per change. */
function trackingUnitStates(plan, dir) {
  const out = [];
  if (!plan || plan.kind !== "tracking" || !trackingLive(plan) || !dir) return out;
  (Array.isArray(plan.rows) ? plan.rows : []).forEach(r => {
    if (!r || !r.unit || !unitFiled(r)) return;
    const sub = subIssuePlan(dir, r.unit); if (!sub || sub.kind !== "tracking") return;
    out.push(...trackingUnitMove(plan, r, sub));
  });
  if (out.length) { const nx = nextUnit(plan), id = nx ? nx.id : null; if (plan.wip.next !== id) { plan.wip.next = id; out.push(`wip.next ${id}`); } }
  return out;
}
/* What check.js warns of such a unit (UNIT SUMMARY STALE), or null: its Row not moved as its own board in this tree stands */
function trackingUnitStale(dir, plan, row) {
  const sub = dir && row && row.unit ? subIssuePlan(dir, row.unit) : null, phase = trackingUnitPhase(sub);
  if (!phase || phase === "planning" || !trackingLive(plan)) return null;
  const st = ((row.asBuilt || {}).state) || "pending"; if (!["pending", "in-progress"].includes(st)) return null;
  const s0 = String((row.asBuilt || {}).summary || "").trim(), inRun = unitInRun((plan.wip || {}).current, row.id), early = !s0 || FILING_TIME.test(s0) || STARTED_SUMMARY.test(s0);
  if (phase === "plan-landed") {
    const want = planLandedSummary(sub), bad = [inRun ? "it is in wip.current" : null, s0 !== want && (STARTED_SUMMARY.test(s0) || FIRST_UNIT_SUMMARY.test(s0)) ? "its summary says its run is under way" : null].filter(Boolean);
    return bad.length ? `is itself a tracking issue whose plan has landed and none of whose units has started, but ${bad.join(" and ")}: it reads pending, out of wip.current, with "${want}" (the tracking board's next event writes it), or write the summary` : null;
  }
  const m = firstUnitOf(sub), bad = [!inRun ? "it is not in wip.current" : null, early && m ? "its summary still reads as before its units started" : null].filter(Boolean);
  return bad.length ? `is itself a tracking issue whose first unit has started, but ${bad.join(" and ")}: it reads in progress${m ? `, with "${firstUnitSummary(sub.issue, m)}"` : ""} (the tracking board's next event writes it), or write the summary` : null;
}
function unitLeft(plan, row) {
  const I = plan && plan.impact && typeof plan.impact === "object" ? plan.impact : null, sum = String(((row || {}).asBuilt || {}).summary || "").trim(), id = (row || {}).id;
  return [...(/^#\d+ landed( through PR #\d+)?( as [0-9a-f]{7,40})?\.$/.test(sum) || !sum || FILING_TIME.test(sum) || STARTED_SUMMARY.test(sum) || FIRST_UNIT_SUMMARY.test(sum) ? ["summary"] : []),
    ...(I && !(Array.isArray(I.units) && I.units.some(e => e && e.unit === id && e.basis === "as-built")) ? ["impact entry"] : []),
    ...(I && !(Array.isArray(I.changes) && I.changes.some(c => c && c.unit === id)) ? ["effect on the initiative's impact"] : [])];
}
/* Every issue folder under docs/plans/ of a tree that holds a board: { issue, dir } for each <issue>-<slug>/ with a dashboard.html,
   in name order, parents before their children. */
function boardFolders(root) {
  const base = path.join(root, "docs", "plans"), found = [];
  const walk = dir => {
    let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    ents.sort((a, b) => a.name.localeCompare(b.name)).forEach(d => {
      if (!d.isDirectory() || d.name.startsWith("_") || d.name.startsWith(".") || d.name === "research" || d.name === "superseded") return;
      const p = path.join(dir, d.name), m = d.name.match(/^(\d+)-/);
      if (m && fs.existsSync(path.join(p, "dashboard.html"))) found.push({ issue: parseInt(m[1], 10), dir: p });
      walk(p);
    });
  };
  if (fs.existsSync(base)) walk(base);
  return found;
}
const boardLink = (from, toDir) => viewLink(from, path.relative(path.resolve(from), path.join(toDir, "dashboard.html")).split(path.sep).join("/"));

/* The board of the landed issue a fix corrects (plan.fixOf; plan/RULES.md §1, "A fix to an earlier plan's work"),
   seen from the fix's board in `dir`: "../dashboard.html" when the fix's folder sits inside that issue's folder (a folded-in fix), else that
   issue's board wherever it is in the tree (a fix under its own GitHub parent), else null. A link only to a file that exists. */
function fixOfBoard(dir, fixOf) {
  if (!isObj(fixOf) || !Number.isInteger(fixOf.issue) || fixOf.issue <= 0) return null;
  const up = path.dirname(path.resolve(dir));
  if (path.basename(up).startsWith(fixOf.issue + "-") && fs.existsSync(path.join(up, "dashboard.html"))) return viewLink(dir, "../dashboard.html");
  const root = treeRoot(dir); if (!root) return null;
  const hit = boardFolders(root).find(b => b.issue === fixOf.issue && path.resolve(b.dir) !== path.resolve(dir));
  return hit ? boardLink(dir, hit.dir) : null;
}
/* Whether a fix's folder sits inside the folder of the landed issue it fixes (a folded-in fix): check.js leaves such a folder out of the
   "kept outside its parent's folder" warning when the fix has no GitHub parent. */
const foldedIn = (dir, plan) => !!(plan && isObj(plan.fixOf) && Number.isInteger(plan.fixOf.issue) && path.basename(path.dirname(path.resolve(dir))).startsWith(plan.fixOf.issue + "-"));
/* The parent tracking issue's board, seen from a sub-issue's board in `dir` (plan/RULES.md §1, "Links to an issue's board"): the
   enclosing folder, when it is the parent's <issue>-<slug>/ and holds dashboard.html. Returns { board: "../dashboard.html" } or
   null, so the parent is linked to its board only when that file exists. */
function parentBoard(dir, parent) {
  if (!parent || !Number.isInteger(parent.issue) || parent.issue <= 0) return null;
  const up = path.dirname(path.resolve(dir));
  return path.basename(up).startsWith(parent.issue + "-") && fs.existsSync(path.join(up, "dashboard.html")) ? { board: viewLink(dir, "../dashboard.html") } : null;
}

/* Every issue an issue board names, where the board names it (plan/RULES.md §1): one entry per place, { n, repo, at, how, place,
   since }. how is "field" (a number the board links: the parent, a unit, a roadmap item, a follow-up, a blocker, a deferred part's
   issue, an ancestor folder in the breadcrumb), "text" (a #n or an owner/repo#n of its own repo outside `code` spans, in a field
   the board renders as linked text) or "url" (a GitHub URL of the issue written in the data, which the board links to GitHub
   whatever the rule). since is the template rule that first linked the place to a board: "sub" for the sub-issue rule (the
   SUB_BOARDS map: a unit's row, chain, inspector and roadmap entry, and every #n the board links), "issue" for the widened rule
   (the ISSUE_BOARDS map: the parent, the breadcrumb, the roadmap of an issue board, and the WIP strip's unit lines and "blocked
   by" tags and the deferred badge, which were plain text before). Names, ids, paths, states, dates and titles are written
   without links and skipped; "PR #n" is a pull request, never an issue. Approximate by design: it names the places a reader
   clicks. */
const ISSUE_UNLINKED = new Set(["$comment", "schema", "repo", "slug", "folder", "kind", "status", "id", "where", "title", "system", "slot", "top", "page", "board",
  "branch", "step", "steps", "since", "updated", "state", "verdict", "column", "date", "sha", "merge", "version", "pr", "files", "n", "level", "current", "next",
  "resume", "qa", "qaMax", "pass", "findings", "question", "questions", "landing", "chosen", "settles", "when", "issueBoards",
  "event", "research", "phase", "drafted", "stages", "severity", "started", "returned", "asked", "answered", "verdicts", "deviations", "hash", "list", "links", "pages",
  "class", "module", "path", "testSet", "testLevel", "byModule", "rowNames", "base", "stage", "signature"]);
const reEsc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const UNIT_LANDED = ["landed", "as-planned", "amended", "deviated"];
/* Left for later (plan/RULES.md §2, the As built tile; §3, the chain's progress): a row whose written verdict leaves it as is (kind
   "leave" with a summary) and that is resolved as planned (pending, as-planned or amended) is not built, so the counts leave it out
   of both figures and name it beside them. One that column 4 records built after all (deviated; a unit complete or landed) counts
   as built again; a dropped or deferred one keeps its own state. The plan-board template's leftForLater() is the same rule. */
const leftForLater = r => { const v = (r && r.verdict) || {}; return v.kind === "leave" && verdictWritten(v) && !["deviated", "dropped", "deferred", "complete", "landed"].includes(recordedState(r)); };
/* Statements (plan/RULES.md §2, "Statements"). A Verdict cell holds a list of statements, verdict.statements, each { text, ref, label,
   excerpt }: one decision per statement, bullets (verdict.list "bullets", the default) or numbered when order matters ("numbered"),
   each ending with a parenthesised reference to the plan paragraph it rests on, ref, a relative link to a section of a Markdown file
   (plan.md, a plan-<unit>.md, architecture.md for a unit row) with GitHub's heading anchor. embed.js copies the section's heading and
   first paragraph into excerpt { heading, paragraph, hash } (copyExcerpts(), below); the board shows it in the inspector when the
   reference is clicked, and check.js warns once the section has changed since the copy (excerptDrift()). A verdict written before the
   statements carries one paragraph in verdict.summary instead; both read as written. The As built cell carries one statement per
   verdict statement, asBuilt.statements, in the same order, each { text, state, ref? } with its adaptation, state "as-planned",
   "amended" or "deviated", marked with the as-built titles' symbols; the row's outcome is derived from them (statementOutcome()). */
const STMT_STATES = ["as-planned", "amended", "deviated"];
const stmtList = x => (x && Array.isArray(x.statements) ? x.statements : []).filter(s => s && typeof s === "object");
const verdictWritten = v => !!v && (stmtList(v).some(s => typeof s.text === "string" && s.text.trim()) || (typeof v.summary === "string" && !!v.summary.trim()));
/* The outcome a row's as-built statements give: deviated if any statement deviated, else amended if any amended, else as planned; null
   when the row has none (or one with no valid adaptation: check.js fails it), and on a tracking board's unit row, whose statements
   live on its sub-issue's board. */
function statementOutcome(row) {
  if (!row || row.unit) return null;
  const ss = stmtList(row.asBuilt).map(s => s.state);
  if (!ss.length || ss.some(s => !STMT_STATES.includes(s))) return null;
  return ss.includes("deviated") ? "deviated" : ss.includes("amended") ? "amended" : "as-planned";
}
/* A row's recorded state: the outcome its as-built statements derive, else asBuilt.state; dropped, deferred, complete and landed are
   kept as stored. Before the outcome the stages still decide (stagedState(), builtState()). */
const recordedState = row => { const st = ((row && row.asBuilt) || {}).state || "pending"; return ["dropped", "deferred", "complete", "landed"].includes(st) ? st : statementOutcome(row) || st; };
function issueRefs(plan) {
  const out = [];
  if (!plan || typeof plan !== "object") return out;
  const repo = plan.repo || "", tracking = plan.kind === "tracking";
  // plain: the place was plain text, not a link at all, before the widened rule (the WIP strip's unit lines, the "blocked by"
  // tags, the deferred badge); crumb: the breadcrumb, which linked every ancestor's board whether or not it existed
  const add = (n, at, place, since, how, r, flags) => { if (Number.isInteger(n) && n > 0 && (!r || r === repo)) out.push({ n, repo: r || null, at, how: how || "field", place, since: since || "issue", ...(flags || {}) }); };
  /* fields */
  String(plan.folder || "").split("/").filter(Boolean).slice(2, -1).forEach(s => { const m = s.match(/^(\d+)-/); if (m) add(parseInt(m[1], 10), "folder", "the breadcrumb", "issue", "field", null, { crumb: true }); });
  if (plan.parent) add(plan.parent.issue, "parent.issue", 'the header\'s "part of" chip', "issue");
  if (isObj(plan.fixOf)) add(plan.fixOf.issue, "fixOf.issue", "the header's \"fix to\" chip", "issue");
  const rm = plan.roadmap;
  if (!tracking && rm) { add(rm.issue, "roadmap.issue", "the Context roadmap", "issue"); (rm.items || []).forEach((x, i) => add(x.issue, `roadmap.items[${i}]`, "the Context roadmap", "issue")); }
  (plan.followUps || []).forEach((f, i) => add(f.issue, `followUps[${i}]`, `followUps[${i}] in Context`, "sub", "field", f.repo));
  const w = plan.wip || {}, bl = w.blockers || {};
  ["waitsOn", "blocks"].forEach(k => (bl[k] || []).forEach((x, i) => add(x.issue, `wip.blockers.${k}[${i}]`, `the WIP strip's ${k === "waitsOn" ? "waits on" : "blocks"}`, "sub", "field", x.repo)));
  const rows = Array.isArray(plan.rows) ? plan.rows : [], units = rows.filter(r => r.unit && Number.isInteger(r.unit.issue));
  rows.forEach(r => { const b = r.asBuilt || {}; if (!Number.isInteger(b.issue)) return;
    add(b.issue, `rows(${r.id}).asBuilt.issue`, `the inspector's "moved to" of ${r.id}`, "sub");
    if (b.state === "deferred") add(b.issue, `rows(${r.id}).asBuilt.issue`, `the "deferred → #${b.issue}" badge of ${r.id}`, "issue", "field", null, { plain: true }); });
  if (tracking) {
    const live = !["built", "abandoned"].includes(plan.status) && !["landed", "cancelled"].includes(w.step);
    const cur = Array.isArray(w.current) ? w.current : [], inCur = r => unitInRun(cur, r.id);
    const stateOf = r => (r.asBuilt || {}).state || "pending";
    units.forEach(r => {
      const n = r.unit.issue;
      add(n, `rows(${r.id}).unit.issue`, `the unit row's label (${r.id})`, "sub");
      add(n, `rows(${r.id}).unit.issue`, "the Context roadmap", "sub");
      add(n, `rows(${r.id}).unit.issue`, `the inspector's unit entry (${r.id})`, "sub");
      (r.unit.blockedBy || []).forEach((m, j) => add(m, `rows(${r.id}).unit.blockedBy[${j}]`, `the inspector's "blocked by" of ${r.id}`, "sub"));
      if (live && inCur(r)) add(n, `rows(${r.id}).unit.issue`, `the WIP strip's "In progress" line`, "issue", "field", null, { plain: true });
    });
    const nx = live && w.next ? units.find(r => r.id === w.next && !inCur(r) && stateOf(r) === "pending") : null;
    if (nx) {
      add(nx.unit.issue, `rows(${nx.id}).unit.issue`, `the WIP strip's "Up next" line`, "issue", "field", null, { plain: true });
      (nx.unit.blockedBy || []).filter(m => { const b = units.find(x => x.unit.issue === m); return !(b && UNIT_LANDED.includes(stateOf(b))); })
        .forEach(m => add(m, `rows(${nx.id}).unit.blockedBy`, `the "blocked by" tags of the unit up next (${nx.id})`, "issue", "field", null, { plain: true }));
    }
  }
  /* text: a tracking board does not render plan.roadmap (it draws its own from the units) */
  const skipTop = new Set(["asBuilt", "baseline", "parent", "systems", ...(tracking ? ["roadmap"] : [])]);
  const scan = (v, at, ctx) => {
    if (typeof v === "string") {
      if (/\.ref$/.test(at) && /^PR #?\d+$/i.test(v.trim())) return;
      v.split("`").forEach((x, i) => { if (i % 2) return;
        const re = /(^|[\s(>;,])(?:(PR )#\d+|([\w.-]+\/[\w.-]+)#(\d+)|#(\d+))\b/g; let m;
        while ((m = re.exec(x))) { if (m[2]) continue; const n = parseInt(m[4] || m[5], 10); add(n, at, `#${n} in ${at}`, "sub", "text", m[3] || null); } });
      const ure = new RegExp(`github\\.com/${reEsc(repo)}/issues/(\\d+)\\b`, "g"); let u;
      while ((u = ure.exec(v))) add(parseInt(u[1], 10), at, `${at} (a GitHub URL written in the data)`, "sub", "url");
    } else if (Array.isArray(v)) v.forEach((x, i) => scan(x, `${at}[${i}]`, ctx));
    else if (v && typeof v === "object") Object.keys(v).forEach(k => {
      if (ISSUE_UNLINKED.has(k) || (at === "" && skipTop.has(k))) return;
      if (k === "name" && ctx !== "options") return;   // a row's name is plain text; an option's is linked text in the decision log
      if (k === "label" && ctx !== "trail") return;    // a milestone's or document's label is plain; a trail entry's is linked text
      scan(v[k], at ? `${at}.${k}` : k, k);
    });
  };
  scan(plan, "", null);
  return out;
}

/* The boards of the other issues an issue board names (plan/RULES.md §1): every issue in issueRefs (fields and text) that is neither
   this issue, nor its parent (parent.board), nor a unit of this tracking board (unit.board), and whose board's dashboard.html is
   in this tree, anywhere under docs/plans/. Returns { "<n>": "<path relative to dir>" } in issue order; {} outside a tree. */
function otherBoards(plan, dir) {
  const root = treeRoot(dir), want = {};
  if (!root || !plan) return want;
  const self = path.resolve(dir), par = plan.parent && plan.parent.issue;
  const units = new Set(plan.kind === "tracking" ? (plan.rows || []).filter(r => r.unit).map(r => r.unit.issue) : []);
  const named = [...new Set(issueRefs(plan).filter(r => r.how !== "url").map(r => r.n))].sort((a, b) => a - b);
  if (!named.length) return want;
  const all = boardFolders(root);
  named.forEach(n => {
    if (n === plan.issue || n === par || units.has(n)) return;
    const hit = all.find(b => b.issue === n && path.resolve(b.dir) !== self);
    if (hit) want[String(n)] = boardLink(dir, hit.dir);
  });
  return want;
}

/* Link every issue an issue board names to that issue's board, from the folders on disk (embed.js runs it before embedding, so
   nobody writes these links by hand; plan/RULES.md §1): a tracking board's units (unit.board, linkSubIssueBoards), the parent
   (parent.board: "../dashboard.html" when the enclosing folder is the parent's and holds its board, else null), and every other
   issue it names (issueBoards: { "<n>": path }, present only while one is linked). A link is made only to a file that exists, and
   cleared when the file is gone. Returns one line per change. */
function linkIssueBoards(plan, dir) {
  const changes = linkSubIssueBoards(plan, dir);
  if (!plan) return changes;
  // the units' runs first (a tracking board): a mirrored detail may name issues, which issueBoards then links
  changes.push(...mirrorUnitRuns(plan, dir));
  // each unit's tests, from its own board, for the Tests tab (plan/RULES.md §2, "The Tests tab")
  changes.push(...mirrorUnitTests(plan, dir));
  // each unit's landing, from its own board, for the As built cell's PR and merge chips (plan/RULES.md §3, "The units' landings")
  changes.push(...mirrorUnitLandings(plan, dir));
  if (plan.parent && Number.isInteger(plan.parent.issue)) {
    const hit = parentBoard(dir, plan.parent), want = hit ? hit.board : null;
    if ((plan.parent.board || null) !== want) {
      changes.push(`parent #${plan.parent.issue}: parent.board ${plan.parent.board ? JSON.stringify(plan.parent.board) : "unset"} → ${want ? JSON.stringify(want) : "null (the enclosing folder holds no board of #" + plan.parent.issue + ")"}`);
      plan.parent.board = want;
    }
  }
  /* a fix to an earlier plan's work (plan/RULES.md §1, "A fix to an earlier plan's work"): fixOf.board, the
     landed issue's board it fixes, from the folders on disk: the enclosing folder when it is that issue's (a folded-in fix), else that
     issue's board anywhere in the tree (a fix under its own GitHub parent), else null */
  if (isObj(plan.fixOf) && Number.isInteger(plan.fixOf.issue)) {
    const want = fixOfBoard(dir, plan.fixOf);
    if ((plan.fixOf.board || null) !== want) { changes.push(`fix to #${plan.fixOf.issue}: fixOf.board ${plan.fixOf.board ? JSON.stringify(plan.fixOf.board) : "unset"} → ${want ? JSON.stringify(want) : "null (no board of #" + plan.fixOf.issue + " in this tree)"}`); plan.fixOf.board = want; }
  }
  const want = otherBoards(plan, dir), have = plan.issueBoards && typeof plan.issueBoards === "object" ? plan.issueBoards : {};
  if (JSON.stringify(have) !== JSON.stringify(want) || ("issueBoards" in plan && !Object.keys(want).length)) {
    new Set([...Object.keys(have), ...Object.keys(want)]).forEach(n => { if (have[n] !== want[n]) changes.push(`#${n}: issueBoards ${have[n] ? JSON.stringify(have[n]) : "unset"} → ${want[n] ? JSON.stringify(want[n]) : "removed (no board in this tree)"}`); });
    if (Object.keys(want).length) plan.issueBoards = want; else delete plan.issueBoards;
    if (!changes.length) changes.push(Object.keys(want).length ? "issueBoards: put in issue order" : "issueBoards: empty, removed");
  }
  return changes;
}

/* The markers of the templates that route an issue's links to its board (plan/RULES.md §1). SUB_BOARDS: the sub-issue rule (a
   tracking board's units; on the repository work board, every sub-issue with a board). ISSUE_BOARDS: the widened rule (every issue the board
   names that has a board: the parent, the units, every other issue; the WIP strip's unit lines and "blocked by" tags linked). A
   page with neither links every #n to GitHub. */
const SUB_BOARD_MARKER = "const SUB_BOARDS=";
const ISSUE_BOARD_MARKER = "const ISSUE_BOARDS=";
/* The link rule a board's template implements: 2 the widened rule, 1 the sub-issue rule, 0 neither. */
const linkRule = html => html.includes(ISSUE_BOARD_MARKER) ? 2 : html.includes(SUB_BOARD_MARKER) ? 1 : 0;

const skillDir = path.resolve(__dirname, "..");
/* A merged branch is not shown (plan/RULES.md §3, "Branches"), by the same rule as the template's PLAN_LANDED: an issue board's
   branch once the board has landed, a tracking board's once its own plan has landed (its wip.step, or the step a halt or an
   escalation resumes at, is past "landing"; its status is building or built; wip.landing records the plan's merge; or a unit has
   started). The branch a board shows, or null. */
function shownBranch(plan) {
  if (!plan || !plan.branch) return null;
  const w = plan.wip || {}, step = ["halted", "escalated"].includes(w.step) ? (w.resume || w.last || "") : w.step;
  if (plan.status === "built" || w.step === "landed") return null;
  /* on the route line the branch is alive until the board lands: its units merge into it, and it merges into the default branch last */
  if (oneBranch(plan)) return plan.branch;
  if (plan.kind === "tracking") {
    const started = (plan.rows || []).some(r => r.unit && (((r.asBuilt || {}).state || "pending") !== "pending" || unitInRun(w.current, r.id)));
    if (["building", "built"].includes(plan.status) || ["implementation", "landed"].includes(step) || (w.landing && (w.landing.pr || w.landing.merge)) || started) return null;
  }
  return plan.branch;
}
/* A unit's branch on the repository work board: shown until the unit has landed. */
const unitBranch = row => row && row.unit && row.unit.branch && !UNIT_LANDED.includes((row.asBuilt || {}).state) ? row.unit.branch : null;

/* The impact's reconciliation state (plan/RULES.md §2, Impact): derived from the board's data, never stored. impact.basis keeps
   two values, "plan" and "as-built"; the state has three:
   - "planned": basis plan, no impact.changes entry recorded and, on a tracking board, no unit landed;
   - "partial" (partly reconciled): basis plan, with an impact.changes entry recorded or a unit landed;
   - "as-built": basis as-built.
   An impact.changes entry with none: true is a unit's explicit "no change" record: on a tracking board every landed unit records its
   effect on the initiative's impact at the pre-merge refresh that records its landing, as the changes it made (each naming the unit) or as one such entry.
   Returns null while the board records no impact, else { state, basis, tracking, landed, total (tracking boards; units dropped,
   deferred or left for later left out of the total, as in the chain's progress), changes (the real changes), noChange (unit ids with a "no change"
   entry), unrecorded (unit ids landed with neither) }. check.js and board.js use it; the plan-board template's reconciliationOf()
   is the same rule, in the board's own runtime. */
const isNoChange = c => !!c && typeof c === "object" && c.none === true;
function reconciliation(plan) {
  const I = plan && plan.impact;
  if (!I || typeof I !== "object" || Array.isArray(I)) return null;
  const tracking = plan.kind === "tracking", st = r => (r.asBuilt || {}).state || "pending";
  const counted = tracking ? (plan.rows || []).filter(r => r && r.unit && !["dropped", "deferred"].includes(st(r)) && !leftForLater(r)) : [];
  const landed = counted.filter(r => UNIT_LANDED.includes(st(r)));
  const changes = Array.isArray(I.changes) ? I.changes.filter(c => c && typeof c === "object") : [];
  const state = I.basis === "as-built" ? "as-built" : changes.length || landed.length ? "partial" : "planned";
  return { state, basis: I.basis, tracking, landed: tracking ? landed.length : null, total: tracking ? counted.length : null,
    changes: changes.filter(c => !isNoChange(c)).length,
    noChange: tracking ? [...new Set(changes.filter(isNoChange).map(c => c.unit))] : [],
    unrecorded: tracking ? landed.filter(r => !changes.some(c => c.unit === r.id)).map(r => r.id) : [] };
}
/* Boardless rows on the repository work board (plan/RULES.md §5, "Boardless rows"): a row with no board of its own and no tracking board's unit
   row to read takes its state from the tracker. BOARDLESS_STATES are the four it can take, in this order of precedence:
   - "not-planned": the issue is closed as not planned (GitHub's stateReason NOT_PLANNED): "closed · not planned", never landed;
   - "duplicate": the issue is closed as a duplicate (stateReason DUPLICATE): "closed · duplicate", never landed;
   - "landed": the issue is closed otherwise (completed, or no reason recorded);
   - "in-progress": open, and an open pull request refers to it (solid, never active: there is no run board to mirror);
   - "merged": open, and a pull request that refers to it has merged (awaiting close);
   - "in-progress": open, and a branch refers to it (a branch whose pull request has merged counts only as that merge);
   - "not-started": open, and nothing refers to it (dashed, pending).
   A pull request refers to issue n when GitHub links it as closing the issue (closing: closedByPullRequestsReferences nodes) or its
   head branch names the issue; a branch when GitHub links it to the issue (linked: linkedBranches names) or its name names the issue
   (namesIssue). stateReason is the tracker's reason for a closed issue (COMPLETED, NOT_PLANNED, …; null or absent when open or not
   read). Returns { status, tracker: { branch, pr: { number, state } | null } }; board.js writes both on the row, with stateReason,
   and check.js holds the row to them. */
const BOARDLESS_STATES = ["not-started", "in-progress", "merged", "landed", "not-planned", "duplicate"];
const closedNotPlanned = (state, reason) => state === "CLOSED" && reason === "NOT_PLANNED";
/* An issue closed as a duplicate of another (GitHub's stateReason DUPLICATE): "closed · duplicate", neutral like not planned, never landed. */
const closedDuplicate = (state, reason) => state === "CLOSED" && reason === "DUPLICATE";
/* Whether a branch name names issue n: "issue-62" or "issue/62" anywhere, or the number at the start of a path segment followed by
   "-", "_", "/" or the end ("62-http-core", "fix/62", "feature/3-g1-build-skeleton"); never a number inside a word or a version
   ("v62", "1.62", "g1"). */
const namesIssue = (branch, n) => new RegExp(`(^|/)(issue[-/])?${n}([-_/]|$)|[-_]issue-${n}([-_/]|$)`, "i").test(String(branch || ""));
function boardlessState(n, issueState, closing, linked, prs, branches, stateReason) {
  const byHead = (prs || []).filter(p => namesIssue(p.headRefName, n)), cl = (closing || []).filter(p => p && p.number);
  const all = [...cl, ...byHead.filter(p => !cl.some(c => c.number === p.number))];
  const open = all.filter(p => p.state === "OPEN").sort((a, b) => b.number - a.number), merged = all.filter(p => p.state === "MERGED").sort((a, b) => b.number - a.number);
  const mergedHeads = new Set(merged.map(p => p.headRefName).filter(Boolean));
  const named = [...new Set([...(linked || []), ...(branches || []).filter(b => namesIssue(b, n))])].filter(b => !mergedHeads.has(b));
  const pr = p => ({ number: p.number, state: p.state });
  if (closedNotPlanned(issueState, stateReason)) return { status: "not-planned", tracker: { branch: null, pr: merged[0] ? pr(merged[0]) : null } };
  if (closedDuplicate(issueState, stateReason)) return { status: "duplicate", tracker: { branch: null, pr: merged[0] ? pr(merged[0]) : null } };
  if (issueState === "CLOSED") return { status: "landed", tracker: { branch: null, pr: merged[0] ? pr(merged[0]) : null } };
  if (open.length) return { status: "in-progress", tracker: { branch: open[0].headRefName || null, pr: pr(open[0]) } };
  if (merged.length) return { status: "merged", tracker: { branch: null, pr: pr(merged[0]) } };
  if (named.length) return { status: "in-progress", tracker: { branch: named[0], pr: null } };
  return { status: "not-started", tracker: { branch: null, pr: null } };
}
/* ---------- QA passes shown, dependencies and what an issue holds up (plan/RULES.md §5, "Its columns") ----------
   qaShown(w): the qa passes a run shows (plan/RULES.md §2, "The KPI tiles"; §5): every pass wip.qa records, oldest first, and the pass
   that is running. wip.qa records a running pass from its qa-pass with verdict "running" until its verdict replaces it (apply-event.js);
   with none recorded, one is derived here and added: { pass, verdict: "running" }. A pass is running while the run
   is at qa (wip.step "qa"): the one the remediation loop's current stage names ("Quality Review 2"), else the pass after the last recorded
   one; or while the run is at remediation and that loop's current stage is a qa pass. None runs after an approving pass, past qaMax,
   or once the run has moved on (landing, landed, halted). w is a board's wip or a unit's run mirror (unit.live: step, qa, qaMax,
   remediation, history). The plan-board and work-board templates' qaShown() are the same rule, in the board's own runtime. The last pass
   shown carries inPlace when the run decided to fix its findings in place with no further pass (qaInPlace(), below). */
/* the pass a remediation stage names, in either wording: "Quality Review 2", or "qa pass 2" as a board written before says it */
const QA_PASS_RE = PN.PASS_RE;
function qaShown(w) {
  w = w || {}; const qa = (Array.isArray(w.qa) ? w.qa : []).filter(p => p && typeof p === "object").slice().sort((a, b) => (a.pass || 0) - (b.pass || 0));
  if (qa.some(p => p.verdict === "running")) return qa;
  const last = qa[qa.length - 1]; if (last && last.verdict === "approved") return qa;
  const M = w.remediation && typeof w.remediation === "object" ? w.remediation : {}, cur = (Array.isArray(M.steps) ? M.steps : []).find(s => s && s.state === "current" && QA_PASS_RE.test(String(s.name || "")));
  const named = cur ? parseInt(QA_PASS_RE.exec(String(cur.name))[1], 10) : null;
  const n = w.step === "qa" ? (named || (last && Number.isInteger(last.pass) ? last.pass + 1 : 1)) : w.step === "remediation" ? named : null;
  const max = Number.isInteger(w.qaMax) && w.qaMax > 0 ? w.qaMax : null;
  if (n && (!max || n <= max) && !qa.some(p => p.pass === n) && (!last || !Number.isInteger(last.pass) || n > last.pass)) { qa.push({ pass: n, verdict: "running" }); return qa; }
  return qaInPlace(w, qa);
}
/* The decision not to run another qa pass (plan/RULES.md §3, wip.remediation): the last pass shown requested changes and the route it sent
   the run on is on-the-spot (every fix minor, made on the spot, no new qa pass; plan/RULES.md §2, wip.remediation). The route is read
   where a board records it, and nowhere else: the pass's own route (wip.qa[].route, apply-event.js at qa-pass), else the remediation loop
   that answers that pass (wip.remediation.route), else a frozen remediation visit that answered it (wip.history.remediation[].remediation).
   Never from prose: a note or a trail entry that says so is not read. The pass is then copied with inPlace: "fixing" while the run is at
   remediation (or halted, to resume there), "fixed" otherwise; every board that shows qa passes draws it as a small neutral mark beside
   the pass ("fixed in place · no 2nd pass"). A pass running after it, or an approving one, means no such decision stands: no mark. */
function qaRoute(w, p) {
  if (p && p.route) return p.route;
  const M = w.remediation && typeof w.remediation === "object" ? w.remediation : null;
  if (M && M.route && (M.pass == null || M.pass === p.pass)) return M.route;
  const H = w.history && typeof w.history === "object" && Array.isArray(w.history.remediation) ? w.history.remediation : [];
  const V = H.map(v => v && v.remediation).find(R => R && R.pass === p.pass && R.route);
  return V ? V.route : null;
}
function qaInPlace(w, qa) {
  const last = qa[qa.length - 1];
  if (!last || last.verdict !== "changes-requested" || qaRoute(w, last) !== "on-the-spot") return qa;
  const fixing = w.step === "remediation" || (w.step === "halted" && w.resume === "remediation");
  return [...qa.slice(0, -1), { ...last, route: "on-the-spot", inPlace: fixing ? "fixing" : "fixed" }];
}
/* the mark's words: "fixed in place · no additional review" (passnames.js inPlaceWords()) */
const inPlaceWords = PN.inPlaceWords;
/* A qa pass's number as an ordinal: 1st, 2nd, 3rd, 4th, … 11th, 12th, 13th, 21st (the repository work board's QA cell, an issue board's qa pills). */
const ordinal = n => { const k = Math.abs(parseInt(n, 10)); if (!Number.isFinite(k)) return String(n); const t = k % 100, u = k % 10; return `${n}${t >= 11 && t <= 13 ? "th" : u === 1 ? "st" : u === 2 ? "nd" : u === 3 ? "rd" : "th"}`; };
/* A dependency's two states (the repository work board's "Depends on"; an issue board's "depends on"; a tracking board's units;
   plan/RULES.md §5, "Its columns"), each derived from the data, never written by hand:
   - its build state, depBuild(): the code is what blocks, not the GitHub issue. "blocking" while the dependency's code is not merged; "clear"
     once it is merged (its board landed, its unit landed, its issue closed as completed, or an issue still open whose pull request has
     merged: the code was the blocker, not the issue), in a plan or not; "pre-built" for a dependency outside the plan (no unit or
     sub-issue of the row's tracking issue, or of the row's own plan where it has none) whose code was merged before the plan started (its
     board's sizing, else its baseline, else its issue's creation): the plan relies on it without a unit of its own, and pre-built takes
     precedence where both it and clear fit; "dropped" for a dependency closed as not planned: the dependent waits on code that will never
     arrive, and its plan needs another look. A dependency closed as a duplicate takes the state of the issue it duplicates (duplicateOf);
     one whose canonical issue the tracker does not name has no build state: { build: null, why }, reported by board.js, never given one;
   - its locality, depLocality(): "local-repository" (the same repository), "local-organization" (another repository of the same GitHub
     organization), "local-parent-org" (a repository of the parent organization, ORG_PARENT), "external-<name>" (outside both
     organizations, named by its owner). A case that fits none (a parent organization's repository depending on a child's) has none:
     { locality: null, why }, reported, never given one. */
const DEP_STATES = ["blocking", "clear", "pre-built", "dropped"];
/* The two organizations and their relation (SpartanLaboratories is the parent of SpartanLabsGaming). */
const ORG_PARENT = { SpartanLabsGaming: "SpartanLaboratories" };
const LOCALITIES = ["local-repository", "local-organization", "local-parent-org", "external"];
const ownerOf = repo => String(repo || "").split("/")[0];
function depLocality(fromRepo, depRepo) {
  const to = depRepo || fromRepo; if (!to || to === fromRepo) return { locality: "local-repository" };
  const a = ownerOf(fromRepo), o = ownerOf(to), lower = x => String(x).toLowerCase(), known = new Set([...Object.keys(ORG_PARENT), ...Object.values(ORG_PARENT)].map(lower));
  if (lower(a) === lower(o)) return { locality: "local-organization" };
  const parent = ORG_PARENT[Object.keys(ORG_PARENT).find(k => lower(k) === lower(a))]; // GitHub logins compare case-insensitively
  if (parent && lower(parent) === lower(o)) return { locality: "local-parent-org" };
  if (!known.has(lower(o))) return { locality: `external-${o}` };
  return { locality: null, why: `${to} is in ${o}, which is neither ${a}'s own organization nor its parent organization (a parent organization's repository depending on a child's): no locality rule fits` };
}
const localityKind = l => !l ? null : String(l).startsWith("external-") ? "external" : l;
/* inPlan: the dependency is a unit or sub-issue of the row's tracking issue (false when the row has none); merged (done, the older name):
   its code is merged — landed, closed as completed, or open with a merged pull request; mergedAt (closedAt, the older name): when, an ISO
   date or stamp (may be unknown); planStart: when the plan started (may be unknown); reason: the tracker's stateReason of a closed issue
   (NOT_PLANNED: dropped; DUPLICATE: the state of duplicateOf, the issue it duplicates, given as the same kind of object, resolved here;
   duplicateOf null: unknown). Returns { build, why?, note?, via? }. */
function depBuild(o) {
  const x = o || {}, seen = x.seen || new Set();
  if (x.reason === "NOT_PLANNED") return { build: "dropped" };
  if (x.reason === "DUPLICATE") {
    const d = x.duplicateOf;
    if (!d || typeof d !== "object") return { build: null, why: "closed as a duplicate of an issue the tracker does not name: its state is the canonical issue's" };
    const key = `${d.repo || ""}#${d.issue || ""}`; if (seen.has(key)) return { build: null, why: "closed as a duplicate in a loop of duplicates" };
    seen.add(key); const r = depBuild({ inPlan: x.inPlan, planStart: x.planStart, tracking: x.tracking, ...d, seen });
    return { ...r, via: d.issue != null ? `#${d.issue}` : "its canonical issue" };
  }
  const merged = x.merged != null ? !!x.merged : !!x.done, at = x.mergedAt || x.closedAt || null, start = x.planStart || null;
  if (!merged) return { build: "blocking" };
  if (!x.inPlan && at && start && String(at).slice(0, 10) <= String(start).slice(0, 10)) return { build: "pre-built" };
  return { build: "clear", ...(!x.inPlan && !(at && start) ? { note: "merged; when, relative to the plan's start, is not recorded: clear, as pre-built cannot be told" } : {}) };
}
/* What an issue does to the issues it holds up (the repository work board's "Blocks · enables"; an issue board's and a tracking board's units'):
   "blocks" while it is still open, not done; "enables" once it is done (landed, or its issue closed). */
const HOLD_STATES = ["blocks", "enables"];
const holdState = done => done ? "enables" : "blocks";
/* A sub-issue of a signed-off tracking plan (plan/RULES.md §2, columns 1-2; §4, sized): its board's Gap and Considered columns are
   filled at "sized" from the parent's documents, since its research and architecture happened in the parent's run. Returns the
   parent tracking board's { dir, plan } when the enclosing folder holds the parent's board and that board has passed
   architecture-signed-off (a "considered" milestone, or unit rows), else null. new.js and check.js use it. */
function signedOffParent(dir, plan) {
  const up = parentFolder(dir, plan); if (!up) return null;
  let p; try { p = JSON.parse(fs.readFileSync(path.join(up, "plan.json"), "utf8")); } catch (e) { return null; }
  if (!p || p.kind !== "tracking" || p.issue !== plan.parent.issue) return null;
  const signed = (p.milestones || []).some(m => m && m.column === "considered") || (p.rows || []).some(r => r && r.unit);
  return signed ? { dir: up, plan: p } : null;
}
/* The words for a state, shared by check.js and the repository work board's data. */
const RECON_WORDS = { planned: "planned", partial: "partly reconciled", "as-built": "as built" };
/* The step-to-column map (plan/RULES.md §3, "The FullPulse follows the step"): what wip.current holds at each wip.step, written once
   for the scripts (check.js warns on a board that does not keep it; new.js lays the foundation's wip.current from it).
     none     nothing glows                                  sizing, branch, landing, merge, landed, cancelled (state-boards, an older line's)
     cells    the cell the question concerns, or nothing      interview (<row-id>.<column> addresses only, no whole column)
     research the Considered cells of the rows the research  research (researchGlow below: the open questions' rows, the whole
              questions name                                  Considered column as the fallback)
     columns  exactly these columns                           architecture: considered; plan: considered, verdict; qa, document: built
     built    the As built cells of the rows the stage, or    implementation, remediation (<row-id>.built addresses on an issue board;
              the findings, touch                             the whole As built column, ["built"], when the current stage touches no
                                                              rows, no stage is current, or the rows the findings touch are not known;
                                                              on a tracking board the units in progress, or none)
     filing   the label cell of each unit row not yet done    sub-issues (a unit with no issue yet), boards (a unit with no board yet):
              in the step, <unit-id>.units                    filingGlow() below
   halted and escalated keep the glow of the step they stopped in (wip.resume), drawn as a still ring. */
const GLOW_MAP = {
  sizing: { kind: "none" }, interview: { kind: "cells" }, research: { kind: "research" },
  architecture: { kind: "columns", cols: ["considered"] }, plan: { kind: "columns", cols: ["considered", "verdict"] }, branch: { kind: "none" },
  implementation: { kind: "built" }, qa: { kind: "columns", cols: ["built"] }, remediation: { kind: "built" },
  /* the Document step (plan/RULES.md §3): its stages reconcile the as-built record and the consequences that column 4 reads,
     so the whole As built column glows, as at qa */
  document: { kind: "columns", cols: ["built"] },
  landing: { kind: "none" }, "state-boards": { kind: "none" }, merge: { kind: "none" }, landed: { kind: "none" }, cancelled: { kind: "none" },
  /* a tracking board after its plan's merge (plan/RULES.md §3): filing the units as sub-issues (an older board also creating their boards); each
     unit row's label glows on its own while its issue is made, and stops when that one is done (it replaces an older single glow on the
     whole label column) */
  "sub-issues": { kind: "filing" }, boards: { kind: "filing" }
};
const COLUMN_NAMES = { gap: "Gap", considered: "Considered", verdict: "Verdict", built: "As built", units: "the unit rows' label" };
/* The filing glow (plan/RULES.md §3): at a tracking board's "sub-issues" step, after its plan's merge, the
   label cell of each unit row with no issue yet; at "boards", an older board's step, of each unit row with no board yet (unit.board, which
   embed.js sets from the folders on disk); in row order, however many. A unit stops glowing once its issue is recorded; the team raises
   sub-issues-filed per unit, one or more at a time, and a final one that closes the step. */
const unitFiled = r => Number.isInteger(r.unit.issue) && r.unit.issue > 0, unitBoarded = r => typeof r.unit.board === "string" && !!r.unit.board.trim();
/* A unit's blocker (plan/RULES.md §3, unit.blockedBy): an issue number, or { unit: k }, a unit of the
   same tracking board by its number (unit.n) while that unit has no issue yet, so a plan's dependencies between its units are on the board
   before they are filed. sub-issues-filed, and a fill, map each { unit: k } whose unit is filed to its issue number (mapUnitBlockers()). The
   template's blockersOf() and board.js read them by the same rule. */
const isUnitRef = x => x != null && typeof x === "object" && !Array.isArray(x) && Number.isInteger(x.unit) && x.unit > 0;
const unitNumbered = (plan, k) => ((plan && plan.rows) || []).filter(r => r && r.unit && r.unit.n === k);
/* a blocker resolved: { issue, row, n }: its issue number (null for a unit not filed yet), the unit row it names on this board (null when none) and
   that unit's number */
function blockerOf(plan, x) {
  if (isUnitRef(x)) { const r = unitNumbered(plan, x.unit)[0] || null; return { issue: r && unitFiled(r) ? r.unit.issue : null, row: r, n: x.unit }; }
  const r = Number.isInteger(x) ? ((plan && plan.rows) || []).find(y => y && y.unit && y.unit.issue === x) || null : null;
  return { issue: Number.isInteger(x) ? x : null, row: r, n: r && r.unit.n != null ? r.unit.n : null };
}
/* each { unit: k } whose unit now has its issue written as that issue's number, once; the lines it changed, for the event's or the fill's report */
function mapUnitBlockers(plan) {
  const out = [];
  if (!plan || plan.kind !== "tracking") return out;
  (Array.isArray(plan.rows) ? plan.rows : []).forEach(r => {
    if (!r || !r.unit || !Array.isArray(r.unit.blockedBy) || !r.unit.blockedBy.some(isUnitRef)) return;
    const next = []; let changed = false;
    r.unit.blockedBy.forEach(x => {
      const hits = isUnitRef(x) ? unitNumbered(plan, x.unit) : [], b = hits.length === 1 && hits[0] !== r && unitFiled(hits[0]) ? hits[0] : null;
      if (b) { changed = true; if (!next.includes(b.unit.issue)) next.push(b.unit.issue); out.push(`${r.id}: unit.blockedBy unit ${x.unit} → #${b.unit.issue}`); }
      else if (!next.some(y => JSON.stringify(y) === JSON.stringify(x))) next.push(x);
    });
    if (changed) r.unit.blockedBy = next;
  });
  return out;
}
/* A filed unit's pending summary while its run has not started (plan/RULES.md §4, the sub-issues-filed row; KotlinBottools #27, whose four unit
   rows still said "Not filed yet…" after their filing): "Filed as #n; its run has not started." and when it starts: "It starts first." for the
   unit up next with no blocker, "It starts once #39 has landed." by its blockers (a blocker not filed yet by its unit number), else "No other unit
   blocks it.". filedSummaries() writes it on every filed unit row that is pending, has no board and no run, and whose summary is empty, is the
   one written before the filing (it opens "Not filed yet"), or is one of these written before; any other summary is a fill's (it may
   name the blockers in words, "#39, the workspace tools") and is kept. Returns one line per summary written. */
const FILED_SUMMARY = /^Filed as #\d+; its run has not started\. (?:It starts first|It starts once (?:#\d+|unit \d+)(?:, (?:#\d+|unit \d+))*(?: and (?:#\d+|unit \d+))? ha(?:s|ve) landed|No other unit blocks it)\.$/;
function filedSummary(plan, r) {
  const bl = (Array.isArray(r.unit.blockedBy) ? r.unit.blockedBy : []).map(x => isUnitRef(x) ? `unit ${x.unit}` : Number.isInteger(x) && x > 0 ? `#${x}` : null).filter(Boolean);
  const list = bl.length < 3 ? bl.join(" and ") : `${bl.slice(0, -1).join(", ")} and ${bl[bl.length - 1]}`;
  const when = bl.length ? `It starts once ${list} ${bl.length === 1 ? "has" : "have"} landed.` : nextUnit(plan) === r ? "It starts first." : "No other unit blocks it.";
  return `Filed as #${r.unit.issue}; its run has not started. ${when}`;
}
function filedSummaries(plan) {
  const out = [];
  if (!plan || plan.kind !== "tracking") return out;
  (Array.isArray(plan.rows) ? plan.rows : []).forEach(r => {
    if (!r || !r.unit || !unitFiled(r) || unitBoarded(r) || r.unit.live) return;
    const ab = r.asBuilt && typeof r.asBuilt === "object" ? r.asBuilt : null;
    if (ab && (ab.state || "pending") !== "pending") return;
    const have = ab && typeof ab.summary === "string" ? ab.summary.trim() : "";
    if (have && !/^not filed yet\b/i.test(have) && !FILED_SUMMARY.test(have)) return;
    const want = filedSummary(plan, r);
    if (have === want) return;
    r.asBuilt = { ...(ab || { state: "pending" }), summary: want };
    out.push(`${r.id}: asBuilt.summary "${want}"`);
  });
  return out;
}
function filingGlow(plan, step) {
  if (!plan || plan.kind !== "tracking" || !["sub-issues", "boards"].includes(step)) return [];
  const done = step === "sub-issues" ? unitFiled : unitBoarded;
  return (Array.isArray(plan.rows) ? plan.rows : []).filter(r => r && r.unit && !done(r)).map(r => r.id + ".units");
}
/* The research questions and their states (plan/RULES.md §3, "Research: the questions and their states"). wip.questions records
   the run's research questions, each { question: "<slug>", rows: ["<row-id>", …], findings: null | "<path>", state }, from the
   research events: research-started adds questions "researching", research-returned sets one "returned" (its findings recorded),
   verification-started sets the returned ones "verifying", researched sets every one "complete", and plan-accepted (on a tracking
   board, architecture-signed-off) clears the list. "planning" is a question recorded with its rows before its batch is sent. A
   question written before the states existed has none: findings null reads "researching", a findings path "returned".
   Q_STATES is their order, from the least advanced; a row takes the least advanced state of the questions that name it. */
const Q_STATES = ["planning", "researching", "returned", "verifying", "complete"];
const Q_NEEDS_FINDINGS = ["returned", "verifying", "complete"];
const qState = q => q && Q_STATES.includes(q.state) ? q.state : q && q.findings != null ? "returned" : "researching";
/* The research phase (wip.research.phase): planning (the questions are being drafted, facts.drafted counted), research (a batch is
   out), verification (the findings are being verified), complete (researched). Written by research-planning, research-started,
   verification-started and researched; cleared with the questions. */
const R_PHASES = ["planning", "research", "verification", "complete"];
/* The research state of each row the questions name: Map row id → state (the least advanced of its questions'). */
function researchRows(plan) {
  const w = (plan && plan.wip) || {}, qs = Array.isArray(w.questions) ? w.questions.filter(q => q && typeof q === "object") : [];
  const ids = new Set((Array.isArray(plan && plan.rows) ? plan.rows : []).map(r => r && r.id)), out = new Map();
  qs.forEach(q => (Array.isArray(q.rows) ? q.rows : []).map(String).filter(id => ids.has(id)).forEach(id => {
    const s = qState(q), have = out.get(id); if (have == null || Q_STATES.indexOf(s) < Q_STATES.indexOf(have)) out.set(id, s); }));
  return out;
}
/* Research glows the rows being researched or verified (plan/RULES.md §3, "Research: the rows being researched"): the union of the
   Considered cells of the rows the questions "researching" or "verifying" name, however many. A returned question's rows stop glowing
   (they wait for the verification), unless another active question names them. Between the last research-returned and
   verification-started (no question researching or verifying, some returned) the returned questions' rows glow: the plan's work is on
   them next. The whole Considered column glows instead (the fallback) only while the rows are unknown: no question is recorded yet
   (research-planning: the questions are being drafted), none is researching, verifying or returned, a glowing question names no row
   (rows [], or only ids that are not rows of the board: a board with no rows once questions are recorded is a defect on an issue board,
   check.js NO ROWS AT RESEARCH, and a tracking board's questions name no row before its units, so this covers both).
   There is no count limit: the glow names exactly
   the cells being worked on. Returns { current, phase, fallback }, phase "none" (no question), "open" (a question researching),
   "verifying" (a question verifying, none researching) or "waiting" (none researching or verifying). */
function researchGlow(plan) {
  const w = (plan && plan.wip) || {}, rows = Array.isArray(plan && plan.rows) ? plan.rows : [], ids = new Set(rows.map(r => r && r.id));
  const qs = Array.isArray(w.questions) ? w.questions.filter(q => q && typeof q === "object") : [];
  const busy = qs.filter(q => ["researching", "verifying"].includes(qState(q)));
  const phase = !qs.length ? "none" : busy.some(q => qState(q) === "researching") ? "open" : busy.length ? "verifying" : "waiting";
  /* the questions whose rows glow: the ones being researched or verified, or, while none is, the returned ones awaiting verification */
  const active = busy.length ? busy : qs.filter(q => qState(q) === "returned");
  const column = (fallback) => ({ current: ["considered"], phase, fallback });
  /* research planning (plan/RULES.md §3): no question recorded yet. A board with rows glows its whole Considered column; a board with no
     rows glows nothing, and only the step panel shows the planning */
  if (phase === "none") return rows.length ? column("no research question is recorded yet") : { current: [], phase, fallback: "the board has no rows yet: nothing glows, the step panel shows the planning" };
  if (!active.length) return column("no question is being researched, verified or awaiting verification");
  const cells = new Set();
  for (const q of active) {
    const own = (Array.isArray(q.rows) ? q.rows : []).map(String).filter(id => ids.has(id));
    if (!own.length) return column(`question "${q.question}" names no row of the board`);
    own.forEach(id => cells.add(id + ".considered"));
  }
  return { current: rows.map(r => r.id + ".considered").filter(a => cells.has(a)), phase, fallback: null };
}
/* ---------- The plan stages (plan/RULES.md §3, "The plan stages", "The late update") ----------
   A sub-issue's plan step, its re-pass from the parent, runs as five plan stages; a writing pass (the plan step of an issue that is no
   sub-issue, on a line with a research step) runs the last four. A small fix's plan, an existing plan's verification, a re-pass after a
   Quality Review and a board from before the stages have none. wip.plan.stages holds them in order, each { id, state, started, finished,
   report, result, late, rounds }: at most one current; result on check alone, "accepted" or "sent back", read from the stage that opens
   next, never sent; late true on a stage a late update recorded, with no time; rounds the stage's earlier rounds, oldest first, each
   { started, finished, report, result, late }. A stage's own fields are its latest round. Written by apply-event.js alone: seeded with the
   pass (sized, researched, resumed), moved by plan-stage (planStageMove()), a stage passed over recorded by late-update (planStageLate()),
   closed by plan-accepted (planStagesClose()). The names and briefs are the user's words; the template's PSTAGE is the same table. */
const PLAN_STAGES = ["re-pass", "write", "check", "consequences", "report"];
const PLAN_STAGE_NAMES = { "re-pass": "re-pass", write: "write", check: "check/accept", consequences: "write consequences", report: "report" };
const PLAN_STAGE_BRIEFS = { "re-pass": "The parent's design re-validated against the code as it is now", write: "The plan drafted in full",
  check: "The plan checked, then accepted or sent back", consequences: "What the change does to its surroundings, written down",
  report: "The plan reported and put to you; it ends when the plan is accepted" };
/* A tracking board's architecture step runs as four architecture stages (plan/RULES.md §3, "A multi-system run's architecture step"), in this
   order: write, check/accept, report, write consequences. wip.architecture.stages holds them in the plan stages' form, moved by the same
   functions: seeded at researched (or the first event that puts the board at its architecture step with none standing), moved by plan-stage
   and late-update, report closed and write consequences opened by architecture-signed-off (planStageMove() to consequences), closed by
   plan-accepted (planStagesClose()). The names are the plan stages'; the briefs are their own; the template's ASTAGE_BRIEF is the same table. */
const ARCH_STAGES = ["write", "check", "report", "consequences"];
const ARCH_STAGE_BRIEFS = { write: "The architecture drafted, with its units", check: "The architecture checked, then accepted or sent back",
  report: "The architecture and its units put to you; it ends at your sign-off", consequences: "What the change does to its surroundings, written down" };
const archStagesOf = w => isObj(w) ? planStagesOf(w.architecture) : [];
const STAGE_ROUND = ["started", "finished", "report", "result", "late"];
const CHECK_RESULTS = ["accepted", "sent back"];
/* the ids a pass runs: a re-pass from the parent all five, a writing pass from write; any other pass none (null) */
const planPassIds = P => !isObj(P) ? null : P.state === "re-pass" && P.from === "parent" ? PLAN_STAGES.slice() : P.state === "writing" ? PLAN_STAGES.slice(1) : null;
/* an issue board whose plan step runs with stages: its steps line has a research step (a small fix's has none; a board with no steps line is from before them) */
const planStagesLine = plan => !!plan && plan.kind !== "tracking" && isObj(plan.wip) && Array.isArray(plan.wip.steps) && plan.wip.steps.includes("research");
/* a sized detail that says the run checks the existing plan, and the plan it names (plan/RULES.md §3, wip.plan; §4, the sized row): a
   check or verify verb, then "the existing plan" (or draft), "Checking the existing plan, plan.md, against main"; the plan named is the first
   Markdown document the detail names. { said, named }: said false on any other detail, named null where it names none */
const EXISTING_PLAN_RE = /\b(?:re-?)?(?:check(?:s|ed|ing)?|verif(?:y|ies|ied|ying))\s+(?:the\s+|an?\s+|its\s+)?existing\s+(?:plan|draft)\b/i;
const existingPlanSaid = detail => { const s = typeof detail === "string" ? detail : "", m = s.match(/(?:^|[^\w.\/-])([\w.\/-]*[\w-]\.md)\b/);
  return { said: EXISTING_PLAN_RE.test(s), named: m ? m[1] : null }; };
const planStagesOf = P => isObj(P) && Array.isArray(P.stages) ? P.stages.filter(isObj) : [];
/* a pass opened with its stages, its first current from now (no time with none) */
const seedPlanStages = (ids, now) => ids.map((id, i) => i ? { id, state: "todo" } : { id, state: "current", ...(now ? { started: now } : {}) });
/* a stage as sent: its id, case and backticks aside, or its name ("check/accept", "write consequences"); null for none of them */
const planStageId = v => { const k = typeof v === "string" ? v.replace(/`/g, "").trim().toLowerCase() : ""; return PLAN_STAGES.includes(k) ? k : PLAN_STAGES.find(id => PLAN_STAGE_NAMES[id] === k) || null; };
/* a stage's name, with its round where it runs again ("write, round 2") */
const planStageName = x => `${PLAN_STAGE_NAMES[x.id] || x.id}${Array.isArray(x.rounds) && x.rounds.length && x.state !== "todo" ? `, round ${x.rounds.length + 1}` : ""}`;
/* whether a stage's latest round ran: a state other than to come, or anything recorded of it */
const stageRan = x => x.state !== "todo" || STAGE_ROUND.some(k => x[k] != null);
/* the latest round put into the stage's rounds, the stage back to come */
function nextRound(x) {
  if (stageRan(x)) { const r = {}; STAGE_ROUND.forEach(k => { if (x[k] != null) r[k] = x[k]; }); x.rounds = [...(Array.isArray(x.rounds) ? x.rounds : []), r]; }
  STAGE_ROUND.forEach(k => delete x[k]); x.state = "todo";
}
/* a check round's result, read from the stage that opens next */
const checkResult = next => ["consequences", "report"].includes(next) ? "accepted" : ["write", "re-pass"].includes(next) ? "sent back" : null;
/* the ways back the plan step gives (first, the pass's first stage): write after check, re-pass after check on a sub-issue, the first stage after report */
const planWayBack = (from, to, first) => (from === "check" && (to === "write" || (to === "re-pass" && first === "re-pass"))) || (from === "report" && to === first);
/* plan-stage: the stage `id` opens, current from `now` (its next round where it ran before); the current one closes, done, finished at `now` with
   `report` (the event's detail) as its report, or with no finished where stages between were passed over (its end lies before the event); a check
   round takes its result from `id`. Going back, every stage after `id` that ran goes back to come, keeping its rounds. `now` null writes no time
   (planStagesFromTrail()). Changes P in place. Returns { unknown } or { open } (the stage already open: nothing changed), else
   { closed, closedWord, passed, back, round, wayBack }. */
function planStageMove(P, id, now, report) {
  const S = planStagesOf(P), i = S.findIndex(x => x.id === id), ci = S.findIndex(x => x.state === "current");
  if (i < 0) return { unknown: true };
  if (i === ci) return { open: true };
  const C = ci >= 0 ? S[ci] : null, out = { closed: null, closedWord: null, passed: [], back: !!C && i < ci, round: 1, wayBack: true };
  if (C) {
    out.passed = i > ci + 1 ? S.slice(ci + 1, i).map(x => x.id) : [];
    C.state = "done"; delete C.late;
    if (now && !out.passed.length) C.finished = now; else delete C.finished;
    if (report) C.report = report; else delete C.report;
    if (C.id === "check") { const r = checkResult(id); if (r) C.result = r; else delete C.result; }
    out.closed = C.id; out.closedWord = C.id === "check" && C.result ? C.result : "done";
    if (out.back) out.wayBack = planWayBack(C.id, id, S[0].id);
  }
  if (out.back) S.slice(i + 1).forEach(x => { if (stageRan(x)) nextRound(x); });
  const X = S[i]; if (stageRan(X)) nextRound(X);
  X.state = "current"; if (now) X.started = now;
  out.round = (Array.isArray(X.rounds) ? X.rounds.length : 0) + 1;
  return out;
}
/* the trail line of a stage move (plan/RULES.md §3, "Its trail line"): the stage opened, its round past the first, and the stage it closed with
   its result and the detail; word "Plan stage" (a tracking board's architecture stages take their own) */
const planStageLine = (m, id, report, word) => `${word || "Plan stage"}: ${PLAN_STAGE_NAMES[id] || id}${m.round > 1 ? `, round ${m.round}` : ""}${m.closed ? ` · ${PLAN_STAGE_NAMES[m.closed] || m.closed}: ${m.closedWord}${report ? ` — ${report}` : ""}` : ""}`;
/* late-update: a stage passed over, recorded done with no time, its report the detail, a check's result read from the stage that ran after it;
   a second one for a stage recorded late replaces its report. noun names the stages in a refusal ("plan stage", "architecture stage"). Changes P
   in place. Returns { refused } or { changed }. */
function planStageLate(P, id, report, noun) {
  const S = planStagesOf(P), i = S.findIndex(x => x.id === id), ci = S.findIndex(x => x.state === "current"), nm = PLAN_STAGE_NAMES[id] || id;
  if (i < 0) return { refused: `this pass has no stage ${nm} (its stages: ${S.map(x => x.id).join(", ")})` };
  if (ci < 0) return { refused: `no ${noun || "plan stage"} is open, and a late update is taken only for a stage behind the one open` };
  if (i === ci) return { refused: `${nm} is the stage open now: a late update records only a stage passed over, behind the one open` };
  if (i > ci) return { refused: `${nm} comes after the stage open now (${PLAN_STAGE_NAMES[S[ci].id]}): an ordinary plan-stage opens it` };
  const X = S[i];
  if (X.started != null || X.finished != null) return { refused: `${nm}'s latest round has a time (${X.started ? "started " + X.started : "finished " + X.finished}): a late update records only a stage passed over` };
  if (X.state === "done" && X.late !== true) return { refused: `${nm} is recorded done already` };
  const was = JSON.stringify(X), nxt = S.slice(i + 1).find(stageRan);
  X.state = "done"; X.late = true;
  if (report) X.report = report; else delete X.report;
  if (X.id === "check") { const r = nxt ? checkResult(nxt.id) : null; if (r) X.result = r; else delete X.result; }
  return { changed: JSON.stringify(X) !== was, again: /"late":true/.test(was) };
}
/* plan-accepted: the stage open closes, done; at its time where it is the pass's last (report), with no time where it is a stage before it, the
   stages after it left to come, "not recorded"; a check closed so is accepted. Changes P in place. Returns { closed, passed } or null. */
function planStagesClose(P, now, report) {
  const S = planStagesOf(P), ci = S.findIndex(x => x.state === "current"); if (ci < 0) return null;
  const C = S[ci], last = ci === S.length - 1;
  C.state = "done"; delete C.late;
  if (now && last) C.finished = now; else delete C.finished;
  if (report) C.report = report; else delete C.report;
  if (C.id === "check") C.result = "accepted";
  return { closed: C.id, passed: S.slice(ci + 1).map(x => x.id) };
}
/* The plan stages read back from the trail lines that name them ("Plan stage: write, round 2 · check/accept: sent back — …"), for a plan step
   reconstructed with no snapshot (reconstructStep()): each line moves them as its plan-stage did, with no time; "Plan accepted" closes them.
   sub: the board is a sub-issue's (its pass from re-pass). The template's reconPlanStages() is the same rule. */
const PLAN_STAGE_LINE = /^plan stage: (re-pass|write consequences|write|check\/accept|report)(?:, round \d+)?(?: · (?:re-pass|write consequences|write|check\/accept|report): (?:done|accepted|sent back)(?: — (.*))?)?$/i;
function planStagesFromTrail(labels, sub) {
  const L = (Array.isArray(labels) ? labels : []).map(l => String(l == null ? "" : l).replace(/`/g, "").replace(/\s+/g, " ").trim());
  if (!L.some(l => PLAN_STAGE_LINE.test(l))) return null;
  const P = { stages: seedPlanStages(sub || L.some(l => /^plan stage: re-pass\b/i.test(l)) ? PLAN_STAGES : PLAN_STAGES.slice(1), null) };
  L.forEach(l => { const m = PLAN_STAGE_LINE.exec(l); if (m) planStageMove(P, planStageId(m[1]), null, m[2] || null); else if (/^plan accepted\b/i.test(l)) planStagesClose(P, null, null); });
  return P.stages;
}
/* A tracking board's architecture stages read back from its trail the same way ("Architecture stage: check/accept · write: done — …"): the
   sign-off's line ("Architecture signed off") closes report and opens write consequences, the final line ("Architecture final") closes them.
   A trail with no architecture stage line reads none (a board from before them). The template's reconArchStages() is the same rule. */
const ARCH_STAGE_LINE = /^architecture stage: (write consequences|write|check\/accept|report)(?:, round \d+)?(?: · (?:write consequences|write|check\/accept|report): (?:done|accepted|sent back)(?: — (.*))?)?$/i;
function archStagesFromTrail(labels) {
  const L = (Array.isArray(labels) ? labels : []).map(l => String(l == null ? "" : l).replace(/`/g, "").replace(/\s+/g, " ").trim());
  if (!L.some(l => ARCH_STAGE_LINE.test(l))) return null;
  const P = { stages: seedPlanStages(ARCH_STAGES, null) };
  L.forEach(l => { const m = ARCH_STAGE_LINE.exec(l); if (m) planStageMove(P, planStageId(m[1]), null, m[2] || null);
    else if (/^architecture signed off\b/i.test(l)) planStageMove(P, "consequences", null, null);
    else if (/^architecture final\b/i.test(l)) planStagesClose(P, null, null); });
  return P.stages;
}
/* The plan-board events (plan/RULES.md §4), as wip.event.name records the last one a board took; an older board's record may name a retired one
   (RETIRED_EVENTS), read and drawn, which apply-event.js refuses: no unit's board is laid ahead of its run. */
const RETIRED_EVENTS = ["boards-created"];
const EVENTS = ["sized", "halted", "resumed", "research-planning", "research-started", "research-returned", "verification-started", "researched",
  "architecture-signed-off", "sub-issues-filed", "boards-created", "plan-stage", "late-update", "plan-accepted", "branch-cut", "implementation-stage", "step-complete", "qa-pass", "document", "escalated", "landing", "state-boards", "merge", "landed", "cancelled", "run-restarted", "reseed", "seed", "unit-landed", "retime", "reword", "backfill-start", "steps-line"];
/* A row's as-built state before its outcome (plan/RULES.md §2, "Before the outcome"): derived from the implementation stages while the
   run is live. On an issue board, for a row wip.stages touches: "in-progress" when a current stage touches it, "partially-built" when a
   done stage touched it and a later stage still to come touches it, "pending" when only stages to come touch it; null otherwise (no
   stage touches it, or its last stage is done: its stored state, the outcome, applies). On a tracking board, a unit in wip.current whose
   row is pending is "in-progress" (its run is under way); a unit lands whole, so it is never partially built. Dropped, deferred,
   complete and landed rows, and a board that has landed or was cancelled, derive nothing. builtState() is the state the board shows:
   the derived one, else the stored one. The plan-board template's stagedState() and stateOf() are the same rule. */
const BUILDING_STATES = ["in-progress", "partially-built"];
function stagedState(plan, row) {
  const w = (plan && plan.wip) || {}, st = ((row && row.asBuilt) || {}).state || "pending";
  if (!row || plan.status === "built" || plan.status === "abandoned" || ["landed", "cancelled"].includes(w.step)) return null;
  if (["dropped", "deferred", "complete", "landed"].includes(st)) return null;
  if (plan.kind === "tracking") return row.unit && st === "pending" && unitInRun(w.current, row.id) ? "in-progress" : null;
  const sg = (Array.isArray(w.stages) ? w.stages : []).filter(x => x && Array.isArray(x.rows) && x.rows.includes(row.id));
  if (!sg.length) return null;
  if (sg.some(x => x.state === "current")) return "in-progress";
  const done = sg.some(x => x.state === "done"), todo = sg.some(x => x.state !== "done");
  return done && todo ? "partially-built" : !done ? "pending" : null;
}
const builtState = (plan, row) => stagedState(plan, row) || recordedState(row);
/* A unit whose run is under way (plan/RULES.md §3): an address of its row in wip.current, its label cell (<unit-id>.units) aside, which
   glows while the unit is filed as a sub-issue or its board created, before any run of its own. */
const unitInRun = (cur, id) => (Array.isArray(cur) ? cur : []).some(a => { const p = String(a).split("."); return p[0] === id && p[1] !== "units"; });
/* The next unit in landing order (plan/RULES.md §3, "Next is the next one up"): the first unit row, in row order, that is pending, not
   in wip.current and not left for later (a unit whose written verdict leaves it as is, leftForLater()), or null when none is left.
   check.js holds wip.next to it; board.js and the template never name another. */
function nextUnit(plan) {
  if (!plan || plan.kind !== "tracking") return null;
  const cur = Array.isArray((plan.wip || {}).current) ? plan.wip.current : [];
  return (plan.rows || []).find(r => r && r.unit && ((r.asBuilt || {}).state || "pending") === "pending" && !unitInRun(cur, r.id) && !leftForLater(r)) || null;
}
/* The live sidecar (plan/RULES.md §1, "plan.js"): the data file as a script beside the board, which the board re-loads while its run
   is live and redraws from (the template's dashboardLive()). Its text is the data file verbatim between a fixed head and tail, so
   check.js reads it back and compares it with the data file. plan.json → plan.js; the repository work board's board.json → board.js. */
const SIDECAR = { plan: "plan.js", board: "board.js" };
const sidecarHead = id => `/* ${SIDECAR[id]}: ${id}.json as a script, written by plan/scripts/embed.js beside the board for its live view (plan/RULES.md §1). Do not edit: edit ${id}.json and re-embed. */\nwindow.dashboardLive&&window.dashboardLive(${JSON.stringify(id)},\n`;
/* The sidecar's text for a data file's text (its line endings kept). */
function sidecarText(id, json) { const eol = /\r\n/.test(json) ? "\r\n" : "\n"; return (sidecarHead(id) + json.replace(/\s*$/, "") + "\n);\n").replace(/\r?\n/g, eol); }
/* The data a sidecar carries, parsed: { data }, or { error } (missing, not in its form, or not parsing). */
function readSidecar(file, id) {
  let t; try { t = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n"); } catch (e) { return { error: "missing" }; }
  /* the head says "beside the board"; a sidecar written before says "beside the page", and is read alike */
  const head = [sidecarHead(id), sidecarHead(id).replace("beside the board", "beside the page")].find(h => t.startsWith(h)) || sidecarHead(id);
  if (!t.startsWith(head) || !/\n\);\n?$/.test(t)) return { error: "not in its form (embed.js writes it)" };
  try { return { data: JSON.parse(t.slice(head.length).replace(/\n\);\n?$/, "")) }; } catch (e) { return { error: "its data does not parse: " + e.message }; }
}
/* The wip.current a step starts with when nothing more is known (new.js): its columns, else nothing; research, the whole
   Considered column until a question is recorded. */
const glowFor = step => { const m = GLOW_MAP[step]; return m && m.kind === "columns" ? m.cols.slice() : m && m.kind === "research" ? ["considered"] : []; };
/* The map, applied to a board: null when wip.current keeps it (or it cannot be judged: a halt with no wip.resume, a board that
   has landed or was abandoned, whose glow is off anyway), else { step, via, want, bad }: the step judged (wip.resume for a halted
   or escalated board, named in via), the columns the map gives it in words, and the addresses (or the absence) that break it. */
function glowMismatch(plan) {
  const w = (plan && plan.wip) || {}, cur = Array.isArray(w.current) ? w.current.map(String) : [];
  if (plan.status === "built" || plan.status === "abandoned" || w.step === "landed") return null;
  const via = ["halted", "escalated"].includes(w.step) ? w.step : null, step = via ? w.resume : w.step;
  const m = GLOW_MAP[step]; if (!m) return null;
  const tracking = plan.kind === "tracking", rows = Array.isArray(plan.rows) ? plan.rows : [];
  const unitRow = id => rows.some(r => r && r.id === id && r.unit);
  const cols = m.kind === "columns" ? m.cols : [], words = cs => cs.map(c => `${COLUMN_NAMES[c]} (${JSON.stringify(c)})`).join(" and ");
  let want, bad = [];
  if (m.kind === "none") { want = "nothing"; bad = cur; }
  else if (m.kind === "research") {
    const g = researchGlow(plan), want0 = g.current;
    const who = g.phase === "waiting" ? "the returned questions awaiting verification" : "the questions being researched or verified";
    want = g.fallback && !want0.length ? `nothing (${g.fallback})` : g.fallback ? `the whole Considered column, as ["considered"] (the fallback: ${g.fallback})` : `the Considered cells of the rows ${who} name, as ${JSON.stringify(want0)}`;
    bad = cur.filter(a => !want0.includes(a)).map(a => a.endsWith(".considered") && want0[0] !== "considered" ? `${a} (${g.phase === "waiting" ? "no returned question" : "no question being researched or verified"} names its row)` : a);
    const miss = want0.filter(a => !cur.includes(a)); if (miss.length) bad.push(`${miss.join(", ")} missing`);
  }
  else if (m.kind === "cells") { want = "the cell the question concerns (<row-id>.<column>), or nothing"; bad = cur.filter(a => a.split(".").length !== 2); }
  else if (m.kind === "filing") {
    const want0 = filingGlow(plan, step);
    want = want0.length ? `the label cell of each unit row ${step === "sub-issues" ? "not filed as a sub-issue yet" : "with no board yet"}, as ${JSON.stringify(want0)}` : `nothing (every unit row ${step === "sub-issues" ? "has its issue" : "has its board"}: the step closes at the team's final event)`;
    bad = cur.filter(a => !want0.includes(a)).map(a => a === "units" ? "units (the one glow on the label column of dashboards-skill/26: each unit row now glows on its own)" : a);
    const miss = want0.filter(a => !cur.includes(a)); if (miss.length) bad.push(`${miss.join(", ")} missing`);
  }
  else if (m.kind === "columns") {
    want = `the ${words(cols)} column${cols.length > 1 ? "s" : ""}, as ${JSON.stringify(cols)}`; bad = cur.filter(a => !cols.includes(a));
    const miss = cols.filter(c => !cur.includes(c)); if (!bad.length && miss.length) bad = [`${miss.join(", ")} missing`];
  } else if (tracking) {
    want = "the As built cells of the units in progress (<unit-id>.built), or nothing between units";
    bad = cur.filter(a => { const p = a.split("."); return p.length !== 2 || p[1] !== "built" || !unitRow(p[0]); });
  } else {
    /* an issue board: the As built cells of the rows the current stage (or the qa findings) touches; the whole As built column,
       ["built"], when the current stage touches no rows, no stage is current, or the rows the qa findings touch are not known (a
       whole column glows only while the rows being worked on are unknown, GUIDANCE.md §1) */
    const st = (Array.isArray(w.stages) ? w.stages : []).find(x => x && x.state === "current");
    const own = st && Array.isArray(st.rows) ? st.rows.map(String).filter(id => rows.some(r => r && r.id === id)) : [];
    const column = step === "remediation" || !own.length;
    want = step === "remediation" ? 'the As built cells of the rows the qa findings touch (<row-id>.built), or the whole As built column, ["built"], while they are not known'
      : column ? `the whole As built column, as ["built"] (${st ? `the current stage ${st.id} touches no row` : "no stage is current"})`
      : `the As built cells of the rows the current stage ${st.id} touches (<row-id>.built), as ${JSON.stringify(own.map(id => id + ".built"))}`;
    if (cur.length === 1 && cur[0] === "built") bad = column ? [] : ["built (the current stage names its rows: their cells glow, not the whole column)"];
    else {
      bad = cur.filter(a => { const p = a.split("."); return p.length !== 2 || p[1] !== "built"; });
      if (!bad.length && !cur.length) bad = [step === "remediation" || !column ? "no As built cell named" : 'nothing named (the whole column, ["built"], glows)'];
    }
  }
  return bad.length ? { step, via, want, bad } : null;
}

/* ---------- The Timeline tile (plan/RULES.md §2, "The KPI tiles", in place of an older tile's four phases) ----------
   A landed board's last tile carries one line per visit of a run step, in the step panel's vocabulary (sizing, interview, research,
   plan, branch, implementation, qa, remediation, landing; a tracking board's own steps), in the order the run visited them, each with
   its start → end and its duration; a step the record says nothing of is no line, and the sub-line names it. A qa visit is named by its
   pass ("Quality Review 1"), a remediation visit by its route and the pass it answers ("Correction", "Correction of Quality Review 2";
   passnames.js), any other step by its name, visited twice by its visit ("Plan · visit 2"); the parts of one pass's visit a wait or a break
   split by the pass and the part ("Quality Review 1 · visit 2"). The bar draws the visits whose both bounds carry a time, one segment each in the order
   of the lines, sized by its time, coloured by the kind of work its step is (plan/RULES.md §2, "The Timeline Tile's Legend", in place of
   an older neutral ink ramp): planning, build, checking and landing, each its own hue family (TL_FAMILIES), one shade of
   it per step with a line, lighter to darker in the steps line's order (lighter to darker on a light surface, darker to lighter on a
   dark one), a step's repeats sharing its shade; each timed line is that segment's legend entry, and every line carries its step's
   mark (outlined for a visit the bar does not draw). Bounds come from the record only:
     1. a visit's own times: its snapshot's since and ended (wip.history); with no snapshot, the sizing's end from plan.sized and a qa
        pass's end from its at;
     2. the run's end, the last visit's, is the merge (asBuilt.at, the merge commit's time from git), where recorded;
     3. a neighbour's: visits follow each other, so a visit with an unknown bound takes the next visit's start as its end, or the one
        before's end as its start, when no step of the steps line lies between them;
     4. a step's own commit on the branch (asBuilt.commits, from git: a commit that changes only the step's documents, its research,
        its architecture or its plan): the step was under way by then, a "by" start, which gives no duration;
     5. on a board backfilled at the user's request only, an approximate bound (asBuilt.approx, source "arrival": the time the step's
        update reached the team), drawn "≈" and never read as recorded, applied before 4 (a commit earlier than it still gives the "by"
        start), passed to a neighbour, and never crossing a recorded bound (clamped onto it). A visit with an approximate bound is timed,
        its duration "≈", and summed; the figure is then "≈" too.
   A bound none of these gives is unknown ("—"); a visit with an unknown bound, or with bounds out of order, has no duration, is not
   drawn and is named in the sub-line. The figure is the sum of the visits drawn. A date alone is no time. The template's
   timelineSteps(), tlSpan() and timelineTotal() are the same rule. */
const okStamp = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z)?$/.test(v) && !isNaN(Date.parse(v));
const isTime = v => okStamp(v) && v.length > 10;
/* The kinds of work (GUIDANCE.md §1, "Steps"): every step of the steps line belongs to one family,
   each its own hue, clear of the status colours and the accent (the template's --wk-<family>-a / -b tokens, light and dark). A tracking
   board's own steps take the family of their work: filing its units and laying their boards are the last of its planning, before its
   plan lands; its units' runs are its build. A step outside these (none today) keeps the neutral ink, as "other". */
const TL_FAMILIES = [
  { id: "planning", steps: ["sizing", "interview", "research", "architecture", "plan", "sub-issues", "boards"] },
  { id: "build", steps: ["branch", "implementation"] },
  { id: "checking", steps: ["qa", "remediation"] },
  /* the Document step (plan/RULES.md §3) is the land's preparation, the documents and the state boards on the branch: it takes
     the landing family, with the land's steps; state-boards stays in it for a board on the older line */
  { id: "landing", steps: ["document", "landing", "state-boards", "merge"] },
];
const tlFamily = step => (TL_FAMILIES.find(f => f.steps.includes(step)) || { id: "other" }).id;
/* a step's shade within its family, as the share of the family's last end in its mix with its first end: 0 % for the family's first
   step with a line, 100 % for its last, 50 % for a family of one step */
const tlShade = (k, n) => n <= 1 ? 50 : Math.round(100 * k / (n - 1));
const passOf = q => Array.isArray(q) && q[0] && Number.isInteger(q[0].pass) ? q[0].pass : null;
/* The sources an approximate bound may name (asBuilt.approx[].source): "arrival", the time the step's update reached the team. */
const APPROX_SOURCES = { arrival: "the time the update reached the team" };
/* asBuilt.approx: [{ step, visit?, since?, ended?, source }], each an approximate bound of one visit of a step (visit 1 when unnamed),
   written only when a board is backfilled at the user's request. Applied to the visits in seq: a bound still unknown takes it
   ({ t, how: "approx", source }); a neighbour still unknown takes it as rule 3 passes a bound on; then, along each chain of adjacent
   visits, an approximate bound later than a recorded bound after it, or earlier than one before it, is moved onto that recorded bound
   ({ t, how: "exact", clamped: <the approximate time> }), so an arrival never contradicts a recorded time. */
function approxBounds(seq, A, adj) {
  const list = (A && Array.isArray(A.approx) ? A.approx : []).filter(x => x && typeof x.step === "string" && APPROX_SOURCES[x.source]);
  if (!list.length) return;
  list.forEach(x => { const v = seq.filter(y => y.step === x.step)[(Number.isInteger(x.visit) && x.visit > 0 ? x.visit : 1) - 1]; if (!v) return;
    if (!v.from && isTime(x.since)) v.from = { t: x.since, how: "approx", source: x.source };
    if (!v.to && isTime(x.ended)) v.to = { t: x.ended, how: "approx", source: x.source }; });
  for (let k = 0; k + 1 < seq.length; k++) { const a = seq[k], b = seq[k + 1]; if (!adj(a, b)) continue;
    if (!a.to && b.from && b.from.how === "approx") a.to = { ...b.from }; if (!b.from && a.to && a.to.how === "approx") b.from = { ...a.to }; }
  /* the chains of adjacent visits, each a list of its bounds in order */
  const chains = []; let cur = [];
  seq.forEach((v, k) => { if (k && !adj(seq[k - 1], v)) { chains.push(cur); cur = []; } cur.push([v, "from"], [v, "to"]); }); chains.push(cur);
  chains.forEach(ch => ch.forEach(([v, side], i) => { const b = v[side]; if (!b || b.how !== "approx") return; const t = Date.parse(b.t);
    const after = ch.slice(i + 1).map(([w, s2]) => w[s2]).find(x => x && x.how === "exact"), before = ch.slice(0, i).map(([w, s2]) => w[s2]).reverse().find(x => x && x.how === "exact");
    if (after && t > Date.parse(after.t)) v[side] = { t: after.t, how: "exact", clamped: b.t };
    else if (before && t < Date.parse(before.t)) v[side] = { t: before.t, how: "exact", clamped: b.t }; }));
}
/* A board still in flight (plan/RULES.md §2, "The Timeline Tab", on every issue board): its steps so far, each finished
   visit as on a landed board, the steps after the current one left out, and the running step one visit open-ended, from wip.since (when
   wip.step is that step) to now ({ t: now, how: "now" }); the figure is the time so far. opts.now is the time to read "now" as (the
   board: the time it is drawn; a check passes its own, so the result is deterministic). */
const timelineLanded = P => P.status === "built" || P.status === "abandoned" || ["landed", "cancelled"].includes((P.wip || {}).step);
function timelineSteps(plan, opts) {
  const P = plan && typeof plan === "object" ? plan : {}, w = P.wip || {}, H = historyOf(w), kind = P.kind === "tracking" ? "tracking" : "issue";
  const steps = (Array.isArray(w.steps) && w.steps.length ? w.steps : STEP_ORDER).filter(s => s !== "landed"), idx = s => steps.indexOf(s);
  const live = !timelineLanded(P), cur = live ? shownStep(w) : null, now = live && opts && isTime(opts.now) ? opts.now : null;
  const bd = t => isTime(t) ? { t, how: "exact" } : null, seq = [], recon = [], left = [];
  /* 1. the visits the history froze, oldest first */
  steps.forEach(s => (Array.isArray(H[s]) ? H[s] : []).forEach(v => { if (!isObj(v)) return;
    seq.push({ step: s, pass: s === "qa" ? passOf(v.qa) : s === "remediation" ? ((v.remediation && v.remediation.pass) || passOf(v.qa)) : null, route: s === "remediation" ? ((v.remediation && v.remediation.route) || (Array.isArray(v.qa) && v.qa[0] && v.qa[0].route) || null) : null, from: bd(v.since), to: bd(v.ended) }); }));
  const tOf = v => Date.parse((v.to || v.from || { t: "" }).t) || 0;
  seq.sort((a, b) => tOf(a) - tOf(b) || idx(a.step) - idx(b.step));
  /* a step with no snapshot: a visit where the record names it (reconstructStep()), one per qa pass at qa and at remediation */
  steps.filter(s => !(Array.isArray(H[s]) && H[s].length) && !(live && (s === cur || !cur || idx(s) > idx(cur)))).forEach(s => {
    const R = reconstructStep(P, s), date = R.ended || null;
    if ((s === "qa" || s === "remediation") && Array.isArray(R.qa) && R.qa.length) { R.qa.forEach(q => recon.push({ step: s, pass: Number.isInteger(q.pass) ? q.pass : null, route: s === "remediation" ? q.route || null : null, from: null, to: s === "qa" ? bd(q.at) : null, date: q.at || q.date || date })); return; }
    if (R.trail.length || R.milestones.length || R.sized || nonEmpty(R.interview) || nonEmpty(R.questions) || nonEmpty(R.stages) || R.units) recon.push({ step: s, pass: null, from: null, to: s === "sizing" ? bd(P.sized) : null, date });
    else left.push(s);
  });
  const loop = x => x.step === "qa" || x.step === "remediation";
  recon.sort((a, b) => loop(a) && loop(b) ? ((a.pass || 0) - (b.pass || 0) || idx(a.step) - idx(b.step)) : idx(a.step) - idx(b.step));
  recon.forEach(r => { r.recon = true; let k = seq.findIndex(v => !v.recon && idx(v.step) > idx(r.step)); if (k < 0) k = seq.length; seq.splice(k, 0, r); });
  /* the waits on the user (plan/RULES.md §2, "Waits on the user are not active time"): never a visit, never summed; a stop from before the waits were recorded began
     at the stop's since */
  const WT = waitsOf(w).map(x => ({ step: typeof x.step === "string" ? x.step : null, by: waitByOk(x.by) ? x.by : null, since: x.since, ended: isTime(x.ended) ? x.ended : null }));
  if (live && isStopped(w.step) && !WT.some(x => !x.ended) && isTime(w.since)) WT.push({ step: cur, by: w.step, since: w.since, ended: null });
  const waiting = live && WT.some(x => !x.ended);
  /* the stretches when the run was not running (plan/RULES.md §2, "A run not running is not active time"): never a visit, never a wait, never summed */
  const OG = outagesOf(w).map(x => ({ step: typeof x.step === "string" ? x.step : null, since: x.since, ended: x.ended, reason: typeof x.reason === "string" ? x.reason : null })), sameT = (x, y) => Date.parse(x) === Date.parse(y);
  /* the running step, open-ended: from its since to now; while the run waits on the user, no visit runs: the one the question
     interrupted ends at the question (frozen there; on a board stopped before the waits were recorded, drawn so) */
  const passes = (Array.isArray(w.qa) ? w.qa : []).filter(q => q && q.verdict !== "running" && Number.isInteger(q.pass));
  const curPass = cur === "qa" ? (passes.length ? Math.max(...passes.map(q => q.pass)) + 1 : 1) : cur === "remediation" ? ((w.remediation && w.remediation.pass) || null) : null;
  if (waiting && cur && idx(cur) >= 0) { const ow = WT.find(x => !x.ended);
    if (!(Array.isArray(H[cur]) ? H[cur] : []).some(v => v && v.ended === ow.since) && !OG.some(x => sameT(x.ended, ow.since))) seq.push({ step: cur, pass: curPass, from: null, to: bd(ow.since) }); }
  else if (live && cur && idx(cur) >= 0) seq.push({ step: cur, pass: curPass, from: w.step === cur ? bd(w.since) : null, to: now ? { t: now, how: "now" } : null, open: true });
  /* 2. the run's end: the merge (a landed board's) */
  const A = isObj(P.asBuilt) ? P.asBuilt : {}, last = seq[seq.length - 1];
  if (!live && last && isTime(A.at) && (!last.from || Date.parse(A.at) >= Date.parse(last.from.t))) last.to = { t: A.at, how: "exact", merge: true };
  /* 3. the neighbours: the next step of the line, the same step again, or a step back (a loop), never across a step of the line that
     may hold an unrecorded visit */
  const adj = (a, b) => idx(b.step) - idx(a.step) <= 1;
  /* across a wait on the user a bound passes as the wait's other end: the visit before it ended at the question, the one after it began
     at the answer (plan/RULES.md §2, "Waits on the user are not active time"); across a stretch when the run was not running, as that stretch's other end */
  const WC = [...WT.filter(x => x.ended), ...OG];
  const back = t => { const x = WC.find(y => sameT(y.ended, t)); return x ? x.since : t; }, fwd = t => { const x = WC.find(y => sameT(y.since, t)); return x ? x.ended : t; };
  for (let ch = true, g = 0; ch && g < 4; g++) { ch = false;
    for (let k = 0; k + 1 < seq.length; k++) { const a = seq[k], b = seq[k + 1]; if (!adj(a, b)) continue;
      if (!a.to && b.from && b.from.how === "exact") { a.to = { t: back(b.from.t), how: "exact" }; ch = true; }
      if (!b.from && a.to && a.to.how === "exact") { b.from = { t: fwd(a.to.t), how: "exact" }; ch = true; } } }
  /* 5. an approximate bound (asBuilt.approx, a board backfilled at the user's request; plan/RULES.md §2, "Its times come from the record only"): where a bound is
     still unknown, the time the step's update reached the team, marked "≈" and never read as recorded; it passes to a neighbour as
     rule 3 does, and never crosses a recorded bound of its chain: one that would lies at the recorded bound instead (clamped) */
  approxBounds(seq, A, adj);
  /* 4. a step's first commit: under way by then (a step visited once, its start still unknown, or only an approximate start later
     than the commit) */
  const cs = (Array.isArray(A.commits) ? A.commits : []).filter(c => c && isTime(c.at) && typeof c.step === "string").sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  steps.forEach(s => { const vs = seq.filter(v => v.step === s), c = cs.find(x => x.step === s);
    if (vs.length === 1 && c && (!vs[0].from || (vs[0].from.how === "approx" && Date.parse(c.at) < Date.parse(vs[0].from.t))) && (!vs[0].to || Date.parse(c.at) <= Date.parse(vs[0].to.t))) vs[0].from = { t: c.at, how: "by", sha: c.sha || null }; });
  /* the lines: label, duration, family, shade */
  /* a qa or remediation visit with its pass: the parts of one pass a wait or a break split are counted apart (passKey), each named by the
     pass and its part, "Quality Review 1 · visit 1", "Quality Review 1 · visit 2" (plan/RULES.md §2,
     the Timeline Tile's Legend) */
  const passKey = v => (v.step === "qa" || v.step === "remediation") && v.pass ? `${v.step}#${v.pass}` : null;
  const cnt = {}, nth = {}, part = {}, TL_CTX = PN.ctxOf(w); seq.forEach(v => { cnt[v.step] = (cnt[v.step] || 0) + 1; const pk = passKey(v); if (pk) cnt[pk] = (cnt[pk] || 0) + 1; });
  seq.forEach(v => { v.n = nth[v.step] = (nth[v.step] || 0) + 1;
    /* each by its name (passnames.js): "Quality Review 2", "Correction", "Correction of Quality Review 2", "Implementation · visit 2", a pass's
       parts "Quality Review 1 · visit 2" */
    const rt = v.route || TL_CTX.routeOf(v.pass) || TL_CTX.route, pk = passKey(v);
    v.label = (v.step === "qa" ? (v.pass ? PN.passName(v.pass) : cnt.qa > 1 ? `${PN.PASS_NAME} · visit ${v.n}` : PN.PASS_NAME)
      : v.step === "remediation" ? (v.pass ? PN.remediationName(rt, v.pass) : cnt.remediation > 1 ? `${PN.routeName(rt)} · visit ${v.n}` : PN.routeName(rt)) : cnt[v.step] > 1 ? `${PN.stepName(v.step)} · visit ${v.n}` : PN.stepName(v.step))
      + (pk && cnt[pk] > 1 ? ` · visit ${part[pk] = (part[pk] || 0) + 1}` : "");
    v.approx = [v.from, v.to].some(b => b && b.how === "approx");
    const a = v.from && (v.from.how === "exact" || v.from.how === "approx") ? Date.parse(v.from.t) : null, b = v.to ? Date.parse(v.to.t) : null;
    v.ms = a != null && b != null ? b - a : null; if (v.ms != null && v.ms < 0) { v.ms = null; v.order = true; } });
  /* each step's family and its shade in it, over the steps with a line (drawn or not), in the steps line's order */
  const lined = [...new Set(seq.map(v => v.step))].sort((x, y) => idx(x) - idx(y));
  seq.forEach(v => { const fs = lined.filter(s => tlFamily(s) === tlFamily(v.step)); v.family = tlFamily(v.step); v.shade = tlShade(fs.indexOf(v.step), fs.length); });
  /* the waits on the user and the stretches when the run was not running bound the visits (above) and are counted by none; the tile
     mentions neither: no line of their own, no mark, no note (time that is not counted is not mentioned) */
  return { kind, visits: seq, left, untimed: seq.filter(v => v.ms == null).map(v => v.label), families: timelineFamilies(seq) };
}
/* The tracers (GUIDANCE.md §12; plan/RULES.md §2, "The Timeline tab"): from each KPI tile up to the part of
   the Timeline tile it belongs to, labelled with how long that part took. An issue board: Rows (the gap) sizing and research, Options
   (considered) research, Verdicts the plan, As built the branch and implementation, QA passes every qa pass and remediation loop. A
   tracking board, its own steps: Units sizing and research, Options research and the architecture, Verdicts the architecture (it has no
   plan step), As built implementation (its units' runs), and QA passes none (it runs no qa of its own). The landing's three steps have no
   tile. Each: the steps it covers, their visits' summed time (ms; null when none is timed), "≈" when one is approximate, open when the
   running visit is in it, and its family (the colour of its tracer). */
const TRACE_STEPS = { issue: { rows: ["sizing", "research"], opts: ["research"], verdicts: ["plan"], built: ["branch", "implementation"], qa: ["qa", "remediation"] },
  tracking: { rows: ["sizing", "research"], opts: ["research", "architecture"], verdicts: ["architecture"], built: ["implementation"], qa: [] } };
function timelineTracers(T) { const map = TRACE_STEPS[T && T.kind === "tracking" ? "tracking" : "issue"], vs = (T && T.visits) || [];
  return Object.keys(map).map(tile => { const steps = map[tile]; if (!steps.length) return { tile, steps, none: true };
    const mine = vs.filter(v => steps.includes(v.step)), timed = mine.filter(v => v.ms != null);
    return { tile, steps, lined: steps.filter(s => mine.some(v => v.step === s)), ms: timed.length ? timed.reduce((n, v) => n + v.ms, 0) : null, approx: timed.some(v => v.approx), open: mine.some(v => v.open), visits: mine.length, family: tlFamily(steps[0]) }; }); }
/* The tile's families legend: each family with a line, in TL_FAMILIES' order ("other" last), with its steps and their shades. */
function timelineFamilies(visits) { const vs = Array.isArray(visits) ? visits : [], ids = [...TL_FAMILIES.map(f => f.id), "other"];
  return ids.map(id => { const steps = []; vs.filter(v => v.family === id).forEach(v => { if (!steps.some(x => x.step === v.step)) steps.push({ step: v.step, shade: v.shade }); }); return { id, steps }; }).filter(f => f.steps.length); }
/* A span as the tile says it: under an hour in minutes ("40 min"), under a day in hours and minutes ("2 h 35 min"), else in days and
   hours ("3 days 4 h"); "under 1 min" below a minute. */
function tlSpan(ms) { if (ms == null || !isFinite(ms)) return "—"; const m = Math.round(ms / 6e4); if (m < 1) return "under 1 min"; if (m < 60) return `${m} min`;
  if (m < 1440) { const h = Math.floor(m / 60), r = m % 60; return r ? `${h} h ${r} min` : `${h} h`; }
  let d = Math.floor(m / 1440), h = Math.round((m - d * 1440) / 60); if (h === 24) { d++; h = 0; } return `${d} day${d === 1 ? "" : "s"}${h ? ` ${h} h` : ""}`; }
/* The tile's figure: the sum of the visits the bar draws, in ms; null when none is drawn. */
function timelineTotal(T) { const ts = (T && Array.isArray(T.visits) ? T.visits : []).filter(v => v.ms != null); return ts.length ? ts.reduce((n, v) => n + v.ms, 0) : null; }
/* the sub-line's note of the visits not summed, and of the steps the record says nothing of */
function timelineLeftOut(T) { const vs = (T && T.visits || []).filter(v => v.ms == null), o = vs.filter(v => v.order), u = vs.filter(v => !v.order);
  return [u.length ? `not summed: ${u.map(v => v.label).join(", ")} (a bound not recorded)` : "", o.length ? `not summed: ${o.map(v => v.label).join(", ")} (bounds out of order)` : "",
    T && T.left && T.left.length ? `no record of: ${T.left.map(s => PN.stepName(s)).join(", ")}` : ""].filter(Boolean).join(" · "); }
/* the sub-line's note of the approximate bounds (asBuilt.approx; plan/RULES.md §2, "Its times come from the record only"): the visits timed with one, and the bounds where a
   recorded time was kept over a later or earlier arrival */
function timelineApproxNote(T) { const vs = (T && T.visits || []), ap = vs.filter(v => v.approx).map(v => v.label), cl = [];
  vs.forEach(v => { if (v.from && v.from.clamped) cl.push(`${v.label}'s start`); if (v.to && v.to.clamped) cl.push(`${v.label}'s end`); });
  return [ap.length ? `≈ approximate bounds: ${ap.join(", ")}` : "", cl.length ? `a recorded time kept over the update's arrival: ${cl.join(", ")}` : ""].filter(Boolean).join(" · "); }
/* one visit's line in UTC, as check.js and timeline.js report it: "implementation (build): 2026-10-25 14:21Z → 2026-10-25 19:00Z · 4 h 39 min" */
const tlBoundText = b => b && b.how === "now" ? "now" : b ? `${b.how === "by" ? "by " : b.how === "approx" ? "≈ " : ""}${b.t.slice(0, 10)} ${b.t.slice(11, 16)}Z${b.merge ? " (the merge)" : ""}` : "—";
/* The tile's lines in order: the visits alone, [{ visit }]. A wait on the user or a stretch when the run was not running has no line: it
   only bounds the visits around it (time that is not counted is not mentioned); the template's timelineRows() is the same rule. */
function timelineRows(T) { return ((T && T.visits) || []).map(v => ({ visit: v })); }
const timelineLines = T => timelineRows(T).map(({ visit: v }) => `${v.label}${v.family && v.family !== v.step ? ` (${v.family})` : ""}: ${tlBoundText(v.from)} → ${tlBoundText(v.to)} · ${v.ms != null ? `${v.approx ? "≈ " : ""}${tlSpan(v.ms)}` : "—"}`);
/* The merge's time and the branch's step commits, from git, for the Timeline tile (asBuilt.at, asBuilt.commits): the merge commit's
   committer time; for a merge with two parents, each commit of the branch (not a merge) that changes only the board folder's research
   (research/…), its architecture.md, or its plan (plan.md, plan-<unit>.md, draft.md), with its committer time and the step. {} when git
   cannot tell (no git, the merge not in this clone): nothing is recorded, never guessed. */
const utcIso = s => { const d = new Date(String(s || "")); return isNaN(d) ? null : d.toISOString().replace(/\.\d{3}Z$/, "Z"); };
const commitStep = (dir, files) => { if (!files.length) return null; const rel = files.map(f => f.startsWith(dir) ? f.slice(dir.length) : null); if (rel.some(r => r == null)) return null;
  if (rel.every(r => r.startsWith("research/"))) return "research"; if (rel.every(r => r === "architecture.md")) return "architecture";
  if (rel.every(r => /^(draft|plan(-[a-z0-9-]+)?)\.md$/.test(r))) return "plan"; return null; };
function gitTimes(repoDir, folder, merge) {
  const out = {}; if (!repoDir || !/^[0-9a-f]{7,40}$/.test(String(merge || ""))) return out;
  const g = a => require("child_process").execFileSync("git", ["-C", repoDir, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], windowsHide: true }).trim();
  try {
    const [iso, ...parents] = g(["show", "-s", "--format=%cI %P", merge]).split(/\s+/).filter(Boolean), at = utcIso(iso); if (at) out.at = at;
    if (parents.length === 2 && folder) {
      const dir = String(folder).replace(/\\/g, "/").replace(/\/+$/, "") + "/", commits = [];
      g(["log", "--no-merges", "--format=%x00%H %cI", "--name-only", `${parents[0]}..${parents[1]}`]).split("\0").filter(x => x.trim()).forEach(block => {
        const lines = block.split(/\r?\n/).map(s => s.trim()).filter(Boolean), [sha, when] = (lines[0] || "").split(" "), step = commitStep(dir, lines.slice(1)), t = utcIso(when);
        if (step && t && /^[0-9a-f]{7,40}$/.test(sha || "")) commits.push({ sha: sha.slice(0, 7), at: t, step }); });
      out.commits = commits.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    }
  } catch (e) { /* no git, or the merge is not in this clone: nothing recorded */ }
  return out;
}
/* The merge's time from the tracker, for the Timeline tile where git cannot tell it (the merge not fetched into this clone yet): the
   pull request's recorded merge time (gh pr view <pr> --json state,mergedAt,mergeCommit), the same instant as the merge commit's
   committer time. Taken only when the pull request is merged and, where the board records its merge, its merge commit is that merge:
   { at, oid } then; { mismatch: oid } when it names another commit; {} when the tracker cannot tell (no gh, no network, not merged).
   Never a guess. DASHBOARDS_GH names another gh command (a .js file is run with node; verify/ uses it to stand in for the tracker). */
function ghMergeTime(repo, pr, merge) {
  const out = {}; if (!/^[\w.-]+\/[\w.-]+$/.test(String(repo || "")) || !Number.isInteger(pr) || pr <= 0) return out;
  const gh = process.env.DASHBOARDS_GH || "gh", viaNode = /\.js$/i.test(gh);
  try {
    const r = require("child_process").spawnSync(viaNode ? process.execPath : gh, [...(viaNode ? [gh] : []), "pr", "view", String(pr), "--repo", repo, "--json", "state,mergedAt,mergeCommit"], { encoding: "utf8", timeout: 15000, windowsHide: true });
    if (r.status !== 0 || !r.stdout) return out;
    const j = JSON.parse(r.stdout), oid = j && j.mergeCommit && typeof j.mergeCommit.oid === "string" ? j.mergeCommit.oid : null, at = utcIso(j && j.mergedAt);
    if (!j || j.state !== "MERGED" || !at || !isTime(at)) return out;
    if (merge && /^[0-9a-f]{7,40}$/.test(String(merge)) && !(oid && oid.startsWith(String(merge)))) return { mismatch: oid };
    return { at, oid };
  } catch (e) { return out; }
}

/* ---------- The carry merges (plan/RULES.md §4, "Seeding at sized", "The carry merges") ----------
   A landing's view copy carried onto a tracked board (the seeding at sized and seed, and reseed) is merged into the tracked board, never written
   over it: a landing that changed a tracked board after the copy was made (a docs-only landing, which raises no board event) keeps its change.
   - What the landing owns is the copy's: status, wip, asBuilt, impact, trail (CARRY_OWNED), each Row's asBuilt (the as-built state of its part)
     and the Merged milestone (the milestones of the built column, written at the landing).
   - Everything else is the tracked board's, wherever it differs from the copy and the tracked board changed it since the landing; a part only
     the copy changed is the copy's. "Since the landing" reads the base, the tracked board as committed at the landing's merge, of which the copy
     and the tracked board both came; with no base, the tracked board wins on all of it that it holds, and a part it holds nothing for (absent or
     null) is the copy's.
   - Any other conflict is refused, nothing merged: two different boards (issue, kind, repository), a Row whose as-built state the copy holds that
     the tracked board has removed since the landing (or, with no base, does not have), and a Row the tracked board added to a board the landing
     has built, which no landing gave an as-built state.
   The parts the embed writes again (links, issueBoards, roadmap, each unit's mirror and landing) are the tracked board's here and rewritten at the
   embed that follows, the excerpts re-copied there from the documents in the tree (resolveBoard() with refresh). Returns { plan, conflicts, kept,
   overwritten }, kept naming the tracked board's own changes it kept over the copy's, overwritten the parts the landing owns where the tracked board
   changed them since the landing and the copy's differ, so the copy's written over them (none with no base: nothing then tells the tracked board's
   own change from an older state), conflicts each a sentence; plan is null when there is a conflict. */
const CARRY_OWNED = ["status", "wip", "asBuilt", "impact", "trail"], CARRY_GENERATED = ["links", "issueBoards", "roadmap"];
function carryMerge(copy, tracked, base) {
  const C = clone(copy), T = clone(tracked), B = isObj(base) ? clone(base) : null, conflicts = [], kept = [], overwritten = [];
  if (!isObj(C) || !isObj(T)) return { plan: null, conflicts: ["the copy or the tracked board is no board's data"], kept, overwritten };
  if (C.issue !== T.issue || (C.kind || "issue") !== (T.kind || "issue") || (C.repo && T.repo && C.repo !== T.repo))
    return { plan: null, conflicts: [`the copy is #${C.issue}'s ${C.kind || "issue"} board${C.repo ? ` of ${C.repo}` : ""}, the tracked board #${T.issue}'s ${T.kind || "issue"} board${T.repo ? ` of ${T.repo}` : ""}`], kept, overwritten };
  const same = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
  /* a part the landing owns, taken from the copy: named as overwritten where the tracked board changed it since the landing and the copy's differs */
  const owned = (t, c, b, at) => { if (B && !same(t, b) && !same(t, c)) overwritten.push(at); };
  /* the generated parts of a unit Row are rewritten at the embed: never compared */
  const bare = r => { if (isObj(r) && isObj(r.unit)) { delete r.unit.live; delete r.unit.landing; } return r; };
  [C, T, B].forEach(p => { if (p && Array.isArray(p.rows)) p.rows.forEach(bare); });
  /* one part not owned by the landing: the tracked board's where it changed it since the landing, else the copy's; an object key by key */
  const pick = (t, c, b, at) => {
    if (same(t, c)) return t;
    if (isObj(t) && isObj(c) && (b === undefined || isObj(b))) {
      const o = {}; [...new Set([...Object.keys(t), ...Object.keys(c)])].forEach(k => { const v = pick(t[k], c[k], isObj(b) ? b[k] : undefined, `${at}.${k}`); if (v !== undefined) o[k] = v; });
      return o;
    }
    if (B && same(t, b)) return c;
    /* with no base, a part the tracked board holds nothing for (absent or null: a unit its copy filed) is the copy's; a part it holds, its own */
    if (!B && (t === undefined || t === null)) return c;
    kept.push(at); return t;
  };
  const out = {}, keys = [...new Set([...Object.keys(T), ...Object.keys(C)])];
  for (const k of keys) {
    if (CARRY_OWNED.includes(k)) { owned(T[k], C[k], B ? B[k] : undefined, k); if (C[k] !== undefined) out[k] = C[k]; continue; }
    if (CARRY_GENERATED.includes(k)) { if (T[k] !== undefined) out[k] = T[k]; continue; }
    if (k === "rows" || k === "milestones") { out[k] = undefined; continue; } /* its place kept, in the tracked board's order of keys; written below */
    const v = pick(T[k], C[k], B ? B[k] : undefined, k); if (v !== undefined) out[k] = v;
  }
  /* the Merged milestone is the landing's; the other milestones as any other part */
  if (T.milestones !== undefined || C.milestones !== undefined) {
    const built = m => isObj(m) && m.column === "built", ms = p => p && Array.isArray(p.milestones) ? p.milestones : [];
    const other = pick(ms(T).filter(m => !built(m)), ms(C).filter(m => !built(m)), B ? ms(B).filter(m => !built(m)) : undefined, "milestones");
    owned(ms(T).filter(built), ms(C).filter(built), B ? ms(B).filter(built) : undefined, "the Merged milestone");
    out.milestones = [...other, ...ms(C).filter(built)];
  }
  /* the Rows, in the tracked board's order: each Row's asBuilt the copy's, its other parts as any other part */
  if (T.rows !== undefined || C.rows !== undefined) {
    const rs = p => p && Array.isArray(p.rows) ? p.rows.filter(isObj) : [], byId = (p, id) => rs(p).find(r => r.id === id);
    const landedBuilt = C.status === "built" || ((C.wip || {}).step === "landed");
    const rows = [];
    rs(T).forEach(t => {
      const c = byId(C, t.id), b = B ? byId(B, t.id) : undefined;
      if (!c) {
        /* a Row the copy does not have: the copy dropped it when the tracked board still holds it as the landing found it; else the tracked board's own */
        if (b && same(t, b)) return;
        if (!b && landedBuilt) { conflicts.push(`Row ${t.id} was added to the tracked board after #${T.issue} landed, and no landing gave it an as-built state`); return; }
        rows.push(t); if (b) kept.push(`rows.${t.id}`); return;
      }
      const r = pick(Object.fromEntries(Object.entries(t).filter(([k]) => k !== "asBuilt")), Object.fromEntries(Object.entries(c).filter(([k]) => k !== "asBuilt")),
        b ? Object.fromEntries(Object.entries(b).filter(([k]) => k !== "asBuilt")) : undefined, `rows.${t.id}`);
      owned(t.asBuilt, c.asBuilt, b ? b.asBuilt : undefined, `rows.${t.id}.asBuilt`);
      if (c.asBuilt !== undefined) r.asBuilt = c.asBuilt;
      rows.push(r);
    });
    rs(C).filter(c => !byId(T, c.id)).forEach(c => {
      /* a Row only the copy has: one the landing added is the copy's; one the tracked board removed since the landing, or with no base to tell, is a conflict */
      if (B && !byId(B, c.id)) { rows.push(c); return; }
      conflicts.push(`Row ${c.id} holds the landing's as-built state on the copy, and the tracked board ${B ? "has removed it since the landing" : "does not have it"}`);
    });
    out.rows = rows;
    /* a blocker named by unit number ({ unit: k }) whose unit the merge takes as filed (its issue the copy's) is written as that issue's number, as the
       filing wrote it on the copy (mapUnitBlockers()): a filed unit is never named by its number (GeneralTools #26's sized, 2026-12-04: with no base,
       the tracked board's { unit: 1 } was kept beside the copy's #26). Where it then reads as the copy's, it was the filing's, not a change of the
       tracked board's, so it is not named as kept */
    mapUnitBlockers(out).map(l => l.split(":")[0]).forEach(id => {
      const r = rows.find(x => x.id === id), c = byId(C, id), i = kept.indexOf(`rows.${id}.unit.blockedBy`);
      if (i >= 0 && r && c && isObj(c.unit) && same(r.unit.blockedBy, c.unit.blockedBy)) kept.splice(i, 1);
    });
  }
  Object.keys(out).forEach(k => { if (out[k] === undefined) delete out[k]; });
  return conflicts.length ? { plan: null, conflicts, kept, overwritten } : { plan: out, conflicts, kept, overwritten };
}

module.exports = { ...LV, ...PN, PLAN_STAGES, PLAN_STAGE_NAMES, PLAN_STAGE_BRIEFS, STAGE_ROUND, CHECK_RESULTS, planPassIds, planStagesLine, existingPlanSaid, planStagesOf, seedPlanStages, planStageId, planStageName, stageRan, checkResult, planWayBack, planStageMove, planStageLine, planStageLate, planStagesClose, PLAN_STAGE_LINE, planStagesFromTrail, ARCH_STAGES, ARCH_STAGE_BRIEFS, archStagesOf, ARCH_STAGE_LINE, archStagesFromTrail, renameInto, RENAME_BUDGET_MS, stageTable, stepsBelow, stepKids, walkSteps, stepShape, settleSteps, carrySteps, stepNameOf, completeStep, planStageTable, stageKey, stageRow, stageTableFields, catchUpStageTable, stampItem, backfillStages, STAGE_KINDS, refreshSystems, atomicWrite, lockTree, RETIRED_EVENTS, STEPS_BY_LEVEL, ONE_BRANCH_STEPS, STEPS_LINES, isBranchName, oneBranch, lineInto, lineBeforeUnits, countedUnits, defaultBranchOf, mergePlace, isObj, systemEntry, foundationPlan, foundationFilling, clearFoundation, ghIssue, firstParagraph, boardPath, LINK_KEYS, linkKeys, linkOf, qaShown, qaRoute, qaInPlace, inPlaceWords, ordinal, QA_PASS_RE, DEP_STATES, ORG_PARENT, LOCALITIES, depLocality, localityKind, depBuild, HOLD_STATES, holdState, filingGlow, unitFiled, unitBoarded, isUnitRef, blockerOf, mapUnitBlockers, filedSummary, filedSummaries, HISTORY_FIELDS, HISTORY_STEPS, qAnswered, askedOf, answerQuestions, syncAsked, STEP_ORDER, LANDING_STEPS, landingSteps, documentSteps, DOC_TASKS, DOC_TASK_NAMES, DOC_LANDING_TASK, TEAM_TASKS, shownStep, visitKey, freezeVisit, freezeSteps, waitsOnUser, waitByOk, isStopped, waitsOf, openWait, waitSteps, outagesOf, hasOutage, outageSteps, retimePlan, RETIME_NOT, retimeWords, retimeWhat, TEAM_RECORDS, rewordPlan, rewordDigest, rewordWhat, docCommitDone, landSent, timelineRows, finishedSteps, trailStep, milestoneStep, reconstructStep, reconstructSteps, roadmapFor, roadmapDocItem, fillRoadmap, okStamp, isTime, tlShade, APPROX_SOURCES, approxBounds, timelineApproxNote, timelineLanded, TRACE_STEPS, timelineTracers, TL_FAMILIES, tlFamily, timelineFamilies, timelineSteps, tlSpan, timelineTotal, timelineLeftOut, tlBoundText, timelineLines, gitTimes, ghMergeTime, commitStep, refNumberOf, refNumberShown, STMT_STATES, stmtList, verdictWritten, statementOutcome, recordedState, closedDuplicate, mdHeadings, parseRef, verdictEntry, VERDICT_KINDS, OPTION_VERDICTS, sectionOf, refLabel, statementRefs, statementPick, readRef, copyExcerpts, excerptDrift, resolveBoard, BUILDING_STATES, stagedState, builtState, unitInRun, nextUnit, closedNotPlanned, leftForLater, UNIT_LANDED, BOARDLESS_STATES, namesIssue, boardlessState, GLOW_MAP, glowFor, glowMismatch, researchGlow, Q_STATES, Q_NEEDS_FINDINGS, qState, R_PHASES, researchRows, EVENTS, SIDECAR, sidecarText, readSidecar, PANEL_FIELDS, panelFacts, reconciliation, isNoChange, RECON_WORDS, signedOffParent,shownBranch, unitBranch,repoRoot, opt, flag, registry, headingSlugs, openTag, readBlock, writeBlock, findPlans, subIssueBoard, linkSubIssueBoards,
  trackingLive, unitRun, subIssuePlan, unitRuns, mirrorUnitRuns, unitTests, mirrorUnitTests, unitLandingOf, unitLandings, mirrorUnitLandings, parentFolder, staleUnitRuns, stampMs, treeRoot, VIEW, viewParts, viewSource, viewBaseFolder, viewBaseHref, viewDirOf, VIEW_BASE_RE, withViewBase, planStamp, viewOf, notYetLanded, landedPending, unitLeft, FILING_TIME, startedSummary, STARTED_SUMMARY, unitIsTracking, startedSummaries, trackingUnitPhase, firstUnitOf, planLandedSummary, firstUnitSummary, FIRST_UNIT_SUMMARY, trackingUnitMove, trackingUnitStates, trackingUnitStale, setViewLinks, viewedFolder, viewLink, landVisit, boardFolders, boardLink, parentBoard, fixOfBoard, foldedIn, issueRefs, otherBoards, linkIssueBoards, sharedLinks, linkShared, SUB_BOARD_MARKER, ISSUE_BOARD_MARKER, linkRule, skillDir, carryMerge, CARRY_OWNED };

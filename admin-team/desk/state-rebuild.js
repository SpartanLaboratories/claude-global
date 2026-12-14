// Rebuilds ~/.claude/admin-team/state.json from the ledger and the Archivist's records; desk.js state runs it. It
// reads the ledger as the desk does (ledger.js: every form of a request line and a state line, one terminal set, a
// malformed line skipped and counted), so its olderOpenRequests and the desk's olderOpen count the same requests.
// Usage: node state-rebuild.js [--dry] [--print] [--team <dir>]   (--dry writes nothing; --print prints the whole state
// as JSON; --team reads and writes another copy of the team's folder, as the desk's --team does)
// What it derives: the requests in flight per lane, the grades, the pending corrections, the live worktrees,
// the temporary-permission sections, the publishing budgets, the hooks' counts, the questions waiting on the user,
// the console agenda (its question quantity, featured category, whether it runs and its last step, from the ledger,
// as ../agenda.js reads them; the summary adds its next item), the running session's records. What it carries by
// hand: onResume (how the user wants things, the helper tools).
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const LEDGER_READ = require(path.join(__dirname, 'ledger.js'));
const dry = process.argv.includes('--dry') || process.argv.includes('--print');
const printAll = process.argv.includes('--print');
const home = os.homedir();
const teamAt = process.argv.indexOf('--team');
const team = teamAt > 0 && process.argv[teamAt + 1] ? path.resolve(process.argv[teamAt + 1]) : path.join(home, '.claude', 'admin-team');
const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
const { events, malformed } = LEDGER_READ.read(path.join(team, 'ledger.jsonl'));
const TERMINAL = LEDGER_READ.TERMINAL;
const req = {}, grades = {}, corr = {}, wt = {}, published = [], usage = {}, boards = {}, pages = {};
// a setup-branch request's grade (the protocol's grade field), keyed <github>#<issue>, waiting for its request's done
// state; github is the request's, or else its lane, which a setup-branch keys by its github
const branchGrades = {};
const n = events.length + malformed.length, bad = malformed.length;
for (const j of events) {
  const kind = j.event || j.type;
  let st;
  const sq = j.request || {};
  if ((sq.action || sq.mode || j.action) === 'setup-branch' && (LEDGER_READ.isRequest(j) || j.request)) {
    const gh = j.github || sq.github || (/^[^/\s#]+\/[^/\s#]+$/.test(j.lane || '') ? j.lane : null), issue = sq.issue != null ? sq.issue : j.issue, grade = sq.grade != null ? sq.grade : j.grade;
    if (gh && issue != null && grade != null) branchGrades[j.id] = { key: gh + '#' + issue, grade }; else delete branchGrades[j.id];
  }
  if (LEDGER_READ.isRequest(j)) {
    // a request line, in either form: with no state of its own, a request is received
    const r = req[j.id] = req[j.id] || { id: j.id };
    r.attempt = j.attempt; r.lane = j.lane || r.lane; r.from = j.from; r.requested = j.ts;
    const q = j.request || {}; r.action = q.action || q.mode || j.action || r.action;
    r.state = j.state || r.state || 'received'; r.at = j.ts;
  } else if ((st = LEDGER_READ.stateOf(j))) {
    // a state line, in any of its forms
    const r = req[j.id] = req[j.id] || { id: j.id };
    r.state = st; r.at = j.ts; r.lane = j.lane || r.lane; r.attempt = j.attempt || r.attempt;
    r.waitingOn = j.waitingOn || null; r.note = j.note ? String(j.note).slice(0, 300) : null;
  }
  if (kind === 'levels-recorded' && j.github && j.levels) for (const [k, v] of Object.entries(j.levels)) grades[j.github + '#' + k] = v;
  if (kind === 'grades-recorded' && j.grades) Object.assign(grades, j.grades);
  if ((LEDGER_READ.isRequest(j) ? j.state : st) === 'done' && branchGrades[j.id]) grades[branchGrades[j.id].key] = branchGrades[j.id].grade;
  if (kind === 'corrections-pending' && j.github) corr[j.github] = { pending: j.items || [], since: j.ts };
  if (kind === 'corrections-seeded' && j.github && corr[j.github]) { corr[j.github].seededOnto = j.onto || null; corr[j.github].seededAt = j.ts; }
  if (kind === 'corrections-committed' && j.github && corr[j.github] && corr[j.github].since < j.ts && !(corr[j.github].since >= j.ts)) { /* a commit of earlier corrections: keep the newer pending set */ if (corr[j.github].seededAt && corr[j.github].seededAt < j.ts) delete corr[j.github]; }
  if (kind === 'worktree-allocated' && j.path) wt[j.path] = { github: j.github, branch: j.branch, since: j.ts, for: j.for || null };
  if (kind === 'worktree-removed' && j.path) delete wt[j.path];
  if (kind === 'published') published.push({ ts: j.ts, namespace: j.namespace, coordinates: j.coordinates || null });
  if (kind === 'whiteboard-created' && j.github && j.scope && j.url) (boards[j.github] = boards[j.github] || {})[j.scope] = j.url;
  if (kind === 'whiteboard-deleted' && j.github && j.scope && boards[j.github]) delete boards[j.github][j.scope];
  if (kind === 'board-published' && j.github && j.path && j.url) (pages[j.github] = pages[j.github] || {})[j.path] = j.url;
  if (kind === 'publish-usage' && j.namespace) usage[j.namespace] = { month: j.month, count: j.count };
}
const cutoff = LEDGER_READ.olderCutoff();
const open = Object.values(req).filter(r => !TERMINAL.has(r.state));
const recent = open.filter(r => (r.at || '') >= cutoff), older = open.length - recent.length;
const lanes = {};
for (const r of recent.sort((a, b) => (a.at || '').localeCompare(b.at || ''))) (lanes[r.lane || 'none'] = lanes[r.lane || 'none'] || []).push({ id: r.id, attempt: r.attempt, state: r.state, at: r.at, action: r.action || null, waitingOn: r.waitingOn || undefined, note: r.note || undefined });
// hooks
const hooks = fs.readFileSync(path.join(team, 'hooks.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
const byPriority = {}; let openHooks = 0, unanswered = 0;
for (const h of hooks) { if (h.status !== 'open' && h.status !== 'decided') continue; if (h.status === 'open') openHooks++; const p = h.priority == null ? 'none' : String(h.priority); byPriority[p] = (byPriority[p] || 0) + 1; const a = h.assessment; if (a && typeof a === 'object') for (const v of Object.values(a)) if (v && v.state === 'asked') unanswered++; }
// questions waiting on the user, as the Archivist's script prints them
let waiting = []; try { const out = cp.execFileSync('node', [path.join(team, 'archivist', 'questions.js'), 'waiting'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); waiting = JSON.parse(out).map(q => ({ id: q.id, lane: q.lane, urgency: q.urgency, text: String(q.text || '').slice(0, 160) })); } catch (e) { waiting = ['questions.js waiting failed: ' + String(e.message).slice(0, 200)]; }
// the console agenda: its setting and last step from the ledger; its next item, for the summary, as agenda.js reads it
// from the team's folder (agenda.js is a real file in ~/.claude/admin-team, beside this folder's junction)
const agendaJs = path.join(home, '.claude', 'admin-team', 'agenda.js');
let agenda = null, agendaNext = null;
try {
  const A = require(agendaJs); const s = A.settingOf(events); const p = A.positionOf(events);
  agenda = { quantity: s.quantity, featured: s.featured, running: s.running, step: p ? p.step : null };
  const a = A.agendaFor(team); agendaNext = a.stopped && !a.next ? 'stopped' : (a.stopped ? 'stopped; ' : '') + A.nextLine(a).replace(/^next: /, '');
} catch (e) { agenda = agenda || { problem: 'agenda.js could not be read: ' + String(e.message).slice(0, 200) }; }
const wtRoot = process.env.CLAUDE_WORKTREE_ROOT || 'C:/wt'; let wtFolders = []; try { wtFolders = fs.readdirSync(wtRoot); } catch (e) { }
// temporary permissions
const tpDir = path.join(team, 'temp-permissions'); const temp = {};
if (fs.existsSync(tpDir)) for (const f of fs.readdirSync(tpDir)) { const p = path.join(tpDir, f); if (!fs.statSync(p).isFile()) continue; const secs = fs.readFileSync(p, 'utf8').split('\n').filter(x => x.startsWith('## ')).map(x => x.slice(3).trim()); if (secs.length) temp[f] = secs; }
// publishing budgets
const month = now.slice(0, 7); const pub = {};
for (const ns of ['io.github.spartanlaboratories', 'io.github.spartanlabsgaming']) pub[ns] = { month, used: published.filter(p => p.namespace === ns && (p.ts || '').startsWith(month)).length, userStated: usage[ns] && usage[ns].month === month ? usage[ns] : null, deferred: open.filter(r => /publish/.test(r.id) && r.state === 'publish-deferred').map(r => r.id) };
// the running session's records (no token, socket or key is read out)
const sDir = path.join(home, '.claude', 'sessions'); const sess = [];
if (fs.existsSync(sDir)) for (const f of fs.readdirSync(sDir)) { if (!f.endsWith('.json')) continue; try { const s = JSON.parse(fs.readFileSync(path.join(sDir, f), 'utf8')); if (s.name === 'admin team' || s.agent === 'admin-team') sess.push({ record: f, sessionId: s.sessionId || s.id || null, entrypoint: s.entrypoint || null, startedAt: s.startedAt ? new Date(s.startedAt).toISOString() : null, agent: s.agent || null, cwd: s.cwd || null }); } catch (e) { } }
let old = {}; try { old = JSON.parse(fs.readFileSync(path.join(team, 'state.json'), 'utf8')); } catch (e) { }
const state = {
  rebuiltFrom: { ledgerLines: n, unparsed: bad, malformedLines: malformed, at: now, by: 'desk/state-rebuild.js' },
  ts: now,
  lanes,
  olderOpenRequests: { count: older, note: 'requests whose last state is not terminal (desk/config.json, ledger.terminal) and is older than ' + LEDGER_READ.olderOpenDays + ' days: not listed; desk.js open --list lists them' },
  grades,
  corrections: corr,
  worktrees: { root: wtRoot, folders: wtFolders, note: 'the folders present under the worktree root now; the ledger\'s worktree events are not all paired, so they are not used' },
  tempPermissions: temp,
  publisher: pub,
  hooks: { total: hooks.length, open: openHooks, unanswered, byPriority, queue: hooks.filter(h => h && h.queue && (h.status === 'open' || h.status === 'decided')).sort((a, b) => String(a.queue).localeCompare(String(b.queue), undefined, { numeric: true })).map(h => h.queue + ': ' + h.id) },
  waitingOnUser: waiting,
  agenda,
  whiteboards: boards,
  published: pages,
  runningSession: sess,
  holds: { 'hook-85': 'the Whiteboards, the ideas files and the published copies are out of the instructions, kept with hook-85 until the user takes it up again: no job for them is queued (the user\'s hold)' },
  onResume: old.onResume || null
};
const summary = { ledgerLines: n, unparsed: bad, lanes: Object.fromEntries(Object.entries(lanes).map(([k, v]) => [k, v.length])), olderOpen: older, grades: Object.keys(grades).length, corrections: Object.keys(corr), worktrees: wtFolders, tempPermissions: temp, hooks: state.hooks, waitingOnUser: waiting.length, agenda: agenda && Object.assign({}, agenda, { next: agendaNext }), sessions: sess.length };
if (printAll) { console.log(JSON.stringify(state)); process.exit(0); }
console.log(JSON.stringify(summary, null, 1));
if (!dry) { fs.writeFileSync(path.join(team, 'state.json'), JSON.stringify(state, null, 1) + '\n'); console.log('wrote state.json at ' + now); }

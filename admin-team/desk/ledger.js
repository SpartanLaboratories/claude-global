// How the desk (desk.js) and the state rebuild (state-rebuild.js) both read the team's ledger, so they count the same
// requests open. A line that does not parse is skipped and its line number counted. A request line is
// {"type":"request"} or the older {"event":"request"}. A state line is {"type":"state","state":<s>} or an older form
// that names the state itself, {"type":<s>} or {"event":<s>} (the line's own state field, when it has one, wins); a
// request line's own state field sets its state too. A request whose latest state is in the terminal set
// (config.json, ledger.terminal) is closed; any other is open, a request line with no state counting as received. An
// open request whose latest line is older than ledger.olderOpenDays is an older open request.
'use strict';
const fs = require('fs'), path = require('path');
const CONFIG = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8')).ledger;
const TERMINAL = new Set(CONFIG.terminal);
const STATES = new Set(CONFIG.terminal.concat(CONFIG.open));

// The ledger's lines, parsed, and the numbers of those that do not parse.
function read(file) {
  const events = [], malformed = [];
  if (!fs.existsSync(file)) return { events, malformed };
  fs.readFileSync(file, 'utf8').split('\n').forEach((l, i) => {
    if (!l.trim()) return;
    try { events.push(JSON.parse(l)); } catch (e) { malformed.push(i + 1); }
  });
  return { events, malformed };
}
// Whether the line is a request line, in either form.
const isRequest = j => !!(j && j.id && (j.type === 'request' || (j.event === 'request' && !j.type)));
// The state a state line records, in any of its forms; null for a line that records none.
function stateOf(j) {
  if (!j || !j.id || isRequest(j)) return null;
  if (j.type === 'state') return j.state || null;
  if (STATES.has(j.type)) return j.state || j.type;
  if (STATES.has(j.event)) return j.state || j.event;
  return null;
}
// The moment before which an open request is an older one.
const olderCutoff = (now = Date.now()) => new Date(now - CONFIG.olderOpenDays * 24 * 3600 * 1000).toISOString();

module.exports = { read, isRequest, stateOf, TERMINAL, STATES, olderCutoff, olderOpenDays: CONFIG.olderOpenDays };

#!/usr/bin/env node
// The admin-team skill's reply reader (R-1271 (5. Act on the reply)).
//
// What it does. It reads the replies the admin team sent this session (R-1251 (A reply)): one JSON line per request,
// in a reply sent at once or in a status report. It takes them from the session's own transcript, so no reply is
// retyped: every message from the team that reached the session since the reader last ran. For each line it prints the
// request, its status's word and comment, what you do about it (the table of R-1271), and the line's facts; then a last
// line counting what needs acting on. It acts on nothing itself: what it prints, you do.
//
// Usage: node replies.js [--mine <your id prefix>] [--all] [--peek] [--transcript <file>] [--stdin]
//   --mine <prefix>   only the replies to your own requests (ids starting with it, such as "<your session name>/61/");
//                     any other is listed NOT-YOURS and left alone; a reply with no id (a request of yours the team
//                     could not read at all) is always shown, since only its sender gets it
//   --all             every message from the team in the session, not only those since the last run
//   --peek            reads without moving the reader's mark
//   --transcript <f>  the transcript to read (default: this session's own, found by CLAUDE_CODE_SESSION_ID)
//   --stdin           reads one message from standard input instead (a reply pasted in)
// It writes nothing but its own mark, a small file under the system's temporary folder, keyed by the session.
// Exit: 0 when it read; 2 when there was nothing to read from (no transcript found, no session id).
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');

const argv = process.argv.slice(2); const opts = {};
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]; if (!a.startsWith('--')) continue;
  const v = argv[i + 1]; if (v === undefined || v.startsWith('--')) opts[a.slice(2)] = true; else { opts[a.slice(2)] = v; i++; }
}
const say = (...l) => console.log(...l);
const stop = m => { say('STOP ' + m); process.exit(2); };

// What you do for each status (R-1271's table, in short; the table has the whole of each).
const DO = {
  ack: 'note the lane and place; nothing else',
  progress: 'nothing: it is running',
  done: 'carry the result forward',
  rejected: 'read the reason; fix the request and send it with a new id (the next free id, when the reason names one); a rule you cannot meet: stop and tell the user',
  'needs-user': 'tell the user what it waits on; on a plan-board carry on, on any other request end your turn once nothing else is being actioned (in a /resolve-issue run, the halt)',
  'needs-rework': 'fix what the result names (R-1271, needs-rework), then resend the same id with attempt + 1',
  stopped: 'read the state left on GitHub or in the checkout before you resend or go on',
  warning: 'tell the user; carry on',
};
const QUIET = new Set(['ack', 'progress']);

// The reply lines a message carries: every line of a jsonl block, and a json block of one reply (the form before the
// jsonl lines, still read).
function linesOf(text) {
  const out = [];
  const FENCE = /```(jsonl|json)\s*\n([\s\S]*?)\n```/g; let m;
  while ((m = FENCE.exec(text))) {
    const parts = m[1] === 'jsonl' ? m[2].split('\n') : [m[2]];
    for (const p of parts) { if (!p.trim()) continue; try { const o = JSON.parse(p); if (o && typeof o === 'object' && o.reply) out.push(o); } catch (e) { out.push({ unreadable: p.slice(0, 120) }); } }
  }
  return out;
}

// The team's messages in the transcript after the mark, oldest first: a message that starts a turn is a user record;
// one delivered into a running turn is an attachment record of type queued_command. A batched record holds several.
const FRAME = /<cross-session-message ([^>]*)>\n?([\s\S]*?)\n?<\/cross-session-message>/g;
const ATTR = /([a-z-]+)="([^"]*)"/g;
function messagesSince(file, mark) {
  const out = []; let passed = !mark, last = mark;
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!l.includes('cross-session-message')) continue;
    let o; try { o = JSON.parse(l); } catch (e) { continue; }
    if (o.isSidechain) continue;
    const att = o.type === 'attachment' && o.attachment && o.attachment.type === 'queued_command' ? o.attachment : null;
    if (!(o.type === 'user' && o.origin) && !att) continue;
    if (!passed) { if (o.uuid === mark) passed = true; continue; }
    const c = att ? att.prompt : o.message && o.message.content;
    const text = typeof c === 'string' ? c : Array.isArray(c) ? c.map(b => b.text || '').join('\n') : '';
    let m; FRAME.lastIndex = 0;
    while ((m = FRAME.exec(text))) {
      const attrs = {}; let a; ATTR.lastIndex = 0; while ((a = ATTR.exec(m[1]))) attrs[a[1]] = a[2];
      if (attrs['from-name'] === 'admin team') out.push({ at: o.timestamp || (att && att.timestamp) || null, body: m[2] });
    }
    last = o.uuid;
  }
  return { messages: out, mark: last, found: passed };
}

function transcript() {
  if (opts.transcript && opts.transcript !== true) return path.resolve(opts.transcript);
  const id = process.env.CLAUDE_CODE_SESSION_ID; if (!id) return null;
  const root = path.join(os.homedir(), '.claude', 'projects');
  try { for (const d of fs.readdirSync(root)) { const f = path.join(root, d, id + '.jsonl'); if (fs.existsSync(f)) return f; } } catch (e) { /* none */ }
  return null;
}

let messages, markFile = null, mark = null;
if (opts.stdin) messages = [{ at: null, body: fs.readFileSync(0, 'utf8') }];
else {
  const file = transcript(); if (!file) stop('no transcript of this session found (no CLAUDE_CODE_SESSION_ID, or no file for it): run with --stdin and the message');
  markFile = path.join(os.tmpdir(), 'admin-team-replies', path.basename(file, '.jsonl') + '.json');
  if (!opts.all) { try { mark = JSON.parse(fs.readFileSync(markFile, 'utf8')).uuid || null; } catch (e) { /* first run */ } }
  let r = messagesSince(file, mark);
  if (mark && !r.found) r = messagesSince(file, null);   // the mark is gone from the transcript: read it all
  messages = r.messages;
  if (!opts.peek && r.mark) { fs.mkdirSync(path.dirname(markFile), { recursive: true }); fs.writeFileSync(markFile, JSON.stringify({ uuid: r.mark }) + '\n'); }
}

const mine = typeof opts.mine === 'string' ? opts.mine : null;
let n = 0, act = 0, others = 0;
for (const msg of messages) {
  for (const x of linesOf(msg.body)) {
    if (x.unreadable) { say('UNREADABLE line from the team: ' + x.unreadable); act++; continue; }
    if (mine && x.id != null && !String(x.id).startsWith(mine)) { say(`NOT-YOURS ${x.id}#${x.attempt}: left alone`); others++; continue; }
    n++;
    const word = x.word || x.reply;
    say(`${String(word).toUpperCase()} ${x.id == null ? '(a request of yours with no readable id)' : x.id + '#' + x.attempt}${x.about ? ' ' + x.about : ''}${x.comment ? ': ' + x.comment : ''}${x.repeat ? ' (the recorded reply, again)' : ''}`);
    say('  do: ' + (DO[x.reply] || 'read it: a status this reader does not know'));
    const facts = {}; for (const k of ['lane', 'position', 'result', 'reason', 'waitingOn', 'blocks']) if (x[k] != null) facts[k] = x[k];
    if (Object.keys(facts).length) say('  facts: ' + JSON.stringify(facts));
    if (!QUIET.has(x.reply)) act++;
  }
}
say(n || others ? `READ ${n} repl${n === 1 ? 'y' : 'ies'} in ${messages.length} message${messages.length === 1 ? '' : 's'}: ${act} to act on${others ? ', ' + others + ' not yours' : ''}` : 'NONE new from the team');

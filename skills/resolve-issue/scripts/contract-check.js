#!/usr/bin/env node
'use strict';
// The resolve-issue contract check.
//
// Compares what the resolve-issue skill sends and expects with what its counterparts define:
//
//   1. every admin-team action it names in a request is in PROTOCOL.md's action list;
//   2. every plan-board event it lists is one PROTOCOL.md's `event` row names, and none is an
//      event the team raises itself;
//   3. every reply status it routes on is in PROTOCOL.md's status table;
//   4. every `result.<field>` it reads is named somewhere in the admin team's documents;
//   5. every report word it routes on (`COMPLETE`, `ESCALATE — grade`, `CHANGES REQUESTED`, ...)
//      is one an agent brief or the admin team's documents report.
//
// It also warns, without failing, about a report word an agent the skill spawns can send that
// the skill never names.
//
//   node contract-check.js                 check the copy this script sits in; exit 1 on a finding
//   node contract-check.js --claude <dir>  check the configuration at <dir> (e.g. ~/.claude)
//
// The check reads the documents' wording, so it finds names that disagree. It does not prove the
// documents agree on what each request or reply means.

const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const at = args.indexOf('--claude');
const root = at >= 0 ? path.resolve(args[at + 1]) : path.resolve(__dirname, '..', '..', '..');
const rel = (...p) => path.join(root, ...p);
const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const mdIn = (dir) => fs.existsSync(dir)
  ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => path.join(dir, f)) : [];

const skillDir = rel('skills', 'resolve-issue');
const skillFiles = [path.join(skillDir, 'SKILL.md')].concat(
  fs.readdirSync(skillDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(skillDir, d.name, 'RULES.md')))
    .map((d) => path.join(skillDir, d.name, 'RULES.md')));
const protocolFile = rel('agents', 'admin-team', 'PROTOCOL.md');
const teamFiles = mdIn(rel('agents', 'admin-team')).concat(mdIn(rel('skills', 'admin-team')));
const agentFiles = mdIn(rel('agents'));

const findings = [];
const warnings = [];
const short = (p) => path.relative(root, p).split(path.sep).join('/');

// Each line of the skill, with its file and line number.
const skillLines = [];
for (const f of skillFiles) read(f).split('\n').forEach((t, i) => skillLines.push({ f, n: i + 1, t }));
const skillText = skillLines.map((l) => l.t).join('\n');
const where = (re) => {
  const hits = [];
  for (const l of skillLines) { re.lastIndex = 0; let m; while ((m = re.exec(l.t))) hits.push({ l, m }); }
  return hits;
};
const report = (list, l, text) => list.push(`${short(l.f)}:${l.n}: ${text}`);

// --- PROTOCOL.md ---------------------------------------------------------------------------
const protocol = read(protocolFile);
const section = (text, heading) => {
  const i = text.indexOf('\n' + heading + '\n');
  if (i < 0) throw new Error(`${short(protocolFile)}: no section "${heading}"`);
  const rest = text.slice(i + heading.length + 2);
  const end = rest.search(/\n#{2,3} /);
  return end < 0 ? rest : rest.slice(0, end);
};
const ticks = (s) => [...s.matchAll(/`([^`]+)`/g)].map((m) => m[1]);

// 1. Actions: the group lines of "### Actions", up to its first bold paragraph.
const actionsText = section(protocol, '### Actions').split(/\n\*\*/)[0];
const actions = new Set(actionsText.split('\n').filter((l) => !/^\{|R-\d/.test(l)).flatMap(ticks));

// 2. Events: the `event` row of the plan-board table; the parenthesis lists the team's own.
const eventRow = protocol.split('\n').find((l) => l.startsWith('| `event` |'));
if (!eventRow) throw new Error(`${short(protocolFile)}: no \`event\` row`);
const cell = eventRow.split('|')[2];
const open = cell.indexOf('(');
const sendable = new Set(ticks(open < 0 ? cell : cell.slice(0, open)));
const teamOwn = new Set(open < 0 ? [] : ticks(cell.slice(open).split(/ are raised by the team/)[0]));

// 3. Statuses: the first cell of each row of the `reply` table.
const statusStart = protocol.indexOf('| `reply` | Meaning |');
const statuses = new Set(protocol.slice(statusStart).split('\n').slice(2)
  .filter((l) => l.startsWith('|')).map((l) => ticks(l.split('|')[1])[0]).filter(Boolean));

// --- checks ----------------------------------------------------------------------------------
const kebab = '[a-z][a-z0-9-]*';
// 1. Requests the skill sends.
for (const re of [new RegExp('`(' + kebab + ')` request', 'g'),
  new RegExp('`admin team`: `(' + kebab + ')`', 'g'),
  new RegExp('\\bsends? (?:the (?:admin )?team )?(?:a|an) `(' + kebab + ')`', 'g')]) {
  for (const { l, m } of where(re)) {
    // "send a `document` event" names an event, checked below.
    if (!actions.has(m[1]) && !sendable.has(m[1])) report(findings, l, `request \`${m[1]}\` is not an action PROTOCOL.md lists`);
  }
}

// 2. Events the skill lists: the `event` column of each table that has one, and `plan-board` `x`.
for (const f of skillFiles) {
  const lines = read(f).split('\n');
  let col = -1;
  lines.forEach((t, i) => {
    if (!t.startsWith('|')) { col = -1; return; }
    const cells = t.split('|').map((c) => c.trim());
    if (col < 0) { col = cells.indexOf('`event`'); return; }
    if (/^-+$/.test(cells[col] || '')) return;
    for (const e of ticks(cells[col] || '')) {
      const l = { f, n: i + 1 };
      if (teamOwn.has(e)) report(findings, l, `event \`${e}\` is one the team raises itself, never a requester`);
      else if (!sendable.has(e)) report(findings, l, `event \`${e}\` is not one PROTOCOL.md's \`event\` row names`);
    }
  });
}
for (const { l, m } of where(new RegExp('`plan-board` `(' + kebab + ')`', 'g'))) {
  if (!sendable.has(m[1]) && !teamOwn.has(m[1])) report(findings, l, `event \`${m[1]}\` is not one PROTOCOL.md names`);
}

// 3. Reply statuses the skill routes on.
for (const re of [new RegExp('`(' + kebab + ')` repl(?:y|ies)\\b', 'g'),
  new RegExp('\\b(?:replies|reply is|comes back) `(' + kebab + ')`', 'g')]) {
  for (const { l, m } of where(re)) {
    if (!statuses.has(m[1]) && !actions.has(m[1])) report(findings, l, `reply status \`${m[1]}\` is not in PROTOCOL.md's status table`);
  }
}

// 4. result fields.
const teamText = teamFiles.map(read).join('\n');
for (const { l, m } of where(/`result\.([A-Za-z]+)/g)) {
  if (!teamText.includes('result.' + m[1])) report(findings, l, `\`result.${m[1]}\` is not named in the admin team's documents`);
}

// 5. Report words. A report word is upper case, may run to a second word, and may go on after
// a dash: `ESCALATE — grade`, `CHANGES REQUESTED - N finding(s)`.
const notWords = new Set(['README', 'CHANGELOG', 'CLAUDE', 'AGENTS', 'CONTRIBUTING', 'API', 'NONE',
  'LICENSE', 'TODO', 'JSON', 'HTML', 'URL', 'SHA']);
const wordRe = /`([A-Z][A-Z-]{2,}(?: [A-Z]{3,})*(?: [—–-] [^`]+)?)`/g;
const norm = (w) => w.replace(/ [–-] /, ' — ');
const head = (w) => norm(w).split(' — ')[0];
const isWord = (w) => !notWords.has(head(w)) && !/[._/]/.test(head(w));
const wordsIn = (text) => [...text.matchAll(wordRe)].map((m) => m[1]).filter(isWord);
const agentWords = new Map();
for (const f of agentFiles) agentWords.set(path.basename(f, '.md'), new Set(wordsIn(read(f)).map(norm)));
const teamWords = new Set(wordsIn(teamText).map(norm));
const matches = (a, b) => a === b || a.startsWith(b + ' ') || b.startsWith(a + ' ') || head(a) === b || head(b) === a;
const known = [...teamWords].concat(...[...agentWords.values()].map((s) => [...s]));
const skillWords = new Set();
for (const { l, m } of where(wordRe)) {
  if (!isWord(m[1])) continue;
  const w = norm(m[1]);
  skillWords.add(w);
  if (!known.some((k) => matches(w, k))) report(findings, l, `report word \`${m[1]}\` is not one any agent brief or team document reports`);
}
// Warnings: words a spawned agent reports that the skill never names.
const spawned = new Set([...skillText.matchAll(/`([a-z][a-z-]+)`/g)].map((m) => m[1]).filter((n) => agentWords.has(n)));
for (const a of [...spawned].sort()) {
  for (const w of agentWords.get(a)) {
    if (![...skillWords].some((s) => matches(w, s))) warnings.push(`agents/${a}.md reports \`${w}\`, which the skill never names`);
  }
}

for (const w of warnings) console.log('warning: ' + w);
for (const f of findings) console.log(f);
console.log(findings.length ? `FAIL: ${findings.length} finding(s)` :
  `OK: ${skillFiles.length} skill file(s); ${actions.size} actions, ${sendable.size} events, ${statuses.size} statuses checked`);
process.exit(findings.length ? 1 : 0);

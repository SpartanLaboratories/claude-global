#!/usr/bin/env node
// The mark of a board being updated (plan/RULES.md §3, "Live updates"; GUIDANCE.md §11, "A board being updated"): while a template, or a template
// or convention change, is applied to an issue board or a tracking board, its live indicator reads "LIVE · updating", and its run's live updates are
// held until the update is done. This script sets and clears the mark, wip.updating { since }, under the boards' short lock (lib.js lockTree()),
// through a rename (lib.js atomicWrite()), and embeds the board, so the open page reads the mark from its sidecar at its next poll.
//   node updating.js <folder> --on [--at <time>] [--root <repo>] [--json]    set the mark (since: --at, else now); set again, it keeps its since
//   node updating.js <folder> --off [--root <repo>] [--json]                 clear it; a board with no mark is left as it is
// <folder> the board's folder (docs/plans/[<parent>/]<issue>-<slug>, from the repository root; or absolute), a view copy's too.
// Exit 0 done (or nothing to do), 1 failed (every file put back), 2 refused (a bad argument, no board).
"use strict";
const fs = require("fs"), path = require("path");
const lib = require("./lib.js");
const USAGE = "usage: node updating.js <folder> (--on [--at <time>] | --off) [--root <repo>] [--json]";

function setMark(plan, on, at) {
  const w = plan.wip && typeof plan.wip === "object" ? plan.wip : (plan.wip = {});
  if (on) {
    if (w.updating && typeof w.updating === "object" && w.updating.since) return false;
    w.updating = { since: at };
    return true;
  }
  if (!("updating" in w)) return false;
  delete w.updating;
  return true;
}

function main() {
  const args = process.argv.slice(2);
  require(path.join(__dirname, "..", "..", "system", "scripts", "cliargs.js")).strict(args, { usage: USAGE, valued: ["at", "root"], flags: ["on", "off", "json"], max: 1 });
  const given = args.find((a, i) => !a.startsWith("--") && !["--at", "--root"].includes(args[i - 1]));
  const on = lib.flag(args, "on"), off = lib.flag(args, "off"), json = lib.flag(args, "json");
  const S = { updating: null, board: given || null, mark: null, error: null };
  const say = code => { if (json) console.log(JSON.stringify(S)); else console.log(`updating: ${S.updating}${S.board ? ` · ${S.board}` : ""}${S.mark ? ` · ${S.mark}` : ""}${S.error ? `\n${S.error}` : ""}`); process.exit(code); };
  if (!given || on === off) { console.error(USAGE); process.exit(2); }
  let at = lib.opt(args, "at", null);
  if (at != null) { if (isNaN(Date.parse(at))) { S.updating = "refused"; S.error = `--at ${at} is not a time`; say(2); } at = new Date(at).toISOString().replace(/\.\d+Z$/, "Z"); }
  else at = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const base = lib.opt(args, "root", null), dir = path.resolve(base || process.cwd(), given), planFile = path.join(dir, "plan.json");
  if (!fs.existsSync(planFile)) { S.updating = "refused"; S.error = `${given} holds no plan.json`; say(2); }
  const root = lib.treeRoot(dir) || base || null;
  try { if (root) lib.lockTree(root, "updating.js"); } catch (e) { S.updating = "failed"; S.error = e.message; say(1); }
  const text = fs.readFileSync(planFile, "utf8"), eol = /\r\n/.test(text) ? "\r\n" : "\n"; let plan;
  try { plan = JSON.parse(text); } catch (e) { S.updating = "failed"; S.error = `plan.json does not parse: ${e.message}`; say(1); }
  if (!setMark(plan, on, at)) { S.updating = "unchanged"; S.mark = on ? `marked since ${plan.wip.updating.since}` : "no mark"; say(0); }
  const files = ["plan.json", "plan.js", "dashboard.html"].map(f => path.join(dir, f)), snap = files.map(f => [f, fs.existsSync(f) ? fs.readFileSync(f) : null]);
  try {
    lib.atomicWrite(planFile, (JSON.stringify(plan, null, 2) + "\n").replace(/\n/g, eol));
    require("./embed.js").embed(dir);
  } catch (e) {
    for (const [f, b] of snap) { if (b === null) fs.rmSync(f, { force: true }); else lib.atomicWrite(f, b); }
    S.updating = "failed"; S.error = `${e.message}: every file put back as it was`; say(1);
  }
  S.updating = on ? "on" : "off"; S.mark = on ? `marked since ${at}` : "cleared"; say(0);
}
if (require.main === module) main();
module.exports = { setMark };

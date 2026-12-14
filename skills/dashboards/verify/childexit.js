// The exit of a child process a case spawned, kept wherever the child did not answer as the case expects, so that no case fails with no
// recorded exit code (a child that ends silently, an access violation among them, is told apart from one that answered otherwise).
//   exitOf(r)                 a spawnSync result's exit in words: "exit 3221225477 (0xC0000005), no output", "exit 1, 4 line(s) of output", with
//                             its signal, its spawn error and the end of its stderr where it has them
//   withExit(detail, r, ok)   a case's detail, with "child: <exitOf(r)>" added when ok is false
//   install(cp)               wraps cp.spawnSync for the whole run of verify-templates.js (every case file it loads shares the module): each
//                             node child that ends abnormally (no exit code, an exit code above 255 or below 0, a signal or a spawn error)
//                             is kept with its script's name and its exit, for take()
//   take()                    the abnormal ends kept since the last take(), each "<script>: <exitOf(r)>", and clears them
"use strict";
const path = require("path");

function exitOf(r) {
  if (!r) return "no child was run";
  const st = r.status, out = String(r.stdout || ""), err = String(r.stderr || ""), parts = [];
  parts.push(st == null ? "no exit code" : `exit ${st}${st > 255 || st < 0 ? ` (0x${(st >>> 0).toString(16).toUpperCase().padStart(8, "0")})` : ""}`);
  if (r.signal) parts.push(`signal ${r.signal}`);
  if (r.error) parts.push(`spawn error ${r.error.code || r.error.message}`);
  const n = out.split(/\r?\n/).filter(l => l.trim()).length;
  parts.push(n ? `${n} line${n === 1 ? "" : "s"} of output` : "no output");
  if (err.trim()) parts.push(`stderr ends: ${err.trim().split(/\r?\n/).slice(-2).join(" / ").slice(0, 200)}`);
  return parts.join(", ");
}
const withExit = (detail, r, ok) => ok ? detail : [detail, `child: ${exitOf(r)}`].filter(x => x != null && x !== "").join(" · ");

const abnormal = r => !!r && (r.status == null || r.status > 255 || r.status < 0 || !!r.signal || !!r.error);
let kept = [];
function install(cp) {
  if (!cp || typeof cp.spawnSync !== "function" || cp.spawnSync.keepsChildEnds) return;
  const orig = cp.spawnSync;
  cp.spawnSync = function spawnSyncKept(cmd, args, opts) {
    const r = orig.apply(this, arguments);
    try {
      const isNode = cmd === process.execPath || /(^|[\\/])node(\.exe)?$/i.test(String(cmd));
      if (isNode && abnormal(r)) { const a = Array.isArray(args) ? args : [], js = a.find(x => /\.js$/i.test(String(x))); kept.push(`${js ? path.basename(String(js)) : "node"}: ${exitOf(r)}`); }
    } catch (e) { /* keeping it never fails the child's result */ }
    return r;
  };
  cp.spawnSync.keepsChildEnds = true;
}
function take() { const k = kept; kept = []; return k; }

module.exports = { exitOf, withExit, install, take, abnormal };

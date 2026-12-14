// The work boards' sound on this machine (GUIDANCE.md §6, "Sound"; plan/RULES.md §3, "Sound").
// The clips: board.js --live and org-board.js call ensure(<checkout>) for every tree whose live view they write. It copies the clips
// templates/sounds/sounds.json lists into the checkout's git-ignored docs/plans/.live/sounds/, where a live board opened from that checkout
// reads them, writing only a clip that is missing or differs and removing an MP3 there that the list no longer names. Written only where
// docs/plans/.live/ is git-ignored (mdcopy.js liveWritable()): a clip is never committed to a repository. Returns { wrote: [file],
// removed: [file] } or { skipped: <why> }. missingNames(<repos>) gives each repository that has no name clip in the list, { repo, file,
// text }, so the caller names the clip to make.
// The module: the sound code of the three work-board templates has one source, templates/sounds/board-sound.js.
//   node plan/scripts/sounds.js --templates [--check]
// writes that source into templates/work/dashboard.html, board.html and org-board.html in place of their copy (the text from the module's
// heading to its return line), and prints each template written; --check writes nothing, and exits 1 naming each template whose copy
// differs. verify/cases-sound.js fails a template whose copy differs, so the copies cannot drift.
"use strict";
const fs = require("fs"), path = require("path");

const SRC = path.resolve(__dirname, "..", "..", "templates", "sounds");
const MODULE = path.join(SRC, "board-sound.js"), WORK = path.resolve(__dirname, "..", "..", "templates", "work");
const TEMPLATES = ["dashboard.html", "board.html", "org-board.html"];
const MOD_START = "/* ---------- Sound (GUIDANCE.md §6, \"Sound\"; plan/RULES.md §3, \"Sound\") ----------", MOD_END = "return {mount,announce,said,on}; })();";
/* the clips the list names, each { file, kind, key, text } */
function clips() {
  const m = JSON.parse(fs.readFileSync(path.join(SRC, "sounds.json"), "utf8"));
  return (m.files || []).filter(f => f && typeof f.file === "string" && /^[a-z0-9-]+\.mp3$/.test(f.file));
}
/* a repository's name clip as the boards ask for it ("owner/WebTools" -> repo-webtools.mp3, "WebTools"), or null */
function nameClip(repo) {
  const name = String(repo || "").split("/").pop().trim(), slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return slug ? { file: `repo-${slug}.mp3`, text: name } : null;
}
/* each of the repositories with no name clip in the list, { repo, file, text } */
function missingNames(repos) {
  const have = new Set(clips().filter(f => f.kind === "repository").map(f => f.file)), seen = new Set();
  return (repos || []).map(r => [r, nameClip(r)]).filter(([, n]) => n && !have.has(n.file) && !seen.has(n.file) && seen.add(n.file)).map(([r, n]) => ({ repo: String(r), ...n }));
}
function ensure(root) {
  if (!fs.existsSync(path.join(root, "docs", "plans"))) return { skipped: "no docs/plans/ in this checkout" };
  if (!require("./mdcopy.js").liveWritable(root)) return { skipped: "docs/plans/.live/ is not git-ignored in this checkout: no clips copied" };
  const dir = path.join(root, "docs", "plans", ".live", "sounds"), list = clips(), names = new Set(list.map(f => f.file)), wrote = [], removed = [];
  fs.mkdirSync(dir, { recursive: true });
  list.forEach(f => {
    const from = path.join(SRC, f.file), to = path.join(dir, f.file);
    if (!fs.existsSync(from)) return;
    const a = fs.readFileSync(from);
    if (fs.existsSync(to) && fs.statSync(to).size === a.length && fs.readFileSync(to).equals(a)) return;
    const tmp = to + ".tmp-" + process.pid; fs.writeFileSync(tmp, a); fs.renameSync(tmp, to); wrote.push(f.file);
  });
  fs.readdirSync(dir).filter(n => /\.mp3$/i.test(n) && !names.has(n)).forEach(n => { try { fs.unlinkSync(path.join(dir, n)); removed.push(n); } catch (e) { /* a clip in use is left for the next run */ } });
  return { wrote, removed };
}
/* the module's source, and a page's copy of it (null where the page carries none) */
const moduleSource = () => fs.readFileSync(MODULE, "utf8").replace(/\r\n/g, "\n").replace(/\n$/, "");
function moduleOf(html) { const a = html.indexOf(MOD_START); if (a < 0) return null; const b = html.indexOf(MOD_END, a); return b < 0 ? null : html.slice(a, b + MOD_END.length); }
/* each template, whether its copy is the source's ({ file, same, wrote }); write: the source put in place of a copy that differs */
function syncTemplates(o = {}) {
  const src = moduleSource();
  if (!src.startsWith(MOD_START) || !src.endsWith(MOD_END)) throw new Error(`${MODULE} does not run from the module's heading to its return line`);
  return TEMPLATES.map(t => {
    const file = path.join(WORK, t), h = fs.readFileSync(file, "utf8"), m = moduleOf(h);
    if (m == null) throw new Error(`${t} carries no sound module (from its heading to its return line)`);
    if (m === src) return { file: t, same: true, wrote: false };
    if (!o.write) return { file: t, same: false, wrote: false };
    const a = h.indexOf(MOD_START), out = h.slice(0, a) + src + h.slice(a + m.length), tmp = file + ".tmp-" + process.pid;
    fs.writeFileSync(tmp, out); fs.renameSync(tmp, file); return { file: t, same: false, wrote: true };
  });
}
module.exports = { ensure, clips, nameClip, missingNames, moduleSource, moduleOf, syncTemplates, SRC, MODULE, TEMPLATES, MOD_START, MOD_END };

if (require.main === module) {
  const args = process.argv.slice(2), usage = "usage: node plan/scripts/sounds.js --templates [--check]";
  if (!args.includes("--templates") || args.some(a => !["--templates", "--check"].includes(a))) { console.error(usage); process.exit(2); }
  try {
    const check = args.includes("--check"), r = syncTemplates({ write: !check });
    r.forEach(x => console.log(`${x.same ? "same   " : x.wrote ? "written" : "DIFFERS"} templates/work/${x.file}`));
    process.exit(check && r.some(x => !x.same) ? 1 : 0);
  } catch (e) { console.error(`sounds.js: ${e.message}`); process.exit(1); }
}

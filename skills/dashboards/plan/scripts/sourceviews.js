// The plan's forms in an issue board's Source Tab (plan/RULES.md §1, "The Source Tab"; the boards vocabulary's "Source Tab" and "Plan document
// views"). Not a command: embed.js and apply-event.js call viewsBlock() at every embed of a board, and write what it returns into the board's
// second data block, <script type="application/json" id="plandoc">, beside the plan block.
//
// An issue board (never a tracking board: its decision document is its architecture) carries its plan.md rendered in up to three forms, each a
// sub-Tab of its Source Tab before the data view ("Data"): the plan as it stands ("Plan"), the annotated plan and the redline, the latter two
// drawn by plandoc.js renderForms() as the rendered copy of the live view draws them, a form with nothing to show left out. They are rendered
// from the committed plan.md, its replaced versions under superseded/ and plan.json, as the folder holds them at the embed, and committed with
// the board, so every reader of the board has them. Everything they show is elided of private repository names (privaterefs.js); with no list of
// them to be read, no form is carried and the Source Tab shows the data view and a link to plan.md. A closed board is not brought up: its block is
// kept as it closed. Above BLOCK_LIMIT the annotated plan and the redline are left out and the plain form kept, and the block says why.
//
//   viewsBlock(data, dir, had[, limit])  the block's JSON text for the board of folder dir with data plan.json; had, the block the page holds now
//                                (limit, the size above which only the plain form is carried, BLOCK_LIMIT unless given, for the
//                                tests; { text, note }: note says why a form is not carried, or null)
//   EMPTY                        the block's text when no form is carried
//   PLAIN_PREFIX                 the plain form's id prefix (pdv-p-): its headings' GitHub anchors, so no id meets one of the board's own
"use strict";
const fs = require("fs"), path = require("path");
const PR = require(path.resolve(__dirname, "..", "..", "system", "scripts", "privaterefs.js"));

const EMPTY = "{}", PLAIN_PREFIX = "pdv-p-";
const BLOCK_LIMIT = 6 * 1024 * 1024;
/* "<" written as its escape, so no text of the plan ends the block early; JSON.parse reads it back unchanged */
const blockText = o => JSON.stringify(o).replace(/</g, "\\u003c");

/* the plain form: the plan rendered as the copy renders it (mdcopy.js render()), its ids and its links to them prefixed */
function plainForm(md, link) {
  const html = require("./mdcopy.js").render(md, link)
    .replace(/(<h[1-6] id=")([^"]*)(")/g, (m, a, id, z) => a + PLAIN_PREFIX + id + z)
    .replace(/(<a [^>]*href=")#([^"]*)(")/g, (m, a, id, z) => a + "#" + PLAIN_PREFIX + id + z);
  return `<div class="pdv pdv-form pdv-plain" id="pdv-plain" role="tabpanel" aria-labelledby="pdv-tab-plain" tabindex="-1" hidden><div class="paper pdv-doc">\n${html}\n</div></div>`;
}

function viewsBlock(data, dir, had, limit) {
  const LIMIT = limit || BLOCK_LIMIT;
  const none = note => ({ text: EMPTY, note });
  if (!data || typeof data !== "object" || data.kind === "tracking") return none(null);
  /* a closed board is kept as it closed (the boards' "Closed work boards" rule) */
  if (require("./levels.js").boardClosed(data)) return { text: had != null && String(had).trim() ? String(had).trim() : EMPTY, note: null };
  const src = path.join(dir, "plan.md");
  let raw; try { raw = fs.readFileSync(src, "utf8"); } catch (e) { return none(null); }
  let privates; try { privates = PR.privatesOf(); }
  catch (e) { return none(`no list of private repositories could be read (${String(e.message || e).split(/\r?\n/)[0]}): the plan's forms are not carried, and the Source Tab links plan.md`); }
  const el = s => PR.elidePrivate(s, privates).text;
  const D = require("./plandoc.js"), rep = D.latestReplaced(dir);
  let oldMd = null; if (rep) { try { oldMd = fs.readFileSync(rep.file, "utf8"); } catch (e) { oldMd = null; } }
  /* the board stands beside plan.md: a relative link resolves from it as from the plan; the replaced version's from superseded/ (R-138) */
  const ext = u => !u || /^[a-z][a-z0-9+.-]*:/i.test(u) || u.startsWith("#") || u.startsWith("/");
  const link = u => u, oldLink = u => (ext(u) ? u : path.posix.normalize("superseded/" + u));
  const md = el(raw), forms = [{ form: "plain", label: "Plan", html: plainForm(md, link) }];
  let F = null, note = null;
  try { F = D.renderForms({ md, oldMd, oldName: rep && "superseded/" + rep.name, oldHref: rep && "superseded/" + rep.name, older: rep ? rep.older : 0, plan: data, link, oldLink, privates, docName: "plan.md" }); }
  catch (e) { note = `the annotated plan and the redline could not be drawn (${String(e.message || e).split(/\r?\n/)[0]}): the plain form alone is carried`; }
  if (F) F.tabs.slice(1).forEach((t, i) => forms.push({ form: t.form, label: t.label, html: F.fragments[i] }));
  let text = blockText({ v: 1, doc: "plan.md", forms });
  if (Buffer.byteLength(text, "utf8") > LIMIT && forms.length > 1) {
    const mb = n => (n / 1048576).toFixed(1);
    note = `the annotated plan and the redline are not carried: with them the board's forms would be ${mb(Buffer.byteLength(text, "utf8"))} MB, over their limit of ${mb(LIMIT)} MB`;
    text = blockText({ v: 1, doc: "plan.md", forms: forms.slice(0, 1), note });
  }
  return { text, note };
}

module.exports = { viewsBlock, plainForm, EMPTY, PLAIN_PREFIX, BLOCK_LIMIT };

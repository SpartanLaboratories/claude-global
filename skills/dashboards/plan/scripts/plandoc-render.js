// The plan document views' fragments (plan/RULES.md §1, "The Markdown copies"; the boards vocabulary's "Plan document views"): the
// annotated plan and the redline of an issue board's plan.md, each one HTML fragment apart from any page wrapper, its styles scoped under
// one container (.pdv) and its ids prefixed (pdv-a- the annotated plan, pdv-r- the redline), so the rendered copy in the local live view
// (plandoc.js) and any later host wrap the same fragment. Not a command. Reads nothing from disk and runs nothing: plandoc.js hands it the
// texts.
//   blocks(md)                         the document's top-level blocks: headings (GitHub's anchors), fenced code, tables, lists, quotes, paragraphs
//   annotated({ md, plan, docName, link, privates })   the annotated plan: { html, rail, counts } or null when no decided statement has an answer
//   redline({ md, oldMd, oldName, older, link, oldLink, privates })   the redline against the replaced plan: { html, counts } or null with no old text
//   wordDiff(a, b, link)               one block's inline Markdown marked word by word, its formatting kept: { html, kept }
"use strict";
const { render } = require("./mdcopy.js");

const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/* GitHub's heading anchors, as mdcopy.js and lib.js mdHeadings() compute them */
const slugText = t => String(t).split(/(`+[^`]*`+)/).map((x, i) => i % 2 ? x : x.replace(/<[^>]+>/g, "")).join("");
const slugOf = (t, seen) => { let s = slugText(t).toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "").replace(/ /g, "-");
  const base = s; if (seen[base] != null) { seen[base]++; s = base + "-" + seen[base]; } else seen[base] = 0; return s; };

/* ---------- Inline Markdown, small: code spans, links (their text), bold, emphasis, strike-through; for the board's own texts ---------- */
function inl(t, link) {
  const keep = [];
  let s = String(t == null ? "" : t).replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (m, f, c) => { keep.push(`<code>${esc(c.replace(/^ (.*) $/, "$1"))}</code>`); return `\u0000${keep.length - 1}\u0000`; });
  s = esc(s);
  s = s.replace(/!?\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt, u) => { const h = link ? link(u.replace(/&amp;/g, "&")) : null; return h ? `<a href="${esc(h)}"${/^https?:/i.test(h) ? ' target="_blank" rel="noopener"' : ""}>${txt}</a>` : txt; });
  s = s.replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (m, a, b) => `<strong>${a || b}</strong>`).replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, "$1<em>$2</em>").replace(/~~([^~]+)~~/g, "<s>$1</s>");
  return s.replace(/\u0000(\d+)\u0000/g, (m, i) => keep[+i]);
}
/* a rendered chunk: mdcopy.js render(), its strike-through as <s> (the forms keep <del> for struck text alone) */
const md2html = (md, link) => render(md, link).replace(/<(\/?)del>/g, "<$1s>");

/* ---------- Blocks ---------- */
const LIST = /^( *)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const HEAD = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
function blocks(md) {
  const L = String(md == null ? "" : md).replace(/\r\n/g, "\n").replace(/\t/g, "    ").split("\n"), out = [], seen = {};
  let i = 0;
  while (i < L.length) {
    const l = L[i];
    if (!l.trim()) { i++; continue; }
    const f = FENCE.exec(l);
    if (f) { const b = [l], close = new RegExp(`^ {0,3}${f[1][0] === "`" ? "`" : "~"}{${f[1].length},}\\s*$`); i++;
      while (i < L.length && !close.test(L[i])) b.push(L[i++]); if (i < L.length) b.push(L[i++]); out.push({ kind: "code", md: b.join("\n") }); continue; }
    const h = HEAD.exec(l);
    if (h) { out.push({ kind: "h", level: h[1].length, text: h[2], id: slugOf(h[2], seen), md: l }); i++; continue; }
    const b = []; while (i < L.length && L[i].trim() && !HEAD.test(L[i]) && !FENCE.test(L[i])) b.push(L[i++]);
    const kind = b[0].includes("|") && b[1] && /^\s*\|?\s*:?-/.test(b[1]) ? "table" : LIST.test(b[0]) ? "list" : /^ {0,3}>/.test(b[0]) ? "quote" : "p";
    const prev = out[out.length - 1];
    /* a list's items apart by blank lines, and an indented run under a list item or a paragraph, stay one block */
    if (prev && ((kind === "list" && prev.kind === "list") || (/^\s{2,}\S/.test(b[0]) && (prev.kind === "list" || prev.kind === "p")))) prev.md += "\n\n" + b.join("\n");
    else out.push({ kind, md: b.join("\n") });
  }
  let sec = null, n = 0;
  out.forEach(c => { if (c.kind === "h") sec = c.id; c.sec = sec;
    const m = c.kind !== "h" && c.kind !== "code" && /^(?:[-*+]\s+)?\*\*([^*]+)\*\*/.exec(c.md); if (m) { c.lead = m[1].replace(/[.:]\s*$/, ""); c.anchor = "lead-" + (++n); } });
  return out;
}
/* a block's text for matching: no formatting, link texts without their targets, one space */
const norm = s => String(s).replace(/[`*_>#|]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim().toLowerCase();
const bag = s => { const m = new Map(); (String(s).match(/\S+/g) || []).forEach(w => m.set(w, (m.get(w) || 0) + 1)); return m; };
/* how alike two texts are, their words as bags (Dice); cheap, for pairing an old block with a new one */
function alike(a, b) { const A = bag(a), B = bag(b); let both = 0, na = 0, nb = 0; A.forEach((k, w) => { na += k; both += Math.min(k, B.get(w) || 0); }); B.forEach(k => { nb += k; }); return na + nb ? 2 * both / (na + nb) : 1; }

/* the longest common subsequence's edit script: [["=", a, b] | ["-", a] | ["+", null, b]]; null when too large to compute */
const LCS_CELLS = 4e6;
function diffSeq(A, B, eq) {
  eq = eq || ((a, b) => a === b);
  const n = A.length, m = B.length; if ((n + 1) * (m + 1) > LCS_CELLS) return null;
  const W = m + 1, T = new Uint32Array((n + 1) * W);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) T[i * W + j] = eq(A[i], B[j]) ? T[(i + 1) * W + j + 1] + 1 : Math.max(T[(i + 1) * W + j], T[i * W + j + 1]);
  const ops = []; let i = 0, j = 0;
  while (i < n && j < m) { if (eq(A[i], B[j])) { ops.push(["=", A[i], B[j]]); i++; j++; } else if (T[(i + 1) * W + j] >= T[i * W + j + 1]) ops.push(["-", A[i++]]); else ops.push(["+", null, B[j++]]); }
  while (i < n) ops.push(["-", A[i++]]); while (j < m) ops.push(["+", null, B[j++]]);
  return ops;
}

/* ---------- One block's inline Markdown, word by word, its formatting kept ---------- */
/* code spans, links and autolinks held whole (a placeholder with no space), then words; each word's emphasis read from the markers at its
   edges, so a bold run across several words stays bold in every word drawn */
const MARK = /^((?:\*\*|__|~~|\*|_)*)([\s\S]*?)((?:\*\*|__|~~|\*|_)*)([.,;:!?)\]'"’”…]*)$/;
const STYLE = { "**": "strong", "__": "strong", "*": "em", "_": "em", "~~": "s" };
function words(text) {
  const held = [];
  const masked = String(text == null ? "" : text).replace(/(`+)([\s\S]*?[^`])\1(?!`)|!?\[[^\]]*\]\([^)\s]+(?:\s+"[^"]*")?\)|<https?:\/\/[^\s>]+>/g, m => { held.push(m); return `\u0001${held.length - 1}\u0001`; });
  const open = new Set(), out = [];
  (masked.match(/\S+/g) || []).forEach(w => {
    const m = MARK.exec(w) || ["", "", w, "", ""];
    const toggle = mk => { const k = STYLE[mk]; if (open.has(k)) open.delete(k); else open.add(k); };
    (m[1].match(/\*\*|__|~~|\*|_/g) || []).forEach(toggle);
    const style = [...open].sort();
    (m[3].match(/\*\*|__|~~|\*|_/g) || []).forEach(toggle);
    const back = s => s.replace(/\u0001(\d+)\u0001/g, (x, k) => held[+k]), core = back(m[2]);
    if (core) out.push({ core, style, key: core.replace(/\]\([^)]*\)/g, "]").replace(/^<|>$/g, "") });
    /* a word's closing punctuation is a token of its own, glued to the word before it, so "reading." and "reading to 0." share "reading" */
    if (m[4]) out.push({ core: m[4], style: [...open].sort(), key: m[4], glue: !!core });
  });
  return out;
}
const tokHtml = (w, link) => inl(w.core.replace(/^<(https?:\/\/[^\s>]+)>$/, "[$1]($1)"), link);
/* tokens drawn in order, the words of one emphasis drawn inside one element, a glued token with no space before it */
function runHtml(ws, link) {
  let out = "", i = 0;
  while (i < ws.length) {
    const key = ws[i].style.join(","); let j = i, inner = "";
    while (j < ws.length && ws[j].style.join(",") === key) { inner += (j > i && !ws[j].glue ? " " : "") + tokHtml(ws[j], link); j++; }
    let h = inner; ws[i].style.forEach(t => { h = `<${t}>${h}</${t}>`; });
    out += (i > 0 && !ws[i].glue ? " " : "") + h; i = j;
  }
  return out;
}
const plainWords = (t, link) => runHtml(words(t), link);
function wordDiff(a, b, link) {
  const A = words(a), B = words(b), ops = diffSeq(A, B, (x, y) => x.key === y.key);
  if (!ops) return { html: `<del>${runHtml(A, link)}</del> <ins>${runHtml(B, link)}</ins>`, kept: 0 };
  const segs = []; let same = 0;
  ops.forEach(([t, x, y]) => { if (t === "=") same++; const w = t === "-" ? x : y, last = segs[segs.length - 1]; if (last && last.t === t) last.ws.push(w); else segs.push({ t, ws: [w] }); });
  const html = segs.map((s, k) => { const h = runHtml(s.ws, link); return (k && !s.ws[0].glue ? " " : "") + (s.t === "=" ? h : s.t === "-" ? `<del>${h}</del>` : `<ins>${h}</ins>`); }).join("");
  return { html, kept: A.length + B.length ? 2 * same / (A.length + B.length) : 1 };
}

/* a list block's items: { depth, mark, ordered, text } (a continuation line joined to its item) */
function listItems(md) {
  const items = [], indents = [];
  String(md).split("\n").forEach(l => {
    if (!l.trim()) return;
    const m = LIST.exec(l);
    if (m) { const ind = m[1].length; if (!indents.includes(ind)) indents.push(ind); items.push({ ind, mark: m[2], ordered: /\d/.test(m[2]), text: m[3].replace(/^\[( |x|X)\]\s+/, t => t.trim() === "[ ]" ? "☐ " : "☑ ") }); }
    else if (items.length) items[items.length - 1].text += " " + l.trim();
    else items.push({ ind: 0, mark: "", ordered: false, text: l.trim() });
  });
  indents.sort((x, y) => x - y);
  items.forEach(it => { it.depth = Math.min(indents.indexOf(it.ind), 3); });
  return items;
}
const markHtml = it => `<span class="mk" aria-hidden="true">${it.ordered ? esc(it.mark) : "•"}</span>`;
function listDiff(a, b, link) {
  const A = listItems(a), B = listItems(b), ops = diffSeq(A, B, (x, y) => norm(x.text) === norm(y.text));
  if (!ops) return { html: `<del class="block">${md2html(a, link)}</del><ins class="block">${md2html(b, link)}</ins>`, kept: 0 };
  const li = [], seen = { same: 0, all: 0 };
  for (let k = 0; k < ops.length; k++) {
    const [t, x, y] = ops[k];
    if (t === "=") { li.push(`<li class="d${y.depth}">${markHtml(y)}<span>${plainWords(y.text, link)}</span></li>`); seen.same += 2; seen.all += 2; continue; }
    if (t === "-" && ops[k + 1] && ops[k + 1][0] === "+" && alike(norm(x.text), norm(ops[k + 1][2].text)) >= 0.4) {
      const n = ops[k + 1][2], d = wordDiff(x.text, n.text, link); li.push(`<li class="d${n.depth}">${markHtml(n)}<span>${d.html}</span></li>`); seen.same += 2 * d.kept; seen.all += 2; k++; continue; }
    if (t === "-") { li.push(`<li class="d${x.depth}">${markHtml(x)}<del>${plainWords(x.text, link)}</del></li>`); seen.all++; }
    else { li.push(`<li class="d${y.depth}">${markHtml(y)}<ins>${plainWords(y.text, link)}</ins></li>`); seen.all++; }
  }
  return { html: `<ul class="list-diff">${li.join("")}</ul>`, kept: seen.all ? seen.same / seen.all : 1 };
}
function tableDiff(a, b, link) {
  const cells = l => { let x = l.trim(); if (x.startsWith("|")) x = x.slice(1); if (x.endsWith("|") && !x.endsWith("\\|")) x = x.slice(0, -1); return x.split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, "|")); };
  const A = a.split("\n"), B = b.split("\n"), ha = cells(A[0]), hb = cells(B[0]);
  const ops = diffSeq(A.slice(2), B.slice(2), (x, y) => norm(x) === norm(y));
  if (!ops) return { html: `<del class="block">${md2html(a, link)}</del><ins class="block">${md2html(b, link)}</ins>`, kept: 0 };
  const plain = c => plainWords(c, link); let same = 0, all = 0;
  const head = `<tr>${hb.map((c, i) => `<th>${norm(ha[i] || "") === norm(c) ? plain(c) : wordDiff(ha[i] || "", c, link).html}</th>`).join("")}</tr>`;
  const rows = [];
  for (let k = 0; k < ops.length; k++) {
    const [t, x, y] = ops[k];
    if (t === "=") { rows.push(`<tr>${cells(y).map(c => `<td>${plain(c)}</td>`).join("")}</tr>`); same += 2; all += 2; }
    else if (t === "-" && ops[k + 1] && ops[k + 1][0] === "+") { const cx = cells(x), cy = cells(ops[k + 1][2]); rows.push(`<tr class="row-edited">${cy.map((c, i) => `<td>${wordDiff(cx[i] || "", c, link).html}</td>`).join("")}</tr>`); same += 2 * alike(norm(x), norm(ops[k + 1][2])); all += 2; k++; }
    else if (t === "-") { rows.push(`<tr class="row-struck">${cells(x).map(c => `<td><del>${plain(c)}</del></td>`).join("")}</tr>`); all++; }
    else { rows.push(`<tr class="row-inserted">${cells(y).map(c => `<td><ins>${plain(c)}</ins></td>`).join("")}</tr>`); all++; }
  }
  return { html: `<div class="tbl"><table><thead>${head}</thead><tbody>${rows.join("")}</tbody></table></div>`, kept: all ? same / all : 1 };
}
function codeDiff(a, b) {
  const A = a.split("\n"), B = b.split("\n"), ops = diffSeq(A, B);
  if (!ops) return { html: `<del class="block"><pre><code>${esc(a)}</code></pre></del><ins class="block"><pre><code>${esc(b)}</code></pre></ins>`, kept: 0 };
  let same = 0;
  const lines = ops.map(([t, x, y]) => { if (t === "=") { same++; return `<span class="line"><span class="mk" aria-hidden="true"> </span>${esc(x)}</span>`; }
    return t === "-" ? `<del class="line"><span class="mk" aria-hidden="true">-</span>${esc(x)}</del>` : `<ins class="line"><span class="mk" aria-hidden="true">+</span>${esc(y)}</ins>`; });
  return { html: `<pre class="code-diff"><code>${lines.join("")}</code></pre>`, kept: A.length + B.length ? 2 * same / (A.length + B.length) : 1 };
}
const unquote = md => md.split("\n").map(l => l.replace(/^ {0,3}> ?/, "")).join(" ");

/* ---------- Shared pieces of both forms ---------- */
function headingHtml(c, P, inner) { const id = P + c.id; return `<h${c.level} id="${esc(id)}"><a class="anchor" href="#${esc(id)}" aria-label="Link to this section">#</a>${inner}</h${c.level}>`; }
function blockHtml(c, P, link) { return c.kind === "h" ? headingHtml(c, P, inl(c.text, link)) : md2html(c.md, link); }
/* how many of what a form marks stand under a heading (its subheadings included) or in a lead-in block */
function under(C, id, perIdx) {
  const start = C.findIndex(c => c.kind === "h" && c.id === id);
  if (start < 0) { const a = C.findIndex(c => c.anchor === id); return a < 0 ? 0 : perIdx(a); }
  const lvl = Math.max(C[start].level, 2); let n = 0;
  for (let k = start; k < C.length; k++) { if (k > start && C[k].kind === "h" && C[k].level <= lvl) break; n += perIdx(k); }
  return n;
}
/* the contents Panel: an entry per heading of level 1 or 2; one with subheadings or lead-ins a contents Disclosure, its subcontents opening
   in place under it, independently of the other entries */
function contentsPanel(C, P, link, countOf, what) {
  const out = []; let under3 = false;
  C.forEach(c => {
    if (c.kind === "h" && c.level <= 2) { out.push({ h: c, kids: [] }); under3 = false; }
    else if (c.kind === "h" && c.level === 3 && out.length && out[out.length - 1].h.level === 2) { out[out.length - 1].kids.push({ id: c.id, text: c.text, depth: 1 }); under3 = true; }
    else if (c.lead && out.length && out[out.length - 1].h.level === 2) out[out.length - 1].kids.push({ id: c.anchor, text: c.lead, depth: under3 ? 2 : 1 });
  });
  const badge = id => { const k = countOf(id), w = esc(k === 1 ? what[0] : what[1]); return k ? `<span class="badge" title="${k} ${w}"><span aria-hidden="true">${k}</span><span class="sr">, ${k} ${w}</span></span>` : ""; };
  const items = out.map((it, i) => it.kids.length
    ? `<li class="contents-item"><button type="button" class="contents-disclosure" aria-expanded="false" aria-controls="${P}sub-${i}" data-target="${esc(P + it.h.id)}"><span class="chev" aria-hidden="true"></span><span class="t">${inl(it.h.text, null)}</span>${badge(it.h.id)}</button>` +
      `<ol class="subcontents" id="${P}sub-${i}" hidden><li><a href="#${esc(P + it.h.id)}" data-id="${esc(P + it.h.id)}"><span class="t">Start of the section</span></a></li>` +
      it.kids.map(k => `<li class="d${k.depth}"><a href="#${esc(P + k.id)}" data-id="${esc(P + k.id)}"><span class="t">${inl(k.text, null)}</span>${badge(k.id)}</a></li>`).join("") + `</ol></li>`
    : `<li class="contents-item"><a class="contents-link" href="#${esc(P + it.h.id)}" data-id="${esc(P + it.h.id)}"><span class="chev none" aria-hidden="true"></span><span class="t">${inl(it.h.text, null)}</span>${badge(it.h.id)}</a></li>`).join("");
  return `<nav class="contents-panel" aria-labelledby="${P}contents"><h2 id="${P}contents">Contents</h2><ol class="entries">${items}</ol></nav>`;
}
/* the form's head: its one-line lede, its figures, its Legend */
const head = (lede, summary, legend, extra) => `<div class="form-head"><p class="lede">${lede}</p><p class="summary">${summary}</p>${extra || ""}<div class="legend" role="note" aria-label="Legend">${legend}</div></div>`;
const desk = (panel, body) => `<div class="desk">${panel}<div class="paper">${body}</div></div>`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : (many || one + "s")}`;

/* ---------- The annotated plan ---------- */
const KINDS = {
  "as-planned": { cls: "good", g: "✓", word: "built as planned" },
  "amended": { cls: "warning", g: "+", word: "amended" },
  "deviated": { cls: "serious", g: "≠", word: "changed course" } };
const elideIn = (privates, PR) => s => (PR && privates && typeof s === "string" ? PR.elidePrivate(s, privates).text : s);
function annotated(o) {
  const { md, plan, docName, link, PR, privates } = o, P = "pdv-a-", lk = formLink(link, P), el = elideIn(privates, PR);
  const C = blocks(md), ids = new Set(C.filter(c => c.kind === "h").map(c => c.id));
  const counts = { statements: 0, answered: 0, unanswered: 0, good: 0, warning: 0, serious: 0, atParagraph: 0, atSection: 0, unplaced: 0, departures: 0, departuresShown: 0 };
  const at = new Map(), unplaced = [];
  const hang = (k, card) => { if (!at.has(k)) at.set(k, []); at.get(k).push(card); };
  (Array.isArray(plan && plan.rows) ? plan.rows : []).forEach(row => {
    const V = (row.verdict && Array.isArray(row.verdict.statements)) ? row.verdict.statements : [], A = (row.asBuilt && Array.isArray(row.asBuilt.statements)) ? row.asBuilt.statements : [];
    const name = el(row.name || row.id || "a Row"), cards = [];
    V.forEach((v, i) => {
      counts.statements++;
      const a = A[i], kind = a && KINDS[a.state];
      if (!kind) { counts.unanswered++; return; }
      counts.answered++; counts[kind.cls]++;
      const card = { row: name, n: i + 1, decided: el(v && v.text), built: el(a.text), kind, changes: null };
      const ref = String((v && (v.ref || (v.excerpt && v.excerpt.ref))) || ""), hash = ref.indexOf("#"), file = (hash < 0 ? ref : ref.slice(0, hash)).replace(/^\.\//, ""), anchor = hash < 0 ? "" : ref.slice(hash + 1);
      if (file !== docName || !anchor || !ids.has(anchor)) { counts.unplaced++; card.why = !ref ? "it names no section" : file !== docName ? `it points at ${file || "another document"}` : `its section #${anchor} is not in this plan`; unplaced.push(card); cards.push(card); return; }
      const hIdx = C.findIndex(c => c.kind === "h" && c.id === anchor);
      const para = v.excerpt && v.excerpt.paragraph ? norm(String(v.excerpt.paragraph).split(" · ")[0].replace(/…/g, " ")).slice(0, 60).trim() : "";
      let k = hIdx;
      if (para) for (let j = hIdx + 1; j < C.length && C[j].kind !== "h"; j++) if (norm(C[j].md).includes(para)) { k = j; break; }
      card.located = k !== hIdx; if (card.located) counts.atParagraph++; else counts.atSection++;
      card.idx = k; hang(k, card); cards.push(card);
    });
    /* the Row's departures ride the Card of its first statement built otherwise than decided, else its first Card */
    const ch = (row.asBuilt && Array.isArray(row.asBuilt.changes)) ? row.asBuilt.changes.filter(x => x && x.what) : [];
    counts.departures += ch.length;
    const host = cards.find(c => c.kind.cls !== "good") || cards[0];
    if (ch.length && host) { host.changes = ch.map(x => ({ what: el(x.what), why: el(x.why), when: el(x.when) })); counts.departuresShown += ch.length; }
  });
  if (!counts.answered) return null;
  const departures = c => !c.changes ? "" : `<div class="departures"><p class="lab">Departures recorded for this Row</p><ul>${c.changes.map(x => `<li>${inl(x.what, lk)}${x.why ? `<span class="why">Why: ${inl(x.why, lk)}${x.when ? " · " + esc(x.when) : ""}</span>` : ""}</li>`).join("")}</ul></div>`;
  const where = c => c.located === false ? `<p class="loose">At its section: the paragraph the board quotes was not found.</p>` : c.why ? `<p class="loose">Not placed: ${esc(c.why)}.</p>` : "";
  const cardHtml = c => c.kind.cls === "good"
    ? `<details class="margin-card good"><summary><span class="glyph" aria-hidden="true">${c.kind.g}</span> <span class="kind">${c.kind.word}</span> · ${inl(c.row, null)} · ${c.n}</summary><p class="built">${inl(c.built, lk)}</p><p class="decided"><span class="lab">Decided</span> ${inl(c.decided, lk)}</p>${where(c)}${departures(c)}</details>`
    : `<div class="margin-card ${c.kind.cls}"><p class="card-head"><span class="glyph" aria-hidden="true">${c.kind.g}</span> <span class="kind">${c.kind.word}</span> · ${inl(c.row, null)} · ${c.n}</p><p class="built">${inl(c.built, lk)}</p><p class="decided"><span class="lab">Decided</span> ${inl(c.decided, lk)}</p>${where(c)}${departures(c)}</div>`;
  const worst = cs => cs.some(c => c.kind.cls === "serious") ? "serious" : cs.some(c => c.kind.cls === "warning") ? "warning" : null;
  const body = C.map((c, k) => { const cs = at.get(k) || [], w = worst(cs);
    return `<div${c.anchor ? ` id="${P}${c.anchor}"` : ""} class="blk${w ? " flag " + w : ""}"><div class="txt">${blockHtml(c, P, lk)}</div>${cs.length ? `<aside class="side" aria-label="What was built">${cs.map(cardHtml).join("")}</aside>` : ""}</div>`; }).join("\n");
  const changedAt = k => (at.get(k) || []).filter(c => c.kind.cls !== "good").length;
  const panel = contentsPanel(C, P, lk, id => under(C, id, changedAt), ["margin Card amended or changed course", "margin Cards amended or changed course"]);
  const lede = "The plan as a document, with a margin Card beside the paragraph each decided statement of the board points at, saying what was built for it.";
  const summary = `<b>${counts.statements}</b> decided statements: <b>${counts.answered}</b> answered (<b>${counts.good}</b> built as planned, <b>${counts.warning}</b> amended, <b>${counts.serious}</b> changed course)` +
    `${counts.unanswered ? `, <b>${counts.unanswered}</b> not answered yet` : ""}. Of the answered, <b>${counts.atParagraph}</b> stand at the paragraph the board quotes, <b>${counts.atSection}</b> at their section only` +
    `${counts.unplaced ? `, <b>${counts.unplaced}</b> not placed` : ""}. <b>${counts.departuresShown}</b> of <b>${counts.departures}</b> recorded departures shown.`;
  const extra = unplaced.length ? `<div class="unplaced"><p class="lab">Not placed in the document</p>${unplaced.map(cardHtml).join("")}</div>` : "";
  const legend = `<span class="legend-entry"><i class="sw good" aria-hidden="true">✓</i> built as planned: one folded line, opened for what was built</span>` +
    `<span class="legend-entry"><i class="sw warning" aria-hidden="true">+</i> amended: built as decided, with changes made in implementation or review</span>` +
    `<span class="legend-entry"><i class="sw serious" aria-hidden="true">≠</i> changed course: the decision itself changed, with its departures</span>` +
    `<span class="legend-entry"><i class="rule warning" aria-hidden="true"></i> a paragraph with an amended or changed-course margin Card</span>` +
    `<span class="legend-entry"><i class="sw num" aria-hidden="true">2</i> in the contents Panel: how many of those stand under the entry</span>`;
  return { html: head(lede, summary, legend, extra) + desk(panel, body), counts };
}

/* ---------- The redline ---------- */
function redline(o) {
  const { md, oldMd, oldName, oldHref, older, link, oldLink, PR, privates } = o, P = "pdv-r-", lk = formLink(link, P), olk = formLink(oldLink || link, P), el = elideIn(privates, PR);
  if (typeof oldMd !== "string") return null;
  const C = blocks(md); let O = blocks(oldMd), note = 0;
  /* the replaced version's own note at its top ("superseded by …") is left out */
  while (O.length && O[0].kind === "quote") { O.shift(); note++; }
  const keyOf = c => c.kind + "\u0000" + norm(c.md);
  C.forEach(c => { c.key = keyOf(c); }); O.forEach(c => { c.key = keyOf(c); });
  const ops = diffSeq(O, C, (a, b) => a.key === b.key) || [...O.map(x => ["-", x]), ...C.map(x => ["+", null, x])];
  const items = [];
  for (let k = 0; k < ops.length;) {
    if (ops[k][0] === "=") { items.push({ t: "=", c: ops[k][2], ni: C.indexOf(ops[k][2]) }); k++; continue; }
    const del = [], ins = []; while (k < ops.length && ops[k][0] !== "=") { if (ops[k][0] === "-") del.push(ops[k][1]); else ins.push(ops[k][2]); k++; }
    const used = new Set(), byIns = new Map();
    del.forEach(d => { let best = -1, bs = 0; ins.forEach((n, j) => { if (used.has(j) || n.kind !== d.kind) return; const s = alike(norm(d.md), norm(n.md)); if (s > bs) { bs = s; best = j; } });
      if (best >= 0 && bs >= 0.4) { used.add(best); byIns.set(best, d); } else items.push({ t: "-", o: d }); });
    ins.forEach((n, j) => items.push(byIns.has(j) ? { t: "e", o: byIns.get(j), n } : { t: "+", n }));
  }
  items.forEach(it => { if (it.n) it.ni = C.indexOf(it.n); });
  const rc = { blocks: C.length, same: 0, edited: 0, rewritten: 0, inserted: 0, struck: 0 };
  const marked = new Map(); let lastNi = 0;
  const mark = k => marked.set(k, (marked.get(k) || 0) + 1);
  let body = "", run = [];
  const plainBlk = c => `<div${c.anchor ? ` id="${P}${c.anchor}"` : ""} class="blk"><div class="txt">${blockHtml(c, P, lk)}</div></div>`;
  const flush = () => { if (!run.length) return;
    body += run.length > 3 ? `<details class="unchanged-disclosure"><summary>${run.length} unchanged blocks</summary>${run.map(plainBlk).join("")}</details>` : run.map(plainBlk).join(""); run = []; };
  items.forEach(it => {
    if (it.t === "=") { rc.same++; lastNi = it.ni; if (it.c.kind === "h") { flush(); body += plainBlk(it.c); } else run.push(it.c); return; }
    flush();
    let txt, label, heavy = false, anchor = "";
    if (it.t === "e") {
      const o2 = it.o, n = it.n; let d;
      if (n.kind === "h") d = (x => ({ html: headingHtml(n, P, x.html), kept: x.kept }))(wordDiff(o2.text, n.text, lk));
      else if (n.kind === "table") d = tableDiff(o2.md, n.md, lk);
      else if (n.kind === "code") d = codeDiff(o2.md, n.md);
      else if (n.kind === "list") d = listDiff(o2.md, n.md, lk);
      else if (n.kind === "quote") d = (x => ({ html: `<blockquote><p>${x.html}</p></blockquote>`, kept: x.kept }))(wordDiff(unquote(o2.md), unquote(n.md), lk));
      else d = (x => ({ html: `<p>${x.html}</p>`, kept: x.kept }))(wordDiff(o2.md, n.md, lk));
      heavy = d.kept < 0.7; if (heavy) rc.rewritten++; else rc.edited++;
      txt = d.html; label = `${heavy ? "rewritten" : "edited"} · ${Math.round(d.kept * 100)}% of its words kept`; lastNi = it.ni; mark(it.ni); anchor = n.anchor || "";
    } else if (it.t === "+") { rc.inserted++; txt = `<ins class="block">${blockHtml(it.n, P, lk)}</ins>`; label = "inserted block"; lastNi = it.ni; mark(it.ni); anchor = it.n.anchor || ""; }
    else { rc.struck++; txt = `<del class="block">${(it.o.kind === "h" ? `<h${it.o.level}>${inl(it.o.text, olk)}</h${it.o.level}>` : md2html(it.o.md, olk)).replace(/ id="[^"]*"/g, "")}</del>`; label = "struck block"; mark(lastNi); }
    body += `<div${anchor ? ` id="${P}${anchor}"` : ""} class="blk changed${heavy ? " heavy" : ""}"><div class="txt">${txt}</div><aside class="side"><span class="chg">${label}</span></aside></div>`;
  });
  flush();
  const panel = contentsPanel(C, P, lk, id => under(C, id, k => marked.get(k) || 0), ["changed block", "changed blocks"]);
  const name = el(oldName || "the replaced version");
  const lede = `The plan marked against the version it replaced, ${oldHref ? `<a href="${esc(oldHref)}">${esc(name)}</a>` : esc(name)}${older ? `, the latest of its ${older + 1} replaced versions` : ""}: inserted text in blue, underlined; struck text in grey, crossed out.`;
  const summary = rc.same === C.length && !rc.struck ? `No block changed: the plan's <b>${C.length}</b> blocks stand as they did.`
    : `Of the plan's <b>${C.length}</b> blocks, <b>${rc.same}</b> are unchanged, <b>${rc.edited}</b> edited, <b>${rc.rewritten}</b> rewritten (under 70% of their words kept) and <b>${rc.inserted}</b> inserted; <b>${rc.struck}</b> ${rc.struck === 1 ? "block" : "blocks"} of the replaced version ${rc.struck === 1 ? "is" : "are"} struck. Link targets are left out of the marking${note ? ", and so is the replaced version's own note at its top" : ""}.`;
  const legend = `<span class="legend-entry"><ins>inserted text</ins>: the new wording, blue and underlined</span>` +
    `<span class="legend-entry"><del>struck text</del>: the wording it replaced, grey and crossed out</span>` +
    `<span class="legend-entry"><i class="rule changed" aria-hidden="true"></i> a block edited, inserted or struck; doubled where rewritten</span>` +
    `<span class="legend-entry"><i class="sw fold" aria-hidden="true">▸</i> an unchanged-blocks Disclosure: a run of unchanged blocks, opened in place</span>` +
    `<span class="legend-entry"><i class="sw num" aria-hidden="true">2</i> in the contents Panel: the changed blocks under the entry</span>`;
  return { html: head(lede, summary, legend) + desk(panel, body), counts: Object.assign(rc, { note }) };
}

/* a form's links: one to a place in the document goes to the form's own copy of that place */
function formLink(link, P) { return u => (typeof u === "string" && u.startsWith("#") && u.length > 1 ? "#" + P + u.slice(1) : link ? link(u) : u); }

module.exports = { blocks, norm, alike, diffSeq, words, wordDiff, listItems, listDiff, tableDiff, codeDiff, contentsPanel, annotated, redline, inl, slugOf, KINDS, LCS_CELLS };

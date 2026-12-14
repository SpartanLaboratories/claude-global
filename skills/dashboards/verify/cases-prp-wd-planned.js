// The drawn style of a planned element in a guarantee card, on the system and the supersystem templates (GUIDANCE.md §1, "Line and fill
// encodings": dashed means planned; system/RULES.md §5, the Guarantees' legend promising a planned Row dashed): a planned card, row (its cells)
// and item is faded (opacity .6) and dashed in --muted, a colour that stands at least 3:1 against the card's surface in either theme, where the
// hairline does not; a built one is neither. Run by verify-templates.js (it passes its helpers in), or on its own: node
// verify/cases-prp-wd-planned.js [--out <dir>]. Two parts: a static one, run anywhere, which reads the template's CSS and applies its rules by
// selector to the elements a card holds (the cascade by specificity and order; rules inside an @media block are left out), and a browser one,
// which reads the computed style of the fixture's elements on pages laid from each template, light and dark, and the Guarantees' legend
// naming "dashed, faded" only where a planned element is. With no browser the browser part says so and counts nothing as passed. The pages
// are written to <out>/wd-templates/ for the user's own look. The same for a planned Row of the supersystem template's roll-up (system/RULES.md
// §3: a planned part's Row is dashed): its cells faded and their top border dashed in --muted at the cell's own width, so the narrow layout's
// borderless cells draw none; a built Row's top border stays the solid hairline. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");

module.exports = function casesPrpWdPlanned(X) {
  X = X || {};
  const SKILL = path.resolve(__dirname, ".."), sk = n => path.join(SKILL, ...n.split("/")), groups = [];
  const NEEDS_BROWSER = X.NEEDS_BROWSER || "needs a browser: not run (verify-templates.js --browser runs it)";
  const dumpDom = typeof X.dumpDom === "function" ? X.dumpDom : () => null;
  const out = path.join(X.out || fs.mkdtempSync(path.join(os.tmpdir(), "wd-planned-")), "wd-templates");
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const rd = f => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n"), js = x => JSON.stringify(x);
  const wr = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; };
  const FX = JSON.parse(rd(sk("verify/prp/wd-templates/planned.json"))), RX = JSON.parse(rd(sk("verify/prp/wd-templates/rollup.json")));

  /* ---------- the CSS: rules, selectors, specificity, the cascade ---------- */
  const cssOf = h => [...h.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
  /* the top-level rules in order, each {sel, body}; an @-block is left out whole, save one whose prelude holds media, whose rules stand in place */
  function rules(css, media) {
    const r = []; let i = 0;
    while (i < css.length) {
      const o = css.indexOf("{", i); if (o < 0) break;
      const pre = css.slice(i, o).trim();
      if (pre.startsWith("@")) { let d = 1, j = o + 1; while (j < css.length && d) { if (css[j] === "{") d++; else if (css[j] === "}") d--; j++; } if (media && pre.includes(media)) r.push(...rules(css.slice(o + 1, j - 1))); i = j; continue; }
      const c = css.indexOf("}", o); if (c < 0) break;
      r.push({ sel: pre, body: css.slice(o + 1, c) }); i = c + 1;
    }
    return r;
  }
  const splitTop = (s, ch) => { const p = []; let d = 0, cur = ""; for (const x of s) { if (x === "(" || x === "[") d++; if (x === ")" || x === "]") d--; if (x === ch && !d) { p.push(cur); cur = ""; } else cur += x; } p.push(cur); return p.map(x => x.trim()).filter(Boolean); };
  /* a compound selector: tag, classes, ids, attributes, :is() and :not(); any other pseudo makes it match nothing here */
  function compound(s) {
    const c = { tag: null, cls: [], ids: [], attrs: [], is: [], not: [], unknown: false }; let i = 0;
    const word = () => { const m = /^[\w-]+/.exec(s.slice(i)); i += m ? m[0].length : 0; return m ? m[0] : ""; };
    const paren = () => { let d = 0, j = i; for (; j < s.length; j++) { if (s[j] === "(") d++; else if (s[j] === ")") { d--; if (!d) break; } } const inner = s.slice(i + 1, j); i = j + 1; return inner; };
    if (s[0] === "*") i = 1; else if (/^[\w]/.test(s)) c.tag = word().toLowerCase();
    while (i < s.length) {
      const ch = s[i];
      if (ch === ".") { i++; c.cls.push(word()); }
      else if (ch === "#") { i++; c.ids.push(word()); }
      else if (ch === "[") { const j = s.indexOf("]", i); if (j < 0) { c.unknown = true; break; } const m =/^\[([\w-]+)(?:="?([^"\]]*)"?)?\]$/.exec(s.slice(i, j + 1)); c.attrs.push(m ? { n: m[1], v: m[2] } : { n: "\u0000" }); i = j + 1; }
      else if (ch === ":") { i++; const name = word(); if (s[i] === "(") { const inner = paren(); if (name === "is") c.is.push(splitTop(inner, ",").map(parse)); else if (name === "not") c.not.push(splitTop(inner, ",").map(parse)); else c.unknown = true; } else c.unknown = true; }
      else { c.unknown = true; i++; }
    }
    return c;
  }
  /* a complex selector: compounds right to left, each with the combinator to its left (" " or ">") */
  function parse(sel) {
    const parts = [], toks = splitTop(sel.replace(/\s*>\s*/g, " > ").replace(/\s+/g, " ").trim(), " "); let comb = null;
    for (const t of toks) { if (t === ">") { comb = ">"; continue; } parts.push({ c: compound(t), comb: parts.length ? (comb || " ") : null }); comb = null; }
    return parts;
  }
  const spec = parts => parts.reduce((a, p) => { const c = p.c, sub = [...c.is, ...c.not].map(list => list.map(spec).reduce((m, s) => (s[0] * 1e6 + s[1] * 1e3 + s[2] > m[0] * 1e6 + m[1] * 1e3 + m[2] ? s : m), [0, 0, 0]));
    return [a[0] + c.ids.length + sub.reduce((x, s) => x + s[0], 0), a[1] + c.cls.length + c.attrs.length + sub.reduce((x, s) => x + s[1], 0), a[2] + (c.tag ? 1 : 0) + sub.reduce((x, s) => x + s[2], 0)]; }, [0, 0, 0]);
  const matchC = (c, e) => !c.unknown && (!c.tag || c.tag === e.tag) && c.cls.every(k => e.cls.includes(k)) && c.ids.every(k => e.id === k) && c.attrs.every(a => a.n in e.attrs && (a.v === undefined || e.attrs[a.n] === a.v))
    && c.is.every(list => list.some(p => p.length === 1 && matchC(p[0].c, e))) && c.not.every(list => !list.some(p => p.length === 1 && matchC(p[0].c, e)));
  /* does the selector match the last element of the path (root first)? */
  function matches(parts, pathEls) {
    const go = (pi, ei) => { if (!matchC(parts[pi].c, pathEls[ei])) return false; if (pi === 0) return true; const comb = parts[pi].comb;
      if (comb === ">") return ei > 0 && go(pi - 1, ei - 1); for (let k = ei - 1; k >= 0; k--) if (go(pi - 1, k)) return true; return false; };
    const rev = parts.slice(); return go(rev.length - 1, pathEls.length - 1);
  }
  /* a declaration block expanded into the longhands these cases read */
  const STYLES = /^(none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset)$/;
  function longhands(body) {
    const o = {}, sides = ["top", "right", "bottom", "left"];
    const parts = v => { const t = splitTop(v, " "); return { style: t.find(x => STYLES.test(x)), color: t.find(x => /^(var\(|#|rgba?\(|hsla?\(|transparent$|currentColor$|color-mix\()/i.test(x)), width: t.find(x => /^(\d|\.\d)|^(thin|medium|thick)$/.test(x)) }; };
    body.split(";").map(d => d.trim()).filter(Boolean).forEach(d => { const k = d.slice(0, d.indexOf(":")).trim().toLowerCase(), v = d.slice(d.indexOf(":") + 1).replace(/!important/, "").trim();
      if (k === "opacity") o.opacity = v;
      else if (k === "border") { const p = parts(v); sides.forEach(s => { o[`border-${s}-style`] = p.style || "none"; o[`border-${s}-color`] = p.color || "currentcolor"; o[`border-${s}-width`] = p.width || "medium"; }); }
      else if (/^border-(top|right|bottom|left)$/.test(k)) { const p = parts(v), s = k.slice(7); o[`border-${s}-style`] = p.style || "none"; o[`border-${s}-color`] = p.color || "currentcolor"; o[`border-${s}-width`] = p.width || "medium"; }
      else if (/^border-(top|right|bottom|left)-width$/.test(k)) o[k] = v;
      else if (k === "border-style" || k === "border-color") { const t = splitTop(v, " "), f = [t[0], t[1] || t[0], t[2] || t[0], t[3] || t[1] || t[0]]; sides.forEach((s, i) => { o[`border-${s}-${k.slice(7)}`] = f[i]; }); }
      else if (/^border-(top|right|bottom|left)-(style|color)$/.test(k)) o[k] = v;
      else if (k === "outline") { const p = parts(v); o["outline-style"] = p.style || "none"; o["outline-color"] = p.color || "currentcolor"; }
      else if (k === "outline-style" || k === "outline-color") o[k] = v; });
    return o;
  }
  /* the computed longhands of the last element of a path, by the cascade (specificity, then order) */
  function computed(R, pathEls) {
    const won = {};
    R.forEach((r, order) => splitTop(r.sel, ",").forEach(sel => { const p = parse(sel); if (!matches(p, pathEls)) return; const s = spec(p), w = s[0] * 1e6 + s[1] * 1e3 + s[2];
      Object.entries(longhands(r.body)).forEach(([k, v]) => { if (!won[k] || won[k].w < w || (won[k].w === w && won[k].order <= order)) won[k] = { v, w, order, sel }; }); }));
    return Object.fromEntries(Object.entries(won).map(([k, x]) => [k, x.v]));
  }
  const E = (tag, cls, attrs) => ({ tag, cls: cls || [], attrs: attrs || {}, id: null });
  const CARD = (planned, part) => [E("html"), E("body"), E("div", ["page"]), E("section", ["guarantees"]), E("div", ["guarantee-cards"]), E("div", ["guarantee-card"].concat(planned ? ["planned"] : []), part ? { "data-part": "x" } : {})];
  const SHAPES = {
    card: p => CARD(p, p),
    row: p => CARD(false).concat([E("table", ["gtbl"]), E("tbody"), E("tr", p ? ["planned"] : [], p ? { "data-part": "x" } : {})]),
    cell: p => CARD(false).concat([E("table", ["gtbl"]), E("tbody"), E("tr", p ? ["planned"] : [], p ? { "data-part": "x" } : {}), E("td")]),
    item: p => CARD(false).concat([E("ul"), E("li", p ? ["planned"] : [], p ? { "data-part": "x" } : {})]),
    badge: p => CARD(false).concat([E("ul"), E("li"), E("span", ["badge"].concat(p ? ["planned"] : []))])
  };
  const faded = v => v != null && Math.abs(parseFloat(v) - 0.6) < 1e-9;
  const opaque = v => v == null || parseFloat(v) === 1;
  const dashedMuted = (o, side) => o[`border-${side}-style`] === "dashed" && o[`border-${side}-color`] === "var(--muted)";
  const anyDash = o => Object.entries(o).some(([k, v]) => /-style$/.test(k) && v === "dashed");
  const allSides = o => ["top", "right", "bottom", "left"].every(s => dashedMuted(o, s));
  const outlineMuted = o => o["outline-style"] === "dashed" && o["outline-color"] === "var(--muted)";

  /* ---------- colours: the theme tokens and their contrast ---------- */
  const block = (css, re) => { const m = re.exec(css); return m ? m[1] : ""; };
  const token = (b, n) => { const m = new RegExp(`--${n}:\\s*([^;}]+)`).exec(b); return m ? m[1].trim() : null; };
  const rgba = v => { if (!v) return null; let m = /^#([0-9a-f]{6})$/i.exec(v); if (m) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)).concat(1);
    m = /^rgba?\(([^)]+)\)$/i.exec(v); if (m) { const p = m[1].split(",").map(x => parseFloat(x)); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; } return null; };
  const over = (fg, bg) => [0, 1, 2].map(i => fg[i] * fg[3] + bg[i] * (1 - fg[3]));
  const lum = c => { const f = x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const contrast = (fg, bg) => { const a = lum(over(fg, bg)), b = lum(bg); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };

  /* ---------- 1. the static part ---------- */
  Object.entries(FX.templates).forEach(([k, T]) => guard(`the ${k} template: a planned element in a guarantee card is faded and dashed in --muted by its CSS; a built one is neither (static)`, c => {
    const h = rd(sk(T.file)), raw = [...h.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join("\n"), R = rules(cssOf(h)), g = s => computed(R, SHAPES[s](true)), b = s => computed(R, SHAPES[s](false));
    const card = g("card"), row = g("row"), cell = g("cell"), item = g("item"), badge = g("badge");
    c.push([`${k}: a planned guarantee card is faded (opacity .6) and its border dashed in --muted on every side`, faded(card.opacity) && allSides(card), js(card)]);
    c.push([`${k}: a planned row is faded and each of its cells' top border is dashed in --muted`, faded(row.opacity) && dashedMuted(cell, "top"), js({ row, cell })]);
    c.push([`${k}: a planned item is faded and outlined dashed in --muted`, faded(item.opacity) && (outlineMuted(item) || allSides(item)), js(item)]);
    c.push([`${k}: a planned badge in a guarantee card is faded and dashed in --muted`, faded(badge.opacity) && allSides(badge) && !outlineMuted(badge), js(badge)]);
    const built = { card: b("card"), row: b("row"), cell: b("cell"), item: b("item"), badge: b("badge") };
    c.push([`${k}: a built card, row, cell, item and badge are neither faded nor dashed`, Object.values(built).every(o => opaque(o.opacity) && !anyDash(o) && o["outline-style"] !== "dashed"), js(built)]);
    const hairDash = R.filter(r => /\.planned/.test(r.sel) && /guarantee|gtbl/.test(r.sel) && /border-top-style:\s*dashed/.test(r.body) && !/var\(--muted\)/.test(r.body));
    c.push([`${k}: no rule dashes a planned guarantee row in the hairline's colour (a dash with no colour of its own)`, !hairDash.length, hairDash.map(r => r.sel).join(" | ") || "none"]);
    const themed = R.filter(r => /data-theme|prefers-color-scheme/.test(r.sel) && /guarantee|planned/.test(r.sel));
    c.push([`${k}: the rules are the same in both themes (no theme-only rule for a planned guarantee element); only the tokens change`, !themed.length, themed.map(r => r.sel).join(" | ") || "none"]);
    const light = block(raw, /:root\{([^}]*)\}/), darkPref = block(raw, /prefers-color-scheme:dark\)\{:root:not\(\[data-theme="light"\]\)\{([^}]*)\}/), dark = block(raw, /:root\[data-theme="dark"\]\{([^}]*)\}/);
    const L = { muted: rgba(token(light, "muted")), surface: rgba(token(light, "surface")), hair: rgba(token(light, "hair")) }, D = { muted: rgba(token(dark, "muted")), surface: rgba(token(dark, "surface")), hair: rgba(token(dark, "hair")) };
    const ok = [L, D].every(t => t.muted && t.surface && t.hair), r = ok ? { light: contrast(L.muted, L.surface), dark: contrast(D.muted, D.surface), hairLight: contrast(L.hair, L.surface), hairDark: contrast(D.hair, D.surface) } : null;
    c.push([`${k}: the dash's colour, --muted, stands at least 3:1 against the card's surface in light and in dark; the hairline does not reach 1.5:1 in either`, !!r && r.light >= 3 && r.dark >= 3 && r.hairLight < 1.5 && r.hairDark < 1.5, r ? Object.entries(r).map(([n, v]) => `${n} ${v.toFixed(2)}:1`).join(", ") : "tokens not found"]);
    c.push([`${k}: dark's --muted is the same under the system setting and under the chosen theme`, !!token(dark, "muted") && token(dark, "muted") === token(darkPref, "muted"), js([token(darkPref, "muted"), token(dark, "muted")])]);
  }));

  /* the roll-up's Rows: a cell of a part Row or a module Row, planned or built, under its host */
  const ROWS = [["part-rows", "part-row", "part"], ["module-rows", "module-row", "module"]];
  const rollCell = (table, row, planned) => [E("html"), E("body"), Object.assign(E("div"), { id: "slot-s65" }), E("div", ["rollup-scroll"]), E("table", [table]), E("tbody"), E("tr", [row].concat(planned ? ["planned"] : [])), E("td")];
  guard("the supersystem template's roll-up: a planned part Row's and module Row's cells are faded and their top border dashed in --muted; a built Row's are neither (static)", c => {
    const css = cssOf(rd(sk(RX.file))), R = rules(css), N = rules(css, RX.narrow);
    ROWS.forEach(([t, r, n]) => {
      const p = computed(R, rollCell(t, r, true)), b = computed(R, rollCell(t, r, false)), pn = computed(N, rollCell(t, r, true));
      c.push([`a planned ${n} Row's cell is faded (opacity .6) and its top border dashed in --muted, at the cell's own 1px`, faded(p.opacity) && dashedMuted(p, "top") && p["border-top-width"] === "1px", js(p)]);
      c.push([`a built ${n} Row's cell is neither faded nor dashed: its top border is the solid hairline`, opaque(b.opacity) && !anyDash(b) && b["border-top-style"] === "solid" && b["border-top-color"] === "var(--hair)", js(b)]);
      c.push([`under 760 px a planned ${n} Row's cell draws no top border (each Row is a Card there)`, pn["border-top-width"] === "0", js(pn)]);
    });
    const hairDash = R.filter(r => /\.planned/.test(r.sel) && /part-row|module-row/.test(r.sel) && /border-top-style:\s*dashed/.test(r.body) && !/var\(--muted\)/.test(r.body));
    c.push(["no rule dashes a planned Row's cells in the hairline's colour (a dash with no colour of its own)", !hairDash.length, hairDash.map(r => r.sel).join(" | ") || "none"]);
  });

  /* ---------- 2. the pages and the browser part ---------- */
  const PROBE = `<script>window.addEventListener("load",()=>setTimeout(()=>{ const r={}, ids=${js(FX.ids.planned.concat(FX.ids.built))};
  ids.forEach(id=>{ const e=document.getElementById(id); if(!e) return; const s=getComputedStyle(e); r[id]={op:s.opacity,bts:s.borderTopStyle,btc:s.borderTopColor,bls:s.borderLeftStyle,blc:s.borderLeftColor,os:s.outlineStyle,oc:s.outlineColor,planned:e.classList.contains("planned")}; });
  const tok=n=>{ const i=document.createElement("i"); i.style.color="var(--"+n+")"; document.body.appendChild(i); const v=getComputedStyle(i).color; i.remove(); return v; };
  r.muted=tok("muted"); r.hair=tok("hair"); const k=document.getElementById("guarantees-key"); r.legend=k?k.textContent:"";
  document.body.dataset.wd=JSON.stringify(r); },700));</script>`;
  /* a page of the template with the fixture's cards at the head of its Guarantees; built: every data-part in the Guarantees taken out */
  function page(k, T, theme, built) {
    let h = rd(sk(T.file));
    if (T.dsl) h = h.replace(new RegExp(T.dsl.find, "m"), T.dsl.line);
    h = h.replace('<div class="guarantee-cards">', '<div class="guarantee-cards">\n    ' + FX.cards.split("{part}").join(T.part));
    if (built) { const a = h.indexOf('<section class="guarantees"'), b = h.indexOf("</section>", a); h = h.slice(0, a) + h.slice(a, b).replace(/ data-part="[^"]*"/g, "") + h.slice(b); }
    if (theme) h = h.replace('<html lang="en">', `<html lang="en" data-theme="${theme}">`);
    return h;
  }
  guard("the pages laid for the browser part and the user's look (<out>/wd-templates/)", c => {
    Object.entries(FX.templates).forEach(([k, T]) => {
      const h = page(k, T, null, false), dslOk = !T.dsl || new RegExp(T.dsl.find, "m").test(rd(sk(T.file)));
      c.push([`${k}: the fixture's cards are laid in its Guarantees${T.dsl ? ", and its planned DSL component written out of its comment" : ""}`, h.includes('id="wd-card"') && dslOk, dslOk ? "laid" : "the template's planned DSL component was not found"]);
      wr(path.join(out, `${k}.html`), h);
      ["light", "dark"].forEach(t => wr(path.join(out, `${k}-${t}.html`), page(k, T, t, false).replace("</body>", PROBE + "</body>")));
      wr(path.join(out, `${k}-built.html`), page(k, T, "light", true).replace("</body>", PROBE + "</body>"));
    });
  });
  const unq = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const readWd = f => { const d = dumpDom(f, "", "1400,1000", 6000); if (d == null) return null; const m = /data-wd="([^"]*)"/.exec(d); try { return m ? JSON.parse(unq(m[1])) : {}; } catch (e) { return {}; } };
  Object.keys(FX.templates).forEach(k => guard(`the ${k} template in a browser: the computed style of a planned and a built element, light and dark, and the legend`, c => {
    ["light", "dark"].forEach(t => {
      const r = readWd(path.join(out, `${k}-${t}.html`)), name = `${k}, ${t}`;
      if (r == null) { ["a planned card, row (its cells) and item: opacity 0.6, dashed in --muted's computed colour, not the hairline's", "a built card, row and item: opacity 1, no dash", "the Guarantees' legend names \"dashed, faded\""].forEach(n => c.push([`${name}: ${n}`, false, NEEDS_BROWSER])); return; }
      const P = FX.ids.planned.map(id => [id, r[id]]), B = FX.ids.built.map(id => [id, r[id]]);
      const dashOf = (id, x) => id === "wd-item" ? x.os === "dashed" && x.oc === r.muted : id === "wd-cell" ? x.bts === "dashed" && x.btc === r.muted : id === "wd-row" ? true : x.bts === "dashed" && x.btc === r.muted && x.bls === "dashed";
      c.push([`${name}: a planned card, row (its cells) and item: opacity 0.6, dashed in --muted's computed colour, not the hairline's`, P.every(([id, x]) => !!x && x.planned && (id === "wd-cell" || x.op === "0.6") && dashOf(id, x)) && r.muted !== r.hair, js({ muted: r.muted, hair: r.hair, planned: Object.fromEntries(P) })]);
      c.push([`${name}: a built card, row and item: opacity 1, no dash`, B.every(([, x]) => !!x && !x.planned && x.op === "1" && x.bts !== "dashed" && x.bls !== "dashed" && x.os !== "dashed"), js(Object.fromEntries(B))]);
      c.push([`${name}: the Guarantees' legend names "dashed, faded"`, /dashed, faded/.test(r.legend || ""), (r.legend || "").slice(0, 200)]);
    });
    const r = readWd(path.join(out, `${k}-built.html`));
    c.push([`${k}, no planned element in the Guarantees: the legend has no "dashed, faded" entry`, r == null ? false : !/dashed, faded/.test(r.legend || ""), r == null ? NEEDS_BROWSER : (r.legend || "").slice(0, 200)]);
  }));

  /* the roll-up in a browser: the fixture's Rows appended to its host once loaded, the computed style of their cells read at once */
  const RIDS = RX.ids.planned.concat(RX.ids.built);
  const RPROBE = `<script>window.addEventListener("load",()=>setTimeout(()=>{ const r={}, host=document.getElementById("slot-s65"); r.host=!!host;
  if(host){ const d=document.createElement("div"); d.innerHTML=${js(RX.rows)}; host.appendChild(d);
    ${js(RIDS)}.forEach(id=>{ const e=document.getElementById(id); if(!e) return; const s=getComputedStyle(e); r[id]={op:s.opacity,bts:s.borderTopStyle,btc:s.borderTopColor,btw:s.borderTopWidth}; }); }
  const tok=n=>{ const i=document.createElement("i"); i.style.color="var(--"+n+")"; document.body.appendChild(i); const v=getComputedStyle(i).color; i.remove(); return v; };
  r.muted=tok("muted"); r.hair=tok("hair"); document.body.dataset.wdr=JSON.stringify(r); },700));</script>`;
  const rollPage = theme => { let h = rd(sk(RX.file)); if (theme) h = h.replace('<html lang="en">', `<html lang="en" data-theme="${theme}">`); return h.replace("</body>", RPROBE + "</body>"); };
  const readWdr = (f, size) => { const d = dumpDom(f, "", size, 6000); if (d == null) return null; const m = /data-wdr="([^"]*)"/.exec(d); try { return m ? JSON.parse(unq(m[1])) : {}; } catch (e) { return {}; } };
  guard("the supersystem template's roll-up in a browser: the computed style of a planned and a built Row's cell, light, dark and narrow", c => {
    const pages = { light: wr(path.join(out, "supersystem-rollup-light.html"), rollPage("light")), dark: wr(path.join(out, "supersystem-rollup-dark.html"), rollPage("dark")) };
    ["light", "dark"].forEach(t => {
      const r = readWdr(pages[t], "1400,1000"), names = [`${t}: a planned Row's cells: opacity 0.6, top border 1px dashed in --muted's computed colour, not the hairline's`, `${t}: a built Row's cells: opacity 1, top border the solid hairline`];
      if (r == null) { names.forEach(n => c.push([n, false, NEEDS_BROWSER])); return; }
      const P = RX.ids.planned.map(id => [id, r[id]]), B = RX.ids.built.map(id => [id, r[id]]);
      c.push([names[0], !!r.host && r.muted !== r.hair && P.every(([, x]) => !!x && x.op === "0.6" && x.bts === "dashed" && x.btc === r.muted && x.btw === "1px"), js({ muted: r.muted, hair: r.hair, planned: Object.fromEntries(P) })]);
      c.push([names[1], !!r.host && B.every(([, x]) => !!x && x.op === "1" && x.bts === "solid" && x.btc === r.hair), js(Object.fromEntries(B))]);
    });
    const r = readWdr(pages.light, "700,1000"), n = "narrow (700 px): a planned Row's cells draw no top border";
    c.push([n, r == null ? false : !!r.host && RX.ids.planned.every(id => !!r[id] && r[id].btw === "0px"), r == null ? NEEDS_BROWSER : js(Object.fromEntries(RX.ids.planned.map(id => [id, r[id]])))]);
  });
  return groups;
};

if (require.main === module) {
  /* a private scratch of its own (verify/scratch.js); an explicit --out keeps the pages where it says */
  const args = process.argv.slice(2), i = args.indexOf("--out"), SCR = require("./scratch.js").open("cases-prp-wd-planned");
  const out = path.resolve(i >= 0 && args[i + 1] ? args[i + 1] : SCR.out), NB = "needs a browser: not run (verify-templates.js --browser runs it)";
  let bad = 0, skipped = 0;
  module.exports({ out, NEEDS_BROWSER: NB }).forEach(([what, cases]) => { const nr = cases.filter(x => x[2] === NB), run = cases.filter(x => !nr.includes(x)), b = run.filter(x => !x[1]); bad += b.length; skipped += nr.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${run.length - b.length}/${run.length} cases${nr.length ? ` · not run without a browser: ${nr.length}` : ""}`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  console.log(`pages: ${path.join(out, "wd-templates")}${skipped ? ` · ${skipped} case(s) need a browser and were not run: counted neither passed nor failed` : ""}`);
  process.exit(bad ? 1 : 0);
}

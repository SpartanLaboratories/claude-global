// A stand-in for a browser, enough to run a whole board template's script outside one (verify/cases-prp-c4-reach*.js): the template's own body
// parsed into elements, its script run in a vm context with the data embedded, timers run on demand. Not a browser: no layout (every size 0), no
// style, no network; a script element appended is never loaded. Markup is parsed as the templates write it (double or single quotes, boolean
// attributes, comments, void elements, SVG's self-closing tags); entities are kept as written in text, decoded in attributes only for &quot; &amp;
// &lt; &gt;. Selectors: groups (,), descendant and child combinators, tag, #id, .class, [attr], [attr="v"], :scope, :not(<compound>).
"use strict";
const vm = require("vm");

const VOID = new Set(["br", "img", "input", "hr", "meta", "link", "area", "base", "col", "source", "wbr"]);
const decode = s => String(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const encAttr = s => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function makeWindow(opts) {
  opts = opts || {};
  const timers = [], errors = [];
  let activeElement = null;
  class Node {
    constructor() { this.parentNode = null; this.childNodes = []; }
    get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; }
    get nextSibling() { const p = this.parentNode; return p ? p.childNodes[p.childNodes.indexOf(this) + 1] || null : null; }
    get previousSibling() { const p = this.parentNode; return p ? p.childNodes[p.childNodes.indexOf(this) - 1] || null : null; }
    get nextElementSibling() { let n = this.nextSibling; while (n && n.nodeType !== 1) n = n.nextSibling; return n; }
    get previousElementSibling() { let n = this.previousSibling; while (n && n.nodeType !== 1) n = n.previousSibling; return n; }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  }
  class Text extends Node { constructor(t) { super(); this.nodeType = 3; this.data = String(t); } get textContent() { return this.data; } set textContent(v) { this.data = String(v); } }
  class Element extends Node {
    constructor(tag) { super(); this.nodeType = 1; this.localName = String(tag).toLowerCase(); this.attrs = new Map(); this.listeners = {}; this.style = { setProperty() {}, removeProperty() {}, cssText: "" }; this.scrollTop = 0; this.scrollLeft = 0;
      const self = this; this.dataset = new Proxy({}, { get: (o, k) => typeof k === "string" ? (v => v == null ? undefined : v)(self.getAttribute("data-" + k.replace(/[A-Z]/g, c => "-" + c.toLowerCase()))) : undefined,
        set: (o, k, v) => { self.setAttribute("data-" + String(k).replace(/[A-Z]/g, c => "-" + c.toLowerCase()), v); return true; }, deleteProperty: (o, k) => { self.removeAttribute("data-" + String(k).replace(/[A-Z]/g, c => "-" + c.toLowerCase())); return true; },
        has: (o, k) => self.hasAttribute("data-" + String(k).replace(/[A-Z]/g, c => "-" + c.toLowerCase())) });
      const cl = () => (self.getAttribute("class") || "").split(/\s+/).filter(Boolean), put = a => self.setAttribute("class", a.join(" "));
      this.classList = { contains: c => cl().includes(c), add: (...cs) => { const a = cl(); cs.forEach(c => { if (!a.includes(c)) a.push(c); }); put(a); }, remove: (...cs) => put(cl().filter(c => !cs.includes(c))),
        toggle: (c, on) => { const has = cl().includes(c), want = on === undefined ? !has : !!on; if (want && !has) put([...cl(), c]); if (!want && has) put(cl().filter(x => x !== c)); return want; }, get length() { return cl().length; } }; }
    get tagName() { return this.localName.toUpperCase(); }
    get nodeName() { return this.tagName; }
    get id() { return this.getAttribute("id") || ""; } set id(v) { this.setAttribute("id", v); }
    get className() { return this.getAttribute("class") || ""; } set className(v) { this.setAttribute("class", v); }
    get hidden() { return this.hasAttribute("hidden"); } set hidden(v) { if (v) this.setAttribute("hidden", ""); else this.removeAttribute("hidden"); }
    get title() { return this.getAttribute("title") || ""; } set title(v) { this.setAttribute("title", v); }
    get href() { return this.getAttribute("href") || ""; }
    get tabIndex() { const t = this.getAttribute("tabindex"); return t == null ? (["a", "button", "input", "select", "textarea"].includes(this.localName) ? 0 : -1) : Number(t); } set tabIndex(v) { this.setAttribute("tabindex", String(v)); }
    get type() { return this.getAttribute("type") || ""; } set type(v) { this.setAttribute("type", v); }
    get src() { return this.getAttribute("src") || ""; } set src(v) { this.setAttribute("src", v); }
    get children() { return this.childNodes.filter(n => n.nodeType === 1); }
    get firstElementChild() { return this.children[0] || null; }
    get lastElementChild() { const c = this.children; return c[c.length - 1] || null; }
    get firstChild() { return this.childNodes[0] || null; }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    hasAttribute(k) { return this.attrs.has(k); }
    removeAttribute(k) { this.attrs.delete(k); }
    toggleAttribute(k, on) { const want = on === undefined ? !this.hasAttribute(k) : !!on; if (want) this.setAttribute(k, ""); else this.removeAttribute(k); return want; }
    appendChild(c) { if (c.nodeType === 11) { [...c.childNodes].forEach(x => this.appendChild(x)); return c; } if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.childNodes.push(c); return c; }
    append(...cs) { cs.forEach(c => this.appendChild(typeof c === "string" ? new Text(c) : c)); }
    prepend(c) { return this.insertBefore(c, this.childNodes[0] || null); }
    insertBefore(c, ref) { if (!ref) return this.appendChild(c); if (c.parentNode) c.parentNode.removeChild(c); const i = this.childNodes.indexOf(ref); if (i < 0) throw new Error("insertBefore: not a child"); c.parentNode = this; this.childNodes.splice(i, 0, c); return c; }
    removeChild(c) { const i = this.childNodes.indexOf(c); if (i >= 0) this.childNodes.splice(i, 1); c.parentNode = null; if (activeElement && (activeElement === c || c.contains && c.contains(activeElement))) activeElement = null; return c; }
    contains(n) { for (let x = n; x; x = x.parentNode) if (x === this) return true; return false; }
    get textContent() { return this.childNodes.map(n => n.textContent).join(""); }
    set textContent(v) { this.childNodes.forEach(n => { n.parentNode = null; }); this.childNodes = []; if (activeElement && !this.ownerDocumentContains(activeElement)) activeElement = null; if (String(v)) this.appendChild(new Text(v)); }
    ownerDocumentContains(n) { return doc.documentElement.contains(n); }
    get innerHTML() { return this.childNodes.map(serialize).join(""); }
    set innerHTML(v) { this.childNodes.forEach(n => { n.parentNode = null; }); this.childNodes = []; parseInto(this, String(v)); if (activeElement && !doc.documentElement.contains(activeElement)) activeElement = null; }
    get outerHTML() { return serialize(this); }
    insertAdjacentHTML(pos, html) { const box = new Element("template"); parseInto(box, String(html)); const kids = [...box.childNodes];
      if (pos === "beforeend") kids.forEach(k => this.appendChild(k)); else if (pos === "afterbegin") { const first = this.childNodes[0] || null; kids.forEach(k => this.insertBefore(k, first)); }
      else if (pos === "beforebegin") kids.forEach(k => this.parentNode.insertBefore(k, this)); else if (pos === "afterend") { const nx = this.nextSibling; kids.forEach(k => this.parentNode.insertBefore(k, nx)); } else throw new Error("insertAdjacentHTML " + pos); }
    querySelectorAll(s) { const out = []; const walk = n => n.children.forEach(c => { if (matches(c, s, this)) out.push(c); walk(c); }); walk(this); return out; }
    querySelector(s) { return this.querySelectorAll(s)[0] || null; }
    matches(s) { return matches(this, s, null); }
    closest(s) { for (let e = this; e && e.nodeType === 1; e = e.parentNode) if (matches(e, s, null)) return e; return null; }
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
    removeEventListener(t, f) { this.listeners[t] = (this.listeners[t] || []).filter(x => x !== f); }
    dispatchEvent(ev) { return dispatch(this, ev); }
    /* a pointer's click: the element focused first where a browser focuses it (a Tab stop, a Button, a link), then the click */
    click() { if (this.hasAttribute("tabindex") || ["button", "a", "input", "select", "textarea"].includes(this.localName)) this.focus(); dispatch(this, new Event("click", { bubbles: true })); }
    focus() { const was = activeElement; activeElement = this; if (was !== this) dispatch(this, new Event("focusin", { bubbles: true })); }
    blur() { if (activeElement === this) activeElement = null; }
    scrollIntoView() {} getBoundingClientRect() { return { x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 }; } getBBox() { return { x: 0, y: 0, width: 0, height: 0 }; }
    get offsetWidth() { return 0; } get offsetHeight() { return 0; } get clientWidth() { return opts.width || 0; } get clientHeight() { return 0; } get offsetLeft() { return 0; } get offsetTop() { return 0; } get scrollHeight() { return 0; }
  }
  class Fragment extends Element { constructor() { super("#fragment"); this.nodeType = 11; } }
  class Event { constructor(type, o) { this.type = type; this.bubbles = !!(o && o.bubbles); this.defaultPrevented = false; this.stopped = false; Object.assign(this, o || {}); } preventDefault() { this.defaultPrevented = true; } stopPropagation() { this.stopped = true; } }
  function dispatch(target, ev) { ev.target = target; for (let n = target; n; n = n.parentNode) { ev.currentTarget = n; (n.listeners && n.listeners[ev.type] || []).slice().forEach(f => { try { f.call(n, ev); } catch (e) { errors.push(e); } }); if (!ev.bubbles || ev.stopped) break; }
    if (ev.bubbles && !ev.stopped) (win.listeners[ev.type] || []).slice().forEach(f => { try { f(ev); } catch (e) { errors.push(e); } }); return !ev.defaultPrevented; }
  /* ---------- markup ---------- */
  function parseInto(root, html) {
    const TOK = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|[^<]+|</g;
    let cur = root, m; TOK.lastIndex = 0;
    while ((m = TOK.exec(html))) {
      const t = m[0];
      if (t.startsWith("<!--")) continue;
      if (m[1]) { const name = m[1].toLowerCase(); for (let e = cur; e && e !== root.parentNode; e = e.parentNode) { if (e.localName === name) { cur = e.parentNode || root; break; } if (e === root) break; } continue; }
      if (m[2]) { const el = new Element(m[2]); const A = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g; let a; while ((a = A.exec(m[3] || ""))) el.attrs.set(a[1], decode(a[2] != null ? a[2] : a[3] != null ? a[3] : a[4] != null ? a[4] : ""));
        cur.appendChild(el); if (!m[4] && !VOID.has(el.localName)) { if (["script", "style", "textarea", "title"].includes(el.localName)) { const end = html.toLowerCase().indexOf(`</${el.localName}`, TOK.lastIndex); const body = html.slice(TOK.lastIndex, end < 0 ? html.length : end); if (body) el.appendChild(new Text(body)); TOK.lastIndex = end < 0 ? html.length : html.indexOf(">", end) + 1; } else cur = el; } continue; }
      cur.appendChild(new Text(t));
    }
  }
  function serialize(n) { if (n.nodeType === 3) return n.data; const a = [...n.attrs].map(([k, v]) => v === "" && k === "hidden" ? ` ${k}` : ` ${k}="${encAttr(v)}"`).join("");
    if (VOID.has(n.localName)) return `<${n.localName}${a}>`; return `<${n.localName}${a}>${n.childNodes.map(serialize).join("")}</${n.localName}>`; }
  /* ---------- selectors ---------- */
  const splitTop = (s, ch) => { const out = []; let d = 0, q = null, b = ""; for (const c of s) { if (q) { b += c; if (c === q) q = null; continue; } if (c === '"' || c === "'") { q = c; b += c; continue; } if (c === "(" || c === "[") d++; if (c === ")" || c === "]") d--; if (c === ch && !d) { out.push(b); b = ""; continue; } b += c; } out.push(b); return out; };
  function compound(el, c, scope) {
    let s = c.trim(); if (!s) return false;
    const R = /^(\*|[a-zA-Z][\w-]*)|#([\w-]+)|\.([\w-]+)|\[([\w:-]+)(?:([\^$*~|]?=)"?([^"\]]*)"?)?\]|:scope|:not\(([^()]*)\)|:([\w-]+)/y;
    let i = 0, ok = true;
    while (i < s.length && ok) { R.lastIndex = i; const m = R.exec(s); if (!m) throw new Error("selector not supported by the stand-in: " + c);
      i = R.lastIndex;
      if (m[1]) ok = m[1] === "*" || el.localName === m[1].toLowerCase();
      else if (m[2]) ok = el.id === m[2];
      else if (m[3]) ok = el.classList.contains(m[3]);
      else if (m[4]) { const v = el.getAttribute(m[4]); ok = v != null && (!m[5] || (m[5] === "=" ? v === m[6] : m[5] === "^=" ? v.startsWith(m[6]) : m[5] === "$=" ? v.endsWith(m[6]) : m[5] === "*=" ? v.includes(m[6]) : m[5] === "~=" ? v.split(/\s+/).includes(m[6]) : v === m[6] || v.startsWith(m[6] + "-"))); }
      else if (m[0] === ":scope") ok = el === scope;
      else if (m[7] != null) ok = !compound(el, m[7], scope);
      else if (m[8]) { if (m[8] === "first-child") ok = el.parentNode && el.parentNode.children[0] === el; else if (m[8] === "last-child") { const k = el.parentNode && el.parentNode.children; ok = k && k[k.length - 1] === el; } else if (m[8] === "focus" || m[8] === "focus-visible") ok = el === activeElement; else throw new Error("pseudo-class not supported by the stand-in: " + m[8]); }
    }
    return ok;
  }
  function matchSeq(el, parts, scope) { /* parts: [compound, comb, compound, comb, …] right to left */
    if (!compound(el, parts[parts.length - 1], scope)) return false; if (parts.length === 1) return true;
    const comb = parts[parts.length - 2], rest = parts.slice(0, -2);
    if (comb === ">") return !!el.parentNode && el.parentNode.nodeType === 1 && matchSeq(el.parentNode, rest, scope);
    for (let p = el.parentNode; p && p.nodeType === 1; p = p.parentNode) if (matchSeq(p, rest, scope)) return true; return false; }
  function tokens(sel) { const out = []; let b = "", d = 0, q = null; const push = () => { if (b.trim()) out.push(b.trim()); b = ""; };
    for (const c of sel.trim()) { if (q) { b += c; if (c === q) q = null; continue; } if (c === '"' || c === "'") { q = c; b += c; continue; } if (c === "(" || c === "[") d++; if (c === ")" || c === "]") d--;
      if (!d && c === ">") { push(); out.push(">"); continue; } if (!d && /\s/.test(c)) { push(); if (out.length && out[out.length - 1] !== ">" && out[out.length - 1] !== " ") out.push(" "); continue; } b += c; }
    push(); const clean = []; out.forEach(t => { if (t === " " && (clean[clean.length - 1] === ">" )) return; if (t === ">" && clean[clean.length - 1] === " ") clean.pop(); clean.push(t); }); if (clean[clean.length - 1] === " ") clean.pop(); return clean; }
  function matches(el, sel, scope) { return splitTop(sel, ",").some(g => { const t = tokens(g); if (t[0] === ">") t.unshift(":scope"); return matchSeq(el, t, scope); }); }
  /* ---------- the window ---------- */
  const doc = { nodeType: 9, listeners: {}, createElement: t => new Element(t), createElementNS: (ns, t) => new Element(t), createTextNode: t => new Text(t), createDocumentFragment: () => new Fragment(),
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }, removeEventListener() {}, baseURI: opts.url || "https://example.invalid/board/index.html", currentScript: null };
  const html = new Element("html"); html.parentNode = doc; doc.childNodes = [html]; doc.documentElement = html; doc.children = [html];
  doc.querySelectorAll = s => (matches(html, s, null) ? [html] : []).concat(html.querySelectorAll(s)); doc.querySelector = s => doc.querySelectorAll(s)[0] || null;
  doc.getElementById = id => doc.querySelector("#" + id);
  Object.defineProperty(doc, "activeElement", { get: () => activeElement || doc.body });
  const win = { listeners: {}, addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }, removeEventListener() {}, dispatchEvent(ev) { (this.listeners[ev.type] || []).forEach(f => f(ev)); return true; } };
  const store = new Map();
  Object.assign(win, { document: doc, window: win, self: win, Event, CustomEvent: Event, Node, Element, HTMLElement: Element,
    location: { protocol: (opts.url || "https:").split(":")[0] + ":", hostname: "example.invalid", hash: opts.hash || "", href: opts.url || "https://example.invalid/board/index.html", pathname: "/board/index.html", search: "" },
    history: { replaceState() {}, pushState() {} }, navigator: { userAgent: "stand-in", clipboard: null },
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    matchMedia: q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {} }),
    getComputedStyle: () => ({ display: "block", columnGap: "14px", getPropertyValue: () => "" }),
    setTimeout: (f, ms) => { timers.push(f); return timers.length; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: f => { timers.push(f); return timers.length; },
    CSS: { escape: s => String(s).replace(/(["\\\]\[#.:])/g, "\\$1") }, console: { log() {}, warn() {}, error: e => errors.push(e) }, scrollX: 0, scrollY: 0, scrollTo() {}, innerWidth: opts.width || 1440,
    URL, URLSearchParams, JSON, Math, Date, Map, Set, Proxy, Promise, Symbol, Number, String, Array, Object, RegExp, Error, TypeError, encodeURI, encodeURIComponent, decodeURIComponent, parseInt, parseFloat, isNaN, isFinite, Intl });
  return { win, doc, Element, errors, timers, flush(max) { let n = 0; while (timers.length && n < (max || 200)) { const f = timers.shift(); n++; try { f(); } catch (e) { errors.push(e); } } return n; },
    parseInto, focused: () => activeElement };
}

/* A template run whole with its data: { win, doc, errors, flush, ctx }. html: the template's text; block: its data block's id; data: the JSON text */
function runTemplate(templateHtml, block, data, opts) {
  const W = makeWindow(opts);
  let h = templateHtml;
  if (block && data != null) { const open = `<script type="application/json" id="${block}">`, a = h.indexOf(open), b = h.indexOf("</script>", a + open.length); h = h.slice(0, a + open.length) + "\n" + String(data).replace(/<\/script/gi, "<\\/script").trim() + "\n" + h.slice(b); }
  const head = (/<head>([\s\S]*?)<\/head>/.exec(h) || [, ""])[1], body = (/<body[^>]*>([\s\S]*)<\/body>/.exec(h) || [, ""])[1];
  const hd = W.doc.createElement("head"), bd = W.doc.createElement("body"); W.doc.documentElement.appendChild(hd); W.doc.documentElement.appendChild(bd); W.doc.head = hd; W.doc.body = bd;
  const scripts = [];
  W.parseInto(bd, body.replace(/<script(?![^>]*type="application\/json")[^>]*>[\s\S]*?<\/script>/g, m => { scripts.push(m.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, "")); return ""; }));
  const ctx = vm.createContext(W.win);
  scripts.forEach((s, i) => { try { vm.runInContext(s, ctx, { filename: `template-script-${i + 1}` }); } catch (e) { W.errors.push(e); } });
  return Object.assign(W, { ctx, run: code => vm.runInContext(code, ctx) });
}
module.exports = { makeWindow, runTemplate };

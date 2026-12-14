// The cases of the work boards' sound (GUIDANCE.md §6, "Sound"; plan/RULES.md §3, "Sound"; dated 68), run by verify-templates.js (it
// passes its helpers in), or on its own with no browser: node verify/cases-sound.js [--out <dir>].
// The issue and tracking board, the repository work board and the org work board carry one sound module, its one source
// templates/sounds/board-sound.js written into each word for word (plan/scripts/sounds.js --templates): what a run completed between two
// of its states (a step left for any step but a halt, an escalation or a cancellation, spoken as the repository's name clip, "has completed
// <step>." and "Now starting <step>." for the step it moved to, the last left out as the run lands; else its last stage done, a plan or
// architecture stage by its id, any other the generic clip), the Resolution clips on the route that re-plans first, a clip missing skipped, a
// completion announced once across the boards of one machine (claimed in localStorage), nothing before the board settles, nothing while the
// sound is off or before the page's first click, and the switch put in the topbar, on until turned off. The clips' words (SOUND_SAY)
// are the transcripts of templates/sounds/sounds.json, every clip there but the repositories' name clips, whose words are their names,
// and plan/scripts/sounds.js copies them into a checkout's docs/plans/.live/sounds/ and nowhere a commit reads. The module runs here in a vm against a small stand-in for the page, so nothing
// needs a browser; hearing it is the user's browser check. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), vm = require("vm");

const MOD_START = "/* ---------- Sound (GUIDANCE.md §6, \"Sound\"; plan/RULES.md §3, \"Sound\") ----------", MOD_END = "return {mount,announce,said,on}; })();";

module.exports = function casesSound(X) {
  const { sk, out } = X, targets = X.targets || [];
  const rd = f => fs.readFileSync(f, "utf8"), js = x => JSON.stringify(x);
  const tp = name => (targets.find(t => t.name === name) || {}).path || sk(name);
  const groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  const T = { "plan-board": rd(tp("templates/work/dashboard.html")), "work-board": rd(tp("templates/work/board.html")), "org-work-board": rd(tp("templates/work/org-board.html")) };
  const modOf = h => { const a = h.indexOf(MOD_START); if (a < 0) return null; const b = h.indexOf(MOD_END, a); return b < 0 ? null : h.slice(a, b + MOD_END.length); };

  /* a stand-in for the page: a shared localStorage (one machine's boards), a clock, timers run by hand, Web Audio and Audio counted */
  function page(o) {
    const timers = [], played = [], tones = [], listeners = {}, store = o.store, byId = new Map();
    const clock = o.clock;
    const el = (id, attrs) => { const e = { id, attrs: {}, className: "", innerHTML: "", listeners: {}, parentElement: null, classList: { set: new Set(), toggle(c, on) { if (on) this.set.add(c); else this.set.delete(c); }, contains(c) { return this.set.has(c); } },
      getAttribute(n) { return n in this.attrs ? this.attrs[n] : null; }, setAttribute(n, v) { this.attrs[n] = String(v); },
      addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }, querySelector(s) { return s === ".switch-track" && /switch-track/.test(this.innerHTML) ? {} : null; },
      insertBefore(n, ref) { n.parentElement = this; n.before = ref ? ref.id : null; byId.set(n.id, n); } };
      Object.assign(e.attrs, attrs || {}); return e; };
    const tools = el("tools"); (o.els || ["inspector-switch", "theme"]).forEach(id => { const e = el(id); e.parentElement = tools; byId.set(id, e); });
    class Ctx { constructor() { this.state = "running"; this.currentTime = 0; this.destination = {}; }
      resume() { this.state = "running"; return Promise.resolve(); }
      createOscillator() { const n = { type: "", frequency: { setValueAtTime(f) { n.f = f; } }, connect() {}, start() { tones.push(n.f); }, stop() {} }; return n; }
      createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } }
    /* a clip o.missing names fails to load, as a file not there does: its error comes at once */
    const missing = new Set(o.missing || []);
    class Audio { constructor(src) { this.src = src; played.push(src); } play() { const me = this, gone = missing.has(String(me.src).split("/").pop());
      timers.push({ at: clock.t + (gone ? 5 : 1500), f: () => gone ? me.onerror && me.onerror() : me.onended && me.onended() }); return Promise.resolve(); } }
    const ctx = {
      location: { href: o.href || "file:///C:/r/docs/plans/12-x/dashboard.html", protocol: "file:" },
      navigator: { userActivation: { hasBeenActive: !!o.active } },
      localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)) },
      document: { getElementById: id => byId.get(id) || null, createElement: () => el(null), addEventListener: (t, f) => { (listeners[t] = listeners[t] || []).push(f); } },
      window: { addEventListener() {}, AudioContext: Ctx }, Audio,
      setTimeout: (f, ms) => { timers.push({ at: clock.t + (ms || 0), f }); return timers.length; },
      Date: { now: () => clock.t }, Math: Object.assign(Object.create(Math), { random: () => o.random == null ? 0.5 : o.random }),
      Promise, JSON, Map, Set, Array, Object, String, Number, RegExp, console };
    ctx.window.Audio = Audio;
    vm.createContext(ctx);
    vm.runInContext(o.mod + "\nthis.SOUND=SOUND; this.SOUND_SAY=SOUND_SAY;", ctx);
    /* runs every timer due by the clock, the clock moved to each */
    const run = until => { for (;;) { timers.sort((a, b) => a.at - b.at); const t = timers[0]; if (!t || t.at > until) break; timers.shift(); clock.t = Math.max(clock.t, t.at); t.f(); } clock.t = Math.max(clock.t, until); };
    const gesture = () => { ctx.navigator.userActivation.hasBeenActive = true; (listeners.pointerdown || []).forEach(f => f({ type: "pointerdown" })); };
    return { S: ctx.SOUND, SAY: ctx.SOUND_SAY, played, tones, run, gesture, sw: () => byId.get("sound-switch"), store };
  }

  const mods = Object.fromEntries(Object.entries(T).map(([k, h]) => [k, modOf(h)]));
  const mod = mods["plan-board"];

  guard("the sound module, one source on every work board", c => {
    Object.entries(mods).forEach(([k, m]) => c.push([`the ${k} template carries the sound module`, !!m, m ? "" : "no module between its heading and its return line"]));
    const SND = require(sk("plan/scripts/sounds.js")), src = SND.moduleSource();
    c.push(["its source, templates/sounds/board-sound.js, runs from the module's heading to its return line", src.startsWith(MOD_START) && src.endsWith(MOD_END), ""]);
    Object.entries(mods).forEach(([k, m]) => c.push([`the ${k} template's module is its source, word for word`, m === src, "the template's copy differs from templates/sounds/board-sound.js: change the source, then node plan/scripts/sounds.js --templates"]));
    c.push(["sounds.js finds the module where this case does", SND.MOD_START === MOD_START && SND.MOD_END === MOD_END, ""]);
    if (!targets.length) { const r = SND.syncTemplates(); c.push(["sounds.js --templates --check finds each template's copy the source", r.length === 3 && r.every(x => x.same && !x.wrote), js(r)]); }
    const P = T["plan-board"], W = T["work-board"], O = T["org-work-board"];
    c.push(["the issue board's redraw takes what changed before it replaces its data, and announces it after", /const heard=soundSaid\(PLAN,data\);\s*LIVE\.json=j; PLAN=data;/.test(P) && /liveChip\(\); SOUND\.announce\(heard\);/.test(P), ""]);
    c.push(["an update older than the data shown completes nothing on the issue board (stampOf)", /function soundSaid\(A,B\)\{ const a=stampOf\(A\), b=stampOf\(B\); if\(!A\|\|!B\|\|\(a!=null&&b!=null&&b<a\)\) return \[\];/.test(P), ""]);
    c.push(["a tracking board reads each unit's run it mirrors (unit.live)", /SOUND\.said\(repo,u\.issue,was\.get\(u\.issue\),u\.live\)/.test(P), ""]);
    c.push(["the repository work board announces each run's step from its rows", /const heard=soundSaid\(B,data\);/.test(W) && /SOUND\.said\(repo,r\.issue,\{step:was\.get\(r\.issue\)\.step\},\{step:r\.step\}\)/.test(W), ""]);
    c.push(["the org work board announces a repository's update against the data it read before", /if\(prev&&isLive\(\)\) SOUND\.announce\(soundSaid\(prev\.data,got\)\);/.test(O), ""]);
    c.push(["each board puts the switch up only where it follows a live run", /if\(runLive\(\)&&LIVE_LOCAL\) SOUND\.mount\(\);/.test(P) && /if\(isLive\(\)\) SOUND\.mount\(\); \}/.test(W) && /if\(isLive\(\)\) SOUND\.mount\(\); \}/.test(O), ""]);
    Object.entries(T).forEach(([k, h]) => c.push([`the ${k} template fades the knob of a switch waiting for the first click`, /\.switch\.waiting \.switch-knob\{opacity:\.4\}/.test(h), ""]));
  });

  guard("the clips and their words", c => {
    const S = JSON.parse(rd(sk("templates/sounds/sounds.json"))), files = S.files || [], p = page({ mod, store: new Map(), clock: { t: 0 } });
    const SAY = JSON.parse(js(p.SAY)), names = files.filter(f => f.kind === "repository"), want = Object.fromEntries(files.filter(f => f.kind !== "repository").map(f => [f.file.replace(/\.mp3$/, ""), f.text]));
    c.push(["the board's words (SOUND_SAY) are the transcripts of sounds.json, clip for clip, the name clips aside", js(Object.keys(SAY).sort()) === js(Object.keys(want).sort()) && Object.keys(want).every(k => SAY[k] === want[k]), js({ board: SAY, list: want })]);
    c.push(["sounds.json records the voice and the model the clips were made with", !!S.voice && /^[A-Za-z0-9]{20}$/.test(S.voice.id || "") && /^eleven_/.test(S.voice.model || ""), js(S.voice)]);
    const bad = names.filter(f => { const nc = require(sk("plan/scripts/sounds.js")).nameClip("Owner/" + f.text), got = JSON.parse(js(p.S.said("Owner/" + f.text, 1, { step: "plan" }, { step: "branch" }))); return f.key !== f.text || !nc || nc.file !== f.file || !got[0] || got[0].clips[0] + ".mp3" !== f.file; });
    c.push(["a name clip speaks the repository's name, and the board and sounds.js ask for it by that name in lower case", names.length > 0 && !bad.length, bad.map(f => f.file).join(", ")]);
    const cfg = JSON.parse(rd(sk("templates/work/org-board.repositories.json"))), shown = [...(cfg.repositories || []).map(n => `${cfg.owner}/${n}`), ...(cfg.organizations || []).flatMap(o => (o.repositories || []).map(n => `${o.owner}/${n}`))];
    const lack = require(sk("plan/scripts/sounds.js")).missingNames(shown);
    c.push(["every repository the org work board lists has its name clip", !lack.length, lack.map(m => `${m.file} "${m.text}"`).join(", ")]);
    const missing = files.filter(f => !fs.existsSync(sk("templates/sounds/" + f.file)));
    c.push(["every clip sounds.json lists is in templates/sounds/", !missing.length, missing.map(f => f.file).join(", ")]);
    const extra = fs.readdirSync(sk("templates/sounds")).filter(n => /\.mp3$/i.test(n) && !files.some(f => f.file === n));
    c.push(["no clip in templates/sounds/ that sounds.json leaves out", !extra.length, extra.join(", ")]);
    c.push(["no clip for landed: the run's end, never a step it completes or starts (merge's clip announces the landing)", !files.some(f => f.key === "landed") && !Object.keys(SAY).some(k => /-landed$/.test(k)), ""]);
    const form = { repository: f => f.text === f.key, done: f => /^has completed [A-Z][A-Za-z -]*\.$/.test(f.text), "done-route": f => /^has completed [A-Z][A-Za-z -]*\.$/.test(f.text), next: f => /^Now starting [A-Z][A-Za-z -]*\.$/.test(f.text), "next-route": f => /^Now starting [A-Z][A-Za-z -]*\.$/.test(f.text), stage: f => / complete\.$/.test(f.text), "stage-generic": f => / complete\.$/.test(f.text) };
    c.push(["no chime or effect file among the clips: speech only, each in its kind's form, the boards make their chimes", files.every(f => form[f.kind] && form[f.kind](f)), files.filter(f => !(form[f.kind] && form[f.kind](f))).map(f => f.file).join(", ")]);
    const steps = (/const STEPS=\[([^\]]*)\]/.exec(mod) || [, ""])[1].match(/"([^"]+)"/g).map(s => s.slice(1, -1));
    c.push(["every step the board announces has its done clip", steps.every(s => ("done-" + s) in SAY), steps.filter(s => !(("done-" + s) in SAY)).join(", ")]);
    c.push(["every step a run can move to has its next clip, and sizing, which none moves to, has none", steps.filter(s => s !== "sizing").every(s => ("next-" + s) in SAY) && !("next-sizing" in SAY), steps.filter(s => s !== "sizing" && !(("next-" + s) in SAY)).join(", ")]);
    /* the step names the board draws (STEP_NAME, PASS_NAME, ROUTE_NAME of the issue board's template) are the names the clips speak */
    const P = T["plan-board"], pass = (/const PASS_NAME="([^"]+)"/.exec(P) || [])[1], stepName = Function(`const PASS_NAME=${js(pass)}; return (${(/const STEP_NAME=(\{[^;]*\});/.exec(P) || [, "{}"])[1]});`)(), routeName = Function(`return (${(/const ROUTE_NAME=(\{[^;]*\});/.exec(P) || [, "{}"])[1]});`)();
    const nameFor = (k, route) => route ? routeName[k] : stepName[k], off = files.filter(f => /^(done|next)/.test(f.kind)).filter(f => { const n = nameFor(f.key, /-route$/.test(f.kind)); return !n || !f.text.endsWith(` ${n}.`); });
    c.push(["each step clip speaks the name the board draws for its step (STEP_NAME, ROUTE_NAME)", !!pass && !off.length, off.map(f => `${f.file} "${f.text}"`).join(", ")]);
  });

  guard("what a run completed", c => {
    const p = page({ mod, store: new Map(), clock: { t: 0 } }), said = (a, b, repo) => JSON.parse(js(p.S.said(repo === undefined ? "Owner/WebTools" : repo, 12, a, b)));
    const one = (name, a, b, want, repo) => { const got = said(a, b, repo); c.push([name, js(got) === js(want), js(got)]); };
    const step = (s, clips, o) => [{ key: `${o && o.k != null ? o.k : "owner/webtools"}#12|step|${s}`, kind: "step", clip: clips.find(x => /^done-/.test(x)), clips, name: (o && o.name != null) ? o.name : "WebTools" }];
    one("a step left for the next: the repository, the step it completed and the step it starts", { step: "research" }, { step: "plan" }, step("research", ["repo-webtools", "done-research", "next-plan"]));
    one("a Quality Review completed, a Correction started", { step: "qa" }, { step: "remediation", remediation: { pass: 1, route: "remediation" } }, step("qa", ["repo-webtools", "done-qa", "next-remediation"]));
    one("a Quality Review completed, a Resolution started: the route that re-plans first names the step it starts", { step: "qa" }, { step: "remediation", remediation: { pass: 1, route: "re-plan-then-remediation" } }, step("qa", ["repo-webtools", "done-qa", "next-re-plan-then-remediation"]));
    one("a Correction completed", { step: "remediation", remediation: { route: "remediation" } }, { step: "qa" }, step("remediation", ["repo-webtools", "done-remediation", "next-qa"]));
    one("a Correction on the spot completed: Correction too", { step: "remediation", remediation: { route: "on-the-spot" } }, { step: "qa" }, step("remediation", ["repo-webtools", "done-remediation", "next-qa"]));
    one("a Resolution completed: the route that re-plans first has its own clip", { step: "remediation", remediation: { route: "re-plan-then-remediation" } }, { step: "qa" }, step("remediation", ["repo-webtools", "done-re-plan-then-remediation", "next-qa"]));
    one("the merge completed as the run lands: one sentence, no step started", { step: "merge" }, { step: "landed" }, step("merge", ["repo-webtools", "done-merge"]));
    one("a repository named in any case asks for its clip in lower case", { step: "plan" }, { step: "branch" }, step("plan", ["repo-spartanlabsbuildframework", "done-plan", "next-branch"], { k: "spartanlabsgaming/spartanlabsbuildframework", name: "SpartanLabsBuildFramework" }), "SpartanLabsGaming/SpartanLabsBuildFramework");
    one("a run with no repository named speaks the step clips alone", { step: "plan" }, { step: "branch" }, step("plan", ["done-plan", "next-branch"], { k: "", name: "" }), "");
    one("a halt completes nothing", { step: "implementation" }, { step: "halted" }, []);
    one("a resume from a halt completes nothing", { step: "halted" }, { step: "implementation" }, []);
    one("an escalation and a cancellation complete nothing", { step: "qa" }, { step: "cancelled" }, []);
    one("the same step completes nothing", { step: "plan" }, { step: "plan" }, []);
    const st = (k, clip) => [{ key: `owner/webtools#12|stage|${k}`, kind: "stage", clip }];
    one("a plan stage done is announced by its id, its one clip as before", { step: "plan", plan: { stages: [{ id: "write", state: "current" }, { id: "check", state: "todo" }] } }, { step: "plan", plan: { stages: [{ id: "write", state: "done" }, { id: "check", state: "current" }] } }, st("plan:write:1", "stage-write"));
    one("a stage's second round done is a completion of its own", { step: "plan", plan: { stages: [{ id: "check", state: "current", rounds: [{}] }] } }, { step: "plan", plan: { stages: [{ id: "check", state: "done", rounds: [{}] }] } }, st("plan:check:2", "stage-check"));
    one("an architecture stage done is announced by its id", { step: "architecture", architecture: { stages: [{ id: "consequences", state: "current" }] } }, { step: "architecture", architecture: { stages: [{ id: "consequences", state: "done" }] } }, st("arch:consequences:1", "stage-consequences"));
    one("an implementation stage done takes the generic clip, its name being free text", { step: "implementation", stages: [{ id: "S2", name: "Wire the seam", state: "current" }] }, { step: "implementation", stages: [{ id: "S2", name: "Wire the seam", state: "done" }] }, st("impl:S2:1", "stage-generic"));
    one("a stage recorded late completed nothing now", { step: "implementation", stages: [{ id: "S1", state: "todo" }] }, { step: "implementation", stages: [{ id: "S1", state: "done", late: true }] }, []);
    one("a step completed outranks its stage completed in the same update: one announcement", { step: "plan", plan: { stages: [{ id: "report", state: "current" }] } }, { step: "branch", plan: { stages: [{ id: "report", state: "done" }] } }, step("plan", ["repo-webtools", "done-plan", "next-branch"]));
    one("a stage with an id no clip names takes the generic clip", { step: "plan", plan: { stages: [{ id: "x", state: "current" }] } }, { step: "plan", plan: { stages: [{ id: "x", state: "done" }] } }, st("plan:x:1", "stage-generic"));
    one("a run with no earlier state completes nothing", undefined, { step: "plan" }, []);
  });

  guard("announced once, and only when the browser lets it", c => {
    const clock = { t: 0 }, store = new Map(), a = page({ mod, store, clock, active: true }), b = page({ mod, store, clock, active: true, href: "file:///C:/r/docs/plans/.live/index.html" });
    const it = JSON.parse(js(a.S.said("Owner/WebTools", 12, { step: "research" }, { step: "plan" }))), clipsOf = p => p.played.map(u => u.split("/").pop());
    a.S.announce(it); b.S.announce(it); a.run(5000); b.run(5000);
    c.push(["nothing in the first seconds: what a board reads as it opens is the state it opened on", !a.played.length && !b.played.length && !a.tones.length, js([a.played, b.played])]);
    clock.t = 20000; a.S.announce(it); b.S.announce(it); a.run(30000); b.run(30000);
    c.push(["two boards open on one machine: the completion is spoken once, by one of them", (a.played.length === 3) !== (b.played.length === 3) && a.played.length + b.played.length === 3, js([a.played, b.played])]);
    const who = a.played.length ? a : b;
    c.push(["the board that speaks reads the clips from its checkout's docs/plans/.live/sounds/", who.played.every(u => u.startsWith("file:///C:/r/docs/plans/.live/sounds/")), js(who.played)]);
    c.push(["a step completed is spoken in order: the repository, the step it completed, the step it starts", js(clipsOf(who)) === js(["repo-webtools.mp3", "done-research.mp3", "next-plan.mp3"]), js(clipsOf(who))]);
    c.push(["a step's chime, two rising notes, comes from the board's own audio", who.tones.length === 3 && who.tones[0] < who.tones[1], js(who.tones)]);
    clock.t = 20000 + 3 * 60000 + 1000; a.S.announce(it); a.run(clock.t + 10000);
    c.push(["the same completion again after SOUND_ONCE_MS is spoken again", a.played.length + b.played.length === 6, js([a.played, b.played])]);
    const s2 = new Map(), c2 = { t: 0 }, idle = page({ mod, store: s2, clock: c2, active: false }), other = page({ mod, store: s2, clock: c2, active: true }); c2.t = 20000;
    const it2 = [{ key: "owner/repo#13|stage|impl:S1:1", kind: "stage", clip: "stage-generic" }];
    idle.S.announce(it2); idle.run(c2.t + 5000); other.S.announce(it2); other.run(c2.t + 5000);
    c.push(["a board the page has not been clicked on stays silent and claims nothing: another board speaks it", !idle.played.length && other.played.length === 1, js([idle.played, other.played])]);
    c.push(["a stage completed is spoken in its one clip, with no repository", js(clipsOf(other)) === js(["stage-generic.mp3"]), js(other.played)]);
    const s3 = new Map([["dashboards-sound", "off"]]), c3 = { t: 0 }, off = page({ mod, store: s3, clock: c3, active: true }); c3.t = 20000;
    off.S.announce(it); off.run(40000);
    c.push(["the sound off: nothing is played and nothing claimed", !off.played.length && !off.tones.length && !s3.has("dashboards-sound-said"), js(off.played)]);
    const s4 = new Map(), c4 = { t: 0 }, q = page({ mod, store: s4, clock: c4, active: true }); c4.t = 20000;
    q.S.announce([...q.S.said("o/WebTools", 1, { step: "qa" }, { step: "document" }), ...q.S.said("o/MagicBot", 2, { step: "plan" }, { step: "branch" })]); q.run(c4.t + 30000);
    c.push(["two runs' completions in one update are spoken one after the other, each whole", js(clipsOf(q)) === js(["repo-webtools.mp3", "done-qa.mp3", "next-document.mp3", "repo-magicbot.mp3", "done-plan.mp3", "next-branch.mp3"]), js(clipsOf(q))]);
    const c6 = { t: 0 }, gap = page({ mod, store: new Map(), clock: c6, active: true, missing: ["repo-newrepo.mp3"] }); c6.t = 20000;
    gap.S.announce(gap.S.said("o/NewRepo", 3, { step: "branch" }, { step: "implementation" })); gap.run(c6.t + 20000);
    c.push(["a repository with no name clip: its clip is skipped and the announcement goes on without breaking", js(clipsOf(gap)) === js(["repo-newrepo.mp3", "done-branch.mp3", "next-implementation.mp3"]), js(clipsOf(gap))]);
    const c7 = { t: 0 }, land = page({ mod, store: new Map(), clock: c7, active: true }); c7.t = 20000;
    land.S.announce(land.S.said("o/WebTools", 4, { step: "merge" }, { step: "landed" })); land.run(c7.t + 20000);
    c.push(["the run lands: the first sentence alone", js(clipsOf(land)) === js(["repo-webtools.mp3", "done-merge.mp3"]), js(clipsOf(land))]);
    const c8 = { t: 0 }, stuck = page({ mod, store: new Map(), clock: c8, active: true, missing: ["repo-webtools.mp3", "done-plan.mp3", "next-branch.mp3"] }); c8.t = 20000;
    stuck.S.announce([...stuck.S.said("o/WebTools", 5, { step: "plan" }, { step: "branch" }), ...stuck.S.said("o/WebTools", 6, { step: "qa" }, { step: "document" })]); stuck.run(c8.t + 20000);
    c.push(["no clip there at all: the chime alone, and the next completion still spoken after it", clipsOf(stuck).length === 6 && stuck.tones.length === 6, js(clipsOf(stuck))]);
    const c5 = { t: 0 }, none = page({ mod, store: new Map(), clock: c5, active: true, href: "https://example.org/board.html" }); c5.t = 20000;
    none.S.announce(it); none.run(40000);
    c.push(["a board opened outside a checkout's docs/plans/ plays the chime alone", !none.played.length && none.tones.length === 3, js(none.played)]);
  });

  guard("the sound switch", c => {
    const store = new Map(), p = page({ mod, store, clock: { t: 0 }, active: false });
    p.S.mount(); const sw = p.sw();
    c.push(["the switch is put in the topbar left of the inspector switch", !!sw && sw.before === "inspector-switch" && sw.attrs.role === "switch" && /switch-word">sound</.test(sw.innerHTML), sw ? js({ before: sw.before, role: sw.attrs.role }) : "no switch"]);
    c.push(["it starts on", sw && sw.attrs["aria-checked"] === "true", sw && sw.attrs["aria-checked"]]);
    c.push(["on, before the page's first click, it is drawn waiting and says why", sw && sw.classList.contains("waiting") && /first click/.test(sw.title), sw && sw.title]);
    p.gesture(); p.run(10);
    c.push(["after the first click it no longer waits", sw && !sw.classList.contains("waiting"), sw && sw.title]);
    (sw.listeners.click || []).forEach(f => f());
    c.push(["a click turns it off and remembers it for every board (dashboards-sound)", sw.attrs["aria-checked"] === "false" && store.get("dashboards-sound") === "off", js([...store])]);
    (sw.listeners.click || []).forEach(f => f());
    c.push(["a click turns it on again, with a short chime to say so", sw.attrs["aria-checked"] === "true" && store.get("dashboards-sound") === "on" && p.tones.length === 1, js(p.tones)]);
    const q = page({ mod, store: new Map(), clock: { t: 0 }, els: ["theme"] }); q.S.mount();
    c.push(["on a board with no inspector switch it stands left of the theme switch", q.sw() && q.sw().before === "theme", q.sw() ? q.sw().before : "no switch"]);
  });

  guard("the clips copied into a checkout's live view", c => {
    const S = require(sk("plan/scripts/sounds.js")), root = fs.mkdtempSync(path.join(os.tmpdir(), "dashboards-sound-"));
    try {
      fs.mkdirSync(path.join(root, "docs", "plans"), { recursive: true });
      const n = S.clips().length, r1 = S.ensure(root), dir = path.join(root, "docs", "plans", ".live", "sounds");
      c.push(["every clip is copied into docs/plans/.live/sounds/", r1.wrote && r1.wrote.length === n && fs.readdirSync(dir).filter(f => /\.mp3$/.test(f)).length === n, js(r1)]);
      const r2 = S.ensure(root);
      c.push(["run again, nothing is written", r2.wrote && !r2.wrote.length && !r2.removed.length, js(r2)]);
      fs.writeFileSync(path.join(dir, "step-landed.mp3"), "x"); fs.writeFileSync(path.join(dir, "done-plan.mp3"), "x");
      const r3 = S.ensure(root);
      c.push(["a clip the list no longer names is removed, one that differs is written again", js(r3.removed) === js(["step-landed.mp3"]) && js(r3.wrote) === js(["done-plan.mp3"]), js(r3)]);
      const bare = fs.mkdtempSync(path.join(os.tmpdir(), "dashboards-sound-"));
      const nm = S.missingNames(["SpartanLaboratories/WebTools", "Someone/Brand-New Repo", "other/brand-new-repo"]);
      c.push(["a repository with no name clip is named with the clip to make, its file and its words, once", js(nm) === js([{ repo: "Someone/Brand-New Repo", file: "repo-brand-new-repo.mp3", text: "Brand-New Repo" }]), js(nm)]);
      c.push(["board.js --live names the name clip its repository lacks", /missingNames\(\[repo\]\)/.test(rd(sk("plan/scripts/board.js"))), ""]);
      c.push(["org-board.js names each name clip a repository it shows lacks (noNameClip)", /missingNames\(all\.map/.test(rd(sk("plan/scripts/org-board.js"))) && /noNameClip/.test(rd(sk("plan/scripts/org-board.js"))), ""]);
      c.push(["a tree with no docs/plans/ gets nothing", !!S.ensure(bare).skipped && !fs.existsSync(path.join(bare, "docs")), ""]); fs.rmSync(bare, { recursive: true, force: true });
      const bjs = rd(sk("plan/scripts/board.js")), ojs = rd(sk("plan/scripts/org-board.js"));
      c.push(["board.js --live copies them into every tree it writes the live markers in", /try \{ require\("\.\/sounds\.js"\)\.ensure\(t\); \}/.test(bjs), ""]);
      c.push(["org-board.js copies them into its checkout with the live view", /try \{ require\("\.\/sounds\.js"\)\.ensure\(root\); \}/.test(ojs), ""]);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  });

  guard("the probe", c => {
    const F = require(sk("system/scripts/features.js")), f = F.FEATURES.find(x => x.id === "board-sound");
    c.push(["the probe is there, dated 68, for the work boards, and says why the state boards do not fit", !!f && f.since === 68 && js(f.types) === js(["plan-board", "work-board", "org-work-board"]) && ["system", "supersystem"].every(k => f.notFor && f.notFor[k]), f ? js({ since: f.since, types: f.types }) : "missing"]);
    Object.entries(T).forEach(([k, h]) => { c.push([`it passes the ${k} template`, f && f.test(h, k) === true, f ? String(f.test(h, k)) : ""]); c.push([`it fails the ${k} template with the module taken out`, f && f.test(h.replace(MOD_START, "/* removed */").replace("const SOUND=(()=>{", "const NOSOUND=(()=>{"), k) !== true, ""]); });
  });
  return groups;
};

if (require.main === module) {
  const skill = path.resolve(__dirname, ".."), sk = p => path.join(skill, p);
  const oi = process.argv.indexOf("--out"), out = oi > 0 ? path.resolve(process.argv[oi + 1]) : fs.mkdtempSync(path.join(os.tmpdir(), "dashboards-verify-sound-"));
  let fails = 0;
  module.exports({ sk, out, targets: [] }).forEach(([title, cases]) => { console.log(title); cases.forEach(([name, ok, detail]) => { if (!ok) fails++; console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${!ok && detail ? ` — ${detail}` : ""}`); }); });
  console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
}

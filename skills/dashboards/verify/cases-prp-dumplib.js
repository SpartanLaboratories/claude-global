// The cases of the ABI dump library (system/scripts/dumplib.js; the display build's scaffold), run by verify-templates.js (it passes its
// helpers in), or on its own with no browser: node verify/cases-prp-dumplib.js. A dump parsed (its raw lines, blank lines included; its classes,
// their kinds, supertypes and members; a head it cannot read left out; CRLF read as LF), two dumps compared (classes and members added and
// removed, the added classes by kind), a type's implementations from the supertypes, the members that take it or return it (a constructor,
// a file's top-level function, a defaults bridge folded in, a data class's plumbing left out), and the seams a change opens. The dumps are
// invented for the cases. Each group returns [title, cases], a case [name, ok, detail].
"use strict";
const path = require("path");

const BEFORE = [
  "public final class com/acme/widgets/Gauge {",
  "\tpublic fun <init> (I)V",
  "\tpublic final fun read ()I",
  "\tpublic final fun reset ()V",
  "}",
  "",
  "public final class com/acme/widgets/Legacy {",
  "\tpublic fun <init> ()V",
  "}",
  "",
].join("\n");
const AFTER = [
  "public final class com/acme/widgets/Gauge {",
  "\tpublic fun <init> (I)V",
  "\tpublic final fun read ()I",
  "}",
  "",
  "public abstract interface annotation class com/acme/widgets/ExperimentalWidgetsApi : java/lang/annotation/Annotation {",
  "}",
  "",
  "public abstract class com/acme/widgets/Filter {",
  "\tpublic fun <init> ()V",
  "\tpublic abstract fun apply (D)D",
  "}",
  "",
  "public final class com/acme/widgets/Meter {",
  "\tpublic fun <init> (Lcom/acme/widgets/Probe;)V",
  "\tpublic final fun component1 ()Lcom/acme/widgets/Probe;",
  "\tpublic final fun copy (Lcom/acme/widgets/Probe;)Lcom/acme/widgets/Meter;",
  "\tpublic final fun getProbe ()Lcom/acme/widgets/Probe;",
  "\tpublic final fun setFilter (Lcom/acme/widgets/Filter;)V",
  "\tpublic static synthetic fun setFilter$default (Lcom/acme/widgets/Meter;Lcom/acme/widgets/Filter;ILjava/lang/Object;)V",
  "}",
  "",
  "public final class com/acme/widgets/MeterKt {",
  "\tpublic static final fun meterOf (Lcom/acme/widgets/Probe;)Lcom/acme/widgets/Meter;",
  "}",
  "",
  "public abstract interface class com/acme/widgets/Probe {",
  "\tpublic abstract fun sample (Lcom/acme/widgets/Gauge;)D",
  "}",
  "",
  "public final class com/acme/widgets/Probe$Default : com/acme/widgets/Probe {",
  "\tpublic fun <init> ()V",
  "\tpublic fun sample (Lcom/acme/widgets/Gauge;)D",
  "}",
  "",
  "public final class com/acme/widgets/Reading : com/acme/widgets/Filter {",
  "\tpublic fun <init> ()V",
  "\tpublic fun apply (D)D",
  "}",
  "",
  "public final class broken head without its brace",
  "\tpublic fun lost ()V",
  "",
].join("\n");

module.exports = function casesPrpDumplib(X) {
  const sk = (X && X.sk) || (p => path.join(path.resolve(__dirname, ".."), ...p.split("/")));
  const D = require(sk("system/scripts/dumplib.js")), js = JSON.stringify, groups = [];
  const guard = (title, fn) => { const c = []; try { fn(c); } catch (e) { c.push(["the cases run to the end", false, String(e.stack).split(/\r?\n/).slice(0, 3).join(" ")]); } groups.push([title, c]); };
  guard("the ABI dump library: a dump parsed", c => {
    const b = D.parse(BEFORE), a = D.parse(AFTER);
    c.push(["no text, no dump", D.parse(null) === null && D.parse(undefined) === null && D.summary(null) === null]);
    c.push(["its raw lines, blank lines included (its newlines)", b.lines === 9 && a.lines === AFTER.split("\n").length - 1, `${b.lines} · ${a.lines}`]);
    c.push(["its classes by their full names, a head it cannot read left out with its members", a.classes.size === 8 && !a.classes.has("broken") && [...a.classes.values()].every(x => !x.members.includes("public fun lost ()V")), [...a.classes.keys()].join(", ")]);
    const p = a.classes.get("com/acme/widgets/Probe$Default");
    c.push(["a class's names: full, name, top, simple, nested", p.name === "Probe$Default" && p.top === "Probe" && p.simple === "Default" && p.nested === true && a.classes.get("com/acme/widgets/Probe").nested === false, js(p)]);
    c.push(["a class's kind from its head: annotation, interface, abstract, final", a.classes.get("com/acme/widgets/ExperimentalWidgetsApi").kind === "annotation" && a.classes.get("com/acme/widgets/Probe").kind === "interface" && a.classes.get("com/acme/widgets/Filter").kind === "abstract" && a.classes.get("com/acme/widgets/Meter").kind === "final" && D.kindOfHead("public class com/acme/Open {") === "open"]);
    c.push(["its supertypes by full name, its members trimmed", js(p.supers) === js(["com/acme/widgets/Probe"]) && js(p.members) === js(["public fun <init> ()V", "public fun sample (Lcom/acme/widgets/Gauge;)D"])]);
    c.push(["CRLF reads as LF", js(D.summary(D.parse(AFTER.replace(/\n/g, "\r\n")))) === js(D.summary(a))]);
    c.push(["its summary: lines, classes, members", js(D.summary(b)) === js({ lines: 9, classes: 2, members: 4 }), js(D.summary(b))]);
  });
  guard("the ABI dump library: two dumps compared", c => {
    const b = D.parse(BEFORE), a = D.parse(AFTER), x = D.compare(b, a);
    c.push(["the classes added and removed, by name", js(x.classes.added.sort()) === js(["ExperimentalWidgetsApi", "Filter", "Meter", "MeterKt", "Probe", "Probe$Default", "Reading"]) && js(x.classes.removed) === js(["Legacy"]), js(x.classes)]);
    c.push(["the members added counted, the removed named by their class", x.members.added === 14 && js(x.members.removed.sort()) === js(["Gauge public final fun reset ()V", "Legacy public fun <init> ()V"]), js(x.members)]);
    c.push(["the added classes by kind, a nested class apart", js(x.addedKinds) === js({ annotation: 1, abstract: 1, final: 3, interface: 1, nested: 1 }), js(x.addedKinds)]);
    c.push(["the summaries before and after, and changed", x.before.classes === 2 && x.after.classes === 8 && x.changed === true]);
    c.push(["the same dump twice: nothing changed", D.compare(a, D.parse(AFTER)).changed === false && !D.compare(a, a).members.added]);
    c.push(["a dump new at the change: everything added", (y => y.before === null && y.classes.added.length === 8 && y.changed)(D.compare(null, a))]);
  });
  guard("the ABI dump library: implementations, the members that take or return a type, the seams a change opens", c => {
    const b = D.parse(BEFORE), a = D.parse(AFTER);
    c.push(["a type found by full name, name or simple top-level name", D.find(a, "com/acme/widgets/Probe") === D.find(a, "Probe") && D.find(a, "Probe$Default").simple === "Default" && D.find(a, "Default") === null && D.find(a, "Nothing") === null]);
    c.push(["its implementations from the supertypes, a nested one marked", js(D.implementationsOf(a, "Probe")) === js([{ name: "Probe.Default", full: "com/acme/widgets/Probe$Default", kind: "final", nested: true }]) && D.implementationsOf(a, "Filter").map(i => i.name).join() === "Reading", js(D.implementationsOf(a, "Probe"))]);
    const t = D.membersTaking(a, "Probe").map(m => m.member);
    c.push(["the members that take it: a constructor, a top-level function; a data class's componentN and copy left out", js(t) === js(["Meter(…)", "meterOf()"]), js(t)]);
    c.push(["with { plumbing: true }, copy is named too", D.membersTaking(a, "Probe", { plumbing: true }).some(m => m.member === "Meter.copy")]);
    c.push(["a defaults bridge folds into its member", js(D.membersTaking(a, "Filter").map(m => m.member)) === js(["Meter.setFilter"]), js(D.membersTaking(a, "Filter"))]);
    c.push(["the members that return it", js(D.membersReturning(a, "Probe").map(m => m.member)) === js(["Meter.getProbe"]) && js(D.membersReturning(a, "Meter").map(m => m.member)) === js(["meterOf()"]), js(D.membersReturning(a, "Probe"))]);
    const s = D.seamsAdded(b, a);
    c.push(["the seams a change opens: the top-level interfaces and abstract classes new in the dump", js(s.map(x => [x.name, x.kind]).sort()) === js([["Filter", "abstract"], ["Probe", "interface"]]), js(s.map(x => x.name))]);
    const pr = s.find(x => x.name === "Probe");
    c.push(["each with its implementations (new ones marked), the members that take it and return it", pr.implementations[0].isNew === true && js(pr.takenBy.map(m => m.member)) === js(["Meter(…)", "meterOf()"]) && js(pr.returnedBy.map(m => m.member)) === js(["Meter.getProbe"]) && pr.members === 1, js(pr)]);
    c.push(["no dump after: no seam", js(D.seamsAdded(b, null)) === "[]" && D.seamsAdded(a, a).length === 0]);
    c.push(["a member named as a reader names it", D.memberName(D.find(a, "Meter"), "public final fun getProbe ()Lcom/acme/widgets/Probe;") === "Meter.getProbe" && D.memberName(D.find(a, "MeterKt"), "public static final fun meterOf (Lcom/acme/widgets/Probe;)Lcom/acme/widgets/Meter;") === "meterOf()" && D.memberName(D.find(a, "Probe$Default"), "public fun <init> ()V") === "Probe.Default(…)"]);
  });
  return groups;
};

if (require.main === module) {
  let bad = 0;
  module.exports({}).forEach(([what, cases]) => { const b = cases.filter(x => !x[1]); bad += b.length;
    console.log(`${b.length ? "FAILED " : "checked"}  ${what}: ${cases.length - b.length}/${cases.length} cases`); b.forEach(x => console.log(`  ${x[0]}: ${x[2]}`)); });
  process.exit(bad ? 1 : 0);
}

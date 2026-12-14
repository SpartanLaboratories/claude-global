#!/usr/bin/env node
// The questions exporter: a team tool, not part of any mod. It reads the
// question log and writes its open questions into lanes.json as the top-level
// "questions" list the admin-team-questions pane draws, leaving every other key
// of lanes.json as it was, and writes the file whole by an atomic rename.
//
//   node export-questions.js [--log <questions.jsonl>] [--lanes <lanes.json>]
//                            [--order-from <questions.js>] [--ledger <ledger.jsonl>]
//                            [--work <folder>] [--dry-run]
//
// Paths default to ~/.claude/admin-team/questions.jsonl, ~/.claude/admin-team/
// lanes.json, ~/.claude/admin-team/archivist/questions.js, ~/.claude/admin-team/
// ledger.jsonl and ~/.claude/admin-team/work/confidence; a path may start with
// `~/`. With --dry-run it prints the list it would write and writes nothing.
//
// Which questions: the log's entries whose status is "open", in this order:
// first those waiting on the person, then the rest, each part in the blocking
// order `node questions.js queue` prints (its own `order`, required from the
// Archivist's script, not copied). A question waits on the person when it has
// been put (`asked` is not empty), has been put again since a recheck last
// changed it (its last `asked` is later than its `changed`, when that is not
// null), and the part last put is not answered: it holds no answer (`answer`
// is null), or, put one part at a time and answered in part, it has been put
// again since its last answer (its last `asked` is not earlier than
// `answer.ts`; a part put in the same second as the answer before it is the
// next part, not the one answered), and it can be answered as written: the
// Archivist's script's `incompleteWhy`, required from the same script as the
// order, finds nothing it lacks (the Archivist's brief, the question log,
// Answerable as written).
//
// Each question as written:
//   { "id": the log's id,
//     "waiting": true or false, as above,
//     "question": the first line of the log's `text`, trimmed (the id when
//                 that is empty),
//     "full": the whole `text`, then one line per option ("<key>: <text>",
//             with " (recommended)" on a recommended one), then the
//             recommendation ("Recommendation: <option>, by <who>. Why: <why>")
//             and, on the lines after it, its confidence when it holds one,
//             or the reason it holds none (below), then each recommendation
//             added beside it ("Also recommended: <option>, by <who>, as its
//             own. Why: <why>"; one with no option or maker is left out),
//     "options": [ { "label": "<key>: <text>", "answer": "<id>: <key>",
//                    "recommended": true,
//                    "jev": { "choice": "B", "noul": "C", "score": "A" } } ]
//                (the label of every option alike, a combined option's
//                (`combines`) and a part's (`part`) among them, the key and
//                its text as logged; recommended only where true: an option
//                whose key the recommendation's `option` names, the names
//                split at commas, spaces, semicolons and slashes; jev only on
//                an option Jev's readings tag, below, holding only the
//                readings tagged),
//     "recommendedBy": the log's `recommendation.by`, when it is text that is
//                      not blank; left out otherwise,
//     "confidence": { "level": "high", "medium" or "low", "value": a number
//                   from 0 to 1 }, when the recommendation holds a judged
//                   confidence; left out otherwise,
//     "batch": the number of the batch it is in, a whole number from 1,
//     "readiness": "Unchecked", "Valid", "Context-Prepped" or "Evaluated",
//                  its readiness as the Archivist's script reads it
//                  (`readinessFor`, required from the same script as the
//                  order, with --ledger and --work), on a question in the first
//                  ten places of the blocking order; left out on the rest }
//
// A question of several parts (its options each name the `part` they answer)
// is written for the parts before the person now. Put one part at a time, they
// are the parts its last put put: its `partsPut`, { "ts", "parts", "text" },
// when its `ts` is the time of the last `asked` (a later put recorded without
// it puts the question whole). Then "question" is the first line of that
// `text`, the part or parts as put, or with none "Part <part>" ("Parts 4 and
// 5"), and "full" gives that text, the parts' options, the recommendation,
// and the parts' confidence lines, and then, under a line "The whole
// question:", the whole `text`. Put whole, they are its open parts, those its
// `answer.parts` (each { "part", ... }) does not answer, or every part when it
// answers them all; "question" and "full" are as above. Either way "options"
// holds only those parts' options (an option naming no part is kept), the
// recommendation in "full" names only its keys of them (all it names when it
// names none of them), and only those parts' confidence lines are given.
//
// When the readiness cannot be read (the script exports no readinessFor, or it
// fails), every entry is written without it and the reason is named on stderr.
// When the script exports no incompleteWhy, or it fails, whether a question
// waits is read without that test, and the reason is named on stderr.
//
// A recommendation's confidence: the log's `recommendation.confidence`, in one
// of three forms (the Archivist's brief, the question log).
// - Evaluated by Jev, a record with an "evaluation": { "by", "evaluation",
//   "choice", "noul", "score", "anyFits", "options", "jevChoice", "changes" }:
//   the model that answered, the id of its ledger line, the recommendation's
//   readings, each { "value", "letter" } or null when it was not asked
//   ("choice" also with "forward" and "reversed", its probability in each
//   order); every option's own readings, a list of { "option": its key,
//   "choice", "noul", "score" }, each an option of the question, an option
//   having a reading exactly when the recommendation has it, the recommended
//   option among them with the same values; the key of the option Jev's
//   Choice picks, one whose Choice no other option's passes, null when no
//   Choice was asked; and one or two lines that would change it, each
//   { "text", "by": [names] }. A combined option, or another answer added as
//   an option, is an option like any other. A recommendation on a question
//   with no options was evaluated as a proposal of its own: its "options"
//   and "jevChoice" are null. A reading's letter is its value's: A 0.90 and
//   up, B 0.80 to 0.89, C 0.70 to 0.79, D 0.60 to 0.69, F below 0.60.
//   Jev's readings tag the options, each tag a reading's letter under its
//   option's "jev": the option Jev's Choice picks with each of its readings
//   that was asked; every other option with its Noul when that is higher than
//   the picked option's Noul, and with its Score likewise, an equal one not
//   higher. A reading not asked tags no option, and with "jevChoice" null no
//   option is tagged. A proposal of its own has no option to tag and tags
//   none: its readings are in the full text only.
//   The full text gives it in the lines
//   said at the console when it was put:
//     Confidence (<by>): Choice <letter> <value> (<forward> and <reversed>
//     reversed), Noul <letter> <value>, Score <letter> <value>; any option
//     fits: <letter> <value>.
//     Would change it (<by, joined by commas>): <text>
//   on one line the first, a reading not asked left out of it, and one line
//   for each line that would change it.
// - Of several parts, a record with "parts" and nothing beside it, for a
//   question whose options each name the "part" they answer: { "parts": [
//   { "part", "option", ...an evaluated record's keys, or "noConfidence" } ] },
//   one entry per part, each part once, with that part's
//   recommended option, one of its own, and that part's readings, evaluated
//   as a question of its own whose options are the part's, or the reason it
//   has none. Each part's options are tagged by its entry as above. The full
//   text gives each part's lines, or "Confidence: none, <reason>.", under a
//   line "Part <part>:".
// - Judged, a record with a "level": { "level", "value", "changes", "by" }: a
//   word, a number from 0 to 1, the one thing that would change it, and who
//   gave it when that is not who recommends. The word names the band of the
//   number: high 0.80 to 1.00, medium 0.50 to 0.79, low below 0.50. The full
//   text gives it as "Confidence: <level>, <value>[, by <who>]. Would change
//   it: <changes>".
// Every value is given in two decimals: one logged with more is cut to two,
// not rounded, so that the number shown is in the band, or has the letter, of
// the number logged. A recommendation put with no number has no confidence and
// has "noConfidence", the reason the team gave: the full text gives it as
// "Confidence: none, <reason>.", and the entry has no "confidence". An entry
// with neither is written as it was before there was a confidence. A confidence
// that is malformed (not an object; evaluated, with no "by" or "evaluation"
// text, a reading missing or not null or a value from 0 to 1 with its letter,
// a "choice" with no "forward" and "reversed", none of "choice", "noul" and
// "score", "changes" not one or two lines each with a text and a name,
// "options" or "jevChoice" missing, "options" not a list of readings each
// naming a different option of the question as the recommendation's readings
// say, the recommended option among them, or null on a question with
// options, or a "jevChoice" that is not as above; of several parts, "parts"
// empty or not a list, a key beside it, or an entry naming no part, one
// named twice, no part of the question's options, no recommended option of
// its part, or holding neither readings nor a "noConfidence", both, a
// "noConfidence" that is not text, or readings malformed as above;
// judged, a level that is none of the three or not the band of its value, a
// value that is no number from 0 to 1, no "changes" text), or a "noConfidence"
// that is not text or stands beside a confidence, is left out of the full text
// and of the entry, and named on stderr.
//
// Batches: every open question is written, each with its batch, and the pane
// draws one batch at a time. The batches are filled along the blocking order
// (`order`'s queue as it is, whether or not a question waits on the person):
// batch 1 to ten questions, then batch 2, and so on, numbered from 1 with no
// number left out. A group is kept in one batch: the first of its questions in
// the blocking order takes the rest of the group with it, and when they do not
// all fit in what is left of the batch, that batch closes short and the group
// opens the next. A group of more than ten opens a batch and fills batches of
// ten in the blocking order; what follows it goes on in the last of them when
// that one is not full. A group is the Archivist's (its brief, recheck): two
// open questions are in one group when their `blocks` name the same item (the
// same `kind` and `ref`) or the `blockedBy` of one names the other, and a
// group takes in every question linked to one of its own so; a question linked
// to none is on its own. A question pinned last (`pin` is "last") is not
// brought forward with its group: it is in the batch its own place in the
// blocking order gives it.
//
// Exit codes: 0 written (or printed); 1 written, but something was left out,
// each named on stderr: a log line that is not JSON, an open question's
// malformed confidence or "noConfidence", the readiness, or the test of a
// question that can be answered as written; 2 nothing
// written: a usage or read error, lanes.json missing or not a JSON object, or
// lanes.json changed under the exporter three times running.
'use strict'
const fs = require('fs')
const os = require('os')
const path = require('path')

function arg(name, fallback) {
  const i = process.argv.indexOf(name)
  return i > 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback
}
function home(p) {
  return p && p.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : p
}

const teamDir = path.join(os.homedir(), '.claude', 'admin-team')
const logPath = home(arg('--log', path.join(teamDir, 'questions.jsonl')))
const lanesPath = home(arg('--lanes', path.join(teamDir, 'lanes.json')))
const orderPath = home(arg('--order-from', path.join(teamDir, 'archivist', 'questions.js')))
const ledgerPath = home(arg('--ledger', path.join(teamDir, 'ledger.jsonl')))
const workPath = home(arg('--work', path.join(teamDir, 'work', 'confidence')))
const isDryRun = process.argv.includes('--dry-run')
// How many questions one batch holds at most: as many as the pane draws at once
const BATCH_SIZE = 10
// The words a confidence is said with, each with the least number of
// hundredths its band takes in, the highest band first
const BANDS = [['high', 80], ['medium', 50], ['low', 0]]
// The letters an evaluated reading is said with, each with the least number of
// hundredths it takes in, the highest first
const LETTERS = [['A', 90], ['B', 80], ['C', 70], ['D', 60], ['F', 0]]
// An evaluated confidence's readings, in the order the full text gives them,
// each with the name it is said by; the first three are the pane's letters
const READINGS = [['choice', 'Choice'], ['noul', 'Noul'], ['score', 'Score'], ['anyFits', 'any option fits']]
const LETTERED = ['choice', 'noul', 'score']

// The log's lines, parsed; a line that is not JSON is left out and named.
function readLog(file) {
  const rows = []
  const bad = []
  fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return
    try {
      rows.push(JSON.parse(line))
    } catch {
      bad.push(i + 1)
    }
  })
  return { rows, bad }
}

// Whether a question waits on the person: put, put again since a recheck last
// changed it, and the part last put not answered: no answer, or an answer in
// part given before the last time it was put.
function isWaiting(q) {
  if (!Array.isArray(q.asked) || q.asked.length === 0) return false
  const lastAsked = Date.parse(q.asked[q.asked.length - 1])
  if (q.changed !== null && q.changed !== undefined && !(lastAsked > Date.parse(q.changed))) return false
  if (q.answer === null || q.answer === undefined) return true
  return lastAsked >= Date.parse(q.answer.ts)
}

// The option keys a recommendation names.
function namedKeys(recommendation) {
  if (recommendation === null || typeof recommendation !== 'object') return new Set()
  return new Set(String(recommendation.option ?? '').split(/[\s,;/]+/).map((one) => one.trim()).filter(Boolean))
}

// Who made the recommendation: its `by`, when it is text that is not blank.
function recommenderOf(recommendation) {
  if (recommendation === null || typeof recommendation !== 'object') return undefined
  const by = recommendation.by
  return typeof by === 'string' && by.trim() !== '' ? by.trim() : undefined
}

// Whether a value is text that is not blank.
function isText(value) {
  return typeof value === 'string' && value.trim() !== ''
}

// Whether a value is a number from 0 to 1.
function isUnit(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
}

// A number from 0 to 1 in whole hundredths, which the bands and the letters
// are stated in: further decimals are cut, not rounded, so that it stays in
// the band, or keeps the letter, it had.
function hundredthsOf(value) {
  return Math.floor(value * 100 + 1e-9)
}

// A recommendation's confidence, the log's `recommendation.confidence`, or the
// reason it has none, its `noConfidence`:
// - { confidence: { by, evaluation, choice, noul, score, anyFits, changes } }
//   for one Jev evaluated: each reading null or { value, letter }, `choice`
//   also with `forward` and `reversed`, every number in two decimals, and
//   `changes` a list of { text, by }, the text and the names trimmed,
//   `options` a list of { option, choice, noul, score } (null for a proposal
//   of its own), and `jevChoice` the picked option's key or null;
// - { parts: [ { part, option, confidence } or { part, option, none } ] } for
//   a question of several parts, each part's recommended option and its
//   evaluated confidence as above, or the reason it has none;
// - { confidence: { level, value, changes, by } } for a judged one, the value
//   in two decimals, `changes` trimmed, and `by` only where it is text that is
//   not blank;
// - { none }, the reason trimmed, for a recommendation put with no number;
// - {} when the recommendation holds neither (no such key);
// - { problem }, the words saying how, when it holds one that is malformed.
// `q`, the question, when given, says which options an evaluated confidence
// may name and must hold (its keys, keysOf), and which parts a confidence of
// several parts may name and their options (partKeysOf); without it neither
// is checked.
function confidenceOf(recommendation, q) {
  if (recommendation === null || typeof recommendation !== 'object') return {}
  const given = recommendation.confidence
  if ('noConfidence' in recommendation) {
    if (given !== undefined) return { problem: 'it has a "noConfidence" beside its confidence' }
    if (!isText(recommendation.noConfidence)) return { problem: 'its "noConfidence" is not text' }
    return { none: recommendation.noConfidence.trim() }
  }
  if (given === undefined) return {}
  if (given === null || typeof given !== 'object' || Array.isArray(given)) return { problem: 'it is not an object' }
  if ('parts' in given) return partsOf(given, q === undefined ? undefined : partKeysOf(q))
  if (!('evaluation' in given)) return judgedOf(given)
  return evaluatedOf(given, String(recommendation.option ?? '').trim(), q === undefined ? undefined : keysOf(q))
}

// The keys of a question's options: each option's `key`, or its place from 1
// when it has none.
function keysOf(q) {
  return (Array.isArray(q.options) ? q.options : []).map((option, i) =>
    option !== null && typeof option === 'object' && option.key !== undefined && option.key !== null ? String(option.key) : String(i + 1))
}

// The parts of a question of several parts: a Map from each `part` its
// options name to the keys of that part's options, in the order put; empty
// when no option names a part.
function partKeysOf(q) {
  const keys = keysOf(q)
  const parts = new Map()
  ;(Array.isArray(q.options) ? q.options : []).forEach((option, i) => {
    if (option === null || typeof option !== 'object' || !('part' in option)) return
    const part = String(option.part)
    parts.set(part, [...(parts.get(part) ?? []), keys[i]])
  })
  return parts
}

// The confidence of a question of several parts, `{ parts }`, as confidenceOf
// gives it. Each entry is a part of the question's options (`partKeys`, when
// given), named once, with `option` that part's recommended key, one of its
// options, and either that part's evaluated readings or `noConfidence`, the
// reason it has none. Nothing stands beside `parts`.
function partsOf(given, partKeys) {
  const { parts } = given
  if (!Array.isArray(parts) || parts.length === 0) return { problem: 'its "parts" is not a list of one or more' }
  const beside = Object.keys(given).filter((key) => key !== 'parts')
  if (beside.length > 0) return { problem: 'it has ' + beside.map((key) => '"' + key + '"').join(', ') + ' beside its "parts"' }
  const found = []
  for (let i = 0; i < parts.length; i += 1) {
    const one = parts[i]
    if (one === null || typeof one !== 'object' || Array.isArray(one) || !isText(one.part)) return { problem: 'its "parts" entry ' + (i + 1) + ' names no part' }
    const part = one.part.trim()
    const at = 'its part ' + part
    if (found.some((seen) => seen.part === part)) return { problem: at + ' is listed twice' }
    const keys = partKeys === undefined ? undefined : partKeys.get(part)
    if (partKeys !== undefined && keys === undefined) return { problem: at + ' is no part of the question\'s options' }
    if (!isText(one.option)) return { problem: at + ' names no recommended option' }
    const option = one.option.trim()
    if (keys !== undefined && !keys.includes(option)) return { problem: at + ' recommends ' + option + ', no option of its part' }
    if ('noConfidence' in one) {
      if ('evaluation' in one) return { problem: at + ' has a "noConfidence" beside its readings' }
      if (!isText(one.noConfidence)) return { problem: at + ' has a "noConfidence" that is not text' }
      found.push({ part, option, none: one.noConfidence.trim() })
      continue
    }
    if (!('evaluation' in one)) return { problem: at + ' has neither readings nor a "noConfidence"' }
    const evaluated = evaluatedOf(one, option, keys)
    if (evaluated.problem !== undefined) return { problem: at + ': ' + evaluated.problem }
    found.push({ part, option, confidence: evaluated.confidence })
  }
  return { parts: found }
}

// A confidence Jev evaluated, as confidenceOf gives it; `recommended` the
// option the recommendation names, and `keys`, when given, the keys of the
// question's options (of its part, in a question of several parts).
function evaluatedOf(given, recommended, keys) {
  if (!isText(given.by)) return { problem: 'its "by" is not text naming its model' }
  if (!isText(given.evaluation)) return { problem: 'its "evaluation" is not text' }
  const confidence = { by: given.by.trim(), evaluation: given.evaluation.trim() }
  for (const [key] of READINGS) {
    if (!(key in given)) return { problem: 'its "' + key + '" is missing' }
    const read = readingOf('its "' + key + '"', key, given[key])
    if (read.problem !== undefined) return read
    confidence[key] = read.reading
  }
  if (LETTERED.every((key) => confidence[key] === null)) return { problem: 'it has none of "choice", "noul" and "score"' }
  const byOption = optionsOf(given, confidence, recommended, keys)
  if (byOption.problem !== undefined) return byOption
  confidence.options = byOption.options
  confidence.jevChoice = byOption.jevChoice
  const { changes } = given
  if (!Array.isArray(changes) || changes.length < 1 || changes.length > 2) return { problem: 'its "changes" is not one or two lines' }
  confidence.changes = []
  for (let i = 0; i < changes.length; i += 1) {
    const line = changes[i]
    if (line === null || typeof line !== 'object' || !isText(line.text)) return { problem: 'its "changes" line ' + (i + 1) + ' has no text' }
    if (!Array.isArray(line.by) || line.by.length === 0 || !line.by.every(isText)) return { problem: 'its "changes" line ' + (i + 1) + ' is tagged with no name' }
    confidence.changes.push({ text: line.text.trim(), by: line.by.map((name) => name.trim()) })
  }
  return { confidence }
}

// An evaluated confidence's readings by option: { options, jevChoice }, the
// list as confidenceOf gives it and the key Jev's Choice picks, both null for
// a proposal of its own, which only a question with no options has; or
// { problem }. `confidence` holds the readings already read, which say which
// readings each option has: an option has a reading exactly when the
// recommendation has it. The recommended option is among the options, with
// the same values, and every option is one of `keys` when they are given.
// `jevChoice` names an option when a Choice was asked, one whose Choice no
// other option's passes, and is null when none was.
function optionsOf(given, confidence, recommended, keys) {
  if (!('options' in given)) return { problem: 'its "options" is missing' }
  if (!('jevChoice' in given)) return { problem: 'its "jevChoice" is missing' }
  const { options, jevChoice } = given
  if (options === null) {
    if (jevChoice !== null) return { problem: 'its "jevChoice" is set with no "options"' }
    if (keys !== undefined && keys.length > 0) return { problem: 'its "options" is null on a question with options' }
    return { options: null, jevChoice: null }
  }
  if (!Array.isArray(options) || options.length === 0) return { problem: 'its "options" is not a list of options or null' }
  const found = []
  for (let i = 0; i < options.length; i += 1) {
    const one = options[i]
    const which = 'its "options" entry ' + (i + 1)
    if (one === null || typeof one !== 'object' || Array.isArray(one) || !isText(one.option)) return { problem: which + ' names no option' }
    const option = one.option.trim()
    if (found.some((seen) => seen.option === option)) return { problem: which + ' names ' + option + ' a second time' }
    if (keys !== undefined && keys.length > 0 && !keys.includes(option)) return { problem: which + ' names ' + option + ', which is no option of the question' }
    const readings = { option }
    for (const key of LETTERED) {
      const given = one[key] ?? null
      if ((given === null) !== (confidence[key] === null)) {
        return { problem: which + (given === null ? ' has no "' : ' has a "') + key + '", which the recommendation ' + (given === null ? 'has' : 'has not') }
      }
      const read = readingOf(which + '\'s "' + key + '"', 'option', given)
      if (read.problem !== undefined) return read
      readings[key] = read.reading
      if (option === recommended && read.reading !== null && read.reading.value !== confidence[key].value) {
        return { problem: which + '\'s "' + key + '" is ' + read.reading.value.toFixed(2) + ', and the recommendation\'s is ' + confidence[key].value.toFixed(2) }
      }
    }
    found.push(readings)
  }
  if (recommended !== '' && !found.some((one) => one.option === recommended)) return { problem: 'its "options" holds no readings of the recommended option ' + recommended }
  if (confidence.choice === null) {
    if (jevChoice !== null) return { problem: 'its "jevChoice" is set with no Choice asked' }
    return { options: found, jevChoice: null }
  }
  const picked = isText(jevChoice) ? found.find((one) => one.option === jevChoice.trim()) : undefined
  if (picked === undefined) return { problem: 'its "jevChoice" names none of its "options"' }
  const passing = found.find((one) => one.choice.value > picked.choice.value)
  if (passing !== undefined) return { problem: 'its "jevChoice" ' + picked.option + ' has a lower Choice than ' + passing.option }
  return { options: found, jevChoice: picked.option }
}

// One of an evaluated confidence's readings, `given` under `key`, as
// confidenceOf gives it: { reading }, null when it was not asked, else
// { value, letter } in two decimals, the recommendation's Choice (`key`
// "choice") also with `forward` and `reversed`; or { problem }, `which`
// naming it.
function readingOf(which, key, given) {
  if (given === null) return { reading: null }
  if (typeof given !== 'object' || Array.isArray(given)) return { problem: which + ' is not an object or null' }
  if (!isUnit(given.value)) return { problem: which + ' value is not a number from 0 to 1' }
  const hundredths = hundredthsOf(given.value)
  const [letter] = LETTERS.find(([, least]) => hundredths >= least)
  if (given.letter !== letter) return { problem: which + ' letter is ' + JSON.stringify(given.letter) + ', and ' + (hundredths / 100).toFixed(2) + ' is ' + letter }
  const reading = { value: hundredths / 100, letter }
  if (key === 'choice') {
    if (!(isUnit(given.forward) && isUnit(given.reversed))) return { problem: which + ' has no "forward" and "reversed" from 0 to 1' }
    reading.forward = hundredthsOf(given.forward) / 100
    reading.reversed = hundredthsOf(given.reversed) / 100
  }
  return { reading }
}

// A judged confidence, as confidenceOf gives it.
function judgedOf(given) {
  const { level, value, changes } = given
  if (!BANDS.some(([word]) => word === level)) return { problem: 'its "level" is not high, medium or low' }
  if (!(typeof value === 'number' && value >= 0 && value <= 1)) return { problem: 'its "value" is not a number from 0 to 1' }
  const hundredths = hundredthsOf(value)
  const [band] = BANDS.find(([, least]) => hundredths >= least)
  if (band !== level) return { problem: 'its "level" is ' + level + ', and ' + (hundredths / 100).toFixed(2) + ' is ' + band }
  if (typeof changes !== 'string' || changes.trim() === '') return { problem: 'it has no "changes" text' }
  const by = typeof given.by === 'string' && given.by.trim() !== '' ? given.by.trim() : undefined
  return { confidence: { level, value: hundredths / 100, changes: changes.trim(), ...(by === undefined ? {} : { by }) } }
}

// The full text's lines for a recommendation's confidence, as confidenceOf
// gives it, or for the reason it has none; in a question of several parts,
// each part's under a line "Part <part>:".
function confidenceLines({ confidence, none, parts }) {
  if (parts !== undefined) return parts.flatMap((one) => ['Part ' + one.part + ':', ...confidenceLines(one)])
  if (none !== undefined) return ['Confidence: none, ' + none + (/[.!?]$/.test(none) ? '' : '.')]
  if (confidence === undefined) return []
  if (confidence.evaluation === undefined) {
    const giver = confidence.by === undefined ? '' : ', by ' + confidence.by
    return ['Confidence: ' + confidence.level + ', ' + confidence.value.toFixed(2) + giver + '. Would change it: ' + confidence.changes]
  }
  const said = (reading) => reading.letter + ' ' + reading.value.toFixed(2)
  const lettered = READINGS.filter(([key]) => LETTERED.includes(key) && confidence[key] !== null).map(([key, name]) => {
    const reading = confidence[key]
    const orders = key === 'choice' ? ' (' + reading.forward.toFixed(2) + ' and ' + reading.reversed.toFixed(2) + ' reversed)' : ''
    return name + ' ' + said(reading) + orders
  })
  const fits = confidence.anyFits === null ? '' : '; any option fits: ' + said(confidence.anyFits)
  return [
    'Confidence (' + confidence.by + '): ' + lettered.join(', ') + fits + '.',
    ...confidence.changes.map((line) => 'Would change it (' + line.by.join(', ') + '): ' + line.text),
  ]
}

// Jev's tags on the options of an evaluated confidence, as confidenceOf gives
// it: a Map from an option's key to { choice, noul, score }, each a letter,
// holding only the readings tagged. The option Jev's Choice picks
// (`jevChoice`) is tagged with each of its readings that was asked; every
// other option with its Noul when that is higher than the picked option's
// Noul, and with its Score likewise. Empty for a proposal of its own
// (`options` null), which has no option to tag, and when Jev picked none of
// the options it read.
function tagsOf(confidence) {
  const tags = new Map()
  if (confidence.options === null || confidence.jevChoice === null) return tags
  const picked = confidence.options.find((one) => one.option === confidence.jevChoice)
  for (const one of confidence.options) {
    const shown = {}
    for (const key of LETTERED) {
      const reading = one[key]
      if (reading === null) continue
      if (one === picked || (picked[key] !== null && reading.value > picked[key].value)) shown[key] = reading.letter
    }
    if (Object.keys(shown).length > 0) tags.set(one.option, shown)
  }
  return tags
}

// The parts of a question of several parts that are before the person now:
// { parts, isPut, text }, `parts` the names of the parts in the order its
// options give them. Put one part at a time, they are the parts its last put
// put (`partsPut`, when its `ts` is the time of the last `asked`), with
// `isPut` true and `text` the part or parts as put; else they are its open
// parts, those `answer.parts` does not answer, or every part when it answers
// them all. Undefined for a question no option of which names a part.
function partsNow(q) {
  const parts = partKeysOf(q)
  if (parts.size === 0) return undefined
  const put = q.partsPut
  const lastAsked = Array.isArray(q.asked) && q.asked.length > 0 ? Date.parse(q.asked[q.asked.length - 1]) : NaN
  if (put !== null && typeof put === 'object' && Array.isArray(put.parts) && !Number.isNaN(lastAsked) && Date.parse(put.ts) === lastAsked) {
    const named = new Set(put.parts.map(String))
    const shown = [...parts.keys()].filter((part) => named.has(part))
    if (shown.length > 0) return { parts: shown, isPut: true, text: isText(put.text) ? put.text.trim() : undefined }
  }
  const given = q.answer !== null && typeof q.answer === 'object' && Array.isArray(q.answer.parts) ? q.answer.parts : []
  const answered = new Set(given.filter((one) => one !== null && typeof one === 'object' && one.part != null).map((one) => String(one.part)))
  const open = [...parts.keys()].filter((part) => !answered.has(part))
  return { parts: open.length > 0 ? open : [...parts.keys()], isPut: false }
}

// Parts named in words: "Part 4", "Parts 4 and 5", "Parts 4, 5 and 6".
function partsSaid(parts) {
  if (parts.length === 1) return 'Part ' + parts[0]
  return 'Parts ' + parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1]
}

// One log entry as the pane's question.
function questionOf(q) {
  const id = String(q.id ?? '')
  const text = typeof q.text === 'string' ? q.text : ''
  const firstLine = text.split(/\r\n|\r|\n/)[0].trim()
  const named = namedKeys(q.recommendation)
  const by = recommenderOf(q.recommendation)
  const keys = keysOf(q)
  const held = confidenceOf(q.recommendation, q)
  // In a question of several parts, the parts before the person now: only
  // their options, their recommended keys and their readings are written
  const now = partsNow(q)
  const isShown = (part) => now === undefined || now.parts.includes(part)
  const shownHeld = held.parts !== undefined ? { parts: held.parts.filter((one) => isShown(one.part)) } : held
  // Jev's tags by option key: from the one evaluated confidence, or from each
  // part's, whose options are its own
  const evaluated = held.parts !== undefined ? held.parts.map((one) => one.confidence) : [held.confidence]
  const tags = new Map(evaluated.filter((one) => one?.evaluation !== undefined).flatMap((one) => [...tagsOf(one)]))
  const shownKeys = []
  const options = []
  ;(Array.isArray(q.options) ? q.options : []).forEach((option, i) => {
    const key = keys[i]
    const isObject = option !== null && typeof option === 'object'
    if (isObject && 'part' in option && !isShown(String(option.part))) return
    const said = isObject && typeof option.text === 'string' ? option.text : ''
    const found = { label: said === '' ? key : key + ': ' + said, answer: id + ': ' + key }
    if (named.has(key)) found.recommended = true
    if (tags.has(key)) found.jev = tags.get(key)
    shownKeys.push(key)
    options.push(found)
  })
  // A part put alone is the question: its words as put, or its name; the
  // whole question follows its options, recommendation and readings
  const headline = now !== undefined && now.isPut ? (now.text ?? partsSaid(now.parts)) : undefined
  const full = [headline ?? text]
  if (options.length > 0) {
    full.push('')
    options.forEach((option) => full.push(option.label + (option.recommended === true ? ' (recommended)' : '')))
  }
  const recommendation = q.recommendation
  if (recommendation !== null && typeof recommendation === 'object') {
    const why = typeof recommendation.why === 'string' && recommendation.why.trim() !== '' ? ' Why: ' + recommendation.why.trim() : ''
    const given = String(recommendation.option ?? '').trim()
    // Of several parts some of which are left out, the keys it names of the
    // parts shown, when it names any
    const isCut = shownKeys.length < keys.length
    const ofParts = isCut ? [...named].filter((key) => shownKeys.includes(key)) : []
    const option = ofParts.length > 0 ? ofParts.join(', ') : given
    full.push('')
    full.push('Recommendation: ' + (option === '' ? '(none named)' : option) + (by === undefined ? '' : ', by ' + by) + '.' + why)
    full.push(...confidenceLines(shownHeld))
  }
  for (const added of Array.isArray(q.addedRecommendations) ? q.addedRecommendations : []) {
    if (added === null || typeof added !== 'object') continue
    const option = String(added.option ?? '').trim()
    const maker = typeof added.by === 'string' ? added.by.trim() : ''
    if (option === '' || maker === '') continue
    const why = typeof added.why === 'string' && added.why.trim() !== '' ? ' Why: ' + added.why.trim() : ''
    full.push('')
    full.push('Also recommended: ' + option + ', by ' + maker + ', as its own.' + why)
  }
  if (headline !== undefined && text !== '') {
    full.push('')
    full.push('The whole question:')
    full.push(text)
  }
  const shownLine = headline !== undefined ? headline.split(/\r\n|\r|\n/)[0].trim() : firstLine
  const found = { id, waiting: isWaiting(q), question: shownLine === '' ? id : shownLine, full: full.join('\n'), options }
  if (by !== undefined) found.recommendedBy = by
  if (held.confidence !== undefined && held.confidence.evaluation === undefined) {
    found.confidence = { level: held.confidence.level, value: held.confidence.value }
  }
  return found
}

// The items a question holds, each as one text: the `kind` and `ref` of every
// entry of its `blocks`.
function heldItems(q) {
  return (Array.isArray(q.blocks) ? q.blocks : [])
    .filter((block) => block !== null && typeof block === 'object')
    .map((block) => JSON.stringify([block.kind, block.ref]))
}

// The group of each open question: a Map from each entry of `queue` to the
// entries of its group, itself among them, in the order `queue` gives. Two
// questions are in one group when they hold the same item or the `blockedBy`
// of one names the other, and a group takes in every question linked to one of
// its own so; a question linked to none is a group of its own.
function groupsOf(queue) {
  // The place in `queue` of the question that stands for the group of the one
  // at each place: at first itself
  const lead = queue.map((q, place) => place)
  const leadOf = (place) => {
    let at = place
    while (lead[at] !== at) at = lead[at]
    return at
  }
  const join = (a, b) => {
    const one = leadOf(a)
    const other = leadOf(b)
    lead[Math.max(one, other)] = Math.min(one, other)
  }
  const placeOf = new Map(queue.map((q, place) => [q.id, place]))
  const holder = new Map()
  queue.forEach((q, place) => {
    for (const item of heldItems(q)) {
      if (holder.has(item)) join(holder.get(item), place)
      else holder.set(item, place)
    }
    for (const id of Array.isArray(q.blockedBy) ? q.blockedBy : []) {
      if (placeOf.has(id)) join(placeOf.get(id), place)
    }
  })
  const members = new Map()
  queue.forEach((q, place) => {
    const first = leadOf(place)
    if (!members.has(first)) members.set(first, [])
    members.get(first).push(q)
  })
  return new Map(queue.map((q, place) => [q, members.get(leadOf(place))]))
}

// The batch of each open question: a Map from each entry of `queue`, the open
// questions in the blocking order, to a whole number from 1, with no number
// left out. The batches are filled along `queue`, each to BATCH_SIZE. A
// question takes with it the rest of its group not yet in a batch, those
// pinned last left where they are; when they do not all fit in what is left of
// the batch, the batch closes and they open the next. A group longer than a
// batch fills whole batches, and the last of them stays open for what follows.
function batchesOf(queue) {
  const groups = groupsOf(queue)
  const batches = new Map()
  let batch = 1
  let inBatch = 0
  for (const q of queue) {
    if (batches.has(q)) continue
    const together = groups.get(q).filter((one) => one === q || (!batches.has(one) && one.pin !== 'last'))
    if (inBatch > 0 && inBatch + together.length > BATCH_SIZE) {
      batch += 1
      inBatch = 0
    }
    for (const one of together) {
      if (inBatch === BATCH_SIZE) {
        batch += 1
        inBatch = 0
      }
      batches.set(one, batch)
      inBatch += 1
    }
  }
  return batches
}

// The open questions in the order written: waiting first, then the rest, each
// in the blocking order; each with the batch it is in.
// `states`, when given, is a Map from a question's id to its readiness.
// `lacks`, when given, is the Archivist's incompleteWhy: a question it finds
// something lacking in waits on no one.
function exportQuestions(rows, order, states, lacks) {
  const { queue } = order(rows)
  const batches = batchesOf(queue)
  const waits = (q) => isWaiting(q) && (lacks === undefined || lacks(q).length === 0)
  const waiting = queue.filter(waits)
  const rest = queue.filter((q) => !waits(q))
  return [...waiting, ...rest].map((q) => {
    const state = states ? states.get(q.id) : undefined
    return { ...questionOf(q), waiting: waits(q), batch: batches.get(q), ...(state === undefined ? {} : { readiness: state }) }
  })
}

// The Archivist's test of a question that can be answered as written, checked
// on the open questions; or why it cannot be used.
function lacksTest(rows, script) {
  if (typeof script.incompleteWhy !== 'function') return { problem: 'the script exports no incompleteWhy()' }
  try {
    for (const q of rows) if (q.status === 'open' && !Array.isArray(script.incompleteWhy(q))) return { problem: 'incompleteWhy() gives no list' }
  } catch (error) {
    return { problem: error.message }
  }
  return { lacks: script.incompleteWhy }
}

// The readiness words the pane draws, by the script's states
const READINESS = { unchecked: 'Unchecked', valid: 'Valid', 'context-prepped': 'Context-Prepped', evaluated: 'Evaluated' }
// How many places of the blocking order are given their readiness
const READINESS_PLACES = 10

// A Map from the id of each question in the first ten places to its
// readiness word; or why it could not be read.
function readinessStates(rows, script, given) {
  if (typeof script.readinessFor !== 'function') return { problem: 'the script exports no readinessFor()' }
  let list
  try {
    list = script.readinessFor(rows, given)
  } catch (error) {
    return { problem: error.message }
  }
  return { states: new Map(list.filter((r) => r.place <= READINESS_PLACES && READINESS[r.state] !== undefined).map((r) => [r.id, READINESS[r.state]])) }
}

// The open questions whose confidence or "noConfidence" is malformed, in the
// blocking order,
// each as { id, problem }: what the list written leaves out.
function leftOut(rows, order) {
  return order(rows).queue
    .map((q) => ({ id: String(q.id ?? ''), problem: confidenceOf(q.recommendation, q).problem }))
    .filter((one) => one.problem !== undefined)
}

// lanes.json as an object, with its time and size; or why not.
function readLanes(file) {
  let text
  let stat
  try {
    stat = fs.statSync(file)
    text = fs.readFileSync(file, 'utf8')
  } catch (error) {
    return { problem: file + ' could not be read (' + error.message + '); the exporter adds to it and does not create it' }
  }
  let data
  try {
    data = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)
  } catch (error) {
    return { problem: file + ' is not JSON (' + error.message + ')' }
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return { problem: file + ' is not a JSON object' }
  return { data, stamp: stat.mtimeMs + ' ' + stat.size }
}

// Writes the text to the file whole: to a new file beside it, flushed, then
// renamed over it, so that a reader sees the old file or the new, never a part.
function writeAtomically(file, text) {
  const temp = path.join(path.dirname(file), '.' + path.basename(file) + '.' + process.pid + '.' + Date.now() + '.tmp')
  const fd = fs.openSync(temp, 'wx')
  try {
    fs.writeSync(fd, text)
    fs.fsyncSync(fd)
  } finally {
    fs.closeSync(fd)
  }
  try {
    fs.renameSync(temp, file)
  } catch (error) {
    try {
      fs.unlinkSync(temp)
    } catch {
      // The temporary file is gone already
    }
    throw error
  }
}

function main() {
  let order
  let script
  try {
    script = require(orderPath)
    order = script.order
  } catch (error) {
    console.error('the blocking order could not be loaded from ' + orderPath + ': ' + error.message)
    return 2
  }
  if (typeof order !== 'function') {
    console.error(orderPath + ' exports no order()')
    return 2
  }
  let log
  try {
    log = readLog(logPath)
  } catch (error) {
    console.error('the question log could not be read: ' + error.message)
    return 2
  }
  log.bad.forEach((line) => console.error(logPath + ': line ' + line + ' is not JSON and is left out'))
  const read = readinessStates(log.rows, script, { teamDir: path.dirname(logPath), ledgerPath, work: workPath })
  if (read.problem !== undefined) console.error('the readiness could not be read and is left out: ' + read.problem)
  const test = lacksTest(log.rows, script)
  if (test.problem !== undefined) console.error('whether a question can be answered as written could not be read, and waiting is told without it: ' + test.problem)
  const questions = exportQuestions(log.rows, order, read.states, test.lacks)
  const left = leftOut(log.rows, order)
  left.forEach((one) => console.error(logPath + ': ' + one.id + ': the confidence of its recommendation is malformed and is left out: ' + one.problem))
  const isShort = log.bad.length > 0 || left.length > 0 || read.problem !== undefined || test.problem !== undefined
  const waiting = questions.filter((q) => q.waiting).length
  if (isDryRun) {
    console.log(JSON.stringify(questions, null, 2))
    console.error('dry run: ' + questions.length + ' open questions, ' + waiting + ' waiting on you; nothing written')
    return isShort ? 1 : 0
  }
  // lanes.json is read, merged and written; when it changed while the new text
  // was being made, it is read again, three times at most
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const lanes = readLanes(lanesPath)
    if (lanes.problem !== undefined) {
      console.error(lanes.problem)
      return 2
    }
    // Every other key keeps its value and its place; "questions" keeps its
    // place when it had one, and goes last when it is new
    const merged = { ...lanes.data, questions }
    const text = JSON.stringify(merged, null, 2) + '\n'
    const now = readLanes(lanesPath)
    if (now.problem !== undefined || now.stamp !== lanes.stamp) continue
    try {
      writeAtomically(lanesPath, text)
    } catch (error) {
      console.error(lanesPath + ' could not be written: ' + error.message)
      return 2
    }
    console.log('wrote ' + questions.length + ' open questions (' + waiting + ' waiting on you) into ' + lanesPath)
    return isShort ? 1 : 0
  }
  console.error(lanesPath + ' changed under the exporter three times running; nothing written')
  return 2
}

if (require.main === module) {
  try {
    process.exitCode = main()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 2
  }
}
module.exports = { exportQuestions, readinessStates, lacksTest, questionOf, isWaiting, namedKeys, recommenderOf, writeAtomically, groupsOf, batchesOf, confidenceOf, confidenceLines, tagsOf, keysOf, partKeysOf, leftOut }

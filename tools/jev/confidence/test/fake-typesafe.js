// A stand-in for TypeSafe's System One endpoint, on a local port, for the tests of confidence.js and
// evaluate.js. It records each request (headers and parsed body) and answers by `reply`, a function of
// the request; the default answers every question it was asked:
//   choice  `pick` (a map of question id to option name) gets 0.8, the rest share 0.2; with no pick,
//           the first option gets 0.8
//   noul    `noul` (a number, or a map of question id to number), default 0.77
//   score   `score` (default 3.64)
// each in the spec's answer shape, with usage.input_tokens the body's bytes / 3, rounded up, and model
// `jev-1.14.0`.
'use strict';
const http = require('http');

// Each answer in the exact shape of the OpenAPI spec's ChoiceAnswer, NoulAnswer and ScoreAnswer.
function answerAll(body, cfg = {}) {
  const answers = {};
  for (const [id, q] of Object.entries(body.questions || {})) {
    if (q.type === 'choice') {
      const names = Object.keys(q.criteria);
      const pick = (cfg.pick && cfg.pick[id]) || names[0];
      const rest = names.length > 1 ? 0.2 / (names.length - 1) : 0;
      const probabilities = Object.fromEntries(names.map(n => [n, n === pick ? (names.length > 1 ? 0.8 : 1) : rest]));
      answers[id] = { type: 'choice', choice: pick, confidence: 0.7, probabilities };
    } else if (q.type === 'noul') {
      const p = typeof cfg.noul === 'number' ? cfg.noul : (cfg.noul && cfg.noul[id] !== undefined ? cfg.noul[id] : 0.77);
      answers[id] = { type: 'noul', noul: p };
    } else if (q.type === 'score') {
      answers[id] = {
        type: 'score', score: cfg.score !== undefined ? cfg.score : 3.64, confidence: 0.55,
        legend: Object.fromEntries(q.criteria.map((c, i) => [String(i), c])),
        probabilities: Object.fromEntries(q.criteria.map((c, i) => [String(i), i === q.criteria.length - 1 ? 0.72 : 0.28 / (q.criteria.length - 1)])),
      };
    }
  }
  return answers;
}

async function start() {
  const requests = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', c => { raw += c; });
    req.on('end', async () => {
      let body = null;
      try { body = JSON.parse(raw); } catch (e) { /* recorded as null */ }
      const entry = { headers: req.headers, raw, body, bytes: Buffer.byteLength(raw) };
      requests.push(entry);
      const r = await fake.reply(entry, requests.length);
      if (fake.delayMs) await new Promise(ok => setTimeout(ok, fake.delayMs));
      res.writeHead(r.status || 200, { 'Content-Type': 'application/json', ...(r.headers || {}) });
      res.end(typeof r.body === 'string' ? r.body : JSON.stringify(r.body));
    });
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const fake = {
    url: `http://127.0.0.1:${server.address().port}/v1/systemone`,
    requests,
    delayMs: 0,
    cfg: {},
    reply: entry => fake.ok(entry),
    ok: entry => ({ status: 200, body: { model: 'jev-1.14.0', answers: answerAll(entry.body, fake.cfg), usage: { input_tokens: Math.ceil(entry.bytes / 3), output_tokens: 12 } } }),
    reset() { requests.length = 0; fake.delayMs = 0; fake.cfg = {}; fake.reply = entry => fake.ok(entry); },
    close: () => new Promise(ok => server.close(ok)),
  };
  return fake;
}

module.exports = { start, answerAll };

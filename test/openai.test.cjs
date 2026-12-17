const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const { join } = require('node:path');
const { openAI, MAX_CALLS } = require('../lib/openai.cjs');
const { landlord } = require('../answer.cjs');

const order = { instructions: 'Be Bert.', input: [{ role: 'user', content: 'A pint.' }] };
function response(status = 'completed') {
  return { ok: true, json: async () => ({ status, output: [
    { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Fourpence.' }] }
  ] }) };
}
function temporary(t) {
  const dir = fs.mkdtempSync(join(os.tmpdir(), 'bert-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('inspect the paid path with a fake transport, including the turn following a slip', async t => {
  const dir = temporary(t);
  const bodies = [];
  const fetchImpl = async (url, opts) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(opts.redirect, 'error');
    assert.ok(opts.signal instanceof AbortSignal);
    assert.equal(opts.method, 'POST');
    assert.equal(opts.headers.Authorization, 'Bearer stand-in');
    assert.ok(Buffer.byteLength(opts.body) <= 6000);
    bodies.push(JSON.parse(opts.body));
    return response();
  };
  let time = 0;
  const now = () => time;
  const bar = landlord({ model: openAI({ dir, now, fetchImpl, key: 'stand-in' }), now, random: () => 0 });
  for (const text of ['A pint.', 'Toast a wedding?', 'Next one?']) {
    assert.equal(await bar.answer({ id: 4, text, from: 'Hidden Name' }), 'Fourpence.');
    time += 5000;
  }
  assert.equal(bodies.length, 3);
  assert.equal(bodies[0].model, 'gpt-6-luna');
  assert.equal(bodies[0].store, false);
  assert.deepEqual(bodies[0].tools, []);
  assert.equal(bodies[0].reasoning.effort, 'none');
  assert.equal(bodies[0].max_output_tokens, 80);
  assert.match(bodies[1].instructions, /knead dough/);
  assert.equal(bodies[0].instructions, bodies[2].instructions);
  assert.doesNotMatch(JSON.stringify(bodies[2]), /knead dough|Hidden Name|stand-in/);
  assert.equal(fs.readFileSync(join(dir, '1970-01-01.count'), 'utf8'), '+++');
});

test('reservation precedes failed calls, survives restart, rolls over in UTC, fails closed on bad state', async t => {
  const dir = temporary(t), file = join(dir, '2026-12-17.count');
  let time = Date.parse('2026-12-17T23:59:59Z'), calls = 0;
  fs.writeFileSync(file, '+'.repeat(MAX_CALLS - 1));
  const logs = [];
  const opts = { dir, key: 'stand-in', now: () => time, log: line => logs.push(line), fetchImpl: async () => {
    calls++;
    throw new Error('redacted private text');
  } };
  assert.equal(await openAI(opts)(order), null);
  assert.equal(fs.statSync(file).size, 500);
  assert.equal(await openAI(opts)(order), null);
  assert.equal(calls, 1);
  time += 1000;
  await openAI(opts)(order);
  assert.equal(calls, 2);
  fs.writeFileSync(join(dir, '2026-12-18.count'), 'broken');
  await openAI(opts)(order);
  await openAI({ ...opts, dir: file })(order);
  assert.equal(calls, 2);
  assert.doesNotMatch(logs.join(' '), /redacted|stand-in|pint/);
});

test('oversize requests cost nothing, no retries on refusals, incomplete text never spoken', async t => {
  const dir = temporary(t);
  const results = [{ ok: false, status: 401 }, response('incomplete'), response()];
  const model = openAI({ dir, key: 'stand-in', fetchImpl: async () => results.shift() });
  assert.equal(await model({ ...order, instructions: '水'.repeat(2100) }), null);
  assert.equal(results.length, 3);
  assert.equal(await model(order), null);
  assert.equal(await model(order), null);
  assert.equal(await model(order), 'Fourpence.');
});

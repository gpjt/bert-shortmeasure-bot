#!/usr/bin/env node
// Private terminal rehearsal. No site connection or subprocess receives the key.
const { createInterface } = require('node:readline');
const { readFileSync } = require('node:fs');
const { parseEnv } = require('node:util');
const { join } = require('node:path');
const { homedir } = require('node:os');
const { landlord } = require('../answer.cjs');
const { openAI } = require('../lib/openai.cjs');

// Quote the entire draft, including trailing whitespace. Keep terminal escape
// sequences, bidi controls and forged extra lines inert and visible.
function showRejected(reason, text) {
  const quoted = JSON.stringify(text).replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu,
    c => '\\u{' + c.codePointAt(0).toString(16) + '}');
  console.log('[Rejected draft — ' + reason + '] ' + quoted);
}

async function audition() {
  const log = line => console.error('[' + line + ']');
  let model;
  if (process.argv[2] === '--live') {
    const file = join(homedir(), '.config/wwwad/bert-openai.env');
    let key;
    try { key = parseEnv(readFileSync(file, 'utf8')).OPENAI_API_KEY; } catch {}
    if (!key?.trim()) {
      log('No OpenAI key in ~/.config/wwwad/bert-openai.env. See README.md.');
      process.exitCode = 1;
      return;
    }
    model = openAI({ key, log });
    log('Live audition. Messages may go to OpenAI and cost money. Allow five seconds between orders.');
  } else {
    log('Offline rehearsal. Scripted lines only. No API calls.');
  }
  const bar = landlord({ model, log, onRejected: showRejected });
  log('Type a line or /new for another customer. /quit closes the pub.');
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of lines) {
    if (!line.trim()) continue;
    if (line.trim() === '/quit') break;
    if (line.trim() === '/new') { bar.clear(); log('Fresh customer.'); continue; }
    const text = line.trim().replace(/^(?:bert(?:ram)?(?: shortmeasure)?|shortmeasure)\b[\s,:;.!?-]*/i, '');
    const said = await bar.answer({ id: 1, text });
    if (said) console.log('Bert: ' + said);
  }
  bar.clear();
}

if (require.main === module) {
  audition().catch(() => { console.error('Audition failed.'); process.exitCode = 1; });
}

module.exports = { showRejected };

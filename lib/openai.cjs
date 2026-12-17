// Paid path, opt-in. No retries, tools, server-side conversation or provider error logging.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const MAX_INPUT_BYTES = 6000;
const MAX_CALLS = 500;  // 1/1000 USD reserved per attempt, including failures. See README for prices.

// One byte per attempt, flushed before the network call. Append, then check the
// size again: simultaneous processes sharing a local directory can lose a slot
// but cannot both spend the last one. Only the day and total survive a restart.
function reserve(dir, time) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, new Date(time).toISOString().slice(0, 10) + '.count');
  const fd = fs.openSync(file, 'a+', 0o600);
  try {
    if (fs.fstatSync(fd).size >= MAX_CALLS || /[^+]/.test(fs.readFileSync(fd, 'utf8'))) return false;
    fs.writeFileSync(fd, '+');
    fs.fsyncSync(fd);
    return fs.fstatSync(fd).size <= MAX_CALLS;
  } finally { fs.closeSync(fd); }
}

function openAI({ key, dir = path.join(os.homedir(), '.local/state/bert-shortmeasure'),
  fetchImpl = fetch, now = Date.now, log = () => {} }) {
  if (!key?.trim()) throw new Error('Missing OpenAI key');
  return async ({ instructions, input }) => {
    const body = JSON.stringify({
      model: 'gpt-6-luna', reasoning: { effort: 'none' }, store: false, tools: [],
      max_output_tokens: 80, instructions, input
    });
    if (Buffer.byteLength(body) > MAX_INPUT_BYTES || input.length > 13) {
      log('Request too large.'); return null;
    }
    try {
      if (!reserve(dir, now())) { log('Daily allowance exhausted or invalid.'); return null; }
    } catch { log('Could not reserve daily allowance.'); return null; }

    try {
      const result = await fetchImpl('https://api.openai.com/v1/responses', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body
      });
      if (!result.ok) {
        log(result.status === 401 ? 'OpenAI authentication failed.' : 'OpenAI request refused.');
        return null;
      }
      const data = await result.json();
      const messages = data.output?.filter(item => item.type === 'message');
      const message = messages?.[0];
      if (data.status !== 'completed' || messages?.length !== 1 || message.role !== 'assistant' ||
          message.content?.length !== 1 || message.content[0].type !== 'output_text') {
        log('No complete model reply.'); return null;
      }
      return message.content[0].text;
    } catch { log('Model unavailable or timed out.'); return null; }
  };
}

module.exports = { openAI, MAX_INPUT_BYTES, MAX_CALLS };

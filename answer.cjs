// One landlord per room. Only cleaned speech and the same connection's recent
// exchanges reach the model. Display names and connection IDs are never sent.
const { wwwadCleanText, WWWAD_SAY_LENGTH } = require('wwwad-core/client/wwwad.js');
const { VOICE, HINTS, serviceSlip, occasion, local, repertoire, rejectionReason, AM_A_BOT } = require('./lib/character.cjs');
const { MAX_INPUT_BYTES } = require('./lib/openai.cjs');

const IDLE = 10 * 60_000;
const RARE_QUIET = 5 * 60_000;

function request({ history, bridge }, text, { rare, slip }) {
  let cue;
  if (rare !== -1) {
    cue = 'For this answer only, a memory you might let slip if natural. Leave it unexplained, or say nothing about it. ' + HINTS[rare][1];
  } else if (slip) {
    cue = 'Answer in your own words, letting this detail slip in passing. Keep a straight face and leave it unexplained. ' + slip;
  } else {
    cue = occasion(text, history.at(-1)?.said, bridge);
  }
  const instructions = cue ? VOICE + '\n' + cue : VOICE;
  const input = history.flatMap(pair => [
    { role: 'user', content: pair.text }, { role: 'assistant', content: pair.said }
  ]);
  input.push({ role: 'user', content: text });
  // Leave space for model settings. Never split an exchange or drop today's question.
  while (input.length > 1 && Buffer.byteLength(JSON.stringify({ instructions, input })) > MAX_INPUT_BYTES - 256) {
    input.splice(0, 2);
  }
  return { instructions, input };
}

function landlord({ model = null, now = Date.now, random = Math.random, log = () => {}, onRejected } = {}) {
  const customers = new Map();
  let busy = false, lastCall = -Infinity, lastRare = -Infinity, lastHint = -1, choice = 0;

  function forget(id) {
    clearTimeout(customers.get(id)?.timer);
    customers.delete(id);
  }
  function clear() { for (const id of customers.keys()) forget(id); }

  function rareClue(text, time) {
    if (time - lastRare < RARE_QUIET) return -1;
    const matches = HINTS.flatMap(([topic], i) => topic.test(text) ? [i] : []);
    if (matches.length !== 1 || matches[0] === lastHint || random() >= 0.1) return -1;
    lastRare = time;
    lastHint = matches[0];
    return lastHint;
  }

  async function answer({ id, text }) {
    text = wwwadCleanText(text, WWWAD_SAY_LENGTH).toWellFormed();
    const fixed = local(text);
    if (fixed) return fixed;
    const time = now();
    if (time - customers.get(id)?.seen >= IDLE) forget(id);
    const customer = customers.get(id) || { history: [], call: -Infinity, bridge: random() < 0.5 };
    if (model && (busy || time - lastCall < 2000 || time - customer.call < 5000)) {
      log('Still serving. Try again in a moment.');
      return null;
    }
    customers.set(id, customer);
    clearTimeout(customer.timer);
    customer.seen = time;
    customer.timer = setTimeout(() => forget(id), IDLE).unref();

    let said, rare = -1, slip = null;
    if (!customer.history.some(pair => pair.hinted)) {
      if (model) rare = rareClue(text, time);
      if (rare === -1) {
        const detail = serviceSlip(text, customer.history);
        if (detail && random() < 0.5) slip = detail;
      }
    }
    if (model) {
      busy = true;
      lastCall = customer.call = time;
      try {
        const response = await model(request(customer, text, { rare, slip }));
        if (customers.get(id) !== customer || now() - time > 10_000) return null;
        if (response != null) {
          const reason = rejectionReason(response);
          if (!reason) said = wwwadCleanText(response, 200);
          // Both the text and the reason can contain chat. Only the private audition sees them.
          else if (onRejected && typeof response === 'string') onRejected(reason, response);
          else log('Discarded unsuitable model reply.');
        }
      } catch { log('Model unavailable.'); }
      finally { busy = false; }
      if (customers.get(id) !== customer || now() - time > 10_000) return null;
    }
    if (!said) said = slip || repertoire(text, customer.history.at(-1)?.said, choice++);
    customer.history.push({ text, said, hinted: rare !== -1 || !!slip });
    if (customer.history.length > 6) customer.history.shift();
    return said;
  }

  return { answer, forget, clear };
}

module.exports = { landlord, AM_A_BOT };

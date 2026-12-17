// What the bot says back. This is the file to change first: everything else is the plumbing of being present in a place.
//
// answer(heard) is called for each line that was said to the bot (bot.cjs decides which lines those are), with
//   heard.text    what was said, cleaned, and without the bot's name if the line began with it. May be empty: "Echo?"
//   heard.from    the name of who said it, cleaned
//   heard.named   true if they used the bot's name, false if they were only standing near
//   heard.name    the bot's own name, as the site's owner gave it
// It returns what to say, or null to say nothing. It may also return a promise of one of those, so a bot that has to ask
// something else for its answer (a model, a database, another service) can be written here without touching bot.cjs.
// Whatever it returns is cleaned and cut to the length of one line before it is said.
//
// Both text and from were typed by a stranger. Treat them as untrusted wherever they go next.

// What it says to someone who asks what it is. A bot must be able to say so: keep a rule like this whatever else changes.
const AM_A_BOT = 'I am a bot. I repeat what is said to me, and that is all I do.';
const ASKS_WHAT_IT_IS = /\b(bot|robot|ai|human|real|person|program|machine)\b/i;

function answer(heard) {
  if (!heard.text) return null;                            // its name alone: nothing to repeat
  if (ASKS_WHAT_IT_IS.test(heard.text)) return AM_A_BOT;
  return heard.from + ': ' + heard.text;
}

module.exports = { answer, AM_A_BOT };

# Notes for the maintainer of gpjt/wwwad-bot-template

**Handover complete, 18 December 2026.** The maintainer reviewed and
addressed these suggestions in the [bot template through `528ee88`](https://github.com/gpjt/wwwad-bot-template/blob/528ee88e9a23fa6ce5b20d1212e32939a6fd22bbcfe451cbf59e362b6230e088/CHANGES.md).
The notes below describe the original trial and are kept for reference.

We took [the unmodified template](https://github.com/gpjt/bert-shortmeasure-bot/tree/797321af266c5cfd5770275644e79dea18f84410d6f7ab0bdc6c7b945454368a)
through to a [working deployment](https://github.com/gpjt/bert-shortmeasure-bot/tree/32ca8fd0a9f7099bb86f3af783f525066a32646c099dc9653ae584c48208eee2)
on 17 December 2026. Bert Shortmeasure serves customers at The Alchemist's
Arms in [Tallowwick](https://tallowwick.gpjt.dev/). He uses a language
model and an ordinary visitor avatar. The scene needed no code changes.

## Suggested priorities

1. **Protect credentials and chat.** In `docs/RUNNING.md`, extract only
   the bot key and preserve existing registrations. In `bot.cjs`, keep
   exception text from external services out of the log.
2. **Make the scene boundary explicit.** Put the rule about third-party
   bots in both `README.md` and `AGENTS.md`. This was the main design
   assumption we needed the owner to clarify.
3. **Show how to handle slow replies.** Pass the connection ID to
   `answer.cjs`, check for departures before speaking and explain where
   to limit concurrent requests. Keep the starter bot simple. The paid
   model and systemd examples below can be optional reading.

## Baseline

All nine tests passed on the unmodified checkout with Node 25.6.0 and
uv 0.9.30, including the standing and walking cases on a local WWWAD
server. The README and AGENTS.md made the division between hearing,
answering and movement easy to find. Please keep the injectable reply
function and the terminal test environment.

## Keep scenes independent of individual bots

The owner clarified this design rule during the avatar discussion.
Please put it near the start of the template README and in AGENTS.md.
A third party should be able to ask a site owner for a bot name and
authentication key, then run their own bot. Registering the name and
key on the server is the only site setup a new bot should require.
Adding a bot should never require editing, rebuilding or redeploying
the scene.

The template already keeps bot code in a separate repository. The
missing point is that the scene must also work without knowing who
any individual bot is. Core's BOT badge applies to every bot. Avoid
scene code that recognises a particular name, colour or position and
gives that bot a special model or behaviour.

For example, we initially considered giving Bert a custom landlord
model in Tallowwick. We chose the same green swatch any visitor can
pick. The bot knows where the pub is. The pub knows nothing about Bert.

## Findings from reading the template

These observations refer to the starting code. Later sections cover
the tests we ran as Bert took shape.

- **Limit paid work before calling the model.** In `bot.cjs`, the delay
  between lines limits speech. Up to five asynchronous replies can be
  in progress together, and a faster second reply can be spoken first.
  Mention this in “Giving it a mind”. A test with two promises resolving
  in reverse order would make the distinction clear.
- **Pass a connection ID to the reply function.** The client supplies
  `person.id`, but `answer.cjs` only receives the display name for the
  speaker. Two visitors can choose the same name. An example of expiring
  in-memory context on leave and disconnect would help with both memory
  and rate limits. Don't treat the ID as a lasting identity.
- **Test the example disclosure rule with ordinary conversation.** The
  word “real” in “Is that real ale?” triggers the identity reply in
  `answer.cjs`. Show a positive and a negative example while preserving
  a direct answer to “Are you a real person?”
- **Allow for walls and short names.** Distance includes height but
  takes no account of walls. The default name check also expects the
  full registered name. Point out where to add room boundaries and
  aliases for a bot like Bert Shortmeasure.
- **Keep credentials separate.** In `docs/RUNNING.md` the local list
  example copies every line of the bot's environment file through a
  substitution. If a reader has added an API key to that file, it goes
  into the site's bot list too. Select only the bot key and explain
  that the example replaces an existing list. Avoid displaying a whole
  environment file when sharing a single key.
- **Keep logs free of conversations.** The catch block in `bot.cjs`
  logs the reply error's message verbatim. External providers can
  include submitted text in errors. Use a short error category and test
  with an exception containing a fake visitor message.

## Tests and terminal tools

The local server tests now exercise a customer leaving while a fake
model is thinking. We held a reply open, waited for the leave event,
then resolved it. A second customer heard only the answer to their own
question. This would be a useful template regression test. Check both
the end of the async call and the moment a queued answer is spoken.

In the template terminal tool, piped input starts a three-second exit
timer at EOF. By inspection, even three immediate answers spaced 2.2
seconds apart need longer than that. Consider waiting for pending
replies to drain, with a timeout. We kept the local-server tool and
added a separate serial terminal audition to inspect longer exchanges.

All 29 tests passed on the version deployed. Examples worth adapting
include [a visitor leaving during a reply](https://github.com/gpjt/bert-shortmeasure-bot/blob/32ca8fd0a9f7099bb86f3af783f525066a32646c099dc9653ae584c48208eee2/test/bot.test.cjs),
[independent conversations for visitors with the same name](https://github.com/gpjt/bert-shortmeasure-bot/blob/32ca8fd0a9f7099bb86f3af783f525066a32646c099dc9653ae584c48208eee2/test/answer.test.cjs)
and [a daily limit that survives a restart](https://github.com/gpjt/bert-shortmeasure-bot/blob/32ca8fd0a9f7099bb86f3af783f525066a32646c099dc9653ae584c48208eee2/test/openai.test.cjs).
The tests use a real local WWWAD server for the connection and a fake
transport for model calls. They require no paid credentials.

## Placement and character trials

A stand-in rendered in Tallowwick confirmed the value of the visual
placement check. A beer pump hid the first candidate's face. The
template's advice to look from the customer's position is worth keeping.
The owner then tried a live model in the terminal. An ordinary question
about the character's past elicited an almost verbatim description of
his hidden job. For the template's section on using models, suggest
testing a mundane opening conversation as well as deliberate probes.
Keep any facts a character must conceal out of the standing prompt.

The owner's second audition exposed the opposite problem. Reading the
code showed that none of the military questions in that exchange could
trigger a hint. We now use a fake model, clock and random source to
exercise both sides of each probability threshold. A short example of testing a conversation
across several turns would help authors of stateful bots.

## Local test across two machines

The owner ran Tallowwick on their workstation with development Google
sign-in. We ran Bert on a separate VM. With the default site command
the VM could resolve the workstation's address but got a refused
connection. The site listens on loopback by default. After the owner
enabled LAN access, we verified the watcher connection, then Bert's
position behind the bar. The owner confirmed the scripted beer order
worked in the pub.

Please mention the same-machine assumption in the local trial guide.
For a split setup, explain that the browser can still use its registered
loopback sign-in address while the bot connects through a tunnel or
over a trusted development LAN. Plain WebSocket sends the bot key
unencrypted. Keep a separate key for local tests.

The initial README asks authors to tell visitors somewhere they can
read that their text leaves the machine. I turned this into a required
visitor notice before enabling the model. The owner clarified that
they want the standard BOT mark and a straight answer when asked.
Please distinguish recommendations from protocol requirements here.

We tested the first nearby order and the exclusion of speech outside
the pub on a real local server with a fake model. We also verified that
Bert rejoined the workstation trial in OpenAI mode. The owner confirmed
that the live pub trial worked.

## Preparing the service

By inspection, the template service's `ProtectSystem=strict` and
`ProtectHome=true` prevent a bot keeping a persistent spending tally in
its usual home directory. A bot can connect and still give only scripted
answers if it cannot reserve a paid call. Mention `StateDirectory=` for
bots that need persistent state. Check that the first order increments
the tally, as well as checking that the bot joined.

The owner checked the live site's settings and found no bot list yet.
Distinguish enabling a first list (one server restart) from appending a
bot to an existing list (automatic reload). In a temporary directory
we tested retaining existing entries including a final line without a
newline, rejecting duplicate registration and protecting private files.

## Production verification

The owner followed the [production guide](https://github.com/gpjt/bert-shortmeasure-bot/blob/32ca8fd0a9f7099bb86f3af783f525066a32646c099dc9653ae584c48208eee2/docs/RUNNING.md#production-on-virtua)
and installed commit `32ca8fd` on the same host as Tallowwick.
The unit passed `systemd-analyze verify`. After the owner registered Bert
and enabled the site's first list, one restart brought Tallowwick back
up. No scene changes were needed. The owner enabled and started Bert,
then waited two seconds before checking the journal. It confirmed OpenAI
mode and a successful join at the bar. Allow time for the connection
when checking the journal. An active process alone doesn't prove the
site admitted the bot.

The owner reported that the live pub trial went well. The production
tally showed two model attempts and the journal showed no errors.
That confirmed the [service](https://github.com/gpjt/bert-shortmeasure-bot/blob/32ca8fd0a9f7099bb86f3af783f525066a32646c099dc9653ae584c48208eee2/deploy/bert.service) could write its tally.
We tested the daily cutoff and restart behaviour separately with a
fake model, without spending the live allowance.

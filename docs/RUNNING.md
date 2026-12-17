# Running the bot

## Local Tallowwick trial with Bert

The browser check on Vivian used Tallowwick's built page, a disposable
server and simulated sign-in. Bert appeared behind the bar, marked BOT,
and replied to a beer order. Site mode defaults to scripted replies. The
workstation trial below uses the owner's development Google sign-in.
The owner confirmed that they could see Bert and order a beer in the
workstation trial. The owner then confirmed the OpenAI trial worked.

On the workstation, generate a fresh development bot key. This refuses
to replace an existing file. Keep the key separate from the OpenAI key.

```bash
mkdir -p "$HOME/.config/wwwad" &&
node -e 'const key = require("node:crypto").randomBytes(32).toString("base64url");
require("node:fs").writeFileSync(process.argv[1], "WWWAD_BOT_KEY=" + key + "\n", {flag:"wx", mode:0o600});
console.log("Bert local key created")' "$HOME/.config/wwwad/bert-local.env"
```

On the workstation, make a private bot list just for this trial.
It registers Bert Shortmeasure and leaves any existing lists alone.
Expect `Bert local bot list created`.

```bash
node -e 'const fs = require("node:fs");
const dir = process.argv[1];
const key = fs.readFileSync(dir + "/bert-local.env", "utf8").match(/^WWWAD_BOT_KEY=([A-Za-z0-9_-]{43})$/m);
if (!key) throw Error("Missing or invalid local bot key");
fs.writeFileSync(dir + "/bert-local-bots.txt", "Bert Shortmeasure: " + key[1] + "\n", {flag:"wx", mode:0o600});
console.log("Bert local bot list created")' "$HOME/.config/wwwad"
```

Stop any running workstation preview on port 8780 with Ctrl-C. From
the workstation's Tallowwick checkout, start the site with the trial
list for this run. Only Bert is registered for this instance.

```bash
WWWAD_ALLOWED_BOTS="$HOME/.config/wwwad/bert-local-bots.txt" npm run serve -- --host 0.0.0.0
```

This listens on all interfaces. Use the direct connection only on a
trusted development network because the bot sends its local key over
unencrypted WebSocket. The default loopback listener needs a tunnel
for a bot on another machine.

Leave that terminal running. Open [the local site](http://127.0.0.1:8780/)
and check that you can join and see the Chat button using your existing
development sign-in. Bert will appear only once his process connects.

In a second terminal on the workstation, send just the development
bot key file to Vivian over SSH. Use Vivian's SSH address in place of
the example host. The remote shell creates the file privately and
refuses to overwrite it. Expect `Bert local key installed on Vivian`.

```bash
ssh -T giles@vivian 'umask 077; set -C; mkdir -p "$HOME/.config/wwwad" &&
  cat > "$HOME/.config/wwwad/bert-local.env" &&
  echo "Bert local key installed on Vivian"' < "$HOME/.config/wwwad/bert-local.env"
```

From Bert's checkout on Vivian, start the bot as a transient user
service. Replace `workstation` with the development machine's LAN
hostname. This trial uses scripted replies and only the local bot key.

```bash
systemd-run --user --unit=bert-local --collect --service-type=exec \
  --working-directory="$PWD" "$(command -v node)" \
  --env-file="$HOME/.config/wwwad/bert-local.env" bot.cjs \
  --url ws://workstation:8780/ws --at 7.62,0,-14.5 --yaw 180
```

In the workstation trial, Bert reported joining at those coordinates.
A separate watcher saw one bot at that spot facing into the room.
In the joined browser, choose **Places → The pub**, walk inside and
say “Bert, a small beer please.” Expect “Small Beer. Twopence, when
you have it.”

To stop the trial on Vivian, run this before shutting down the local
site so the bot won't keep trying to reconnect.

```bash
systemctl --user stop bert-local.service
```

For the local OpenAI trial, stop the scripted bot first. From the
same checkout on Vivian, use both private files. Replace `workstation`
as above. This shares the terminal audition's daily allowance and
sends eligible pub messages to OpenAI from the first order.

```bash
systemd-run --user --unit=bert-local --collect --service-type=exec \
  --working-directory="$PWD" "$(command -v node)" \
  --env-file="$HOME/.config/wwwad/bert-local.env" \
  --env-file="$HOME/.config/wwwad/bert-openai.env" bot.cjs \
  --url ws://workstation:8780/ws --at 7.62,0,-14.5 --yaw 180 --replies openai
```

Look for `OpenAI replies enabled.` and Bert's position in the journal.
This confirms the mode and connection. A model request happens only
when a customer speaks to him. The same stop command ends this trial.

## Production on virtua

Run these steps as the operator on the machine serving Tallowwick.
The unit connects directly to the WWWAD server on loopback. No change
to the scene, nginx or TLS is needed. The site already has the
`wwwad` user and group, Node, npm, Git and Python 3.

### Check the existing site

Expect `active`, `/usr/bin/node` and one bot list status. If the site
uses a different file or reports multiple settings, check with its
owner before continuing. Keep the contents of all key files private.

```bash
systemctl is-active tallowwick &&
sudo -u wwwad -H sh -c 'command -v node' &&
sudo awk '/^[[:space:]]*WWWAD_ALLOWED_BOTS[[:space:]]*=/{found=1; print $0 == "WWWAD_ALLOWED_BOTS=/etc/wwwad/tallowwick-bots.txt" ? "Standard bot list configured" : "Other bot list configured"} END{if (!found) print "No bot list configured"}' /etc/wwwad/tallowwick.env
```

### Install the code

For a fresh deployment, create a new directory and clone as the
service user. Check the commit against the version just pushed.
The final check should produce no errors.

```bash
sudo mkdir /opt/bert-shortmeasure-bot &&
sudo chown wwwad:wwwad /opt/bert-shortmeasure-bot &&
sudo -u wwwad -H git clone https://github.com/gpjt/bert-shortmeasure-bot.git /opt/bert-shortmeasure-bot &&
sudo -u wwwad -H bash -c 'cd /opt/bert-shortmeasure-bot && git log -1 --oneline && npm ci --omit=dev' &&
sudo systemd-analyze verify /opt/bert-shortmeasure-bot/deploy/bert.service &&
echo 'Bert installed and unit verified'
```

### Register Bert

Generate a fresh production key. This step refuses to replace an
existing key or add a second Bert. It preserves any other entries.
The site reads only its own list. systemd reads Bert's two private
files as root. Expect `Bert registered`.

```bash
sudo python3 - <<'PY'
import os, secrets, shutil
from pathlib import Path
os.umask(0o077)
directory = Path('/etc/wwwad')
bots = directory / 'tallowwick-bots.txt'
bots.touch(exist_ok=True)
shutil.chown(bots, user='root', group='wwwad')
bots.chmod(0o640)
entries = bots.read_text()
if any(line.partition(':')[0].strip().casefold() == 'bert shortmeasure' for line in entries.splitlines()):
    raise SystemExit('Bert is already listed')
key = secrets.token_urlsafe(32)
with (directory / 'bert.env').open('x') as out:
    out.write('WWWAD_BOT_KEY=' + key + '\n')
with bots.open('a') as out:
    if entries and not entries.endswith('\n'):
        out.write('\n')
    out.write('Bert Shortmeasure: ' + key + '\n')
print('Bert registered')
PY
```

**Only if the check reported `No bot list configured`**, add the
setting and restart the site once. Visitors will briefly disconnect
and their pages will reconnect. Expect `active`. An already configured
list is reread automatically when its contents change.

```bash
sudo sh -ec '
  file=/etc/wwwad/tallowwick.env
  if grep -q "^[[:space:]]*WWWAD_ALLOWED_BOTS[[:space:]]*=" "$file"; then
    echo "Bot list already configured"
    exit 1
  fi
  printf "\nWWWAD_ALLOWED_BOTS=/etc/wwwad/tallowwick-bots.txt\n" >> "$file"
' &&
sudo systemctl restart tallowwick &&
systemctl is-active tallowwick
```

### Set the OpenAI key

Use a dedicated project key. Paste it only at the hidden prompt on
the server. This creates a separate root-only file without replacing
an existing one. Expect `OpenAI key installed`.

```bash
sudo python3 -c '
import getpass, os, re, warnings
warnings.simplefilter("error", getpass.GetPassWarning)
key = getpass.getpass("OpenAI API key: ")
if not re.fullmatch(r"[a-zA-Z0-9_-]+", key):
    raise SystemExit("Empty or invalid key")
os.umask(0o077)
with open("/etc/wwwad/bert-openai.env", "x") as out:
    out.write("OPENAI_API_KEY=" + key + "\n")
print("OpenAI key installed")'
```

### Start and check

This enables paid replies subject to the [daily allowance](../README.md#how-the-allowance-works).
Expect `active`, `OpenAI replies enabled.` and
`Bert is standing at 7.62, 0, -14.5` once the connection opens.

```bash
sudo install -m 0644 /opt/bert-shortmeasure-bot/deploy/bert.service /etc/systemd/system/bert.service &&
sudo systemctl daemon-reload &&
sudo systemctl enable --now bert &&
sleep 2 &&
systemctl is-active bert &&
sudo journalctl -u bert -n 10 --no-pager
```

Sign in at [Tallowwick](https://tallowwick.gpjt.dev/), go to **Places
→ The pub** and look for Bert behind the bar with a BOT mark. Try
“Bert, what would you pour for a retired dragon hunter?” Look for a
reply that fits the question. Check that the byte count has increased
by one per model attempt, including any failed calls, and check the
journal for errors. The service records no dialogue.

```bash
sudo wc -c "/var/lib/bert-shortmeasure/$(date -u +%F).count"
sudo journalctl -u bert -n 10 --no-pager
```

If Bert connects but falls back to local lines, check for errors
reserving the allowance or authenticating to OpenAI. Keep
`StateDirectory=bert-shortmeasure` in the unit. It gives Bert a
persistent writable directory under `ProtectSystem=strict`.

### Updates and shutdown

To update after pushing a change, pull as the service user, verify
and reinstall the unit, then restart only Bert.

```bash
sudo -u wwwad -H bash -c 'cd /opt/bert-shortmeasure-bot && git pull --ff-only && npm ci --omit=dev' &&
sudo systemd-analyze verify /opt/bert-shortmeasure-bot/deploy/bert.service &&
sudo install -m 0644 /opt/bert-shortmeasure-bot/deploy/bert.service /etc/systemd/system/bert.service &&
sudo systemctl daemon-reload &&
sudo systemctl restart bert &&
systemctl is-active bert
```

To stop paid replies and take Bert out of the pub, disable the
service. This preserves the keys and the day's tally.

```bash
sudo systemctl disable --now bert
```

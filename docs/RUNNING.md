# Running the bot

Four ways, from the least to set up to the most:

1. `npm run talk`: in a terminal, with nothing set up. See `README.md`.
2. In a site of your own, on your own machine, to see it.
3. In a site on the web, from a terminal.
4. In a site on the web, left running: as a service on a machine of
   your own, or on PythonAnywhere (a paid account).

Status: written on 16 December 2026. Ways 1 and 2 were run that day,
with the template site. Ways 3 and 4 are the same commands that run
two other bots (`gpjt/ivo-bot`, `gpjt/flavio-bot`) on their owner's
machine, under different names; as written here they have not been
run. **Nothing in the PythonAnywhere section has been run.**

## The key

A site lets a bot in by a key: a long random string that the bot sends
when it connects. The site's owner lists the bot in a file, as a name
and the key (`node_modules/wwwad-core/docs/BOTS.md`). The name there is
the one everybody sees.

**The key is a secret.** It never goes in the repository, on a command
line, or in a conversation with a coding agent. The bot reads it from
the environment, as `WWWAD_BOT_KEY`, and the commands below keep it in
a file that only you can read and never show it.

Make one, straight into its file:

```
mkdir -p ~/.config/wwwad
echo "WWWAD_BOT_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))")" > ~/.config/wwwad/echo-bot.env
chmod 600 ~/.config/wwwad/echo-bot.env
```

## 2. In a site of your own, on your own machine

This needs a site you can run locally: a clone of
[`gpjt/wwwad-site-template`](https://github.com/gpjt/wwwad-site-template),
or your own site made from it, set up as its README says.

Make the site's list of bots from the key, without showing it:

```
sed 's/^WWWAD_BOT_KEY=/Echo: /' ~/.config/wwwad/echo-bot.env > ~/.config/wwwad/bots.txt
chmod 600 ~/.config/wwwad/bots.txt
```

In the site's folder, run the site with that list:

```
WWWAD_ALLOWED_BOTS=$HOME/.config/wwwad/bots.txt npm run serve
```

In another terminal, in the bot's folder, run the bot:

```
node --env-file=$HOME/.config/wwwad/echo-bot.env bot.cjs --url ws://localhost:8780/ws --at 5,1.5,-8 --yaw 180
```

It should print `Echo is standing at 5, 1.5, -8`. Open
`http://localhost:8780/`: the bot is on the terrace, to the right of
the steps, marked BOT. For the walking bot, stop it with Ctrl-C and
run:

```
node --env-file=$HOME/.config/wwwad/echo-bot.env bot.cjs --url ws://localhost:8780/ws --route route.example.json
```

Without sign-in set up on the site you are a watcher: you see the bot
(as "Denizen" and a number, since watchers are not told names) but
cannot speak to it. To talk to it there, set up sign-in for
development as the site's README says. To try what it says without
that, use `npm run talk`.

If it prints `connected, but the server does not know this bot`, the
site was not started with the list, or the list's key is not the bot's.

## 3. In a site on the web, from a terminal

The site's owner must list the bot first. If that is you, add the line
to the site's list of bots on its machine (the site's deploy guide has
a "Bots" section). If it is someone else, ask them: say what the bot
does and where you would like it to stand. They choose its name. Then
either they make a key and send it to you, or you send them yours.
Either way it travels once, privately, between the two of you: not in
an issue, not in a repository, and not through a coding agent.

To see your key so that you can send it, in your own terminal:

```
cat ~/.config/wwwad/echo-bot.env
```

If they send you one, put it in that file in place of yours, as
`WWWAD_BOT_KEY=<the key>` on one line, with an editor.

Then run the bot with the site's address: its page's address with
`wss://` in place of `https://`, and `/ws` on the end.

```
node --env-file=$HOME/.config/wwwad/echo-bot.env bot.cjs --url wss://courtyard.example.org/ws --at 5,1.5,-8 --yaw 180
```

It runs until you stop it or close the terminal. If the site goes away
it keeps trying, and joins again when the site is back.

## 4a. Left running: a service on a machine of your own

On a Linux machine with systemd and Node 22 or later, as the site
template's `docs/DEPLOY.md` sets one up. The bot need not be on the
site's machine: anywhere that can reach the site will do.

```
sudo useradd --system --create-home --home-dir /var/lib/wwwad --shell /usr/sbin/nologin wwwad
sudo git clone https://github.com/<you>/<your-bot>.git /opt/echo-bot
sudo chown -R wwwad:wwwad /opt/echo-bot
sudo -u wwwad -H bash -c "cd /opt/echo-bot && npm ci --omit=dev"
```

(Leave out the first line if the user `wwwad` is already there.)

The key, typed or pasted at a prompt that does not show it. Run this
line by itself and answer it before going on: pasted together with the
lines that follow, the prompt can take the next of them as its answer.

```
read -rs -p "The bot's key: " KEY && echo
```

Then write it to its file:

```
sudo mkdir -p /etc/wwwad
echo "WWWAD_BOT_KEY=$KEY" | sudo tee /etc/wwwad/echo-bot.env > /dev/null
unset KEY
sudo chown root:wwwad /etc/wwwad/echo-bot.env
sudo chmod 640 /etc/wwwad/echo-bot.env
```

Edit `deploy/bot.service`: the `ExecStart` line holds the site's
address and where the bot stands. Then:

```
sudo cp /opt/echo-bot/deploy/bot.service /etc/systemd/system/echo-bot.service
sudo systemctl daemon-reload
sudo systemctl enable --now echo-bot
sudo journalctl -u echo-bot -n 5
```

The log should say that the bot is standing at its spot. To update it
later:

```
sudo -u wwwad -H bash -c "cd /opt/echo-bot && git pull && npm ci --omit=dev"
sudo systemctl restart echo-bot
```

## 4b. Left running: PythonAnywhere

**This needs a paid PythonAnywhere account. A free one will not do**,
for two reasons:

- A bot must run all the time, which on PythonAnywhere is an
  "always-on task", and free accounts have none.
- A free account can reach only a short list of other sites. A bot on
  one could not connect to most World-wide WAD sites, the
  `gpjt.dev` ones among them. (It could reach a site hosted on
  PythonAnywhere itself.)

Nothing below has been run; it is how it should go, from
PythonAnywhere's help pages for
[always-on tasks](https://help.pythonanywhere.com/pages/AlwaysOnTasks/)
and [Node](https://help.pythonanywhere.com/pages/Node/). In a Bash
console there:

```
git clone --depth 1 https://github.com/creationix/nvm.git ~/nvm
source ~/nvm/nvm.sh
echo 'source ~/nvm/nvm.sh' >> ~/.bashrc
nvm install 22
nvm alias default 22
git clone https://github.com/<you>/<your-bot>.git ~/echo-bot
cd ~/echo-bot && npm ci --omit=dev
```

(Leave out the first five lines if Node is already there from setting
up a site.) The key, at a prompt that does not show it. Run this line
by itself and answer it before going on:

```
read -rs -p "The bot's key: " KEY && echo
```

Then write it to its file:

```
echo "WWWAD_BOT_KEY=$KEY" > ~/echo-bot.env
unset KEY
chmod 600 ~/echo-bot.env
```

Try it in the console first, and stop it with Ctrl-C once it has said
where it is standing:

```
cd ~/echo-bot && node --env-file=$HOME/echo-bot.env bot.cjs --url wss://courtyard.example.org/ws --at 5,1.5,-8 --yaw 180
```

Then, on the "Tasks" page, make an always-on task with this command,
with your own address and spot in it:

```
bash -c "source ~/nvm/nvm.sh && cd ~/echo-bot && exec node --env-file=$HOME/echo-bot.env bot.cjs --url wss://courtyard.example.org/ws --at 5,1.5,-8 --yaw 180"
```

The task's log should say where the bot is standing.

## What the bot prints

- `<Name> is standing at ...` or `<Name> is walking a round of ...`: it
  has joined. This is printed again each time it reconnects.
- `connected, but the server does not know this bot`: the key is not in
  the site's list.
- `not connected; trying again`: the address is wrong, the site is
  down, or the key was refused outright. It keeps trying.
- `the server said: ...`: the site refused something the bot did, most
  often a move outside its bounds or too fast.

It never prints what anyone said, or their names.

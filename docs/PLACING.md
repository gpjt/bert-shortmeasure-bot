# Where the bot stands or walks

A bot is somewhere in a site: at a spot, or on a round. The site's
server lets it be anywhere inside the site's bounds. It knows nothing
of walls, so nothing stops a bot standing inside one. Getting the
numbers right is up to you.

All numbers are the site's metres: `x, y, z`, with `y` up. A yaw is in
degrees: 0 looks along -Z, and positive turns left.

## Finding the numbers for a spot

Go and stand on it. Open the site with `#position=on` after its
address:

```
https://example.org/#position=on
```

A line at the top of the page shows where you stand and the way you
face, as `x, y, z yaw degrees`, with a Copy button. It works without
signing in. (Once joined in, "Show my position" in the You panel does
the same.) Walk to where the bot should stand, turn to face the way it
should face, and copy the line. Those are the numbers for `--at` and
`--yaw`:

```
--at 5,1.5,-8 --yaw 180
```

That example is on the terrace of the template site's courtyard, to the
right of the steps, looking out over the yard.

## A round

A walking bot follows a route file: see `route.example.json`, and the
comment at the top of `lib/route.cjs`.

```json
{
  "y": 0,
  "speed": 1.2,
  "points": [
    { "at": [-4, 2], "stop": 8, "look": [0, 6] },
    { "at": [4, 2], "stop": 8, "look": [0, 6] },
    { "at": [4, -1] },
    { "at": [-4, -1] }
  ]
}
```

- `y` is the height of the floor it walks on, the middle number of the
  readout. A route is on one level: this bot does not climb steps.
- `speed` is in metres a second. About 1.2 is a walk. Keep it well
  under the site's running speed, or the server will refuse the moves.
- Each point's `at` is `[x, z]`: the first and last numbers of the
  readout. The bot walks in straight lines from each to the next, and
  from the last back to the first.
- `stop` is how many seconds it stands at that point, and `look` is the
  `[x, z]` it faces while it does.

To make one, walk the round yourself with the readout on, and note the
numbers at each corner. Keep each straight line clear of walls,
furniture and doorways by half a metre or more.

## Checking a round against the site's walls

If the site is built on `wwwad-walk`, as the template site is, and you
have a checkout of it, its own test tools can walk each leg of the
round through the real page and say whether it arrives. Here:

```
node tools/legs.cjs route.example.json > /tmp/legs.json
```

and then, in the site's folder, after `npm install` and `npm run build`
there:

```
node node_modules/wwwad-core/test/tools/shot.cjs /tmp/legs.json
```

Each leg should say `[ok]` and `"reached":true`. A leg that is blocked
says where the walk stopped.

`route.example.json` was checked this way against the template site on
16 December 2026, and all four legs arrived.

For a site you have no checkout of, there is no such check: walk the
round yourself, and then watch the bot do it.

## Then look

Whatever the checks say, run the bot in the site and watch it
(`docs/RUNNING.md`). A bot half inside a pillar passes every test here.

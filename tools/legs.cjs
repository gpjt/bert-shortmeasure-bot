#!/usr/bin/env node
// Turn the route into a list of walks for a site's own test harness to try, so that the route is checked against the
// site's real walls and not only against this bot's idea of them. It prints a spec for wwwad-core's test/tools/shot.cjs,
// with one entry a leg, each calling the site page's __dbg.walk(from, to) and expecting to arrive.
//
//   node tools/legs.cjs > /tmp/legs.json                    (here)
//   node node_modules/wwwad-core/test/tools/shot.cjs /tmp/legs.json      (in a checkout of the site, after its build)
//
// It needs a checkout of the site, and a site whose page has __dbg.walk, as the ones built on wwwad-walk do.
const path = require('node:path');
const { check } = require('../lib/route.cjs');
const route = check(require(path.resolve(process.argv[2] || path.join(__dirname, '..', 'route.json'))));
const entries = route.points.map((pt, i) => {
  const to = route.points[(i + 1) % route.points.length].at;
  return { js: '[\'leg ' + i + '\', __dbg.walk(' + JSON.stringify(pt.at) + ',' + JSON.stringify(to) + ')]', expect: ['leg ' + i, { y: route.y, reached: true }] };
});
console.log(JSON.stringify({ shots: [], eval: entries }, null, 1));

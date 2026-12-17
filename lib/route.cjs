// A fixed route, and a bot walking round it. No network here and no clock: step(seconds) moves him on by that much
// time, so the tests can walk him as fast as they like.
//
// A route (route.json) is { y, speed, points: [{ at: [x, z], stop, look: [x, z] }, ...] }. He walks from each point to
// the next in a straight line and from the last back to the first, for ever. Where a point has `stop` he stands for
// that many seconds, facing `look` if it is given. Nothing here knows about walls: the route must be one that a
// visitor could walk, and tools/legs.cjs helps to check that against the site itself (docs/PLACING.md).
//
// Angles are the protocol's: degrees, 0 looks along -Z, positive turns left.

const TURN = 150;                                          // how fast he turns, degrees a second
const FACING = 40;                                         // he sets off once he is within this many degrees of the way he is going

const facing = (from, to) => Math.atan2(-(to[0] - from[0]), -(to[1] - from[1])) * 180 / Math.PI || 0;       // the yaw that looks from one [x, z] to another
const between = (a, b) => ((b - a + 540) % 360) - 180;     // from yaw a to yaw b the short way round, -180 to 180
const pair = (v) => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite);

// Complain about a route that makes no sense, in words that say which point is wrong.
function check(route) {
  if (!route || !Number.isFinite(route.y)) throw new Error('the route needs "y", the height he walks at');
  if (!(route.speed > 0)) throw new Error('the route needs "speed", in metres a second');
  if (!Array.isArray(route.points) || route.points.length < 2) throw new Error('the route needs at least two points');
  route.points.forEach((pt, i) => {
    if (!pt || !pair(pt.at)) throw new Error('point ' + i + ' needs "at": [x, z]');
    if (pt.stop !== undefined && !(pt.stop >= 0)) throw new Error('point ' + i + ': "stop" is a number of seconds');
    if (pt.look !== undefined && !pair(pt.look)) throw new Error('point ' + i + ': "look" is [x, z]');
    const next = route.points[(i + 1) % route.points.length].at;
    if (Math.hypot(next[0] - pt.at[0], next[1] - pt.at[1]) < 0.01) throw new Error('point ' + i + ' is in the same spot as the one after it');
  });
  return route;
}

// How far round the whole route is, in metres.
function length(route) {
  return route.points.reduce((sum, pt, i) => { const next = route.points[(i + 1) % route.points.length].at; return sum + Math.hypot(next[0] - pt.at[0], next[1] - pt.at[1]); }, 0);
}

function walker(route) {
  check(route);
  const pts = route.points;
  let at, here, yaw, rest, held, heldLook;                 // at: the point he is at or last left. here: where he is, [x, z]. rest: seconds left of a stop. held: seconds left of standing for someone

  function turn(wanted, seconds) {                         // turn towards a yaw, as far as the time allows; says whether he now faces it nearly enough to walk
    const d = between(yaw, wanted), most = TURN * seconds;
    yaw = ((yaw + Math.max(-most, Math.min(most, d)) + 540) % 360) - 180;
    return Math.abs(between(yaw, wanted)) <= FACING;
  }
  function restart() {                                     // back to the first point, as when he arrives
    at = 0; here = pts[0].at.slice(); rest = pts[0].stop || 0; held = 0; heldLook = null;
    yaw = facing(here, pts[0].look || pts[1].at);
  }
  function step(seconds) {
    if (held > 0) { held -= seconds; if (heldLook) turn(facing(here, heldLook), seconds); return; }
    if (rest > 0) { rest -= seconds; if (pts[at].look) turn(facing(here, pts[at].look), seconds); return; }
    const next = (at + 1) % pts.length, to = pts[next].at, left = Math.hypot(to[0] - here[0], to[1] - here[1]);
    if (!turn(facing(here, to), seconds)) return;          // still turning to face the way he is going
    const go = route.speed * seconds;
    if (go >= left) { here = to.slice(); at = next; rest = pts[at].stop || 0; }
    else here = [here[0] + (to[0] - here[0]) * go / left, here[1] + (to[1] - here[1]) * go / left];
  }
  restart();
  return {
    step, restart,
    hold(seconds, look) { held = seconds; heldLook = pair(look) && Math.hypot(look[0] - here[0], look[1] - here[1]) > 0.05 ? look.slice() : null; },      // stand still for someone, facing them
    get p() { return [here[0], route.y, here[1]]; },
    get yaw() { return yaw; },
    get at() { return at; },                               // the point he is at or last left
    get standing() { return held > 0 || rest > 0; },
  };
}

module.exports = { walker, check, length, facing, between };

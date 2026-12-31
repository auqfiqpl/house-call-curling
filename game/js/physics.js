/* Physics: sliding friction, curl, sweeping effect, stone collisions,
   end scoring, and a shot simulator reused by the aim guide and the AI. */
(function () {
  'use strict';
  var R = CC.STONE_R;

  function speed(s) { return Math.hypot(s.vx, s.vy); }

  /* Advance one stone. sweep is 0..1 (only meaningful for the delivered
     stone): sweeping polishes the ice, so friction drops and the stone
     curls less — it runs farther and straighter. */
  function stepStone(s, dt, sweep) {
    var v = speed(s);
    if (v <= 0) return;
    var ux = s.vx / v, uy = s.vy / v;

    // Curl: lateral acceleration, stronger as the stone slows down.
    var curlAccel = Math.min(10.5, 1750 / (v + 130)) * (1 - 0.68 * sweep);
    s.vx += -uy * s.spin * curlAccel * dt;
    s.vy += ux * s.spin * curlAccel * dt;

    // Friction: constant term + speed-proportional term.
    var decel = (38 + 0.10 * v) * (1 - 0.15 * sweep);
    var nv = Math.max(0, v - decel * dt);
    if (nv < 3.2) nv = 0;
    var scale = v > 0 ? nv / v : 0;
    s.vx *= scale; s.vy *= scale;

    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.rot += s.spin * dt * (0.55 + v / 420); // visual handle rotation
  }

  /* Equal-mass elastic collisions with a little energy loss. Returns the
     list of impacts ({a, b, strength}) so the caller can play sounds. */
  function collide(stones) {
    var impacts = [];
    for (var i = 0; i < stones.length; i++) {
      for (var j = i + 1; j < stones.length; j++) {
        var a = stones[i], b = stones[j];
        if (a.removed || b.removed) continue;
        var dx = b.x - a.x, dy = b.y - a.y;
        var d = Math.hypot(dx, dy), min = R * 2;
        if (d === 0 || d >= min) continue;
        var nx = dx / d, ny = dy / d;
        var overlap = (min - d) / 2;
        a.x -= nx * overlap; a.y -= ny * overlap;
        b.x += nx * overlap; b.y += ny * overlap;
        var rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel <= 0) continue;
        var restitution = 0.94;
        var impulse = rel * (1 + restitution) / 2;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        // A glancing hit picks up a touch of the shooter's rotation.
        b.spin = clamp(b.spin + a.spin * 0.25, -1, 1) || a.spin * 0.4;
        a.touched = b.touched = true;
        impacts.push({ a: a, b: b, strength: rel });
      }
    }
    return impacts;
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  /* Step every stone. sweepStoneId/sweep describe active sweeping. */
  function stepAll(stones, dt, sweepStoneId, sweep) {
    var sub = 2, h = dt / sub, impacts = [];
    for (var k = 0; k < sub; k++) {
      for (var i = 0; i < stones.length; i++) {
        var s = stones[i];
        if (!s.removed) stepStone(s, h, s.id === sweepStoneId ? sweep : 0);
      }
      impacts = impacts.concat(collide(stones));
    }
    return impacts;
  }

  function anyMoving(stones) {
    return stones.some(function (s) { return !s.removed && speed(s) > 0; });
  }

  function cloneStones(stones) {
    return stones.map(function (s) {
      return { id: s.id, team: s.team, x: s.x, y: s.y, vx: s.vx, vy: s.vy,
               spin: s.spin, rot: s.rot || 0, removed: !!s.removed, touched: !!s.touched };
    });
  }

  /* Simulate a delivery from the hack on a copy of the stones.
     Returns {stones, path, shooter} — path is sampled for the aim guide. */
  function simulateShot(stones, team, angle, power, spin, wantPath) {
    var sim = cloneStones(stones);
    var v = CC.speedForPower(power);
    var shooter = { id: -1, team: team, x: CC.HACK.x, y: CC.HACK.y,
      vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
      spin: spin, rot: 0, removed: false, touched: false };
    sim.push(shooter);
    var path = wantPath ? [{ x: shooter.x, y: shooter.y }] : null;
    var dt = 1 / 60;
    for (var t = 0; t < 14 && anyMoving(sim); t += dt) {
      stepAll(sim, dt, -2, 0);
      markOut(sim, shooter);
      if (path && Math.round(t / dt) % 4 === 0) path.push({ x: shooter.x, y: shooter.y });
    }
    if (path) path.push({ x: shooter.x, y: shooter.y });
    return { stones: sim, path: path, shooter: shooter };
  }

  /* Stones that leave the sheet or cross the back line are out of play.
     A delivered stone that stops short of the hog line without touching
     anything is also removed (checked by the caller once all stop). */
  function markOut(stones, delivered) {
    var sh = CC.SHEET;
    stones.forEach(function (s) {
      if (s.removed) return;
      if (s.y < sh.y + 4 || s.y > sh.y + sh.h - 4 || s.x > CC.BACK_X + 26 || s.x < sh.x + 6) {
        s.removed = true; s.vx = 0; s.vy = 0;
      }
    });
    return delivered;
  }

  /* End scoring: the team with the stone closest to the button scores one
     point for each of its stones in the house that beats the opponent's
     best. Returns {team, points, scoringIds, bestDist}. */
  function scoreEnd(stones) {
    var inHouse = stones.filter(function (s) {
      return !s.removed &&
        Math.hypot(s.x - CC.HOUSE.x, s.y - CC.HOUSE.y) <= CC.HOUSE.rings[0] + R * 0.6;
    }).map(function (s) {
      return { id: s.id, team: s.team,
               dist: Math.hypot(s.x - CC.HOUSE.x, s.y - CC.HOUSE.y) };
    }).sort(function (a, b) { return a.dist - b.dist; });

    if (!inHouse.length) return { team: null, points: 0, scoringIds: [], bestDist: Infinity };
    var winner = inHouse[0].team;
    var oppBest = Infinity;
    inHouse.forEach(function (s) { if (s.team !== winner) oppBest = Math.min(oppBest, s.dist); });
    var scoring = inHouse.filter(function (s) { return s.team === winner && s.dist < oppBest; });
    return { team: winner, points: scoring.length,
             scoringIds: scoring.map(function (s) { return s.id; }),
             bestDist: inHouse[0].dist };
  }

  CC.Physics = {
    speed: speed, stepAll: stepAll, anyMoving: anyMoving,
    simulateShot: simulateShot, markOut: markOut, scoreEnd: scoreEnd,
    cloneStones: cloneStones, clamp: clamp
  };
})();

/* AI opponent: searches angle/power/spin by simulating each candidate shot
   with the real physics and scoring the resulting position. A small random
   execution error keeps it beatable. */
(function () {
  'use strict';

  function evaluate(stones, team) {
    var result = CC.Physics.scoreEnd(stones);
    var score = 0;
    if (result.team === team) score += 120 + result.points * 55;
    else if (result.team) score -= 120 + result.points * 55;

    // Reward our stones near the button and guards in front of the house;
    // punish opponent stones in scoring position.
    stones.forEach(function (s) {
      if (s.removed) return;
      var d = Math.hypot(s.x - CC.HOUSE.x, s.y - CC.HOUSE.y);
      var value = 0;
      if (d <= CC.HOUSE.rings[0]) value = 46 * (1 - d / (CC.HOUSE.rings[0] + 40));
      else if (s.x > CC.HOG_X && s.x < CC.HOUSE.x - 90 && Math.abs(s.y - CC.HOUSE.y) < 120) value = 9; // guard
      score += s.team === team ? value : -value;
    });
    return score;
  }

  CC.AI = {
    chooseShot: function (state, team) {
      var best = null;
      var angles = [];
      for (var a = -0.16; a <= 0.161; a += 0.02) angles.push(a);
      var powers = [26, 32, 38, 43, 46, 49, 53, 58, 65, 74, 84, 94];
      [-1, 1].forEach(function (spin) {
        angles.forEach(function (angle) {
          powers.forEach(function (power) {
            var sim = CC.Physics.simulateShot(state.stones, team, angle, power, spin, false);
            var value = evaluate(sim.stones, team) + Math.random() * 4;
            if (!best || value > best.value) {
              best = { angle: angle, power: power, spin: spin, value: value };
            }
          });
        });
      });
      // Human-ish execution error.
      best.angle += (Math.random() - 0.5) * 0.012;
      best.power = CC.Physics.clamp(best.power + (Math.random() - 0.5) * 3.4, 8, 100);
      return best;
    }
  };
})();

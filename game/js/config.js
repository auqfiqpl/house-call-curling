/* House Call 冰壶对决 — shared constants (original game, no external assets) */
(function () {
  'use strict';
  window.CC = window.CC || {};

  CC.W = 1280;            // logical canvas size; CSS scales it to fit
  CC.H = 720;

  // Top-down sheet, hack on the left, house on the right (broadcast view).
  CC.SHEET = { x: 56, y: 92, w: 1168, h: 536 };
  CC.HOUSE = { x: 1016, y: 360, rings: [150, 104, 58, 20] }; // outer..button
  CC.HACK = { x: 150, y: 360 };
  CC.HOG_X = 726;         // far hog line: a delivered stone must cross it
  CC.BACK_X = 1188;       // back line behind the house
  CC.STONE_R = 20;
  CC.STONES_PER_END = 8;  // per team, as in a real end

  CC.TEAMS = {
    red:  { id: 'red',  name: '红队', en: 'RED',  color: '#e63946', dark: '#a41623', light: '#ff8a94' },
    gold: { id: 'gold', name: '黄队', en: 'GOLD', color: '#f4b41a', dark: '#b97e06', light: '#ffe08a' }
  };
  CC.other = function (team) { return team === 'red' ? 'gold' : 'red'; };

  // Delivery speed for a 0..100 power value. ~46% is draw weight to the
  // button, ~30% leaves a guard, 75%+ is takeout weight.
  CC.speedForPower = function (power) { return 160 + 3.45 * power; };
})();

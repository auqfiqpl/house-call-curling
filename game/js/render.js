/* Canvas rendering: broadcast-style top-down sheet, pebbled ice, house,
   granite stones with coloured handles, aim guide, sweeping brooms and
   the polished sweep trail they leave behind. */
(function () {
  'use strict';
  var W = CC.W, H = CC.H, SH = CC.SHEET, HO = CC.HOUSE, R = CC.STONE_R;
  var iceLayer = null;

  function makeIce() {
    iceLayer = document.createElement('canvas');
    iceLayer.width = W; iceLayer.height = H;
    var c = iceLayer.getContext('2d');

    // Arena backdrop
    var bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#10294a'); bg.addColorStop(0.5, '#0a1c34'); bg.addColorStop(1, '#061222');
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    // Crowd / boards glow strips
    c.fillStyle = 'rgba(120,180,240,0.10)'; c.fillRect(0, 34, W, 26); c.fillRect(0, H - 60, W, 26);
    c.fillStyle = 'rgba(255,209,102,0.16)'; c.fillRect(0, 60, W, 3); c.fillRect(0, H - 63, W, 3);

    // Sheet
    var ice = c.createLinearGradient(SH.x, SH.y, SH.x, SH.y + SH.h);
    ice.addColorStop(0, '#e8f4fa'); ice.addColorStop(0.5, '#d7ecf6'); ice.addColorStop(1, '#c9e2f0');
    roundRect(c, SH.x, SH.y, SH.w, SH.h, 18); c.fillStyle = ice; c.fill();
    c.save(); roundRect(c, SH.x, SH.y, SH.w, SH.h, 18); c.clip();

    // Skating sheen bands
    for (var i = 0; i < 7; i++) {
      c.fillStyle = 'rgba(255,255,255,' + (0.05 + (i % 2) * 0.035) + ')';
      c.fillRect(SH.x, SH.y + i * (SH.h / 7), SH.w, SH.h / 14);
    }
    // Pebbled ice texture (deterministic speckle)
    var seed = 1234567;
    function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
    for (var p = 0; p < 2600; p++) {
      var px = SH.x + rnd() * SH.w, py = SH.y + rnd() * SH.h;
      c.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(130,175,205,0.28)';
      c.beginPath(); c.arc(px, py, 0.8 + rnd() * 1.5, 0, Math.PI * 2); c.fill();
    }
    // Centre line
    c.strokeStyle = 'rgba(70,120,170,0.55)'; c.lineWidth = 3;
    line(c, SH.x + 14, HO.y, SH.x + SH.w - 14, HO.y);
    // Tee line + back line + hog line
    c.strokeStyle = 'rgba(70,120,170,0.7)'; c.lineWidth = 4;
    line(c, HO.x, SH.y + 12, HO.x, SH.y + SH.h - 12);
    line(c, CC.BACK_X, SH.y + 12, CC.BACK_X, SH.y + SH.h - 12);
    c.strokeStyle = 'rgba(230,57,70,0.75)'; c.lineWidth = 7;
    line(c, CC.HOG_X, SH.y + 10, CC.HOG_X, SH.y + SH.h - 10);
    c.strokeStyle = 'rgba(230,57,70,0.4)'; c.lineWidth = 5;
    line(c, 330, SH.y + 10, 330, SH.y + SH.h - 10); // near hog line

    // House rings
    var ringColors = ['#2f6fb4', '#ffffff', '#e63946', '#ffffff'];
    HO.rings.forEach(function (r, idx) {
      c.beginPath(); c.arc(HO.x, HO.y, r, 0, Math.PI * 2);
      c.fillStyle = ringColors[idx]; c.fill();
      c.strokeStyle = 'rgba(20,60,100,0.35)'; c.lineWidth = 2; c.stroke();
    });
    // Button dot
    c.beginPath(); c.arc(HO.x, HO.y, 5, 0, Math.PI * 2); c.fillStyle = '#123a63'; c.fill();

    // Hack (starting foothold)
    c.fillStyle = '#33475e';
    roundRect(c, CC.HACK.x - 34, HO.y - 30, 16, 60, 5); c.fill();
    c.fillStyle = '#5b7a99'; roundRect(c, CC.HACK.x - 34, HO.y - 30, 6, 60, 3); c.fill();

    // Sheet labels
    c.fillStyle = 'rgba(30,70,110,0.75)';
    c.font = '700 17px "Segoe UI","PingFang SC",sans-serif';
    c.textAlign = 'center';
    c.fillText('大本营 HOUSE', HO.x, SH.y + 34);
    c.fillText('前掷线 HOG LINE', CC.HOG_X, SH.y + SH.h - 16);
    c.fillText('出发台 HACK', CC.HACK.x + 6, SH.y + SH.h - 16);
    c.restore();

    roundRect(c, SH.x, SH.y, SH.w, SH.h, 18);
    c.strokeStyle = 'rgba(20,60,100,0.55)'; c.lineWidth = 3; c.stroke();
  }

  function line(c, x1, y1, x2, y2) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  function drawStone(c, s, opts) {
    opts = opts || {};
    var team = CC.TEAMS[s.team];
    // Shadow
    c.beginPath(); c.ellipse(s.x + 4, s.y + 7, R * 1.02, R * 0.82, 0, 0, Math.PI * 2);
    c.fillStyle = 'rgba(15,45,75,0.30)'; c.fill();
    // Granite body
    var g = c.createRadialGradient(s.x - 7, s.y - 8, 3, s.x, s.y, R);
    g.addColorStop(0, '#f4f7f9'); g.addColorStop(0.55, '#c3ccd4'); g.addColorStop(1, '#7e8b97');
    c.beginPath(); c.arc(s.x, s.y, R, 0, Math.PI * 2); c.fillStyle = g; c.fill();
    c.strokeStyle = 'rgba(40,55,70,0.65)'; c.lineWidth = 1.6; c.stroke();
    // Running band
    c.beginPath(); c.arc(s.x, s.y, R * 0.78, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(90,110,128,0.55)'; c.lineWidth = 2.4; c.stroke();
    // Coloured top + handle (rotates with the stone's spin)
    c.beginPath(); c.arc(s.x, s.y, R * 0.62, 0, Math.PI * 2);
    var tg = c.createRadialGradient(s.x - 5, s.y - 6, 2, s.x, s.y, R * 0.62);
    tg.addColorStop(0, team.light); tg.addColorStop(1, team.color);
    c.fillStyle = tg; c.fill();
    c.save(); c.translate(s.x, s.y); c.rotate(s.rot || 0);
    c.fillStyle = team.dark;
    roundRect(c, -R * 0.52, -3.4, R * 1.04, 6.8, 3.4); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.75)';
    roundRect(c, -R * 0.52, -3.4, R * 1.04, 2.2, 1.1); c.fill();
    c.restore();
    if (opts.highlight) {
      c.beginPath(); c.arc(s.x, s.y, R + 7 + Math.sin(opts.time * 5) * 2, 0, Math.PI * 2);
      c.strokeStyle = '#ffd166'; c.lineWidth = 4; c.stroke();
    }
    if (opts.ghost) { /* aiming stone drawn by caller with alpha */ }
  }

  function drawAim(c, state, time) {
    var sim = CC.Physics.simulateShot(state.stones, state.turn, state.angle, state.power, state.spin, true);
    var path = sim.path;
    c.save();
    c.setLineDash([2, 13]);
    c.lineCap = 'round';
    c.strokeStyle = state.charging ? 'rgba(230,57,70,0.9)' : 'rgba(18,58,99,0.75)';
    c.lineWidth = 5;
    c.beginPath();
    path.forEach(function (pt, i) { if (i === 0) c.moveTo(pt.x, pt.y); else c.lineTo(pt.x, pt.y); });
    c.stroke();
    c.setLineDash([]);
    // Predicted resting spot
    var end = path[path.length - 1];
    c.beginPath(); c.arc(end.x, end.y, R, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(18,58,99,0.8)'; c.lineWidth = 2.5; c.stroke();
    c.beginPath(); c.arc(end.x, end.y, 3.5, 0, Math.PI * 2); c.fillStyle = '#123a63'; c.fill();
    c.restore();
    // Stone waiting at the hack
    drawStone(c, { team: state.turn, x: CC.HACK.x, y: CC.HACK.y, rot: state.spin * 0.4 });
    // Power arc around it while charging
    if (state.charging) {
      c.beginPath();
      c.arc(CC.HACK.x, CC.HACK.y, R + 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * state.power / 100);
      c.strokeStyle = state.power > 78 ? '#e63946' : '#f4a41a'; c.lineWidth = 6; c.lineCap = 'round'; c.stroke();
    }
  }

  function drawSweep(c, state, time) {
    // Polished trail left by the brooms (fades over a few seconds)
    state.trail.forEach(function (pt) {
      var a = Math.max(0, 1 - (time - pt.t) / 7);
      if (a <= 0) return;
      c.beginPath();
      c.ellipse(pt.x, pt.y, 26, 15, pt.ang, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255,255,255,' + (0.20 * a) + ')';
      c.fill();
      c.beginPath();
      c.ellipse(pt.x, pt.y, 26, 15, pt.ang, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(120,190,235,' + (0.22 * a) + ')'; c.lineWidth = 2; c.stroke();
    });

    var stone = state.delivered;
    if (!stone || stone.removed || state.phase !== 'moving') return;
    var v = Math.hypot(stone.vx, stone.vy);
    if (v <= 0 || state.sweep <= 0.03) return;
    var ux = stone.vx / v, uy = stone.vy / v;
    var px = -uy, py = ux;
    // Two brooms scrubbing just ahead of the stone
    [-1, 1].forEach(function (side, i) {
      var scrub = Math.sin(time * 26 + i * Math.PI) * 17;
      var bx = stone.x + ux * (R + 26) + px * (side * 27 + scrub);
      var by = stone.y + uy * (R + 26) + py * (side * 27 + scrub);
      c.save(); c.translate(bx, by); c.rotate(Math.atan2(uy, ux) + Math.PI / 2);
      c.fillStyle = i === 0 ? '#e63946' : '#f4b41a';
      roundRect(c, -24, -6, 48, 12, 5); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.85)';
      for (var b = -20; b <= 20; b += 6) c.fillRect(b, 5, 3, 7);
      c.strokeStyle = '#5b4632'; c.lineWidth = 4; c.lineCap = 'round';
      line(c, 0, -6, side * 26, -64);
      c.restore();
      // Ice spray
      for (var k = 0; k < 4; k++) {
        var sp = (time * 3 + k * 0.37 + i * 0.5) % 1;
        c.beginPath();
        c.arc(bx - ux * sp * 34 + px * (k - 1.5) * 7, by - uy * sp * 34 + py * (k - 1.5) * 7,
              2.2 * (1 - sp) + 0.6, 0, Math.PI * 2);
        c.fillStyle = 'rgba(255,255,255,' + (0.75 * (1 - sp)) + ')'; c.fill();
      }
    });
    // "SWEEP!" broadcast tag
    c.save();
    c.font = '900 26px "Segoe UI","PingFang SC",sans-serif'; c.textAlign = 'center';
    c.fillStyle = 'rgba(7,21,39,0.85)';
    var label = '刷冰 SWEEP!';
    var tw = c.measureText(label).width + 30;
    roundRect(c, stone.x - tw / 2, stone.y - 86, tw, 38, 9); c.fill();
    c.fillStyle = '#ffd166'; c.fillText(label, stone.x, stone.y - 59);
    c.restore();
  }

  function drawLowerThird(c, state) {
    if (!state.lowerThird) return;
    c.save();
    c.fillStyle = 'rgba(7,21,39,0.88)';
    roundRect(c, 40, H - 148, 560, 62, 10); c.fill();
    c.fillStyle = state.turn === 'red' ? '#e63946' : '#f4b41a';
    c.fillRect(40, H - 148, 8, 62);
    c.fillStyle = '#fff'; c.textAlign = 'left';
    c.font = '900 25px "Segoe UI","PingFang SC",sans-serif';
    c.fillText(state.lowerThird.title, 66, H - 118);
    c.font = '600 16px "Segoe UI","PingFang SC",sans-serif'; c.fillStyle = '#9db8d2';
    c.fillText(state.lowerThird.sub, 66, H - 96);
    c.restore();
  }

  CC.Render = {
    draw: function (c, state, time) {
      if (!iceLayer) makeIce();
      c.clearRect(0, 0, W, H);
      c.drawImage(iceLayer, 0, 0);
      drawSweep(c, state, time); // trail under stones, brooms redrawn below
      state.stones.forEach(function (s) {
        if (s.removed) return;
        drawStone(c, s, {
          highlight: state.scoringIds && state.scoringIds.indexOf(s.id) >= 0,
          time: time
        });
      });
      if (state.phase === 'aim' || state.phase === 'charging' || state.phase === 'ai-aim') {
        drawAim(c, state, time);
      }
      if (state.phase === 'moving') drawSweep(c, state, time);
      drawLowerThird(c, state);
    }
  };
})();

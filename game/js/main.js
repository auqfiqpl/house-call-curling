/* Game flow: match/end/turn state machine, mouse + keyboard input,
   sweeping input, scoring, AI turns, demo scenes and the self-test. */
(function () {
  'use strict';
  var clamp = CC.Physics.clamp;
  var canvas = document.getElementById('rink');
  var ctx = canvas.getContext('2d');
  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);

  var state = {
    mode: 'ai', endsTotal: 4, end: 1,
    scores: { red: 0, gold: 0 }, hammer: 'gold', turn: 'red',
    thrown: { red: 0, gold: 0 }, stones: [], nextId: 1,
    phase: 'aim', angle: 0, power: 46, spin: 1, charging: false,
    chargeDir: 1, delivered: null, sweep: 0, trail: [],
    scoringIds: [], lowerThird: null, paused: false,
    aiTimer: 0, settleTimer: 0, demoSweep: false, message: ''
  };
  var mouse = { x: CC.HOUSE.x, y: CC.HOUSE.y, down: false, lastX: 0, lastY: 0, lastT: 0, scrub: 0 };
  var keys = {};
  var lastTime = performance.now() / 1000;
  var bannerTimer = null;

  /* ---------------- match flow ---------------- */
  function log(text) {
    var li = document.createElement('li');
    li.textContent = text;
    var list = $('log');
    list.insertBefore(li, list.firstChild);
    while (list.children.length > 9) list.removeChild(list.lastChild);
  }

  function showBanner(html, sticky) {
    var b = $('banner');
    b.innerHTML = html;
    b.classList.remove('hidden');
    clearTimeout(bannerTimer);
    if (!sticky) bannerTimer = setTimeout(function () { b.classList.add('hidden'); }, 3400);
  }
  function hideBanner() { $('banner').classList.add('hidden'); }

  function newMatch() {
    state.end = 1;
    state.scores = { red: 0, gold: 0 };
    state.hammer = 'gold';
    state.endsTotal = parseInt($('ends-select').value, 10);
    state.mode = $('mode-select').value;
    $('log').innerHTML = '';
    log('比赛开始：' + state.endsTotal + ' 局，黄队首局后手。');
    startEnd();
  }

  function startEnd() {
    state.stones = [];
    state.thrown = { red: 0, gold: 0 };
    state.scoringIds = [];
    state.trail = [];
    state.delivered = null;
    state.turn = CC.other(state.hammer); // hammer team throws last
    hideBanner();
    beginTurn();
    log('第 ' + state.end + ' 局开始，' + CC.TEAMS[state.hammer].name + '后手。');
  }

  function isHumanTurn() { return state.mode === '2p' || state.turn === 'red'; }

  function beginTurn() {
    state.phase = 'aim';
    state.angle = 0; state.power = 46; state.spin = 1;
    state.charging = false; state.sweep = 0;
    var left = CC.STONES_PER_END - state.thrown[state.turn];
    state.lowerThird = {
      title: CC.TEAMS[state.turn].name + '出壶 · 还剩 ' + left + ' 只',
      sub: 'END ' + state.end + '/' + state.endsTotal + ' · ' +
           (state.hammer === state.turn ? '本局后手 HAMMER' : '先手') +
           ' · 比分 红 ' + state.scores.red + ' : ' + state.scores.gold + ' 黄'
    };
    if (!isHumanTurn()) {
      state.phase = 'ai-aim';
      state.aiTimer = 0.9;
      var shot = CC.AI.chooseShot(state, state.turn);
      state.angle = shot.angle; state.power = shot.power; state.spin = shot.spin;
    }
    syncPanel();
  }

  function deliver() {
    var v = CC.speedForPower(state.power);
    var stone = {
      id: state.nextId++, team: state.turn,
      x: CC.HACK.x, y: CC.HACK.y,
      vx: Math.cos(state.angle) * v, vy: Math.sin(state.angle) * v,
      spin: state.spin, rot: state.spin * 0.4, removed: false, touched: false
    };
    state.stones.push(stone);
    state.delivered = stone;
    state.thrown[state.turn]++;
    state.phase = 'moving';
    state.charging = false;
    state.sweep = 0;
    state.lowerThird = null;
    CC.Sound.deliver();
    syncPanel();
  }

  function finishShot() {
    // A delivered stone short of the hog line that touched nothing is out.
    var d = state.delivered;
    if (d && !d.removed && !d.touched && d.x < CC.HOG_X) {
      d.removed = true;
      log(CC.TEAMS[d.team].name + '这只壶没过前掷线，作废。');
      showBanner('没过前掷线，这只壶作废<small>力度再大一点，或刷冰送它过线</small>');
    }
    state.sweep = 0;
    CC.Sound.setSweep(0);

    if (state.thrown.red >= CC.STONES_PER_END && state.thrown.gold >= CC.STONES_PER_END) {
      finishEnd();
      return;
    }
    state.turn = CC.other(state.turn);
    beginTurn();
  }

  function finishEnd() {
    var result = CC.Physics.scoreEnd(state.stones);
    state.scoringIds = result.scoringIds;
    state.phase = 'end-scored';
    if (result.team) {
      state.scores[result.team] += result.points;
      state.hammer = CC.other(result.team); // scored team loses hammer
      log('第 ' + state.end + ' 局：' + CC.TEAMS[result.team].name + '得 ' + result.points +
          ' 分，总比分 红 ' + state.scores.red + ' : ' + state.scores.gold + ' 黄。');
      showBanner(CC.TEAMS[result.team].name + '本局得 ' + result.points + ' 分！' +
        '<small>总比分 红 ' + state.scores.red + ' : ' + state.scores.gold + ' 黄 · 按 Enter 或点「下一局」继续</small>', true);
      CC.Sound.cheer();
    } else {
      log('第 ' + state.end + ' 局空局，双方不得分，后手不变。');
      showBanner('空局，双方不得分<small>后手不变 · 按 Enter 或点「下一局」继续</small>', true);
    }
    state.lowerThird = null;
    syncPanel();
  }

  function nextEnd() {
    if (state.end >= state.endsTotal) {
      if (state.scores.red === state.scores.gold) {
        state.endsTotal++; // extra end to break the tie
        state.end++;
        log('比分打平，加赛一局！');
        showBanner('比分打平，加赛一局！');
        startEnd();
        return;
      }
      state.phase = 'match-over';
      var winner = state.scores.red > state.scores.gold ? 'red' : 'gold';
      showBanner('🏆 ' + CC.TEAMS[winner].name + '获胜！ ' +
        state.scores.red + ' : ' + state.scores.gold +
        '<small>点「重新开赛」再来一场</small>', true);
      log('比赛结束，' + CC.TEAMS[winner].name + '以 ' + state.scores.red + ' : ' +
          state.scores.gold + ' 获胜。');
      CC.Sound.cheer();
      syncPanel();
      return;
    }
    state.end++;
    startEnd();
  }

  /* ---------------- panel / HUD ---------------- */
  function syncPanel() {
    $('points-red').textContent = state.scores.red;
    $('points-gold').textContent = state.scores.gold;
    $('hammer-red').classList.toggle('on', state.hammer === 'red');
    $('hammer-gold').classList.toggle('on', state.hammer === 'gold');
    $('end-label').textContent = '第 ' + state.end + ' 局 · END ' + state.end + '/' + state.endsTotal;
    $('turn-label').textContent =
      state.phase === 'match-over' ? '比赛结束' :
      state.phase === 'end-scored' ? '本局结算' :
      CC.TEAMS[state.turn].name + (state.phase === 'moving' ? '滑行中…' : '出壶') +
      (state.mode === 'ai' && state.turn === 'gold' ? '（电脑）' : '');

    ['red', 'gold'].forEach(function (team) {
      var box = $('pips-' + team);
      box.innerHTML = '';
      for (var i = 0; i < CC.STONES_PER_END; i++) {
        var pip = document.createElement('span');
        pip.className = 'pip ' + team + (i < state.thrown[team] ? ' spent' : ' full');
        box.appendChild(pip);
      }
    });

    var human = isHumanTurn();
    $('shot-title').textContent =
      state.phase === 'moving' ? '刷冰！' :
      state.phase === 'end-scored' ? '本局结束' :
      state.phase === 'match-over' ? '比赛结束' :
      human ? CC.TEAMS[state.turn].name + '准备出壶' : '黄队（电脑）思考中…';
    $('shot-hint').textContent =
      state.phase === 'moving'
        ? (human || state.mode === '2p'
            ? '在壶前方快速晃动鼠标刷冰：滑得更远、弯得更少。也可以按住空格。'
            : '电脑正在刷冰送壶进营…')
        : state.phase === 'end-scored' ? '金圈标出的是得分壶。'
        : state.phase === 'match-over' ? '点「重新开赛」再来一场，或换个局数。'
        : human ? '移动鼠标瞄准，Q / E 选旋转，按住鼠标或空格蓄力，松开出壶。'
        : '电脑会自己瞄准、击打和刷冰，看它这一壶。';
    $('throw-button').textContent =
      state.phase === 'end-scored' ? '下一局（Enter）' :
      state.phase === 'match-over' ? '重新开赛' : '出壶（Enter）';
    $('throw-button').disabled = !(state.phase === 'aim' && human) &&
      state.phase !== 'end-scored' && state.phase !== 'match-over';
    $('sweep-button').classList.toggle('hidden', state.phase !== 'moving');
    $('curl-left').classList.toggle('active', state.spin < 0);
    $('curl-right').classList.toggle('active', state.spin > 0);
    updatePowerMeter();
  }

  function updatePowerMeter() {
    $('power-fill').style.width = state.power.toFixed(0) + '%';
    $('power-value').textContent = state.power.toFixed(0) + '%';
  }

  /* ---------------- input ---------------- */
  function canvasPos(evt) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (evt.clientX - rect.left) * CC.W / rect.width,
      y: (evt.clientY - rect.top) * CC.H / rect.height
    };
  }

  canvas.addEventListener('pointermove', function (evt) {
    var pos = canvasPos(evt);
    var now = performance.now() / 1000;
    var dt = Math.max(0.008, now - mouse.lastT);
    var moveSpeed = Math.hypot(pos.x - mouse.lastX, pos.y - mouse.lastY) / dt;
    mouse.x = pos.x; mouse.y = pos.y;
    mouse.lastX = pos.x; mouse.lastY = pos.y; mouse.lastT = now;

    if (state.phase === 'aim' && isHumanTurn() && !state.charging) {
      state.angle = clamp(Math.atan2(pos.y - CC.HACK.y, Math.max(60, pos.x - CC.HACK.x)), -0.30, 0.30);
    }
    if (state.phase === 'moving' && state.delivered && !state.delivered.removed) {
      // Scrubbing near / ahead of the stone builds sweep intensity.
      var d = state.delivered;
      var dist = Math.hypot(pos.x - d.x, pos.y - d.y);
      if (dist < 230) mouse.scrub = clamp(mouse.scrub + moveSpeed / 2600, 0, 1);
    }
  });

  canvas.addEventListener('pointerdown', function (evt) {
    CC.Sound.unlock();
    mouse.down = true;
    canvas.setPointerCapture(evt.pointerId);
    if (state.phase === 'aim' && isHumanTurn()) {
      state.charging = true;
      state.phase = 'charging';
      state.power = 6; state.chargeDir = 1;
      syncPanel();
    }
  });

  function releaseCharge() {
    if (state.phase === 'charging') deliver();
  }
  canvas.addEventListener('pointerup', function () { mouse.down = false; releaseCharge(); });
  canvas.addEventListener('pointercancel', function () { mouse.down = false; });

  window.addEventListener('keydown', function (evt) {
    var key = evt.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].indexOf(key) >= 0) evt.preventDefault();
    if (keys[key]) return;
    keys[key] = true;
    CC.Sound.unlock();

    if (key === 'p') { togglePause(); return; }
    if (key === 'm') { toggleSound(); return; }
    if (state.paused) return;

    if (key === 'enter') {
      if (state.phase === 'aim' && isHumanTurn()) deliver();
      else if (state.phase === 'end-scored') nextEnd();
      else if (state.phase === 'match-over') newMatch();
      return;
    }
    if (state.phase === 'aim' && isHumanTurn()) {
      if (key === 'q') { state.spin = -1; syncPanel(); }
      if (key === 'e') { state.spin = 1; syncPanel(); }
      if (key === ' ') {
        state.charging = true; state.phase = 'charging';
        state.power = 6; state.chargeDir = 1; syncPanel();
      }
    }
  });
  window.addEventListener('keyup', function (evt) {
    var key = evt.key.toLowerCase();
    keys[key] = false;
    if (key === ' ' && state.phase === 'charging') releaseCharge();
  });

  function pollKeys(dt) {
    if (state.phase !== 'aim' || !isHumanTurn() || state.paused) return;
    if (keys['a'] || keys['arrowleft']) state.angle = clamp(state.angle - 0.22 * dt, -0.30, 0.30);
    if (keys['d'] || keys['arrowright']) state.angle = clamp(state.angle + 0.22 * dt, -0.30, 0.30);
    if (keys['w'] || keys['arrowup']) { state.power = clamp(state.power + 42 * dt, 5, 100); updatePowerMeter(); }
    if (keys['s'] || keys['arrowdown']) { state.power = clamp(state.power - 42 * dt, 5, 100); updatePowerMeter(); }
  }

  $('curl-left').addEventListener('click', function () { state.spin = -1; syncPanel(); });
  $('curl-right').addEventListener('click', function () { state.spin = 1; syncPanel(); });
  $('throw-button').addEventListener('click', function () {
    CC.Sound.unlock();
    if (state.phase === 'aim' && isHumanTurn()) deliver();
    else if (state.phase === 'end-scored') nextEnd();
    else if (state.phase === 'match-over') newMatch();
  });
  $('new-match').addEventListener('click', function () { CC.Sound.unlock(); newMatch(); });
  $('mode-select').addEventListener('change', newMatch);
  $('ends-select').addEventListener('change', newMatch);

  function togglePause() {
    state.paused = !state.paused;
    $('pause-button').textContent = state.paused ? '继续' : '暂停';
    if (state.paused) showBanner('已暂停<small>按 P 或点「继续」恢复</small>', true);
    else hideBanner();
  }
  $('pause-button').addEventListener('click', togglePause);

  function toggleSound() {
    CC.Sound.enabled = !CC.Sound.enabled;
    $('sound-button').textContent = '声音：' + (CC.Sound.enabled ? '开' : '关');
    if (!CC.Sound.enabled) CC.Sound.setSweep(0);
  }
  $('sound-button').addEventListener('click', toggleSound);

  /* ---------------- main loop ---------------- */
  function update(dt, time) {
    if (state.paused) return;
    pollKeys(dt);

    if (state.phase === 'charging') {
      state.power += state.chargeDir * 68 * dt;
      if (state.power >= 100) { state.power = 100; state.chargeDir = -1; }
      if (state.power <= 5) { state.power = 5; state.chargeDir = 1; }
      updatePowerMeter();
    }

    if (state.phase === 'ai-aim') {
      state.aiTimer -= dt;
      if (state.aiTimer <= 0) deliver();
    }

    if (state.phase === 'moving') {
      // Sweep intensity: mouse scrubbing, holding mouse/space, AI, or demo.
      var target = 0;
      var humanSweeping = isHumanTurn() || state.mode === '2p';
      if (state.demoSweep) target = 0.92;
      else if (!isHumanTurn() && state.mode === 'ai') {
        var d0 = state.delivered;
        target = d0 && d0.x > 420 && d0.x < CC.HOUSE.x - 40 ? 0.8 : 0.25;
      } else if (humanSweeping) {
        target = mouse.scrub;
        if (mouse.down || keys[' ']) target = Math.max(target, 0.62);
      }
      mouse.scrub = Math.max(0, mouse.scrub - dt * 1.5);
      state.sweep += (target - state.sweep) * Math.min(1, dt * 7);
      if (state.sweep < 0.02) state.sweep = 0;
      CC.Sound.setSweep(state.sweep);

      var impacts = CC.Physics.stepAll(state.stones, dt,
        state.delivered ? state.delivered.id : -2, state.sweep);
      impacts.forEach(function (hit) {
        if (hit.strength > 14) CC.Sound.click(hit.strength);
      });
      CC.Physics.markOut(state.stones, state.delivered);

      // Leave a polished trail where the brooms have been.
      var d = state.delivered;
      if (d && !d.removed && state.sweep > 0.12 && Math.hypot(d.vx, d.vy) > 0) {
        var v = Math.hypot(d.vx, d.vy);
        var lastPt = state.trail[state.trail.length - 1];
        if (!lastPt || Math.hypot(d.x - lastPt.x, d.y - lastPt.y) > 15) state.trail.push({
          x: d.x + d.vx / v * (CC.STONE_R + 24),
          y: d.y + d.vy / v * (CC.STONE_R + 24),
          ang: Math.atan2(d.vy, d.vx), t: time
        });
        if (state.trail.length > 420) state.trail.splice(0, state.trail.length - 420);
      }

      if (!CC.Physics.anyMoving(state.stones)) {
        state.settleTimer += dt;
        if (state.settleTimer > 0.45) { state.settleTimer = 0; finishShot(); }
      } else state.settleTimer = 0;
    }
  }

  function frame() {
    var now = performance.now() / 1000;
    var dt = Math.min(0.05, now - lastTime);
    lastTime = now;
    update(dt, now);
    CC.Render.draw(ctx, state, now);
    requestAnimationFrame(frame);
  }

  /* ---------------- demo scenes (for screenshots / a quick look) ------- */
  function addStone(team, x, y, spin) {
    var s = { id: state.nextId++, team: team, x: x, y: y, vx: 0, vy: 0,
              spin: spin || 1, rot: Math.random() * 2, removed: false, touched: true };
    state.stones.push(s);
    return s;
  }

  function setupDemo(kind) {
    state.mode = 'ai'; state.endsTotal = 4; state.end = 3;
    state.scores = { red: 3, gold: 2 }; state.hammer = 'gold';
    state.thrown = { red: 5, gold: 5 }; state.turn = 'red';
    state.stones = []; state.scoringIds = []; state.trail = [];
    addStone('red', 1002, 342, 1);          // shot stone near the button
    addStone('gold', 1072, 392, -1);
    addStone('gold', 952, 438, 1);
    addStone('red', 1114, 316, -1);
    addStone('red', 812, 292, 1);           // guard
    addStone('gold', 786, 428, -1);         // guard
    log('第 3 局激战中，红队暂时领先，黄队握有后手。');

    if (kind === 'sweep') {
      state.thrown.red = 6;
      var d = addStone('red', 430, 322, 1);
      d.vx = 318; d.vy = 14; d.touched = false;
      state.delivered = d;
      state.phase = 'moving';
      state.demoSweep = true;
      state.sweep = 0.92;
      state.lowerThird = null;
      var now = performance.now() / 1000;
      for (var x = 250; x <= 452; x += 16) {
        state.trail.push({ x: x, y: 330 - (x - 250) * 0.035, ang: 0.04, t: now - (452 - x) / 190 });
      }
    } else if (kind === 'score') {
      state.thrown = { red: 8, gold: 8 };
      addStone('red', 1046, 330, 1);
      addStone('gold', 1096, 428, -1);
      finishEnd();
    } else if (kind === 'final') {
      state.end = 4; state.scores = { red: 6, gold: 5 };
      state.thrown = { red: 8, gold: 8 };
      addStone('red', 1046, 330, 1);
      finishEnd();
      nextEnd();
    } else { // cover / aim
      state.angle = -0.045; state.power = 47; state.spin = 1;
      state.phase = 'aim';
      state.lowerThird = {
        title: '红队出壶 · 还剩 3 只',
        sub: 'END 3/4 · 黄队后手 HAMMER · 比分 红 3 : 2 黄'
      };
    }
    syncPanel();
  }

  /* ---------------- self-test (?autotest=1) ---------------- */
  function runAutotest() {
    var lines = [], pass = 0, fail = 0;
    function check(name, ok, detail) {
      lines.push((ok ? 'PASS' : 'FAIL') + ' ' + name + ' — ' + detail);
      if (ok) pass++; else fail++;
    }
    var draw = CC.Physics.simulateShot([], 'red', 0, 46, 0, false);
    check('draw weight reaches the house',
      Math.abs(draw.shooter.x - CC.HOUSE.x) < 130 && !draw.shooter.removed,
      'stops at x=' + draw.shooter.x.toFixed(0) + ' (button x=' + CC.HOUSE.x + ')');

    var guard = CC.Physics.simulateShot([], 'red', 0, 30, 0, false);
    check('guard weight stops in front of the house',
      guard.shooter.x > CC.HOG_X && guard.shooter.x < CC.HOUSE.x - 90,
      'stops at x=' + guard.shooter.x.toFixed(0));

    var curlR = CC.Physics.simulateShot([], 'red', 0, 46, 1, false);
    var curlL = CC.Physics.simulateShot([], 'red', 0, 46, -1, false);
    check('spin curls the stone both ways',
      curlR.shooter.y > CC.HOUSE.y + 18 && curlL.shooter.y < CC.HOUSE.y - 18,
      'right-curl y=' + curlR.shooter.y.toFixed(0) + ', left-curl y=' + curlL.shooter.y.toFixed(0));

    // Sweeping: same shot with full sweep must run farther and straighter.
    function sweptShot(sweep) {
      var s = { id: 1, team: 'red', x: CC.HACK.x, y: CC.HACK.y,
        vx: CC.speedForPower(43), vy: 0, spin: 1, rot: 0, removed: false, touched: false };
      var stones = [s], dt = 1 / 60;
      for (var t = 0; t < 14 && CC.Physics.anyMoving(stones); t += dt) {
        CC.Physics.stepAll(stones, dt, 1, sweep);
      }
      return s;
    }
    var plain = sweptShot(0), swept = sweptShot(1);
    check('sweeping extends and straightens the shot',
      swept.x > plain.x + 35 && Math.abs(swept.y - CC.HOUSE.y) < Math.abs(plain.y - CC.HOUSE.y),
      'plain x=' + plain.x.toFixed(0) + ' y=' + plain.y.toFixed(0) +
      ' vs swept x=' + swept.x.toFixed(0) + ' y=' + swept.y.toFixed(0));

    var target = { id: 2, team: 'gold', x: CC.HOUSE.x, y: CC.HOUSE.y, vx: 0, vy: 0,
                   spin: 1, rot: 0, removed: false, touched: false };
    var hit = CC.Physics.simulateShot([target], 'red', 0, 82, 0, false);
    var movedTarget = hit.stones[0];
    check('takeout moves the target stone',
      movedTarget.removed || Math.hypot(movedTarget.x - CC.HOUSE.x, movedTarget.y - CC.HOUSE.y) > 70,
      'target ends at x=' + movedTarget.x.toFixed(0) + ' removed=' + movedTarget.removed);

    var scored = CC.Physics.scoreEnd([
      { id: 1, team: 'red', x: CC.HOUSE.x + 10, y: CC.HOUSE.y, removed: false },
      { id: 2, team: 'red', x: CC.HOUSE.x - 40, y: CC.HOUSE.y, removed: false },
      { id: 3, team: 'gold', x: CC.HOUSE.x + 80, y: CC.HOUSE.y, removed: false },
      { id: 4, team: 'gold', x: 500, y: CC.HOUSE.y, removed: false }
    ]);
    check('end scoring counts only stones beating the opponent best',
      scored.team === 'red' && scored.points === 2,
      'winner=' + scored.team + ' points=' + scored.points);

    var blank = CC.Physics.scoreEnd([
      { id: 1, team: 'red', x: 500, y: CC.HOUSE.y, removed: false }
    ]);
    check('blank end scores nobody', blank.team === null && blank.points === 0, 'points=0');

    lines.push('AUTOTEST ' + pass + ' passed, ' + fail + ' failed');
    var box = $('autotest-results');
    box.textContent = lines.join('\n');
    box.classList.remove('hidden');
    document.title = 'AUTOTEST ' + pass + '/' + (pass + fail);
    if (window.console) console.log(lines.join('\n'));
  }

  /* ---------------- boot ---------------- */
  var demo = params.get('demo');
  if (demo) setupDemo(demo);
  else newMatch();
  if (params.get('autotest')) runAutotest();
  window.__curling = state; // handy for manual debugging in devtools
  requestAnimationFrame(frame);
})();

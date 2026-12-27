/* Three games on one fixed-step loop: same speed on every screen, drag and tap on phones, keys on computers. */
(() => {
  'use strict';
  const c = document.getElementById('c'), g = c.getContext('2d'), stage = document.getElementById('stage');
  const scoreEl = document.getElementById('score'), noteEl = document.getElementById('note');
  const COL = ['#f5d48f', '#d9aa4e', '#88aaa0', '#a36e4d', '#cbbfa7', '#61744b', '#edc77d'];
  const NOTES = [
    'Feeling grief in waves is normal. It does not run in five fixed steps.',
    'Keeping a bond with someone who died can be healthy.',
    'Social connection is linked with better health.',
    'Safety, choice and trust help people heal together.',
    'Recovery often starts with safety, before anything else.',
    'When people cannot help, they can start blaming the one hurting. Notice it.',
    'Accountability can stay. So can repair.',
    'None of us can be seen whole from the outside.'
  ];
  const beep = (() => {
    let ac;
    const scale = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3];
    return (n) => {
      try {
        ac = ac || new (window.AudioContext || window.webkitAudioContext)();
        const o = ac.createOscillator(), v = ac.createGain();
        o.frequency.value = scale[n % scale.length]; v.gain.setValueAtTime(0.06, ac.currentTime);
        v.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.5);
        o.connect(v).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.5);
      } catch (e) {}
    };
  })();
  const box = (x, y, w, h, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, Math.min(w, h) * 0.22); g.fill(); };

  /* Falling shapes on a 10 by 18 board. */
  function flow() {
    const W = 200, H = 360, S = 20;
    const SHAPES = [[[1,1,1,1]], [[1,1],[1,1]], [[0,1,0],[1,1,1]], [[1,0,0],[1,1,1]], [[0,0,1],[1,1,1]], [[0,1,1],[1,1,0]], [[1,1,0],[0,1,1]]];
    let grid, p, fall, lines, over, bag = [];
    const hit = (m, x, y) => m.some((r, j) => r.some((v, i) => v && (x + i < 0 || x + i > 9 || y + j > 17 || (y + j >= 0 && grid[y + j][x + i]))));
    const spawn = () => {
      if (!bag.length) bag = [0,1,2,3,4,5,6].sort(() => Math.random() - 0.5);
      const k = bag.pop(); p = { m: SHAPES[k], c: COL[k], x: 3, y: 0 };
      if (hit(p.m, p.x, p.y)) over = true;
    };
    const lock = () => {
      p.m.forEach((r, j) => r.forEach((v, i) => { if (v) grid[p.y + j][p.x + i] = p.c; }));
      const keep = grid.filter((r) => r.some((v) => !v)); const n = 18 - keep.length;
      if (n) { lines += n; beep(lines); noteEl.textContent = NOTES[lines % NOTES.length]; }
      while (keep.length < 18) keep.unshift(Array(10).fill(0));
      grid = keep; spawn();
    };
    const move = (dx) => { if (!over && !hit(p.m, p.x + dx, p.y)) p.x += dx; };
    const down = () => { if (over) return; if (!hit(p.m, p.x, p.y + 1)) p.y++; else lock(); };
    const turn = () => {
      if (over) return;
      const m = p.m[0].map((_, i) => p.m.map((r) => r[i]).reverse());
      for (const k of [0, -1, 1, -2, 2]) if (!hit(m, p.x + k, p.y)) { p.m = m; p.x += k; return; }
    };
    const drop = () => { if (over) return; while (!hit(p.m, p.x, p.y + 1)) p.y++; lock(); };
    let start = null;
    return {
      W, H, help: 'Drag to move. Tap to turn. Flick down to drop.',
      reset() { grid = Array.from({ length: 18 }, () => Array(10).fill(0)); lines = 0; fall = 0; over = false; spawn(); },
      update(dt) { if (over) return; fall += dt; if (fall > Math.max(0.12, 0.75 - lines * 0.015)) { fall = 0; down(); } },
      draw() {
        grid.forEach((r, j) => r.forEach((v, i) => box(i * S + 1, j * S + 1, S - 2, S - 2, v || '#18211a')));
        if (!over) {
          let gy = p.y; while (!hit(p.m, p.x, gy + 1)) gy++;
          p.m.forEach((r, j) => r.forEach((v, i) => { if (v) { box((p.x + i) * S + 1, (gy + j) * S + 1, S - 2, S - 2, '#2c3a2e'); } }));
          p.m.forEach((r, j) => r.forEach((v, i) => { if (v) box((p.x + i) * S + 1, (p.y + j) * S + 1, S - 2, S - 2, p.c); }));
        }
      },
      status: () => over ? 'Board full. ' + lines + ' lines' : lines + ' lines',
      down(x, y) { start = { x, y, ox: x, t: performance.now(), moved: false }; },
      move(x) { if (!start) return; while (x - start.x > S) { move(1); start.x += S; start.moved = true; } while (start.x - x > S) { move(-1); start.x -= S; start.moved = true; } },
      up(x, y) {
        if (!start) return;
        const dy = y - start.y, quick = performance.now() - start.t < 300;
        if (quick && dy > S * 2) drop(); else if (!start.moved && Math.abs(dy) < S && Math.abs(x - start.ox) < S) turn();
        start = null;
      },
      key(k) { if (k === 'ArrowLeft') move(-1); if (k === 'ArrowRight') move(1); if (k === 'ArrowUp') turn(); if (k === 'ArrowDown') down(); if (k === ' ') drop(); }
    };
  }

  /* Paddle and light: each broken block releases a chime. */
  function release() {
    const W = 320, H = 440;
    let pad, ball, bricks, lives, score, live, keys = 0;
    const serve = () => { ball = { x: pad, y: H - 46, vx: 0, vy: 0 }; live = false; };
    const launch = () => { if (!live && lives > 0) { live = true; ball.vx = (Math.random() - 0.5) * 180; ball.vy = -290; } };
    const wall = () => { bricks = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++) bricks.push({ x: 8 + i * 44, y: 40 + j * 22, c: COL[j] }); };
    return {
      W, H, help: 'Slide to move. Tap to send the light.',
      reset() { pad = W / 2; lives = 3; score = 0; wall(); serve(); },
      update(dt) {
        if (keys) pad = Math.max(34, Math.min(W - 34, pad + keys * 380 * dt));
        if (!live) { ball.x = pad; return; }
        ball.x += ball.vx * dt; ball.y += ball.vy * dt;
        if (ball.x < 6) { ball.x = 6; ball.vx = Math.abs(ball.vx); }
        if (ball.x > W - 6) { ball.x = W - 6; ball.vx = -Math.abs(ball.vx); }
        if (ball.y < 6) { ball.y = 6; ball.vy = Math.abs(ball.vy); }
        if (ball.vy > 0 && ball.y > H - 40 && ball.y < H - 24 && Math.abs(ball.x - pad) < 40) {
          const off = Math.max(-1, Math.min(1, (ball.x - pad) / 40)), sp = Math.min(440, Math.hypot(ball.vx, ball.vy) + 4);
          ball.vx = sp * off * 0.85; ball.vy = -Math.sqrt(sp * sp - ball.vx * ball.vx);
        }
        if (ball.y > H + 10) { lives--; serve(); }
        const n = bricks.findIndex((b) => ball.x > b.x - 6 && ball.x < b.x + 46 && ball.y > b.y - 6 && ball.y < b.y + 22);
        if (n >= 0) {
          const b = bricks.splice(n, 1)[0]; score++; beep(score);
          if (ball.x < b.x || ball.x > b.x + 40) ball.vx *= -1; else ball.vy *= -1;
          if (score % 5 === 0) noteEl.textContent = NOTES[(score / 5) % NOTES.length];
          if (!bricks.length) { wall(); serve(); }
        }
      },
      draw() {
        bricks.forEach((b) => box(b.x, b.y, 40, 16, b.c));
        box(pad - 34, H - 36, 68, 12, '#edc77d');
        g.fillStyle = '#f2e7d0'; g.beginPath(); g.arc(ball.x, ball.y, 6, 0, 7); g.fill();
      },
      status: () => lives ? score + ' released, ' + lives + ' lives' : 'Out of lives. ' + score + ' released',
      down(x) { pad = Math.max(34, Math.min(W - 34, x)); launch(); },
      move(x) { pad = Math.max(34, Math.min(W - 34, x)); },
      up() {},
      key(k) { if (k === 'ArrowLeft') keys = -1; if (k === 'ArrowRight') keys = 1; if (k === ' ' || k === 'ArrowUp') launch(); },
      keyup(k) { if (k === 'ArrowLeft' || k === 'ArrowRight') keys = 0; }
    };
  }

  /* A new maze every time; gather the stars, each one is a song title. */
  function maze() {
    const N = 11, S = 30, W = N * S, H = N * S;
    const SONGS = ['River to Ocean', 'Honey in the Wound', 'Rivers Pull', 'STARMILK DNA', 'Inside Out'];
    let cells, me, shown, path, stars, got, start = null;
    const DIR = [[0,-1],[1,0],[0,1],[-1,0]];
    const open = (x, y, d) => !(cells[y * N + x] & (1 << d));
    function carve() {
      cells = Array(N * N).fill(15);
      const seen = new Set([0]), stack = [0];
      while (stack.length) {
        const k = stack[stack.length - 1], x = k % N, y = (k / N) | 0;
        const next = DIR.map(([dx, dy], d) => [x + dx, y + dy, d]).filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N && !seen.has(b * N + a));
        if (!next.length) { stack.pop(); continue; }
        const [a, b, d] = next[(Math.random() * next.length) | 0];
        cells[k] &= ~(1 << d); cells[b * N + a] &= ~(1 << ((d + 2) % 4)); seen.add(b * N + a); stack.push(b * N + a);
      }
    }
    /* Shortest route to a tapped square, so one tap walks there. */
    function route(tx, ty) {
      const from = new Map([[me.y * N + me.x, null]]), q = [[me.x, me.y]];
      while (q.length) {
        const [x, y] = q.shift();
        if (x === tx && y === ty) break;
        DIR.forEach(([dx, dy], d) => { const a = x + dx, b = y + dy; if (open(x, y, d) && !from.has(b * N + a)) { from.set(b * N + a, y * N + x); q.push([a, b]); } });
      }
      const out = [];
      for (let k = ty * N + tx; from.get(k) !== null && from.get(k) !== undefined; k = from.get(k)) out.unshift({ x: k % N, y: (k / N) | 0 });
      return out;
    }
    const step = (d) => { const last = path.length ? path[path.length - 1] : me; if (open(last.x, last.y, d)) path.push({ x: last.x + DIR[d][0], y: last.y + DIR[d][1] }); };
    return {
      W, H, help: 'Tap a square to walk there, or swipe. Gather all five stars.',
      reset() {
        carve(); me = { x: 0, y: 0 }; shown = { x: 0, y: 0 }; path = []; got = 0; stars = [];
        while (stars.length < SONGS.length) { const x = (Math.random() * N) | 0, y = (Math.random() * N) | 0; if ((x || y) && !stars.some((s) => s.x === x && s.y === y)) stars.push({ x, y, name: SONGS[stars.length] }); }
      },
      update(dt) {
        const k = Math.min(1, dt * 22);
        shown.x += (me.x - shown.x) * k; shown.y += (me.y - shown.y) * k;
        if (path.length && Math.abs(shown.x - me.x) + Math.abs(shown.y - me.y) < 0.2) {
          me = path.shift();
          const n = stars.findIndex((s) => s.x === me.x && s.y === me.y);
          if (n >= 0) { const s = stars.splice(n, 1)[0]; got++; beep(got + 2); noteEl.textContent = stars.length ? 'You found ' + s.name : 'All five gathered. The way was there the whole time.'; }
        }
      },
      draw() {
        g.strokeStyle = '#61744b'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath();
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const v = cells[y * N + x], a = x * S, b = y * S;
          if (v & 1) { g.moveTo(a, b); g.lineTo(a + S, b); }
          if (v & 2) { g.moveTo(a + S, b); g.lineTo(a + S, b + S); }
          if (v & 4) { g.moveTo(a, b + S); g.lineTo(a + S, b + S); }
          if (v & 8) { g.moveTo(a, b); g.lineTo(a, b + S); }
        }
        g.stroke();
        g.fillStyle = '#f5d48f'; g.font = '18px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
        stars.forEach((s) => g.fillText('\u2605', (s.x + 0.5) * S, (s.y + 0.55) * S));
        g.fillStyle = '#f2e7d0'; g.beginPath(); g.arc((shown.x + 0.5) * S, (shown.y + 0.5) * S, S * 0.28, 0, 7); g.fill();
      },
      status: () => got + ' of ' + SONGS.length + ' stars',
      down(x, y) { start = { x, y }; },
      move() {},
      up(x, y) {
        if (!start) return;
        const dx = x - start.x, dy = y - start.y;
        if (Math.hypot(dx, dy) < 12) path = route(Math.max(0, Math.min(N - 1, (x / S) | 0)), Math.max(0, Math.min(N - 1, (y / S) | 0)));
        else step(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0));
        start = null;
      },
      key(k) { const d = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 }[k]; if (d !== undefined) step(d); }
    };
  }

  const MAKE = { flow, release, maze };
  let game, last = 0, acc = 0, shownStatus = '';
  function fit() {
    const maxW = Math.min(stage.parentElement.clientWidth - 24, 436);
    const maxH = Math.max(280, innerHeight - 340);
    const scale = Math.min(maxW / game.W, maxH / game.H), dpr = Math.min(devicePixelRatio || 1, 2);
    stage.style.width = game.W * scale + 'px'; stage.style.height = game.H * scale + 'px';
    c.width = Math.round(game.W * scale * dpr); c.height = Math.round(game.H * scale * dpr);
    g.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  }
  function choose(name) {
    if (!MAKE[name]) name = 'flow';
    game = MAKE[name](); game.reset(); fit(); noteEl.textContent = game.help; shownStatus = '';
    document.querySelectorAll('[data-g]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.g === name));
    history.replaceState(null, '', '#' + name);
  }
  function loop(now) {
    acc = Math.min(acc + (now - last) / 1000, 0.1); last = now;
    while (acc >= 1 / 120) { game.update(1 / 120); acc -= 1 / 120; }
    g.clearRect(0, 0, game.W, game.H); game.draw();
    const s = game.status(); if (s !== shownStatus) scoreEl.textContent = shownStatus = s;
    requestAnimationFrame(loop);
  }
  const at = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * game.W, (e.clientY - r.top) / r.height * game.H]; };
  c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); game.down(...at(e)); });
  c.addEventListener('pointermove', (e) => game.move(...at(e)));
  c.addEventListener('pointerup', (e) => game.up(...at(e)));
  addEventListener('keydown', (e) => {
    if (e.target.closest('input,button,.smp')) return;
    if (e.key === ' ' || e.key.startsWith('Arrow')) { e.preventDefault(); game.key(e.key); }
  });
  addEventListener('keyup', (e) => game.keyup && game.keyup(e.key));
  addEventListener('resize', () => fit());
  document.querySelector('nav').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) choose(b.dataset.g); });
  document.getElementById('again').onclick = () => { game.reset(); noteEl.textContent = game.help; };
  choose(location.hash.slice(1));
  requestAnimationFrame((t) => { last = t; requestAnimationFrame(loop); });
})();

/* STARMILK player: one bar, one hidden SoundCloud widget, shared by every page. */
(() => {
  'use strict';
  const PROFILE = 'https://soundcloud.com/star-milk-645735333';
  const embed = (url) => 'https://w.soundcloud.com/player/?visual=false&url=' + encodeURIComponent(url);
  const SM = window.SM = { playing: false, rel: 0, ms: 0, wave: null, name: 'STARMILK DNA (acoustic)' };
  let tracks = [], i = 0, widget = null, ready = false, shuffle = false, wantPlay = false;
  try { shuffle = localStorage.getItem('sm.shuffle') === '1'; } catch (e) {}

  const css = document.createElement('style');
  css.textContent = `
  body{padding-bottom:132px}
  .smp{position:fixed;left:0;right:0;bottom:0;z-index:50;background:#0e1511;border-top:1px solid #d9aa4e66;padding:8px 12px calc(8px + env(safe-area-inset-bottom));color:#f2e7d0;font:14px/1.3 system-ui,sans-serif}
  .smp>*{max-width:640px;margin:0 auto}
  .smp button{background:none;border:0;color:inherit;font:inherit;min-width:48px;min-height:48px;border-radius:999px;cursor:pointer}
  .smp button:focus-visible,.smp input:focus-visible{outline:2px solid #f5d48f}
  .smp svg{width:22px;height:22px;fill:currentColor;vertical-align:middle}
  .smp .row{display:flex;align-items:center;gap:4px}
  .smp .title{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .smp .pp{background:#d9aa4e;color:#181f19}
  .smp input[type=range]{display:block;width:100%;height:24px;accent-color:#d9aa4e}
  .smp [aria-pressed=true]{color:#d9aa4e}
  .sml{display:none;max-height:55vh;overflow:auto;overscroll-behavior:contain;padding-bottom:8px}
  .sml.open{display:block}
  .sml input{box-sizing:border-box;width:100%;min-height:48px;border-radius:999px;border:1px solid #354637;background:#181f19;color:#f2e7d0;font-size:16px;padding:0 18px;position:sticky;top:0}
  .sml button{display:block;width:100%;text-align:left;border-radius:8px;padding:0 10px;content-visibility:auto;contain-intrinsic-size:48px}
  .smf{position:fixed;width:1px;height:1px;left:-10px;bottom:0;opacity:0;pointer-events:none;border:0}`;
  document.head.append(css);

  const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const PLAY = icon('M8 5v14l11-7z'), PAUSE = icon('M6 5h4v14H6zM14 5h4v14h-4z');
  const bar = document.createElement('div');
  bar.className = 'smp';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Music player');
  bar.innerHTML = `<div class="sml"><input type="search" aria-label="Search songs" placeholder="Search songs"><div></div></div>
  <input type="range" min="0" max="1000" value="0" aria-label="Position in song">
  <div class="row"><button type="button" data-a="list" aria-label="Song list" aria-expanded="false">${icon('M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z')}</button>
  <span class="title" aria-live="polite"></span>
  <button type="button" data-a="shuffle" aria-label="Shuffle">${icon('M17 3l4 4-4 4V8h-2l-7 9H3v-2h4l7-9h3zM3 7h5l2 2.5-1.3 1.6L7 9H3zm11 7.5 1 1.5h2v-3l4 4-4 4v-3h-3l-1.300-1.700z')}</button>
  <button type="button" data-a="prev" aria-label="Previous song">${icon('M6 5h2v14H6zm3.5 7 9.500 7V5z')}</button>
  <button type="button" data-a="play" class="pp" aria-label="Play">${PLAY}</button>
  <button type="button" data-a="next" aria-label="Next song">${icon('M16 5h2v14h-2zM5 19l9.500-7L5 5z')}</button></div>`;
  const frame = document.createElement('iframe');
  frame.className = 'smf'; frame.title = 'SoundCloud audio'; frame.allow = 'autoplay'; frame.tabIndex = -1;
  frame.src = embed(PROFILE + '/dna');
  document.body.append(frame, bar);

  const $ = (s) => bar.querySelector(s);
  const title = $('.title'), seek = $('input[type=range]'), pp = $('.pp'), panel = $('.sml'), list = panel.lastElementChild, q = panel.firstElementChild;
  let dragging = false;

  function paint() {
    title.textContent = SM.name;
    pp.innerHTML = SM.playing ? PAUSE : PLAY;
    pp.setAttribute('aria-label', SM.playing ? 'Pause' : 'Play');
    $('[data-a=shuffle]').setAttribute('aria-pressed', shuffle);
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: SM.name, artist: 'STARMILK' });
  }

  /* SoundCloud publishes each song's loudness curve; the visualizer draws from it. */
  function loadWave() {
    SM.wave = null;
    widget.getCurrentSound((s) => {
      if (!s || !s.waveform_url) return;
      fetch(s.waveform_url.replace(/\.png$/, '.json')).then((r) => r.json())
        .then((d) => { const m = Math.max(...d.samples) || 1; SM.wave = d.samples.map((v) => v / m); })
        .catch(() => {});
    });
  }

  function load(n, autoplay) {
    if (!tracks.length || !ready) return;
    i = (n + tracks.length) % tracks.length;
    const t = tracks[i];
    SM.name = t.name; SM.rel = 0; SM.ms = 0; seek.value = 0; wantPlay = autoplay; paint();
    widget.load(t.url, { auto_play: autoplay, visual: false, callback: () => { loadWave(); if (wantPlay) widget.play(); } });
    try { localStorage.setItem('sm.last', t.name); } catch (e) {}
  }
  const step = (d) => load(shuffle && d > 0 ? Math.floor(Math.random() * tracks.length) : i + d, true);

  SM.play = (name) => {
    const n = tracks.findIndex((t) => t.name.toLowerCase() === String(name).toLowerCase());
    if (n >= 0) load(n, true);
  };

  function renderList() {
    const s = q.value.trim().toLowerCase();
    list.replaceChildren(...tracks.map((t, n) => [t, n]).filter(([t]) => t.name.toLowerCase().includes(s)).map(([t, n]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = t.name;
      b.onclick = () => { load(n, true); toggleList(false); };
      return b;
    }));
  }
  function toggleList(open) {
    panel.classList.toggle('open', open);
    $('[data-a=list]').setAttribute('aria-expanded', open);
    if (open) renderList();
  }

  bar.addEventListener('click', (e) => {
    const a = e.target.closest('button[data-a]')?.dataset.a;
    if (a === 'list') toggleList(!panel.classList.contains('open'));
    if (a === 'shuffle') { shuffle = !shuffle; try { localStorage.setItem('sm.shuffle', shuffle ? '1' : '0'); } catch (err) {} paint(); }
    if (!ready) return;
    if (a === 'play') widget.toggle();
    if (a === 'next') step(1);
    if (a === 'prev') { if (SM.ms > 4000) widget.seekTo(0); else step(-1); }
  });
  q.oninput = renderList;
  seek.addEventListener('input', () => { dragging = true; });
  seek.addEventListener('change', () => { dragging = false; if (ready) widget.getDuration((d) => widget.seekTo(d * seek.value / 1000)); });

  const api = document.createElement('script');
  api.src = 'https://w.soundcloud.com/player/api.js';
  api.onload = () => {
    widget = window.SC.Widget(frame);
    const E = window.SC.Widget.Events;
    widget.bind(E.READY, () => {
      if (ready) return;
      ready = true; loadWave();
      widget.bind(E.PLAY, () => { SM.playing = true; paint(); });
      widget.bind(E.PAUSE, () => { SM.playing = false; paint(); });
      widget.bind(E.FINISH, () => step(1));
      widget.bind(E.PLAY_PROGRESS, (p) => {
        SM.rel = p.relativePosition; SM.ms = p.currentPosition;
        if (!dragging) seek.value = Math.round(SM.rel * 1000);
      });
    });
  };
  api.onerror = () => { title.textContent = 'SoundCloud is blocked in this browser'; };
  document.head.append(api);
  fetch('starmilk-tracks.json').then((r) => r.json()).then((d) => {
    tracks = Array.isArray(d) ? d : d.tracks;
    i = Math.max(0, tracks.findIndex((t) => t.name === SM.name));
  }).catch(() => {});
  paint();
})();

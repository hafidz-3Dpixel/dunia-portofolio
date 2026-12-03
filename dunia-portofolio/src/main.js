import './style.css';
import * as THREE from 'three';
import { getText } from './i18n/index.js';
import { createWorld, WORLD_RADIUS, SPAWN } from './world.js';
import { createPlayer } from './player.js';
import { createControls } from './controls.js';
import { createAudio } from './audio.js';
import { renderZone, renderDirectory, esc } from './ui.js';

const t = getText();
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const shortest = (from, to) => {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + d;
};
const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
const pad = (n) => String(n).padStart(2, '0');
const isTouch = window.matchMedia('(pointer: coarse)').matches;

// ---------------------------------------------------------------------------
// Teks statis (semua dari src/i18n)
// ---------------------------------------------------------------------------
function applyStaticText() {
  document.title = t.meta.title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', t.meta.description);
  $('loader-logo').textContent = t.profile.initials.slice(0, 1);
  $('loader-text').textContent = t.ui.loading;
  $('brand-mark').textContent = t.profile.initials;
  $('brand-name').textContent = t.profile.name;
  $('brand-tag').textContent = t.profile.tagline;
  $('start-kicker').textContent = t.welcome.kicker;
  $('start-title').textContent = t.profile.name;
  $('start-tag').textContent = t.profile.tagline;
  $('start-label').textContent = t.ui.start;
  $('start-hint').textContent = t.ui.startHint;
  $('tour-take').textContent = t.ui.tourTake;
  $('tour-label').textContent = t.ui.tour;
  $('btn-map').setAttribute('aria-label', t.ui.map);
  $('btn-settings').setAttribute('aria-label', t.ui.settings);
  $('map-title').textContent = t.ui.mapActive;
  $('map-hint').textContent = t.ui.mapHint;
  $('map-close').textContent = t.ui.mapHide;
  $('tour-exit').textContent = '✕ ' + t.ui.tourExit;
  $('tour-explore').textContent = `${t.ui.tourExplore} [E]`;
  $('tour-next').textContent = `${t.ui.tourNext} →`;
  $('p-esc').textContent = t.ui.escResume;
  $('p-resume').textContent = t.ui.resume;
  $('prompt-text').textContent = t.ui.interact;
  $('btn-explore').setAttribute('aria-label', t.ui.interact);

  const s = t.settingsPanel;
  $('set-kicker').textContent = s.kicker;
  $('set-title').textContent = s.title;
  $('set-quality-label').textContent = s.quality;
  const opts = $('set-quality').options;
  [s.qualityAuto, s.qualityHigh, s.qualityMedium, s.qualityLow, s.qualityMobile].forEach((txt, i) => (opts[i].textContent = txt));
  $('set-quality-note').textContent = s.qualityNote;
  $('set-adaptive-l').textContent = s.adaptive;
  $('set-adaptive-d').textContent = s.adaptiveDesc;
  $('set-bgm-l').textContent = s.bgm;
  $('set-bgm-d').textContent = s.bgmDesc;
  $('set-vol-label').textContent = s.volume;
  $('set-ctl-title').textContent = t.controls.title;
  $('set-ctl').innerHTML = ['move', 'run', 'jump', 'look', 'zoom', 'interact', 'map', 'music']
    .map((k) => `<div class="ctl"><span>${esc(t.controls[k][0])}</span><kbd>${esc(t.controls[k][1])}</kbd></div>`)
    .join('');
  $('keys-hint').innerHTML = [['move', 'run', 'jump'], ['interact', 'map', 'music']]
    .flat()
    .map((k) => `<span>${esc(t.controls[k][0])} <kbd>${esc(t.controls[k][1])}</kbd></span>`)
    .join('');
}
applyStaticText();

// ---------------------------------------------------------------------------
// Renderer (dengan fallback jika WebGL tidak ada)
// ---------------------------------------------------------------------------
const canvas = $('c');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  renderer = null;
}

function showFallback(message) {
  $('loader').classList.add('done');
  const fb = $('fallback');
  fb.innerHTML = `${message ? `<p class="note">${esc(message)}</p>` : ''}${renderDirectory(t)}`;
  fb.classList.remove('hidden');
}

if (!renderer) {
  showFallback(t.ui.noWebgl);
} else {
  boot();
}

function boot() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 400);
  renderer.shadowMap.enabled = true;

  const world = createWorld(scene, t);
  const { zones, colliders, sun } = world;
  const zoneById = Object.fromEntries(zones.map((z) => [z.id, z]));

  const player = createPlayer();
  scene.add(player.root);

  const audio = createAudio();

  // ------------------------------------------------------------------ state
  const state = {
    mode: 'intro', // intro | walk | tour
    modal: null, // null | panel | settings | map
    room: 'yard',
    near: null,
    panelZone: null,
    pubTab: 0,
    tourIndex: 0,
    tween: null,
    alignT: 0,
  };
  const pos = new THREE.Vector3(SPAWN.x, 0, SPAWN.z);
  const vel = { x: 0, z: 0, y: 0 };
  let rot = Math.PI;
  // Kamera awal: orbit udara di atas dunia (di atas tajuk pohon), lalu turun ke belakang karakter saat mulai.
  const cam = { yaw: 0.6, pitch: 0.46, dist: 36, target: new THREE.Vector3(0, 3, 2) };

  // ---------------------------------------------------------------- kualitas
  const PRESETS = {
    high: { pr: 2, shadow: 2048, label: 'HIGH' },
    medium: { pr: 1.5, shadow: 1024, label: 'MEDIUM' },
    low: { pr: 1, shadow: 0, label: 'LOW' },
    mobile: { pr: 1.25, shadow: 0, label: 'MOBILE' },
  };
  const quality = { preset: 'auto', adaptive: true, scale: 1 };

  function effectivePreset() {
    if (quality.preset !== 'auto') return PRESETS[quality.preset];
    return isTouch ? PRESETS.mobile : PRESETS.high;
  }

  function applyQuality() {
    const p = effectivePreset();
    const dpr = Math.min(window.devicePixelRatio || 1, p.pr);
    const ratio = Math.max(0.5, dpr * (quality.adaptive ? quality.scale : 1));
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();

    const wantShadow = p.shadow > 0;
    if (renderer.shadowMap.enabled !== wantShadow) {
      renderer.shadowMap.enabled = wantShadow;
      scene.traverse((o) => {
        if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true));
      });
    }
    sun.castShadow = wantShadow;
    if (wantShadow && sun.shadow.mapSize.x !== p.shadow) {
      sun.shadow.mapSize.set(p.shadow, p.shadow);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    player.blob.visible = !wantShadow;

    let label = p.label;
    if (quality.preset === 'auto') {
      const eff = quality.adaptive && quality.scale < 0.65 ? 'LOW' : quality.adaptive && quality.scale < 0.88 ? 'MEDIUM' : p.label;
      label = `AUTO · ${eff}`;
    }
    $('quality-chip').textContent = label;
  }

  let frameAcc = 0;
  let frameN = 0;
  let evalT = 0;
  function adaptQuality(dt) {
    if (!quality.adaptive) return;
    frameAcc += dt;
    frameN++;
    evalT += dt;
    if (evalT < 2.2) return;
    const avg = frameAcc / frameN;
    frameAcc = 0;
    frameN = 0;
    evalT = 0;
    if (avg > 1 / 28 && quality.scale > 0.55) {
      quality.scale = Math.max(0.55, quality.scale - 0.12);
      applyQuality();
    } else if (avg < 1 / 52 && quality.scale < 1) {
      quality.scale = Math.min(1, quality.scale + 0.06);
      applyQuality();
    }
  }
  applyQuality();
  window.addEventListener('resize', applyQuality);

  // ------------------------------------------------------------------ input
  const controls = createControls({
    canvas,
    onInteract: interact,
    onMap: toggleMap,
    onMusic: toggleMusic,
    onEscape: escape,
    onAnyMove: () => {
      if (state.modal === 'map') closeMap();
      else if (state.mode === 'tour' && !state.tween && !state.modal) endTour();
    },
  });

  // ------------------------------------------------------------------ navigasi
  const nav = $('nav');
  nav.innerHTML = zones.map((z) => `<button type="button" data-zone="${z.id}" aria-label="${esc(t.zones[z.id].label)}">${esc(t.zones[z.id].nav)}</button>`).join('');
  nav.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-zone]');
    if (!b || state.mode === 'intro' || state.modal) return;
    if (state.mode === 'tour') endTour();
    travelTo(b.dataset.zone);
  });

  function setRoom(id) {
    state.room = id;
    const z = zoneById[id];
    $('room-name').textContent = t.zones[id].label.replace(/^\d+\s·\s/, '');
    $('room-count').textContent = `${pad(z.index + 1)} / ${pad(zones.length)}`;
    nav.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.zone === id));
  }
  setRoom('yard');

  // ------------------------------------------------------------------ perjalanan cepat
  function travelTo(id, done) {
    const z = zoneById[id];
    if (!z) return;
    closeMap();
    controls.clear();
    const to = new THREE.Vector3(z.ix, 0, z.iz);
    const dist = pos.distanceTo(to);
    const dx = z.lx - z.ix;
    const dz = z.lz - z.iz;
    state.tween = {
      from: pos.clone(),
      to,
      u: 0,
      dur: clamp(0.8 + dist * 0.035, 0.8, 2.4),
      speed: dist / clamp(0.8 + dist * 0.035, 0.8, 2.4),
      fromYaw: cam.yaw,
      toYaw: shortest(cam.yaw, Math.atan2(-dx, -dz)),
      face: Math.atan2(dx, dz),
      id,
      done,
    };
  }

  function stepTween(dt) {
    const tw = state.tween;
    tw.u = Math.min(1, tw.u + dt / tw.dur);
    const e = ease(tw.u);
    pos.lerpVectors(tw.from, tw.to, e);
    pos.y = Math.sin(Math.PI * tw.u) * 0.5;
    cam.yaw = tw.fromYaw + (tw.toYaw - tw.fromYaw) * e;
    cam.pitch += (0.34 - cam.pitch) * Math.min(1, dt * 3);
    rot = shortest(rot, Math.atan2(tw.to.x - tw.from.x, tw.to.z - tw.from.z) || rot);
    if (tw.u >= 1) {
      pos.copy(tw.to);
      pos.y = 0;
      rot = tw.face;
      state.tween = null;
      setRoom(tw.id);
      tw.done?.();
    }
    return tw.speed;
  }

  // ------------------------------------------------------------------ peta
  let mapBuilt = false;
  function buildMap() {
    const plane = $('map-plane');
    const span = WORLD_RADIUS * 2;
    const pct = (v) => ((v + WORLD_RADIUS) / span) * 100;
    let html = '';
    for (const c of colliders) {
      if (c.type === 'b' && c.z0 < 26) {
        html += `<div style="position:absolute;left:${pct(c.x0)}%;top:${pct(c.z0)}%;width:${((c.x1 - c.x0) / span) * 100}%;height:${((c.z1 - c.z0) / span) * 100}%;background:#e9a37a;border-radius:6px;opacity:.9"></div>`;
      }
    }
    html += `<div style="position:absolute;left:${pct(-9 - 5)}%;top:${pct(15 - 5)}%;width:${(10 / span) * 100}%;height:${(10 / span) * 100}%;background:#7fcfe8;border-radius:50%"></div>`;
    html += `<div style="position:absolute;left:${pct(-24 - 3.3)}%;top:${pct(-14 - 3.3)}%;width:${(6.6 / span) * 100}%;height:${(6.6 / span) * 100}%;background:#b08ad8;border-radius:50%"></div>`;
    html += `<div style="position:absolute;left:${pct(-20 - 4.2)}%;top:${pct(8 - 4.2)}%;width:${(8.4 / span) * 100}%;height:${(8.4 / span) * 100}%;background:#8fd6c8;border-radius:50%"></div>`;
    html += zones
      .map((z) => `<button class="map-pin" type="button" data-zone="${z.id}" style="left:${pct(z.lx === z.ix ? z.ix : z.lx)}%;top:${pct(z.id === 'yard' ? z.iz : z.lz)}%">${esc(t.zones[z.id].nav)}</button>`)
      .join('');
    html += '<div class="map-me" id="map-me"></div>';
    plane.innerHTML = html;
    plane.addEventListener('click', (e) => {
      const b = e.target.closest('.map-pin');
      if (!b) return;
      if (state.mode === 'tour') endTour();
      travelTo(b.dataset.zone);
    });
    mapBuilt = true;
  }
  function openMap() {
    if (state.mode === 'intro' || state.modal) return;
    if (!mapBuilt) buildMap();
    state.modal = 'map';
    controls.clear();
    $('map').classList.remove('hidden');
  }
  function closeMap() {
    if (state.modal !== 'map') return;
    state.modal = null;
    $('map').classList.add('hidden');
  }
  function toggleMap() {
    state.modal === 'map' ? closeMap() : openMap();
  }
  $('btn-map').addEventListener('click', toggleMap);
  $('map-close').addEventListener('click', closeMap);
  $('map').addEventListener('click', (e) => {
    if (e.target === $('map')) closeMap();
  });
  function updateMapMe() {
    const me = $('map-me');
    if (!me) return;
    const span = WORLD_RADIUS * 2;
    me.style.left = `${((pos.x + WORLD_RADIUS) / span) * 100}%`;
    me.style.top = `${((pos.z + WORLD_RADIUS) / span) * 100}%`;
  }

  // ------------------------------------------------------------------ panel
  const panelWrap = $('panel-wrap');
  function renderPanel(keepScroll) {
    const id = state.panelZone;
    const z = zoneById[id];
    const body = $('p-body');
    const top = body.scrollTop;
    body.innerHTML = renderZone(id, t, { pubTab: state.pubTab });
    body.scrollTop = keepScroll ? top : 0;
    $('p-step').textContent = `${t.ui.zone.toUpperCase()} ${pad(z.index + 1)} / ${pad(zones.length)}`;
    $('p-index').innerHTML = zones
      .map((q) => `<button type="button" data-zone="${q.id}" class="${q.id === id ? 'active' : ''}"><i>${q.index + 1}</i>${esc(t.zones[q.id].nav)}</button>`)
      .join('');
    const next = zones[z.index + 1];
    const nextBtn = $('p-next');
    if (next) {
      nextBtn.textContent = `${t.ui.next}: ${t.zones[next.id].nav} →`;
      nextBtn.classList.remove('hidden');
      nextBtn.dataset.zone = next.id;
    } else {
      nextBtn.classList.add('hidden');
    }
  }
  function openPanel(id) {
    if (state.modal === 'map') closeMap();
    state.panelZone = id;
    state.modal = 'panel';
    state.pubTab = 0;
    controls.clear();
    setRoom(id);
    renderPanel(false);
    panelWrap.classList.remove('hidden');
    $('panel-close').focus({ preventScroll: true });
  }
  function closePanel() {
    if (state.modal !== 'panel') return;
    state.modal = null;
    panelWrap.classList.add('hidden');
    canvas.focus?.({ preventScroll: true });
  }
  function goZoneFromPanel(id) {
    closePanel();
    if (state.mode === 'tour') {
      state.tourIndex = zoneById[id].index;
      updateTourCard();
    }
    travelTo(id, () => openPanel(id));
  }
  panelWrap.addEventListener('click', (e) => {
    if (e.target === panelWrap) closePanel();
    const pt = e.target.closest('[data-pubtab]');
    if (pt) {
      state.pubTab = clamp(Number(pt.dataset.pubtab) || 0, 0, t.research.tabs.length - 1);
      renderPanel(false);
      return;
    }
    const zb = e.target.closest('#p-index button[data-zone]');
    if (zb) goZoneFromPanel(zb.dataset.zone);
  });
  $('panel-close').addEventListener('click', closePanel);
  $('p-resume').addEventListener('click', closePanel);
  $('p-next').addEventListener('click', (e) => goZoneFromPanel(e.currentTarget.dataset.zone));

  // ------------------------------------------------------------------ pengaturan
  const setWrap = $('settings-wrap');
  function openSettings() {
    if (state.mode === 'intro' || state.modal) return;
    state.modal = 'settings';
    controls.clear();
    setWrap.classList.remove('hidden');
  }
  function closeSettings() {
    if (state.modal !== 'settings') return;
    state.modal = null;
    setWrap.classList.add('hidden');
  }
  $('btn-settings').addEventListener('click', () => (state.modal === 'settings' ? closeSettings() : openSettings()));
  $('set-close').addEventListener('click', closeSettings);
  setWrap.addEventListener('click', (e) => {
    if (e.target === setWrap) closeSettings();
  });
  $('set-quality').addEventListener('change', (e) => {
    quality.preset = e.target.value;
    quality.scale = 1;
    applyQuality();
  });
  $('set-adaptive').addEventListener('change', (e) => {
    quality.adaptive = e.target.checked;
    if (!quality.adaptive) quality.scale = 1;
    applyQuality();
  });
  $('set-bgm').addEventListener('change', (e) => setMusic(e.target.checked));
  $('set-vol').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    $('set-vol-val').textContent = `${v}%`;
    audio.setVolume(v / 100);
  });
  audio.setVolume(0.35);

  function setMusic(on) {
    audio.setOn(on);
    $('set-bgm').checked = on;
    const b = $('btn-music');
    b.classList.toggle('off', !on);
    b.setAttribute('aria-label', on ? t.ui.mute : t.ui.unmute);
  }
  function toggleMusic() {
    if (state.mode === 'intro') return;
    setMusic(!audio.isOn);
  }
  $('btn-music').addEventListener('click', toggleMusic);

  // ------------------------------------------------------------------ tur
  function updateTourCard() {
    const z = zones[state.tourIndex];
    $('tour-step').textContent = `${t.ui.tour.toUpperCase()} · ${pad(state.tourIndex + 1)} / ${pad(zones.length)}`;
    $('tour-name').textContent = t.zones[z.id].label.replace(/^\d+\s·\s/, '');
    $('tour-line').textContent = t.zones[z.id].tourLine;
    $('tour-next').textContent = state.tourIndex === zones.length - 1 ? `${t.ui.close}` : `${t.ui.tourNext} →`;
  }
  function startTour() {
    if (state.mode === 'intro' || state.modal) return;
    state.mode = 'tour';
    state.tourIndex = 0;
    $('tour-card').classList.remove('hidden');
    updateTourCard();
    travelTo(zones[0].id);
  }
  function endTour() {
    if (state.mode !== 'tour') return;
    state.mode = 'walk';
    $('tour-card').classList.add('hidden');
  }
  function tourNext() {
    if (state.tween) return;
    if (state.tourIndex >= zones.length - 1) return endTour();
    state.tourIndex++;
    updateTourCard();
    travelTo(zones[state.tourIndex].id);
  }
  $('btn-tour').addEventListener('click', () => (state.mode === 'tour' ? endTour() : startTour()));
  $('tour-exit').addEventListener('click', endTour);
  $('tour-next').addEventListener('click', tourNext);
  $('tour-explore').addEventListener('click', () => {
    if (!state.tween) openPanel(zones[state.tourIndex].id);
  });

  // ------------------------------------------------------------------ aksi umum
  function interact() {
    if (state.mode === 'intro' || state.modal || state.tween) return;
    if (state.mode === 'tour') return openPanel(zones[state.tourIndex].id);
    if (state.near) openPanel(state.near);
  }
  function escape() {
    if (state.modal === 'panel') return closePanel();
    if (state.modal === 'settings') return closeSettings();
    if (state.modal === 'map') return closeMap();
    if (state.mode === 'tour') endTour();
  }

  // ------------------------------------------------------------------ mulai
  function start() {
    if (state.mode !== 'intro') return;
    state.mode = 'walk';
    state.alignT = 2.2;
    $('start-screen').classList.add('hidden');
    ['topbar', 'room-hud', 'nav', 'fps'].forEach((id) => $(id).classList.remove('hidden'));
    if (isTouch) {
      $('joystick').classList.remove('hidden');
      $('touch-actions').classList.remove('hidden');
    } else {
      $('keys-hint').classList.remove('hidden');
    }
    audio.start();
    setMusic(true);
  }
  $('btn-start').addEventListener('click', start);

  // Tombol versi teks di layar mulai
  {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn ghost';
    b.textContent = t.ui.simpleVersion;
    b.style.marginTop = '6px';
    b.addEventListener('click', () => {
      const fb = $('fallback');
      fb.innerHTML = `<button class="btn" id="fb-back" type="button">← ${esc(t.ui.close)}</button>${renderDirectory(t)}`;
      fb.classList.remove('hidden');
      $('fb-back').addEventListener('click', () => fb.classList.add('hidden'));
    });
    document.querySelector('.start-card').appendChild(b);
  }
  $('start-screen').classList.remove('hidden');

  // ------------------------------------------------------------------ fisika
  const PR = 0.5;
  function resolveCollisions() {
    for (const c of colliders) {
      if (c.type === 'c') {
        const dx = pos.x - c.x;
        const dz = pos.z - c.z;
        const min = c.r + PR;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min) {
          const d = Math.sqrt(d2) || 0.0001;
          pos.x = c.x + (dx / d) * min;
          pos.z = c.z + (dz / d) * min;
        }
      } else {
        const qx = clamp(pos.x, c.x0, c.x1);
        const qz = clamp(pos.z, c.z0, c.z1);
        const dx = pos.x - qx;
        const dz = pos.z - qz;
        const d = Math.hypot(dx, dz);
        if (d < PR) {
          if (d > 0.0001) {
            pos.x = qx + (dx / d) * PR;
            pos.z = qz + (dz / d) * PR;
          } else {
            // di dalam kotak: dorong ke sisi terdekat
            const l = pos.x - c.x0;
            const r = c.x1 - pos.x;
            const tp = pos.z - c.z0;
            const bt = c.z1 - pos.z;
            const m = Math.min(l, r, tp, bt);
            if (m === l) pos.x = c.x0 - PR;
            else if (m === r) pos.x = c.x1 + PR;
            else if (m === tp) pos.z = c.z0 - PR;
            else pos.z = c.z1 + PR;
          }
        }
      }
    }
    const rr = Math.hypot(pos.x, pos.z);
    if (rr > WORLD_RADIUS) {
      pos.x *= WORLD_RADIUS / rr;
      pos.z *= WORLD_RADIUS / rr;
    }
  }

  const WALK = 5.4;
  const RUN = 9.4;
  function stepWalk(dt) {
    const inp = controls.read();
    const mag = Math.hypot(inp.f, inp.r);
    const sy = Math.sin(cam.yaw);
    const cy = Math.cos(cam.yaw);
    const dirX = -sy * inp.f + cy * inp.r;
    const dirZ = -cy * inp.f - sy * inp.r;
    const sp = (inp.run ? RUN : WALK) * Math.min(1, mag);
    const len = Math.hypot(dirX, dirZ) || 1;
    const k = Math.min(1, dt * 12);
    vel.x += ((dirX / len) * sp - vel.x) * k;
    vel.z += ((dirZ / len) * sp - vel.z) * k;
    if (inp.jump && pos.y <= 0.001) vel.y = 7.6;
    controls.consumeJump();
    vel.y -= 22 * dt;
    pos.x += vel.x * dt;
    pos.z += vel.z * dt;
    pos.y += vel.y * dt;
    if (pos.y < 0) {
      pos.y = 0;
      vel.y = 0;
    }
    resolveCollisions();
    const speed = Math.hypot(vel.x, vel.z);
    if (speed > 0.4) rot = shortest(rot, Math.atan2(vel.x, vel.z));
    return speed;
  }

  // ------------------------------------------------------------------ kamera
  function updateCamera(dt, time) {
    const look = controls.consumeLook();
    let tx = pos.x;
    let ty = pos.y + 1.7;
    let tz = pos.z;
    let follow = 12;
    if (state.mode === 'intro') {
      cam.yaw += dt * 0.12;
      tx = 0;
      ty = 3;
      tz = 2;
    } else {
      if (state.modal === null) {
        cam.yaw += look.dyaw;
        cam.pitch = clamp(cam.pitch + look.dpitch, 0.08, 1.2);
        cam.dist = clamp(cam.dist + look.zoom, 4.5, 18);
      }
      if (state.alignT > 0) {
        // Turun mulus dari kamera udara ke belakang karakter
        state.alignT -= dt;
        const k = Math.min(1, dt * 2.6);
        cam.yaw += (shortest(cam.yaw, 0) - cam.yaw) * k;
        cam.dist += (9.5 - cam.dist) * k;
        cam.pitch += (0.36 - cam.pitch) * k;
        follow = 3;
      }
    }
    const f = Math.min(1, dt * follow);
    cam.target.x += (tx - cam.target.x) * f;
    cam.target.y += (ty - cam.target.y) * f;
    cam.target.z += (tz - cam.target.z) * f;
    const cp = Math.cos(cam.pitch);
    const ox = Math.sin(cam.yaw) * cp * cam.dist;
    const oy = Math.sin(cam.pitch) * cam.dist;
    const oz = Math.cos(cam.yaw) * cp * cam.dist;

    // Tabrakan kamera: dekatkan ke karakter jika ada pohon/bangunan di antaranya
    const want = clipCamera(cam.target.x, cam.target.y, cam.target.z, ox, oy, oz, cam.dist);
    if (want < camClip) camClip = want; // masuk cepat agar tidak menembus
    else camClip += (want - camClip) * Math.min(1, dt * 3); // keluar pelan agar halus

    camera.position.set(
      cam.target.x + ox * camClip,
      Math.max(0.6, cam.target.y + oy * camClip),
      cam.target.z + oz * camClip
    );
    camera.lookAt(cam.target.x, cam.target.y, cam.target.z);
  }

  let camClip = 1;
  // Mengembalikan fraksi jarak kamera (0..1) sebelum menabrak rintangan tinggi.
  function clipCamera(tx, ty, tz, ox, oy, oz, dist) {
    const startU = Math.min(1, 1.8 / Math.max(dist, 0.01)); // abaikan sekitar karakter
    const steps = 24;
    let prev = startU;
    for (let i = 1; i <= steps; i++) {
      const u = startU + ((1 - startU) * i) / steps;
      const x = tx + ox * u;
      const y = Math.max(0.6, ty + oy * u);
      const z = tz + oz * u;
      for (const c of colliders) {
        if (c.h === undefined || y > c.h) continue;
        if (c.type === 'c') {
          const dx = x - c.x;
          const dz = z - c.z;
          const rr = c.r + 0.45;
          if (dx * dx + dz * dz < rr * rr) return prev;
        } else if (x > c.x0 - 0.45 && x < c.x1 + 0.45 && z > c.z0 - 0.45 && z < c.z1 + 0.45) {
          return prev;
        }
      }
      prev = u;
    }
    return 1;
  }

  // ------------------------------------------------------------------ loop
  let lastNow = performance.now();
  let elapsed = 0;
  let fpsT = 0;
  let fpsN = 0;
  const fpsEl = $('fps');
  let firstFrame = true;

  function frame() {
    requestAnimationFrame(frame);
    const now = performance.now();
    const rawDt = (now - lastNow) / 1000; // waktu nyata (untuk FPS & kualitas adaptif)
    const dt = Math.min(0.05, rawDt); // dibatasi untuk simulasi agar tidak "melompat"
    lastNow = now;
    elapsed += dt;
    const time = elapsed;

    let speed = 0;
    if (state.tween) speed = stepTween(dt);
    else if (state.mode !== 'intro' && state.modal === null) speed = stepWalk(dt);
    else {
      vel.x *= 0.8;
      vel.z *= 0.8;
    }

    // zona terdekat & prompt
    let near = null;
    if (state.mode === 'walk' && !state.modal && !state.tween) {
      for (const z of zones) {
        if (Math.hypot(pos.x - z.ix, pos.z - z.iz) < z.r) {
          near = z.id;
          break;
        }
      }
    }
    if (near !== state.near) {
      state.near = near;
      $('prompt').classList.toggle('hidden', !near);
      if (near) setRoom(near);
    }

    player.root.position.copy(pos);
    player.root.rotation.y = rot;
    player.animate(dt, speed, pos.y > 0.12 && !state.tween, time);

    updateCamera(dt, time);
    world.update(time, dt, state.near || (state.tween ? state.tween.id : null));
    if (state.modal === 'map') updateMapMe();

    renderer.render(scene, camera);

    if (rawDt < 0.5) adaptQuality(rawDt); // abaikan lonjakan akibat tab di-background
    fpsT += Math.min(rawDt, 0.5);
    fpsN++;
    if (fpsT >= 0.5) {
      fpsEl.textContent = `${Math.round(fpsN / fpsT)} ${t.ui.fps} · ${renderer.info.render.calls} ${t.ui.draws}`;
      fpsT = 0;
      fpsN = 0;
    }

    if (firstFrame) {
      firstFrame = false;
      const hide = () => $('loader').classList.add('done');
      if (document.fonts?.ready) Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]).then(hide);
      else hide();
    }
  }
  frame();

  // Kait untuk pengujian & debugging dari konsol
  window.__dunia = { state, pos, cam, travelTo, openPanel, closePanel, startTour, endTour, start, zones, camera, renderer, scene };
}

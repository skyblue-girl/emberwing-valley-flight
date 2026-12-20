// Emberwing Valley — a golden-hour flight through eight glowing rings and
// home to Runway 36. Keyboard and mouse, canvas only, fully offline:
// terrain, aeroplane and instruments are painted procedurally and every
// sound is synthesized (see audio.js). No assets, no network requests.

import { buildWorld, RINGS, RUNWAY, START } from './world.js';
import { makeCamera, drawWorld, drawPlaneChase, drawCockpitFrame } from './render.js';
import {
  drawHeadingTape, drawAirspeed, drawAltimeter, drawHorizon,
  drawThrottleAndVS, drawMinimap, drawScoreStrip, drawGuide, drawWarnings,
  targetOf, KT, FT,
} from './hud.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shot = params.get('shot');
const world = buildWorld(seed);
const audio = new FlightAudio();

let W = 1280, H = 720;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const state = {
  mode: 'title', // title | flying | paused | help | landed | crashed
  helpFrom: 'title',
  x: START.x, z: START.z, alt: START.alt,
  heading: START.heading, pitch: 2, roll: 0,
  speed: START.speed, throttle: START.throttle, vs: 0,
  ringIndex: 0, score: 0, elapsed: 0,
  camera: 'chase', stalled: false, gust: 0,
  toast: '', toastUntil: 0, landingNote: '', grade: '',
  muted: false, best: Number(localStorage.getItem('emberwing-best') || 0),
};
let particles = [];
let buttons = [];
let simTime = 0;
let stallBeepAt = 0;

function resetFlight() {
  Object.assign(state, {
    x: START.x, z: START.z, alt: START.alt, heading: START.heading,
    pitch: 2, roll: 0, speed: START.speed, throttle: START.throttle, vs: 0,
    ringIndex: 0, score: 0, elapsed: 0, stalled: false,
    toast: 'Ring 1 ahead — Meadow Gate', toastUntil: simTime + 3.4,
    landingNote: '', grade: '',
  });
  particles = [];
}

function startFlight() {
  audio.ensure(); audio.click();
  resetFlight();
  state.mode = 'flying';
  announce('Flight started. Fly through ring 1, Meadow Gate.');
}

function announce(msg) { statusEl.textContent = msg; }

// ---------------------------------------------------------------- input
const keys = new Set();
let drag = null; // {x,y,roll,pitch}

window.addEventListener('keydown', (e) => {
  const k = e.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k)) e.preventDefault();
  if (e.repeat) { keys.add(k); return; }
  keys.add(k);
  audio.ensure();
  if (k === 'Enter' && (state.mode === 'title' || state.mode === 'landed' || state.mode === 'crashed')) startFlight();
  else if (k === 'KeyR' && state.mode !== 'title') startFlight();
  else if (k === 'KeyC' && (state.mode === 'flying' || state.mode === 'paused')) {
    state.camera = state.camera === 'chase' ? 'cockpit' : 'chase';
    state.toast = state.camera === 'cockpit' ? 'Cockpit view' : 'Chase view';
    state.toastUntil = simTime + 1.6;
  } else if (k === 'KeyM') toggleMute();
  else if (k === 'KeyH') {
    if (state.mode === 'help') state.mode = state.helpFrom;
    else if (state.mode === 'flying' || state.mode === 'title' || state.mode === 'paused') {
      state.helpFrom = state.mode === 'paused' ? 'paused' : state.mode;
      state.mode = 'help';
    }
  } else if (k === 'KeyP' || k === 'Escape') {
    if (state.mode === 'flying') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'flying';
    else if (state.mode === 'help') state.mode = state.helpFrom;
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

function toggleMute() {
  state.muted = !state.muted;
  audio.ensure(); audio.setMuted(state.muted);
}

canvas.addEventListener('pointerdown', (e) => {
  audio.ensure();
  const hit = buttons.find((b) => e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h);
  if (hit) { hit.action(); return; }
  if (state.mode === 'flying') drag = { x: e.clientX, y: e.clientY, roll: 0, pitch: 0 };
});
window.addEventListener('pointermove', (e) => {
  if (!drag) return;
  drag.roll = Math.max(-58, Math.min(58, (e.clientX - drag.x) * 0.28));
  drag.pitch = Math.max(-17, Math.min(17, -(e.clientY - drag.y) * 0.09));
});
window.addEventListener('pointerup', () => { drag = null; });
canvas.addEventListener('wheel', (e) => {
  if (state.mode !== 'flying') return;
  e.preventDefault();
  state.throttle = Math.max(0, Math.min(1, state.throttle - Math.sign(e.deltaY) * 0.045));
}, { passive: false });

// ---------------------------------------------------------------- physics
function update(dt) {
  simTime += dt;
  if (state.mode === 'title') {
    // A gentle demo circuit behind the title.
    state.heading = Math.sin(simTime * 0.16) * 16;
    state.roll = Math.cos(simTime * 0.16) * 20;
    state.pitch = 2 + Math.sin(simTime * 0.4) * 1.6;
    const h = state.heading * Math.PI / 180;
    state.x += Math.sin(h) * state.speed * dt;
    state.z += Math.cos(h) * state.speed * dt;
    state.alt = 278 + Math.sin(simTime * 0.3) * 14;
    if (state.z > -420) { state.x = START.x; state.z = START.z; }
    audio.update(0, 0, false);
    return;
  }
  if (state.mode !== 'flying') { audio.update(0, 0, false); return; }

  state.elapsed += dt;

  // Controls: arrows / A,D bank and pitch; W,S throttle; Shift boost.
  let rollTarget = 0, pitchTarget = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) rollTarget -= 54;
  if (keys.has('ArrowRight') || keys.has('KeyD')) rollTarget += 54;
  if (keys.has('ArrowUp') || keys.has('KeyI')) pitchTarget += 16;
  if (keys.has('ArrowDown') || keys.has('KeyK')) pitchTarget -= 15;
  if (drag) { rollTarget = drag.roll; pitchTarget = drag.pitch; }
  if (keys.has('KeyW')) state.throttle = Math.min(1, state.throttle + dt * 0.55);
  if (keys.has('KeyS')) state.throttle = Math.max(0, state.throttle - dt * 0.55);
  if (keys.has('ShiftLeft') || keys.has('ShiftRight')) state.throttle = Math.min(1, state.throttle + dt * 1.4);
  if (keys.has('Space')) state.throttle = Math.max(0, state.throttle - dt * 1.6);

  // Evening thermals: a slow gust field that nudges the wings.
  state.gust = Math.sin(simTime * 0.9 + state.z / 700) * Math.sin(simTime * 0.37 + state.x / 900);
  rollTarget += state.gust * 5;

  const ease = (cur, target, rate) => cur + (target - cur) * Math.min(1, dt * rate);
  state.roll = ease(state.roll, rollTarget, 3.2);
  state.pitch = ease(state.pitch, pitchTarget, 2.6);

  const kt = state.speed * KT;
  state.stalled = kt < 56 && state.alt > 12;
  if (state.stalled) {
    state.pitch = ease(state.pitch, -13, 1.8);
    if (simTime > stallBeepAt) { audio.stallBuzz(); stallBeepAt = simTime + 0.55; }
  }

  // Speed: thrust against drag and gravity along the flight path.
  const pitchRad = state.pitch * Math.PI / 180;
  const accel = state.throttle * 9.2 - 0.00215 * state.speed * state.speed - Math.sin(pitchRad) * 5.4;
  state.speed = Math.max(14, Math.min(76, state.speed + accel * dt));

  // Turn from bank, climb from pitch and lift.
  const turnRate = Math.max(-30, Math.min(30,
    Math.tan(state.roll * Math.PI / 180) * 9.81 / Math.max(24, state.speed) * 57.3));
  state.heading = (state.heading + turnRate * dt + state.gust * dt * 1.1 + 360) % 360;
  state.vs = Math.sin(pitchRad) * state.speed * 0.84
    - Math.max(0, 33 - state.speed) * 0.16
    - (state.stalled ? 8.5 : 0);
  state.alt += state.vs * dt;

  const h = state.heading * Math.PI / 180;
  state.x += Math.sin(h) * state.speed * dt;
  state.z += Math.cos(h) * state.speed * dt;
  // Soft valley walls: nudge back toward the course at the edges.
  state.x = Math.max(-2900, Math.min(2900, state.x));
  state.z = Math.max(-3200, Math.min(3600, state.z));

  // Exhaust puffs trailing in chase view.
  if (Math.random() < 0.55) {
    particles.push({
      x: state.x - Math.sin(h) * 9, z: state.z - Math.cos(h) * 9, alt: state.alt - 1,
      vx: -Math.sin(h) * 6, vz: -Math.cos(h) * 6, va: 1.2,
      life: 0, max: 1.1, size: 2.2, colour: 'rgba(240,230,220,',
    });
  }
  updateParticles(dt);

  // Rings.
  if (state.ringIndex < RINGS.length) {
    const r = RINGS[state.ringIndex];
    const d = Math.hypot(state.x - r.x, state.z - r.z, state.alt - r.alt);
    if (d < r.r * 1.12) {
      const accuracy = Math.max(0, 1 - d / (r.r * 1.12));
      const gained = 500 + Math.round(accuracy * 400);
      state.score += gained;
      burst(r.x, r.z, r.alt);
      audio.ringChime(state.ringIndex);
      state.ringIndex++;
      if (state.ringIndex < RINGS.length) {
        state.toast = `✓ ${r.name}  +${gained} — next: ${RINGS[state.ringIndex].name}`;
      } else {
        state.toast = `✓ ${r.name}  +${gained} — all rings! Land on Runway 36`;
      }
      state.toastUntil = simTime + 3.6;
      announce(state.toast);
    }
  }

  // Ground contact: a landing on the strip, or a very short story elsewhere.
  if (state.alt <= 2.2) {
    state.alt = 2.2;
    const onStrip = Math.abs(state.x - RUNWAY.x) <= RUNWAY.width / 2 + 6
      && state.z >= RUNWAY.zSouth - 30 && state.z <= RUNWAY.zNorth;
    const hdgDiff = Math.min(state.heading, 360 - state.heading);
    const aligned = hdgDiff < 26 || Math.abs(state.heading - 180) < 26;
    if (onStrip && aligned && state.speed * KT < 88 && state.vs > -5.2 && state.ringIndex >= RINGS.length) {
      const smoothness = Math.max(0, 1 - Math.abs(state.vs) / 5.2);
      const centre = Math.max(0, 1 - Math.abs(state.x - RUNWAY.x) / 34);
      const slow = Math.max(0, 1 - Math.abs(state.speed * KT - 62) / 40);
      const bonus = 600 + Math.round((smoothness * 0.45 + centre * 0.3 + slow * 0.25) * 900);
      const timeBonus = Math.max(0, Math.round(2400 - state.elapsed * 7));
      state.score += bonus + timeBonus;
      state.landingNote = state.vs > -1.4 ? 'A greaser — barely a chirp from the tyres.'
        : state.vs > -3 ? 'Firm, honest, on the centreline.' : 'Arrived, more than landed — but down.';
      state.grade = state.score >= 7600 ? 'S' : state.score >= 6600 ? 'A' : state.score >= 5400 ? 'B' : 'C';
      state.mode = 'landed';
      state.pitch = 4; state.roll = 0; state.throttle = 0.08;
      audio.thump(false); audio.fanfare();
      if (state.score > state.best) {
        state.best = state.score;
        localStorage.setItem('emberwing-best', String(state.best));
      }
      announce(`Landed. Score ${state.score}, grade ${state.grade}.`);
    } else if (onStrip && state.ringIndex < RINGS.length) {
      crash('You touched down with rings still glowing. The valley keeps its secrets.');
    } else if (onStrip && !aligned) {
      crash('Across the strip, not along it — the windsock winces.');
    } else if (onStrip) {
      crash(state.vs <= -5.2 ? 'Too steep a descent — the gear folds like a deckchair.' : 'Too fast to stop before the far hedge.');
    } else {
      crash('The meadow was not a runway. The sheep are unimpressed.');
    }
  }

  audio.update(state.throttle, state.speed, true);
}

function crash(note) {
  state.mode = 'crashed';
  state.landingNote = note;
  state.grade = '—';
  burst(state.x, state.z, state.alt + 4);
  audio.thump(true); audio.sadTrombone();
  announce(`Crashed. ${note}`);
}

function burst(x, z, alt) {
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2, sp = 7 + Math.random() * 20;
    particles.push({
      x, z, alt, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp,
      va: (Math.random() - 0.4) * 16, life: 0, max: 1.3 + Math.random() * 0.7,
      size: 1.6 + Math.random() * 2.2, colour: Math.random() > 0.4 ? 'rgba(255,209,102,' : 'rgba(125,255,176,',
    });
  }
}

function updateParticles(dt) {
  for (const p of particles) {
    p.life += dt; p.x += p.vx * dt; p.z += p.vz * dt; p.alt += p.va * dt;
    p.va -= dt * 3;
  }
  particles = particles.filter((p) => p.life < p.max);
}

function drawParticles(cam) {
  for (const p of particles) {
    const pt = cam.project(p.x, p.z, p.alt);
    if (!pt) continue;
    const fade = 1 - p.life / p.max;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(1, p.size * pt.scale * (1 + p.life)), 0, Math.PI * 2);
    ctx.fillStyle = `${p.colour}${(fade * 0.75).toFixed(3)})`;
    ctx.fill();
  }
}

// ---------------------------------------------------------------- screens
function drawButton(x, y, w, h, label, action, primary = false) {
  buttons.push({ x, y, w, h, action });
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  if (primary) { g.addColorStop(0, '#f2762e'); g.addColorStop(1, '#d94f1e'); }
  else { g.addColorStop(0, 'rgba(38,52,82,0.88)'); g.addColorStop(1, 'rgba(22,32,54,0.88)'); }
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = primary ? '#ffd9a0' : 'rgba(255,205,140,0.55)';
  ctx.lineWidth = 1.6; ctx.stroke();
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff6e6';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
}

function drawTitle() {
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(30,18,10,0.65)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 3;
  ctx.font = `800 ${Math.min(64, W * 0.052)}px Georgia, 'Times New Roman', serif`;
  ctx.fillStyle = '#fff3da';
  ctx.fillText('EMBERWING VALLEY', W / 2, 128);
  ctx.shadowBlur = 10;
  ctx.font = 'italic 600 19px Georgia, serif';
  ctx.fillStyle = '#ffd9a0';
  ctx.fillText('eight rings at golden hour, then home to Runway 36', W / 2, 158);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  if (state.best > 0) {
    ctx.font = '600 14px system-ui, sans-serif'; ctx.fillStyle = '#cfe0f2';
    ctx.fillText(`Best flight: ${state.best} points`, W / 2, 184);
  }
  const bw = 240, bh = 50, bx = W / 2 - bw / 2;
  drawButton(bx, H - 196, bw, bh, '✈  Fly the Valley', startFlight, true);
  drawButton(bx - 132, H - 132, 124, 42, 'How to Fly', () => { state.helpFrom = 'title'; state.mode = 'help'; audio.click(); });
  drawButton(bx + 8, H - 132, 124, 42, state.muted ? 'Sound: Off' : 'Sound: On', () => { toggleMute(); });
  ctx.font = '600 13.5px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,240,214,0.92)';
  ctx.shadowColor = 'rgba(20,14,8,0.8)'; ctx.shadowBlur = 6;
  ctx.fillText('← → bank · ↑ ↓ pitch · W / S throttle · C cockpit · drag to steer, wheel for throttle', W / 2, H - 64);
  ctx.shadowBlur = 0;
}

function drawHelp() {
  const w = Math.min(620, W - 60), h = 470;
  const x = W / 2 - w / 2, y = H / 2 - h / 2;
  ctx.fillStyle = 'rgba(10,14,26,0.55)'; ctx.fillRect(0, 0, W, H);
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18);
  ctx.fillStyle = 'rgba(20,28,48,0.94)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,140,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.textAlign = 'left';
  ctx.font = '800 26px Georgia, serif'; ctx.fillStyle = '#fff3da';
  ctx.fillText('How to fly Emberwing', x + 30, y + 44);
  const lines = [
    ['The mission', 'Thread the eight glowing rings in order — follow the'],
    ['', 'green bug on the heading tape — then land northbound'],
    ['', 'on Runway 36, slow and gentle, on the centreline.'],
    ['Bank & turn', '← → or A / D. The aeroplane turns because it banks.'],
    ['Pitch', '↑ climb · ↓ descend (or I / K). Watch the horizon ball.'],
    ['Throttle', 'W / S, Shift for full power, Space to chop it.'],
    ['Mouse', 'Drag to steer · scroll wheel for throttle · click buttons.'],
    ['Views', 'C swaps chase and cockpit. P pauses · H help · M mute · R restart.'],
    ['Stall', 'Below about 56 knots the wing gives up: nose down,'],
    ['', 'add power, and she will fly again.'],
    ['Landing', 'Final ring at 640 ft, then aim for the piano keys,'],
    ['', 'about 62 knots, sinking gently. Two white PAPI, two red.'],
    ['Scoring', 'Rings pay for accuracy; the landing pays for softness,'],
    ['', 'centreline and calm speed; the clock pays the swift.'],
  ];
  let ly = y + 82;
  for (const [head, text] of lines) {
    if (head) {
      ctx.font = '700 14.5px system-ui, sans-serif'; ctx.fillStyle = '#ffd166';
      ctx.fillText(head, x + 30, ly);
    }
    ctx.font = '400 14.5px system-ui, sans-serif'; ctx.fillStyle = '#e6edf7';
    ctx.fillText(text, x + 148, ly);
    ly += 25.5;
  }
  drawButton(W / 2 - 90, y + h - 58, 180, 42, state.helpFrom === 'title' ? 'Back' : 'Back to Flight',
    () => { state.mode = state.helpFrom; audio.click(); }, true);
}

function drawPaused() {
  ctx.fillStyle = 'rgba(10,14,26,0.45)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.font = '800 42px Georgia, serif'; ctx.fillStyle = '#fff3da';
  ctx.shadowColor = 'rgba(20,14,8,0.8)'; ctx.shadowBlur = 12;
  ctx.fillText('Holding pattern', W / 2, H * 0.36);
  ctx.shadowBlur = 0;
  ctx.font = '600 15px system-ui, sans-serif'; ctx.fillStyle = '#cfe0f2';
  ctx.fillText('The valley waits, engines idling.', W / 2, H * 0.36 + 30);
  drawButton(W / 2 - 110, H * 0.46, 220, 48, 'Resume Flight', () => { state.mode = 'flying'; audio.click(); }, true);
  drawButton(W / 2 - 110, H * 0.46 + 62, 104, 42, 'Help', () => { state.helpFrom = 'paused'; state.mode = 'help'; });
  drawButton(W / 2 + 6, H * 0.46 + 62, 104, 42, 'Restart', startFlight);
}

function drawEndPanel() {
  const landed = state.mode === 'landed';
  const w = 340, h = landed ? 318 : 272;
  const x = landed ? Math.min(W - w - 26, W * 0.635) : W / 2 - w / 2;
  const y = landed ? H * 0.24 : H * 0.26;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18);
  ctx.fillStyle = 'rgba(18,26,46,0.88)'; ctx.fill();
  ctx.strokeStyle = landed ? 'rgba(125,255,176,0.65)' : 'rgba(255,138,110,0.65)';
  ctx.lineWidth = 1.8; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '800 30px Georgia, serif'; ctx.fillStyle = '#fff3da';
  ctx.fillText(landed ? 'Down and home' : 'A short flight', x + w / 2, y + 46);
  if (landed) {
    ctx.beginPath(); ctx.arc(x + w / 2, y + 108, 38, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,209,102,0.16)'; ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.font = '800 44px Georgia, serif'; ctx.fillStyle = '#ffd166';
    ctx.fillText(state.grade, x + w / 2, y + 124);
  }
  ctx.font = 'italic 600 14.5px Georgia, serif'; ctx.fillStyle = '#ffd9a0';
  wrapText(state.landingNote, x + w / 2, y + (landed ? 172 : 84), w - 44, 20);
  const mins = Math.floor(state.elapsed / 60), secs = Math.floor(state.elapsed % 60);
  ctx.font = '600 15px system-ui, sans-serif'; ctx.fillStyle = '#e6edf7';
  ctx.fillText(`Rings ${state.ringIndex} / ${RINGS.length}   ·   Time ${mins}:${String(secs).padStart(2, '0')}`, x + w / 2, y + h - 104);
  ctx.font = '800 24px ui-monospace, monospace'; ctx.fillStyle = '#ffe9b8';
  ctx.fillText(`Score ${state.score}`, x + w / 2, y + h - 72);
  if (landed && state.best > 0) {
    ctx.font = '600 12.5px system-ui, sans-serif'; ctx.fillStyle = '#9fc6e8';
    ctx.fillText(state.score >= state.best ? 'A new best flight for the logbook' : `Best: ${state.best}`, x + w / 2, y + h - 50);
  }
  drawButton(x + w / 2 - 105, y + h - 44, 210, 38, 'Fly Again  (Enter)', startFlight, true);
}

function wrapText(text, cx, y, maxW, lh) {
  const words = text.split(' ');
  let line = '', ly = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxW && line) {
      ctx.fillText(line, cx, ly); ly += lh; line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) ctx.fillText(line, cx, ly);
}

// ---------------------------------------------------------------- draw
function draw() {
  buttons = [];
  const cam = makeCamera(state, W, H);
  drawWorld(ctx, cam, world, state, simTime);
  drawParticles(cam);

  if (state.camera === 'cockpit' && state.mode !== 'title') {
    drawCockpitFrame(ctx, W, H, state, simTime);
  } else {
    drawPlaneChase(ctx, W, H, state, simTime);
  }

  // Instruments, lit in every view.
  drawHeadingTape(ctx, W, state);
  if (state.mode !== 'title') drawScoreStrip(ctx, W, state);
  const mapSize = Math.min(158, W * 0.16);
  drawMinimap(ctx, W - mapSize - 16, 14, mapSize, state, simTime);

  if (state.camera === 'cockpit' && state.mode !== 'title') {
    // The panel: a leather-topped shelf of dials across the bottom.
    const pw = Math.min(760, W * 0.78), ph = 168;
    const px = W / 2 - pw / 2, py = H - ph - 8;
    ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 20);
    const pg = ctx.createLinearGradient(0, py, 0, py + ph);
    pg.addColorStop(0, '#2b3040'); pg.addColorStop(0.14, '#1d2230'); pg.addColorStop(1, '#141926');
    ctx.fillStyle = pg; ctx.fill();
    ctx.strokeStyle = 'rgba(255,205,140,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = 'rgba(120,72,44,0.9)';
    ctx.beginPath(); ctx.roundRect(px + 8, py + 6, pw - 16, 12, 6); ctx.fill();
    const r = 56, cy = py + ph / 2 + 14;
    drawAirspeed(ctx, px + pw * 0.17, cy, r, state);
    drawHorizon(ctx, px + pw * 0.42, cy, r, state);
    drawAltimeter(ctx, px + pw * 0.67, cy, r, state);
    drawThrottleAndVS(ctx, px + pw * 0.82 - 20, py + 44, state);
    ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd9a0';
    ctx.fillText('EMBERWING · G-EMBR', px + pw / 2, py + 32);
  } else {
    const r = Math.min(58, H * 0.082);
    drawAirspeed(ctx, 26 + r, H - 26 - r, r, state);
    drawHorizon(ctx, 46 + r * 3, H - 26 - r, r, state);
    drawAltimeter(ctx, W - 26 - r, H - 26 - r, r, state);
    drawThrottleAndVS(ctx, W - 46 - r * 2 - 150, H - 112, state);
  }

  if (state.mode === 'flying') {
    drawGuide(ctx, W, H, state);
    drawWarnings(ctx, W, H, state, simTime);
  }
  if (state.toast && simTime < state.toastUntil && state.mode === 'flying') {
    ctx.font = '700 17px system-ui, sans-serif';
    const tw = ctx.measureText(state.toast).width + 40;
    ctx.beginPath(); ctx.roundRect(W / 2 - tw / 2, H * 0.145, tw, 38, 12);
    ctx.fillStyle = 'rgba(16,34,28,0.78)'; ctx.fill();
    ctx.strokeStyle = 'rgba(125,255,176,0.6)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillStyle = '#d8ffe6';
    ctx.fillText(state.toast, W / 2, H * 0.145 + 25);
  }

  if (state.mode === 'title') drawTitle();
  else if (state.mode === 'help') drawHelp();
  else if (state.mode === 'paused') drawPaused();
  else if (state.mode === 'landed' || state.mode === 'crashed') drawEndPanel();

  if (state.mode === 'flying') {
    ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,240,214,0.75)';
    ctx.shadowColor = 'rgba(20,14,8,0.8)'; ctx.shadowBlur = 5;
    ctx.fillText('C cockpit · P pause · H help · M mute', W - 18, H - 14);
    ctx.shadowBlur = 0;
  }
}

// ---------------------------------------------------------------- shots
// Deterministic staging for screenshots: ?shot=title|ring|cockpit|landing
function stageShot(name) {
  if (name === 'title') {
    Object.assign(state, {
      mode: 'title', camera: 'chase', x: 0, z: -1750, alt: 285,
      heading: 4, pitch: 3, roll: -19, speed: 50, throttle: 0.66,
      ringIndex: 0, score: 0, elapsed: 0, best: 0,
    });
  } else if (name === 'ring') {
    Object.assign(state, {
      mode: 'flying', camera: 'chase', x: 706, z: -168, alt: 318,
      heading: 42, pitch: 2, roll: 16, speed: 49, throttle: 0.68, vs: 1.8,
      ringIndex: 2, score: 1730, elapsed: 97,
      toast: '✓ Wheat Turn  +860 — next: Lantern Town', toastUntil: 1e9,
    });
  } else if (name === 'cockpit') {
    Object.assign(state, {
      mode: 'flying', camera: 'cockpit', x: 6, z: 1390, alt: 118,
      heading: 1, pitch: -4, roll: -3, speed: 34, throttle: 0.34, vs: -2.6,
      ringIndex: 8, score: 6120, elapsed: 264,
      toast: 'Runway 36 ahead — 62 knots, two white, two red', toastUntil: 1e9,
    });
  } else if (name === 'landing') {
    Object.assign(state, {
      mode: 'landed', camera: 'chase', x: 2, z: 2130, alt: 3,
      heading: 0, pitch: 5, roll: 0, speed: 27, throttle: 0.1, vs: -0.9,
      ringIndex: 8, score: 7840, elapsed: 291, grade: 'S', best: 7840,
      landingNote: 'A greaser — barely a chirp from the tyres.',
    });
  }
  simTime = 12.35;
}
if (shot) stageShot(shot);

window.__emberwing = { state, startFlight, RINGS, RUNWAY };

let last = performance.now();
let frames = 0;
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000 || 0.016);
  last = now;
  if (shot) {
    simTime += dt * 0.35; // prop and sparkles live; the staged pose holds
    if (state.mode === 'flying') state.toastUntil = simTime + 10;
  } else {
    update(dt);
  }
  draw();
  frames++;
  if (shot && frames === 4) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
announce('Emberwing Valley. Press Enter or click Fly the Valley to start.');

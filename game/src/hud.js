// Emberwing Valley — instruments. Heading tape up top, airspeed and
// altimeter dials lit amber, an artificial horizon, throttle and vertical
// speed, the ring counter, and a little chart of the valley in the corner.
// In cockpit view the same dials sit in a proper panel across the bottom.

import { RINGS, RUNWAY } from './world.js';

const DEG = Math.PI / 180;
export const KT = 1.94384;   // m/s -> knots
export const FT = 3.28084;   // m -> feet

function panel(ctx, x, y, w, h, r = 14) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(16,22,38,0.62)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,140,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
}

function dialFace(ctx, cx, cy, r, label) {
  const g = ctx.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r);
  g.addColorStop(0, '#2c3852'); g.addColorStop(0.8, '#1a2338'); g.addColorStop(1, '#101828');
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,140,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.93, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.font = `600 ${Math.max(9, r * 0.2)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd9a0';
  ctx.fillText(label, cx, cy + r * 0.72);
}

function needle(ctx, cx, cy, r, angle, colour = '#ffd166') {
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-r * 0.16, r * 0.07); ctx.lineTo(r * 0.8, 0); ctx.lineTo(-r * 0.16, -r * 0.07);
  ctx.closePath(); ctx.fillStyle = colour; ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.1, 0, Math.PI * 2);
  ctx.fillStyle = '#e8e2d2'; ctx.fill();
  ctx.strokeStyle = '#5a5148'; ctx.lineWidth = 1; ctx.stroke();
}

export function drawHeadingTape(ctx, W, state) {
  const tw = Math.min(460, W * 0.42), th = 40;
  const x = W / 2 - tw / 2, y = 14;
  panel(ctx, x, y, tw, th, 10);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 2, y + 2, tw - 4, th - 4, 8); ctx.clip();
  const pxPerDeg = tw / 90;
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 5) {
    const heading = ((Math.round(state.heading / 5) * 5 + d) % 360 + 360) % 360;
    const offset = ((heading - state.heading + 540) % 360) - 180;
    const tx = W / 2 + offset * pxPerDeg;
    if (tx < x + 4 || tx > x + tw - 4) continue;
    const major = heading % 30 === 0;
    ctx.strokeStyle = major ? '#ffe9b8' : 'rgba(220,230,245,0.55)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(tx, y + th - 6); ctx.lineTo(tx, y + th - (major ? 16 : 11)); ctx.stroke();
    if (major) {
      const names = { 0: 'N', 30: '03', 60: '06', 90: 'E', 120: '12', 150: '15', 180: 'S', 210: '21', 240: '24', 270: 'W', 300: '30', 330: '33' };
      ctx.font = `700 ${heading % 90 === 0 ? 17 : 13}px system-ui, sans-serif`;
      ctx.fillStyle = heading % 90 === 0 ? '#ffd166' : '#e6edf7';
      ctx.fillText(names[heading], tx, y + 19);
    }
  }
  // Bug for the next ring / runway bearing.
  const target = targetOf(state);
  const bearing = Math.atan2(target.x - state.x, target.z - state.z) / DEG;
  const rel = ((bearing - state.heading + 540) % 360) - 180;
  if (Math.abs(rel) < 44) {
    const bx = W / 2 + rel * pxPerDeg;
    ctx.fillStyle = '#7dffb0';
    ctx.beginPath();
    ctx.moveTo(bx, y + th - 4); ctx.lineTo(bx - 6, y + th - 14); ctx.lineTo(bx + 6, y + th - 14);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // Centre lubber + digital readout.
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(W / 2, y + th + 2); ctx.lineTo(W / 2 - 7, y + th - 9); ctx.lineTo(W / 2 + 7, y + th - 9);
  ctx.closePath(); ctx.fill();
  const hdg = String(Math.round(((state.heading % 360) + 360) % 360)).padStart(3, '0');
  ctx.font = '700 15px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(16,22,38,0.72)';
  ctx.beginPath(); ctx.roundRect(W / 2 - 34, y + th + 6, 68, 22, 7); ctx.fill();
  ctx.fillStyle = '#ffe9b8';
  ctx.fillText(`${hdg}°`, W / 2, y + th + 21);
}

export function targetOf(state) {
  if (state.ringIndex < RINGS.length) return RINGS[state.ringIndex];
  return { x: RUNWAY.x, z: RUNWAY.zSouth + 260, alt: 0, name: 'Runway 36' };
}

export function drawAirspeed(ctx, cx, cy, r, state) {
  dialFace(ctx, cx, cy, r, 'KNOTS');
  const kt = state.speed * KT;
  for (let v = 0; v <= 160; v += 10) {
    const a = (-225 + (v / 160) * 270) * DEG;
    const major = v % 20 === 0;
    const r1 = r * (major ? 0.76 : 0.82), r2 = r * 0.9;
    ctx.strokeStyle = v < 55 ? '#ff7a5c' : '#e6edf7';
    ctx.lineWidth = major ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.stroke();
    if (major) {
      ctx.font = `700 ${r * 0.21}px system-ui, sans-serif`;
      ctx.fillStyle = '#f2f5fa'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(v), cx + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.6);
    }
  }
  ctx.textBaseline = 'alphabetic';
  // Green arc: the comfortable band.
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.86, (-225 + (62 / 160) * 270) * DEG, (-225 + (128 / 160) * 270) * DEG);
  ctx.strokeStyle = 'rgba(90,230,150,0.8)'; ctx.lineWidth = r * 0.07; ctx.stroke();
  needle(ctx, cx, cy, r, (-225 + Math.min(160, kt) / 160 * 270) * DEG);
  ctx.font = `700 ${r * 0.3}px ui-monospace, monospace`;
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffe9b8';
  ctx.fillText(String(Math.round(kt)), cx, cy + r * 0.34);
}

export function drawAltimeter(ctx, cx, cy, r, state) {
  dialFace(ctx, cx, cy, r, 'ALT · FT');
  const ft = Math.max(0, state.alt * FT);
  for (let v = 0; v < 10; v++) {
    const a = (-90 + v * 36) * DEG;
    ctx.strokeStyle = '#e6edf7'; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.76, cy + Math.sin(a) * r * 0.76);
    ctx.lineTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9);
    ctx.stroke();
    ctx.font = `700 ${r * 0.24}px system-ui, sans-serif`;
    ctx.fillStyle = '#f2f5fa'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(v), cx + Math.cos(a) * r * 0.58, cy + Math.sin(a) * r * 0.58);
  }
  ctx.textBaseline = 'alphabetic';
  needle(ctx, cx, cy, r * 0.62, (-90 + (ft / 1000) * 36) * DEG, '#bcd6f2'); // thousands, short
  needle(ctx, cx, cy, r, (-90 + ((ft % 1000) / 1000) * 360) * DEG);          // hundreds, long
  ctx.font = `700 ${r * 0.27}px ui-monospace, monospace`;
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffe9b8';
  ctx.fillText(String(Math.round(ft / 10) * 10), cx, cy + r * 0.36);
}

export function drawHorizon(ctx, cx, cy, r, state) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-state.roll * DEG);
  const pitchPx = state.pitch * r * 0.055;
  const sky = ctx.createLinearGradient(0, -r * 2, 0, pitchPx);
  sky.addColorStop(0, '#4a7ab5'); sky.addColorStop(1, '#9fc6e8');
  ctx.fillStyle = sky; ctx.fillRect(-r * 2, -r * 2, r * 4, r * 2 + pitchPx);
  const gnd = ctx.createLinearGradient(0, pitchPx, 0, r * 2);
  gnd.addColorStop(0, '#a8763e'); gnd.addColorStop(1, '#6e4a26');
  ctx.fillStyle = gnd; ctx.fillRect(-r * 2, pitchPx, r * 4, r * 2);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 2, pitchPx); ctx.lineTo(r * 2, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.4;
  for (const p of [-20, -10, 10, 20]) {
    const y = pitchPx - p * r * 0.055;
    const w = r * (Math.abs(p) === 20 ? 0.34 : 0.52);
    ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(w, y); ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,205,140,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  // Fixed aeroplane symbol.
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.72, cy); ctx.lineTo(cx - r * 0.22, cy); ctx.lineTo(cx - r * 0.22, cy + r * 0.14);
  ctx.moveTo(cx + r * 0.72, cy); ctx.lineTo(cx + r * 0.22, cy); ctx.lineTo(cx + r * 0.22, cy + r * 0.14);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fillStyle = '#ffd166'; ctx.fill();
  ctx.font = `600 ${Math.max(9, r * 0.2)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd9a0';
  ctx.fillText('ATTITUDE', cx, cy + r * 0.86);
}

export function drawThrottleAndVS(ctx, x, y, state) {
  panel(ctx, x, y, 150, 86, 12);
  ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd9a0'; ctx.fillText('THROTTLE', x + 12, y + 18);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x + 12, y + 24, 126, 12, 6); ctx.fill();
  const tg = ctx.createLinearGradient(x + 12, 0, x + 138, 0);
  tg.addColorStop(0, '#7dffb0'); tg.addColorStop(0.7, '#ffd166'); tg.addColorStop(1, '#ff7a5c');
  ctx.fillStyle = tg;
  ctx.beginPath(); ctx.roundRect(x + 12, y + 24, 126 * state.throttle, 12, 6); ctx.fill();
  ctx.font = '700 12px ui-monospace, monospace'; ctx.fillStyle = '#ffe9b8';
  ctx.fillText(`${Math.round(state.throttle * 100)}%`, x + 112, y + 18);

  ctx.font = '600 10px system-ui, sans-serif'; ctx.fillStyle = '#ffd9a0';
  ctx.fillText('VERT SPEED', x + 12, y + 54);
  const fpm = Math.round(state.vs * FT * 60 / 50) * 50;
  ctx.font = '700 13px ui-monospace, monospace';
  ctx.fillStyle = fpm < -700 ? '#ff9a7a' : '#bfe8c8';
  ctx.fillText(`${fpm > 0 ? '+' : ''}${fpm} fpm`, x + 12, y + 74);
  // Little climb arrow.
  ctx.fillStyle = ctx.fillStyle;
  const ax = x + 128, ay = y + 66;
  ctx.beginPath();
  if (fpm >= 0) { ctx.moveTo(ax, ay - 9); ctx.lineTo(ax - 6, ay + 3); ctx.lineTo(ax + 6, ay + 3); }
  else { ctx.moveTo(ax, ay + 9); ctx.lineTo(ax - 6, ay - 3); ctx.lineTo(ax + 6, ay - 3); }
  ctx.closePath(); ctx.fill();
}

export function drawMinimap(ctx, x, y, size, state, t) {
  panel(ctx, x, y, size, size, 14);
  const map = (wx, wz) => [
    x + ((wx + 2600) / 5200) * size,
    y + size - ((wz + 3000) / 6800) * size,
  ];
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 2, y + 2, size - 4, size - 4, 12); ctx.clip();
  ctx.fillStyle = '#33513a'; ctx.fillRect(x, y, size, size);
  // Bay + river.
  ctx.fillStyle = '#2e6d96'; ctx.fillRect(x, y, size * 0.2, size);
  ctx.strokeStyle = '#4d9ec9'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let z = -2800; z <= 3200; z += 300) {
    const [mx, my] = map(-620 + Math.sin(z / 640) * 360, z);
    if (z === -2800) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  }
  ctx.stroke();
  // Town blob.
  const [tx, ty] = map(1050, 250);
  ctx.fillStyle = 'rgba(255,205,130,0.85)';
  ctx.beginPath(); ctx.arc(tx, ty, 7, 0, Math.PI * 2); ctx.fill();
  // Runway.
  const [rx1, ry1] = map(RUNWAY.x, RUNWAY.zSouth);
  const [rx2, ry2] = map(RUNWAY.x, RUNWAY.zNorth);
  ctx.strokeStyle = '#e8e6da'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(rx1, ry1); ctx.lineTo(rx2, ry2); ctx.stroke();
  // Course line through remaining rings.
  ctx.strokeStyle = 'rgba(255,209,102,0.55)'; ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  let [px, py] = map(state.x, state.z);
  ctx.moveTo(px, py);
  for (let i = state.ringIndex; i < RINGS.length; i++) {
    const [mx, my] = map(RINGS[i].x, RINGS[i].z);
    ctx.lineTo(mx, my);
  }
  ctx.lineTo(rx1, ry1);
  ctx.stroke(); ctx.setLineDash([]);
  // Rings.
  RINGS.forEach((r, i) => {
    const [mx, my] = map(r.x, r.z);
    ctx.beginPath(); ctx.arc(mx, my, i === state.ringIndex ? 6 + Math.sin(t * 4) * 1.4 : 4, 0, Math.PI * 2);
    ctx.fillStyle = i < state.ringIndex ? 'rgba(125,255,176,0.9)' : i === state.ringIndex ? '#ffd166' : 'rgba(180,220,255,0.75)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(16,22,38,0.8)'; ctx.lineWidth = 1.2; ctx.stroke();
  });
  // The plane, a little ember arrow.
  const [ax, ay] = map(state.x, state.z);
  ctx.save();
  ctx.translate(ax, ay); ctx.rotate(state.heading * DEG);
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.4); ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fillStyle = '#ff8a3d'; ctx.fill();
  ctx.strokeStyle = '#fff2cf'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.font = '700 10px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd9a0'; ctx.fillText('EMBERWING VALLEY', x + 10, y + 16);
  ctx.fillStyle = '#ffe9b8'; ctx.fillText('N', x + size - 18, y + 16);
}

export function drawScoreStrip(ctx, W, state) {
  const w = 272, h = 64, x = 16, y = 14;
  panel(ctx, x, y, w, h, 12);
  ctx.textAlign = 'left';
  ctx.font = '600 10px system-ui, sans-serif'; ctx.fillStyle = '#ffd9a0';
  ctx.fillText(state.ringIndex < RINGS.length ? `RING ${state.ringIndex + 1} OF ${RINGS.length} — ${RINGS[state.ringIndex].name.toUpperCase()}` : 'ALL RINGS — LAND ON RUNWAY 36', x + 12, y + 18);
  // Ring pips.
  RINGS.forEach((r, i) => {
    ctx.beginPath(); ctx.arc(x + 18 + i * 22, y + 36, 7, 0, Math.PI * 2);
    ctx.fillStyle = i < state.ringIndex ? '#7dffb0' : i === state.ringIndex ? '#ffd166' : 'rgba(255,255,255,0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,233,184,0.6)'; ctx.lineWidth = 1.2; ctx.stroke();
  });
  const target = targetOf(state);
  const dist = Math.hypot(target.x - state.x, target.z - state.z);
  ctx.font = '700 13px ui-monospace, monospace'; ctx.fillStyle = '#ffe9b8';
  ctx.fillText(`${(dist / 1000).toFixed(2)} km`, x + 202, y + 41);
  ctx.font = '600 11px system-ui, sans-serif'; ctx.fillStyle = '#cfe0f2';
  const mins = Math.floor(state.elapsed / 60), secs = Math.floor(state.elapsed % 60);
  ctx.fillText(`Score ${state.score}   ·   ${mins}:${String(secs).padStart(2, '0')}`, x + 12, y + 57);
}

// Guide arrow at screen centre pointing toward the target when it is off-axis.
export function drawGuide(ctx, W, H, state) {
  const target = targetOf(state);
  const bearing = Math.atan2(target.x - state.x, target.z - state.z) / DEG;
  const rel = ((bearing - state.heading + 540) % 360) - 180;
  const cx = W / 2, cy = H * 0.34;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(16,22,38,0.45)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,140,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.rotate(rel * DEG);
  ctx.beginPath();
  ctx.moveTo(0, -19); ctx.lineTo(8, 8); ctx.lineTo(0, 3); ctx.lineTo(-8, 8);
  ctx.closePath();
  ctx.fillStyle = Math.abs(rel) < 12 ? '#7dffb0' : '#ffd166';
  ctx.fill();
  ctx.restore();
}

export function drawWarnings(ctx, W, H, state, t) {
  const kt = state.speed * KT;
  let msg = null, colour = '#ffb35c';
  if (state.stalled) { msg = '⚠ STALL — nose down, add power'; colour = '#ff6a5c'; }
  else if (state.alt < 70 && state.ringIndex < RINGS.length) { msg = '⚠ LOW — climb, mind the pines'; }
  else if (kt > 138) { msg = '⚠ OVERSPEED — ease the throttle'; }
  if (!msg) return;
  if (Math.floor(t * 2.4) % 2 === 0 && state.stalled) return; // flash
  ctx.font = '800 19px system-ui, sans-serif';
  const w = ctx.measureText(msg).width + 36;
  ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, H * 0.2, w, 36, 10);
  ctx.fillStyle = 'rgba(60,16,12,0.72)'; ctx.fill();
  ctx.strokeStyle = colour; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.textAlign = 'center'; ctx.fillStyle = colour;
  ctx.fillText(msg, W / 2, H * 0.2 + 24);
}

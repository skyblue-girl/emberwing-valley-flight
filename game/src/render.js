// Emberwing Valley — the painter. A hand-rolled perspective projection over
// a canvas: golden-hour sky, patchwork fields, a river, a bay, a lit town,
// pine shelves, snow peaks, glowing rings, the runway, and the little
// ember-orange aeroplane herself, in chase view or from the cockpit.

import { RINGS, RUNWAY } from './world.js';

const DEG = Math.PI / 180;

export function makeCamera(state, W, H) {
  const h = state.heading * DEG;
  const fx = Math.sin(h), fz = Math.cos(h);
  const cockpit = state.camera === 'cockpit';
  const back = cockpit ? -3 : 40;
  const cam = {
    x: state.x - fx * back,
    z: state.z - fz * back,
    alt: state.alt + (cockpit ? 2.2 : 13),
    sinH: Math.sin(h), cosH: Math.cos(h),
    cx: W / 2,
    horizon: H * 0.455 + state.pitch * H * 0.0075,
    focal: H * 1.12,
    roll: state.roll * DEG * 0.42, // the world tilts against the bank
    W, H,
  };
  cam.project = (x, z, alt) => {
    const dx = x - cam.x, dz = z - cam.z;
    const depth = dx * cam.sinH + dz * cam.cosH;
    if (depth < 6) return null;
    const right = dx * cam.cosH - dz * cam.sinH;
    let sx = cam.cx + (right / depth) * cam.focal;
    let sy = cam.horizon - ((alt - cam.alt) / depth) * cam.focal;
    const ox = sx - cam.cx, oy = sy - H * 0.5;
    const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
    sx = cam.cx + ox * cr - oy * sr;
    sy = H * 0.5 + ox * sr + oy * cr;
    return { x: sx, y: sy, depth, scale: cam.focal / depth };
  };
  return cam;
}

function poly(ctx, pts, fill) {
  if (pts.some((p) => !p)) return false;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  return true;
}

function groundQuad(ctx, cam, x, z, w, d, fill) {
  return poly(ctx, [
    cam.project(x - w / 2, z - d / 2, 0), cam.project(x + w / 2, z - d / 2, 0),
    cam.project(x + w / 2, z + d / 2, 0), cam.project(x - w / 2, z + d / 2, 0),
  ], fill);
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * f), g = Math.min(255, ((n >> 8) & 255) * f), b = Math.min(255, (n & 255) * f);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

export function drawSky(ctx, cam, state, t) {
  const { W, H } = cam;
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  sky.addColorStop(0, '#2c4470');
  sky.addColorStop(0.38, '#5d74a8');
  sky.addColorStop(0.66, '#c98a6b');
  sky.addColorStop(0.88, '#f2a65e');
  sky.addColorStop(1, '#ffd98f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // The sun sits low in the west; heading north it glows off the left wing.
  const sunBearing = 285; // degrees
  let rel = ((sunBearing - state.heading + 540) % 360) - 180;
  if (Math.abs(rel) < 95) {
    const sx = cam.cx + Math.tan(rel * DEG) * cam.focal;
    const sy = cam.horizon - H * 0.055 + state.pitch * H * 0.0075;
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, H * 0.55);
    glow.addColorStop(0, 'rgba(255,236,180,0.95)');
    glow.addColorStop(0.12, 'rgba(255,196,110,0.55)');
    glow.addColorStop(0.45, 'rgba(244,140,80,0.18)');
    glow.addColorStop(1, 'rgba(244,140,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.beginPath(); ctx.arc(sx, sy, H * 0.032, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3cf'; ctx.fill();
  }

  // Early stars up top, and a thin crescent moon in the east.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 70; i++) {
    const sx = ((i * 137.5 + state.heading * 2.2) % (W + 40)) - 20;
    const sy = ((i * 89.3) % (H * 0.3));
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.7 + i * 1.7));
    ctx.globalAlpha = tw * (1 - sy / (H * 0.34));
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  let moonRel = ((95 - state.heading + 540) % 360) - 180;
  if (Math.abs(moonRel) < 90) {
    const mx = cam.cx + Math.tan(moonRel * DEG) * cam.focal;
    const my = H * 0.14;
    ctx.beginPath(); ctx.arc(mx, my, 17, 0, Math.PI * 2);
    ctx.fillStyle = '#f4ecd8'; ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 9, my - 5, 14, 0, Math.PI * 2);
    ctx.fillStyle = '#3a5484'; ctx.fill();
  }

  // Far ground haze band so fields melt into the horizon.
  const haze = ctx.createLinearGradient(0, cam.horizon - H * 0.1, 0, H);
  haze.addColorStop(0, 'rgba(246,178,110,0.0)');
  haze.addColorStop(0.25, 'rgba(230,160,105,0.28)');
  haze.addColorStop(1, 'rgba(90,70,60,0.0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, Math.max(0, cam.horizon - H * 0.1), W, H);
}

function drawPeaks(ctx, cam, world) {
  const sorted = [...world.peaks].sort((a, b) =>
    ((b.x - cam.x) ** 2 + (b.z - cam.z) ** 2) - ((a.x - cam.x) ** 2 + (a.z - cam.z) ** 2));
  for (const p of sorted) {
    const apex = cam.project(p.x, p.z, p.h);
    const left = cam.project(p.x - p.w / 2, p.z, 0);
    const right = cam.project(p.x + p.w / 2, p.z, 0);
    const mid = cam.project(p.x + p.w * 0.08, p.z, 0);
    if (!apex || !left || !right || !mid) continue;
    if (apex.x < -cam.W || apex.x > cam.W * 2) continue;
    poly(ctx, [left, apex, mid], '#4c5d80');            // shadow face
    poly(ctx, [mid, apex, right], '#6d7fa3');           // sunlit face
    const snowL = { x: apex.x + (left.x - apex.x) * 0.24, y: apex.y + (left.y - apex.y) * 0.24 };
    const snowR = { x: apex.x + (right.x - apex.x) * 0.24, y: apex.y + (right.y - apex.y) * 0.24 };
    const snowM = { x: apex.x + (mid.x - apex.x) * 0.3, y: apex.y + (mid.y - apex.y) * 0.3 };
    poly(ctx, [snowL, apex, snowM], '#e9eef6');
    poly(ctx, [snowM, apex, snowR], '#f7e8d8');
  }
}

function drawGround(ctx, cam, world, state) {
  const { W, H } = cam;
  // Base earth below the horizon line (rotated with bank).
  ctx.save();
  ctx.translate(cam.cx, H * 0.5); ctx.rotate(cam.roll); ctx.translate(-cam.cx, -H * 0.5);
  const earth = ctx.createLinearGradient(0, cam.horizon, 0, H * 1.2);
  earth.addColorStop(0, '#8a9a58');
  earth.addColorStop(0.4, '#6d8a4a');
  earth.addColorStop(1, '#4c6e3c');
  ctx.fillStyle = earth;
  ctx.fillRect(-W, cam.horizon, W * 3, H * 2);
  ctx.restore();

  // The bay, west: a broad sheet of evening water with a sandy shore.
  groundQuad(ctx, cam, -2900, 200, 2900, 7200, '#2e6d96');
  groundQuad(ctx, cam, -2900, 200, 2900, 7200, 'rgba(244,164,96,0.20)');
  groundQuad(ctx, cam, -1470, 200, 90, 7200, '#e3c493');

  // Patchwork fields, far to near.
  const fields = [...world.fields].sort((a, b) =>
    ((b.x - cam.x) ** 2 + (b.z - cam.z) ** 2) - ((a.x - cam.x) ** 2 + (a.z - cam.z) ** 2));
  for (const f of fields) {
    const c = cam.project(f.x, f.z, 0);
    if (!c || c.depth > 5200) continue;
    const hazeF = Math.max(0.55, 1 - c.depth / 6500);
    if (groundQuad(ctx, cam, f.x, f.z, f.w, f.d, shade(f.colour, f.shade * hazeF)) && f.rows && c.depth < 1500) {
      ctx.strokeStyle = 'rgba(60,50,30,0.16)';
      ctx.lineWidth = Math.max(1, c.scale * 2);
      for (let i = -3; i <= 3; i++) {
        const a = cam.project(f.x - f.w / 2, f.z + i * f.d / 8, 0);
        const b = cam.project(f.x + f.w / 2, f.z + i * f.d / 8, 0);
        if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
    }
  }

  // The river, catching the sky.
  for (let i = 0; i < world.river.length - 1; i++) {
    const a = world.river[i], b = world.river[i + 1];
    const pa = cam.project(a.x, a.z, 0), pb = cam.project(b.x, b.z, 0);
    if (!pa || !pb || Math.min(pa.depth, pb.depth) < 130) continue;
    ctx.strokeStyle = '#3d84b4';
    ctx.lineWidth = Math.min(84, Math.max(1.5, pa.scale * 95));
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,205,140,0.5)';
    ctx.lineWidth = Math.min(24, Math.max(1, pa.scale * 26));
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
  }

  // Roads with a pale centre line.
  for (const road of world.roads) {
    for (let i = 0; i < road.length - 1; i++) {
      const pa = cam.project(road[i].x, road[i].z, 0);
      const pb = cam.project(road[i + 1].x, road[i + 1].z, 0);
      if (!pa || !pb || Math.min(pa.depth, pb.depth) < 130) continue;
      ctx.strokeStyle = '#5a564e';
      ctx.lineWidth = Math.min(40, Math.max(1.2, pa.scale * 22));
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,230,200,0.65)';
      ctx.lineWidth = Math.max(0.7, pa.scale * 2.4);
      ctx.setLineDash([Math.max(3, pa.scale * 14), Math.max(3, pa.scale * 12)]);
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

function drawRunway(ctx, cam, t) {
  const { x, zSouth, zNorth, width } = RUNWAY;
  // Airfield grass apron, then the asphalt strip — painted in segments so
  // the strip still renders when the camera is low over its near end.
  for (let z = zSouth - 210; z < zNorth + 210; z += 105) {
    groundQuad(ctx, cam, x, z + 52, 340, 106, '#5d8a48');
  }
  groundQuad(ctx, cam, x + 130, zSouth + 120, 150, 190, '#7a7d80'); // apron
  for (let z = zSouth; z < zNorth; z += 90) {
    groundQuad(ctx, cam, x, z + 45, width, 91, '#3c4046');
  }
  // Edge stripes.
  for (const side of [-1, 1]) {
    const a = cam.project(x + side * (width / 2 - 2), zSouth, 0);
    const b = cam.project(x + side * (width / 2 - 2), zNorth, 0);
    if (a && b) {
      ctx.strokeStyle = '#e8e6da'; ctx.lineWidth = Math.max(1, a.scale * 1.6);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  // Threshold piano keys at the south end.
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    groundQuad(ctx, cam, x + i * 8, zSouth + 42, 4.6, 62, '#f2f0e4');
  }
  // Centreline dashes.
  for (let z = zSouth + 130; z < zNorth - 60; z += 110) {
    groundQuad(ctx, cam, x, z, 3.2, 52, '#f2f0e4');
  }
  // Touchdown zone marks.
  for (const dz of [210, 300]) for (const side of [-1, 1]) {
    groundQuad(ctx, cam, x + side * 13, zSouth + dz, 5, 44, '#e8e6da');
  }
  // Runway number 36 painted past the threshold.
  const num = cam.project(x, zSouth + 120, 0);
  if (num && num.depth < 1400) {
    ctx.save();
    ctx.translate(num.x, num.y);
    ctx.scale(1, 0.42);
    ctx.font = `700 ${Math.max(8, num.scale * 34)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(242,240,228,0.92)';
    ctx.fillText('36', 0, 0);
    ctx.restore();
  }
  // Edge lights and the sequenced approach flashers running south.
  const blink = Math.floor(t * 2.2) % 2 === 0;
  for (let z = zSouth; z <= zNorth; z += 90) {
    for (const side of [-1, 1]) {
      const p = cam.project(x + side * (width / 2 + 7), z, 1.2);
      if (!p || p.depth > 2600) continue;
      const r = Math.min(5, Math.max(1.4, p.scale * 1.5));
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4);
      g.addColorStop(0, 'rgba(255,240,190,0.95)'); g.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (let i = 1; i <= 6; i++) {
    const p = cam.project(x, zSouth - i * 85, 1.5);
    if (!p || p.depth > 2600) continue;
    const on = Math.floor(t * 3 - i) % 6 === 0;
    const r = Math.max(1.6, p.scale * (on ? 3.2 : 1.6));
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = on ? '#ffffff' : 'rgba(190,220,255,0.75)';
    ctx.fill();
    if (blink && i === 1) { /* threshold greens */ }
  }
  for (const side of [-1, 0, 1]) {
    const p = cam.project(x + side * 20, zSouth - 4, 1.5);
    if (p) {
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.8, p.scale * 2), 0, Math.PI * 2);
      ctx.fillStyle = '#3aff8a'; ctx.fill();
    }
  }
  // PAPI lights beside the touchdown zone: two white, two red on the glide.
  for (let i = 0; i < 4; i++) {
    const p = cam.project(x - width / 2 - 16 - i * 9, zSouth + 260, 1.5);
    if (!p) continue;
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, p.scale * 1.9), 0, Math.PI * 2);
    ctx.fillStyle = i < 2 ? '#ffffff' : '#ff4444'; ctx.fill();
  }
  // A little windsock and hangar by the apron.
  const sockBase = cam.project(x + 95, zSouth + 210, 0);
  const sockTop = cam.project(x + 95, zSouth + 210, 16);
  if (sockBase && sockTop && sockBase.depth < 1800) {
    ctx.strokeStyle = '#d8d8d8'; ctx.lineWidth = Math.max(1, sockBase.scale * 0.8);
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
    const wave = Math.sin(t * 3.1) * sockBase.scale * 2;
    poly(ctx, [sockTop,
      { x: sockTop.x + sockBase.scale * 13, y: sockTop.y + wave + sockBase.scale * 1.6 },
      { x: sockTop.x + sockBase.scale * 13, y: sockTop.y + wave + sockBase.scale * 4.4 }], '#f2762e');
  }
}

function drawTownAndTrees(ctx, cam, world, t) {
  const items = [];
  for (const b of world.town) items.push({ kind: 'house', ...b });
  for (const p of world.pines) items.push({ kind: 'pine', ...p });
  items.sort((a, b) =>
    ((b.x - cam.x) ** 2 + (b.z - cam.z) ** 2) - ((a.x - cam.x) ** 2 + (a.z - cam.z) ** 2));

  for (const it of items) {
    const base = cam.project(it.x, it.z, 0);
    if (!base || base.depth > 3400) continue;
    if (base.x < -160 || base.x > cam.W + 160) continue;
    if (it.kind === 'pine') {
      const hPx = it.h * base.scale;
      if (hPx < 2.5) continue;
      const wPx = hPx * 0.34;
      ctx.fillStyle = '#5a4030';
      ctx.fillRect(base.x - wPx * 0.06, base.y - hPx * 0.16, wPx * 0.12, hPx * 0.16);
      const tones = ['#2e5d3a', '#356b42', '#28502f', '#3d7a4a'];
      ctx.fillStyle = tones[Math.floor(it.tone * 4) % 4];
      for (let tier = 0; tier < 3; tier++) {
        const ty = base.y - hPx * (0.12 + tier * 0.27);
        const tw = wPx * (1 - tier * 0.26);
        ctx.beginPath();
        ctx.moveTo(base.x - tw / 2, ty);
        ctx.lineTo(base.x + tw / 2, ty);
        ctx.lineTo(base.x, ty - hPx * 0.42);
        ctx.closePath(); ctx.fill();
      }
      // Warm rim light on the sun side.
      ctx.strokeStyle = 'rgba(255,180,100,0.35)';
      ctx.lineWidth = Math.max(0.7, wPx * 0.05);
      ctx.beginPath();
      ctx.moveTo(base.x - wPx / 2, base.y - hPx * 0.12);
      ctx.lineTo(base.x, base.y - hPx * 0.96);
      ctx.stroke();
    } else {
      const top = cam.project(it.x, it.z, it.h);
      if (!top) continue;
      const wPx = Math.max(2, it.w * base.scale);
      const hPx = base.y - top.y;
      if (hPx < 3) continue;
      // Shadow side then sunlit front, roof on top.
      ctx.fillStyle = shade(it.hue, 0.72);
      ctx.fillRect(base.x - wPx / 2, top.y, wPx / 2, hPx);
      ctx.fillStyle = it.hue;
      ctx.fillRect(base.x, top.y, wPx / 2, hPx);
      ctx.fillStyle = it.roof;
      ctx.beginPath();
      ctx.moveTo(base.x - wPx * 0.58, top.y);
      ctx.lineTo(base.x + wPx * 0.58, top.y);
      ctx.lineTo(base.x, top.y - hPx * 0.24);
      ctx.closePath(); ctx.fill();
      if (it.tower) {
        ctx.beginPath(); ctx.arc(base.x, top.y + hPx * 0.16, Math.max(2, wPx * 0.3), 0, Math.PI * 2);
        ctx.fillStyle = '#fff6da'; ctx.fill();
        ctx.strokeStyle = '#5a4a3a'; ctx.lineWidth = 1; ctx.stroke();
        const r = Math.max(2, wPx * 0.3);
        ctx.beginPath();
        ctx.moveTo(base.x, top.y + hPx * 0.16);
        ctx.lineTo(base.x + r * 0.55, top.y + hPx * 0.16 - r * 0.5);
        ctx.moveTo(base.x, top.y + hPx * 0.16);
        ctx.lineTo(base.x - r * 0.3, top.y + hPx * 0.16 - r * 0.8);
        ctx.stroke();
      }
      // Lit windows: a deterministic sprinkle of warm squares.
      if (wPx > 9 && hPx > 12) {
        const cols = Math.max(2, Math.floor(wPx / 11));
        const rows = Math.max(2, Math.floor(hPx / 14));
        let s = it.seed;
        const next = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const on = next() < it.lit;
            if (!on) continue;
            const wx = base.x - wPx / 2 + (c + 0.5) * (wPx / cols);
            const wy = top.y + (r + 0.55) * (hPx / rows);
            const ws = Math.max(1.4, Math.min(4.5, wPx / cols * 0.42));
            ctx.fillStyle = next() > 0.25 ? 'rgba(255,205,110,0.95)' : 'rgba(190,225,255,0.9)';
            ctx.fillRect(wx - ws / 2, wy - ws / 2, ws, ws * 1.25);
          }
        }
      }
    }
  }
}

function drawClouds(ctx, cam, world, t) {
  const sorted = [...world.clouds].sort((a, b) =>
    ((b.x - cam.x) ** 2 + (b.z - cam.z) ** 2) - ((a.x - cam.x) ** 2 + (a.z - cam.z) ** 2));
  for (const c of sorted) {
    const drift = (t * 4) % 800;
    const p = cam.project(c.x + drift, c.z, c.alt);
    if (!p || p.depth > 6500 || p.depth < 260) continue;
    const w = c.s * p.scale;
    if (w < 14 || p.x < -w || p.x > cam.W + w) continue;
    let s = c.seed;
    const next = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    for (let i = 0; i < c.puffs; i++) {
      const px = p.x + (next() - 0.5) * w;
      const py = p.y + (next() - 0.5) * w * 0.16;
      const pr = w * (0.2 + next() * 0.2);
      const g = ctx.createRadialGradient(px, py - pr * 0.3, 0, px, py, pr);
      g.addColorStop(0, 'rgba(255,226,200,0.85)');
      g.addColorStop(0.55, 'rgba(244,180,150,0.5)');
      g.addColorStop(1, 'rgba(220,150,150,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, py, pr, pr * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawRings(ctx, cam, state, t) {
  // Far rings first so the active one paints on top.
  const order = RINGS.map((r, i) => ({ r, i })).sort((a, b) =>
    ((b.r.x - cam.x) ** 2 + (b.r.z - cam.z) ** 2) - ((a.r.x - cam.x) ** 2 + (a.r.z - cam.z) ** 2));
  for (const { r, i } of order) {
    const done = i < state.ringIndex;
    const active = i === state.ringIndex;
    if (done) continue;
    const c = cam.project(r.x, r.z, r.alt);
    if (!c) continue;
    const radius = r.r * c.scale;
    if (radius < 3) continue;
    // Rings face the approaching pilot: ellipse squeezed by viewing angle
    // against the leg that leads into this ring.
    const prev = RINGS[i - 1] || { x: 0, z: -1850 };
    const course = Math.atan2(r.x - prev.x, r.z - prev.z) / DEG;
    let rel = Math.abs(((course - state.heading + 540) % 360) - 180);
    const squeeze = Math.max(0.16, Math.abs(Math.cos(rel * DEG)));
    const pulse = active ? 1 + Math.sin(t * 3.4) * 0.035 : 1;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(cam.roll);
    if (active) {
      const glow = ctx.createRadialGradient(0, 0, radius * 0.55, 0, 0, radius * 1.5);
      glow.addColorStop(0, 'rgba(255,190,80,0)');
      glow.addColorStop(0.72, 'rgba(255,190,80,0.35)');
      glow.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.ellipse(0, 0, radius * 1.5 * squeeze, radius * 1.5, 0, 0, Math.PI * 2); ctx.fill();
      // Light pillar so the gate reads from across the valley.
      const pillar = ctx.createLinearGradient(0, -radius * 3.4, 0, radius * 2.6);
      pillar.addColorStop(0, 'rgba(255,205,110,0)');
      pillar.addColorStop(0.55, 'rgba(255,205,110,0.20)');
      pillar.addColorStop(1, 'rgba(255,205,110,0)');
      ctx.fillStyle = pillar;
      ctx.fillRect(-radius * 0.16, -radius * 3.4, radius * 0.32, radius * 6);
    }
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * squeeze * pulse, radius * pulse, 0, 0, Math.PI * 2);
    ctx.strokeStyle = active ? '#ffd166' : 'rgba(160,220,255,0.55)';
    ctx.lineWidth = Math.max(1.6, radius * (active ? 0.085 : 0.05));
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * squeeze * pulse, radius * pulse, 0, 0, Math.PI * 2);
    ctx.strokeStyle = active ? 'rgba(255,246,220,0.95)' : 'rgba(220,240,255,0.5)';
    ctx.lineWidth = Math.max(0.8, radius * 0.028);
    ctx.stroke();
    // Orbiting sparkles on the active ring.
    if (active && radius > 26) {
      for (let k = 0; k < 10; k++) {
        const a = t * 1.6 + (k / 10) * Math.PI * 2;
        const sx = Math.cos(a) * radius * squeeze * pulse;
        const sy = Math.sin(a) * radius * pulse;
        ctx.beginPath(); ctx.arc(sx, sy, Math.max(1.4, radius * 0.035), 0, Math.PI * 2);
        ctx.fillStyle = '#fff2cf'; ctx.fill();
      }
      ctx.font = `700 ${Math.max(11, Math.min(19, radius * 0.24))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,26,44,0.55)';
      const label = `${i + 1} · ${r.name}`;
      const tw = ctx.measureText(label).width;
      ctx.beginPath(); ctx.roundRect(-tw / 2 - 9, -radius * pulse - 30, tw + 18, 22, 11); ctx.fill();
      ctx.fillStyle = '#ffe9b8';
      ctx.fillText(label, 0, -radius * pulse - 15);
    }
    ctx.restore();
  }
}

export function drawWorld(ctx, cam, world, state, t) {
  drawSky(ctx, cam, state, t);
  drawPeaks(ctx, cam, world);
  drawGround(ctx, cam, world, state);
  drawRunway(ctx, cam, t);
  drawTownAndTrees(ctx, cam, world, t);
  drawRings(ctx, cam, state, t);
  drawClouds(ctx, cam, world, t);
}

// The aeroplane, chase view: a low-wing taildragger in ember orange and
// cream, prop blurred, nav lights lit, banking with the player's roll.
export function drawPlaneChase(ctx, W, H, state, t) {
  const cx = W / 2;
  const cy = H * 0.635 + Math.sin(t * 2.1) * 2.2;
  const s = H / 720;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.roll * DEG * 0.92);
  ctx.scale(s, s);

  // Soft shadow of the airframe on nothing — a glow of exhaust haze instead.
  const haze = ctx.createRadialGradient(0, 26, 0, 0, 26, 150);
  haze.addColorStop(0, 'rgba(40,30,30,0.20)');
  haze.addColorStop(1, 'rgba(40,30,30,0)');
  ctx.fillStyle = haze;
  ctx.beginPath(); ctx.ellipse(0, 30, 170, 42, 0, 0, Math.PI * 2); ctx.fill();

  // Main wing (behind fuselage), slight dihedral, cream with ember tips.
  const wing = (dir) => {
    ctx.beginPath();
    ctx.moveTo(dir * 14, 6);
    ctx.lineTo(dir * 196, -16);
    ctx.quadraticCurveTo(dir * 214, -18, dir * 212, -6);
    ctx.lineTo(dir * 196, 10);
    ctx.lineTo(dir * 16, 26);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -20, 0, 28);
    g.addColorStop(0, '#f6ead2'); g.addColorStop(0.7, '#e8d3ac'); g.addColorStop(1, '#c9a876');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,40,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();
    // Ember tip + stripe.
    ctx.beginPath();
    ctx.moveTo(dir * 168, -13); ctx.lineTo(dir * 196, -16);
    ctx.quadraticCurveTo(dir * 214, -18, dir * 212, -6);
    ctx.lineTo(dir * 196, 10); ctx.lineTo(dir * 168, 7);
    ctx.closePath(); ctx.fillStyle = '#e85d26'; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(dir * 150, -11); ctx.lineTo(dir * 162, -12);
    ctx.lineTo(dir * 162, 6); ctx.lineTo(dir * 150, 4);
    ctx.closePath(); ctx.fillStyle = '#274b63'; ctx.fill();
    // Aileron hinge line.
    ctx.strokeStyle = 'rgba(90,60,40,0.35)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(dir * 60, 16); ctx.lineTo(dir * 188, -2); ctx.stroke();
  };
  wing(-1); wing(1);

  // Tailplane + fin.
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * 8, 58);
    ctx.lineTo(dir * 74, 48);
    ctx.quadraticCurveTo(dir * 84, 48, dir * 82, 56);
    ctx.lineTo(dir * 70, 66);
    ctx.lineTo(dir * 10, 70);
    ctx.closePath();
    ctx.fillStyle = '#e8d3ac'; ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,40,0.4)'; ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, 34);
  ctx.quadraticCurveTo(4, 2, 16, -16);
  ctx.lineTo(30, -14);
  ctx.quadraticCurveTo(24, 26, 20, 62);
  ctx.lineTo(-6, 64);
  ctx.quadraticCurveTo(-8, 48, 0, 34);
  ctx.closePath();
  ctx.fillStyle = '#e85d26'; ctx.fill();
  ctx.strokeStyle = 'rgba(90,40,20,0.5)'; ctx.stroke();
  ctx.beginPath(); ctx.arc(11, 8, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#f6ead2'; ctx.fill();
  ctx.fillStyle = '#274b63';
  ctx.font = '700 9px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('E', 11, 11.5);

  // Fuselage: a tapered teardrop from spinner to tail, seen from behind-above.
  const body = ctx.createLinearGradient(-30, 0, 30, 0);
  body.addColorStop(0, '#c94e1e');
  body.addColorStop(0.32, '#f2762e');
  body.addColorStop(0.52, '#ffa25e');
  body.addColorStop(0.75, '#e85d26');
  body.addColorStop(1, '#b8451a');
  ctx.beginPath();
  ctx.moveTo(0, -86);
  ctx.quadraticCurveTo(27, -78, 30, -38);
  ctx.quadraticCurveTo(31, 6, 19, 44);
  ctx.quadraticCurveTo(12, 66, 0, 70);
  ctx.quadraticCurveTo(-12, 66, -19, 44);
  ctx.quadraticCurveTo(-31, 6, -30, -38);
  ctx.quadraticCurveTo(-27, -78, 0, -86);
  ctx.closePath();
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(90,40,20,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  // Cream cheatline.
  ctx.beginPath();
  ctx.moveTo(-29, -16); ctx.quadraticCurveTo(0, -6, 29, -16);
  ctx.lineTo(27, 2); ctx.quadraticCurveTo(0, 12, -27, 2);
  ctx.closePath(); ctx.fillStyle = 'rgba(246,234,210,0.9)'; ctx.fill();

  // Canopy glass with sky reflection and a pilot silhouette.
  const glass = ctx.createLinearGradient(0, -62, 0, -8);
  glass.addColorStop(0, '#bfe3f2');
  glass.addColorStop(0.45, '#5d93b8');
  glass.addColorStop(1, '#2c4a63');
  ctx.beginPath();
  ctx.moveTo(0, -64);
  ctx.quadraticCurveTo(19, -60, 20, -36);
  ctx.quadraticCurveTo(20, -14, 11, -4);
  ctx.lineTo(-11, -4);
  ctx.quadraticCurveTo(-20, -14, -20, -36);
  ctx.quadraticCurveTo(-19, -60, 0, -64);
  ctx.closePath();
  ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,55,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -30, 8.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(38,30,28,0.85)'; ctx.fill(); // helmet
  ctx.beginPath(); ctx.ellipse(0, -13, 10, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(90,52,36,0.9)'; ctx.fill(); // jacket shoulders
  ctx.beginPath();
  ctx.moveTo(-14, -58); ctx.quadraticCurveTo(-4, -62, 2, -50);
  ctx.quadraticCurveTo(-6, -44, -13, -46);
  ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill();
  // Canopy frame bars.
  ctx.strokeStyle = 'rgba(30,40,55,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-19, -34); ctx.quadraticCurveTo(0, -28, 19, -34); ctx.stroke();

  // Propeller: blurred disc, two blades, spinner — ahead of the nose.
  const propY = -88;
  ctx.beginPath(); ctx.ellipse(0, propY, 66, 13, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,38,44,0.20)'; ctx.fill();
  ctx.strokeStyle = 'rgba(40,38,44,0.28)'; ctx.lineWidth = 2; ctx.stroke();
  const bladeA = t * 46;
  for (let i = 0; i < 2; i++) {
    const a = bladeA + i * Math.PI;
    ctx.save();
    ctx.translate(0, propY); ctx.rotate(a); ctx.scale(1, 0.24);
    ctx.beginPath();
    ctx.ellipse(34, 0, 36, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(52,44,40,0.75)'; ctx.fill();
    ctx.restore();
  }
  ctx.beginPath(); ctx.ellipse(0, propY, 11, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#f6ead2'; ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,40,0.6)'; ctx.stroke();

  // Fixed gear legs + wheel spats peeking below the wing.
  for (const dir of [-1, 1]) {
    ctx.strokeStyle = '#4a4a52'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(dir * 30, 20); ctx.lineTo(dir * 52, 44); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(dir * 56, 50, 15, 8, dir * 0.25, 0, Math.PI * 2);
    ctx.fillStyle = '#e85d26'; ctx.fill();
    ctx.strokeStyle = 'rgba(90,40,20,0.5)'; ctx.lineWidth = 1.4; ctx.stroke();
  }

  // Nav lights: red port, green starboard, white tail strobe.
  const strobe = (t % 1.1) < 0.07;
  const light = (x, y, colour, r) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4.2);
    g.addColorStop(0, colour); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 4.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff'; ctx.fill();
  };
  light(-210, -8, 'rgba(255,60,60,0.9)', 3.4);
  light(210, -8, 'rgba(60,255,130,0.9)', 3.4);
  if (strobe) light(0, 68, 'rgba(255,255,255,0.95)', 3);

  ctx.restore();
}

// Cockpit view furniture: windshield pillars, glareshield, the nose and
// prop ahead. Instruments themselves are painted by the HUD module.
export function drawCockpitFrame(ctx, W, H, state, t) {
  const s = H / 720;
  // Nose + prop disc centre-low.
  const nx = W / 2, ny = H * 0.66;
  ctx.save();
  ctx.translate(nx, ny);
  ctx.rotate(state.roll * DEG * 0.25);
  ctx.scale(s, s);
  ctx.beginPath(); ctx.ellipse(0, -58, 120, 20, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,38,44,0.16)'; ctx.fill();
  ctx.strokeStyle = 'rgba(40,38,44,0.25)'; ctx.lineWidth = 2.4; ctx.stroke();
  const a = t * 46;
  for (let i = 0; i < 2; i++) {
    ctx.save(); ctx.translate(0, -58); ctx.rotate(a + i * Math.PI); ctx.scale(1, 0.2);
    ctx.beginPath(); ctx.ellipse(62, 0, 64, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(52,44,40,0.7)'; ctx.fill();
    ctx.restore();
  }
  const nose = ctx.createLinearGradient(-90, 0, 90, 0);
  nose.addColorStop(0, '#b8451a'); nose.addColorStop(0.5, '#f2762e'); nose.addColorStop(1, '#a03c16');
  ctx.beginPath();
  ctx.moveTo(-96, 90);
  ctx.quadraticCurveTo(-72, -34, -26, -56);
  ctx.quadraticCurveTo(0, -64, 26, -56);
  ctx.quadraticCurveTo(72, -34, 96, 90);
  ctx.closePath();
  ctx.fillStyle = nose; ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-40, 90); ctx.quadraticCurveTo(-26, -20, 0, -40);
  ctx.quadraticCurveTo(26, -20, 40, 90); ctx.closePath();
  ctx.fillStyle = 'rgba(255,190,130,0.35)'; ctx.fill();
  ctx.restore();

  // Windshield pillars + top rail, dark leather and rivets.
  ctx.fillStyle = '#23262e';
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, 0); ctx.lineTo(W * 0.034, 0);
  ctx.lineTo(W * 0.105, H * 0.78); ctx.lineTo(W * 0.085, H);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, H); ctx.lineTo(W, 0); ctx.lineTo(W * 0.966, 0);
  ctx.lineTo(W * 0.895, H * 0.78); ctx.lineTo(W * 0.915, H);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, H * 0.028);
  ctx.fillStyle = 'rgba(255,200,140,0.16)';
  ctx.fillRect(W * 0.032, 0, 3, H * 0.7);
  ctx.fillRect(W * 0.964, 0, 3, H * 0.7);
  // Centre post.
  ctx.fillStyle = 'rgba(35,38,46,0.9)';
  ctx.fillRect(W / 2 - 3, 0, 6, H * 0.16);
}

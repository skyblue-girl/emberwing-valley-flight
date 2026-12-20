// Emberwing Valley — the world: a river valley at golden hour, laid out in
// metres. x grows east, z grows north, alt is metres above the valley floor.
// Everything here is data the renderer projects; nothing is loaded.

export function mulberry(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const RUNWAY = {
  x: 0, zSouth: 1850, zNorth: 2750, width: 64, heading: 0, // land heading north
};

export const RINGS = [
  { x: 0,     z: -1100, alt: 240, r: 52, name: 'Meadow Gate' },
  { x: 650,   z: -450,  alt: 285, r: 52, name: 'Wheat Turn' },
  { x: 1050,  z: 250,   alt: 325, r: 54, name: 'Lantern Town' },
  { x: 450,   z: 900,   alt: 365, r: 54, name: 'Pine Shelf' },
  { x: -350,  z: 1250,  alt: 325, r: 54, name: 'River Bend' },
  { x: -950,  z: 700,   alt: 285, r: 54, name: 'Baylight' },
  { x: -600,  z: 1400,  alt: 245, r: 52, name: 'Ember Climb' },
  { x: 0,     z: 1520,  alt: 195, r: 50, name: 'Final Approach' },
];

const FIELD_COLOURS = [
  '#7fae4c', '#a9bd55', '#d9b45c', '#c98f3d', '#5f9448',
  '#8a6fb8', '#b7c96a', '#6d9e57', '#e0c878', '#96714a',
];

export function buildWorld(seed = 7) {
  const rnd = mulberry(seed * 7919 + 13);
  const fields = [];
  for (let gx = -6; gx < 7; gx++) {
    for (let gz = -7; gz < 9; gz++) {
      const x = gx * 420 + (rnd() - 0.5) * 40;
      const z = gz * 420 + (rnd() - 0.5) * 40;
      if (x < -1450) continue;              // the bay
      if (Math.abs(x - RUNWAY.x) < 260 && z > 1600) continue; // airfield grass
      const pick = Math.abs(Math.sin(gx * 12.9898 + gz * 78.233) * 43758.5453) % 1;
      fields.push({
        x, z, w: 408, d: 408,
        colour: FIELD_COLOURS[Math.floor(pick * FIELD_COLOURS.length)],
        rows: rnd() > 0.45,
        shade: 0.9 + rnd() * 0.2,
      });
    }
  }

  // The river: a lazy S from the southern meadows to the northern hills.
  const river = [];
  for (let z = -2800; z <= 3200; z += 200) {
    river.push({ x: -620 + Math.sin(z / 640) * 360 + Math.sin(z / 210) * 60, z });
  }

  // Lantern Town, east bank: little houses whose windows light at dusk.
  const town = [];
  for (let i = 0; i < 54; i++) {
    const gx = (i % 9) - 4, gz = Math.floor(i / 9) - 3;
    town.push({
      x: 1050 + gx * 92 + (rnd() - 0.5) * 34,
      z: 250 + gz * 105 + (rnd() - 0.5) * 40,
      w: 34 + rnd() * 30, d: 34 + rnd() * 26,
      h: 26 + rnd() * 58,
      hue: ['#e8dcc8', '#d9b48f', '#c9d4e2', '#e5c9b0', '#b8c9a8'][i % 5],
      roof: ['#8a4a3a', '#6e4a5a', '#4a5a6e', '#96503c'][i % 4],
      lit: 0.45 + rnd() * 0.5,
      seed: Math.floor(rnd() * 1e6),
    });
  }
  // A clock tower to steer by.
  town.push({ x: 1050, z: 250, w: 30, d: 30, h: 150, hue: '#f0e2c4', roof: '#3e5a6e', lit: 0.9, seed: 42, tower: true });

  // Pine woods on the eastern shelf and the western headland.
  const pines = [];
  for (let i = 0; i < 340; i++) {
    const east = rnd() > 0.35;
    const x = east ? 1500 + rnd() * 1300 : -1750 - rnd() * 500;
    const z = -2400 + rnd() * 5600;
    pines.push({ x, z, h: 34 + rnd() * 42, tone: rnd() });
  }
  for (let i = 0; i < 90; i++) { // scattered valley trees, never on the strip
    const x = -1300 + rnd() * 2600, z = -2400 + rnd() * 4200;
    if (Math.abs(x) < 180 && z > 1500) continue;
    pines.push({ x, z, h: 22 + rnd() * 26, tone: rnd() });
  }

  // Peaks closing the valley to the north and east.
  const peaks = [];
  for (let i = 0; i < 16; i++) {
    peaks.push({ x: -3200 + i * 430 + (rnd() - 0.5) * 200, z: 4050 + rnd() * 700, h: 540 + rnd() * 440, w: 700 + rnd() * 500 });
  }
  for (let i = 0; i < 9; i++) {
    peaks.push({ x: 3200 + rnd() * 600, z: -2200 + i * 640, h: 520 + rnd() * 460, w: 680 + rnd() * 460 });
  }
  for (let i = 0; i < 7; i++) {
    peaks.push({ x: -3000 - rnd() * 500, z: -1600 + i * 700, h: 420 + rnd() * 380, w: 620 + rnd() * 420 });
  }

  const clouds = [];
  for (let i = 0; i < 42; i++) {
    clouds.push({
      x: -3600 + rnd() * 7200, z: -3000 + rnd() * 6800,
      alt: 620 + rnd() * 520, s: 180 + rnd() * 340, puffs: 4 + Math.floor(rnd() * 4),
      seed: Math.floor(rnd() * 1e6),
    });
  }

  // Roads: the valley road past the town, and a lane to the airfield.
  const roads = [
    [{ x: 620, z: -2800 }, { x: 700, z: -1200 }, { x: 880, z: 0 }, { x: 860, z: 900 }, { x: 640, z: 1900 }, { x: 240, z: 2350 }],
    [{ x: -900, z: -2800 }, { x: -500, z: -1500 }, { x: -260, z: -400 }, { x: -180, z: 800 }, { x: -160, z: 2000 }],
  ];

  return { fields, river, town, pines, peaks, clouds, roads };
}

export const START = { x: 0, z: -1850, alt: 265, heading: 0, speed: 46, throttle: 0.62 };

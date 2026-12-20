// Canyon Ace — Ring Run: the ten named courses.
// Each course is a full theme: sky, terrain kind, palette, weather, ring count,
// time budget, wind and the radio script the tower reads as you fly.
// Terrain kinds understood by the renderer: canyon, volcano, snow, beach,
// desert, jungle, city, aurora, storm, dawn.

export const COURSES = [
  {
    id: 'canyon', name: 'Ember Canyon', sub: 'Sunset slalom between red walls',
    terrain: 'canyon', rings: 12, time: 95, wind: 0.10, par: 6200, unlock: 0,
    sky: ['#2b1055', '#7b2d5b', '#e2583e', '#ffb340'], sun: '#ffd98a', sunY: 0.52,
    far: '#5b2a4a', mid: '#8a3b2e', near: '#b85c33', ground: '#7a3a24', ground2: '#93502c',
    accent: '#ffd23f', water: '#3e7ea6', fog: 'rgba(255,150,80,.20)',
    radio: ['Tower: Ember Canyon, wind calm. Thread the gold rings, Ace.',
      'Tower: Walls are close down there — bank early, climb late.',
      'Tower: River bend ahead. Stay off the rock, stay on the line.'],
  },
  {
    id: 'volcano', name: 'Caldera Lake', sub: 'Cockpit run over a volcanic lake',
    terrain: 'volcano', rings: 13, time: 100, wind: 0.16, par: 6800, unlock: 1,
    sky: ['#101828', '#274156', '#7d5a4a', '#e8a06a'], sun: '#ffe3b3', sunY: 0.34,
    far: '#2c3e50', mid: '#41586b', near: '#5d4a3a', ground: '#3d4a42', ground2: '#55604e',
    accent: '#7df0ff', water: '#1f7a8c', fog: 'rgba(180,220,230,.16)',
    radio: ['Tower: Caldera Lake. Steam vents on your left, keep her steady.',
      'Tower: That lake is older than the mountain. Rings over the water.',
      'Tower: Ash plume drifting east — expect a nudge.'],
  },
  {
    id: 'snow', name: 'Whiteout Ridge', sub: 'Storm dive through snowy peaks',
    terrain: 'snow', rings: 14, time: 105, wind: 0.34, par: 7400, unlock: 2,
    sky: ['#243447', '#4a6a8a', '#93b4cc', '#dfeaf2'], sun: '#ffffff', sunY: 0.26,
    far: '#5d7d99', mid: '#7fa0ba', near: '#a9c4d8', ground: '#cfdde8', ground2: '#e8f1f7',
    accent: '#54e0ff', water: '#7fb6cc', fog: 'rgba(235,245,255,.34)',
    radio: ['Tower: Whiteout Ridge. Visibility poor, instruments honest.',
      'Tower: Gusts off the ridge — ride them, do not fight them.',
      'Tower: Dive for the low rings, then climb before the pines.'],
  },
  {
    id: 'beach', name: 'Moonlit Shoreline', sub: 'Night landing past the runway lights',
    terrain: 'beach', rings: 12, time: 95, wind: 0.12, par: 6400, unlock: 3,
    sky: ['#050914', '#0d1b3a', '#1d3a63', '#3a6a8a'], sun: '#f4f1de', sunY: 0.20,
    far: '#12263f', mid: '#1a3a52', near: '#27506b', ground: '#8a7a52', ground2: '#a89468',
    accent: '#ffe66d', water: '#14486b', fog: 'rgba(120,170,220,.14)',
    radio: ['Tower: Moonlit Shoreline, runway two-seven lit and waiting.',
      'Tower: Follow the light string home, Ace. Nice and gentle.',
      'Tower: Sea breeze on final. Crab a touch into it.'],
  },
  {
    id: 'desert', name: 'Dune Sea', sub: 'Heat shimmer over endless dunes',
    terrain: 'desert', rings: 14, time: 100, wind: 0.22, par: 7200, unlock: 4,
    sky: ['#3a6ea8', '#7fb2d9', '#f2d492', '#ffe9b8'], sun: '#fff3c4', sunY: 0.24,
    far: '#c49a5e', mid: '#d9ae6b', near: '#edc47e', ground: '#e0b26a', ground2: '#f0cd8a',
    accent: '#ff5d3a', water: '#4aa3a2', fog: 'rgba(255,230,180,.22)',
    radio: ['Tower: Dune Sea. Thermals will lift you — spend them wisely.',
      'Tower: Old caravan track below marks the ring line.',
      'Tower: Heat off the sand, keep the speed up.'],
  },
  {
    id: 'jungle', name: 'Emerald Falls', sub: 'Waterfalls and canopy bridges',
    terrain: 'jungle', rings: 15, time: 110, wind: 0.18, par: 8000, unlock: 5,
    sky: ['#0d3b3e', '#1c6a66', '#7fc8a9', '#e8f2c9'], sun: '#fff8d6', sunY: 0.30,
    far: '#17504a', mid: '#1f6a54', near: '#2e8a5e', ground: '#256b45', ground2: '#35855a',
    accent: '#ffe66d', water: '#3ec6c6', fog: 'rgba(190,240,210,.20)',
    radio: ['Tower: Emerald Falls. Mist over the canopy, rings shine through.',
      'Tower: Waterfall on your right — pretty, and loud. Stay left.',
      'Tower: Macaws at ring height. They scatter, mostly.'],
  },
  {
    id: 'city', name: 'Neon Harbor', sub: 'Dusk weave between harbour towers',
    terrain: 'city', rings: 15, time: 105, wind: 0.20, par: 8300, unlock: 6,
    sky: ['#160f33', '#3a2a6b', '#b04a7a', '#ff9a5c'], sun: '#ffd0a0', sunY: 0.46,
    far: '#2a2150', mid: '#3a2f66', near: '#4a3d7d', ground: '#2c2c44', ground2: '#3c3c58',
    accent: '#4df3ff', water: '#1d4a6b', fog: 'rgba(255,150,190,.16)',
    radio: ['Tower: Neon Harbor. Crane jibs are not rings, Ace.',
      'Tower: Harbour lights below, ring line over the water.',
      'Tower: Rooftop winds between the towers. Stay smooth.'],
  },
  {
    id: 'aurora', name: 'Aurora Fjord', sub: 'Green fire over black water',
    terrain: 'aurora', rings: 16, time: 115, wind: 0.26, par: 9000, unlock: 7,
    sky: ['#02060f', '#071a2e', '#0d3350', '#17506b'], sun: '#eaf6ff', sunY: 0.16,
    far: '#0d2a3f', mid: '#14394f', near: '#1d4f63', ground: '#dfeaf0', ground2: '#f4fafc',
    accent: '#6dffb8', water: '#0a3049', fog: 'rgba(110,255,190,.12)',
    radio: ['Tower: Aurora Fjord. Sky is putting on a show tonight.',
      'Tower: Fjord walls funnel the wind. Expect a push at the bend.',
      'Tower: Ice on the water, rings over the black channel.'],
  },
  {
    id: 'storm', name: 'Tempest Coast', sub: 'Rain squalls and a rolling sea',
    terrain: 'storm', rings: 16, time: 110, wind: 0.44, par: 9300, unlock: 8,
    sky: ['#1c2733', '#37485a', '#5f768c', '#93a8ba'], sun: '#e8eef2', sunY: 0.22,
    far: '#33465a', mid: '#465e75', near: '#5d7a92', ground: '#4a5d4a', ground2: '#5f7560',
    accent: '#ffd23f', water: '#2a5a73', fog: 'rgba(200,220,235,.30)',
    radio: ['Tower: Tempest Coast. Squall line crossing the course.',
      'Tower: Lightning is scenery, not a target. Keep moving.',
      'Tower: Sea is rolling hard — low rings will bounce you.'],
  },
  {
    id: 'dawn', name: 'First Light Summit', sub: 'The championship dawn climb',
    terrain: 'dawn', rings: 18, time: 125, wind: 0.30, par: 10800, unlock: 9,
    sky: ['#241243', '#6b2d6b', '#e2586e', '#ffb86b'], sun: '#ffe9b8', sunY: 0.50,
    far: '#4a2a5e', mid: '#7a3d5e', near: '#a85a52', ground: '#6b4a52', ground2: '#8a6355',
    accent: '#ffd23f', water: '#4a7ea6', fog: 'rgba(255,190,150,.20)',
    radio: ['Tower: First Light Summit. Championship course, Ace.',
      'Tower: Eighteen rings to the summit beacon. Bring it home.',
      'Tower: Sun is rising with you. Make it count.'],
  },
];

// Total rings across the whole tour, shown on the menu spec strip.
export const TOTAL_RINGS = COURSES.reduce((n, c) => n + c.rings, 0);

// Deterministic per-course ring layout: a seeded walk so every run of a
// course is the same course, and screenshots can freeze a known frame.
export function ringLayout(course, seed = 7) {
  let s = (seed * 2654435761 + course.rings * 97 + course.name.length * 131) >>> 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const rings = [];
  let x = 0, y = 0;
  for (let i = 0; i < course.rings; i++) {
    x = Math.max(-0.85, Math.min(0.85, x + (rnd() - 0.5) * 1.15));
    y = Math.max(-0.62, Math.min(0.72, y + (rnd() - 0.5) * 0.95));
    rings.push({
      i, x, y,
      z: 900 + i * 800,
      r: 0.34 - Math.min(0.08, i * 0.004),
      kind: i === course.rings - 1 ? 'finish' : (i % 5 === 4 ? 'bonus' : 'gold'),
      done: false, missed: false,
    });
  }
  return rings;
}

// Radio lines for events that are not course-specific.
export const RADIO_EVENTS = {
  start: 'Tower: Cleared for the ring run. Good hunting, Ace.',
  clean: 'Tower: Clean through the middle! That is the line.',
  bonus: 'Tower: Bonus ring! Fuel and time topped up.',
  miss: 'Tower: Missed that one — next ring, eyes forward.',
  scrape: 'Tower: You kissed the terrain. Hull will remember that.',
  lowFuel: 'Tower: Fuel is thin. Bonus rings carry a top-up.',
  finish: 'Tower: Course complete! Bring her around for the debrief.',
  over: 'Tower: Ace, we lost your signal... press R to fly again.',
};

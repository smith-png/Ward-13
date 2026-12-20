/**
 * Ward 13 — Real DRGMC campus data traced from OpenStreetMap.
 * Units: metres (1 unit = 1 m). x = east, z = south (north is -z).
 * Origin is near the middle of the engineering cluster.
 *
 * Building height = floors * 3.5 m.
 * `floorsAssumed: true` means the height is a guess to be corrected later.
 * Never invent, move, or round any coordinate in this dataset.
 */

export const FLOOR_HEIGHT_M = 3.5;

export const worldBounds = {
  xMin: -450,
  xMax: 450,
  zMin: -350,
  zMax: 300,
};

export const spawn = {
  position: [140, 68],
  facing: 'north-west',
};

// TODO: Buildings not yet traced from OpenStreetMap (no geometry generated yet):
// - Meridien House (girls hostel)
// - Pulse Cafe
// - Central Canteen
// - Dental College
// - Nursing College
// - Ayurvedic College
// - second Pharmacy College
export const missingBuildings = [
  'Meridien House (girls hostel)',
  'Pulse Cafe',
  'Central Canteen',
  'Dental College',
  'Nursing College',
  'Ayurvedic College',
  'second Pharmacy College',
];

export const buildings = [
  {
    id: 'hospital',
    label: 'Hospital',
    floors: 4,
    floorsAssumed: false,
    kind: 'hospital',
    footprint: [
      [92, -135],
      [77, -43],
      [239, -19],
      [240, -34],
      [118, -133],
    ],
  },
  {
    id: 'college',
    label: 'College',
    floors: 4,
    floorsAssumed: true,
    kind: 'academic',
    footprint: [
      [97, -273],
      [137, -266],
      [187, -194],
      [196, -164],
      [171, -162],
      [126, -224],
      [93, -228],
    ],
  },
  {
    id: 'apex_house',
    label: 'Apex House (boys hostel)',
    floors: 5,
    floorsAssumed: false,
    kind: 'hostel',
    footprint: [
      [-66, 175],
      [-25, 186],
      [-28, 200],
      [-55, 193],
      [-57, 198],
      [-31, 205],
      [-34, 218],
      [-62, 214],
      [-63, 218],
      [-36, 225],
      [-40, 238],
      [-78, 228],
    ],
  },
  {
    id: 'stp',
    label: 'Water treatment plant',
    floors: 1,
    floorsAssumed: true,
    kind: 'utility',
    footprint: [
      [-118, 105],
      [-120, 111],
      [-119, 113],
      [-121, 116],
      [-105, 121],
      [-104, 119],
      [-103, 117],
      [-91, 121],
      [-87, 116],
    ],
  },
  {
    id: 'engineering_college',
    label: 'Engineering College',
    floors: 3,
    floorsAssumed: true,
    kind: 'academic',
    footprint: [
      [-143, 24],
      [-139, 28],
      [-165, 51],
      [-168, 47],
      [-172, 50],
      [-170, 52],
      [-190, 69],
      [-206, 52],
      [-186, 35],
      [-179, 42],
      [-175, 39],
      [-187, 26],
      [-161, 3],
      [-150, 16],
      [-145, 13],
      [-152, 5],
      [-131, -14],
      [-115, 5],
      [-136, 23],
      [-138, 20],
    ],
  },
  {
    id: 'pharmacy_college',
    label: 'Pharmacy College',
    floors: 3,
    floorsAssumed: true,
    kind: 'academic',
    footprint: [
      [122, -3],
      [109, 29],
      [119, 35],
      [125, 38],
      [162, 49],
      [172, 18],
    ],
  },
  {
    id: 'house_d',
    label: 'Building D (OSM name: Hatkar House, use unconfirmed)',
    floors: 2,
    floorsAssumed: true,
    kind: 'other',
    footprint: [
      [66, 61],
      [103, 72],
      [103, 79],
      [98, 80],
      [95, 88],
      [79, 85],
      [78, 88],
      [73, 93],
      [59, 88],
    ],
  },
  {
    id: 'bldg_c',
    label: 'Building C (unassigned)',
    floors: 2,
    floorsAssumed: true,
    kind: 'other',
    footprint: [
      [102, 78],
      [114, 70],
      [127, 90],
      [116, 97],
      [89, 116],
      [88, 116],
      [87, 117],
      [73, 98],
      [85, 90],
      [90, 97],
      [107, 85],
      [103, 79],
    ],
  },
  {
    id: 'bldg_e',
    label: 'Building E (unassigned)',
    floors: 2,
    floorsAssumed: true,
    kind: 'other',
    footprint: [
      [-175, 72],
      [-133, 79],
      [-135, 90],
      [-177, 83],
    ],
  },
  {
    id: 'bldg_f',
    label: 'Building F (unassigned)',
    floors: 1,
    floorsAssumed: true,
    kind: 'other',
    footprint: [
      [-142, 63],
      [-129, 65],
      [-131, 77],
      [-144, 75],
    ],
  },
  {
    id: 'bldg_g',
    label: 'Building G (unassigned)',
    floors: 2,
    floorsAssumed: true,
    kind: 'other',
    footprint: [
      [-300, 51],
      [-233, 61],
      [-235, 74],
      [-302, 64],
    ],
  },
  {
    id: 'bldg_h',
    label: 'Building H (unassigned)',
    floors: 2,
    floorsAssumed: true,
    kind: 'other',
    footprint: [
      [-137, 31],
      [-117, 34],
      [-122, 63],
      [-142, 60],
    ],
  },
  {
    id: 'bldg_k',
    label: 'Building K (unassigned)',
    floors: 1,
    floorsAssumed: true,
    kind: 'other',
    footprint: [
      [88, 3],
      [95, 18],
      [93, 19],
      [84, 16],
      [83, 13],
      [85, 5],
    ],
  },
  {
    id: 'bldg_l',
    label: 'Building L (unassigned)',
    floors: 3,
    floorsAssumed: true,
    kind: 'other',
    footprint: [
      [-5, -3],
      [-3, -13],
      [22, -27],
      [90, -7],
      [106, 18],
      [103, 29],
      [94, 26],
      [93, 31],
      [80, 27],
      [80, 25],
      [76, 24],
      [71, 16],
      [69, 15],
      [66, 18],
      [63, 18],
      [58, 15],
      [52, 16],
      [51, 21],
      [41, 18],
      [41, 13],
      [36, 9],
      [35, 7],
      [34, 5],
      [27, 2],
      [21, 6],
      [17, 6],
      [17, 7],
      [1, 4],
      [2, -2],
    ],
  },
  {
    id: 'bldg_m',
    label: 'Building M (unassigned)',
    floors: 1,
    floorsAssumed: true,
    kind: 'other',
    footprint: [
      [7, -10],
      [20, -17],
      [20, -14],
      [17, -5],
      [8, -7],
    ],
  },
  {
    id: 'bldg_n',
    label: 'Building N (unassigned)',
    floors: 2,
    floorsAssumed: true,
    kind: 'other',
    footprint: [
      [-124, -67],
      [-72, -49],
      [-87, -6],
      [-108, -13],
      [-104, -23],
      [-97, -20],
      [-92, -33],
      [-98, -43],
      [-112, -49],
      [-115, -41],
      [-130, -47],
    ],
  },
];

export const grounds = [
  {
    id: 'main_ground',
    label: 'Main Ground',
    polygon: [
      [-32, -235],
      [-159, -95],
      [-162, -82],
      [-128, -84],
      [-75, -70],
      [60, -44],
      [75, -198],
    ],
  },
  {
    id: 'secondary_ground',
    label: 'Secondary Ground',
    polygon: [
      [-85, 17],
      [-103, 76],
      [-83, 106],
      [-75, 121],
      [-59, 124],
      [-33, 134],
      [-13, 141],
      [0, 139],
      [10, 134],
      [17, 115],
      [20, 102],
      [26, 86],
      [31, 73],
      [32, 69],
      [36, 65],
      [42, 52],
    ],
  },
];

export const roads = [
  {
    id: 'service_1',
    width: 5,
    points: [
      [-217, -36],
      [-294, 32],
      [-289, 37],
      [-284, 41],
      [-230, 59],
      [-190, 19],
      [-186, -3],
    ],
  },
  {
    id: 'service_2',
    width: 5,
    points: [
      [-34, -247],
      [-216, -62],
      [-225, -51],
      [-226, -47],
      [-224, -44],
    ],
  },
  {
    id: 'service_3',
    width: 5,
    points: [
      [-224, -44],
      [-217, -36],
      [-186, -3],
      [-179, -1],
      [-169, -1],
      [-163, -3],
      [-129, -32],
    ],
  },
  {
    id: 'main_road',
    width: 8,
    points: [
      [-205, -314],
      [-103, -271],
      [-41, -249],
      [-34, -247],
      [-24, -243],
      [27, -230],
      [88, -202],
      [112, -187],
      [163, -137],
      [271, -26],
      [280, -17],
      [314, 17],
      [341, 46],
      [368, 75],
      [406, 99],
    ],
  },
  {
    id: 'service_4',
    width: 5,
    points: [
      [280, -17],
      [152, 66],
      [150, 68],
      [146, 69],
      [143, 69],
      [139, 68],
      [-108, -9],
      [-111, -10],
      [-113, -12],
      [-129, -32],
    ],
  },
  {
    id: 'service_5',
    width: 5,
    points: [
      [-129, -32],
      [-171, -76],
      [-217, -36],
    ],
  },
];

export const stream = {
  width: 3,
  points: [
    [-421, 79],
    [-342, 77],
    [-218, 92],
    [-178, 100],
    [-138, 111],
    [-20, 155],
    [17, 164],
    [77, 176],
    [113, 190],
    [146, 209],
    [226, 291],
    [300, 369],
    [330, 427],
  ],
};

export const gatesUnconfirmed = [
  { id: 'gate_a', label: 'Gate (unconfirmed)', position: [280, -17] },
  { id: 'gate_b', label: 'Gate (unconfirmed)', position: [-34, -247] },
];

// --- Geometry helpers for seeded placeholder prop placement ---

function pointInPolygon(px, pz, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect =
      zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distSqToSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-9) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const cx = ax + t * dx;
  const cz = az + t * dz;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

function isNearBuilding(px, pz, margin) {
  const mSq = margin * margin;
  for (let i = 0; i < buildings.length; i++) {
    const fp = buildings[i].footprint;
    if (pointInPolygon(px, pz, fp)) return true;
    for (let j = 0; j < fp.length; j++) {
      const a = fp[j];
      const b = fp[(j + 1) % fp.length];
      if (distSqToSegment(px, pz, a[0], a[1], b[0], b[1]) < mSq) {
        return true;
      }
    }
  }
  return false;
}

function isOnRoadOrStream(px, pz, extraRoadMargin = 2.0) {
  for (let i = 0; i < roads.length; i++) {
    const r = roads[i];
    const clear = r.width * 0.5 + extraRoadMargin;
    const clearSq = clear * clear;
    for (let j = 0; j < r.points.length - 1; j++) {
      const a = r.points[j];
      const b = r.points[j + 1];
      if (distSqToSegment(px, pz, a[0], a[1], b[0], b[1]) < clearSq) {
        return true;
      }
    }
  }
  const streamClearSq = Math.pow(stream.width * 0.5 + 2.0, 2);
  for (let j = 0; j < stream.points.length - 1; j++) {
    const a = stream.points[j];
    const b = stream.points[j + 1];
    if (distSqToSegment(px, pz, a[0], a[1], b[0], b[1]) < streamClearSq) {
      return true;
    }
  }
  return false;
}

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// --- Placeholder props (data-driven, easy to replace) ---

export const MAX_TREES = 300;

function generateSeededTrees() {
  const rng = createRng(130313);
  const placed = [];

  function tryAddTree(x, z, radiusScale = 1.0) {
    if (placed.length >= MAX_TREES) return false;
    if (x < worldBounds.xMin + 8 || x > worldBounds.xMax - 8) return false;
    if (z < worldBounds.zMin + 8 || z > worldBounds.zMax - 8) return false;
    if (Math.hypot(x - spawn.position[0], z - spawn.position[1]) < 6.0) return false;
    if (isNearBuilding(x, z, 2.8)) return false;
    if (isOnRoadOrStream(x, z, 2.2)) return false;

    for (let i = 0; i < placed.length; i++) {
      const dx = placed[i].x - x;
      const dz = placed[i].z - z;
      if (dx * dx + dz * dz < 22) return false; // >= ~4.7m spacing
    }

    placed.push({
      x: Number(x.toFixed(2)),
      z: Number(z.toFixed(2)),
      radius: Number(((1.6 + rng() * 0.9) * radiusScale).toFixed(2)),
      height: Number(((4.6 + rng() * 2.4) * radiusScale).toFixed(2)),
      trunkHeight: Number((1.3 + rng() * 0.6).toFixed(2)),
      canopy: rng() > 0.45 ? 'ball' : 'cone',
    });
    return true;
  }

  // 1. Ring along the edges of both grounds
  for (let gIdx = 0; gIdx < grounds.length; gIdx++) {
    const poly = grounds[gIdx].polygon;
    let cx = 0;
    let cz = 0;
    for (let i = 0; i < poly.length; i++) {
      cx += poly[i][0];
      cz += poly[i][1];
    }
    cx /= poly.length;
    cz /= poly.length;

    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const edgeLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const steps = Math.max(2, Math.floor(edgeLen / 16));
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.3 + rng() * 0.4) / steps;
        const px = a[0] + (b[0] - a[0]) * t;
        const pz = a[1] + (b[1] - a[1]) * t;
        // Nudge slightly inward/outward along ground radius
        const dx = px - cx;
        const dz = pz - cz;
        const d = Math.hypot(dx, dz) || 1;
        const offset = (rng() - 0.35) * 4.5;
        tryAddTree(px + (dx / d) * offset, pz + (dz / d) * offset);
      }
    }
  }

  // 2. Clusters near Engineering College (west, south-west, north-west groves)
  const engClusters = [
    { cx: -214, cz: 32, count: 10, spread: 14 },
    { cx: -195, cz: 82, count: 10, spread: 15 },
    { cx: -158, cz: -20, count: 7, spread: 10 },
    { cx: -116, cz: 76, count: 7, spread: 11 },
  ];
  for (let c = 0; c < engClusters.length; c++) {
    const cl = engClusters[c];
    for (let k = 0; k < cl.count * 2; k++) {
      const angle = rng() * Math.PI * 2;
      const dist = (0.2 + rng() * 0.8) * cl.spread;
      tryAddTree(cl.cx + Math.cos(angle) * dist, cl.cz + Math.sin(angle) * dist);
    }
  }

  // 3. Single trees along roads
  for (let rIdx = 0; rIdx < roads.length; rIdx++) {
    const r = roads[rIdx];
    const sideOffset = r.width * 0.5 + 4.4;
    for (let j = 0; j < r.points.length - 1; j++) {
      const a = r.points[j];
      const b = r.points[j + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 12) continue;
      const nx = -(b[1] - a[1]) / len;
      const nz = (b[0] - a[0]) / len;
      const count = Math.max(1, Math.floor(len / 36));
      for (let k = 0; k < count; k++) {
        const t = (k + 0.35 + rng() * 0.3) / count;
        const side = rng() > 0.5 ? 1 : -1;
        const d = sideOffset + rng() * 3.5;
        const x = a[0] + (b[0] - a[0]) * t + nx * side * d;
        const z = a[1] + (b[1] - a[1]) * t + nz * side * d;
        tryAddTree(x, z);
      }
    }
  }

  return placed;
}

// Add or move trees by editing/appending `{ x, z, radius, height, trunkHeight, canopy }` entries below (max 300).
export const trees = generateSeededTrees();

// Add or move benches by editing `{ x, z, rotation }` (rotation in radians around Y).
export const benches = [
  { x: -155, z: -5, rotation: -0.75 },
  { x: -146, z: -10, rotation: -0.75 },
  { x: 147, z: 61, rotation: -0.58 },
  { x: 120, z: -26, rotation: 0.16 },
  { x: 175, z: -20, rotation: 0.16 },
  { x: -45, z: -195, rotation: 0.7 },
  { x: -72, z: 45, rotation: 1.9 },
  { x: 15, z: 54, rotation: 0.25 },
];

// Add or move lamps by editing `{ x, z, height }`. Lamps emit a faint glow at night only (no real PointLights).
export const lamps = [
  // Near Hospital (main_road & service_4)
  { x: 118, z: -189, height: 5.2 },
  { x: 158, z: -149, height: 5.2 },
  { x: 204, z: -102, height: 5.2 },
  { x: 252, z: -54, height: 5.2 },
  { x: 266, z: -15, height: 5.2 },
  { x: 218, z: 17, height: 5.2 },
  { x: 172, z: 47, height: 5.2 },
  // Near Spawn & Building L
  { x: 135, z: 62, height: 5.0 },
  { x: 86, z: 47, height: 5.0 },
  { x: 34, z: 31, height: 5.0 },
  { x: -20, z: 14, height: 5.0 },
  { x: -74, z: -3, height: 5.0 },
  // Engineering Cluster (service_1, service_3, service_4, service_5)
  { x: -124, z: -28, height: 5.0 },
  { x: -158, z: -8, height: 5.0 },
  { x: -184, z: -7, height: 5.0 },
  { x: -191, z: 18, height: 5.0 },
  { x: -222, z: -34, height: 5.0 },
  { x: -168, z: -68, height: 5.0 },
];

// Add or move bins by editing `{ x, z }`.
export const bins = [
  { x: -153, z: -7 },
  { x: 144, z: 63 },
  { x: 116, z: -25 },
  { x: -74, z: 42 },
  { x: 274, z: -19 },
  { x: -38, z: -242 },
];

// Add or move flagpoles by editing `{ x, z, height }`.
export const flagpole = [
  { x: -156, z: -1, height: 10.5 },
];

// Hidden campus signal spots (added later). Each entry: { id, position: [x, z], radius }.
export const signalSpots = [];

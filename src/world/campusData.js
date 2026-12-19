/**
 * Data-driven placeholder layout for the Ward 13 campus (200m x 200m playable area).
 * Buildings support an optional `model` path (e.g. "./models/academic.glb") loaded
 * via GLTFLoader with automatic box fallback if the file is absent.
 */

export const groundSize = 200;
export const visualGroundSize = 320;

export const spawnPoint = {
  x: 0,
  z: 14,
  yaw: 0,
};

export const zones = [
  { id: 'main-gate', name: 'Main Gate', x: 0, z: 60 },
  { id: 'central-courtyard', name: 'Central Courtyard', x: 0, z: 0 },
  { id: 'academic-block', name: 'Academic Block', x: 0, z: -38 },
  { id: 'hospital', name: 'Hospital', x: -46, z: -18 },
  { id: 'hostel', name: 'Hostel', x: 46, z: -20 },
  { id: 'canteen', name: 'Canteen', x: -36, z: 40 },
  { id: 'playground', name: 'Playground', x: 38, z: 32 },
];

export const paths = [
  // Main North-South Avenue: Main Gate -> Central Courtyard -> Academic Block
  { id: 'main-avenue', x: 0, z: 16, width: 6.0, length: 130, rotation: 0 },
  // Cross East-West Avenue: Hospital <-> Central Courtyard <-> Hostel
  { id: 'cross-avenue', x: 0, z: 0, width: 5.2, length: 148, rotation: Math.PI / 2 },
  // South Link: Canteen <-> Main Avenue <-> Playground
  { id: 'south-link', x: 0, z: 28, width: 4.4, length: 112, rotation: Math.PI / 2 },
  // Central Courtyard square plaza
  { id: 'courtyard-plaza', x: 0, z: -2, width: 18, length: 18, rotation: 0 },
];

export const buildings = [
  // Main Gate (South)
  {
    id: 'gate-pillar-w',
    name: 'Main Gate West Pillar',
    zone: 'main-gate',
    x: -4.8,
    z: 60,
    width: 2.2,
    depth: 2.2,
    height: 4.8,
    rotation: 0,
    colour: 0x1a1f28,
  },
  {
    id: 'gate-pillar-e',
    name: 'Main Gate East Pillar',
    zone: 'main-gate',
    x: 4.8,
    z: 60,
    width: 2.2,
    depth: 2.2,
    height: 4.8,
    rotation: 0,
    colour: 0x1a1f28,
  },
  {
    id: 'gate-guardhouse',
    name: 'Gate Guardhouse',
    zone: 'main-gate',
    x: -10.8,
    z: 60,
    width: 5.4,
    depth: 4.6,
    height: 3.8,
    rotation: 0,
    colour: 0x171c23,
  },
  {
    id: 'gate-wall-w',
    name: 'Perimeter Wall West',
    zone: 'main-gate',
    x: -26,
    z: 60,
    width: 22,
    depth: 1.0,
    height: 2.8,
    rotation: 0,
    colour: 0x141920,
  },
  {
    id: 'gate-wall-e',
    name: 'Perimeter Wall East',
    zone: 'main-gate',
    x: 21,
    z: 60,
    width: 28,
    depth: 1.0,
    height: 2.8,
    rotation: 0,
    colour: 0x141920,
  },

  // Central Courtyard (center plaza features + low step slabs for Rapier autostep)
  {
    id: 'courtyard-plinth',
    name: 'Courtyard Monument Plinth',
    zone: 'central-courtyard',
    x: 0,
    z: -3.5,
    width: 2.8,
    depth: 2.8,
    height: 1.4,
    rotation: 0,
    colour: 0x1b2028,
  },
  {
    id: 'courtyard-step-w',
    name: 'Courtyard West Step',
    zone: 'central-courtyard',
    x: -6.5,
    z: -3.5,
    width: 2.4,
    depth: 4.2,
    height: 0.25,
    rotation: 0,
    colour: 0x191f26,
  },
  {
    id: 'courtyard-step-e',
    name: 'Courtyard East Step',
    zone: 'central-courtyard',
    x: 6.5,
    z: -3.5,
    width: 2.4,
    depth: 4.2,
    height: 0.25,
    rotation: 0,
    colour: 0x191f26,
  },

  // Academic Block (North)
  {
    id: 'acad-main',
    name: 'Academic Block Main Hall',
    zone: 'academic-block',
    x: 0,
    z: -38,
    width: 26,
    depth: 11,
    height: 13.5,
    rotation: 0,
    colour: 0x151a22,
  },
  {
    id: 'acad-west',
    name: 'Academic Block West Wing',
    zone: 'academic-block',
    x: -18,
    z: -29,
    width: 10,
    depth: 18,
    height: 10.5,
    rotation: 0,
    colour: 0x171c24,
  },
  {
    id: 'acad-east',
    name: 'Academic Block East Wing',
    zone: 'academic-block',
    x: 18,
    z: -29,
    width: 10,
    depth: 18,
    height: 10.5,
    rotation: 0,
    colour: 0x171c24,
  },
  {
    id: 'acad-lab',
    name: 'Science Lab Annex',
    zone: 'academic-block',
    x: 0,
    z: -58,
    width: 18,
    depth: 10,
    height: 8.5,
    rotation: 0,
    colour: 0x131820,
  },

  // Hospital (West-North)
  {
    id: 'hosp-main',
    name: 'Campus Hospital',
    zone: 'hospital',
    x: -44,
    z: -16,
    width: 18,
    depth: 12,
    height: 12.0,
    rotation: 0,
    colour: 0x1b1e25,
  },
  {
    id: 'hosp-ward-13',
    name: 'Ward 13 Wing',
    zone: 'hospital',
    x: -60,
    z: -20,
    width: 10,
    depth: 18,
    height: 9.5,
    rotation: 0.08,
    colour: 0x141921,
  },
  {
    id: 'hosp-annex',
    name: 'Hospital Ambulance Annex',
    zone: 'hospital',
    x: -42,
    z: 13,
    width: 12,
    depth: 9,
    height: 6.5,
    rotation: 0,
    colour: 0x161b22,
  },

  // Hostel (East)
  {
    id: 'hostel-a',
    name: 'Hostel Block A',
    zone: 'hostel',
    x: 42,
    z: -16,
    width: 16,
    depth: 9.5,
    height: 14.0,
    rotation: 0,
    colour: 0x191b22,
  },
  {
    id: 'hostel-b',
    name: 'Hostel Block B',
    zone: 'hostel',
    x: 48,
    z: -34,
    width: 18,
    depth: 9.5,
    height: 14.0,
    rotation: -0.05,
    colour: 0x171a21,
  },
  {
    id: 'hostel-c',
    name: 'Hostel Block C',
    zone: 'hostel',
    x: 64,
    z: -16,
    width: 9,
    depth: 16,
    height: 11.0,
    rotation: 0,
    colour: 0x151920,
  },

  // Canteen (West-South)
  {
    id: 'canteen-main',
    name: 'Campus Canteen',
    zone: 'canteen',
    x: -36,
    z: 40,
    width: 16,
    depth: 10,
    height: 5.5,
    rotation: 0,
    colour: 0x1a1d22,
  },
  {
    id: 'canteen-kitchen',
    name: 'Canteen Kitchen Store',
    zone: 'canteen',
    x: -49,
    z: 42,
    width: 8,
    depth: 8,
    height: 4.8,
    rotation: 0,
    colour: 0x16191e,
  },
  {
    id: 'canteen-shed',
    name: 'Seating Shed',
    zone: 'canteen',
    x: -23,
    z: 42,
    width: 6,
    depth: 5,
    height: 3.4,
    rotation: 0,
    colour: 0x181c22,
  },

  // Playground (East-South)
  {
    id: 'play-pavilion',
    name: 'Playground Pavilion',
    zone: 'playground',
    x: 46,
    z: 42,
    width: 14,
    depth: 6.5,
    height: 4.6,
    rotation: 0,
    colour: 0x161c22,
  },
  {
    id: 'play-bleachers',
    name: 'Sports Bleachers',
    zone: 'playground',
    x: 24,
    z: 42,
    width: 12,
    depth: 4.2,
    height: 2.6,
    rotation: 0,
    colour: 0x181e24,
  },
  {
    id: 'play-store',
    name: 'Equipment Store',
    zone: 'playground',
    x: 56,
    z: 18,
    width: 6,
    depth: 6,
    height: 4.0,
    rotation: 0,
    colour: 0x151a20,
  },
];

// Max 4 real flickering PointLights (`lit: true`) for mobile performance
export const lampPosts = [
  { id: 'lamp-courtyard-ne', x: 5.2, z: -8.5, height: 4.6, lit: true },
  { id: 'lamp-courtyard-sw', x: -5.2, z: 7.5, height: 4.6, lit: true },
  { id: 'lamp-hospital', x: -24, z: -4.2, height: 4.6, lit: true },
  { id: 'lamp-hostel', x: 24, z: -4.2, height: 4.6, lit: true },
  { id: 'lamp-gate', x: 4.2, z: 46, height: 4.6, lit: false },
  { id: 'lamp-academic', x: -4.2, z: -24, height: 4.6, lit: false },
  { id: 'lamp-canteen', x: -24, z: 24.5, height: 4.6, lit: false },
  { id: 'lamp-playground', x: 24, z: 24.5, height: 4.6, lit: false },
];

export const trees = [
  // Main Gate avenue flank
  { x: -11, z: 46, radius: 1.9, height: 5.4, trunkHeight: 1.4, colour: 0x111d15 },
  { x: 11, z: 46, radius: 2.1, height: 5.8, trunkHeight: 1.5, colour: 0x101b14 },
  { x: -14, z: 36, radius: 1.7, height: 4.9, trunkHeight: 1.3, colour: 0x122017 },
  { x: 14, z: 36, radius: 2.0, height: 5.5, trunkHeight: 1.4, colour: 0x0f1a13 },

  // Central Courtyard perimeter
  { x: -13, z: 12, radius: 1.8, height: 5.1, trunkHeight: 1.3, colour: 0x111d16 },
  { x: 13, z: 12, radius: 2.1, height: 5.9, trunkHeight: 1.6, colour: 0x101b14 },
  { x: -13, z: -12, radius: 1.9, height: 5.2, trunkHeight: 1.4, colour: 0x122017 },
  { x: 13, z: -12, radius: 1.7, height: 4.8, trunkHeight: 1.2, colour: 0x101b13 },

  // Academic Block grove
  { x: -28, z: -42, radius: 2.2, height: 6.2, trunkHeight: 1.6, colour: 0x0f1a13 },
  { x: -24, z: -52, radius: 1.8, height: 5.3, trunkHeight: 1.4, colour: 0x111d15 },
  { x: 26, z: -42, radius: 2.0, height: 5.7, trunkHeight: 1.5, colour: 0x122017 },
  { x: 22, z: -54, radius: 2.3, height: 6.5, trunkHeight: 1.7, colour: 0x101c14 },
  { x: -12, z: -68, radius: 2.1, height: 6.0, trunkHeight: 1.5, colour: 0x0f1a12 },
  { x: 12, z: -68, radius: 1.9, height: 5.4, trunkHeight: 1.4, colour: 0x111d15 },

  // Hospital grounds
  { x: -28, z: -12, radius: 1.6, height: 4.6, trunkHeight: 1.2, colour: 0x101b14 },
  { x: -34, z: -28, radius: 2.0, height: 5.6, trunkHeight: 1.4, colour: 0x122017 },
  { x: -54, z: -6, radius: 2.2, height: 6.3, trunkHeight: 1.6, colour: 0x0f1a13 },
  { x: -68, z: -8, radius: 2.4, height: 6.6, trunkHeight: 1.7, colour: 0x111d15 },
  { x: -56, z: 12, radius: 1.9, height: 5.2, trunkHeight: 1.3, colour: 0x101b14 },

  // Hostel grounds
  { x: 29, z: -18, radius: 1.8, height: 5.0, trunkHeight: 1.3, colour: 0x122017 },
  { x: 34, z: -28, radius: 2.1, height: 6.0, trunkHeight: 1.5, colour: 0x101b14 },
  { x: 64, z: -32, radius: 2.2, height: 6.1, trunkHeight: 1.6, colour: 0x0f1a13 },
  { x: 74, z: -12, radius: 2.0, height: 5.5, trunkHeight: 1.4, colour: 0x111d15 },
  { x: 38, z: 8, radius: 1.8, height: 5.1, trunkHeight: 1.3, colour: 0x101c14 },

  // Canteen edge
  { x: -22, z: 18, radius: 1.7, height: 4.9, trunkHeight: 1.3, colour: 0x111d15 },
  { x: -46, z: 22, radius: 2.0, height: 5.6, trunkHeight: 1.5, colour: 0x0f1a13 },
  { x: -58, z: 36, radius: 2.2, height: 6.4, trunkHeight: 1.6, colour: 0x122017 },
  { x: -34, z: 54, radius: 1.9, height: 5.3, trunkHeight: 1.4, colour: 0x101b14 },

  // Playground perimeter
  { x: 20, z: 18, radius: 1.8, height: 5.2, trunkHeight: 1.3, colour: 0x111d15 },
  { x: 46, z: 12, radius: 2.0, height: 5.7, trunkHeight: 1.5, colour: 0x101c14 },
  { x: 62, z: 36, radius: 2.3, height: 6.5, trunkHeight: 1.7, colour: 0x0f1a13 },
  { x: 38, z: 54, radius: 1.9, height: 5.3, trunkHeight: 1.4, colour: 0x122017 },
];

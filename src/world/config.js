/**
 * Ward 13 — World Standards (Single Source of Truth)
 * Units: 1 unit = 1 metre.
 */

export const UNIT_SCALE = 1.0;
export const EYE_HEIGHT = 1.6;
export const FLOOR_HEIGHT = 3.0;

export const PALETTE = {
  wall: 0xb8b2a6,
  roof: 0x5d646b,
  grass: 0x536f41,
  grassGround: 0x64884c,
  road: 0x4e5258,
  footpath: 0x7b7870,
  kerb: 0x909499,
  dirt: 0x5b4d3c,
  foliage: 0x3d5f35,
  trunk: 0x4f3b2c,
  plinth: 0x595e63,
  trim: 0x958f84,
  windowGlass: 0x131d27,
  windowFrame: 0x6d747c,
  door: 0x3b2d23,
  doorFrame: 0x545b63,
  roofTank: 0x687683,
  streamBank: 0x3b352c,
  water: 0x2f6b8f,
  lampPole: 0x353d47,
  lampHeadOff: 0x3b444f,
  lampHeadOn: 0xffe0b2,
  benchWood: 0x6e4e37,
  benchFrame: 0x363d45,
  boundaryWall: 0x8b857b,
  gatePillar: 0x777268,
  gateMetal: 0x2e353d,
  signPost: 0x3b434d,
  signBoard: 0x1f3b4d,
  waterTankBody: 0x2f4f66,
  waterTankStand: 0x3a4046,
  hedge: 0x35542e,
  bikeFrame: 0x475569,
  carColors: [0x5a6470, 0x70443c, 0x3c5468, 0x686248, 0x464a4f],
  bin: 0x2f5a42,
  flagpole: 0xd0d6dc,
  flag: 0xc24938,
  buildingOverrides: {
    hospital: { wall: 0xc2c7cc, roof: 0x55606b },
    academic: { wall: 0xb7a690, roof: 0x6a554b },
    hostel: { wall: 0xa67c6c, roof: 0x5e4942 },
    utility: { wall: 0x7b858d, roof: 0x495158 },
    other: { wall: 0x9299a1, roof: 0x575d64 },
    nursing_college: { wall: 0xd88fa2, roof: 0x694c54 },
  },
};

/**
 * Switching between DAY and FOGGY NIGHT updates only these lighting & fog settings,
 * never the world geometry or assets.
 */
export const LOOK = {
  day: {
    id: 'day',
    label: 'Day',
    bgHex: 0xa4cbe8,
    fogColor: 0xa4cbe8,
    fogDensity: 0.0036,
    fogBrightness: 1.0,
    exposure: 1.0,
    hemiSky: 0xdff0ff,
    hemiGround: 0x4b5c42,
    hemiIntensity: 0.95,
    ambientColor: 0xffffff,
    ambientIntensity: 0.14,
    dirColor: 0xfff3db,
    dirIntensity: 1.7,
    dirPosition: [160, 220, 110],
    groundTint: 0xffffff,
    groundsTint: 0xffffff,
    roadTint: 0xffffff,
    footpathTint: 0xffffff,
    lampHeadHex: PALETTE.lampHeadOff,
    lampEmissiveHex: 0x000000,
    lampEmissiveIntensity: 0.0,
    flashlightDefaultOn: false,
    allowShadows: false,
  },
  night: {
    id: 'night',
    label: 'Foggy Night',
    bgHex: 0x0d1522,
    fogColor: 0x0d1522,
    fogDensity: 0.075,
    fogBrightness: 1.0,
    exposure: 1.12,
    hemiSky: 0x162438,
    hemiGround: 0x080c10,
    hemiIntensity: 0.045,
    ambientColor: 0x12191c,
    ambientIntensity: 0.035,
    dirColor: 0x6480b0,
    dirIntensity: 0.045,
    dirPosition: [42, 68, -36],
    groundTint: 0x526056,
    groundsTint: 0x4c5e4c,
    roadTint: 0x585c62,
    footpathTint: 0x626569,
    lampHeadHex: PALETTE.lampHeadOn,
    lampEmissiveHex: 0xffb866,
    lampEmissiveIntensity: 0.65,
    flashlightDefaultOn: true,
    allowShadows: true,
  },
};

export const BUDGET = {
  maxDrawCalls: 100,
  maxTriangles: 500000,
  maxPixelRatioMobile: 1.5,
  chunkSize: 60,
  chunkBuildRadius: 2,
  chunkDisposeRadius: 3,
};

export const QUALITY_LEVELS = ['high', 'medium', 'low'];

export const QUALITY_PRESETS = {
  high: {
    label: 'High',
    treeDensity: 1.0,
    propDensity: 1.0,
    chunkBuildRadius: 2,
  },
  medium: {
    label: 'Medium',
    treeDensity: 0.65,
    propDensity: 0.65,
    chunkBuildRadius: 2,
  },
  low: {
    label: 'Low',
    treeDensity: 0.35,
    propDensity: 0.4,
    chunkBuildRadius: 1,
  },
};

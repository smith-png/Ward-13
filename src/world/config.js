/**
 * Ward 13 — World Standards & Visual Configuration (Single Source of Truth)
 * Units: 1 unit = 1 metre.
 */

export const UNIT_SCALE = 1.0;
export const EYE_HEIGHT = 1.6;
export const FLOOR_HEIGHT = 3.0;

/**
 * Consistent muted stylised low-poly surface palette.
 * Avoids pure black and oversaturated pastels so both overcast Day and blue-teal Night read cleanly.
 */
export const PALETTE = {
  wall: 0xa9a398,
  roof: 0x4d545c,
  baseDirt: 0x55452f,
  packedDirt: 0x5a4a33,
  road: 0x8a877f,
  footpath: 0x6c6c68,
  dirt: 0x55452f,
  foliage: 0x334d31,
  trunk: 0x423328,
  plinth: 0x4b5157,
  trim: 0x868279,
  windowGlass: 0x121d28,
  windowFrame: 0x5c646d,
  door: 0x362a22,
  doorFrame: 0x4a515a,
  roofTank: 0x5a6875,
  streamBank: 0x55452f,
  water: 0x0b161b,
  lampPole: 0x2c343d,
  lampHeadOff: 0x38414b,
  lampHeadOn: 0xdce8ff,
  benchWood: 0x5e4432,
  benchFrame: 0x2e353d,
  boundaryWall: 0x7a7770,
  gatePillar: 0x6b675f,
  gateMetal: 0x272e36,
  signPost: 0x323a44,
  signBoard: 0x1d3444,
  waterTankBody: 0x2a4559,
  waterTankStand: 0x333a40,
  hedge: 0x2c462b,
  bikeFrame: 0x404c5c,
  carColors: [0x4c5560, 0x623d37, 0x344859, 0x5a5642, 0x3e4248],
  bin: 0x2a4d3a,
  flagpole: 0xbcc4cc,
  flag: 0xa64236,
  buildingOverrides: {
    hospital: { wall: 0xb2b8bd, roof: 0x48525c },
    academic: { wall: 0xa89986, roof: 0x5c4b43 },
    hostel: { wall: 0x997366, roof: 0x51403b },
    utility: { wall: 0x6e7880, roof: 0x3f474e },
    other: { wall: 0x848b93, roof: 0x4c5259 },
    nursing_college: { wall: 0xc48495, roof: 0x5c444b },
  },
};

/**
 * Single master visual configuration object.
 * Adjust any visual parameter here without touching rendering, fog, or shader code.
 */
export const VISUAL_CONFIG = {
  // Reference pre-upgrade tablet baseline for debug overlay before/after comparison
  baseline: {
    fps: 72,
    triangles: 347000,
    drawCalls: 70,
  },

  defaultQualityTier: 'medium', // 'low' | 'medium' | 'high'

  // Lighting & base fog presets (mirrored into LOOK below for backwards compatibility)
  lighting: {
    day: {
      bgHex: 0x9aa1a6,
      fogColor: 0x9aa1a6,
      fogDensity: 0.006,
      fogBrightness: 1.0,
      exposure: 1.15,
      hemiSky: 0xc2ccd4,
      hemiGround: 0x5a5648,
      hemiIntensity: 1.4,
      ambientColor: 0x9aa3a8,
      ambientIntensity: 0.08,
      dirColor: 0xfff0dc,
      dirIntensity: 1.6,
      dirPosition: [110, 175, 85],
    },
    night: {
      bgHex: 0x070a10,
      fogColor: 0x070a10,
      fogDensity: 0.008,
      fogBrightness: 1.0,
      exposure: 1.05,
      hemiSky: 0x2a3550,
      hemiGround: 0x141210,
      hemiIntensity: 0.5,
      ambientColor: 0x080c10,
      ambientIntensity: 0.04,
      dirColor: 0x9cb4cf,
      dirIntensity: 0.5,
      dirPosition: [-72, 62, -98],
    },
  },

  // Height-based ground fog (stacks cleanly on top of existing Three.js FogExp2, concentrated below 2 m)
  fog: {
    enabled: true,
    nightHeightDensity: 0.012,
    dayHeightDensity: 0.004,
    heightFalloff: 0.85, // Tight ground haze below ~2 m
    heightBaseY: 0.0,
    driftSpriteCount: 34, // 1 InstancedMesh draw call
    driftRadius: 42,
    driftSpeed: 0.65,
    driftOpacityNight: 0.0,
    driftOpacityDay: 0.0,
  },

  // Gradient sky dome with small sharp moon & ~80 round horizon-culled stars
  sky: {
    enabled: true,
    radius: 340,
    nightZenith: 0x030408,
    nightHorizon: 0x070a10, // Matches lighting.night.fogColor
    dayZenith: 0x76818a,
    dayHorizon: 0x9aa1a6, // Matches lighting.day.fogColor
    moonDirection: [-0.52, 0.44, -0.73],
    moonSize: 0.014,
    moonGlowStrength: 0.22,
    starCount: 80,
    starMinElev: 0.24,
  },

  // Flashlight spotlight & fake volumetric Fresnel fog cone (preserves battery & torch logic)
  flashlight: {
    warmColor: 0xf2f0e8,
    baseIntensity: 45,
    distance: 30,
    coneAngle: Math.PI / 5.0,
    penumbra: 0.85,
    decay: 1.85,
    shadowMapSize: 1024,
    shadowFar: 32,
    beamLength: 14,
    beamOpacityNight: 0.04,
    beamOpacityDay: 0.01,
    beamFresnelPower: 2.1,
  },

  // Procedural material palette, baked-looking AO & window emissives
  materials: {
    enabled: true,
    textureSize: 512, // Shared procedural CanvasTextures (512px)
    aoHeight: 1.8, // Ground-contact AO reach on walls (metres)
    aoStrength: 0.42, // Grounded darkening at wall bases
    surfaceDetailStrength: 0.14,
    roadWetnessNight: 0.62, // Damp specular sheen on asphalt at night
    roadWetnessDay: 0.08,
    windowLitRatio: 0.125, // ~1 in 8 windows softly lit at night
    windowFlickerRatio: 0, // Zero blinking windows
    windowEmissiveIntensity: 1.6,
  },

  // Selective bloom (lamps & lit windows only), vignette, subtle desaturation, cool day shadows (no film grain)
  post: {
    enabled: true,
    bloomThreshold: 0.85,
    bloomSoftKnee: 0.05,
    bloomStrengthNight: 0.5,
    bloomStrengthDay: 0.5,
    vignetteStrengthNight: 0.25,
    vignetteStrengthDay: 0.25,
    vignetteSoftness: 0.55,
    grainStrength: 0,
    desaturationNight: 0.15,
    desaturationDay: 0.15,
    shadowTealTint: [0.002, 0.007, 0.015],
    shadowTealTintNight: [0, 0, 0],
    chromaticAberrationMax: 0.0,
  },

  // Instanced cheap scene dressing & ambient animation
  dressing: {
    enabled: true,
    maxLitterDecals: 110,
    maxBushes: 64,
    maxRocks: 48,
    maxSignboards: 14,
    maxPowerLineSpans: 75,
    lampHaloSize: 1.35,
    lampHaloOpacity: 0.34,
    lampPoolRadius: 7.0,
    lampPoolOpacity: 0.45,
    dustParticleCount: 96,
    dustRadius: 11,
  },

  animation: {
    windStrength: 0.16,
    windSpeed: 1.15,
    lampFlickerRate: 0, // Zero flickering streetlamps
  },

  // Visual quality tiers (Low / Medium default / High)
  qualityTiers: {
    low: {
      id: 'low',
      label: 'Low',
      maxDpr: 1.0,
      postProcessing: false,
      bloom: false,
      bloomScale: 0.25,
      particles: false,
      groundFogLayers: false,
      lampHalos: false,
      flashlightShadows: false,
      windSway: false,
      dressingDensity: 0.35,
      worldQuality: 'low',
    },
    medium: {
      id: 'medium',
      label: 'Medium',
      maxDpr: 1.25,
      postProcessing: true,
      bloom: true,
      bloomScale: 0.25,
      particles: true,
      groundFogLayers: true,
      lampHalos: true,
      flashlightShadows: true,
      windSway: true,
      dressingDensity: 0.7,
      worldQuality: 'medium',
    },
    high: {
      id: 'high',
      label: 'High',
      maxDpr: 1.5,
      postProcessing: true,
      bloom: true,
      bloomScale: 0.5,
      particles: true,
      groundFogLayers: true,
      lampHalos: true,
      flashlightShadows: true,
      windSway: true,
      dressingDensity: 1.0,
      worldQuality: 'high',
    },
  },

  // Auto low-FPS detection for suggesting a tier drop
  lowFpsAssist: {
    enabled: true,
    thresholdFps: 38,
    holdSeconds: 4.0,
    cooldownSeconds: 45,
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
    ...VISUAL_CONFIG.lighting.day,
    groundTint: 0x55452f,
    groundTintBoost: 1.38,
    groundsTint: 0x5a4a33,
    groundsTintBoost: 1.38,
    roadTint: 0xffffff,
    roadTintBoost: 1.32,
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
    ...VISUAL_CONFIG.lighting.night,
    groundTint: 0x55452f,
    groundTintBoost: 1.0,
    groundsTint: 0x5a4a33,
    groundsTintBoost: 1.0,
    roadTint: 0x8a877f,
    roadTintBoost: 1.0,
    footpathTint: 0x6b7075,
    lampHeadHex: PALETTE.lampHeadOn,
    lampEmissiveHex: 0xdce8ff,
    lampEmissiveIntensity: 2.5,
    flashlightDefaultOn: true,
    allowShadows: true,
  },
};

/**
 * Deterministic ~1 in 3 fixed selection of working campus streetlamps (no flicker, no random drift).
 */
export function isWorkingLampId(idOrIndex) {
  if (typeof idOrIndex === 'number' && Number.isFinite(idOrIndex)) {
    return ((Math.trunc(idOrIndex) % 3) + 3) % 3 === 1;
  }
  const match = String(idOrIndex || '').match(/(\d+)$/);
  if (match) {
    return Number(match[1]) % 3 === 1;
  }
  return false;
}

export const BUDGET = {
  maxDrawCalls: 90,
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

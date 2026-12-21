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
  grass: 0x44593c,
  grassGround: 0x4d6542,
  road: 0x2d3238,
  footpath: 0x6c6c68,
  kerb: 0x7c8085,
  dirt: 0x4e4336,
  foliage: 0x334d31,
  trunk: 0x423328,
  plinth: 0x4b5157,
  trim: 0x868279,
  windowGlass: 0x121d28,
  windowFrame: 0x5c646d,
  door: 0x362a22,
  doorFrame: 0x4a515a,
  roofTank: 0x5a6875,
  streamBank: 0x36322b,
  water: 0x254d66,
  lampPole: 0x2c343d,
  lampHeadOff: 0x38414b,
  lampHeadOn: 0xffd7a1,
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
      bgHex: 0x8d9aa3,
      fogColor: 0x8d9aa3,
      fogDensity: 0.0058,
      fogBrightness: 1.0,
      exposure: 0.96,
      hemiSky: 0xb8c5cf,
      hemiGround: 0x414a44,
      hemiIntensity: 0.88,
      ambientColor: 0x9aa6ae,
      ambientIntensity: 0.08,
      dirColor: 0xdce2e6,
      dirIntensity: 1.05,
      dirPosition: [110, 175, 85],
    },
    night: {
      bgHex: 0x0c1a26,
      fogColor: 0x0c1a26,
      fogDensity: 0.058,
      fogBrightness: 1.0,
      exposure: 1.08,
      hemiSky: 0x223c52,
      hemiGround: 0x0d171c,
      hemiIntensity: 0.34,
      ambientColor: 0x10212b,
      ambientIntensity: 0.06,
      dirColor: 0x7aa0c4,
      dirIntensity: 0.24,
      dirPosition: [-58, 86, -44],
    },
  },

  // Height-based ground fog (stacks cleanly on top of existing Three.js FogExp2)
  fog: {
    enabled: true,
    nightHeightDensity: 0.068,
    dayHeightDensity: 0.012,
    heightFalloff: 0.32, // Higher = mist stays tighter to the floor
    heightBaseY: 0.0,
    driftSpriteCount: 34, // 1 InstancedMesh draw call
    driftRadius: 42,
    driftSpeed: 0.65,
    driftOpacityNight: 0.18,
    driftOpacityDay: 0.06,
  },

  // Gradient sky dome with dim moon, faint stars & low-contrast cloud layer
  sky: {
    enabled: true,
    radius: 340,
    nightZenith: 0x060e18,
    nightHorizon: 0x0c1a26, // Matches lighting.night.fogColor
    dayZenith: 0x6b7780,
    dayHorizon: 0x8d9aa3, // Matches lighting.day.fogColor
    moonDirection: [-0.52, 0.56, -0.64],
    moonSize: 0.038,
    moonGlowStrength: 0.38,
    starDensity: 0.22,
    cloudContrastNight: 0.14,
    cloudContrastDay: 0.16,
    cloudSpeed: 0.008,
  },

  // Flashlight spotlight & fake volumetric Fresnel fog cone (preserves battery & torch logic)
  flashlight: {
    warmColor: 0xffe9c8,
    baseIntensity: 88,
    distance: 52,
    coneAngle: Math.PI / 5.6,
    penumbra: 0.88,
    decay: 1.55,
    shadowMapSize: 512,
    shadowFar: 36,
    beamLength: 16,
    beamOpacityNight: 0.2,
    beamOpacityDay: 0.035,
    beamFresnelPower: 1.85,
  },

  // Procedural material palette, baked-looking AO & window emissives
  materials: {
    enabled: true,
    textureSize: 256, // Tiny shared CanvasTextures (256px)
    aoHeight: 2.1, // Ground-contact AO reach on walls (metres)
    aoStrength: 0.38, // Grounded darkening at wall bases
    surfaceDetailStrength: 0.34, // Keeps stylised low-poly look, never photoreal
    roadWetnessNight: 0.62, // Damp specular sheen on asphalt at night
    roadWetnessDay: 0.26,
    windowLitRatio: 0.22, // ~22% of windows softly lit at night
    windowFlickerRatio: 0.05, // ~5% of windows subtly flicker
    windowEmissiveIntensity: 1.55,
  },

  // Lightweight post-processing (native Three.js render targets, disabled on Low)
  post: {
    enabled: true,
    bloomThreshold: 0.82,
    bloomSoftKnee: 0.35,
    bloomStrengthNight: 0.44,
    bloomStrengthDay: 0.12,
    vignetteStrengthNight: 0.42,
    vignetteStrengthDay: 0.22,
    vignetteSoftness: 0.55,
    grainStrengthNight: 0.038,
    grainStrengthDay: 0.016,
    desaturationNight: 0.24,
    desaturationDay: 0.18,
    shadowTealTint: [0.012, 0.034, 0.046],
    chromaticAberrationMax: 0.0055, // Driven only by unseen presence proximity (0..1)
  },

  // Instanced cheap scene dressing & ambient animation
  dressing: {
    enabled: true,
    maxPuddles: 28,
    maxLitterDecals: 110,
    maxBushes: 64,
    maxRocks: 48,
    maxSignboards: 14,
    maxPowerLineSpans: 75,
    lampHaloSize: 2.8,
    lampHaloOpacity: 0.36,
    dustParticleCount: 96,
    dustRadius: 11,
  },

  animation: {
    windStrength: 0.16,
    windSpeed: 1.15,
    lampFlickerRate: 0.12, // Fraction of streetlamps that subtly flicker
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
      grain: false,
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
      grain: true,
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
      grain: true,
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
    groundTint: 0xd8ddd9,
    groundsTint: 0xd5dcd6,
    roadTint: 0xd4d8dc,
    footpathTint: 0xd8dad6,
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
    groundTint: 0x627370,
    groundsTint: 0x5c6f69,
    roadTint: 0x646e78,
    footpathTint: 0x6d767c,
    lampHeadHex: PALETTE.lampHeadOn,
    lampEmissiveHex: 0xffae52,
    lampEmissiveIntensity: 1.85,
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

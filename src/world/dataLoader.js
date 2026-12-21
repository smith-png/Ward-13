import { cleanPolygon, computePolygonCenter } from './geometryUtils.js';

function parseHexOrColor(val, fallback) {
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('#')) return parseInt(trimmed.slice(1), 16);
    if (trimmed.startsWith('0x')) return parseInt(trimmed.slice(2), 16);
  }
  return fallback;
}

function normalizeVec3(val, fallback = [0, 0, 0]) {
  if (Array.isArray(val)) {
    return [
      Number(val[0]) || 0,
      Number(val[1]) || 0,
      Number(val[2]) || 0,
    ];
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    return [val, val, val];
  }
  return [...fallback];
}

function extractYaw(rot) {
  if (typeof rot === 'number' && Number.isFinite(rot)) return rot;
  if (Array.isArray(rot)) return Number(rot[1]) || 0;
  return 0;
}

function buildFootprintFromPose(position, rotation, scale, widthHint, depthHint) {
  const cx = position[0];
  const cz = position[2];
  const yaw = extractYaw(rotation);
  const w = Math.max(2, Number(widthHint) || (scale[0] > 1.5 ? scale[0] : 12));
  const d = Math.max(2, Number(depthHint) || (scale[2] > 1.5 ? scale[2] : 10));
  const hw = w * 0.5;
  const hd = d * 0.5;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const corners = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];
  return corners.map(([lx, lz]) => [
    Number((cx + lx * cos + lz * sin).toFixed(2)),
    Number((cz - lx * sin + lz * cos).toFixed(2)),
  ]);
}

function assignChunkByCoords(x, z, chunksList) {
  for (let i = 0; i < chunksList.length; i++) {
    const b = chunksList[i].bounds;
    if (!b) continue;
    if (x >= b.xMin && x <= b.xMax && z >= b.zMin && z <= b.zMax) {
      return chunksList[i].id;
    }
  }
  if (z < 0) return x < 0 ? 'perimeter_nw' : 'perimeter_ne';
  return x < 0 ? 'perimeter_sw' : 'perimeter_se';
}

function normalizeBuildings(rawList, chunksList = []) {
  const result = [];
  for (let i = 0; i < (rawList?.length ?? 0); i++) {
    const b = rawList[i];
    if (!b) continue;

    const scale = normalizeVec3(b.scale, [1, 1, 1]);
    const rotation = Array.isArray(b.rotation)
      ? normalizeVec3(b.rotation, [0, 0, 0])
      : [0, extractYaw(b.rotation), 0];

    let footprint = Array.isArray(b.footprint) ? cleanPolygon(b.footprint) : [];
    let position = Array.isArray(b.position)
      ? normalizeVec3(b.position, [0, 0, 0])
      : null;

    if (footprint.length < 3 && position) {
      footprint = buildFootprintFromPose(position, rotation, scale, b.width, b.depth);
    }
    if (footprint.length < 3) continue;

    if (!position) {
      const c = computePolygonCenter(footprint);
      position = [Number(c.x.toFixed(2)), 0, Number(c.z.toFixed(2))];
    }

    const wings = Array.isArray(b.wings)
      ? b.wings
          .map((w) => ({
            footprint: cleanPolygon(w.footprint),
            floors: Math.max(1, Number(w.floors) || b.floors || 1),
            roofType: w.roofType || b.roofType || 'flat',
            wallColor: w.wallColor ? parseHexOrColor(w.wallColor, null) : null,
            roofColor: w.roofColor ? parseHexOrColor(w.roofColor, null) : null,
          }))
          .filter((w) => w.footprint.length >= 3)
      : [];

    const holes = Array.isArray(b.holes)
      ? b.holes.map((h) => cleanPolygon(h)).filter((h) => h.length >= 3)
      : [];

    const chunkId = b.chunkId || assignChunkByCoords(position[0], position[2], chunksList);

    result.push({
      id: String(b.id || `bldg_${i}`),
      osmId: b.osmId ?? null,
      name: b.name || b.label || b.id || `Building ${i + 1}`,
      label: b.name || b.label || b.id || `Building ${i + 1}`,
      type: b.type || 'building',
      kind: b.kind || 'other',
      chunkId: String(chunkId),
      position,
      rotation,
      scale,
      floors: Math.max(1, Number(b.floors) || 1),
      roofType: b.roofType || 'flat',
      wallColor: parseHexOrColor(b.wallColor, null),
      roofColor: parseHexOrColor(b.roofColor, null),
      footprint,
      holes,
      wings,
      model: b.model || null,
    });
  }
  return result;
}

function normalizeTrees(rawList, chunksList = []) {
  const result = [];
  for (let i = 0; i < (rawList?.length ?? 0); i++) {
    const t = rawList[i];
    if (!t) continue;
    const position = normalizeVec3(t.position, [Number(t.x) || 0, 0, Number(t.z) || 0]);
    const rotation = Array.isArray(t.rotation)
      ? normalizeVec3(t.rotation, [0, 0, 0])
      : [0, extractYaw(t.rotation ?? t.yaw), 0];
    const scale = normalizeVec3(t.scale, [1, 1, 1]);
    const chunkId = t.chunkId || assignChunkByCoords(position[0], position[2], chunksList);

    result.push({
      id: String(t.id || `tree_${i}`),
      type: t.type || 'tree',
      variant: t.variant || t.variantKey || 'broad_0',
      chunkId: String(chunkId),
      position,
      rotation,
      scale,
      tint: Array.isArray(t.tint) ? t.tint : [0.92, 0.96, 0.86],
      priority: typeof t.priority === 'number' ? t.priority : 0.5,
      model: t.model || null,
    });
  }
  return result;
}

function normalizeProps(rawList, chunksList = []) {
  const result = [];
  for (let i = 0; i < (rawList?.length ?? 0); i++) {
    const p = rawList[i];
    if (!p || !p.type) continue;
    const position = normalizeVec3(p.position, [Number(p.x) || 0, Number(p.y) || 0, Number(p.z) || 0]);
    const rotation = Array.isArray(p.rotation)
      ? normalizeVec3(p.rotation, [0, 0, 0])
      : [0, extractYaw(p.rotation ?? p.yaw), 0];
    const scale = normalizeVec3(p.scale, [1, 1, 1]);
    const chunkId = p.chunkId || assignChunkByCoords(position[0], position[2], chunksList);

    result.push({
      id: String(p.id || `${p.type}_${i}`),
      type: String(p.type),
      chunkId: String(chunkId),
      position,
      rotation,
      scale,
      priority: typeof p.priority === 'number' ? p.priority : 0.5,
      height: typeof p.height === 'number' ? p.height : scale[1],
      color: p.color !== undefined ? parseHexOrColor(p.color, null) : null,
      label: p.label || null,
      model: p.model || null,
    });
  }
  return result;
}

function buildChunksRegistry(rawChunks, buildings, trees, props) {
  const chunkMap = new Map();

  for (let i = 0; i < (rawChunks?.length ?? 0); i++) {
    const c = rawChunks[i];
    if (!c || !c.id) continue;
    const b = c.bounds
      ? {
          xMin: Number(c.bounds.xMin),
          xMax: Number(c.bounds.xMax),
          zMin: Number(c.bounds.zMin),
          zMax: Number(c.bounds.zMax),
        }
      : { xMin: Infinity, xMax: -Infinity, zMin: Infinity, zMax: -Infinity };
    chunkMap.set(String(c.id), {
      id: String(c.id),
      label: c.label || String(c.id),
      bounds: b,
    });
  }

  function ensureChunk(chunkId, x, z, pad = 12) {
    let ch = chunkMap.get(chunkId);
    if (!ch) {
      ch = {
        id: chunkId,
        label: chunkId,
        bounds: { xMin: x - pad, xMax: x + pad, zMin: z - pad, zMax: z + pad },
      };
      chunkMap.set(chunkId, ch);
      return;
    }
    const b = ch.bounds;
    if (x - pad < b.xMin) b.xMin = x - pad;
    if (x + pad > b.xMax) b.xMax = x + pad;
    if (z - pad < b.zMin) b.zMin = z - pad;
    if (z + pad > b.zMax) b.zMax = z + pad;
  }

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    ensureChunk(b.chunkId, b.position[0], b.position[2], 24);
    for (let k = 0; k < b.footprint.length; k++) {
      ensureChunk(b.chunkId, b.footprint[k][0], b.footprint[k][1], 8);
    }
  }
  for (let i = 0; i < trees.length; i++) {
    const t = trees[i];
    ensureChunk(t.chunkId, t.position[0], t.position[2], 10);
  }
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    ensureChunk(p.chunkId, p.position[0], p.position[2], 10);
  }

  return Array.from(chunkMap.values()).filter(
    (c) => Number.isFinite(c.bounds.xMin) && Number.isFinite(c.bounds.zMin),
  );
}

async function fetchJsonSafe(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function loadWorldData() {
  const worldJson = await fetchJsonSafe('./data/world.json');

  if (worldJson && Array.isArray(worldJson.buildings)) {
    const rawChunks = Array.isArray(worldJson.chunks) ? worldJson.chunks : [];
    const buildings = normalizeBuildings(worldJson.buildings, rawChunks);
    const trees = normalizeTrees(worldJson.trees, rawChunks);
    const props = normalizeProps(worldJson.props, rawChunks);
    const chunks = buildChunksRegistry(rawChunks, buildings, trees, props);

    return {
      spawn: worldJson.spawn || { position: [140, 68], facing: 'north-west' },
      worldBounds: worldJson.worldBounds || { xMin: -450, xMax: 450, zMin: -350, zMax: 300 },
      chunks,
      buildings,
      trees,
      props,
      grounds: Array.isArray(worldJson.grounds) ? worldJson.grounds : [],
      dirtZones: Array.isArray(worldJson.dirtZones) ? worldJson.dirtZones : [],
      roads: Array.isArray(worldJson.roads) ? worldJson.roads : [],
      footpaths: Array.isArray(worldJson.footpaths) ? worldJson.footpaths : [],
      stream: worldJson.stream || { width: 3, points: [] },
      parkingZones: Array.isArray(worldJson.parkingZones) ? worldJson.parkingZones : [],
      signalSpots: Array.isArray(worldJson.signalSpots) ? worldJson.signalSpots : [],
      source: 'world.json',
    };
  }

  // Fallback for legacy split files if world.json is ever missing
  const [buildingsJson, propsJson] = await Promise.all([
    fetchJsonSafe('./data/buildings.json'),
    fetchJsonSafe('./data/props.json'),
  ]);
  const rawBuildings = Array.isArray(buildingsJson)
    ? buildingsJson
    : buildingsJson?.buildings || [];
  const propsData = propsJson || {};
  const buildings = normalizeBuildings(rawBuildings, []);
  const chunks = buildChunksRegistry([], buildings, [], []);

  return {
    spawn: propsData.spawn || { position: [140, 68], facing: 'north-west' },
    worldBounds: propsData.worldBounds || { xMin: -450, xMax: 450, zMin: -350, zMax: 300 },
    chunks,
    buildings,
    trees: [],
    props: [],
    grounds: Array.isArray(propsData.grounds) ? propsData.grounds : [],
    dirtZones: Array.isArray(propsData.dirtZones) ? propsData.dirtZones : [],
    roads: Array.isArray(propsData.roads) ? propsData.roads : [],
    footpaths: Array.isArray(propsData.footpaths) ? propsData.footpaths : [],
    stream: propsData.stream || { width: 3, points: [] },
    parkingZones: Array.isArray(propsData.parkingZones) ? propsData.parkingZones : [],
    signalSpots: Array.isArray(propsData.signalSpots) ? propsData.signalSpots : [],
    source: 'buildings.json + props.json (fallback)',
  };
}

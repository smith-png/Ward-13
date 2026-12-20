import { cleanPolygon } from './geometryUtils.js';

function parseHexOrColor(val, fallback) {
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('#')) return parseInt(trimmed.slice(1), 16);
    if (trimmed.startsWith('0x')) return parseInt(trimmed.slice(2), 16);
  }
  return fallback;
}

function looksLikeLonLat(coords) {
  for (let i = 0; i < coords.length; i++) {
    const pt = coords[i];
    if (Array.isArray(pt) && pt.length >= 2) {
      if (Math.abs(pt[0]) <= 180 && Math.abs(pt[1]) <= 90) {
        return true;
      }
      return false;
    }
  }
  return false;
}

function projectLonLatRings(features) {
  let sumLon = 0;
  let sumLat = 0;
  let count = 0;
  let isGeo = false;

  for (let f = 0; f < features.length; f++) {
    const g = features[f]?.geometry;
    if (!g || !g.coordinates) continue;
    const sample =
      g.type === 'Point'
        ? [g.coordinates]
        : g.type === 'LineString'
          ? g.coordinates
          : g.type === 'Polygon'
            ? g.coordinates[0]
            : g.type === 'MultiPolygon'
              ? g.coordinates[0]?.[0]
              : null;
    if (sample && sample.length > 0 && looksLikeLonLat(sample)) {
      isGeo = true;
      for (let i = 0; i < sample.length; i++) {
        sumLon += sample[i][0];
        sumLat += sample[i][1];
        count++;
      }
    }
  }

  if (!isGeo || count === 0) {
    return (pt) => [Number(pt[0]), Number(pt[1])];
  }

  const originLon = sumLon / count;
  const originLat = sumLat / count;
  const metersPerDegLat = 111132.92;
  const metersPerDegLon = 111319.49 * Math.cos((originLat * Math.PI) / 180);

  return (pt) => [
    Number(((pt[0] - originLon) * metersPerDegLon).toFixed(2)),
    Number((-(pt[1] - originLat) * metersPerDegLat).toFixed(2)),
  ];
}

function parseGeojsonDataset(geojson, buildingsMetaList) {
  const features = Array.isArray(geojson?.features) ? geojson.features : [];
  const project = projectLonLatRings(features);

  const metaById = new Map();
  const metaByOsm = new Map();
  for (let i = 0; i < buildingsMetaList.length; i++) {
    const m = buildingsMetaList[i];
    if (m.id) metaById.set(String(m.id), m);
    if (m.osmId !== undefined && m.osmId !== null) metaByOsm.set(String(m.osmId), m);
  }

  const buildings = [];
  const roads = [];
  const footpaths = [];
  const grounds = [];
  const matchedMetaIds = new Set();

  for (let i = 0; i < features.length; i++) {
    const feat = features[i];
    const props = feat?.properties || {};
    const geom = feat?.geometry;
    if (!geom || !geom.coordinates) continue;

    const osmIdRaw = props.osmId ?? props.osm_id ?? props['@id'] ?? feat.id;
    const osmId = osmIdRaw !== undefined && osmIdRaw !== null ? String(osmIdRaw) : null;
    const featId = props.id ? String(props.id) : osmId || `geo_${i}`;

    if (props.building || props.type === 'building') {
      const meta = (props.id && metaById.get(String(props.id))) || (osmId && metaByOsm.get(osmId));
      if (meta && meta.id) matchedMetaIds.add(String(meta.id));

      let footprint = null;
      let holes = null;
      const wings = meta?.wings ? [...meta.wings] : [];

      if (geom.type === 'Polygon') {
        footprint = cleanPolygon(geom.coordinates[0].map(project));
        if (geom.coordinates.length > 1) {
          holes = geom.coordinates.slice(1).map((r) => cleanPolygon(r.map(project)));
        }
      } else if (geom.type === 'MultiPolygon' && geom.coordinates.length > 0) {
        footprint = cleanPolygon(geom.coordinates[0][0].map(project));
        if (geom.coordinates[0].length > 1) {
          holes = geom.coordinates[0].slice(1).map((r) => cleanPolygon(r.map(project)));
        }
        for (let p = 1; p < geom.coordinates.length; p++) {
          const wingRing = cleanPolygon(geom.coordinates[p][0].map(project));
          if (wingRing.length >= 3) {
            wings.push({
              footprint: wingRing,
              floors: meta?.floors ?? (Number(props['building:levels']) || 2),
            });
          }
        }
      }

      if (footprint && footprint.length >= 3) {
        buildings.push({
          id: meta?.id || featId,
          osmId,
          name: meta?.name || props.name || `Building ${buildings.length + 1}`,
          kind: meta?.kind || props.kind || 'other',
          floors: meta?.floors ?? (Math.max(1, parseInt(props['building:levels'], 10) || 2)),
          roofType: meta?.roofType || props['roof:shape'] || 'flat',
          wallColor: meta?.wallColor ?? props.wallColor ?? null,
          roofColor: meta?.roofColor ?? props.roofColor ?? null,
          footprint,
          holes,
          wings: wings.length > 0 ? wings : undefined,
          model: meta?.model || props.model || undefined,
        });
      }
      continue;
    }

    if (props.highway && geom.type === 'LineString') {
      const pts = geom.coordinates.map(project);
      const hw = String(props.highway);
      if (hw === 'footway' || hw === 'path' || hw === 'pedestrian' || hw === 'steps') {
        footpaths.push({
          id: featId,
          width: Number(props.width) || 2.2,
          points: pts,
        });
      } else {
        const defaultWidth = hw === 'primary' || hw === 'secondary' ? 8 : 5;
        roads.push({
          id: featId,
          width: Number(props.width) || defaultWidth,
          kerbs: props.kerbs !== false,
          points: pts,
        });
      }
      continue;
    }

    if (
      (props.leisure === 'pitch' || props.landuse === 'grass' || props.landuse === 'recreation_ground') &&
      geom.type === 'Polygon'
    ) {
      const poly = cleanPolygon(geom.coordinates[0].map(project));
      if (poly.length >= 3) {
        grounds.push({
          id: featId,
          label: props.name || 'Ground',
          polygon: poly,
        });
      }
    }
  }

  // Keep any buildings from buildings.json that carry explicit polygon footprints not overridden by GeoJSON
  for (let i = 0; i < buildingsMetaList.length; i++) {
    const m = buildingsMetaList[i];
    if (!matchedMetaIds.has(String(m.id)) && Array.isArray(m.footprint) && m.footprint.length >= 3) {
      buildings.push(m);
    }
  }

  return { buildings, roads, footpaths, grounds };
}

function normalizeBuildings(rawList) {
  const result = [];
  for (let i = 0; i < (rawList?.length ?? 0); i++) {
    const b = rawList[i];
    if (!b) continue;
    const footprint = Array.isArray(b.footprint) ? cleanPolygon(b.footprint) : [];
    if (footprint.length < 3) continue;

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

    result.push({
      id: String(b.id || `bldg_${i}`),
      osmId: b.osmId ?? null,
      name: b.name || b.label || b.id || `Building ${i + 1}`,
      label: b.name || b.label || b.id || `Building ${i + 1}`,
      kind: b.kind || 'other',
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
  const [buildingsJson, propsJson, geojson] = await Promise.all([
    fetchJsonSafe('./data/buildings.json'),
    fetchJsonSafe('./data/props.json'),
    fetchJsonSafe('./data/campus.geojson'),
  ]);

  const rawBuildings = Array.isArray(buildingsJson)
    ? buildingsJson
    : buildingsJson?.buildings || [];

  const propsData = propsJson || {};

  let buildingsList = rawBuildings;
  let roads = Array.isArray(propsData.roads) ? propsData.roads : [];
  let footpaths = Array.isArray(propsData.footpaths) ? propsData.footpaths : [];
  let grounds = Array.isArray(propsData.grounds) ? propsData.grounds : [];

  if (geojson && Array.isArray(geojson.features) && geojson.features.length > 0) {
    const parsed = parseGeojsonDataset(geojson, rawBuildings);
    if (parsed.buildings.length > 0) buildingsList = parsed.buildings;
    if (parsed.roads.length > 0) roads = parsed.roads;
    if (parsed.footpaths.length > 0) footpaths = parsed.footpaths;
    if (parsed.grounds.length > 0) grounds = parsed.grounds;
  }

  return {
    spawn: propsData.spawn || { position: [140, 68], facing: 'north-west' },
    worldBounds: propsData.worldBounds || { xMin: -450, xMax: 450, zMin: -350, zMax: 300 },
    buildings: normalizeBuildings(buildingsList),
    grounds,
    dirtZones: Array.isArray(propsData.dirtZones) ? propsData.dirtZones : [],
    roads,
    footpaths,
    stream: propsData.stream || { width: 3, points: [] },
    gates: Array.isArray(propsData.gates) ? propsData.gates : [],
    boundaryLines: Array.isArray(propsData.boundaryLines) ? propsData.boundaryLines : [],
    parkingZones: Array.isArray(propsData.parkingZones) ? propsData.parkingZones : [],
    treesConfig: propsData.trees || {},
    propsConfig: propsData.props || {},
    signalSpots: Array.isArray(propsData.signalSpots) ? propsData.signalSpots : [],
    source: geojson ? 'campus.geojson + json' : 'buildings.json + props.json',
  };
}

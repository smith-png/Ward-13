import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE } from './config.js';
import {
  computePolygonCenter,
  createRng,
  distSqToSegment,
  ensureOutwardRingXZ,
  isPointInOrNearPolygon,
  normalizeForMerge,
  samplePolylineWithDir,
} from './geometryUtils.js';

// --- Procedural Low-Poly Prop Geometries (pivoted at bottom-center y=0) ---

function createLampPoleGeo() {
  const parts = [];
  const base = new THREE.CylinderGeometry(0.18, 0.22, 0.45, 6);
  base.translate(0, 0.225, 0);
  parts.push(normalizeForMerge(base, PALETTE.lampPole));

  const pole = new THREE.CylinderGeometry(0.07, 0.12, 1.0, 6);
  pole.translate(0, 0.5, 0);
  parts.push(normalizeForMerge(pole, PALETTE.lampPole));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

function createLampHeadGeo() {
  const parts = [];
  const arm = new THREE.BoxGeometry(0.1, 0.08, 0.7);
  arm.translate(0, 0.08, 0.3);
  parts.push(normalizeForMerge(arm, PALETTE.lampPole));

  const hood = new THREE.CylinderGeometry(0.24, 0.18, 0.22, 7);
  hood.translate(0, 0, 0.62);
  parts.push(normalizeForMerge(hood, 0xffffff));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

function createBenchGeo() {
  const parts = [];
  const seat = new THREE.BoxGeometry(1.85, 0.09, 0.52);
  seat.translate(0, 0.44, 0);
  parts.push(normalizeForMerge(seat, PALETTE.benchWood));

  const back = new THREE.BoxGeometry(1.85, 0.38, 0.08);
  back.translate(0, 0.72, -0.22);
  parts.push(normalizeForMerge(back, PALETTE.benchWood));

  const legL = new THREE.BoxGeometry(0.12, 0.44, 0.48);
  legL.translate(-0.75, 0.22, 0);
  parts.push(normalizeForMerge(legL, PALETTE.benchFrame));

  const legR = new THREE.BoxGeometry(0.12, 0.44, 0.48);
  legR.translate(0.75, 0.22, 0);
  parts.push(normalizeForMerge(legR, PALETTE.benchFrame));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

function createBoundaryWallSegmentGeo() {
  const parts = [];
  const wall = new THREE.BoxGeometry(0.36, 1.65, 5.8);
  wall.translate(0, 0.825, 0);
  parts.push(normalizeForMerge(wall, PALETTE.boundaryWall));

  const coping = new THREE.BoxGeometry(0.46, 0.14, 5.9);
  coping.translate(0, 1.72, 0);
  parts.push(normalizeForMerge(coping, PALETTE.plinth));

  const pillar = new THREE.BoxGeometry(0.56, 1.95, 0.56);
  pillar.translate(0, 0.975, -2.9);
  parts.push(normalizeForMerge(pillar, PALETTE.gatePillar));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

function createGateUnitGeo() {
  const parts = [];
  const pillarL = new THREE.BoxGeometry(0.85, 3.3, 0.85);
  pillarL.translate(-3.8, 1.65, 0);
  parts.push(normalizeForMerge(pillarL, PALETTE.gatePillar));

  const pillarR = new THREE.BoxGeometry(0.85, 3.3, 0.85);
  pillarR.translate(3.8, 1.65, 0);
  parts.push(normalizeForMerge(pillarR, PALETTE.gatePillar));

  const capL = new THREE.BoxGeometry(1.05, 0.24, 1.05);
  capL.translate(-3.8, 3.42, 0);
  parts.push(normalizeForMerge(capL, PALETTE.plinth));

  const capR = new THREE.BoxGeometry(1.05, 0.24, 1.05);
  capR.translate(3.8, 3.42, 0);
  parts.push(normalizeForMerge(capR, PALETTE.plinth));

  // Open gate leaves swung outward on either side so vehicles/player pass freely
  const leafL = new THREE.BoxGeometry(0.1, 1.9, 2.8);
  leafL.translate(-3.35, 1.05, 1.5);
  parts.push(normalizeForMerge(leafL, PALETTE.gateMetal));

  const leafR = new THREE.BoxGeometry(0.1, 1.9, 2.8);
  leafR.translate(3.35, 1.05, 1.5);
  parts.push(normalizeForMerge(leafR, PALETTE.gateMetal));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

function createSignboardGeo() {
  const parts = [];
  const postL = new THREE.CylinderGeometry(0.05, 0.06, 2.4, 6);
  postL.translate(-0.7, 1.2, 0);
  parts.push(normalizeForMerge(postL, PALETTE.signPost));

  const postR = new THREE.CylinderGeometry(0.05, 0.06, 2.4, 6);
  postR.translate(0.7, 1.2, 0);
  parts.push(normalizeForMerge(postR, PALETTE.signPost));

  const board = new THREE.BoxGeometry(1.75, 0.85, 0.1);
  board.translate(0, 2.05, 0.02);
  parts.push(normalizeForMerge(board, PALETTE.signBoard));

  const frame = new THREE.BoxGeometry(1.85, 0.94, 0.06);
  frame.translate(0, 2.05, -0.025);
  parts.push(normalizeForMerge(frame, PALETTE.trim));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

function createGroundWaterTankGeo() {
  const parts = [];
  const legPositions = [
    [-0.85, -0.85],
    [0.85, -0.85],
    [-0.85, 0.85],
    [0.85, 0.85],
  ];
  for (let i = 0; i < legPositions.length; i++) {
    const leg = new THREE.BoxGeometry(0.22, 1.8, 0.22);
    leg.translate(legPositions[i][0], 0.9, legPositions[i][1]);
    parts.push(normalizeForMerge(leg, PALETTE.waterTankStand));
  }
  const deck = new THREE.BoxGeometry(2.2, 0.18, 2.2);
  deck.translate(0, 1.89, 0);
  parts.push(normalizeForMerge(deck, PALETTE.plinth));

  const tank = new THREE.CylinderGeometry(0.95, 0.95, 2.1, 10);
  tank.translate(0, 1.98 + 1.05, 0);
  parts.push(normalizeForMerge(tank, PALETTE.waterTankBody));

  const lid = new THREE.CylinderGeometry(0.45, 0.65, 0.22, 8);
  lid.translate(0, 4.19, 0);
  parts.push(normalizeForMerge(lid, PALETTE.trim));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

function createHedgeGeo() {
  const parts = [];
  const body = new THREE.BoxGeometry(0.85, 0.85, 3.2);
  body.translate(0, 0.425, 0);
  parts.push(normalizeForMerge(body, PALETTE.hedge));

  const crown = new THREE.BoxGeometry(0.72, 0.24, 3.05);
  crown.translate(0, 0.94, 0);
  parts.push(normalizeForMerge(crown, PALETTE.foliage));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

function createParkedBikeGeo() {
  const parts = [];
  const wheelF = new THREE.CylinderGeometry(0.32, 0.32, 0.1, 8);
  wheelF.rotateZ(Math.PI / 2);
  wheelF.translate(0, 0.32, 0.56);
  parts.push(normalizeForMerge(wheelF, 0x202428));

  const wheelB = new THREE.CylinderGeometry(0.32, 0.32, 0.1, 8);
  wheelB.rotateZ(Math.PI / 2);
  wheelB.translate(0, 0.32, -0.56);
  parts.push(normalizeForMerge(wheelB, 0x202428));

  const frame = new THREE.BoxGeometry(0.14, 0.4, 1.15);
  frame.translate(0, 0.66, 0);
  parts.push(normalizeForMerge(frame, PALETTE.bikeFrame));

  const handle = new THREE.BoxGeometry(0.56, 0.08, 0.12);
  handle.translate(0, 0.98, 0.42);
  parts.push(normalizeForMerge(handle, 0x94a3b8));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

function createParkedCarGeo() {
  const parts = [];
  // Chassis tinted white so instanceColor tints car body cleanly
  const chassis = new THREE.BoxGeometry(1.78, 0.64, 4.15);
  chassis.translate(0, 0.52, 0);
  parts.push(normalizeForMerge(chassis, 0xffffff));

  const cabin = new THREE.BoxGeometry(1.56, 0.56, 2.05);
  cabin.translate(0, 1.12, -0.2);
  parts.push(normalizeForMerge(cabin, 0xd8dee4));

  const glass = new THREE.BoxGeometry(1.6, 0.38, 1.85);
  glass.translate(0, 1.12, -0.2);
  parts.push(normalizeForMerge(glass, 0x2c3844));

  const wheels = [
    [-0.84, 1.25],
    [0.84, 1.25],
    [-0.84, -1.25],
    [0.84, -1.25],
  ];
  for (let i = 0; i < wheels.length; i++) {
    const w = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 8);
    w.rotateZ(Math.PI / 2);
    w.translate(wheels[i][0], 0.32, wheels[i][1]);
    parts.push(normalizeForMerge(w, 0x262a2e));
  }

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

function createBinGeo() {
  const geo = new THREE.CylinderGeometry(0.25, 0.2, 0.85, 8);
  geo.translate(0, 0.425, 0);
  return normalizeForMerge(geo, PALETTE.bin);
}

// --- Placement Rule Evaluators ---

function isBlockedForProp(x, z, worldData, checkBuildings = true) {
  const sp = worldData.spawn?.position;
  if (sp && Math.hypot(x - sp[0], z - sp[1]) < 4.5) return true;

  if (checkBuildings) {
    for (let i = 0; i < worldData.buildings.length; i++) {
      const b = worldData.buildings[i];
      if (isPointInOrNearPolygon(x, z, b.footprint, 1.6)) return true;
      if (Array.isArray(b.wings)) {
        for (let w = 0; w < b.wings.length; w++) {
          if (isPointInOrNearPolygon(x, z, b.wings[w].footprint, 1.6)) return true;
        }
      }
    }
  }
  return false;
}

function isOnRoadSurface(x, z, worldData, margin = 0.2) {
  for (let i = 0; i < worldData.roads.length; i++) {
    const r = worldData.roads[i];
    const clearSq = Math.pow(r.width * 0.5 + margin, 2);
    for (let j = 0; j < r.points.length - 1; j++) {
      const a = r.points[j];
      const c = r.points[j + 1];
      if (distSqToSegment(x, z, a[0], a[1], c[0], c[1]) < clearSq) return true;
    }
  }
  return false;
}

function generatePropPlacements(worldData) {
  const cfg = worldData.propsConfig || {};
  const rng = createRng(cfg.seed ?? 424242);

  const placements = {
    lampPost: [],
    bench: [],
    boundaryWall: [],
    gate: [],
    signboard: [],
    waterTank: [],
    hedge: [],
    parkedBike: [],
    parkedCar: [],
    bin: [],
    flagpole: [],
  };

  // 1. Lamp posts along roads & footpaths
  {
    const rule = cfg.lampPost || {};
    const spacing = Math.max(10, Number(rule.spacing) || 28);
    const sideOff = Number(rule.sideOffset) || 0.9;
    const height = Number(rule.height) || 5.2;
    const allowed = rule.allowedZones || ['roadEdge'];

    const lines = [];
    if (allowed.includes('roadEdge')) lines.push(...worldData.roads);
    if (allowed.includes('footpathEdge')) lines.push(...worldData.footpaths);

    for (let lIdx = 0; lIdx < lines.length; lIdx++) {
      const line = lines[lIdx];
      const offset = (line.width || 4) * 0.5 + sideOff;
      const samples = samplePolylineWithDir(line.points, spacing, 0, spacing * 0.35);
      for (let s = 0; s < samples.length; s++) {
        const pt = samples[s];
        const side = s % 2 === 0 ? 1 : -1;
        const x = pt.x + pt.nx * side * offset;
        const z = pt.z + pt.nz * side * offset;
        if (isBlockedForProp(x, z, worldData)) continue;
        // Avoid placing footpath lamps inside road asphalt
        if (isOnRoadSurface(x, z, worldData, 0.35)) continue;

        // Avoid crowding existing lamps
        let tooClose = false;
        for (let k = 0; k < placements.lampPost.length; k++) {
          const other = placements.lampPost[k];
          if ((other.x - x) ** 2 + (other.z - z) ** 2 < 144) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;

        placements.lampPost.push({
          id: `lamp_${placements.lampPost.length}`,
          x: Number(x.toFixed(2)),
          z: Number(z.toFixed(2)),
          height,
          yaw: Math.atan2(-pt.nx * side, -pt.nz * side),
          isLit: false,
          light: null,
        });
      }
    }
  }

  // 2. Benches along footpaths & ground edges
  {
    const rule = cfg.bench || {};
    const spacing = Math.max(10, Number(rule.spacing) || 26);
    const sideOff = Number(rule.sideOffset) || 1.4;
    const allowed = rule.allowedZones || ['footpathEdge', 'groundEdge'];

    if (allowed.includes('footpathEdge')) {
      for (let i = 0; i < worldData.footpaths.length; i++) {
        const fp = worldData.footpaths[i];
        const offset = (fp.width || 2.2) * 0.5 + sideOff;
        const samples = samplePolylineWithDir(fp.points, spacing, 0, 8);
        for (let s = 0; s < samples.length; s++) {
          const pt = samples[s];
          const side = s % 2 === 0 ? 1 : -1;
          const x = pt.x + pt.nx * side * offset;
          const z = pt.z + pt.nz * side * offset;
          if (isBlockedForProp(x, z, worldData) || isOnRoadSurface(x, z, worldData, 0.6)) continue;
          placements.bench.push({
            x,
            z,
            yaw: Math.atan2(-pt.nx * side, -pt.nz * side),
          });
        }
      }
    }

    if (allowed.includes('groundEdge')) {
      for (let gIdx = 0; gIdx < worldData.grounds.length; gIdx++) {
        const poly = worldData.grounds[gIdx].polygon;
        const center = computePolygonCenter(poly);
        for (let e = 0; e < poly.length; e += 2) {
          const a = poly[e];
          const c = poly[(e + 1) % poly.length];
          const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
          if (len < 22) continue;
          const mx = (a[0] + c[0]) * 0.5;
          const mz = (a[1] + c[1]) * 0.5;
          if (isBlockedForProp(mx, mz, worldData) || isOnRoadSurface(mx, mz, worldData, 1.0)) continue;
          placements.bench.push({
            x: mx,
            z: mz,
            yaw: Math.atan2(center.x - mx, center.z - mz),
          });
        }
      }
    }
  }

  // 3. Boundary walls along boundaryLines
  {
    const rule = cfg.boundaryWall || {};
    const spacing = Math.max(4.5, Number(rule.spacing) || 6.0);
    for (let i = 0; i < worldData.boundaryLines.length; i++) {
      const line = worldData.boundaryLines[i];
      const samples = samplePolylineWithDir(line.points, spacing, 0, spacing * 0.5);
      for (let s = 0; s < samples.length; s++) {
        const pt = samples[s];
        // Leave clear gap near gates and road crossings
        let nearGate = false;
        for (let g = 0; g < worldData.gates.length; g++) {
          const gate = worldData.gates[g].position;
          if (Math.hypot(pt.x - gate[0], pt.z - gate[1]) < 6.5) {
            nearGate = true;
            break;
          }
        }
        if (nearGate || isOnRoadSurface(pt.x, pt.z, worldData, 0.5)) continue;
        placements.boundaryWall.push({ x: pt.x, z: pt.z, yaw: pt.yaw });
      }
    }
  }

  // 4. Gates
  for (let i = 0; i < worldData.gates.length; i++) {
    const g = worldData.gates[i];
    placements.gate.push({
      id: g.id,
      label: g.label || 'Gate',
      x: g.position[0],
      z: g.position[1],
      yaw: g.yaw ?? 0,
    });
  }

  // 5. Signboards near gates & major buildings
  {
    const rule = cfg.signboard || {};
    const density = Number(rule.density) ?? 0.85;
    for (let i = 0; i < worldData.gates.length; i++) {
      const g = worldData.gates[i];
      const sx = g.position[0] + 4.8;
      const sz = g.position[1] + 2.5;
      if (!isBlockedForProp(sx, sz, worldData)) {
        placements.signboard.push({ x: sx, z: sz, yaw: (g.yaw ?? 0) + 0.3 });
      }
    }
    for (let i = 0; i < worldData.buildings.length; i++) {
      if (rng() > density) continue;
      const b = worldData.buildings[i];
      if (!['hospital', 'academic', 'hostel'].includes(b.kind)) continue;
      const ring = ensureOutwardRingXZ(b.footprint);
      if (ring.length < 3) continue;
      const a = ring[0];
      const c = ring[1];
      const dx = c[0] - a[0];
      const dz = c[1] - a[1];
      const len = Math.hypot(dx, dz) || 1;
      const nx = dz / len;
      const nz = -dx / len;
      const x = (a[0] + c[0]) * 0.5 + nx * 3.8;
      const z = (a[1] + c[1]) * 0.5 + nz * 3.8;
      if (!isBlockedForProp(x, z, worldData) && !isOnRoadSurface(x, z, worldData, 0.5)) {
        placements.signboard.push({ x, z, yaw: Math.atan2(nx, nz) });
      }
    }
  }

  // 6. Ground-level water tanks near utility & hostel buildings
  {
    const rule = cfg.waterTank || {};
    const density = Number(rule.density) ?? 0.9;
    for (let i = 0; i < worldData.buildings.length; i++) {
      const b = worldData.buildings[i];
      if (b.kind !== 'utility' && b.kind !== 'hostel') continue;
      if (rng() > density) continue;
      const ring = ensureOutwardRingXZ(b.footprint);
      const a = ring[0];
      const c = ring[1];
      const dx = c[0] - a[0];
      const dz = c[1] - a[1];
      const len = Math.hypot(dx, dz) || 1;
      const nx = dz / len;
      const nz = -dx / len;
      const x = (a[0] + c[0]) * 0.5 + nx * 4.5;
      const z = (a[1] + c[1]) * 0.5 + nz * 4.5;
      if (!isBlockedForProp(x, z, worldData) && !isOnRoadSurface(x, z, worldData, 0.5)) {
        placements.waterTank.push({ x, z, yaw: Math.atan2(nx, nz) });
      }
    }
  }

  // 7. Hedges along footpaths & major building fronts
  {
    const rule = cfg.hedge || {};
    const spacing = Math.max(3.5, Number(rule.spacing) || 5.5);
    const sideOff = Number(rule.sideOffset) || 1.2;
    for (let i = 0; i < worldData.footpaths.length; i++) {
      const fp = worldData.footpaths[i];
      const offset = (fp.width || 2.2) * 0.5 + sideOff;
      const samples = samplePolylineWithDir(fp.points, spacing, 0, 3);
      for (let s = 0; s < samples.length; s++) {
        if (s % 3 === 1) continue; // natural openings
        const pt = samples[s];
        const side = 1;
        const x = pt.x + pt.nx * side * offset;
        const z = pt.z + pt.nz * side * offset;
        if (isBlockedForProp(x, z, worldData) || isOnRoadSurface(x, z, worldData, 0.5)) continue;
        placements.hedge.push({ x, z, yaw: pt.yaw });
      }
    }
  }

  // 8. Parked bikes and cars in parking zones
  {
    const carRule = cfg.parkedCar || {};
    const bikeRule = cfg.parkedBike || {};
    const carDensity = Number(carRule.density) ?? 0.75;
    const bikeDensity = Number(bikeRule.density) ?? 0.8;

    for (let pIdx = 0; pIdx < worldData.parkingZones.length; pIdx++) {
      const zone = worldData.parkingZones[pIdx];
      const cosY = Math.cos(zone.yaw || 0);
      const sinY = Math.sin(zone.yaw || 0);
      const halfW = (zone.width || 20) * 0.5;
      const carSpacing = Math.max(3.2, Number(carRule.spacing) || 6.0);
      const bikeSpacing = Math.max(1.8, Number(bikeRule.spacing) || 3.2);

      // Row of parked cars
      for (let u = -halfW + 2.5; u <= halfW - 2.5; u += carSpacing) {
        if (rng() > carDensity) continue;
        const x = zone.center[0] + u * cosY;
        const z = zone.center[1] + u * sinY;
        if (isBlockedForProp(x, z, worldData)) continue;
        const carCols = PALETTE.carColors;
        placements.parkedCar.push({
          x,
          z,
          yaw: (zone.yaw || 0) + Math.PI * 0.5 + (rng() - 0.5) * 0.08,
          color: carCols[Math.floor(rng() * carCols.length)],
        });
      }

      // Row of parked bikes slightly offset
      for (let u = -halfW + 1.5; u <= halfW - 1.5; u += bikeSpacing) {
        if (rng() > bikeDensity) continue;
        const v = (zone.depth || 7) * 0.45;
        const x = zone.center[0] + u * cosY - v * sinY;
        const z = zone.center[1] + u * sinY + v * cosY;
        if (isBlockedForProp(x, z, worldData)) continue;
        placements.parkedBike.push({
          x,
          z,
          yaw: (zone.yaw || 0) + (rng() - 0.5) * 0.25,
        });
      }
    }
  }

  // 9. Bins along footpaths & gates
  {
    const rule = cfg.bin || {};
    const spacing = Math.max(15, Number(rule.spacing) || 45);
    const sideOff = Number(rule.sideOffset) || 1.3;
    for (let i = 0; i < worldData.footpaths.length; i++) {
      const fp = worldData.footpaths[i];
      const offset = (fp.width || 2.2) * 0.5 + sideOff;
      const samples = samplePolylineWithDir(fp.points, spacing, 0, 5);
      for (let s = 0; s < samples.length; s++) {
        const pt = samples[s];
        const x = pt.x - pt.nx * offset;
        const z = pt.z - pt.nz * offset;
        if (isBlockedForProp(x, z, worldData) || isOnRoadSurface(x, z, worldData, 0.5)) continue;
        placements.bin.push({ x, z, yaw: 0 });
      }
    }
  }

  // 10. Flagpole in Engineering / Central courtyard
  {
    const fx = -156;
    const fz = -1;
    if (!isBlockedForProp(fx, fz, worldData)) {
      placements.flagpole.push({ x: fx, z: fz, height: 10.5 });
    }
  }

  return placements;
}

export function createPropsManager(worldData, scene, RAPIER, physicsWorld) {
  const disposables = [];
  const trackedMaterials = [];
  const labelTargets = [];
  const fastTravelTargets = [];

  const placements = generatePropPlacements(worldData);
  const scalableMeshes = []; // { mesh, maxCount, minKeep }
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  const sharedPropMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.12,
  });
  disposables.push(sharedPropMat);
  trackedMaterials.push(sharedPropMat);

  // Helper to create vertex-colored InstancedMesh
  function buildInstancedProp(list, geo, mat, name, minKeep = 1, colorFn = null) {
    if (!list || list.length === 0) {
      geo.dispose();
      return null;
    }
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = true;

    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      dummy.position.set(item.x, item.y ?? 0, item.z);
      dummy.rotation.set(0, item.yaw ?? 0, 0);
      dummy.scale.set(item.sx ?? 1, item.sy ?? 1, item.sz ?? 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (colorFn) {
        colorFn(item, i, color);
        mesh.setColorAt(i, color);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();

    scene.add(mesh);
    disposables.push(geo);
    scalableMeshes.push({ mesh, maxCount: list.length, minKeep });
    return mesh;
  }

  const sharedVertexMat = () => sharedPropMat;

  // 1. Lamp posts (poles + heads; able to host an off-by-default PointLight for story use)
  const lamps = placements.lampPost;
  let lampHeadMat = null;
  let lampHeadsMesh = null;

  if (lamps.length > 0) {
    const poleGeo = createLampPoleGeo();
    const poleMesh = new THREE.InstancedMesh(poleGeo, sharedPropMat, lamps.length);
    poleMesh.name = 'prop_lamp_poles';

    const headGeo = createLampHeadGeo();
    lampHeadMat = new THREE.MeshStandardMaterial({
      color: PALETTE.lampHeadOff,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.4,
      metalness: 0.2,
    });
    lampHeadsMesh = new THREE.InstancedMesh(headGeo, lampHeadMat, lamps.length);
    lampHeadsMesh.name = 'prop_lamp_heads';

    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i];
      dummy.position.set(l.x, 0, l.z);
      dummy.rotation.set(0, l.yaw, 0);
      dummy.scale.set(1, l.height, 1);
      dummy.updateMatrix();
      poleMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(l.x, l.height, l.z);
      dummy.rotation.set(0, l.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lampHeadsMesh.setMatrixAt(i, dummy.matrix);

      color.setHex(0xffffff);
      lampHeadsMesh.setColorAt(i, color);
    }
    poleMesh.instanceMatrix.needsUpdate = true;
    poleMesh.computeBoundingSphere();
    lampHeadsMesh.instanceMatrix.needsUpdate = true;
    if (lampHeadsMesh.instanceColor) lampHeadsMesh.instanceColor.needsUpdate = true;
    lampHeadsMesh.computeBoundingSphere();

    scene.add(poleMesh);
    scene.add(lampHeadsMesh);
    disposables.push(poleGeo, headGeo, lampHeadMat);
    trackedMaterials.push(lampHeadMat);
    scalableMeshes.push({ mesh: poleMesh, maxCount: lamps.length, minKeep: lamps.length });
    scalableMeshes.push({ mesh: lampHeadsMesh, maxCount: lamps.length, minKeep: lamps.length });
  }

  /**
   * Toggle a real PointLight attached to a specific lamp post (all lights OFF by default).
   * Intended for future story triggers / generator restoration.
   */
  function setLampLit(idOrIndex, enabled, options = {}) {
    const idx =
      typeof idOrIndex === 'number'
        ? idOrIndex
        : lamps.findIndex((l) => l.id === idOrIndex);
    if (idx < 0 || idx >= lamps.length) return false;

    const lamp = lamps[idx];
    const next = Boolean(enabled);
    lamp.isLit = next;

    if (next) {
      if (!lamp.light) {
        const pt = new THREE.PointLight(
          options.color ?? 0xffcf88,
          options.intensity ?? 18,
          options.distance ?? 24,
          1.7,
        );
        pt.position.set(
          lamp.x + Math.sin(lamp.yaw) * 0.62,
          lamp.height - 0.15,
          lamp.z + Math.cos(lamp.yaw) * 0.62,
        );
        pt.castShadow = false;
        scene.add(pt);
        lamp.light = pt;
      }
      lamp.light.visible = true;
    } else if (lamp.light) {
      lamp.light.visible = false;
    }
    return lamp.isLit;
  }

  // 2. Benches
  buildInstancedProp(placements.bench, createBenchGeo(), sharedVertexMat(), 'prop_benches', 2);

  // 3. Boundary walls (keep full count for perimeter integrity + Rapier static colliders)
  if (placements.boundaryWall.length > 0) {
    buildInstancedProp(
      placements.boundaryWall,
      createBoundaryWallSegmentGeo(),
      sharedVertexMat(),
      'prop_boundary_walls',
      placements.boundaryWall.length,
    );
    if (RAPIER && physicsWorld) {
      for (let i = 0; i < placements.boundaryWall.length; i++) {
        const w = placements.boundaryWall[i];
        const body = physicsWorld.createRigidBody(
          RAPIER.RigidBodyDesc.fixed()
            .setTranslation(w.x, 0.9, w.z)
            .setRotation({ x: 0, y: Math.sin(w.yaw * 0.5), z: 0, w: Math.cos(w.yaw * 0.5) }),
        );
        physicsWorld.createCollider(RAPIER.ColliderDesc.cuboid(0.22, 0.9, 2.9), body);
      }
    }
  }

  // 4. Gates + labels + fastTravelTargets
  if (placements.gate.length > 0) {
    buildInstancedProp(
      placements.gate,
      createGateUnitGeo(),
      sharedVertexMat(),
      'prop_gates',
      placements.gate.length,
    );
    for (let i = 0; i < placements.gate.length; i++) {
      const g = placements.gate[i];
      labelTargets.push({
        id: g.id,
        label: g.label,
        x: g.x,
        y: 4.1,
        z: g.z,
        isGate: true,
      });
      fastTravelTargets.push({
        id: g.id,
        label: g.label,
        category: 'Gate',
        x: g.x - 4.5,
        z: g.z + 4.5,
        yaw: 0,
      });
    }
  }

  // 5. Signboards
  buildInstancedProp(placements.signboard, createSignboardGeo(), sharedVertexMat(), 'prop_signboards', 2);

  // 6. Ground water tanks
  buildInstancedProp(placements.waterTank, createGroundWaterTankGeo(), sharedVertexMat(), 'prop_water_tanks', 1);

  // 7. Hedges
  buildInstancedProp(placements.hedge, createHedgeGeo(), sharedVertexMat(), 'prop_hedges', 4);

  // 8. Parked bikes
  buildInstancedProp(placements.parkedBike, createParkedBikeGeo(), sharedVertexMat(), 'prop_parked_bikes', 2);

  // 9. Parked cars (with per-instance colour variation from PALETTE.carColors)
  buildInstancedProp(
    placements.parkedCar,
    createParkedCarGeo(),
    sharedVertexMat(),
    'prop_parked_cars',
    2,
    (item, _idx, outColor) => {
      outColor.setHex(item.color);
    },
  );

  // 10. Bins
  buildInstancedProp(placements.bin, createBinGeo(), sharedVertexMat(), 'prop_bins', 1);

  // 11. Flagpole
  if (placements.flagpole.length > 0) {
    const f = placements.flagpole[0];
    const parts = [];
    const pole = new THREE.CylinderGeometry(0.06, 0.12, f.height, 8);
    pole.translate(0, f.height * 0.5, 0);
    parts.push(normalizeForMerge(pole, PALETTE.flagpole));

    const flag = new THREE.BoxGeometry(2.0, 1.15, 0.06);
    flag.translate(1.0, f.height - 0.7, 0);
    parts.push(normalizeForMerge(flag, PALETTE.flag));

    const fpGeo = mergeGeometries(parts, false);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();

    buildInstancedProp(placements.flagpole, fpGeo, sharedVertexMat(), 'prop_flagpoles', 1);
  }

  function setQuality(propDensity) {
    const d = Math.max(0.1, Math.min(1.0, propDensity));
    for (let i = 0; i < scalableMeshes.length; i++) {
      const entry = scalableMeshes[i];
      entry.mesh.count = Math.min(
        entry.maxCount,
        Math.max(entry.minKeep, Math.ceil(entry.maxCount * d)),
      );
    }
  }

  function dispose() {
    for (let i = 0; i < lamps.length; i++) {
      if (lamps[i].light) {
        scene.remove(lamps[i].light);
        lamps[i].light.dispose();
        lamps[i].light = null;
      }
    }
    for (let i = 0; i < disposables.length; i++) {
      disposables[i].dispose();
    }
  }

  return {
    lamps,
    lampHeadMat,
    setLampLit,
    setQuality,
    labelTargets,
    fastTravelTargets,
    trackedMaterials,
    dispose,
  };
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE } from './config.js';
import { normalizeForMerge } from './geometryUtils.js';

/**
 * Bakes subtle vertical ambient occlusion into merged tree vertex colors (0 runtime cost).
 */
function bakeTreeVertexAO(geometry, minY = 0, maxY = 11.5, baseShade = 0.58) {
  const pos = geometry.attributes.position;
  const col = geometry.attributes.color;
  const norm = geometry.attributes.normal;
  if (!pos || !col) return geometry;

  const span = Math.max(0.1, maxY - minY);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const hT = THREE.MathUtils.clamp((y - minY) / span, 0, 1);
    const ny = norm ? norm.getY(i) : 0;
    const underside = ny < -0.15 ? 0.84 : 1.0;
    const shade = THREE.MathUtils.lerp(baseShade, 1.06, Math.pow(hT, 0.72)) * underside;
    col.setXYZ(
      i,
      Math.min(1, col.getX(i) * shade),
      Math.min(1, col.getY(i) * shade),
      Math.min(1, col.getZ(i) * shade),
    );
  }
  col.needsUpdate = true;
  return geometry;
}

function buildTrunkSegment(rBottom, rTop, height, radialSegments = 6) {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, height, radialSegments);
  geo.translate(0, height * 0.5, 0);
  return normalizeForMerge(geo, PALETTE.trunk);
}

/**
 * Build 4 species x 2 variants (8 total low-poly stylised tree geometries, 8-15 m real height).
 * Shared once across all chunks and disposed on world teardown.
 */
function createTreeVariantGeometries() {
  const variants = new Map();
  const baseFoliage = PALETTE.foliage;

  // 1. BROAD CANOPY
  {
    const parts = [];
    parts.push(buildTrunkSegment(0.56, 0.34, 4.6, 7));

    const limb1 = new THREE.CylinderGeometry(0.16, 0.24, 3.0, 5);
    limb1.rotateZ(0.48);
    limb1.translate(-0.9, 4.8, 0.2);
    parts.push(normalizeForMerge(limb1, PALETTE.trunk));

    const limb2 = new THREE.CylinderGeometry(0.15, 0.23, 2.8, 5);
    limb2.rotateZ(-0.44);
    limb2.rotateY(0.6);
    limb2.translate(0.95, 4.7, -0.25);
    parts.push(normalizeForMerge(limb2, PALETTE.trunk));

    const cMain = new THREE.DodecahedronGeometry(3.4, 0);
    cMain.scale(1.25, 0.72, 1.2);
    cMain.translate(0, 7.6, 0);
    parts.push(normalizeForMerge(cMain, baseFoliage));

    const cLeft = new THREE.DodecahedronGeometry(2.5, 0);
    cLeft.scale(1.15, 0.68, 1.1);
    cLeft.translate(-2.2, 6.6, 0.7);
    parts.push(normalizeForMerge(cLeft, baseFoliage));

    const cRight = new THREE.DodecahedronGeometry(2.4, 0);
    cRight.scale(1.15, 0.7, 1.1);
    cRight.translate(2.1, 6.4, -0.8);
    parts.push(normalizeForMerge(cRight, baseFoliage));

    const merged = bakeTreeVertexAO(mergeGeometries(parts, false), 0, 10.2, 0.56);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    variants.set('broad_0', merged);
  }
  {
    const parts = [];
    parts.push(buildTrunkSegment(0.52, 0.32, 5.0, 7));

    const tier1 = new THREE.CylinderGeometry(3.6, 4.3, 2.4, 8);
    tier1.translate(0, 6.7, 0);
    parts.push(normalizeForMerge(tier1, baseFoliage));

    const tier2 = new THREE.CylinderGeometry(2.1, 3.5, 2.1, 8);
    tier2.translate(0, 8.7, 0);
    parts.push(normalizeForMerge(tier2, baseFoliage));

    const topCap = new THREE.DodecahedronGeometry(1.9, 0);
    topCap.scale(1.2, 0.58, 1.2);
    topCap.translate(0, 9.8, 0);
    parts.push(normalizeForMerge(topCap, baseFoliage));

    const merged = bakeTreeVertexAO(mergeGeometries(parts, false), 0, 11.0, 0.56);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    variants.set('broad_1', merged);
  }

  // 2. TALL SLIM
  {
    const parts = [];
    parts.push(buildTrunkSegment(0.42, 0.22, 4.2, 6));

    const c1 = new THREE.ConeGeometry(2.1, 4.8, 7);
    c1.translate(0, 5.6, 0);
    parts.push(normalizeForMerge(c1, baseFoliage));

    const c2 = new THREE.ConeGeometry(1.75, 4.4, 7);
    c2.translate(0, 8.2, 0);
    parts.push(normalizeForMerge(c2, baseFoliage));

    const c3 = new THREE.ConeGeometry(1.25, 3.8, 7);
    c3.translate(0, 10.9, 0);
    parts.push(normalizeForMerge(c3, baseFoliage));

    const merged = bakeTreeVertexAO(mergeGeometries(parts, false), 0, 12.8, 0.55);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    variants.set('tall_0', merged);
  }
  {
    const parts = [];
    parts.push(buildTrunkSegment(0.38, 0.2, 4.0, 6));

    const spindle = new THREE.IcosahedronGeometry(1.85, 0);
    spindle.scale(0.95, 2.75, 0.95);
    spindle.translate(0, 8.6, 0);
    parts.push(normalizeForMerge(spindle, baseFoliage));

    const tip = new THREE.ConeGeometry(1.0, 2.8, 6);
    tip.translate(0, 12.6, 0);
    parts.push(normalizeForMerge(tip, baseFoliage));

    const merged = bakeTreeVertexAO(mergeGeometries(parts, false), 0, 14.0, 0.55);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    variants.set('tall_1', merged);
  }

  // 3. ROUND CANOPY
  {
    const parts = [];
    parts.push(buildTrunkSegment(0.45, 0.28, 4.1, 7));

    const mainCrown = new THREE.DodecahedronGeometry(3.0, 0);
    mainCrown.scale(1.02, 0.95, 1.02);
    mainCrown.translate(0, 7.1, 0);
    parts.push(normalizeForMerge(mainCrown, baseFoliage));

    const sideLobe = new THREE.DodecahedronGeometry(1.85, 0);
    sideLobe.translate(1.5, 6.1, 0.8);
    parts.push(normalizeForMerge(sideLobe, baseFoliage));

    const merged = bakeTreeVertexAO(mergeGeometries(parts, false), 0, 10.2, 0.56);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    variants.set('round_0', merged);
  }
  {
    const parts = [];
    parts.push(buildTrunkSegment(0.44, 0.27, 4.3, 7));

    const lobeA = new THREE.IcosahedronGeometry(2.6, 0);
    lobeA.scale(1.05, 0.92, 1.05);
    lobeA.translate(-0.75, 6.9, 0.2);
    parts.push(normalizeForMerge(lobeA, baseFoliage));

    const lobeB = new THREE.DodecahedronGeometry(2.25, 0);
    lobeB.translate(1.05, 7.4, -0.45);
    parts.push(normalizeForMerge(lobeB, baseFoliage));

    const merged = bakeTreeVertexAO(mergeGeometries(parts, false), 0, 10.0, 0.56);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    variants.set('round_1', merged);
  }

  // 4. PALM
  {
    const parts = [];
    const segs = [
      { rB: 0.36, rT: 0.31, h: 3.4, x: 0, y: 0, tilt: 0.04 },
      { rB: 0.31, rT: 0.26, h: 3.4, x: 0.14, y: 3.3, tilt: 0.08 },
      { rB: 0.26, rT: 0.21, h: 3.4, x: 0.4, y: 6.55, tilt: 0.1 },
    ];
    for (let s = 0; s < segs.length; s++) {
      const seg = segs[s];
      const g = new THREE.CylinderGeometry(seg.rT, seg.rB, seg.h, 6);
      g.translate(0, seg.h * 0.5, 0);
      g.rotateZ(-seg.tilt);
      g.translate(seg.x, seg.y, 0);
      parts.push(normalizeForMerge(g, PALETTE.trunk));
    }

    const crownX = 0.72;
    const crownY = 9.85;
    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2;
      const frond = new THREE.BoxGeometry(0.92, 0.12, 3.6);
      frond.translate(0, 0, 1.7);
      frond.rotateX(0.32);
      frond.rotateY(ang);
      frond.translate(crownX, crownY, 0);
      parts.push(normalizeForMerge(frond, baseFoliage));
    }
    const tuft = new THREE.DodecahedronGeometry(0.75, 0);
    tuft.translate(crownX, crownY + 0.3, 0);
    parts.push(normalizeForMerge(tuft, baseFoliage));

    const merged = bakeTreeVertexAO(mergeGeometries(parts, false), 0, 10.8, 0.6);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    variants.set('palm_0', merged);
  }
  {
    const parts = [];
    const seg1 = new THREE.CylinderGeometry(0.3, 0.38, 5.6, 6);
    seg1.translate(0, 2.8, 0);
    parts.push(normalizeForMerge(seg1, PALETTE.trunk));

    const seg2 = new THREE.CylinderGeometry(0.21, 0.3, 5.6, 6);
    seg2.translate(0, 2.8, 0);
    seg2.rotateZ(-0.07);
    seg2.translate(0, 5.5, 0);
    parts.push(normalizeForMerge(seg2, PALETTE.trunk));

    const crownX = 0.38;
    const crownY = 11.0;
    for (let f = 0; f < 7; f++) {
      const ang = (f / 7) * Math.PI * 2;
      const droop = f % 2 === 0 ? 0.22 : 0.48;
      const frond = new THREE.BoxGeometry(0.85, 0.12, 3.9);
      frond.translate(0, 0, 1.85);
      frond.rotateX(droop);
      frond.rotateY(ang);
      frond.translate(crownX, crownY, 0);
      parts.push(normalizeForMerge(frond, baseFoliage));
    }
    const spire = new THREE.ConeGeometry(0.45, 1.6, 5);
    spire.translate(crownX, crownY + 0.75, 0);
    parts.push(normalizeForMerge(spire, baseFoliage));

    const merged = bakeTreeVertexAO(mergeGeometries(parts, false), 0, 12.6, 0.6);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    variants.set('palm_1', merged);
  }

  return variants;
}

export function createTreeSharedResources() {
  const variantGeos = createTreeVariantGeometries();
  const treeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });

  function dispose() {
    variantGeos.forEach((geo) => geo.dispose());
    treeMat.dispose();
  }

  return {
    variantGeos,
    treeMat,
    trackedMaterials: [treeMat],
    dispose,
  };
}

/**
 * Build instanced (and optional GLB-backed) trees for a single chunk.
 */
export function buildChunkTrees(
  chunkId,
  treesInChunk,
  shared,
  assetLoader,
  densityMultiplier,
  parentGroup,
) {
  const meshes = [];
  const modelHandles = [];

  if (!treesInChunk || treesInChunk.length === 0) {
    return {
      updateDensity() {},
      dispose() {},
    };
  }

  const byVariant = new Map();
  for (let i = 0; i < treesInChunk.length; i++) {
    const t = treesInChunk[i];
    if (t.model && assetLoader) {
      if (t.priority <= densityMultiplier) {
        modelHandles.push(
          assetLoader.attachModel(
            t.model,
            parentGroup,
            {
              position: t.position,
              rotation: t.rotation,
              scale: t.scale,
            },
            {
              name: `tree_model_${t.id}`,
              castShadow: true,
              receiveShadow: true,
              fallbackSize: [3, 9, 3],
              fallbackColor: PALETTE.foliage,
            },
          ),
        );
      }
      continue;
    }

    const key = shared.variantGeos.has(t.variant) ? t.variant : 'broad_0';
    if (!byVariant.has(key)) byVariant.set(key, []);
    byVariant.get(key).push(t);
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const scalableBatches = [];

  byVariant.forEach((list, variantKey) => {
    const geo = shared.variantGeos.get(variantKey);
    if (!geo || list.length === 0) return;

    list.sort((a, b) => a.priority - b.priority);

    const mesh = new THREE.InstancedMesh(geo, shared.treeMat, list.length);
    mesh.name = `chunk_${chunkId}_trees_${variantKey}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;

    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      dummy.position.set(t.position[0], t.position[1] || 0, t.position[2]);
      dummy.rotation.set(t.rotation[0] || 0, t.rotation[1] || 0, t.rotation[2] || 0);
      dummy.scale.set(t.scale[0] || 1, t.scale[1] || 1, t.scale[2] || 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      color.setRGB(t.tint[0] ?? 0.9, t.tint[1] ?? 0.95, t.tint[2] ?? 0.85);
      mesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();

    let visibleCount = 0;
    for (let i = 0; i < list.length; i++) {
      if (list[i].priority <= densityMultiplier) visibleCount++;
    }
    mesh.count = visibleCount;

    parentGroup.add(mesh);
    meshes.push(mesh);
    scalableBatches.push({ mesh, list });
  });

  function updateDensity(nextDensity) {
    for (let b = 0; b < scalableBatches.length; b++) {
      const batch = scalableBatches[b];
      let count = 0;
      for (let i = 0; i < batch.list.length; i++) {
        if (batch.list[i].priority <= nextDensity) count++;
      }
      batch.mesh.count = count;
    }
  }

  function dispose() {
    for (let i = 0; i < modelHandles.length; i++) {
      modelHandles[i].dispose();
    }
    for (let i = 0; i < meshes.length; i++) {
      meshes[i].dispose();
    }
    meshes.length = 0;
  }

  return {
    updateDensity,
    dispose,
  };
}

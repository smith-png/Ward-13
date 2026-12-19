import * as THREE from 'three';

const FOG_COLOR = 0x0d1522;
const INITIAL_FOG_DENSITY = 0.11;
const AREA_HALF = 94;
const PATH_WIDTH = 5.5;
const PATH_ANGLE = 0.28; // Slight diagonal crossing the map

function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function createGroundNoiseTexture(maxAnisotropy) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Dark grey-green base with crisp grain visible under flashlight
  ctx.fillStyle = '#222d25';
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  const rng = createRng(42);

  for (let i = 0; i < data.length; i += 4) {
    const n = (rng() - 0.5) * 24;
    const coarse = rng() > 0.88 ? (rng() - 0.5) * 20 : 0;
    const delta = n + coarse;
    data[i] = THREE.MathUtils.clamp(34 + delta * 0.85, 16, 62);     // R
    data[i + 1] = THREE.MathUtils.clamp(46 + delta * 1.05, 22, 78); // G
    data[i + 2] = THREE.MathUtils.clamp(37 + delta * 0.85, 18, 62); // B
    data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(64, 64);
  texture.anisotropy = Math.min(4, maxAnisotropy);
  return texture;
}

function createDirtPathTexture(maxAnisotropy) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Muted earth/dirt tone distinct under flashlight without glowing in distance
  ctx.fillStyle = '#4e4235';
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  const rng = createRng(99);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const u = x / size;
      // Softly blend edges toward ground tone
      const edgeDist = Math.abs(u - 0.5) * 2;
      const edgeShade = 1 - Math.pow(edgeDist, 3) * 0.35;
      const n = (rng() - 0.5) * 24;

      data[idx] = THREE.MathUtils.clamp((78 + n) * edgeShade, 28, 110);
      data[idx + 1] = THREE.MathUtils.clamp((66 + n * 0.9) * edgeShade, 24, 94);
      data[idx + 2] = THREE.MathUtils.clamp((53 + n * 0.75) * edgeShade, 20, 78);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 48);
  texture.anisotropy = Math.min(4, maxAnisotropy);
  return texture;
}

export function createWorld(scene, renderer) {
  // Match background and fog exactly so distant objects and horizon blend seamlessly
  scene.background = new THREE.Color(FOG_COLOR);
  scene.fog = new THREE.FogExp2(FOG_COLOR, INITIAL_FOG_DENSITY);

  // Very faint ambient/moonlight so buildings & trees stay dark until lit by flashlight or lamps
  const hemiLight = new THREE.HemisphereLight(0x162236, 0x0b1014, 0.16);
  scene.add(hemiLight);

  const groundFillLight = new THREE.AmbientLight(0x141d18, 0.14);
  scene.add(groundFillLight);

  const moonLight = new THREE.DirectionalLight(0x6c88b8, 0.12);
  moonLight.position.set(42, 68, -36);
  moonLight.castShadow = false;
  scene.add(moonLight);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Large flat ground extending well past fog horizon
  const groundTexture = createGroundNoiseTexture(maxAniso);
  const groundGeo = new THREE.PlaneGeometry(320, 320);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: groundTexture,
    roughness: 0.88,
    metalness: 0.04,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  groundMesh.castShadow = false;
  scene.add(groundMesh);

  // Lighter dirt path crossing the map (offset on Y + polygonOffset to prevent Z-fighting)
  const pathTexture = createDirtPathTexture(maxAniso);
  const pathGeo = new THREE.PlaneGeometry(PATH_WIDTH, 320);
  pathGeo.rotateX(-Math.PI / 2);
  pathGeo.rotateY(PATH_ANGLE);
  const pathMat = new THREE.MeshStandardMaterial({
    map: pathTexture,
    roughness: 0.96,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const pathMesh = new THREE.Mesh(pathGeo, pathMat);
  pathMesh.position.y = 0.02;
  pathMesh.receiveShadow = true;
  pathMesh.castShadow = false;
  scene.add(pathMesh);

  const cosPath = Math.cos(PATH_ANGLE);
  const sinPath = Math.sin(PATH_ANGLE);

  function distanceToPath(x, z) {
    // Path line passes through origin along (sinPath, cosPath)
    return Math.abs(x * cosPath - z * sinPath);
  }

  const colliders = [];
  const rng = createRng(1337);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  const placedCenters = [{ x: 0, z: 0, r: 7.5 }];

  function pickFreeSpot(radius, minDistFromOrigin = 8, maxDistFromOrigin = AREA_HALF) {
    for (let attempt = 0; attempt < 90; attempt++) {
      const x = (rng() * 2 - 1) * AREA_HALF;
      const z = (rng() * 2 - 1) * AREA_HALF;
      const originDistSq = x * x + z * z;
      if (
        originDistSq < minDistFromOrigin * minDistFromOrigin ||
        originDistSq > maxDistFromOrigin * maxDistFromOrigin
      ) {
        continue;
      }

      // Keep the dirt path clear
      if (distanceToPath(x, z) < PATH_WIDTH * 0.5 + radius + 1.0) {
        continue;
      }

      let blocked = false;
      for (let i = 0; i < placedCenters.length; i++) {
        const p = placedCenters[i];
        const minGap = p.r + radius + 1.5;
        const dx = x - p.x;
        const dz = z - p.z;
        if (dx * dx + dz * dz < minGap * minGap) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        placedCenters.push({ x, z, r: radius });
        return { x, z };
      }
    }
    return {
      x: (rng() * 2 - 1) * AREA_HALF,
      z: (rng() * 2 - 1) * AREA_HALF,
    };
  }

  // 1. Buildings: 20 instanced boxes
  const buildingCount = 20;
  const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
  const buildingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.08,
  });
  const buildings = new THREE.InstancedMesh(
    buildingGeo,
    buildingMat,
    buildingCount,
  );
  buildings.castShadow = true;
  buildings.receiveShadow = true;

  for (let i = 0; i < buildingCount; i++) {
    const w = 3.5 + rng() * 5.0;
    const d = 3.5 + rng() * 5.0;
    const h = 5.0 + rng() * 11.0;
    const radius = Math.hypot(w, d) * 0.5;
    const spot = pickFreeSpot(radius, 11, AREA_HALF);

    dummy.position.set(spot.x, h * 0.5, spot.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    buildings.setMatrixAt(i, dummy.matrix);

    const shade = 0.045 + rng() * 0.035;
    color.setRGB(shade * 0.85, shade * 0.95, shade * 1.15);
    buildings.setColorAt(i, color);

    colliders.push({
      minX: spot.x - w * 0.5,
      maxX: spot.x + w * 0.5,
      minZ: spot.z - d * 0.5,
      maxZ: spot.z + d * 0.5,
    });
  }
  buildings.instanceMatrix.needsUpdate = true;
  if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true;
  buildings.computeBoundingSphere();
  scene.add(buildings);

  // 2. Trees: 32 instanced low-poly cones + trunks
  const treeCount = 32;
  const coneGeo = new THREE.ConeGeometry(1, 1, 7);
  const coneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.02,
  });
  const treeCones = new THREE.InstancedMesh(coneGeo, coneMat, treeCount);
  treeCones.castShadow = true;
  treeCones.receiveShadow = true;

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 1, 6);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x16100c,
    roughness: 0.95,
    metalness: 0.02,
  });
  const treeTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  treeTrunks.castShadow = true;
  treeTrunks.receiveShadow = true;

  for (let i = 0; i < treeCount; i++) {
    const coneRadius = 1.3 + rng() * 1.1;
    const coneHeight = 3.8 + rng() * 3.0;
    const trunkHeight = 1.1 + rng() * 0.7;
    const spot = pickFreeSpot(coneRadius, 8, AREA_HALF);

    dummy.position.set(spot.x, trunkHeight + coneHeight * 0.5 - 0.15, spot.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(coneRadius, coneHeight, coneRadius);
    dummy.updateMatrix();
    treeCones.setMatrixAt(i, dummy.matrix);

    const g = 0.045 + rng() * 0.035;
    color.setRGB(g * 0.45, g * 0.95, g * 0.55);
    treeCones.setColorAt(i, color);

    dummy.position.set(spot.x, trunkHeight * 0.5, spot.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, trunkHeight, 1);
    dummy.updateMatrix();
    treeTrunks.setMatrixAt(i, dummy.matrix);

    const trunkBoxHalf = 0.38;
    colliders.push({
      minX: spot.x - trunkBoxHalf,
      maxX: spot.x + trunkBoxHalf,
      minZ: spot.z - trunkBoxHalf,
      maxZ: spot.z + trunkBoxHalf,
    });
  }
  treeCones.instanceMatrix.needsUpdate = true;
  if (treeCones.instanceColor) treeCones.instanceColor.needsUpdate = true;
  treeCones.computeBoundingSphere();
  treeTrunks.instanceMatrix.needsUpdate = true;
  treeTrunks.computeBoundingSphere();
  scene.add(treeCones);
  scene.add(treeTrunks);

  // 3. Lamp posts: 8 instanced cylinders (4 with faint flickering PointLights)
  const lampCount = 8;
  const poleHeight = 4.6;
  const poleGeo = new THREE.CylinderGeometry(0.09, 0.14, poleHeight, 8);
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x262c3a,
    roughness: 0.6,
    metalness: 0.6,
  });
  const lampPoles = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
  lampPoles.castShadow = true;
  lampPoles.receiveShadow = true;

  const headGeo = new THREE.CylinderGeometry(0.24, 0.16, 0.32, 8);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lampHeads = new THREE.InstancedMesh(headGeo, headMat, lampCount);

  const flickerLights = [];
  const litQuadrants = [
    { minX: 8, maxX: 28, minZ: -28, maxZ: -8 },
    { minX: -28, maxX: -8, minZ: -28, maxZ: -8 },
    { minX: 10, maxX: 35, minZ: 10, maxZ: 35 },
    { minX: -35, maxX: -10, minZ: 10, maxZ: 35 },
  ];

  for (let i = 0; i < lampCount; i++) {
    let spot;
    if (i < 4) {
      const q = litQuadrants[i];
      let chosen = null;
      for (let attempt = 0; attempt < 40; attempt++) {
        const x = q.minX + rng() * (q.maxX - q.minX);
        const z = q.minZ + rng() * (q.maxZ - q.minZ);
        if (distanceToPath(x, z) < PATH_WIDTH * 0.5 + 1.2) continue;
        let blocked = false;
        for (let j = 0; j < placedCenters.length; j++) {
          const p = placedCenters[j];
          const minGap = p.r + 2.0;
          if ((x - p.x) ** 2 + (z - p.z) ** 2 < minGap * minGap) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          chosen = { x, z };
          placedCenters.push({ x, z, r: 1.5 });
          break;
        }
      }
      spot = chosen || pickFreeSpot(1.5, 10, 45);
    } else {
      spot = pickFreeSpot(1.5, 20, AREA_HALF);
    }

    dummy.position.set(spot.x, poleHeight * 0.5, spot.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPoles.setMatrixAt(i, dummy.matrix);

    dummy.position.set(spot.x, poleHeight + 0.12, spot.z);
    dummy.updateMatrix();
    lampHeads.setMatrixAt(i, dummy.matrix);

    const isLit = i < 4;
    if (isLit) {
      color.setHex(0xffc988);
      const pointLight = new THREE.PointLight(0xffb468, 2.2, 22, 2);
      pointLight.position.set(spot.x, poleHeight - 0.1, spot.z);
      pointLight.castShadow = false;
      scene.add(pointLight);
      flickerLights.push({
        light: pointLight,
        baseIntensity: 2.2,
        phase: rng() * Math.PI * 2,
        freqA: 5.5 + rng() * 4.5,
        freqB: 13.0 + rng() * 7.0,
      });
    } else {
      color.setHex(0x1b2130);
    }
    lampHeads.setColorAt(i, color);

    colliders.push({
      minX: spot.x - 0.3,
      maxX: spot.x + 0.3,
      minZ: spot.z - 0.3,
      maxZ: spot.z + 0.3,
    });
  }

  lampPoles.instanceMatrix.needsUpdate = true;
  lampPoles.computeBoundingSphere();
  lampHeads.instanceMatrix.needsUpdate = true;
  if (lampHeads.instanceColor) lampHeads.instanceColor.needsUpdate = true;
  lampHeads.computeBoundingSphere();
  scene.add(lampPoles);
  scene.add(lampHeads);

  function setFogDensity(nextDensity) {
    const clamped = THREE.MathUtils.clamp(nextDensity, 0.005, 0.25);
    scene.fog.density = Number(clamped.toFixed(3));
    return scene.fog.density;
  }

  function getFogDensity() {
    return scene.fog.density;
  }

  function update(elapsed) {
    for (let i = 0; i < flickerLights.length; i++) {
      const item = flickerLights[i];
      const wave =
        0.84 +
        0.09 * Math.sin(elapsed * item.freqA + item.phase) +
        0.07 * Math.sin(elapsed * item.freqB + item.phase * 1.7);
      item.light.intensity = item.baseIntensity * wave;
    }
  }

  function markMaterialsNeedsUpdate() {
    groundMat.needsUpdate = true;
    pathMat.needsUpdate = true;
    buildingMat.needsUpdate = true;
    coneMat.needsUpdate = true;
    trunkMat.needsUpdate = true;
    poleMat.needsUpdate = true;
  }

  function dispose() {
    groundGeo.dispose();
    groundMat.dispose();
    groundTexture.dispose();
    pathGeo.dispose();
    pathMat.dispose();
    pathTexture.dispose();
    buildingGeo.dispose();
    buildingMat.dispose();
    coneGeo.dispose();
    coneMat.dispose();
    trunkGeo.dispose();
    trunkMat.dispose();
    poleGeo.dispose();
    poleMat.dispose();
    headGeo.dispose();
    headMat.dispose();
  }

  return {
    colliders,
    setFogDensity,
    getFogDensity,
    update,
    markMaterialsNeedsUpdate,
    dispose,
  };
}

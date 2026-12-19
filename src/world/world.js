import * as THREE from 'three';
import {
  groundSize,
  visualGroundSize,
  paths,
  buildings as buildingData,
  lampPosts as lampPostData,
  trees as treeData,
} from './campusData.js';
import { loadBuildingWithFallback } from './buildingModels.js';

const FOG_COLOR = 0x0d1522;
const INITIAL_FOG_DENSITY = 0.075;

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

  // Dark grey-green base with crisp grain visible under the flashlight
  ctx.fillStyle = '#202b23';
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  const rng = createRng(42);

  for (let i = 0; i < data.length; i += 4) {
    const n = (rng() - 0.5) * 24;
    const coarse = rng() > 0.88 ? (rng() - 0.5) * 20 : 0;
    const delta = n + coarse;
    data[i] = THREE.MathUtils.clamp(32 + delta * 0.85, 14, 58);     // R
    data[i + 1] = THREE.MathUtils.clamp(43 + delta * 1.05, 20, 74); // G
    data[i + 2] = THREE.MathUtils.clamp(35 + delta * 0.85, 16, 58); // B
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

  // Muted earth/dirt tone distinct under flashlight without glowing in fog
  ctx.fillStyle = '#483d31';
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  const rng = createRng(99);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const u = x / size;
      const edgeDist = Math.abs(u - 0.5) * 2;
      const edgeShade = 1 - Math.pow(edgeDist, 3) * 0.35;
      const n = (rng() - 0.5) * 22;

      data[idx] = THREE.MathUtils.clamp((72 + n) * edgeShade, 26, 102);
      data[idx + 1] = THREE.MathUtils.clamp((61 + n * 0.9) * edgeShade, 22, 88);
      data[idx + 2] = THREE.MathUtils.clamp((49 + n * 0.75) * edgeShade, 18, 72);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 20);
  texture.anisotropy = Math.min(4, maxAnisotropy);
  return texture;
}

function yawToQuat(yawRad) {
  const half = yawRad * 0.5;
  return { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) };
}

function buildStaticPhysicsColliders(RAPIER, physicsWorld) {
  // Large flat ground collider with top surface at y = 0
  const halfVisual = visualGroundSize * 0.5;
  const groundBody = physicsWorld.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0),
  );
  physicsWorld.createCollider(
    RAPIER.ColliderDesc.cuboid(halfVisual, 0.5, halfVisual),
    groundBody,
  );

  // Invisible boundary walls around the playable groundSize square
  const halfPlayable = groundSize * 0.5;
  const wallThick = 1.0;
  const wallHalfH = 5.0;
  const walls = [
    { x: 0, z: -halfPlayable - wallThick, hx: halfPlayable + wallThick * 2, hz: wallThick },
    { x: 0, z: halfPlayable + wallThick, hx: halfPlayable + wallThick * 2, hz: wallThick },
    { x: -halfPlayable - wallThick, z: 0, hx: wallThick, hz: halfPlayable + wallThick * 2 },
    { x: halfPlayable + wallThick, z: 0, hx: wallThick, hz: halfPlayable + wallThick * 2 },
  ];
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    const body = physicsWorld.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(w.x, wallHalfH, w.z),
    );
    physicsWorld.createCollider(
      RAPIER.ColliderDesc.cuboid(w.hx, wallHalfH, w.hz),
      body,
    );
  }

  // Static box colliders generated automatically from campusData.buildings
  for (let i = 0; i < buildingData.length; i++) {
    const b = buildingData[i];
    const body = physicsWorld.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(b.x, b.height * 0.5, b.z)
        .setRotation(yawToQuat(b.rotation ?? 0)),
    );
    physicsWorld.createCollider(
      RAPIER.ColliderDesc.cuboid(b.width * 0.5, b.height * 0.5, b.depth * 0.5),
      body,
    );
  }

  // Static cylinder colliders for tree trunks
  for (let i = 0; i < treeData.length; i++) {
    const t = treeData[i];
    const trunkHalfH = Math.max(1.2, (t.trunkHeight ?? 1.4) * 0.5);
    const body = physicsWorld.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(t.x, trunkHalfH, t.z),
    );
    physicsWorld.createCollider(
      RAPIER.ColliderDesc.cylinder(trunkHalfH, 0.34),
      body,
    );
  }

  // Static cylinder colliders for lamp posts
  for (let i = 0; i < lampPostData.length; i++) {
    const l = lampPostData[i];
    const poleHalfH = (l.height ?? 4.6) * 0.5;
    const body = physicsWorld.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(l.x, poleHalfH, l.z),
    );
    physicsWorld.createCollider(
      RAPIER.ColliderDesc.cylinder(poleHalfH, 0.22),
      body,
    );
  }
}

export function createWorld(scene, renderer, RAPIER, physicsWorld) {
  // Exact match between fog and background so horizon and distant silhouettes vanish into mist
  scene.background = new THREE.Color(FOG_COLOR);
  scene.fog = new THREE.FogExp2(FOG_COLOR, INITIAL_FOG_DENSITY);

  // Very dim ambient/moonlight so buildings & trees stay dark until hit by flashlight or lamps
  const hemiLight = new THREE.HemisphereLight(0x142032, 0x0a0f12, 0.14);
  scene.add(hemiLight);

  const groundFillLight = new THREE.AmbientLight(0x131b17, 0.13);
  scene.add(groundFillLight);

  const moonLight = new THREE.DirectionalLight(0x6480b0, 0.11);
  moonLight.position.set(42, 68, -36);
  moonLight.castShadow = false;
  scene.add(moonLight);

  const disposables = [];
  const trackedMaterials = [];
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Large flat ground extending well past fog horizon
  const groundTexture = createGroundNoiseTexture(maxAniso);
  const groundGeo = new THREE.PlaneGeometry(visualGroundSize, visualGroundSize);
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
  disposables.push(groundGeo, groundMat, groundTexture);
  trackedMaterials.push(groundMat);

  // Data-driven dirt paths connecting campus zones
  const pathTexture = createDirtPathTexture(maxAniso);
  const pathMat = new THREE.MeshStandardMaterial({
    map: pathTexture,
    roughness: 0.96,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(pathMat, pathTexture);
  trackedMaterials.push(pathMat);

  for (let i = 0; i < paths.length; i++) {
    const p = paths[i];
    const geo = new THREE.PlaneGeometry(p.width, p.length);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, pathMat);
    mesh.position.set(p.x, 0.02 + i * 0.002, p.z);
    mesh.rotation.y = p.rotation ?? 0;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.name = p.id;
    scene.add(mesh);
    disposables.push(geo);
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // 1. Buildings: instanced boxes for plain entries, GLTFLoader helper for entries with `model`
  const instancedBuildings = [];
  const modelBuildings = [];
  for (let i = 0; i < buildingData.length; i++) {
    if (buildingData[i].model) modelBuildings.push(buildingData[i]);
    else instancedBuildings.push(buildingData[i]);
  }

  if (instancedBuildings.length > 0) {
    const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
    const buildingMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.06,
    });
    const buildingMesh = new THREE.InstancedMesh(
      buildingGeo,
      buildingMat,
      instancedBuildings.length,
    );
    buildingMesh.castShadow = true;
    buildingMesh.receiveShadow = true;

    for (let i = 0; i < instancedBuildings.length; i++) {
      const b = instancedBuildings[i];
      dummy.position.set(b.x, b.height * 0.5, b.z);
      dummy.rotation.set(0, b.rotation ?? 0, 0);
      dummy.scale.set(b.width, b.height, b.depth);
      dummy.updateMatrix();
      buildingMesh.setMatrixAt(i, dummy.matrix);

      color.setHex(b.colour ?? 0x151a22);
      buildingMesh.setColorAt(i, color);
    }
    buildingMesh.instanceMatrix.needsUpdate = true;
    if (buildingMesh.instanceColor) buildingMesh.instanceColor.needsUpdate = true;
    buildingMesh.computeBoundingSphere();
    scene.add(buildingMesh);
    disposables.push(buildingGeo, buildingMat);
    trackedMaterials.push(buildingMat);
  }

  for (let i = 0; i < modelBuildings.length; i++) {
    loadBuildingWithFallback(
      modelBuildings[i],
      scene,
      (geo, mat) => {
        if (geo) disposables.push(geo);
        if (mat) disposables.push(mat);
      },
      (mat) => {
        if (mat && !trackedMaterials.includes(mat)) trackedMaterials.push(mat);
      },
    );
  }

  // 2. Trees: instanced dark cones + trunks
  const rng = createRng(1337);
  if (treeData.length > 0) {
    const coneGeo = new THREE.ConeGeometry(1, 1, 7);
    const coneMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.02,
    });
    const treeCones = new THREE.InstancedMesh(coneGeo, coneMat, treeData.length);
    treeCones.castShadow = true;
    treeCones.receiveShadow = true;

    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 1, 6);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x120d0a,
      roughness: 0.96,
      metalness: 0.02,
    });
    const treeTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeData.length);
    treeTrunks.castShadow = true;
    treeTrunks.receiveShadow = true;

    for (let i = 0; i < treeData.length; i++) {
      const t = treeData[i];
      const trunkH = t.trunkHeight ?? 1.4;

      dummy.position.set(t.x, trunkH + t.height * 0.5 - 0.15, t.z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(t.radius, t.height, t.radius);
      dummy.updateMatrix();
      treeCones.setMatrixAt(i, dummy.matrix);

      color.setHex(t.colour ?? 0x101b14);
      treeCones.setColorAt(i, color);

      dummy.position.set(t.x, trunkH * 0.5, t.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, trunkH, 1);
      dummy.updateMatrix();
      treeTrunks.setMatrixAt(i, dummy.matrix);
    }

    treeCones.instanceMatrix.needsUpdate = true;
    if (treeCones.instanceColor) treeCones.instanceColor.needsUpdate = true;
    treeCones.computeBoundingSphere();
    treeTrunks.instanceMatrix.needsUpdate = true;
    treeTrunks.computeBoundingSphere();
    scene.add(treeCones);
    scene.add(treeTrunks);
    disposables.push(coneGeo, coneMat, trunkGeo, trunkMat);
    trackedMaterials.push(coneMat, trunkMat);
  }

  // 3. Lamp posts: instanced cylinders (max 4 with faint flickering PointLights)
  const flickerLights = [];
  if (lampPostData.length > 0) {
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.14, 1, 8);
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x202633,
      roughness: 0.6,
      metalness: 0.6,
    });
    const lampPoles = new THREE.InstancedMesh(poleGeo, poleMat, lampPostData.length);
    lampPoles.castShadow = true;
    lampPoles.receiveShadow = true;

    const headGeo = new THREE.CylinderGeometry(0.24, 0.16, 0.32, 8);
    const headMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const lampHeads = new THREE.InstancedMesh(headGeo, headMat, lampPostData.length);

    let realLightsAdded = 0;

    for (let i = 0; i < lampPostData.length; i++) {
      const l = lampPostData[i];
      const h = l.height ?? 4.6;

      dummy.position.set(l.x, h * 0.5, l.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      lampPoles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(l.x, h + 0.12, l.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lampHeads.setMatrixAt(i, dummy.matrix);

      if (l.lit && realLightsAdded < 4) {
        color.setHex(0xffc988);
        const pointLight = new THREE.PointLight(0xffb468, 2.2, 22, 2);
        pointLight.position.set(l.x, h - 0.1, l.z);
        pointLight.castShadow = false;
        scene.add(pointLight);
        flickerLights.push({
          light: pointLight,
          baseIntensity: 2.2,
          phase: rng() * Math.PI * 2,
          freqA: 5.5 + rng() * 4.5,
          freqB: 13.0 + rng() * 7.0,
        });
        realLightsAdded++;
      } else {
        color.setHex(0x161b26);
      }
      lampHeads.setColorAt(i, color);
    }

    lampPoles.instanceMatrix.needsUpdate = true;
    lampPoles.computeBoundingSphere();
    lampHeads.instanceMatrix.needsUpdate = true;
    if (lampHeads.instanceColor) lampHeads.instanceColor.needsUpdate = true;
    lampHeads.computeBoundingSphere();
    scene.add(lampPoles);
    scene.add(lampHeads);
    disposables.push(poleGeo, poleMat, headGeo, headMat);
    trackedMaterials.push(poleMat);
  }

  // Generate static Rapier colliders from campusData
  if (RAPIER && physicsWorld) {
    buildStaticPhysicsColliders(RAPIER, physicsWorld);
  }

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
    for (let i = 0; i < trackedMaterials.length; i++) {
      trackedMaterials[i].needsUpdate = true;
    }
  }

  function dispose() {
    for (let i = 0; i < disposables.length; i++) {
      disposables[i].dispose();
    }
  }

  return {
    setFogDensity,
    getFogDensity,
    update,
    markMaterialsNeedsUpdate,
    dispose,
  };
}

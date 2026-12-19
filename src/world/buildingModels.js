import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();

function createFallbackBox(building) {
  const geo = new THREE.BoxGeometry(building.width, building.height, building.depth);
  const mat = new THREE.MeshStandardMaterial({
    color: building.colour ?? 0x161b22,
    roughness: 0.88,
    metalness: 0.08,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(building.x, building.height * 0.5, building.z);
  mesh.rotation.y = building.rotation ?? 0;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = building.id;
  return { mesh, geo, mat };
}

/**
 * Places a GLB model for a building entry if it specifies a `model` path.
 * Falls back cleanly to a dark box matching the entry dimensions if the file
 * is missing or fails to load.
 */
export function loadBuildingWithFallback(building, parent, onResource, onMaterial) {
  const group = new THREE.Group();
  group.name = building.id;
  parent.add(group);

  if (!building.model) {
    const fallback = createFallbackBox(building);
    group.add(fallback.mesh);
    if (onResource) {
      onResource(fallback.geo, fallback.mat);
    }
    if (onMaterial) {
      onMaterial(fallback.mat);
    }
    return group;
  }

  loader.load(
    building.model,
    (gltf) => {
      const model = gltf.scene;
      model.position.set(building.x, 0, building.z);
      model.rotation.y = building.rotation ?? 0;
      model.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
          if (child.material && onMaterial) {
            onMaterial(child.material);
          }
          if (onResource) {
            if (child.geometry) onResource(child.geometry, child.material);
          }
        }
      });
      group.add(model);
    },
    undefined,
    () => {
      // Missing or invalid GLB file: fall back to a box matching the data entry
      const fallback = createFallbackBox(building);
      group.add(fallback.mesh);
      if (onResource) {
        onResource(fallback.geo, fallback.mat);
      }
      if (onMaterial) {
        onMaterial(fallback.mat);
      }
    },
  );

  return group;
}

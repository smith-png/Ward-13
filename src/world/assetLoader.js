import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

function resolveAssetUrl(modelPath) {
  if (!modelPath || typeof modelPath !== 'string') return '';
  const trimmed = modelPath.trim();
  if (!trimmed) return '';
  if (/^(https?:|blob:|data:)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('./')) return trimmed;
  if (trimmed.startsWith('/')) return `.${trimmed}`;
  if (trimmed.startsWith('assets/')) return `./${trimmed}`;
  return `./assets/models/${trimmed}`;
}

function collectAssetResources(root) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();

  const texProps = [
    'map',
    'normalMap',
    'roughnessMap',
    'metalnessMap',
    'emissiveMap',
    'aoMap',
    'alphaMap',
    'bumpMap',
    'lightMap',
  ];

  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.frustumCulled = true;
    if (obj.geometry) {
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
      geometries.add(obj.geometry);
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (!m) continue;
      materials.add(m);
      for (let t = 0; t < texProps.length; t++) {
        const tex = m[texProps[t]];
        if (tex && tex.isTexture) {
          textures.add(tex);
        }
      }
    }
  });

  return { geometries, materials, textures };
}

/**
 * Shared cached loader for compressed GLB/glTF assets (Draco + Meshopt) with
 * automatic fallback placeholder boxes when a file is missing.
 */
export function createAssetLoader() {
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('./libs/draco/');
  dracoLoader.setWorkerLimit(2);

  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);

  const cache = new Map(); // resolvedUrl -> Promise<CachedTemplate | null>
  const trackedMaterials = new Set();
  let disposed = false;

  function loadTemplate(resolvedUrl) {
    if (!resolvedUrl) return Promise.resolve(null);
    if (cache.has(resolvedUrl)) return cache.get(resolvedUrl);

    const promise = new Promise((resolve) => {
      gltfLoader.load(
        resolvedUrl,
        (gltf) => {
          if (disposed) {
            const res = collectAssetResources(gltf.scene);
            res.textures.forEach((t) => t.dispose());
            res.materials.forEach((m) => m.dispose());
            res.geometries.forEach((g) => g.dispose());
            resolve(null);
            return;
          }
          const resources = collectAssetResources(gltf.scene);
          resources.materials.forEach((m) => trackedMaterials.add(m));
          resolve({
            scene: gltf.scene,
            resources,
          });
        },
        undefined,
        () => {
          resolve(null);
        },
      );
    });

    cache.set(resolvedUrl, promise);
    return promise;
  }

  function createFallbackBox(options = {}) {
    const size = Array.isArray(options.fallbackSize) ? options.fallbackSize : [2, 2, 2];
    const w = Math.max(0.4, Number(size[0]) || 2);
    const h = Math.max(0.4, Number(size[1]) || 2);
    const d = Math.max(0.4, Number(size[2]) || 2);

    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate(0, h * 0.5, 0);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    const mat = new THREE.MeshStandardMaterial({
      color: options.fallbackColor ?? 0x3b424c,
      roughness: 0.88,
      metalness: 0.08,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = options.name ? `${options.name}_fallback` : 'asset_fallback_box';
    mesh.castShadow = Boolean(options.castShadow);
    mesh.receiveShadow = options.receiveShadow !== false;
    mesh.frustumCulled = true;

    return {
      object: mesh,
      isFallback: true,
      ownedDisposables: [geo, mat],
    };
  }

  /**
   * Place a model asynchronously into `parent` with transform applied immediately.
   * Shows nothing or swaps cleanly into place; falls back to a placeholder box if missing.
   */
  function attachModel(modelPath, parent, transform = {}, options = {}) {
    const holder = new THREE.Group();
    holder.name = options.name || 'asset_instance';

    const pos = Array.isArray(transform.position) ? transform.position : [0, 0, 0];
    const rot = Array.isArray(transform.rotation) ? transform.rotation : [0, Number(transform.rotation) || 0, 0];
    const scl = Array.isArray(transform.scale) ? transform.scale : [1, 1, 1];

    holder.position.set(pos[0] || 0, pos[1] || 0, pos[2] || 0);
    holder.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
    holder.scale.set(scl[0] || 1, scl[1] || 1, scl[2] || 1);

    if (parent) parent.add(holder);

    let cancelled = false;
    const ownedDisposables = [];
    const resolvedUrl = resolveAssetUrl(modelPath);

    const applyResult = (template) => {
      if (cancelled || disposed || !holder.parent) return;

      if (template && template.scene) {
        const clone = template.scene.clone(true);
        clone.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = Boolean(options.castShadow);
            child.receiveShadow = options.receiveShadow !== false;
            child.frustumCulled = true;
          }
        });
        holder.add(clone);
        if (options.onReady) options.onReady(holder, false, template.resources);
      } else {
        const fb = createFallbackBox(options);
        ownedDisposables.push(...fb.ownedDisposables);
        holder.add(fb.object);
        if (options.onReady) options.onReady(holder, true, null);
      }
    };

    if (!resolvedUrl) {
      applyResult(null);
    } else {
      loadTemplate(resolvedUrl).then(applyResult);
    }

    return {
      holder,
      dispose() {
        cancelled = true;
        if (holder.parent) holder.parent.remove(holder);
        for (let i = 0; i < ownedDisposables.length; i++) {
          ownedDisposables[i].dispose();
        }
        ownedDisposables.length = 0;
      },
    };
  }

  function prefetch(urls = []) {
    for (let i = 0; i < urls.length; i++) {
      const resolved = resolveAssetUrl(urls[i]);
      if (resolved && !cache.has(resolved)) {
        loadTemplate(resolved);
      }
    }
  }

  function getTrackedMaterials() {
    return Array.from(trackedMaterials);
  }

  function getStats() {
    return {
      cachedAssets: cache.size,
    };
  }

  function dispose() {
    disposed = true;
    cache.forEach((promise) => {
      promise.then((entry) => {
        if (!entry || !entry.resources) return;
        entry.resources.textures.forEach((t) => t.dispose());
        entry.resources.materials.forEach((m) => m.dispose());
        entry.resources.geometries.forEach((g) => g.dispose());
      });
    });
    cache.clear();
    trackedMaterials.clear();
    dracoLoader.dispose();
  }

  return {
    attachModel,
    loadTemplate: (url) => loadTemplate(resolveAssetUrl(url)),
    createFallbackBox,
    prefetch,
    getTrackedMaterials,
    getStats,
    dispose,
  };
}

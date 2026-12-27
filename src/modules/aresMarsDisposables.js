/**
 * Centralized lifecycle & resource disposables registry for ARES-4 Mars Exploration.
 * Safe in both browser and Node.js environments (gracefully handles missing DOM/RAF APIs).
 */

const MATERIAL_TEXTURE_KEYS = [
  'map',
  'bumpMap',
  'roughnessMap',
  'normalMap',
  'emissiveMap',
  'metalnessMap',
  'alphaMap',
  'aoMap',
  'lightMap',
  'envMap',
];

function safeCall(fn) {
  try {
    fn();
  } catch {
    // Isolate disposal errors so remaining resources still clean up.
  }
}

export function createDisposablesRegistry() {
  let disposed = false;

  const rafs = new Map();
  const timeouts = new Map();
  const intervals = new Map();
  const listeners = new Set();
  const observers = new Set();
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const renderers = new Set();
  const customDisposables = new Set();

  function requestAnimationFrame(cb) {
    if (disposed || typeof cb !== 'function') return 0;

    const hasNativeRaf = typeof globalThis.requestAnimationFrame === 'function';
    let handle;
    const wrapped = (ts) => {
      rafs.delete(handle);
      if (disposed) return;
      cb(typeof ts === 'number' ? ts : Date.now());
    };

    if (hasNativeRaf) {
      handle = globalThis.requestAnimationFrame(wrapped);
      rafs.set(handle, () => {
        if (typeof globalThis.cancelAnimationFrame === 'function') {
          safeCall(() => globalThis.cancelAnimationFrame(handle));
        }
      });
    } else {
      handle = globalThis.setTimeout(() => wrapped(Date.now()), 16);
      rafs.set(handle, () => {
        safeCall(() => globalThis.clearTimeout(handle));
      });
    }
    return handle;
  }

  function cancelAnimationFrame(id) {
    const cancel = rafs.get(id);
    if (!cancel) return;
    rafs.delete(id);
    cancel();
  }

  function setTimeout(cb, ms) {
    if (disposed || typeof cb !== 'function') return 0;
    let id;
    id = globalThis.setTimeout(() => {
      timeouts.delete(id);
      if (disposed) return;
      cb();
    }, ms);
    timeouts.set(id, () => safeCall(() => globalThis.clearTimeout(id)));
    return id;
  }

  function clearTimeout(id) {
    const cancel = timeouts.get(id);
    if (!cancel) return;
    timeouts.delete(id);
    cancel();
  }

  function setInterval(cb, ms) {
    if (disposed || typeof cb !== 'function') return 0;
    const id = globalThis.setInterval(() => {
      if (disposed) return;
      cb();
    }, ms);
    intervals.set(id, () => safeCall(() => globalThis.clearInterval(id)));
    return id;
  }

  function clearInterval(id) {
    const cancel = intervals.get(id);
    if (!cancel) return;
    intervals.delete(id);
    cancel();
  }

  function addEventListener(target, type, listener, options) {
    if (disposed || !target || typeof target.addEventListener !== 'function' || typeof listener !== 'function') {
      return () => {};
    }
    target.addEventListener(type, listener, options);
    const entry = { target, type, listener, options };
    listeners.add(entry);
    return () => {
      if (!listeners.has(entry)) return;
      listeners.delete(entry);
      if (typeof target.removeEventListener === 'function') {
        safeCall(() => target.removeEventListener(type, listener, options));
      }
    };
  }

  function trackResizeObserver(observer) {
    if (!observer) return observer;
    if (disposed) {
      safeCall(() => observer.disconnect?.());
      return observer;
    }
    observers.add(observer);
    return observer;
  }

  function trackGeometry(geo) {
    if (!geo) return geo;
    if (disposed) {
      safeCall(() => geo.dispose?.());
      return geo;
    }
    geometries.add(geo);
    return geo;
  }

  function trackTexture(tex) {
    if (!tex) return tex;
    if (disposed) {
      safeCall(() => tex.dispose?.());
      return tex;
    }
    textures.add(tex);
    return tex;
  }

  function trackMaterialTextures(mat) {
    if (!mat || typeof mat !== 'object') return;
    for (let i = 0; i < MATERIAL_TEXTURE_KEYS.length; i++) {
      const tex = mat[MATERIAL_TEXTURE_KEYS[i]];
      if (tex && typeof tex === 'object') {
        trackTexture(tex);
      }
    }
  }

  function trackMaterial(mat) {
    if (!mat) return mat;
    if (Array.isArray(mat)) {
      for (let i = 0; i < mat.length; i++) {
        trackMaterial(mat[i]);
      }
      return mat;
    }
    trackMaterialTextures(mat);
    if (disposed) {
      safeCall(() => mat.dispose?.());
      return mat;
    }
    materials.add(mat);
    return mat;
  }

  function trackRenderer(renderer) {
    if (!renderer) return renderer;
    if (disposed) {
      safeCall(() => renderer.renderLists?.dispose?.());
      safeCall(() => renderer.dispose?.());
      return renderer;
    }
    renderers.add(renderer);
    return renderer;
  }

  function visitObject3D(obj) {
    if (!obj || typeof obj !== 'object') return;
    if (obj.geometry) {
      trackGeometry(obj.geometry);
    }
    if (obj.material) {
      trackMaterial(obj.material);
    }
    if (obj.shadow && obj.shadow.map) {
      trackTexture(obj.shadow.map);
    }
  }

  function walkObjectTree(node) {
    if (!node || typeof node !== 'object') return;
    visitObject3D(node);
    if (Array.isArray(node.children)) {
      for (let i = 0; i < node.children.length; i++) {
        walkObjectTree(node.children[i]);
      }
    }
  }

  function trackObject3D(root) {
    if (!root) return root;
    if (typeof root.traverse === 'function') {
      root.traverse((obj) => visitObject3D(obj));
    } else {
      walkObjectTree(root);
    }
    return root;
  }

  function trackDisposable(fnOrObj) {
    if (!fnOrObj) return fnOrObj;
    const invoke = () => {
      if (typeof fnOrObj === 'function') {
        safeCall(() => fnOrObj());
      } else if (typeof fnOrObj.dispose === 'function') {
        safeCall(() => fnOrObj.dispose());
      }
    };
    if (disposed) {
      invoke();
      return fnOrObj;
    }
    customDisposables.add(fnOrObj);
    return fnOrObj;
  }

  function getStats() {
    const rafCount = rafs.size;
    const timerCount = timeouts.size + intervals.size;
    const listenerCount = listeners.size;
    const observerCount = observers.size;
    const geometryCount = geometries.size;
    const materialCount = materials.size;
    const textureCount = textures.size;
    const rendererCount = renderers.size;
    const customCount = customDisposables.size;
    return {
      disposed,
      rafs: rafCount,
      timers: timerCount,
      listeners: listenerCount,
      observers: observerCount,
      geometries: geometryCount,
      materials: materialCount,
      textures: textureCount,
      renderers: rendererCount,
      customDisposables: customCount,
      totalActive:
        rafCount +
        timerCount +
        listenerCount +
        observerCount +
        geometryCount +
        materialCount +
        textureCount +
        rendererCount +
        customCount,
    };
  }

  function isDisposed() {
    return disposed;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;

    for (const cancel of Array.from(rafs.values())) {
      safeCall(cancel);
    }
    rafs.clear();

    for (const cancel of Array.from(timeouts.values())) {
      safeCall(cancel);
    }
    timeouts.clear();

    for (const cancel of Array.from(intervals.values())) {
      safeCall(cancel);
    }
    intervals.clear();

    for (const entry of Array.from(listeners)) {
      if (typeof entry.target?.removeEventListener === 'function') {
        safeCall(() => entry.target.removeEventListener(entry.type, entry.listener, entry.options));
      }
    }
    listeners.clear();

    for (const observer of Array.from(observers)) {
      safeCall(() => observer.disconnect?.());
    }
    observers.clear();

    for (const geo of Array.from(geometries)) {
      safeCall(() => geo.dispose?.());
    }
    geometries.clear();

    for (const tex of Array.from(textures)) {
      safeCall(() => tex.dispose?.());
    }
    textures.clear();

    for (const mat of Array.from(materials)) {
      safeCall(() => mat.dispose?.());
    }
    materials.clear();

    for (const item of Array.from(customDisposables)) {
      if (typeof item === 'function') {
        safeCall(() => item());
      } else {
        safeCall(() => item.dispose?.());
      }
    }
    customDisposables.clear();

    for (const renderer of Array.from(renderers)) {
      safeCall(() => renderer.renderLists?.dispose?.());
      safeCall(() => renderer.dispose?.());
    }
    renderers.clear();
  }

  return {
    requestAnimationFrame,
    cancelAnimationFrame,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    addEventListener,
    trackResizeObserver,
    trackGeometry,
    trackMaterial,
    trackTexture,
    trackRenderer,
    trackObject3D,
    trackDisposable,
    getStats,
    isDisposed,
    dispose,
  };
}

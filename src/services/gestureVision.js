const MEDIAPIPE_VERSION = '1.0.0';
const LOCAL_WASM_BASE = './mediapipe/wasm';
const CDN_WASM_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
export const MEDIAPIPE_HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task';

let visionTasksPromise = null;
let cachedWasmBase = null;

async function resolveWasmBase() {
  if (cachedWasmBase) {
    return cachedWasmBase;
  }

  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    try {
      const response = await fetch(`${LOCAL_WASM_BASE}/vision_wasm_internal.js`, {
        method: 'HEAD',
      });
      if (response.ok) {
        cachedWasmBase = LOCAL_WASM_BASE;
        return cachedWasmBase;
      }
    } catch {
      // Fall back to CDN below when local WASM assets are unavailable.
    }
  }

  cachedWasmBase = CDN_WASM_BASE;
  return cachedWasmBase;
}

/**
 * Loads `@mediapipe/tasks-vision` and resolves its WASM fileset.
 * Clears cached failure state automatically so subsequent retries can recover.
 */
export async function loadVisionTasks() {
  if (!visionTasksPromise) {
    visionTasksPromise = (async () => {
      try {
        const [{ FilesetResolver, HandLandmarker }, wasmBase] = await Promise.all([
          import('@mediapipe/tasks-vision'),
          resolveWasmBase(),
        ]);

        let vision;
        try {
          vision = await FilesetResolver.forVisionTasks(wasmBase);
        } catch (localErr) {
          if (wasmBase !== CDN_WASM_BASE) {
            cachedWasmBase = CDN_WASM_BASE;
            vision = await FilesetResolver.forVisionTasks(CDN_WASM_BASE);
          } else {
            throw localErr;
          }
        }

        return { HandLandmarker, vision };
      } catch (error) {
        visionTasksPromise = null;
        throw error;
      }
    })();
  }

  return visionTasksPromise;
}

/**
 * Creates a GPU-accelerated HandLandmarker with automatic CPU delegate fallback.
 */
export async function createHandLandmarker({
  minHandDetectionConfidence = 0.62,
  minHandPresenceConfidence = 0.62,
  minTrackingConfidence = 0.6,
  numHands = 1,
} = {}) {
  const { HandLandmarker, vision } = await loadVisionTasks();
  const baseOptions = {
    delegate: 'GPU',
    modelAssetPath: MEDIAPIPE_HAND_MODEL_URL,
  };
  const sharedOptions = {
    minHandDetectionConfidence,
    minHandPresenceConfidence,
    minTrackingConfidence,
    numHands,
    runningMode: 'VIDEO',
  };

  try {
    return await HandLandmarker.createFromOptions(vision, {
      ...sharedOptions,
      baseOptions,
    });
  } catch {
    return HandLandmarker.createFromOptions(vision, {
      ...sharedOptions,
      baseOptions: {
        ...baseOptions,
        delegate: 'CPU',
      },
    });
  }
}

export function getCameraErrorMessage(error) {
  if (error?.name === 'NotAllowedError') {
    return 'Camera permission was denied. Allow camera access to use gesture control.';
  }

  if (error?.name === 'NotFoundError') {
    return 'No camera was found. Connect a camera and try again.';
  }

  if (error?.name === 'NotReadableError') {
    return 'Camera is currently in use by another app or tab. Close it and retry.';
  }

  if (/model|network|fetch|wasm/i.test(error?.message ?? '')) {
    return 'Hand tracking could not load. Check your connection and try again.';
  }

  return 'Gesture control could not start. Check the camera and try again.';
}

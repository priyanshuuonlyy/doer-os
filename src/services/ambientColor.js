const GENRE_TINTS = {
  study: '#4f46e5',
  chill: '#7c3aed',
  focus: '#0ea5e9',
  energy: '#ea580c',
  ambient: '#6366f1',
  jazz: '#d97706',
  default: '#6d28d9',
};

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
const EXTRACT_TIMEOUT_MS = 1500;
const SAMPLE_SIZE = 16;

// Cache extracted tints by image URL (stores valid '#rrggbb' or null on failure)
const tintCache = new Map();
// Deduplicate concurrent extractions for the same image URL
const pendingExtractions = new Map();

function normalizeGenre(genre) {
  return typeof genre === 'string' ? genre.trim().toLowerCase() : '';
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;

  if (delta !== 0) {
    s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / delta + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / delta + 2;
        break;
      default:
        h = (rn - gn) / delta + 4;
        break;
    }
    h /= 6;
  }

  return { h, s, l };
}

function hueToRgb(p, q, t) {
  let tn = t;
  if (tn < 0) tn += 1;
  if (tn > 1) tn -= 1;
  if (tn < 1 / 6) return p + (q - p) * 6 * tn;
  if (tn < 1 / 2) return q;
  if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
  return p;
}

function hslToHex(h, s, l) {
  let r;
  let g;
  let b;

  if (s === 0) {
    r = l;
    g = l;
    b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hueToRgb(p, q, h + 1 / 3);
    g = hueToRgb(p, q, h);
    b = hueToRgb(p, q, h - 1 / 3);
  }

  const toHex = (channel) =>
    clamp(Math.round(channel * 255), 0, 255)
      .toString(16)
      .padStart(2, '0');

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function boostNebulaTint(r, g, b) {
  const { h, s, l } = rgbToHsl(r, g, b);
  // Subtle saturation lift and deep cosmic lightness clamp so the nebula stays rich behind glass
  const boostedS = clamp(s * 1.28 + 0.14, 0.42, 0.82);
  const cosmicL = clamp(l * 0.85 + 0.08, 0.32, 0.54);
  const hex = hslToHex(h, boostedS, cosmicL);
  return HEX_COLOR_RE.test(hex) ? hex : null;
}

function computeAverageColor(imageData) {
  let weightedR = 0;
  let weightedG = 0;
  let weightedB = 0;
  let totalWeight = 0;

  let rawR = 0;
  let rawG = 0;
  let rawB = 0;
  let rawCount = 0;

  for (let i = 0; i < imageData.length; i += 4) {
    const a = imageData[i + 3];
    if (a < 128) continue;

    const r = imageData[i];
    const g = imageData[i + 1];
    const b = imageData[i + 2];

    rawR += r;
    rawG += g;
    rawB += b;
    rawCount += 1;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const lum = (max + min) / 2;
    const chroma = max - min;

    // Skip near-black bars and blown-out highlights when chromatic midtones exist
    if (lum < 18 || lum > 240) continue;

    const weight = 0.25 + chroma / 255;
    weightedR += r * weight;
    weightedG += g * weight;
    weightedB += b * weight;
    totalWeight += weight;
  }

  if (totalWeight > 0) {
    return {
      r: weightedR / totalWeight,
      g: weightedG / totalWeight,
      b: weightedB / totalWeight,
    };
  }

  if (rawCount > 0) {
    return {
      r: rawR / rawCount,
      g: rawG / rawCount,
      b: rawB / rawCount,
    };
  }

  return null;
}

function canUseDomCanvas() {
  return (
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    typeof Image !== 'undefined'
  );
}

/**
 * Returns a deep cosmic hex tint for background radial nebula glow behind the orbit ring
 * while reserving #FF5A00 strictly for active telemetry accents.
 */
export function getGenreTintSync(genre) {
  const key = normalizeGenre(genre);
  if (!key) return GENRE_TINTS.default;

  if (Object.prototype.hasOwnProperty.call(GENRE_TINTS, key) && key !== 'default') {
    return GENRE_TINTS[key];
  }

  if (key.includes('study')) return GENRE_TINTS.study;
  if (key.includes('chill') || key.includes('lofi')) return GENRE_TINTS.chill;
  if (key.includes('focus') || key.includes('alpha')) return GENRE_TINTS.focus;
  if (key.includes('energy') || key.includes('synth') || key.includes('cyber')) return GENRE_TINTS.energy;
  if (key.includes('ambient') || key.includes('space') || key.includes('cosmos')) return GENRE_TINTS.ambient;
  if (key.includes('jazz') || key.includes('cafe') || key.includes('café')) return GENRE_TINTS.jazz;

  return GENRE_TINTS.default;
}

/**
 * Extracts a subtle, saturation-boosted hex ambient tint from an album cover URL
 * using a lightweight 16x16 offscreen canvas sample with a 1500ms timeout.
 * Falls back instantaneously to getGenreTintSync(genre) on CORS taint, error, offline, or SSR.
 */
export function extractAmbientTint(imageUrl, genre = 'Focus') {
  const fallback = getGenreTintSync(genre);
  const url = typeof imageUrl === 'string' ? imageUrl.trim() : '';

  if (!url) {
    return Promise.resolve(fallback);
  }

  if (tintCache.has(url)) {
    const cached = tintCache.get(url);
    return Promise.resolve(cached || fallback);
  }

  if (!canUseDomCanvas()) {
    return Promise.resolve(fallback);
  }

  // Skip remote fetches while explicitly offline (allow data/blob URLs)
  const isInlineAsset = url.startsWith('data:') || url.startsWith('blob:');
  if (!isInlineAsset && typeof navigator !== 'undefined' && navigator.onLine === false) {
    return Promise.resolve(fallback);
  }

  if (pendingExtractions.has(url)) {
    return pendingExtractions.get(url).then((hex) => hex || fallback);
  }

  const extractionPromise = new Promise((resolve) => {
    let settled = false;
    let timerId = null;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    const finish = (hex) => {
      if (settled) return;
      settled = true;
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      img.onload = null;
      img.onerror = null;
      const validHex = typeof hex === 'string' && HEX_COLOR_RE.test(hex) ? hex.toLowerCase() : null;
      tintCache.set(url, validHex);
      pendingExtractions.delete(url);
      resolve(validHex);
    };

    timerId = window.setTimeout(() => finish(null), EXTRACT_TIMEOUT_MS);

    img.onload = () => {
      try {
        if (!img.naturalWidth || !img.naturalHeight) {
          finish(null);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = SAMPLE_SIZE;
        canvas.height = SAMPLE_SIZE;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(img, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        const { data } = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        const avg = computeAverageColor(data);
        if (!avg) {
          finish(null);
          return;
        }
        finish(boostNebulaTint(avg.r, avg.g, avg.b));
      } catch {
        // SecurityError (CORS taint) or canvas readback error
        finish(null);
      }
    };

    img.onerror = () => finish(null);

    try {
      img.src = url;
    } catch {
      finish(null);
    }
  });

  pendingExtractions.set(url, extractionPromise);
  return extractionPromise.then((hex) => hex || fallback);
}

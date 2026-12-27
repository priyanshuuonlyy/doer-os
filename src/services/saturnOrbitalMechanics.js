/**
 * Doer OS - NASA/JPL Saturnian Orbital Mechanics Engine
 * Grounded physical constants from NASA Saturn Fact Sheet & Ring System data:
 *  - Equatorial radius R_s = 60,268 km
 *  - Standard gravitational parameter GM = 37,931,187 km^3/s^2
 *  - Axial obliquity = 26.73 deg
 *  - C Ring: 1.239 - 1.526 R_s, B Ring: 1.526 - 1.950 R_s,
 *    Cassini Division: 1.950 - 2.030 R_s, A Ring: 2.030 - 2.270 R_s, F Ring: 2.320 R_s
 *  - Prometheus shepherd moon: a = 139,380 km (2.313 R_s), T = 0.613 days (14.7 h)
 *  - Enceladus: a = 238,040 km (3.950 R_s), T = 1.37 days (32.9 h)
 *
 * Uses Newton-Raphson solver for Kepler's equation (M = E - e*sin(E)) and
 * vis-viva equation (v = sqrt(GM * (2/r - 1/a))) for real periapsis acceleration.
 */

export const SATURN_CONSTANTS = {
  radiusKm: 60268,
  gmKm3s2: 37931187,
  axialTiltDeg: 26.73,
  ringsRs: {
    cInner: 1.239,
    cOuter: 1.526,
    bInner: 1.526,
    bOuter: 1.95,
    cassiniInner: 1.95,
    cassiniOuter: 2.03,
    aInner: 2.03,
    aOuter: 2.27,
    fRing: 2.32,
  },
  prometheus: {
    name: 'Prometheus',
    aRs: 139380 / 60268, // 2.313 R_s
    periodDays: 0.613,
  },
  enceladus: {
    name: 'Enceladus',
    aRs: 238040 / 60268, // 3.950 R_s
    periodDays: 1.37,
  },
};

/**
 * Exact Keplerian orbital period in seconds around Saturn via T = 2π * sqrt(a^3 / GM).
 */
export function orbitalPeriodSeconds(semiMajorAxisRs) {
  const aKm = semiMajorAxisRs * SATURN_CONSTANTS.radiusKm;
  return 2 * Math.PI * Math.sqrt((aKm * aKm * aKm) / SATURN_CONSTANTS.gmKm3s2);
}

/**
 * Exact orbital speed in km/s via Vis-Viva: v = sqrt(GM * (2/r - 1/a)).
 */
export function visVivaSpeedKmS(radiusRs, semiMajorAxisRs) {
  const rKm = Math.max(0.5, radiusRs) * SATURN_CONSTANTS.radiusKm;
  const aKm = Math.max(0.5, semiMajorAxisRs) * SATURN_CONSTANTS.radiusKm;
  const inner = Math.max(0, SATURN_CONSTANTS.gmKm3s2 * (2 / rKm - 1 / aKm));
  return Math.sqrt(inner);
}

/**
 * Newton-Raphson solver for Kepler's equation: M = E - e * sin(E).
 */
export function solveEccentricAnomaly(meanAnomalyRad, eccentricity) {
  const M = ((meanAnomalyRad % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  let E = eccentricity < 0.8 ? M : Math.PI;
  for (let i = 0; i < 6; i += 1) {
    const f = E - eccentricity * Math.sin(E) - M;
    const fp = 1 - eccentricity * Math.cos(E);
    E -= f / Math.max(1e-6, fp);
  }
  return E;
}

/**
 * Computes 3D position { x, y, z, rRs, speedKmS } in Saturn-centered frame (units: R_s).
 * Inclination & ascending node rotate the orbital ellipse cleanly in 3D space.
 */
export function sampleKeplerOrbit(orbit, simSeconds) {
  const T = orbitalPeriodSeconds(orbit.aRs);
  const meanMotion = (2 * Math.PI) / T;
  const M = orbit.meanAnomaly0 + meanMotion * simSeconds;
  const E = solveEccentricAnomaly(M, orbit.e);

  // Position in orbital plane
  const xOrb = orbit.aRs * (Math.cos(E) - orbit.e);
  const yOrb = orbit.aRs * Math.sqrt(1 - orbit.e * orbit.e) * Math.sin(E);
  const rRs = Math.sqrt(xOrb * xOrb + yOrb * yOrb);

  // Argument of periapsis (w)
  const cw = Math.cos(orbit.argPeri);
  const sw = Math.sin(orbit.argPeri);
  const x1 = xOrb * cw - yOrb * sw;
  const y1 = xOrb * sw + yOrb * cw;

  // Inclination (inc) around X axis
  const ci = Math.cos(orbit.inc);
  const si = Math.sin(orbit.inc);
  const x2 = x1;
  const y2 = y1 * si;
  const z2 = y1 * ci;

  // Longitude of ascending node (node) around Y axis
  const cn = Math.cos(orbit.node);
  const sn = Math.sin(orbit.node);
  const x3 = x2 * cn + z2 * sn;
  const y3 = y2;
  const z3 = -x2 * sn + z2 * cn;

  return {
    x: x3,
    y: y3,
    z: z3,
    rRs,
    speedKmS: visVivaSpeedKmS(rRs, orbit.aRs),
  };
}

/**
 * Projects 3D Saturn-frame coordinates onto 2D canvas pixels matching saturn-real.png
 * (~17.5 deg roll tilt, ~23 deg viewing pitch so ring ellipses match the photograph!).
 */
export function projectSaturnPoint(x, y, z, cx, cy, pxPerRs, rollRad = -0.305, pitchRad = 0.39) {
  // Pitch rotation (tilts equatorial ring plane toward viewer)
  const cp = Math.cos(pitchRad);
  const sp = Math.sin(pitchRad);
  const py = y * cp - z * sp;
  const pz = y * sp + z * cp;

  // Roll rotation (aligns to Saturn's photographic diagonal tilt)
  const cr = Math.cos(rollRad);
  const sr = Math.sin(rollRad);
  const rx = x * cr - py * sr;
  const ry = x * sr + py * cr;

  // Subtle perspective depth factor
  const persp = 1 / (1 - pz * 0.045);
  return {
    sx: cx + rx * pxPerRs * persp,
    sy: cy + ry * pxPerRs * persp,
    depth: pz, // > 0 in front of Saturn, < 0 behind Saturn
    scale: persp,
  };
}

/**
 * Stylized Saturn-captured eccentric comets & ring shepherd Prometheus.
 * Visual time acceleration factor scales physical hours down into calm graceful motion.
 */
export const SATURN_ORBITERS = [
  {
    id: 'prometheus',
    kind: 'moon',
    name: 'Prometheus',
    aRs: SATURN_CONSTANTS.prometheus.aRs,
    e: 0.0022,
    inc: 0.01,
    node: 0.0,
    argPeri: 0.0,
    meanAnomaly0: 1.1,
    color: 'rgba(255, 224, 186, 0.95)',
    tailColor: null,
  },
  {
    id: 'comet-c1',
    kind: 'comet',
    name: 'C/Kronos-1',
    aRs: 2.95,
    e: 0.42,
    inc: 0.48,
    node: 0.52,
    argPeri: 0.72,
    meanAnomaly0: 0.6,
    color: '#ffe8d0',
    tailColor: 'rgba(130, 210, 255, 0.78)', // ionized blue-cyan coma tail
    dustColor: 'rgba(255, 168, 92, 0.62)', // warm dust tail
  },
  {
    id: 'comet-c2',
    kind: 'comet',
    name: 'C/Cassini-2',
    aRs: 3.35,
    e: 0.51,
    inc: -0.62,
    node: 2.35,
    argPeri: 2.1,
    meanAnomaly0: 3.4,
    color: '#fff1e2',
    tailColor: 'rgba(110, 198, 255, 0.68)',
    dustColor: 'rgba(255, 128, 60, 0.56)',
  },
  {
    id: 'comet-c3',
    kind: 'comet',
    name: 'C/Iapetus-3',
    aRs: 2.68,
    e: 0.34,
    inc: 0.29,
    node: 4.15,
    argPeri: 4.6,
    meanAnomaly0: 4.9,
    color: '#ffdcc0',
    tailColor: 'rgba(165, 225, 255, 0.62)',
    dustColor: 'rgba(255, 150, 78, 0.5)',
  },
];

/**
 * Generates deterministic Keplerian ring ice particles spanning real C/B/A/F rings,
 * respecting the empty Cassini Division gap (1.950 - 2.030 R_s).
 */
export function buildRingIceParticles(count = 460) {
  const particles = [];
  let seed = 42019;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const { cInner, bInner, bOuter, aInner, aOuter, fRing } = SATURN_CONSTANTS.ringsRs;

  for (let i = 0; i < count; i += 1) {
    const roll = rand();
    let rRs;
    let baseAlpha;
    let warm;
    if (roll < 0.08) {
      // Faint C ring
      rRs = cInner + rand() * (bInner - cInner);
      baseAlpha = 0.24 + rand() * 0.24;
      warm = 0.35;
    } else if (roll < 0.62) {
      // Bright dense B ring
      rRs = bInner + rand() * (bOuter - bInner);
      baseAlpha = 0.45 + rand() * 0.48;
      warm = 0.72 + rand() * 0.25;
    } else if (roll < 0.92) {
      // Silky A ring (skips Cassini gap!)
      rRs = aInner + rand() * (aOuter - aInner);
      baseAlpha = 0.32 + rand() * 0.42;
      warm = 0.58 + rand() * 0.25;
    } else {
      // Crisp outer F ring catching starlight
      rRs = fRing + (rand() - 0.5) * 0.04;
      baseAlpha = 0.55 + rand() * 0.4;
      warm = 0.95;
    }

    // Keplerian angular speed omega = 2π / T(rRs)
    const omega = (2 * Math.PI) / orbitalPeriodSeconds(rRs);
    particles.push({
      rRs,
      angle: rand() * Math.PI * 2,
      omega,
      yOffset: (rand() - 0.5) * 0.035,
      size: roll > 0.92 ? 1.55 : 0.65 + rand() * 1.1,
      baseAlpha,
      warm,
      phase: rand() * Math.PI * 2,
    });
  }
  return particles;
}

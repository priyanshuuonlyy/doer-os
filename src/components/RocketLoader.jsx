import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import {
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Fog,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Points,
  PointsMaterial,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';

const PROFILE_LABELS = {
  short: 'ignite',
  medium: 'cruise',
  long: 'ascent',
};

const FLIGHT_PROFILES = {
  short: {
    hold: 0.05,
    end: new Vector3(-1.8, 0.2, 0.2),
    wobble: 0.18,
  },
  medium: {
    hold: 0.12,
    end: new Vector3(-2.8, -0.3, 0.1),
    wobble: 0.28,
  },
  long: {
    hold: 0.26,
    end: new Vector3(-3.6, -1.1, 0),
    wobble: 0.42,
  },
};

function easeOutCubic(value) {
  return 1 - (1 - value) ** 3;
}

function disposeScene(scene) {
  scene.traverse((child) => {
    if (child.geometry) {
      child.geometry.dispose();
    }

    if (Array.isArray(child.material)) {
      child.material.forEach((material) => material.dispose());
      return;
    }

    child.material?.dispose?.();
  });
}

function updateExhaustPositions(array, time, intensity) {
  for (let index = 0; index < array.length; index += 3) {
    const seed = index / 3;
    array[index] = Math.sin(seed * 0.38 + time * 0.0024) * 0.16 * intensity;
    array[index + 1] = -1.2 - ((seed * 0.06 + time * 0.0018 * intensity) % 3.4);
    array[index + 2] = Math.cos(seed * 0.44 + time * 0.0017) * 0.18 * intensity;
  }
}

function createRocketScene(scene) {
  const rocketGroup = new Group();
  scene.add(rocketGroup);

  const shellMaterial = new MeshPhysicalMaterial({
    color: 0xcfe5ff,
    emissive: 0x0d243b,
    emissiveIntensity: 0.28,
    metalness: 0.4,
    roughness: 0.16,
    transparent: true,
    opacity: 0.92,
  });

  const accentMaterial = new MeshStandardMaterial({
    color: 0x59b6ff,
    emissive: 0x113552,
    emissiveIntensity: 0.5,
    metalness: 0.42,
    roughness: 0.22,
  });

  const flameMaterial = new MeshBasicMaterial({
    color: 0xff7f4f,
    transparent: true,
    opacity: 0.82,
  });

  const body = new Mesh(
    new CylinderGeometry(0.28, 0.34, 1.6, 24),
    shellMaterial,
  );
  rocketGroup.add(body);

  const nose = new Mesh(
    new ConeGeometry(0.28, 0.72, 24),
    accentMaterial,
  );
  nose.position.y = 1.12;
  rocketGroup.add(nose);

  const windowRing = new Mesh(
    new TorusGeometry(0.16, 0.04, 16, 48),
    accentMaterial,
  );
  windowRing.position.set(0, 0.25, 0.31);
  windowRing.rotation.x = Math.PI / 2;
  rocketGroup.add(windowRing);

  const windowGlass = new Mesh(
    new SphereGeometry(0.13, 16, 16),
    new MeshBasicMaterial({
      color: 0xa5f4ff,
      transparent: true,
      opacity: 0.9,
    }),
  );
  windowGlass.position.set(0, 0.25, 0.32);
  rocketGroup.add(windowGlass);

  const finGeometry = new BoxGeometry(0.08, 0.42, 0.4);

  [-0.22, 0.22].forEach((offset) => {
    const fin = new Mesh(finGeometry, accentMaterial);
    fin.position.set(offset, -0.62, 0);
    fin.rotation.z = offset > 0 ? -0.38 : 0.38;
    rocketGroup.add(fin);
  });

  const tailFin = new Mesh(
    new BoxGeometry(0.38, 0.42, 0.08),
    accentMaterial,
  );
  tailFin.position.set(0, -0.65, -0.14);
  rocketGroup.add(tailFin);

  const nozzle = new Mesh(
    new CylinderGeometry(0.13, 0.18, 0.18, 24),
    accentMaterial,
  );
  nozzle.position.y = -0.92;
  rocketGroup.add(nozzle);

  const flame = new Mesh(
    new ConeGeometry(0.18, 0.72, 24),
    flameMaterial,
  );
  flame.position.y = -1.25;
  flame.rotation.z = Math.PI;
  rocketGroup.add(flame);

  const glow = new Mesh(
    new SphereGeometry(0.22, 18, 18),
    new MeshBasicMaterial({
      color: 0xffb26f,
      transparent: true,
      opacity: 0.72,
    }),
  );
  glow.position.y = -1.12;
  glow.scale.set(1.1, 1.8, 1.1);
  rocketGroup.add(glow);

  const exhaustGeometry = new BufferGeometry();
  const exhaustPositions = new Float32Array(180 * 3);
  updateExhaustPositions(exhaustPositions, 0, 1);
  exhaustGeometry.setAttribute(
    'position',
    new BufferAttribute(exhaustPositions, 3),
  );

  const exhaust = new Points(
    exhaustGeometry,
    new PointsMaterial({
      color: 0xffdcc5,
      size: 0.055,
      transparent: true,
      opacity: 0.8,
    }),
  );
  rocketGroup.add(exhaust);

  return { exhaustGeometry, exhaustPositions, flame, glow, rocketGroup };
}

function createStarField(scene) {
  const geometry = new BufferGeometry();
  const positions = new Float32Array(320 * 3);

  for (let index = 0; index < positions.length; index += 3) {
    positions[index] = (Math.random() - 0.35) * 12;
    positions[index + 1] = (Math.random() - 0.5) * 7;
    positions[index + 2] = (Math.random() - 0.5) * 4;
  }

  geometry.setAttribute('position', new BufferAttribute(positions, 3));

  const points = new Points(
    geometry,
    new PointsMaterial({
      color: 0x9fd8ff,
      size: 0.028,
      transparent: true,
      opacity: 0.6,
    }),
  );

  scene.add(points);
}

function RocketLoader({
  durationMs,
  onBypass,
  onReset,
  profile,
  progress,
  status,
  visible,
}) {
  const canvasRef = useRef(null);
  const profileRef = useRef(profile);
  const progressRef = useRef(progress);
  const [showRecovery, setShowRecovery] = useState(false);

  useEffect(() => {
    profileRef.current = profile;
    progressRef.current = progress;
  }, [profile, progress]);

  useEffect(() => {
    if (!visible) {
      setShowRecovery(false);
      return undefined;
    }

    const timer = window.setTimeout(() => {
      setShowRecovery(true);
    }, 4500);

    return () => {
      window.clearTimeout(timer);
    };
  }, [visible]);

  useEffect(() => {
    if (!visible || !canvasRef.current) {
      return undefined;
    }

    const canvas = canvasRef.current;
    const renderer = new WebGLRenderer({
      alpha: true,
      antialias: true,
      canvas,
      powerPreference: 'high-performance',
    });
    const scene = new Scene();
    scene.fog = new Fog(0x05111b, 5.5, 11.5);

    const camera = new PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 0.1, 8.3);

    const ambientLight = new AmbientLight(0xb9dfff, 1.35);
    const keyLight = new PointLight(0x63c6ff, 32, 18, 2);
    keyLight.position.set(2.4, 2.8, 4.8);
    const rimLight = new PointLight(0xff9763, 28, 16, 2);
    rimLight.position.set(-2.2, -2.4, 4.2);

    scene.add(ambientLight, keyLight, rimLight);
    createStarField(scene);

    const { exhaustGeometry, exhaustPositions, flame, glow, rocketGroup } =
      createRocketScene(scene);

    const ring = new Mesh(
      new TorusGeometry(3.8, 0.05, 16, 120),
      new MeshBasicMaterial({
        color: 0x77d7ff,
        transparent: true,
        opacity: 0.16,
      }),
    );
    ring.rotation.x = Math.PI / 3.2;
    ring.position.set(-0.5, 0.2, -1.5);
    scene.add(ring);
    const rocketStart = new Vector3(3.1, 2.1, -1.2);

    const resize = () => {
      const parent = canvas.parentElement;
      const width = parent?.clientWidth ?? window.innerWidth;
      const height = parent?.clientHeight ?? window.innerHeight;

      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };

    resize();
    window.addEventListener('resize', resize);

    let frameId = 0;

    const tick = (time) => {
      const activeProfile =
        FLIGHT_PROFILES[profileRef.current] ?? FLIGHT_PROFILES.medium;
      const baseProgress = progressRef.current;
      const flightProgress = Math.max(
        (baseProgress - activeProfile.hold) / (1 - activeProfile.hold),
        0,
      );
      const eased = easeOutCubic(Math.min(flightProgress, 1));
      const intensity =
        profileRef.current === 'long' && baseProgress < activeProfile.hold
          ? 1.2
          : 0.78 + (1 - Math.min(baseProgress, 1)) * 0.42;

      rocketGroup.position.lerpVectors(rocketStart, activeProfile.end, eased);
      rocketGroup.position.y +=
        Math.sin(time * 0.0016 + eased * Math.PI * 2) *
        activeProfile.wobble *
        (1 - eased * 0.65);
      rocketGroup.rotation.z = -0.44 - eased * 0.82;
      rocketGroup.rotation.x = 0.08 + Math.sin(time * 0.0011) * 0.05;
      rocketGroup.scale.setScalar(1 - baseProgress * 0.08);

      flame.scale.set(1, 0.9 + intensity * 0.9, 1);
      flame.material.opacity = 0.4 + intensity * 0.26;
      glow.scale.set(
        1 + intensity * 0.35,
        1.4 + intensity * 0.8,
        1 + intensity * 0.35,
      );
      glow.material.opacity = 0.42 + intensity * 0.3;
      ring.material.opacity = Math.max(0.08, 0.22 - baseProgress * 0.12);
      ring.rotation.z += 0.0022;

      updateExhaustPositions(exhaustPositions, time, intensity);
      exhaustGeometry.attributes.position.needsUpdate = true;

      if (baseProgress >= 0.92) {
        const dissolve = (baseProgress - 0.92) / 0.08;
        rocketGroup.traverse((child) => {
          if (child.material?.transparent !== undefined) {
            child.material.opacity = Math.max(
              0,
              (1 - dissolve) * (child.material.opacity ?? 1),
            );
          }
        });
      }

      renderer.render(scene, camera);
      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
      disposeScene(scene);
      renderer.dispose();
    };
  }, [visible]);

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          animate={{ opacity: 1 }}
          className="rocket-loader"
          exit={{ opacity: 0, transition: { duration: 0.55 } }}
          initial={{ opacity: 0 }}
        >
          <div className="rocket-loader-visual">
            <canvas className="rocket-loader-canvas" ref={canvasRef} />
          </div>

          <motion.div
            animate={{ opacity: 1, y: 0 }}
            className="rocket-loader-copy"
            initial={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.55, ease: [0.2, 0.9, 0.2, 1] }}
          >
            <span className="loader-tag">{PROFILE_LABELS[profile]}</span>
            <h2>{status}</h2>
            <p>
              Rocket trajectory is stretching across a {Math.round(durationMs)}ms
              boot window, then dissolving back into the dashboard.
            </p>

            <div className="loader-progress">
              <motion.div
                animate={{ width: `${Math.max(progress * 100, 6)}%` }}
                className="loader-progress-fill"
              />
            </div>

            {showRecovery ? (
              <div className="loader-recovery-actions">
                <button className="source-action" onClick={onBypass} type="button">
                  Open dashboard now
                </button>
                <button
                  className="source-action source-action-ghost"
                  onClick={onReset}
                  type="button"
                >
                  Reset saved state
                </button>
              </div>
            ) : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export default RocketLoader;

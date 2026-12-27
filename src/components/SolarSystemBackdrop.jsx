import { useEffect, useRef } from 'react';
import {
  AdditiveBlending,
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  Color,
  Fog,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Points,
  PointsMaterial,
  Raycaster,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';

const PLANET_CONFIGS = [
  {
    atmosphere: 0xaeb7cc,
    axialTilt: 0.06,
    color: 0x9c9fa7,
    distance: 2.85,
    emissive: 0x191d28,
    name: 'Mercury',
    moonCount: 0,
    navTarget: {
      label: 'Chat',
      targetId: 'chat',
      targetType: 'page',
    },
    orbitTilt: -0.08,
    phase: 0.2,
    radius: 0.16,
    rotationSpeed: 0.0042,
    segments: 28,
    speed: 0.00078,
  },
  {
    atmosphere: 0xf2bd9d,
    axialTilt: 0.14,
    color: 0xd99b73,
    distance: 3.95,
    emissive: 0x37261d,
    name: 'Venus',
    moonCount: 0,
    navTarget: {
      label: 'Voice',
      targetId: 'voice',
      targetType: 'page',
    },
    orbitTilt: -0.02,
    phase: 0.7,
    radius: 0.26,
    rotationSpeed: 0.0037,
    segments: 30,
    speed: 0.0006,
  },
  {
    atmosphere: 0x95dcff,
    axialTilt: 0.38,
    color: 0x3d78ff,
    emissive: 0x11274d,
    name: 'Earth',
    moonCount: 1,
    navTarget: {
      label: 'Research',
      targetId: 'research',
      targetType: 'page',
    },
    orbitTilt: 0.1,
    phase: 1.25,
    radius: 0.28,
    distance: 5.1,
    rotationSpeed: 0.0033,
    segments: 32,
    speed: 0.00046,
  },
  {
    atmosphere: 0xffb2a2,
    axialTilt: 0.22,
    color: 0xb5523c,
    distance: 6.15,
    emissive: 0x381512,
    name: 'Mars',
    moonCount: 2,
    navTarget: {
      label: 'Run',
      targetId: 'run',
      targetType: 'page',
    },
    orbitTilt: -0.12,
    phase: 1.8,
    radius: 0.22,
    rotationSpeed: 0.0031,
    segments: 30,
    speed: 0.00034,
  },
  {
    atmosphere: 0xf9d9bc,
    axialTilt: 0.2,
    color: 0xb88751,
    distance: 8.15,
    emissive: 0x3b2816,
    name: 'Jupiter',
    moonCount: 3,
    navTarget: {
      label: 'Gmail',
      targetId: 'gmail',
      targetType: 'service',
    },
    orbitTilt: 0.07,
    phase: 2.45,
    radius: 0.72,
    rotationSpeed: 0.0018,
    segments: 44,
    speed: 0.00017,
  },
  {
    atmosphere: 0xffe3c5,
    axialTilt: 0.44,
    color: 0xcfa47c,
    distance: 10.75,
    emissive: 0x443122,
    name: 'Saturn',
    moonCount: 4,
    navTarget: {
      label: 'Media',
      targetId: 'media',
      targetType: 'page',
    },
    orbitTilt: -0.15,
    phase: 3.2,
    radius: 0.64,
    ring: true,
    ringColor: 0xe8c699,
    ringCount: 1200,
    ringRadius: 1.44,
    ringSpread: 0.3,
    ringTube: 0.065,
    rotationSpeed: 0.00145,
    segments: 48,
    speed: 0.00011,
  },
  {
    atmosphere: 0xbdf5ff,
    axialTilt: -0.32,
    color: 0x83d6ff,
    distance: 13.15,
    emissive: 0x132f48,
    name: 'Uranus',
    moonCount: 2,
    navTarget: {
      label: 'Focus Graph',
      targetId: 'focus-graph',
      targetType: 'widget',
    },
    orbitTilt: 0.16,
    phase: 3.9,
    radius: 0.48,
    ring: true,
    ringColor: 0x9ddff8,
    ringCount: 720,
    ringRadius: 0.92,
    ringSpread: 0.13,
    ringTube: 0.03,
    rotationSpeed: 0.0012,
    segments: 38,
    speed: 0.000085,
  },
  {
    atmosphere: 0x87c9ff,
    axialTilt: 0.28,
    color: 0x4f89ff,
    distance: 15.35,
    emissive: 0x12274d,
    name: 'Neptune',
    moonCount: 1,
    navTarget: {
      label: 'Trend Vector',
      targetId: 'trend-vector',
      targetType: 'widget',
    },
    orbitTilt: -0.1,
    phase: 4.65,
    radius: 0.46,
    rotationSpeed: 0.00115,
    segments: 38,
    speed: 0.000072,
  },
];

const GALAXY_CONFIGS = [
  {
    arms: 5,
    coreColor: 0xbfe2ff,
    edgeColor: 0x5469ff,
    opacity: 0.16,
    position: [-19, 7.5, -44],
    radius: 18,
    rotation: [0.42, 0.18, -0.28],
    rotationSpeed: 0.00022,
    size: 0.13,
    spin: 3.3,
    thickness: 1.8,
  },
  {
    arms: 4,
    coreColor: 0xffe0ae,
    edgeColor: 0xff7b8e,
    opacity: 0.13,
    position: [21, -6, -38],
    radius: 14,
    rotation: [-0.58, -0.18, 0.36],
    rotationSpeed: -0.00018,
    size: 0.11,
    spin: 3.8,
    thickness: 1.4,
  },
];

const NEBULA_CONFIGS = [
  {
    colorA: 0x7ab6ff,
    colorB: 0x8af6ff,
    count: 900,
    opacity: 0.08,
    position: [-8.5, 3.6, -26],
    rotation: [0.2, -0.1, 0.3],
    scale: [11, 3.8, 8],
    size: 0.82,
  },
  {
    colorA: 0xffa873,
    colorB: 0xff77a8,
    count: 820,
    opacity: 0.06,
    position: [9.6, -4.2, -22],
    rotation: [-0.26, 0.18, -0.24],
    scale: [9.2, 3.2, 7],
    size: 0.76,
  },
];

function disposeScene(scene) {
  scene.traverse((child) => {
    child.geometry?.dispose?.();

    if (Array.isArray(child.material)) {
      child.material.forEach((material) => material.dispose?.());
      return;
    }

    child.material?.dispose?.();
  });
}

function createParticleField({
  count,
  depth,
  opacity,
  palette,
  size,
  spreadX,
  spreadY,
}) {
  const geometry = new BufferGeometry();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const tint = new Color();

  for (let index = 0; index < count; index += 1) {
    const offset = index * 3;
    const swatch = palette[Math.floor(Math.random() * palette.length)];

    positions[offset] = (Math.random() - 0.5) * spreadX;
    positions[offset + 1] = (Math.random() - 0.5) * spreadY;
    positions[offset + 2] = -Math.random() * depth;

    tint.setHex(swatch);
    colors[offset] = tint.r;
    colors[offset + 1] = tint.g;
    colors[offset + 2] = tint.b;
  }

  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));

  const points = new Points(
    geometry,
    new PointsMaterial({
      blending: AdditiveBlending,
      depthWrite: false,
      opacity,
      size,
      sizeAttenuation: true,
      transparent: true,
      vertexColors: true,
    }),
  );

  return {
    depth,
    points,
    positions,
    spreadX,
    spreadY,
  };
}

function advanceParticleField(field, speed, lateralShift) {
  for (let index = 0; index < field.positions.length; index += 3) {
    field.positions[index] += lateralShift;
    field.positions[index + 2] += speed;

    if (field.positions[index + 2] > 14) {
      field.positions[index] = (Math.random() - 0.5) * field.spreadX;
      field.positions[index + 1] = (Math.random() - 0.5) * field.spreadY;
      field.positions[index + 2] = -field.depth;
    }
  }

  field.points.geometry.attributes.position.needsUpdate = true;
}

function createParticleHalo(radius, color, opacity, size, segments = 22) {
  const geometry = new SphereGeometry(radius, segments, segments);

  return new Points(
    geometry,
    new PointsMaterial({
      blending: AdditiveBlending,
      color,
      depthWrite: false,
      opacity,
      size,
      sizeAttenuation: true,
      transparent: true,
    }),
  );
}

function createPointOrbitalRing(distance, color, opacity = 0.08, count = 360) {
  const geometry = new BufferGeometry();
  const positions = new Float32Array(count * 3);

  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2;
    const offset = index * 3;

    positions[offset] = Math.cos(angle) * distance;
    positions[offset + 1] = 0;
    positions[offset + 2] = Math.sin(angle) * distance;
  }

  geometry.setAttribute('position', new BufferAttribute(positions, 3));

  const ring = new Points(
    geometry,
    new PointsMaterial({
      color,
      depthWrite: false,
      opacity,
      size: 0.052,
      transparent: true,
    }),
  );
  ring.rotation.x = Math.PI / 2;

  return ring;
}

function createParticleRing(radius, spread, count, color, size) {
  const geometry = new BufferGeometry();
  const positions = new Float32Array(count * 3);

  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const ringRadius = radius + (Math.random() - 0.5) * spread;
    const verticalOffset = (Math.random() - 0.5) * spread * 0.2;
    const offset = index * 3;

    positions[offset] = Math.cos(angle) * ringRadius;
    positions[offset + 1] = verticalOffset;
    positions[offset + 2] = Math.sin(angle) * ringRadius;
  }

  geometry.setAttribute('position', new BufferAttribute(positions, 3));

  return new Points(
    geometry,
    new PointsMaterial({
      blending: AdditiveBlending,
      color,
      depthWrite: false,
      opacity: 0.34,
      size,
      sizeAttenuation: true,
      transparent: true,
    }),
  );
}

function createAsteroidBelt() {
  const group = new Group();
  const geometry = new BufferGeometry();
  const count = 1400;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const tint = new Color();
  const innerRadius = 7.2;
  const outerRadius = 8.9;
  const palette = [0xcab79d, 0x8ab9ff, 0xffc79e];

  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = MathUtils.lerp(innerRadius, outerRadius, Math.random());
    const verticalOffset = (Math.random() - 0.5) * 0.35;
    const offset = index * 3;
    const swatch = palette[Math.floor(Math.random() * palette.length)];

    positions[offset] = Math.cos(angle) * radius;
    positions[offset + 1] = verticalOffset;
    positions[offset + 2] = Math.sin(angle) * radius;

    tint.setHex(swatch);
    colors[offset] = tint.r;
    colors[offset + 1] = tint.g;
    colors[offset + 2] = tint.b;
  }

  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));

  const particles = new Points(
    geometry,
    new PointsMaterial({
      blending: AdditiveBlending,
      depthWrite: false,
      opacity: 0.22,
      size: 0.052,
      sizeAttenuation: true,
      transparent: true,
      vertexColors: true,
    }),
  );
  particles.rotation.x = Math.PI / 2.15;
  particles.rotation.z = 0.14;
  group.add(particles);

  return {
    group,
    particles,
  };
}

function createGalaxySwirl(config) {
  const group = new Group();
  const geometry = new BufferGeometry();
  const count = Math.round(config.radius * 210);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const innerColor = new Color(config.coreColor);
  const outerColor = new Color(config.edgeColor);
  const tint = new Color();

  for (let index = 0; index < count; index += 1) {
    const offset = index * 3;
    const radialProgress = Math.pow(Math.random(), 0.62);
    const radius = radialProgress * config.radius;
    const branch = (index % config.arms) / config.arms;
    const baseAngle = branch * Math.PI * 2;
    const spinAngle = radius * config.spin * 0.24;
    const chaos = (Math.random() - 0.5) * 1.8 * (1 - radialProgress);
    const angle = baseAngle + spinAngle + chaos;

    positions[offset] = Math.cos(angle) * radius + (Math.random() - 0.5) * 1.3;
    positions[offset + 1] =
      (Math.random() - 0.5) * config.thickness +
      Math.sin(angle * 1.6) * 0.28 * (1 - radialProgress);
    positions[offset + 2] = Math.sin(angle) * radius + (Math.random() - 0.5) * 1.3;

    tint.copy(innerColor).lerp(outerColor, radialProgress);
    colors[offset] = tint.r;
    colors[offset + 1] = tint.g;
    colors[offset + 2] = tint.b;
  }

  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));

  const particles = new Points(
    geometry,
    new PointsMaterial({
      blending: AdditiveBlending,
      depthWrite: false,
      opacity: config.opacity,
      size: config.size,
      sizeAttenuation: true,
      transparent: true,
      vertexColors: true,
    }),
  );
  const coreGlow = new Mesh(
    new SphereGeometry(config.radius * 0.1, 30, 30),
    new MeshBasicMaterial({
      blending: AdditiveBlending,
      color: config.coreColor,
      opacity: 0.09,
      transparent: true,
    }),
  );

  group.position.set(...config.position);
  group.rotation.set(...config.rotation);
  group.add(particles, coreGlow);

  return {
    basePosition: new Vector3(...config.position),
    drift: 0.55,
    group,
    rotationSpeed: config.rotationSpeed,
  };
}

function createNebulaCloud(config) {
  const group = new Group();
  const geometry = new BufferGeometry();
  const positions = new Float32Array(config.count * 3);
  const colors = new Float32Array(config.count * 3);
  const tint = new Color();
  const colorA = new Color(config.colorA);
  const colorB = new Color(config.colorB);

  for (let index = 0; index < config.count; index += 1) {
    const offset = index * 3;
    const x = (Math.random() - 0.5) * config.scale[0];
    const y = (Math.random() - 0.5) * config.scale[1];
    const z = (Math.random() - 0.5) * config.scale[2];
    const density = Math.random();

    positions[offset] = x;
    positions[offset + 1] = y;
    positions[offset + 2] = z;

    tint.copy(colorA).lerp(colorB, density);
    colors[offset] = tint.r;
    colors[offset + 1] = tint.g;
    colors[offset + 2] = tint.b;
  }

  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));

  const points = new Points(
    geometry,
    new PointsMaterial({
      blending: AdditiveBlending,
      depthWrite: false,
      opacity: config.opacity,
      size: config.size,
      sizeAttenuation: true,
      transparent: true,
      vertexColors: true,
    }),
  );

  group.position.set(...config.position);
  group.rotation.set(...config.rotation);
  group.add(points);

  return {
    basePosition: new Vector3(...config.position),
    drift: 0.28,
    group,
    rotationSpeed: 0.00009,
  };
}

function createSunCluster() {
  const cluster = new Group();

  const core = new Mesh(
    new SphereGeometry(1.85, 72, 72),
    new MeshPhysicalMaterial({
      clearcoat: 0.86,
      clearcoatRoughness: 0.26,
      color: 0xffd28f,
      emissive: 0xff7f45,
      emissiveIntensity: 1.42,
      metalness: 0.03,
      roughness: 0.34,
      transmission: 0.05,
    }),
  );
  const particleShell = createParticleHalo(2.3, 0xffd7a6, 0.3, 0.07, 28);
  const innerCorona = new Mesh(
    new SphereGeometry(2.7, 48, 48),
    new MeshBasicMaterial({
      blending: AdditiveBlending,
      color: 0xff9a50,
      opacity: 0.12,
      transparent: true,
    }),
  );
  const outerCorona = new Mesh(
    new SphereGeometry(4.5, 48, 48),
    new MeshBasicMaterial({
      blending: AdditiveBlending,
      color: 0xffbf8c,
      opacity: 0.045,
      transparent: true,
    }),
  );
  const lens = new Mesh(
    new TorusGeometry(5.1, 0.06, 16, 180),
    new MeshBasicMaterial({
      blending: AdditiveBlending,
      color: 0x8dd9ff,
      opacity: 0.09,
      transparent: true,
    }),
  );
  lens.rotation.x = Math.PI / 2.5;
  const hitSphere = new Mesh(
    new SphereGeometry(2.9, 24, 24),
    new MeshBasicMaterial({
      opacity: 0,
      transparent: true,
    }),
  );
  hitSphere.userData.doerTarget = {
    label: 'Home',
    targetId: 'home',
    targetType: 'page',
  };
  hitSphere.userData.doerName = 'Sun';

  cluster.add(core, particleShell, innerCorona, outerCorona, lens, hitSphere);

  return {
    cluster,
    core,
    hitSphere,
    innerCorona,
    lens,
    outerCorona,
    particleShell,
  };
}

function createPlanet(config) {
  const orbitPlane = new Group();
  orbitPlane.rotation.x = config.orbitTilt;

  const pivot = new Group();
  orbitPlane.add(pivot);

  const anchor = new Group();
  anchor.position.set(config.distance, 0, 0);
  pivot.add(anchor);

  const sphere = new Mesh(
    new SphereGeometry(config.radius, config.segments, config.segments),
    new MeshStandardMaterial({
      color: config.color,
      emissive: config.emissive,
      emissiveIntensity: 0.42,
      metalness: 0.08,
      roughness: 0.8,
    }),
  );
  sphere.rotation.z = config.axialTilt;
  sphere.userData.doerTarget = config.navTarget;
  sphere.userData.doerName = config.name;
  anchor.add(sphere);
  const hitSphere = new Mesh(
    new SphereGeometry(config.radius * 1.72, 18, 18),
    new MeshBasicMaterial({
      opacity: 0,
      transparent: true,
    }),
  );
  hitSphere.userData.doerTarget = config.navTarget;
  hitSphere.userData.doerName = config.name;
  anchor.add(hitSphere);

  const atmosphere = new Mesh(
    new SphereGeometry(config.radius * 1.1, 28, 28),
    new MeshBasicMaterial({
      blending: AdditiveBlending,
      color: config.atmosphere,
      opacity: 0.18,
      transparent: true,
    }),
  );
  const particleHalo = createParticleHalo(
    config.radius * 1.22,
    config.atmosphere,
    0.28,
    config.radius < 0.3 ? 0.04 : 0.052,
  );
  anchor.add(atmosphere, particleHalo);

  let ring = null;
  let ringParticles = null;

  if (config.ring) {
    ring = new Mesh(
      new TorusGeometry(config.ringRadius, config.ringTube, 18, 220),
      new MeshBasicMaterial({
        blending: AdditiveBlending,
        color: config.ringColor,
        opacity: 0.3,
        transparent: true,
      }),
    );
    ring.rotation.x = Math.PI / 2.2;
    ring.rotation.y = 0.34;
    ringParticles = createParticleRing(
      config.ringRadius,
      config.ringSpread,
      config.ringCount,
      config.ringColor,
      0.034,
    );
    ringParticles.rotation.x = Math.PI / 2.2;
    ringParticles.rotation.y = 0.34;
    anchor.add(ring, ringParticles);
  }

  const moons = Array.from({ length: config.moonCount ?? 0 }, (_, moonIndex) => {
    const moonPivot = new Group();
    const moonAnchor = new Group();
    const moonRadius = Math.max(config.radius * (0.11 + moonIndex * 0.02), 0.04);
    const moonDistance = config.radius * (2 + moonIndex * 0.55);
    const moon = new Mesh(
      new SphereGeometry(moonRadius, 14, 14),
      new MeshStandardMaterial({
        color: 0xcfd9ea,
        emissive: 0x243249,
        emissiveIntensity: 0.18,
        metalness: 0.04,
        roughness: 0.92,
      }),
    );

    moonAnchor.position.set(moonDistance, 0, 0);
    moonAnchor.add(moon);
    moonPivot.add(moonAnchor);
    moonPivot.rotation.z = Math.random() * Math.PI * 2;
    anchor.add(moonPivot);

    return {
      anchor: moonAnchor,
      phase: moonIndex * 1.8 + Math.random(),
      pivot: moonPivot,
      speed: 0.0009 + moonIndex * 0.00018,
    };
  });

  const orbitRing = createPointOrbitalRing(config.distance, 0x80c8ff);
  orbitPlane.add(orbitRing);

  return {
    ...config,
    anchor,
    atmosphere,
    moons,
    orbitPlane,
    particleHalo,
    pivot,
    hitSphere,
    ring,
    ringParticles,
    sphere,
  };
}

function SolarSystemBackdrop() {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!canvasRef.current) {
      return undefined;
    }

    const canvas = canvasRef.current;
    const scene = new Scene();
    scene.fog = new Fog(0x000000, 34, 108); // Changed to pure black for AMOLED mode

    const camera = new PerspectiveCamera(43, 1, 0.1, 180);
    camera.position.set(0, 0.16, 19.2);

    const renderer = new WebGLRenderer({
      alpha: true,
      antialias: true,
      canvas,
      powerPreference: 'high-performance',
    });
    renderer.setClearColor(0x000000, 0);

    const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReducedMotion = reduceMotionQuery.matches;

    const pointerTarget = new Vector2(0, 0);
    const pointerRay = new Vector2(2, 2);
    const pointerCurrent = new Vector2(0, 0);
    const lookAtTarget = new Vector3();
    const baseLookAt = new Vector3(-1.8, 0.1, -13.2);
    const hoverScale = new Vector3();
    const raycaster = new Raycaster();
    let scrollTarget = 0;
    let scrollCurrent = 0;
    let wheelDrift = 0;
    let hoveredInteractive = null;

    const root = new Group();
    root.position.set(-2.1, 0.18, -14.8);
    root.scale.setScalar(1.08);
    scene.add(root);

    const galaxies = GALAXY_CONFIGS.map((config) => createGalaxySwirl(config));
    galaxies.forEach((galaxy) => scene.add(galaxy.group));

    const nebulae = NEBULA_CONFIGS.map((config) => createNebulaCloud(config));
    nebulae.forEach((nebula) => scene.add(nebula.group));

    const ambientLight = new AmbientLight(0x86a8ff, 1.34);
    const sunLight = new PointLight(0xffba78, 132, 160, 1.6);
    sunLight.position.set(-1.4, 0.3, -10.2);
    const rimLight = new PointLight(0x72e0ff, 34, 86, 1.6);
    rimLight.position.set(11.5, 4.8, 5.5);
    const galaxyLight = new PointLight(0x7f95ff, 22, 132, 1.5);
    galaxyLight.position.set(-20, 9, -36);
    scene.add(ambientLight, sunLight, rimLight, galaxyLight);

    const starFieldFar = createParticleField({
      count: 2200,
      depth: 170,
      opacity: 0.62,
      palette: [0xffffff, 0xb8e4ff, 0xffdfb3, 0x8fdfff],
      size: 0.11,
      spreadX: 120,
      spreadY: 82,
    });
    const starFieldMid = createParticleField({
      count: 1600,
      depth: 120,
      opacity: 0.28,
      palette: [0xffffff, 0x9fcfff, 0xffcaa8, 0x86ffe4],
      size: 0.16,
      spreadX: 96,
      spreadY: 64,
    });
    const dustField = createParticleField({
      count: 760,
      depth: 96,
      opacity: 0.12,
      palette: [0x7bb6ff, 0xffa873, 0x8cfde3],
      size: 0.42,
      spreadX: 84,
      spreadY: 48,
    });
    scene.add(starFieldFar.points, starFieldMid.points, dustField.points);

    const asteroidBelt = createAsteroidBelt();
    root.add(asteroidBelt.group);

    const sunCluster = createSunCluster();
    sunCluster.cluster.position.set(0, 0.14, 0);
    root.add(sunCluster.cluster);

    const planets = PLANET_CONFIGS.map((config) => createPlanet(config));
    planets.forEach((planet) => root.add(planet.orbitPlane));
    const interactiveBodies = [
      {
        halo: sunCluster.particleShell,
        mesh: sunCluster.hitSphere,
        name: 'Sun',
        primary: sunCluster.core,
        target: sunCluster.hitSphere.userData.doerTarget,
      },
      ...planets.map((planet) => ({
        halo: planet.particleHalo,
        mesh: planet.hitSphere,
        name: planet.name,
        primary: planet.sphere,
        ring: planet.ringParticles ?? planet.ring ?? null,
        target: planet.navTarget,
      })),
    ];

    const resize = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const pixelRatioCap = width > 1800 ? 1.9 : width > 1280 ? 1.6 : 1.3;

      renderer.setPixelRatio(Math.min(window.devicePixelRatio, pixelRatioCap));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };

    const syncMotionPreference = (event) => {
      prefersReducedMotion = event.matches;
    };

    const handlePointerMove = (event) => {
      pointerTarget.set(
        (event.clientX / window.innerWidth) * 2 - 1,
        (event.clientY / window.innerHeight) * 2 - 1,
      );
      pointerRay.set(
        (event.clientX / window.innerWidth) * 2 - 1,
        -(event.clientY / window.innerHeight) * 2 + 1,
      );
    };

    const handlePointerLeave = () => {
      pointerTarget.set(0, 0);
      pointerRay.set(2, 2);
      hoveredInteractive = null;
      canvas.style.cursor = 'default';
    };

    const handleScroll = () => {
      const scrollRoot = document.documentElement;
      const maxScroll = Math.max(scrollRoot.scrollHeight - window.innerHeight, 1);
      scrollTarget = MathUtils.clamp(window.scrollY / maxScroll, 0, 1);
    };

    const handleWheel = (event) => {
      wheelDrift = MathUtils.clamp(
        wheelDrift + event.deltaY * 0.00045,
        -0.95,
        0.95,
      );
    };

    const handleCanvasClick = () => {
      if (!hoveredInteractive?.target) {
        return;
      }

      window.dispatchEvent(
        new CustomEvent('doer:planet-select', {
          detail: {
            ...hoveredInteractive.target,
            planetName: hoveredInteractive.name,
          },
        }),
      );
    };

    resize();
    handleScroll();

    window.addEventListener('resize', resize);
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave);
    canvas.addEventListener('click', handleCanvasClick);
    reduceMotionQuery.addEventListener?.('change', syncMotionPreference);

    let frameId = 0;

    const tick = (time) => {
      const slowFactor = prefersReducedMotion ? 0.34 : 1;
      const seconds = time * 0.001;
      const scrollLerp = prefersReducedMotion ? 0.02 : 0.06;
      const wheelRelease = prefersReducedMotion ? 0.82 : 0.9;

      pointerCurrent.lerp(pointerTarget, prefersReducedMotion ? 0.016 : 0.048);
      scrollCurrent = MathUtils.lerp(scrollCurrent, scrollTarget, scrollLerp);
      wheelDrift *= wheelRelease;

      const scrollBand = (scrollCurrent - 0.5) * 2;
      const travelBias = scrollBand * 1.9 + wheelDrift * 0.72;

      camera.position.x = MathUtils.lerp(
        camera.position.x,
        pointerCurrent.x * 2.5 + Math.sin(seconds * 0.11) * 0.36,
        0.05,
      );
      camera.position.y = MathUtils.lerp(
        camera.position.y,
        -pointerCurrent.y * 1.4 - scrollBand * 1.35 + Math.cos(seconds * 0.08) * 0.24,
        0.05,
      );
      camera.position.z = MathUtils.lerp(
        camera.position.z,
        19.2 -
          Math.sin(seconds * 0.06) * 0.55 -
          pointerCurrent.length() * 0.78 -
          scrollBand * 2.8 -
          wheelDrift * 0.8,
        0.026,
      );

      lookAtTarget.copy(baseLookAt);
      lookAtTarget.x += pointerCurrent.x * 2.1;
      lookAtTarget.y += -pointerCurrent.y * 1.15 + scrollBand * 0.82;
      lookAtTarget.z += Math.sin(seconds * 0.04) * 1.4 - scrollBand * 2.1;
      camera.lookAt(lookAtTarget);

      root.rotation.y = MathUtils.lerp(
        root.rotation.y,
        pointerCurrent.x * 0.14 + Math.sin(seconds * 0.05) * 0.05 + scrollBand * 0.08,
        0.045,
      );
      root.rotation.x = MathUtils.lerp(
        root.rotation.x,
        pointerCurrent.y * 0.06 + Math.cos(seconds * 0.04) * 0.025 - scrollBand * 0.095,
        0.045,
      );
      root.rotation.z = MathUtils.lerp(
        root.rotation.z,
        scrollBand * 0.08 + wheelDrift * 0.11,
        0.045,
      );
      root.position.x = MathUtils.lerp(
        root.position.x,
        -2.1 + pointerCurrent.x * 0.9,
        0.035,
      );
      root.position.y = MathUtils.lerp(
        root.position.y,
        0.18 - pointerCurrent.y * 0.42 + scrollBand * 1.32,
        0.035,
      );
      root.position.z = MathUtils.lerp(
        root.position.z,
        -14.8 + scrollBand * 2.2 + wheelDrift * 0.7,
        0.035,
      );

      sunCluster.cluster.position.x = MathUtils.lerp(
        sunCluster.cluster.position.x,
        pointerCurrent.x * 0.55,
        0.05,
      );
      sunCluster.cluster.position.y = MathUtils.lerp(
        sunCluster.cluster.position.y,
        0.14 - pointerCurrent.y * 0.22,
        0.05,
      );
      sunCluster.core.rotation.y += 0.0012 * slowFactor;
      sunCluster.core.rotation.x += 0.00055 * slowFactor;
      sunCluster.particleShell.rotation.y -= 0.0008 * slowFactor;
      sunCluster.innerCorona.scale.setScalar(
        1.02 + Math.sin(seconds * 1.18) * 0.05 * slowFactor,
      );
      sunCluster.outerCorona.scale.setScalar(
        1.04 + Math.cos(seconds * 0.88) * 0.08 * slowFactor,
      );
      sunCluster.lens.rotation.z += 0.00072 * slowFactor;

      planets.forEach((planet, index) => {
        planet.pivot.rotation.y =
          planet.phase + seconds * planet.speed * 20 * slowFactor;
        planet.sphere.rotation.y += planet.rotationSpeed * slowFactor;
        planet.particleHalo.rotation.y -= planet.rotationSpeed * 0.4 * slowFactor;
        planet.atmosphere.scale.setScalar(
          1.02 + Math.sin(seconds * 0.82 + index) * 0.018 * slowFactor,
        );
        planet.moons.forEach((moon, moonIndex) => {
          moon.pivot.rotation.y =
            moon.phase + seconds * moon.speed * 24 * slowFactor + moonIndex * 0.2;
        });

        if (planet.ring) {
          planet.ring.rotation.z += 0.00055 * slowFactor;
        }

        if (planet.ringParticles) {
          planet.ringParticles.rotation.z -= 0.00038 * slowFactor;
        }
      });

      asteroidBelt.group.rotation.y += 0.00025 * slowFactor;
      asteroidBelt.group.rotation.z += 0.00012 * slowFactor;

      galaxies.forEach((galaxy, index) => {
        galaxy.group.rotation.z += galaxy.rotationSpeed * slowFactor;
        galaxy.group.rotation.y += galaxy.rotationSpeed * 0.24 * slowFactor;
        galaxy.group.position.x = MathUtils.lerp(
          galaxy.group.position.x,
          galaxy.basePosition.x -
            pointerCurrent.x * galaxy.drift * (index === 0 ? 3.8 : 2.8) -
            travelBias * galaxy.drift * (index === 0 ? 4.2 : 3.2),
          0.03,
        );
        galaxy.group.position.y = MathUtils.lerp(
          galaxy.group.position.y,
          galaxy.basePosition.y +
            pointerCurrent.y * galaxy.drift * (index === 0 ? 2.6 : 2) +
            scrollBand * galaxy.drift * (index === 0 ? 7.8 : 5.4),
          0.03,
        );
      });

      nebulae.forEach((nebula, index) => {
        nebula.group.rotation.z += nebula.rotationSpeed * slowFactor * (index === 0 ? 1 : -1);
        nebula.group.position.x = MathUtils.lerp(
          nebula.group.position.x,
          nebula.basePosition.x -
            pointerCurrent.x * nebula.drift * (index === 0 ? 4.6 : 3.2) -
            travelBias * nebula.drift * (index === 0 ? 3.4 : 2.4),
          0.028,
        );
        nebula.group.position.y = MathUtils.lerp(
          nebula.group.position.y,
          nebula.basePosition.y +
            pointerCurrent.y * nebula.drift * (index === 0 ? 2.8 : 2.2) +
            scrollBand * nebula.drift * (index === 0 ? 6.4 : 4.8),
          0.028,
        );
      });

      advanceParticleField(
        starFieldFar,
        (prefersReducedMotion ? 0.03 : 0.11) +
          pointerCurrent.length() * 0.035 +
          Math.abs(wheelDrift) * 0.08,
        pointerCurrent.x * 0.0018,
      );
      advanceParticleField(
        starFieldMid,
        (prefersReducedMotion ? 0.05 : 0.17) +
          pointerCurrent.length() * 0.055 +
          Math.abs(wheelDrift) * 0.13,
        pointerCurrent.x * 0.0028,
      );
      advanceParticleField(
        dustField,
        (prefersReducedMotion ? 0.025 : 0.075) +
          pointerCurrent.length() * 0.02 +
          Math.abs(wheelDrift) * 0.05,
        pointerCurrent.x * 0.0012,
      );

      raycaster.setFromCamera(pointerRay, camera);
      const hit = raycaster.intersectObjects(
        interactiveBodies.map((body) => body.mesh),
        false,
      )[0];
      hoveredInteractive =
        interactiveBodies.find((body) => body.mesh === hit?.object) ?? null;
      canvas.style.cursor = hoveredInteractive ? 'pointer' : 'default';

      interactiveBodies.forEach((body, index) => {
        const isHovered = hoveredInteractive?.mesh === body.mesh;
        const targetScale = isHovered ? 1.12 : 1;
        const hoverGlow = isHovered ? 0.62 : body.name === 'Sun' ? 1.42 : 0.32;

        hoverScale.set(targetScale, targetScale, targetScale);
        body.primary.scale.lerp(hoverScale, 0.08);

        if (body.primary.material?.emissiveIntensity !== undefined) {
          body.primary.material.emissiveIntensity = MathUtils.lerp(
            body.primary.material.emissiveIntensity,
            hoverGlow,
            0.08,
          );
        }

        if (body.halo?.material?.opacity !== undefined) {
          body.halo.material.opacity = MathUtils.lerp(
            body.halo.material.opacity,
            isHovered ? 0.42 : body.name === 'Sun' ? 0.3 : 0.2,
            0.08,
          );
        }

        if (body.ring?.material?.opacity !== undefined) {
          body.ring.material.opacity = MathUtils.lerp(
            body.ring.material.opacity,
            isHovered ? 0.48 : index > 4 ? 0.34 : 0.22,
            0.08,
          );
        }
      });

      renderer.render(scene, camera);
      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      canvas.removeEventListener('click', handleCanvasClick);
      canvas.style.cursor = 'default';
      reduceMotionQuery.removeEventListener?.('change', syncMotionPreference);
      disposeScene(scene);
      renderer.dispose();
    };
  }, []);

  return (
    <div aria-hidden="true" className="solar-system-backdrop">
      <canvas className="solar-system-canvas" ref={canvasRef} />
    </div>
  );
}

export default SolarSystemBackdrop;

import * as THREE from "three";

const MAX_METEORS = 48;
const MOBILE_BREAKPOINT = 700;
const DESKTOP_CRUISE_LIMIT = 14;
const MOBILE_CRUISE_LIMIT = 8;
const DESKTOP_STORAGE_LIMIT = 24;
const MOBILE_STORAGE_LIMIT = 12;
const BATCH_INTERVAL = 5;
const DESKTOP_BATCH_MIN = 3;
const DESKTOP_BATCH_MAX = 6;
const MOBILE_BATCH_MIN = 2;
const MOBILE_BATCH_MAX = 4;
const TRAIL_SAMPLES = 24;
const TRAIL_SPACING = 3.75;
const FIXED_STEP = 1 / 120;
const MAX_SUBSTEPS = 8;

const MODE_FREE = 0;
const MODE_CAPTURED = 1;
const MODE_ABSORB = 2;
const MODE_DORMANT = 3;
const MODE_STORED = 4;
const MODE_BURST = 5;

const CAPTURE_SOURCE_NONE = 0;
const CAPTURE_SOURCE_NEAR_FIELD = 1;
const CAPTURE_SOURCE_FULL_SCREEN = 2;

const ABSORB_DURATION = 0.12;
const OFFSCREEN_MARGIN = 150;

const HEAD_VERTEX_SHADER = `
  uniform vec2 uViewport;
  uniform float uPixelRatio;

  attribute float aSize;
  attribute float aAlpha;
  attribute float aIntensity;
  attribute float aColorMix;

  varying float vAlpha;
  varying float vIntensity;
  varying float vColorMix;

  void main() {
    vec2 viewport = max(uViewport, vec2(1.0));
    vec2 ndc = position.xy / viewport * 2.0 - 1.0;
    gl_Position = vec4(ndc, 0.0, 1.0);
    gl_PointSize = max(1.0, aSize * uPixelRatio);
    vAlpha = aAlpha;
    vIntensity = aIntensity;
    vColorMix = aColorMix;
  }
`;

const HEAD_FRAGMENT_SHADER = `
  precision highp float;

  uniform vec3 uAccent;
  uniform vec3 uSecondary;

  varying float vAlpha;
  varying float vIntensity;
  varying float vColorMix;

  void main() {
    vec2 point = gl_PointCoord * 2.0 - 1.0;
    float radiusSquared = dot(point, point);
    float halo = 1.0 - smoothstep(0.08, 1.0, radiusSquared);
    float core = 1.0 - smoothstep(0.012, 0.085, radiusSquared);
    vec3 base = mix(uAccent, uSecondary, vColorMix);
    vec3 whiteHot = mix(base, vec3(1.0), 0.92);
    vec3 color = base * halo * 0.52 + whiteHot * core * vIntensity;
    float alpha = vAlpha * (halo * 0.42 + core);
    gl_FragColor = vec4(color, alpha);
  }
`;

const TRAIL_VERTEX_SHADER = `
  uniform vec2 uViewport;
  uniform float uPixelRatio;

  attribute float aSize;
  attribute float aAlpha;
  attribute float aColorMix;

  varying float vAlpha;
  varying float vColorMix;

  void main() {
    vec2 viewport = max(uViewport, vec2(1.0));
    vec2 ndc = position.xy / viewport * 2.0 - 1.0;
    gl_Position = vec4(ndc, 0.0, 1.0);
    gl_PointSize = max(1.0, aSize * uPixelRatio);
    vAlpha = aAlpha;
    vColorMix = aColorMix;
  }
`;

const TRAIL_FRAGMENT_SHADER = `
  precision highp float;

  uniform vec3 uAccent;
  uniform vec3 uSecondary;

  varying float vAlpha;
  varying float vColorMix;

  void main() {
    vec2 point = gl_PointCoord * 2.0 - 1.0;
    float radiusSquared = dot(point, point);
    float glow = 1.0 - smoothstep(0.06, 1.0, radiusSquared);
    float filament = 1.0 - smoothstep(0.01, 0.22, radiusSquared);
    vec3 base = mix(uAccent, uSecondary, vColorMix);
    vec3 color = base * (glow * 0.38 + filament * 0.88);
    float alpha = vAlpha * (glow * 0.38 + filament * 0.72);
    gl_FragColor = vec4(color, alpha);
  }
`;

const clamp = (value, minimum, maximum) =>
  Math.min(maximum, Math.max(minimum, value));

const smoothstep = (minimum, maximum, value) => {
  const amount = clamp((value - minimum) / (maximum - minimum), 0, 1);
  return amount * amount * (3 - 2 * amount);
};

const easeInOut = (value) => value * value * (3 - 2 * value);

function makeDynamicAttribute(array, itemSize) {
  const attribute = new THREE.BufferAttribute(array, itemSize);
  attribute.setUsage(THREE.DynamicDrawUsage);
  return attribute;
}

function makeUniforms(accent, secondary) {
  return {
    uViewport: { value: new THREE.Vector2(1, 1) },
    uPixelRatio: { value: 1 },
    uAccent: { value: new THREE.Color(accent) },
    uSecondary: { value: new THREE.Color(secondary) },
  };
}

function makePointMaterial({ uniforms, vertexShader, fragmentShader }) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

function createNoopSystem() {
  const frame = {
    absorbedDelta: 0,
    nearFieldAbsorbedDelta: 0,
    cruisingCount: 0,
    pulseStrength: 0,
    storedCount: 0,
  };

  return {
    resize() {},
    update() {
      return frame;
    },
    absorbAll() {
      return 0;
    },
    releaseStored() {
      return 0;
    },
    setColors() {},
    dispose() {},
  };
}

export function createMeteorSystem({
  scene,
  accent = "#9cf7dc",
  secondary = "#3ed9ff",
  reducedMotion = false,
}) {
  if (!scene || typeof scene.add !== "function" || typeof scene.remove !== "function") {
    throw new TypeError("createMeteorSystem requires a THREE.Scene-compatible scene");
  }

  if (reducedMotion) return createNoopSystem();

  const modes = new Uint8Array(MAX_METEORS);
  const positions = new Float32Array(MAX_METEORS * 2);
  const velocities = new Float32Array(MAX_METEORS * 2);
  const baseSpeeds = new Float32Array(MAX_METEORS);
  const turnRates = new Float32Array(MAX_METEORS);
  const wanderPhases = new Float32Array(MAX_METEORS);
  const captureRadii = new Float32Array(MAX_METEORS);
  const captureScales = new Float32Array(MAX_METEORS);
  const swirlSigns = new Float32Array(MAX_METEORS);
  const modeAges = new Float32Array(MAX_METEORS);
  const maximumAges = new Float32Array(MAX_METEORS);
  const captureAvailableAt = new Float32Array(MAX_METEORS);
  const absorbStart = new Float32Array(MAX_METEORS * 2);
  const captureInfluence = new Float32Array(MAX_METEORS);
  const captureLocks = new Uint8Array(MAX_METEORS);
  const captureSources = new Uint8Array(MAX_METEORS);
  const headBaseSizes = new Float32Array(MAX_METEORS);
  const colorMixes = new Float32Array(MAX_METEORS);
  const rngStates = new Uint32Array(MAX_METEORS);

  const trailCursor = new Int16Array(MAX_METEORS);
  const trailLastPosition = new Float32Array(MAX_METEORS * 2);
  // Keep birth times at double precision: this clock is expected to remain open
  // for long stretches, while trail lifetimes are only fractions of a second.
  const trailBornAt = new Float64Array(MAX_METEORS * TRAIL_SAMPLES);
  const trailLifetime = new Float32Array(MAX_METEORS * TRAIL_SAMPLES);
  const trailPower = new Float32Array(MAX_METEORS * TRAIL_SAMPLES);

  modes.fill(MODE_DORMANT);
  trailCursor.fill(-1);
  trailBornAt.fill(-1e9);
  for (let index = 0; index < MAX_METEORS; index += 1) {
    rngStates[index] = (0x9e3779b9 ^ ((index + 1) * 0x85ebca6b)) >>> 0;
  }

  const headPositionArray = new Float32Array(MAX_METEORS * 3);
  const headSizeArray = new Float32Array(MAX_METEORS);
  const headAlphaArray = new Float32Array(MAX_METEORS);
  const headIntensityArray = new Float32Array(MAX_METEORS);
  const headColorMixArray = new Float32Array(MAX_METEORS);

  const headGeometry = new THREE.BufferGeometry();
  const headPositionAttribute = makeDynamicAttribute(headPositionArray, 3);
  const headSizeAttribute = makeDynamicAttribute(headSizeArray, 1);
  const headAlphaAttribute = makeDynamicAttribute(headAlphaArray, 1);
  const headIntensityAttribute = makeDynamicAttribute(headIntensityArray, 1);
  const headColorMixAttribute = makeDynamicAttribute(headColorMixArray, 1);
  headGeometry.setAttribute("position", headPositionAttribute);
  headGeometry.setAttribute("aSize", headSizeAttribute);
  headGeometry.setAttribute("aAlpha", headAlphaAttribute);
  headGeometry.setAttribute("aIntensity", headIntensityAttribute);
  headGeometry.setAttribute("aColorMix", headColorMixAttribute);
  headGeometry.setDrawRange(0, 0);

  const trailPointCount = MAX_METEORS * TRAIL_SAMPLES;
  const trailPositionArray = new Float32Array(trailPointCount * 3);
  const trailSizeArray = new Float32Array(trailPointCount);
  const trailAlphaArray = new Float32Array(trailPointCount);
  const trailColorMixArray = new Float32Array(trailPointCount);

  const trailGeometry = new THREE.BufferGeometry();
  const trailPositionAttribute = makeDynamicAttribute(trailPositionArray, 3);
  const trailSizeAttribute = makeDynamicAttribute(trailSizeArray, 1);
  const trailAlphaAttribute = makeDynamicAttribute(trailAlphaArray, 1);
  const trailColorMixAttribute = makeDynamicAttribute(trailColorMixArray, 1);
  trailGeometry.setAttribute("position", trailPositionAttribute);
  trailGeometry.setAttribute("aSize", trailSizeAttribute);
  trailGeometry.setAttribute("aAlpha", trailAlphaAttribute);
  trailGeometry.setAttribute("aColorMix", trailColorMixAttribute);
  trailGeometry.setDrawRange(0, 0);

  const headUniforms = makeUniforms(accent, secondary);
  const trailUniforms = makeUniforms(accent, secondary);
  const headMaterial = makePointMaterial({
    uniforms: headUniforms,
    vertexShader: HEAD_VERTEX_SHADER,
    fragmentShader: HEAD_FRAGMENT_SHADER,
  });
  const trailMaterial = makePointMaterial({
    uniforms: trailUniforms,
    vertexShader: TRAIL_VERTEX_SHADER,
    fragmentShader: TRAIL_FRAGMENT_SHADER,
  });

  const trailPoints = new THREE.Points(trailGeometry, trailMaterial);
  const headPoints = new THREE.Points(headGeometry, headMaterial);
  trailPoints.frustumCulled = false;
  headPoints.frustumCulled = false;
  trailPoints.renderOrder = 2;
  headPoints.renderOrder = 3;
  scene.add(trailPoints, headPoints);

  let width = 1;
  let height = 1;
  let pixelRatio = 1;
  let activeCount = 0;
  let initialized = false;
  let disposed = false;
  let simulationTime = 0;
  let accumulator = 0;
  let focusX = 0.735;
  let focusY = 0.47;
  let attractionActive = false;
  let storedCount = 0;
  let nearFieldAbsorbedThisUpdate = 0;
  let isMobile = false;
  let nextBatchAt = BATCH_INTERVAL;
  let batchRandomState = 0xa341316c;

  const frameState = {
    absorbedDelta: 0,
    nearFieldAbsorbedDelta: 0,
    cruisingCount: 0,
    pulseStrength: 0,
    storedCount: 0,
  };

  const random = (index) => {
    let state = rngStates[index] || 0x6d2b79f5;
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    rngStates[index] = state >>> 0;
    return rngStates[index] / 4294967296;
  };

  const batchRandom = () => {
    batchRandomState ^= batchRandomState << 13;
    batchRandomState ^= batchRandomState >>> 17;
    batchRandomState ^= batchRandomState << 5;
    batchRandomState >>>= 0;
    return batchRandomState / 4294967296;
  };

  const updateFocus = (focusUv) => {
    const rawX = focusUv?.x ?? focusUv?.[0];
    const rawY = focusUv?.y ?? focusUv?.[1];
    if (Number.isFinite(rawX)) focusX = clamp(rawX, 0, 1);
    if (Number.isFinite(rawY)) focusY = clamp(rawY, 0, 1);
  };

  const clearTrail = (index) => {
    const base = index * TRAIL_SAMPLES;
    for (let sample = 0; sample < TRAIL_SAMPLES; sample += 1) {
      const slot = base + sample;
      trailBornAt[slot] = -1e9;
      trailLifetime[slot] = 0;
      trailPower[slot] = 0;
      trailAlphaArray[slot] = 0;
      trailSizeArray[slot] = 0;
    }
    trailCursor[index] = -1;
  };

  const writeTrailSample = (index, x, y, life, power) => {
    const cursor = (trailCursor[index] + 1) % TRAIL_SAMPLES;
    trailCursor[index] = cursor;
    const slot = index * TRAIL_SAMPLES + cursor;
    const positionOffset = slot * 3;
    trailPositionArray[positionOffset] = x;
    trailPositionArray[positionOffset + 1] = y;
    trailPositionArray[positionOffset + 2] = 0;
    trailBornAt[slot] = simulationTime;
    trailLifetime[slot] = life;
    trailPower[slot] = power;
    trailColorMixArray[slot] = colorMixes[index];
  };

  const resetTrail = (index, x, y) => {
    clearTrail(index);
    trailLastPosition[index * 2] = x;
    trailLastPosition[index * 2 + 1] = y;
  };

  const appendTrail = (index, x, y, life, power) => {
    const offset = index * 2;
    let lastX = trailLastPosition[offset];
    let lastY = trailLastPosition[offset + 1];
    let deltaX = x - lastX;
    let deltaY = y - lastY;
    let distance = Math.hypot(deltaX, deltaY);
    let inserted = 0;

    while (distance >= TRAIL_SPACING && inserted < TRAIL_SAMPLES) {
      const scale = TRAIL_SPACING / distance;
      lastX += deltaX * scale;
      lastY += deltaY * scale;
      writeTrailSample(index, lastX, lastY, life, power);
      inserted += 1;
      deltaX = x - lastX;
      deltaY = y - lastY;
      distance = Math.hypot(deltaX, deltaY);
    }

    trailLastPosition[offset] = lastX;
    trailLastPosition[offset + 1] = lastY;
  };

  const spawnMeteor = (index) => {
    const offset = index * 2;
    const margin = 45 + random(index) * 45;
    const edge = Math.floor(random(index) * 4);
    let x = 0;
    let y = 0;
    let inwardAngle = 0;

    if (edge === 0) {
      x = -margin;
      y = random(index) * height;
      inwardAngle = 0;
    } else if (edge === 1) {
      x = width + margin;
      y = random(index) * height;
      inwardAngle = Math.PI;
    } else if (edge === 2) {
      x = random(index) * width;
      y = -margin;
      inwardAngle = Math.PI * 0.5;
    } else {
      x = random(index) * width;
      y = height + margin;
      inwardAngle = -Math.PI * 0.5;
    }

    const captureBase = clamp(Math.min(width, height) * 0.2, 140, 205);
    captureScales[index] = 0.9 + random(index) * 0.2;
    captureRadii[index] = clamp(captureBase * captureScales[index], 140, 220);

    let heading = inwardAngle + (random(index) - 0.5) * 1.1;
    if (random(index) < 0.48) {
      const targetAngle = random(index) * Math.PI * 2;
      const targetRadius = captureRadii[index] * (0.12 + random(index) * 0.53);
      const targetX = focusX * width + Math.cos(targetAngle) * targetRadius;
      const targetY = focusY * height + Math.sin(targetAngle) * targetRadius;
      heading = Math.atan2(targetY - y, targetX - x);
    }

    const speed = 55 + random(index) * 50;
    positions[offset] = x;
    positions[offset + 1] = y;
    velocities[offset] = Math.cos(heading) * speed;
    velocities[offset + 1] = Math.sin(heading) * speed;
    baseSpeeds[index] = speed;
    turnRates[index] = (random(index) - 0.5) * 0.024;
    wanderPhases[index] = random(index) * Math.PI * 2;
    swirlSigns[index] = random(index) < 0.5 ? -1 : 1;
    modeAges[index] = 0;
    maximumAges[index] = 12 + random(index) * 10;
    captureAvailableAt[index] = simulationTime + 0.42 + random(index) * 0.18;
    captureInfluence[index] = 0;
    captureLocks[index] = 0;
    captureSources[index] = CAPTURE_SOURCE_NONE;
    headBaseSizes[index] = 22 + random(index) * 6;
    colorMixes[index] = 0.18 + random(index) * 0.64;
    modes[index] = MODE_FREE;
    resetTrail(index, x, y);
  };

  const deactivateMeteor = (index) => {
    modes[index] = MODE_DORMANT;
    modeAges[index] = 0;
    captureInfluence[index] = 0;
    captureLocks[index] = 0;
    captureSources[index] = CAPTURE_SOURCE_NONE;
    clearTrail(index);
  };

  const countCruisingMeteors = () => {
    let count = 0;
    for (let index = 0; index < MAX_METEORS; index += 1) {
      const mode = modes[index];
      if (mode === MODE_FREE || mode === MODE_CAPTURED || mode === MODE_ABSORB) {
        count += 1;
      }
    }
    return count;
  };

  const spawnRandomBatch = () => {
    const cruiseLimit = isMobile ? MOBILE_CRUISE_LIMIT : DESKTOP_CRUISE_LIMIT;
    const batchMinimum = isMobile ? MOBILE_BATCH_MIN : DESKTOP_BATCH_MIN;
    const batchMaximum = isMobile ? MOBILE_BATCH_MAX : DESKTOP_BATCH_MAX;
    const requested = batchMinimum
      + Math.floor(batchRandom() * (batchMaximum - batchMinimum + 1));
    let remaining = Math.min(requested, Math.max(0, cruiseLimit - countCruisingMeteors()));
    if (remaining <= 0) return 0;

    const startIndex = Math.floor(batchRandom() * MAX_METEORS);
    let spawned = 0;
    for (let step = 0; step < MAX_METEORS && remaining > 0; step += 1) {
      const index = (startIndex + step) % MAX_METEORS;
      if (modes[index] !== MODE_DORMANT) continue;
      spawnMeteor(index);
      spawned += 1;
      remaining -= 1;
    }
    return spawned;
  };

  const beginCapture = (index, toFocusX, toFocusY, locked = false) => {
    const offset = index * 2;
    const cross = toFocusX * velocities[offset + 1] - toFocusY * velocities[offset];
    if (Math.abs(cross) > 0.001) swirlSigns[index] = Math.sign(cross);
    modes[index] = MODE_CAPTURED;
    modeAges[index] = 0;
    captureLocks[index] = locked ? 1 : 0;
    captureSources[index] = locked
      ? CAPTURE_SOURCE_FULL_SCREEN
      : CAPTURE_SOURCE_NEAR_FIELD;
  };

  const beginAbsorb = (index) => {
    const offset = index * 2;
    modes[index] = MODE_ABSORB;
    modeAges[index] = 0;
    absorbStart[offset] = positions[offset];
    absorbStart[offset + 1] = positions[offset + 1];
    captureInfluence[index] = 1;
    captureLocks[index] = 0;
  };

  const updateFree = (index, delta) => {
    const offset = index * 2;
    const angularVelocity = turnRates[index]
      + Math.sin(simulationTime * 0.55 + wanderPhases[index]) * 0.006;
    const angle = angularVelocity * delta;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const velocityX = velocities[offset];
    const velocityY = velocities[offset + 1];
    velocities[offset] = velocityX * cosine - velocityY * sine;
    velocities[offset + 1] = velocityX * sine + velocityY * cosine;
    positions[offset] += velocities[offset] * delta;
    positions[offset + 1] += velocities[offset + 1] * delta;

    const targetX = focusX * width;
    const targetY = focusY * height;
    const toFocusX = targetX - positions[offset];
    const toFocusY = targetY - positions[offset + 1];
    const distanceSquared = toFocusX * toFocusX + toFocusY * toFocusY;
    const storageLimit = isMobile ? MOBILE_STORAGE_LIMIT : DESKTOP_STORAGE_LIMIT;
    if (
      attractionActive
      && storedCount < storageLimit
      && simulationTime >= captureAvailableAt[index]
      && distanceSquared <= captureRadii[index] * captureRadii[index]
    ) {
      beginCapture(index, toFocusX, toFocusY);
      return;
    }

    const outside = positions[offset] < -OFFSCREEN_MARGIN
      || positions[offset] > width + OFFSCREEN_MARGIN
      || positions[offset + 1] < -OFFSCREEN_MARGIN
      || positions[offset + 1] > height + OFFSCREEN_MARGIN;
    if (outside || modeAges[index] >= maximumAges[index]) deactivateMeteor(index);
  };

  const updateCaptured = (index, delta) => {
    if (!attractionActive && captureLocks[index] === 0) {
      modes[index] = MODE_FREE;
      modeAges[index] = 0;
      captureInfluence[index] = 0;
      captureSources[index] = CAPTURE_SOURCE_NONE;
      return;
    }

    const offset = index * 2;
    const targetX = focusX * width;
    const targetY = focusY * height;
    let toFocusX = targetX - positions[offset];
    let toFocusY = targetY - positions[offset + 1];
    let distance = Math.max(Math.hypot(toFocusX, toFocusY), 0.0001);
    const radialX = toFocusX / distance;
    const radialY = toFocusY / distance;
    const proximityInfluence = clamp(1 - distance / captureRadii[index], 0, 1);
    // Once captured, the pull commits instead of weakening again when the
    // pointer keeps moving. This prevents a meteor from orbiting forever.
    const captureCommit = smoothstep(0.06, 0.82, modeAges[index]);
    const influence = Math.max(proximityInfluence, captureCommit * 0.72);
    captureInfluence[index] = influence;

    const timeoutFade = 1 - smoothstep(1.55, 1.82, modeAges[index]);
    const tangentWeight = 0.72 * Math.pow(1 - influence, 1.35) * timeoutFade;
    const tangentX = -radialY * swirlSigns[index];
    const tangentY = radialX * swirlSigns[index];
    let desiredX = radialX + tangentX * tangentWeight;
    let desiredY = radialY + tangentY * tangentWeight;
    const desiredLength = Math.max(Math.hypot(desiredX, desiredY), 0.0001);
    desiredX /= desiredLength;
    desiredY /= desiredLength;

    const speedProgress = smoothstep(0, 1, influence);
    const proximitySpeed = baseSpeeds[index]
      + (580 - baseSpeeds[index]) * speedProgress;
    const committedSpeed = baseSpeeds[index] + captureCommit * 640;
    const desiredSpeed = Math.max(proximitySpeed, committedSpeed);
    const steering = 3.2 + (15 - 3.2) * influence;
    const damping = 1 - Math.exp(-steering * delta);
    velocities[offset] += (desiredX * desiredSpeed - velocities[offset]) * damping;
    velocities[offset + 1] += (desiredY * desiredSpeed - velocities[offset + 1]) * damping;
    positions[offset] += velocities[offset] * delta;
    positions[offset + 1] += velocities[offset + 1] * delta;

    toFocusX = targetX - positions[offset];
    toFocusY = targetY - positions[offset + 1];
    distance = Math.hypot(toFocusX, toFocusY);
    const speed = Math.hypot(velocities[offset], velocities[offset + 1]);
    if (distance <= Math.max(9, speed * delta * 1.25)) beginAbsorb(index);
  };

  const updateAbsorb = (index) => {
    const offset = index * 2;
    const progress = clamp(modeAges[index] / ABSORB_DURATION, 0, 1);
    const eased = easeInOut(progress);
    const targetX = focusX * width;
    const targetY = focusY * height;
    positions[offset] = absorbStart[offset]
      + (targetX - absorbStart[offset]) * eased;
    positions[offset + 1] = absorbStart[offset + 1]
      + (targetY - absorbStart[offset + 1]) * eased;
    captureInfluence[index] = 1;

    if (progress >= 1) {
      const storageLimit = isMobile ? MOBILE_STORAGE_LIMIT : DESKTOP_STORAGE_LIMIT;
      if (storedCount >= storageLimit) {
        modes[index] = MODE_FREE;
        modeAges[index] = 0;
        captureInfluence[index] = 0;
        captureSources[index] = CAPTURE_SOURCE_NONE;
        velocities[offset] *= -0.72;
        velocities[offset + 1] *= -0.72;
        return 0;
      }

      const captureSource = captureSources[index] || CAPTURE_SOURCE_FULL_SCREEN;
      modes[index] = MODE_STORED;
      modeAges[index] = 0;
      captureInfluence[index] = 0;
      captureSources[index] = CAPTURE_SOURCE_NONE;
      storedCount += 1;
      clearTrail(index);
      return captureSource;
    }
    return 0;
  };

  const updateBurst = (index, delta) => {
    const offset = index * 2;
    const drag = Math.exp(-0.34 * delta);
    velocities[offset] *= drag;
    velocities[offset + 1] *= drag;
    positions[offset] += velocities[offset] * delta;
    positions[offset + 1] += velocities[offset + 1] * delta;

    const outside = positions[offset] < -OFFSCREEN_MARGIN
      || positions[offset] > width + OFFSCREEN_MARGIN
      || positions[offset + 1] < -OFFSCREEN_MARGIN
      || positions[offset + 1] > height + OFFSCREEN_MARGIN;
    if (outside || modeAges[index] >= maximumAges[index]) deactivateMeteor(index);
  };

  const absorbAll = (focusUv) => {
    if (disposed || !initialized) return 0;
    updateFocus(focusUv);
    const storageLimit = isMobile ? MOBILE_STORAGE_LIMIT : DESKTOP_STORAGE_LIMIT;
    let pendingCount = 0;

    for (let index = 0; index < MAX_METEORS; index += 1) {
      if (modes[index] === MODE_CAPTURED) {
        captureLocks[index] = 1;
        captureSources[index] = CAPTURE_SOURCE_FULL_SCREEN;
        pendingCount += 1;
      } else if (modes[index] === MODE_ABSORB) {
        captureSources[index] = CAPTURE_SOURCE_FULL_SCREEN;
        pendingCount += 1;
      }
    }

    let remaining = Math.max(0, storageLimit - storedCount - pendingCount);
    let capturedCount = 0;
    const targetX = focusX * width;
    const targetY = focusY * height;
    for (let index = 0; index < MAX_METEORS && remaining > 0; index += 1) {
      if (modes[index] !== MODE_FREE) continue;
      const offset = index * 2;
      const x = positions[offset];
      const y = positions[offset + 1];
      if (x < 0 || x > width || y < 0 || y > height) continue;
      beginCapture(index, targetX - x, targetY - y, true);
      capturedCount += 1;
      remaining -= 1;
    }

    return capturedCount;
  };

  const releaseStored = (focusUv) => {
    if (disposed || !initialized) return 0;
    updateFocus(focusUv);
    attractionActive = false;

    for (let index = 0; index < MAX_METEORS; index += 1) {
      if (modes[index] === MODE_CAPTURED || modes[index] === MODE_ABSORB) {
        modes[index] = MODE_FREE;
        modeAges[index] = 0;
        captureInfluence[index] = 0;
        captureLocks[index] = 0;
        captureSources[index] = CAPTURE_SOURCE_NONE;
        captureAvailableAt[index] = simulationTime + 0.45;
      }
    }

    if (storedCount <= 0) {
      frameState.storedCount = 0;
      return 0;
    }

    const releasedCount = storedCount;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    let ordinal = 0;
    for (let index = 0; index < MAX_METEORS; index += 1) {
      if (modes[index] !== MODE_STORED) continue;
      const offset = index * 2;
      const angle = ordinal * goldenAngle + (random(index) - 0.5) * 0.22;
      const speed = 340 + random(index) * 430;
      const originJitter = random(index) * 4;
      positions[offset] = focusX * width + Math.cos(angle) * originJitter;
      positions[offset + 1] = focusY * height + Math.sin(angle) * originJitter;
      velocities[offset] = Math.cos(angle) * speed;
      velocities[offset + 1] = Math.sin(angle) * speed;
      headBaseSizes[index] = 22 + random(index) * 7;
      maximumAges[index] = 0.78 + random(index) * 0.52;
      captureInfluence[index] = 1;
      modeAges[index] = 0;
      modes[index] = MODE_BURST;
      resetTrail(index, positions[offset], positions[offset + 1]);
      ordinal += 1;
    }

    storedCount = 0;
    frameState.storedCount = 0;
    return releasedCount;
  };

  const updateFixedStep = (delta) => {
    simulationTime += delta;
    let absorbedDelta = 0;

    if (simulationTime >= nextBatchAt) {
      spawnRandomBatch();
      nextBatchAt = simulationTime + BATCH_INTERVAL;
    }

    for (let index = 0; index < activeCount; index += 1) {
      modeAges[index] += delta;
      const modeBefore = modes[index];

      if (modeBefore === MODE_FREE) {
        updateFree(index, delta);
      } else if (modeBefore === MODE_CAPTURED) {
        updateCaptured(index, delta);
      } else if (modeBefore === MODE_ABSORB) {
        const captureSource = updateAbsorb(index);
        if (captureSource !== CAPTURE_SOURCE_NONE) {
          absorbedDelta += 1;
          if (captureSource === CAPTURE_SOURCE_NEAR_FIELD) {
            nearFieldAbsorbedThisUpdate += 1;
          }
        }
      } else if (modeBefore === MODE_BURST) {
        updateBurst(index, delta);
      }

      const modeAfter = modes[index];
      if (modeAfter === MODE_FREE) {
        appendTrail(index, positions[index * 2], positions[index * 2 + 1], 0.62, 0.58);
      } else if (modeAfter === MODE_CAPTURED) {
        appendTrail(index, positions[index * 2], positions[index * 2 + 1], 0.28, 0.9);
      } else if (modeAfter === MODE_ABSORB) {
        appendTrail(index, positions[index * 2], positions[index * 2 + 1], 0.24, 1);
      } else if (modeAfter === MODE_BURST) {
        appendTrail(index, positions[index * 2], positions[index * 2 + 1], 0.48, 1.16);
      }
    }

    return absorbedDelta;
  };

  const refreshHeadBuffers = () => {
    for (let index = 0; index < activeCount; index += 1) {
      const stateOffset = index * 2;
      const positionOffset = index * 3;
      const mode = modes[index];
      let alpha = mode === MODE_DORMANT || mode === MODE_STORED ? 0 : 1;
      let intensity = 1 + captureInfluence[index] * 0.48;
      let sizeScale = 1 + captureInfluence[index] * 0.08;

      if (mode === MODE_ABSORB) {
        const progress = clamp(modeAges[index] / ABSORB_DURATION, 0, 1);
        const flash = Math.sin(progress * Math.PI);
        alpha = 1 - smoothstep(0.62, 1, progress);
        intensity = 1.35 + flash * 0.95;
        sizeScale = 1 + flash * 0.24 - progress * 0.56;
      } else if (mode === MODE_BURST) {
        const progress = clamp(modeAges[index] / Math.max(maximumAges[index], 0.001), 0, 1);
        alpha = 1 - smoothstep(0.56, 1, progress);
        intensity = 2.15 - progress * 0.65;
        sizeScale = 1.16 - progress * 0.22;
      }

      headPositionArray[positionOffset] = positions[stateOffset];
      headPositionArray[positionOffset + 1] = positions[stateOffset + 1];
      headPositionArray[positionOffset + 2] = 0;
      headSizeArray[index] = headBaseSizes[index] * Math.max(sizeScale, 0.2);
      headAlphaArray[index] = alpha;
      headIntensityArray[index] = intensity;
      headColorMixArray[index] = colorMixes[index];
    }

    headPositionAttribute.needsUpdate = true;
    headSizeAttribute.needsUpdate = true;
    headAlphaAttribute.needsUpdate = true;
    headIntensityAttribute.needsUpdate = true;
    headColorMixAttribute.needsUpdate = true;
  };

  const refreshTrailBuffers = () => {
    const visibleSlots = activeCount * TRAIL_SAMPLES;
    for (let slot = 0; slot < visibleSlots; slot += 1) {
      const lifetime = trailLifetime[slot];
      const age = lifetime > 0 ? (simulationTime - trailBornAt[slot]) / lifetime : 2;
      if (age < 0 || age >= 1) {
        trailAlphaArray[slot] = 0;
        trailSizeArray[slot] = 0;
        continue;
      }
      const fade = 1 - age;
      trailAlphaArray[slot] = trailPower[slot] * fade * fade;
      trailSizeArray[slot] = 0.8 + Math.sqrt(fade) * 6.4;
    }

    trailPositionAttribute.needsUpdate = true;
    trailSizeAttribute.needsUpdate = true;
    trailAlphaAttribute.needsUpdate = true;
    trailColorMixAttribute.needsUpdate = true;
  };

  const refreshBuffers = () => {
    refreshHeadBuffers();
    refreshTrailBuffers();
  };

  const resize = (nextWidth, nextHeight, nextPixelRatio = 1) => {
    if (disposed) return;
    const safeWidth = Math.max(1, Number(nextWidth) || 1);
    const safeHeight = Math.max(1, Number(nextHeight) || 1);
    const safePixelRatio = clamp(Number(nextPixelRatio) || 1, 1, 2);
    const nextIsMobile = safeWidth <= MOBILE_BREAKPOINT;

    if (initialized) {
      const scaleX = safeWidth / width;
      const scaleY = safeHeight / height;
      for (let index = 0; index < activeCount; index += 1) {
        const offset = index * 2;
        positions[offset] *= scaleX;
        positions[offset + 1] *= scaleY;
        // Velocities are CSS pixels per second. Resizing remaps coordinates, but
        // must not stretch speed or heading with the viewport aspect ratio.
        absorbStart[offset] *= scaleX;
        absorbStart[offset + 1] *= scaleY;
        trailLastPosition[offset] *= scaleX;
        trailLastPosition[offset + 1] *= scaleY;
      }
      for (let slot = 0; slot < activeCount * TRAIL_SAMPLES; slot += 1) {
        trailPositionArray[slot * 3] *= scaleX;
        trailPositionArray[slot * 3 + 1] *= scaleY;
      }
    }

    width = safeWidth;
    height = safeHeight;
    isMobile = nextIsMobile;
    pixelRatio = safePixelRatio;
    headUniforms.uViewport.value.set(width, height);
    trailUniforms.uViewport.value.set(width, height);
    headUniforms.uPixelRatio.value = pixelRatio;
    trailUniforms.uPixelRatio.value = pixelRatio;

    if (!initialized) {
      activeCount = MAX_METEORS;
      initialized = true;
      spawnRandomBatch();
      nextBatchAt = simulationTime + BATCH_INTERVAL;
    }

    const captureBase = clamp(Math.min(width, height) * 0.2, 140, 205);
    for (let index = 0; index < activeCount; index += 1) {
      captureRadii[index] = clamp(captureBase * captureScales[index], 140, 220);
    }

    headGeometry.setDrawRange(0, activeCount);
    trailGeometry.setDrawRange(0, activeCount * TRAIL_SAMPLES);
    refreshBuffers();
  };

  const update = (delta, focusUv, interaction = {}) => {
    frameState.absorbedDelta = 0;
    frameState.nearFieldAbsorbedDelta = 0;
    frameState.cruisingCount = 0;
    frameState.pulseStrength = 0;
    frameState.storedCount = storedCount;
    if (disposed || !initialized) return frameState;
    updateFocus(focusUv);
    const storageLimit = isMobile ? MOBILE_STORAGE_LIMIT : DESKTOP_STORAGE_LIMIT;
    attractionActive = Boolean(interaction.attracting) && storedCount < storageLimit;

    const safeDelta = clamp(Number(delta) || 0, 0, 0.1);
    nearFieldAbsorbedThisUpdate = 0;
    accumulator = Math.min(accumulator + safeDelta, FIXED_STEP * MAX_SUBSTEPS);
    let steps = 0;
    let absorbedDelta = 0;
    while (accumulator >= FIXED_STEP && steps < MAX_SUBSTEPS) {
      absorbedDelta += updateFixedStep(FIXED_STEP);
      accumulator -= FIXED_STEP;
      steps += 1;
    }
    if (steps === MAX_SUBSTEPS && accumulator >= FIXED_STEP) accumulator = 0;

    refreshBuffers();
    frameState.absorbedDelta = absorbedDelta;
    frameState.nearFieldAbsorbedDelta = nearFieldAbsorbedThisUpdate;
    frameState.cruisingCount = countCruisingMeteors();
    frameState.pulseStrength = Math.min(1, absorbedDelta);
    frameState.storedCount = storedCount;
    return frameState;
  };

  const setColors = (nextAccent, nextSecondary) => {
    if (disposed) return;
    headUniforms.uAccent.value.set(nextAccent);
    headUniforms.uSecondary.value.set(nextSecondary);
    trailUniforms.uAccent.value.set(nextAccent);
    trailUniforms.uSecondary.value.set(nextSecondary);
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    scene.remove(trailPoints, headPoints);
    trailGeometry.dispose();
    headGeometry.dispose();
    trailMaterial.dispose();
    headMaterial.dispose();
  };

  return {
    resize,
    update,
    absorbAll,
    releaseStored,
    setColors,
    dispose,
  };
}

export default createMeteorSystem;

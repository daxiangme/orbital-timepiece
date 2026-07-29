import { useEffect, useRef } from "react";
import * as THREE from "three";
import { createMeteorSystem } from "./meteorSystem.js";

const VERTEX_SHADER = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;

  uniform vec2 uResolution;
  uniform vec2 uPointer;
  uniform vec2 uCursor;
  uniform vec3 uAccent;
  uniform vec3 uSecondary;
  uniform float uTime;
  uniform float uAbsorbPulse;
  uniform float uCursorDotOpacity;
  uniform float uCursorMass;

  varying vec2 vUv;

  float hash21(vec2 point) {
    point = fract(point * vec2(123.34, 456.21));
    point += dot(point, point + 45.32);
    return fract(point.x * point.y);
  }

  float periodicDistance(float value) {
    return abs(fract(value + 0.5) - 0.5);
  }

  float periodicDistancePx(float value) {
    return periodicDistance(value) / max(fwidth(value), 0.00008);
  }

  void main() {
    vec2 uv = vUv;
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 world = uv - vec2(0.5);
    world.x *= aspect;

    vec2 focus = uPointer - vec2(0.5);
    focus.x *= aspect;
    vec2 point = world - focus;

    vec2 cursorFocus = uCursor - vec2(0.5);
    cursorFocus.x *= aspect;
    vec2 cursorPoint = world - cursorFocus;

    float radius = max(length(point), 0.0001);
    float cursorRadius = max(length(cursorPoint), 0.0001);
    vec2 direction = point / radius;

    // Every visible path is pinned to a stable offscreen rail on the left and
    // shares the pointer as its right-hand endpoint. Moving the pointer bends
    // the paths in world space instead of shifting a prebuilt ellipse field.
    float anchorX = -0.62 * aspect;
    float pathSpan = max(focus.x - anchorX, 0.08);
    float pathT = (focus.x - world.x) / pathSpan;
    float clampedPathT = clamp(pathT, 0.0, 1.0);
    float curveT = clampedPathT * clampedPathT * (3.0 - 2.0 * clampedPathT);
    float pathCenterY = mix(focus.y, 0.015, curveT);
    float pathPitch = 0.082 * pow(max(clampedPathT, 0.0), 0.68);
    float pathCoordinate = (world.y - pathCenterY) / max(pathPitch, 0.0005);

    vec3 color = vec3(0.0015, 0.0075, 0.006);

    // Sparse deep-space particles.
    vec2 starSpace = uv * vec2(aspect, 1.0) * 210.0;
    vec2 starCell = floor(starSpace);
    vec2 starLocal = fract(starSpace) - 0.5;
    float starSeed = hash21(starCell);
    float starShape = 1.0 - smoothstep(0.025, 0.105, length(starLocal));
    float twinkle = 0.58 + 0.42 * sin(uTime * (0.35 + starSeed) + starSeed * 19.0);
    float stars = step(0.972, starSeed) * starShape * twinkle;
    color += mix(uAccent, uSecondary, starSeed) * stars * 0.72;

    // A world-anchored point lattice only bends locally around the moving focus.
    float lens = 0.025 / (radius + 0.035) + 0.0035 / (radius * radius + 0.012);
    lens *= 0.23 * exp(-radius * 3.2);
    vec2 warped = world + direction * lens;
    vec2 lattice = warped * 60.0;
    vec2 latticeCell = fract(lattice) - 0.5;
    float latticeDot = 1.0 - smoothstep(0.035, 0.09, length(latticeCell));
    float latticeFade = smoothstep(0.018, 0.095, radius) * (1.0 - smoothstep(0.18, 1.35, radius));
    float lensEnergy = exp(-radius * 3.8);
    color += mix(uAccent, uSecondary, 0.28) * latticeDot * latticeFade * (0.06 + lensEnergy * 0.18);

    // Ten sparse world-anchored tracks converge exactly on the pointer core.
    float orbitCrossPx = periodicDistancePx(pathCoordinate);
    float orbitIndex = floor(pathCoordinate + 0.5);
    float absoluteOrbitIndex = abs(orbitIndex);
    float orbitRange = smoothstep(0.35, 0.85, absoluteOrbitIndex)
      * (1.0 - smoothstep(5.15, 5.85, absoluteOrbitIndex));
    float orbitDomain = smoothstep(0.0, 0.014, pathT)
      * (1.0 - smoothstep(1.0, 1.1, pathT));
    float orbitLine = 1.0 - smoothstep(0.42, 1.25, orbitCrossPx);
    float orbitGlow = exp(-orbitCrossPx * 0.56);
    float orbitStrength = orbitRange * orbitDomain
      * smoothstep(0.006, 0.02, radius)
      * (1.0 - smoothstep(1.05, 1.55, length(world)));
    // These are only near-invisible gravitational rails. The moving Points
    // layer supplies the visible meteor heads and their historical trails.
    color += uAccent * orbitStrength * (orbitLine * 0.02 + orbitGlow * 0.0018);

    // A faint local half-step adds focus detail without filling the outer field.
    float fineOrbitCoordinate = pathCoordinate * 2.0;
    float fineOrbitCrossPx = periodicDistancePx(fineOrbitCoordinate);
    float fineOrbitLine = 1.0 - smoothstep(0.38, 1.2, fineOrbitCrossPx);
    float fineOrbitGlow = exp(-fineOrbitCrossPx * 0.66);
    float fineOrbitMask = exp(-radius * 15.0)
      * smoothstep(0.012, 0.035, radius) * orbitDomain;
    color += mix(uAccent, uSecondary, 0.34)
      * fineOrbitMask * (fineOrbitLine * 0.022 + fineOrbitGlow * 0.0025);

    // Small white cursor-following core plus a restrained absorption pulse.
    float cursorScale = (1.0 + uCursorMass * 0.52) * 0.82;
    float pulseAge = 1.0 - uAbsorbPulse;
    float pulseRadius = (0.012 + pulseAge * 0.052) * cursorScale;
    float pulseWidth = (0.0035 + pulseAge * 0.004) * cursorScale;
    float pulseRing = exp(-pow((cursorRadius - pulseRadius) / pulseWidth, 2.0))
      * uAbsorbPulse;
    float glowWide = exp(-cursorRadius * 16.0 / cursorScale);
    float glowTight = exp(-cursorRadius * 45.0 / cursorScale);
    float core = 1.0 - smoothstep(0.0025 * cursorScale, 0.0075 * cursorScale, cursorRadius);
    float ringOne = 1.0 - smoothstep(
      0.004 * cursorScale,
      0.012 * cursorScale,
      abs(cursorRadius - 0.028 * cursorScale)
    );
    float ringTwo = 1.0 - smoothstep(
      0.004 * cursorScale,
      0.011 * cursorScale,
      abs(cursorRadius - 0.048 * cursorScale)
    );
    color += uAccent * glowWide * (0.05 + uAbsorbPulse * 0.08) * uCursorDotOpacity;
    color += uSecondary * glowTight * (0.38 + uAbsorbPulse * 0.2) * uCursorDotOpacity;
    color += mix(uAccent, uSecondary, 0.55) * pulseRing * 0.24 * uCursorDotOpacity;
    color += uAccent * (ringOne * 0.032 + ringTwo * 0.016) * uCursorDotOpacity;
    color += mix(uAccent, vec3(1.0), 0.9)
      * core * (7.6 + uAbsorbPulse * 1.8) * uCursorDotOpacity;

    // Soft vignette keeps the clock readable while retaining the spatial field.
    vec2 vignetteUv = uv * (1.0 - uv.yx);
    float vignette = pow(clamp(vignetteUv.x * vignetteUv.y * 18.0, 0.0, 1.0), 0.2);
    color *= mix(0.52, 1.0, vignette);

    color = color / (color + vec3(0.78));
    gl_FragColor = vec4(color, 1.0);
  }
`;

function hexToRgb(hex) {
  const value = hex.replace("#", "");
  const normalized = value.length === 3
    ? value.split("").map((character) => character + character).join("")
    : value;
  const parsed = Number.parseInt(normalized, 16);
  return {
    r: (parsed >> 16) & 255,
    g: (parsed >> 8) & 255,
    b: parsed & 255,
  };
}

function traceRoundedRect(context, x, y, width, height, radius) {
  const safeRadius = Math.max(0, Math.min(radius, width * 0.5, height * 0.5));
  context.beginPath();
  context.moveTo(x + safeRadius, y);
  context.lineTo(x + width - safeRadius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + safeRadius);
  context.lineTo(x + width, y + height - safeRadius);
  context.quadraticCurveTo(
    x + width,
    y + height,
    x + width - safeRadius,
    y + height,
  );
  context.lineTo(x + safeRadius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - safeRadius);
  context.lineTo(x, y + safeRadius);
  context.quadraticCurveTo(x, y, x + safeRadius, y);
  context.closePath();
}

function roundedRectPerimeter(width, height, radius) {
  const safeRadius = Math.max(0, Math.min(radius, width * 0.5, height * 0.5));
  return 2 * (width + height - 4 * safeRadius) + 2 * Math.PI * safeRadius;
}

export default function GravityField({
  accent = "#9cf7dc",
  secondary = "#3ed9ff",
  reducedMotion = false,
  onReadyChange,
  onNearFieldAbsorb,
}) {
  const canvasRef = useRef(null);
  const cursorCanvasRef = useRef(null);
  const materialRef = useRef(null);
  const meteorSystemRef = useRef(null);
  const cursorColorRef = useRef(hexToRgb(accent));

  useEffect(() => {
    const canvas = canvasRef.current;
    const cursorCanvas = cursorCanvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !cursorCanvas || !host) return undefined;

    const cursorContext = cursorCanvas.getContext("2d");
    if (!cursorContext) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: false,
        antialias: false,
        powerPreference: "high-performance",
      });
    } catch {
      onReadyChange?.(false);
      return undefined;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.35);
    renderer.setPixelRatio(pixelRatio);

    const camera = new THREE.Camera();
    const geometry = new THREE.PlaneGeometry(2, 2);
    const uniforms = {
      uResolution: { value: new THREE.Vector2(1, 1) },
      uPointer: { value: new THREE.Vector2(0.735, 0.47) },
      uCursor: { value: new THREE.Vector2(0.735, 0.47) },
      uAccent: { value: new THREE.Color(accent) },
      uSecondary: { value: new THREE.Color(secondary) },
      uTime: { value: 0 },
      uAbsorbPulse: { value: 0 },
      uCursorDotOpacity: { value: 1 },
      uCursorMass: { value: 0 },
    };
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
    });
    materialRef.current = material;

    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(geometry, material));
    const meteorSystem = createMeteorSystem({
      scene,
      accent,
      secondary,
      reducedMotion,
    });
    meteorSystemRef.current = meteorSystem;

    const pointerTarget = new THREE.Vector2(0.735, 0.47);
    const pointerCurrent = pointerTarget.clone();
    let animationFrame = 0;
    let disposed = false;
    let contextLost = false;
    let hasPointer = false;
    let elapsed = 0;
    let previousTime = performance.now();
    let absorbPulse = 0;
    let cursorMass = 0;
    let cursorMassTarget = 0;
    let borderMorph = 0;
    let attractionVisual = 0;
    let globalAbsorbAge = 2;
    let globalAbsorbPower = 0;
    let globalAbsorbOriginX = 0;
    let globalAbsorbOriginY = 0;
    let releaseWaveAge = 2;
    let releaseWavePower = 0;
    let releaseOriginX = 0;
    let releaseOriginY = 0;
    let hoveredElement = null;
    let borderRect = null;
    let viewWidth = 1;
    let viewHeight = 1;
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");

    const updatePointerFromEvent = (event) => {
      const rect = host.getBoundingClientRect();
      const x = THREE.MathUtils.clamp((event.clientX - rect.left) / rect.width, 0.0, 1.0);
      const y = THREE.MathUtils.clamp(1.0 - (event.clientY - rect.top) / rect.height, 0.0, 1.0);
      pointerTarget.set(x, y);
      uniforms.uCursor.value.copy(pointerTarget);
      return { rect, x, y };
    };

    const isInteractiveTarget = (target) => target instanceof Element
      && Boolean(target.closest(
        "button, a, input, select, textarea, [role='button'], [contenteditable='true'], [data-cursor-border]",
      ));

    const failRendering = () => {
      contextLost = true;
      cancelAnimationFrame(animationFrame);
      cursorContext.clearRect(0, 0, viewWidth, viewHeight);
      onReadyChange?.(false);
    };

    const renderScene = () => {
      try {
        renderer.render(scene, camera);
        return true;
      } catch {
        failRendering();
        return false;
      }
    };

    const measureHoveredElement = () => {
      if (!hoveredElement?.isConnected) return null;
      const hostRect = host.getBoundingClientRect();
      const elementRect = hoveredElement.getBoundingClientRect();
      const computedStyle = window.getComputedStyle(hoveredElement);
      const padding = 3;
      return {
        x: elementRect.left - hostRect.left - padding,
        y: elementRect.top - hostRect.top - padding,
        width: elementRect.width + padding * 2,
        height: elementRect.height + padding * 2,
        radius: (Number.parseFloat(computedStyle.borderTopLeftRadius) || 8) + padding,
      };
    };

    const drawFlowingBorder = (opacity, massProgress) => {
      if (!borderRect || opacity <= 0.001) return;
      const { r, g, b } = cursorColorRef.current;
      const perimeter = roundedRectPerimeter(
        borderRect.width,
        borderRect.height,
        borderRect.radius,
      );
      const brightSegment = Math.min(92, Math.max(28, perimeter * 0.24));
      const dashGap = Math.max(1, perimeter - brightSegment);
      const flowOffset = -((elapsed * (178 + massProgress * 42)) % perimeter);

      cursorContext.save();
      cursorContext.globalAlpha = opacity;
      traceRoundedRect(
        cursorContext,
        borderRect.x,
        borderRect.y,
        borderRect.width,
        borderRect.height,
        borderRect.radius,
      );
      cursorContext.setLineDash([]);
      cursorContext.lineWidth = 1;
      cursorContext.strokeStyle = `rgba(${r}, ${g}, ${b}, ${0.18 + massProgress * 0.08})`;
      cursorContext.shadowColor = `rgba(${r}, ${g}, ${b}, 0.34)`;
      cursorContext.shadowBlur = 8 + massProgress * 5;
      cursorContext.stroke();

      cursorContext.setLineDash([brightSegment, dashGap]);
      cursorContext.lineDashOffset = flowOffset;
      cursorContext.lineCap = "round";
      cursorContext.lineWidth = 4 + massProgress * 0.8;
      cursorContext.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.24)`;
      cursorContext.shadowColor = `rgba(${r}, ${g}, ${b}, 0.9)`;
      cursorContext.shadowBlur = 13 + massProgress * 7 + absorbPulse * 5;
      cursorContext.stroke();

      cursorContext.lineWidth = 1.25 + massProgress * 0.35;
      cursorContext.strokeStyle = `rgba(244, 255, 251, ${0.9 + absorbPulse * 0.1})`;
      cursorContext.shadowBlur = 5 + massProgress * 3;
      cursorContext.stroke();
      cursorContext.restore();
    };

    const drawCursor = () => {
      cursorContext.clearRect(0, 0, viewWidth, viewHeight);
      if (contextLost || reducedMotion) return;
      const { r, g, b } = cursorColorRef.current;

      const releaseProgress = releaseWaveAge / 0.9;
      if (releaseProgress < 1) {
        const easedRelease = 1 - Math.pow(1 - releaseProgress, 3);
        const releaseAlpha = Math.pow(1 - releaseProgress, 2);
        const releaseRadius = 12 + easedRelease * (72 + releaseWavePower * 72);
        cursorContext.save();
        cursorContext.globalCompositeOperation = "lighter";
        cursorContext.globalAlpha = releaseAlpha * (0.34 + releaseWavePower * 0.66);
        cursorContext.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.95)`;
        cursorContext.shadowColor = `rgba(${r}, ${g}, ${b}, 0.86)`;
        cursorContext.shadowBlur = 18 + releaseWavePower * 18;
        cursorContext.lineWidth = 1.2 + (1 - releaseProgress) * 2.2;
        cursorContext.beginPath();
        cursorContext.arc(releaseOriginX, releaseOriginY, releaseRadius, 0, Math.PI * 2);
        cursorContext.stroke();
        cursorContext.globalAlpha *= 0.42;
        cursorContext.beginPath();
        cursorContext.arc(
          releaseOriginX,
          releaseOriginY,
          releaseRadius * 0.68,
          0,
          Math.PI * 2,
        );
        cursorContext.stroke();
        cursorContext.restore();
      }

      const globalAbsorbProgress = globalAbsorbAge / 0.82;
      if (globalAbsorbProgress < 1) {
        const collapse = Math.pow(1 - globalAbsorbProgress, 2.2);
        const absorbRadius = 18
          + collapse * Math.hypot(viewWidth, viewHeight) * 0.72;
        const absorbAlpha = Math.sin(globalAbsorbProgress * Math.PI)
          * (0.2 + globalAbsorbPower * 0.46);
        cursorContext.save();
        cursorContext.globalCompositeOperation = "lighter";
        cursorContext.globalAlpha = absorbAlpha;
        cursorContext.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.92)`;
        cursorContext.shadowColor = `rgba(${r}, ${g}, ${b}, 0.74)`;
        cursorContext.shadowBlur = 16 + globalAbsorbPower * 14;
        cursorContext.lineWidth = 1.1 + globalAbsorbPower * 0.9;
        cursorContext.setLineDash([5, 11]);
        cursorContext.lineDashOffset = elapsed * 42;
        cursorContext.beginPath();
        cursorContext.arc(
          globalAbsorbOriginX,
          globalAbsorbOriginY,
          absorbRadius,
          0,
          Math.PI * 2,
        );
        cursorContext.stroke();
        cursorContext.restore();
      }

      if (!hasPointer) return;
      const x = pointerTarget.x * viewWidth;
      const y = (1.0 - pointerTarget.y) * viewHeight;
      const massProgress = 1 - Math.exp(-cursorMass / 5);
      const dotOpacity = 1 - borderMorph;

      if (dotOpacity > 0.001) {
        const haloRadius = (18 + massProgress * 16 + absorbPulse * 9) * 0.8;
        const coreRadius = (2.6 + massProgress * 4.4 + absorbPulse * 0.8) * 0.85;
        const gradient = cursorContext.createRadialGradient(x, y, 0, x, y, haloRadius);
        gradient.addColorStop(0, "rgba(255, 255, 255, 0.9)");
        gradient.addColorStop(0.16, `rgba(${r}, ${g}, ${b}, ${0.42 + absorbPulse * 0.13})`);
        gradient.addColorStop(0.52, `rgba(${r}, ${g}, ${b}, ${0.09 + absorbPulse * 0.05})`);
        gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

        cursorContext.save();
        cursorContext.globalAlpha = dotOpacity;
        cursorContext.fillStyle = gradient;
        cursorContext.beginPath();
        cursorContext.arc(x, y, haloRadius, 0, Math.PI * 2);
        cursorContext.fill();

        cursorContext.fillStyle = `rgba(255, 255, 255, ${0.9 + absorbPulse * 0.06})`;
        cursorContext.beginPath();
        cursorContext.arc(x, y, coreRadius, 0, Math.PI * 2);
        cursorContext.fill();

        if (attractionVisual > 0.01) {
          const intakeRadius = (15 + massProgress * 6 + Math.sin(elapsed * 7) * 1.4) * 0.8;
          cursorContext.globalAlpha = dotOpacity * attractionVisual * 0.6;
          cursorContext.globalCompositeOperation = "lighter";
          cursorContext.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.68)`;
          cursorContext.shadowColor = `rgba(${r}, ${g}, ${b}, 0.5)`;
          cursorContext.shadowBlur = 7;
          cursorContext.lineWidth = 0.95;
          cursorContext.setLineDash([2, 5]);
          cursorContext.lineDashOffset = elapsed * 34;
          cursorContext.beginPath();
          cursorContext.arc(x, y, intakeRadius, 0, Math.PI * 2);
          cursorContext.stroke();
          cursorContext.setLineDash([]);
        }
        cursorContext.restore();
      }

      drawFlowingBorder(borderMorph, massProgress);
    };

    const resize = () => {
      const { width, height } = host.getBoundingClientRect();
      viewWidth = Math.max(1, width);
      viewHeight = Math.max(1, height);
      renderer.setSize(viewWidth, viewHeight, false);
      cursorCanvas.width = Math.max(1, Math.round(viewWidth * pixelRatio));
      cursorCanvas.height = Math.max(1, Math.round(viewHeight * pixelRatio));
      cursorContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      uniforms.uResolution.value.set(viewWidth, viewHeight);
      meteorSystem.resize(viewWidth, viewHeight, pixelRatio);
      renderScene();
      drawCursor();
    };

    const handlePointerMove = (event) => {
      if (reducedMotion) return;
      const { rect, x, y } = updatePointerFromEvent(event);
      const eventTarget = event.target instanceof Element ? event.target : null;
      const nextHoveredElement = eventTarget?.closest("[data-cursor-border]") ?? null;
      const validHoveredElement = nextHoveredElement && host.contains(nextHoveredElement)
        ? nextHoveredElement
        : null;
      if (validHoveredElement !== hoveredElement) {
        hoveredElement = validHoveredElement;
        if (hoveredElement) {
          borderRect = {
            x: x * rect.width - 8,
            y: (1 - y) * rect.height - 8,
            width: 16,
            height: 16,
            radius: 8,
          };
        }
      }
      if (!hasPointer) {
        hasPointer = true;
        pointerCurrent.copy(pointerTarget);
        uniforms.uPointer.value.copy(pointerTarget);
      }
      if (!contextLost) onReadyChange?.(true);
    };

    const handlePointerDown = (event) => {
      if (reducedMotion || !finePointer.matches) return;
      updatePointerFromEvent(event);

      if (event.button === 2) return;
      if (event.button !== 0 || isInteractiveTarget(event.target)) return;
      const capturedCount = meteorSystem.absorbAll(pointerTarget);
      absorbPulse = Math.max(absorbPulse, capturedCount > 0 ? 0.82 : 0.3);
      globalAbsorbOriginX = pointerTarget.x * viewWidth;
      globalAbsorbOriginY = (1 - pointerTarget.y) * viewHeight;
      globalAbsorbPower = Math.min(1, 0.22 + capturedCount / 10);
      globalAbsorbAge = 0;
    };

    const handleContextMenu = (event) => {
      if (reducedMotion || !finePointer.matches || isInteractiveTarget(event.target)) return;
      event.preventDefault();
      updatePointerFromEvent(event);
      const releasedCount = meteorSystem.releaseStored(pointerTarget);
      cursorMassTarget = 0;
      absorbPulse = 0;
      releaseOriginX = pointerTarget.x * viewWidth;
      releaseOriginY = (1 - pointerTarget.y) * viewHeight;
      releaseWavePower = releasedCount > 0
        ? Math.min(1, 0.26 + releasedCount / 18)
        : 0.08;
      releaseWaveAge = 0;
      globalAbsorbAge = 2;
    };

    const render = (timestamp = performance.now()) => {
      if (disposed || contextLost || document.hidden) return;
      const delta = Math.min((timestamp - previousTime) / 1000, 0.1);
      previousTime = timestamp;
      if (hoveredElement && !hoveredElement.isConnected) hoveredElement = null;
      const damping = 1.0 - Math.exp(-10.0 * delta);
      pointerCurrent.lerp(pointerTarget, damping);
      const borderDamping = 1.0 - Math.exp(-18.0 * delta);
      borderMorph += ((hoveredElement ? 1 : 0) - borderMorph) * borderDamping;
      const attractionTarget = hasPointer ? 1 : 0;
      const attractionDamping = 1.0 - Math.exp(-16.0 * delta);
      attractionVisual += (attractionTarget - attractionVisual) * attractionDamping;
      const measuredBorderRect = measureHoveredElement();
      if (measuredBorderRect) {
        if (!borderRect) borderRect = measuredBorderRect;
        const rectDamping = 1.0 - Math.exp(-20.0 * delta);
        borderRect.x += (measuredBorderRect.x - borderRect.x) * rectDamping;
        borderRect.y += (measuredBorderRect.y - borderRect.y) * rectDamping;
        borderRect.width += (measuredBorderRect.width - borderRect.width) * rectDamping;
        borderRect.height += (measuredBorderRect.height - borderRect.height) * rectDamping;
        borderRect.radius += (measuredBorderRect.radius - borderRect.radius) * rectDamping;
      } else if (borderRect) {
        const collapseDamping = 1.0 - Math.exp(-22.0 * delta);
        const cursorX = pointerTarget.x * viewWidth;
        const cursorY = (1 - pointerTarget.y) * viewHeight;
        borderRect.x += (cursorX - 8 - borderRect.x) * collapseDamping;
        borderRect.y += (cursorY - 8 - borderRect.y) * collapseDamping;
        borderRect.width += (16 - borderRect.width) * collapseDamping;
        borderRect.height += (16 - borderRect.height) * collapseDamping;
        borderRect.radius += (8 - borderRect.radius) * collapseDamping;
        if (borderMorph < 0.002) borderRect = null;
      }
      uniforms.uPointer.value.copy(pointerCurrent);
      uniforms.uCursor.value.copy(pointerTarget);
      const meteorFrame = meteorSystem.update(delta, pointerTarget, {
        attracting: Boolean(attractionTarget),
      });
      if (meteorFrame.absorbedDelta > 0) {
        absorbPulse = Math.min(1.0, absorbPulse + meteorFrame.pulseStrength);
      }
      if (meteorFrame.nearFieldAbsorbedDelta > 0) {
        onNearFieldAbsorb?.(meteorFrame.nearFieldAbsorbedDelta);
      }
      cursorMassTarget = meteorFrame.storedCount;
      cursorCanvas.dataset.storedPoints = String(meteorFrame.storedCount);
      cursorCanvas.dataset.attracting = attractionTarget ? "true" : "false";
      absorbPulse *= Math.exp(-3.4 * delta);
      const massRate = cursorMassTarget < cursorMass ? 7.5 : 1.45;
      const massDamping = 1.0 - Math.exp(-massRate * delta);
      cursorMass += (cursorMassTarget - cursorMass) * massDamping;
      const massProgress = 1 - Math.exp(-cursorMass / 5);
      elapsed += reducedMotion ? 0 : delta;
      uniforms.uTime.value = elapsed;
      uniforms.uAbsorbPulse.value = absorbPulse;
      uniforms.uCursorDotOpacity.value = 1 - borderMorph;
      uniforms.uCursorMass.value = massProgress;
      if (!renderScene()) return;
      globalAbsorbAge += delta;
      releaseWaveAge += delta;
      drawCursor();
      if (!reducedMotion) animationFrame = requestAnimationFrame(render);
    };

    const handleVisibilityChange = () => {
      cancelAnimationFrame(animationFrame);
      if (!document.hidden && !reducedMotion) {
        previousTime = performance.now();
        animationFrame = requestAnimationFrame(render);
      }
    };

    const handlePointerOut = (event) => {
      if (event.relatedTarget !== null) return;
      hoveredElement = null;
      hasPointer = false;
      cursorContext.clearRect(0, 0, viewWidth, viewHeight);
      onReadyChange?.(false);
    };

    const handleWindowBlur = () => {
      hoveredElement = null;
      hasPointer = false;
      cursorContext.clearRect(0, 0, viewWidth, viewHeight);
      onReadyChange?.(false);
    };

    const handleContextLost = (event) => {
      event.preventDefault();
      failRendering();
    };

    const handleContextRestored = () => {
      if (disposed) return;
      contextLost = false;
      previousTime = performance.now();
      resize();
      if (hasPointer && !reducedMotion) onReadyChange?.(true);
      if (!reducedMotion) animationFrame = requestAnimationFrame(render);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(host);
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerout", handlePointerOut);
    window.addEventListener("blur", handleWindowBlur);
    host.addEventListener("pointerdown", handlePointerDown);
    host.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    canvas.addEventListener("webglcontextlost", handleContextLost);
    canvas.addEventListener("webglcontextrestored", handleContextRestored);
    resize();
    render();

    return () => {
      disposed = true;
      onReadyChange?.(false);
      cancelAnimationFrame(animationFrame);
      observer.disconnect();
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerout", handlePointerOut);
      window.removeEventListener("blur", handleWindowBlur);
      host.removeEventListener("pointerdown", handlePointerDown);
      host.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      canvas.removeEventListener("webglcontextrestored", handleContextRestored);
      meteorSystem.dispose();
      scene.clear();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      materialRef.current = null;
      meteorSystemRef.current = null;
      cursorContext.clearRect(0, 0, viewWidth, viewHeight);
    };
  }, [onNearFieldAbsorb, onReadyChange, reducedMotion]);

  useEffect(() => {
    const material = materialRef.current;
    if (!material) return;
    material.uniforms.uAccent.value.set(accent);
    material.uniforms.uSecondary.value.set(secondary);
    meteorSystemRef.current?.setColors(accent, secondary);
    cursorColorRef.current = hexToRgb(accent);
  }, [accent, secondary]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="gravity-field"
        aria-hidden="true"
      />
      <canvas
        ref={cursorCanvasRef}
        className="gravity-cursor"
        aria-hidden="true"
      />
    </>
  );
}

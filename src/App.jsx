import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Crosshair, MouseSimple, Plus } from "@phosphor-icons/react";
import GravityField from "./components/GravityField.jsx";
import MagneticControl from "./components/MagneticControl.jsx";
import {
  resolveSiteConfig,
  validateSiteConfig,
} from "./config/siteConfig.js";

const SITE_CONFIG = validateSiteConfig(resolveSiteConfig(import.meta.env));

const INTERACTION_GUIDE_COPY = {
  en: [
    { command: "MOVE TO ABSORB", result: "CAPTURE ONE" },
    { command: "LEFT CLICK", result: "ABSORB ALL" },
    { command: "RIGHT CLICK", result: "RELEASE" },
  ],
  zh: [
    { command: "移动吸收", result: "吸收一个光点" },
    { command: "左键点击", result: "全屏吸收" },
    { command: "右键点击", result: "全部释放" },
  ],
};

const PALETTES = [
  {
    name: "Mint",
    accent: "#9cf7dc",
    secondary: "#3ed9ff",
    accentMuted: "#6ebda7",
    grid: "#183d35",
    glow: "rgba(132, 255, 220, 0.22)",
  },
  {
    name: "Arctic",
    accent: "#b8eeff",
    secondary: "#79ffe2",
    accentMuted: "#6ea8ba",
    grid: "#17313a",
    glow: "rgba(118, 218, 255, 0.22)",
  },
  {
    name: "Violet",
    accent: "#d3c1ff",
    secondary: "#82a8ff",
    accentMuted: "#8d79bd",
    grid: "#2a2140",
    glow: "rgba(176, 144, 255, 0.22)",
  },
  {
    name: "Solar",
    accent: "#ffe7a8",
    secondary: "#ff9d62",
    accentMuted: "#bca56e",
    grid: "#3d351b",
    glow: "rgba(255, 211, 112, 0.2)",
  },
  {
    name: "Mono",
    accent: "#edf4f1",
    secondary: "#aebbb6",
    accentMuted: "#969f9b",
    grid: "#292d2b",
    glow: "rgba(229, 242, 237, 0.16)",
  },
];

function useReducedMotion() {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return reducedMotion;
}

function getInteractionGuideLanguage() {
  const systemLanguage = typeof navigator === "undefined"
    ? "en"
    : navigator.language;
  return /^zh(?:-|$)/i.test(systemLanguage) ? "zh" : "en";
}

function isInteractiveTarget(target) {
  return target instanceof Element && Boolean(
    target.closest(
      "button, a, input, select, textarea, [role='button'], [contenteditable='true'], [data-cursor-border]",
    ),
  );
}

function formatClock(date, use24Hour, timeZone) {
  const timeParts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: use24Hour ? "h23" : "h12",
  }).formatToParts(date);
  const readTimePart = (type) =>
    timeParts.find((part) => part.type === type)?.value ?? "";

  const dateParts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).formatToParts(date);
  const readDatePart = (type) =>
    dateParts.find((part) => part.type === type)?.value ?? "";

  return {
    hours: readTimePart("hour").padStart(2, "0"),
    minutes: readTimePart("minute").padStart(2, "0"),
    seconds: readTimePart("second").padStart(2, "0"),
    period: readTimePart("dayPeriod").toUpperCase(),
    dateLabel: [
      readDatePart("weekday"),
      readDatePart("day"),
      readDatePart("month"),
      readDatePart("year"),
    ]
      .join(" ")
      .toUpperCase(),
  };
}

function ClockGlyphs({ value, variant }) {
  return Array.from(value).map((glyph, index) => {
    const isDigit = /\d/.test(glyph);

    return (
      <span
        key={`${variant}-${index}`}
        className={`clock__glyph clock__glyph--${variant}`}
        data-clock-glyph={isDigit ? "true" : undefined}
        data-text={glyph}
      >
        {glyph}
      </span>
    );
  });
}

export function App() {
  const [now, setNow] = useState(() => new Date());
  const [use24Hour, setUse24Hour] = useState(true);
  const [paletteIndex, setPaletteIndex] = useState(0);
  const [idle, setIdle] = useState(false);
  const [cursorReady, setCursorReady] = useState(false);
  const [guideStep, setGuideStep] = useState(null);
  const sceneRef = useRef(null);
  const activeClockGlyphRef = useRef(null);
  const nearFieldAbsorbedRef = useRef(false);
  const reducedMotion = useReducedMotion();
  const palette = PALETTES[paletteIndex];
  const guideLanguage = useMemo(getInteractionGuideLanguage, []);
  const guideSteps = INTERACTION_GUIDE_COPY[guideLanguage];
  const clock = useMemo(
    () => formatClock(now, use24Hour, SITE_CONFIG.timeZone),
    [now, use24Hour],
  );

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let idleTimer = 0;
    const wake = () => {
      setIdle(false);
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => setIdle(true), 9000);
    };

    wake();
    window.addEventListener("pointermove", wake, { passive: true });
    window.addEventListener("keydown", wake);
    window.addEventListener("touchstart", wake, { passive: true });
    return () => {
      window.clearTimeout(idleTimer);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("keydown", wake);
      window.removeEventListener("touchstart", wake);
    };
  }, []);

  useEffect(() => {
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");

    if (
      reducedMotion ||
      !finePointer.matches
    ) {
      return undefined;
    }

    const revealTimer = window.setTimeout(() => {
      setGuideStep(nearFieldAbsorbedRef.current ? 1 : 0);
    }, 900);

    return () => {
      window.clearTimeout(revealTimer);
    };
  }, [reducedMotion]);

  const handleNearFieldAbsorb = useCallback(() => {
    nearFieldAbsorbedRef.current = true;
    setGuideStep((current) => current === 0 ? 1 : current);
  }, []);

  const handlePointerMove = (event) => {
    if (reducedMotion || !sceneRef.current) return;
    const rect = sceneRef.current.getBoundingClientRect();
    const normalizedX = (event.clientX - rect.left) / rect.width;
    const normalizedY = (event.clientY - rect.top) / rect.height;
    const x = Math.min(1, Math.max(0, normalizedX));
    const y = Math.min(1, Math.max(0, normalizedY));
    sceneRef.current.style.setProperty(
      "--clock-rotate-x",
      `${(y - 0.5) * 6}deg`,
    );
    sceneRef.current.style.setProperty(
      "--clock-rotate-y",
      `${(0.5 - x) * 8}deg`,
    );
    sceneRef.current.style.setProperty("--clock-shine-x", `${x * 100}%`);
    sceneRef.current.style.setProperty("--clock-shine-y", `${y * 100}%`);

    const eventTarget = event.target instanceof Element ? event.target : null;
    const nextGlyph = eventTarget?.closest("[data-clock-glyph]") ?? null;
    const validGlyph = nextGlyph && sceneRef.current.contains(nextGlyph)
      ? nextGlyph
      : null;

    if (activeClockGlyphRef.current !== validGlyph) {
      activeClockGlyphRef.current?.removeAttribute("data-clock-highlight");
      activeClockGlyphRef.current = validGlyph;
      activeClockGlyphRef.current?.setAttribute("data-clock-highlight", "true");
    }

    if (validGlyph) {
      const glyphRect = validGlyph.getBoundingClientRect();
      const glyphX = ((event.clientX - glyphRect.left) / glyphRect.width) * 100;
      const glyphY = ((event.clientY - glyphRect.top) / glyphRect.height) * 100;
      validGlyph.style.setProperty("--glyph-pointer-x", `${Math.min(100, Math.max(0, glyphX))}%`);
      validGlyph.style.setProperty("--glyph-pointer-y", `${Math.min(100, Math.max(0, glyphY))}%`);
    }
  };

  const clearPointerEffects = () => {
    sceneRef.current?.style.setProperty("--clock-rotate-x", "0deg");
    sceneRef.current?.style.setProperty("--clock-rotate-y", "0deg");
    activeClockGlyphRef.current?.removeAttribute("data-clock-highlight");
    activeClockGlyphRef.current = null;
  };

  const handleGuidePointerDown = (event) => {
    if (
      event.pointerType !== "mouse" ||
      event.button !== 0 ||
      isInteractiveTarget(event.target)
    ) {
      return;
    }
    setGuideStep((current) => current === 1 ? 2 : current);
  };

  const handleGuideContextMenu = (event) => {
    if (guideStep !== 2 || isInteractiveTarget(event.target)) return;
    setGuideStep(null);
  };

  const content = (
    <main
      ref={sceneRef}
      className={[
        "timepiece",
        idle ? "timepiece--idle" : "",
        cursorReady && !reducedMotion ? "timepiece--custom-cursor" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        "--accent": palette.accent,
        "--secondary-accent": palette.secondary,
        "--accent-muted": palette.accentMuted,
        "--grid-color": palette.grid,
        "--accent-glow": palette.glow,
      }}
      onPointerMove={handlePointerMove}
      onPointerLeave={clearPointerEffects}
      onPointerDown={handleGuidePointerDown}
      onContextMenu={handleGuideContextMenu}
    >
      <GravityField
        accent={palette.accent}
        secondary={palette.secondary}
        reducedMotion={reducedMotion}
        onReadyChange={setCursorReady}
        onNearFieldAbsorb={handleNearFieldAbsorb}
      />
      <div className="scene-shading" aria-hidden="true" />

      <header className="site-header interface-chrome">
        <div className="brand-lockup">
          <div className="wordmark" aria-label={SITE_CONFIG.siteTitle}>
            <span className="wordmark__signal" aria-hidden="true" />
            <span>{SITE_CONFIG.siteTitle}</span>
          </div>
          <Plus className="brand-lockup__mark" size={14} weight="thin" aria-hidden="true" />
        </div>

        <div className="display-controls">
          <div className="mode-switch" role="group" aria-label="Time format">
            <MagneticControl disabled={reducedMotion} padding={28} magnetStrength={5}>
              <button
                type="button"
                className="mode-switch__button"
                data-cursor-border
                data-active={!use24Hour}
                aria-pressed={!use24Hour}
                onClick={() => setUse24Hour(false)}
              >
                12H
              </button>
            </MagneticControl>
            <MagneticControl disabled={reducedMotion} padding={28} magnetStrength={5}>
              <button
                type="button"
                className="mode-switch__button"
                data-cursor-border
                data-active={use24Hour}
                aria-pressed={use24Hour}
                onClick={() => setUse24Hour(true)}
              >
                24H
              </button>
            </MagneticControl>
          </div>

          <span className="display-controls__divider" aria-hidden="true" />

          <MagneticControl disabled={reducedMotion} padding={34} magnetStrength={4.5}>
            <div
              className="palette-control"
              role="group"
              aria-label={`Accent palette. Current palette: ${palette.name}`}
            >
              <span className="palette-control__track">
                {PALETTES.map((color, index) => (
                  <button
                    key={color.name}
                    type="button"
                    className="palette-control__option"
                    aria-label={`Use ${color.name} palette`}
                    aria-pressed={index === paletteIndex}
                    title={color.name}
                    onClick={() => setPaletteIndex(index)}
                  >
                    <span
                      className="palette-control__swatch"
                      data-cursor-border
                      data-active={index === paletteIndex}
                      style={{ "--swatch": color.accent }}
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </span>
            </div>
          </MagneticControl>
        </div>
      </header>

      <section className="clock-panel" aria-label={`Current time in ${SITE_CONFIG.locationLabel}`}>
        <time
          className="clock"
          dateTime={now.toISOString()}
          role="timer"
          aria-label={`${clock.hours}:${clock.minutes}:${clock.seconds}${clock.period ? ` ${clock.period}` : ""}, ${SITE_CONFIG.locationLabel}`}
        >
          <span className="clock__primary" aria-hidden="true">
            <ClockGlyphs
              value={`${clock.hours}:${clock.minutes}`}
              variant="primary"
            />
          </span>
          <span className="clock__secondary" aria-hidden="true">
            <span className="clock__seconds">
              <ClockGlyphs value={`:${clock.seconds}`} variant="secondary" />
            </span>
            {clock.period && <span className="clock__period">{clock.period}</span>}
          </span>
        </time>

        <div className="clock-meta">
          <div className="clock-meta__date-row">
            <Crosshair size={22} weight="light" aria-hidden="true" />
            <span className="clock-meta__date">{clock.dateLabel}</span>
            <span className="clock-meta__rule" aria-hidden="true" />
          </div>
          <span className="clock-meta__location">{SITE_CONFIG.locationLabel}</span>
        </div>
      </section>

      <footer className="site-footer interface-chrome">
        <span className="site-footer__line" aria-hidden="true" />
        <div className="site-footer__item">
          <span>© {clock.dateLabel.slice(-4)}</span>
        </div>
        {SITE_CONFIG.icp.enabled && (
          <>
            <span className="site-footer__node" aria-hidden="true" />
            <div className="site-footer__status">
              <span className="status-dot" aria-hidden="true" />
              <a
                className="site-footer__link"
                href={SITE_CONFIG.icp.url}
                target="_blank"
                rel="noreferrer"
              >
                {SITE_CONFIG.icp.number}
              </a>
            </div>
          </>
        )}
        <span className="site-footer__line" aria-hidden="true" />
      </footer>

      {guideStep !== null && (
        <aside
          className="interaction-guide"
          data-interaction-guide
          data-step={guideStep}
          data-language={guideLanguage}
          lang={guideLanguage === "zh" ? "zh-CN" : "en"}
          role="status"
          aria-label={`${guideSteps[guideStep].command}: ${guideSteps[guideStep].result}`}
        >
          <span className="interaction-guide__rule" aria-hidden="true" />
          <MouseSimple
            className="interaction-guide__icon"
            size={21}
            weight="thin"
            aria-hidden="true"
          />
          <span className="interaction-guide__steps" aria-hidden="true">
            {guideSteps.map((step, index) => (
              <span
                key={step.command}
                className="interaction-guide__step"
                data-active={guideStep === index}
                data-complete={index < guideStep}
              >
                <span className="interaction-guide__index">0{index + 1}</span>
                <span className="interaction-guide__copy">
                  <span className="interaction-guide__command">{step.command}</span>
                  <span className="interaction-guide__result">{step.result}</span>
                </span>
              </span>
            ))}
          </span>
          <span className="interaction-guide__rule" aria-hidden="true" />
        </aside>
      )}

    </main>
  );

  return content;
}

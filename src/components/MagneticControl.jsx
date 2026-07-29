import { useEffect, useRef, useState } from "react";

const RESTING_MOTION = Object.freeze({
  engaged: false,
  x: 0,
  y: 0,
});

export default function MagneticControl({
  children,
  padding = 56,
  disabled = false,
  magnetStrength = 3.2,
  wrapperClassName = "",
  innerClassName = "",
  ...props
}) {
  const controlRef = useRef(null);
  const [motion, setMotion] = useState(RESTING_MOTION);

  useEffect(() => {
    if (disabled) {
      setMotion(RESTING_MOTION);
      return undefined;
    }

    const updateMotion = (event) => {
      const control = controlRef.current;
      if (!control) return;

      const bounds = control.getBoundingClientRect();
      const centerX = bounds.left + bounds.width * 0.5;
      const centerY = bounds.top + bounds.height * 0.5;
      const deltaX = event.clientX - centerX;
      const deltaY = event.clientY - centerY;
      const horizontalReach = bounds.width * 0.5 + padding;
      const verticalReach = bounds.height * 0.5 + padding;

      if (
        Math.abs(deltaX) <= horizontalReach
        && Math.abs(deltaY) <= verticalReach
      ) {
        const strength = Math.max(0.001, Math.abs(magnetStrength));
        setMotion({
          engaged: true,
          x: deltaX / strength,
          y: deltaY / strength,
        });
        return;
      }

      setMotion((current) => current.engaged ? RESTING_MOTION : current);
    };

    window.addEventListener("pointermove", updateMotion, { passive: true });
    return () => window.removeEventListener("pointermove", updateMotion);
  }, [disabled, magnetStrength, padding]);

  return (
    <div
      ref={controlRef}
      className={wrapperClassName}
      style={{ position: "relative", display: "inline-flex" }}
      {...props}
    >
      <div
        className={innerClassName}
        style={{
          transform: `translate3d(${motion.x}px, ${motion.y}px, 0)`,
          transition: motion.engaged
            ? "transform 220ms cubic-bezier(.2,.8,.2,1)"
            : "transform 480ms cubic-bezier(.2,.8,.2,1)",
          willChange: "transform",
        }}
      >
        {children}
      </div>
    </div>
  );
}

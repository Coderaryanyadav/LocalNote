import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface TooltipProps {
  label: string;
  shortcut?: string;
  side?: "top" | "bottom";
  children: ReactNode;
}

interface Position {
  x: number;
  y: number;
}

export function Tooltip({ label, shortcut, side = "bottom", children }: TooltipProps) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const timerRef = useRef<number | null>(null);
  const [position, setPosition] = useState<Position | null>(null);

  function show() {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      const node = anchorRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      setPosition(
        side === "top"
          ? { x: rect.left + rect.width / 2, y: rect.top - 6 }
          : { x: rect.left + rect.width / 2, y: rect.bottom + 6 },
      );
    }, 350);
  }

  function hide() {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setPosition(null);
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  // Hide when the page scrolls or the window resizes, so the tooltip never floats away.
  useEffect(() => {
    if (!position) return;
    function onMove() {
      setPosition(null);
    }
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [position]);

  return (
    <span
      className="tooltip-anchor"
      ref={anchorRef}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
    >
      {children}
      {position &&
        createPortal(
          <div
            className={`ln-tooltip tooltip-floating tooltip-${side}`}
            role="tooltip"
            style={{ left: position.x, top: position.y }}
          >
            {label}
            {shortcut ? <kbd className="ln-kbd">{shortcut}</kbd> : null}
          </div>,
          document.body,
        )}
    </span>
  );
}

import { useRef, type ReactNode } from "react";
import { clamp, usePersistentState } from "../lib/hooks";

export interface ResizeHandleProps {
  orientation?: "vertical" | "horizontal";
  onResize: (deltaPx: number) => void;
  onReset?: () => void;
  label: string;
  testId?: string;
  className?: string;
}

export function ResizeHandle({
  orientation = "vertical",
  onResize,
  onReset,
  label,
  testId,
  className = "",
}: ResizeHandleProps) {
  const lastPos = useRef<number | null>(null);
  const isHorizontal = orientation === "horizontal";
  const bodyClass = isHorizontal ? "is-resizing-row" : "is-resizing";

  return (
    <div
      className={`resize-handle ${isHorizontal ? "resize-handle--horizontal" : "resize-handle--vertical"} ${className}`.trim()}
      role="separator"
      tabIndex={0}
      aria-orientation={isHorizontal ? "horizontal" : "vertical"}
      aria-label={label}
      title={`${label} (double-click to reset)`}
      data-testid={testId}
      onDoubleClick={() => onReset?.()}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 40 : 16;
        if (isHorizontal) {
          if (event.key === "ArrowUp") {
            event.preventDefault();
            onResize(-step);
          } else if (event.key === "ArrowDown") {
            event.preventDefault();
            onResize(step);
          }
        } else {
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            onResize(-step);
          } else if (event.key === "ArrowRight") {
            event.preventDefault();
            onResize(step);
          }
        }
        if (event.key === "Home" || event.key === "0") {
          event.preventDefault();
          onReset?.();
        }
      }}
      onPointerDown={(event) => {
        event.preventDefault();
        lastPos.current = isHorizontal ? event.clientY : event.clientX;
        event.currentTarget.setPointerCapture(event.pointerId);
        document.body.classList.add(bodyClass);
      }}
      onPointerMove={(event) => {
        if (lastPos.current === null) return;
        const current = isHorizontal ? event.clientY : event.clientX;
        const delta = current - lastPos.current;
        lastPos.current = current;
        onResize(delta);
      }}
      onPointerUp={(event) => {
        lastPos.current = null;
        document.body.classList.remove(bodyClass);
        try {
          event.currentTarget.releasePointerCapture(event.pointerId);
        } catch {
          /* pointer capture already released */
        }
      }}
      onPointerCancel={() => {
        lastPos.current = null;
        document.body.classList.remove(bodyClass);
      }}
    />
  );
}

export interface ResizableSplitProps {
  direction?: "horizontal" | "vertical";
  storageKey: string;
  defaultRatio?: number;
  minRatio?: number;
  maxRatio?: number;
  label: string;
  className?: string;
  fillHeight?: boolean;
  first: ReactNode;
  second: ReactNode;
}

export function ResizableSplit({
  direction = "horizontal",
  storageKey,
  defaultRatio = 0.64,
  minRatio = 0.22,
  maxRatio = 0.82,
  label,
  className = "",
  fillHeight = false,
  first,
  second,
}: ResizableSplitProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [ratio, setRatio] = usePersistentState<number>(storageKey, defaultRatio);
  const safeRatio = clamp(Number.isFinite(ratio) ? ratio : defaultRatio, minRatio, maxRatio);
  const isVertical = direction === "vertical";

  function handleResize(deltaPx: number) {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const total = isVertical ? rect.height : rect.width;
    if (total <= 0) return;
    setRatio((prev) => {
      const current = clamp(Number.isFinite(prev) ? prev : defaultRatio, minRatio, maxRatio);
      return clamp(current + deltaPx / total, minRatio, maxRatio);
    });
  }

  return (
    <div
      ref={containerRef}
      className={`ln-split ${isVertical ? "ln-split--vertical" : "ln-split--horizontal"} ${fillHeight ? "ln-split--fill" : ""} ${className}`.trim()}
    >
      <div
        className="ln-split-pane"
        style={{
          flex: `0 0 calc(${(safeRatio * 100).toFixed(2)}% - 6px)`,
        }}
      >
        {first}
      </div>
      <ResizeHandle
        orientation={isVertical ? "horizontal" : "vertical"}
        className="ln-split-handle"
        label={label}
        onResize={handleResize}
        onReset={() => setRatio(defaultRatio)}
      />
      <div className="ln-split-pane ln-split-pane--second">{second}</div>
    </div>
  );
}

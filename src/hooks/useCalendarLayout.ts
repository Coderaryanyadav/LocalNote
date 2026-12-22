import { useCallback, useEffect, useState } from "react";
import { backend, isDesktopRuntime } from "../lib/backend";

export type CalendarWidgetId =
  | "quick_create"
  | "mini_calendar"
  | "overview"
  | "unscheduled"
  | "upcoming_deadlines"
  | "court_hearings"
  | "overdue_tasks"
  | "recent_cases"
  | "important_reminders"
  | "filters";

export interface WidgetMeta {
  id: CalendarWidgetId;
  label: string;
  description: string;
  defaultIcon: string;
  defaultVisible: boolean;
}

export const WIDGET_REGISTRY: WidgetMeta[] = [
  {
    id: "quick_create",
    label: "Quick Task Creation",
    description: "Create task button and inline quick-add input.",
    defaultIcon: "plus-circle",
    defaultVisible: true,
  },
  {
    id: "mini_calendar",
    label: "Mini Calendar",
    description: "Monthly calendar with due-date dots.",
    defaultIcon: "calendar-days",
    defaultVisible: true,
  },
  {
    id: "overview",
    label: "Task Overview",
    description: "Live counts for Today, Upcoming, Overdue, Completed.",
    defaultIcon: "list-checks",
    defaultVisible: true,
  },
  {
    id: "unscheduled",
    label: "Unscheduled Tasks",
    description: "Tasks ready to drag directly onto the calendar.",
    defaultIcon: "inbox",
    defaultVisible: true,
  },
  {
    id: "upcoming_deadlines",
    label: "Upcoming Due Dates",
    description: "Important due dates & tests in the next 7 days.",
    defaultIcon: "calendar-clock",
    defaultVisible: false,
  },
  {
    id: "court_hearings",
    label: "Classes & Lessons",
    description: "Scheduled classes sorted chronologically.",
    defaultIcon: "book-open",
    defaultVisible: false,
  },
  {
    id: "overdue_tasks",
    label: "Overdue Tasks",
    description: "Past-due tasks needing attention.",
    defaultIcon: "alert-triangle",
    defaultVisible: false,
  },
  {
    id: "recent_cases",
    label: "Recent Projects",
    description: "Quick access to your subjects and projects.",
    defaultIcon: "briefcase",
    defaultVisible: false,
  },
  {
    id: "important_reminders",
    label: "Important Reminders",
    description: "Tasks with active reminders configured.",
    defaultIcon: "bell",
    defaultVisible: false,
  },
  {
    id: "filters",
    label: "Filters",
    description: "Filter by project, person, priority, status, and category.",
    defaultIcon: "filter",
    defaultVisible: true,
  },
];

export const WIDGET_MAP = new Map<CalendarWidgetId, WidgetMeta>(
  WIDGET_REGISTRY.map((w) => [w.id, w]),
);

export interface CalendarLayoutState {
  order: CalendarWidgetId[];
  icons: Partial<Record<CalendarWidgetId, string>>;
  density: "comfortable" | "compact";
  sidebarVisible: boolean;
}

export function getDefaultCalendarLayout(): CalendarLayoutState {
  return {
    order: WIDGET_REGISTRY.filter((w) => w.defaultVisible).map((w) => w.id),
    icons: {},
    density: "comfortable",
    sidebarVisible: true,
  };
}

function sanitizeLayout(raw: unknown): CalendarLayoutState {
  const def = getDefaultCalendarLayout();
  if (!raw || typeof raw !== "object") return def;
  const obj = raw as Partial<CalendarLayoutState>;
  const validOrder = Array.isArray(obj.order)
    ? Array.from(
        new Set(
          obj.order.filter((id): id is CalendarWidgetId =>
            typeof id === "string" && WIDGET_MAP.has(id as CalendarWidgetId),
          ),
        ),
      )
    : def.order;
  const icons: Partial<Record<CalendarWidgetId, string>> = {};
  if (obj.icons && typeof obj.icons === "object") {
    for (const [k, v] of Object.entries(obj.icons)) {
      if (WIDGET_MAP.has(k as CalendarWidgetId) && typeof v === "string") {
        icons[k as CalendarWidgetId] = v;
      }
    }
  }
  return {
    order: validOrder,
    icons,
    density: obj.density === "compact" ? "compact" : "comfortable",
    sidebarVisible: typeof obj.sidebarVisible === "boolean" ? obj.sidebarVisible : true,
  };
}

export function useCalendarLayout(workspaceId = "studio") {
  const storageKey = `ln:cal-layout:${workspaceId}`;
  const [layout, setLayout] = useState<CalendarLayoutState>(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) return sanitizeLayout(JSON.parse(saved));
    } catch {
      /* ignore */
    }
    return getDefaultCalendarLayout();
  });

  // Load authoritative layout from SQLite when running inside Tauri desktop app.
  useEffect(() => {
    if (!isDesktopRuntime()) return;
    let cancelled = false;
    backend
      .getSetting(`cal_layout:${workspaceId}`)
      .then((raw) => {
        if (cancelled || !raw) return;
        const parsed = sanitizeLayout(JSON.parse(raw));
        setLayout(parsed);
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(parsed));
        } catch {
          /* ignore */
        }
      })
      .catch(() => {
        /* keep local fallback */
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, storageKey]);

  const persist = useCallback(
    (next: CalendarLayoutState) => {
      const json = JSON.stringify(next);
      try {
        window.localStorage.setItem(storageKey, json);
      } catch {
        /* ignore */
      }
      if (isDesktopRuntime()) {
        backend.setSetting(`cal_layout:${workspaceId}`, json).catch(() => {
          /* surfaced silently if DB unavailable */
        });
      }
    },
    [workspaceId, storageKey],
  );

  const update = useCallback(
    (updater: (prev: CalendarLayoutState) => CalendarLayoutState) => {
      setLayout((prev) => {
        const next = updater(prev);
        persist(next);
        return next;
      });
    },
    [persist],
  );

  const reorder = useCallback(
    (fromId: CalendarWidgetId, toId: CalendarWidgetId, position: "above" | "below") => {
      if (fromId === toId) return;
      update((prev) => {
        const list = prev.order.filter((id) => id !== fromId);
        const idx = list.indexOf(toId);
        if (idx === -1) return prev;
        list.splice(position === "below" ? idx + 1 : idx, 0, fromId);
        return { ...prev, order: list };
      });
    },
    [update],
  );

  const addWidget = useCallback(
    (id: CalendarWidgetId) => {
      update((prev) => {
        if (prev.order.includes(id)) return prev;
        return { ...prev, order: [...prev.order, id] };
      });
    },
    [update],
  );

  const removeWidget = useCallback(
    (id: CalendarWidgetId) => {
      update((prev) => ({
        ...prev,
        order: prev.order.filter((w) => w !== id),
      }));
    },
    [update],
  );

  const setWidgetIcon = useCallback(
    (id: CalendarWidgetId, iconId: string) => {
      update((prev) => ({
        ...prev,
        icons: { ...prev.icons, [id]: iconId },
      }));
    },
    [update],
  );

  const setDensity = useCallback(
    (density: "comfortable" | "compact") => {
      update((prev) => ({ ...prev, density }));
    },
    [update],
  );

  const setSidebarVisible = useCallback(
    (sidebarVisible: boolean) => {
      update((prev) => ({ ...prev, sidebarVisible }));
    },
    [update],
  );

  const resetLayout = useCallback(() => {
    const def = getDefaultCalendarLayout();
    setLayout(def);
    persist(def);
  }, [persist]);

  return {
    layout,
    reorder,
    addWidget,
    removeWidget,
    setWidgetIcon,
    setDensity,
    setSidebarVisible,
    resetLayout,
    persistCurrent: () => persist(layout),
  };
}

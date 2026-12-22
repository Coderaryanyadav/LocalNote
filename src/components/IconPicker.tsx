import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Briefcase,
  Calendar,
  CalendarClock,
  CalendarDays,
  CheckSquare,
  Clock,
  FileText,
  Filter,
  Folder,
  Gavel,
  Inbox,
  Layers,
  ListChecks,
  PlusCircle,
  RotateCcw,
  Scale,
  Search,
  ShieldAlert,
  Star,
  Tag,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";

export interface IconEntry {
  id: string;
  label: string;
  category: "Calendar" | "Study" | "Tasks" | "Documents";
  Icon: LucideIcon;
}

export const LUCIDE_ICON_LIBRARY: IconEntry[] = [
  { id: "calendar", label: "Calendar", category: "Calendar", Icon: Calendar },
  { id: "calendar-days", label: "Calendar Days", category: "Calendar", Icon: CalendarDays },
  { id: "calendar-clock", label: "Deadline Clock", category: "Calendar", Icon: CalendarClock },
  { id: "clock", label: "Clock", category: "Calendar", Icon: Clock },
  { id: "bell", label: "Reminder Bell", category: "Calendar", Icon: Bell },

  { id: "gavel", label: "Important Event", category: "Study", Icon: Gavel },
  { id: "scale", label: "Balance / Goals", category: "Study", Icon: Scale },
  { id: "briefcase", label: "Project / Subject", category: "Study", Icon: Briefcase },
  { id: "shield-alert", label: "Important Alert", category: "Study", Icon: ShieldAlert },
  { id: "alert-triangle", label: "Due Soon", category: "Study", Icon: AlertTriangle },
  { id: "users", label: "Study Group", category: "Study", Icon: Users },

  { id: "list-checks", label: "Task List", category: "Tasks", Icon: ListChecks },
  { id: "check-square", label: "Checklist", category: "Tasks", Icon: CheckSquare },
  { id: "plus-circle", label: "Quick Create", category: "Tasks", Icon: PlusCircle },
  { id: "inbox", label: "Unscheduled", category: "Tasks", Icon: Inbox },
  { id: "filter", label: "Filters", category: "Tasks", Icon: Filter },
  { id: "star", label: "Important", category: "Tasks", Icon: Star },
  { id: "tag", label: "Category Tag", category: "Tasks", Icon: Tag },

  { id: "file-text", label: "Document", category: "Documents", Icon: FileText },
  { id: "folder", label: "Folder", category: "Documents", Icon: Folder },
  { id: "book-open", label: "Research / Book", category: "Documents", Icon: BookOpen },
  { id: "layers", label: "Cases / Layers", category: "Documents", Icon: Layers },
];

export const ICON_MAP = new Map<string, LucideIcon>(
  LUCIDE_ICON_LIBRARY.map((entry) => [entry.id, entry.Icon]),
);

export function getLucideIcon(id: string | undefined, fallback: LucideIcon = ListChecks): LucideIcon {
  if (!id) return fallback;
  return ICON_MAP.get(id) ?? fallback;
}

const CATEGORIES = ["All", "Calendar", "Study", "Tasks", "Documents"] as const;

interface IconPickerProps {
  widgetLabel: string;
  selectedIcon: string;
  defaultIcon: string;
  onSelect: (iconId: string) => void;
  onClose: () => void;
}

export function IconPicker({
  widgetLabel,
  selectedIcon,
  defaultIcon,
  onSelect,
  onClose,
}: IconPickerProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("All");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return LUCIDE_ICON_LIBRARY.filter((entry) => {
      if (category !== "All" && entry.category !== category) return false;
      if (q && !`${entry.label} ${entry.id} ${entry.category}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [query, category]);

  const PreviewIcon = getLucideIcon(selectedIcon);

  return (
    <div
      className="modal-scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ln-modal" role="dialog" aria-modal="true" aria-label={`Choose icon for ${widgetLabel}`} style={{ width: "min(460px, calc(100vw - 32px))", maxWidth: 460 }}>
        <div className="ln-modal-head">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: "var(--ln-radius-md)",
                background: "var(--ln-color-accent-subtle)",
                color: "var(--ln-color-accent-text)",
                display: "grid",
                placeItems: "center",
              }}
            >
              <PreviewIcon size={17} />
            </div>
            <div>
              <h3 className="ln-modal-title">Choose icon</h3>
              <p className="ln-modal-desc">{widgetLabel}</p>
            </div>
          </div>
          <button
            type="button"
            className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
            aria-label="Close"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <div className="ln-modal-body" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="cal-search" style={{ width: "100%" }}>
            <Search size={13} />
            <input
              className="ln-input"
              autoFocus
              placeholder="Search Lucide icons…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`ln-btn ln-btn--sm ${category === cat ? "ln-btn--secondary" : "ln-btn--ghost"}`}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="icon-picker-grid">
            {filtered.map((entry) => {
              const active = entry.id === selectedIcon;
              const Icon = entry.Icon;
              return (
                <button
                  key={entry.id}
                  type="button"
                  className={`icon-picker-cell${active ? " is-selected" : ""}`}
                  title={entry.label}
                  aria-label={entry.label}
                  aria-pressed={active}
                  onClick={() => onSelect(entry.id)}
                >
                  <Icon size={18} />
                </button>
              );
            })}
          </div>
        </div>

        <div className="ln-modal-foot" style={{ justifyContent: "space-between" }}>
          <button
            type="button"
            className="ln-btn ln-btn--ghost ln-btn--sm"
            onClick={() => onSelect(defaultIcon)}
          >
            <RotateCcw size={13} /> Restore default
          </button>
          <button type="button" className="ln-btn ln-btn--primary ln-btn--sm" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

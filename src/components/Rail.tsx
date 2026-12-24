import {
  BookOpen,
  CalendarCheck,
  Files,
  Home,
  Layers,
  LayoutGrid,
  Search,
  Settings,
  Target,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Tooltip } from "./Tooltip";

export type AppView =
  | "home"
  | "workspace"
  | "tasks"
  | "graph"
  | "whiteboard"
  | "ai-lab"
  | "flashcards"
  | "study-workspace"
  | "planner"
  | "monitor"
  | "lab"
  | "goals"
  | "version-history"
  | "context-inspector"
  | "settings";

interface NavItem {
  id: AppView;
  label: string;
  shortLabel: string;
  shortcut: string;
  icon: LucideIcon;
  matches: AppView[];
}

export const PRIMARY_NAV: NavItem[] = [
  { id: "home", label: "Home", shortLabel: "Home", shortcut: "⌘1", icon: Home, matches: ["home"] },
  {
    id: "workspace",
    label: "Workspace Editor",
    shortLabel: "Notes",
    shortcut: "⌘2",
    icon: Files,
    matches: ["workspace", "graph", "version-history"],
  },
  {
    id: "study-workspace",
    label: "Study Workspace",
    shortLabel: "Study",
    shortcut: "⌘3",
    icon: BookOpen,
    matches: ["study-workspace"],
  },
  {
    id: "tasks",
    label: "Calendar (Tasks · AI Planner)",
    shortLabel: "Calendar",
    shortcut: "⌘4",
    icon: CalendarCheck,
    matches: ["tasks", "planner"],
  },
  {
    id: "goals",
    label: "Goals (CART · Monitor · Lab)",
    shortLabel: "Goals",
    shortcut: "⌘5",
    icon: Target,
    matches: ["goals", "monitor", "lab"],
  },
  {
    id: "whiteboard",
    label: "Knowledge Canvas",
    shortLabel: "Canvas",
    shortcut: "⌘6",
    icon: LayoutGrid,
    matches: ["whiteboard"],
  },
];

interface RailProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onOpenSearch: () => void;
}

export function Rail({ activeView, onSelectView, onOpenSearch }: RailProps) {
  const settingsActive =
    activeView === "settings" || activeView === "ai-lab" || activeView === "context-inspector";

  return (
    <nav className="rail" aria-label="Main navigation">
      <div className="rail-logo" aria-label="LocalNote" role="img">
        <Layers size={16} />
      </div>

      <div className="rail-group" role="group" aria-label="Workspace">
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const isActive = item.matches.includes(activeView);
          return (
            <Tooltip key={item.id} label={item.label} shortcut={item.shortcut} side="right">
              <button
                type="button"
                className={`rail-btn${isActive ? " is-active" : ""}`}
                aria-label={item.label}
                aria-current={isActive ? "page" : undefined}
                data-nav={item.id}
                onClick={() => onSelectView(item.id)}
              >
                <Icon size={20} />
                <span className="rail-label">{item.shortLabel}</span>
              </button>
            </Tooltip>
          );
        })}
      </div>

      <div className="rail-spacer" />

      <div className="rail-group" role="group" aria-label="System">
        <div className="rail-divider" aria-hidden="true" />
        <Tooltip label="Search (⌘K)" side="right">
          <button
            type="button"
            className="rail-btn"
            aria-label="Global semantic search"
            data-nav="search"
            onClick={onOpenSearch}
          >
            <Search size={20} />
            <span className="rail-label">Search</span>
          </button>
        </Tooltip>
        <Tooltip label="Settings (Vault · AI · Context)" shortcut="⌘," side="right">
          <button
            type="button"
            className={`rail-btn${settingsActive ? " is-active" : ""}`}
            aria-label="Settings"
            aria-current={settingsActive ? "page" : undefined}
            data-nav="settings"
            onClick={() => onSelectView("settings")}
          >
            <Settings size={20} />
            <span className="rail-label">Settings</span>
          </button>
        </Tooltip>
      </div>
    </nav>
  );
}

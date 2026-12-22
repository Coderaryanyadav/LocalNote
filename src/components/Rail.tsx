import {
  BookOpen,
  CalendarCheck,
  Files,
  Home,
  Layers,
  Search,
  Settings,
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
  | "version-history"
  | "context-inspector"
  | "doc-studio"
  | "settings";

interface NavItem {
  id: AppView;
  label: string;
  shortcut: string;
  icon: LucideIcon;
  matches: AppView[];
}

export const PRIMARY_NAV: NavItem[] = [
  { id: "home", label: "Home", shortcut: "⌘1", icon: Home, matches: ["home"] },
  {
    id: "workspace",
    label: "Workspace Editor",
    shortcut: "⌘2",
    icon: Files,
    matches: ["workspace", "graph", "version-history", "doc-studio"],
  },
  {
    id: "study-workspace",
    label: "Study Workspace",
    shortcut: "⌘3",
    icon: BookOpen,
    matches: ["study-workspace"],
  },
  {
    id: "flashcards",
    label: "Flashcards",
    shortcut: "⌘4",
    icon: Layers,
    matches: ["flashcards"],
  },
  {
    id: "tasks",
    label: "Tasks & Calendar",
    shortcut: "⌘5",
    icon: CalendarCheck,
    matches: ["tasks"],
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
                <Icon size={17} />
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
            <Search size={17} />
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
            <Settings size={17} />
          </button>
        </Tooltip>
      </div>
    </nav>
  );
}

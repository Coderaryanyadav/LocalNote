import {
  BookOpen,
  Files,
  Folder,
  GraduationCap,
  History,
  Home,
  Layers,
  ListChecks,
  Mic,
  PenTool,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Tooltip } from "./Tooltip";

export type AppView =
  | "home"
  | "workspace"
  | "projects"
  | "tasks"
  | "graph"
  | "whiteboard"
  | "audio"
  | "ai-lab"
  | "flashcards"
  | "study-workspace"
  | "version-history"
  | "context-inspector"
  | "settings";

interface NavItem {
  id: AppView;
  label: string;
  icon: LucideIcon;
}

const PRIMARY_NAV: NavItem[] = [
  { id: "home", label: "Home & Briefing", icon: Home },
  { id: "workspace", label: "Workspace Editor", icon: Files },
  { id: "projects", label: "Projects", icon: Folder },
  { id: "tasks", label: "Tasks & Calendar", icon: ListChecks },
  { id: "study-workspace", label: "Study Workspace", icon: BookOpen },
  { id: "flashcards", label: "Flashcards (FSRS)", icon: GraduationCap },
  { id: "graph", label: "Knowledge Graph", icon: Share2 },
  { id: "whiteboard", label: "Whiteboard", icon: PenTool },
  { id: "audio", label: "Audio Workspace", icon: Mic },
  { id: "ai-lab", label: "AI Lab", icon: Sparkles },
  { id: "context-inspector", label: "Context Inspector", icon: ShieldCheck },
  { id: "version-history", label: "Version History", icon: History },
];

interface RailProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onOpenSearch: () => void;
}

export function Rail({ activeView, onSelectView, onOpenSearch }: RailProps) {
  return (
    <nav className="rail" aria-label="Main navigation">
      <div className="rail-logo" aria-label="LocalNote" role="img">
        <Layers size={16} />
      </div>
      <div className="rail-group">
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <Tooltip key={item.id} label={item.label} side="bottom">
              <button
                type="button"
                className={`rail-btn${isActive ? " is-active" : ""}`}
                aria-label={item.label}
                aria-current={isActive ? "page" : undefined}
                data-nav={item.id}
                onClick={() => onSelectView(item.id)}
              >
                <Icon size={16} />
              </button>
            </Tooltip>
          );
        })}
      </div>
      <div className="rail-spacer" />
      <Tooltip label="Search (⌘K)" side="top">
        <button
          type="button"
          className="rail-btn"
          aria-label="Global semantic search"
          data-nav="search"
          onClick={onOpenSearch}
        >
          <Search size={16} />
        </button>
      </Tooltip>
      <Tooltip label="Settings & Privacy" side="top">
        <button
          type="button"
          className={`rail-btn${activeView === "settings" ? " is-active" : ""}`}
          aria-label="Settings & Privacy"
          aria-current={activeView === "settings" ? "page" : undefined}
          data-nav="settings"
          onClick={() => onSelectView("settings")}
        >
          <Settings size={16} />
        </button>
      </Tooltip>
    </nav>
  );
}

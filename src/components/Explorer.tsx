import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  FilePlus,
  FileText,
  Folder as FolderIcon,
  FolderPlus,
  Layers,
  Lock,
  Search,
  Star,
  StickyNote,
  X,
} from "lucide-react";
import type { Doc, Folder, SampleWorkspace } from "../data/sample";
import { Tooltip } from "./Tooltip";
import { useDismiss } from "../lib/hooks";

interface ExplorerProps {
  width: number;
  activeDocId: string | null;
  docs: Doc[];
  folders: Folder[];
  recents: string[];
  workspaceId: string;
  workspaces: SampleWorkspace[];
  onOpenDoc: (id: string) => void;
  onWorkspaceChange: (id: string) => void;
  onCreateDoc: () => void;
  onCreateFolder: () => void;
}

type SectionId = "favorites" | "recents" | "tree" | "notes";

function DocIcon({ kind }: { kind: Doc["kind"] }) {
  return kind === "note" ? <StickyNote size={13} /> : <FileText size={13} />;
}

function DocRow({
  doc,
  active,
  onOpen,
  showTime,
}: {
  doc: Doc;
  active: boolean;
  onOpen: (id: string) => void;
  showTime?: boolean;
}) {
  return (
    <button
      type="button"
      className={`tree-row${active ? " is-active" : ""}`}
      aria-current={active ? "true" : undefined}
      data-testid={`doc-row-${doc.id}`}
      onClick={() => onOpen(doc.id)}
    >
      <DocIcon kind={doc.kind} />
      <span className="row-label">{doc.title}</span>
      {doc.isPrivate ? (
        <span className="row-meta" title="Private note (excluded from AI context)" aria-label="Private note">
          <Lock size={11} />
        </span>
      ) : null}
      {showTime ? <span className="row-meta">{doc.updatedLabel}</span> : null}
      {!showTime && doc.starred ? <Star size={11} className="row-star" /> : null}
    </button>
  );
}

export function Explorer({
  width,
  activeDocId,
  docs,
  folders,
  recents,
  workspaceId,
  workspaces,
  onOpenDoc,
  onWorkspaceChange,
  onCreateDoc,
  onCreateFolder,
}: ExplorerProps) {
  const [query, setQuery] = useState("");
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [openSections, setOpenSections] = useState<Record<SectionId, boolean>>({
    favorites: true,
    recents: true,
    tree: true,
    notes: true,
  });
  const [openFolders, setOpenFolders] = useState<Set<string>>(
    () => new Set(["inbox", "projects", "thesis"]),
  );
  const knownFolders = useRef<Set<string>>(new Set(folders.map((folder) => folder.id)));

  // Expand a folder that was just created from the explorer action.
  useEffect(() => {
    const added = folders.filter((folder) => !knownFolders.current.has(folder.id));
    if (added.length > 0) {
      added.forEach((folder) => knownFolders.current.add(folder.id));
      setOpenFolders((prev) => {
        const next = new Set(prev);
        added.forEach((folder) => next.add(folder.id));
        return next;
      });
    }
  }, [folders]);

  const workspaceRef = useDismiss(workspaceOpen, () => setWorkspaceOpen(false));
  const workspace = workspaces.find((w) => w.id === workspaceId) ?? workspaces[0];

  const favorites = useMemo(() => docs.filter((d) => d.starred), [docs]);
  const recentDocs = useMemo(
    () =>
      recents
        .map((id) => docs.find((d) => d.id === id))
        .filter((d): d is Doc => Boolean(d)),
    [docs, recents],
  );
  const notes = useMemo(() => docs.filter((d) => d.kind === "note"), [docs]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return docs.filter(
      (d) => d.title.toLowerCase().includes(q) || (d.kind === "note" ? "note" : "document").includes(q),
    );
  }, [docs, query]);

  function toggleSection(id: SectionId) {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function toggleFolder(id: string) {
    setOpenFolders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function Section({ id, title, count, children }: { id: SectionId; title: string; count: number; children: ReactNode }) {
    const open = openSections[id];
    return (
      <section className="tree-section" aria-label={title}>
        <button
          type="button"
          className="section-head-row"
          aria-expanded={open}
          onClick={() => toggleSection(id)}
        >
          <ChevronRight
            size={12}
            style={{ transform: open ? "rotate(90deg)" : "none", transition: "transform 120ms" }}
          />
          <span>{title}</span>
          <span className="section-count">{count}</span>
        </button>
        {open ? <div className="section-body">{children}</div> : null}
      </section>
    );
  }

  function countFolderDocs(folderId: string): number {
    const own = docs.filter((d) => d.folderId === folderId).length;
    return (
      own +
      folders
        .filter((f) => f.parentId === folderId)
        .reduce((sum, child) => sum + countFolderDocs(child.id), 0)
    );
  }

  function renderFolder(folder: Folder, depth: number): ReactNode {
    const childFolders = folders.filter((f) => f.parentId === folder.id);
    const childDocs = docs.filter((d) => d.folderId === folder.id);
    const isOpen = openFolders.has(folder.id);
    const total = countFolderDocs(folder.id);
    return (
      <div key={folder.id} role="treeitem" aria-expanded={isOpen} aria-label={folder.name}>
        <button
          type="button"
          className="tree-row folder-row"
          style={{ paddingLeft: 6 + depth * 12 }}
          data-testid={`folder-row-${folder.id}`}
          onClick={() => toggleFolder(folder.id)}
        >
          <ChevronRight
            size={12}
            className="folder-chevron"
            style={{ transform: isOpen ? "rotate(90deg)" : "none", transition: "transform 120ms" }}
          />
          <FolderIcon size={13} />
          <span className="row-label">{folder.name}</span>
          <span className="folder-count">{total}</span>
        </button>
        {isOpen ? (
          <div role="group">
            {childFolders.map((child) => renderFolder(child, depth + 1))}
            {childDocs.map((doc) => (
              <div key={doc.id} role="treeitem" aria-selected={doc.id === activeDocId}>
                <div style={{ paddingLeft: depth * 12 + 12 }}>
                  <DocRow doc={doc} active={doc.id === activeDocId} onOpen={onOpenDoc} />
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  const rootFolders = folders.filter((f) => f.parentId === null);

  return (
    <aside className="explorer" aria-label="Workspace explorer" style={{ width }}>
      <div className="explorer-head">
        <div className="popover-wrap" ref={workspaceRef} style={{ width: "100%" }}>
          <button
            type="button"
            className="ws-selector"
            aria-haspopup="menu"
            aria-expanded={workspaceOpen}
            aria-label={`Workspace: ${workspace.name}`}
            data-testid="workspace-selector"
            onClick={() => setWorkspaceOpen((v) => !v)}
          >
            <span className="ws-logo">
              <Layers size={14} />
            </span>
            <span className="ws-text">
              <span className="ws-name">{workspace.name}</span>
              <span className="ws-detail">{workspace.detail}</span>
            </span>
            <ChevronDown size={14} className="ws-chevron" />
          </button>
          {workspaceOpen ? (
            <div className="ln-menu popover popover-left popover-ws" role="menu" aria-label="Workspaces">
              <div className="ln-menu-label">Sample workspaces</div>
              {workspaces.map((ws) => {
                const active = ws.id === workspace.id;
                return (
                  <button
                    key={ws.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    className="ln-menu-item menu-item-rich"
                    data-testid={`workspace-${ws.id}`}
                    onClick={() => {
                      onWorkspaceChange(ws.id);
                      setWorkspaceOpen(false);
                    }}
                  >
                    <span className="menu-item-text">
                      <span className="menu-item-title">{ws.name}</span>
                      <span className="menu-item-desc">{ws.detail}</span>
                    </span>
                    {active ? <Check size={15} className="menu-check" /> : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="explorer-search">
          <Search size={14} />
          <input
            className="ln-input explorer-search-input"
            type="text"
            placeholder="Search workspace"
            aria-label="Search workspace"
            data-testid="explorer-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query ? (
            <button
              type="button"
              className="explorer-search-clear"
              aria-label="Clear search"
              onClick={() => setQuery("")}
            >
              <X size={12} />
            </button>
          ) : (
            <kbd className="ln-kbd explorer-kbd">⌘K</kbd>
          )}
        </div>

        <div className="explorer-actions">
          <button
            type="button"
            className="ln-btn ln-btn--secondary ln-btn--sm"
            data-testid="new-document"
            onClick={onCreateDoc}
          >
            <FilePlus size={14} />
            New document
          </button>
          <Tooltip label="New folder">
            <button
              type="button"
              className="ln-btn ln-btn--secondary ln-btn--icon ln-btn--sm"
              aria-label="New folder"
              data-testid="new-folder"
              onClick={onCreateFolder}
            >
              <FolderPlus size={14} />
            </button>
          </Tooltip>
        </div>
      </div>

      <div className="explorer-scroll">
        {query.trim() ? (
          <div className="search-results" aria-label="Search results">
            <div className="search-results-head">
              {results.length} {results.length === 1 ? "result" : "results"} for “{query.trim()}”
            </div>
            {results.length === 0 ? (
              <p className="search-results-empty">
                No documents match. Try a shorter word.
              </p>
            ) : (
              results.map((doc) => (
                <DocRow
                  key={doc.id}
                  doc={doc}
                  active={doc.id === activeDocId}
                  onOpen={(id) => {
                    onOpenDoc(id);
                    setQuery("");
                  }}
                />
              ))
            )}
          </div>
        ) : (
          <>
            <Section id="favorites" title="Favorites" count={favorites.length}>
              {favorites.length === 0 ? (
                <p className="empty-line">Star a document to keep it here.</p>
              ) : (
                favorites.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    className={`tree-row${doc.id === activeDocId ? " is-active" : ""}`}
                    data-testid={`favorite-${doc.id}`}
                    onClick={() => onOpenDoc(doc.id)}
                  >
                    <Star size={13} className="row-star" />
                    <span className="row-label">{doc.title}</span>
                  </button>
                ))
              )}
            </Section>

            <Section id="recents" title="Recent files" count={recentDocs.length}>
              {recentDocs.map((doc) => (
                <DocRow
                  key={doc.id}
                  doc={doc}
                  active={doc.id === activeDocId}
                  onOpen={onOpenDoc}
                  showTime
                />
              ))}
            </Section>

            <Section id="tree" title="Folders & documents" count={docs.length}>
              <div role="tree" aria-label="Folders and documents">
                {rootFolders.map((folder) => renderFolder(folder, 0))}
              </div>
            </Section>

            <Section id="notes" title="Notes" count={notes.length}>
              {notes.map((doc) => (
                <DocRow
                  key={doc.id}
                  doc={doc}
                  active={doc.id === activeDocId}
                  onOpen={onOpenDoc}
                />
              ))}
            </Section>
          </>
        )}
      </div>
    </aside>
  );
}

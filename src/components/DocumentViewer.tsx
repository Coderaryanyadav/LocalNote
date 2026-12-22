import { useEffect, useState } from "react";
import JSZip from "jszip";
import * as XLSX from "xlsx";
import { ChevronLeft, ChevronRight, ClipboardCopy, FileWarning } from "lucide-react";
import { MarkdownPreview } from "./MarkdownPreview";

export interface LoadedStudyDoc {
  name: string;
  bytes: Uint8Array;
}

interface PptxSlide {
  index: number;
  title: string;
  textBlocks: string[];
  speakerNotes: string;
}

type DocxBlock =
  | { kind: "heading"; level: 1 | 2 | 3; text: string }
  | { kind: "list"; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "table"; rows: string[][] };

interface XlsxSheet {
  name: string;
  rows: string[][];
  truncated: boolean;
}

type ParsedView =
  | { type: "pdf"; url: string }
  | { type: "pptx"; slides: PptxSlide[] }
  | { type: "docx"; blocks: DocxBlock[]; plainText: string }
  | { type: "xlsx"; sheets: XlsxSheet[]; plainText: string }
  | { type: "md"; text: string }
  | { type: "txt"; text: string }
  | { type: "error"; message: string };

const MAX_SHEET_ROWS = 200;

function extractXmlText(node: Element, tagLocal: string): string {
  const parts: string[] = [];
  const els = node.getElementsByTagName("*");
  for (let i = 0; i < els.length; i++) {
    const el = els[i];
    if (el.localName === tagLocal && el.textContent) {
      parts.push(el.textContent);
    }
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

async function parsePptx(bytes: Uint8Array): Promise<PptxSlide[]> {
  const zip = await JSZip.loadAsync(bytes);
  const parser = new DOMParser();
  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      return na - nb;
    });

  if (slidePaths.length === 0) {
    throw new Error("No slides found in this PowerPoint file.");
  }

  const slides: PptxSlide[] = [];
  for (let i = 0; i < slidePaths.length; i++) {
    const path = slidePaths[i];
    const xmlStr = await zip.files[path].async("string");
    const doc = parser.parseFromString(xmlStr, "application/xml");
    const paragraphs: string[] = [];
    const allEls = doc.getElementsByTagName("*");
    for (let j = 0; j < allEls.length; j++) {
      const el = allEls[j];
      if (el.localName === "p") {
        const line = extractXmlText(el, "t");
        if (line) paragraphs.push(line);
      }
    }
    let speakerNotes = "";
    const slideNum = path.match(/slide(\d+)\.xml/i)?.[1];
    if (slideNum) {
      const notePath = `ppt/notesSlides/notesSlide${slideNum}.xml`;
      if (zip.files[notePath]) {
        const noteXml = await zip.files[notePath].async("string");
        const noteDoc = parser.parseFromString(noteXml, "application/xml");
        speakerNotes = extractXmlText(noteDoc.documentElement, "t");
      }
    }
    const title = paragraphs[0] ?? `Slide ${i + 1}`;
    const textBlocks = paragraphs.length > 1 ? paragraphs.slice(1) : [];
    slides.push({ index: i + 1, title, textBlocks, speakerNotes });
  }
  return slides;
}

async function parseDocx(bytes: Uint8Array): Promise<{ blocks: DocxBlock[]; plainText: string }> {
  const zip = await JSZip.loadAsync(bytes);
  const docFile = zip.files["word/document.xml"];
  if (!docFile) {
    throw new Error("Invalid .docx file (missing word/document.xml).");
  }
  const xmlStr = await docFile.async("string");
  const doc = new DOMParser().parseFromString(xmlStr, "application/xml");
  const body = Array.from(doc.documentElement.children).find((el) => el.localName === "body");
  if (!body) {
    return { blocks: [], plainText: "" };
  }

  const blocks: DocxBlock[] = [];
  const textLines: string[] = [];

  for (const child of Array.from(body.children)) {
    if (child.localName === "p") {
      const text = extractXmlText(child, "t");
      if (!text) continue;
      textLines.push(text);
      const pPr = Array.from(child.children).find((c) => c.localName === "pPr");
      const pStyle = pPr ? Array.from(pPr.children).find((c) => c.localName === "pStyle") : null;
      const numPr = pPr ? Array.from(pPr.children).find((c) => c.localName === "numPr") : null;
      const styleVal = (pStyle?.getAttribute("w:val") ?? pStyle?.getAttribute("val") ?? "").toLowerCase();
      if (styleVal.includes("heading1") || styleVal === "title") {
        blocks.push({ kind: "heading", level: 1, text });
      } else if (styleVal.includes("heading2") || styleVal === "subtitle") {
        blocks.push({ kind: "heading", level: 2, text });
      } else if (styleVal.includes("heading")) {
        blocks.push({ kind: "heading", level: 3, text });
      } else if (numPr) {
        blocks.push({ kind: "list", text });
      } else {
        blocks.push({ kind: "paragraph", text });
      }
    } else if (child.localName === "tbl") {
      const rows: string[][] = [];
      for (const tr of Array.from(child.children)) {
        if (tr.localName !== "tr") continue;
        const cells: string[] = [];
        for (const tc of Array.from(tr.children)) {
          if (tc.localName !== "tc") continue;
          cells.push(extractXmlText(tc, "t"));
        }
        if (cells.length > 0) {
          rows.push(cells);
          textLines.push(cells.join(" | "));
        }
      }
      if (rows.length > 0) {
        blocks.push({ kind: "table", rows });
      }
    }
  }

  return { blocks, plainText: textLines.join("\n") };
}

function parseSpreadsheet(bytes: Uint8Array): { sheets: XlsxSheet[]; plainText: string } {
  const wb = XLSX.read(bytes, { type: "array" });
  const sheets: XlsxSheet[] = wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const allRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "" });
    const truncated = allRows.length > MAX_SHEET_ROWS;
    const rows = allRows.slice(0, MAX_SHEET_ROWS).map((r) =>
      Array.isArray(r) ? r.map((cell) => String(cell ?? "")) : [],
    );
    return { name, rows, truncated };
  });
  const plainText = sheets
    .map(
      (s) =>
        `Sheet: ${s.name}\n` +
        s.rows
          .slice(0, 40)
          .map((r) => r.join(", "))
          .join("\n"),
    )
    .join("\n\n");
  return { sheets, plainText };
}

interface DocumentViewerProps {
  doc: LoadedStudyDoc;
  onContextChange?: (label: string, text: string) => void;
  onCopyToNotes?: (text: string) => void;
}

export function DocumentViewer({
  doc,
  onContextChange,
  onCopyToNotes,
}: DocumentViewerProps) {
  const [view, setView] = useState<ParsedView | null>(null);
  const [slideIdx, setSlideIdx] = useState(0);
  const [showNotes, setShowNotes] = useState(true);
  const [sheetIdx, setSheetIdx] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let blobUrl: string | null = null;
    setSlideIdx(0);
    setSheetIdx(0);
    setView(null);

    const ext = doc.name.split(".").pop()?.toLowerCase() ?? "";

    (async () => {
      try {
        if (ext === "pdf") {
          blobUrl = URL.createObjectURL(
            new Blob([new Uint8Array(doc.bytes)], { type: "application/pdf" }),
          );
          if (!cancelled) {
            setView({ type: "pdf", url: blobUrl });
            onContextChange?.(doc.name, `PDF document "${doc.name}" is open in Study Workspace.`);
          }
        } else if (ext === "pptx") {
          const slides = await parsePptx(doc.bytes);
          if (!cancelled) setView({ type: "pptx", slides });
        } else if (ext === "docx") {
          const parsed = await parseDocx(doc.bytes);
          if (!cancelled) {
            setView({ type: "docx", ...parsed });
            onContextChange?.(doc.name, parsed.plainText.slice(0, 3500));
          }
        } else if (ext === "xlsx" || ext === "xls" || ext === "csv") {
          const parsed = parseSpreadsheet(doc.bytes);
          if (!cancelled) {
            setView({ type: "xlsx", ...parsed });
            onContextChange?.(doc.name, parsed.plainText.slice(0, 3500));
          }
        } else if (ext === "md") {
          const text = new TextDecoder().decode(doc.bytes);
          if (!cancelled) {
            setView({ type: "md", text });
            onContextChange?.(doc.name, text.slice(0, 3500));
          }
        } else if (ext === "txt") {
          const text = new TextDecoder().decode(doc.bytes);
          if (!cancelled) {
            setView({ type: "txt", text });
            onContextChange?.(doc.name, text.slice(0, 3500));
          }
        } else if (ext === "doc" || ext === "ppt") {
          if (!cancelled) {
            setView({
              type: "error",
              message: `Legacy binary .${ext} files are not supported offline. Save as .${ext}x or .pdf and reopen.`,
            });
          }
        } else {
          if (!cancelled) {
            setView({
              type: "error",
              message: `Unsupported format ".${ext || "unknown"}". Use .pdf, .pptx, .docx, .xlsx, .xls, .csv, .txt, or .md.`,
            });
          }
        }
      } catch (err) {
        if (!cancelled) {
          setView({
            type: "error",
            message: `Could not read "${doc.name}". The file may be corrupted or password-protected. (${err instanceof Error ? err.message : String(err)})`,
          });
        }
      }
    })();

    return () => {
      cancelled = true;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [doc]); // eslint-disable-line react-hooks/exhaustive-deps

  // Update AI context when switching PPTX slides so the active slide is prioritized.
  useEffect(() => {
    if (view?.type !== "pptx") return;
    const s = view.slides[slideIdx];
    if (!s) return;
    const text = [
      `Slide ${s.index} of ${view.slides.length}: ${s.title}`,
      ...s.textBlocks,
      s.speakerNotes ? `Speaker notes: ${s.speakerNotes}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    onContextChange?.(`${doc.name} (Slide ${s.index})`, text.slice(0, 3500));
  }, [view, slideIdx, doc.name]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!view) {
    return (
      <div className="ln-empty" style={{ flex: 1, margin: 12 }}>
        Reading {doc.name}…
      </div>
    );
  }

  if (view.type === "error") {
    return (
      <div
        className="ln-empty"
        style={{ flex: 1, margin: 16, gap: 8, color: "var(--ln-color-text-secondary)" }}
      >
        <FileWarning size={22} />
        <div style={{ maxWidth: 360, fontSize: 12, lineHeight: 1.5 }}>{view.message}</div>
      </div>
    );
  }

  if (view.type === "pdf") {
    return (
      <iframe
        title={doc.name}
        src={view.url}
        style={{ width: "100%", flex: 1, border: 0, minHeight: 220 }}
      />
    );
  }

  if (view.type === "pptx") {
    const slide = view.slides[slideIdx];
    const copyText = slide
      ? [`### ${slide.title}`, ...slide.textBlocks.map((b) => `- ${b}`), slide.speakerNotes ? `\n> Notes: ${slide.speakerNotes}` : ""]
          .filter(Boolean)
          .join("\n")
      : "";
    return (
      <div
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") setSlideIdx((i) => Math.min(view.slides.length - 1, i + 1));
          if (e.key === "ArrowLeft") setSlideIdx((i) => Math.max(0, i - 1));
        }}
        style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0, outline: "none" }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "5px 10px",
            borderBottom: "1px solid var(--ln-color-border-subtle)",
            background: "var(--ln-color-surface-sunken)",
            fontSize: 11,
            gap: 6,
          }}
        >
          <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <button
              type="button"
              className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
              style={{ width: 22, height: 22 }}
              disabled={slideIdx === 0}
              onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
              aria-label="Previous slide"
            >
              <ChevronLeft size={13} />
            </button>
            <span style={{ fontWeight: 600 }}>
              Slide {slideIdx + 1} / {view.slides.length}
            </span>
            <button
              type="button"
              className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
              style={{ width: 22, height: 22 }}
              disabled={slideIdx >= view.slides.length - 1}
              onClick={() => setSlideIdx((i) => Math.min(view.slides.length - 1, i + 1))}
              aria-label="Next slide"
            >
              <ChevronRight size={13} />
            </button>
          </div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            {slide?.speakerNotes ? (
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--sm"
                style={{ height: 22, fontSize: 11 }}
                onClick={() => setShowNotes((v) => !v)}
              >
                {showNotes ? "Hide notes" : "Speaker notes"}
              </button>
            ) : null}
            {onCopyToNotes && copyText ? (
              <button
                type="button"
                className="ln-btn ln-btn--secondary ln-btn--sm"
                style={{ height: 22, fontSize: 11, gap: 4 }}
                onClick={() => onCopyToNotes(copyText)}
              >
                <ClipboardCopy size={11} /> Copy to Notes
              </button>
            ) : null}
          </div>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 650, lineHeight: 1.35 }}>
            {slide?.title}
          </h2>
          {slide?.textBlocks.map((block, i) => (
            <p key={i} style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: "var(--ln-color-text-primary)" }}>
              {block}
            </p>
          ))}
          {showNotes && slide?.speakerNotes ? (
            <div
              style={{
                marginTop: "auto",
                padding: 10,
                borderRadius: "var(--ln-radius-md)",
                background: "var(--ln-color-surface-sunken)",
                borderLeft: "3px solid var(--ln-color-accent)",
                fontSize: 12,
                color: "var(--ln-color-text-secondary)",
                lineHeight: 1.5,
              }}
            >
              <strong style={{ display: "block", marginBottom: 4, fontSize: 11, textTransform: "uppercase" }}>
                Speaker Notes
              </strong>
              {slide.speakerNotes}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  if (view.type === "docx") {
    return (
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
        {onCopyToNotes ? (
          <div style={{ display: "flex", justifyContent: "flex-end", padding: "5px 10px", borderBottom: "1px solid var(--ln-color-border-subtle)", background: "var(--ln-color-surface-sunken)" }}>
            <button
              type="button"
              className="ln-btn ln-btn--secondary ln-btn--sm"
              style={{ height: 22, fontSize: 11, gap: 4 }}
              onClick={() => onCopyToNotes(view.plainText.slice(0, 2000))}
            >
              <ClipboardCopy size={11} /> Copy to Notes
            </button>
          </div>
        ) : null}
        <div style={{ flex: 1, overflowY: "auto", padding: 18, display: "flex", flexDirection: "column", gap: 10 }}>
          {view.blocks.length === 0 ? (
            <div className="ln-stat-label">This document has no readable text.</div>
          ) : (
            view.blocks.map((b, idx) => {
              if (b.kind === "heading") {
                const size = b.level === 1 ? 19 : b.level === 2 ? 16 : 14;
                return (
                  <div key={idx} style={{ fontSize: size, fontWeight: 650, marginTop: b.level === 1 ? 6 : 2 }}>
                    {b.text}
                  </div>
                );
              }
              if (b.kind === "list") {
                return (
                  <div key={idx} style={{ paddingLeft: 14, fontSize: 13.5, lineHeight: 1.6 }}>
                    • {b.text}
                  </div>
                );
              }
              if (b.kind === "table") {
                return (
                  <div key={idx} style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                      <tbody>
                        {b.rows.map((row, ri) => (
                          <tr key={ri}>
                            {row.map((cell, ci) => (
                              <td
                                key={ci}
                                style={{
                                  border: "1px solid var(--ln-color-border)",
                                  padding: "5px 8px",
                                  fontWeight: ri === 0 ? 600 : 400,
                                  background: ri === 0 ? "var(--ln-color-surface-sunken)" : undefined,
                                }}
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              }
              return (
                <p key={idx} style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}>
                  {b.text}
                </p>
              );
            })
          )}
        </div>
      </div>
    );
  }

  if (view.type === "xlsx") {
    const sheet = view.sheets[sheetIdx];
    return (
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "4px 8px",
            borderBottom: "1px solid var(--ln-color-border-subtle)",
            background: "var(--ln-color-surface-sunken)",
            gap: 6,
            overflowX: "auto",
          }}
        >
          <div style={{ display: "inline-flex", gap: 4 }}>
            {view.sheets.map((s, i) => (
              <button
                key={s.name}
                type="button"
                className={`ln-btn ln-btn--sm ${i === sheetIdx ? "ln-btn--primary" : "ln-btn--ghost"}`}
                style={{ height: 22, fontSize: 11, padding: "0 8px" }}
                onClick={() => setSheetIdx(i)}
              >
                {s.name}
              </button>
            ))}
          </div>
          {onCopyToNotes ? (
            <button
              type="button"
              className="ln-btn ln-btn--secondary ln-btn--sm"
              style={{ height: 22, fontSize: 11, gap: 4, flex: "none" }}
              onClick={() => onCopyToNotes(view.plainText.slice(0, 2000))}
            >
              <ClipboardCopy size={11} /> Copy to Notes
            </button>
          ) : null}
        </div>
        {sheet?.truncated ? (
          <div className="ln-stat-label" style={{ padding: "4px 10px", background: "var(--ln-color-surface-sunken)" }}>
            Showing first {MAX_SHEET_ROWS} rows for smooth preview.
          </div>
        ) : null}
        <div style={{ flex: 1, overflow: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <tbody>
              {(sheet?.rows ?? []).map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      style={{
                        border: "1px solid var(--ln-color-border-subtle)",
                        padding: "4px 8px",
                        whiteSpace: "nowrap",
                        fontWeight: ri === 0 ? 600 : 400,
                        background: ri === 0 ? "var(--ln-color-surface-sunken)" : undefined,
                      }}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
      {onCopyToNotes ? (
        <div style={{ display: "flex", justifyContent: "flex-end", padding: "5px 10px", borderBottom: "1px solid var(--ln-color-border-subtle)", background: "var(--ln-color-surface-sunken)" }}>
          <button
            type="button"
            className="ln-btn ln-btn--secondary ln-btn--sm"
            style={{ height: 22, fontSize: 11, gap: 4 }}
            onClick={() => onCopyToNotes(view.text.slice(0, 2000))}
          >
            <ClipboardCopy size={11} /> Copy to Notes
          </button>
        </div>
      ) : null}
      <div style={{ flex: 1, overflowY: "auto", padding: 16 }}>
        {view.type === "md" ? (
          <MarkdownPreview content={view.text} onOpenWikiLink={() => {}} />
        ) : (
          <pre style={{ margin: 0, whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: 13.5, lineHeight: 1.6 }}>
            {view.text}
          </pre>
        )}
      </div>
    </div>
  );
}

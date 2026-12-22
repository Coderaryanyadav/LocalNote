import { useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import * as XLSX from "xlsx";
import { renderAsync as renderDocxAsync } from "docx-preview";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  Download,
  ExternalLink,
  FileWarning,
  Minus,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { MarkdownPreview } from "./MarkdownPreview";
import { backend, isDesktopRuntime } from "../lib/backend";

export interface LoadedStudyDoc {
  id?: string;
  name: string;
  bytes: Uint8Array;
}

interface PptxTextRun {
  text: string;
  sizePt?: number;
  bold?: boolean;
  color?: string;
}

interface PptxElement {
  kind: "text" | "image" | "table";
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  fill?: string;
  paragraphs?: PptxTextRun[][];
  src?: string;
  rows?: string[][];
}

interface PptxSlide {
  index: number;
  title: string;
  textBlocks: string[];
  elements: PptxElement[];
  widthEmu: number;
  heightEmu: number;
  bgColor: string;
  speakerNotes: string;
}

interface XlsxCell {
  value: string;
  formula?: string;
}

interface XlsxSheet {
  name: string;
  rows: XlsxCell[][];
  colCount: number;
  truncated: boolean;
}

type ParsedView =
  | { type: "pdf"; url: string }
  | { type: "pptx"; slides: PptxSlide[] }
  | { type: "docx"; plainText: string }
  | { type: "xlsx"; sheets: XlsxSheet[]; plainText: string }
  | { type: "md"; text: string }
  | { type: "txt"; text: string }
  | { type: "error"; message: string };

const MAX_SHEET_ROWS = 250;

function colLabel(idx: number): string {
  let n = idx;
  let s = "";
  while (n >= 0) {
    s = String.fromCharCode((n % 26) + 65) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}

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

function guessMime(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "gif") return "image/gif";
  if (ext === "webp") return "image/webp";
  if (ext === "svg") return "image/svg+xml";
  return "application/octet-stream";
}

function firstByLocal(node: Element, name: string): Element | null {
  const els = node.getElementsByTagName("*");
  for (let i = 0; i < els.length; i++) {
    if (els[i].localName === name) return els[i];
  }
  return null;
}

function parseColor(node: Element | null): string | undefined {
  if (!node) return undefined;
  const srgb = firstByLocal(node, "srgbClr");
  const val = srgb?.getAttribute("val");
  if (val && /^[0-9a-fA-F]{6}$/.test(val)) return `#${val}`;
  return undefined;
}

async function parsePptx(bytes: Uint8Array): Promise<PptxSlide[]> {
  const zip = await JSZip.loadAsync(bytes);
  const parser = new DOMParser();

  // Read real presentation slide size (EMUs). Default is 16:9 widescreen.
  let slideW = 12192000;
  let slideH = 6858000;
  if (zip.files["ppt/presentation.xml"]) {
    const presXml = await zip.files["ppt/presentation.xml"].async("string");
    const presDoc = parser.parseFromString(presXml, "application/xml");
    const sldSz = firstByLocal(presDoc.documentElement, "sldSz");
    const cx = Number(sldSz?.getAttribute("cx") ?? 0);
    const cy = Number(sldSz?.getAttribute("cy") ?? 0);
    if (cx > 0 && cy > 0) {
      slideW = cx;
      slideH = cy;
    }
  }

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
    const slideNum = path.match(/slide(\d+)\.xml/i)?.[1];
    const xmlStr = await zip.files[path].async("string");
    const doc = parser.parseFromString(xmlStr, "application/xml");

    // Map rId -> data URL for embedded images on this slide.
    const rIdToImg = new Map<string, string>();
    if (slideNum) {
      const relsPath = `ppt/slides/_rels/slide${slideNum}.xml.rels`;
      if (zip.files[relsPath]) {
        const relsXml = await zip.files[relsPath].async("string");
        const relsDoc = parser.parseFromString(relsXml, "application/xml");
        const relEls = relsDoc.getElementsByTagName("*");
        for (let r = 0; r < relEls.length; r++) {
          const rel = relEls[r];
          if (rel.localName !== "Relationship") continue;
          const relType = rel.getAttribute("Type") ?? "";
          if (!relType.endsWith("/image")) continue;
          const id = rel.getAttribute("Id") ?? "";
          const target = rel.getAttribute("Target") ?? "";
          const norm = target.replace(/^(\.\.\/)+/, "ppt/").replace(/^\/+/, "");
          const entry = zip.files[norm] ?? zip.files[`ppt/${target.replace(/^(\.\.\/)+/, "")}`];
          if (!entry || !id) continue;
          const b64 = await entry.async("base64");
          rIdToImg.set(id, `data:${guessMime(norm)};base64,${b64}`);
        }
      }
    }

    const bgNode = firstByLocal(doc.documentElement, "bg");
    const bgColor = parseColor(bgNode) ?? "#ffffff";

    const elements: PptxElement[] = [];
    const plainLines: string[] = [];

    const readBox = (node: Element) => {
      const xfrm = firstByLocal(node, "xfrm");
      const off = xfrm ? firstByLocal(xfrm, "off") : null;
      const ext = xfrm ? firstByLocal(xfrm, "ext") : null;
      const x = Number(off?.getAttribute("x") ?? 0);
      const y = Number(off?.getAttribute("y") ?? 0);
      const cx = Number(ext?.getAttribute("cx") ?? 0);
      const cy = Number(ext?.getAttribute("cy") ?? 0);
      if (cx <= 0 || cy <= 0) return null;
      return {
        leftPct: Math.max(0, Math.min(100, (x / slideW) * 100)),
        topPct: Math.max(0, Math.min(100, (y / slideH) * 100)),
        widthPct: Math.max(2, Math.min(100, (cx / slideW) * 100)),
        heightPct: Math.max(2, Math.min(100, (cy / slideH) * 100)),
      };
    };

    const spTree = firstByLocal(doc.documentElement, "spTree");
    const children = spTree ? Array.from(spTree.children) : [];
    for (const node of children) {
      if (node.localName === "pic") {
        const box = readBox(node);
        const blip = firstByLocal(node, "blip");
        const rId = blip?.getAttribute("r:embed") ?? blip?.getAttribute("embed") ?? "";
        const src = rIdToImg.get(rId);
        if (box && src) {
          elements.push({ kind: "image", ...box, src });
        }
      } else if (node.localName === "graphicFrame") {
        const tbl = firstByLocal(node, "tbl");
        const box = readBox(node);
        if (tbl && box) {
          const rows: string[][] = [];
          for (const tr of Array.from(tbl.children)) {
            if (tr.localName !== "tr") continue;
            const cells: string[] = [];
            for (const tc of Array.from(tr.children)) {
              if (tc.localName !== "tc") continue;
              cells.push(extractXmlText(tc, "t"));
            }
            if (cells.length > 0) rows.push(cells);
          }
          if (rows.length > 0) {
            elements.push({ kind: "table", ...box, rows });
          }
        }
      } else if (node.localName === "sp") {
        const box = readBox(node);
        const spPr = Array.from(node.children).find((c) => c.localName === "spPr") ?? null;
        const fill = parseColor(spPr ? firstByLocal(spPr, "solidFill") : null);
        const txBody = Array.from(node.children).find((c) => c.localName === "txBody") ?? null;
        const paragraphs: PptxTextRun[][] = [];
        if (txBody) {
          for (const p of Array.from(txBody.children)) {
            if (p.localName !== "p") continue;
            const runs: PptxTextRun[] = [];
            for (const r of Array.from(p.children)) {
              if (r.localName !== "r") continue;
              const tEl = firstByLocal(r, "t");
              const text = tEl?.textContent ?? "";
              if (!text) continue;
              const rPr = Array.from(r.children).find((c) => c.localName === "rPr") ?? null;
              const szRaw = Number(rPr?.getAttribute("sz") ?? 0);
              const sizePt = szRaw > 0 ? Math.round(szRaw / 100) : undefined;
              const bold = rPr?.getAttribute("b") === "1" || rPr?.getAttribute("b") === "true";
              const color = parseColor(rPr ? firstByLocal(rPr, "solidFill") : null);
              runs.push({ text, sizePt, bold, color });
            }
            const joined = runs.map((rn) => rn.text).join("").trim();
            if (joined) {
              plainLines.push(joined);
              paragraphs.push(runs);
            }
          }
        }
        if (box && (paragraphs.length > 0 || fill)) {
          elements.push({ kind: "text", ...box, fill, paragraphs });
        }
      }
    }

    let speakerNotes = "";
    if (slideNum) {
      const notePath = `ppt/notesSlides/notesSlide${slideNum}.xml`;
      if (zip.files[notePath]) {
        const noteXml = await zip.files[notePath].async("string");
        const noteDoc = parser.parseFromString(noteXml, "application/xml");
        speakerNotes = extractXmlText(noteDoc.documentElement, "t");
      }
    }

    const title = plainLines[0] ?? `Slide ${i + 1}`;
    const textBlocks = plainLines.length > 1 ? plainLines.slice(1) : [];
    slides.push({
      index: i + 1,
      title,
      textBlocks,
      elements,
      widthEmu: slideW,
      heightEmu: slideH,
      bgColor,
      speakerNotes,
    });
  }
  return slides;
}

function parseSpreadsheet(bytes: Uint8Array): { sheets: XlsxSheet[]; plainText: string } {
  const wb = XLSX.read(bytes, { type: "array", cellFormula: true });
  const sheets: XlsxSheet[] = wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const ref = ws["!ref"];
    if (!ref) return { name, rows: [], colCount: 0, truncated: false };
    const range = XLSX.utils.decode_range(ref);
    const totalRows = range.e.r - range.s.r + 1;
    const truncated = totalRows > MAX_SHEET_ROWS;
    const endRow = Math.min(range.e.r, range.s.r + MAX_SHEET_ROWS - 1);
    const colCount = Math.min(range.e.c - range.s.c + 1, 50);
    const rows: XlsxCell[][] = [];
    for (let r = range.s.r; r <= endRow; r++) {
      const row: XlsxCell[] = [];
      for (let c = range.s.c; c < range.s.c + colCount; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        const cell = ws[addr] as XLSX.CellObject | undefined;
        row.push({
          value: cell?.w ?? (cell?.v !== undefined ? String(cell.v) : ""),
          formula: cell?.f ? `=${cell.f}` : undefined,
        });
      }
      rows.push(row);
    }
    return { name, rows, colCount, truncated };
  });

  const plainText = sheets
    .map(
      (s) =>
        `Sheet: ${s.name}\n` +
        s.rows
          .slice(0, 40)
          .map((r) => r.map((c) => c.value).join(", "))
          .join("\n"),
    )
    .join("\n\n");
  return { sheets, plainText };
}

function downloadBlob(bytes: Uint8Array, filename: string, mime: string) {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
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
  const [selectedCell, setSelectedCell] = useState<{ addr: string; value: string; formula?: string } | null>(null);
  const [zoom, setZoom] = useState(1);
  const docxHostRef = useRef<HTMLDivElement | null>(null);

  // In-app PDF editing state (pdf-lib)
  const [pdfEditing, setPdfEditing] = useState(false);
  const [pdfEditable, setPdfEditable] = useState(false);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pdfPageCount, setPdfPageCount] = useState(1);
  const [pdfPageNum, setPdfPageNum] = useState(1);
  const [pdfNoteText, setPdfNoteText] = useState("");
  const [pdfNotePos, setPdfNotePos] = useState<"top" | "bottom">("bottom");
  const [pdfEditStatus, setPdfEditStatus] = useState<string | null>(null);

  // In-app DOCX editing state (jszip)
  const [docxEditing, setDocxEditing] = useState(false);
  const [docxDraft, setDocxDraft] = useState("");
  const [docxBytes, setDocxBytes] = useState<Uint8Array | null>(null);
  const [docxEditStatus, setDocxEditStatus] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let blobUrl: string | null = null;
    setSlideIdx(0);
    setSheetIdx(0);
    setSelectedCell(null);
    setZoom(1);
    setView(null);
    setPdfEditing(false);
    setPdfEditable(false);
    setPdfEditStatus(null);
    setDocxEditing(false);
    setDocxEditStatus(null);
    setPdfBytes(null);
    setDocxBytes(null);

    const ext = doc.name.split(".").pop()?.toLowerCase() ?? "";

    (async () => {
      try {
        if (ext === "pdf") {
          const initialBytes = new Uint8Array(doc.bytes);
          blobUrl = URL.createObjectURL(new Blob([initialBytes], { type: "application/pdf" }));
          PDFDocument.load(initialBytes)
            .then((pdf) => {
              if (!cancelled) {
                setPdfPageCount(pdf.getPageCount());
                setPdfEditable(true);
              }
            })
            .catch(() => {
              if (!cancelled) setPdfEditable(false);
            });
          if (!cancelled) {
            setPdfBytes(initialBytes);
            setPdfPageNum(1);
            setView({ type: "pdf", url: blobUrl });
            onContextChange?.(doc.name, `PDF document "${doc.name}" is open.`);
          }
        } else if (ext === "pptx") {
          const slides = await parsePptx(doc.bytes);
          if (!cancelled) setView({ type: "pptx", slides });
        } else if (ext === "docx") {
          if (!cancelled) {
            setDocxBytes(new Uint8Array(doc.bytes));
            setView({ type: "docx", plainText: "" });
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
              message: `Legacy binary .${ext} files cannot be previewed directly inside the app. Click "Open in system app" to view it with full native formatting, or save as .${ext}x / .pdf.`,
            });
          }
        } else {
          if (!cancelled) {
            setView({
              type: "error",
              message: `Preview not available for ".${ext || "unknown"}". Click "Open in system app" to view it natively.`,
            });
          }
        }
      } catch (err) {
        if (!cancelled) {
          setView({
            type: "error",
            message: `Could not preview "${doc.name}". It may be corrupted or password-protected. (${err instanceof Error ? err.message : String(err)})`,
          });
        }
      }
    })();

    return () => {
      cancelled = true;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [doc]); // eslint-disable-line react-hooks/exhaustive-deps

  // Render genuine paginated Word pages via docx-preview once the host div mounts.
  useEffect(() => {
    if (view?.type !== "docx" || docxEditing || !docxHostRef.current) return;
    let cancelled = false;
    const host = docxHostRef.current;
    host.innerHTML = "";
    const activeBytes = docxBytes ?? new Uint8Array(doc.bytes);
    renderDocxAsync(activeBytes.buffer.slice(0), host, undefined, {
      className: "ln-docx",
      inWrapper: true,
      breakPages: true,
      ignoreWidth: false,
      ignoreHeight: false,
      useBase64URL: true,
    })
      .then(() => {
        if (cancelled) return;
        const text = (host.innerText || "").replace(/\n{3,}/g, "\n\n").trim();
        onContextChange?.(doc.name, text.slice(0, 3500));
      })
      .catch((err) => {
        if (!cancelled) {
          setView({
            type: "error",
            message: `Could not render Word document "${doc.name}". (${err instanceof Error ? err.message : String(err)})`,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [view?.type, docxEditing, docxBytes, doc]); // eslint-disable-line react-hooks/exhaustive-deps

  // Update AI context when switching PPTX slides.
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

  const openNativeBtn =
    doc.id && isDesktopRuntime() ? (
      <button
        type="button"
        className="ln-btn ln-btn--ghost ln-btn--sm"
        style={{ height: 22, fontSize: 11, gap: 4, flex: "none" }}
        title="Open original file in its default desktop app"
        onClick={() => {
          backend.openVaultFileNative(doc.id!).catch(() => {});
        }}
      >
        <ExternalLink size={11} /> Open in system app
      </button>
    ) : null;

  const zoomControls = (
    <div style={{ display: "inline-flex", alignItems: "center", gap: 2, flex: "none" }}>
      <button
        type="button"
        className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
        style={{ width: 22, height: 22 }}
        aria-label="Zoom out"
        onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
      >
        <Minus size={11} />
      </button>
      <span style={{ fontSize: 11, minWidth: 36, textAlign: "center", fontVariantNumeric: "tabular-nums" }}>
        {Math.round(zoom * 100)}%
      </span>
      <button
        type="button"
        className="ln-btn ln-btn--ghost ln-btn--icon ln-btn--sm"
        style={{ width: 22, height: 22 }}
        aria-label="Zoom in"
        onClick={() => setZoom((z) => Math.min(2, Number((z + 0.1).toFixed(2))))}
      >
        <Plus size={11} />
      </button>
    </div>
  );

  if (!view) {
    return (
      <div className="ln-empty" style={{ flex: 1, margin: 12 }}>
        Loading {doc.name}…
      </div>
    );
  }

  if (view.type === "error") {
    return (
      <div
        className="ln-empty"
        style={{ flex: 1, margin: 16, gap: 10, color: "var(--ln-color-text-secondary)" }}
      >
        <FileWarning size={24} />
        <div style={{ maxWidth: 380, fontSize: 12.5, lineHeight: 1.55 }}>{view.message}</div>
        {openNativeBtn}
      </div>
    );
  }

  if (view.type === "pdf") {
    const currentPdfUrl = view.url;
    async function handleApplyPdfText() {
      const current = pdfBytes ?? new Uint8Array(doc.bytes);
      const text = pdfNoteText.trim();
      if (!text) return;
      try {
        const pdf = await PDFDocument.load(current);
        const font = await pdf.embedFont(StandardFonts.Helvetica);
        const idx = Math.max(0, Math.min(pdf.getPageCount() - 1, pdfPageNum - 1));
        const page = pdf.getPage(idx);
        const { height } = page.getSize();
        page.drawText(text, {
          x: 42,
          y: pdfNotePos === "top" ? height - 42 : 36,
          size: 12,
          font,
          color: rgb(0.08, 0.35, 0.32),
        });
        const updated = await pdf.save();
        const nextUrl = URL.createObjectURL(new Blob([new Uint8Array(updated)], { type: "application/pdf" }));
        URL.revokeObjectURL(currentPdfUrl);
        setPdfBytes(updated);
        setPdfPageCount(pdf.getPageCount());
        setPdfNoteText("");
        setPdfEditStatus(`Added text to page ${idx + 1}.`);
        setView({ type: "pdf", url: nextUrl });
      } catch (err) {
        setPdfEditStatus(`Edit failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    async function handleRemovePdfPage() {
      const current = pdfBytes ?? new Uint8Array(doc.bytes);
      try {
        const pdf = await PDFDocument.load(current);
        if (pdf.getPageCount() <= 1) {
          setPdfEditStatus("Cannot remove the only remaining page.");
          return;
        }
        const idx = Math.max(0, Math.min(pdf.getPageCount() - 1, pdfPageNum - 1));
        pdf.removePage(idx);
        const updated = await pdf.save();
        const nextUrl = URL.createObjectURL(new Blob([new Uint8Array(updated)], { type: "application/pdf" }));
        URL.revokeObjectURL(currentPdfUrl);
        setPdfBytes(updated);
        setPdfPageCount(pdf.getPageCount());
        setPdfPageNum(Math.min(pdfPageNum, pdf.getPageCount()));
        setPdfEditStatus(`Removed page ${idx + 1}.`);
        setView({ type: "pdf", url: nextUrl });
      } catch (err) {
        setPdfEditStatus(`Remove failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    return (
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "4px 8px", borderBottom: "1px solid var(--ln-color-border-subtle)", background: "var(--ln-color-surface-sunken)", gap: 6, flexWrap: "wrap" }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <button
              type="button"
              disabled={!pdfEditable}
              className={`ln-btn ln-btn--sm ${pdfEditing ? "ln-btn--primary" : "ln-btn--secondary"}`}
              style={{ height: 22, fontSize: 11, gap: 4 }}
              onClick={() => setPdfEditing((v) => !v)}
            >
              <Pencil size={11} /> {pdfEditing ? "Done editing" : "Edit PDF"}
            </button>
            {!pdfEditable ? (
              <span className="ln-badge">Read-only (encrypted PDF)</span>
            ) : null}
            {pdfBytes ? (
              <button
                type="button"
                className="ln-btn ln-btn--ghost ln-btn--sm"
                style={{ height: 22, fontSize: 11, gap: 4 }}
                onClick={() => downloadBlob(pdfBytes, doc.name.replace(/\.pdf$/i, "-edited.pdf"), "application/pdf")}
              >
                <Download size={11} /> Save copy
              </button>
            ) : null}
            {pdfEditStatus ? <span className="ln-stat-label">{pdfEditStatus}</span> : null}
          </div>
          {openNativeBtn}
        </div>
        {pdfEditing ? (
          <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 8px", borderBottom: "1px solid var(--ln-color-border-subtle)", background: "var(--ln-color-surface)", flexWrap: "wrap" }}>
            <label className="ln-stat-label">Page</label>
            <input
              type="number"
              className="ln-input"
              min={1}
              max={pdfPageCount}
              value={pdfPageNum}
              onChange={(e) => setPdfPageNum(Math.max(1, Number(e.target.value) || 1))}
              style={{ width: 54, height: 24, fontSize: 11 }}
            />
            <span className="ln-stat-label">/ {pdfPageCount}</span>
            <input
              className="ln-input"
              placeholder="Text to stamp onto this page…"
              value={pdfNoteText}
              onChange={(e) => setPdfNoteText(e.target.value)}
              style={{ flex: 1, minWidth: 160, height: 24, fontSize: 11 }}
            />
            <select
              className="ln-select"
              value={pdfNotePos}
              onChange={(e) => setPdfNotePos(e.target.value as "top" | "bottom")}
              style={{ height: 24, fontSize: 11 }}
            >
              <option value="bottom">Bottom</option>
              <option value="top">Top</option>
            </select>
            <button
              type="button"
              className="ln-btn ln-btn--primary ln-btn--sm"
              style={{ height: 24, fontSize: 11 }}
              disabled={!pdfNoteText.trim()}
              onClick={() => void handleApplyPdfText()}
            >
              Add text
            </button>
            <button
              type="button"
              className="ln-btn ln-btn--ghost ln-btn--sm"
              style={{ height: 24, fontSize: 11, color: "#dc2626", gap: 4 }}
              onClick={() => void handleRemovePdfPage()}
            >
              <Trash2 size={11} /> Remove page
            </button>
          </div>
        ) : null}
        <iframe
          title={doc.name}
          src={view.url}
          style={{ width: "100%", flex: 1, border: 0, minHeight: 240 }}
        />
      </div>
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
            flexWrap: "wrap",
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
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            {zoomControls}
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
                <ClipboardCopy size={11} /> Copy
              </button>
            ) : null}
            {openNativeBtn}
          </div>
        </div>

        <div style={{ flex: 1, overflow: "auto", padding: 20, background: "var(--ln-color-surface-sunken)", display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
          <div
            style={{
              position: "relative",
              width: "100%",
              maxWidth: 880,
              aspectRatio: `${slide?.widthEmu ?? 12192000} / ${slide?.heightEmu ?? 6858000}`,
              background: slide?.bgColor ?? "#fff",
              color: "#1a1a1a",
              borderRadius: 6,
              boxShadow: "0 4px 20px rgba(0,0,0,0.14)",
              overflow: "hidden",
              transform: `scale(${zoom})`,
              transformOrigin: "top center",
              flex: "none",
            }}
          >
            {slide?.elements.length ? (
              slide.elements.map((el, idx) => (
                <div
                  key={idx}
                  style={{
                    position: "absolute",
                    left: `${el.leftPct}%`,
                    top: `${el.topPct}%`,
                    width: `${el.widthPct}%`,
                    height: `${el.heightPct}%`,
                    background: el.fill,
                    overflow: "hidden",
                    padding: el.kind === "text" ? "2px 4px" : 0,
                    boxSizing: "border-box",
                  }}
                >
                  {el.kind === "image" && el.src ? (
                    <img
                      src={el.src}
                      alt={`Slide ${slide.index} graphic ${idx + 1}`}
                      style={{ width: "100%", height: "100%", objectFit: "contain" }}
                    />
                  ) : el.kind === "table" && el.rows ? (
                    <table style={{ width: "100%", height: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                      <tbody>
                        {el.rows.map((row, ri) => (
                          <tr key={ri}>
                            {row.map((cell, ci) => (
                              <td
                                key={ci}
                                style={{
                                  border: "1px solid #d4d4d4",
                                  padding: "3px 5px",
                                  fontWeight: ri === 0 ? 600 : 400,
                                  background: ri === 0 ? "#f5f5f4" : "#fff",
                                }}
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : el.kind === "text" && el.paragraphs ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                      {el.paragraphs.map((runs, pi) => (
                        <div key={pi} style={{ lineHeight: 1.25 }}>
                          {runs.map((rn, ri) => (
                            <span
                              key={ri}
                              style={{
                                fontSize: rn.sizePt ? `${Math.max(9, Math.round(rn.sizePt * 0.85))}px` : "13px",
                                fontWeight: rn.bold ? 700 : 400,
                                color: rn.color ?? "#1a1a1a",
                              }}
                            >
                              {rn.text}
                            </span>
                          ))}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))
            ) : (
              <div style={{ padding: 28 }}>
                <h2 style={{ margin: 0, fontSize: 22 }}>{slide?.title}</h2>
                {slide?.textBlocks.map((b, bi) => (
                  <p key={bi} style={{ fontSize: 14, lineHeight: 1.5 }}>{b}</p>
                ))}
              </div>
            )}
          </div>

          {showNotes && slide?.speakerNotes ? (
            <div
              style={{
                width: "100%",
                maxWidth: 820,
                padding: 12,
                borderRadius: "var(--ln-radius-md)",
                background: "var(--ln-color-surface)",
                borderLeft: "3px solid var(--ln-color-accent)",
                fontSize: 12,
                color: "var(--ln-color-text-secondary)",
                lineHeight: 1.5,
              }}
            >
              <strong style={{ display: "block", marginBottom: 4, fontSize: 10, textTransform: "uppercase" }}>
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
    async function enterDocxEdit() {
      const current = docxBytes ?? new Uint8Array(doc.bytes);
      try {
        const zip = await JSZip.loadAsync(current);
        const xmlStr = await zip.files["word/document.xml"]?.async("string");
        if (!xmlStr) throw new Error("Missing word/document.xml");
        const parsed = new DOMParser().parseFromString(xmlStr, "application/xml");
        const paragraphs: string[] = [];
        const els = parsed.getElementsByTagName("*");
        for (let i = 0; i < els.length; i++) {
          if (els[i].localName === "p") {
            paragraphs.push(extractXmlText(els[i], "t"));
          }
        }
        setDocxDraft(paragraphs.join("\n"));
        setDocxEditStatus(null);
        setDocxEditing(true);
      } catch (err) {
        setDocxEditStatus(`Could not open for editing: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    async function saveDocxChanges(download: boolean) {
      const current = docxBytes ?? new Uint8Array(doc.bytes);
      try {
        const zip = await JSZip.loadAsync(current);
        const bodyXml = docxDraft
          .split("\n")
          .map((line) => `<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`)
          .join("");
        const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${bodyXml}<w:sectPr/></w:body></w:document>`;
        zip.file("word/document.xml", docXml);
        const updated = await zip.generateAsync({ type: "uint8array" });
        setDocxBytes(updated);
        setDocxEditing(false);
        setDocxEditStatus("Updated preview.");
        if (download) {
          downloadBlob(
            updated,
            doc.name.replace(/\.docx$/i, "-edited.docx"),
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          );
          setDocxEditStatus("Saved copy.");
        }
      } catch (err) {
        setDocxEditStatus(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    return (
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "4px 10px",
            borderBottom: "1px solid var(--ln-color-border-subtle)",
            background: "var(--ln-color-surface-sunken)",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <button
              type="button"
              className={`ln-btn ln-btn--sm ${docxEditing ? "ln-btn--primary" : "ln-btn--secondary"}`}
              style={{ height: 22, fontSize: 11, gap: 4 }}
              onClick={() => (docxEditing ? setDocxEditing(false) : void enterDocxEdit())}
            >
              <Pencil size={11} /> {docxEditing ? "Preview" : "Edit Word"}
            </button>
            {docxEditing ? (
              <>
                <button
                  type="button"
                  className="ln-btn ln-btn--primary ln-btn--sm"
                  style={{ height: 22, fontSize: 11 }}
                  onClick={() => void saveDocxChanges(false)}
                >
                  Apply
                </button>
                <button
                  type="button"
                  className="ln-btn ln-btn--secondary ln-btn--sm"
                  style={{ height: 22, fontSize: 11, gap: 4 }}
                  onClick={() => void saveDocxChanges(true)}
                >
                  <Download size={11} /> Save .docx copy
                </button>
              </>
            ) : null}
            {docxEditStatus ? <span className="ln-stat-label">{docxEditStatus}</span> : null}
          </div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            {!docxEditing ? zoomControls : null}
            {onCopyToNotes && !docxEditing ? (
              <button
                type="button"
                className="ln-btn ln-btn--secondary ln-btn--sm"
                style={{ height: 22, fontSize: 11, gap: 4 }}
                onClick={() => {
                  const txt = (docxHostRef.current?.innerText ?? "").slice(0, 2000);
                  if (txt) onCopyToNotes(txt);
                }}
              >
                <ClipboardCopy size={11} /> Copy text
              </button>
            ) : null}
            {openNativeBtn}
          </div>
        </div>
        {docxEditing ? (
          <textarea
            className="ln-textarea"
            value={docxDraft}
            onChange={(e) => setDocxDraft(e.target.value)}
            style={{
              flex: 1,
              border: 0,
              borderRadius: 0,
              resize: "none",
              padding: 20,
              fontSize: 14,
              lineHeight: 1.65,
              background: "var(--ln-color-surface)",
            }}
          />
        ) : (
          <div
            style={{
              flex: 1,
              overflow: "auto",
              background: "var(--ln-color-surface-sunken)",
              padding: 12,
            }}
          >
            <div
              ref={docxHostRef}
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: "top center",
                minHeight: 300,
              }}
            />
          </div>
        )}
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
                onClick={() => {
                  setSheetIdx(i);
                  setSelectedCell(null);
                }}
              >
                {s.name}
              </button>
            ))}
          </div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6, flex: "none" }}>
            {zoomControls}
            {openNativeBtn}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "3px 10px",
            borderBottom: "1px solid var(--ln-color-border-subtle)",
            fontSize: 11,
            fontFamily: "var(--ln-font-mono)",
            background: "var(--ln-color-surface)",
            minHeight: 24,
          }}
        >
          <span style={{ fontWeight: 600, minWidth: 32, color: "var(--ln-color-text-secondary)" }}>
            {selectedCell?.addr ?? "fx"}
          </span>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {selectedCell?.formula ?? selectedCell?.value ?? "Click a cell to inspect value or formula"}
          </span>
        </div>

        {sheet?.truncated ? (
          <div className="ln-stat-label" style={{ padding: "4px 10px", background: "var(--ln-color-surface-sunken)" }}>
            Showing first {MAX_SHEET_ROWS} rows for smooth preview.
          </div>
        ) : null}

        <div style={{ flex: 1, overflow: "auto" }}>
          <table
            style={{
              borderCollapse: "collapse",
              fontSize: Math.round(12 * zoom),
              minWidth: "100%",
            }}
          >
            <thead>
              <tr>
                <th
                  style={{
                    position: "sticky",
                    top: 0,
                    left: 0,
                    zIndex: 2,
                    border: "1px solid var(--ln-color-border)",
                    background: "var(--ln-color-surface-sunken)",
                    width: 36,
                    padding: "3px 6px",
                    fontSize: 10,
                  }}
                />
                {Array.from({ length: sheet?.colCount ?? 0 }).map((_, ci) => (
                  <th
                    key={ci}
                    style={{
                      position: "sticky",
                      top: 0,
                      zIndex: 1,
                      border: "1px solid var(--ln-color-border)",
                      background: "var(--ln-color-surface-sunken)",
                      padding: "3px 8px",
                      fontSize: 10,
                      fontWeight: 600,
                      color: "var(--ln-color-text-secondary)",
                    }}
                  >
                    {colLabel(ci)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(sheet?.rows ?? []).map((row, ri) => (
                <tr key={ri}>
                  <td
                    style={{
                      position: "sticky",
                      left: 0,
                      border: "1px solid var(--ln-color-border)",
                      background: "var(--ln-color-surface-sunken)",
                      textAlign: "center",
                      fontSize: 10,
                      color: "var(--ln-color-text-secondary)",
                      padding: "2px 4px",
                    }}
                  >
                    {ri + 1}
                  </td>
                  {row.map((cell, ci) => {
                    const addr = `${colLabel(ci)}${ri + 1}`;
                    const isSel = selectedCell?.addr === addr;
                    return (
                      <td
                        key={ci}
                        onClick={() => setSelectedCell({ addr, value: cell.value, formula: cell.formula })}
                        style={{
                          border: isSel
                            ? "2px solid var(--ln-color-accent)"
                            : "1px solid var(--ln-color-border-subtle)",
                          padding: "4px 8px",
                          whiteSpace: "nowrap",
                          cursor: "cell",
                          fontWeight: ri === 0 ? 600 : 400,
                          background: ri === 0 ? "var(--ln-color-surface-sunken)" : undefined,
                        }}
                      >
                        {cell.value}
                      </td>
                    );
                  })}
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
      <div style={{ display: "flex", justifyContent: "flex-end", padding: "5px 10px", borderBottom: "1px solid var(--ln-color-border-subtle)", background: "var(--ln-color-surface-sunken)", gap: 6 }}>
        {onCopyToNotes ? (
          <button
            type="button"
            className="ln-btn ln-btn--secondary ln-btn--sm"
            style={{ height: 22, fontSize: 11, gap: 4 }}
            onClick={() => onCopyToNotes(view.text.slice(0, 2000))}
          >
            <ClipboardCopy size={11} /> Copy to Notes
          </button>
        ) : null}
        {openNativeBtn}
      </div>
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

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import JSZip from "jszip";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import * as XLSX from "xlsx";
import { backend, isDesktopRuntime } from "../../lib/backend";
import { formatError } from "../../lib/format";
import {
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  Plus,
  Presentation,
  Trash2,
} from "lucide-react";

type LoadedKind = "none" | "excel" | "pptx" | "pdf";

interface PptxSlide {
  path: string;
  number: number;
  texts: string[];
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function extractXmlTextNodes(xml: string): string[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, "application/xml");
  const nodes = Array.from(doc.getElementsByTagName("a:t"));
  return nodes.map((n) => n.textContent ?? "");
}

function replaceXmlTextNodes(xml: string, newTexts: string[]): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, "application/xml");
  const nodes = Array.from(doc.getElementsByTagName("a:t"));
  nodes.forEach((n, idx) => {
    if (idx < newTexts.length) {
      n.textContent = newTexts[idx];
    }
  });
  return new XMLSerializer().serializeToString(doc);
}

export function DocumentStudioScreen({
  autoOpenDocId,
  onToast,
  onContextChange,
}: {
  autoOpenDocId?: string | null;
  onToast: (msg: string) => void;
  onContextChange?: (label: string | null, text: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [kind, setKind] = useState<LoadedKind>("none");
  const [fileName, setFileName] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  // Excel / CSV state
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheet, setActiveSheet] = useState<string>("");
  const [sheetsData, setSheetsData] = useState<Record<string, string[][]>>({});

  // PPTX state
  const [pptxZip, setPptxZip] = useState<JSZip | null>(null);
  const [slides, setSlides] = useState<PptxSlide[]>([]);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  // PDF state
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfPages, setPdfPages] = useState(0);
  const [stampText, setStampText] = useState("");
  const [stampPage, setStampPage] = useState(1);

  async function loadBufferByName(name: string, buf: ArrayBuffer) {
    setError(null);
    const ext = name.split(".").pop()?.toLowerCase() ?? "";
    setFileName(name);

    if (ext === "xlsx" || ext === "xls" || ext === "csv") {
      const wb = XLSX.read(buf, { type: "array" });
      const parsed: Record<string, string[][]> = {};
      for (const sName of wb.SheetNames) {
        const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sName], {
          header: 1,
          defval: "",
        });
        parsed[sName] = rows.map((r) =>
          Array.isArray(r) ? r.map((cell) => String(cell ?? "")) : [],
        );
        if (parsed[sName].length === 0) parsed[sName] = [[""]];
      }
      setSheetNames(wb.SheetNames);
      setActiveSheet(wb.SheetNames[0] ?? "");
      setSheetsData(parsed);
      setKind("excel");
      const firstSheet = wb.SheetNames[0] ?? "";
      const csvPreview = firstSheet ? XLSX.utils.sheet_to_csv(wb.Sheets[firstSheet]).slice(0, 4000) : "";
      onContextChange?.(`${name} (${firstSheet})`, `Spreadsheet "${name}" — sheet "${firstSheet}":\n${csvPreview}`);
      onToast(`Opened spreadsheet “${name}” (${wb.SheetNames.length} sheet(s)).`);
    } else if (ext === "pptx") {
      const zip = await JSZip.loadAsync(buf);
      const slidePaths = Object.keys(zip.files)
        .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
        .sort((a, b) => {
          const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
          const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
          return na - nb;
        });
      const loadedSlides: PptxSlide[] = [];
      for (let i = 0; i < slidePaths.length; i++) {
        const xml = await zip.files[slidePaths[i]].async("string");
        loadedSlides.push({
          path: slidePaths[i],
          number: i + 1,
          texts: extractXmlTextNodes(xml),
        });
      }
      setPptxZip(zip);
      setSlides(loadedSlides);
      setActiveSlideIdx(0);
      setKind("pptx");
      const slideSummary = loadedSlides
        .map((s) => `Slide ${s.number}:\n${s.texts.filter(Boolean).join(" ")}`)
        .join("\n\n")
        .slice(0, 4000);
      onContextChange?.(`${name} (${loadedSlides.length} slides)`, `Presentation "${name}":\n${slideSummary}`);
      onToast(`Opened presentation “${name}” (${loadedSlides.length} slides).`);
    } else if (ext === "pdf") {
      const bytes = new Uint8Array(buf);
      const pdfDoc = await PDFDocument.load(bytes);
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      const blob = new Blob([bytes], { type: "application/pdf" });
      setPdfBytes(bytes);
      setPdfPages(pdfDoc.getPageCount());
      setStampPage(1);
      setPdfUrl(URL.createObjectURL(blob));
      setKind("pdf");
      onContextChange?.(
        `${name} (${pdfDoc.getPageCount()} pages)`,
        `PDF document "${name}" (${pdfDoc.getPageCount()} pages) is open in Notes. Ask the user to paste text excerpts if detailed page text is needed.`,
      );
      onToast(`Opened PDF “${name}” (${pdfDoc.getPageCount()} pages).`);
    } else {
      setError(`Unsupported file type ".${ext}". Choose a .pdf, .pptx, .xlsx, .xls, or .csv file.`);
    }
  }

  // Automatically load a file clicked from the Explorer tree.
  useEffect(() => {
    if (!autoOpenDocId || !isDesktopRuntime()) return;
    let cancelled = false;
    backend
      .readVaultFileBytes(autoOpenDocId)
      .then(([meta, rawBytes]) => {
        if (cancelled) return;
        const name = meta.content_path.split(/[/\\]/).pop() ?? meta.title;
        const u8 = new Uint8Array(rawBytes);
        return loadBufferByName(name, u8.buffer);
      })
      .catch((err) => {
        if (!cancelled) setError(`Could not open vault file: ${formatError(err)}`);
      });
    return () => {
      cancelled = true;
    };
  }, [autoOpenDocId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      await loadBufferByName(file.name, buf);
    } catch (err) {
      setError(`Could not open file: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      e.target.value = "";
    }
  }

  /* ---------- Excel Actions ---------- */
  const currentRows = sheetsData[activeSheet] ?? [[""]];
  const maxCols = Math.max(1, ...currentRows.map((r) => r.length));

  function updateCell(rIdx: number, cIdx: number, value: string) {
    setSheetsData((prev) => {
      const rows = (prev[activeSheet] ?? []).map((r) => [...r]);
      while (rows.length <= rIdx) rows.push([]);
      while (rows[rIdx].length <= cIdx) rows[rIdx].push("");
      rows[rIdx][cIdx] = value;
      return { ...prev, [activeSheet]: rows };
    });
  }

  function addRow() {
    setSheetsData((prev) => {
      const rows = [...(prev[activeSheet] ?? []), Array.from({ length: maxCols }, () => "")];
      return { ...prev, [activeSheet]: rows };
    });
  }

  function exportExcel(format: "xlsx" | "csv") {
    const wb = XLSX.utils.book_new();
    for (const name of sheetNames) {
      const ws = XLSX.utils.aoa_to_sheet(sheetsData[name] ?? [[]]);
      XLSX.utils.book_append_sheet(wb, ws, name);
    }
    const base = fileName.replace(/\.[^.]+$/, "") || "spreadsheet";
    if (format === "xlsx") {
      const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
      downloadBlob(
        new Blob([out], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        }),
        `${base}-edited.xlsx`,
      );
      onToast(`Exported ${base}-edited.xlsx`);
    } else {
      const csv = XLSX.utils.sheet_to_csv(wb.Sheets[activeSheet]);
      downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), `${base}-edited.csv`);
      onToast(`Exported ${base}-edited.csv`);
    }
  }

  /* ---------- PPTX Actions ---------- */
  function updateSlideText(slideIdx: number, textIdx: number, value: string) {
    setSlides((prev) =>
      prev.map((s, i) =>
        i === slideIdx
          ? { ...s, texts: s.texts.map((t, j) => (j === textIdx ? value : t)) }
          : s,
      ),
    );
  }

  async function exportPptx() {
    if (!pptxZip) return;
    for (const s of slides) {
      const origXml = await pptxZip.files[s.path].async("string");
      pptxZip.file(s.path, replaceXmlTextNodes(origXml, s.texts));
    }
    const blob = await pptxZip.generateAsync({ type: "blob" });
    const base = fileName.replace(/\.[^.]+$/, "") || "presentation";
    downloadBlob(blob, `${base}-edited.pptx`);
    onToast(`Exported ${base}-edited.pptx (formatting preserved).`);
  }

  /* ---------- PDF Actions ---------- */
  async function applyPdfStamp() {
    if (!pdfBytes || !stampText.trim()) return;
    const pdfDoc = await PDFDocument.load(pdfBytes);
    const pages = pdfDoc.getPages();
    const idx = Math.max(0, Math.min(pages.length - 1, stampPage - 1));
    const page = pages[idx];
    const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    page.drawText(stampText.trim(), {
      x: 36,
      y: page.getHeight() - 40,
      size: 13,
      font,
      color: rgb(0.04, 0.43, 0.39),
    });
    const nextBytes = new Uint8Array(await pdfDoc.save());
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setPdfBytes(nextBytes);
    setPdfUrl(URL.createObjectURL(new Blob([nextBytes], { type: "application/pdf" })));
    setStampText("");
    onToast(`Added annotation on page ${idx + 1}.`);
  }

  async function deletePdfPage() {
    if (!pdfBytes || pdfPages <= 1) return;
    const pdfDoc = await PDFDocument.load(pdfBytes);
    const idx = Math.max(0, Math.min(pdfDoc.getPageCount() - 1, stampPage - 1));
    pdfDoc.removePage(idx);
    const nextBytes = new Uint8Array(await pdfDoc.save());
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setPdfBytes(nextBytes);
    setPdfPages(pdfDoc.getPageCount());
    setStampPage(Math.min(stampPage, pdfDoc.getPageCount()));
    setPdfUrl(URL.createObjectURL(new Blob([nextBytes], { type: "application/pdf" })));
    onToast(`Deleted page ${idx + 1}.`);
  }

  function exportPdf() {
    if (!pdfBytes) return;
    const base = fileName.replace(/\.[^.]+$/, "") || "document";
    downloadBlob(
      new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" }),
      `${base}-edited.pdf`,
    );
    onToast(`Exported ${base}-edited.pdf`);
  }

  const activeSlide = slides[activeSlideIdx];

  return (
    <div className="screen-scroll" style={{ padding: 16 }}>
      <div className="screen-inner" style={{ height: "100%" }}>
        <div className="screen-header">
          <div>
            <h1 className="screen-title">Office &amp; PDF Studio</h1>
            <p className="screen-subtitle">
              Open, edit, and export PDF, PowerPoint (.pptx), Excel (.xlsx/.xls), and CSV files locally.
            </p>
          </div>
          <div className="screen-actions">
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.pptx,.xlsx,.xls,.csv"
              style={{ display: "none" }}
              onChange={handleFileChange}
            />
            <button
              type="button"
              className="ln-btn ln-btn--primary"
              onClick={() => inputRef.current?.click()}
            >
              <FileUp size={14} /> Open file…
            </button>
          </div>
        </div>

        {error ? <div className="ln-notice">{error}</div> : null}

        {kind === "none" ? (
          <div className="ln-empty" style={{ minHeight: 320, gap: 12 }}>
            <div style={{ display: "flex", gap: 16, color: "var(--ln-color-text-tertiary)" }}>
              <FileText size={26} />
              <FileSpreadsheet size={26} />
              <Presentation size={26} />
            </div>
            <div style={{ fontWeight: 600 }}>Open a PDF, Excel spreadsheet, or PowerPoint deck</div>
            <p className="ln-card-desc" style={{ maxWidth: 420 }}>
              Edit spreadsheet cells, update slide text while keeping your layout intact, annotate or remove PDF pages, and export your modified copy locally — nothing leaves your computer.
            </p>
            <button
              type="button"
              className="ln-btn ln-btn--secondary"
              onClick={() => inputRef.current?.click()}
            >
              <FileUp size={14} /> Choose file from computer
            </button>
          </div>
        ) : null}

        {/* ---------- EXCEL / CSV EDITOR ---------- */}
        {kind === "excel" ? (
          <div className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 12, padding: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong>{fileName}</strong>
                <div className="ln-tabs">
                  {sheetNames.map((name) => (
                    <button
                      key={name}
                      type="button"
                      className={`ln-tab${activeSheet === name ? " is-active" : ""}`}
                      onClick={() => setActiveSheet(name)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button type="button" className="ln-btn ln-btn--secondary ln-btn--sm" onClick={addRow}>
                  <Plus size={12} /> Add row
                </button>
                <button type="button" className="ln-btn ln-btn--secondary ln-btn--sm" onClick={() => exportExcel("csv")}>
                  <Download size={12} /> CSV
                </button>
                <button type="button" className="ln-btn ln-btn--primary ln-btn--sm" onClick={() => exportExcel("xlsx")}>
                  <Download size={12} /> Export .xlsx
                </button>
              </div>
            </div>
            <div style={{ overflow: "auto", maxHeight: 540, border: "1px solid var(--ln-color-border)", borderRadius: "var(--ln-radius-md)" }}>
              <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12 }}>
                <tbody>
                  {currentRows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      <td
                        style={{
                          padding: "4px 8px",
                          background: "var(--ln-color-surface-sunken)",
                          borderRight: "1px solid var(--ln-color-border)",
                          borderBottom: "1px solid var(--ln-color-border-subtle)",
                          color: "var(--ln-color-text-tertiary)",
                          fontFamily: "var(--ln-font-mono)",
                          fontSize: 10,
                          width: 34,
                          textAlign: "center",
                        }}
                      >
                        {rIdx + 1}
                      </td>
                      {Array.from({ length: maxCols }, (_, cIdx) => (
                        <td
                          key={cIdx}
                          style={{
                            borderRight: "1px solid var(--ln-color-border-subtle)",
                            borderBottom: "1px solid var(--ln-color-border-subtle)",
                            minWidth: 110,
                            padding: 0,
                          }}
                        >
                          <input
                            style={{
                              width: "100%",
                              border: 0,
                              background: "transparent",
                              padding: "5px 8px",
                              fontSize: 12,
                              color: "var(--ln-color-text)",
                              outline: "none",
                            }}
                            value={row[cIdx] ?? ""}
                            onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {/* ---------- POWERPOINT (.pptx) EDITOR ---------- */}
        {kind === "pptx" ? (
          <div className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 12, padding: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <div>
                <strong>{fileName}</strong>{" "}
                <span className="ln-stat-label">· {slides.length} slides</span>
              </div>
              <button type="button" className="ln-btn ln-btn--primary ln-btn--sm" onClick={exportPptx}>
                <Download size={12} /> Export modified .pptx
              </button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "180px minmax(0, 1fr)", gap: 14, minHeight: 380 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 4, overflowY: "auto", maxHeight: 500 }}>
                {slides.map((s, idx) => (
                  <button
                    key={s.path}
                    type="button"
                    className={`ln-list-row${idx === activeSlideIdx ? " is-selected" : ""}`}
                    onClick={() => setActiveSlideIdx(idx)}
                  >
                    <span style={{ fontWeight: 500 }}>Slide {s.number}</span>
                    <span className="ln-stat-label">{s.texts.length}</span>
                  </button>
                ))}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, overflowY: "auto", maxHeight: 500 }}>
                {!activeSlide || activeSlide.texts.length === 0 ? (
                  <div className="ln-empty">No editable text blocks on this slide.</div>
                ) : (
                  activeSlide.texts.map((text, tIdx) => (
                    <label key={`${activeSlide.path}-${tIdx}`} className="ln-field">
                      <span className="ln-label">Text block {tIdx + 1}</span>
                      <input
                        className="ln-input"
                        value={text}
                        onChange={(e) => updateSlideText(activeSlideIdx, tIdx, e.target.value)}
                      />
                    </label>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : null}

        {/* ---------- PDF VIEWER & MODIFIER ---------- */}
        {kind === "pdf" && pdfUrl ? (
          <div className="ln-card" style={{ display: "flex", flexDirection: "column", gap: 10, padding: 14, flex: 1 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div>
                <strong>{fileName}</strong>{" "}
                <span className="ln-stat-label">· {pdfPages} {pdfPages === 1 ? "page" : "pages"}</span>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                <input
                  className="ln-input"
                  style={{ width: 64, height: 30, fontSize: 12 }}
                  type="number"
                  min={1}
                  max={Math.max(1, pdfPages)}
                  value={stampPage}
                  onChange={(e) => setStampPage(Number(e.target.value) || 1)}
                  title="Target page number"
                />
                <input
                  className="ln-input"
                  style={{ width: 200, height: 30, fontSize: 12 }}
                  placeholder="Add header note on page…"
                  value={stampText}
                  onChange={(e) => setStampText(e.target.value)}
                />
                <button
                  type="button"
                  className="ln-btn ln-btn--secondary ln-btn--sm"
                  disabled={!stampText.trim()}
                  onClick={applyPdfStamp}
                >
                  Stamp note
                </button>
                <button
                  type="button"
                  className="ln-btn ln-btn--ghost ln-btn--sm"
                  disabled={pdfPages <= 1}
                  onClick={deletePdfPage}
                  title="Delete selected page"
                >
                  <Trash2 size={12} /> Delete p.{stampPage}
                </button>
                <button type="button" className="ln-btn ln-btn--primary ln-btn--sm" onClick={exportPdf}>
                  <Download size={12} /> Export PDF
                </button>
              </div>
            </div>
            <iframe
              title={fileName}
              src={pdfUrl}
              style={{ width: "100%", height: 560, border: "1px solid var(--ln-color-border)", borderRadius: "var(--ln-radius-md)" }}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

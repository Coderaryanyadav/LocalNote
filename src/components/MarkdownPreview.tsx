import type { ReactNode } from "react";

// Small Markdown renderer for the preview mode. It builds React nodes directly,
// so raw HTML in the document is never executed. It covers the Phase 2 subset:
// headings, paragraphs, bold, italic, inline code, links, wiki links, lists,
// blockquotes, fenced code blocks, tables and horizontal rules.

function renderInline(text: string): ReactNode[] {
  const pattern = /(`[^`]+`|\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[\[[^\]]+\]\]|\[[^\]]+\]\([^)]+\))/g;
  const parts = text.split(pattern).filter((part) => part !== "");
  return parts.map((part, index) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code className="md-inline-code" key={index}>
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("***") && part.endsWith("***")) {
      return (
        <strong key={index}>
          <em>{part.slice(3, -3)}</em>
        </strong>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("[[") && part.endsWith("]]")) {
      return (
        <span className="md-wiki-link" key={index}>
          {part.slice(2, -2)}
        </span>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      return (
        <span className="md-link" key={index} title={linkMatch[2]}>
          {linkMatch[1]}
        </span>
      );
    }
    return <span key={index}>{part}</span>;
  });
}

type Block = { type: "ul" | "ol"; items: string[] };

function isBlockStart(line: string) {
  return (
    /^#{1,3}\s+/.test(line) ||
    /^[-*]\s+/.test(line) ||
    /^\d+\.\s+/.test(line) ||
    /^>\s?/.test(line) ||
    /^```/.test(line) ||
    /^\|/.test(line) ||
    /^---+$/.test(line)
  );
}

function parseTableRow(line: string) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function renderBlocks(markdown: string): ReactNode[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === "") {
      i += 1;
      continue;
    }

    if (/^```/.test(line.trim())) {
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        code.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(
        <pre className="md-code" key={key++}>
          <code>{code.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const content = renderInline(heading[2]);
      if (level === 1) blocks.push(<h1 key={key++}>{content}</h1>);
      else if (level === 2) blocks.push(<h2 key={key++}>{content}</h2>);
      else blocks.push(<h3 key={key++}>{content}</h3>);
      i += 1;
      continue;
    }

    if (/^---+$/.test(line.trim())) {
      blocks.push(<hr key={key++} />);
      i += 1;
      continue;
    }

    if (/^\|/.test(line.trim())) {
      const rows: string[] = [];
      while (i < lines.length && /^\|/.test(lines[i].trim())) {
        rows.push(lines[i]);
        i += 1;
      }
      const header = parseTableRow(rows[0]);
      const bodyRows = rows.slice(2).map(parseTableRow);
      blocks.push(
        <div className="md-table-wrap" key={key++}>
          <table className="md-table">
            <thead>
              <tr>
                {header.map((cell, cellIndex) => (
                  <th key={cellIndex}>{renderInline(cell)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>{renderInline(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    if (/^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      const ordered = /^\d+\.\s+/.test(line);
      const list: Block = { type: ordered ? "ol" : "ul", items: [] };
      while (
        i < lines.length &&
        (ordered ? /^\d+\.\s+/.test(lines[i]) : /^[-*]\s+/.test(lines[i]))
      ) {
        list.items.push(lines[i].replace(ordered ? /^\d+\.\s+/ : /^[-*]\s+/, ""));
        i += 1;
      }
      const items = list.items.map((item, itemIndex) => (
        <li key={itemIndex}>{renderInline(item)}</li>
      ));
      blocks.push(
        list.type === "ol" ? <ol key={key++}>{items}</ol> : <ul key={key++}>{items}</ul>,
      );
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push(
        <blockquote key={key++}>{renderInline(quoteLines.join(" "))}</blockquote>,
      );
      continue;
    }

    const paragraph: string[] = [];
    while (i < lines.length && lines[i].trim() !== "" && !isBlockStart(lines[i])) {
      paragraph.push(lines[i].trim());
      i += 1;
    }
    if (paragraph.length > 0) {
      blocks.push(<p key={key++}>{renderInline(paragraph.join(" "))}</p>);
    } else {
      // Unknown line: keep it visible as plain text.
      blocks.push(<p key={key++}>{renderInline(lines[i].trim())}</p>);
      i += 1;
    }
  }

  return blocks;
}

export function MarkdownPreview({ content }: { content: string }) {
  if (content.trim() === "") {
    return <p className="md-preview-empty">Nothing to preview yet.</p>;
  }
  return <div className="md-preview">{renderBlocks(content)}</div>;
}

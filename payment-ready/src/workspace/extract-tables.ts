import type { EvidenceText, SourceLine } from "./extract-read";

// Keep the source row with its values. A column title can supply a currency or
// a missing field label, but a number on its own is never interpreted as GBP.
const header =
  /^(?:(?:project|job|site|contract)\s*(?:ref(?:erence)?|number|no\.?|code|id)|ref(?:erence)?|amount(?: due)?|total|net due|gross to date|cumulative gross|value|expiry(?: date)?|expires|valid until|contract value|claim(?:ed)?|type|description|item|date|period|quantity)(?:\s*\(?(?:GBP|£)\)?)?$/i;

function tableReader(lines: SourceLine[]) {
  let titles: string[] | undefined;
  return (cells: string[], source: string) => {
    const values = cells.map((cell) => cell.trim().replace(/\s+/g, " "));
    if (values.every((value) => !value)) return;
    if (
      values.length > 1 &&
      values.filter((value) => header.test(value)).length >= 2
    ) {
      titles = values;
      return;
    }
    const parts = values.map((value, i) => {
      const title = titles?.[i];
      return value && title && header.test(title)
        ? `${title}: ${value}`
        : value;
    });
    // Preserve key/value rows such as "Project reference,RSA-42".
    const text = parts.filter(Boolean).join(titles ? " | " : " ");
    lines.push({ text, source });
  };
}

export function readCsv(text: string): EvidenceText {
  const lines: SourceLine[] = [];
  const addRow = tableReader(lines);
  const firstLine = text.split(/[\r\n]/, 1)[0];
  const delimiter = firstLine.includes("\t")
    ? "\t"
    : firstLine.includes(";")
      ? ";"
      : ",";
  let fields: string[] = [];
  let value = "";
  let quoted = false;
  let row = 1;
  for (let i = 0; i <= text.length; i++) {
    const char = text[i];
    if (char === '"' && (quoted || !value)) {
      if (quoted && text[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (quoted && char !== undefined) {
      value += char;
    } else if (
      char === delimiter ||
      char === "\n" ||
      char === "\r" ||
      char === undefined
    ) {
      if (fields.length >= 512) throw new Error("Too many columns");
      fields.push(value);
      value = "";
      if (char !== delimiter) {
        if (char === "\r" && text[i + 1] === "\n") i++;
        addRow(fields, `Row ${row++}`);
        fields = [];
        if (row > 10000 && i < text.length - 1)
          return { lines, note: "Read the first 10,000 rows only." };
      }
    } else {
      value += char;
    }
  }
  if (quoted) throw new Error("Unclosed quotation mark");
  return { lines };
}

function xml(data: Uint8Array) {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(data);
  // No DTDs or entities. Do not follow relationships or render embedded media.
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error("Unsupported XML");
  const document = new DOMParser().parseFromString(text, "application/xml");
  if (document.getElementsByTagNameNS("*", "parsererror").length)
    throw new Error("Invalid XML");
  return document;
}

function elements(parent: Document | Element, name: string) {
  return Array.from(parent.getElementsByTagNameNS("*", name));
}

function inlineText(parent: Element) {
  return elements(parent, "t")
    .map((node) => node.textContent)
    .join("");
}

function column(cell: Element, fallback: number) {
  const letters = cell.getAttribute("r")?.match(/^[A-Z]{1,3}(?=\d+$)/)?.[0];
  if (!letters) return fallback;
  return [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
}

// Convert only date-formatted cells. A serial number in an amount column may
// be a perfectly valid figure. Respect both Excel calendar systems.
function dateReader(archive: Record<string, Uint8Array>) {
  const styles = archive["xl/styles.xml"];
  const workbook = archive["xl/workbook.xml"];
  const calendar =
    workbook &&
    elements(xml(workbook), "workbookPr")[0]?.getAttribute("date1904");
  const use1904 = calendar === "1" || calendar === "true";
  const origin = use1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const dateFormats = new Set([14, 15, 16, 17, 22]);
  const formats = styles && xml(styles);
  if (formats) {
    for (const fmt of elements(formats, "numFmt")) {
      const code =
        fmt.getAttribute("formatCode")?.replace(/"[^"]*"/g, "") ?? "";
      if (/y+/i.test(code) && /d+/i.test(code))
        dateFormats.add(Number(fmt.getAttribute("numFmtId")));
    }
  }
  const cellFormats = formats && elements(formats, "cellXfs")[0];
  const isDate = cellFormats
    ? elements(cellFormats, "xf").map((xf) =>
        dateFormats.has(Number(xf.getAttribute("numFmtId"))),
      )
    : [];
  return (cell: Element, value: string) => {
    if (cell.getAttribute("t") === "d") return value.split("T")[0];
    if (!isDate[Number(cell.getAttribute("s"))]) return value;
    const serial = Math.floor(Number(value));
    if (
      !value ||
      !Number.isFinite(serial) ||
      serial < (use1904 ? 0 : 61) ||
      serial > 2_950_000
    )
      return "";
    return new Date(origin + serial * 86_400_000).toISOString().slice(0, 10);
  };
}

export async function readOffice(
  file: File,
  word: boolean,
): Promise<EvidenceText> {
  const { unzipSync } = await import("fflate");
  const files = new Uint8Array(await file.arrayBuffer());
  let entries = 0;
  let bytes = 0;
  const selected = word
    ? /^word\/document\.xml$/
    : /^xl\/(?:sharedStrings|styles|workbook|worksheets\/sheet\d+)\.xml$/;
  const archive = unzipSync(files, {
    filter({ name, size, originalSize }) {
      if (++entries > 2000) throw new Error("Too many entries");
      if (!selected.test(name)) return false;
      bytes += Math.max(size, originalSize);
      if (bytes > 5_000_000)
        throw new Error("Document too large to parse locally");
      return true;
    },
  });
  const lines: SourceLine[] = [];
  if (word) {
    const doc = xml(archive["word/document.xml"]);
    elements(doc, "p").forEach((p, index) => {
      const text = inlineText(p).trim();
      if (text) lines.push({ text, source: `Paragraph ${index + 1}` });
    });
    return { lines };
  }

  const shared = archive["xl/sharedStrings.xml"];
  const strings = shared ? elements(xml(shared), "si").map(inlineText) : [];
  const formatCell = dateReader(archive);
  let formulas = false;
  for (const [path, data] of Object.entries(archive)) {
    const sheet = path.match(/sheet(\d+)\.xml$/)?.[1];
    if (!sheet) continue;
    const addRow = tableReader(lines);
    const rows = elements(xml(data), "row");
    for (const [index, row] of rows.entries()) {
      if (lines.length >= 10000) throw new Error("Too many rows");
      const cells: string[] = [];
      for (const cell of elements(row, "c")) {
        const col = column(cell, cells.length);
        if (col >= 512) throw new Error("Too many columns");
        if (elements(cell, "f").length) formulas = true;
        const value = elements(cell, "v")[0]?.textContent ?? "";
        switch (cell.getAttribute("t")) {
          case "s":
            cells[col] = /^\d+$/.test(value)
              ? (strings[Number(value)] ?? "")
              : "";
            break;
          case "inlineStr":
            cells[col] = inlineText(cell);
            break;
          case "e":
          case "b":
            cells[col] = "";
            break;
          default:
            cells[col] = formatCell(cell, value);
        }
      }
      const number = Number(row.getAttribute("r")) || index + 1;
      addRow(cells, `Sheet ${sheet}, row ${number}`);
    }
  }
  return {
    lines,
    note: formulas
      ? "Used saved spreadsheet values. Verify formulas and totals in the original file."
      : undefined,
  };
}

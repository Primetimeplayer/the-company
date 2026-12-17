import type { PDFPageProxy } from "pdfjs-dist";

export interface SourceLine {
  source: string;
  text: string;
}

export interface EvidenceText {
  lines: SourceLine[];
  note?: string;
  ocr?: boolean;
}

const maxText = 500_000;
const maxPages = 30;
const maxScans = 3;

function splitLines(text: string, source?: string): SourceLine[] {
  const lines: SourceLine[] = [];
  text.split(/\r\n?|\n/).forEach((value, i) => {
    const text = value.trim();
    if (text) lines.push({ text, source: source ?? `Line ${i + 1}` });
    if (lines.length > 20000) throw new Error("Too many lines");
  });
  return lines;
}

function surface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Missing 2D context");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  return context;
}

// All three worker paths must be local. No user-supplied path or URL is ever
// passed to a fetch or worker loader, only an already decoded canvas.
async function recognise(
  canvas: HTMLCanvasElement,
  source: string,
): Promise<EvidenceText> {
  const { createWorker, OEM } = await import("tesseract.js");
  const started = createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: "/reader/worker.min.js",
    corePath: "/reader",
    langPath: "/reader",
    workerBlobURL: false,
    errorHandler: () => {
      /* handled by the recognition promise or timeout */
    },
  });
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("OCR timed out")), 30000);
  });
  try {
    const worker = await Promise.race([started, timeout]);
    const { data } = await Promise.race([worker.recognize(canvas), timeout]);
    // Avoid fabricating numbers from incidental marks on site photographs.
    const lines = data.confidence >= 50 ? splitLines(data.text, source) : [];
    return {
      lines,
      ocr: true,
      note: lines.length
        ? "Read with on-device OCR. Check the original for misread letters and digits."
        : "No clear text found. Check the original and enter the details yourself.",
    };
  } finally {
    clearTimeout(timer!);
    // Also terminate a worker that finishes loading after the timeout.
    void started.then((worker) => worker.terminate()).catch(() => undefined);
    canvas.width = canvas.height = 0;
  }
}

async function imageText(file: File) {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 2300 / Math.max(bitmap.width, bitmap.height));
    const context = surface(bitmap.width * scale, bitmap.height * scale);
    context.drawImage(
      bitmap,
      0,
      0,
      context.canvas.width,
      context.canvas.height,
    );
    return recognise(context.canvas, "Image · OCR");
  } finally {
    bitmap.close();
  }
}

async function scan(page: PDFPageProxy) {
  const size = page.getViewport({ scale: 1 });
  const scale = Math.min(2.5, 2300 / Math.max(size.width, size.height));
  const viewport = page.getViewport({ scale });
  const context = surface(viewport.width, viewport.height);
  await page.render({ canvasContext: context, viewport }).promise;
  return recognise(context.canvas, `Page ${page.pageNumber} · OCR`);
}

async function pdfText(file: File): Promise<EvidenceText> {
  const pdf = await import("pdfjs-dist");
  if (typeof window !== "undefined")
    pdf.GlobalWorkerOptions.workerSrc = "/reader/pdf.worker.min.mjs";
  const task = pdf.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    useWorkerFetch: false,
    maxImageSize: 24_000_000,
  });
  const lines: SourceLine[] = [];
  const notes = new Set<string>();
  let scans = 0;
  let length = 0;
  try {
    const document = await task.promise;
    if (document.numPages > maxPages)
      notes.add(`Read only the first ${maxPages} pages.`);
    for (let i = 1; i <= Math.min(document.numPages, maxPages); i++) {
      const page = await document.getPage(i);
      try {
        const { items } = await page.getTextContent();
        const text = items
          .map((item) =>
            "str" in item ? item.str + (item.hasEOL ? "\n" : "") : "",
          )
          .join("");
        length += text.length;
        if (length > maxText) {
          notes.add(
            `Stopped before page ${i} due to the size of the document.`,
          );
          break;
        }
        if (text.trim()) {
          lines.push(...splitLines(text, `Page ${i}`));
        } else if (scans < maxScans) {
          scans++;
          const scanned = await scan(page);
          lines.push(...scanned.lines);
          if (scanned.note) notes.add(scanned.note);
        } else {
          notes.add(
            `Read up to ${maxScans} scanned pages. Check the remaining pages manually.`,
          );
        }
      } catch {
        notes.add(`Could not read page ${i}. Check the original.`);
      } finally {
        page.cleanup();
      }
    }
  } finally {
    await task.destroy();
  }
  return { lines, note: [...notes].join(" ") || undefined, ocr: scans > 0 };
}

export function isImage(file: File) {
  return (
    /\.(?:png|jpe?g|webp)$/i.test(file.name) ||
    /^image\/(?:png|jpeg|webp)$/.test(file.type)
  );
}

export async function readEvidence(file: File): Promise<EvidenceText> {
  if (!file.size || file.size > 25_000_000) {
    return {
      lines: [],
      note: "The file is empty or over 25 MB. Review it manually.",
    };
  }
  if (/\.pdf$/i.test(file.name) || file.type === "application/pdf")
    return pdfText(file);
  if (/\.(?:xlsx|docx)$/i.test(file.name)) {
    const { readOffice } = await import("./extract-tables");
    return readOffice(file, /\.docx$/i.test(file.name));
  }
  if (isImage(file)) return imageText(file);
  const csv = /\.(?:csv|tsv)$/i.test(file.name) || file.type === "text/csv";
  if (csv || /\.txt$/i.test(file.name) || file.type === "text/plain") {
    if (file.size > maxText)
      return { lines: [], note: "Text files over 500 KB need manual review." };
    const text = new TextDecoder("utf-8", { fatal: true }).decode(
      await file.arrayBuffer(),
    );
    if (text.includes("\0")) throw new Error("Invalid text");
    if (csv) return (await import("./extract-tables")).readCsv(text);
    return { lines: splitLines(text) };
  }
  return {
    lines: [],
    note: "This format needs manual review. Enter the details from the original.",
  };
}

import { copyFile, mkdir } from "node:fs/promises";
import { basename } from "node:path";

// All OCR models, WebAssembly and workers are served from this origin on demand.
const sources = [
  "pdfjs-dist/build/pdf.worker.min.mjs",
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
];
await mkdir("public/reader", { recursive: true });
await Promise.all(
  sources.map((source) =>
    copyFile("node_modules/" + source, "public/reader/" + basename(source)),
  ),
);

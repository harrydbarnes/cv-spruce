// Vite serves the pinned parsers and PDF worker from this release.
export async function loadPdfJs() {
  const [pdf, worker] = await Promise.all([
    import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  window.pdfjsLib = pdf;
}

export async function loadMammoth() {
  window.mammoth = (await import("mammoth/mammoth.browser.min.js")).default;
}

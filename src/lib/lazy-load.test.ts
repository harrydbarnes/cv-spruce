import { expect, it, vi } from "vitest";
import { loadPdfJs, loadMammoth } from "./lazy-load";
vi.mock("pdfjs-dist", () => ({ GlobalWorkerOptions: {} }));
vi.mock("mammoth/mammoth.browser.min.js", () => ({ default: { extractRawText: vi.fn() } }));
it("uses local document readers without inserting third-party scripts", async () => {
  const count = document.scripts.length;
  await Promise.all([loadPdfJs(), loadMammoth()]);
  expect(new URL(window.pdfjsLib.GlobalWorkerOptions.workerSrc, location.href).origin).toBe(location.origin);
  expect(window.mammoth.extractRawText).toBeTypeOf("function");
  expect(document.scripts.length).toBe(count);
});

/* Utility functions for extracting text from uploaded files.
 * Uses pdf.js and mammoth.js bundled locally (available on window).
 * All processing happens client-side in the browser.
 */

import { loadPdfJs, loadMammoth } from "./lazy-load";

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    pdfjsLib: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mammoth: any;
  }
}

/** Extract text from a PDF file using pdf.js */
async function extractFromPdf(file: File): Promise<string> {
  await loadPdfJs();
  const pdfjsLib = window.pdfjsLib;
  if (!pdfjsLib) {
    throw new Error("PDF.js library failed to load.");
  }

  const arrayBuffer = await file.arrayBuffer();
  if (new TextDecoder().decode(arrayBuffer.slice(0, 5)) !== "%PDF-") {
    throw new Error("Invalid PDF. Export the document as a PDF and try again.");
  }
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer, isEvalSupported: false }).promise;
  try {
    if (pdf.numPages > 50) throw new Error("Please use a PDF of 50 pages or fewer.");
    const pages: string[] = [];

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const text = content.items
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((item: any) => item.str)
        .join(" ");
      pages.push(text);
    }

    return pages.join("\n\n");
  } finally {
    await pdf.destroy?.();
  }
}

/** Extract text from a DOCX file using mammoth.js */
async function extractFromDocx(file: File): Promise<string> {
  await loadMammoth();
  const mammoth = window.mammoth;
  if (!mammoth) {
    throw new Error("Mammoth.js library failed to load.");
  }

  const arrayBuffer = await file.arrayBuffer();
  if (new DataView(arrayBuffer).byteLength < 4 || new DataView(arrayBuffer).getUint32(0) !== 0x504b0304) {
    throw new Error("Invalid DOCX. Save as a Word document and try again.");
  }
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value;
}

/** Extract text from a plain text file */
async function extractFromTxt(file: File): Promise<string> {
  const text = await file.text();
  if (text.includes("\0")) throw new Error("Please use a plain UTF-8 text file.");
  return text;
}

/** Extract text from a file based on its extension */
export async function extractTextFromFile(file: File): Promise<string> {
  if (!file.size || file.size > 5 * 1024 * 1024) {
    throw new Error("Choose a non-empty document up to 5 MB.");
  }
  const name = file.name.toLowerCase();

  if (name.endsWith(".pdf")) {
    return extractFromPdf(file);
  } else if (name.endsWith(".docx")) {
    return extractFromDocx(file);
  } else if (name.endsWith(".txt")) {
    return extractFromTxt(file);
  }

  throw new Error(
    `Unsupported file type: "${file.name}". Please upload a .pdf, .docx, or .txt file.`
  );
}

/**
 * Helper to check if a sequence of 4 octets constitutes a private IPv4 address.
 * Covers: 10.x.x.x, 172.16.x.x - 172.31.x.x, 192.168.x.x, 127.x.x.x, 169.254.x.x
 */
function isPrivateIpParts(parts: number[]): boolean {
  if (parts.length !== 4) return false;
  const [a, b] = parts;

  // 10.0.0.0/8
  if (a === 10) return true;
  // 172.16.0.0/12
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.168.0.0/16
  if (a === 192 && b === 168) return true;
  // 127.0.0.0/8 (Loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (Link-Local)
  if (a === 169 && b === 254) return true;
  // 0.0.0.0/8 (Current network - often resolves to localhost)
  if (a === 0) return true;

  return false;
}

/** Fetch text content from a URL from supported public boards */
export async function extractTextFromUrl(url: string): Promise<string> {
  if (!url.trim()) {
    throw new Error("Please enter a valid URL.");
  }

  // Validate the URL format and protocol
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error("The URL you entered is not valid. Please check and try again.");
  }

  // STRICT SECURITY CHECK: Protocol must be http or https
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error(
      `Invalid URL protocol: "${parsedUrl.protocol}". Only HTTP and HTTPS are allowed.`
    );
  }

  // STRICT SECURITY CHECK: Block loopback/local addresses to prevent SSRF during import
  const hostname = parsedUrl.hostname.toLowerCase();

  // 1. Explicit blocks for localhost variants
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname === "127.0.0.1" ||
    hostname === "0.0.0.0" ||
    hostname === "[::1]" ||
    hostname === "[::]"
  ) {
    throw new Error("Access to local network resources is not allowed.");
  }

  // 2. IPv6 Unique Local Addresses (fc00::/7)
  // Covers fc00:: and fd00:: (ipv6 addresses in URLs are wrapped in [])
  const isUniqueLocalIpv6 = /^\[f[cd][0-9a-f]{2}:/i.test(hostname);
  if (isUniqueLocalIpv6) {
     throw new Error("Access to local network resources is not allowed.");
  }

  // 3. Strict IPv4 Check (Strict regex for full IP match)
  const isIpV4Strict = /^(\d{1,3}\.){3}\d{1,3}$/.test(hostname);
  if (isIpV4Strict) {
     const parts = hostname.split('.').map(Number);
     if (isPrivateIpParts(parts)) {
       throw new Error("Access to local network resources is not allowed.");
     }
  }

  // 4. Check for embedded Private IPs in hostname labels (Defense against DNS Rebinding e.g. 10.0.0.1.nip.io)
  // Split hostname by dots and check any sequence of 4 numeric labels
  const labels = hostname.split('.');
  const isNumeric = (s: string) => /^\d+$/.test(s);

  for (let i = 0; i <= labels.length - 4; i++) {
    const slice = labels.slice(i, i + 4);
    if (slice.every(isNumeric)) {
       const parts = slice.map(Number);
       // Verify parts are valid octets (0-255) before checking private ranges
       // This prevents false positives on large numbers, though domains rarely have >255 in numeric labels anyway
       if (parts.every(p => p >= 0 && p <= 255)) {
         if (isPrivateIpParts(parts)) {
           throw new Error("Access to local network resources is not allowed (Detected private IP pattern in hostname).");
         }
       }
    }
  }

  if (parsedUrl.username || parsedUrl.password || parsedUrl.port ||
      Array.from(parsedUrl.searchParams.keys()).some(k => /^(token|access_token|key|signature|auth|password)$/i.test(k))) {
    throw new Error("Use a public job link without credentials, or paste the description.");
  }
  const parts = parsedUrl.pathname.split("/").filter(Boolean);
  const [org, id] = parts;
  const host = parsedUrl.hostname;
  const valid = (v: string) => !!v && /^[a-z0-9_-]+$/i.test(v);
  let endpoint: string;
  let kind: "greenhouse" | "lever" | "ashby";
  if (["boards.greenhouse.io", "job-boards.greenhouse.io"].includes(host) &&
      valid(org) && id === "jobs" && /^\d+$/.test(parts[2])) {
    kind = "greenhouse";
    endpoint = "https://boards-api.greenhouse.io/v1/boards/" + org + "/jobs/" + parts[2];
  } else if (host === "jobs.lever.co" && valid(org) && valid(id)) {
    kind = "lever";
    endpoint = "https://api.lever.co/v0/postings/" + org + "/" + id + "?mode=json";
  } else if (host === "jobs.ashbyhq.com" && valid(org) && valid(id)) {
    kind = "ashby";
    endpoint = "https://api.ashbyhq.com/posting-api/job-board/" + org;
  } else {
    throw new Error("Direct import supports Greenhouse, Lever and Ashby job links. Paste the job description for other sites.");
  }

  try {
    const response = await fetch(endpoint, {
      credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
      cache: "no-store", signal: AbortSignal.timeout?.(15000),
    });
    if (!response.ok) throw new Error();
    const data = await response.json();
    const job = kind === "ashby" ? data.jobs.find((row: { jobUrl: string }) =>
      typeof row.jobUrl === "string" && new URL(row.jobUrl).pathname.split("/")[2] === id) : data;
    const raw = kind === "greenhouse" ? job.content : kind === "ashby" ? job.descriptionPlain :
      [job.descriptionPlain, ...(job.lists ?? []).map((list: { content: string }) => list.content), job.additionalPlain].filter(Boolean).join("\n");
    if (typeof raw !== "string" || !raw.trim()) throw new Error();
    const normalized = raw.replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/<\/(p|li|div|h[1-6])>|<br\s*\/?>/gi, "\n");
    const docWithParseHtml = Document as typeof Document & {
      parseHTML?: (html: string) => Document;
    };
    const parsed = typeof docWithParseHtml.parseHTML === "function"
      ? docWithParseHtml.parseHTML(normalized)
      : new DOMParser().parseFromString(normalized, "text/html");
    parsed.querySelectorAll("script,style").forEach((el) => el.remove());
    const text = parsed.body.textContent?.trim();
    if (!text) throw new Error();
    return [job.title || job.text, job.publishedAt && "Published: " + job.publishedAt, text].filter(Boolean).join("\n\n");
  } catch {
    throw new Error("The job board could not provide this listing. Paste its description instead.");
  }
}

"use client";
/**
 * Browser-side lecture extraction. Files never leave the device during extraction.
 * PDF  — pdf.js text items + font names (bold) + fill colours from the operator list; image-heavy pages are rendered for on-device English OCR.
 * PPTX — DrawingML runs (bold, underline, colour, highlight) per slide.
 * DOCX — WordprocessingML runs (bold, underline, colour, highlight), split at page breaks.
 * Images — one page each, then passed through on-device English OCR when supported.
 */
import type { Extraction } from "../schema/lecture";

export type Emph = { text: string; kinds: string[]; color?: string | null; size?: number };
export type XPage = { n: number; text: string; emphasis: Emph[]; imageCount: number; needsReview: boolean; reviewReason?: string | null };
export type XResult = Extraction & { images?: Record<string, string> };
export type Progress = (done: number, total: number, label: string) => void;

/** OCR image-heavy PDF/image pages locally in the browser; no image is sent to the server. */
export async function recognizeImagePages(result: XResult, onProgress: Progress = () => {}): Promise<XResult> {
  const candidates = result.pages.filter((p) => p.needsReview && result.images?.[String(p.n)]);
  if (!candidates.length) return result;
  const { createWorker } = await import("tesseract.js");
  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  const recognized = new Map<number, { text: string; confidence: number }>();
  try {
    worker = await createWorker("eng", undefined, { logger: (m) => {
      const current = candidates[Math.min(candidates.length - 1, Math.floor(m.progress * candidates.length))];
      onProgress(Math.max(0, Math.floor(m.progress * candidates.length)), candidates.length, `Recognizing text on page ${current?.n ?? "…"} (${Math.round(m.progress * 100)}%)`);
    } });
    for (const [i, page] of candidates.entries()) {
      onProgress(i, candidates.length, `Recognizing text on page ${page.n}`);
      const recognizedPage = await worker.recognize(resultImage(result, page.n));
      recognized.set(page.n, { text: recognizedPage.data.text.trim(), confidence: recognizedPage.data.confidence });
    }
  } catch {
    // Keep the page marked for review if the browser cannot load/run the OCR engine.
  } finally {
    await worker?.terminate().catch(() => undefined);
  }
  const pages = result.pages.map((p) => {
    if (!p.needsReview || !result.images?.[String(p.n)]) return p;
    const ocr = recognized.get(p.n);
    if (!ocr || ocr.text.replace(/\s/g, "").length < 20 || ocr.confidence < 35) return { ...p, needsReview: true, reviewReason: "On-device English OCR could not reliably read this page. Review it against the original slide." };
    return { ...p, text: [p.text, ocr.text].filter(Boolean).join("\n"), needsReview: false, reviewReason: "" };
  });
  return { ...result, pages };
}

function resultImage(result: XResult, page: number): string {
  return result.images?.[String(page)] ?? "";
}

// The file is parsed locally; only extracted text is sent to the server. Keep
// this generous enough for full lecture decks while staying within browser limits.
export const MAX_MB = 200;
const ACCEPT = { pdf: "PDF", pptx: "PowerPoint", docx: "Word", png: "image", jpg: "image", jpeg: "image", webp: "image" } as const;
export class ExtractError extends Error {}

async function sha256(buf: ArrayBuffer) {
  const h = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function detectKind(file: File, head: Uint8Array): keyof typeof ACCEPT {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (ext === "ppt" || ext === "doc") throw new ExtractError(`"${file.name}" is an old Office format (.${ext}). Please save it as .${ext}x or PDF and upload again.`);
  if (!(ext in ACCEPT)) throw new ExtractError(`"${file.name}" is not a supported file type. Upload PDF, PowerPoint (.pptx), Word (.docx) or images (PNG/JPG/WebP).`);
  const sig = String.fromCharCode(...head.slice(0, 4));
  if (ext === "pdf" && !sig.startsWith("%PDF")) throw new ExtractError(`"${file.name}" does not look like a valid PDF (the file may be corrupted or renamed).`);
  if ((ext === "pptx" || ext === "docx") && !(head[0] === 0x50 && head[1] === 0x4b)) throw new ExtractError(`"${file.name}" is not a valid ${ACCEPT[ext]} file (corrupted or renamed).`);
  if ((ext === "png" && head[0] !== 0x89) || ((ext === "jpg" || ext === "jpeg") && head[0] !== 0xff)) throw new ExtractError(`"${file.name}" is not a valid image file.`);
  return ext as keyof typeof ACCEPT;
}

const pushEmph = (arr: Emph[], text: string, kinds: string[], color?: string | null, size?: number) => {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length >= 2 && kinds.length) arr.push({ text: t, kinds, color: color ?? null, size });
};
const isColored = (hex?: string | null) => {
  if (!hex || !/^#?[0-9a-f]{6}$/i.test(hex)) return false;
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return Math.max(r, g, b) - Math.min(r, g, b) > 60 && Math.max(r, g, b) > 70;
};

/** Join adjacent emphasized text runs into meaningful phrases (e.g. "Amino" + "acid pool"). */
function groupEmphasis(text: string, runs: Emph[]) {
  const out: Emph[] = [];
  let previousEnd = -1;
  for (const run of runs) {
    const at = text.indexOf(run.text, Math.max(0, previousEnd));
    const prev = out[out.length - 1];
    const gap = prev && previousEnd >= 0 ? text.slice(previousEnd, at < 0 ? previousEnd : at) : "";
    if (prev && at >= previousEnd && gap.length <= 3 && /^[\s–-]*$/.test(gap) && !/[\n.!?;:]/.test(gap) && `${prev.text}${gap}${run.text}`.length <= 100) {
      prev.text += `${gap}${run.text}`;
      prev.kinds = [...new Set([...prev.kinds, ...run.kinds])];
      if (!prev.color && run.color) prev.color = run.color;
      previousEnd = at + run.text.length;
    } else {
      out.push({ ...run });
      if (at >= 0) previousEnd = at + run.text.length;
    }
  }
  return out;
}

/* ------------------------------------ PDF ------------------------------------ */
async function extractPdf(buf: ArrayBuffer, onProgress: Progress): Promise<{ pages: XPage[]; images: Record<string, string> }> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
  } catch (e) {
    const name = (e as Error).name;
    if (name === "PasswordException") throw new ExtractError("This PDF is password-protected. Remove the password and upload again.");
    throw new ExtractError("This PDF could not be opened — it may be corrupted.");
  }
  const pages: XPage[] = [];
  const images: Record<string, string> = {};
  const OPS = pdfjs.OPS;
  for (let n = 1; n <= doc.numPages; n++) {
    onProgress(n - 1, doc.numPages, `Reading page ${n} of ${doc.numPages}`);
    const page = await doc.getPage(n);
    const ops = await page.getOperatorList();
    const tc = await page.getTextContent();
    // fill colour active at each text-show operation
    const colors: (string | null)[] = [];
    let fill: string | null = null;
    let imageCount = 0;
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i];
      if (fn === OPS.setFillRGBColor) {
        const a = ops.argsArray[i];
        fill = typeof a?.[0] === "string" ? a[0] : Array.isArray(a) && a.length >= 3 ? "#" + a.slice(0, 3).map((v: number) => Math.round(v * (v <= 1 ? 255 : 1)).toString(16).padStart(2, "0")).join("") : null;
      } else if (fn === OPS.setFillGray) fill = null;
      else if (fn === OPS.showText || fn === OPS.showSpacedText) colors.push(fill);
      else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageMaskXObject) imageCount++;
    }
    const items = tc.items.filter((it): it is (typeof tc.items)[number] & { str: string; fontName: string; transform: number[]; hasEOL?: boolean } => "str" in it);
    const colorAligned = Math.abs(colors.length - items.filter((x) => x.str.trim()).length) <= Math.max(2, items.length * 0.15);
    let text = "";
    const emphasis: Emph[] = [];
    let ci = 0;
    for (const it of items) {
      text += it.str + (it.hasEOL ? "\n" : "");
      if (!it.str.trim()) continue;
      let fontName = "";
      try {
        const f = page.commonObjs.get(it.fontName) as { name?: string; bold?: boolean } | undefined;
        fontName = `${f?.name ?? ""}${f?.bold ? " Bold" : ""}`;
      } catch {
        fontName = it.fontName;
      }
      const kinds: string[] = [];
      if (/bold|black|heavy|semibold/i.test(fontName)) kinds.push("bold");
      const c = colorAligned ? colors[ci] : null;
      if (isColored(c)) kinds.push("color");
      ci++;
      pushEmph(emphasis, it.str, kinds, isColored(c) ? c : null, Math.round(Math.abs(it.transform[0]) * 10) / 10);
    }
    text = text.replace(/[ \t]+\n/g, "\n").trim();
    const needsReview = text.length < 80 && imageCount > 0;
    if (needsReview && Object.keys(images).length < 30) {
      const vp = page.getViewport({ scale: 1.3 });
      const canvas = document.createElement("canvas");
      canvas.width = vp.width;
      canvas.height = vp.height;
      await page.render({ canvasContext: canvas.getContext("2d")!, viewport: vp }).promise;
      images[String(n)] = canvas.toDataURL("image/jpeg", 0.72);
    }
    pages.push({ n, text, emphasis, imageCount, needsReview, reviewReason: needsReview ? "Mostly image content — on-device English OCR will be attempted; review the page if it remains unreadable." : null });
    page.cleanup();
  }
  await doc.destroy();
  return { pages, images };
}

/* ------------------------------------ PPTX ----------------------------------- */
async function extractPptx(buf: ArrayBuffer, onProgress: Progress): Promise<{ pages: XPage[] }> {
  const JSZip = (await import("jszip")).default;
  let zip;
  try {
    zip = await JSZip.loadAsync(buf);
  } catch {
    throw new ExtractError("This PowerPoint file could not be opened — it may be corrupted.");
  }
  const slides = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f)).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  if (!slides.length) throw new ExtractError("No slides were found in this PowerPoint file.");
  const pages: XPage[] = [];
  for (const [i, f] of slides.entries()) {
    onProgress(i, slides.length, `Reading slide ${i + 1} of ${slides.length}`);
    const xml = new DOMParser().parseFromString(await zip.file(f)!.async("string"), "application/xml");
    const emphasis: Emph[] = [];
    const lines: string[] = [];
    for (const p of Array.from(xml.getElementsByTagName("a:p"))) {
      let line = "";
      for (const r of Array.from(p.getElementsByTagName("a:r"))) {
        const t = r.getElementsByTagName("a:t")[0]?.textContent ?? "";
        line += t;
        const pr = r.getElementsByTagName("a:rPr")[0];
        const kinds: string[] = [];
        let color: string | null = null;
        if (pr?.getAttribute("b") === "1") kinds.push("bold");
        const u = pr?.getAttribute("u");
        if (u && u !== "none") kinds.push("underline");
        const clr = pr?.getElementsByTagName("a:srgbClr")[0]?.getAttribute("val");
        if (pr?.getElementsByTagName("a:highlight").length) kinds.push("highlight");
        if (clr && isColored("#" + clr)) {
          kinds.push("color");
          color = "#" + clr.toLowerCase();
        }
        pushEmph(emphasis, t, kinds, color, pr?.getAttribute("sz") ? Number(pr.getAttribute("sz")) / 100 : undefined);
      }
      if (line.trim()) lines.push(line.trim());
    }
    const imageCount = xml.getElementsByTagName("p:pic").length;
    const text = lines.join("\n");
    const needsReview = text.length < 80 && imageCount > 0;
    pages.push({ n: i + 1, text, emphasis, imageCount, needsReview, reviewReason: needsReview ? "This PowerPoint slide relies heavily on images and is not OCR-supported in this format; review the source slide." : null });
  }
  return { pages };
}

/* ------------------------------------ DOCX ----------------------------------- */
async function extractDocx(buf: ArrayBuffer, onProgress: Progress): Promise<{ pages: XPage[] }> {
  const JSZip = (await import("jszip")).default;
  let zip;
  try {
    zip = await JSZip.loadAsync(buf);
  } catch {
    throw new ExtractError("This Word file could not be opened — it may be corrupted.");
  }
  const file = zip.file("word/document.xml");
  if (!file) throw new ExtractError("This Word file has no document body.");
  onProgress(0, 1, "Reading document");
  const xml = new DOMParser().parseFromString(await file.async("string"), "application/xml");
  const pages: XPage[] = [];
  let cur: XPage = { n: 1, text: "", emphasis: [], imageCount: 0, needsReview: false };
  const flush = () => {
    const text = cur.text.trim();
    const needsReview = cur.imageCount > 0 && text.length < 80;
    if (text || cur.imageCount) pages.push({ ...cur, text, needsReview, reviewReason: needsReview ? "This Word page relies heavily on images and cannot be OCR-read in this file format; check it against the original." : null });
    cur = { n: pages.length + 1, text: "", emphasis: [], imageCount: 0, needsReview: false };
  };
  for (const p of Array.from(xml.getElementsByTagName("w:p"))) {
    let line = "";
    for (const r of Array.from(p.getElementsByTagName("w:r"))) {
      if (r.getElementsByTagName("w:br")[0]?.getAttribute("w:type") === "page" || r.getElementsByTagName("w:lastRenderedPageBreak").length) flush();
      const t = Array.from(r.getElementsByTagName("w:t")).map((x) => x.textContent).join("");
      line += t;
      const pr = r.getElementsByTagName("w:rPr")[0];
      const kinds: string[] = [];
      let color: string | null = null;
      const b = pr?.getElementsByTagName("w:b")[0];
      if (b && b.getAttribute("w:val") !== "0" && b.getAttribute("w:val") !== "false") kinds.push("bold");
      const u = pr?.getElementsByTagName("w:u")[0]?.getAttribute("w:val");
      if (u && u !== "none") kinds.push("underline");
      if (pr?.getElementsByTagName("w:highlight").length) kinds.push("highlight");
      const c = pr?.getElementsByTagName("w:color")[0]?.getAttribute("w:val");
      if (c && isColored("#" + c)) {
        kinds.push("color");
        color = "#" + c.toLowerCase();
      }
      pushEmph(cur.emphasis, t, kinds, color);
      cur.imageCount += r.getElementsByTagName("w:drawing").length;
    }
    if (line.trim()) cur.text += line.trim() + "\n";
    if (cur.text.length > 2200) flush();
  }
  flush();
  if (!pages.length) throw new ExtractError("No text was found in this Word document.");
  return { pages: pages.map((p, i) => ({ ...p, n: i + 1 })) };
}

/* ----------------------------------- images ---------------------------------- */
async function extractImage(file: File): Promise<{ pages: XPage[]; images: Record<string, string> }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return {
      pages: [{ n: 1, text: "", emphasis: [], imageCount: 1, needsReview: true, reviewReason: "On-device English OCR will be attempted; compare this image with its extracted text." }],
      images: { "1": canvas.toDataURL("image/jpeg", 0.8) },
    };
  } catch {
    throw new ExtractError(`"${file.name}" could not be decoded as an image.`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function extractFile(file: File, onProgress: Progress = () => {}): Promise<XResult> {
  if (file.size === 0) throw new ExtractError(`"${file.name}" is empty.`);
  if (file.size > MAX_MB * 1e6) throw new ExtractError(`"${file.name}" is larger than ${MAX_MB} MB.`);
  const buf = await file.arrayBuffer();
  const kind = detectKind(file, new Uint8Array(buf.slice(0, 8)));
  const fileHash = await sha256(buf);
  let out: { pages: XPage[]; images?: Record<string, string> };
  if (kind === "pdf") out = await extractPdf(buf, onProgress);
  else if (kind === "pptx") out = await extractPptx(buf, onProgress);
  else if (kind === "docx") out = await extractDocx(buf, onProgress);
  else out = await extractImage(file);
  onProgress(1, 1, "Done");
  return { lectureId: "pending", sourceFile: file.name, fileHash, pageCount: out.pages.length, extractor: `browser-${kind}-v1`, pages: out.pages.map((p) => ({ ...p, emphasis: groupEmphasis(p.text, p.emphasis), reviewReason: p.reviewReason ?? null })), images: out.images };
}

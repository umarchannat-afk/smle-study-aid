#!/usr/bin/env python3
"""Developer tool: extract a lecture PDF into the app's extraction format.

Used to prepare pre-generated demonstration lectures. The in-app uploader does the
same job in the browser with pdf.js (src/lib/extract/pdf.ts); this script uses
PyMuPDF because it exposes font flags, colours and vector drawings reliably.

Usage: python3 scripts/extract_pdf.py <pdf> <lecture-id> [--images]
Writes content/extracted/<lecture-id>.json and (with --images)
public/lecture-assets/<lecture-id>/p-XX.jpg slide previews.
"""
import hashlib, json, os, sys

import fitz  # PyMuPDF

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def hexcolor(c: int) -> str:
    return "#%06x" % c


def is_colored(c: int) -> bool:
    r, g, b = (c >> 16) & 255, (c >> 8) & 255, c & 255
    mx, mn = max(r, g, b), min(r, g, b)
    # ignore black/grey/white text; keep saturated colours
    return (mx - mn) > 60 and mx > 70


def underline_rects(page):
    rects = []
    for d in page.get_drawings():
        for item in d.get("items", []):
            if item[0] == "l":
                p1, p2 = item[1], item[2]
                if abs(p1.y - p2.y) < 1.2 and abs(p1.x - p2.x) > 8:
                    rects.append(fitz.Rect(min(p1.x, p2.x), p1.y - 1, max(p1.x, p2.x), p1.y + 1))
            elif item[0] == "re" and d.get("fill") is not None:
                r = item[1]
                if r.height < 2.2 and r.width > 8:
                    rects.append(r)
    return rects


def highlight_rects(page):
    out = []
    for a in page.annots() or []:
        if a.type[0] == fitz.PDF_ANNOT_HIGHLIGHT:
            out.append(a.rect)
    for d in page.get_drawings():
        fill = d.get("fill")
        if fill and d.get("rect") is not None:
            r = d["rect"]
            # small filled boxes in yellow/green tones behind text = highlighter
            rr, gg, bb = fill[:3]
            if 4 < r.height < 40 and r.width < page.rect.width * 0.9 and rr > 0.85 and gg > 0.75 and bb < 0.55:
                out.append(r)
    return out


def main():
    pdf, lid = sys.argv[1], sys.argv[2]
    want_images = "--images" in sys.argv
    data = open(pdf, "rb").read()
    doc = fitz.open(stream=data, filetype="pdf")
    pages = []
    img_dir = os.path.join(ROOT, "public", "lecture-assets", lid)
    if want_images:
        os.makedirs(img_dir, exist_ok=True)
    for i, page in enumerate(doc):
        n = i + 1
        ul = underline_rects(page)
        hl = highlight_rects(page)
        lines, emphasis = [], []
        d = page.get_text("dict")
        for block in d["blocks"]:
            if block.get("type") != 0:
                continue
            for line in block["lines"]:
                txt = "".join(s["text"] for s in line["spans"]).strip()
                if txt:
                    lines.append(txt)
                for s in line["spans"]:
                    t = s["text"].strip()
                    if len(t) < 2:
                        continue
                    kinds = []
                    font = s.get("font", "")
                    if (s["flags"] & 16) or "Bold" in font or "Black" in font or "Heavy" in font:
                        kinds.append("bold")
                    if is_colored(s["color"]):
                        kinds.append("color")
                    bb = fitz.Rect(s["bbox"])
                    below = fitz.Rect(bb.x0, bb.y1 - 3, bb.x1, bb.y1 + 3)
                    if any(below.intersects(r) and r.width > bb.width * 0.4 for r in ul):
                        kinds.append("underline")
                    if any(fitz.Rect(r).intersects(bb) for r in hl):
                        kinds.append("highlight")
                    if kinds:
                        emphasis.append({
                            "text": t,
                            "kinds": kinds,
                            "color": hexcolor(s["color"]) if "color" in kinds else None,
                            "size": round(s["size"], 1),
                        })
        text = "\n".join(lines)
        n_img = len(page.get_images())
        needs_review = len(text) < 25 and n_img > 0
        pages.append({
            "n": n,
            "text": text,
            "emphasis": emphasis,
            "imageCount": n_img,
            "needsReview": needs_review,
            "reviewReason": "Page is mostly image content; text could not be extracted (OCR/vision needed)." if needs_review else None,
        })
        if want_images:
            pix = page.get_pixmap(dpi=100)
            pix.save(os.path.join(img_dir, f"p-{n:02d}.jpg"), jpg_quality=62)
    out = {
        "lectureId": lid,
        "sourceFile": os.path.basename(pdf),
        "fileHash": hashlib.sha256(data).hexdigest(),
        "pageCount": doc.page_count,
        "extractor": "pymupdf-" + fitz.VersionBind,
        "pages": pages,
    }
    os.makedirs(os.path.join(ROOT, "content", "extracted"), exist_ok=True)
    with open(os.path.join(ROOT, "content", "extracted", f"{lid}.json"), "w") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    em = sum(len(p["emphasis"]) for p in pages)
    print(f"{lid}: {doc.page_count} pages, {em} emphasized spans, review={sum(p['needsReview'] for p in pages)}")


if __name__ == "__main__":
    main()

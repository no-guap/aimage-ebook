#!/usr/bin/env python3
"""AIMAGE print spreads -> reading-order WebP. Source PDFs stay outside the site."""
import argparse
import json
from pathlib import Path

import pymupdf as fitz
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]


def convert(interior, cover, first_inner="original-blank"):
    inside, jacket = fitz.open(interior), fitz.open(cover)
    leaves = []
    cover_page = jacket[0]
    trim = cover_page.trimbox & cover_page.rect
    mid = (trim.x0 + trim.x1) / 2
    front = fitz.Rect(mid, trim.y0, trim.x1, trim.y1)
    back = fitz.Rect(trim.x0, trim.y0, mid, trim.y1)
    leaves.append((cover_page, front, "앞표지", "cover", 1, "right"))
    # Add the actual cover outside the interior. Its first blank sheet can be
    # the inside front (contents starts right), or retained as numbered p1 right.
    if first_inner == "original-blank":
        leaves.append((None, front, "앞표지 안쪽", "blank", None, None))
    for n in range(len(inside)):
        page = inside[n]
        box = page.trimbox & page.rect
        if box.width / box.height > 1:
            center = (box.x0 + box.x1) / 2
            for side, rect in [("left", fitz.Rect(box.x0, box.y0, center, box.y1)),
                               ("right", fitz.Rect(center, box.y0, box.x1, box.y1))]:
                leaves.append((page, rect, "내지", "interior", n + 1, side))
        else:
            title = "앞표지 안쪽" if n == 0 and first_inner == "contents" else "내지 1 (빈 면)" if n == 0 else "크레딧"
            leaves.append((page, box, title, "blank" if n == 0 else "interior", n + 1, "single"))
    if first_inner == "original-blank":
        leaves.append((None, front, "뒤표지 안쪽", "blank", None, None))
    leaves.append((cover_page, back, "뒷표지", "cover", 1, "left"))
    records = []
    for folder in ["pages", "pages-hd"]:
        (ROOT / "assets" / folder).mkdir(parents=True, exist_ok=True)
    for i, (page, rect, title, kind, source, side) in enumerate(leaves):
        record = {"index": i, "label": title, "kind": kind,
                  "sourcePdfPage": source, "sourceSide": side,
                  "widthPt": round(rect.width, 3), "heightPt": round(rect.height, 3)}
        for folder, longedge, quality in [("pages", 1800, 89), ("pages-hd", 2800, 92)]:
            scale = longedge / max(rect.width, rect.height)
            if page:
                pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), clip=rect,
                                      colorspace=fitz.csRGB, alpha=False)
                im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
            else:
                im = Image.new("RGB", (round(rect.width * scale), round(rect.height * scale)), "white")
            relative = f"assets/{folder}/{i + 1:03}.webp"
            im.save(ROOT / relative, "WEBP", quality=quality, method=6)
            record["src" if folder == "pages" else "hd"] = relative
            if folder == "pages":
                record.update(width=im.width, height=im.height)
        records.append(record)
        print(f"{i + 1:02}/{len(leaves)} {title} / source {source} {side}", flush=True)
    result = {"title": "Photography and Camera", "date": "Dec. 2026", "brand": "AIMAGE",
              "ratio": round(front.width / front.height, 7), "total": len(records),
              "source": {"interiorPdfSheets": len(inside), "coverPdfSheets": len(jacket),
                         "trim": "PDF TrimBox; spreads split at center; no artwork reflow",
                         "firstInner": first_inner,
                         "assembly": "Supplied front/back cover outside complete interior in source order. Interior starts right; original-blank mode adds blank inside covers to preserve printed spread pairings."},
              "pages": records}
    for folder in ["pages", "pages-hd"]:
        for stale in (ROOT / "assets" / folder).glob("*.webp"):
            if stale.stem.isdigit() and int(stale.stem) > len(records):
                stale.unlink()
    (ROOT / "pages.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--interior", required=True, type=Path)
    parser.add_argument("--cover", required=True, type=Path)
    parser.add_argument("--first-inner", choices=["contents", "original-blank"], default="original-blank",
                        help="contents: first contents page starts right; original-blank: PDF blank p1 starts right")
    args = parser.parse_args()
    convert(args.interior, args.cover, args.first_inner)

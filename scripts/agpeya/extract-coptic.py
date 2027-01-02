"""Coptic column of a trilingual Agpeya PDF (font CopticSSK) -> Unicode lines.

Usage: python extract-coptic.py <file.pdf>      (needs PyMuPDF)
The prayers come from copticplace.org (files/Agpya/*.pdf, "01" .. "12", "INTRODUCTION_OF_EVERY_HOUR4", "Veil2").
Only the Coptic is read: the two translations in the same table are somebody's work, the Coptic is the prayer itself.
"""
import re
import sys

import pymupdf

LETTERS = dict(zip("abgdez/yiklmnxoprctuv,'wsfqhj[]", "ⲁⲃⲅⲇⲉⲍⲏⲑⲓⲕⲗⲙⲛⲝⲟⲡⲣⲥⲧⲩⲫⲭⲯⲱϣϥϧϩϫϭϯ"))
CAPS = dict(zip('ABGDEZ?YIKLMNXOPRCTUV<"WSFQHJ{}', "ⲀⲂⲄⲆⲈⲌⲎⲐⲒⲔⲖⲘⲚⲜⲞⲠⲢⲤⲦⲨⲪⲬⲮⲰϢϤϦϨϪϬϮ"))
MAP = {**LETTERS, **CAPS, ">": "\u0300", "\\": "\u0305", "*": "\u0300", "%": "⳪"}


def convert(text: str) -> str:
    return re.sub(r"\s+", " ", "".join(MAP.get(c, c) for c in text)).strip()


def rows(path: str):
    """One string for each table row that has Coptic in it."""
    for number, page in enumerate(pymupdf.open(path), 1):
        lines = []
        for block in page.get_text("dict")["blocks"]:
            for line in block.get("lines", []):
                spans = [s for s in line["spans"] if s["font"] == "CopticSSK"]
                if spans and "".join(s["text"] for s in spans).strip():
                    lines.append((round(line["bbox"][1]), line["bbox"][0], "".join(s["text"] for s in spans)))
        lines.sort()
        for y, x, text in lines:
            yield number, y, text


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    for number, y, text in rows(sys.argv[1]):
        print(f"{number}\t{y}\t{convert(text) if '--raw' not in sys.argv else text}")

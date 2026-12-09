"""Generate fixed fictional labels for a controlled OCR experiment."""

from pathlib import Path
import os

from PIL import Image, ImageDraw, ImageFont, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parents[1] / "assets" / "evidence" / "ocr"
LABELS = [("A", "Q105"), ("B", "Q1O5"), ("C", "P028"), ("D", "B703"),
          ("E", "O239"), ("F", "I602")]


def make_samples(font_file):
    ROOT.mkdir(parents=True, exist_ok=True)
    font_size = 44
    font = ImageFont.truetype(str(font_file), font_size)
    for label, code in LABELS:
        text = f"样品代号 {code}"
        base = Image.new("RGB", (520, 128), "#f8f7ef")
        draw = ImageDraw.Draw(base)
        draw.rounded_rectangle((8, 8, 511, 119), 13, outline="#667b65", width=2)
        draw.text((34, 31), text, font=font, fill="#172a26")
        low_contrast = ImageEnhance.Contrast(base).enhance(0.22)
        blurred = base.filter(ImageFilter.GaussianBlur(radius=4))
        small = base.resize((130, 32), Image.Resampling.LANCZOS)
        for condition, image in [("clear", base), ("contrast", low_contrast),
                                 ("blur", blurred), ("small", small)]:
            image.save(ROOT / f"{label}-{condition}.png")


if __name__ == "__main__":
    windows_fonts = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"
    make_samples(os.environ.get("OCR_FONT", windows_fonts / "simhei.ttf"))

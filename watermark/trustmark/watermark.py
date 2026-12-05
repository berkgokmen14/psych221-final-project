"""Embed and verify a TrustMark Q watermark. Requires trustmark and Pillow."""

import argparse
from pathlib import Path

from PIL import Image, ImageOps
from trustmark import TrustMark


MARKER = "P221"


def detect(model, image):
    payload, present, _ = model.decode(image)
    return present and payload == MARKER


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", type=Path, help="Image to watermark")
    parser.add_argument("--output", type=Path, help="Output PNG path")
    args = parser.parse_args()
    output = args.output or args.image.with_name(f"{args.image.stem}_trustmark.png")
    if output.suffix.lower() != ".png" or (output.exists() and output.samefile(args.image)):
        parser.error("Choose a PNG output path different from the input image")

    with Image.open(args.image) as source:
        image = ImageOps.exif_transpose(source)
    rgb = image.convert("RGB")
    model = TrustMark(model_type="Q", device="cpu", verbose=False, loadRemover=False)
    print(f"Original detected: {str(detect(model, rgb)).lower()}")

    marked = model.encode(rgb, MARKER)
    if image.has_transparency_data:
        marked.putalpha(image.convert("RGBA").getchannel("A"))
    marked.save(output)
    print(f"Watermarked image: {output}")

    with Image.open(output) as saved:
        detected = detect(model, saved.convert("RGB"))
    print(f"Watermarked detected: {str(detected).lower()}")
    return 0 if detected else 1


if __name__ == "__main__":
    raise SystemExit(main())

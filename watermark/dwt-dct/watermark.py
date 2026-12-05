"""Embed and verify a DWT–DCT watermark. Requires invisible-watermark and Pillow."""

import argparse
from pathlib import Path

import cv2
import numpy as np
from imwatermark import WatermarkDecoder, WatermarkEncoder
from PIL import Image, ImageOps


MARKER = bytes.fromhex("e39a4c7db5810ef2")
SCALES = (12, 0, 0)
MAX_BIT_ERRORS = 14


def to_bgr(image):
    return cv2.cvtColor(np.asarray(image.convert("RGB")), cv2.COLOR_RGB2BGR)


def detect(pixels):
    decoder = WatermarkDecoder("bytes", len(MARKER) * 8)
    # Some existing output PNGs carry the same marker in the chroma channel.
    for scales in (SCALES, (0, 12, 0)):
        decoded = decoder.decode(pixels, "dwtDct", scales=scales)
        errors = sum((a ^ b).bit_count() for a, b in zip(decoded, MARKER))
        if errors <= MAX_BIT_ERRORS:
            return True
    return False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", type=Path, help="Image to watermark")
    parser.add_argument("--output", type=Path, help="Output PNG path")
    args = parser.parse_args()
    output = args.output or args.image.with_name(f"{args.image.stem}_dwt_dct.png")
    if output.suffix.lower() != ".png" or (output.exists() and output.samefile(args.image)):
        parser.error("Choose a PNG output path different from the input image")

    with Image.open(args.image) as source:
        image = ImageOps.exif_transpose(source)
    if image.width * image.height < 256 * 256:
        parser.error("DWT–DCT requires an image with at least 65,536 pixels")
    pixels = to_bgr(image)
    print(f"Original detected: {str(detect(pixels)).lower()}")

    encoded = WatermarkEncoder(MARKER).encode(pixels, "dwtDct", scales=SCALES)
    marked = Image.fromarray(cv2.cvtColor(encoded, cv2.COLOR_BGR2RGB))
    if image.has_transparency_data:
        marked.putalpha(image.convert("RGBA").getchannel("A"))
    marked.save(output)
    print(f"Watermarked image: {output}")

    with Image.open(output) as saved:
        detected = detect(to_bgr(saved))
    print(f"Watermarked detected: {str(detected).lower()}")
    return 0 if detected else 1


if __name__ == "__main__":
    raise SystemExit(main())

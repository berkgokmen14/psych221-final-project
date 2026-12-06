"""Embed and verify a DWT–DCT watermark. Requires invisible-watermark 0.2.0 and Pillow."""

import argparse
from pathlib import Path

import cv2
import numpy as np
import pywt
from imwatermark import WatermarkDecoder
from imwatermark.maxDct import EmbedMaxDct
from PIL import Image, ImageOps


MARKER = bytes.fromhex("e39a4c7db5810ef2")
MARKER_BITS = np.unpackbits(np.frombuffer(MARKER, dtype=np.uint8))
SCALES = (12, 0, 0)
MAX_BIT_ERRORS = 14


class BlockDCT(EmbedMaxDct):
    """Apply the library's coefficient rule in the DCT domain of each LL block."""

    def encode(self, bgr):
        yuv = cv2.cvtColor(bgr, cv2.COLOR_BGR2YUV)
        height, width = bgr.shape[:2]
        for channel, scale in enumerate(self._scales[:2]):
            if scale <= 0:
                continue
            plane = yuv[:height // 4 * 4, :width // 4 * 4, channel]
            approx, details = pywt.dwt2(plane, "haar")
            self.encode_frame(approx, scale)
            restored = pywt.idwt2((approx, details), "haar")
            plane[:] = np.clip(np.rint(restored), 0, 255).astype(np.uint8)
        return cv2.cvtColor(yuv, cv2.COLOR_YUV2BGR)

    def diffuse_dct_matrix(self, block, wmBit, scale):
        coefficients = super().diffuse_dct_matrix(cv2.dct(block), wmBit, scale)
        return cv2.idct(coefficients)

    def infer_dct_matrix(self, block, scale):
        return super().infer_dct_matrix(cv2.dct(block), scale)


CODEC = BlockDCT(watermarks=MARKER_BITS, wmLen=len(MARKER_BITS), scales=SCALES)


def to_bgr(image):
    return cv2.cvtColor(np.asarray(image.convert("RGB")), cv2.COLOR_RGB2BGR)


def embed(image):
    encoded = CODEC.encode(to_bgr(image))
    marked = Image.fromarray(cv2.cvtColor(encoded, cv2.COLOR_BGR2RGB))
    if image.has_transparency_data:
        marked.putalpha(image.convert("RGBA").getchannel("A"))
    return marked


def bit_errors(pixels):
    return int(np.count_nonzero(CODEC.decode(pixels) != MARKER_BITS))


def detect(pixels):
    if bit_errors(pixels) <= MAX_BIT_ERRORS:
        return True
    decoder = WatermarkDecoder("bytes", len(MARKER) * 8)
    # Older PNGs use the wavelet-only marker in luma or chroma.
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
    if min(image.size) < 8 or image.width * image.height < 256 * 256:
        parser.error("DWT–DCT requires at least 65,536 pixels and at least 8 pixels on each side")
    print(f"Original detected: {str(detect(to_bgr(image))).lower()}")
    embed(image).save(output)
    print(f"Watermarked image: {output}")

    with Image.open(output) as saved:
        detected = detect(to_bgr(saved))
    print(f"Watermarked detected: {str(detected).lower()}")
    return 0 if detected else 1


if __name__ == "__main__":
    raise SystemExit(main())

"""Embed and verify the project's 256-bit PixelSeal watermark on CPU."""

import argparse
from hashlib import sha256
from pathlib import Path

import numpy as np
import torch
import videoseal
from omegaconf import OmegaConf
from PIL import Image, ImageOps
from torchvision.transforms.functional import to_pil_image, to_tensor
from videoseal.utils.cfg import setup_model


# SHA-256 of the UTF-8 text P221, most significant bit first in each byte.
MARKER_BYTES = sha256(b"P221").digest()
MARKER = torch.from_numpy(np.unpackbits(np.frombuffer(MARKER_BYTES, dtype=np.uint8))).long().unsqueeze(0)
MIN_MATCHES = 231
WEIGHTS_SHA256 = "0c5665cff20eb6ce1b5aaa7d91c19dafb418bfee32d02dd3344e4ed60d9d75bd"


def load_model():
    package = Path(videoseal.__file__).resolve().parent
    card = OmegaConf.load(package / "cards/pixelseal.yaml")
    # Upstream stores the attenuation config at the root of its source checkout.
    card.args.attenuation_config = str(package.parent / card.args.attenuation_config)
    cache = Path(torch.hub.get_dir()) / "checkpoints"
    checkpoint = cache / f"pixelseal-{WEIGHTS_SHA256[:8]}.pth"
    if not checkpoint.is_file():
        cache.mkdir(parents=True, exist_ok=True)
        torch.hub.download_url_to_file(card.checkpoint_path, checkpoint, hash_prefix=WEIGHTS_SHA256)
    return setup_model(card, checkpoint).cpu().eval()


@torch.inference_mode()
def matching_bits(model, image):
    pixels = to_tensor(image.convert("RGB")).unsqueeze(0)
    scores = model.detect(pixels, is_video=False)["preds"][:, 1:]
    return int(((scores > 0) == MARKER).sum().item())


@torch.inference_mode()
def embed(model, image):
    pixels = to_tensor(image.convert("RGB")).unsqueeze(0)
    marked = model.embed(pixels, MARKER, is_video=False)["imgs_w"][0]
    result = to_pil_image(marked.mul(255).round().clamp(0, 255).to(torch.uint8))
    if image.has_transparency_data:
        result.putalpha(image.convert("RGBA").getchannel("A"))
    return result


def watermark_file(model, source, output):
    with Image.open(source) as original:
        image = ImageOps.exif_transpose(original)
    control = matching_bits(model, image)
    embed(model, image).save(output)
    with Image.open(output) as saved:
        recovered = matching_bits(model, saved)
    return control, recovered


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", type=Path, help="Image to watermark")
    parser.add_argument("--output", type=Path, help="Output PNG path")
    args = parser.parse_args()
    output = args.output or args.image.with_name(f"{args.image.stem}_pixelseal.png")
    if output.suffix.lower() != ".png" or (output.exists() and output.samefile(args.image)):
        parser.error("Choose a PNG output path different from the input image")

    control, recovered = watermark_file(load_model(), args.image, output)
    print(f"Original detected: {str(control >= MIN_MATCHES).lower()} ({control}/256 bits)")
    print(f"Watermarked image: {output}")
    print(f"Watermarked detected: {str(recovered >= MIN_MATCHES).lower()} ({recovered}/256 bits)")
    return 0 if recovered >= MIN_MATCHES else 1


if __name__ == "__main__":
    raise SystemExit(main())

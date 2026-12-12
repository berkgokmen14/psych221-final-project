"""Watermark survival under common image edits, using each method's own detector from the watermark branch."""
import importlib.util
import io
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image, ImageEnhance, ImageFilter

from src import data

WM = Path(sys.argv[1])
METHODS = sys.argv[2].split(",") if len(sys.argv) > 2 else ["DWT-DCT", "TrustMark", "PixelSeal"]
OUT = Path(__file__).resolve().parents[1] / "results"
MARKED = {"DWT-DCT": WM / "dwt-dct/ai-output", "TrustMark": WM / "trustmark/ai-output", "PixelSeal": WM / "pixelseal/ai-output"}


def module(path):
    spec = importlib.util.spec_from_file_location(path.parent.name.replace("-", "_"), path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def jpeg(q):
    def f(im):
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=q)
        return Image.open(buf).convert("RGB")
    return f


def rescale(s):
    return lambda im: im.resize((int(512 * s),) * 2, Image.BICUBIC).resize((512, 512), Image.BICUBIC)


def noise(sd):
    rng = np.random.default_rng(0)
    return lambda im: Image.fromarray(np.clip(np.asarray(im) + rng.normal(0, sd, (512, 512, 3)), 0, 255).astype(np.uint8))


def crop(frac):
    k = int(512 * frac)
    return lambda im: im.crop(((512 - k) // 2, (512 - k) // 2, (512 + k) // 2, (512 + k) // 2))


ATTACKS = {
    "None": lambda im: im,
    "JPEG 90": jpeg(90), "JPEG 75": jpeg(75), "JPEG 50": jpeg(50), "JPEG 30": jpeg(30),
    "Resize 0.75×": rescale(0.75), "Resize 0.5×": rescale(0.5), "Resize 0.25×": rescale(0.25),
    "Blur σ=1": lambda im: im.filter(ImageFilter.GaussianBlur(1)),
    "Blur σ=2": lambda im: im.filter(ImageFilter.GaussianBlur(2)),
    "Noise σ=5": noise(5), "Noise σ=15": noise(15),
    "Brightness +30%": lambda im: ImageEnhance.Brightness(im).enhance(1.3),
    "Contrast −30%": lambda im: ImageEnhance.Contrast(im).enhance(0.7),
    "Saturation +50%": lambda im: ImageEnhance.Color(im).enhance(1.5),
    "Crop 75%": crop(0.75),
    "Rotate 2°": lambda im: im.rotate(2, Image.BICUBIC),
    "Flip": lambda im: im.transpose(Image.FLIP_LEFT_RIGHT),
}


def detectors():
    found = {}
    if "DWT-DCT" in METHODS:
        dd = module(WM / "dwt-dct/watermark.py")
        def dwt(im):
            errors = dd.bit_errors(dd.to_bgr(im))
            return 1 - errors / 64, errors <= 6
        found["DWT-DCT"] = dwt
    if "TrustMark" in METHODS:
        tm = module(WM / "trustmark/watermark.py").TrustMark(model_type="Q", device="cpu", verbose=False, loadRemover=False)
        def trust(im):
            payload, present, _ = tm.decode(im)
            ok = present and payload == "P221"
            return float(ok), ok
        found["TrustMark"] = trust
    if "PixelSeal" in METHODS:
        ps = module(WM / "pixelseal/watermark.py")
        model = ps.load_model()
        def seal(im):
            matches = ps.matching_bits(model, im)
            return matches / 256, matches >= ps.MIN_MATCHES
        found["PixelSeal"] = seal
    return found


def main():
    rows = []
    for method, detect in detectors().items():
        for name in data.names():
            marked = Image.open(MARKED[method] / f"{name}.png").convert("RGB")
            clean = Image.open(data.AI / f"{name}.png").convert("RGB")
            for attack, f in ATTACKS.items():
                for kind, im in (("marked", marked), ("clean", clean)):
                    score, hit = detect(f(im))
                    rows.append({"method": method, "name": name, "attack": attack, "image": kind,
                                 "score": score, "detected": bool(hit)})
        print(method, "done", flush=True)
        OUT.mkdir(parents=True, exist_ok=True)
        pd.DataFrame(rows).to_csv(OUT / f"robustness_{'_'.join(METHODS)}.csv", index=False)


if __name__ == "__main__":
    main()

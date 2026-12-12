"""How visible is each watermark? Score marked vs. unmarked images with the project metrics."""
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image

from src import data
from src.metrics import METRICS

WM = Path(sys.argv[1])
OUT = Path(__file__).resolve().parents[1] / "results"
SETS = {("DWT-DCT", "ai"): WM / "dwt-dct/ai-output", ("TrustMark", "ai"): WM / "trustmark/ai-output",
        ("PixelSeal", "ai"): WM / "pixelseal/ai-output", ("DWT-DCT", "camera"): WM / "dwt-dct/output",
        ("TrustMark", "camera"): WM / "trustmark/output"}
SOURCE = {"ai": data.AI, "camera": data.CAMERA}


def load(path):
    return np.asarray(Image.open(path).convert("RGB"), dtype=np.float64) / 255


def psnr(a, b):
    return float(10 * np.log10(1 / np.mean((a - b) ** 2)))


def radial_spectrum(residual):
    y = residual @ [0.299, 0.587, 0.114]
    power = np.abs(np.fft.fftshift(np.fft.fft2(y - y.mean()))) ** 2
    n = y.shape[0]
    r = np.hypot(*np.meshgrid(np.arange(n) - n // 2, np.arange(n) - n // 2)).astype(int)
    return np.bincount(r.ravel(), power.ravel())[: n // 2] / np.bincount(r.ravel())[: n // 2]


def main():
    rows, spectra = [], {}
    for (method, domain), folder in SETS.items():
        acc = []
        for name in data.names():
            a, b = load(SOURCE[domain] / f"{name}.png"), load(folder / f"{name}.png")
            row = {"method": method, "domain": domain, "name": name, "psnr": psnr(a, b),
                   "max_abs": float(np.abs(a - b).max() * 255), "changed": float((np.abs(a - b) > 0).any(-1).mean())}
            for metric, m in METRICS.items():
                row[metric] = m.score(m.prepare(a), m.prepare(b))
            rows.append(row)
            acc.append(radial_spectrum(b - a))
        spectra[f"{method}|{domain}"] = np.mean(acc, 0)
        print(method, domain, "done", flush=True)
    OUT.mkdir(parents=True, exist_ok=True)
    df = pd.DataFrame(rows)
    df.to_csv(OUT / "fidelity_per_image.csv", index=False)
    df.drop(columns="name").groupby(["method", "domain"]).agg(["mean", "std", "min", "max"]).to_csv(OUT / "fidelity_summary.csv")
    pd.DataFrame(spectra).rename_axis("cycles_per_image").to_csv(OUT / "residual_spectra.csv")


if __name__ == "__main__":
    main()

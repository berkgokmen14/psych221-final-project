from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "datasets" / "project-datasets-png"
CAMERA = DATA / "camera-captured"
AI = DATA / "ai" / "pngs"
PROMPTS = DATA / "ai" / "descriptions"
WATERMARK = ROOT / "watermark"
RESULTS = ROOT / "results"

FOLDERS = {"camera": CAMERA, "ai": AI,
           "dwt-dct": WATERMARK / "dwt-dct" / "ai-output",
           "trustmark": WATERMARK / "trustmark" / "ai-output",
           "pixelseal": WATERMARK / "pixelseal" / "ai-output"}
LABELS = {"camera": "camera", "ai": "AI", "dwt-dct": "DWT-DCT marked",
          "trustmark": "TrustMark marked", "pixelseal": "PixelSeal marked"}
COMPARISONS = {"camera-vs-ai": ("camera", "ai"), "ai-vs-dwt-dct": ("ai", "dwt-dct"),
               "ai-vs-trustmark": ("ai", "trustmark"), "ai-vs-pixelseal": ("ai", "pixelseal")}
DEFAULT = "camera-vs-ai"


def results(comparison=DEFAULT):
    return RESULTS if comparison == DEFAULT else RESULTS / comparison


def names(comparison=DEFAULT):
    ref, test = (FOLDERS[s] for s in COMPARISONS[comparison])
    return sorted(p.stem for p in ref.glob("*.png") if (test / p.name).exists())


def load(folder, name):
    return np.asarray(Image.open(folder / f"{name}.png").convert("RGB"), dtype=np.float64) / 255


def group(name):
    return name.split("__")[0]


def prompt(name):
    return (PROMPTS / f"{name}-prompt.txt").read_text()

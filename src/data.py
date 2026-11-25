from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "datasets" / "project-datasets-png"
CAMERA = DATA / "camera-captured"
AI = DATA / "ai" / "pngs"
PROMPTS = DATA / "ai" / "descriptions"
RESULTS = ROOT / "results"


def names():
    return sorted(p.stem for p in CAMERA.glob("*.png") if (AI / p.name).exists())


def load(folder, name):
    return np.asarray(Image.open(folder / f"{name}.png").convert("RGB"), dtype=np.float64) / 255


def group(name):
    return name.split("__")[0]


def prompt(name):
    return (PROMPTS / f"{name}-prompt.txt").read_text()

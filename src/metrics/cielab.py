"""Plain per-pixel CIEDE2000, i.e. S-CIELAB without spatial filtering (reference point)."""
from skimage.color import deltaE_ciede2000, rgb2lab

NAME, HIGHER_IS_BETTER = "CIELAB ΔE00", False


def prepare(rgb):
    return rgb2lab(rgb)


def spatial(a, b):
    return deltaE_ciede2000(prepare(a), prepare(b))


def score(x, y):
    return float(deltaE_ciede2000(x, y).mean())

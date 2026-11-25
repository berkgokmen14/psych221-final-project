"""S-CIELAB (Zhang & Wandell, 1997): opponent-channel spatial filtering followed by CIEDE2000."""
import numpy as np
from scipy.ndimage import gaussian_filter
from skimage.color import deltaE_ciede2000, rgb2xyz, xyz2lab

NAME, HIGHER_IS_BETTER = "S-CIELAB ΔE00", False

# Viewing geometry: 96 dpi display at 50 cm -> pixels per degree of visual angle.
SAMPLES_PER_DEG = 1 / np.degrees(np.arctan(25.4 / 96 / 500))

XYZ_TO_OPP = np.array([[278.7336, 721.8031, -106.5520],
                       [-448.7736, 289.8056, 77.1569],
                       [85.9513, -589.9859, 501.1089]]) / 1000

# (weight, spread in degrees) for exp(-r^2 / spread^2) kernels on each opponent channel.
KERNELS = [[(1.00327, 0.0500), (0.114416, 0.2250), (-0.117686, 7.0000)],
           [(0.616725, 0.0685), (0.383275, 0.8260)],
           [(0.567885, 0.0920), (0.432115, 0.6451)]]


def blur(channel, kernels):
    return sum(w * gaussian_filter(channel, s * SAMPLES_PER_DEG / np.sqrt(2), mode="reflect")
               for w, s in kernels)


def prepare(rgb):
    opp = rgb2xyz(rgb) @ XYZ_TO_OPP.T
    filtered = np.stack([blur(opp[..., k], KERNELS[k]) for k in range(3)], -1)
    return xyz2lab(filtered @ np.linalg.inv(XYZ_TO_OPP).T)


def spatial(a, b):
    return deltaE_ciede2000(prepare(a), prepare(b))


def score(x, y):
    return float(deltaE_ciede2000(x, y).mean())

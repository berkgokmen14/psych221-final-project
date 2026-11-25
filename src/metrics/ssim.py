"""SSIM (Wang et al., 2004) on luma, split into luminance, contrast and structure terms."""
import numpy as np
from scipy.ndimage import gaussian_filter
from skimage.color import rgb2gray

NAME, HIGHER_IS_BETTER = "SSIM", True
C1, C2 = 0.01**2, 0.03**2
BORDER = 5
TEXTURE_SD = 0.03


def prepare(rgb):
    return rgb2gray(rgb)


def blur(z):
    return gaussian_filter(z, 1.5, truncate=3.5)


def crop(z):
    return z[..., BORDER:-BORDER, BORDER:-BORDER]


def local_sd(x):
    return crop(np.sqrt(np.maximum(blur(x * x) - blur(x) ** 2, 0)))


def textured(x, y):
    return (local_sd(x) > TEXTURE_SD) & (local_sd(y) > TEXTURE_SD)


def components(x, y):
    mx, my = blur(x), blur(y)
    vx, vy, cxy = blur(x * x) - mx**2, blur(y * y) - my**2, blur(x * y) - mx * my
    sx, sy = np.sqrt(np.maximum(vx, 0)), np.sqrt(np.maximum(vy, 0))
    luminance = (2 * mx * my + C1) / (mx**2 + my**2 + C1)
    contrast = (2 * sx * sy + C2) / (vx + vy + C2)
    structure = (cxy + C2 / 2) / (sx * sy + C2 / 2)
    return crop(np.stack([luminance, contrast, structure]))


def spatial(a, b):
    return components(prepare(a), prepare(b)).prod(0)


def score(x, y):
    return float(components(x, y).prod(0).mean())

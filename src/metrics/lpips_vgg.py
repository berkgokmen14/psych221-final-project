"""LPIPS (Zhang et al., 2018) with the VGG-16 backbone."""
from functools import partial

from src.metrics import lpips

NAME, HIGHER_IS_BETTER = "LPIPS (VGG)", False

prepare = lpips.prepare
spatial = partial(lpips.spatial, net="vgg")
score = partial(lpips.score, net="vgg")
matrix = partial(lpips.matrix, net="vgg", chunk=12)

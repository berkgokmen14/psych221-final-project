"""LPIPS (Zhang et al., 2018) with the AlexNet backbone."""
import warnings
from functools import cache

import lpips
import torch

warnings.filterwarnings("ignore", module="torchvision")

NAME, HIGHER_IS_BETTER = "LPIPS", False


@cache
def model(spatial=False):
    return lpips.LPIPS(net="alex", spatial=spatial, verbose=False).eval()


def prepare(rgb):
    return torch.from_numpy(rgb).permute(2, 0, 1)[None].float() * 2 - 1


@torch.no_grad()
def spatial(a, b):
    return model(True)(prepare(a), prepare(b))[0, 0].numpy()


@torch.no_grad()
def score(x, y):
    return float(model()(x, y))

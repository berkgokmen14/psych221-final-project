"""LPIPS (Zhang et al., 2018) with the AlexNet backbone; lpips_vgg reuses this with VGG-16."""
import warnings
from functools import cache

import lpips
import numpy as np
import torch

warnings.filterwarnings("ignore", module="torchvision")

NAME, HIGHER_IS_BETTER = "LPIPS (AlexNet)", False


@cache
def model(net="alex", spatial=False):
    return lpips.LPIPS(net=net, spatial=spatial, verbose=False).eval()


def prepare(rgb):
    return torch.from_numpy(rgb).permute(2, 0, 1)[None].float() * 2 - 1


@torch.no_grad()
def spatial(a, b, net="alex"):
    return model(net, True)(prepare(a), prepare(b))[0, 0].numpy()


@torch.no_grad()
def features(x, net="alex"):
    m = model(net)
    return [lpips.normalize_tensor(f) for f in m.net(m.scaling_layer(x))]


@torch.no_grad()
def layers(fx, fy, net="alex"):
    return [float(lin((a - b) ** 2).mean()) for lin, a, b in zip(model(net).lins, fx, fy)]


def score(x, y, net="alex"):
    return sum(layers(features(x, net), features(y, net), net))


def layer_matrix(refs, tests, net="alex", chunk=60):
    """Per-layer score() terms for every pair, shape (layers, refs, tests); test features are cached per chunk."""
    out = np.empty((model(net).L, len(refs), len(tests)))
    for j in range(0, len(tests), chunk):
        cached = [features(t, net) for t in tests[j:j + chunk]]
        for i, r in enumerate(refs):
            fr = features(r, net)
            out[:, i, j:j + chunk] = np.array([layers(fr, ft, net) for ft in cached]).T
    return out


def matrix(refs, tests, net="alex", chunk=60):
    return layer_matrix(refs, tests, net, chunk).sum(0)

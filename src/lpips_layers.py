"""Split LPIPS into its five per-layer terms for each backbone, camera vs. AI."""
import numpy as np
import pandas as pd

from src import data
from src.metrics import lpips

NETS = {"alex": ("AlexNet", 60), "vgg": ("VGG", 12)}
OUT = data.results() / "tables" / "lpips_layers.csv"


def describe(m):
    paired, off = np.diag(m), ~np.eye(len(m), dtype=bool)
    rank = (m < paired[None, :]).sum(0) + 1
    return {"paired_mean": paired.mean(), "unpaired_mean": m[off].mean(),
            "separation_d": (m[off].mean() - paired.mean()) / m[off].std(ddof=1),
            "auc": (((m > paired[None, :]) & off).sum(0) / (len(m) - 1)).mean(), "top1": (rank == 1).mean()}


def main():
    names = data.names()
    refs = [lpips.prepare(data.load(data.CAMERA, n)) for n in names]
    tests = [lpips.prepare(data.load(data.AI, n)) for n in names]
    rows = []
    for net, (label, chunk) in NETS.items():
        per_layer = lpips.layer_matrix(refs, tests, net, chunk)
        total = per_layer.sum(0)
        for k, m in enumerate(per_layer):
            rows.append({"backbone": label, "layer": k + 1, "channels": lpips.model(net).chns[k],
                         "share_of_paired": np.diag(m).mean() / np.diag(total).mean(), **describe(m)})
        rows.append({"backbone": label, "layer": "2-5", **describe(per_layer[1:].sum(0))})
        rows.append({"backbone": label, "layer": "total", **describe(total)})
        np.save(data.results() / "matrices" / f"lpips_layers_{net}.npy", per_layer)
    table = pd.DataFrame(rows).set_index(["backbone", "layer"])
    OUT.parent.mkdir(parents=True, exist_ok=True)
    table.to_csv(OUT, float_format="%.4f")
    with pd.option_context("display.width", 200, "display.precision", 4):
        print(table)


if __name__ == "__main__":
    main()

"""Score every camera image against every AI image; the diagonal holds the true pairs."""
import sys
import time

import pandas as pd

from src import data
from src.metrics import METRICS


def main(metric):
    m, names = METRICS[metric], data.names()
    start = time.time()
    cameras = [m.prepare(data.load(data.CAMERA, n)) for n in names]
    ais = [m.prepare(data.load(data.AI, n)) for n in names]
    matrix = [[m.score(c, a) for a in ais] for c in cameras]
    out = data.RESULTS / "matrices"
    out.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(matrix, index=names, columns=names).rename_axis("camera").to_csv(out / f"{metric}.csv")
    print(f"{metric}: {len(names)}x{len(names)} in {time.time() - start:.0f}s")


if __name__ == "__main__":
    main(sys.argv[1])

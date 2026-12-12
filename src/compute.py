"""Score every reference image against every test image; the diagonal holds the true pairs."""
import sys
import time

import pandas as pd

from src import data
from src.metrics import METRICS


def main(metric, comparison=data.DEFAULT):
    m, names = METRICS[metric], data.names(comparison)
    ref, test = data.COMPARISONS[comparison]
    start = time.time()
    refs = [m.prepare(data.load(data.FOLDERS[ref], n)) for n in names]
    tests = [m.prepare(data.load(data.FOLDERS[test], n)) for n in names]
    matrix = m.matrix(refs, tests) if hasattr(m, "matrix") else [[m.score(r, t) for t in tests] for r in refs]
    out = data.results(comparison) / "matrices"
    out.mkdir(parents=True, exist_ok=True)
    pd.DataFrame(matrix, index=names, columns=names).rename_axis(ref).to_csv(out / f"{metric}.csv")
    print(f"{comparison} {metric}: {len(names)}x{len(names)} in {time.time() - start:.0f}s")


if __name__ == "__main__":
    main(*sys.argv[1:])

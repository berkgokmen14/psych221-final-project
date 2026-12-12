"""Collect every number the deck quotes into results/deck_data.json."""
import json
from pathlib import Path

import pandas as pd
from scipy import stats

from src import data

RES = Path(__file__).resolve().parents[1] / "results"
METHODS = ["DWT-DCT", "TrustMark", "PixelSeal"]


def main():
    fid = pd.read_csv(RES / "fidelity_per_image.csv")
    fidelity = {f"{m}|{d}": g[["psnr", "ssim", "cielab", "scielab", "lpips", "changed", "max_abs"]].mean().round(4).to_dict()
                for (m, d), g in fid.groupby(["method", "domain"])}
    gap = pd.read_csv(data.RESULTS / "tables/summary.csv").set_index("metric")[["paired_mean", "unpaired_mean"]].round(4)

    rob = pd.concat([pd.read_csv(p, keep_default_na=False) for p in RES.glob("robustness_*.csv")])
    marked, clean = rob[rob.image == "marked"], rob[rob.image == "clean"]
    detect = marked.pivot_table(index="attack", columns="method", values="detected", aggfunc="mean", sort=False)
    bits = marked.pivot_table(index="attack", columns="method", values="score", aggfunc="mean", sort=False)
    attacks = list(dict.fromkeys(marked.attack))

    feats = pd.read_csv(RES / "domain_paired.csv").set_index("feature").round(5)
    clf = pd.read_csv(RES / "domain_classifier.csv").set_index("pair").accuracy.round(4)
    summary = pd.read_csv(RES / "domain_summary.csv", header=[0, 1], index_col=0)

    seal = rob[rob.method == "PixelSeal"].assign(bits=lambda d: (d.score * 256).round().astype(int))
    seal_marked = seal[(seal.image == "marked") & (seal.attack != "None")]
    thresholds = list(range(150, 241, 10)) + [231]
    threshold = {t: {"mean_detection": round(float((seal_marked.bits >= t).mean()), 4),
                     "jpeg30": round(float((seal_marked[seal_marked.attack == "JPEG 30"].bits >= t).mean()), 4),
                     "noise15": round(float((seal_marked[seal_marked.attack == "Noise σ=15"].bits >= t).mean()), 4),
                     "binomial_fpr": float(stats.binom.sf(t - 1, 256, 0.5))} for t in sorted(set(thresholds))}
    both = marked[marked.method.isin(["TrustMark", "PixelSeal"])].pivot_table(index=["name", "attack"], columns="method", values="detected", aggfunc="first")
    union = (both.TrustMark.astype(bool) | both.PixelSeal.astype(bool)).groupby("attack", sort=False).mean()

    out = {
        "fidelity": fidelity,
        "generation_gap": gap.to_dict(orient="index"),
        "attacks": attacks,
        "detection": {m: [round(float(detect.loc[a, m]), 4) for a in attacks] for m in detect.columns},
        "bit_score": {m: [round(float(bits.loc[a, m]), 4) for a in attacks] for m in bits.columns},
        "mean_detection_under_edits": {m: round(float(detect.drop(index="None")[m].mean()), 4) for m in detect.columns},
        "false_positive_rate": {m: round(float(g.detected.mean()), 4) for m, g in clean.groupby("method")},
        "false_positive_max_attack": {m: round(float(g.groupby("attack").detected.mean().max()), 4) for m, g in clean.groupby("method")},
        "pixelseal_threshold": threshold,
        "pixelseal_clean_bits_max": int(seal[seal.image == "clean"].bits.max()),
        "union_trustmark_pixelseal": {a: round(float(union[a]), 4) for a in attacks},
        "union_mean_under_edits": round(float(union.drop(index="None").mean()), 4),
        "paired_features": feats.to_dict(orient="index"),
        "classifier": clf.to_dict(),
        "domain_means": {d: summary.xs("mean", axis=1, level=1).loc[d].round(4).to_dict() for d in summary.index},
    }
    (RES / "deck_data.json").write_text(json.dumps(out, indent=1, ensure_ascii=False))
    print(json.dumps({k: out[k] for k in ("mean_detection_under_edits", "false_positive_rate", "false_positive_max_attack", "classifier")}, indent=1))


if __name__ == "__main__":
    main()

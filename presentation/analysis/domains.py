"""Natural-image statistics of camera, rendered and AI images, and a leave-one-scene-out classifier."""
from pathlib import Path

import numpy as np
from PIL import Image
import pandas as pd
from scipy import stats
from scipy.ndimage import median_filter
from skimage.color import rgb2lab
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import LeaveOneGroupOut, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from src import data

OUT = Path(__file__).resolve().parents[1] / "results"
DOMAINS = {"camera": data.CAMERA, "rendered": data.DATA / "rendered", "ai": data.AI}
N = 512
R = np.hypot(*np.meshgrid(np.arange(N) - N // 2, np.arange(N) - N // 2)).astype(int)
BAND = np.arange(8, 200)


def spectrum(y):
    power = np.abs(np.fft.fftshift(np.fft.fft2((y - y.mean()) * np.outer(np.hanning(N), np.hanning(N))))) ** 2
    return np.bincount(R.ravel(), power.ravel())[: N // 2] / np.bincount(R.ravel())[: N // 2]


def features(rgb):
    lab = rgb2lab(rgb)
    y = rgb @ [0.299, 0.587, 0.114]
    p = spectrum(y)
    gy, gx = np.gradient(lab[..., 0])
    g = np.hypot(gx, gy)
    return p, {
        "spectral_slope": -np.polyfit(np.log(BAND), np.log(p[BAND]), 1)[0],
        "hf_fraction": p[128:].sum() / p[1:].sum(),
        "noise_residual": np.std(y - median_filter(y, 3)) * 255,
        "gradient_kurtosis": stats.kurtosis(np.concatenate([gx.ravel(), gy.ravel()])),
        "sharpness": g.mean(),
        "mean_L": lab[..., 0].mean(),
        "contrast_L": lab[..., 0].std(),
        "chroma": np.hypot(lab[..., 1], lab[..., 2]).mean(),
        "clipped": ((rgb >= 254 / 255) | (rgb <= 1 / 255)).all(-1).mean(),
    }


def classify(df, a, b):
    pair = df[df.domain.isin([a, b])]
    cols = [c for c in df.columns if c not in ("domain", "name", "scene")]
    model = make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000))
    pred = cross_val_predict(model, pair[cols], pair.domain, groups=pair.scene, cv=LeaveOneGroupOut())
    coef = model.fit(pair[cols], pair.domain).named_steps["logisticregression"].coef_[0]
    return (pred == pair.domain).mean(), dict(zip(cols, coef))


def main():
    rows, spectra = [], {}
    for domain, folder in DOMAINS.items():
        acc = []
        for path in sorted(folder.glob("*.png")):
            p, f = features(np.asarray(Image.open(path).convert("RGB"), dtype=np.float64) / 255)
            acc.append(p)
            rows.append({"domain": domain, "name": path.stem, **f})
        spectra[domain] = np.mean(np.log10(acc), 0)
        spectra[domain + "_sd"] = np.std(np.log10(acc), 0)
    df = pd.DataFrame(rows)
    df["scene"] = np.where(df.domain == "rendered", "r:" + df.name, df.name)
    OUT.mkdir(parents=True, exist_ok=True)
    df.drop(columns="scene").to_csv(OUT / "domain_features.csv", index=False)
    pd.DataFrame(spectra).rename_axis("cycles_per_image").to_csv(OUT / "domain_spectra.csv")
    summary = df.drop(columns=["name", "scene"]).groupby("domain").agg(["mean", "std"])
    summary.to_csv(OUT / "domain_summary.csv")
    print(summary.T.round(3))

    cam, ai = df[df.domain == "camera"].set_index("name"), df[df.domain == "ai"].set_index("name")
    paired = [{"feature": c, "camera": cam[c].mean(), "ai": ai[c].mean(), "ai_higher": (ai[c] > cam[c]).mean(),
               "wilcoxon_p": stats.wilcoxon(ai[c], cam[c]).pvalue, "rho": stats.spearmanr(ai[c], cam[c])[0]}
              for c in df.columns if c not in ("domain", "name", "scene")]
    pd.DataFrame(paired).to_csv(OUT / "domain_paired.csv", index=False)
    print(pd.DataFrame(paired).round(4))

    res = []
    for a, b in [("camera", "ai"), ("camera", "rendered"), ("rendered", "ai")]:
        accuracy, coef = classify(df, a, b)
        res.append({"pair": f"{a} vs {b}", "accuracy": accuracy, **coef})
    pd.DataFrame(res).to_csv(OUT / "domain_classifier.csv", index=False)
    print(pd.DataFrame(res).round(3).T)


if __name__ == "__main__":
    main()

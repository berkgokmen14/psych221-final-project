"""Deck figures that need more than a native PowerPoint chart: spectra, paired slopes, watermark residuals."""
import sys
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from PIL import Image

from src import data

WM = Path(sys.argv[1])
ROOT = Path(__file__).resolve().parents[1]
RES, FIG = ROOT / "results", ROOT / "figures"
INK, MUTED, GRID = "1B2233", "5B6478", "E3E6ED"
COLOR = {"camera": "#1BA39C", "ai": "#E5484D", "rendered": "#C98A0B", "DWT-DCT": "#7C5CFF", "TrustMark": "#1BA39C", "PixelSeal": "#E5484D"}
LABEL = {"camera": "Camera", "ai": "AI-generated", "rendered": "Rendered"}

plt.rcParams.update({
    "figure.dpi": 220, "savefig.bbox": "tight", "savefig.transparent": True, "font.size": 11,
    "font.family": "DejaVu Sans", "axes.edgecolor": "#" + MUTED, "axes.labelcolor": "#" + INK,
    "xtick.color": "#" + MUTED, "ytick.color": "#" + MUTED, "axes.spines.top": False, "axes.spines.right": False,
    "axes.grid": True, "grid.color": "#" + GRID, "grid.linewidth": 0.7, "axes.axisbelow": True, "legend.frameon": False,
})


def spectra():
    s = pd.read_csv(RES / "domain_spectra.csv", index_col=0)
    f = s.index.values[2:]
    fig, ax = plt.subplots(figsize=(6.2, 4.4))
    for d in ["camera", "rendered", "ai"]:
        m, sd = s[d].values[2:], s[d + "_sd"].values[2:]
        ax.plot(f, 10 ** m, color=COLOR[d], lw=2, label=LABEL[d])
        ax.fill_between(f, 10 ** (m - sd / np.sqrt(60)), 10 ** (m + sd / np.sqrt(60)), color=COLOR[d], alpha=0.18, lw=0)
    ax.set(xscale="log", yscale="log", xlabel="Spatial frequency (cycles / image)", ylabel="Luma power (log)")
    ax.axvspan(8, 200, color="#" + GRID, alpha=0.35, lw=0)
    ax.text(40, ax.get_ylim()[0] * 3, "slope-fit band", color="#" + MUTED, ha="center", fontsize=9)
    ax.set_yticklabels([])
    ax.legend(loc="upper right")
    fig.savefig(FIG / "domain_spectra.png")


def slopes():
    df = pd.read_csv(RES / "domain_features.csv")
    cam = df[df.domain == "camera"].set_index("name").spectral_slope
    ai = df[df.domain == "ai"].set_index("name").spectral_slope.loc[cam.index]
    fig, ax = plt.subplots(figsize=(4.6, 4.4))
    lo, hi = 1.6, 4.0
    ax.plot([lo, hi], [lo, hi], color="#" + MUTED, lw=1, ls="--")
    shallower = ai < cam
    ax.scatter(cam[shallower], ai[shallower], s=34, color=COLOR["ai"], edgecolor="white", lw=0.8, label=f"AI shallower ({shallower.sum()})")
    ax.scatter(cam[~shallower], ai[~shallower], s=34, color="#" + MUTED, edgecolor="white", lw=0.8, label=f"AI steeper ({(~shallower).sum()})")
    ax.set(xlim=(lo, hi), ylim=(lo, hi), xlabel="Camera spectral slope α", ylabel="AI spectral slope α", aspect="equal")
    ax.legend(loc="upper left")
    fig.savefig(FIG / "paired_slopes.png")


def residuals(name="multispectral1__Fruit", gain=20):
    clean = np.asarray(Image.open(data.AI / f"{name}.png").convert("RGB"), dtype=float)
    folders = {"DWT-DCT": "dwt-dct", "TrustMark": "trustmark", "PixelSeal": "pixelseal"}
    for method, folder in folders.items():
        marked = np.asarray(Image.open(WM / folder / "ai-output" / f"{name}.png").convert("RGB"), dtype=float)
        r = np.clip(128 + gain * (marked - clean), 0, 255).astype(np.uint8)
        Image.fromarray(r).save(FIG / f"residual_{folder}.png")
    Image.open(data.AI / f"{name}.png").save(FIG / "residual_source.png")


def residual_spectra():
    s = pd.read_csv(RES / "residual_spectra.csv", index_col=0)
    f = s.index.values[1:]
    fig, ax = plt.subplots(figsize=(4.6, 3.6))
    for method in ["DWT-DCT", "TrustMark", "PixelSeal"]:
        p = s[f"{method}|ai"].values[1:]
        ax.plot(f, p / p.sum(), color=COLOR[method], lw=2, label=method)
    for cpd in (1, 2, 4):
        ax.axvline(cpd * 15.5, color="#" + MUTED, lw=0.8, ls=":")
        ax.text(cpd * 15.5 * 0.94, 0.97, f"{cpd} c/deg", color="#" + MUTED, fontsize=8, rotation=90, ha="right", va="top", transform=ax.get_xaxis_transform())
    ax.set(xscale="log", yscale="log", xlabel="Spatial frequency (cycles / image)", ylabel="Share of residual power")
    ax.legend(loc="lower left")
    fig.savefig(FIG / "residual_spectra.png")


def detection_theory():
    rob = pd.read_csv(RES / "robustness_PixelSeal.csv", keep_default_na=False)
    bits = (rob.score * 256).round()
    fig, ax = plt.subplots(figsize=(6.4, 3.9))
    groups = [("Unmarked (all 18 conditions)", rob.image == "clean", "#" + MUTED),
              ("Marked, mild edits", (rob.image == "marked") & ~rob.attack.isin(["JPEG 30", "Noise σ=15"]), COLOR["DWT-DCT"]),
              ("Marked, JPEG 30 / noise σ=15", (rob.image == "marked") & rob.attack.isin(["JPEG 30", "Noise σ=15"]), COLOR["ai"])]
    edges = np.arange(90, 258, 3)
    for label, mask, color in groups:
        ax.hist(bits[mask], edges, density=True, color=color, alpha=0.75, label=label)
    for t, txt in ((231, "rule used: 231"), (180, "alternative: 180")):
        ax.axvline(t, color="#" + INK, lw=1.2, ls="-" if t == 231 else "--")
        ax.text(t - 2, 0.6, txt, transform=ax.get_xaxis_transform(), ha="right", fontsize=9, color="#" + INK)
    ax.set(xlabel="Matching bits (of 256)", yticks=[], xlim=(90, 258))
    ax.legend(loc="upper left", fontsize=9)
    fig.savefig(FIG / "detection_theory.png")


METRICS3 = {"ssim": ("SSIM", True), "scielab": ("S-CIELAB ΔE00", False), "lpips": ("LPIPS", False)}


def matrices():
    from matplotlib.colors import LinearSegmentedColormap
    ramp = LinearSegmentedColormap.from_list("ramp", ["#FFFFFF", "#F6B7B9", "#E5484D", "#8E1F24", "#4A0D10"])
    fig, axes = plt.subplots(1, 3, figsize=(10.5, 3.7))
    for ax, (key, (label, higher)) in zip(axes, METRICS3.items()):
        m = pd.read_csv(data.RESULTS / "matrices" / f"{key}.csv", index_col=0).values
        sim = m if higher else -m
        z = (sim - sim.mean(0)) / sim.std(0)
        im = ax.imshow(z, cmap=ramp, vmin=-2, vmax=3)
        ax.set(title=label, xticks=[], yticks=[], xlabel="AI image", ylabel="Camera image")
        ax.grid(False)
        for spine in ax.spines.values():
            spine.set_visible(False)
    cb = fig.colorbar(im, ax=axes, shrink=0.8, pad=0.02)
    cb.set_label("similarity (z-score per AI column)", color="#" + MUTED, labelpad=10)
    cb.outline.set_visible(False)
    fig.savefig(FIG / "matrices.png")


def distributions():
    fig, axes = plt.subplots(1, 3, figsize=(10.5, 3.3))
    for ax, (key, (label, higher)) in zip(axes, METRICS3.items()):
        m = pd.read_csv(data.RESULTS / "matrices" / f"{key}.csv", index_col=0).values
        true, off = np.diag(m), m[~np.eye(len(m), dtype=bool)]
        bins = np.linspace(min(m.min(), 0), m.max(), 34)
        ax.hist(off, bins, density=True, color="#B9BFCC", label="Mismatched pairs (3,540)")
        ax.hist(true, bins, density=True, color=COLOR["ai"], alpha=0.85, label="True pairs (60)")
        ax.set(title=label, yticks=[], xlabel="higher = more similar" if higher else "lower = more similar")
    fig.legend(*axes[0].get_legend_handles_labels(), loc="lower center", ncol=2, bbox_to_anchor=(0.5, -0.17))
    fig.savefig(FIG / "distributions.png")


if __name__ == "__main__":
    FIG.mkdir(parents=True, exist_ok=True)
    for job in sys.argv[2:] or ["spectra", "slopes", "residuals", "residual_spectra"]:
        globals()[job]()

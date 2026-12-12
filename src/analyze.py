"""Turn the metric matrices into tables and figures under results/ (or results/<comparison>/)."""
import sys

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from matplotlib import colormaps
from scipy import stats
from skimage.color import rgb2lab

from src import data
from src.metrics import METRICS, ssim


COMPARISON = sys.argv[1] if len(sys.argv) > 1 else data.DEFAULT
REF, TEST = data.COMPARISONS[COMPARISON]
R, T = data.LABELS[REF], data.LABELS[TEST]
SOURCE = "photo" if REF == "camera" else f"{R} image"
FIGURES, TABLES = data.results(COMPARISON) / "figures", data.results(COMPARISON) / "tables"
BASELINE, INK, MUTED = "#9b9a94", "#0b0b0b", "#52514e"
RAMP = colormaps["viridis"]
# Categorical colours: n evenly spaced viridis samples, stopping short of the pale yellow end for contrast.
series = lambda n: [RAMP(v) for v in np.linspace(0, 0.85, n)]  # noqa: E731
ACCENT = series(1)[0]
GROUPS = {"hdr": "HDR scenes", "multispectral": "Multispectral scenes"}
SHIFTS = range(11, 60, 11)

plt.rcParams.update({
    "figure.dpi": 150, "savefig.bbox": "tight", "font.size": 9, "axes.titlesize": 10,
    "axes.edgecolor": MUTED, "axes.labelcolor": INK, "xtick.color": MUTED, "ytick.color": MUTED,
    "axes.spines.top": False, "axes.spines.right": False, "axes.grid": True,
    "grid.color": "#e4e3df", "grid.linewidth": 0.6, "axes.axisbelow": True,
    "legend.frameon": False, "figure.facecolor": "#fcfcfb", "axes.facecolor": "#fcfcfb",
})


def family(name):
    return "hdr" if data.group(name) == "hdr" else "multispectral"


def distance(metric, matrix):
    return -matrix if METRICS[metric].HIGHER_IS_BETTER else matrix


def retrieval(metric, matrix):
    d = distance(metric, matrix)
    true = np.diag(d)[None, :]
    off = ~np.eye(len(d), dtype=bool)
    rank = (d < true).sum(0) + 1
    auc = ((d > true) & off).sum(0) / (len(d) - 1)
    baseline = (np.where(off, matrix, 0).sum(0) + np.where(off, matrix, 0).sum(1)) / (2 * (len(d) - 1))
    return rank, auc, baseline


def summarize(matrices):
    rows = []
    for metric, m in matrices.items():
        paired, unpaired = np.diag(m), m[~np.eye(len(m), dtype=bool)]
        rank, auc, baseline = retrieval(metric, m)
        rows.append({
            "metric": METRICS[metric].NAME,
            "paired_mean": paired.mean(), "paired_sd": paired.std(ddof=1), "paired_median": np.median(paired),
            "unpaired_mean": unpaired.mean(), "unpaired_sd": unpaired.std(ddof=1),
            "separation_d": abs(unpaired.mean() - paired.mean()) / unpaired.std(ddof=1),
            "auc": auc.mean(), "top1": (rank == 1).mean(), "top5": (rank <= 5).mean(),
            "median_rank": np.median(rank), "wilcoxon_p": stats.wilcoxon(paired, baseline).pvalue,
        })
    return pd.DataFrame(rows).set_index("metric")


def appearance(rgb):
    lab = rgb2lab(rgb)
    gy, gx = np.gradient(lab[..., 0])
    return {"mean L*": lab[..., 0].mean(), "contrast (sd L*)": lab[..., 0].std(),
            "mean chroma C*": np.hypot(lab[..., 1], lab[..., 2]).mean(),
            "mean a*": lab[..., 1].mean(), "mean b*": lab[..., 2].mean(),
            "sharpness (|∇L*|)": np.hypot(gx, gy).mean()}


def ssim_terms(a, b):
    x, y = ssim.prepare(a), ssim.prepare(b)
    terms, mask = ssim.components(x, y), ssim.textured(x, y)
    return {**dict(zip(["luminance", "contrast", "structure"], terms.mean((1, 2)))),
            "structure (textured)": terms[2][mask].mean(), "textured fraction": mask.mean()}


def per_pair(names, matrices, refs, tests):
    table = pd.DataFrame({"group": [family(n) for n in names],
                          "prompt_words": [len(data.prompt(n).split()) for n in names]}, index=names)
    for metric, m in matrices.items():
        rank, auc, baseline = retrieval(metric, m)
        table[metric], table[f"{metric}_baseline"] = np.diag(m), baseline
        table[f"{metric}_rank"], table[f"{metric}_auc"] = rank, auc
    terms = pd.DataFrame([ssim_terms(r, t) for r, t in zip(refs, tests)], index=names)
    ref_look = pd.DataFrame([appearance(r) for r in refs], index=names)
    test_look = pd.DataFrame([appearance(t) for t in tests], index=names)
    return table.join(terms.add_prefix("ssim_")), terms, ref_look, test_look


def ssim_term_baseline(refs, tests):
    n = len(refs)
    return pd.DataFrame([ssim_terms(refs[i], tests[(i + k) % n]) for k in SHIFTS for i in range(n)])


def appearance_table(ref_look, test_look):
    rows = []
    for col in ref_look:
        diff = test_look[col] - ref_look[col]
        rows.append({"statistic": col, f"{REF}_mean": ref_look[col].mean(), f"{TEST}_mean": test_look[col].mean(),
                     f"mean_diff_{TEST}_minus_{REF}": diff.mean(), f"{TEST}_higher_fraction": (diff > 0).mean(),
                     f"spearman_{REF}_vs_{TEST}": stats.spearmanr(ref_look[col], test_look[col])[0],
                     "wilcoxon_p": stats.wilcoxon(test_look[col], ref_look[col]).pvalue})
    return pd.DataFrame(rows).set_index("statistic")


def drivers(table, ref_look, test_look):
    gaps = (test_look - ref_look).abs().add_prefix("|Δ| ")
    gaps["prompt words"] = table["prompt_words"]
    return pd.DataFrame({METRICS[m].NAME: [stats.spearmanr(table[m], gaps[c])[0] for c in gaps]
                         for m in METRICS}, index=gaps.columns)


def plot_distributions(matrices):
    fig, axes = plt.subplots(1, len(matrices), figsize=(3.25 * len(matrices), 3))
    for ax, (metric, m) in zip(axes, matrices.items()):
        paired, unpaired = np.diag(m), m[~np.eye(len(m), dtype=bool)]
        bins = np.linspace(min(m.min(), 0) if metric == "ssim" else 0, m.max(), 30)
        ax.hist(unpaired, bins, density=True, color=BASELINE, alpha=0.6, label="Mismatched pairs (n=3540)")
        ax.hist(paired, bins, density=True, color=ACCENT, alpha=0.8, label="True pairs (n=60)",
                edgecolor="#fcfcfb", linewidth=0.5)
        ax.axvline(np.median(paired), color=ACCENT, lw=1.5, ls="--")
        ax.axvline(np.median(unpaired), color=MUTED, lw=1.5, ls="--")
        better = "higher" if METRICS[metric].HIGHER_IS_BETTER else "lower"
        ax.set(title=METRICS[metric].NAME, xlabel=f"score ({better} = more similar)", yticks=[])
        ax.grid(axis="y", visible=False)
    fig.legend(*axes[0].get_legend_handles_labels(), loc="lower center", ncol=2, bbox_to_anchor=(0.5, -0.16))
    fig.suptitle(f"True pairs vs. mismatched {R}/{T} pairs (dashed = medians)", color=INK, y=1.04)
    fig.savefig(FIGURES / "distributions.svg")


def plot_matrices(matrices):
    fig, axes = plt.subplots(1, len(matrices), figsize=(3.5 * len(matrices), 3.8))
    for ax, (metric, m) in zip(axes, matrices.items()):
        sim = -distance(metric, m)
        z = (sim - sim.mean(0)) / sim.std(0)
        im = ax.imshow(z, cmap=RAMP, vmin=-2, vmax=3)
        ax.set(title=METRICS[metric].NAME, xlabel=f"{T} image", ylabel=f"{R} image", xticks=[], yticks=[])
        ax.grid(False)
    fig.colorbar(im, ax=axes, shrink=0.8, label=f"similarity, z-scored per {T} column")
    fig.suptitle(f"{R[0].upper() + R[1:]} × {T} similarity matrices: a bright diagonal means true pairs stand out", color=INK)
    fig.savefig(FIGURES / "matrices.svg")


def plot_retrieval(matrices):
    fig, ax = plt.subplots(figsize=(5.5, 3.6))
    ks = np.arange(1, 61)
    for color, (metric, m) in zip(series(len(matrices)), matrices.items()):
        rank = retrieval(metric, m)[0]
        curve = [(rank <= k).mean() for k in ks]
        ax.plot(ks, curve, color=color, lw=2, label=f"{METRICS[metric].NAME} (top-1 {curve[0]:.0%})")
    ax.plot(ks, ks / 60, color=BASELINE, lw=1.5, ls="--", label="chance")
    ax.set(xlim=(1, 60), ylim=(0, 1.02), xlabel=f"k (rank of true {R} image among 60)",
           ylabel=f"fraction of {T} images", title=f"Identifying the source {SOURCE} from its {T} rendition")
    ax.legend(loc="lower right", fontsize=8)
    fig.savefig(FIGURES / "retrieval.svg")


def plot_ssim_terms(terms, baseline):
    terms, baseline = terms.iloc[:, :4], baseline.iloc[:, :4]
    fig, ax = plt.subplots(figsize=(6.5, 3.4))
    for x, col in enumerate(terms):
        jitter = np.random.default_rng(x).uniform(-0.12, 0.12, len(terms))
        ax.scatter(x + jitter, terms[col], s=12, color=ACCENT, alpha=0.7,
                   label="true pairs" if x == 0 else None)
        ax.hlines(baseline[col].mean(), x - 0.3, x + 0.3, color=MUTED, lw=2,
                  label="mismatched-pair mean" if x == 0 else None)
        ax.hlines(terms[col].mean(), x - 0.3, x + 0.3, color=ACCENT, lw=2)
    ax.set(xticks=range(4), xticklabels=[c.replace(" (", "\n(") for c in terms], ylabel="mean over image",
           title="SSIM = luminance × contrast × structure")
    ax.legend(loc="center left", fontsize=8)
    fig.savefig(FIGURES / "ssim_terms.svg")


def plot_metric_pairs(table):
    pairs = [("ssim", "lpips"), ("scielab", "lpips"), ("scielab", "ssim"), ("cielab", "scielab"), ("lpips", "lpips_vgg")]
    fig, axes = plt.subplots(1, len(pairs), figsize=(3.5 * len(pairs), 3.3))
    for ax, (x, y) in zip(axes, pairs):
        for color, (g, label) in zip(series(len(GROUPS)), GROUPS.items()):
            t = table[table.group == g]
            ax.scatter(t[x], t[y], s=16, color=color, label=label, edgecolor="#fcfcfb", linewidth=0.5)
        if (x, y) == ("cielab", "scielab"):
            lim = [0, table[[x, y]].values.max() * 1.05]
            ax.plot(lim, lim, color=BASELINE, ls="--", lw=1)
        rho = stats.spearmanr(table[x], table[y])[0]
        ax.set(xlabel=METRICS[x].NAME, ylabel=METRICS[y].NAME, title=f"Spearman ρ = {rho:.2f}")
    axes[0].legend(fontsize=8)
    fig.suptitle("How the metrics agree on the 60 true pairs", color=INK, y=1.04)
    fig.savefig(FIGURES / "metric_agreement.svg")


def plot_appearance(ref_look, test_look, groups):
    fig, axes = plt.subplots(2, 3, figsize=(11, 6.6))
    for ax, col in zip(axes.flat, ref_look):
        for color, (g, label) in zip(series(len(GROUPS)), GROUPS.items()):
            mask = groups == g
            ax.scatter(ref_look[col][mask], test_look[col][mask], s=16, color=color, label=label,
                       edgecolor="#fcfcfb", linewidth=0.5)
        lo, hi = min(ref_look[col].min(), test_look[col].min()), max(ref_look[col].max(), test_look[col].max())
        ax.plot([lo, hi], [lo, hi], color=BASELINE, ls="--", lw=1)
        ax.set(title=col, xlabel=R, ylabel=T)
    axes[0, 0].legend(fontsize=8)
    fig.suptitle(f"Global image statistics, {T} vs. {R} (dashed = identity)", color=INK)
    fig.tight_layout()
    fig.savefig(FIGURES / "appearance.svg")


def plot_examples(metric, table, names, refs, tests):
    order = table[metric].sort_values(ascending=not METRICS[metric].HIGHER_IS_BETTER).index
    picks = list(order[:3]) + list(order[-3:])
    maps = [METRICS[metric].spatial(refs[names.index(n)], tests[names.index(n)]) for n in picks]
    maps = [1 - m if METRICS[metric].HIGHER_IS_BETTER else m for m in maps]
    vmax = np.percentile(np.concatenate([m.ravel() for m in maps]), 99)
    label = "1 − SSIM map" if metric == "ssim" else f"{METRICS[metric].NAME} map"
    fig, axes = plt.subplots(6, 3, figsize=(7, 14))
    for row, (n, m) in enumerate(zip(picks, maps)):
        i = names.index(n)
        tag = "best" if row < 3 else "worst"
        for ax, img, title in zip(axes[row], [refs[i], tests[i], m], [R, T, label]):
            ax.imshow(img, cmap=RAMP, vmin=0, vmax=vmax) if img.ndim == 2 else ax.imshow(img)
            ax.set(xticks=[], yticks=[], title=title if row in (0, 3) else "")
            ax.grid(False)
        axes[row, 0].set_ylabel(f"{tag}: {n.split('__')[1]}\n{table.loc[n, metric]:.3f}", fontsize=8)
    fig.suptitle(f"{METRICS[metric].NAME}: three most and three least similar pairs (brighter map = more different)",
                 color=INK, fontsize=10, y=1.01)
    fig.tight_layout()
    fig.savefig(FIGURES / f"examples_{metric}.svg")
    plt.close(fig)


def main():
    FIGURES.mkdir(parents=True, exist_ok=True)
    TABLES.mkdir(parents=True, exist_ok=True)
    names = data.names(COMPARISON)
    matrices = {m: pd.read_csv(data.results(COMPARISON) / "matrices" / f"{m}.csv", index_col=0).loc[names, names].values
                for m in METRICS}
    refs = [data.load(data.FOLDERS[REF], n) for n in names]
    tests = [data.load(data.FOLDERS[TEST], n) for n in names]

    summary = summarize(matrices)
    table, terms, ref_look, test_look = per_pair(names, matrices, refs, tests)
    term_baseline = ssim_term_baseline(refs, tests)
    looks = appearance_table(ref_look, test_look)
    groups = table.groupby("group")[list(METRICS)].agg(["mean", "median"])
    groups_p = pd.Series({m: stats.mannwhitneyu(*[table[table.group == g][m] for g in GROUPS]).pvalue
                          for m in METRICS}, name="mannwhitney_p")
    agreement = table[list(METRICS)].corr("spearman")
    driver = drivers(table, ref_look, test_look)
    terms_summary = pd.DataFrame({"true_pairs": terms.mean(), "mismatched_pairs": term_baseline.mean()})

    outputs = {"summary": summary, "per_pair": table, "appearance": looks, "groups": groups,
               "groups_test": groups_p, "metric_agreement": agreement, "drivers": driver,
               "ssim_terms": terms_summary,
               f"appearance_{REF}": ref_look, f"appearance_{TEST}": test_look}
    for name, df in outputs.items():
        df.to_csv(TABLES / f"{name}.csv", float_format="%.4f")

    plot_distributions(matrices)
    plot_matrices(matrices)
    plot_retrieval(matrices)
    plot_ssim_terms(terms, term_baseline)
    plot_metric_pairs(table)
    plot_appearance(ref_look, test_look, table.group.values)
    for metric in METRICS:
        plot_examples(metric, table, names, refs, tests)

    with pd.option_context("display.width", 200, "display.precision", 4, "display.max_columns", 20):
        for name in ["summary", "ssim_terms", "appearance", "groups", "groups_test", "metric_agreement", "drivers"]:
            print(f"\n== {name} ==\n{outputs[name]}")


if __name__ == "__main__":
    main()

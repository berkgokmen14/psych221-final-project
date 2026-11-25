"""Turn the metric matrices into tables and figures under results/."""
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from matplotlib.colors import LinearSegmentedColormap
from scipy import stats
from skimage.color import rgb2lab

from src import data
from src.metrics import METRICS, ssim


FIGURES, TABLES = data.RESULTS / "figures", data.RESULTS / "tables"
SERIES = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100"]
BASELINE, INK, MUTED = "#9b9a94", "#0b0b0b", "#52514e"
RAMP = LinearSegmentedColormap.from_list("ramp", ["#fcfcfb", "#86b6ef", "#2a78d6", "#104281", "#0d366b"])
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


def per_pair(names, matrices, cams, ais):
    table = pd.DataFrame({"group": [family(n) for n in names],
                          "prompt_words": [len(data.prompt(n).split()) for n in names]}, index=names)
    for metric, m in matrices.items():
        rank, auc, baseline = retrieval(metric, m)
        table[metric], table[f"{metric}_baseline"] = np.diag(m), baseline
        table[f"{metric}_rank"], table[f"{metric}_auc"] = rank, auc
    terms = pd.DataFrame([ssim_terms(c, a) for c, a in zip(cams, ais)], index=names)
    cam_look = pd.DataFrame([appearance(c) for c in cams], index=names)
    ai_look = pd.DataFrame([appearance(a) for a in ais], index=names)
    return table.join(terms.add_prefix("ssim_")), terms, cam_look, ai_look


def ssim_term_baseline(cams, ais):
    n = len(cams)
    return pd.DataFrame([ssim_terms(cams[i], ais[(i + k) % n]) for k in SHIFTS for i in range(n)])


def appearance_table(cam_look, ai_look):
    rows = []
    for col in cam_look:
        diff = ai_look[col] - cam_look[col]
        rows.append({"statistic": col, "camera_mean": cam_look[col].mean(), "ai_mean": ai_look[col].mean(),
                     "mean_diff_ai_minus_camera": diff.mean(), "ai_higher_fraction": (diff > 0).mean(),
                     "spearman_camera_vs_ai": stats.spearmanr(cam_look[col], ai_look[col])[0],
                     "wilcoxon_p": stats.wilcoxon(ai_look[col], cam_look[col]).pvalue})
    return pd.DataFrame(rows).set_index("statistic")


def drivers(table, cam_look, ai_look):
    gaps = (ai_look - cam_look).abs().add_prefix("|Δ| ")
    gaps["prompt words"] = table["prompt_words"]
    return pd.DataFrame({METRICS[m].NAME: [stats.spearmanr(table[m], gaps[c])[0] for c in gaps]
                         for m in METRICS}, index=gaps.columns)


def plot_distributions(matrices):
    fig, axes = plt.subplots(1, 4, figsize=(13, 3))
    for ax, (metric, m) in zip(axes, matrices.items()):
        paired, unpaired = np.diag(m), m[~np.eye(len(m), dtype=bool)]
        bins = np.linspace(min(m.min(), 0) if metric == "ssim" else 0, m.max(), 30)
        ax.hist(unpaired, bins, density=True, color=BASELINE, alpha=0.6, label="Mismatched pairs (n=3540)")
        ax.hist(paired, bins, density=True, color=SERIES[0], alpha=0.8, label="True pairs (n=60)",
                edgecolor="#fcfcfb", linewidth=0.5)
        ax.axvline(np.median(paired), color=SERIES[0], lw=1.5, ls="--")
        ax.axvline(np.median(unpaired), color=MUTED, lw=1.5, ls="--")
        better = "higher" if METRICS[metric].HIGHER_IS_BETTER else "lower"
        ax.set(title=METRICS[metric].NAME, xlabel=f"score ({better} = more similar)", yticks=[])
        ax.grid(axis="y", visible=False)
    fig.legend(*axes[0].get_legend_handles_labels(), loc="lower center", ncol=2, bbox_to_anchor=(0.5, -0.16))
    fig.suptitle("True pairs vs. mismatched camera/AI pairs (dashed = medians)", color=INK, y=1.04)
    fig.savefig(FIGURES / "distributions.png")


def plot_matrices(matrices):
    fig, axes = plt.subplots(1, 4, figsize=(14, 3.8))
    for ax, (metric, m) in zip(axes, matrices.items()):
        sim = -distance(metric, m)
        z = (sim - sim.mean(0)) / sim.std(0)
        im = ax.imshow(z, cmap=RAMP, vmin=-2, vmax=3)
        ax.set(title=METRICS[metric].NAME, xlabel="AI image", ylabel="camera image", xticks=[], yticks=[])
        ax.grid(False)
    fig.colorbar(im, ax=axes, shrink=0.8, label="similarity, z-scored per AI column")
    fig.suptitle("Camera × AI similarity matrices: a dark diagonal means true pairs stand out", color=INK)
    fig.savefig(FIGURES / "matrices.png")


def plot_retrieval(matrices):
    fig, ax = plt.subplots(figsize=(5.5, 3.6))
    ks = np.arange(1, 61)
    for color, (metric, m) in zip(SERIES, matrices.items()):
        rank = retrieval(metric, m)[0]
        curve = [(rank <= k).mean() for k in ks]
        ax.plot(ks, curve, color=color, lw=2, label=f"{METRICS[metric].NAME} (top-1 {curve[0]:.0%})")
    ax.plot(ks, ks / 60, color=BASELINE, lw=1.5, ls="--", label="chance")
    ax.set(xlim=(1, 60), ylim=(0, 1.02), xlabel="k (rank of true camera image among 60)",
           ylabel="fraction of AI images", title="Identifying the source photo from its AI rendition")
    ax.legend(loc="lower right", fontsize=8)
    fig.savefig(FIGURES / "retrieval.png")


def plot_ssim_terms(terms, baseline):
    terms, baseline = terms.iloc[:, :4], baseline.iloc[:, :4]
    fig, ax = plt.subplots(figsize=(6.5, 3.4))
    for x, col in enumerate(terms):
        jitter = np.random.default_rng(x).uniform(-0.12, 0.12, len(terms))
        ax.scatter(x + jitter, terms[col], s=12, color=SERIES[0], alpha=0.7,
                   label="true pairs" if x == 0 else None)
        ax.hlines(baseline[col].mean(), x - 0.3, x + 0.3, color=MUTED, lw=2,
                  label="mismatched-pair mean" if x == 0 else None)
        ax.hlines(terms[col].mean(), x - 0.3, x + 0.3, color=SERIES[0], lw=2)
    ax.set(xticks=range(4), xticklabels=[c.replace(" (", "\n(") for c in terms], ylabel="mean over image",
           title="SSIM = luminance × contrast × structure")
    ax.legend(loc="center left", fontsize=8)
    fig.savefig(FIGURES / "ssim_terms.png")


def plot_metric_pairs(table):
    pairs = [("ssim", "lpips"), ("scielab", "lpips"), ("scielab", "ssim"), ("cielab", "scielab")]
    fig, axes = plt.subplots(1, 4, figsize=(14, 3.3))
    for ax, (x, y) in zip(axes, pairs):
        for color, (g, label) in zip(SERIES, GROUPS.items()):
            t = table[table.group == g]
            ax.scatter(t[x], t[y], s=16, color=color, label=label, edgecolor="#fcfcfb", linewidth=0.5)
        if (x, y) == ("cielab", "scielab"):
            lim = [0, table[[x, y]].values.max() * 1.05]
            ax.plot(lim, lim, color=BASELINE, ls="--", lw=1)
        rho = stats.spearmanr(table[x], table[y])[0]
        ax.set(xlabel=METRICS[x].NAME, ylabel=METRICS[y].NAME, title=f"Spearman ρ = {rho:.2f}")
    axes[0].legend(fontsize=8)
    fig.suptitle("How the metrics agree on the 60 true pairs", color=INK, y=1.04)
    fig.savefig(FIGURES / "metric_agreement.png")


def plot_appearance(cam_look, ai_look, groups):
    fig, axes = plt.subplots(2, 3, figsize=(11, 6.6))
    for ax, col in zip(axes.flat, cam_look):
        for color, (g, label) in zip(SERIES, GROUPS.items()):
            mask = groups == g
            ax.scatter(cam_look[col][mask], ai_look[col][mask], s=16, color=color, label=label,
                       edgecolor="#fcfcfb", linewidth=0.5)
        lo, hi = min(cam_look[col].min(), ai_look[col].min()), max(cam_look[col].max(), ai_look[col].max())
        ax.plot([lo, hi], [lo, hi], color=BASELINE, ls="--", lw=1)
        ax.set(title=col, xlabel="camera", ylabel="AI")
    axes[0, 0].legend(fontsize=8)
    fig.suptitle("Global image statistics, AI vs. camera (dashed = identity)", color=INK)
    fig.tight_layout()
    fig.savefig(FIGURES / "appearance.png")


def plot_examples(metric, table, names, cams, ais):
    order = table[metric].sort_values(ascending=not METRICS[metric].HIGHER_IS_BETTER).index
    picks = list(order[:3]) + list(order[-3:])
    maps = [METRICS[metric].spatial(cams[names.index(n)], ais[names.index(n)]) for n in picks]
    maps = [1 - m if METRICS[metric].HIGHER_IS_BETTER else m for m in maps]
    vmax = np.percentile(np.concatenate([m.ravel() for m in maps]), 99)
    label = "1 − SSIM map" if metric == "ssim" else f"{METRICS[metric].NAME} map"
    fig, axes = plt.subplots(6, 3, figsize=(7, 14))
    for row, (n, m) in enumerate(zip(picks, maps)):
        i = names.index(n)
        tag = "best" if row < 3 else "worst"
        for ax, img, title in zip(axes[row], [cams[i], ais[i], m], ["camera", "AI", label]):
            ax.imshow(img, cmap=RAMP, vmin=0, vmax=vmax) if img.ndim == 2 else ax.imshow(img)
            ax.set(xticks=[], yticks=[], title=title if row in (0, 3) else "")
            ax.grid(False)
        axes[row, 0].set_ylabel(f"{tag}: {n.split('__')[1]}\n{table.loc[n, metric]:.3f}", fontsize=8)
    fig.suptitle(f"{METRICS[metric].NAME}: three most and three least similar pairs (darker map = more different)",
                 color=INK, fontsize=10, y=1.01)
    fig.tight_layout()
    fig.savefig(FIGURES / f"examples_{metric}.png")
    plt.close(fig)


def main():
    FIGURES.mkdir(parents=True, exist_ok=True)
    TABLES.mkdir(parents=True, exist_ok=True)
    names = data.names()
    matrices = {m: pd.read_csv(data.RESULTS / "matrices" / f"{m}.csv", index_col=0).loc[names, names].values
                for m in METRICS}
    cams = [data.load(data.CAMERA, n) for n in names]
    ais = [data.load(data.AI, n) for n in names]

    summary = summarize(matrices)
    table, terms, cam_look, ai_look = per_pair(names, matrices, cams, ais)
    term_baseline = ssim_term_baseline(cams, ais)
    looks = appearance_table(cam_look, ai_look)
    groups = table.groupby("group")[list(METRICS)].agg(["mean", "median"])
    groups_p = pd.Series({m: stats.mannwhitneyu(*[table[table.group == g][m] for g in GROUPS]).pvalue
                          for m in METRICS}, name="mannwhitney_p")
    agreement = table[list(METRICS)].corr("spearman")
    driver = drivers(table, cam_look, ai_look)
    terms_summary = pd.DataFrame({"true_pairs": terms.mean(), "mismatched_pairs": term_baseline.mean()})

    outputs = {"summary": summary, "per_pair": table, "appearance": looks, "groups": groups,
               "groups_test": groups_p, "metric_agreement": agreement, "drivers": driver,
               "ssim_terms": terms_summary,
               "appearance_camera": cam_look, "appearance_ai": ai_look}
    for name, df in outputs.items():
        df.to_csv(TABLES / f"{name}.csv", float_format="%.4f")

    plot_distributions(matrices)
    plot_matrices(matrices)
    plot_retrieval(matrices)
    plot_ssim_terms(terms, term_baseline)
    plot_metric_pairs(table)
    plot_appearance(cam_look, ai_look, table.group.values)
    for metric in METRICS:
        plot_examples(metric, table, names, cams, ais)

    with pd.option_context("display.width", 200, "display.precision", 4, "display.max_columns", 20):
        for name in ["summary", "ssim_terms", "appearance", "groups", "groups_test", "metric_agreement", "drivers"]:
            print(f"\n== {name} ==\n{outputs[name]}")


if __name__ == "__main__":
    main()

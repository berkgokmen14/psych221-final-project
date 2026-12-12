# AI-Generated vs. Watermarked AI-Generated Images: A Similarity-Metric Analysis

## 1. Question

The `watermark` branch embeds three invisible watermarks into each of the 60 AI-generated images: **DWT-DCT**, **TrustMark Q** and **PixelSeal**.
This report reruns the camera-vs-AI pipeline from [REPORT.md](REPORT.md) with the unmarked AI image as the reference and
the watermarked copy as the test image. It asks:

1. How much does each watermark change the image, according to **SSIM**, **S-CIELAB**, **CIELAB ΔE00** and **LPIPS**?
2. Is the change below perceptual thresholds, and how does it compare with the camera-vs-AI generation gap?
3. Which images show each watermark most, and do the metrics agree on that?

## 2. Data

| Set | Count | Source |
|---|---|---|
| AI-generated (reference) | 60 | `datasets/project-datasets-png/ai/pngs/` |
| DWT-DCT marked | 60 | `watermark/dwt-dct/ai-output/` (64-bit marker, Haar DWT + 4×4 DCT, quantisation step 12) |
| TrustMark Q marked | 60 | `watermark/trustmark/ai-output/` (100-bit BCH-coded payload `P221`) |
| PixelSeal marked | 60 | `watermark/pixelseal/ai-output/` (256-bit payload, JND-weighted luma residual) |

All images are 512×512 sRGB PNGs with matching filenames, so every scene has one true pair per watermark.

## 3. Pipeline changes

The pipeline is the same code as before. It now takes a *comparison* argument, and the default reproduces the original run.

```
src/data.py      FOLDERS, LABELS and COMPARISONS: camera-vs-ai (default), ai-vs-dwt-dct, ai-vs-trustmark, ai-vs-pixelseal
src/compute.py   python -m src.compute <metric> [comparison]   → results/<comparison>/matrices/<metric>.csv
src/analyze.py   python -m src.analyze [comparison]             → results/<comparison>/{tables,figures}/
Makefile         make watermark            (all three; or make watermark-dwt-dct, watermark-trustmark, watermark-pixelseal)
results/
  matrices/ tables/ figures/                camera vs. AI (unchanged location)
  ai-vs-dwt-dct/{matrices,tables,figures}   AI vs. DWT-DCT marked
  ai-vs-trustmark/...                       AI vs. TrustMark marked
  ai-vs-pixelseal/...                       AI vs. PixelSeal marked
```

Each comparison writes the same files as the original: 5 matrices, 10 tables and 11 figures. Table columns are named
after the two sets, for example `ai_mean`, `trustmark_mean` and `mean_diff_trustmark_minus_ai` in `appearance.csv`.
Rerunning `python -m src.analyze` on the existing camera-vs-AI matrices reproduces every committed table and figure
byte-for-byte. The metric implementations and evaluation design (§3.1–3.2 of REPORT.md) are unchanged. The
`prompt_words` driver is still reported, but it carries no meaning here because both images come from the same prompt.

## 4. Results at a glance

| Watermark | SSIM ↑ | S-CIELAB ΔE00 ↓ | CIELAB ΔE00 ↓ | LPIPS ↓ | LPIPS (VGG) ↓ |
|---|---|---|---|---|---|
| DWT-DCT | 0.9949 ± 0.0012 | 0.311 ± 0.077 | 0.559 ± 0.109 | 0.0069 ± 0.0062 | 0.044 ± 0.034 |
| TrustMark | 0.9940 ± 0.0036 | 0.391 ± 0.096 | 0.402 ± 0.058 | **0.0025** ± 0.0007 | **0.028** ± 0.010 |
| PixelSeal | 0.9891 ± 0.0148 | **0.274** ± 0.047 | **0.247** ± 0.058 | 0.0059 ± 0.0041 | 0.038 ± 0.024 |
| *Camera vs. AI, true pairs (REPORT.md)* | *0.533* | *11.85* | *11.23* | *0.477* | *0.546* |

(Mean ± sd over the 60 true pairs. For every watermark and metric: AUC = 1.000, top-1 = 100%, Wilcoxon p < 10⁻¹⁰.
Mismatched AI-vs-marked pairs give SSIM ≈ 0.33, S-CIELAB ≈ 26.2, LPIPS ≈ 0.76, close to the camera-vs-AI baseline.)

![distributions](../results/ai-vs-pixelseal/figures/distributions.svg)

**Headline:** all three watermarks stay below one just-noticeable difference. The worst single image is TrustMark's
`EsserBlocks` at S-CIELAB ΔE00 0.65, against a JND of about 1. The mean colour difference is 30–43× smaller than the
generator's error, and the mean LPIPS is 70–190× smaller. No metric ranks the watermarks the same way:

- **PixelSeal** has the lowest colour error (S-CIELAB 0.27, CIELAB 0.25), but the lowest and most variable SSIM.
- **TrustMark** has the lowest LPIPS (0.0025) and the most uniform score across images, but the highest S-CIELAB.
- **DWT-DCT** sits between them. Its CIELAB error (0.56) almost halves under S-CIELAB (0.31).

## 5. Analysis

### 5.1 Retrieval is trivial, and a universal threshold now exists

Camera-vs-AI retrieval relied on *ranking*, because 20% of mismatched pairs beat the worst true pair under LPIPS. Here
the two distributions are separated by an order of magnitude:

| Watermark | Worst true LPIPS | Best mismatched LPIPS | Worst true S-CIELAB | Best mismatched S-CIELAB |
|---|---|---|---|---|
| DWT-DCT | 0.031 | 0.501 | 0.53 | 5.34 |
| TrustMark | 0.005 | 0.509 | 0.65 | 5.26 |
| PixelSeal | 0.018 | 0.512 | 0.41 | 5.38 |

A single cut-off, such as LPIPS < 0.1 or ΔE00 < 1, labels every pair correctly. LPIPS (VGG) needs a higher cut-off
(worst true pair 0.18 for DWT-DCT, best mismatched pair 0.53). VGG scores the watermarks 6–11× higher than AlexNet
does, but ranks them the same way (TrustMark < PixelSeal < DWT-DCT). On a 10-image sample, the extra score comes from VGG's
deep layers (3–5), not its first layer, so the perturbation is amplified through VGG's deeper conv stack rather than seen at pixel scale. The separation d′ reaches 6.5–8.2 for
SSIM and LPIPS, against 1.8 and 3.2 for camera vs. AI. All four metrics confirm that the watermarks preserve scene identity
completely. That is expected, but it confirms that the full-matrix design behaves sensibly at the other extreme.

![matrices](../results/ai-vs-trustmark/figures/matrices.svg)

### 5.2 SSIM: structure is preserved, so luminance decides

| SSIM term (image mean) | DWT-DCT | TrustMark | PixelSeal | Camera vs. AI |
|---|---|---|---|---|
| Luminance `l` | 0.9996 | 0.9972 | **0.9927** | 0.853 |
| Contrast `c` | 0.9992 | 0.9995 | 0.9995 | 0.843 |
| Structure `s` (all windows) | 0.9961 | 0.9972 | 0.9967 | 0.694 |
| Structure `s` (textured windows) | 0.9990 | 0.9993 | 0.9985 | 0.156 |

![ssim terms](../results/ai-vs-pixelseal/figures/ssim_terms.svg)

- **Local correlation in textured windows is 0.999.** For camera vs. AI it was 0.16, no better than unrelated images.
  The watermarks keep pixel structure intact; the generator does not.
- **PixelSeal's lower SSIM comes from the luminance term.** It shifts local mean brightness slightly (see §6), and the
  luminance term is most sensitive to that where the image is dark.
- **The textured fraction is 0.23.** About a quarter of 11×11 windows in the AI images have real texture, against 9%
  of windows textured in *both* camera and AI images. This is another view of the generator's sharpness bias.

### 5.3 Dark, flat scenes: best for generation, worst for watermarking

In REPORT.md the darkest, flattest scenes (`MemorialChurchInterior`, `sunset5`) were the best camera-vs-AI matches.
Here they are the hardest images in which to hide a watermark:

| Watermark | Lowest SSIM | Highest S-CIELAB | Highest LPIPS |
|---|---|---|---|
| DWT-DCT | MemorialChurchInterior 0.991, sunset1, buildingInside4 | church3_p 0.53, AfricanAmericanMale, shadow1 | sunset1 0.031, sunset5, JapaneseDoll |
| TrustMark | MemorialChurchInterior 0.979, tree2, Peppers | EsserBlocks 0.65, StuffedAnimals, glare1 | church1 0.0049, MemorialChurchInterior, bikes |
| PixelSeal | MemorialChurchInterior 0.917, bikes, sunset1 | MemorialChurchInterior 0.41, office1, bikes | MemorialChurchInterior 0.018, church1, sunset5 |

Spearman correlation between each metric and properties of the unmarked AI image:

| | SSIM vs mean L\* | LPIPS vs mean L\* | SSIM vs textured fraction | LPIPS vs textured fraction |
|---|---|---|---|---|
| DWT-DCT | +0.48 | −0.55 | **+0.86** | −0.69 |
| TrustMark | +0.58 | −0.66 | −0.07 | −0.38 |
| PixelSeal | **+0.88** | **−0.74** | +0.27 | −0.46 |

A watermark perturbation of roughly fixed size is a larger *relative* change in a dark, low-contrast image.
SSIM's luminance and contrast terms and LPIPS's normalised features both respond to relative change, so dark, flat
images score worst. Texture masks the perturbation: for DWT-DCT, the share of textured windows explains most of the
SSIM variation (ρ = +0.86). The multispectral studio scenes are brighter and more colourful, and they score better than
the HDR outdoor scenes for PixelSeal on SSIM, CIELAB and LPIPS (Mann–Whitney p ≤ 0.007), and for DWT-DCT on S-CIELAB
(p = 0.003).

![pixelseal ssim examples](../results/ai-vs-pixelseal/figures/examples_ssim.svg)

### 5.4 S-CIELAB vs. CIELAB: the spatial filter separates the designs

The S-CIELAB/CIELAB ratio is an image-by-image probe of where each watermark puts its energy relative to the human
contrast-sensitivity filter:

| Watermark | Mean S-CIELAB / CIELAB | Interpretation |
|---|---|---|
| DWT-DCT | **0.55** | Energy at mid-to-high spatial frequencies, which the S-CIELAB filters attenuate |
| TrustMark | 0.97 | Residual predicted at 256×256 and upsampled: mostly low-frequency, so the filter gives little discount |
| PixelSeal | 1.13 | Energy below about 2 cycles/deg, where the S-CIELAB luminance filter slightly *amplifies* differences |

For camera vs. AI, S-CIELAB and CIELAB agreed almost perfectly (ρ = 0.98) because generation errors are low-frequency.
For watermarks, the agreement drops to ρ = 0.65–0.83, and the spatial model clearly ranks the designs differently. Its
human-vision model matters more for small, structured perturbations than for large content errors.

![trustmark scielab examples](../results/ai-vs-trustmark/figures/examples_scielab.svg)

### 5.5 The metrics disagree about where a watermark is visible

| Spearman ρ across the 60 pairs | SSIM–LPIPS | S-CIELAB–LPIPS | S-CIELAB–CIELAB |
|---|---|---|---|
| DWT-DCT | −0.81 | +0.41 | +0.82 |
| TrustMark | −0.30 | **−0.74** | +0.65 |
| PixelSeal | −0.78 | +0.09 | +0.83 |
| *Camera vs. AI* | *−0.72* | *+0.58* | *+0.98* |

For TrustMark, S-CIELAB and LPIPS rank the images in nearly *opposite* order. TrustMark's S-CIELAB error grows with
image lightness (ρ = +0.84) and chroma (+0.75): its worst images are the bright, saturated blocks and toys. Its LPIPS
error shrinks with both (−0.66 and −0.75): its worst images are dark churches. Near threshold, "where is the watermark
most visible?" depends on the metric's model of vision. Only a human study could settle it.

![metric agreement](../results/ai-vs-trustmark/figures/metric_agreement.svg)

## 6. Global appearance: small but systematic shifts

| Statistic | DWT-DCT − AI | TrustMark − AI | PixelSeal − AI |
|---|---|---|---|
| Mean L\* | +0.001 (p = 0.58) | **−0.209**, darker in 100% (p < 10⁻⁶) | **+0.082**, brighter in 83% (p < 10⁻⁶) |
| Contrast (sd L\*) | +0.004 (p = 0.007) | −0.075, lower in 93% | −0.005 (p = 0.35) |
| Mean chroma C\* | **−0.103**, lower in 88% (p < 10⁻⁶) | −0.017 (p = 0.008) | −0.004 (p = 0.75) |
| Mean b\* | −0.120, lower in 85% | −0.018 | −0.006 (p = 0.58) |
| Sharpness (mean \|∇L\*\|) | **+0.038 (+2.0%)**, sharper in 100% | +0.001 (p = 0.11) | +0.015, sharper in 95% |

Rank order is preserved for every statistic (ρ ≥ 0.999). The shifts are tiny next to the generator's own biases, which
were −2.4 L\*, +2.0 b\* and +17% sharpness. They are also systematic, and each method has its own signature:

- **DWT-DCT adds edge energy and removes a little colour.** It sharpens every image, as expected from adding quantised
  mid-frequency DCT coefficients. It also desaturates 88% of images. That is unexpected for a luma-only embedding;
  a likely cause, not tested here, is 8-bit rounding in the RGB→YUV→RGB round trip.
- **TrustMark darkens every image by about 0.2 L\*,** even though the encoder removes the residual's per-channel mean
  before upsampling. Clipping and rounding after the residual is added are plausible causes.
- **PixelSeal brightens most images slightly** and adds a little edge energy, consistent with a luma-only residual
  concentrated on edges.

These signatures drive the per-image scores. For DWT-DCT and PixelSeal, LPIPS correlates most with the sharpness change
(ρ = 0.70 and 0.68), and DWT-DCT's S-CIELAB error correlates with its a\* shift (0.74).

![appearance](../results/ai-vs-dwt-dct/figures/appearance.svg)

## 7. Conclusions

1. **All three watermarks are imperceptible by every metric:** SSIM ≥ 0.91 for every image, ΔE00 < 0.65 (below one
   JND), and LPIPS ≤ 0.031. The mean perceptual cost is 30–190× smaller than the generator's error.
2. **None is best on every metric.** PixelSeal has the lowest colour error, TrustMark the lowest LPIPS and the most
   uniform cost across images, and DWT-DCT hides best under the human spatial filter (S-CIELAB/CIELAB = 0.55).
3. **Image content decides visibility.** Dark, flat scenes, which were the easiest generation targets, expose
   watermarks most. Textured scenes mask them.
4. **The metrics disagree near threshold.** For TrustMark, S-CIELAB and LPIPS rank images in opposite order
   (ρ = −0.74). The spatial colour model matters much more here than for generation errors.
5. **Each method leaves a measurable global signature:** DWT-DCT sharpens and desaturates, TrustMark darkens, and
   PixelSeal brightens and sharpens. All are far below visibility, but they are consistent enough to use for forensics.

## 8. Limitations and next steps

- **Metric scores are not visibility.** No metric was calibrated on near-threshold watermark residuals. A 2AFC
  detection study, ideally on the dark scenes, would test the S-CIELAB vs. LPIPS disagreement directly.
- **Display and viewing conditions.** S-CIELAB assumes 33 pixels/degree. Viewed closer, or zoomed, DWT-DCT's
  higher-frequency pattern would become relatively more visible.
- **Watermark strength is fixed.** Each method ran at its default strength. Sweeping strength would trace a
  visibility–robustness curve for each method.
- **Only the AI set is analysed.** The camera-image copies in `watermark/*/output/` were made with an older DWT-DCT
  encoder that changes about 1.6% of pixels by more than 20 levels. They should be regenerated before running a
  camera-vs-marked comparison.
- **Causes of the appearance signatures are hypotheses.** Re-encoding without the 8-bit round trip would test them.

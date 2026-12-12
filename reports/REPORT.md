# Camera-Captured vs. Prompt-Generated Images: A Similarity-Metric Analysis

## 1. Question

Each of the 60 camera-captured (ground-truth) images in `datasets/` has an AI-generated counterpart that was produced
from a long, highly detailed text description of that photograph (≈1,040 words per prompt, specifying layout in pixel
coordinates, exposure, colour cast, textures and objects). This report asks:

1. How similar is each AI image to its source photograph, according to three standard image-similarity metrics:
   **SSIM**, **S-CIELAB** and **LPIPS**?
2. Is that similarity meaningful, i.e. is an AI image more similar to *its* photograph than to unrelated photographs?
3. What aspects of the images do the generator get right, what does it get systematically wrong, and what does each
   metric actually respond to?

## 2. Data

| Set | Count | Notes |
|---|---|---|
| Camera-captured | 60 | ISETCam multispectral/HDR scenes, rendered to sRGB with per-image max-XYZ normalisation, 512×512 centre crop |
| AI-generated | 60 | One image per prompt, generated at 1254×1254, bicubic-resized and centre-cropped to 512×512 |
| Prompts | 60 | 978–1,123 words (mean 1,042) |

Scenes come from two ISETCam collections: 41 **HDR** scenes (mostly outdoor Stanford campus: foliage, buildings,
shadows, sunsets) and 19 **multispectral** scenes (mostly indoor studio objects: fruit, faces, flowers, books, a
Macbeth chart). The 63 physically rendered images form an independent collection with no AI counterparts, so they are
not part of this paired analysis.

## 3. Pipeline

```
Makefile                 setup → metrics → analysis
environment.yml         local conda env spec (created at .conda/)
src/
  data.py                paths, image loading, scene names, prompts
  compute.py             60×60 score matrix for one metric (rows = camera, columns = AI)
  analyze.py             statistics, tables and figures
  metrics/
    ssim.py              SSIM with its luminance / contrast / structure terms
    scielab.py           S-CIELAB (spatial CIELAB) with CIEDE2000
    cielab.py            plain per-pixel CIEDE2000 (S-CIELAB without the spatial filter)
    lpips.py             LPIPS, AlexNet backbone (feature-cached full-matrix scoring)
    lpips_vgg.py         LPIPS, VGG-16 backbone
  lpips_layers.py        per-layer split of LPIPS for both backbones (`make lpips-layers`)
results/
  matrices/<metric>.csv  full camera × AI score matrices
  matrices/lpips_layers_<net>.npy  per-layer camera × AI LPIPS terms (5 × 60 × 60)
  tables/*.csv           summary, per-pair, appearance, agreement, drivers, group, lpips_layers tables
  figures/*.svg          figures referenced below
```

Run `make setup` once to create the local conda env in `.conda/`, then `make` (or `make -j4 metrics && make analysis`). The four
original matrices take about 12 minutes on a 12-core CPU when computed in parallel. LPIPS (VGG) adds about 10
minutes, and the analysis takes about 40 seconds. `make clean`
removes `results/`.

### 3.1 Metric implementations

**SSIM** (Wang et al., 2004). Computed on luma (`skimage.color.rgb2gray`) with an 11-tap Gaussian window (σ = 1.5),
K₁ = 0.01, K₂ = 0.03, and a 5-pixel border excluded. The implementation computes the three terms explicitly
(luminance `l`, contrast `c`, structure `s`, with C₃ = C₂/2) so that SSIM = mean(l·c·s). It reproduces
`skimage.metrics.structural_similarity` to machine precision.

**S-CIELAB** (Zhang & Wandell, 1997). sRGB → linear → XYZ (D65) → opponent space (O₁ luminance, O₂ red–green,
O₃ blue–yellow) using the Zhang–Wandell matrix. Each opponent channel is convolved with its sum-of-Gaussians kernel
`Σ wᵢ·exp(−r²/sᵢ²)`, using the published weights and spreads in degrees of visual angle (luminance: 0.05°, 0.225°,
7.0°; red–green: 0.0685°, 0.826°; blue–yellow: 0.092°, 0.6451°). The result goes back to XYZ and then CIELAB with the
D65 white point. The per-pixel difference is **CIEDE2000**, ISETCam's default. **Viewing geometry:** a 96 dpi
display viewed from 50 cm, which gives 33 pixels per degree. Each 512-pixel image then spans about 15.5° and the
Nyquist limit is 16.5 cycles/deg. Checks run on the implementation:
- a uniform field passes through the filter unchanged;
- an identical pair scores 0;
- additive pixel noise (σ = 0.05) drops from ΔE 9.5 (CIELAB) to 1.6 (S-CIELAB);
- a 3-pixel shift drops from 5.4 to 2.4;
- a global 30% exposure change is essentially unchanged (9.80 vs. 9.74).

**CIELAB ΔE00**, as a reference. It is the same colour-difference computation without spatial filtering. Comparing
it with S-CIELAB isolates what the human-vision spatial model contributes.

**LPIPS** (Zhang et al., 2018). The `lpips` package (v0.1 linear calibration), inputs scaled to [−1, 1], run with
both of its standard backbones: **AlexNet** (the package default) and **VGG-16**. Each image's normalised features
are computed once and reused for all 60 of its pairings. This reproduces `lpips.LPIPS.forward` to within 1×10⁻⁷ and
brings the VGG matrix from about 2.4 h to about 10 min on CPU.

### 3.2 Evaluation design

The AI images are compositionally faithful but are **not pixel-registered** to the photographs: objects sit tens of
pixels away from their true positions, and textures such as leaves and bricks are re-invented. Pixel-aligned metrics
therefore cannot be read in absolute terms ("SSIM = 0.53 is bad"). Every metric was instead computed on the **full
60 × 60 camera × AI matrix**:

- **True pairs:** the 60 diagonal entries.
- **Mismatched pairs:** the 3,540 off-diagonal entries, an empirical "unrelated image" baseline. It is conservative:
  many scenes share a location and lighting (for example `sunset1/2/3/5`, `stone1/2/3`, `shadow1/2/3`).
- **Retrieval:** for each AI image, the rank of its true photograph among all 60 photographs (top-1 / top-5 accuracy,
  median rank).
- **Per-image AUC:** the probability that the true photograph scores better than a random wrong photograph for the
  same AI image (1.0 = always, 0.5 = chance).
- **Separation d′:** |mean(mismatched) − mean(true)| / sd(mismatched).
- **Significance:** a Wilcoxon signed-rank test of each true-pair score against that pair's mean mismatched score.

## 4. Results at a glance

| Metric | True pairs, mean ± sd (median) | Mismatched pairs, mean ± sd | d′ | AUC | Top-1 | Top-5 |
|---|---|---|---|---|---|---|
| SSIM ↑ | 0.533 ± 0.132 (0.545) | 0.346 ± 0.106 | 1.76 | 0.925 | 55.0% | 75.0% |
| S-CIELAB ΔE00 ↓ | 11.85 ± 4.77 (11.66) | 26.82 ± 11.17 | 1.34 | 0.987 | 78.3% | 95.0% |
| CIELAB ΔE00 ↓ | 11.23 ± 4.24 (11.28) | 24.86 ± 10.66 | 1.28 | 0.977 | 78.3% | 91.7% |
| LPIPS (AlexNet) ↓ | 0.477 ± 0.083 (0.490) | 0.764 ± 0.090 | **3.19** | **1.000** | **100%** | **100%** |
| LPIPS (VGG) ↓ | 0.546 ± 0.060 (0.551) | 0.784 ± 0.106 | 2.25 | **1.000** | **100%** | **100%** |

(Chance top-1 = 1.7%. All Wilcoxon p < 2×10⁻¹¹.)

![distributions](../results/figures/distributions.svg)

![matrices](../results/figures/matrices.svg)

![retrieval](../results/figures/retrieval.svg)

**Headline:** under every metric, the AI images are far more similar to their own photographs than to unrelated ones,
so the prompts carry real, scene-specific information. The metrics differ sharply in how *reliably* they detect this.
LPIPS identifies the correct photograph for every one of the 60 AI images. The colour metrics do so for 78%. SSIM does
so for only 55%, and for 4 images SSIM ranks the true photograph below 30th of 60.

Note that SSIM's d′ (1.76) is higher than S-CIELAB's (1.34), yet its retrieval is much worse. The global d′ mixes
between-scene variance into the baseline. The mismatched ΔE distribution is wide and right-skewed because unrelated
scenes differ wildly in exposure and colour. That inflates its sd but does not make individual comparisons harder.
The per-image AUC and retrieval numbers are the better guide to how well a metric links an image to its source.

## 5. Metric-by-metric analysis

### 5.1 SSIM: it responds mostly to brightness layout and scene flatness, not structure

![ssim terms](../results/figures/ssim_terms.svg)

| SSIM term (image mean) | True pairs | Mismatched pairs* |
|---|---|---|
| Luminance `l` | 0.853 | 0.617 |
| Contrast `c` | 0.843 | 0.764 |
| Structure `s` (all windows) | 0.694 | 0.714 |
| Structure `s` (windows textured in both images) | 0.156 | 0.138 |
| Fraction of windows textured in both images | 9.4% | 5.1% |

\*Mismatched baseline for the term breakdown: 300 pairs (each camera image vs. the AI images 11, 22, 33, 44 and 55
positions away). "Textured" = local luma sd > 0.03 in both images.

Observations:

- **All of SSIM's ability to tell true pairs apart comes from the luminance and contrast terms.** These terms
  compare local mean brightness and local contrast in 11×11 windows. The AI images reproduce where the scene is
  bright and dark (sky vs. canopy, window vs. wall), which lifts `l` from 0.62 to 0.85.
- **The structure term carries no pairing information.** It is the local correlation of pixel patterns, and its
  value for true pairs (0.69) is no higher than for mismatched pairs (0.71). Restricted to windows with real texture,
  local correlation is about 0.15 for both. **The generator does not reproduce pixel-level structure at all.**
  Leaves, bricks and grass are plausible re-inventions, not copies.
- **SSIM's per-image variation mainly measures how flat the scene is.** Most windows in these dark, low-contrast
  scenes have almost no texture (median scene: about 93% of windows). There the SSIM stabilising constant pushes
  `s` → 1. Across the 60 pairs, SSIM correlates with the structure term at ρ = 0.94 and with the fraction of
  textured windows at ρ = −0.83, but with the luminance term at only ρ = 0.23. The best-scoring pairs (`sunset3`
  0.78, `sunset5` 0.75, `MemorialChurchInterior` 0.75) are mostly dark sky or dark walls. The worst (`stone1` 0.25,
  `BBQsite1` 0.26, `trackField` 0.33) are dense foliage and dappled shade.
- **SSIM has a "hub" image.** `buildingInside4` is very dark and featureless (mean L\* 8.7, sd of L\* 5.9, among the
  darkest and flattest photographs). It is the best SSIM match for 9 of the 60 AI images, which is the main cause of SSIM's retrieval
  failures. The worst misses all involve foliage: `stone1` (rank 42), `BBQsite1` (36), `stone3` (35), `trackField`
  (32).
- **The true pair's lead is small.** The median gap between an AI image's true photograph and its best wrong match is
  0.004 SSIM, only 3% of the mismatched-pair sd.

![ssim examples](../results/figures/examples_ssim.svg)

### 5.2 S-CIELAB: it measures colour and exposure fidelity, and is good at it

![scielab examples](../results/figures/examples_scielab.svg)

- **Typical colour error is large.** The median true pair has a mean ΔE00 of 11.7. A ΔE00 of about 1 is a
  just-noticeable difference and 5–10 is clearly visible, so true pairs are far from colourimetric matches. They are
  still less than half the mismatched-pair error (26.8).
- **S-CIELAB tracks global appearance mismatches.** Across pairs, S-CIELAB correlates with the absolute difference in
  mean L\* (ρ = 0.55), mean chroma (0.54), mean a\* (0.56) and mean b\* (0.41), but not with sharpness differences
  (0.06). The worst pairs are those where the generator changed exposure or white balance:
  - `StuffedAnimals` (25.2): a brighter, more saturated red dog and different blocks;
  - `office1` (21.6): a brighter window and warmer room;
  - `glare1` (20.2): a different lawn and wall layout and exposure.

  The best pairs are very dark, low-chroma scenes (camera mean L\* 2–7, C\* 2–5) where a small
  brightness error is a small ΔE: `MemorialChurchInterior`
  2.3, `Peppers` 3.4, `bikes` 4.4.
- **Retrieval is good but fails among look-alike HDR scenes.** All 13 top-1 misses are HDR scenes. They are
  confused with other photographs from the same series shot under similar light. For example, `tower3` is confused
  with `church1` (rank 19), and `BBQsite1` with `bikes` (rank 9). Every multispectral AI image retrieves its true
  photograph at rank 1.
- **The spatial filter barely changes the conclusions here.** S-CIELAB and CIELAB agree almost perfectly across
  pairs (ρ = 0.98). S-CIELAB is about 5% *higher* (11.85 vs. 11.23), even though it is designed to forgive fine
  detail. A frequency probe (15% luminance modulation on a test photograph) explains why. Plain CIELAB gives about
  2.95 at every frequency. The S-CIELAB luminance filter *amplifies* differences below about 2 cycles/deg and
  suppresses fine ones:

  | Modulation frequency (cycles/deg) | 0.1 | 0.5 | 1 | 2 | 4 | 8 |
  |---|---|---|---|---|---|---|
  | S-CIELAB ΔE00 | 3.48 | 3.69 | 3.54 | 3.09 | 2.32 | 0.80 |

  The camera-vs-AI differences sit mostly at large scales: misplaced objects, different shadow shapes, exposure.
  S-CIELAB weights these slightly more. The fine-scale texture mismatches it discounts are a small share of the total
  error. S-CIELAB does modestly improve retrieval (top-5 95.0% vs. 91.7%; AUC 0.987 vs. 0.977), which suggests that
  discounting invisible fine detail helps a little.

### 5.3 LPIPS: it captures scene identity

![lpips examples](../results/figures/examples_lpips.svg)

- **Retrieval is perfect.** For every AI image, the true photograph has the lowest LPIPS of all 60 photographs
  (AUC = 1.000). The smallest gap between the true photograph and the best wrong match is 0.019. The median gap is
  0.128, or 1.4 mismatched-pair sds.
- **The absolute values are still far from "same image."** True-pair LPIPS ranges from 0.28 to 0.69, and 20% of
  mismatched pairs score below the worst true pair (`StuffedAnimals`, 0.69). So LPIPS reliably *ranks* candidates, but
  no single global threshold separates "same scene" from "different scene."
- **What drives LPIPS is mostly not global colour or tone.** Its correlations with appearance differences are weak
  (|ΔL\*| ρ = 0.24, others < 0.2). The best pairs have strong, simple, prompt-describable geometry: the Macbeth chart
  0.28, `MemorialChurchInterior` 0.29, `sunset5` 0.32. The worst have many small re-invented parts: `StuffedAnimals`,
  `sculpture1` 0.61, `deepShadow1` 0.60 (dense trees, bicycles, building detail).
- LPIPS agrees most with SSIM (ρ = −0.72) and moderately with S-CIELAB (ρ = 0.58). Of the three, it is the metric
  that best captures "the same scene, re-photographed."

![metric agreement](../results/figures/metric_agreement.svg)

### 5.4 LPIPS backbone: AlexNet vs. VGG

Both backbones rank the true photograph first for all 60 AI images (AUC = 1.000). Ranking accuracy is saturated, so
the comparison has to look at **how much margin** each backbone gives:

| | AlexNet | VGG |
|---|---|---|
| True pairs, mean (range) | 0.477 (0.28–0.69) | 0.546 (0.41–0.72) |
| Mismatched pairs, mean ± sd | 0.764 ± 0.090 | 0.784 ± 0.106 |
| Separation d′ | **3.19** | 2.25 |
| Median gap to best wrong photo, in column sds | **1.63** | 0.88 |
| Smallest gap to best wrong photo | **0.019** (`deepShadow1`) | 0.006 (`shadow5_1p`) |
| Mismatched pairs below the worst true pair | **20%** | 29% |

AlexNet gives the larger margin for 53 of 60 AI images (Wilcoxon p = 2×10⁻⁹). The two backbones agree on which pairs
are good (Spearman ρ = 0.90 on true pairs). The largest rank changes are `EsserBlocks` and `books` (worse under VGG)
and `stone2` (better). Neither backbone shows an HDR/multispectral difference (p = 0.32 and 0.82).

**Why VGG separates less: its first layer.** LPIPS is a weighted sum of five layer terms (`results/tables/lpips_layers.csv`):

| Layer | AlexNet share of true-pair score | AlexNet d′ | VGG share of true-pair score | VGG d′ |
|---|---|---|---|---|
| 1 | 6% | 1.27 | 14% | 1.36 |
| 2 | 20% | 2.86 | 17% | 2.22 |
| 3 | 26% | 3.11 | 20% | 3.05 |
| 4 | 29% | 3.86 | 26% | 3.19 |
| 5 | 18% | 3.18 | 23% | 4.08 |
| **Layers 2–5** | | **4.06** | | **4.16** |
| **Total** | | 3.19 | | 2.25 |

- In both networks, layer 1 is the weakest discriminator (d′ ≈ 1.3). It responds to pixel-scale edges, brightness
  and colour, which differ a lot between unrelated scenes but say little about whether two images show the same scene.
  Across mismatched pairs it tracks the exposure gap |ΔL\*| (ρ = 0.40 VGG, 0.56 AlexNet).
- VGG gives layer 1 far more influence. Its `relu1_2` map is full resolution (512 × 512, 5 × 5-pixel receptive
  field), against AlexNet's stride-4 11 × 11 `conv1` (127 × 127). Its calibrated linear weights on that layer are also
  about 3× larger (sum 6.9 vs. 2.4). Layer 1 makes up 26% of VGG's mismatched-pair score, against 12% for AlexNet,
  and **84% of the variance** of VGG's mismatched-pair scores, against 44%.
- Drop layer 1 and the backbones are equally good: d′ = 4.16 (VGG) vs. 4.06 (AlexNet). VGG's median gap to the
  best wrong photo rises from 0.88 to 2.36 column sds, against 2.17 for AlexNet's layers 2–5. VGG's deep layers
  (4–5) are in fact the single most discriminative layers of either network (layer 5 d′ = 4.08).

So the two backbones see scene identity equally well in their mid and deep features. AlexNet scores better here because
its total puts less weight on low-level appearance noise. That noise is large in this task because the AI images are
unregistered and re-invent fine texture. LPIPS-VGG's heavier low-level weighting suits its original use, judging
small distortions of *aligned* patches, but it costs margin for unregistered generated images. AlexNet remains the
better default for this comparison.

## 6. Global appearance: what the generator reproduces and what it shifts

![appearance](../results/figures/appearance.svg)

| Statistic | Camera mean | AI mean | AI − camera | AI higher in | ρ(camera, AI) | Wilcoxon p |
|---|---|---|---|---|---|---|
| Mean L\* | 24.3 | 21.9 | **−2.4** | 27% | 0.92 | 4×10⁻⁴ |
| Contrast (sd of L\*) | 15.1 | 15.0 | −0.1 | 50% | 0.91 | 0.54 |
| Mean chroma C\* | 14.0 | 14.6 | +0.6 | 43% | 0.90 | 0.92 |
| Mean a\* (red +) | 0.8 | 2.3 | **+1.4** | 75% | 0.92 | 1×10⁻⁴ |
| Mean b\* (yellow +) | 7.2 | 9.1 | **+2.0** | 75% | 0.96 | 6×10⁻⁵ |
| Sharpness (mean \|∇L\*\|) | 1.63 | 1.91 | **+0.27** | 78% | 0.90 | 5×10⁻⁶ |

**Similarities.** Every global statistic is reproduced in rank order, with ρ = 0.90–0.96 between camera and AI.
The prompts transfer the overall exposure regime (very dark HDR scenes stay very dark), the contrast range and the
colourfulness of each scene. Contrast and average chroma show no systematic bias.

**Systematic differences.**

1. **Darker.** AI images are 2.4 L\* darker on average, more so for the multispectral studio scenes (−4.2, p = 2×10⁻⁴)
   than for HDR scenes (−1.6, p = 0.04). The prompts stress preserving dim, low-exposure looks, and the generator
   seems to overshoot.
2. **Warmer.** Three quarters of AI images are redder (+a\*) and yellower (+b\*), most strongly in the multispectral
   set (b\* +3.9). The prompts frequently mention "warm yellow casts," and the generator reinforces them.
3. **Sharper.** 78% of AI images have more luminance-gradient energy, even though nearly every prompt requests "slight
   softness" and "imperfect sharpness." The generator's prior towards crisp detail beats the instructions.
4. **Saturation spread.** Average chroma is unbiased, but the highest-chroma multispectral scenes (fruit, roses,
   stuffed animals) tend to come out *more* saturated, and a few get less saturated. The colour error scales with
   scene colourfulness.

## 7. Other factors

- **Scene type.** Multispectral (studio) scenes have higher SSIM than HDR (outdoor) scenes: 0.59 vs. 0.51, Mann–Whitney
  p = 0.016. The other metrics show no significant difference (S-CIELAB p = 0.19, LPIPS p = 0.32). Multispectral
  scenes are also easier to retrieve: S-CIELAB 19/19 top-1 and SSIM mean rank 2.0, vs. 7.0 for HDR. Outdoor foliage
  is the hardest content for every metric.
- **Prompt length.** No metric correlates with prompt word count (|ρ| ≤ 0.13). However, the length range is narrow
  (978–1,123 words), so this does not show that prompt detail is irrelevant.

## 8. Conclusions

1. **The prompts carry scene-specific information.** All metrics show that AI images are closer to their own
   photographs than to unrelated ones (p < 10⁻¹⁰), and LPIPS identifies the source photograph in 60/60 cases.
2. **What transfers:** layout at the scale of large regions, overall exposure regime, contrast range and scene
   colourfulness (global statistics ρ ≥ 0.90).
3. **What does not transfer:** pixel-level structure (local correlation in textured regions is about 0.15, the same as
   for unrelated images), and colourimetric accuracy. The median S-CIELAB ΔE00 is 11.7, far above visibility
   thresholds.
4. **Systematic biases of the generator:** darker (−2.4 L\*), warmer (+1.4 a\*, +2.0 b\*) and sharper (+17% gradient
   energy) than the photographs, despite explicit prompt instructions about softness.
5. **Metric suitability for this comparison:**
   - **LPIPS** is the right tool to ask "is this the same scene?" It ranks perfectly but lacks an absolute threshold.
     The AlexNet backbone gives clearly larger margins than VGG (d′ 3.19 vs. 2.25), because VGG weights its
     full-resolution first layer heavily. Without that layer the two backbones are equivalent.
   - **S-CIELAB** is the right tool to ask "how accurate is the colour and tone?" It is dominated by global
     exposure and white-balance shifts. Its spatial model matters little here because the errors are low-frequency.
   - **SSIM** is a poor tool for unregistered generated images. Its structure term carries no information, and its
     per-image value mostly reflects how flat and dark the scene is. It should not be reported on its own for this
     task.

## 9. Limitations and next steps

- **Exposure normalisation.** Camera images are ISETCam renders normalised to each image's maximum XYZ, so absolute
  brightness is somewhat arbitrary. Part of the L\* bias may come from this normalisation rather than the generator.
  An exposure-matched variant (scale the AI image to the camera image's mean Y before computing ΔE) would separate
  tone-mapping error from content error.
- **Viewing geometry.** S-CIELAB depends on pixels per degree (33 here). The conclusions are robust to this choice
  because S-CIELAB and CIELAB agree at ρ = 0.98, but absolute ΔE values will shift with it.
- **Registration.** Pixel-aligned metrics penalise small displacements of correctly described objects. Repeating SSIM
  and S-CIELAB after a coarse alignment (for example, optical-flow warping of the AI image onto the photograph) would
  measure "what is wrong besides placement."
- **Single sample per prompt.** Generation is stochastic. Several samples per prompt would separate prompt-attributable
  similarity from sample noise and give a seed-to-seed ceiling.
- **LPIPS at 512 px.** LPIPS was calibrated on 64×64 patches. The full-image score is a spatial average and is
  dominated by mid-level texture statistics. A multi-scale or DISTS comparison would be a useful check.
- **No human judgements.** A small 2AFC study ("which photograph does this AI image come from?") would test whether
  LPIPS's perfect ranking matches human perception.

## References

- Wang, Bovik, Sheikh & Simoncelli (2004). Image quality assessment: from error visibility to structural similarity.
  *IEEE TIP* 13(4).
- Zhang & Wandell (1997). A spatial extension of CIELAB for digital color-image reproduction. *J. SID* 5(1).
- Sharma, Wu & Dalal (2005). The CIEDE2000 color-difference formula. *Color Res. Appl.* 30(1).
- Zhang, Isola, Efros, Shechtman & Wang (2018). The unreasonable effectiveness of deep features as a perceptual
  metric. *CVPR*.

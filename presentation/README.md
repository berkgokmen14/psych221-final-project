# Presentation: Real, Rendered, or Generated?

`Real_Rendered_or_Generated.pptx` is a 27-slide deck combining the `similarity-analysis` and `watermark` branches, plus three new analyses:

| Script | What it adds |
|---|---|
| `analysis/fidelity.py` | Scores every watermarked image against its original with the project metrics (PSNR, SSIM, CIELAB, S-CIELAB, LPIPS) and the residual power spectrum |
| `analysis/robustness.py` | 18 conditions (17 edits + none) × 3 watermarks × 60 AI images, using each method's own detector from the `watermark` branch; unmarked originals are the false-positive controls |
| `analysis/domains.py` | Power-spectrum slope, high-frequency share, noise residual, gradients and colour for the camera, rendered and AI sets; leave-one-scene-out logistic regression |
| `analysis/summarize.py` | Collects every number the deck quotes into `results/deck_data.json` |
| `analysis/figures.py` | Figures that aren't native PowerPoint charts |
| `build_deck.js` | Builds the deck (pptxgenjs) from `deck_data.json`, `figures/` and `assets/` |

## Rebuild

The watermark libraries need their own environment (Python 3.10, `invisible-watermark`, `trustmark`, VideoSeal at commit `f12875a`, plus `scikit-learn`); see `watermark/pixelseal/README.md` on the `watermark` branch. Extract that branch's `watermark/` folder somewhere, then from the repository root:

```sh
make -f presentation/Makefile WM=/path/to/watermark WMPY=/path/to/wm-env/bin/python \
     NODE="env NODE_PATH=/path/to/node_modules APPLY_THEME=/path/to/apply_theme.js node"
```

`build_deck.js` needs `pptxgenjs`, `react`, `react-dom`, `react-icons` and `sharp` on `NODE_PATH`, and `APPLY_THEME` pointing at the pptx skill's `apply_theme.js`.

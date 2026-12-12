# Run from the repository root:  make -f presentation/Makefile WM=<extracted watermark/ dir> WMPY=<python with watermark libs>
PY      := .conda/bin/python
WMPY    ?= python
WM      ?= watermark
NODE    ?= node
export MPLBACKEND := Agg
R := presentation/results

.PHONY: all analysis figures deck

all: deck

$(R)/fidelity_per_image.csv: presentation/analysis/fidelity.py
	$(PY) -m presentation.analysis.fidelity $(WM)

$(R)/domain_features.csv: presentation/analysis/domains.py
	$(WMPY) -m presentation.analysis.domains

$(R)/robustness_DWT-DCT_TrustMark.csv: presentation/analysis/robustness.py
	$(WMPY) -m presentation.analysis.robustness $(WM) DWT-DCT,TrustMark

$(R)/robustness_PixelSeal.csv: presentation/analysis/robustness.py
	$(WMPY) -m presentation.analysis.robustness $(WM) PixelSeal

analysis: $(R)/fidelity_per_image.csv $(R)/domain_features.csv $(R)/robustness_DWT-DCT_TrustMark.csv $(R)/robustness_PixelSeal.csv
	$(WMPY) -m presentation.analysis.summarize

figures: analysis
	$(WMPY) -m presentation.analysis.figures $(WM)

deck: figures
	$(NODE) presentation/build_deck.js

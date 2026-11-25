ENV     := .conda
PY      := $(ENV)/bin/python
export MPLBACKEND := Agg
METRICS := ssim scielab cielab lpips
MATRICES := $(METRICS:%=results/matrices/%.csv)

.PHONY: all setup metrics analysis clean distclean

all: analysis

setup: $(ENV)/.installed

$(ENV)/.installed: environment.yml
	conda env create --yes -p $(ENV) -f environment.yml
	touch $@

metrics: $(MATRICES)

results/matrices/%.csv: src/compute.py src/data.py src/metrics/%.py | setup
	$(PY) -m src.compute $*

analysis: $(MATRICES)
	$(PY) -m src.analyze

clean:
	rm -rf results

distclean: clean
	rm -rf $(ENV)

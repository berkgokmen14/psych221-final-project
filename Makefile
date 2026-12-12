ENV     := .conda
PY      := $(ENV)/bin/python
export MPLBACKEND := Agg
METRICS := ssim scielab cielab lpips lpips_vgg
MATRICES := $(METRICS:%=results/matrices/%.csv)
WATERMARKS := dwt-dct trustmark pixelseal

.PHONY: all setup metrics analysis lpips-layers watermark $(WATERMARKS:%=watermark-%) clean distclean

all: analysis

setup: $(ENV)/.installed

$(ENV)/.installed: environment.yml
	conda env create --yes -p $(ENV) -f environment.yml
	touch $@

metrics: $(MATRICES)

results/matrices/%.csv: src/compute.py src/data.py src/metrics/%.py | setup
	$(PY) -m src.compute $*

$(foreach c,results $(WATERMARKS:%=results/ai-vs-%),$(c)/matrices/lpips_vgg.csv): src/metrics/lpips.py

analysis: $(MATRICES)
	$(PY) -m src.analyze

lpips-layers: results/tables/lpips_layers.csv

results/tables/lpips_layers.csv: src/lpips_layers.py src/data.py src/metrics/lpips.py | setup
	$(PY) -m src.lpips_layers

define WATERMARK_RULES
results/ai-vs-$(1)/matrices/%.csv: src/compute.py src/data.py src/metrics/%.py | setup
	$$(PY) -m src.compute $$* ai-vs-$(1)

watermark-$(1): $(METRICS:%=results/ai-vs-$(1)/matrices/%.csv)
	$$(PY) -m src.analyze ai-vs-$(1)
endef
$(foreach w,$(WATERMARKS),$(eval $(call WATERMARK_RULES,$(w))))

watermark: $(WATERMARKS:%=watermark-%)

clean:
	rm -rf results

distclean: clean
	rm -rf $(ENV)

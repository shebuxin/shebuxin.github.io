---
published: false
---

# Site maintenance

## Publishing and checks

GitHub Pages and the [Cloudflare mirror](https://shebuxin.pages.dev/) publish from `master`. The mirror uses [`scripts/build_shebuxin_pages.sh`](../scripts/build_shebuxin_pages.sh) and serves `_site`. Its [configuration overlay](../services/course-chat/shebuxin.yml) points the static frontend to the course chat API.

```sh
npm run check:js
JEKYLL_ENV=production bundle exec jekyll build --strict_front_matter
```

The [CI workflow](../.github/workflows/ci.yml) lists the course tests and checks generated HTML links, unique IDs, and parity between the two hosts. When updating dependencies, commit the corresponding lockfile and rebuild `assets/js/main.min.js` after JavaScript changes.

## ECE 685

Lecture metadata, translations, release flags, experiment mappings and excluded lecture IDs are maintained in [`_data/ece685_topics.json`](../_data/ece685_topics.json). Keep the original lecture IDs and legacy redirects so links and browser-local progress still resolve. Import only released student slide assets. The slide manifest records the published PDF hashes and reader files.

```sh
python3 scripts/import_ece685_outline.py /path/to/ECE685_Course_Package_v2
python3 scripts/import_ece685_lecture_assets.py /path/to/ECE685_Course_Package_v2
```

The asset importer requires Poppler, Pillow, and pypdf. After updating the diagram renderer or baseline model inputs, regenerate the diagrams with `node scripts/build_ece685_diagram_assets.cjs`.

Every computed number on the lecture pages goes through [`ece685-number.js`](../assets/js/ece685-number.js): four significant figures, with whole numbers kept in full. Models and answer checks keep full precision, and `show()` in the Python files prints the same four figures. A `digits` entry on a metric or control in `_data/ece685_stage_one.json` overrides the rule. Use it for counts, or when the difference between two results is the point, as with the L26 voltages. Each practice tolerance must accept the displayed value; the tests check this.

The optional learning record in [`ece685-record.js`](../assets/js/ece685-record.js) stays in the student's browser and is off by default. Lesson scripts report checked answers with the `ece685:practice` event and expose the current experiment through `window.ECE685Experiment`. The chat sends either one only if the chat service lists it in `features`, so deploy the service first.

## IBR courses and power-flow labs

IBR curricula and module metadata are maintained in [`_data/ibr_courses.json`](../_data/ibr_courses.json). Generate missing bilingual wrappers with `python3 scripts/build_ibr_course_pages.py`. The generator preserves existing lesson pages. Keep lesson IDs and permalinks stable. The PINN-IBR references in [`_data/ibr_materials.json`](../_data/ibr_materials.json) are for maintainers.

After changing C1 teaching models or lesson assets, regenerate the affected previews, figures and notebooks, then verify the rendered lessons and solver.

```sh
python3 scripts/build_ibr_modeling_baselines.py
python3 scripts/build_ibr_modeling_figures.py
python3 scripts/build_ibr_modeling_notebooks.py
JEKYLL_ENV=production bundle exec jekyll build --strict_front_matter
python3 tests/ibr_modeling_test.py
```

For local pandapower experiments, install [the lab dependencies](../assets/code/requirements-pandapower.txt) in a Python environment. After editing the lab model, regenerate the download with `python3 scripts/build_pandapower_notebook.py` and run `python3 tests/pandapower_implementation_test.py`.

## Visitor analytics

Run [Update visitor map](../.github/workflows/update-visitor-map.yml) manually to refresh the repository's aggregate country snapshot. The public collaboration map uses only the regions in [`_data/collaborators.yml`](../_data/collaborators.yml). Keep country-level collection and cumulative retention enabled in GoatCounter and store the read-statistics token in the `GOATCOUNTER_API_TOKEN` Actions secret. Set `GOATCOUNTER_TIMEZONE` if the account uses a timezone other than `America/Chicago`. `VISITOR_MAP_MIN_COUNT` defaults to two visits.

To seed the snapshot from an export, use the importer and keep the export archive outside the repository. The updater replaces the cumulative snapshot, so imported visits are counted once.

```sh
npm ci
python3 -m pip install -r scripts/requirements-visitor-map.txt
python3 scripts/import_goatcounter_export.py /path/to/goatcounter-export.zip
```

The [self-hosted analytics service](../services/analytics/README.md) has its own deployment and separate aggregate snapshot.

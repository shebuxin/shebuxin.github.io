"""Build reproducible default model snapshots for immediate browser experiments."""
import argparse
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/"assets/code"))
import physics_informed_gnn as model

OUTPUT = ROOT/"assets/code/physics_informed_gnn_weights.json"


def fingerprints():
    return {path: hashlib.sha256((ROOT/path).read_bytes()).hexdigest() for path in
            ("assets/code/physics_informed_gnn.py", "assets/js/physics-informed-gnn-model.js")}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if args.check:
        content = json.loads(OUTPUT.read_text())
        assert content["source_sha256"] == fingerprints(), "Rebuild the default PI-GNN model snapshots"
        assert content["models"]["data"]["config"]["lambda"] == 0
        assert content["models"]["physics"]["config"] == model.TRAINING_DEFAULTS
        for entry in content["models"].values():
            model.check_weights(entry["weights"])
            assert entry["training_cases"] == 56 and entry["labeled_cases"] == 14
    else:
        models = {}
        for kind, weight in (("data", 0.), ("physics", model.TRAINING_DEFAULTS["lambda"])):
            print("Training default", kind, "model", flush=True)
            models[kind] = model.train_model({"lambda": weight})
            print(kind, models[kind]["validation"], flush=True)
        content = dict(format_version=1, source_sha256=fingerprints(), models=models,
                       note="Seeded course snapshots, generated with the complete downloadable Python source. Validation uses three held-out operating groups with all six known contingencies.")
        OUTPUT.write_text(json.dumps(content, ensure_ascii=False, indent=1, allow_nan=False)+"\n")

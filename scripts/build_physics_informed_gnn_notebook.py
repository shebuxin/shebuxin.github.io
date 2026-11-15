"""Build the self-contained balanced-AC physics-informed GNN lesson Notebook."""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "assets/code/physics_informed_gnn.ipynb"


def cell(kind, text):
    out = dict(cell_type=kind, metadata={}, source=text.strip().splitlines(keepends=True))
    if kind == "code":
        out.update(execution_count=None, outputs=[])
    return out


def notebook():
    cells = [
        cell("markdown", """
# Physics-informed GNN / 物理信息图神经网络
## Balanced AC states and microgrid N-1 security screening

Run top to bottom with Python 3.9+. This notebook contains every model function;
no external data, pretrained weights, PyG, pandapower, or GPU is required.
Only plotting needs Matplotlib (`python -m pip install matplotlib`).
The two 400-epoch CPU training runs can take tens of seconds.

学习路径：GNN 预测复电压 → AC 失配 → 归一化联合 loss → 对照训练 → N-1 判据。
Scope: balanced, series-only, constant PQ, one source, static line outages,
without redispatch or dynamics. This is a small teaching model, not an operational
security certificate. Soft physics loss does not guarantee limit satisfaction.
        """),
        cell("markdown", """
## 1. Complete source / 完整源码

`build_graph` creates node features, two arcs per active line, and the same
post-outage Ybus. `predict` only runs a four-layer, six-channel GNN with 146
parameters. `residual` computes AC PQ mismatch; `objective` normalizes loss.
`backward` and `train_model` update every parameter, including tied-layer weights.
`solve_ac` generates separate AC references. `screen` enumerates contingencies;
`refine` is one optional, separate Newton correction, never hidden in inference.
        """),
        cell("code", (ROOT / "assets/code/physics_informed_gnn.py").read_text()),
        cell("markdown", """
## 2. Specified inputs and graph / 输入与图

P/Q are positive net consumption (load minus generation). Three-phase base
1 MVA, line-to-line 0.4 kV; Zbase=0.16 ohm and Ibase=1443.376 A.
Bus 1 is the sole source: V1=1+j0, input P/Q=0 placeholders, not solved supply.
Bus 4 solar is fixed PQ (Q=0), not a voltage-forming island source.
The 1-3 backup and 3-5 tie give alternate paths to the SAME bus 1.
        """),
        cell("code", """
operating = dict(DEFAULTS)
# operating.update(load_scale=1.5, pv4_kw=80)
graph = build_graph(operating)
truth = solve_ac(graph)
assert truth["ok"]
print("Node features [P/0.2, Q/0.1, ref]:")
for node in graph["nodes"]:
    print(node["id"], node["x"])
print("Active physical lines / computational arcs:",
      sum(e["active"] for e in graph["edges"]), len(graph["links"]))
print("Source injection pu:", power(graph, truth["v"])["p"][0],
      power(graph, truth["v"])["q"][0])
        """),
        cell("code", """
import matplotlib.pyplot as plt

positions = [(0, 0), (1, 0), (2, .8), (2, -.8), (3, 0)]
fig, ax = plt.subplots(figsize=(8, 4))
for e in graph["edges"]:
    a, b = positions[e["from"]], positions[e["to"]]
    ax.annotate("", xy=b, xytext=a, arrowprops=dict(arrowstyle="-",
                color="teal", connectionstyle="arc3,rad=-.4" if e["id"] == "13" else "arc3,rad=0"))
    ax.text((a[0]+b[0])/2, (a[1]+b[1])/2+.12, e["id"])
for i, (x, y) in enumerate(positions):
    ax.scatter(x, y, s=650, facecolor="white", edgecolor="teal", zorder=3)
    ax.text(x, y, str(i+1), ha="center", va="center", zorder=4)
ax.set(xlim=(-.4, 3.4), ylim=(-1.2, 1.7), title="Two supply paths, one reference source")
ax.axis("off"); plt.show()
        """),
        cell("markdown", """
## 3. A voltage perturbation exposes the residual / 电压扰动与物理残差

I=YV, S_inj=V*conj(I), rP=P_calc+P_net, rQ=Q_calc+Q_net at PQ buses 2..5.
Reference P/Q are unknown and excluded. V1 is hard fixed, not loss-penalized.
Single-graph losses average 8 terms; voltage scale .05 pu, power scale .2 pu.
The physical loss needs specified PQ, topology, and predicted V, not a label.
        """),
        cell("code", """
outage = "24"
post = build_graph(operating, outage)
ref = solve_ac(post)["v"]
altered = [v[:] for v in ref]
altered[4][0] += .01
loss = objective(post, altered, ref, physics_weight=1., with_gradient=True)
print("Ldata / Lphys / total:", loss["data"], loss["physics"], loss["total"])
print("Correct Y RMS pu:", loss["residual"]["rms_pu"])
print("Stale base Y RMS pu:", residual(build_graph(operating), altered)["rms_pu"])
print("dL/dRe(V5), dL/dIm(V5):", loss["gradient"][4])
assert residual(post, ref)["max_pu"] < 1e-9
assert residual(build_graph(operating), ref)["max_pu"] > 1e-3
fig, ax = plt.subplots(figsize=(8, 3.5))
ax.bar([i-.16 for i in range(2, 6)], loss["residual"]["rp"], .3, label="Delta P")
ax.bar([i+.16 for i in range(2, 6)], loss["residual"]["rq"], .3, label="Delta Q")
ax.axhline(0, color="gray", linewidth=.7)
ax.set(xlabel="PQ bus", ylabel="Power mismatch pu", xticks=range(2, 6))
ax.legend(); fig.tight_layout(); plt.show()
        """),
        cell("markdown", """
## 4. Split by operating group, then expand outages / 先分组再扩展故障

8 train groups x 7 cases=56 graphs; 3 validation groups x 7=21.
Each group contains base + the same six known single-line outages.
This evaluates new operating VALUES, not unseen contingency types/topologies.
Only 2/8 training groups have voltage labels by default; the other 42 graphs
never solve or store clean AC targets. Noise is independent of operating RNG.
Ldata is averaged over labeled graphs; Lphys is averaged over all graphs.
        """),
        cell("code", """
training = dataset(8, 17, TRAINING_DEFAULTS, training=True)
validation = dataset(3, 83)
assert len(training["samples"]) == 56 and len(validation["samples"]) == 21
unlabeled = [s for s in training["samples"] if s["observed"] is None]
assert len(unlabeled) == 42 and all(s["truth"] is None for s in unlabeled)
train_inputs = {tuple(sorted(s["graph"]["case"].items())) for s in training["samples"]}
assert all(tuple(sorted(s["graph"]["case"].items())) not in train_inputs
           for s in validation["samples"])
sample = unlabeled[0]
print("Unlabeled data term:", loss_gradient(sample, initialize())["data"])
assert loss_gradient(sample, initialize())["data"] == 0
        """),
        cell("markdown", """
## 5. Train matched models from scratch / 从零进行对照训练

Identical initialization (seed 7), inputs (seed 17), validation (seed 83), labels,
noise, epochs, Adam settings; only lambda differs. Six hidden channels, four
tied message layers, all 146 parameters updated. No inequality loss: genuinely
unsafe states must remain unsafe, rather than being pushed inside limits.
        """),
        cell("code", """
options = dict(TRAINING_DEFAULTS)  # 400 epochs, lr=.003, labels=.25, noise=.002
models = {}
for kind, weight in (("data", 0.), ("physics", options["lambda"])):
    models[kind] = train_model(dict(options, **{"lambda": weight}))
    print(kind, models[kind]["validation"])
assert models["data"]["parameter_count"] == models["physics"]["parameter_count"] == 146
assert all(m["labeled_cases"] == 14 for m in models.values())
        """),
        cell("code", """
fig, axes = plt.subplots(1, 2, figsize=(11, 4))
for kind, color in (("data", "#b76819"), ("physics", "#187568")):
    history = models[kind]["history"]
    for ax, key in zip(axes, ("voltage_mae_pu", "residual_rms_pu")):
        ax.plot([v["epoch"] for v in history], [v["validation"][key] for v in history],
                color=color, label=kind)
axes[0].set(title="Raw GNN validation voltage MAE", ylabel="pu", xlabel="Epoch")
axes[1].set(title="Raw GNN validation power residual RMS", ylabel="pu", xlabel="Epoch")
for ax in axes: ax.legend()
fig.tight_layout(); plt.show()
        """),
        cell("markdown", """
The default PI model lowers residual RMS (~.04217 -> .02441 pu), but worsens
voltage MAE (~.00445 -> .00577 pu). Both miss all 3 unsafe validation cases.
18/21 total correctness conceals zero unsafe recall. Record this tradeoff;
do not assume physics loss always improves accuracy or certifies security.
        """),
        cell("markdown", """
## 6. N-1 inference and independent reference / N-1 推理与参考

Fix weights; each outage starts separately from the base. Compute line current
(Vi-Vj)/(r+jx), then voltage/current limits. Known loss of supply fails;
numerical failure is unknown. Only active base lines are candidates.
        """),
        cell("code", """
operating["load_scale"] = 1.5
answer = screen(operating, models, include_reference=True)
print("case   AC       data     physics   PI residual RMS")
for entry in answer["cases"]:
    print(entry["outage"], *(entry[k]["status"] for k in ("reference", "data", "physics")),
          entry["physics"].get("residual", {}).get("rms_pu"))
print("Aggregate:", answer["summary"])
chosen = next(e for e in answer["cases"] if e["outage"] == "24")
fig, axes = plt.subplots(1, 2, figsize=(11, 4))
for kind, color in (("reference", "black"), ("data", "#b76819"), ("physics", "#187568")):
    d = chosen[kind]
    axes[0].plot(range(1, 6), d["vm"], "o-", label=kind, color=color)
    axes[1].plot(range(6), [b["loading_pct"] for b in d["branches"]], "o-", label=kind, color=color)
axes[0].axhline(.95, color="crimson", linestyle="--")
axes[0].set(xlabel="Bus", ylabel="Voltage pu", xticks=range(1, 6))
axes[1].axhline(100, color="crimson", linestyle="--")
axes[1].set(xlabel="Line", ylabel="Current / rating %", xticks=range(6),
            xticklabels=[e["id"] for e in chosen["graph"]["edges"]])
for ax in axes: ax.legend()
fig.suptitle("Outage 2-4, demand multiplier 1.5"); fig.tight_layout(); plt.show()
        """),
        cell("code", """
island = screen(dict(operating, topology="feeder"), models)
failed = next(e for e in island["cases"] if e["outage"] == "12")
assert failed["unsupplied"] == [2, 3, 4, 5]
assert failed["physics"]["status"] == "unsafe" and "v" not in failed["physics"]
assert solve_ac(build_graph(), max_iterations=0)["reason"] == "nonconvergence"
assert screen(operating, None, include_reference=False)["summary"]["reference"] == "unknown"
print("Known unsupplied buses:", failed["unsupplied"])
        """),
        cell("markdown", """
## 7. Optional numerical correction / 单独的一次 Newton 校正

This is a separate solver step, not part of raw GNN accuracy. It can reduce
physical mismatch without making a genuinely unsafe case safe. One accepted
step (with backtracking) is not a convergence or safety proof.
        """),
        cell("code", """
g = build_graph(operating, "24")
raw = predict(g, models["physics"]["weights"])
corrected = refine(g, raw)
print("Maximum power mismatch pu before/after:", corrected["before_pu"], corrected["after_pu"])
print("Criteria before/after:", diagnostics(g, raw)["status"], diagnostics(g, corrected["v"])["status"])
assert corrected["after_pu"] <= corrected["before_pu"]
assert corrected["v"][0] == [1., 0.]
        """),
        cell("markdown", """
## 8. Check all 146 gradients / 检查全部参数梯度

Central finite differences independently check the joint data-plus-AC loss.
The label averaging weight is included; the source boundary remains hard.
        """),
        cell("code", """
theta = initialize()
g = build_graph({}, "12")
sample = dict(graph=g, observed=solve_ac(g)["v"])
analytic = loss_gradient(sample, theta, physics_weight=.7, data_weight=4)["gradient"]
def total(t):
    r = objective(g, predict(g, t), sample["observed"], physics_weight=.7)
    return 4*r["data"]+.7*r["physics"]
epsilon, errors = 1e-6, []
for key, size in SIZES.items():
    for j in range(size):
        plus, minus = copy_weights(theta), copy_weights(theta)
        plus[key][j] += epsilon; minus[key][j] -= epsilon
        numeric = (total(plus)-total(minus))/(2*epsilon)
        errors.append(abs(numeric-analytic[key][j]))
print("Maximum gradient discrepancy:", max(errors))
assert len(errors) == 146 and max(errors) < 1e-6
        """),
        cell("markdown", """
## 9. Held-out test groups / 留出测试工况组

Freeze the selected settings before reading test metrics. A new seed (149)
generates 3 held-out groups with the same six known contingencies. This is still
an operating-value test, not a claim of unseen-topology generalization. Repeated
tuning on these results turns them into validation; reserve new test data then.
        """),
        cell("code", """
test_data = dataset(3, 149)
val_inputs = {tuple(sorted(s["graph"]["case"].items())) for s in validation["samples"]}
assert all(tuple(sorted(s["graph"]["case"].items())) not in train_inputs | val_inputs
           for s in test_data["samples"])
for kind in ("data", "physics"):
    print("Frozen model test:", kind, evaluate(test_data, models[kind]["weights"]))
if not evaluate(test_data, models["physics"]["weights"])["unsafe"]:
    print("This test split has no AC-unsafe cases; unsafe recall cannot be estimated.")
        """),
        cell("markdown", """
## Exercises / 练习

- Sweep lambda with fixed data; report voltage MAE, residual RMS and false-safe
  counts separately. Adjust current ratings only: inferred voltage must not move.
- Distinguish four message layers, 400 training epochs, and seven N-1 cases.
- Do not force unsafe targets into safe limits with an unconditional inequality
  loss. How would the formulation change if dispatch were a decision variable?
- Design held-out outage types and entire networks. Which split tests which claim?
- For unbalanced systems replace outputs and residuals with phase/neutral
  quantities; sequence decomposition can analyze predicted three-phase voltages.

References: [MATPOWER AC](https://matpower.app/manual/matpower/ACPowerFlow.html),
[original PINNs (PDE context)](https://maziarraissi.github.io/PINNs/),
[PyG message passing](https://pytorch-geometric.readthedocs.io/en/latest/tutorial/create_gnn.html).
        """),
    ]
    for i, entry in enumerate(cells):
        entry["id"] = f"physics-informed-gnn-{i:02d}"
    return dict(nbformat=4, nbformat_minor=5, cells=cells,
                metadata=dict(kernelspec=dict(display_name="Python 3", language="python", name="python3"),
                              language_info=dict(name="python", version="3.11")))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    content = json.dumps(notebook(), ensure_ascii=False, indent=1)+"\n"
    if args.check:
        assert OUTPUT.read_text() == content, "Rebuild scripts/build_physics_informed_gnn_notebook.py"
    else:
        OUTPUT.write_text(content)

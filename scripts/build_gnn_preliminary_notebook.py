"""Build a standalone GNN teaching notebook; --check verifies the saved source."""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "assets/code/gnn_preliminary.ipynb"


def cell(kind, text):
    c = dict(cell_type=kind, metadata={}, source=text.strip().splitlines(keepends=True))
    if kind == "code":
        c.update(execution_count=None, outputs=[])
    return c


def notebook():
    cells = [
        cell("markdown", """
# GNN Preliminary / GNN 入门
## Graphs, features, and message passing on a five-bus microgrid

Run cells top to bottom. Complete model code is included; only figures need
Matplotlib (`python -m pip install matplotlib`). No PyG, pretrained weights,
external data, account, GPU, or hidden helper module is needed. Python 3.9+.

学习路径：图 → 节点与边特征 → 消息、聚合、更新 → 训练 → 检查拓扑变化。
The reference is a first-order balanced-voltage approximation, not full AC
power flow. Training/validation cases share the fixed radial topology; topology
changes are exploratory inference, not an established N-1 generalization result.
        """),
        cell("markdown", """
## 1. Complete graph and GNN source / 完整图与模型源码

`build_graph`: physical inputs → node X and line records.
`arcs`: active physical lines → two directed computational arcs.
`forward`: synchronous message/aggregate/update, then a shared node readout.
`reference`: flat-voltage linearization Y_LL ΔV = -conj(S_load).
`loss_gradient`, `train_model`: backpropagate through all tied layers; train all
seven parameters (α, β, γ, three readout weights, and a bias).
        """),
        cell("code", (ROOT / "assets/code/gnn_preliminary.py").read_text()),
        cell("markdown", """
## 2. Inputs and main / 输入与主程序

Consumption is positive. All P/Q are three-phase totals on a 1 MVA base;
voltage base is 0.4 kV line-to-line. X=[P/0.2 pu, Q/0.1 pu, reference flag].
Bus 1 has known V=1 and placeholder P=Q=0, not its solved supply. The bus-4
solar inverter is fixed PQ with Q=0. Node IDs and solved voltages are not features.
        """),
        cell("code", """
case = dict(DEFAULTS, theta=copy_theta(INITIAL_THETA))
# case.update(bus5_kw=160, pv4_kw=100, tie35=True)

def main():
    parameters = dict(case)
    answer = solve(parameters)
    print("Node X:", [v["x"] for v in answer["graph"]["nodes"]])
    print("edge_index (zero-based):", answer["edge_index"])
    print("Active physical lines:", len(answer["edge_index"][0])//2)
    print("Reference status:", answer["reference"]["ok"])
    return answer

result = main()
        """),
        cell("markdown", """
## 3. Graph and embeddings / 图与节点表示

Each layer reads only the previous layer. The arrows in the website are
computational messages, not current or power-flow directions. Layer 0 has
normalized inputs; later channels are latent features, not physical voltages.
        """),
        cell("code", """
import matplotlib.pyplot as plt

layer = 1
positions = [(0, 0), (1, 0), (2, 0.8), (2, -0.8), (3, 0)]
fig, axes = plt.subplots(1, 2, figsize=(11, 4))
for edge in result["graph"]["edges"]:
    u, v = edge["from"], edge["to"]
    axes[0].plot([positions[u][0], positions[v][0]], [positions[u][1], positions[v][1]],
                 "-" if edge["active"] else "--", color="teal" if edge["active"] else "silver")
for i, (x, y) in enumerate(positions):
    axes[0].scatter(x, y, s=600, facecolor="white", edgecolor="teal", zorder=3)
    axes[0].text(x, y, str(i+1), ha="center", va="center", zorder=4)
axes[0].set(title="Five-bus microgrid", xlim=(-0.3, 3.3), ylim=(-1.1, 1.1))
axes[0].axis("off")
for f in range(3):
    axes[1].bar([i+1+(f-1)*0.22 for i in range(5)],
                [row[f] for row in result["layers"][layer]], width=0.2, label=f"channel {f+1}")
axes[1].set(xlabel="Bus", ylabel="Feature value", title=f"Embeddings after layer {layer}", xticks=range(1, 6))
axes[1].legend(); fig.tight_layout(); plt.show()
        """),
        cell("markdown", """
## 4. Trace incoming messages / 逐条检查消息

Inspect bus 2 (index 1). Gate a_e = 1/(1+sqrt(r²+x²)/0.05) is a chosen feature
transform, not electrical admittance. Mean divides by active incoming degree;
an empty neighborhood returns zero. α and γ retain self information separately.
        """),
        cell("code", """
node, layer = 1, 1
for a in result["messages"][layer-1]:
    if a["target"] == node:
        print(f"{a['source']+1} -> {node+1}: gate={a['gate']:.6f}, message={a['value']}")
print("Aggregate:", result["aggregates"][layer-1][node])
print("Old state:", result["layers"][layer-1][node])
print("New state:", result["layers"][layer][node])
        """),
        cell("markdown", """
## 5. Train all seven parameters / 训练全部七个参数

32 training graphs and 16 validation graphs use separate fixed seeds. Load
multiplier 0.6..1.4, bus-5 base load 60..160 kW, solar 0..100 kW, impedance
multiplier 0.8..1.2. Both sets use the default radial topology. Training MSE uses
voltage drops scaled by 0.05 pu; voltage MAE is reported in actual pu.
Reference bus 1 is pinned to 1 pu and excluded from loss and MAE.
        """),
        cell("code", """
fitted = train_model(dict(case, epochs=400, lr=0.03))
trained_case = dict(case, theta=fitted["theta"])
trained_result = solve(trained_case)
print("All learned parameters:", fitted["theta"])
print("Initial validation:", fitted["history"][0]["validation"])
print("Final validation:", fitted["history"][-1]["validation"])
print("Current-case MAE pu:", trained_result["mae_pu"])
assert fitted["history"][-1]["validation"]["mse"] < fitted["history"][0]["validation"]["mse"]
        """),
        cell("code", """
fig, axes = plt.subplots(1, 2, figsize=(11, 4))
if trained_result["reference"]["ok"]:
    axes[0].plot(range(1, 6), trained_result["reference"]["voltage"], "ko--", label="linear reference")
    axes[0].plot(range(1, 6), trained_result["prediction"], "o-", label="trained GNN")
    axes[0].set(xlabel="Bus ID (not a physical path)", ylabel="Voltage pu", xticks=range(1, 6))
    axes[0].legend()
for key, label in (("train", "training"), ("validation", "validation")):
    axes[1].semilogy([v["epoch"] for v in fitted["history"]],
                     [v[key]["mse"] for v in fitted["history"]], label=label)
axes[1].set(xlabel="Training epoch", ylabel="Scaled voltage-drop MSE")
axes[1].legend(); fig.tight_layout(); plt.show()
        """),
        cell("markdown", """
## 6. Locality check / 局部性检查

The default path 5–4–2–1 has three hops. A bus-5 feature perturbation cannot
reach bus 1 before layer 3. Inspect the embedding, because the source voltage
readout is pinned regardless of hidden-state changes. K layers ≠ K epochs.
        """),
        cell("code", """
a = solve(dict(case, steps=4))
b = solve(dict(case, steps=4, bus5_kw=180))
differences = [max(abs(x-y) for x, y in zip(ha[0], hb[0]))
               for ha, hb in zip(a["layers"], b["layers"])]
print("Bus-1 embedding change at layers 0..4:", differences)
assert all(v == 0 for v in differences[:3])
assert differences[3] > 1e-5
        """),
        cell("markdown", """
## 7. Permutation equivariance / 节点重编号

Reorder rows AND edge endpoints consistently. The reference flag stays with
its physical bus. The model sees no numerical bus ID or drawing coordinate.
The outputs should follow the same row permutation; this does not say that
arbitrarily changing physical topology leaves outputs unchanged.
        """),
        cell("code", """
graph = build_graph(case)
order = [4, 1, 0, 3, 2]  # new row -> old row
inverse = {old: new for new, old in enumerate(order)}
permuted = dict(nodes=[dict(graph["nodes"][i]) for i in order],
                edges=[dict(e, **{"from": inverse[e["from"]], "to": inverse[e["to"]]}) for e in graph["edges"]])
original = forward(graph, case, fitted["theta"])
reordered = forward(permuted, case, fitted["theta"])
error = max(abs(reordered["output"][i]-original["output"][old]) for i, old in enumerate(order))
print("Permutation error:", error)
assert error < 1e-10
        """),
        cell("markdown", """
## 8. Gradient check / 梯度检查

Compare backpropagation through all three tied layers with a central finite
difference for every parameter. A valid gradient is necessary for optimization;
it does not by itself establish predictive accuracy or physical feasibility.
        """),
        cell("code", """
graph = build_graph()
target_voltage = reference(graph)["voltage"]
c, theta = config(), copy_theta(INITIAL_THETA)
analytic = loss_gradient(graph, target_voltage, c, theta)["gradient"]
epsilon, errors = 1e-6, []
for key in ("alpha", "beta", "gamma", "w", "b"):
    for j in (range(3) if key == "w" else [None]):
        plus, minus = copy_theta(theta), copy_theta(theta)
        if j is None:
            plus[key] += epsilon; minus[key] -= epsilon
            expected = analytic[key]
        else:
            plus[key][j] += epsilon; minus[key][j] -= epsilon
            expected = analytic[key][j]
        numeric = (loss_gradient(graph, target_voltage, c, plus)["loss"]
                   - loss_gradient(graph, target_voltage, c, minus)["loss"])/(2*epsilon)
        errors.append(abs(numeric-expected))
print("Maximum gradient error:", max(errors))
assert max(errors) < 1e-7
        """),
        cell("markdown", """
## 9. A line outage and an alternate path / 线路退出与替代路径

Trip 2–4 with the tie open, then close 3–5. Message passing continues on any
remaining component, but a finite embedding is not an energized operating
point. The app pauses voltage comparison when any bus loses the sole source.
The fixed-PQ solar inverter does not automatically become grid-forming.
        """),
        cell("code", """
outage = solve(dict(trained_case, open24=True, tie35=False))
restored_path = solve(dict(trained_case, open24=True, tie35=True))
print("Outage reference:", outage["reference"])
print("Alternate path connected:", restored_path["reference"]["ok"])
assert outage["prediction"] is None
assert outage["reference"]["unsupplied"] == [4, 5]
assert restored_path["reference"]["ok"]
        """),
        cell("markdown", """
## Exercises and next steps / 练习与后续

- Reproduce bus 2's first layer; switch mean to sum. Explain the degree factor.
- Set β=0 and inspect locality; disable impedance gating and vary line impedance.
- Separate one forward pass, K message layers, and training epochs.
- Define node-level, edge-level, and graph-level prediction tasks for a microgrid.
- Plan train/validation/test groups for unseen contingencies. This notebook
  validates new operating values on a fixed radial graph, not unseen topologies.
- Replace the teaching labels with accurately audited AC / three-phase results,
  define security criteria and status handling, then evaluate errors near limits.

Read: [Gilmer et al. MPNNs](https://proceedings.mlr.press/v70/gilmer17a.html),
[PyG message passing](https://pytorch-geometric.readthedocs.io/en/latest/tutorial/create_gnn.html),
[Distill GNN introduction](https://distill.pub/2021/gnn-intro/).
        """),
    ]
    for i, entry in enumerate(cells):
        entry["id"] = f"gnn-preliminary-{i:02d}"
    return dict(nbformat=4, nbformat_minor=5, cells=cells,
                metadata=dict(kernelspec=dict(display_name="Python 3", language="python", name="python3"),
                              language_info=dict(name="python", version="3.11")))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    content = json.dumps(notebook(), ensure_ascii=False, indent=1)+"\n"
    if args.check:
        assert OUTPUT.read_text() == content, "Rebuild with scripts/build_gnn_preliminary_notebook.py"
    else:
        OUTPUT.write_text(content)

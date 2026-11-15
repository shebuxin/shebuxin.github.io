"""Build the standalone AI chapter notebook; --check verifies the saved artifact."""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "assets/code/ai_preliminary.ipynb"


def cell(kind, text):
    result = dict(cell_type=kind, metadata={}, source=text.strip().splitlines(keepends=True))
    if kind == "code":
        result.update(execution_count=None, outputs=[])
    return result


def notebook():
    return dict(nbformat=4, nbformat_minor=5,
                metadata=dict(kernelspec=dict(display_name="Python 3", language="python", name="python3"),
                              language_info=dict(name="python", version="3.11")),
                cells=[
        cell("markdown", """
# AI Preliminary / AI 入门: Neural Network Basics

From a line that cannot fit sin(x) to a trainable one-hidden-layer MLP.
This course adaptation follows the supplied Neural Network Basics slides and
NumPy teaching notebook. It matches the website's seeded JavaScript experiment;
the original materials are separately downloadable from the lesson.

**Run all cells from top to bottom.** The model uses only the standard library.
The figures require Matplotlib (`python -m pip install matplotlib`). No external
data, API key, GPU, or hidden helper file is needed. Python 3.9+ is sufficient.

本文件包含全部模型源码、参数说明、训练、绘图和梯度核对。先运行模型定义，
再运行 main；之后可修改 case，比对网络宽度、激活、学习率与噪声。

This is supervised regression, not an N-1 security predictor. Training points
span [-π, π]; the 160 validation points are distinct clean interpolation targets.
Noise affects training labels only. There is no independent final test set.
        """),
        cell("markdown", """
## 1. Complete model / 完整模型

`dataset` → `initialize` → `gradient` → `step` → `train`.
`gradient` makes every chain-rule factor explicit; all gradients use the old
parameters before any update. The row-batch equations are
Z = XW₁ + b₁, H = σ(Z), Ŷ = HW₂ + b₂. Scalar loops implement the same equations.
        """),
        cell("code", (ROOT / "assets/code/ai_preliminary.py").read_text()),
        cell("markdown", """
## 2. Inputs and main / 参数与主程序

`hidden`: width (3H+1 parameters); `samples`: even training count;
`noise`: Gaussian training-label standard deviation; `lr`: learning rate;
`epochs`: full-batch updates; `seed`: data/initialization repeatability.
Targets: `sin`, `sin2`, `cubic`. Activations: `tanh`, `relu`, `sigmoid`, `linear`.
Change one setting at a time. `main` copies inputs, trains, checks status,
prints metrics, and returns the complete answer for the figures.
        """),
        cell("code", """
case = dict(DEFAULTS)
# case.update(hidden=32, target="sin2", lr=0.03, epochs=2500)

def main():
    parameters = dict(case)  # Keep the experiment input separate from results.
    answer = train(parameters)
    if not answer["ok"]:
        raise RuntimeError(f"Numerical divergence at epoch {answer['diverged_epoch']}; reduce lr")
    print("Completed updates:", answer["completed_epochs"])
    print("Parameters:", answer["parameter_count"])
    print("Training MSE:", answer["train_mse"])
    print("Validation MSE (clean):", answer["validation_mse"])
    print("Linear validation MSE:", answer["linear_validation_mse"])
    return answer

result = main()
        """),
        cell("markdown", """
## 3. Inspect the fit and learning curve / 拟合与误差

The shaded regions are extrapolation, excluded from validation metrics.
Both the line and MLP use the same training observations. Metrics are evaluated
after the recorded update, including epoch 0 and the final epoch.
        """),
        cell("code", """
import matplotlib.pyplot as plt

fig, axes = plt.subplots(1, 2, figsize=(12, 4))
grid = result["grid"]
axes[0].plot(grid, result["target"], "k--", label="true target")
axes[0].scatter(result["train"]["x"], result["train"]["y"], s=12, alpha=0.5, label="training labels")
axes[0].plot(grid, [result["linear"]["slope"]*x+result["linear"]["intercept"] for x in grid], label="least-squares line")
axes[0].plot(grid, result["prediction"], label="trained MLP")
for a, b in ((grid[0], -math.pi), (math.pi, grid[-1])):
    axes[0].axvspan(a, b, color="gray", alpha=0.12)
axes[0].set(xlabel="x", ylabel="y", title="Fit and extrapolation")
axes[0].legend()
for key, label in (("train_mse", "training"), ("validation_mse", "validation: clean target")):
    axes[1].semilogy([f["epoch"] for f in result["frames"]],
                     [max(1e-12, f[key]) for f in result["frames"]], label=label)
axes[1].set(xlabel="epoch", ylabel="MSE (log scale)", title="Full-batch gradient descent")
axes[1].legend()
fig.tight_layout()
plt.show()
        """),
        cell("markdown", """
## 4. Replay and reconstruct the output / 回放与特征叠加

Choose a saved `frame_index` (0 is the initial network). Rank features by RMS
weighted contribution inside the training interval, rather than output weight
alone. Include the remaining terms and bias; their sum must equal the output.
        """),
        cell("code", """
frame_index = len(result["frames"])-1
frame = result["frames"][frame_index]
p = frame["params"]
name = result["case"]["activation"]
parts = [[p["w2"][j]*activation(p["w1"][j]*x+p["b1"][j], name) for x in grid]
         for j in range(len(p["w1"]))]
inside = [i for i, x in enumerate(grid) if abs(x) <= math.pi]
order = sorted(range(len(parts)),
               key=lambda j: sum(parts[j][i]**2 for i in inside)/len(inside), reverse=True)[:3]
other = [p["b2"]+sum(part[i] for j, part in enumerate(parts) if j not in order)
         for i in range(len(grid))]
for j in order:
    plt.plot(grid, parts[j], label=f"weighted unit {j+1}")
plt.plot(grid, other, "--", label="other terms + bias")
plt.title(f"Contributions at epoch {frame['epoch']}")
plt.xlabel("x"); plt.legend(); plt.show()
error = max(abs(sum(parts[j][i] for j in order)+other[i]-predict(x, p, name))
            for i, x in enumerate(grid))
print("Pointwise reconstruction error:", error)
assert error < 1e-10
        """),
        cell("markdown", """
## 5. Check backpropagation / 用数值差分核对梯度

For every parameter, compare the analytic gradient with the central difference
[L(θ+ε)−L(θ−ε)]/(2ε). This uses a small smooth tanh network; at a ReLU kink
the derivative is undefined and this comparison needs separate treatment.
        """),
        cell("code", """
small = settings(dict(hidden=3, samples=16, epochs=0))
x, y, _, _ = dataset(small)
p = initialize(small)
g = gradient(x, y, p, "tanh")
epsilon, errors = 1e-6, []
for key in ("w1", "b1", "w2", "b2"):
    indices = range(len(p[key])) if key != "b2" else [None]
    for j in indices:
        plus, minus = copy_params(p), copy_params(p)
        if j is None:
            plus[key] += epsilon; minus[key] -= epsilon
            analytic = g[key]
        else:
            plus[key][j] += epsilon; minus[key][j] -= epsilon
            analytic = g[key][j]
        numeric = (mse(x, y, plus, "tanh")-mse(x, y, minus, "tanh"))/(2*epsilon)
        errors.append(abs(analytic-numeric))
print("Maximum gradient error:", max(errors))
assert max(errors) < 1e-6
        """),
        cell("markdown", """
## 6. Experiments and the grid-data bridge / 练习与电网衔接

1. Replace tanh with linear activation; increase width. Why is the result affine?
2. Try lr = 0.001, 0.03, 1. Distinguish slow progress from numerical failure.
3. Change the target to sin2; compare widths with a fixed seed and epoch budget.
4. Set samples=16, noise=0.3. Explain why training and clean-validation MSE
   are not measured against identical label distributions.
5. Separate interpolation from extrapolation; a good in-range fit need not
   extrapolate. Keep a final test set untouched in a real project.
6. For power-flow learning, define input/target units, topology/status fields,
   convergence treatment, split groups, and the actual security criterion.

潮流生成数据 → 审核状态与单位 → 按场景划分 → 训练基线 → 检查物理任务指标。
An MLP or GNN does not automatically satisfy AC equations. Neural ODEs instead
parameterize a state derivative and introduce an ODE solver; that is an optional
dynamics extension, not something established by this regression example.

References: [D2L MLPs](https://d2l.ai/chapter_multilayer-perceptrons/mlp.html),
[PyTorch autograd](https://docs.pytorch.org/tutorials/beginner/basics/autogradqs_tutorial.html),
[Google dataset splits](https://developers.google.com/machine-learning/crash-course/overfitting/dividing-datasets).
        """),
    ])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    nb = notebook()
    for i, entry in enumerate(nb["cells"]):
        entry["id"] = f"ai-preliminary-{i:02d}"
    content = json.dumps(nb, ensure_ascii=False, indent=1) + "\n"
    if args.check:
        assert OUTPUT.read_text() == content, "Rebuild the AI notebook with scripts/build_ai_preliminary_notebook.py"
    else:
        OUTPUT.write_text(content)

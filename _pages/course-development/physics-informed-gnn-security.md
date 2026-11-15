---
title: "Physics-informed GNN · Microgrid N-1 Security"
permalink: /teaching/physics-informed-gnn/physics-informed-gnn-security/
layout: course
physics_informed_gnn: true
course_title: "Physics-informed GNN · Module 6"
parent_url: /teaching/physics-informed-gnn/
parent_title: "Physics-informed GNN course"
description: "Combine balanced AC power flow with graph learning, derive a normalized physics-informed loss, train matched baselines, and interactively screen microgrid N-1 contingencies."
redirect_from:
  - "/teaching/course-development/physics-informed-gnn/physics-informed-gnn-security/"
---

[Balanced Power Flow]({{ '/teaching/physics-informed-gnn/balanced-power-flow/' | relative_url }}) defined the equations a voltage state must satisfy. [GNN Preliminary]({{ '/teaching/physics-informed-gnn/gnn-preliminary/' | relative_url }}) showed how buses exchange information. This chapter connects them: **a GNN predicts complex voltages, AC equations check whether those voltages explain the specified demands and network, and the resulting mismatch enters the training loss.** After training, screen individual line outages using currents derived from predicted voltages.

<div class="pi-note"><strong>Learning outcome.</strong> Derive differentiable AC residuals from specified PQ and topology; distinguish label loss, physics loss, and the reference boundary; train matched data-only and physics-informed models; separate a small residual, an accurate prediction, and an operating point within limits.</div>

<nav class="bf-toc" aria-label="Lesson sections"><a href="#bridge">Task &amp; model</a><a href="#ac-residual">AC residuals</a><a href="#joint-loss">Joint loss</a><a href="#loss-lab">Loss workbench</a><a href="#architecture">GNN &amp; gradients</a><a href="#training">Matched training</a><a href="#security">N-1 criteria</a><a href="#interactive-lab">Security lab</a><a href="#code-lab">Python</a><a href="#practice">Practice &amp; downloads</a></nav>

## 1. From voltage regression to physics constraints
{: #bridge }

The previous chapter used a linear voltage reference to explain message passing. Here labels come from **full balanced AC power flow**. Keep the five-bus microgrid: bus 1 is the sole external voltage source, bus 2 a junction with demand, buses 3 and 5 demand buses, and bus 4 demand plus fixed-PQ solar. Add a 1–3 backup line and close the 3–5 tie by default, so single outages can retain a supply path. Both paths lead to the same bus 1; no second voltage source is introduced.

<figure class="pi-path"><div><strong>① Specified case</strong><span>P, Q, line r/x, and post-outage connections. Solved voltage labels are not inputs.</span></div><div><strong>② GNN state</strong><span>Four message layers → Re(V), Im(V) at PQ buses. Reference voltage is fixed.</span></div><div><strong>③ AC residual → loss</strong><span>Ybus V → I → S. Compare implied and specified power; backpropagate into θ.</span></div><div><strong>④ Security screening</strong><span>Fix θ, infer each contingency, then check supply, voltage, and current limits.</span></div></figure>

### Assumptions, units, and signs

- Balanced three-phase steady state, series-only lines; no transformers, shunts, or regulators. Loads and inverters are specified constant PQ, with no PV voltage control.
- Three-phase power base 1 MVA, line-to-line voltage base 0.4 kV; Zbase = 0.16 Ω and Ibase = 1443.376 A. Equations use pu; kW/kvar are converted at input.
- **Pnet and Qnet are positive for consumption**: net demand = load − generation. Sinj is positive into the network, so specified PQ injection is −Pnet − jQnet.
- Bus 1 is fixed at V₁ = 1 + j0. Input P = Q = 0 is a placeholder, not its solved supply. Solar has Q = 0 and cannot establish voltage in a disconnected island.

| Bus | Demand at multiplier 1 | Generation / input convention |
|---|---|---|
| 1 | External reference | V = 1∠0; placeholder P/Q = 0 |
| 2 | 80 kW / 30 kvar | None |
| 3 | 100 kW / 40 kvar | None |
| 4 | 60 kW / 25 kvar | Default solar 50 kW, Q = 0 |
| 5 | Default 100 kW / 40 kvar | Adjustable base kW, demand Q/P = 0.4 |

The multiplier scales all demand; solar is independent. At the default multiplier 1.2, bus 4 consumes net 22 kW / 30 kvar.

| Line | r pu | x pu | Current rating pu (A) |
|---|---|---|---|
| 1–2 | 0.040 | 0.025 | 0.50 (721.69) |
| 2–3 | 0.060 | 0.035 | 0.22 (317.54) |
| 2–4 | 0.050 | 0.030 | 0.22 (317.54) |
| 4–5 | 0.055 | 0.035 | 0.18 (259.81) |
| 3–5 | 0.080 | 0.050 | 0.18 (259.81) |
| 1–3 | 0.070 | 0.045 | 0.45 (649.52) |

These are assumed teaching-case parameters and ratings. The impedance multiplier scales r/x; the rating multiplier independently scales current limits.

## 2. Derive AC residuals from complex voltage
{: #ac-residual }

Let c denote the base case or a single-line outage. Rebuild **both computational arcs and Yᶜ** for every case. Removing line i–j deletes two message arcs and removes its +yij contributions to Yii, Yjj and −yij contributions to Yij, Yji. Lowercase yij = 1/(rij + jxij) is a branch admittance; uppercase Yij is a bus-admittance matrix entry.

<div class="bf-equation" data-math="\hat V_i=u_i+jw_i,\quad Y^c=G^c+jB^c,\quad \hat I=Y^c\hat V,\quad \hat S_i^{inj}=\hat V_i\overline{\hat I_i}"></div>

<figure class="pi-path"><div><strong>Voltage state</strong><span>GNN outputs u, w: continuous differentiable predictions.</span></div><div><strong>Network current</strong><span>Ir = Gu − Bw<br>Ii = Bu + Gw</span></div><div><strong>Bus power</strong><span>Pcalc = u Ir + w Ii<br>Qcalc = w Ir − u Ii</span></div><div><strong>Specified power</strong><span>rP = Pcalc + Pnet<br>rQ = Qcalc + Qnet</span></div></figure>

For the PQ set ℒ = {2,3,4,5}:

<div class="bf-equation" data-math="r_{P,i}=u_i\sum_j(G^c_{ij}u_j-B^c_{ij}w_j)+w_i\sum_j(B^c_{ij}u_j+G^c_{ij}w_j)+P_i^{net}"></div>
<div class="bf-equation" data-math="r_{Q,i}=w_i\sum_j(G^c_{ij}u_j-B^c_{ij}w_j)-u_i\sum_j(B^c_{ij}u_j+G^c_{ij}w_j)+Q_i^{net}"></div>

A converged power-flow state makes these mismatches nearly zero; a GNN output generally does not. **Exclude reference-bus P/Q from the residual**, because its supply is not specified. Setting V̂₁ = 1 + j0 is a hard boundary. Penalizing PQ mismatch with a finite weight is a soft constraint.

### Worked residual: check the signs

At multiplier 1.2, bus 2 consumes 0.096 + j0.036 pu. Suppose a predicted state implies injection −0.090 − j0.030 pu: rP,2 = +0.006 and rQ,2 = +0.006 pu. That state does not yet explain specified consumption. With sS = 0.2 pu, both normalized residuals equal 0.03. Averaging eight terms over four PQ buses, this bus contributes (0.03² + 0.03²)/8 = **0.000225**. All currents and powers come from the same predicted voltages; no extra hidden label is required.

## 3. Add physics to the training loss
{: #joint-loss }

For one graph, the data term uses real and imaginary voltage errors; the physics term uses PQ mismatches. Fix sV = 0.05 pu and sS = 0.2 pu so quantities with different units and scales are normalized before addition.

<div class="bf-equation" data-math="\ell_{data}^{g}=\frac1{2|\mathcal L|}\sum_{i\in\mathcal L}\left[\left(\frac{\hat u_i-u_i^{obs}}{s_V}\right)^2+\left(\frac{\hat w_i-w_i^{obs}}{s_V}\right)^2\right]"></div>
<div class="bf-equation" data-math="\ell_{phys}^{g}=\frac1{2|\mathcal L|}\sum_{i\in\mathcal L}\left[\left(\frac{r_{P,i}}{s_S}\right)^2+\left(\frac{r_{Q,i}}{s_S}\right)^2\right]"></div>

Let 𝒟L contain labeled training graphs and 𝒟C all training input / collocation graphs. Unlabeled graphs still specify PQ and line parameters, enabling a physics loss without supervised targets.

<div class="bf-equation" data-math="\mathcal L(\theta)=\underbrace{\frac1{|\mathcal D_L|}\sum_{g\in\mathcal D_L}\ell_{data}^{g}}_{\mathcal L_{data}}+\lambda\underbrace{\frac1{|\mathcal D_C|}\sum_{g\in\mathcal D_C}\ell_{phys}^{g}}_{\mathcal L_{phys}},\qquad\theta\leftarrow\operatorname{Adam}(\theta,\nabla_\theta\mathcal L)"></div>

Each term is averaged over its own sample count. Omit the data term if no labels exist. **No labels and λ = 0 means no training signal**; random initialization is not a trained model. λ balances normalized terms, not a probability of constraint satisfaction. Changing normalization also changes what a particular λ means.

### Why not penalize every violation into a “safe” prediction?

Power-balance equations describe electrical states, including overloaded or undervoltage states. A security predictor must preserve the true state of dangerous operating points. Forcing every predicted state inside limits can make a real violation appear safe.

This objective therefore has **no voltage or current inequality penalty**; apply limits after inference. A dispatch optimizer can instead treat generation or load shedding as control decisions and handle inequalities conditionally. That is a different task from predicting the actual state at fixed PQ.

## 4. See the loss through a voltage perturbation
{: #loss-lab }

This workbench uses the contingency selected in section 8, initially outage 2–4. Start from unperturbed AC voltages: residuals should approach the solver tolerance. Then add 0.01 pu to Re(V₅). Ybus couples neighboring buses, so mismatch appears at bus 5 and its active neighbors. Compare the correct post-outage matrix with the stale base matrix.

{% include physics-informed-gnn-lab.html kind="loss" %}

## 5. How does the GNN receive a physical gradient?
{: #architecture }

Retain inputs xᵢ = [Pnet/0.2 pu, Qnet/0.1 pu, ref] and two computational arcs per active line. Use six hidden channels and four synchronous message layers. The matrices below are shared across buses and message layers, with **146 trainable parameters** in total.

<div class="bf-equation" data-math="h_i^{(0)}=\tanh(W_{in}x_i+b_{in}),\quad e_{ji}=[r_{ji}/0.05,x_{ji}/0.05]^T,\quad a_{ji}=\frac1{1+|z_{ji}|/0.05}"></div>
<div class="bf-equation" data-math="m_{j\to i}^{(k)}=a_{ji}h_j^{(k)}+W_e e_{ji},\quad \bar m_i^{(k)}=\operatorname{mean}_{j\in\mathcal N_c(i)}m_{j\to i}^{(k)}"></div>
<div class="bf-equation" data-math="h_i^{(k+1)}=\tanh(W_s h_i^{(k)}+W_n\bar m_i^{(k)}+W_{skip}x_i+b_h),\quad y_i=W_o h_i^{(4)}+b_o"></div>
<div class="bf-equation" data-math="\hat V_i=1+0.05y_{i,1}+j0.05y_{i,2}\ (i\in\mathcal L),\qquad\hat V_1=1+j0"></div>

The impedance gate is a chosen feature transform, not admittance. Empty-neighborhood means are zero. The readout does not clip voltages to the safe band. Numerical bus IDs, drawing coordinates, solved labels, and solved source power are excluded from inputs.

<div class="bf-equation" data-math="\nabla_\theta\ell_{phys}^{g}=\left(\frac{\partial\hat v}{\partial\theta}\right)^T\left(\frac{\partial r}{\partial\hat v}\right)^T\frac{r}{|\mathcal L|s_S^2},\quad \hat v=[u_2,\ldots,u_5,w_2,\ldots,w_5]^T"></div>

The equation above gives one graph’s gradient; training averages over collocation graphs. AC calculations use addition, multiplication, conjugation, and fixed Ybus; they are differentiable in u, w. Differentiate the residual with respect to voltage, then backpropagate through the readout, tanh, aggregation, and all four tied layers. **No differentiation through the Newton solver is required.** The source implements analytical derivatives and full backpropagation. All 146 joint-loss parameter gradients pass central finite differences; AC references are independently checked against pandapower.

## 6. Matched training and honest validation
{: #training }

Generate 8 training operating groups and 3 other validation groups with fixed seeds. Each group fixes demand, solar, and impedance, then expands into the base case and six known outages: 56 training and 21 validation graphs. **Split operating groups before expanding contingencies**, keeping variants of the same operating point on the same side.

Ranges: demand multiplier 0.6–1.5, bus-5 base load 60–160 kW, solar 0–100 kW, impedance multiplier 0.8–1.2; all start from the six-line base graph. By default only two training groups are labeled (14 graphs); 42 supply physics inputs only. Unlabeled graphs do not solve or retain AC voltage targets for training. Add independent Gaussian noise σ = 0.002 pu to labeled real and imaginary voltages. Validation uses clean AC targets and never contributes gradients.

{% include physics-informed-gnn-lab.html kind="training" %}

Defaults: 400 epochs, Adam learning rate 0.003, identical inputs, initialization, and optimization settings; data-only λ = 0 versus PI λ = 1. In the supplied snapshots, validation power-residual RMS falls from about **0.04217 pu** to **0.02441 pu**, but voltage-magnitude MAE changes from **0.00445 pu** to **0.00577 pu**. **The physics term improves equation consistency in this experiment, while voltage MAE worsens.** Noisy labels, limited capacity, and finite optimization can create this tradeoff.

Both default models predict all three AC-unsafe validation cases as safe. Overall correctness is 18/21, yet unsafe-case recall is zero. Inspecting those errors is more informative than reporting average loss or accuracy alone. Vary λ, labeled fraction, noise, and epochs and record all metrics; PI is not guaranteed to win. Use validation for tuning and a separate final test set; the Notebook includes an illustrative held-out group split.

## 7. Convert predicted states into N-1 criteria
{: #security }

Hold learned θ fixed and enumerate the base case plus every in-service line removed individually. **Each outage starts from the base; outages do not accumulate.** For each c, first check reachability from the sole reference source, then derive branch current and check limits:

<div class="bf-equation" data-math="\hat I_{ij}^c=\frac{\hat V_i^c-\hat V_j^c}{r_{ij}+jx_{ij}},\qquad V_{min}\leq|\hat V_i^c|\leq V_{max},\qquad |\hat I_{ij}^c|\leq I_{ij}^{max}"></div>

- Known unsupplied buses fail by topology. Fixed-PQ solar does not become a voltage reference.
- A supplied case fails when any bus voltage or in-service current violates limits. Default voltage band: 0.95–1.05 pu.
- AC numerical failure is **unknown**, as are model criteria without trained weights. Loss of supply and numerical failure are different outcomes.
- Any failed case fails the aggregate. If none fail but any are unknown, the aggregate is unknown. Only all passing cases show within limits. Learned columns are predictions, requiring AC or other trusted verification.

### What is one physical correction?

Optionally start at the PI-GNN state and take **one** backtracked Newton step with the post-outage Jacobian, then check limits. This is a separate numerical step after inference, labeled “PI + 1 Newton.” Training metrics always use raw GNN outputs. One correction is not proof of convergence, and a low residual does not imply limits are satisfied.

The scope is **balanced AC static screening at fixed PQ, without redispatch**. It does not assess transient stability, frequency, protection, device control, or source capacity. To extend to three-phase unbalance, predict Vabc (and neutral if needed) and replace residuals with the phase / neutral equations from [Unbalanced Power Flow]({{ '/teaching/physics-informed-gnn/unbalanced-power-flow/' | relative_url }}). Sequence components help analyze outputs; they do not replace the applicable phase-domain model.

## 8. Interactive microgrid N-1 experiment
{: #interactive-lab }

Choose light demand, then stressed demand; compare AC with both model columns. Every single outage remains connected in the default two-path network. “Loss of supply” opens the 1–3 backup in the base and selects outage 1–2. Changing ratings changes security boundaries, not inferred voltage or power mismatch. Demand, solar, and impedance change physical inputs.

{% include physics-informed-gnn-lab.html kind="screen" %}

## 9. Read, run, and edit complete Python
{: #code-lab }

Folded `model.py` contains the graph, AC residuals, complete backpropagation, and training. `main.py` selects inputs, applies active weights, enumerates outages, and reports results. Inference does not require pandapower; separate `solve_ac()` calls generate references. The Python panel runs independently and plots its own returned values.

{% include physics-informed-gnn-lab.html kind="code" %}

## 10. Practice and downloads
{: #practice }

1. At AC voltages for outage 2–4, add 0.01 pu to Re(V₅). Which active neighbors show ΔP/ΔQ? What changes if you use stale base-case Ybus?
2. At fixed predictions, move λ from 0 to 2. What changes immediately? What changes only after retraining?
3. Train with 0% labels and λ = 0. Why must the data-only model remain unknown? What information does an unlabeled graph provide when λ > 0?
4. Find a false-safe prediction at stressed demand. Compare voltage error, power mismatch, and distance to the violated limit.
5. Enable one Newton correction; record before/after maximum power residual and criteria. Why must corrected results be reported separately from raw GNN performance?
6. Design splits for unseen outages or unseen networks. Which question does the current operating-group split answer?

- [Complete standalone Notebook]({{ '/assets/code/physics_informed_gnn.ipynb' | relative_url }}): source, training from scratch, diagrams, loss perturbation, N-1 comparisons, gradient checks, and a held-out test split. Computation uses the standard library; figures need Matplotlib.
- [Complete Python model]({{ '/assets/code/physics_informed_gnn.py' | relative_url }}) and [default fitted snapshots]({{ '/assets/code/physics_informed_gnn_weights.json' | relative_url }}), including configurations and validation metrics.
- [MATPOWER: AC Power Flow](https://matpower.app/manual/matpower/ACPowerFlow.html): bus types, references, and AC solution; this chapter uses rectangular voltages.
- [Raissi et al.: Physics-informed Neural Networks](https://maziarraissi.github.io/PINNs/): original data-plus-equation-residual work in a PDE setting; this lesson adapts the idea to graph learning and algebraic AC equations.
- [PyG: Message Passing Networks](https://pytorch-geometric.readthedocs.io/en/latest/tutorial/create_gnn.html): message, aggregate, and update conventions. Our standard-library model exposes every gradient for inspection.

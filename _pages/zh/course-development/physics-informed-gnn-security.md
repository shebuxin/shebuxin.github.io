---
title: "Physics-informed GNN · 微电网 N-1 安全预测"
permalink: /zh/teaching/physics-informed-gnn/physics-informed-gnn-security/
layout: course
lang: zh
physics_informed_gnn: true
course_title: "Physics-informed GNN · 第 6 模块"
parent_url: /zh/teaching/physics-informed-gnn/
parent_title: "返回 Physics-informed GNN 课程"
description: "将平衡 AC 潮流与图神经网络结合，推导功率平衡残差并构造联合损失函数，训练对照模型，并交互筛查微电网 N-1 电压、电流和失供。"
redirect_from:
  - "/zh/teaching/course-development/physics-informed-gnn/physics-informed-gnn-security/"
---

[平衡潮流]({{ '/zh/teaching/physics-informed-gnn/balanced-power-flow/' | relative_url }})告诉我们电压必须满足哪些方程，[GNN 入门]({{ '/zh/teaching/physics-informed-gnn/gnn-preliminary/' | relative_url }})介绍了怎样让节点交换信息。本章将两者连接起来：**GNN 预测复电压，用交流潮流方程检验这些电压在给定网络中是否满足功率平衡，再将功率失配计入训练损失。** 训练后逐条退出线路，用预测电压计算电流，筛查微电网 N-1 工况。

<div class="pi-note"><strong>本章目标：</strong>从给定 PQ、图结构和线路参数写出可微物理残差；解释标签项、物理项和参考节点边界；完成纯数据 / Physics-informed 对照训练；识别“残差小”“预测准”和“工况未越限”之间的区别。</div>

<nav class="bf-toc" aria-label="本章导航"><a href="#bridge">任务与模型</a><a href="#ac-residual">AC 物理残差</a><a href="#joint-loss">联合损失</a><a href="#loss-lab">损失函数实验</a><a href="#architecture">GNN 与梯度</a><a href="#training">对照训练</a><a href="#security">N-1 判据</a><a href="#interactive-lab">安全实验</a><a href="#code-lab">Python</a><a href="#practice">练习与下载</a></nav>

## 1. 从电压回归走向物理约束
{: #bridge }

上一章用线性电压近似说明消息传递；本章参考标签改为**完整的平衡 AC 潮流**。继续使用五节点微电网：节点 1 是唯一外部电压源，节点 2 为带负荷的连接节点，节点 3、5 接负荷，节点 4 接负荷与固定 PQ 光伏。为观察有备用供电路径时单条线路退出运行的影响，增加 1–3 线路；默认 3–5 联络线也闭合。两条路径都接向同一个节点 1，并没有新增第二个电压源。

<figure class="pi-path"><div><strong>① 给定工况</strong><span>P、Q、线路 r/x、线路退出后的连接关系。没有已求解的电压标签作为输入。</span></div><div><strong>② GNN 输出</strong><span>四层消息传递 → 各 PQ 节点的 Re(V)、Im(V)。参考节点硬固定。</span></div><div><strong>③ AC 残差 → 物理损失</strong><span>Ybus V → I → S。检查预测电压与指定功率是否一致，反传至 θ。</span></div><div><strong>④ 安全筛查</strong><span>固定 θ，对每种线路退出工况分别进行推理，再检查失供、电压和电流限值。</span></div></figure>

### 先明确假设、单位与符号

- 平衡三相稳态；线路只含串联阻抗，无变压器、并联电纳、调压器。负荷与逆变器均为指定的恒定 PQ，没有 PV 电压控制。
- 三相功率基值 1 MVA，线电压基值 0.4 kV，因此 Zbase = 0.16 Ω、Ibase = 1443.376 A。下文 V、P、Q、r、x 及潮流方程均用 pu；kW/kvar 在输入时换算。
- **Pnet、Qnet 以消耗为正**：净负荷 = 负荷 − 发电。AC 方程的 Sinj 以注入网络为正，所以 PQ 节点指定 Sinj = −Pnet − jQnet。
- 节点 1 固定 V₁ = 1 + j0。其输入 P = Q = 0 是占位值，实际供电由 AC 解决定，不能强迫参考节点满足“零注入”。光伏 Q = 0，不会在断网后自动形成电压。

| 节点 | 倍率为 1 时的负荷 | 发电 / 输入约定 |
|---|---|---|
| 1 | 外部参考源 | V = 1∠0；P/Q 输入占位为 0 |
| 2 | 80 kW / 30 kvar | 无发电 |
| 3 | 100 kW / 40 kvar | 无发电 |
| 4 | 60 kW / 25 kvar | 默认光伏 50 kW，Q = 0 |
| 5 | 默认 100 kW / 40 kvar | 可改基准 kW，Q/P = 0.4 |

负荷倍率作用于所有负荷，光伏独立设置。默认负荷倍率 1.2，所以节点 4 净功率为 22 kW / 30 kvar。

| 线路 | r pu | x pu | 电流额定值 pu（A） |
|---|---|---|---|
| 1–2 | 0.040 | 0.025 | 0.50（721.69） |
| 2–3 | 0.060 | 0.035 | 0.22（317.54） |
| 2–4 | 0.050 | 0.030 | 0.22（317.54） |
| 4–5 | 0.055 | 0.035 | 0.18（259.81） |
| 3–5 | 0.080 | 0.050 | 0.18（259.81） |
| 1–3 | 0.070 | 0.045 | 0.45（649.52） |

这些是教学算例的假定参数与额定值。阻抗倍率缩放 r/x，额定值倍率单独缩放电流上限。

## 2. 从复电压推导 AC 物理残差
{: #ac-residual }

用 c 表示基准工况或某个单线路退出工况。每个 c 都要同时重建**计算弧和导纳矩阵 Yᶜ**。线路 i–j 退出时，去掉两个方向的消息弧，也去掉该线路对 Yii、Yjj 的 +yij 和对 Yij、Yji 的 −yij 贡献。其中小写 yij = 1/(rij + jxij) 是线路导纳，大写 Yij 是节点导纳矩阵元素。

<div class="bf-equation" data-math="\hat V_i=u_i+jw_i,\quad Y^c=G^c+jB^c,\quad \hat I=Y^c\hat V,\quad \hat S_i^{inj}=\hat V_i\overline{\hat I_i}"></div>

<figure class="pi-path"><div><strong>电压状态</strong><span>GNN 给出 u、w；它们是可求导的连续输出。</span></div><div><strong>网络电流</strong><span>Ir = Gu − Bw<br>Ii = Bu + Gw</span></div><div><strong>节点功率</strong><span>Pcalc = u Ir + w Ii<br>Qcalc = w Ir − u Ii</span></div><div><strong>与指定值比较</strong><span>rP = Pcalc + Pnet<br>rQ = Qcalc + Qnet</span></div></figure>

因此对于 PQ 节点集合 ℒ = {2,3,4,5}：

<div class="bf-equation" data-math="r_{P,i}=u_i\sum_j(G^c_{ij}u_j-B^c_{ij}w_j)+w_i\sum_j(B^c_{ij}u_j+G^c_{ij}w_j)+P_i^{net}"></div>
<div class="bf-equation" data-math="r_{Q,i}=w_i\sum_j(G^c_{ij}u_j-B^c_{ij}w_j)-u_i\sum_j(B^c_{ij}u_j+G^c_{ij}w_j)+Q_i^{net}"></div>

准确潮流解应使上述失配接近零；GNN 输出通常不完全满足。**参考源节点的 P、Q 不加入残差**，因为其供电并非预先指定。模型直接令 V̂₁ = 1 + j0，是硬边界；对 PQ 节点功率平衡使用带有限权重的损失项，是软约束。

### 例题：残差里的正负号

默认倍率 1.2 时，节点 2 消耗 0.096 + j0.036 pu。若某个预测状态产生的网络注入为 −0.090 − j0.030 pu，则 rP,2 = +0.006、rQ,2 = +0.006 pu。它尚未解释给定消耗。取功率尺度 sS = 0.2 pu，这一节点的两个归一化残差均为 0.03；在四个 PQ 节点、八项平均中，该节点贡献 (0.03² + 0.03²)/8 = **0.000225**。电流和功率均由同一组预测电压计算，没有额外的隐藏标签。

## 3. 用功率平衡残差构造损失项
{: #joint-loss }

一张图的标签项使用复电压实部、虚部；物理项使用 PQ 功率失配。固定 sV = 0.05 pu、sS = 0.2 pu，避免直接把不同单位和尺度的误差相加。

<div class="bf-equation" data-math="\ell_{data}^{g}=\frac1{2|\mathcal L|}\sum_{i\in\mathcal L}\left[\left(\frac{\hat u_i-u_i^{obs}}{s_V}\right)^2+\left(\frac{\hat w_i-w_i^{obs}}{s_V}\right)^2\right]"></div>
<div class="bf-equation" data-math="\ell_{phys}^{g}=\frac1{2|\mathcal L|}\sum_{i\in\mathcal L}\left[\left(\frac{r_{P,i}}{s_S}\right)^2+\left(\frac{r_{Q,i}}{s_S}\right)^2\right]"></div>

将有标签的训练图集合记为 𝒟L，全部训练输入 / 配点图集合记为 𝒟C。一个无标签图仍提供线路参数和指定 PQ，所以可以计算物理项，但不能计算监督项。

<div class="bf-equation" data-math="\mathcal L(\theta)=\underbrace{\frac1{|\mathcal D_L|}\sum_{g\in\mathcal D_L}\ell_{data}^{g}}_{\mathcal L_{data}}+\lambda\underbrace{\frac1{|\mathcal D_C|}\sum_{g\in\mathcal D_C}\ell_{phys}^{g}}_{\mathcal L_{phys}},\qquad\theta\leftarrow\operatorname{Adam}(\theta,\nabla_\theta\mathcal L)"></div>

两项分别按自己的样本数平均。无标签时监督项省略；**无标签且 λ = 0 就没有训练信号**，不能把随机初始化叫作训练完成。λ 是归一化后两项的权衡，不是满足约束的概率。改变归一化尺度也会改变相同 λ 的意义。

### 为什么不惩罚所有越限，让模型输出“安全”？

功率平衡等式描述**可行的电气状态**，其中既有安全状态，也有过载、欠压状态。安全预测必须保留危险工况的真实电压和电流。若对所有输入都加入“必须在限值内”的惩罚，可能会把真正的危险输出推向看似安全，反而破坏任务。

本章的损失函数 **不含电压 / 电流不等式惩罚**；限值用于推理后的筛查。在可控的调度优化任务中，可以把发电、负荷削减等控制量作为决策变量，并有条件地处理不等式；那与本章“固定 PQ 下预测实际状态”是不同的问题。

## 4. 观察电压扰动如何改变损失值
{: #loss-lab }

下方工作台联动第 8 节安全表中选定的工况，默认退出线路 2–4。先保持 AC 电压无扰动，物理残差应接近求解容差；再给 Re(V₅) 加 0.01 pu。因为 Ybus 将邻接节点耦合起来，失配会出现在节点 5 及其接通邻居。比较用线路退出后的节点导纳矩阵与用原基准矩阵算出的残差，检查所用拓扑是否与工况一致。

{% include physics-informed-gnn-lab.html kind="loss" %}

## 5. GNN 输出怎样得到物理梯度？
{: #architecture }

沿用上一章的输入 xᵢ = [Pnet/0.2 pu, Qnet/0.1 pu, ref]，每条在运物理线路展开为双向计算弧。本章采用六维隐藏状态、四层同步消息传递；下列矩阵在节点和消息层之间共享，共 **146 个可训练参数**。

<div class="bf-equation" data-math="h_i^{(0)}=\tanh(W_{in}x_i+b_{in}),\quad e_{ji}=[r_{ji}/0.05,x_{ji}/0.05]^T,\quad a_{ji}=\frac1{1+|z_{ji}|/0.05}"></div>
<div class="bf-equation" data-math="m_{j\to i}^{(k)}=a_{ji}h_j^{(k)}+W_e e_{ji},\quad \bar m_i^{(k)}=\operatorname{mean}_{j\in\mathcal N_c(i)}m_{j\to i}^{(k)}"></div>
<div class="bf-equation" data-math="h_i^{(k+1)}=\tanh(W_s h_i^{(k)}+W_n\bar m_i^{(k)}+W_{skip}x_i+b_h),\quad y_i=W_o h_i^{(4)}+b_o"></div>
<div class="bf-equation" data-math="\hat V_i=1+0.05y_{i,1}+j0.05y_{i,2}\ (i\in\mathcal L),\qquad\hat V_1=1+j0"></div>

阻抗门控 a 是人工选择的特征变换，不是导纳。空邻居的 mean 取零。读出没有把电压裁剪到安全区间。模型不使用节点编号、画图坐标、AC 标签或参考源的已求解功率作为输入。

<div class="bf-equation" data-math="\nabla_\theta\ell_{phys}^{g}=\left(\frac{\partial\hat v}{\partial\theta}\right)^T\left(\frac{\partial r}{\partial\hat v}\right)^T\frac{r}{|\mathcal L|s_S^2},\quad \hat v=[u_2,\ldots,u_5,w_2,\ldots,w_5]^T"></div>

上式给出一张图的梯度；训练时再对配点图平均。AC 运算由加、乘、共轭和固定 Ybus 构成，对 u、w 可微。先计算功率残差对预测电压的雅可比矩阵，用它求出物理损失对电压的梯度。再从读出层开始，沿 tanh 激活和邻居聚合反向传播，累加四层消息传递对共享参数的梯度贡献。**训练时不需要对 Newton 求解器反传**；本例用解析导数与完整反向传播，代码可以逐行检查。联合损失对全部 146 个参数的梯度均通过了中心差分检验；参考潮流另与 pandapower 核对。

## 6. 控制变量训练与诚实的验证
{: #training }

固定种子生成 8 个训练运行工况组和另外 3 个验证组；每组先确定负荷、光伏、阻抗，再生成基准工况和六种已知的单线路退出工况，共 56 个训练图、21 个验证图。**先按运行工况分组，再生成各组的线路退出工况**，使同一运行点的各个线路退出工况都留在同一数据集中。

运行组范围：负荷倍率 0.6–1.5，节点 5 基准负荷 60–160 kW，光伏 0–100 kW，阻抗倍率 0.8–1.2；均以默认六线路拓扑为基准。默认仅前 2 个训练组有标签，即 14 张图，其余 42 张图只有物理输入。无标签图不求解或存储 AC 电压供训练使用。标签实部与虚部分别叠加 σ = 0.002 pu 的独立高斯噪声；验证使用干净 AC 标签，且不参与梯度。

{% include physics-informed-gnn-lab.html kind="training" %}

默认 400 epochs、Adam 学习率 0.003。固定数据、初始化和优化设置，纯数据组 λ = 0，PI 组 λ = 1。课程快照的验证结果：功率残差 RMS 从纯数据的约 **0.04217 pu** 降到 PI 的 **0.02441 pu**；电压幅值 MAE 却从 **0.00445 pu** 变为 **0.00577 pu**。**物理项在这个实验中改善了方程一致性，但没有改善电压 MAE。** 这是带噪标签、有限模型与有限训练下可能出现的权衡。

两组默认都把验证集 3 个 AC 不安全工况误判为安全。总体正确 18/21 看起来不低，但对危险工况的检出率为 0。检查误判比只展示平均损失 或总体准确率更有教学意义。尝试改变 λ、标签比例、噪声和轮数，记录各指标；不要预设 PI 必然胜出。调参用验证组，最终报告还需要独立测试组，Notebook 提供一个留出组示例。

## 7. 从状态预测得到 N-1 安全判据
{: #security }

固定训练后的参数 θ，先计算基准工况，再逐条评估在运线路退出的影响。**每次都从同一基准工况出发，只退出一条线路。** 对每个 c，先检查是否仍可连到唯一参考源；然后从预测电压计算：

<div class="bf-equation" data-math="\hat I_{ij}^c=\frac{\hat V_i^c-\hat V_j^c}{r_{ij}+jx_{ij}},\qquad V_{min}\leq|\hat V_i^c|\leq V_{max},\qquad |\hat I_{ij}^c|\leq I_{ij}^{max}"></div>

- 有失供节点，直接由图连接判为不通过；固定 PQ 光伏不承担孤岛电压参考。
- 已供电工况中，任一节点电压或在运线路电流越限即不通过。默认电压带为 0.95–1.05 pu。
- AC 数值求解失败为**未知**；缺少训练权重时模型结果也为未知。已知失供与数值失败有不同含义。
- 总判据包含基准工况及全部候选：任一不通过则总判据不通过；没有不通过但存在未知则总判据未知；全部满足才显示未越限。模型列是预测，需要 AC 或其他可信分析验证。

### 一次物理校正是什么？

可选地从 PI-GNN 输出出发，用线路退出后的潮流雅可比矩阵做**一次**带回溯的牛顿迭代，再检查安全限值。它使用数值求解器计算，是推理之后的独立步骤；页面会标为“PI + 1 Newton”。训练面板的验证指标始终使用未经牛顿校正的 GNN 预测值。单步校正不等于收敛证明，低残差也不等于没有越限。

本例只筛查**平衡 AC 静态、固定 PQ、无再调度**的单线路退出，不评价暂态稳定性、频率、保护配合、设备控制或源容量。三相不平衡扩展可以让 GNN 预测 Vabc（必要时含中性线），再用 [不平衡潮流]({{ '/zh/teaching/physics-informed-gnn/unbalanced-power-flow/' | relative_url }})的逐相 / 中性线方程替换残差；正负零序是输出分析工具，不能代替适用的相域物理模型。

## 8. 微电网 N-1 交互实验
{: #interactive-lab }

先点“轻载”，再点“高负荷”，比较 AC 与两个模型的判断。在默认双路径网络中，任意一条线路单独退出后，各节点仍与电源连通；“观察失供”会回到 1–3 断开的馈线并退出 1–2。改变电流额定值只改变安全边界，不应改变 GNN 电压或功率残差。改变负荷 / 光伏 / 阻抗则改变物理输入。

{% include physics-informed-gnn-lab.html kind="screen" %}

## 9. 阅读、运行和修改完整 Python
{: #code-lab }

折叠的 `model.py` 包含从图、AC 残差到全部反向传播和训练的实现。`main.py` 负责选择输入、调用当前权重、枚举线路退出工况并输出结果。默认推理不调用 pandapower；AC 参考由单独的 `solve_ac()` 计算。Python 面板独立执行，返回值直接用于其图表。

{% include physics-informed-gnn-lab.html kind="code" %}

## 10. 练习与下载
{: #practice }

1. 在默认退出 2–4 的 AC 电压上，把 Re(V₅) 增加 0.01 pu，记录 ΔP/ΔQ。哪些接通邻居出现失配？误用基准 Ybus 有什么后果？
2. 保持同一预测输出，把 λ 从 0 调到 2；哪些数字立即变化？重新训练后，变化的对象又是什么？
3. 标签比例设为 0、λ = 0，然后训练。为什么纯数据组保持未知？λ > 0 时无标签图提供哪些训练信息？
4. 用两组默认模型查看高负荷工况，找出一次“误判为安全”。分别比较电压误差、功率残差和越限距离。
5. 开启一次 Newton 校正，记录前后的最大功率残差和判断；解释为什么不能把校正后的结果记为 raw GNN 表现。
6. 若目标是“训练时未见过的线路退出工况”或“未见过的网络”，如何重新按退出线路或网络拓扑划分训练、验证、测试？当前按运行组的划分回答了哪个问题？

- [完整独立 Notebook]({{ '/assets/code/physics_informed_gnn.ipynb' | relative_url }})：含模型源码、从零训练、图示、电压扰动对损失的影响、N-1 对照、梯度检查与留出测试组；计算仅依赖标准库，绘图用 Matplotlib。
- [完整 Python 模型]({{ '/assets/code/physics_informed_gnn.py' | relative_url }})、[课程默认训练快照]({{ '/assets/code/physics_informed_gnn_weights.json' | relative_url }})：快照同时记录训练配置与验证指标。
- [MATPOWER：AC Power Flow](https://matpower.app/manual/matpower/ACPowerFlow.html)：节点类型、参考条件和 AC 求解；本章使用矩形电压坐标。
- [Raissi 等：Physics-informed Neural Networks](https://maziarraissi.github.io/PINNs/)：数据与方程残差联合学习的原始工作，背景为 PDE；本章将这一思路用于图网络与 AC 代数方程。
- [PyG：Message Passing Networks](https://pytorch-geometric.readthedocs.io/en/latest/tutorial/create_gnn.html)：消息、聚合、更新的实现约定。本教学模型为可检查全部梯度的标准库实现。

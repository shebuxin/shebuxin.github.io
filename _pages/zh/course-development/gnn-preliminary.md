---
title: "GNN 入门 · 图、特征与消息传递"
permalink: /zh/teaching/physics-informed-gnn/gnn-preliminary/
layout: course
lang: zh
gnn_preliminary: true
course_title: "Physics-informed GNN · 第 5 模块"
parent_url: /zh/teaching/physics-informed-gnn/
parent_title: "返回 Physics-informed GNN 课程"
description: "把微电网表示为图，理解节点与边特征，逐层观察消息传递，并在浏览器训练一个可编辑的七参数 GNN。"
redirect_from:
  - "/zh/teaching/course-development/physics-informed-gnn/gnn-preliminary/"
---

上一章 [AI 入门]({{ '/zh/teaching/physics-informed-gnn/ai-preliminary/' | relative_url }})用 MLP 学习输入—输出关系。微电网还包含一类重要信息：**哪些节点经由什么线路相互连接？** 本章把这些关系放入计算过程，再通过一个可以逐步核对计算结果的电压预测任务，训练小型图神经网络 **GNN**。

<div class="gnn-note"><strong>本章目标：</strong>读懂图的节点表与边表，手算一条消息，解释一层网络能看到多远，并运行可训练的小型 GNN。交互例子会区分图结构、隐藏特征、电压读出和物理参考。</div>

<nav class="bf-toc" aria-label="本章导航"><a href="#graphs">什么是图</a><a href="#features">节点与边特征</a><a href="#message-passing">消息传递</a><a href="#worked-example">单层例题</a><a href="#interactive-lab">微电网实验</a><a href="#learning">训练 GNN</a><a href="#code-lab">Python</a><a href="#practice">练习</a><a href="#resources">下载资料</a></nav>

## 1. 图描述“谁与谁相连”
{: #graphs }

预备知识：向量、加权求和，以及上一章的 tanh、MSE 和梯度下降。潮流基础有助于理解物理例子，但计算消息本身并不需要先掌握潮流求解器。

<div class="bf-equation" data-math="\mathcal G=(\mathcal V,\mathcal E),\qquad |\mathcal V|=N,\quad |\mathcal E|=M"></div>

**节点（node）**表示对象，**边（edge）**表示对象之间的关系。在本例中，节点是电气母线，边是线路或联络线。换一个任务，节点也可以是原子或人，特征含义随之改变。节点编号用于识别表格中的行，本身不是一个物理测量或空间坐标。

普通 MLP 可以接收拼接起来的节点向量，但需要预先约定节点顺序和连接关系的表示方式。消息传递 GNN 显式使用邻居关系，并在每个节点复用同一局部计算规则。这是一种结构选择，不意味着所有任务上 GNN 都一定优于 MLP。

<figure class="gnn-path"><div><strong>1 · 图结构</strong><span>母线与当前可用的电气连接。</span></div><div><strong>2 · 特征</strong><span>节点 X、线路属性 E 与开关状态。</span></div><div><strong>3 · 消息</strong><span>邻居信息 → 聚合 → 节点更新。</span></div><div><strong>4 · 读出</strong><span>逐节点预测，或汇总为整图输出。</span></div></figure>

### 电气连接是无向的，计算消息可以有方向

一条串联线路连接两个节点，并没有预先规定实际功率的方向。这里把它作为一条无向物理边。为了让两端交换信息，再生成 j → i、i → j 两条**计算弧**。五节点辐射网有四条接通的物理线路，因此有八条计算弧。图中的消息箭头表示数据传播方向，不表示电流或有功功率的正负。

二值邻接矩阵 A 记录当前邻居：相连时 Aᵢⱼ = 1，否则为 0。它与 Ybus 不同：**A 记录连接关系，Ybus 是复数物理网络算子**。本例 A 不添加自环，节点自身的信息由更新公式里的独立项保留。

## 2. 给节点与线路添加特征
{: #features }

先介绍五节点微电网，再给特征赋值：节点 1 是唯一的外部参考源；节点 2 是带负荷的分支点；节点 3、5 带负荷；节点 4 同时有负荷和光伏逆变器。默认线路为 1–2、2–3、2–4、4–5；常开的联络线 3–5 可以提供另一条路径。

### 物理假设与输入约定

- 三相平衡稳态，线路采用串联阻抗，设备采用指定净 PQ。
- 三相容量基准为 1 MVA，线电压基准为 0.4 kV；阻抗基准为 Zbase = 0.16 Ω。
- 节点 P、Q **以净消耗为正**，即负荷减发电。光伏按固定 PQ 发有功，Q = 0，不调节电压，也不自动维持断开的孤岛。
- 节点 1 的参考电压为 1∠0 pu。其输入 P = Q = 0 是占位值，**不是求解得到的电源出力**；另用参考标记表示它的角色。

| 节点 | 倍率 1 时的负荷 P / Q | 发电 | 默认净 P / Q |
|---|---|---|---|
| 1 | 参考节点 | 外部电源 | 输入占位值 0 / 0 |
| 2 | 80 kW / 30 kvar | 无 | 80 kW / 30 kvar |
| 3 | 100 kW / 40 kvar | 无 | 100 kW / 40 kvar |
| 4 | 60 kW / 25 kvar | 光伏 50 kW | 10 kW / 25 kvar |
| 5 | 100 kW / 40 kvar | 无 | 100 kW / 40 kvar |

负荷倍率作用于全部负荷，包括“节点 5 基准负荷”滑块；光伏独立设置。节点 5 的负荷保持 Q/P = 0.4。交互面板会显示控件对应的物理量与归一化输入。

### 节点矩阵 X

<div class="bf-equation" data-math="\boldsymbol x_i=\left[\frac{P_i^{net}}{0.2\,\mathrm{pu}},\frac{Q_i^{net}}{0.1\,\mathrm{pu}},\mathrm{ref}_i\right],\quad \mathrm{ref}_i=\begin{cases}1&i\text{ is the reference}\\0&\text{otherwise}\end{cases},\quad X\in\mathbb R^{5\times3}"></div>

以节点 2 为例，80 kW = 0.08 pu，30 kvar = 0.03 pu，因此 x₂ = [0.4, 0.3, 0]。归一化常数是固定教学尺度，不从验证标签中拟合。求解得到的电压是预测目标，不放入输入特征。节点编号和图上的绘制坐标也不放入 X。

### 边表与稀疏索引

| 线路 | r（pu） | x（pu） | 默认状态 |
|---|---|---|---|
| 1–2 | 0.040 | 0.025 | 接通 |
| 2–3 | 0.060 | 0.035 | 接通 |
| 2–4 | 0.050 | 0.030 | 接通 |
| 4–5 | 0.055 | 0.035 | 接通 |
| 3–5 | 0.080 | 0.050 | 联络线断开 |

每条物理边记录 [r, x, status]。阻抗倍率同时缩放 r、x。开路线路仍保留在设备表中，但不会在消息图中产生计算弧。每条接通线路的两个计算方向使用相同的互易串联线路属性。

`edge_index` 的形状为 [2, 计算弧数]，第一行是发送端，第二行是接收端。Python / PyG 常用零基索引，因此物理节点 1 对应数组索引 0。只考虑线路 1–2 时：

```python
edge_index = [[0, 1],    # 发送：节点 1，节点 2
              [1, 0]]    # 接收：节点 2，节点 1
```

## 3. 消息 → 聚合 → 更新
{: #message-passing }

一层消息传递先为每条接通计算弧构造消息，再以不依赖邻居排列顺序的方式聚合入站消息，最后更新接收节点的状态。这个结构可以对照 [MPNN 原始论文](https://proceedings.mlr.press/v70/gilmer17a.html)与 [PyG 官方消息传递教程](https://pytorch-geometric.readthedocs.io/en/latest/tutorial/create_gnn.html)阅读。

<div class="bf-equation" data-math="\boldsymbol m_{j\to i}^{(\ell)}=\phi_\theta(\boldsymbol h_i^{(\ell)},\boldsymbol h_j^{(\ell)},\boldsymbol e_{ji}),\qquad \boldsymbol a_i^{(\ell)}=\operatorname{AGG}_{j\in\mathcal N(i)}\boldsymbol m_{j\to i}^{(\ell)}"></div>
<div class="bf-equation" data-math="\boldsymbol h_i^{(\ell+1)}=\psi_\theta(\boldsymbol h_i^{(\ell)},\boldsymbol a_i^{(\ell)}),\qquad H^{(0)}=X"></div>

φ、ψ 可以由 MLP 构造，隐藏维度也可以逐层改变。Sum 保留贡献数量的影响，mean 则除以当前入站邻居数。两者都不依赖邻居在表格中的排列顺序，也没有一种在所有任务上都更合适。本例将空邻域的聚合定义为零。

<figure class="gnn-path"><div><strong>邻居状态</strong><span>读取邻居的旧状态与连接线路的特征。</span></div><div><strong>逐边消息</strong><span>每条接通计算弧使用同一规则。</span></div><div><strong>聚合</strong><span>将入站消息向量求和或求平均。</span></div><div><strong>更新</strong><span>结合自身信息，再经过 tanh。</span></div></figure>

### 一层是一跳，不是一个训练 epoch

每个接收端都读取**上一层**状态。如果直接原地依次修改节点，后处理的节点会读到已经更新的值，就不再是这里定义的同步层。一层局部消息可以依赖一跳邻居；K 层可以依赖最多 K 跳范围内的信息，前提是网络只做局部消息传递。整图 pooling 会引入另一类依赖，本例不在局部层中使用它。

相同参数作用于各个节点和计算弧。若一致地重新编号节点，节点输出也随之以同样方式重新排列，这称为**置换等变性（permutation equivariance）**。对节点表示做均值等对称的整图读出，则具有置换不变性。并不是任意标为 GNN 的实现都自动具有这些性质；输入表示和参数共享必须满足相应的重编号约定。

## 4. 手算一层真正执行的消息传递
{: #worked-example }

为了让每次乘法都可检查，使用三个隐藏通道的简化 edge-weighted MPNN：

<div class="bf-equation" data-math="a_e=\frac{1}{1+\sqrt{r_e^2+x_e^2}/0.05},\quad \boldsymbol m_{j\to i}^{(\ell)}=a_e\boldsymbol h_j^{(\ell)},\quad \boldsymbol h_i^{(\ell+1)}=\tanh\!\left(\alpha\boldsymbol h_i^{(\ell)}+\beta\operatorname{AGG}_{j\in\mathcal N(i)}\boldsymbol m_{j\to i}^{(\ell)}+\gamma\boldsymbol x_i\right)"></div>

r、x 取 pu 数值，因此 aₑ 无量纲。这是人为选择的特征门控，**不是电气导纳或功率传输定律**。关闭阻抗门控后，接通边的 aₑ 全部变为 1，消息不再包含阻抗信息。α 保留旧状态，β 控制邻居消息的影响，γ 从原始输入保留跳连；tanh 对每个通道分别作用。

本教学模型让 α、β、γ 在通道、节点以及**层与层之间**共享。一般 GNN 可以使用矩阵或 MLP，并让各层参数不同。这里的共享更新使模型足够小，能够用可读源码完整推导与训练。

默认手动权重为 α = 0.5、β = 0.6、γ = 0.4。节点 2 在第一层收到：

| 计算弧 | 门控 | 发送端 h⁽⁰⁾ | 消息 aₑh⁽⁰⁾ |
|---|---|---|---|
| 1 → 2 | 0.514563 | [0, 0, 1] | [0, 0, 0.514563] |
| 3 → 2 | 0.418542 | [0.5, 0.4, 0] | [0.209271, 0.167417, 0] |
| 4 → 2 | 0.461640 | [0.05, 0.25, 0] | [0.023082, 0.115410, 0] |

Mean 聚合得到 [0.077451, 0.094276, 0.171521]。代入 h₂⁽⁰⁾ = x₂ = [0.4, 0.3, 0]：

<div class="bf-equation" data-math="\boldsymbol h_2^{(1)}=\tanh\!\left(0.5[0.4,0.3,0]+0.6[0.077451,0.094276,0.171521]+0.4[0.4,0.3,0]\right)\approx[0.385472,0.315431,0.102551]"></div>

第三个通道变为非零，是因为带有参考标记的邻居传入了信息。经过更新，这些通道已经是**潜在特征（latent features）**，不能再逐项解释为 P、Q、电压。隐藏宽度仍为三，并不意味着物理含义原样保留。

## 5. 交互探索微电网图
{: #interactive-lab }

从节点 2、第一层开始，把入站消息表与上面的例题对照。随后观察节点 1，并改变节点 5 的负荷：默认路径为 5–4–2–1，因此节点 1 的表示在第 3 层之前不能受到该变化影响。参考节点的电压读出另外固定为 1，做局部性实验时应看**节点表示图**。

{% include gnn-preliminary-lab.html kind="graph" %}

再闭合 3–5 联络线，或者断开 2–4，重新检查邻居集合与覆盖范围。线路状态必须改变计算图；只把一条线路标成“断开”，却保留原来的邻接关系，会允许消息穿过不存在的连接。节点失去唯一电源后，图运算仍能得到数值，但这些数值不能证明存在供电运行点。

## 6. 加入读出层，并从数据中学习参数
{: #learning }

消息层产生节点表示，再通过**逐节点共享读出**预测归一化电压降：

<div class="bf-equation" data-math="\hat d_i=\boldsymbol w^{\mathsf T}\boldsymbol h_i^{(K)}+b,\qquad \hat v_i=1-0.05\hat d_i,\quad i\ne1;\qquad\hat v_1=1"></div>

模型共有七个可训练标量：α、β、γ、w₁、w₂、w₃、b。训练会通过读出层和**每一层消息传递**反向传播，为在各层、各节点复用的参数累加梯度，并不只是固定节点表示后单独拟合读出层。

### 电压标签从哪里来？

为了聚焦 GNN 的计算过程，这里用小型**平衡电压线性化模型**生成标签，而不是调用一个隐藏的 AC 求解器。令 V = 1 + ΔV，参考端 ΔV₁ = 0，由串联线路构建 Ybus，忽略二阶功率项；以净负荷 Sload = P + jQ 为正：

<div class="bf-equation" data-math="I_{inj}\approx-\overline{S^{load}},\qquad Y_{LL}\Delta V_L=-\overline{S_L^{load}},\qquad v_i^{ref}\approx1+\operatorname{Re}(\Delta V_i)"></div>

负号来自“负荷消耗为正、向网络注入为负”的约定。按照接通线路构建 YLL，求解 ΔV 对应的实数分块线性方程。默认参考电压幅值为 **[1, 0.985025, 0.977625, 0.977575, 0.970675] pu**。该参考忽略损耗与非线性电压项，是教学近似，不是完整 AC 或不平衡潮流结果。

使用固定种子生成 32 个径向训练工况与另外 16 个径向验证工况：负荷倍率为 0.6–1.4，节点 5 基准负荷为 60–160 kW，节点 4 光伏为 0–100 kW，线路阻抗倍率为 0.8–1.2。两组都保持默认径向拓扑。标签生成器不进入 GNN 输入，只用于构造目标和评价预测。

<div class="bf-equation" data-math="\mathcal L(\theta)=\frac{1}{4N_{train}}\sum_{g=1}^{N_{train}}\sum_{i=2}^{5}\left(\hat d_{g,i}-\frac{1-v^{ref}_{g,i}}{0.05}\right)^2,\qquad\theta\leftarrow\theta-\eta\nabla_\theta\mathcal L"></div>

每个训练 epoch 进行一次全批量更新，改变的是 θ，不是消息层数 K。固定 θ 后，输入一个新工况执行前向计算，才是推理。

{% include gnn-preliminary-lab.html kind="learning" %}

先训练一次，再保留所得权重改变物理参数。改变 K、聚合方式或阻抗门控，则相当于改变模型设置，会清除此前训练结果。默认 400 轮后，验证电压 MAE 从约 0.01534 降为 0.00527 pu；该数字仅描述这个固定种子的线性参考实验。留出拓扑或非线性 AC 的评估需要另行设计。

### 距离 N-1 安全预测还差什么？

完整安全任务需要定义供电状态与电压、电流判据，使用准确标签，按运行场景与线路退出工况划分数据，并评估限值附近的误判。这里闭合联络线或断开线路，是展示图和输出如何变化；这些拓扑并未进入当前训练分布。模型即使具有置换等变性，也仍可能预测错误，更不会自动满足基尔霍夫定律。下一模块将交流功率平衡残差加入训练损失，在推理后检查电压和电流限值。

## 7. 阅读、运行并修改 Python
{: #code-lab }

网页实验与 Python 下载实现相同的图、公式、带种子工况、梯度与训练循环。可先展开模型源码检查依赖，或者从带注释的主程序中修改一个参数。代码面板绘制节点表示，因此物理参考不可用时，仍然可以检查图计算过程。

{% include gnn-preliminary-lab.html kind="code" %}

尝试 `parameters["open23"] = True`，确认 2–3 的两个方向计算弧同时消失；或复制并修改 `theta`，将 β 改为 0，切断邻居影响。下方 Notebook 包含节点重编号、局部性和全部七个梯度的中心差分检查。

## 8. 练习：先跟踪信息，再解释预测
{: #practice }

1. 写出两节点、单线路网络的 X 与两条计算弧。它们与 Ybus、求解电压有何区别？
2. 手算例题中 h₂⁽¹⁾ 的第一个分量。把 mean 改为 sum，说明邻居数如何影响聚合。
3. 在第 0、1、2、3 层观察节点 1，同时改变节点 5 的负荷；改变拓扑后再试。区分“可能依赖某节点”与“一定产生非零数值变化”。
4. 把 β 设为 0，再关闭阻抗门控，两次分别移除了哪一类信息路径？
5. 一致重排节点 X、边端点、参考标记与输出。为什么物理预测应该跟着同样的置换改变行位置？
6. 联络线断开时退出 2–4，再闭合 3–5。解释为什么“隐藏表示有限”不等于“该节点仍由电源供电”。
7. 训练模型，区分 400 个 epoch、K = 3、32 个训练图、16 个验证图和 7 个参数各自的作用。设计一种数据划分方法，评估模型对训练时未见过的线路退出工况的预测能力。

<details markdown="1">
<summary>自查与后续扩展</summary>

图提供连接，特征提供观测，共享消息与更新函数构造表示，读出层定义任务输出，训练则从带标签样本中学习参数。同步层形成局部覆盖范围；置换对称性讨论的是一致重编号，不是任意改变拓扑。更多层可以带来更远信息，也可能使优化或表示质量变差，深度不会自动带来改善。

更完整的模型可以用 MLP 替代标量更新，加入发电设备特征，预测逐相电压与支路量，并在受控拓扑划分下比较 MLP、GNN 基线。始终区分测量量、给定量与预测标签，避免标签泄漏。

</details>

## 9. 下载与继续阅读
{: #resources }

下一章：[Physics-informed GNN · 微电网 N-1 安全预测]({{ '/zh/teaching/physics-informed-gnn/physics-informed-gnn-security/' | relative_url }})，将交流功率平衡残差计入训练损失，并筛查单条线路退出后的运行状态。

- [独立 GNN Notebook]({{ '/assets/code/gnn_preliminary.ipynb' | relative_url }})：包含全部源码、绘图、训练、局部性、置换和梯度检查。模型仅依赖标准库，绘图使用 Matplotlib。
- [完整 Python 模型]({{ '/assets/code/gnn_preliminary.py' | relative_url }})：与折叠编辑器一致；在面板下载实验快照，可同时保存当前输入与主程序。
- [Gilmer 等：Message Passing Neural Networks](https://proceedings.mlr.press/v70/gilmer17a.html)、[PyG：Creating Message Passing Networks](https://pytorch-geometric.readthedocs.io/en/latest/tutorial/create_gnn.html)：原始框架与实现约定。
- [Distill：A Gentle Introduction to GNNs](https://distill.pub/2021/gnn-intro/)：用可视化理解图表示、消息传播与不同任务的输出。

---
title: "Physics-informed GNN for microgrid N-1 security prediction"
permalink: /zh/teaching/physics-informed-gnn/
layout: course
lang: zh
course_title: "微电网 · 配电系统"
description: "六个交互模块连接潮流、神经网络、图消息传递与 Physics-informed GNN 微电网 N-1 安全筛查。"
redirect_from:
  - "/zh/teaching/course-development/physics-informed-gnn/"
---

本课程将潮流与机器学习连接到物理信息图神经网络和微电网 N-1 安全预测。先学习平衡、不平衡潮流和真实 pandapower 实现，再学习 MLP 训练与图消息传递，最后把 AC 残差加入 GNN 训练并筛查单条线路退出后的稳态运行情况。

## Balanced Power Flow
{: #balanced-power-flow }

**交互教材 · 微电网 / 配电系统**

从三相平衡背景、公式推导和配电馈线例题出发，通过实时参数控制与可编辑 Python 代码学习平衡 AC 潮流。

[打开 Balanced Power Flow →]({{ '/zh/teaching/physics-informed-gnn/balanced-power-flow/' | relative_url }})

## Unbalanced Power Flow
{: #unbalanced-power-flow }

**交互教材 · 微电网 / 配电系统**

推导三相四线馈线模型，通过逐相负荷、单相光伏、中性点偏移、序分量与可编辑 Python 实验学习不平衡潮流。

[打开 Unbalanced Power Flow →]({{ '/zh/teaching/physics-informed-gnn/unbalanced-power-flow/' | relative_url }})

## PandaPower-based Implementation
{: #pandapower-based-implementation }

**交互教材 · 真实 pandapower / Python**

建立平衡与三相网络，拖动参数、运行可编辑 Python、读取结果表并筛查线路退出工况。提供可以独立使用的 Notebook 下载。

[打开 PandaPower-based Implementation →]({{ '/zh/teaching/physics-informed-gnn/pandapower-based-implementation/' | relative_url }})

## AI 入门 · 神经网络基础
{: #ai-preliminary }

**交互教材 · 第 4 模块 / 监督学习**

从单个神经元滑块出发，写出单隐藏层 MLP 的前向计算公式，并推导损失函数对参数的梯度，训练并回放正弦回归模型，再衔接电网数据学习。包含可编辑 Python、原始 slides 和独立 Notebook。

[打开 AI 入门 →]({{ '/zh/teaching/physics-informed-gnn/ai-preliminary/' | relative_url }})

## GNN 入门 · 图、特征与消息传递
{: #gnn-preliminary }

**交互教材 · 第 5 模块 / 图学习**

将五节点微电网编码为节点与边特征，检查邻接矩阵、计算弧和逐层消息，再训练小型端到端 GNN。改变负荷与开关，对照线性电压参考，并运行可编辑 Python 或独立 Notebook。

[打开 GNN 入门 →]({{ '/zh/teaching/physics-informed-gnn/gnn-preliminary/' | relative_url }})

## Physics-informed GNN · 微电网 N-1 安全预测
{: #physics-informed-gnn-security }

**交互教材 · 第 6 模块 / AC 物理与图学习**

写出交流功率失配方程，构造归一化的联合损失函数，用电压扰动观察物理残差，进行纯数据与物理信息 GNN 对照训练，再逐条退出线路检查失供、电压和电流。包含原始预测与独立校正比较、可编辑 Python 和独立 Notebook。

[打开 Physics-informed GNN →]({{ '/zh/teaching/physics-informed-gnn/physics-informed-gnn-security/' | relative_url }})

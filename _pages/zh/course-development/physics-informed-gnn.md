---
title: "Physics-informed GNN for microgrid N-1 security prediction"
permalink: /zh/teaching/physics-informed-gnn/
layout: course
lang: zh
course_title: "微电网 · 配电系统"
description: "面向物理信息 GNN 安全预测的潮流分析与神经网络基础交互教材。"
redirect_from:
  - "/zh/teaching/course-development/physics-informed-gnn/"
---

本课程为物理信息图神经网络与微电网 N-1 安全预测建立潮流与机器学习基础。先学习 Balanced Power Flow，再通过 Unbalanced Power Flow 探索三相四线模型，建立真实 pandapower 网络，随后学习小型神经网络如何从样本中训练。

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

从单个神经元滑块出发，推导一层隐藏层 MLP 与梯度，训练并回放正弦回归模型，再衔接电网数据学习。包含可编辑 Python、原始 slides 和独立 Notebook。

[打开 AI 入门 →]({{ '/zh/teaching/physics-informed-gnn/ai-preliminary/' | relative_url }})

# ZeroEmployees

> **一个人，经营一家由 AI 运转的公司。**

《零员工公司》是一款 AI 一人公司叙事经营游戏。当前可玩版 V0.4《欧拉的第一班》让玩家经营一家面向中国家电数码品牌的 AI 原生售后运营外包公司：先教欧拉处理具体售后，再配置她能调用的工具、自主金额与请示边界，最后为规模化交付的利润、事故和客户结果负责。

V0.4 是一局 30–45 分钟的本地确定性切片，不是生产客服系统，也不使用运行时生成式 AI 决定客户真相、工具结果或经营结算。当前方向与完整规则见 [`docs/superpowers/specs/2026-07-17-ai-aftersales-outsourcing-v04-design.md`](docs/superpowers/specs/2026-07-17-ai-aftersales-outsourcing-v04-design.md)。

## 当前经营循环

```text
签下 8 笔试运营合同
→ 从 T01 / T05 具体售后教欧拉写小本本
→ 欧拉在工具与权限内批量处理
→ 老板查看具名客户、判断依据和执行轨迹
→ 必要时深查、接管、补经验或整改
→ 甲方按 SLA、满意度、事故和处置预算验收
→ 用现金扩张、借款扩张，或留在小规模经营
→ 完成两批共 16 笔全量售后并结算公司结果
```

甲方处置预算与公司现金是两本账：补件、维修、换新等首先消耗甲方专用预算，超支和合同奖惩进入交付利润；公司现金承担扩张投资、可负担的预算超额和借款偿还。玩家经营的是判断、工具、权限和经济后果之间的闭环，不是单纯追求最低售后成本。

欧拉的小本本、工具和自主金额都使用自然业务语言表达。所有重要结果都可回到具名客户、引用经验、执行步骤和当时权限。游戏状态保存在浏览器本地；页首可随时导出一份经过校验的 JSON 经营记录，V0.3 与 V0.4 存档不会混用。

## 本地运行

```bash
npm install
npm run dev
```

打开终端显示的本地地址。当前生产入口加载 `src/v04/V04App.tsx`。

## 检查

```bash
npm test
npm run build
```

## 文档层级

- [`docs/PRODUCT_NORTH_STAR.md`](docs/PRODUCT_NORTH_STAR.md)：产品最高层方向，以及 V0.4 售后外包承载对旧自营零售假设的明确替代。
- [`docs/superpowers/specs/2026-07-17-ai-aftersales-outsourcing-v04-design.md`](docs/superpowers/specs/2026-07-17-ai-aftersales-outsourcing-v04-design.md)：已批准并实现的 V0.4 设计规格。
- [`docs/GAME_DESIGN_v3.md`](docs/GAME_DESIGN_v3.md)：V0.3 历史验证载体；正文保留用于追溯，不再定义当前业务方向。
- [`docs/VALIDATION_SLICE_V0_3.md`](docs/VALIDATION_SLICE_V0_3.md)：V0.3 多轮教学、两页冲突与完整放权的历史验证规格。
- [`docs/V03_CASE_VALIDATION_MATRIX.md`](docs/V03_CASE_VALIDATION_MATRIX.md)：V0.3 案例在不同教学历史下的验证矩阵。
- [`docs/GAME_ECOSYSTEM_RESEARCH_2026-07.md`](docs/GAME_ECOSYSTEM_RESEARCH_2026-07.md)：游戏生态、竞品与市场信号的证据快照。
- [`docs/archive/V0_2_2_TRANSITION.md`](docs/archive/V0_2_2_TRANSITION.md)：V0.2.2 作者自测证据边界与 V0.3 转向。
- [`docs/archive/V0_2_1_TRANSITION.md`](docs/archive/V0_2_1_TRANSITION.md)：V0.2.1 到 V0.2.2 的设计转向与可复用资产。
- [`docs/archive/V0_FINDINGS.md`](docs/archive/V0_FINDINGS.md)：V0 自测证据、六点反馈和停止旧盲测的决定。
- [`docs/archive/V0_2_FINDINGS.md`](docs/archive/V0_2_FINDINGS.md)：V0.2 假分叉、测量污染与停止招募的决定。
- [`docs/archive/README.md`](docs/archive/README.md)：全部历史验证文档索引。

V0、V0.2、V0.2.1、V0.2.2 与 V0.3 的旧玩家入口分别保存在 `src/v0/V0App.tsx`、`src/v02/V02App.tsx`、`src/v021/V021App.tsx`、`src/v022/V022App.tsx` 和 `src/v03/V03App.tsx`。这些路径保留历史实现，不是当前默认入口。

外部目标玩家验证尚未进行。仓库内测试、作者自测与浏览器 QA 只能证明实现和确定性路径，不构成玩家好玩性或市场结论。

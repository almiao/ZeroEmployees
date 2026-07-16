# ZeroEmployees

> **一个人，经营一家由 AI 运转的公司。**

《零员工公司》是一款 AI 一人公司叙事经营游戏。长期主线是让玩家从亲自执行第一单开始，逐步生产、授权、验证和放大公司的 AI 判断力，并为规模化结果负责。产品北极星与后续扩展约束见 [`docs/PRODUCT_NORTH_STAR.md`](docs/PRODUCT_NORTH_STAR.md)。

《薇拉的第一班》当前可玩版是 V0.3。它不是完整公司经营，而是“公司的第一个岗位”验证切片：保持“小本本”作为薇拉唯一可见的能力成长对象，通过三轮完整放权验证两页经验如何冲突、玩家如何主动建议融合，以及融合或保留独立页如何改变下一批未知客户。

V0、V0.2、V0.2.1 与 V0.2.2 的旧规格均已归档。V0 证伪了“静态工单 + 通用动作选择 + 历史回测”;V0.2 证伪了“预写对话分支 + 预写记忆模式”足以承载真实带教。V0.2.1 补回了确定性的决策学习内核;V0.2.2 完成了单页本子的本地闭环并留下 3/4 未见预测的作者自测信号。V0.3 仍是待目标玩家验证的确定性原型,不是好玩性已经成立的产品结论。

当前阶段不接入生成式 AI。客户真相、薇拉判断、经验页变化与业务后果完全确定,只为未来受约束的文案渲染器保留接口。

## 本地运行

```bash
npm install
npm run dev
```

打开终端显示的本地地址。正式验证应由未看过 V0 和设计文档的玩家一次完成,主持人只处理设备故障。

## 检查

```bash
npm test
npm run build
```

## 文档层级（先读这里）

- [`docs/PRODUCT_NORTH_STAR.md`](docs/PRODUCT_NORTH_STAR.md)：产品最高层方向，定义 AI 一人公司母概念、不可偏离原则、Scope 阶梯与每轮迭代检查表。
- [`docs/GAME_DESIGN_v3.md`](docs/GAME_DESIGN_v3.md)：当前首作设计方案，以在线零售与客户运营为承载，服从产品北极星。
- [`docs/VALIDATION_SLICE_V0_3.md`](docs/VALIDATION_SLICE_V0_3.md)：当前验证规格，只测试多轮教学、完整放权、两页冲突、主动融合和再次部署。
- [`docs/V03_CASE_VALIDATION_MATRIX.md`](docs/V03_CASE_VALIDATION_MATRIX.md)：V0.3 案例在不同教学历史下的翻页、正迁移、事故与失去正迁移矩阵。
- [`docs/GAME_ECOSYSTEM_RESEARCH_2026-07.md`](docs/GAME_ECOSYSTEM_RESEARCH_2026-07.md)：游戏生态、竞品、市场信号与设计借鉴的证据快照，不承担最高层产品定义。
- [`docs/archive/V0_2_2_TRANSITION.md`](docs/archive/V0_2_2_TRANSITION.md):V0.2.2 作者自测证据边界与 V0.3 转向。
- [`docs/archive/V0_2_1_TRANSITION.md`](docs/archive/V0_2_1_TRANSITION.md):从 V0.2.1 到 V0.2.2 的设计转向、证据边界与可复用资产。
- [`docs/archive/V0_FINDINGS.md`](docs/archive/V0_FINDINGS.md):V0 自测证据、六点反馈和停止旧盲测的决定。
- [`docs/archive/V0_2_FINDINGS.md`](docs/archive/V0_2_FINDINGS.md):V0.2 假分叉、测量污染与停止招募的决定。
- [`docs/archive/README.md`](docs/archive/README.md):全部历史验证文档索引。

V0、V0.2、V0.2.1 与 V0.2.2 的旧玩家入口分别保存在 `src/v0/V0App.tsx`、`src/v02/V02App.tsx`、`src/v021/V021App.tsx` 和 `src/v022/V022App.tsx`;当前应用加载 `src/v03/V03App.tsx`。

试玩数据只保存在浏览器本地,由试玩者在结束页主动导出 JSON。

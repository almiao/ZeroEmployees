# 设计归档索引

这里保存已经停止作为当前设计目标、但对后续决策仍有价值的验证规格与结论。归档设计可能仍对应仓库中最近一份可玩快照;“归档”不自动表示它经过外部试玩或已经被证伪。归档文件不是当前需求,不得从中直接恢复功能或沿用通过标准。

产品最高层方向见 [`../PRODUCT_NORTH_STAR.md`](../PRODUCT_NORTH_STAR.md)；当前 V0.5 规格见 [`../superpowers/specs/2026-07-21-v05-shift-attention-clock-and-ai-design.md`](../superpowers/specs/2026-07-21-v05-shift-attention-clock-and-ai-design.md)；当前可玩实现是 `src/v05`。

## V0

- [`V0_FINDINGS.md`](V0_FINDINGS.md):一次内部自测、六点体验反馈、已证伪假设、保留资产和停止 V0 盲测的理由。
- [`VALIDATION_SLICE_V0.md`](VALIDATION_SLICE_V0.md):18–22 分钟静态工单灰盒的原实施规格。其通用动作菜单、历史回测、首轮稀缺和四资源反馈已退役。
- 运行时快照入口保存在 `src/v0/V0App.tsx`;它继续引用原 `src/game`、`src/components` 与 `src/styles.css`,但不再由当前应用入口加载。

## V0.2

- [`V0_2_FINDINGS.md`](V0_2_FINDINGS.md):作者自测、假分叉、决策学习引擎缺口、测量失效与停止 V0.2 招募的理由。
- [`VALIDATION_SLICE_V0_2.md`](VALIDATION_SLICE_V0_2.md):多轮带教、影子草稿、周可边界和三草稿规模化版本的原始实施规格。文件按归档时内容原样保留。
- V0.2 的管理动作和对话资产可以迁移,但 `broad/bounded` 模式、周可引导抓错和“一坏两好”的规模化题不得直接恢复。

## V0.2.1

- [`VALIDATION_SLICE_V0_2_1.md`](VALIDATION_SLICE_V0_2_1.md):自然带教、确定性自动值班、转录复盘、事实补注与隔离未见预测的实现规格。
- [`V0_2_1_TRANSITION.md`](V0_2_1_TRANSITION.md):转向“一页小本子”的设计审查。它明确区分了设计判断、内部实现检查和外部试玩证据。
- `src/v021` 是历史可玩快照。它的归档来自设计转向,不表示它已经经过外部试玩或被玩家证伪。

## V0.2.2

- [`VALIDATION_SLICE_V0_2_2.md`](VALIDATION_SLICE_V0_2_2.md):一页小本本、真实范围分支、独立值班、事故补句和隔离未见预测的实施规格。
- [`V0_2_2_TRANSITION.md`](V0_2_2_TRANSITION.md):一次作者自测的证据边界、3/4 未见预测信号、角色风险，以及转向 V0.3 多轮双页冲突的理由。
- `src/v022` 是历史可玩快照。它完成了单页确定性闭环，但没有经过符合条件的外部目标玩家验证。

## V0.4

- [`V04_FINAL_2026-07-21.md`](V04_FINAL_2026-07-21.md)：V0.4 的最终能力、已知边界、冻结范围与迁移到 V0.5 的依据。
- `archive/v04/src` 是源码、测试和设计历史快照，只用于查阅，不独立运行，也不作为默认构建或测试输入。
- V0.5 仍需使用的作者化案例、实时手册和确定性售后能力已复制到 `src/shared/aftersales/`，活动代码只依赖共享层。

## 归档使用规则

- 引用历史结论时同时链接对应 findings,不要只引用旧规格。
- 归档版本的数据不得并入新版本的首次盲测。
- 若要恢复已退役机制,必须把它作为新假设重新写入当前验证规格,不能以“以前设计过”为通过依据。

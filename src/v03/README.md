# V0.3 当前实现

V0.3 保持“小本本”作为唯一玩家可见成长对象，扩展为老板自主选择第一次回顾对象、三轮教学与放权、两页经验冲突、玩家主动建议融合和第三批未知客户验证。

当前运行循环:

> 教完一单 -> 欧拉自动处理整批 -> 老板筛选全部 case -> 打开完整聊天和判断依据 -> 自己决定是否教学

每批只在明确的用户操作 handler 中运行一次，不由 render 或 `useEffect` 重复触发，也没有按 case 依次观看的阶段或按钮。三批分别生成 6/7/10 条 completed runs。工作台六筛选为“全部、需要老板处理、客户不满意、客户满意、有处理金额、处理后有新记录”，三排序为“处理顺序、金额从高到低、需要跟进优先”；它们全部来自 follow-up、customer satisfaction、handling amount 和 later records 等可观察 run data。

运行链:

1. `types.ts`:不可变本子、双父融合页、候选页、人格决胜、稳定 transcript line ID，以及回顾目标与有来源教学提案类型。
2. `engine.ts`:事实驱动的多页召回、冲突、补句、撕页、融合、回退和结果后证据揭示。
3. `review.ts`:按稳定 case/reply ID 纯查找有限作者提案，并通过既有不可变引擎路径原子确认；未确认或选择“不教”时本子不变。
4. `scenario.ts`:两位实时辅导客户和三批确定性案例矩阵；2 个教学来源各有 6 条客户/欧拉可见对话，23 个放权 case 各有 5 条 authored opening，模拟后为 5–9 条完整会话。矩阵说明见 `docs/V03_CASE_VALIDATION_MATRIX.md`。
5. `batchReview.ts`:从 completed runs 派生可观察标签、六筛选、三排序、对话分区，并按每 case 固定 start -> recall -> action -> outcome 写自动 telemetry。
6. `BatchReviewWorkspace.tsx`:三批复用的老板复盘工作台和 case 详情；左侧只放完整客户/欧拉聊天，右侧按“欧拉注意到了什么 / 欧拉想起了哪位客户 / 所以欧拉怎么回复 / 后来发生了什么”解释因果。
7. `ReviewOneWorkspace.tsx`:demo 一次只选一个 case 并标记一条 runtime 欧拉回复；只有宽泛 A 在 `r1-phantom` 实际被召回并执行错误补发、且标记 runtime decision 回复时，才显示“补一句 / 圈窄 / 不教”三项，精确/有限/未保存 A 或其他目标可能只有“不教”。
8. `V03App.tsx`:显式保存自动 run state 和轮次 composition；由用户操作 handler 启动每批一次，串联回顾、实时辅导、完整放权、主动融合与导出。
9. `telemetry.ts` / `reviewTelemetry.ts`:V0.3 本地事件流、回顾发现与确认事件，以及 `euler-v03-validation-<session>.json` 导出。

“处理金额”是每单精确的 operational 字段，只服务筛选、排序与复盘，不代表预算、利润、经济或成本数值系统；完整成本、信誉和舆情系统尚未设计。玩家界面不显示匹配标签、权重、优先级、覆盖率、case 排名、作者角色或系统推荐融合，也不把后续记录标成系统判定。known evidence 只在决策前出现，revealed records 只在处理后出现，反证来自场景结构化数据。

教学候选目前由系统按本子历史、实际召回、动作和被标记回复提供，未来可由 AI 生成；只有老板确认才修改小本本，不教保持原本子。融合页只继承此前明确确认并已保存在 source pages 上的 notes，不吸收未确认 case。当前实现是确定性、可重复的非生产验证切片，不接真实 LLM，不是生产客服系统或完整经营数值系统；对话结构以中文电商客服 JDDC/CSDS 校准，但不复制原始数据。

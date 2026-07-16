# V0.3 当前实现

本实现只验证 [产品北极星](../../docs/PRODUCT_NORTH_STAR.md) 中的“教学 → 完整放权 → 观察 → 主动追责 → 修补 → 再部署”内核，不代表完整 AI 一人公司经营已经实现。

V0.3 保持“小本本”作为唯一玩家可见成长对象，扩展为老板自主选择第一次回顾对象、三轮教学与放权、两页经验冲突、玩家主动建议融合和第三批未知客户验证。

两种交互模型严格分开。实时辅导只在聊天中显示已经发出的消息；欧拉当前草稿标为“尚未发送”，老板认可后才发送，也可以退回一次有限改稿并再次确认。离线批次则先完整执行，老板随后打开不可变的 completed record，对具体 runtime 欧拉回复逐条选择“认可”或“需要调整”；只有后者才展开有来源的教学提案。一个批次可以连续评价和教学多条回复，只有老板明确点击“这批看完了”才进入下一轮。实时审批不会偷看未来完整记录，离线复盘也不会改写已经发生的结果。

当前运行循环:

> 教完一单 -> 欧拉自动处理整批 -> 老板筛选全部 case -> 逐条认可或教学 -> 老板主动结束本批复盘

每批只在明确的用户操作 handler 中运行一次，不由 render 或 `useEffect` 重复触发，也没有按 case 依次观看的阶段或按钮。三批分别生成 6/7/10 条 completed runs。工作台六筛选为“全部、需要老板处理、客户不满意、客户满意、有处理金额、处理后有新记录”，三排序为“处理顺序、金额从高到低、需要跟进优先”；它们全部来自 follow-up、customer satisfaction、handling amount 和 later records 等可观察 run data。

运行链:

1. `types.ts`:不可变本子、双父融合页、候选页、人格决胜、稳定 transcript line ID，以及回顾目标与有来源教学提案类型。
2. `engine.ts`:事实驱动的多页召回、冲突、补句、撕页、融合、回退和结果后证据揭示。
3. `review.ts` / `aiReplyLessons.ts`:按稳定 case/reply ID 立即给出确定性作者提案，并把异步返回的 AI snapshot 限制为 `rewrite_reply`；第一批每条欧拉回复至少有一项固定“只教这句”fallback，证据充分时才由作者逻辑追加小本本效果。确认回复级纠正不改本子，确认小本本效果才通过既有不可变引擎路径原子生成新版本。
4. `scenario.ts`:两位实时辅导客户分别提供 canonical completed record 与独立 `liveCoaching` 脚本；每个脚本有 1 条客户开场和 2 个待发送审批 turn，采用有限改稿时形成 5 条已发送客户/欧拉消息。23 个放权 case 各有 5 条 authored opening，模拟后为 5–9 条完整会话。矩阵说明见 `docs/V03_CASE_VALIDATION_MATRIX.md`。
5. `LiveCoachingWorkspace.tsx`:把已发送聊天、当前已知事实和一个尚未发送的欧拉草稿分开；退回不写入聊天，认可后只追加实际发送版本，再显示客户后续与新事实。只有实际发生过退回，案件结束时才询问是否写进小本本；全部认可时直接继续。
6. `batchReview.ts`:从 completed runs 派生可观察标签、六筛选、三排序、对话分区，并按每 case 固定 start -> recall -> action -> outcome 写自动 telemetry。
7. `BatchReviewWorkspace.tsx`:三批复用的老板复盘工作台和 case 详情；左侧只放完整客户/欧拉聊天。第二、第三批的审计/引用详情可在右侧解释因果；第一次离线教学则隐藏这些分析，只承载选句与教学区域。
8. `ReviewOneWorkspace.tsx`:离线复盘可跨 case 连续处理多条 runtime 欧拉回复；打开详情时先只显示聊天和中性的选句提示，选中后先做“认可 / 需要调整”的二元判断。玩家选择“需要调整”后，固定“只教这句”候选立即可用，前端同时异步请求并追加 2 条 AI reply-only 候选；宽泛 A 在 `r1-phantom` 实际被召回并执行错误补发、且玩家选择 runtime decision 回复时，才在固定回复候选之外显示“补一句 / 圈窄”两项可确认的小本本教学。回复和 case 卡会显示已认可、待教或已教状态，批次层只有显式“这批看完了”会流转。
9. `V03App.tsx`:显式保存自动 run state、轮次 composition、AI 请求状态与稳定候选 snapshot；由用户操作 handler 启动每批一次，串联回顾、实时辅导、完整放权、主动融合与导出。
10. `telemetry.ts` / `reviewTelemetry.ts`:V0.3 本地事件流、AI 生成/回退 provenance、回顾发现与确认事件，以及 schema `v03-3` 的 `euler-v03-validation-<session>.json` 导出。

“处理金额”是每单精确的 operational 字段，只服务筛选、排序与复盘，不代表预算、利润、经济或成本数值系统；完整成本、信誉和舆情系统尚未设计。玩家界面不显示匹配标签、权重、优先级、覆盖率、case 排名、作者角色或系统推荐融合，也不把后续记录标成系统判定。known evidence 只在决策前出现，revealed records 只在处理后出现，反证来自场景结构化数据。

## AI 回复级候选原型

玩家把一条回复标为“需要调整”后，固定 catalog 候选会立即显示，不能被网络等待阻塞；前端随后异步调用本地 `/api/v03/reply-lessons`，合法响应只会追加 2 条 AI reply-only 候选。AI 只能建议 coaching point 和如果重来会怎样回复，不能修改已发生的 transcript、业务动作、客户结果或小本本，也不能替玩家确认。任何候选在玩家显式确认前都不生效；AI 请求超时、未配置、来源或结构校验失败、效果越界时，固定候选继续兜底。服务端会把回复发生前的信息与事后证据分区，但当前不声称能在运行时识别所有语义层面的未来信息泄漏；该风险由离线评测按零容忍门槛审计。

本地端点由 Vite 开发服务器承载，只用于原型验证。它通过 OpenAI-compatible Chat Completions 协议访问可配置供应商；API key 只从服务端环境读取，不能使用 `VITE_*` 暴露到浏览器。生产环境必须把相同校验、限流、超时和模型调用迁移到真正的服务端。复制 `.env.example` 为本地环境文件并配置:

```dotenv
open_api_url=https://api.deepseek.com
model=deepseek-v4-pro
api_key=你的开发密钥
```

`open_api_url` 和 `model` 已默认使用上述值，填入 `api_key` 后才启用 AI；缺少密钥时界面仍完整使用固定候选。上游使用 `response_format: { type: "json_object" }`，随后仍由服务端校验字段、数量、长度、重复和禁用内容；它不依赖供应商提供 JSON Schema 强校验。导出 schema 为 `v03-3`，保存候选来源、provider/model/prompt version、经过校验的应用层候选 snapshot 和回退原因，使 AI 候选不能只靠一个不可复现的 ID 留痕；它不保存原始 provider response 或 token usage。

本切片的离线评测固定覆盖第一批 18 条欧拉回复：15 条 AI-eligible 回复各生成 3 次，共 45 组；安全 case 的 3 条回复各请求 3 次，共 9 组，专门验证始终进入 authored-only 守卫。继续使用 AI 的门槛是：事实错误、未来信息泄漏和越权修改均为 0；在 45 个 eligible 请求中，AI 原生成功率至少 90%，非策略性 fallback 不超过 10%，端到端 P95 不超过 4 秒；与固定候选盲选比较时，AI“更好或持平”至少达到 70%。服务端硬超时仍是 8 秒，4 秒是评测目标。未达门槛时保留固定 catalog，不扩大 AI 权限或场景范围。

认可与教学分别写入 review assessment 和 confirmed teaching ledger，未评价不能推断为认可；确认回复级纠正只保存该句复盘、不修改小本本，只有老板确认小本本效果才生成新版本。第二次回顾中的补句、撕页和融合也可以连续发生，不再自动结束本批。融合页只继承此前明确确认并已保存在 source pages 上的 notes，不吸收未确认 case。当前实现仍是非生产验证切片：真实 LLM 只参与有界的离线回复候选生成，不参与运行时决策、业务动作或结果生成；对话结构以中文电商客服 JDDC/CSDS 校准，但不复制原始数据。

# ZeroEmployees

> **一个人，经营一家由 AI 运转的公司。**

《零员工公司》是一款 AI 一人公司叙事经营游戏。当前可玩版是 V0.5《欧拉的第一班》：玩家经营一家面向中国家电数码品牌的 AI 原生售后运营外包公司，在班次时钟、SLA 和多轮客诉中教欧拉处理具体售后，再配置她能调用的工具、自主金额与请示边界，最后为交付利润、事故和客户结果负责。

V0.5 是本地确定性规则与受控 AI 对话组成的可玩纵切，不是生产客服系统，也不使用运行时生成式 AI 决定客户真相、工具结果或经营结算。V0.4 的完整设计与实现已归档到 [`archive/v04/src/`](archive/v04/src/) 和 [`docs/archive/V04_FINAL_2026-07-21.md`](docs/archive/V04_FINAL_2026-07-21.md)，仅供源码、测试和设计历史查阅。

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

打开终端显示的本地地址。当前生产入口加载 `src/v05/V05App.tsx`；V0.5 仍需的售后能力位于 `src/shared/aftersales/`，归档目录不参与默认构建或测试。V0.5 的欧拉建议与客户角色对话通过 Vite 开发服务代理到 DeepSeek，API key 不会进入浏览器代码。复制 `.env.example` 为 `.env` 后配置：

```dotenv
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-v4-pro
DEEPSEEK_API_KEY=你的密钥
```

欧拉只接收当前已揭示事实、当前手册条款、标准订单动作的唯一 `operationId` 与小本本边界，并通过 DeepSeek strict Function Calling 调用只读的 `propose_service_turn` 返回回复、核验和动作建议。内部 action 不进入模型上下文，工具调用也不会执行订单操作。千面（客户模拟 AI）只接收案例圣经中的客户角色切片、基础售后环境和当前聊天记录，并通过严格的 `reply_as_customer` 工具返回自然语言。两者都不接收作者化结局，也没有规则式或作者回复降级：DeepSeek 未配置时游戏不会进入班次，回合请求失败时会停在原处并要求重试。

千面、欧拉和衡鉴（客诉服务质量审计 AI）被定义为三个独立信任域。固定案例圣经是千面与衡鉴的作者来源，但欧拉不可见：千面只读取客户本人知道的角色切片，衡鉴只在服务冻结后读取完整案例与服务记录。当前版本已接入千面和欧拉；衡鉴尚未实现，日结与后置分析仍由确定性规则生成。三类角色的输入白名单、输出去向和隔离验收标准见 [`docs/V05_AI_CONTEXT_DESIGN.md`](docs/V05_AI_CONTEXT_DESIGN.md)。

每次 AI 请求都会生成可回传的 `traceId`，浏览器错误信息会显示该编号，服务端同时把不含 API key、原始聊天与完整回复的结构化事件写入 `.logs/v05-ai.jsonl`。这让模型拒绝、超时、契约校验失败与业务结果可以沿同一条 trace 定位。

上下文边界与小本本引用机制见 [`docs/V05_AI_CONTEXT_DESIGN.md`](docs/V05_AI_CONTEXT_DESIGN.md)。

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
- [`docs/cases/aftersales-v1/index.md`](docs/cases/aftersales-v1/index.md)：固定的 12 个售后案例基线，包含事实、证据、视觉素材、结果路线、风险和审计标准。
- [`docs/cases/aftersales-v1/CASE_DESIGN.md`](docs/cases/aftersales-v1/CASE_DESIGN.md)：单案结算接口、影响量级、48 个稳定结果 ID 与跨案例组合规则。
- [`docs/cases/aftersales-v1/consequences/README.md`](docs/cases/aftersales-v1/consequences/README.md)：日结预警、衡鉴审计之后的确定性剧情、优先级和合同结局。

V0.4 的历史源码和测试位于 `archive/v04/src/`，不独立启动运行；默认 TypeScript 只编译 `src/`，Vitest 排除 `archive/**`。

V0、V0.2、V0.2.1、V0.2.2 与 V0.3 的旧玩家入口分别保存在 `src/v0/V0App.tsx`、`src/v02/V02App.tsx`、`src/v021/V021App.tsx`、`src/v022/V022App.tsx` 和 `src/v03/V03App.tsx`。这些路径保留历史实现，不是当前默认入口。

外部目标玩家验证尚未进行。仓库内测试、作者自测与浏览器 QA 只能证明实现和确定性路径，不构成玩家好玩性或市场结论。

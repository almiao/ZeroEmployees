# V0.6：Case-driven runtime

V0.6 的客服工作台、AI 对话、调查、订单操作和班次均直接读取 `CaseSpec`。C01–C14 已全部注册，每个 case 都有非空结构化订单和显式业务动作白名单；后续案例只需加入 `src/shared/caseSpec/cases/` 并注册，不新增 case 专属页面。

## 入口

- 默认：V0.6 原客服工作台，选中 C01 对应工单。
- 指定初始案例：`/?case=C01`。
- 独立数据预览：`/?preview=C01`。
- 回退 V0.5：`/?version=v05`。

## 结构

- `src/shared/caseSpec/types.ts`：标准 schema；`orders` 是非空必填数组。
- `src/shared/caseSpec/cases/`：纯 case 数据与注册表。
- `src/shared/caseSpec/CaseRenderer.tsx`：通用 case 页面。
- `src/shared/caseSpec/OrderDetails.tsx`：通用单/多订单详情。
- `src/shared/caseSpec/MaterialRenderer.tsx`：通用素材分发器。
- `src/shared/caseSpec/artifactTemplates.ts`：无业务事实的订单、商品、记录三类通用 renderer。
- `src/shared/caseSpec/ArtifactTemplateViewer.tsx`：原工作台内的通用资料查看器。
- `src/shared/caseSpec/validate.ts`：TS/JSON 共用的运行时入口校验。
- `src/shared/caseSpec/markdownCaseSpec.ts`：把冻结案例圣经转换为通用 schema，订单和页面绑定仍为显式配置。
- `docs/product/CONFIGURABLE_PAGE_INVENTORY.md`：28 个确定性 UI 的需求与模板映射。

`CaseRenderer` 不读取 `truth`、`projections` 或 `settlement`，避免作者真相和结算条件进入玩家界面。工作台资料只显示 `disclosure.channel = "workbench"` 的证据；客户资料由客户 AI 按 `disclosure.turn` 主动发送。

C01–C14 的确定性资料页都由 `MaterialRef.component + data` 驱动。`ShiftTicket.caseSpec.id` 是班次中的唯一案号；订单动作只冻结，结果由收班后的衡鉴判定写入。

工作台不根据 case ID、产品名或 `productRef` 猜页面，也不读取旧 HTML 设计稿。订单 renderer 只读取当前 case 的 `orders`，其他 renderer 只读取当前 material 的 `data`；新增 case 不需要前端注册或定制逻辑。

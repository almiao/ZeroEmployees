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
- `src/shared/caseSpec/artifactTemplates.ts`：既有商品页/移动端页面的模板注册与 case 订单注入。
- `src/shared/caseSpec/ArtifactTemplateViewer.tsx`：原工作台内的通用模板查看器。
- `src/shared/caseSpec/validate.ts`：TS/JSON 共用的运行时入口校验。
- `src/shared/caseSpec/markdownCaseSpec.ts`：把冻结案例圣经转换为通用 schema，订单和页面绑定仍为显式配置。
- `docs/product/CONFIGURABLE_PAGE_INVENTORY.md`：28 个确定性 UI 的需求与模板映射。

`CaseRenderer` 不读取 `truth`、`projections` 或 `settlement`，避免作者真相和结算条件进入玩家界面。默认只显示 `opening.evidenceIds` 声明的初始证据，后续证据由运行时通过 `visibleEvidenceIds` 追加。

C01–C14 的确定性 UI 证据页已经配置到通用模板。`ShiftTicket.caseSpec.id` 是班次中的唯一案号；订单动作只冻结，结果由收班后的衡鉴判定写入。

模板入口完全由 `CaseSpec` 中的 `MaterialRef.templateId` 驱动；工作台不根据 case ID、产品名或 `productRef` 猜模板。任何后续 case 在数据中配置模板、默认屏和可选订单范围后，会自动获得相同入口与订单注入能力。

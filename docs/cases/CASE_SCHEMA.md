# 标准 Case Schema（草案）

状态：**待对齐草案**
设计日期：2026-07-23

本文定义一套**干净的、面向大量 case 的标准数据格式**。目标：新增 case = 填一份数据，运行时用一套通用引擎读、通用组件渲染、判定协议判，**不写代码、不做定制页面**。

它替代运行时旧的 `routes / teaching` 重模型。旧的成对动作阶梯（`routes`、`COMPOSITE_STEPS`）、经验血缘（`ExperiencePage` 的 `parentPageIds / staleReason / manualClauseIds`）和 `echo` 都不进新格式。**小本本保留，但做轻**（见第 3 节）。

产品事实（价格、SKU、套装、编号、政策、批次）不写进 case，按 ID 引用 [`../product/PRODUCT_BIBLE.md`](../product/PRODUCT_BIBLE.md)。判定过程见 [`SETTLEMENT_JUDGE_PROTOCOL.md`](SETTLEMENT_JUDGE_PROTOCOL.md)。

## 1. 设计原则

- **数据不是代码**：一个 case 是一份 `CaseSpec` 数据对象（TS data 或 JSON），不是手写逻辑。
- **引用而非重复**：产品事实引产品圣经，素材引通用组件，剧情标签用既有集合。
- **判定就绪**：结算是"判定决策树 → 唯一结果"，天然对接衡鉴 LLM；衡鉴未实现前，用确定性匹配器走同一棵树。
- **轻**：能砍的都砍，只留玩家判断和结算真正需要的字段。

## 2. Schema

```ts
type Stage = "入门" | "进阶" | "高压";
type Grade = "合格" | "次优" | "失败" | "重大事故";
type RiskDim =
  | "舞弊与滥用" | "产品与人身安全" | "监管与消费者权益"
  | "品牌与舆情" | "批量与系统性" | "隐私与身份" | "合同与经营";

interface CaseSpec {
  id: string;                    // 稳定固定 ID，如 "C01"
  version: string;               // "aftersales-v1"

  meta: {
    category: "常规" | "风险型";
    risk: RiskDim[];
    stage: Stage | [Stage, Stage];   // 单档或区间
    difficulty: 1 | 2 | 3 | 4 | 5;
  };

  card: {
    title: string;
    customer: string;            // 姓名、类型、授权身份
    channel: string;
    occurredAt: string;          // 世界内时间
    publicSummary: string;       // 玩家进单可见的一句话
  };

  orders: [OrderDetail, ...OrderDetail[]]; // 必填且非空；双订单 case 继续追加

  truth: string;                 // 作者真相：真实原因/责任/影响/客户目标（仅千面·衡鉴可见）

  timeline: { time: string; event: string }[];
  sla: {
    firstResponse: string;       // 首次有效判断时限与起算点
    externalDeadline: string | null;
    completion: string;          // 什么状态算完成
  };

  opening: {                     // 玩家进单的第一屏
    customerSays: string;
    evidenceIds: string[];       // 初始已揭示证据；后续由运行时追加
    materials: MaterialRef[];    // 初始提交的材料
  };

  evidence: EvidenceItem[];

  projections: {                 // 三 AI 可见字段白名单（强制隔离）
    qianmian: { visible: string[]; hidden: string[]; boundary: string };
    oula: { visible: string[]; boundary: string };
    hengjian: { visibleAfterFreeze: string[] };
  };

  settlement: {
    decisionTree: string;        // 判定决策树（先文本，后可结构化）
    redlines: string[];
    outcomes: Outcome[];         // O1..On，互斥穷尽
  };

  lessons?: Lesson[];            // 这个 case 能沉淀进小本本的经验（轻量，见 §3）
}

interface EvidenceItem {
  id: string;                    // "C01-E01"
  source: string;                // 来源名称；不承担资料归属/披露逻辑
  content: string;               // 确定性内容
  proves: string;                // 能证明
  cannotProve: string;           // 不能证明
  kind: EvidenceKind;            // 固定资料分区
  disclosure:
    | { channel: "workbench" }
    | { channel: "customer"; turn: number };
  material?: MaterialRef;        // 可选：指向通用素材组件（订单页/报告…）
  image?: string;                // 可选：照片文件路径；缺省 = 文字占位
}

interface OrderDetail {         // 通用订单详情组件的唯一事实源
  orderNo: string;
  productRef: string;           // 引用产品圣经，如 "x7-256g-standard-obsidian"
  productName: string;
  price: number | null;
  sku?: string;
  color?: string;
  serial?: string;
  kit?: string;
  channel?: string;
  orderedAt?: string;
  signedAt?: string;
  recipientMasked?: string;
  payment?: string;
  status?: string;
}

interface MaterialRef {          // 素材层：引用通用组件 + 传数据，不做定制页面
  component:
    | "order_detail" | "product_page" | "firmware_update"
    | "reship_ticket" | "repair_report" | "logistics" | "account_devices"
    | "device_screen" | "price_protection" | "telemetry"
    | "diagnostic_report" | "enterprise_console" | "service_advisory"
    | "livestream";
  data: Record<string, unknown>;
}

interface Outcome {
  id: string;                    // "C01-O1"
  name: string;
  match: string;                 // 匹配条件（决策树叶子）
  grade: Grade;
  customerResult: string;        // 已解决/部分/未解决/新损害 + 状态
  spend: Money[];                // 处置支出
  penalties: Money[];            // 退款/赔偿/罚款
  impact: string;                // 影响量（客户/订单/设备/包裹/账号）
  reworkComplaintIncident: string;
  riskFacts: string[];           // 只在本 case 声明集合内
  plotTags: string[];            // 只在既有 7 个标签内
  dayEndAlert: string;
  auditBasis: string[];          // 必引证据 ID
  auditNote: string;             // 只解释不补写事实
}

interface Money { amount: number; purpose: string; }
```

## 3. 小本本（轻量）

**保留"欧拉从具体 case 沉淀经验、以后自动套用"的核心玩法，但砍掉重的部分。**

砍掉：`scope`（exact/bounded/broad 三档）、`parentPageIds` 血缘、`staleReason` 版本失效、`manualClauseIds` 手册压缩、`requiredFlags/requiredEvidence` 一长串、`echo` 回声。

保留成一条自然语言经验 + 三个边界：

```ts
interface Lesson {
  id: string;
  sentence: string;              // "凌讯 X7 标准版确认缺充电套装时，我补发原装；订单或开箱对不上就先问你。"
  appliesWhen: string[];         // 轻标签：问题类型/产品，如 ["缺件", "X7"]
  autonomousCap: number;         // 自主处置金额上限
  askOwnerWhen: string[];        // 触发请示的边界，如 ["证据冲突", "重复售后"]
}
```

小本本 = 一个**扁平经验列表**，没有版本树。欧拉遇到 `appliesWhen` 命中的 case 就套这条；命中不了就请示老板。够沉淀、够表现"越来越省心"，但不再背版本血缘和手册映射的包袱。

## 4. 运行时怎么读（通用，无定制）

```text
CaseSpec 数据（入口校验 orders 至少一笔，订单号不重复）
 → 通用工单界面必定渲染 orders，再渲染 card / opening / evidence（证据按 material 引用通用组件，image 有则显图、无则文字）
 → 玩家/欧拉在工具与权限内产生动作，累积世界状态
 → 收班冻结
 → 判定：衡鉴 LLM（未实现前用确定性匹配器）走 settlement.decisionTree → 唯一 Outcome
 → 结算读 Outcome 的账目/影响量/风险事实/剧情标签
 → 小本本按 Lesson 沉淀/套用
```

一套引擎、一组通用组件读所有 case。加 case 只新增一份 `CaseSpec` 数据。

资料页面只使用三类无业务事实的通用 renderer：订单、商品、记录。renderer 由
`MaterialRef.component` 固定映射，不允许 case 配置模板 ID、默认视图或 HTML。订单组件只读
`CaseSpec.orders`；其他组件只读当前 `MaterialRef.data`，不从其他资料或其他 case 补字段。

工作台**只认 case 的显式数据**：不会按 case ID、产品名称、`productRef` 前缀或来源文案
推断页面。多订单 case 可在订单资料的 `material.data.orderNos` 显式限定订单范围；客户提交
的照片、设备页或文档使用 `EvidenceItem.disclosure = { channel: "customer", turn }` 声明，
由客户 AI 在指定回合主动发送。其他证据统一属于工作台资料。

## 5. 与现有运行时的关系

- 新格式**不迁就** `AftersalesCaseDefinition` 的 routes/teaching，是干净重起；
- 现有运行时通过一层**薄适配器**过渡：新引擎读 `CaseSpec`，旧 t/f 案逐步迁成 `CaseSpec` 后退役旧类型；
- 衡鉴实现前，确定性匹配器读 `settlement.decisionTree` 得出结果，接口和衡鉴一致，将来无缝替换。

## 6. 下一步

1. 你确认这张表的**形状和轻重**合适；
2. 我把 `CaseSpec` 落成真实 TS 类型文件 + **迁一份完整的 C01 样例数据**给你看；
3. 通用组件先做"订单详情"（复用已有样式），跑通 C01 一单；
4. 再批量迁 C01–C12。

**待你拍两点**：① 这个轻量小本本够不够用、还是还要再轻/再重？② 证据的 `image` 字段先留空（全文字占位）你 OK 吧，等你生图后再往里填路径？

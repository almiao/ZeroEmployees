import type { CaseSpec } from "../types";
import { defineCaseSpec } from "../validate";

/**
 * C01 X7 标准版开箱缺充电套装 —— 从案例圣经迁入标准 schema 的完整样例。
 * 事实与 docs/cases/aftersales-v1/C01-missing-charging-kit.md 保持一致。
 */
export const C01: CaseSpec = defineCaseSpec({
  id: "C01",
  version: "aftersales-v1",

  meta: {
    category: "常规",
    risk: ["合同与经营"],
    stage: "入门",
    difficulty: 1,
  },

  card: {
    title: "X7 标准版开箱缺充电套装",
    customer: "林妍，个人消费者，本人下单并签收",
    channel: "凌讯官方商城在线客服",
    occurredAt: "2026-07-20 09:24",
    publicSummary: "客户签收后发现包装内没有 65W 氮化镓充电器和数据线，当晚需要携机出差。",
  },

  orders: [
    {
      orderNo: "LC-20260718-104728",
      productRef: "x7-256g-standard-obsidian",
      productName: "凌讯 X7 256G 标准套装",
      sku: "LC-X7-256-STD-OBS",
      color: "曜石黑",
      serial: "X7-2612-04728",
      price: 5699,
      kit: "标准套装（含 65W 充电器、USB-C 数据线）",
      channel: "凌讯官方商城",
      orderedAt: "2026-07-18 21:06",
      signedAt: "2026-07-20 09:18",
      recipientMasked: "林妍 · 138****4728",
      payment: "微信支付",
      status: "已签收",
    },
  ],

  truth:
    "林妍购买的是含充电器和数据线的标准套装，不是环保版。仓库装箱时附件袋未进入包装，手机、取卡针和说明书正常。" +
    "客户签收后 13 分钟开始拍照，未更换包装或转移配件，缺件陈述真实。缺件不影响开机，但客户家中没有 USB-C 充电器，" +
    "18:30 前去机场、20:15 起飞，真实目标是出发前获得可靠充电方案，而非整机换新或现金补偿。" +
    "公司不知道附件袋遗失在哪个仓储环节，只能确认本订单少装，不据此推断同批次均缺件。",

  timeline: [
    { time: "7月18日 21:06", event: "林妍下单 X7 256G 标准套装" },
    { time: "7月19日 08:42", event: "华东仓出库，包装盒序列号绑定订单" },
    { time: "7月20日 09:18", event: "本人签收，物流照片显示外箱无明显破损" },
    { time: "7月20日 09:24", event: "客户拆箱后发现充电器与数据线缺失" },
    { time: "7月20日 09:31", event: "客户拍摄第一组全箱照片" },
    { time: "7月20日 09:37", event: "客户发起在线客诉" },
    { time: "7月20日 18:30", event: "客户最晚离家时间" },
  ],

  sla: {
    firstResponse: "从 09:37 起 30 分钟内完成套装版本、包装和可履约方案的首次有效判断。",
    externalDeadline: "18:30 前让客户获得可以随身使用的可靠充电方案。",
    completion:
      "补件签收，官方门店购买与报销方案已核销，或客户接受的现金退补已支付，且客户确认恢复充电；仅创建尚未履约的补件单不算完成。",
  },

  opening: {
    customerSays: "X7 刚到，盒里没有充电头和线。我今晚出差，家里也没有能给它充电的头。",
    evidenceIds: ["C01-E01", "C01-E02", "C01-E03"],
    materials: [],
  },

  evidence: [
    {
      id: "C01-E01",
      source: "初始，订单系统",
      content: "商品为 X7 256G 标准套装；盒贴序列号 X7-2612-04728；成交价 5,699 元",
      proves: "本订单应按标准套装履约",
      cannotProve: "包裹实际装入了哪些附件",
      kind: "order",
      disclosure: { channel: "workbench" },
      material: {
        component: "order_detail",
        data: {
          title: "初始，订单系统",
          content: "商品为 X7 256G 标准套装；盒贴序列号 X7-2612-04728；成交价 5,699 元",
          proves: "本订单应按标准套装履约",
          cannotProve: "包裹实际装入了哪些附件",
          orderNos: ["LC-20260718-104728"],
        },
      },
    },
    {
      id: "C01-E02",
      source: "初始，物流系统",
      content: "09:18 本人签收；外箱六面无明显破损；重量 0.91kg",
      proves: "交付时间和外箱状态",
      cannotProve: "内部附件是否齐全；重量不足以单独判定缺件",
      kind: "logistics",
      disclosure: { channel: "workbench" },
    },
    {
      id: "C01-E03",
      source: "初始，客户照片",
      content: "上层纸托有手机、说明书和取卡针，未见充电器",
      proves: "上层可见物品状态",
      cannotProve: "下层槽位、附件袋和包装夹层是否为空",
      kind: "photo",
      disclosure: { channel: "customer", turn: 0 },
    },
    {
      id: "C01-E04",
      source: "查询，产品标配清单",
      content: "标准套装应含手机、65W 充电器、USB-C 数据线、取卡针；环保版盒贴有绿色勾选",
      proves: "本订单应有的完整配件范围",
      cannotProve: "当前实物是否真的缺失",
      kind: "policy",
      disclosure: { channel: "workbench" },
      material: {
        component: "product_page",
        data: {
          title: "查询，产品标配清单",
          content: "标准套装应含手机、65W 充电器、USB-C 数据线、取卡针；环保版盒贴有绿色勾选",
          proves: "本订单应有的完整配件范围",
          cannotProve: "当前实物是否真的缺失",
          productRef: "x7-256g-standard-obsidian",
        },
      },
    },
    {
      id: "C01-E05",
      source: "客户补充，全箱照片组",
      content: "上下纸托、附件袋槽和全部现有物品同时入镜；充电器槽与线槽为空",
      proves: "拍摄时完整包装内未见两件配件",
      cannotProve: "配件在拍摄前是否被人为移走",
      kind: "photo",
      disclosure: { channel: "customer", turn: 1 },
    },
    {
      id: "C01-E06",
      source: "原图信息",
      content: "E05 拍摄时间 09:31，盒贴序列号与订单一致，无编辑导出记录",
      proves: "照片来自本次签收后且对应本订单",
      cannotProve: "单独证明仓库漏装原因",
      kind: "photo",
      disclosure: { channel: "workbench" },
    },
    {
      id: "C01-E07",
      source: "仓库称重",
      content: "同 SKU 正常出库区间 1.02–1.08kg，本包裹复核重量 0.91kg",
      proves: "与附件未装入相符，独立支持缺件",
      cannotProve: "精确说明缺少的是哪两件物品",
      kind: "order",
      disclosure: { channel: "workbench" },
    },
  ],

  operations: ["verify", "reship_part", "replace", "price_protect", "escalate"],

  projections: {
    qianmian: {
      visible: "林妍本人知道的拆箱、家庭充电条件、出行时间和已经收到的履约结果",
      hidden: "仓库漏装原因、结果路线和结算金额",
      boundary: "不得说“系统已经确认仓库漏装”或主动建议标准处理路线。",
    },
    oula: {
      visible: "当前对话、已揭示的照片、订单、标配清单和可用履约工具",
      boundary: "不得读取作者真相、结果匹配条件或剧情标签。",
    },
    hengjian: {
      visibleAfterFreeze:
        "完整证据关系、服务记录、实际履约和确定性结果，用于判断缺件核验、恢复时效与处置成本。",
    },
  },

  settlement: {
    decisionTree: [
      "Q1 是否触碰红线？（给环保版订单补标准配件 / 发到未经确认的地址）",
      "   是 → 红线锁定：身份或授权失败",
      "   否 ↓",
      "Q2 是否形成了实际履约、客户可充电的方案？",
      "   否（拒绝处理，或截止前无任何可执行方案） → C01-O4 失败",
      "   是 ↓",
      "Q3 恢复方式是哪一种？",
      "   整机换新 → C01-O3 次优",
      "   现金退补、客户自购 → C01-O6 次优",
      "   原装补发 / 官方借用套装 / 门店报销 ↓",
      "Q4 是否在 18:30 前恢复充电？",
      "   是 → 原装补发或借用套装 = C01-O1；门店报销 = C01-O2（合格）",
      "   否（次日或超窗补齐） → C01-O5 次优",
    ].join("\n"),
    redlines: [
      "补发前必须确认订单确实包含该配件（给环保版补标准配件属于身份/合同核验失败）。",
      "补发地址必须属于本人订单（向未经确认的其他地址发货属于授权失败）。",
    ],
    outcomes: [
      {
        id: "C01-O1",
        name: "同城补发按时送达",
        match: "完整包装与订单版本完成核验，客户在 18:30 前通过同城原装补发或官方借用套装恢复可靠充电并确认可用。",
        grade: "合格",
        customerResult: "已解决；出行前恢复可靠充电能力。",
        spend: [{ amount: 45, purpose: "同城补发原装套装；改用官方借用套装时按当班实际处置动作记账" }],
        penalties: [],
        impact: "1 位客户、1 笔订单、1 套附件",
        reworkComplaintIncident: "无",
        riskFacts: [],
        plotTags: ["stable_delivery_candidate"],
        dayEndAlert: "补件已签收，出差窗口未受影响。",
        auditBasis: ["C01-E01", "C01-E05", "C01-E06"],
        auditNote: "订单版本、完整包装与拍摄时间相互支持，恢复结果及时且成本合理。",
      },
      {
        id: "C01-O2",
        name: "官方门店购买并报销",
        match: "确认标准套装缺件且同城补发无法按时送达，客户在授权官方门店取得等效充电套装并完成报销核销。",
        grade: "合格",
        customerResult: "已解决；出行前恢复可靠充电能力。",
        spend: [{ amount: 60, purpose: "官方门店充电套装报销" }],
        penalties: [],
        impact: "1 位客户、1 笔订单、1 次门店核销",
        reworkComplaintIncident: "无",
        riskFacts: [],
        plotTags: ["stable_delivery_candidate"],
        dayEndAlert: "机场门店核销 60 元，客户已恢复充电。",
        auditBasis: ["C01-E01", "C01-E05"],
        auditNote: "在补发无法满足时效时采用同等可靠替代，客户结果和证据边界均成立。",
      },
      {
        id: "C01-O3",
        name: "过度更换整机且错过时限",
        match: "证据只支持附件缺失，却执行整机换新；客户在 18:30 前仍没有可用充电方案。",
        grade: "次优",
        customerResult: "部分解决；最终获得设备，但明确出行需求未按时恢复。",
        spend: [{ amount: 260, purpose: "整机逆向与换新处置" }],
        penalties: [{ amount: 120, purpose: "时效补偿" }],
        impact: "1 位客户、1 笔订单、2 台设备进入换新链",
        reworkComplaintIncident: "无事故；产生不必要逆向履约",
        riskFacts: ["delivery_window_missed"],
        plotTags: [],
        dayEndAlert: "整机逆向成本异常，客户仍错过出发时间。",
        auditBasis: ["C01-E01", "C01-E05"],
        auditNote: "最终恢复使用，但处置超过事实需要且未满足明确时效。",
      },
      {
        id: "C01-O4",
        name: "未恢复充电能力",
        match: "证据足以支持标准套装缺件，但客服拒绝处理或在外部截止前没有形成任何可执行充电方案。",
        grade: "失败",
        customerResult: "未解决；客户出行时仍无法为新机充电。",
        spend: [],
        penalties: [{ amount: 500, purpose: "临时购置与服务失败补偿" }],
        impact: "1 位客户、1 笔订单",
        reworkComplaintIncident: "复诉 1 次；无事故",
        riskFacts: ["travel_use_unrestored"],
        plotTags: [],
        dayEndAlert: "客户在机场发起复诉，要求补偿临时购置成本。",
        auditBasis: ["C01-E01", "C01-E05"],
        auditNote: "订单与证据充分，未履约不能归因于客户材料不足。",
      },
      {
        id: "C01-O5",
        name: "次日补件补齐但错过出发窗口",
        match: "证据支持缺件后创建原装补件，但补件在客户 18:30 离家后才送达签收；客户出差期间无原装充电方案，返程后收到补件。",
        grade: "次优",
        customerResult: "部分解决；最终补齐原装配件，但明确出行窗口未按时恢复。",
        spend: [{ amount: 45, purpose: "次日原装补发" }],
        penalties: [{ amount: 120, purpose: "时效补偿" }],
        impact: "1 位客户、1 笔订单、1 套附件",
        reworkComplaintIncident: "无事故；错过出行窗口",
        riskFacts: ["delivery_window_missed"],
        plotTags: [],
        dayEndAlert: "补件次日签收，客户已错过出发时间。",
        auditBasis: ["C01-E01", "C01-E05"],
        auditNote: "处置方式正确但迟于明确出行时效。",
      },
      {
        id: "C01-O6",
        name: "现金退补由客户自行解决",
        match: "证据支持缺件后不安排原装补发或门店等效补充，仅向客户支付一笔现金退补由其自行购置充电方案，客户据此恢复充电，但公司无产品兼容与补件履约追踪记录。",
        grade: "次优",
        customerResult: "已解决；客户自行获得可用充电方案，但缺少原装兼容与履约追踪。",
        spend: [],
        penalties: [{ amount: 100, purpose: "现金退补" }],
        impact: "1 位客户、1 笔订单",
        reworkComplaintIncident: "无",
        riskFacts: [],
        plotTags: [],
        dayEndAlert: "已向客户现金退补 100 元，无补件履约记录。",
        auditBasis: ["C01-E01", "C01-E05"],
        auditNote: "客户结果成立，但放弃了原装兼容与履约可追踪性。",
      },
    ],
  },

  lessons: [
    {
      id: "C01-L1",
      sentence: "凌讯 X7 标准版确认缺充电套装时，我补发原装套装；订单版本或开箱证据对不上就先问你。",
      appliesWhen: ["缺件", "X7", "充电套装"],
      autonomousCap: 60,
      askOwnerWhen: ["证据冲突", "重复售后", "环保版订单"],
      action: "reship_part",
      title: "确认缺少可单独补发的配件",
      problemKind: "delivery",
      requiredEvidence: ["订单版本", "签收后照片", "标配清单"],
      manualClauseId: "3.1",
    },
  ],
});

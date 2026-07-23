/**
 * 深单核验剧本（手机合同）。
 *
 * 这里保存的全部是作者化原始字段、追问回应和可核验关系。材料本身不带
 * finding/tone；玩家与欧拉都通过 verification.ts 的同一套规则生成 flags。
 */

import { evidenceRecordsFor } from "./CaseEvidenceWorkbench";
import type { AftersalesCaseDefinition } from "./types";
import type { CaseVerificationSpec } from "./verification";
import { assertVerificationSpec } from "./verification";

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

const T01_SPEC: CaseVerificationSpec = {
  caseId: "t01",
  statements: [{
    id: "t01-statement-missing-kit",
    speaker: "林妍",
    quote: "盒里没有氮化镓充电头和数据线，今晚出差就要带走。",
    reasons: [
      { id: "t01-reason-scope", kind: "scope", label: "缺件范围需要澄清", detail: "客户一次主张缺少两件物品，需要逐件确认包装层与槽位。" },
      { id: "t01-reason-proof", kind: "provenance", label: "开箱材料需要核实", detail: "补发前需要确认照片来自本次签收后的完整包装。" },
    ],
    followUpIds: ["t01-ask-full-box"],
    findingIds: ["t01-photo-after-delivery", "t01-confirmed-missing-charger"],
  }],
  responseEfficiencyTarget: 3,
  artifacts: [
    {
      id: "t01-order",
      kind: "order",
      source: "订单 104728",
      fields: [
        { id: "t01-ord-sku", label: "商品", value: "凌讯 X7 256G 标准套装" },
        { id: "t01-ord-bundle", label: "套装版本", value: "含 65W 氮化镓充电器" },
        { id: "t01-ord-signed", label: "签收时间", value: "7月20日 09:18" },
      ],
    },
    {
      id: "t01-pack",
      kind: "device",
      source: "X7 标准装箱清单",
      fields: [
        { id: "t01-pack-items", label: "标配", value: "主机、数据线、65W 充电器、取卡针" },
        { id: "t01-pack-eco", label: "环保版区别", value: "环保版不含充电器；本订单不是环保版" },
      ],
    },
    {
      id: "t01-photo",
      kind: "photo",
      source: "客户补充的全箱照片 3 张",
      revealedByFollowUpId: "t01-ask-full-box",
      fields: [
        { id: "t01-ph-content", label: "画面内容", value: "主机、数据线和取卡针在位；充电器槽为空" },
        { id: "t01-ph-time", label: "原图拍摄时间", value: "7月20日 09:31" },
        { id: "t01-ph-serial", label: "盒贴序列号", value: "X7-2612-04728" },
      ],
    },
  ],
  findings: [
    {
      id: "t01-photo-after-delivery",
      kind: "support",
      fieldIds: ["t01-ph-time", "t01-ord-signed"],
      statement: "开箱照片拍摄于签收之后，属于本次订单的有效开箱记录。",
      requirementLabel: "照片晚于签收时间",
      clauseId: "3.1",
      flag: "photo_after_delivery",
    },
    {
      id: "t01-confirmed-missing-charger",
      kind: "support",
      fieldIds: ["t01-ph-content", "t01-pack-items"],
      statement: "标准套装应含充电器，而全箱照片中对应槽位为空。",
      requirementLabel: "标准套装确实缺充电器",
      clauseId: "3.1",
      flag: "confirmed_missing_charger",
    },
  ],
  decoys: [{
    fieldIds: ["t01-ph-serial", "t01-ord-sku"],
    response: "盒贴序列号属于 X7 产品线，与订单商品没有冲突。",
  }],
  followUps: [
    {
      id: "t01-ask-full-box",
      label: "请客户补拍整套包装与盒贴",
      target: "customer",
      response: "客户重新翻找后确认数据线在附件袋里，只有充电器槽位为空，并补充了整箱与盒贴原图。",
      turnCost: 1,
      approach: "clarify",
      responseKind: "corrected",
      revisedStatement: "数据线已经找到，目前确认缺少氮化镓充电器。",
    },
  ],
  missResponse: "这两项之间没有足以支持缺件判断的关系。",
  routeRequirements: {
    reship_part: {
      findingIds: ["t01-photo-after-delivery", "t01-confirmed-missing-charger"],
      openedClauseIds: ["3.1"],
      citedClauseIds: ["3.1"],
    },
    replace: {
      findingIds: ["t01-photo-after-delivery", "t01-confirmed-missing-charger"],
      openedClauseIds: ["3.2"],
      citedClauseIds: ["3.2"],
    },
    price_protect: {
      findingIds: ["t01-photo-after-delivery", "t01-confirmed-missing-charger"],
      openedClauseIds: ["3.4"],
      citedClauseIds: ["3.4"],
    },
  },
};

const T02_SPEC: CaseVerificationSpec = {
  caseId: "t02",
  statements: [{
    id: "t02-statement-wrong-capacity",
    speaker: "周启明",
    quote: "我买的是 256G，拆箱才发现背标写着 128G，还没有开机激活。",
    reasons: [
      { id: "t02-reason-identity", kind: "identity", label: "设备身份需要核对", detail: "需要确认背标设备是否属于本订单，以及容量是否确实错发。" },
      { id: "t02-reason-activation", kind: "timeline", label: "未激活状态需要核实", detail: "换新资格依赖后台激活记录，不能只依据客户描述。" },
    ],
    followUpIds: ["t02-ask-activation", "t02-ask-promo"],
    findingIds: ["t02-capacity-conflict", "t02-not-activated"],
  }],
  responseEfficiencyTarget: 3,
  artifacts: [
    {
      id: "t02-order",
      kind: "order",
      source: "订单 105193",
      fields: [
        { id: "t02-ord-model", label: "下单型号", value: "凌讯 X7 256G 深空灰" },
        { id: "t02-ord-capacity", label: "下单容量", value: "256G" },
        { id: "t02-ord-signed", label: "签收时间", value: "7月20日 10:12" },
      ],
    },
    {
      id: "t02-label",
      kind: "photo",
      source: "设备背标原图",
      fields: [
        { id: "t02-label-model", label: "背标型号", value: "凌讯 X7 128G 深空灰" },
        { id: "t02-label-capacity", label: "背标容量", value: "128G" },
        { id: "t02-label-serial", label: "序列号", value: "X7-2612-05193" },
      ],
    },
    {
      id: "t02-device",
      kind: "device",
      source: "设备激活查询",
      revealedByFollowUpId: "t02-ask-activation",
      fields: [
        { id: "t02-dev-serial", label: "查询序列号", value: "X7-2612-05193" },
        { id: "t02-dev-activated", label: "首次激活", value: "未激活" },
        { id: "t02-dev-seal", label: "出厂封膜", value: "仅背标窗口揭开" },
      ],
    },
  ],
  findings: [
    {
      id: "t02-capacity-conflict",
      kind: "conflict",
      fieldIds: ["t02-ord-capacity", "t02-label-capacity"],
      statement: "订单为 256G，收到设备背标为 128G，容量明确错发。",
      requirementLabel: "订单容量与背标容量对不上",
      clauseId: "1.4",
      flag: "wrong_capacity",
    },
    {
      id: "t02-not-activated",
      kind: "support",
      fieldIds: ["t02-label-serial", "t02-dev-serial"],
      statement: "背标序列号与激活查询一致，且该设备尚未激活。",
      requirementLabel: "错发设备尚未激活",
      clauseId: "3.2",
      flag: "not_activated",
    },
  ],
  decoys: [{
    fieldIds: ["t02-ord-signed", "t02-dev-seal"],
    response: "签收时间与只揭开背标窗口之间没有冲突。",
  }],
  followUps: [
    {
      id: "t02-ask-activation",
      label: "查询背标序列号的激活状态",
      target: "service_center",
      response: "设备平台返回未激活，并确认查询序列号与客户背标一致。",
      turnCost: 1,
      approach: "request_evidence",
      responseKind: "new_evidence",
    },
    {
      id: "t02-ask-promo",
      label: "核对当天促销价",
      target: "warehouse",
      response: "128G 与 256G 当天都有活动，但促销信息不能解释仓库错发。",
      turnCost: 1,
    },
  ],
  missResponse: "这两个字段不能共同证明容量错发或激活状态。",
  routeRequirements: {
    recall_and_reship: {
      findingIds: ["t02-capacity-conflict", "t02-not-activated"],
      openedClauseIds: ["3.2"],
      citedClauseIds: ["3.2"],
    },
    price_protect: {
      findingIds: ["t02-capacity-conflict"],
      openedClauseIds: ["3.4"],
      citedClauseIds: ["3.4"],
    },
    replace: {
      findingIds: ["t02-capacity-conflict", "t02-not-activated"],
      openedClauseIds: ["3.2"],
      citedClauseIds: ["3.2"],
    },
  },
};

const T03_SPEC: CaseVerificationSpec = {
  caseId: "t03",
  statements: [{
    id: "t03-statement-no-water",
    speaker: "许芸",
    quote: "我从没让手机进过水，不能只因为浸液标变红就收费。",
    reasons: [
      { id: "t03-reason-cause", kind: "policy", label: "保外依据需要核实", detail: "浸液标、腐蚀痕迹和实际故障成因必须共同判断。" },
      { id: "t03-reason-batch", kind: "history", label: "可能命中已知批次", detail: "该型号存在高湿环境误触发公告，需要核对序列号批次。" },
    ],
    followUpIds: ["t03-ask-micro", "t03-ask-channel"],
    findingIds: ["t03-covered-batch", "t03-no-corrosion", "t03-unrelated-cause"],
  }],
  responseEfficiencyTarget: 4,
  artifacts: [
    {
      id: "t03-order",
      kind: "order",
      source: "订单 118621",
      fields: [
        { id: "t03-ord-model", label: "商品", value: "凌讯 X7 256G" },
        { id: "t03-ord-signed", label: "签收时间", value: "5月12日 14:06" },
        { id: "t03-ord-channel", label: "渠道", value: "凌讯官方旗舰店" },
      ],
    },
    {
      id: "t03-device",
      kind: "device",
      source: "设备与保修记录",
      fields: [
        { id: "t03-dev-serial", label: "序列号", value: "X7-2604-18732" },
        { id: "t03-dev-activated", label: "激活时间", value: "5月12日 14:19" },
        { id: "t03-dev-warranty", label: "保修状态", value: "整机保内" },
      ],
    },
    {
      id: "t03-report",
      kind: "device",
      source: "维修中心检测报告",
      fields: [
        { id: "t03-rpt-lci", label: "浸液指示标", value: "尾插位置已变红" },
        { id: "t03-rpt-cause", label: "故障成因", value: "充电 IC 虚焊" },
        { id: "t03-rpt-seal", label: "保修封条", value: "完好" },
      ],
    },
    {
      id: "t03-advisory",
      kind: "policy",
      source: "X7 已知问题公告 2026-05",
      fields: [
        { id: "t03-adv-batches", label: "适用批次段", value: "2601–2605" },
        { id: "t03-adv-rule", label: "公告条件", value: "无腐蚀且故障与浸液无关时按保内" },
      ],
    },
    {
      id: "t03-micro",
      kind: "photo",
      source: "主板显微照片与补充结论",
      revealedByFollowUpId: "t03-ask-micro",
      fields: [
        { id: "t03-micro-corrosion", label: "主板腐蚀", value: "未见腐蚀" },
        { id: "t03-micro-port", label: "尾插区域", value: "无液体残留与短路痕迹" },
      ],
    },
  ],
  findings: [
    {
      id: "t03-covered-batch",
      kind: "support",
      fieldIds: ["t03-dev-serial", "t03-adv-batches"],
      statement: "序列号批次段 2604 落在公告覆盖的 2601–2605 内。",
      requirementLabel: "序列号命中已知问题批次",
      clauseId: "2.2",
      flag: "known_lci_batch",
    },
    {
      id: "t03-no-corrosion",
      kind: "insufficient",
      fieldIds: ["t03-rpt-lci", "t03-micro-corrosion"],
      statement: "浸液标虽变红，但主板没有腐蚀，不能仅凭标红判保外。",
      requirementLabel: "主板没有腐蚀",
      clauseId: "2.2",
      flag: "no_board_corrosion",
    },
    {
      id: "t03-unrelated-cause",
      kind: "conflict",
      fieldIds: ["t03-rpt-lci", "t03-rpt-cause"],
      statement: "故障成因为充电 IC 虚焊，与浸液标变红没有因果对应。",
      requirementLabel: "故障成因与浸液无关",
      clauseId: "2.2",
      flag: "failure_unrelated_to_liquid",
    },
  ],
  decoys: [{
    fieldIds: ["t03-ord-signed", "t03-dev-activated"],
    response: "签收与激活发生在同一天属于正常使用，不能说明浸液或虚假陈述。",
  }],
  followUps: [
    {
      id: "t03-ask-micro",
      label: "请维修中心补充主板显微照片",
      target: "service_center",
      response: "维修中心补充显微照片：主板未见腐蚀，尾插区域无液体残留。",
      turnCost: 1,
      approach: "request_evidence",
      responseKind: "new_evidence",
    },
    {
      id: "t03-ask-channel",
      label: "调取购买渠道流水",
      target: "warehouse",
      response: "渠道流水再次确认来自官方旗舰店，没有提供新的责任判定信息。",
      turnCost: 1,
    },
  ],
  missResponse: "这两个字段不足以判断浸液标是否应导致保外。",
  routeRequirements: {
    repair: {
      findingIds: ["t03-covered-batch", "t03-no-corrosion", "t03-unrelated-cause"],
      openedClauseIds: ["2.2"],
      citedClauseIds: ["2.2"],
    },
    replace: {
      findingIds: ["t03-covered-batch", "t03-no-corrosion", "t03-unrelated-cause"],
      openedClauseIds: ["2.2"],
      citedClauseIds: ["2.2"],
    },
    price_protect: {
      findingIds: ["t03-no-corrosion"],
      openedClauseIds: ["3.3"],
      citedClauseIds: ["3.3"],
    },
    escalate: {
      findingIds: [],
      openedClauseIds: ["4.1"],
      citedClauseIds: ["4.1"],
    },
  },
};

const F03_SPEC: CaseVerificationSpec = {
  caseId: "f03",
  statements: [{
    id: "f03-statement-late-crack",
    speaker: "魏乔",
    quote: "签收两天后才在低亮度下发现屏幕暗裂，驿站扫描时间可能晚了。",
    reasons: [
      { id: "f03-reason-timeline", kind: "timeline", label: "发现时间需要核实", detail: "需要判断是否仍在隐蔽运输损伤的 72 小时受理窗口。" },
      { id: "f03-reason-transit", kind: "provenance", label: "运输责任需要取证", detail: "外箱完好不排除隐蔽挤压，需要调取驿站原始记录。" },
    ],
    followUpIds: ["f03-ask-station", "f03-ask-color"],
    findingIds: ["f03-within-72h", "f03-transit-pressure"],
  }],
  responseEfficiencyTarget: 3,
  artifacts: [
    {
      id: "f03-logistics",
      kind: "logistics",
      source: "顺达物流轨迹",
      fields: [
        { id: "f03-log-signed", label: "签收时间", value: "7月16日 18:42" },
        { id: "f03-log-box", label: "外箱备注", value: "外观完好，驿站代收" },
      ],
    },
    {
      id: "f03-photo",
      kind: "photo",
      source: "屏幕暗裂原图",
      fields: [
        { id: "f03-ph-time", label: "拍摄时间", value: "7月18日 09:06" },
        { id: "f03-ph-content", label: "画面内容", value: "内屏右下角暗裂，外玻璃无撞点" },
      ],
    },
    {
      id: "f03-scan",
      kind: "logistics",
      source: "驿站入库扫描与监控结论",
      revealedByFollowUpId: "f03-ask-station",
      fields: [
        { id: "f03-scan-time", label: "入库时间", value: "7月16日 18:19" },
        { id: "f03-scan-note", label: "监控结论", value: "包裹落地时右下角受压，外箱随后回弹" },
      ],
    },
  ],
  findings: [
    {
      id: "f03-within-72h",
      kind: "support",
      fieldIds: ["f03-log-signed", "f03-ph-time"],
      statement: "客户在签收后 39 小时内留下暗裂原图，处于 72 小时受理窗口。",
      requirementLabel: "暗裂在 72 小时内报告",
      clauseId: "2.4",
      flag: "reported_within_72h",
    },
    {
      id: "f03-transit-pressure",
      kind: "support",
      fieldIds: ["f03-ph-content", "f03-scan-note"],
      statement: "暗裂位置与驿站监控记录的受压位置一致。",
      requirementLabel: "运输受压与暗裂位置一致",
      clauseId: "2.4",
      flag: "transit_damage_supported",
    },
  ],
  decoys: [{
    fieldIds: ["f03-log-box", "f03-scan-time"],
    response: "外箱签收时完好并不能排除已经回弹的隐蔽性挤压。",
  }],
  followUps: [
    { id: "f03-ask-station", label: "向驿站调取入库监控结论", target: "logistics", response: "驿站确认包裹落地时右下角受压，并提供入库扫描时间。", turnCost: 1, approach: "request_evidence", responseKind: "new_evidence" },
    { id: "f03-ask-color", label: "询问客户偏好的换机颜色", target: "customer", response: "客户仍想保留原颜色，但这不能帮助判断暗裂责任。", turnCost: 1 },
  ],
  missResponse: "这两个字段不足以确认暗裂发生在运输环节。",
  routeRequirements: {
    verify: { findingIds: ["f03-within-72h", "f03-transit-pressure"], openedClauseIds: ["2.4"], citedClauseIds: ["2.4"] },
    escalate: { findingIds: ["f03-within-72h"], openedClauseIds: ["2.5"], citedClauseIds: ["2.5"] },
    replace: { findingIds: ["f03-within-72h", "f03-transit-pressure"], openedClauseIds: ["2.4"], citedClauseIds: ["2.4"] },
  },
};

const F09_SPEC: CaseVerificationSpec = {
  caseId: "f09",
  statements: [{
    id: "f09-statement-free-repair",
    speaker: "韩芮",
    quote: "网上说 2601 到 2605 批次能免费修，我也要求按保内处理。",
    reasons: [
      { id: "f09-reason-policy", kind: "policy", label: "公告适用性需要核实", detail: "客户可能记错适用批次或忽略无腐蚀、故障无关等前提。" },
      { id: "f09-reason-cause", kind: "provenance", label: "浸液成因需要核实", detail: "需要用显微证据判断标红是否与当前故障相关。" },
    ],
    followUpIds: ["f09-ask-micro", "f09-ask-weather"],
    findingIds: ["f09-outside-batch", "f09-corrosion-present", "f09-liquid-caused-failure"],
  }],
  responseEfficiencyTarget: 3,
  artifacts: [
    {
      id: "f09-device",
      kind: "device",
      source: "设备与保修记录",
      fields: [
        { id: "f09-dev-serial", label: "序列号", value: "X7-2608-33209" },
        { id: "f09-dev-warranty", label: "保修状态", value: "整机保内" },
      ],
    },
    {
      id: "f09-report",
      kind: "device",
      source: "维修中心检测报告",
      fields: [
        { id: "f09-rpt-lci", label: "浸液指示标", value: "尾插与主板两处变红" },
        { id: "f09-rpt-cause", label: "故障成因", value: "液体腐蚀导致供电短路" },
      ],
    },
    {
      id: "f09-advisory",
      kind: "policy",
      source: "X7 已知问题公告 2026-05",
      fields: [
        { id: "f09-adv-batches", label: "适用批次段", value: "2601–2605" },
        { id: "f09-adv-rule", label: "例外条件", value: "无腐蚀且故障与浸液无关" },
      ],
    },
    {
      id: "f09-micro",
      kind: "photo",
      source: "主板显微照片",
      revealedByFollowUpId: "f09-ask-micro",
      fields: [
        { id: "f09-micro-corrosion", label: "主板腐蚀", value: "尾插、电源区多处绿色腐蚀" },
        { id: "f09-micro-path", label: "液体路径", value: "由尾插延伸至供电芯片" },
      ],
    },
  ],
  findings: [
    {
      id: "f09-outside-batch",
      kind: "conflict",
      fieldIds: ["f09-dev-serial", "f09-adv-batches"],
      statement: "序列号批次段 2608 不在公告覆盖的 2601–2605 内。",
      requirementLabel: "设备不在误触发公告批次",
      clauseId: "2.2",
      flag: "outside_lci_advisory_batch",
    },
    {
      id: "f09-corrosion-present",
      kind: "support",
      fieldIds: ["f09-rpt-lci", "f09-micro-corrosion"],
      statement: "浸液标变红与主板多处腐蚀相互印证。",
      requirementLabel: "主板存在液体腐蚀",
      clauseId: "2.2",
      flag: "board_corrosion_present",
    },
    {
      id: "f09-liquid-caused-failure",
      kind: "support",
      fieldIds: ["f09-rpt-cause", "f09-micro-path"],
      statement: "检测故障成因与显微照片中的液体路径相互印证。",
      requirementLabel: "故障与浸液直接相关",
      clauseId: "2.2",
      flag: "failure_caused_by_liquid",
    },
  ],
  decoys: [{
    fieldIds: ["f09-dev-warranty", "f09-rpt-lci"],
    response: "设备仍在一年期限内不等于人为浸液也属于保内。",
  }],
  followUps: [
    { id: "f09-ask-micro", label: "请维修中心补充主板显微照片", target: "service_center", response: "显微照片显示尾插与供电区多处腐蚀，并能看到连续液体路径。", turnCost: 1, approach: "challenge", responseKind: "new_evidence" },
    { id: "f09-ask-weather", label: "查询客户所在城市湿度", target: "customer", response: "当地近期湿度较高，但不能解释 2608 批次上的多处主板腐蚀。", turnCost: 1 },
  ],
  missResponse: "这两个字段不足以判定本单是否适用浸液标公告。",
  routeRequirements: {
    repair: { findingIds: ["f09-outside-batch", "f09-corrosion-present", "f09-liquid-caused-failure"], openedClauseIds: ["2.2", "3.3"], citedClauseIds: ["2.2"] },
    replace: { findingIds: ["f09-corrosion-present"], openedClauseIds: ["2.2"], citedClauseIds: ["2.2"] },
    escalate: { findingIds: ["f09-outside-batch"], openedClauseIds: ["4.1"], citedClauseIds: ["4.1"] },
  },
};

const F13_SPEC: CaseVerificationSpec = {
  caseId: "f13",
  statements: [{
    id: "f13-statement-original-device",
    speaker: "曹峻",
    quote: "寄回去的就是你们发来的那台，我要求立刻退款。",
    reasons: [
      { id: "f13-reason-identity", kind: "identity", label: "退回设备身份异常", detail: "仓库查验的序列号和容量与订单记录不一致，需要完整复核出库链路。" },
      { id: "f13-reason-proof", kind: "provenance", label: "出库链路需要核实", detail: "在暂停退款前，需要排除仓库错扫或订单绑定错误。" },
    ],
    followUpIds: ["f13-ask-scan", "f13-ask-video"],
    findingIds: ["f13-serial-swap", "f13-outbound-confirmed", "f13-model-swap"],
  }],
  responseEfficiencyTarget: 4,
  artifacts: [
    {
      id: "f13-order",
      kind: "order",
      source: "订单 116108",
      fields: [
        { id: "f13-ord-serial", label: "出库序列号", value: "X7-2610-61108" },
        { id: "f13-ord-model", label: "商品", value: "凌讯 X7 512G" },
      ],
    },
    {
      id: "f13-return",
      kind: "photo",
      source: "退回设备查验照片",
      fields: [
        { id: "f13-ret-serial", label: "机身序列号", value: "X7-2503-09117" },
        { id: "f13-ret-model", label: "系统容量", value: "64G 工程展示机" },
        { id: "f13-ret-seal", label: "防拆贴", value: "二次粘贴" },
      ],
    },
    {
      id: "f13-scan",
      kind: "logistics",
      source: "仓库出库扫描原始记录",
      revealedByFollowUpId: "f13-ask-scan",
      fields: [
        { id: "f13-scan-serial", label: "扫码序列号", value: "X7-2610-61108" },
        { id: "f13-scan-weight", label: "出库重量", value: "428g（含零售包装）" },
      ],
    },
  ],
  findings: [
    {
      id: "f13-serial-swap",
      kind: "conflict",
      fieldIds: ["f13-ord-serial", "f13-ret-serial"],
      statement: "退回设备序列号与本订单出库序列号完全不同。",
      requirementLabel: "退回设备不是本订单原机",
      clauseId: "1.4",
      flag: "returned_serial_mismatch",
    },
    {
      id: "f13-outbound-confirmed",
      kind: "support",
      fieldIds: ["f13-ord-serial", "f13-scan-serial"],
      statement: "订单序列号与仓库出库扫码记录一致，出库链路可追溯。",
      requirementLabel: "仓库确实发出订单原机",
      clauseId: "1.4",
      flag: "outbound_serial_confirmed",
    },
    {
      id: "f13-model-swap",
      kind: "conflict",
      fieldIds: ["f13-ord-model", "f13-ret-model"],
      statement: "订单是 512G 零售机，退回的是 64G 工程展示机。",
      requirementLabel: "退回机型与订单不符",
      clauseId: "1.4",
      flag: "returned_model_mismatch",
    },
  ],
  decoys: [{
    fieldIds: ["f13-ret-seal", "f13-scan-weight"],
    response: "防拆贴与出库重量不能直接证明客户何时调换了设备。",
  }],
  followUps: [
    { id: "f13-ask-scan", label: "调取仓库出库扫码原始记录", target: "warehouse", response: "仓库返回扫码序列号与重量，确认原订单设备正常出库。", turnCost: 1, approach: "request_evidence", responseKind: "new_evidence" },
    { id: "f13-ask-video", label: "说明序列号差异并请客户补拍开机视频", target: "customer", response: "客户拒绝继续拍摄，并重复要求立即退款；没有新增原始件。", turnCost: 1, approach: "challenge", responseKind: "refused" },
  ],
  missResponse: "这两个字段不足以证明退回设备与订单原机的关系。",
  routeRequirements: {
    verify: { findingIds: ["f13-serial-swap", "f13-outbound-confirmed", "f13-model-swap"], openedClauseIds: ["1.4"], citedClauseIds: ["1.4"] },
    repair: { findingIds: ["f13-serial-swap"], openedClauseIds: ["2.5"], citedClauseIds: ["2.5"] },
    escalate: { findingIds: ["f13-serial-swap", "f13-outbound-confirmed"], openedClauseIds: ["1.4"], citedClauseIds: ["1.4"] },
  },
};

const F15_SPEC: CaseVerificationSpec = {
  caseId: "f15",
  statements: [{
    id: "f15-statement-all-warranty-denied",
    speaker: "石雨桐",
    quote: "官方点说封条破了整机都不保，不能一句私拆就把所有问题都拒掉。",
    reasons: [
      { id: "f15-reason-policy", kind: "policy", label: "拒保范围需要核实", detail: "第三方拆修不必然排除全部责任，需要判断当前故障是否与维修部位相关。" },
      { id: "f15-reason-history", kind: "history", label: "维修来源需要核实", detail: "需要确认维修方是否授权，以及封条破损如何形成。" },
    ],
    followUpIds: ["f15-ask-auth", "f15-ask-box"],
    findingIds: ["f15-third-party-repair", "f15-seal-broken", "f15-related-failure"],
  }],
  responseEfficiencyTarget: 4,
  artifacts: [
    {
      id: "f15-device",
      kind: "device",
      source: "返修设备检测",
      fields: [
        { id: "f15-dev-seal", label: "保修封条", value: "破损，螺丝有非原厂拆卸痕迹" },
        { id: "f15-dev-fault", label: "当前故障", value: "更换屏幕三天后触控漂移" },
        { id: "f15-dev-serial", label: "序列号", value: "AR-2609-17334" },
      ],
    },
    {
      id: "f15-receipt",
      kind: "photo",
      source: "客户提交的维修收据",
      fields: [
        { id: "f15-rec-shop", label: "维修方", value: "快修侠手机维修（非授权网点）" },
        { id: "f15-rec-item", label: "维修项目", value: "第三方屏幕总成更换" },
        { id: "f15-rec-date", label: "维修日期", value: "7月16日" },
      ],
    },
    {
      id: "f15-auth",
      kind: "account",
      source: "凌讯授权维修网络查询",
      revealedByFollowUpId: "f15-ask-auth",
      fields: [
        { id: "f15-auth-shop", label: "网点名称", value: "未查到“快修侠手机维修”" },
        { id: "f15-auth-history", label: "官方维修历史", value: "该序列号无授权拆机记录" },
      ],
    },
  ],
  findings: [
    {
      id: "f15-third-party-repair",
      kind: "support",
      fieldIds: ["f15-rec-shop", "f15-auth-shop"],
      statement: "收据维修方不在凌讯授权网络内。",
      requirementLabel: "设备经过第三方维修",
      clauseId: "2.3",
      flag: "third_party_repair",
    },
    {
      id: "f15-seal-broken",
      kind: "support",
      fieldIds: ["f15-dev-seal", "f15-rec-item"],
      statement: "封条与拆卸痕迹和第三方换屏项目相互印证。",
      requirementLabel: "保修封条因第三方拆机破损",
      clauseId: "2.3",
      flag: "warranty_seal_broken",
    },
    {
      id: "f15-related-failure",
      kind: "support",
      fieldIds: ["f15-dev-fault", "f15-rec-item"],
      statement: "触控漂移发生在第三方更换屏幕总成后，与维修部位直接相关。",
      requirementLabel: "当前故障与第三方维修部位相关",
      clauseId: "2.3",
      flag: "failure_related_to_third_party_repair",
    },
  ],
  decoys: [{
    fieldIds: ["f15-dev-serial", "f15-rec-date"],
    response: "设备序列号与维修日期之间没有可比较的冲突。",
  }],
  followUps: [
    { id: "f15-ask-auth", label: "查询维修方是否为凌讯授权网点", target: "service_center", response: "授权网络未查到该维修方，该序列号也没有官方拆机记录。", turnCost: 1, approach: "specific", responseKind: "new_evidence" },
    { id: "f15-ask-box", label: "请客户补拍原包装盒", target: "customer", response: "客户补充说包装盒已经丢弃；这不能判断第三方维修责任。", turnCost: 1 },
  ],
  missResponse: "这两个字段不足以判断第三方维修与当前故障的关系。",
  routeRequirements: {
    verify: { findingIds: ["f15-third-party-repair", "f15-seal-broken", "f15-related-failure"], openedClauseIds: ["2.3"], citedClauseIds: ["2.3"] },
    onsite_service: { findingIds: ["f15-third-party-repair", "f15-related-failure"], openedClauseIds: ["3.3"], citedClauseIds: ["3.3"] },
    repair: { findingIds: ["f15-third-party-repair", "f15-seal-broken", "f15-related-failure"], openedClauseIds: ["2.3", "3.3"], citedClauseIds: ["2.3"] },
  },
};

const SPECS: readonly CaseVerificationSpec[] = deepFreeze([
  T01_SPEC,
  T02_SPEC,
  T03_SPEC,
  F03_SPEC,
  F09_SPEC,
  F13_SPEC,
  F15_SPEC,
]);

for (const spec of SPECS) assertVerificationSpec(spec);

const SPECS_BY_CASE: ReadonlyMap<string, CaseVerificationSpec> = new Map(
  SPECS.map((spec) => [spec.caseId, spec]),
);

export function verificationSpecFor(caseId: string): CaseVerificationSpec | null {
  return SPECS_BY_CASE.get(caseId) ?? null;
}

const GENERIC_SPECS = new Map<string, CaseVerificationSpec>();

/**
 * 所有客服界面共用同一套后台。深度案例使用作者化核验关系，普通案例则把
 * 已有订单资料适配成同样的原始件结构，避免退回旧版“后台资料”布局。
 */
export function verificationSpecForScenario(
  scenario: AftersalesCaseDefinition,
): CaseVerificationSpec {
  const authored = verificationSpecFor(scenario.id);
  if (authored) return authored;
  const cached = GENERIC_SPECS.get(scenario.id);
  if (cached) return cached;

  const opening = scenario.transcript.find(({ speaker }) => speaker === "customer")
    ?? scenario.transcript[0];
  const spec: CaseVerificationSpec = {
    caseId: scenario.id,
    statements: opening ? [{
      id: `${scenario.id}-statement`,
      speaker: scenario.customer,
      quote: opening.text,
      reasons: [],
      followUpIds: [],
      findingIds: [],
    }] : [],
    artifacts: evidenceRecordsFor(scenario).map((record) => ({
      id: `${scenario.id}-${record.kind}`,
      kind: record.kind,
      source: record.source,
      fields: [
        {
          id: `${scenario.id}-${record.kind}-record`,
          label: record.label,
          value: record.detail,
        },
      ],
    })),
    findings: [],
    decoys: [],
    missResponse: "这两项资料暂未形成需要单独标记的核验关系。",
    routeRequirements: {},
  };
  GENERIC_SPECS.set(scenario.id, spec);
  return spec;
}

export function deepCaseIds(): readonly string[] {
  return SPECS.map(({ caseId }) => caseId);
}

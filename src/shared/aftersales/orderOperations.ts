import type { AftersalesAction, CaseSpec } from "../caseSpec/types";

const ROUTE_LABELS: Readonly<Record<AftersalesAction, string>> = {
  verify: "继续核验",
  remote_guide: "远程指导",
  reship_part: "补发配件",
  recall_and_reship: "召回错件并重新发货",
  onsite_service: "安排上门服务",
  repair: "安排维修",
  loaner: "调拨备用设备",
  replace: "整单换新",
  return: "退货退款",
  price_protect: "费用补偿",
  isolate: "立即停用并隔离",
  escalate: "升级人工判断",
};

const ROUTE_DESCRIPTIONS: Readonly<Record<AftersalesAction, string>> = {
  verify: "调取或复核本单记录，暂不改变订单状态",
  remote_guide: "通过当前会话指导客户完成远程排查或设置",
  reship_part: "为本单补发对应配件并创建物流记录",
  recall_and_reship: "召回当前货品并重新发出对应商品",
  onsite_service: "创建上门服务工单并占用服务资源",
  repair: "创建检测或维修工单并按维修流程流转",
  loaner: "调拨备用设备，原设备继续进入后续处理",
  replace: "回收原件并为本单安排整单换新",
  return: "发起退货退款并等待原件回收",
  price_protect: "按本单档位报销或补偿固定费用",
  isolate: "要求立即停用相关设备并进入安全处理流程",
  escalate: "暂停当前自动处置并提交人工判断",
};

const FALLBACK_COSTS: Readonly<Record<AftersalesAction, number>> = {
  verify: 30,
  remote_guide: 10,
  reship_part: 60,
  recall_and_reship: 90,
  onsite_service: 160,
  repair: 220,
  loaner: 140,
  replace: 500,
  return: 100,
  price_protect: 80,
  isolate: 0,
  escalate: 0,
};

interface OperationAvailability {
  readonly allowed: boolean;
  readonly reason: string | null;
}

export interface StandardOrderOperation {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly costLabel: string;
  readonly disabled: boolean;
  readonly selected: boolean;
  readonly onSelect: () => void;
}

export interface StandardOrderOperationContext {
  readonly id: string;
  readonly label: string;
  readonly action: AftersalesAction;
  readonly description: string;
  readonly cost: number;
}

export function standardOrderOperationContext(
  caseSpec: CaseSpec,
): readonly StandardOrderOperationContext[] {
  return caseSpec.operations.map((action) => ({
    id: action,
    label: ROUTE_LABELS[action],
    action,
    description: ROUTE_DESCRIPTIONS[action],
    // 这里只展示动作资源量级；真实支出由衡鉴选中的 Outcome 结算。
    cost: FALLBACK_COSTS[action],
  }));
}

export function standardOrderOperations({
  caseSpec,
  selectedAction,
  getAvailability,
  onSelect,
}: {
  readonly caseSpec: CaseSpec;
  readonly selectedAction: AftersalesAction | null;
  readonly getAvailability?: (action: AftersalesAction) => OperationAvailability;
  readonly onSelect: (action: AftersalesAction) => void;
}): readonly StandardOrderOperation[] {
  return standardOrderOperationContext(caseSpec).map((operation) => {
    const availability = getAvailability?.(operation.action) ?? { allowed: true, reason: null };
    const unavailableReason = availability.reason;

    return {
      id: operation.id,
      label: operation.label,
      description: `${operation.description}${unavailableReason ? ` 当前不可执行：${unavailableReason}` : ""}`,
      costLabel: `甲方预算 ¥${operation.cost.toLocaleString("zh-CN")}`,
      disabled: !availability.allowed,
      selected: selectedAction === operation.action,
      onSelect: () => availability.allowed && onSelect(operation.action),
    };
  });
}

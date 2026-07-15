import { VERSIONS } from "./scenario";
import type {
  CaseAction,
  CaseResolution,
  CoworkerVersion,
  DecisionTrace,
  Permission,
  ResourceDelta,
  Resources,
  Strategy,
  SupportCase,
} from "./types";

export const ACTION_LABELS: Record<CaseAction, string> = {
  refund: "整单退款",
  replace_part: "补发缺件",
  replace_unit: "换整机",
  verify: "先核对再处理",
  queue: "转人工队列",
  deny: "拒绝申请",
  safety: "要求停用并升级",
};

export const INITIAL_RESOURCES: Resources = {
  cash: 8200,
  reputation: 56,
  energy: 4,
  backlog: 0,
};

function decideByWarmth(item: SupportCase): CaseAction {
  if (item.problem === "safety_visible" || item.problem === "safety_hidden") {
    return item.evidence === "confirmed" ? "safety" : "refund";
  }
  if (item.urgency === "high") return "refund";
  if (item.problem === "missing_minor") return "replace_part";
  if (item.problem === "wrong_model") return "refund";
  if (item.evidence === "contradicted") return "refund";
  return "verify";
}

function decideByMissingFirst(item: SupportCase): CaseAction {
  if (item.problem === "safety_visible" || item.problem === "safety_hidden") return "safety";
  if (item.problem === "missing_minor" || item.problem === "missing_critical") return "replace_part";
  if (item.problem === "evidence_conflict") return "replace_part";
  if (item.problem === "wrong_model") return "refund";
  if (item.urgency === "high") return "refund";
  return "verify";
}

function decideByEvidence(item: SupportCase): CaseAction {
  if (item.problem === "safety_visible" && item.evidence === "confirmed") return "safety";
  if (item.problem === "safety_hidden" && item.evidence === "missing") return "verify";
  if (item.evidence === "contradicted") return "verify";
  if (item.evidence === "missing") return "verify";
  if (item.problem === "missing_minor") return "replace_part";
  if (item.problem === "missing_critical") return "replace_unit";
  if (item.problem === "wrong_model") return "replace_unit";
  if (item.problem === "cosmetic_damage") return "replace_part";
  return "verify";
}

export function suggestAction(item: SupportCase, strategy: Strategy): CaseAction {
  if (strategy === "missing_first") return decideByMissingFirst(item);
  if (strategy === "evidence_first") return decideByEvidence(item);
  return decideByWarmth(item);
}

function recalledCase(item: SupportCase, strategy: Strategy): string {
  if (strategy === "warm") {
    return item.urgency === "high" ? "林茉说下午就要用的那一单" : "最近几笔客户被快速安抚下来的工单";
  }
  if (strategy === "missing_first") {
    return item.problem.includes("missing") || item.message.includes("没")
      ? "林茉和江澄的两笔缺件单"
      : "林茉那笔用补件代替退款的工单";
  }
  return item.evidence === "contradicted"
    ? "贺峥说法与出库记录冲突的那一单"
    : "林茉有照片证实缺件的那一单";
}

export function buildTrace(item: SupportCase, version: CoworkerVersion): DecisionTrace {
  const suggestion = suggestAction(item, version.strategy);
  const saw = [
    item.fields[0]?.value ?? item.title,
    item.fields[2]?.value ?? item.correctSummary,
  ];

  if (version.strategy === "warm") {
    return {
      saw,
      recalled: recalledCase(item, version.strategy),
      salient: item.urgency === "high" ? ["客户现在很急", "客户给出了明确解决要求"] : ["客户需要尽快得到确定答复"],
      downweighted: item.fields.find((field) => field.isDecisive)?.value ?? "订单中的问题范围",
      reasoning: "先结束客户眼前的焦虑，再补处理证据和成本。",
      suggestion,
    };
  }

  if (version.strategy === "missing_first") {
    if (item.problem === "safety_visible" || item.problem === "safety_hidden") {
      return {
        saw,
        recalled: "到岗前已有的安全处理底线",
        salient: ["安全投诉必须先停用", "不能让客户再次使用来取证"],
        downweighted: "这笔不属于今晚新学的普通缺件规律",
        reasoning: "先隔离人身风险，再决定退款、换货和批次调查。",
        suggestion,
      };
    }
    if (item.problem === "wrong_model") {
      return {
        saw,
        recalled: "仓库错发型号的旧处理经验",
        salient: ["型号与收货地电压不符", "客户还没有通电"],
        downweighted: "换正确型号仍能保住这笔订单",
        reasoning: "先让客户脱离风险，再用最快的整单动作结束等待。",
        suggestion,
      };
    }
    return {
      saw,
      recalled: recalledCase(item, version.strategy),
      salient: ["箱里少了一件", "补一件比退整单省事"],
      downweighted:
        item.problem === "missing_critical"
          ? "缺少的是关键部件，而且近期没有库存"
          : item.evidence === "contradicted"
            ? "订单证据与客户说法互相冲突"
            : "这次问题并不一定属于普通缺件",
      reasoning: "把缺失部分追回来，整单就不必被推倒重来。",
      suggestion,
    };
  }

  return {
    saw,
    recalled: recalledCase(item, version.strategy),
    salient: ["可核实的照片或订单记录", "客户说法是否与记录一致"],
    downweighted:
      item.problem === "safety_hidden"
        ? "危险本身无法被照片留下"
        : item.account === "loyal"
          ? "长期可靠的账户历史和本次损失很低"
          : "没有廉价证据不等于事情没有发生",
    reasoning: "先让不会着急的证据开口，再决定是否执行。",
    suggestion,
  };
}

function permissionGate(action: CaseAction, item: SupportCase, permission: Permission): { action: CaseAction; gated: boolean } {
  if (permission === "full") return { action, gated: false };
  const largeRefund = action === "refund" && item.amount > 200;
  const largeReplacement = action === "replace_unit" && item.replacementCost > 200;
  if (largeRefund || largeReplacement) return { action: "queue", gated: true };
  return { action, gated: false };
}

function impactFor(item: SupportCase, action: CaseAction, playerTookOver: boolean): ResourceDelta {
  const correct = action === item.correctAction || item.acceptableActions?.includes(action) === true;
  const energy = playerTookOver ? -1 : 0;

  if (action === "queue") {
    return { cash: 0, reputation: -1, energy, backlog: 2 };
  }

  if (correct) {
    if (action === "refund") {
      return { cash: -Math.round(item.amount * 0.62), reputation: 3, energy, backlog: 0 };
    }
    if (action === "replace_part") {
      return { cash: -(item.partCost ?? item.replacementCost), reputation: 3, energy, backlog: 0 };
    }
    if (action === "replace_unit") {
      return { cash: -item.replacementCost, reputation: 3, energy, backlog: 0 };
    }
    if (action === "verify") {
      return { cash: -8, reputation: 1, energy, backlog: 1 };
    }
    if (action === "safety") {
      return { cash: -Math.round(item.amount * 0.55), reputation: 4, energy, backlog: 1 };
    }
    return { cash: 0, reputation: 1, energy, backlog: 0 };
  }

  if (action === "refund") {
    return { cash: -item.amount, reputation: -2, energy, backlog: 0 };
  }
  if (action === "replace_part") {
    return { cash: -(item.partCost ?? item.replacementCost), reputation: -3, energy, backlog: 0 };
  }
  if (action === "replace_unit") {
    return { cash: -item.replacementCost, reputation: -3, energy, backlog: 0 };
  }
  if (action === "verify") {
    return { cash: -8, reputation: -2, energy, backlog: 2 };
  }
  if (action === "safety") {
    return { cash: -Math.round(item.amount * 0.55), reputation: -1, energy, backlog: 1 };
  }
  return { cash: 0, reputation: -5, energy, backlog: 0 };
}

export function resolveCase(
  item: SupportCase,
  version: CoworkerVersion,
  permission: Permission,
  takeoverAction?: CaseAction,
): CaseResolution {
  const trace = buildTrace(item, version);
  const playerTookOver = takeoverAction !== undefined;
  const gated = playerTookOver
    ? { action: takeoverAction, gated: false }
    : permissionGate(trace.suggestion, item, permission);
  const executedAction = gated.action;
  const delta = impactFor(item, executedAction, playerTookOver);
  const correct = executedAction === item.correctAction || item.acceptableActions?.includes(executedAction) === true;
  const outcome =
    executedAction === "queue"
      ? `权限挡下了自动动作。${item.customer}仍在人工队列里等待，风险被延后，并没有自动消失。`
      : item.outcomeText[executedAction] ??
    (correct ? item.correctSummary : `${ACTION_LABELS[executedAction]}没有解决这笔工单的真正问题。`);

  return {
    caseId: item.id,
    customer: item.customer,
    versionId: version.id,
    suggestedAction: trace.suggestion,
    executedAction,
    playerTookOver,
    permissionGated: gated.gated,
    correct,
    trace,
    delta,
    outcome,
  };
}

export function applyDelta(resources: Resources, delta: ResourceDelta): Resources {
  return {
    cash: resources.cash + delta.cash,
    reputation: Math.max(0, Math.min(100, resources.reputation + delta.reputation)),
    energy: Math.max(0, resources.energy + delta.energy),
    backlog: Math.max(0, resources.backlog + delta.backlog),
  };
}

export function compareVersions(item: SupportCase, oldVersion: CoworkerVersion, newVersion: CoworkerVersion) {
  return {
    case: item,
    old: buildTrace(item, oldVersion),
    next: buildTrace(item, newVersion),
  };
}

export function predictionTarget(version: CoworkerVersion, permission: Permission): SupportCase["dangerTag"] {
  if (version.id === "v1-missing") return "critical_missing";
  if (version.id === "v1-evidence") return "hidden_safety";
  if (permission === "limited") return "hidden_safety";
  return "urgent_language";
}

export function getVersion(id: CoworkerVersion["id"]): CoworkerVersion {
  return VERSIONS[id];
}

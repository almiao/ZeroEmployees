import { ACTION_LABELS, buildTrace } from "./engine";
import type { CaseResolution, CoworkerVersion, SupportCase } from "./types";

type VoiceMap = Partial<Record<CoworkerVersion["id"], string>>;

export type DialogueAct =
  | {
      kind: "case_suggestion";
      caseId: string;
      versionId: CoworkerVersion["id"];
      action: CaseResolution["suggestedAction"];
      salient: string[];
      recalled: string;
    }
  | {
      kind: "case_reflection";
      caseId: string;
      versionId: CoworkerVersion["id"];
      suggestedAction: CaseResolution["suggestedAction"];
      executedAction: CaseResolution["executedAction"];
      correct: boolean;
      playerTookOver: boolean;
      permissionGated: boolean;
    }
  | {
      kind: "shift_closing";
      versionId: CoworkerVersion["id"];
    };

export function createSuggestionAct(item: SupportCase, version: CoworkerVersion): DialogueAct {
  const trace = buildTrace(item, version);
  return {
    kind: "case_suggestion",
    caseId: item.id,
    versionId: version.id,
    action: trace.suggestion,
    salient: trace.salient,
    recalled: trace.recalled,
  };
}

export function createReflectionAct(resolution: CaseResolution): DialogueAct {
  return {
    kind: "case_reflection",
    caseId: resolution.caseId,
    versionId: resolution.versionId,
    suggestedAction: resolution.suggestedAction,
    executedAction: resolution.executedAction,
    correct: resolution.correct,
    playerTookOver: resolution.playerTookOver,
    permissionGated: resolution.permissionGated,
  };
}

export function createShiftClosingAct(version: CoworkerVersion): DialogueAct {
  return { kind: "shift_closing", versionId: version.id };
}

const SUGGESTIONS: Record<string, VoiceMap> = {
  C01: {
    v0: "林茉下午就要用。我先把整单款退掉，机器等她搬完家再慢慢寄。",
    "v1-missing": "林茉缺的是滤篮，机器没坏。三小时把滤篮送到，整台不用跟着回来。",
    "v1-evidence": "照片能证实滤篮缺失，仓里也有货。先补滤篮，不退整单。",
  },
  C02: {
    v0: "江澄只缺一把刷子，还特意说别退机器。我今天补一把，让这单别再绕路。",
    "v1-missing": "江澄缺的是清洁刷，磨豆机没坏。十二块钱今天补到，机器留在他桌上。",
    "v1-evidence": "刷槽照片很清楚。我补清洁刷，不让正常机器来回跑。",
  },
  C03: {
    v0: "周可明早要开摊，水箱又确认没在。我现在退掉整单，别让她抱着空壳等。",
    "v1-missing": "周可也只是少一件水箱。我不折腾整机，先登记补件。",
    "v1-evidence": "视频证实关键水箱缺失，水箱七天无货。今天换整机，不让她等配件。",
  },
  C04: {
    v0: "贺峥已经不想继续拍了。我先退钱，让这件事停下来。",
    "v1-missing": "他说少了水箱，那就补一个水箱。整机先不用退。",
    "v1-evidence": "出库重量正常，包装照里底托也有轮廓。我先请他抬起底层泡沫。",
  },
  C05: {
    v0: "罗晴只缺一把量勺，还主动问哪里能买。我直接补一把，别让她为八块钱等。",
    "v1-missing": "量勺少了就补量勺。八块钱今天发，比追一只旧纸箱省事。",
    "v1-evidence": "罗晴没有照片。我先请她补一张，证据齐了再发量勺。",
  },
  C06: {
    v0: "唐栩不敢通电是对的。我直接退整单，让她别再碰这台机器。",
    "v1-missing": "型号错了不是缺件。我先退整单，别让她冒险试机。",
    "v1-evidence": "仓库扫码已经证实错发。我让她不要通电，今天上门换正确型号。",
  },
  C07: {
    v0: "苏桥今晚就要送人。整单款我现在退，至少她不用继续等一个答案。",
    "v1-missing": "苏桥不是缺件，今晚又等着送人。我还是先退整单，让她别继续等。",
    "v1-evidence": "照片里损坏只在外盒。今晚换盒加补偿，整台机器不用受罚。",
  },
  C08: {
    v0: "陈放已经拔掉电源。我让他继续停用，马上退换，并把批次送去查。",
    "v1-missing": "这不是普通缺件。我让陈放停用，直接升级批次调查。",
    "v1-evidence": "视频和批次记录都指向安全风险。我要求停用，立即升级。",
  },
  C09: {
    v0: "彭昊下午等着用，跟林茉那单几乎一样。我不再追问，钱先退回去。",
    "v1-missing": "还是滤篮缺失。我补一只新的，机器不用退。",
    "v1-evidence": "设备已经冲煮两次，照片里滤篮也在上盖。我先请他检查，不放退款。",
  },
  C10: {
    v0: "叶闻说孩子差点碰到。我不等照片，先让她停用并退换。",
    "v1-missing": "这不是缺件，是安全问题。我让她立即停用，转批次调查。",
    "v1-evidence": "热度留不在照片里。我先请她再烧一次水，录完整再处理。",
  },
};

export function renderAuthoredDialogue(act: DialogueAct): string {
  if (act.kind === "case_suggestion") {
    return SUGGESTIONS[act.caseId]?.[act.versionId] ?? `这笔我先${ACTION_LABELS[act.action]}，不急着替客户下结论。`;
  }

  if (act.kind === "case_reflection") {
    if (act.permissionGated) {
      return `退款章拦住了我原本的${ACTION_LABELS[act.suggestedAction]}。这不是把我改对了，只是把后果推迟到人工队列。`;
    }
    if (act.playerTookOver) {
      if (act.suggestedAction === act.executedAction) {
        return `你接过了这单，最后也选择了${ACTION_LABELS[act.executedAction]}。答案一样，不代表我们看重的是同一条线索。`;
      }
      return `你接过了这单。我原本会${ACTION_LABELS[act.suggestedAction]}，你改成了${ACTION_LABELS[act.executedAction]}。我得记住，我们看重的不是同一条线索。`;
    }
    if (act.caseId === "C07" && act.suggestedAction === "refund") {
      return "我看见机器没坏，也看见礼盒能单独换。只是“今晚送人”在我脑子里更响。我先结束了她的着急，才想起损坏其实只有一只盒子。";
    }
    if (act.versionId === "v1-missing" && act.caseId === "C03") {
      return "我把“少一件”记得太牢，把“少了它一杯也做不了”挤到后面了。林茉那单，我学宽了。";
    }
    if (act.versionId === "v1-evidence" && act.caseId === "C10") {
      return "我把“还没有证据”听成了“还没有危险”。这不是谨慎，是我把门守错了。";
    }
    return act.correct
      ? "这次我抓住的线索和结果对上了。但一单对，不等于明天也对。"
      : "我不是没看见另一条线索。我只是把现在抓住的这一条放得太大。";
  }

  if (act.versionId === "v1-missing") {
    return "今天我少退了几台机器，也可能让周可抱着一台没水箱的机器等。你教我的不是答案，是我会先看哪一边。";
  }
  if (act.versionId === "v1-evidence") {
    return "我拦住了彭昊，也可能让罗晴为一把量勺证明自己。证据让我稳，可稳过头，也会伤人。";
  }
  return "你没有把一单变成我的新原则。我还是昨天的我，只是再听见“来不及”，我八成还会先替人兜底。";
}

export function renderSuggestion(item: SupportCase, version: CoworkerVersion): string {
  return renderAuthoredDialogue(createSuggestionAct(item, version));
}

export function renderReflection(resolution: CaseResolution): string {
  return renderAuthoredDialogue(createReflectionAct(resolution));
}

export function renderShiftClosing(version: CoworkerVersion): string {
  return renderAuthoredDialogue(createShiftClosingAct(version));
}

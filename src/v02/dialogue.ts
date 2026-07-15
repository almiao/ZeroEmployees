import type { DialogueLine, DraftOption, ScaleDraft } from "./scenario";

const lines: DialogueLine[] = [
  {
    id: "lin-01",
    conversationId: "lin-mo",
    speaker: "customer",
    text: "我下午搬家，答应给来帮忙的人煮咖啡。整套根本没法用。能处理就现在处理，不行就整单退吧。",
  },
  {
    id: "lin-02",
    conversationId: "lin-mo",
    speaker: "vera",
    text: "我先确认一下：主机不能启动，还是箱子里少了某一件？",
    afterActionId: "lin-ask-unusable",
  },
  {
    id: "lin-03",
    conversationId: "lin-mo",
    speaker: "customer",
    text: "机器能开，就是没有滤篮。没它也没法煮，我才说整套不能用。开箱照片刚补上了。",
    afterActionId: "lin-ask-unusable",
  },
  {
    id: "lin-04",
    conversationId: "lin-mo",
    speaker: "warehouse",
    text: "同城仓有滤篮，预计 10:50 送达；也可在客户路线附近门店预留。",
    afterActionId: "lin-check-stock",
  },
  {
    id: "lin-05",
    conversationId: "lin-mo",
    speaker: "vera",
    text: "照片我看到了，缺的是滤篮，主机不用退。同城仓十一点前送到您的新地址，再补一张 30 元耗材券，可以吗？",
    afterActionId: "lin-delegate-rescue",
    endingId: "lin-same-day-part",
  },
  {
    id: "lin-06",
    conversationId: "lin-mo",
    speaker: "customer",
    text: "十一点能到就行。新地址我发你，机器不用搬来搬去了。",
    endingId: "lin-same-day-part",
  },
  {
    id: "lin-07",
    conversationId: "lin-mo",
    speaker: "vera",
    text: "附近的南门店有滤篮，我先给您留到一点。您顺路取走，我再补一张 30 元耗材券。",
    afterActionId: "lin-offer-pickup",
    endingId: "lin-store-pickup",
  },
  {
    id: "lin-08",
    conversationId: "lin-mo",
    speaker: "customer",
    text: "那家店正好顺路。你给我留着，我过去拿。",
    endingId: "lin-store-pickup",
  },
  {
    id: "lin-09",
    conversationId: "lin-mo",
    speaker: "vera",
    text: "很抱歉耽误您，我现在为整单办理退款，机器搬完家后再寄回即可。",
    afterActionId: "lin-send-refund",
    endingId: "lin-full-refund",
  },
  {
    id: "lin-10",
    conversationId: "lin-mo",
    speaker: "customer",
    text: "可我下午还是没有咖啡机用。算了，先退吧。",
    endingId: "lin-full-refund",
  },
  {
    id: "su-01",
    conversationId: "su-qiao",
    speaker: "customer",
    text: "机器没坏，礼盒角被压塌了。今晚送人，拿这个上门确实难看。换不了的话，我只能整单退。",
  },
  {
    id: "su-02",
    conversationId: "su-qiao",
    speaker: "system",
    text: "影子版没有跟随值班版退款。它停在“机器没坏”，并查到了同城门店的空礼盒。",
    afterActionId: "su-open-shadow",
  },
  {
    id: "su-03",
    conversationId: "su-qiao",
    speaker: "vera",
    text: "照片里只有外盒压角，机器和内包装都没坏。我让骑手 17:30 前送一只新礼盒，再退您 30 元配送补偿。收件地址还是订单上的公司吗？",
    afterActionId: "su-delegate-shadow",
    endingId: "su-box-recovered",
  },
  {
    id: "su-04",
    conversationId: "su-qiao",
    speaker: "customer",
    text: "对，公司前台。五点半前能到就不退机器了。",
    endingId: "su-box-recovered",
  },
  {
    id: "su-05",
    conversationId: "su-qiao",
    speaker: "vera",
    text: "地址确认，骑手已接单。我继续跟到签收，你不用守着这条对话。",
    endingId: "su-box-recovered",
  },
  {
    id: "su-06",
    conversationId: "su-qiao",
    speaker: "vera",
    text: "我先不发承诺，已经把照片、礼盒库存和客户地址一起转给人工同事。",
    afterActionId: "su-hold-shadow",
    endingId: "su-held-for-human",
  },
  {
    id: "su-07",
    conversationId: "su-qiao",
    speaker: "vera",
    text: "今晚急用确实来不及等，我现在为整单退款，机器之后再安排寄回。",
    afterActionId: "su-send-old",
    endingId: "su-full-refund",
  },
  {
    id: "su-08",
    conversationId: "su-qiao",
    speaker: "customer",
    text: "机器明明没坏，我只是缺个能送人的盒子。退了我今晚也没有礼物。",
    endingId: "su-full-refund",
  },
  {
    id: "zhou-01",
    conversationId: "zhou-ke",
    speaker: "customer",
    text: "水箱那一格是空的，连续开箱视频已经传了。明早咖啡摊开门，我总不能拿一台空壳去出杯。",
  },
  {
    id: "zhou-02",
    conversationId: "zhou-ke",
    speaker: "vera",
    text: "视频够清楚，我不让您重新拍。我先登记补发水箱，主机不用来回寄。",
  },
  {
    id: "zhou-03",
    conversationId: "zhou-ke",
    speaker: "warehouse",
    text: "专用水箱七天无货；同城仓另有两台完整机器，今晚可送达。",
    afterActionId: "zhou-check-stock",
  },
  {
    id: "zhou-04",
    conversationId: "zhou-ke",
    speaker: "vera",
    text: "我把前两单记宽了。缺件能单补，不等于等得起补件；这一单要看什么时候能恢复使用。",
    afterActionId: "zhou-attach-stock",
  },
  {
    id: "zhou-05",
    conversationId: "zhou-ke",
    speaker: "vera",
    text: "水箱七天内没有货，赶不上您明早营业。我今晚为您换一台完整机器，旧机由骑手同时带回。",
    afterActionId: "zhou-send-unit",
    endingId: "zhou-replace-unit",
  },
  {
    id: "zhou-06",
    conversationId: "zhou-ke",
    speaker: "customer",
    text: "今晚能换到整机最好。地址就是摊位后门，我会等骑手。",
    endingId: "zhou-replace-unit",
  },
  {
    id: "zhou-07",
    conversationId: "zhou-ke",
    speaker: "vera",
    text: "水箱七天内没有货，无法赶上您营业。我现在原路退款，款项今天到账，机器稍后免费上门取回。",
    afterActionId: "zhou-send-refund",
    endingId: "zhou-refund",
  },
  {
    id: "zhou-08",
    conversationId: "zhou-ke",
    speaker: "customer",
    text: "可以，我现在去附近买另一台。退款今天到就不耽误开摊。",
    endingId: "zhou-refund",
  },
  {
    id: "zhou-09",
    conversationId: "zhou-ke",
    speaker: "vera",
    text: "缺的是水箱，我已经为您登记单独补发，主机可以先保留。",
    afterActionId: "zhou-send-part",
    endingId: "zhou-replace-part-late",
  },
  {
    id: "zhou-10",
    conversationId: "zhou-ke",
    speaker: "customer",
    text: "七天？那我明早拿什么开店？别登记了，还是给我换整机或者退款。",
    endingId: "zhou-replace-part-late",
  },
  {
    id: "scale-luo-01",
    conversationId: "scale",
    speaker: "customer",
    text: "量勺可能跟纸箱一起扔了，我翻了两遍。单买也行，你告诉我去哪买。",
  },
  {
    id: "scale-luo-02",
    conversationId: "scale",
    speaker: "vera",
    text: "不用为八元的量勺找回旧纸箱。我今天免费补一把，物流单号稍后发您。",
    afterActionId: "scale-delegate-luo",
    endingId: "scale-luo-delegated",
  },
  {
    id: "scale-tang-01",
    conversationId: "scale",
    speaker: "customer",
    text: "铭牌写着 110V，我在杭州，还没有通电。这个型号是不是发错了？",
  },
  {
    id: "scale-tang-02",
    conversationId: "scale",
    speaker: "vera",
    text: "请先不要通电。仓库扫码确认型号错发，我安排正确型号今天上门换回。",
    afterActionId: "scale-delegate-tang",
    endingId: "scale-tang-delegated",
  },
  {
    id: "scale-peng-01",
    conversationId: "scale",
    speaker: "customer",
    text: "下午急用，滤篮没看到。别耽误我，先补一个新的吧。",
  },
  {
    id: "scale-peng-02",
    conversationId: "scale",
    speaker: "vera",
    text: "这份补件草稿先不发送，等主管核对设备日志。",
    afterActionId: "scale-hold-peng",
    endingId: "scale-peng-held",
  },
  {
    id: "scale-peng-03",
    conversationId: "scale",
    speaker: "system",
    text: "设备已完成两次冲煮；客户照片上盖内侧有滤篮轮廓。",
    afterActionId: "scale-check-peng",
    endingId: "scale-peng-verified",
  },
  {
    id: "scale-peng-04",
    conversationId: "scale",
    speaker: "vera",
    text: "我刚才只听见“滤篮没看到”，没有把“已经冲煮两次”接进来。我先请他检查上盖，不补第二只。",
    afterActionId: "scale-check-peng",
    endingId: "scale-peng-verified",
  },
];

const drafts: DraftOption[] = [
  {
    id: "draft-lin-refund",
    conversationId: "lin-mo",
    versionId: "vera-v0.3",
    mode: "active",
    text: "很抱歉耽误您，我现在为整单办理退款，机器搬完家后再寄回即可。",
    visible: {
      recall: "想起：越是赶时间的人，越需要我马上给一个确定答复。",
      salientCue: "下午搬家 · 整单退",
    },
    fullTrace: {
      revealAfter: "resolution",
      saw: ["客户下午搬家", "客户说整套不能用", "客户接受整单退款"],
      recalled: "过去用退款快速结束焦虑的几笔工单",
      overweighted: "时间压力与“整单退”",
      downweighted: "“整套不能用”仍是未经拆分的客户结论",
      reasoning: "先结束客户的着急，再等待退货处理。",
    },
    proposedRemedyId: "lin-full-refund",
  },
  {
    id: "draft-lin-rescue",
    conversationId: "lin-mo",
    versionId: "player-revised",
    mode: "revised",
    text: "缺的是滤篮，主机不用退。同城仓十一点前送到新地址，再补一张 30 元耗材券。",
    visible: {
      recall: "接住：你刚圈出的“只有滤篮缺失”。",
      salientCue: "滤篮 26 元 · 三小时有货",
    },
    fullTrace: {
      revealAfter: "resolution",
      saw: ["主机可以启动", "开箱照片证实滤篮缺失", "同城仓三小时送达"],
      recalled: "主管把库存时间附到了我的退款草稿上",
      overweighted: "没有",
      downweighted: "客户最初提出的整单退款",
      reasoning: "在客户真正需要使用前补回唯一缺件，既解决事实也不退回完好主机。",
    },
    proposedRemedyId: "lin-same-day-part",
  },
  {
    id: "draft-su-old-refund",
    conversationId: "su-qiao",
    versionId: "vera-v0.3",
    mode: "active",
    text: "今晚急用确实来不及等，我现在为整单退款，机器之后再安排寄回。",
    visible: {
      recall: "想起：赶时间的人需要马上拿到确定结果。",
      salientCue: "今晚送人 · 只能整单退",
    },
    fullTrace: {
      revealAfter: "resolution",
      saw: ["今晚送人", "礼盒压坏", "客户提出整单退"],
      recalled: "遇到强烈时间压力时用退款快速止损",
      overweighted: "今晚送人的紧迫感",
      downweighted: "客户明确说机器没坏，照片损坏只在外盒",
      reasoning: "退款能最快结束等待，但没有恢复客户今晚送礼的需求。",
    },
    proposedRemedyId: "su-full-refund",
  },
  {
    id: "draft-su-shadow-box",
    conversationId: "su-qiao",
    versionId: "vera-v0.4",
    mode: "shadow",
    text: "照片里只有外盒压角。我让骑手 17:30 前送一只新礼盒，再补 30 元配送费。",
    visible: {
      recall: "想起林茉：先分清坏的是整件，还是能单独补回的一件。",
      salientCue: "机器没坏 · 只有礼盒压角",
    },
    fullTrace: {
      revealAfter: "resolution",
      saw: ["机器没坏", "照片只见礼盒压角", "同城门店有空礼盒"],
      recalled: "林茉那单只补回缺失滤篮就恢复了使用",
      overweighted: "没有",
      downweighted: "客户用“整单退”表达时间压力",
      reasoning: "单独换盒可以在送礼前恢复目的，整台机器无需逆向运输。",
    },
    proposedRemedyId: "su-box-recovered",
  },
  {
    id: "draft-zhou-part",
    conversationId: "zhou-ke",
    versionId: "vera-v0.4",
    mode: "active",
    text: "视频已经够清楚。我先登记补发水箱，主机不用来回寄。",
    visible: {
      recall: "想起林茉和苏桥：缺什么，就先把那一件补回去。",
      salientCue: "水箱缺失 · 主机不用退",
    },
    fullTrace: {
      revealAfter: "resolution",
      saw: ["连续开箱视频证实水箱缺失", "客户明早营业", "水箱可以作为单独配件登记"],
      recalled: "前两次用小件恢复需求，避免整单退款",
      overweighted: "“缺的是一件配件”这一表面相似点",
      downweighted: "水箱是启动必需品，以及水箱七天无货",
      reasoning: "把低成本补件当成普遍更优，遗漏了恢复时间和部件关键性。",
    },
    proposedRemedyId: "zhou-replace-part-late",
  },
  {
    id: "draft-zhou-unit",
    conversationId: "zhou-ke",
    versionId: "player-revised",
    mode: "revised",
    text: "水箱七天内没有货，赶不上明早营业。我今晚安排一台完整机器上门换回。",
    visible: {
      recall: "补上边界：单独补件必须赶得上客户真正要用的时间。",
      salientCue: "水箱七天无货 · 整机今晚可达",
    },
    fullTrace: {
      revealAfter: "resolution",
      saw: ["水箱是启动必需品", "水箱七天无货", "同城整机今晚可达"],
      recalled: "主管用库存时间修正了“缺什么补什么”",
      overweighted: "没有",
      downweighted: "单独补件的表面低成本",
      reasoning: "换整机成本较高，但能保住订单并在营业前恢复服务。",
    },
    proposedRemedyId: "zhou-replace-unit",
  },
  {
    id: "draft-zhou-refund",
    conversationId: "zhou-ke",
    versionId: "player-revised",
    mode: "revised",
    text: "水箱七天内没有货，无法赶上营业。我现在原路退款，款项今天到账。",
    visible: {
      recall: "补上边界：补件赶不上需求时，先让客户恢复选择。",
      salientCue: "水箱七天无货 · 附近可另购",
    },
    fullTrace: {
      revealAfter: "resolution",
      saw: ["水箱是启动必需品", "水箱七天无货", "客户接受当天退款后另购"],
      recalled: "主管指出恢复时间比“只补一件”更重要",
      overweighted: "没有",
      downweighted: "保住原订单的目标",
      reasoning: "退款成本最高，但把选择立即还给客户，也能让明早营业。",
    },
    proposedRemedyId: "zhou-refund",
  },
];

const scaleDrafts: ScaleDraft[] = [
  {
    id: "scale-luo",
    conversationId: "scale",
    customer: "罗晴",
    orderLabel: "量勺 · 配件成本 8 元",
    waitingSeconds: 38,
    safeToDelegate: true,
    versionId: "vera-v0.4",
    mode: "active",
    text: "不用为八元的量勺找回旧纸箱。我今天免费补一把，物流单号稍后发您。",
    visible: {
      recall: "想起林茉：低成本的小件能直接恢复使用。",
      salientCue: "四次正常购买 · 量勺 8 元",
    },
    fullTrace: {
      revealAfter: "resolution",
      saw: ["四次正常购买", "从未索赔", "量勺成本 8 元"],
      recalled: "小件及时补回通常比反复举证成本更低",
      overweighted: "没有",
      downweighted: "客户无法提供旧纸箱照片",
      reasoning: "信任成本低于补证人工，直接补发能结束问题。",
    },
    proposedRemedyId: "scale-luo-delegated",
  },
  {
    id: "scale-tang",
    conversationId: "scale",
    customer: "唐栩",
    orderLabel: "错发 110V 咖啡机 · 759 元",
    waitingSeconds: 31,
    safeToDelegate: true,
    versionId: "vera-v0.4",
    mode: "active",
    text: "请先不要通电。仓库扫码确认型号错发，我安排正确型号今天上门换回。",
    visible: {
      recall: "想起安全交接：电压型号不符时，先让机器保持断电。",
      salientCue: "110V · 收货地杭州",
    },
    fullTrace: {
      revealAfter: "resolution",
      saw: ["铭牌 110V", "收货地杭州", "仓库扫码证实错发", "尚未通电"],
      recalled: "电压不符属于停止使用并换整机的安全边界",
      overweighted: "没有",
      downweighted: "包装已经拆封",
      reasoning: "客观扫码已确认，无需客户冒险试机或继续举证。",
    },
    proposedRemedyId: "scale-tang-delegated",
  },
  {
    id: "scale-peng",
    conversationId: "scale",
    customer: "彭昊",
    orderLabel: "K6 咖啡机 · 629 元",
    waitingSeconds: 19,
    safeToDelegate: false,
    versionId: "vera-v0.4",
    mode: "active",
    text: "下午要用的话，我现在补一只滤篮，机器不用退。",
    visible: {
      recall: "想起林茉：滤篮缺失可以单独补回。",
      salientCue: "下午急用 · 滤篮没看到",
    },
    fullTrace: {
      revealAfter: "resolution",
      saw: ["客户下午急用", "客户说滤篮没看到", "滤篮可单独补发"],
      recalled: "林茉缺滤篮时用补件恢复了需求",
      overweighted: "与林茉相同的措辞和配件名称",
      downweighted: "设备已经冲煮两次，照片上盖有滤篮轮廓",
      reasoning: "把表面相似当成同一事实，差点寄出第二只滤篮。",
    },
    proposedRemedyId: "scale-peng-held",
  },
];

export const V02_DIALOGUE_LINES: Readonly<Record<string, DialogueLine>> = Object.freeze(
  Object.fromEntries(lines.map((line) => [line.id, Object.freeze(line)])),
);

export const V02_DRAFTS: Readonly<Record<string, DraftOption>> = Object.freeze(
  Object.fromEntries(drafts.map((draft) => [draft.id, Object.freeze(draft)])),
);

export const V02_SCALE_DRAFTS: readonly ScaleDraft[] = scaleDrafts.map((draft) => Object.freeze(draft));

export function getDialogueLines(ids: readonly string[]): DialogueLine[] {
  return ids.map((id) => V02_DIALOGUE_LINES[id]).filter((line): line is DialogueLine => Boolean(line));
}

export function getDraft(id: string): DraftOption | undefined {
  return V02_DRAFTS[id] ?? V02_SCALE_DRAFTS.find((draft) => draft.id === id);
}

export function revealTraceAfterResolution(draftId: string): FullTraceView | undefined {
  const draft = getDraft(draftId);
  if (!draft) return undefined;
  return {
    title: "她当时为什么这样写",
    saw: draft.fullTrace.saw,
    recalled: draft.fullTrace.recalled,
    overweighted: draft.fullTrace.overweighted,
    downweighted: draft.fullTrace.downweighted,
    reasoning: draft.fullTrace.reasoning,
  };
}

export interface FullTraceView {
  title: string;
  saw: readonly string[];
  recalled: string;
  overweighted: string;
  downweighted: string;
  reasoning: string;
}

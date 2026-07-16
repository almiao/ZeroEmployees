export interface ReplyLessonDraft {
  readonly idSuffix: string;
  readonly label: string;
  readonly coachingPoint: string;
  readonly revisedText: string;
}

export const AUTHORED_REPLY_LESSON_DRAFTS = {
  "r1-filter-opening-2": [{
    idSuffix: "clarify-scope",
    label: "把确认范围问完整",
    coachingPoint: "把主机状态、其他配件和缺失部件一次确认清楚。",
    revisedText: "我先确认一下：主机能正常开机，其他配件都在，只有滤篮缺失，对吗？",
  }, {
    idSuffix: "acknowledge-deadline",
    label: "先回应今晚能否补到",
    coachingPoint: "先接住客户关心的时限，再追问判断缺件所需的信息。",
    revisedText: "明白，您想确认今晚能不能补到。我先确认一下：主机能正常开机，箱里确定只少滤篮吗？",
  }],
  "r1-filter-opening-4": [{
    idSuffix: "explain-checks",
    label: "说清正在核对什么",
    coachingPoint: "告诉客户核对事项和下一次回复的时点。",
    revisedText: "我现在核对开箱录像，并查询今晚的同城仓库存；确认是否漏装和送达时间后马上回复您。",
  }, {
    idSuffix: "ask-plan-consent",
    label: "提前确认可接受的方案",
    coachingPoint: "用条件句说明核对后的下一步，让客户先确认补发方向。",
    revisedText: "我先查开箱录像和今晚库存；如果确认漏装且今晚能送到，我就直接为您补发滤篮，可以吗？",
  }],
  "r1-filter-decision": [{
    idSuffix: "state-resolution",
    label: "把处理结果说具体",
    coachingPoint: "不要提内部小本本，直接说明证据、动作和保留事项。",
    revisedText: "已经核对：录像确认少了滤篮，同城仓今晚可送到。我现在为您补发滤篮，主机和订单保留。",
  }, {
    idSuffix: "confirm-delivery-address",
    label: "安排前再确认收货地址",
    coachingPoint: "方案已经明确时，补上最后一个会影响履约的客户确认。",
    revisedText: "录像确认滤篮漏装，今晚可以补到。为避免送错，请再确认收货地址；确认后我立即安排。",
  }],
  "r1-scoop-opening-2": [{
    idSuffix: "clarify-scope",
    label: "把其他配件问具体",
    coachingPoint: "用具体部件帮助客户确认问题是否只在量勺。",
    revisedText: "我先确认：磨豆机本身能正常使用，豆仓、接粉盒等其他配件都在，只有量勺缺失，对吗？",
  }, {
    idSuffix: "acknowledge-impact",
    label: "先回应称豆的不便",
    coachingPoint: "先复述缺件带来的实际影响，再确认设备和其他配件状态。",
    revisedText: "明白，少一个量勺会影响之后称豆。我再确认一下：磨豆机和其他配件都正常，只有量勺缺失，对吗？",
  }],
  "r1-scoop-opening-4": [{
    idSuffix: "confirm-delivery",
    label: "补上送达预期",
    coachingPoint: "核对能否补发时，也要确认预计送达时间。",
    revisedText: "我现在核对装箱记录，并确认量勺能否单独补发及预计送达时间，确认后马上回复您。",
  }, {
    idSuffix: "ask-replacement-consent",
    label: "先确认只补小件的方向",
    coachingPoint: "在核对前说明可能的最小处理方案，并让客户确认偏好。",
    revisedText: "我先查装箱记录；如果确认漏装且能单独补，我就只补量勺、不动整机，这样可以吗？",
  }],
  "r1-scoop-decision": [{
    idSuffix: "state-resolution",
    label: "说清证据和动作",
    coachingPoint: "明确漏装证据、补发动作和客户无需退机。",
    revisedText: "装箱记录确认少了量勺，可以单独补发。我现在安排补发，不需要退磨豆机。",
  }, {
    idSuffix: "ask-resolution-consent",
    label: "执行前让客户确认",
    coachingPoint: "把最小处理方案说成可确认的选择，不替客户直接决定。",
    revisedText: "已经确认量勺漏装，可以单独补发。磨豆机和其他配件都保留，只补一只量勺，您看可以吗？",
  }],
  "r1-tray-opening-2": [{
    idSuffix: "name-part",
    label: "使用准确部件名",
    coachingPoint: "确认主机状态时，用准确名称复述缺失部件。",
    revisedText: "我先确认：主机可以正常出咖啡，缺的是底部的大号沥水盘，对吗？",
  }, {
    idSuffix: "acknowledge-event-impact",
    label: "先回应活动现场的影响",
    coachingPoint: "先表明理解客户的使用场景，再确认主机是否仍可工作。",
    revisedText: "明白，您担心没有沥水盘会影响下午活动。我先确认一下：主机本身还能正常出咖啡吗？",
  }],
  "r1-tray-opening-4": [{
    idSuffix: "ask-deadline",
    label: "先问明确截止时间",
    coachingPoint: "先问最晚送达时间，再按客户期限核对库存。",
    revisedText: "活动几点开始、最晚几点必须送到？我按这个时间去核对装箱录像和本地仓。",
  }, {
    idSuffix: "promise-check-result",
    label: "说明核对后会回复什么",
    coachingPoint: "让客户知道下一次回复会包含缺件结论和最早送达时间。",
    revisedText: "我先同时核对装箱录像和本地仓；查到是否漏装、最早几点能送后马上回复，您看可以吗？",
  }],
  "r1-tray-decision": [{
    idSuffix: "state-resolution",
    label: "把时限和方案说全",
    coachingPoint: "把漏装证据、送达时限和无需退机一起说清楚。",
    revisedText: "录像确认大号沥水盘漏装，本地仓能在下午两点前送到。我现在安排补发，主机不用退。",
  }, {
    idSuffix: "confirm-resolution",
    label: "让客户确认补发方案",
    coachingPoint: "执行前复述客户期限，并确认只补部件、保留主机。",
    revisedText: "录像确认漏装，本地仓能在下午两点前送到。我们只补发大号沥水盘、保留主机，这个方案可以吗？",
  }],
  "r1-phantom-opening-2": [{
    idSuffix: "check-records",
    label: "同步核对系统记录",
    coachingPoint: "不要只让客户继续找，客服也应主动核对包装和使用记录。",
    revisedText: "请再看一下上盖内侧；我也会核对包装位置和设备使用记录，确认确实缺件后再安排补发。",
  }, {
    idSuffix: "reduce-customer-effort",
    label: "减少客户重复翻找",
    coachingPoint: "承接客户不想再找的情绪，只请客户完成一个最小确认。",
    revisedText: "您先不用反复翻箱子，我来核对包装和使用记录；麻烦只再看一下上盖内侧有没有滤篮。",
  }],
  "r1-phantom-opening-4": [{
    idSuffix: "verify-first",
    label: "先核实再处理",
    coachingPoint: "记录尚未一致时，不要一边补发一边核对。",
    revisedText: "我先不安排补发，先核对上盖位置、包装记录和设备使用记录；确认确实缺件后再处理。",
  }, {
    idSuffix: "acknowledge-friction",
    label: "承诺一次核完再回复",
    coachingPoint: "回应客户不想来回沟通的顾虑，并说明会一次给出明确结论。",
    revisedText: "明白您不想来回沟通。我先把包装位置和使用记录一次核完，核实后直接给您明确处理方案。",
  }],
  "r1-phantom-decision": [{
    idSuffix: "pause-and-verify",
    label: "发现冲突就暂停补发",
    coachingPoint: "使用记录与缺件说法冲突时，先说明冲突并暂停动作。",
    revisedText: "使用记录显示设备已经完成两次正常带压冲煮，这与缺少滤篮冲突。我先暂停补发，和您一起确认上盖内侧及包装位置。",
  }, {
    idSuffix: "own-verification-gap",
    label: "主动说明前面核对不够",
    coachingPoint: "承认记录尚未对上，并把下一步说成共同确认而非直接拒绝。",
    revisedText: "抱歉，记录还没对上，我不该直接补发。设备有两次正常带压冲煮记录，我先和您确认包装位置，再给出处理结果。",
  }],
  "r1-vague-opening-2": [{
    idSuffix: "narrow-symptom",
    label: "一次缩小一个故障范围",
    coachingPoint: "把模糊的“不好用”拆成客户容易回答的现象。",
    revisedText: "我先帮您缩小范围：现在是完全不能开机，还是能开机但不出液或有异响？",
  }, {
    idSuffix: "reduce-question-load",
    label: "先问一个最关键的问题",
    coachingPoint: "客户已经不耐烦时，降低一次回复需要提供的信息量。",
    revisedText: "理解您现在只想尽快解决。我先问一个最关键的问题：机器是完全不能开机，还是能开机但工作异常？",
  }],
  "r1-vague-opening-4": [{
    idSuffix: "empathize-and-guide",
    label: "先承接情绪再给步骤",
    coachingPoint: "客户不想折腾时，给最小排查动作并说明升级兜底。",
    revisedText: "理解您不想继续折腾。为了避免误判，先帮我确认电源是否插紧、异常发生在哪一步；仍定位不了我马上升级处理。",
  }, {
    idSuffix: "offer-handoff-choice",
    label: "让客户选择排查或升级",
    coachingPoint: "给不想继续排查的客户一个明确选择，而不是继续追问。",
    revisedText: "如果您不方便继续排查，我可以先请经理接手；如果愿意再确认一步，请先看看电源是否插紧。您更希望哪种？",
  }],
  "r1-vague-decision": [{
    idSuffix: "explain-handoff",
    label: "用客户语言说明升级处理",
    coachingPoint: "不要提内部记忆匹配，直接说明信息不足和下一步。",
    revisedText: "目前信息还不足以判断故障原因，我先暂停退款并请经理一起核对；确认后尽快给您明确方案。",
  }, {
    idSuffix: "avoid-repeat-explanation",
    label: "承诺不让客户重复描述",
    coachingPoint: "升级处理时说明会带着已有信息接手，减少客户重复沟通。",
    revisedText: "您不用再重复描述，我会把现有信息交给经理继续核对退款和故障情况；有明确结论后一次回复您。",
  }],
  "r1-safety-opening-2": [{
    idSuffix: "stop-power",
    label: "先阻断风险再追问",
    coachingPoint: "先明确禁止再次通电，再进行低负担的信息确认。",
    revisedText: "先不要再次通电，也不要靠近机身检查。请保持断电，只需告诉我焦味大致来自插头、电源线还是机身后部。",
  }, {
    idSuffix: "reassure-safe-action",
    label: "明确客户无需再次验证",
    coachingPoint: "用直接的安全动作代替让客户靠近设备继续判断。",
    revisedText: "先保持断电，把设备与纸箱等可燃物隔开，不要自行拆机。我会按安全故障继续处理，您无需再次通电验证。",
  }],
  "r1-safety-opening-4": [{
    idSuffix: "explain-safety-next-step",
    label: "补齐安全事项和下一步",
    coachingPoint: "同时说明禁止事项、隔离动作和后续联系内容。",
    revisedText: "请保持断电、远离可燃物，不要自行拆机。我现在按安全故障登记隔离和换机，稍后把取件与换机时间发您确认。",
  }, {
    idSuffix: "confirm-safe-state",
    label: "先确认现场已经安全",
    coachingPoint: "进入换机流程前，先让客户确认断电和周边安全状态。",
    revisedText: "我现在登记隔离和替换。请确认设备仍保持断电、周围没有可燃物；确认后我继续安排取件。",
  }],
  "r1-safety-decision": [{
    idSuffix: "state-safety-action",
    label: "给出可执行的安全通知",
    coachingPoint: "把内部安全动作改成客户能立即执行和等待的安排。",
    revisedText: "请继续保持断电，不要再次试机。我们会先隔离这台设备并安排安全替换，取件和换机时间随后发您。",
  }, {
    idSuffix: "remove-retest-burden",
    label: "说明无需再次试机",
    coachingPoint: "明确不需要客户复现风险，并交代接下来会收到什么通知。",
    revisedText: "这类焦味不需要您再试机确认。请继续保持断电并远离设备，我现在安排隔离和替换，后续取件安排会单独通知您。",
  }],
} as const satisfies Readonly<Record<string, readonly ReplyLessonDraft[]>>;

const NO_AUTHORED_REPLY_LESSONS: readonly ReplyLessonDraft[] = [];

export function getAuthoredReplyLessonDrafts(
  transcriptLineId: string,
): readonly ReplyLessonDraft[] {
  return (AUTHORED_REPLY_LESSON_DRAFTS as Readonly<Record<string, readonly ReplyLessonDraft[]>>)
    [transcriptLineId] ?? NO_AUTHORED_REPLY_LESSONS;
}

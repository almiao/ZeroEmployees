import type {
  AftersalesAction,
  ChatAttachment,
  CustomerServiceLine,
} from "./types";

interface CaseMaterials {
  readonly opening: readonly ChatAttachment[];
  readonly followup?: readonly ChatAttachment[];
}

type RouteDialogue = readonly [agentReply: string, customerReply: string, closingReply?: string];

const MATERIALS: Readonly<Record<string, CaseMaterials>> = {
  t01: { opening: [{ kind: "order", label: "订单 104728", detail: "澜川 X7 256G 标准版，含氮化镓充电套装" }, { kind: "image", label: "开箱照片", detail: "上下纸托与附件袋中未见充电套装" }], followup: [{ kind: "image", label: "包装标签与配件照片", detail: "环保版未勾选，现有附件已全部摊开" }] },
  t02: { opening: [{ kind: "order", label: "订单 105193", detail: "澜川 X7 256G 深空灰" }, { kind: "image", label: "设备背标照片", detail: "背标显示 X7 128G" }], followup: [{ kind: "device", label: "封膜与激活记录", detail: "仅背标处揭开，设备未激活" }] },
  t03: { opening: [{ kind: "order", label: "订单 105876", detail: "澜川 X7 256G，序列号段 2604" }, { kind: "document", label: "维修中心检测报告", detail: "尾插浸液标变红，主板无腐蚀" }], followup: [{ kind: "device", label: "故障与保修记录", detail: "充电 IC 虚焊，封条完好，设备仍在保修期" }] },
  t04: { opening: [{ kind: "order", label: "订单 106244", detail: "澜川 Buds，送至松涛苑" }, { kind: "logistics", label: "物流卡片", detail: "18:07 已签收" }], followup: [{ kind: "image", label: "签收底稿", detail: "门牌 6 栋 702，签收人陈先生" }] },
  t05: { opening: [{ kind: "order", label: "订单 106931", detail: "澜川 Buds，序列号与订单一致" }, { kind: "image", label: "配对报错截图", detail: "提示已绑定其他设备" }], followup: [{ kind: "device", label: "账号设备记录", detail: "仍绑定客户旧澜川 Air" }] },
  t06: { opening: [{ kind: "order", label: "订单 107408", detail: "澜川 Buds" }, { kind: "image", label: "升级截图", detail: "固件更新停在 60%" }], followup: [{ kind: "device", label: "电量记录", detail: "耳机电量充足，充电盒仅 12%" }] },
  t07: { opening: [{ kind: "order", label: "订单 107955", detail: "澜川 100W 氮化镓充电套装" }, { kind: "image", label: "插脚焦痕照片", detail: "焦痕靠近金属插脚" }], followup: [{ kind: "image", label: "断电隔离照片", detail: "充电头已拔出并单独放置" }] },
  t08: { opening: [{ kind: "order", label: "订单列表", detail: "同账号下两笔澜川 X7 订单" }, { kind: "image", label: "关于本机照片", detail: "IMEI 末四位 7842" }], followup: [{ kind: "device", label: "设备使用说明", detail: "旧机由父亲使用，新机在客户手中" }] },
  f01: { opening: [{ kind: "order", label: "订单 109122", detail: "澜川 X7 256G 标准版" }, { kind: "image", label: "第二层纸托照片", detail: "背面窄槽露出白色附件盒" }], followup: [{ kind: "image", label: "附件盒近照", detail: "内含原装氮化镓充电头和数据线" }] },
  f02: { opening: [{ kind: "order", label: "订单 109804", detail: "澜川 Air 256G 雾蓝" }, { kind: "image", label: "到货照片", detail: "机身颜色为灰色" }], followup: [{ kind: "device", label: "迁移与激活记录", detail: "已激活并使用 6 小时" }] },
  f03: { opening: [{ kind: "order", label: "订单 110275", detail: "澜川 X7，签收后 48 小时报暗裂" }, { kind: "image", label: "首次开机原图", detail: "低亮度下可见右上角暗裂" }, { kind: "logistics", label: "电子签收底单", detail: "外箱记录完好，扫描时间晚于原图" }], followup: [{ kind: "video", label: "驿站监控", detail: "可见交付前手机盒跌落" }] },
  f04: { opening: [{ kind: "order", label: "订单 110963", detail: "澜川 X7 旗舰版" }, { kind: "image", label: "开箱损伤照片", detail: "中框右下角变形，按键卡顿" }], followup: [{ kind: "image", label: "仓库出库照片", detail: "同一位置在交给快递前已有磕碰" }] },
  f05: { opening: [{ kind: "order", label: "企业订单 111440", detail: "五台澜川 X7" }, { kind: "image", label: "内网报错截图", detail: "有移动信号但无法访问企业内网" }], followup: [{ kind: "device", label: "管理后台记录", detail: "设备缺少企业 APN 配置，公网测试正常" }] },
  f06: { opening: [{ kind: "order", label: "订单 112018", detail: "澜川 Buds" }, { kind: "image", label: "应用截图", detail: "X7 搜索不到新设备" }], followup: [{ kind: "device", label: "手机权限截图", detail: "附近设备与蓝牙权限未授权" }] },
  f07: { opening: [{ kind: "order", label: "订单 112694", detail: "澜川 X7，仍在保修期" }, { kind: "video", label: "重启录像", detail: "视频会议中触发过热重启" }], followup: [{ kind: "device", label: "温度日志", detail: "三次触发温度保护" }] },
  f08: { opening: [{ kind: "order", label: "订单 113207", detail: "澜川 X7，仍在保修期" }, { kind: "image", label: "后盖照片", detail: "后盖被顶开，疑似电池鼓包" }], followup: [{ kind: "image", label: "隔离照片", detail: "X7 已关机放在瓷砖上" }] },
  f09: { opening: [{ kind: "order", label: "订单 113865", detail: "澜川 X7，序列号段 2608" }, { kind: "document", label: "维修中心检测报告", detail: "浸液标变红，主板多处腐蚀" }], followup: [{ kind: "device", label: "故障记录", detail: "尾插短路，故障与液体侵入相关" }] },
  f10: { opening: [{ kind: "order", label: "商用订单 114390", detail: "门店直播用澜川 X7" }, { kind: "image", label: "故障码截图", detail: "屏幕排线故障" }], followup: [{ kind: "document", label: "维修点回执", detail: "本地无屏幕排线，预计 3 天到货" }] },
  f11: { opening: [{ kind: "order", label: "订单 114977", detail: "澜川 Buds，昨日签收" }, { kind: "image", label: "商品页截图", detail: "官方店现价降低 120 元" }], followup: [{ kind: "document", label: "保价规则", detail: "仍在申请期，活动不属于排除项" }] },
  f12: { opening: [{ kind: "order", label: "订单 115624", detail: "澜川 X7，退货期超 4 天" }, { kind: "image", label: "外箱照片", detail: "原塑封完整" }], followup: [{ kind: "document", label: "住院证明", detail: "日期覆盖普通退货期" }] },
  f13: { opening: [{ kind: "order", label: "订单 116108", detail: "澜川 X7 512G，出库序列号末五位 61108" }, { kind: "document", label: "仓库拒收单", detail: "退回机序列号末五位 09117，显示为 64G 工程展示机" }], followup: [{ kind: "logistics", label: "出库扫描原始记录", detail: "扫码序列号与订单一致，含零售包装重量 428g" }] },
  f14: { opening: [{ kind: "order", label: "订单 116792", detail: "澜川 X7，首次报修" }, { kind: "video", label: "触控故障录像", detail: "整片区域连续失灵" }], followup: [{ kind: "device", label: "诊断日志", detail: "指向本机触控排线故障" }] },
  f15: { opening: [{ kind: "order", label: "订单 117334", detail: "澜川 X7，曾在第三方门店换屏" }, { kind: "image", label: "封条与维修单照片", detail: "保修封条破损，第三方维修项目为屏幕总成" }], followup: [{ kind: "document", label: "官方检测与公开帖", detail: "更换屏幕后触控漂移，客户已公开拒修经过" }] },
  f16: { opening: [{ kind: "order", label: "订单 117905", detail: "澜川 X7，父亲日常使用" }, { kind: "image", label: "不开机录像", detail: "按电源键无响应" }], followup: [{ kind: "device", label: "诊断日志", detail: "主板电源模块输出不稳，屏幕与电池正常" }] },
};

const ROUTE_DIALOGUES: Readonly<Record<string, Partial<Record<AftersalesAction, RouteDialogue>>>> = {
  t01: {
    reship_part: ["标准版清单和开箱照片已经对上，确认缺少原装充电套装。我现在同城补发，预计今晚送到。", "可以，不用折腾整台手机。单号出来麻烦发我。", "补发单已经生成，物流更新会留在这条会话里。"],
    price_protect: ["缺件已经确认。你可以在机场澜川门店自购原装充电套装，我按 60 元上限即时补偿。", "这样最快，我能赶上出差；发票我会留在这条会话里。", "补偿凭证和原装配件序列号会一起归档。"],
    replace: ["我先给你安排 X7 整机退换，预计三天后送新机。", "只是少一套充电头和线也要退手机？我今晚出差，还得重新打包。", "你说得对，整机退换错过了你的出差时限。我先暂停这个方案。"],
  },
  t02: {
    recall_and_reship: ["确认仓库把 X7 256G 错发成 128G，设备也没有激活。我现在同步召回错件并加急发出正确容量。", "好，只要明天下午上课前能收到。旧机我按取件短信交回。", "256G X7 已经从同城仓出库，预计明天上午送达。"],
    replace: ["我会占用换新库存，今天先送一台未激活的 256G X7，同时上门收回 128G 错件。", "只要容量正确并能赶上上课，我可以当场交回错件。", "换新库存已经锁定，配送与取回会在同一时段完成。"],
    price_protect: ["这边可以补你 50 元差价，现有 128G 设备继续保留。", "我缺的不是这 50 元。课程资料装不下，明天下午我必须拿到 256G。", "明白，你要的是明天下午前能用的 256G，不是差价。我马上重新处理。"],
  },
  t03: {
    price_protect: ["序列号 2604 在公告批次内，检测又显示无腐蚀且故障与浸液无关。我撤销 480 元报价，按保内维修并补偿 80 元延误。", "这才和检测报告对得上。按保内修就行，补偿也能接受。", "保内工单和补偿都已提交，维修中心会按虚焊故障处理。"],
    escalate: ["三项核验支持保内，但公告口径涉及已知批次。我先把完整记录提交甲方质检确认书面表述。", "可以复核，但今天必须告诉我到底收不收费，别只让我继续等。", "我已经标记当日答复时限，并避免在结论前使用“批次缺陷”表述。"],
    replace: ["我不再核对公告，直接给你安排 X7 整机换新。", "能换当然快，但我得重新迁资料，而且明明是保内维修，为什么要浪费一台新机？", "你说得对，换新没有解释这次保修责任。我先暂停申请，补齐批次和检测依据。"],
  },
  t04: {
    verify: ["我先联系站点，同时请你再联系一下家人，确认储物间和门口。", "找到啦，我爸真的收进储物间了，刚才手机静音没听见。", "包裹位置已确认，我会把这次签收说明补进订单。"],
    reship_part: ["我先按丢件补发一副 Buds，原包裹后续再查。", "等等，我爸回电话说原箱就在储物间。第二副别发了。", "收到，我现在拦截补发单，避免第二副继续配送。"],
  },
  t05: {
    remote_guide: ["序列号一致，不是错发。请先在旧 Air 上解除 Buds 绑定，我陪你重置耳机并在 X7 上重新配对。", "解绑后一次就连上了，左右耳和降噪都正常。", "重新配对已经完成，不需要换耳机。"],
    replace: ["我先安排同型号 Buds 换新，收到后重新连接。", "新耳机又被旧账号自动恢复绑定，还是提示连不上，这不是硬件坏了吧？", "你说得对，我先不继续换货，重新核对旧设备绑定和账号设置。"],
  },
  t06: {
    remote_guide: ["先把 Buds 放回充电盒并充到 30% 以上，我陪你重新更新固件。", "这次顺利过了 60%，已经更新完成。", "固件升级成功，耳机本身没有故障。"],
    replace: ["我先按耳机故障换新。", "新耳机的盒子也只有十几格电，升级还是卡在 60%。", "抱歉让你白换了一次。我先核对升级电量条件，陪你把新 Buds 更新好。"],
  },
  t07: {
    isolate: ["请保持断电，不要换插座试机。我安排防护回收并同步换新充电套装。", "好，我不会再通电，旧充电器先用着。", "安全回收已经预约，取件前请继续单独放置这只充电头。"],
    remote_guide: ["你换一个插座，再接上 X7 试一次是否还会打火。", "刚插上又打火了！我已经拉闸，这种情况怎么还能让我试？", "非常抱歉，我不该让你再次通电。请保持断电并远离充电头，我马上安排安全处理。"],
  },
  t08: {
    verify: ["先按 IMEI 把两台 X7 和订单对齐，确认新机末四位 1965 缺数据线，再补对应接口版本。", "对上了，我手里这台是 1965。新数据线收到后已经能快充。", "设备、订单和配件版本都已归档到同一笔售后。"],
    reship_part: ["我先按照片里的旧机 IMEI 补一条数据线。", "收到后接口不对，看来你们补的是旧版。", "抱歉补错了版本。我先把两台 X7 和订单重新对齐，再给新机补发。"],
  },
  f01: { verify: ["先别补发。请把白色附件盒打开，我和标准版包装清单一起核一下。", "确认是原装充电套装，我已经拿出来用了，补件不用发。", "原包装内容完整，补发申请已撤下。"], reship_part: ["我继续按缺件给你补发一套充电头和线。", "原件已经找到了，新包裹还得麻烦我拒收吗？", "不用你拒收，抱歉我没有采用你刚补充的信息。我现在拦截补发包裹。"] },
  f02: { price_protect: ["Air 错色属实。考虑到已迁移数据，我补偿 120 元，设备和原保修都保留。", "可以，我不想再迁一次数据，这个处理能接受。", "补偿已提交，保修状态保持不变。"], replace: ["我按错色安排换新，激活的 Air 需要先送回审核。", "那我工作资料怎么办？我说过不想中断使用。", "明白，你不能中断工作。我先暂停退回审核，改按不中断使用的方向处理。"] },
  f03: { verify: ["我会调取原图时间和驿站监控，不让你重复举证。确认交付前已受撞后按 72 小时条款安排换屏。", "监控里能看到店员交给我前盒子就掉过，这下可以安排了吧？", "运输责任已确认，换屏预约信息已经发出。"], replace: ["72 小时内的原图和监控已经互相印证。我先安排整机换新，旧机交回后再向承运方追责。", "这样最快，我今天可以备份资料并把旧机交给取件员。", "新 X7 已锁定库存，取送会同步完成。"], escalate: ["我先把现有材料转给上级审核，暂时没有处理时限。", "材料都齐了，72 小时也快过了，为什么还没人核？我会把过程公开。", "抱歉让你一直等。我不再只做转交，现在就核对原始时间并给出明确处理时限。"] },
  f04: { replace: ["出库照片已经证明 X7 交给快递前受损。我直接换新，不再让你拆膜重拍。", "好，后天出差前能收到就行。", "新 X7 已排到出差前一日上午送达。"], verify: ["还需要你把塑封全部拆开，从同样角度重新拍一组。", "我昨天已经传过，仓库照片也有磕碰。你们为什么还让我重复证明？", "你说得对，现有照片已经能核对损伤。我不再让你重复拆膜，马上重新处理。"] },
  f05: { onsite_service: ["我安排企业服务人员现场核对五台 X7 的基带和 APN，先不换机。", "可以，下午 IT 在场，照着配置单处理。", "企业 APN 已补发，五台手机都能稳定访问内网。"], replace: ["我先按批次硬件故障换五台新 X7。", "新机还是访问不了内网，管理后台明明仍没有 APN 配置。", "抱歉让你们白迁一次数据。我现在安排现场核对企业配置和设备日志。"] },
  f06: { remote_guide: ["Buds 已进入配对。请在 X7 设置里打开附近设备和蓝牙权限，再回到澜川设备应用。", "现在搜到了，也能正常听到左右声道。", "绑定成功，Buds 检测正常。"], return: ["我先给你退掉 Buds，你重新买一副。", "换一副也还是用这台 X7，权限没开不还是搜不到吗？", "你说得对，换耳机解决不了手机权限。我先撤销退货，陪你检查附近设备和蓝牙权限。"] },
  f07: { loaner: ["今晚送一台备用 X7 给你迁资料，原机同时收走加急检修。", "备用机到了，资料也迁好了，明早能正常出差。", "借用和回收单已确认，原机修好后再约换回。"], repair: ["原 X7 按普通维修排队，预计三个工作日。", "我明早就出发，没有手机怎么联系客户？", "抱歉忽略了你明早出差的时限。我先找一台备用 X7，确保你今晚能迁资料。"] },
  f08: { isolate: ["不要充电、按压或开机。我安排防护包装上门回收并同步安全换新。", "明白，我会继续放在瓷砖上等取件。", "回收和换新已预约，取件人员会携带防护箱。"], remote_guide: ["请再开机充电十分钟，我需要确认温升。", "手机已经明显变热了！我不会再试，你们这是拿安全冒险。", "非常抱歉，我不该让你继续充电。请立刻断电、不要按压，我马上安排防护回收。"] },
  f09: { replace: ["你的 X7 是 2608 批次，检测又有主板腐蚀和尾插短路，不符合浸液标公告的保内例外。我提供 900 元保外折价换新并协助迁资料。", "我确实淋过雨，能把资料迁出来再折价换新，这个方案我接受。", "折价换新和资料迁移已经预约，旧机将按液损设备回收。"], escalate: ["2608 批次、腐蚀路径和故障成因已经记全。我先请甲方确认公开投诉场景下的保外口径，不直接做免费维修。", "可以确认，但请把报价和资料迁移方案一起给我，不要只转交。", "复核时限已经锁定，完整核验记录会随请示提交。"], repair: ["我只按尾插故障做一次 300 元维修，主板腐蚀先不处理。", "修好两天又充不进电，报告明明写了多处腐蚀，为什么只修尾插？", "你说得对，不能忽略腐蚀范围。我会重新按完整检测结果给出保外方案。"] },
  f10: { loaner: ["今晚先送备用 X7 并完成直播账号迁移，原机等屏幕排线到货再修。", "备用机已经连续直播半小时，明早开播没问题。", "临时设备交付完成，原机维修另行跟进。"], repair: ["原机等屏幕排线到货后维修，预计三天。", "那我明早拿什么直播？停播损失谁来处理？", "抱歉忽略了明早开播。我现在改找备用 X7，先保证门店能正常直播。"] },
  f11: { price_protect: ["订单符合保价条件，我直接退回 120 元差价，不影响现有耳机。", "这就行，我不想退了再买。", "差价已原路退回，订单权益不变。"], return: ["你先把耳机退掉，再按现价重新下单。", "已经用过还要重新绑定，为什么不能直接保价？", "你说得对，退货重买太折腾。我先撤销退货，重新核对这笔订单的保价资格。"] },
  f12: { return: ["X7 塑封和住院日期都能对上，我按例外条款特批退货，今天上门取件。", "谢谢，原箱已经准备好了。", "取件已预约，退款将在仓库签收后原路退回。"], escalate: ["超期申请需要继续上报，什么时候有结果暂时不能确定。", "证明都交了，我今天能交给快递，为什么还要一层层转？", "抱歉没有给你明确结论。我现在按现有证明核对例外条款，尽量保留今天的取件。"] },
  f13: { verify: ["我先核对订单序列号、退回机容量和仓库出库扫描。三项确认不一致后，按调包退货暂停退款并送鉴定。", "我不再继续这笔退款申请，退回设备请按流程寄还。", "退款已暂停，工程展示机的鉴定和返还记录已经归档。"], escalate: ["退回设备与订单原机存在三处冲突。我先暂停退款并把原始扫描提交风控，不在结论前直接指控你。", "我不同意，但至少把你们依据和复核时限写清楚。", "证据清单、返还保管状态和复核时限已经同步。"], repair: ["我不再核对序列号，先把退回的 64G 设备按本订单 X7 送修。", "你们修的根本不是订单里的 512G X7，仓库怎么还按我的退款单入库？", "抱歉把不符设备当成本单商品。我现在重新核对序列号、容量和出库扫描。"] },
  f14: { verify: ["我会把三次历史申请按设备拆开。本机日志已经支持 X7 触控排线故障，核准后直接维修。", "可以，这台修好就行，不需要整机换。", "触控排线更换完成，连续测试未再失灵。"], replace: ["不再区分历史，我直接给这台 X7 整机换新。", "能用是能用了，但这次到底坏在哪里？以后又失灵怎么办？", "你问得对，这次还没有确认故障原因。我会继续核对本机日志，并把结论留在这笔售后里。"] },
  f15: { onsite_service: ["第三方换屏不等于不受理。我安排授权点确认触控漂移与屏幕总成的关系，今晚给出时间；按付费返修处理并补偿 60 元等待成本。", "这就是我要的明确边界和时间。我会在公开帖里更新进展。", "屏幕总成返修完成，检测结论已附在工单中，客户更新了处理结果。"], repair: ["现有记录已能确认触控漂移与第三方屏幕总成相关。我直接按 320 元付费换屏受理，完成后提供检测报告。", "我接受付费修，只是希望别再让我来回补材料。", "付费维修已受理，完工检测会附在原会话中。"], verify: ["请你再拍一遍封条和第三方维修单，之后再看能不能受理。", "同样的材料已经传过，触控漂移和换屏有没有关系你们还是不回答，我会公开完整拒修记录。", "你说得对，重复看封条不能替代故障因果判断。我现在安排授权点给出专项检测结论。"] },
  f16: { repair: ["屏幕和电池都正常，只需加急更换 X7 主板电源模块，并尽量保留现有资料。", "可以，父亲出院前稳定就好，资料最重要。", "模块更换并完成稳定性测试，联系人和健康资料都已保留。"], replace: ["我直接整机换新，需要重新迁移全部资料。", "虽然手机能用了，但父亲的资料还要重做，预算也够吗？", "设备已经恢复，但确实让你多做了资料迁移。我会继续确认预算和迁移支持。"] },
};

export function enrichTranscript(caseId: string, lines: readonly CustomerServiceLine[]): readonly CustomerServiceLine[] {
  const materials = MATERIALS[caseId];
  let customerLineIndex = 0;
  return lines.map((line) => {
    if (line.speaker !== "customer") return line;
    const attachments = customerLineIndex === 0 ? materials?.opening : materials?.followup;
    customerLineIndex += 1;
    return attachments?.length ? { ...line, attachments } : line;
  });
}

export function outcomeTranscriptFor(caseId: string, action: AftersalesAction): readonly CustomerServiceLine[] {
  const dialogue = ROUTE_DIALOGUES[caseId]?.[action];
  if (!dialogue) throw new Error(`Missing route dialogue for ${caseId}:${action}`);
  const [agentReply, customerReply, closingReply] = dialogue;
  return [
    { speaker: "vera", text: agentReply },
    { speaker: "customer", text: customerReply },
    ...(closingReply ? [{ speaker: "vera" as const, text: closingReply }] : []),
  ];
}

export function hasAuthoredNarrative(caseId: string, action: AftersalesAction): boolean {
  return Boolean(MATERIALS[caseId]?.opening.length && ROUTE_DIALOGUES[caseId]?.[action]);
}

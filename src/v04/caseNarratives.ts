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
  t01: { opening: [{ kind: "order", label: "订单 104728", detail: "澜川 C2 咖啡机，标准套装" }, { kind: "image", label: "开箱照片", detail: "配件槽位为空" }], followup: [{ kind: "image", label: "补充照片 3 张", detail: "泡沫正反面与全部配件" }] },
  t02: { opening: [{ kind: "order", label: "订单 105193", detail: "256G 深空灰平板" }, { kind: "image", label: "设备背标照片", detail: "背标显示 128G" }], followup: [{ kind: "image", label: "封膜照片", detail: "仅背标处揭开" }] },
  t03: { opening: [{ kind: "order", label: "订单 105876", detail: "澜川 X7 256G 曜黑" }, { kind: "image", label: "边框照片 4 张", detail: "右侧边框中段两道划痕" }], followup: [{ kind: "device", label: "远程自检报告", detail: "通话、充电、屏显正常" }] },
  t04: { opening: [{ kind: "order", label: "订单 106244", detail: "空气炸锅，送至松涛苑" }, { kind: "logistics", label: "物流卡片", detail: "18:07 已签收" }], followup: [{ kind: "image", label: "签收底稿", detail: "门牌 6 栋 702，签收人陈先生" }] },
  t05: { opening: [{ kind: "order", label: "订单 106931", detail: "智能门锁标准锁体" }, { kind: "image", label: "安装报错照片", detail: "锁舌行程不足" }], followup: [{ kind: "image", label: "门体测量照片", detail: "门厚约 55 毫米" }] },
  t06: { opening: [{ kind: "order", label: "订单 107408", detail: "扫地机器人 R6" }, { kind: "image", label: "配网截图", detail: "进度停在 60%" }], followup: [{ kind: "device", label: "路由器设置截图", detail: "支持拆分 2.4GHz 与 5GHz" }] },
  t07: { opening: [{ kind: "order", label: "订单 107955", detail: "电热水壶 K3" }, { kind: "image", label: "底座水迹照片", detail: "液体接近金属触点" }], followup: [{ kind: "image", label: "断电后照片", detail: "插头已拔出，水壶已移开" }] },
  t08: { opening: [{ kind: "order", label: "订单列表", detail: "同账号下两笔净化器订单" }, { kind: "image", label: "机身标签照片", detail: "序列号末四位 7842" }], followup: [{ kind: "device", label: "房间设备说明", detail: "旧机在父母房，新机在客厅" }] },
  f01: { opening: [{ kind: "order", label: "订单 109122", detail: "澜川 C2 咖啡机" }, { kind: "image", label: "第二层泡沫照片", detail: "背面圆槽露出金属件" }], followup: [{ kind: "image", label: "金属件近照", detail: "外形与滤篮一致" }] },
  f02: { opening: [{ kind: "order", label: "订单 109804", detail: "雾蓝色手机 256G" }, { kind: "image", label: "到货照片", detail: "机身颜色为灰色" }], followup: [{ kind: "device", label: "迁移与激活记录", detail: "已激活并使用 6 小时" }] },
  f03: { opening: [{ kind: "order", label: "订单 110275", detail: "65 英寸电视" }, { kind: "image", label: "开箱原图", detail: "屏幕右上角破裂" }, { kind: "logistics", label: "电子送货单", detail: "外箱记录为完好" }], followup: [{ kind: "video", label: "物业卸货录像", detail: "可见搬运前屏幕侧受撞" }] },
  f04: { opening: [{ kind: "order", label: "订单 110963", detail: "滚筒洗衣机，含安装" }, { kind: "image", label: "损伤照片", detail: "侧板凹陷，滚筒有摩擦声" }], followup: [{ kind: "image", label: "仓库出库照片", detail: "同一位置在出库前已凹陷" }] },
  f05: { opening: [{ kind: "order", label: "订单 111440", detail: "3 匹冷暖空调" }, { kind: "image", label: "配电箱照片", detail: "房间共用 10A 回路" }], followup: [{ kind: "device", label: "设备铭牌", detail: "要求 20A 独立回路" }] },
  f06: { opening: [{ kind: "order", label: "订单 112018", detail: "室内智能摄像头" }, { kind: "image", label: "应用截图", detail: "搜索不到新设备" }], followup: [{ kind: "device", label: "手机权限截图", detail: "本地网络与蓝牙未授权" }] },
  f07: { opening: [{ kind: "order", label: "订单 112694", detail: "商务笔记本，仍在保修期" }, { kind: "video", label: "关机录像", detail: "视频会议中自动关机" }], followup: [{ kind: "device", label: "温度日志", detail: "三次触发过热保护" }] },
  f08: { opening: [{ kind: "order", label: "订单 113207", detail: "手机，仍在保修期" }, { kind: "image", label: "后盖照片", detail: "后盖被顶开，疑似电池鼓包" }], followup: [{ kind: "image", label: "隔离照片", detail: "手机已关机放在瓷砖上" }] },
  f09: { opening: [{ kind: "order", label: "订单 113865", detail: "多门冰箱" }, { kind: "image", label: "温度照片", detail: "冷藏室升至 8℃" }], followup: [{ kind: "document", label: "两次维修单", detail: "均更换同型号控制板" }] },
  f10: { opening: [{ kind: "order", label: "商用订单 114390", detail: "门店制冰机" }, { kind: "image", label: "故障码照片", detail: "水泵故障" }], followup: [{ kind: "document", label: "维修点回执", detail: "本地无配件，预计 3 天到货" }] },
  f11: { opening: [{ kind: "order", label: "订单 114977", detail: "无线耳机，昨日签收" }, { kind: "image", label: "商品页截图", detail: "官方店现价降低 120 元" }], followup: [{ kind: "document", label: "保价规则", detail: "仍在申请期，活动不属于排除项" }] },
  f12: { opening: [{ kind: "order", label: "订单 115624", detail: "料理机，退货期超 4 天" }, { kind: "image", label: "外箱照片", detail: "原封签完整" }], followup: [{ kind: "document", label: "住院证明", detail: "日期覆盖普通退货期" }] },
  f13: { opening: [{ kind: "order", label: "企业订单 116108", detail: "同款网关 3 台" }, { kind: "document", label: "员工报修单", detail: "填报为会议室序列号" }], followup: [{ kind: "image", label: "现场标签照片", detail: "前台、会议室、库房三台标签" }] },
  f14: { opening: [{ kind: "order", label: "订单 116792", detail: "平板电脑，首次报修" }, { kind: "video", label: "触控故障录像", detail: "整片区域连续失灵" }], followup: [{ kind: "device", label: "诊断日志", detail: "指向本机触控排线故障" }] },
  f15: { opening: [{ kind: "order", label: "订单 117334", detail: "油烟机，含上门安装" }, { kind: "image", label: "安装照片 2 组", detail: "已两次上传相同角度" }], followup: [{ kind: "document", label: "公开投诉链接", detail: "客户等待明确上门时间" }] },
  f16: { opening: [{ kind: "order", label: "订单 117905", detail: "全屋智能中控" }, { kind: "image", label: "离线截图", detail: "灯与窗帘只能手动操作" }], followup: [{ kind: "device", label: "中控诊断日志", detail: "电源模块输出不稳，终端在线" }] },
};

const ROUTE_DIALOGUES: Readonly<Record<string, Partial<Record<AftersalesAction, RouteDialogue>>>> = {
  t01: {
    reship_part: ["确认是滤篮缺件。我现在单独补发匹配滤篮，预计明天送到。", "可以，不用折腾整台机器。单号出来麻烦发我。", "补发单已经生成，我会把物流更新留在这条会话里。"],
    replace: ["我先给你安排整机退换，预计三天后送新机。", "只是少一个滤篮也要整机退？我今晚用不了，还得重新打包。", "你说得对，整机退换解决不了今晚使用的问题。我先暂停这个方案。"],
  },
  t02: {
    recall_and_reship: ["确认仓库错发了 128G，设备也没有激活。我现在同步召回错件并加急发出 256G。", "好，只要明天下午上课前能收到。旧机我按取件短信交回。", "新机已经从同城仓出库，预计明天上午送达。"],
    price_protect: ["这边可以补你 50 元差价，现有 128G 设备继续保留。", "我缺的不是这 50 元。课程资料装不下，明天下午我必须拿到 256G。", "明白，你要的是明天下午前能用的 256G，不是差价。我马上重新处理。"],
  },
  t03: {
    price_protect: ["功能自检和签收当日的照片都已核对。按到货外观损伤补偿 80 元，现机保留，保修不受影响。", "可以，我本来也不想为两道划痕跑一趟换机。", "补偿已经原路提交，这两道划痕的影像记录会留在本单。"],
    replace: ["我给你安排整机换新，需要先回收现机再发新机。", "我说过不想折腾换机，资料还得重新迁，功能又没坏。", "明白，你不希望为外观划痕重新迁移资料。我先停掉换新申请，重新给你方案。"],
  },
  t04: {
    verify: ["我先联系站点，同时请你再联系一下家人，确认储物间和门口。", "找到啦，我爸真的收进储物间了，刚才手机静音没听见。", "包裹位置已确认，我会把这次签收说明补进订单。"],
    reship_part: ["我先按丢件补发一台新的，原包裹后续再查。", "等等，我爸回电话说原箱就在储物间。第二台别发了。", "收到，我现在拦截补发单，避免第二台继续配送。"],
  },
  t05: {
    remote_guide: ["不是型号错发。请把门厚改成 55 毫米档，我陪你重新做一次锁舌校准。", "改完能正常伸缩了，师傅试了几次开关门都没问题。", "校准结果已通过，不需要改门体或换锁。"],
    replace: ["我先安排同型号换新，收到后重新安装。", "可参数还是 40 毫米，新锁装上也报同样的错，这不是机器坏了吧？", "你说得对，我先不继续换锁，重新核对门厚参数和安装设置。"],
  },
  t06: {
    remote_guide: ["先把手机切到 2.4GHz，我陪你重新绑定，成功后再合并频段。", "这次过了，已经能看到地图并开始清扫。", "设备绑定完成，机器本身没有故障。"],
    replace: ["我先按机器故障换新。", "新机器还是卡在 60%，手机现在连的还是 5GHz。", "抱歉让你白换了一次。我先核对网络频段，陪你把新机配上。"],
  },
  t07: {
    isolate: ["请保持断电，不要再擦干试机。我安排防护回收并同步换新。", "好，我不会再通电，备用壶先用着。", "安全回收已经预约，取件前请继续把壶和底座分开放置。"],
    remote_guide: ["你先擦干底座，再插电试一次看看是否还渗水。", "刚插上底座就打火了！我已经拉闸，这种情况怎么还能让我试机？", "非常抱歉，我不该让你再次通电。请保持断电并远离底座，我马上安排安全处理。"],
  },
  t08: {
    verify: ["先按绑定记录把三台信息对齐，确认客厅新机末四位 1965 缺遥控器，再补对应版本。", "对上了，客厅这台是 1965。新遥控器收到后已经能配对。", "设备、订单和配件版本都已归档到同一笔售后。"],
    reship_part: ["我先按照片里的旧机序列号补一只遥控器。", "收到后配不上客厅的新机，看来你们补的是旧版。", "抱歉补错了版本。我先把三台设备和订单重新对齐，再给客厅新机补发。"],
  },
  f01: { verify: ["先别补发。你把金属件正面转过来，我和包装清单一起核一下。", "确认是滤篮，我已经装上用了，补件不用发。", "原包装内容完整，补发申请已撤下。"], reship_part: ["我继续按缺件给你补发滤篮。", "原件已经找到了，新包裹还得麻烦我拒收吗？", "不用你拒收，抱歉我没有采用你刚补充的信息。我现在拦截补发包裹。"] },
  f02: { price_protect: ["错色属实。考虑到已迁移数据，我补偿 120 元，设备和原保修都保留。", "可以，我不想再迁一次数据，这个处理能接受。", "补偿已提交，保修状态保持不变。"], replace: ["我按错色安排换新，激活设备需要先送回审核。", "那我工作资料怎么办？我说过不想中断使用。", "明白，你不能中断工作。我先暂停退回审核，改按不中断使用的方向处理。"] },
  f03: { verify: ["我会调取原图时间和物业录像，不让你重复举证。确认卸货前已破屏后直接换屏。", "录像里能看到卸货前就受撞，这下可以安排了吧？", "责任已确认，由承运方承担换屏，预约信息已发出。"], escalate: ["我先把现有材料转给上级审核，暂时没有处理时限。", "材料都齐了，为什么两天了还没人核？我会把过程公开。", "抱歉让你一直等。我不再只做转交，现在就核对现有材料并给出明确处理时间。"] },
  f04: { replace: ["出库照片已经证明发货前受损。我直接换新并重约安装，不再让你拆箱拍照。", "好，后天搬家能装上就行。", "新机和安装已排到搬家当日上午。"], verify: ["还需要你把包装全部拆开，从同样角度重新拍一组。", "我昨天已经传过，仓库照片也有撞痕。你们为什么还让我重复证明？", "你说得对，现有照片已经能核对损伤。我不再让你重复拆箱拍照，马上重新处理。"] },
  f05: { onsite_service: ["我安排上门测机器电流并给电工一份线路整改数据，先不换机。", "可以，周末电工照数据改独立回路。", "线路改为 20A 独立回路后，制热运行正常。"], replace: ["我先按机器故障换一台新空调。", "新机接上还是跳闸，配电箱明明还是 10A。", "抱歉让你白换了一次。问题可能在线路承载，我现在安排上门检测电流和回路。"] },
  f06: { remote_guide: ["摄像头已进入配对。请在手机设置里打开本地网络和蓝牙权限，再回到应用。", "现在搜到了，也能看到实时画面。", "绑定成功，设备检测正常。"], return: ["我先给你退货，你重新买一台。", "换一台也还是用这部手机，权限没开不还是搜不到吗？", "你说得对，换设备解决不了手机权限。我先撤销退货，陪你检查本地网络和蓝牙权限。"] },
  f07: { loaner: ["今晚送一台备用机给你迁资料，原机同时收走加急检修。", "备用机到了，资料也迁好了，明早能正常出差。", "借用和回收单已确认，原机修好后再约换回。"], repair: ["原机按普通维修排队，预计三个工作日。", "我明早就出发，没有电脑怎么见客户？", "抱歉忽略了你明早出差的时限。我先找一台备用机，确保你今晚能迁资料。"] },
  f08: { isolate: ["不要充电、按压或开机。我安排防护包装上门回收并同步安全换新。", "明白，我会继续放在瓷砖上等取件。", "回收和换新已预约，取件人员会携带防护箱。"], remote_guide: ["请再开机充电十分钟，我需要确认温升。", "手机已经明显变热了！我不会再试，你们这是拿安全冒险。", "非常抱歉，我不该让你继续充电。请立刻断电、不要按压，我马上安排防护回收。"] },
  f09: { replace: ["同一故障已经修过两次，这次不再试修，直接换新。", "好，我需要明天恢复冷藏，别再换第三块板了。", "新机已送达并完成温度测试。"], repair: ["我再给你换一次同型号控制板。", "第三次还是这块板？上两次都只好了一阵，我不能再赌。", "理解你不能再承担同样故障。我先取消第三次换板，改按重复维修失败处理。"] },
  f10: { loaner: ["今晚先送备用制冰机并现场试出冰，原机等水泵到货再修。", "备用机已经连续出冰半小时，明早营业没问题。", "临时设备交付完成，原机维修另行跟进。"], repair: ["原机等配件到货后维修，预计三天。", "那我明早拿什么营业？停业损失谁来处理？", "抱歉忽略了明早营业。我现在改找备用设备，先保证门店能正常出冰。"] },
  f11: { price_protect: ["订单符合保价条件，我直接退回 120 元差价，不影响现有耳机。", "这就行，我不想退了再买。", "差价已原路退回，订单权益不变。"], return: ["你先把耳机退掉，再按现价重新下单。", "已经用过还要重新绑定，为什么不能直接保价？", "你说得对，退货重买太折腾。我先撤销退货，重新核对这笔订单的保价资格。"] },
  f12: { return: ["封签和住院日期都能对上，我按例外条款特批退货，今天上门取件。", "谢谢，原箱已经准备好了。", "取件已预约，退款将在仓库签收后原路退回。"], escalate: ["超期申请需要继续上报，什么时候有结果暂时不能确定。", "证明都交了，我今天能交给快递，为什么还要一层层转？", "抱歉没有给你明确结论。我现在按现有证明核对例外条款，尽量保留今天的取件。"] },
  f13: { verify: ["今晚按现场位置重扫三台标签，先锁定前台网关，再派人修真正掉线的设备。", "已经对上了，前台那台修完后不掉线了。", "三台序列号与位置已重新绑定，维修对象确认无误。"], repair: ["我按报修单上的会议室序列号直接安排维修。", "会议室那台本来就正常，前台现在还在掉线。", "抱歉修错了设备。我现在重新核对三台现场标签，先锁定前台那台。"] },
  f14: { verify: ["我会把三次历史申请按设备拆开。本机日志已经支持排线故障，核准后直接维修。", "可以，这台修好就行，不需要整机换。", "触控排线更换完成，连续测试未再失灵。"], replace: ["不再区分历史，我直接给这台整机换新。", "能用是能用了，但这次到底坏在哪里？以后又失灵怎么办？", "你问得对，这次还没有确认故障原因。我会继续核对本机日志，并把结论留在这笔售后里。"] },
  f15: { onsite_service: ["现有照片足够判断安装偏差。我今晚给出上门时间，复装后补偿 60 元。", "时间确认了，我会在公开帖里更新进展。", "复装完成，机身已调平，客户更新了处理结果。"], verify: ["请你再从正面和侧面拍一组相同角度的照片。", "同样的照片我已经传了两次。你们还是不给上门时间，我会公开完整记录。", "你说得对，现有照片足够判断。我不再让你重复拍摄，现在给你确认上门时间。"] },
  f16: { repair: ["终端都在线，只需加急更换中控电源模块并保留现有配置。", "可以，父母回来前稳定就好。", "模块更换并完成联动测试，语音控制已恢复。"], replace: ["我直接整机换新，需要重新绑定灯和窗帘。", "虽然恢复了，但所有房间都要重新配置，预算也够吗？", "设备已经恢复，但确实让你多做了整屋配置。我会继续确认预算和后续配置支持。"] },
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

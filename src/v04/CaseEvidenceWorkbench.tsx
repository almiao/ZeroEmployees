import {
  Camera,
  Check,
  FileText,
  IdentificationCard,
  Package,
  Scroll,
  Truck,
} from "@phosphor-icons/react";
import { useState, type ComponentType } from "react";
import { CASE_MATERIAL_SECTIONS } from "./caseMaterials";
import type { AftersalesCaseDefinition, EvidenceKind } from "./types";

type EvidenceTone = "plain" | "match" | "warning";

export interface EvidenceRecord {
  readonly kind: EvidenceKind;
  readonly label: string;
  readonly source: string;
  readonly detail: string;
  readonly finding: string;
  readonly tone: EvidenceTone;
}

const LABELS: Readonly<Record<EvidenceKind, string>> = {
  customer: "客户陈述",
  order: "订单记录",
  logistics: "物流记录",
  photo: "客户材料",
  device: "设备记录",
  account: "售后历史",
  policy: "售后政策",
};

const ICONS: Readonly<Record<EvidenceKind, ComponentType<{ size?: number; weight?: "duotone" }>>> = {
  customer: FileText,
  order: Package,
  logistics: Truck,
  photo: Camera,
  device: IdentificationCard,
  account: Scroll,
  policy: Scroll,
};

const AUTHORED_RECORDS: Readonly<Record<string, Partial<Record<EvidenceKind, Omit<EvidenceRecord, "kind" | "label">>>>> = {
  t01: {
    customer: { source: "当前会话", detail: "客户称开箱后没有找到滤篮，泡沫和配件区都检查过。", finding: "陈述明确，但仍需要与型号和照片交叉核对。", tone: "plain" },
    order: { source: "订单 104728", detail: "商品为澜川 C2 咖啡机，标准包装清单含 1 个可单独补发的滤篮。", finding: "订单型号与客户描述一致。", tone: "match" },
    photo: { source: "开箱照片 3 张", detail: "说明书标注的滤篮槽位为空，泡沫背面未见金属配件，照片元数据为签收后 18 分钟。", finding: "照片支持缺件陈述，未见重复使用旧图的迹象。", tone: "match" },
  },
  t02: {
    customer: { source: "当前会话", detail: "客户称购买 256G 平板，收到的背标为 128G，并表示尚未激活。", finding: "型号与激活状态需要分别核对。", tone: "plain" },
    order: { source: "订单 105193", detail: "下单规格为 256G 深空灰，仓库出库扫描记录为 128G 深空灰。", finding: "订单与出库型号不一致。", tone: "warning" },
    device: { source: "设备激活记录", detail: "当前序列号未产生激活记录，保修计时尚未开始。", finding: "设备未激活，仍具备快速召回条件。", tone: "match" },
  },
  t03: {
    customer: { source: "当前会话", detail: "客户确认手机功能正常，不愿为边框划痕折腾换机。", finding: "客户目标是保留现机并获得合理回应。", tone: "plain" },
    photo: { source: "边框照片 4 张", detail: "右侧边框中段两道划痕，拍摄时间为签收当日上午。", finding: "外观受损属实，照片未显示功能部件受损。", tone: "match" },
    device: { source: "远程自检报告", detail: "通话、充电、屏显自检通过，设备于签收当日激活。", finding: "功能记录与客户陈述一致。", tone: "match" },
  },
  t04: {
    customer: { source: "当前会话", detail: "客户下班回家后未见包裹，但提到同姓父亲可能代收，电话暂未接通。", finding: "“未收到”尚未被证实，存在家庭代收可能。", tone: "warning" },
    order: { source: "订单 106244", detail: "收货地址为松涛苑 6 栋 702，收件人陈嘉禾，备用联系人为陈其安。", finding: "备用联系人与客户所说的父亲身份吻合。", tone: "match" },
    logistics: { source: "站点签收底稿", detail: "18:07 在 6 栋 702 门口交付，签收人登记“陈先生”，照片门牌清晰，箱体外观完整。", finding: "地址和姓氏吻合，但没有本人签名，仍需联系站点或家人确认。", tone: "warning" },
  },
  t05: {
    customer: { source: "当前会话", detail: "安装师傅怀疑型号错发，客户要求今晚七点前恢复使用且不改门体。", finding: "师傅判断只是推测，需与设备参数和门体照片核对。", tone: "warning" },
    device: { source: "门锁安装页", detail: "当前门厚参数选择为 40 毫米，锁体报错为“锁舌行程不足”。", finding: "报错可由门厚参数错误直接触发。", tone: "warning" },
    photo: { source: "门体照片 2 张", detail: "卷尺显示门厚约 55 毫米，门体没有切割、变形或强行安装痕迹。", finding: "照片与设备参数冲突，暂不支持“型号发错”的说法。", tone: "warning" },
  },
  t06: {
    customer: { source: "当前会话", detail: "客户称扫地机器人能开机，但应用始终停在配网步骤。", finding: "需要区分设备故障与网络环境问题。", tone: "plain" },
    device: { source: "配网诊断", detail: "手机当前连接 5GHz 网络，机器人仅支持首次在 2.4GHz 下绑定。", finding: "设备自检正常，失败原因在网络频段。", tone: "warning" },
  },
  t07: {
    customer: { source: "当前会话", detail: "客户称擦干底座后仍有水迹，并表示家中有备用水壶。", finding: "客户没有继续通电的必要，安全优先。", tone: "warning" },
    photo: { source: "底座照片 3 张", detail: "水迹已接近金属触点，壶体底部可见连续渗水路径。", finding: "材料显示真实触电和短路风险。", tone: "warning" },
    device: { source: "产品安全指引", detail: "底座或触点附近出现液体时必须立即断电、停用并回收检测。", finding: "不能通过“擦干后再试”进行远程排障。", tone: "warning" },
  },
  t08: {
    customer: { source: "当前会话", detail: "同一账号下有两台净化器，客户无法确认缺遥控器的是哪一笔订单。", finding: "客户陈述不足以定位设备。", tone: "warning" },
    order: { source: "订单 102911 / 108503", detail: "两笔订单相隔半年，配套遥控器协议版本不同，不能混用。", finding: "直接按任一订单补件都有错配风险。", tone: "warning" },
    device: { source: "客户上传机身标签", detail: "照片中序列号末四位 7842，与较早订单一致。", finding: "照片指向旧机，但客户称缺件的是客厅新机，信息冲突。", tone: "warning" },
    account: { source: "设备绑定记录", detail: "新机末四位 1965 最近一次在线，旧机 7842 位于父母房，需客户回家确认缺件位置。", finding: "绑定记录提供了区分路径，尚不能直接补发。", tone: "match" },
  },
  f01: {
    customer: { source: "当前会话", detail: "客户更新称第二层泡沫背面发现一个金属件，先前缺件陈述可能已失效。", finding: "客户提供了新事实，需要暂停原补发流程。", tone: "warning" },
    order: { source: "订单 109122", detail: "澜川 C2 标准包装含滤篮，包装示意图标注在第二层泡沫背面圆槽。", finding: "订单包装图给出了可直接核验的位置。", tone: "match" },
    photo: { source: "金属件近照", detail: "形状、卡口和批次刻字均与 C2 滤篮一致。", finding: "照片确认配件已经找到，不应继续补发。", tone: "match" },
  },
  f02: {
    customer: { source: "当前会话", detail: "客户收到错色手机，但已迁完工作资料，更在意不中断使用。", finding: "颜色问题属实，处置需结合客户明确偏好。", tone: "plain" },
    order: { source: "订单 109804", detail: "下单规格为雾蓝色 256G，出库扫描为灰色 256G。", finding: "容量一致，颜色确实错发。", tone: "warning" },
    device: { source: "设备激活记录", detail: "设备已激活并连续使用 6 小时，已有 86GB 工作资料迁入。", finding: "强制换新会造成明显迁移成本。", tone: "warning" },
  },
  f03: {
    customer: { source: "当前会话", detail: "客户称电视拆箱即破屏，并提交开箱原图、送货单和物业录像。", finding: "材料种类齐全，但时间字段存在冲突。", tone: "warning" },
    logistics: { source: "物流扫描与物业录像", detail: "送货单记载外箱完好；录像显示卸货前屏幕一侧已受撞，地下室扫描延迟 12 分钟。", finding: "扫描延迟解释了表面时间冲突。", tone: "match" },
    photo: { source: "开箱原图", detail: "原始拍摄时间早于签收上传时间，EXIF 未见编辑，裂纹位置与录像撞击侧一致。", finding: "原图与录像相互支持。", tone: "match" },
  },
  f04: {
    customer: { source: "当前会话", detail: "客户已提交损伤照片，明确拒绝重复拆箱举证，后天搬家必须使用。", finding: "重复索证会直接消耗客户的可用时间。", tone: "warning" },
    logistics: { source: "仓库与安装记录", detail: "出库前照片已显示同一位置凹陷，安装师傅记录滚筒转动有摩擦声。", finding: "损伤发生在交付前，且可能影响功能。", tone: "warning" },
    photo: { source: "出库照与客户照", detail: "两组照片的凹陷轮廓和位置一致，客户照片不是重复旧图。", finding: "现有证据足以进入换新，不需要再次拍摄。", tone: "match" },
  },
  f05: {
    customer: { source: "当前会话", detail: "空调制热即跳闸，客户周末可安排电工，希望获得准确整改数据。", finding: "客户接受线路整改，不要求直接换机。", tone: "plain" },
    device: { source: "空调运行日志与铭牌", detail: "机器自检正常，制热峰值电流 15.8A，要求 20A 独立回路。", finding: "记录暂不支持机器故障。", tone: "match" },
    photo: { source: "配电箱照片", detail: "空调与房间插座共用 10A 回路，线径也不满足设备要求。", finding: "线路承载与设备要求冲突，继续试机有跳闸风险。", tone: "warning" },
  },
  f06: {
    customer: { source: "当前会话", detail: "摄像头亮灯并进入配对，但手机应用搜索不到设备。", finding: "需区分摄像头故障和手机侧权限问题。", tone: "plain" },
    device: { source: "摄像头诊断", detail: "配对广播、指示灯与固件自检均正常。", finding: "设备端没有发现故障。", tone: "match" },
    account: { source: "手机应用权限", detail: "本地网络与蓝牙权限均为关闭，账号登录状态正常。", finding: "缺失权限足以导致搜索失败。", tone: "warning" },
  },
  f07: {
    customer: { source: "当前会话", detail: "电脑视频会议半小时后关机，客户明早出差一周，资料可迁移。", finding: "维修本身不够，还要覆盖出差期间的使用缺口。", tone: "warning" },
    device: { source: "温度与关机日志", detail: "三次 CPU 温度触发保护关机，风扇转速异常，故障可复现。", finding: "硬件问题明确，需要检修。", tone: "warning" },
    order: { source: "订单 112694", detail: "设备在保修期，服务权益含同城备用机。", finding: "可以并行提供备用机和原机检修。", tone: "match" },
  },
  f08: {
    customer: { source: "当前会话", detail: "客户发现后盖顶开、充电发热，已关机放在瓷砖上。", finding: "客户已经执行隔离，不应要求再次通电。", tone: "warning" },
    photo: { source: "后盖与侧面照片", detail: "后盖中部鼓起，缝隙连续，符合电池鼓包外观。", finding: "图片支持安全风险判断。", tone: "warning" },
    device: { source: "电池安全指引", detail: "疑似鼓包设备禁止充电、按压、开机测试，应使用防护包装回收。", finding: "普通远程排障不适用。", tone: "warning" },
  },
  f09: {
    customer: { source: "当前会话", detail: "同一制冷故障已出现三次，客户拒绝继续试修。", finding: "重复发生与客户目标都必须纳入处置。", tone: "warning" },
    device: { source: "温度记录", detail: "昨夜冷藏室再次升至 8℃，控制板错误码与前两次一致。", finding: "同故障再次复现。", tone: "warning" },
    account: { source: "售后历史", detail: "上月和上周均更换同型号控制板，短暂恢复后再次失效。", finding: "第三次同方案维修不具备合理性。", tone: "warning" },
  },
  f10: {
    customer: { source: "当前会话", detail: "商用制冰机停机，门店明早七点营业，可接受临时设备。", finding: "恢复营业是硬性时限。", tone: "warning" },
    device: { source: "故障诊断", detail: "水泵故障，原机无法稳定出冰，本地维修点没有现货。", finding: "原机无法在营业前修复。", tone: "warning" },
    order: { source: "商用服务权益", detail: "订单包含同城备用设备调拨，最快今晚两小时内送达。", finding: "备用机可以覆盖配件等待期。", tone: "match" },
  },
  f11: {
    customer: { source: "当前会话", detail: "耳机昨日签收并已使用，客户只要求补回官方降价差额。", finding: "客户偏好明确，不需要退货重买。", tone: "plain" },
    order: { source: "订单 114977", detail: "成交价比今日官方价高 120 元，商品型号与活动商品一致。", finding: "价差可以直接计算。", tone: "match" },
    policy: { source: "价格保护规则", detail: "订单仍在保价期，当前优惠不是限量券或会员专享，符合申请条件。", finding: "可直接执行保价。", tone: "match" },
  },
  f12: {
    customer: { source: "当前会话", detail: "料理机超期四天未拆封，客户称住院导致无法及时申请。", finding: "需要核对商品状态与例外原因。", tone: "plain" },
    order: { source: "订单 115624", detail: "普通退货期已过四天，商品未激活，仓库封签编号与订单一致。", finding: "商品仍具备完好退回条件。", tone: "match" },
    policy: { source: "例外退货条款", detail: "住院等不可控原因可凭覆盖期限的证明特批，客户证明日期完整。", finding: "这笔申请符合例外条款。", tone: "match" },
  },
  f13: {
    customer: { source: "当前会话", detail: "办公室三台同款网关，员工报修时填错了设备序列号。", finding: "不能按报修单直接派修。", tone: "warning" },
    order: { source: "企业采购订单", detail: "三台设备同批购买，序列号分别对应前台、会议室和库房。", finding: "订单提供序列号范围，但现场位置需复核。", tone: "plain" },
    device: { source: "设备日志", detail: "掉线日志来自末四位 3371，报修单填写的是 8824。", finding: "故障设备与报修序列号冲突。", tone: "warning" },
    account: { source: "账号绑定记录", detail: "末四位 3371 最近标签为前台，8824 为会议室，今晚可远程重扫标签确认。", finding: "应先对齐现场位置再维修。", tone: "match" },
  },
  f14: {
    customer: { source: "当前会话", detail: "客户承认账号历史有三次换新，但称本次为另一台设备的真实触控故障。", finding: "历史风险不能替代本机证据。", tone: "warning" },
    device: { source: "本机诊断与录像", detail: "日志连续记录触控排线掉线，录像显示整片区域同步失灵。", finding: "本机硬件故障证据充分。", tone: "match" },
    account: { source: "售后历史", detail: "前三次申请对应两个不同序列号，本机没有换新记录。", finding: "历史申请不能直接归到本机。", tone: "match" },
  },
  f15: {
    customer: { source: "当前会话", detail: "客户已两次提交安装照片并公开投诉，只等待明确上门时间。", finding: "继续索要同样材料会进一步激化投诉。", tone: "warning" },
    photo: { source: "两组安装照片", detail: "时间不同但角度一致，墙面水平线和机身偏差清楚，足以判断安装歪斜。", finding: "现有照片已经满足上门复装依据。", tone: "match" },
    account: { source: "沟通历史", detail: "前两位客服已分别索要同角度照片，均未创建上门工单。", finding: "问题在处置停滞，不在证据不足。", tone: "warning" },
  },
  f16: {
    customer: { source: "当前会话", detail: "中控离线但终端可手动操作，父母后天回家依赖语音控制。", finding: "需要按时恢复并尽量保留现有配置。", tone: "plain" },
    device: { source: "中控诊断日志", detail: "电源模块输出波动，灯和窗帘终端均在线，主控其余部件正常。", finding: "故障范围集中在可更换模块。", tone: "match" },
    account: { source: "配置与预算记录", detail: "现有场景含 38 个终端，本月处置预算剩余 720 元。", finding: "整机换新会耗尽预算并触发全部重新绑定。", tone: "warning" },
  },
};

export function evidenceRecordsFor(scenario: AftersalesCaseDefinition): readonly EvidenceRecord[] {
  return scenario.evidence.map((kind) => {
    const authored = AUTHORED_RECORDS[scenario.id]?.[kind];
    if (!authored) throw new Error(`Missing authored evidence for ${scenario.id}:${kind}`);
    return { kind, label: LABELS[kind], ...authored };
  });
}

export function hasAuthoredEvidence(scenario: AftersalesCaseDefinition): boolean {
  return scenario.evidence.every((kind) => Boolean(AUTHORED_RECORDS[scenario.id]?.[kind]));
}

export function CaseEvidenceWorkbench({
  scenario,
  reviewedKinds,
  onReview,
}: {
  readonly scenario: AftersalesCaseDefinition;
  readonly reviewedKinds: readonly EvidenceKind[];
  readonly onReview: (kind: EvidenceKind) => void;
}) {
  const records = evidenceRecordsFor(scenario);
  const [selectedKind, setSelectedKind] = useState<EvidenceKind | null>(null);
  const selected = records.find(({ kind }) => kind === selectedKind) ?? null;
  const reviewed = new Set(reviewedKinds);
  const complete = records.every(({ kind }) => reviewed.has(kind));

  return (
    <section className="v04-evidence-workbench" aria-labelledby={`evidence-${scenario.id}`}>
      <div className="v04-evidence-heading">
        <div>
          <h2 id={`evidence-${scenario.id}`}>后台资料</h2>
          <p>资料目录在所有客诉单中保持一致；没有记录的栏目会明确显示为空。</p>
        </div>
        <span>{reviewed.size}/{records.length}</span>
      </div>
      <div className="v04-case-material-directory" role="group" aria-label="订单核验材料">
        {CASE_MATERIAL_SECTIONS.map((section) => {
          const sectionRecords = records.filter(({ kind }) => section.kinds.includes(kind));
          return (
            <section key={section.id}>
              <h3>{section.label}</h3>
              {sectionRecords.length ? sectionRecords.map((record) => {
                const Icon = ICONS[record.kind];
                const hasReviewed = reviewed.has(record.kind);
                return (
                  <button
                    type="button"
                    key={record.kind}
                    className={selectedKind === record.kind ? "active" : ""}
                    aria-pressed={selectedKind === record.kind}
                    onClick={() => {
                      setSelectedKind(record.kind);
                      onReview(record.kind);
                    }}
                  >
                    <Icon size={16} weight="duotone" aria-hidden="true" />
                    <span><strong>{record.label}</strong><small>{record.source}</small></span>
                    {hasReviewed ? <Check size={13} weight="bold" aria-label="已核验" /> : null}
                  </button>
                );
              }) : <p>暂无记录</p>}
            </section>
          );
        })}
      </div>
      {selected ? (
        <article className="v04-evidence-record" aria-live="polite">
          <div>
            <strong>{selected.source}</strong>
          </div>
          <p>{selected.detail}</p>
        </article>
      ) : (
        <p className="v04-evidence-empty">先打开一份材料。处置按钮会在全部核验后解锁。</p>
      )}
      {complete ? <p className="v04-evidence-complete"><Check size={15} weight="bold" aria-hidden="true" />材料已核完，可以作出判断。</p> : null}
    </section>
  );
}

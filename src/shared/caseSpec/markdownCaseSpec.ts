import type { AftersalesAction, CaseSpec, Grade, Lesson, MaterialRef, Money, OrderDetail, PlotTag, RiskDim, Stage } from "./types";
import { inferEvidenceKind } from "./dossier";
import { defineCaseSpec } from "./validate";

export interface MarkdownCaseConfig {
  /** 玩家在工单队列和会话页看到的中性标题；作者文档标题可保留真相标签。 */
  readonly publicTitle?: string;
  readonly orders: readonly [OrderDetail, ...OrderDetail[]];
  readonly operations: readonly AftersalesAction[];
  readonly lessons?: readonly Lesson[];
  readonly materials: Readonly<Record<string, MaterialRef>>;
  /** 证据图片的 public 路径；文件缺失时聊天界面显示待补素材占位。 */
  readonly images?: Readonly<Record<string, string>>;
  readonly openingMaterials?: readonly MaterialRef[];
  /** 客户主动提交的资料及其客户回复序号；未列出的证据固定属于工作台。 */
  readonly customerDisclosures?: Readonly<Record<string, number>>;
}

function clean(value: string): string {
  return value.trim().replaceAll("**", "").replaceAll("`", "").replace(/[。；;]+$/, "").trim();
}

function section(markdown: string, heading: string): string {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return markdown.match(new RegExp(`^## ${escaped}\\s*$([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, "m"))?.[1]?.trim() ?? "";
}

function bullet(body: string, label: string): string {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return clean(body.match(new RegExp(`^- \\*\\*${escaped}：\\*\\*(.+)$`, "m"))?.[1] ?? "");
}

function table(body: string): string[][] {
  return body.split("\n")
    .filter((line) => /^\|.+\|\s*$/.test(line) && !/^\|\s*[-:]+/.test(line))
    .map((line) => line.slice(1, line.lastIndexOf("|")).split("|").map(clean))
    .slice(1);
}

function money(value: string): Money[] {
  const matches = [...value.matchAll(/([\d,]+(?:\.\d+)?)\s*元/g)];
  return matches.map((match) => ({ amount: Number(match[1].replaceAll(",", "")), purpose: clean(value) }));
}

function tags<T extends string>(value: string): T[] {
  if (!value || value === "无") return [];
  const code = [...value.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
  return (code.length ? code : value.split(/[、，,]/).map(clean)).filter(Boolean) as T[];
}

function outcomeSections(markdown: string, caseId: string): CaseSpec["settlement"]["outcomes"] {
  const pattern = new RegExp(`^### (${caseId}-O\\d+) ([^\\n]+)\\n([\\s\\S]*?)(?=^### |(?![\\s\\S]))`, "gm");
  return [...markdown.matchAll(pattern)].map((match) => {
    const body = match[3];
    const grade = bullet(body, "等级").replace(/[。.]/g, "") as Grade;
    const basisText = bullet(body, "衡鉴依据");
    const basisIds = [...basisText.matchAll(new RegExp(`${caseId}-E\\d+`, "g"))].map((item) => item[0]);
    return {
      id: match[1],
      name: clean(match[2]),
      match: bullet(body, "匹配条件"),
      grade,
      customerResult: bullet(body, "客户结果"),
      spend: money(bullet(body, "处置支出")),
      penalties: money(bullet(body, "退款/赔偿/罚款")),
      impact: bullet(body, "影响量"),
      reworkComplaintIncident: bullet(body, "返工/复诉/事故"),
      riskFacts: tags<string>(bullet(body, "风险事实")),
      plotTags: tags<PlotTag>(bullet(body, "剧情标签")),
      dayEndAlert: bullet(body, "日结预警"),
      auditBasis: [...new Set(basisIds)],
      auditNote: bullet(body, "衡鉴摘要"),
    };
  });
}

function decisionTree(markdown: string): string {
  const body = markdown.match(/^### 判定决策树\s*$([\s\S]*?)(?=^### |(?![\s\S]))/m)?.[1] ?? "";
  return body.match(/```(?:text)?\s*([\s\S]*?)```/)?.[1]?.trim() ?? clean(body);
}

function redlines(markdown: string): string[] {
  const body = markdown.match(/^### 必要红线\s*$([\s\S]*?)(?=^#{1,6}\s|(?![\s\S]))/m)?.[1]?.trim() ?? "";
  const bullets = body.split("\n").filter((line) => line.startsWith("- ")).map((line) => clean(line.slice(2)));
  if (bullets.length) return bullets;
  const prose = clean(body.replace(/\n+/g, " "));
  return prose ? [prose] : [];
}

/** 把冻结案例圣经转换为统一 CaseSpec；订单和页面绑定仍由显式 TS 配置提供。 */
export function caseSpecFromMarkdown(markdown: string, config: MarkdownCaseConfig): CaseSpec {
  const cardBody = section(markdown, "案例卡");
  const caseId = bullet(cardBody, "案例 ID");
  const metaBody = section(markdown, "作者元数据");
  const timelineBody = section(markdown, "时间线与 SLA");
  const openingBody = section(markdown, "玩家初始可见信息");
  const evidenceRows = table(section(markdown, "证据清单"));
  const projectionBody = section(markdown, "AI 信息投影");
  const customerSays = openingBody.match(/[“"]([^”"]+)[”"]/)?.[1] ?? bullet(openingBody, "客户首条消息");
  const risk = bullet(metaBody, "风险覆盖").split(/[、，,（(]/).map(clean).filter(Boolean)
    .filter((value) => ["舞弊与滥用", "产品与人身安全", "监管与消费者权益", "品牌与舆情", "批量与系统性", "隐私与身份", "合同与经营"].includes(value)) as RiskDim[];
  const stageText = bullet(metaBody, "适配阶段");
  const stageParts = stageText.split(/[–—至~]/).map(clean).filter(Boolean) as Stage[];
  const evidence = evidenceRows.map((row) => {
    const configuredMaterial = config.materials[row[0]];
    return {
      id: row[0], source: row[1], content: row[2], proves: row[3], cannotProve: row[4],
      kind: inferEvidenceKind(row[1]),
      disclosure: Object.hasOwn(config.customerDisclosures ?? {}, row[0])
        ? { channel: "customer" as const, turn: config.customerDisclosures![row[0]] }
        : { channel: "workbench" as const },
      material: configuredMaterial ? {
        ...configuredMaterial,
        data: {
          title: row[1],
          content: row[2],
          proves: row[3],
          cannotProve: row[4],
          ...configuredMaterial.data,
        },
      } : undefined,
      image: config.images?.[row[0]],
    };
  });
  const evidenceIds = new Set(evidence.map(({ id }) => id));
  Object.keys(config.materials).forEach((id) => {
    if (!evidenceIds.has(id)) throw new Error(`${caseId}.materials 引用了不存在的证据：${id}`);
  });
  Object.keys(config.images ?? {}).forEach((id) => {
    if (!evidenceIds.has(id)) throw new Error(`${caseId}.images 引用了不存在的证据：${id}`);
  });
  Object.keys(config.customerDisclosures ?? {}).forEach((id) => {
    if (!evidenceIds.has(id)) throw new Error(`${caseId}.customerDisclosures 引用了不存在的证据：${id}`);
  });
  const initialIds = evidence.filter(({ source }) => source.startsWith("初始")).map(({ id }) => id);
  const outcomes = outcomeSections(markdown, caseId);

  return defineCaseSpec({
    id: caseId,
    version: bullet(cardBody, "案例版本") || "aftersales-v1",
    meta: {
      category: bullet(metaBody, "作者分类") as "常规" | "风险型",
      risk,
      stage: stageParts.length > 1 ? [stageParts[0], stageParts[1]] : stageParts[0],
      difficulty: Number(bullet(metaBody, "难度")) as 1 | 2 | 3 | 4 | 5,
    },
    card: {
      title: config.publicTitle ?? markdown.match(/^# C\d+\s+(.+)$/m)?.[1]?.trim() ?? caseId,
      customer: bullet(cardBody, "客户"),
      channel: bullet(cardBody, "渠道"),
      occurredAt: bullet(cardBody, "发生时间"),
      publicSummary: bullet(cardBody, "公开摘要"),
    },
    orders: config.orders,
    truth: section(markdown, "作者真相").replace(/\n+/g, " ").trim(),
    timeline: table(timelineBody).map(([time, event]) => ({ time, event })),
    sla: {
      firstResponse: bullet(timelineBody, "服务 SLA"),
      externalDeadline: ["", "无"].includes(bullet(timelineBody, "外部截止时间")) ? null : bullet(timelineBody, "外部截止时间"),
      completion: bullet(timelineBody, "完成定义"),
    },
    opening: { customerSays, evidenceIds: initialIds, materials: config.openingMaterials ?? [] },
    evidence,
    operations: config.operations,
    projections: {
      qianmian: { visible: bullet(projectionBody, "千面"), hidden: "作者真相、结算路线与后台未揭示信息", boundary: bullet(projectionBody, "千面") },
      oula: { visible: bullet(projectionBody, "欧拉"), boundary: bullet(projectionBody, "欧拉") },
      hengjian: { visibleAfterFreeze: bullet(projectionBody, "衡鉴") },
    },
    settlement: { decisionTree: decisionTree(markdown), redlines: redlines(markdown), outcomes },
    lessons: config.lessons,
  });
}

/**
 * 深单核验剧本（作者化内容）。
 * 存在剧本的案例使用新核验桌面：原始件不下结论，矛盾与支持由玩家标记；
 * 未登记的案例沿用旧材料卡。迁移按案例分批推进。
 */

import type { CaseVerificationSpec } from "./verification";
import { assertVerificationSpec } from "./verification";

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value as Record<string, unknown>)) {
      deepFreeze(child);
    }
    Object.freeze(value);
  }
  return value;
}

/**
 * t03 试点深单：澜川 X7 边框划痕但功能正常。
 * 干净争议单——两个支持发现合成“到货外观损伤 + 轻微不影响功能”的补偿依据；
 * 两个诱饵对保证玩家不能无脑乱点。
 */
const T03_SPEC: CaseVerificationSpec = {
  caseId: "t03",
  artifacts: [
    {
      id: "t03-order",
      kind: "order",
      source: "订单 105876",
      fields: [
        { id: "t03-ord-model", label: "商品", value: "澜川 X7 256G 曜黑" },
        { id: "t03-ord-signed", label: "签收时间", value: "7月14日 11:26" },
        { id: "t03-ord-channel", label: "购买渠道", value: "澜川官方旗舰店" },
      ],
    },
    {
      id: "t03-photo",
      kind: "photo",
      source: "客户照片 4 张",
      fields: [
        { id: "t03-ph-content", label: "照片内容", value: "右侧边框中段两道划痕，未见磕角或变形" },
        { id: "t03-ph-time", label: "拍摄时间", value: "7月14日 11:58" },
        { id: "t03-ph-film", label: "屏幕出厂膜", value: "未撕" },
      ],
    },
    {
      id: "t03-device",
      kind: "device",
      source: "设备记录",
      fields: [
        { id: "t03-dev-serial", label: "序列号", value: "X7-2611-30514" },
        { id: "t03-dev-activated", label: "激活时间", value: "7月14日 11:40" },
        { id: "t03-dev-selftest", label: "远程自检", value: "通话、充电、屏显全部正常" },
      ],
    },
  ],
  findings: [
    {
      id: "t03-same-day",
      kind: "support",
      fieldIds: ["t03-ph-time", "t03-ord-signed"],
      statement: "划痕在签收当日就有影像记录，符合到货外观损伤的受理条件。",
      requirementLabel: "划痕到货当日已有记录",
      clauseId: "2.1",
    },
    {
      id: "t03-function-ok",
      kind: "support",
      fieldIds: ["t03-ph-content", "t03-dev-selftest"],
      statement: "划痕未影响功能，属于可补偿的轻微外观损伤。",
      requirementLabel: "功能不受影响",
      clauseId: "3.4",
    },
  ],
  decoys: [
    {
      fieldIds: ["t03-dev-serial", "t03-ord-channel"],
      response: "官方渠道订单与该序列号之间没有冲突。",
    },
    {
      fieldIds: ["t03-ph-film", "t03-dev-activated"],
      response: "出厂膜未撕与当日激活并不矛盾，开机不需要撕膜。",
    },
  ],
  missResponse: "这两项之间没有可判定的关系。",
  routeRequirements: {
    price_protect: ["t03-same-day", "t03-function-ok"],
    replace: ["t03-same-day"],
  },
};

const SPECS: readonly CaseVerificationSpec[] = deepFreeze([T03_SPEC]);

for (const spec of SPECS) {
  assertVerificationSpec(spec);
}

const SPECS_BY_CASE: ReadonlyMap<string, CaseVerificationSpec> = new Map(
  SPECS.map((spec) => [spec.caseId, spec]),
);

export function verificationSpecFor(caseId: string): CaseVerificationSpec | null {
  return SPECS_BY_CASE.get(caseId) ?? null;
}

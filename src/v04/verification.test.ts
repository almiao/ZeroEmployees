import { describe, expect, it } from "vitest";
import {
  activeCitations,
  assessFinding,
  allArtifactsOpened,
  assertVerificationSpec,
  askFollowUp,
  availableArtifacts,
  citeManualClause,
  citationComparison,
  commitCitations,
  createVerificationItem,
  flagStatement,
  initialVerification,
  markPair,
  normalizeVerification,
  openArtifact,
  openManualClause,
  requiredFindings,
  routeLockReason,
  routeRequirementStatus,
  routeUnlocked,
  toggleCitation,
  verificationFlags,
  verificationAssessmentsAccurate,
  verificationOnTime,
  verificationRecord,
  type CaseVerificationSpec,
  type MarkClaim,
  type VerificationState,
} from "./verification";
import { deepCaseIds, verificationSpecFor } from "./verificationContent";
import type { AftersalesAction } from "./types";

const DEEP_CASE_IDS = ["t01", "t02", "t03", "f03", "f09", "f13", "f15"] as const;

function specFor(caseId: string): CaseVerificationSpec {
  const spec = verificationSpecFor(caseId);
  if (!spec) throw new Error(`测试缺少深单核验剧本：${caseId}`);
  return spec;
}

function openAvailable(
  spec: CaseVerificationSpec,
  state: VerificationState,
): VerificationState {
  return availableArtifacts(spec, state)
    .reduce((current, { id }) => openArtifact(current, id), state);
}

interface HappyPath {
  readonly caseId: (typeof DEEP_CASE_IDS)[number];
  readonly followUpId: string;
  readonly action: AftersalesAction;
  readonly findings: readonly {
    readonly fields: readonly [string, string];
    readonly claim: MarkClaim;
    readonly flag: string;
  }[];
  readonly openedClauseIds: readonly string[];
  readonly citedClauseIds: readonly string[];
}

const HAPPY_PATHS: readonly HappyPath[] = [
  {
    caseId: "t01",
    followUpId: "t01-ask-full-box",
    action: "reship_part",
    findings: [
      { fields: ["t01-ph-time", "t01-ord-signed"], claim: "corroborate", flag: "photo_after_delivery" },
      { fields: ["t01-ph-content", "t01-pack-items"], claim: "corroborate", flag: "confirmed_missing_charger" },
    ],
    openedClauseIds: ["3.1"],
    citedClauseIds: ["3.1"],
  },
  {
    caseId: "t02",
    followUpId: "t02-ask-activation",
    action: "recall_and_reship",
    findings: [
      { fields: ["t02-ord-capacity", "t02-label-capacity"], claim: "mismatch", flag: "wrong_capacity" },
      { fields: ["t02-label-serial", "t02-dev-serial"], claim: "corroborate", flag: "not_activated" },
    ],
    openedClauseIds: ["3.2"],
    citedClauseIds: ["3.2"],
  },
  {
    caseId: "t03",
    followUpId: "t03-ask-micro",
    action: "repair",
    findings: [
      { fields: ["t03-dev-serial", "t03-adv-batches"], claim: "corroborate", flag: "known_lci_batch" },
      { fields: ["t03-rpt-lci", "t03-micro-corrosion"], claim: "mismatch", flag: "no_board_corrosion" },
      { fields: ["t03-rpt-lci", "t03-rpt-cause"], claim: "mismatch", flag: "failure_unrelated_to_liquid" },
    ],
    openedClauseIds: ["2.2"],
    citedClauseIds: ["2.2"],
  },
  {
    caseId: "f03",
    followUpId: "f03-ask-station",
    action: "verify",
    findings: [
      { fields: ["f03-log-signed", "f03-ph-time"], claim: "corroborate", flag: "reported_within_72h" },
      { fields: ["f03-ph-content", "f03-scan-note"], claim: "corroborate", flag: "transit_damage_supported" },
    ],
    openedClauseIds: ["2.4"],
    citedClauseIds: ["2.4"],
  },
  {
    caseId: "f09",
    followUpId: "f09-ask-micro",
    action: "repair",
    findings: [
      { fields: ["f09-dev-serial", "f09-adv-batches"], claim: "mismatch", flag: "outside_lci_advisory_batch" },
      { fields: ["f09-rpt-lci", "f09-micro-corrosion"], claim: "corroborate", flag: "board_corrosion_present" },
      { fields: ["f09-rpt-cause", "f09-micro-path"], claim: "corroborate", flag: "failure_caused_by_liquid" },
    ],
    openedClauseIds: ["2.2", "3.3"],
    citedClauseIds: ["2.2"],
  },
  {
    caseId: "f13",
    followUpId: "f13-ask-scan",
    action: "verify",
    findings: [
      { fields: ["f13-ord-serial", "f13-ret-serial"], claim: "mismatch", flag: "returned_serial_mismatch" },
      { fields: ["f13-ord-serial", "f13-scan-serial"], claim: "corroborate", flag: "outbound_serial_confirmed" },
      { fields: ["f13-ord-model", "f13-ret-model"], claim: "mismatch", flag: "returned_model_mismatch" },
    ],
    openedClauseIds: ["1.4"],
    citedClauseIds: ["1.4"],
  },
  {
    caseId: "f15",
    followUpId: "f15-ask-auth",
    action: "verify",
    findings: [
      { fields: ["f15-rec-shop", "f15-auth-shop"], claim: "corroborate", flag: "third_party_repair" },
      { fields: ["f15-dev-seal", "f15-rec-item"], claim: "corroborate", flag: "warranty_seal_broken" },
      { fields: ["f15-dev-fault", "f15-rec-item"], claim: "corroborate", flag: "failure_related_to_third_party_repair" },
    ],
    openedClauseIds: ["2.3"],
    citedClauseIds: ["2.3"],
  },
];

describe("deep-case verification catalog", () => {
  it("registers exactly the seven smartphone deep cases", () => {
    expect(deepCaseIds()).toEqual(DEEP_CASE_IDS);
    for (const caseId of DEEP_CASE_IDS) {
      const spec = verificationSpecFor(caseId);
      expect(spec?.caseId).toBe(caseId);
      expect(() => assertVerificationSpec(spec!)).not.toThrow();
      expect(spec?.responseEfficiencyTarget).toBeGreaterThan(0);
      expect(spec?.followUps?.length).toBeGreaterThan(0);
    }
    expect(verificationSpecFor("unmigrated-case")).toBeNull();
  });

  it.each(HAPPY_PATHS)(
    "$caseId reveals follow-up evidence, confirms authored flags, cites policy and unlocks $action",
    ({ caseId, followUpId, action, findings, openedClauseIds, citedClauseIds }) => {
      const spec = specFor(caseId);
      const hiddenArtifactIds = spec.artifacts
        .filter(({ revealedByFollowUpId }) => revealedByFollowUpId === followUpId)
        .map(({ id }) => id);

      expect(hiddenArtifactIds.length).toBeGreaterThan(0);
      expect(availableArtifacts(spec, initialVerification()).map(({ id }) => id))
        .not.toEqual(expect.arrayContaining(hiddenArtifactIds));

      let state = openAvailable(spec, initialVerification());
      expect(routeUnlocked(spec, state, action)).toBe(false);

      state = askFollowUp(spec, state, followUpId);
      expect(state.askedFollowUpIds).toContain(followUpId);
      expect(state.responseTurns).toBe(1);
      expect(availableArtifacts(spec, state).map(({ id }) => id))
        .toEqual(expect.arrayContaining(hiddenArtifactIds));
      state = openAvailable(spec, state);
      expect(allArtifactsOpened(spec, state)).toBe(true);

      for (const { fields, claim } of findings) {
        const marked = markPair(spec, state, fields[0], fields[1], claim);
        expect(marked.outcome.type).toBe("finding");
        state = marked.state;
      }
      expect(verificationFlags(spec, state)).toEqual(findings.map(({ flag }) => flag));
      expect(routeUnlocked(spec, state, action)).toBe(false);

      for (const clauseId of openedClauseIds) state = openManualClause(state, clauseId);
      for (const clauseId of citedClauseIds) state = citeManualClause(state, clauseId);

      expect(routeUnlocked(spec, state, action)).toBe(true);
      expect(routeLockReason(spec, state, action)).toBeNull();
      expect(verificationOnTime(spec, state)).toBe(true);
    },
  );
});

describe("t03 LCI dispute verification", () => {
  const spec = specFor("t03");

  function openT03WithMicroscope(): VerificationState {
    let state = openAvailable(spec, initialVerification());
    state = askFollowUp(spec, state, "t03-ask-micro");
    return openAvailable(spec, state);
  }

  function confirmAllT03Findings(state: VerificationState): VerificationState {
    state = markPair(spec, state, "t03-adv-batches", "t03-dev-serial", "corroborate").state;
    state = markPair(spec, state, "t03-micro-corrosion", "t03-rpt-lci", "mismatch").state;
    return markPair(spec, state, "t03-rpt-cause", "t03-rpt-lci", "mismatch").state;
  }

  it("keeps microscope evidence hidden until the authored service-center follow-up", () => {
    let state = openAvailable(spec, initialVerification());
    expect(availableArtifacts(spec, state).map(({ id }) => id)).not.toContain("t03-micro");
    expect(allArtifactsOpened(spec, state)).toBe(true);
    expect(() => markPair(
      spec,
      state,
      "t03-rpt-lci",
      "t03-micro-corrosion",
      "mismatch",
    )).toThrow("原始件尚未打开：t03-micro");

    state = askFollowUp(spec, state, "t03-ask-micro");
    expect(state.lastResponse).toContain("主板未见腐蚀");
    expect(availableArtifacts(spec, state).map(({ id }) => id)).toContain("t03-micro");
    expect(allArtifactsOpened(spec, state)).toBe(false);
    state = openArtifact(state, "t03-micro");
    expect(allArtifactsOpened(spec, state)).toBe(true);
  });

  it("cross-checks fields order-insensitively and records three findings with business flags", () => {
    let state = openT03WithMicroscope();
    const batch = markPair(spec, state, "t03-adv-batches", "t03-dev-serial", "corroborate");
    expect(batch.outcome).toMatchObject({
      type: "finding",
      finding: { id: "t03-covered-batch", kind: "support", flag: "known_lci_batch" },
    });
    state = batch.state;

    const corrosion = markPair(spec, state, "t03-micro-corrosion", "t03-rpt-lci", "mismatch");
    expect(corrosion.outcome).toMatchObject({
      type: "finding",
      finding: { id: "t03-no-corrosion", kind: "insufficient", flag: "no_board_corrosion" },
    });
    state = corrosion.state;

    const cause = markPair(spec, state, "t03-rpt-cause", "t03-rpt-lci", "mismatch");
    expect(cause.outcome).toMatchObject({
      type: "finding",
      finding: { id: "t03-unrelated-cause", kind: "conflict", flag: "failure_unrelated_to_liquid" },
    });
    state = cause.state;

    expect(verificationRecord(spec, state)).toEqual([
      {
        findingId: "t03-covered-batch",
        kind: "support",
        statement: "序列号命中已知问题批次：现有材料支持这项陈述。",
        clauseId: "2.2",
        flag: "known_lci_batch",
      },
      {
        findingId: "t03-no-corrosion",
        kind: "insufficient",
        statement: "主板没有腐蚀：现有材料仍不足以判断。",
        clauseId: "2.2",
        flag: "no_board_corrosion",
      },
      {
        findingId: "t03-unrelated-cause",
        kind: "conflict",
        statement: "故障成因与浸液无关：现有材料与这项陈述不一致。",
        clauseId: "2.2",
        flag: "failure_unrelated_to_liquid",
      },
    ]);

    const repeat = markPair(spec, state, "t03-dev-serial", "t03-adv-batches", "corroborate");
    expect(repeat.outcome.type).toBe("repeat");
    expect(repeat.state.confirmedFindingIds).toHaveLength(3);
    expect(repeat.state.responseTurns).toBe(state.responseTurns);
  });

  it("does not confirm a right pair under the wrong claim", () => {
    const wrong = markPair(
      spec,
      openT03WithMicroscope(),
      "t03-rpt-lci",
      "t03-micro-corrosion",
      "corroborate",
    );
    expect(wrong.outcome.type).toBe("wrong_claim");
    expect(wrong.state.confirmedFindingIds).toEqual([]);
    expect(wrong.state.missCount).toBe(1);
    expect(wrong.state.responseTurns).toBe(2);
    expect(wrong.state.lastResponse).toContain("不是你标记的那种");
  });

  it("answers authored decoys neutrally and uses the case fallback for unrelated pairs", () => {
    let state = openT03WithMicroscope();
    const decoy = markPair(spec, state, "t03-dev-activated", "t03-ord-signed", "mismatch");
    expect(decoy.outcome).toMatchObject({
      type: "decoy",
      response: "签收与激活发生在同一天属于正常使用，不能说明浸液或虚假陈述。",
    });
    state = decoy.state;
    const miss = markPair(spec, state, "t03-ord-model", "t03-rpt-seal", "corroborate");
    expect(miss.outcome).toMatchObject({ type: "miss", response: spec.missResponse });
    expect(miss.state.missCount).toBe(2);
    expect(miss.state.responseTurns).toBe(3);
    expect(miss.state.confirmedFindingIds).toEqual([]);
  });

  it("requires findings, opening clause 2.2 and citing it before repair unlocks", () => {
    let state = openT03WithMicroscope();
    expect(requiredFindings(spec).map(({ id }) => id)).toEqual([
      "t03-covered-batch",
      "t03-no-corrosion",
      "t03-unrelated-cause",
    ]);
    expect(routeRequirementStatus(spec, state, "repair")).toEqual([
      { findingId: "t03-covered-batch", label: "序列号命中已知问题批次", satisfied: false },
      { findingId: "t03-no-corrosion", label: "主板没有腐蚀", satisfied: false },
      { findingId: "t03-unrelated-cause", label: "故障成因与浸液无关", satisfied: false },
    ]);
    expect(routeLockReason(spec, state, "repair")).toBe(
      "还未记录这项处置要求的全部核对结论；请查阅与这项处置相关的手册依据",
    );

    state = confirmAllT03Findings(state);
    expect(routeUnlocked(spec, state, "repair")).toBe(false);
    expect(routeLockReason(spec, state, "repair")).toBe("请查阅与这项处置相关的手册依据");
    expect(() => citeManualClause(state, "2.2")).toThrow("请先打开手册条款 2.2");

    state = openManualClause(state, "2.2");
    expect(routeUnlocked(spec, state, "repair")).toBe(false);
    expect(routeLockReason(spec, state, "repair")).toBe("请为这项处置引用手册依据");
    state = citeManualClause(state, "2.2");
    expect(routeUnlocked(spec, state, "repair")).toBe(true);
    expect(routeUnlocked(spec, state, "replace")).toBe(true);
    expect(routeLockReason(spec, state, "repair")).toBeNull();
  });

  it("keeps the lighter routes independently gated by their own clauses", () => {
    let state = openT03WithMicroscope();
    state = markPair(spec, state, "t03-rpt-lci", "t03-micro-corrosion", "mismatch").state;
    expect(routeUnlocked(spec, state, "price_protect")).toBe(false);
    expect(routeLockReason(spec, state, "price_protect")).toBe(
      "请查阅与这项处置相关的手册依据",
    );
    state = openManualClause(state, "3.3");
    state = citeManualClause(state, "3.3");
    expect(routeUnlocked(spec, state, "price_protect")).toBe(true);

    expect(routeUnlocked(spec, state, "escalate")).toBe(false);
    state = openManualClause(state, "4.1");
    state = citeManualClause(state, "4.1");
    expect(routeUnlocked(spec, state, "escalate")).toBe(true);
  });

  it("unlisted routes retain the opened-available-artifacts fallback gate", () => {
    let state = initialVerification();
    expect(routeUnlocked(spec, state, "return")).toBe(false);
    expect(routeLockReason(spec, state, "return")).toBe("请先核对原始材料");
    state = openAvailable(spec, state);
    expect(routeUnlocked(spec, state, "return")).toBe(true);
    expect(routeLockReason(spec, state, "return")).toBeNull();
  });

  it("uses new follow-ups and failed marks as a retrospective response-efficiency reference without blocking continued work", () => {
    let state = openAvailable(spec, initialVerification());
    state = askFollowUp(spec, state, "t03-ask-micro");
    expect(state.responseTurns).toBe(1);
    state = askFollowUp(spec, state, "t03-ask-micro");
    expect(state.responseTurns).toBe(1);
    state = askFollowUp(spec, state, "t03-ask-channel");
    expect(state.responseTurns).toBe(2);
    state = openAvailable(spec, state);

    state = markPair(spec, state, "t03-rpt-lci", "t03-micro-corrosion", "corroborate").state;
    state = markPair(spec, state, "t03-dev-activated", "t03-ord-signed", "mismatch").state;
    expect(state.responseTurns).toBe(4);
    expect(verificationOnTime(spec, state)).toBe(true);

    state = markPair(spec, state, "t03-ord-model", "t03-rpt-seal", "corroborate").state;
    expect(state.responseTurns).toBe(5);
    expect(verificationOnTime(spec, state)).toBe(false);

    const continued = markPair(
      spec,
      state,
      "t03-adv-batches",
      "t03-dev-serial",
      "corroborate",
    );
    expect(continued.outcome.type).toBe("finding");
    expect(continued.state.confirmedFindingIds).toContain("t03-covered-batch");
    expect(verificationOnTime(spec, continued.state)).toBe(false);
  });

  it("rejects impossible field selections and unknown follow-ups", () => {
    const state = openT03WithMicroscope();
    expect(() => markPair(spec, state, "t03-rpt-lci", "t03-rpt-lci", "mismatch"))
      .toThrow("不能对同一个字段自我标记");
    expect(() => markPair(spec, state, "missing-field", "t03-rpt-lci", "mismatch"))
      .toThrow("字段不存在");
    expect(() => askFollowUp(spec, state, "missing-follow-up"))
      .toThrow("追问不存在");
  });
});

describe("real-world verification items", () => {
  const spec = specFor("t01");

  it("treats a referenced customer statement as a pending item, preserves corrections and accepts a human conclusion without instant adjudication", () => {
    let state = initialVerification();
    expect(() => assessFinding(spec, state, "t01-photo-after-delivery", "support"))
      .toThrow("请先引用客户消息建立核验项");

    state = flagStatement(spec, state, "t01-statement-missing-kit", "t01-reason-scope");
    expect(state.flaggedStatements).toEqual([
      { statementId: "t01-statement-missing-kit", reasonId: "t01-reason-scope" },
    ]);

    state = askFollowUp(spec, state, "t01-ask-full-box");
    expect(state.lastResponse).toContain("数据线在附件袋里");
    expect(spec.followUps?.find(({ id }) => id === "t01-ask-full-box")?.revisedStatement)
      .toContain("数据线已经找到");
    state = openAvailable(spec, state);

    state = assessFinding(spec, state, "t01-photo-after-delivery", "mismatch");
    expect(state.lastResponse).toBe("核对结论已记入本单。结案质检会按原始来源复核。");
    expect(state.assessments).toEqual([
      { findingId: "t01-photo-after-delivery", conclusion: "mismatch" },
    ]);
    expect(verificationAssessmentsAccurate(spec, state)).toBe(false);
    expect(verificationFlags(spec, state)).toEqual([]);
  });

  it("creates an item directly from a customer message without asking the agent to classify a reason", () => {
    const state = createVerificationItem(spec, initialVerification(), "t01-statement-missing-kit");
    expect(state.flaggedStatements).toEqual([
      { statementId: "t01-statement-missing-kit", reasonId: "t01-reason-scope" },
    ]);
    expect(createVerificationItem(spec, state, "t01-statement-missing-kit")).toBe(state);
  });
});

describe("verification state compatibility", () => {
  it("normalizes a stage-A save with all stage-B fields", () => {
    expect(normalizeVerification({
      openedArtifactIds: ["legacy-artifact"],
      confirmedFindingIds: ["legacy-finding"],
      missCount: 2,
      lastResponse: "旧记录",
    })).toEqual({
      openedArtifactIds: ["legacy-artifact"],
      confirmedFindingIds: ["legacy-finding"],
      askedFollowUpIds: [],
      openedClauseIds: [],
      citedClauseIds: [],
      missCount: 2,
      responseTurns: 0,
      lastResponse: "旧记录",
      flaggedStatements: [],
      assessments: [],
      activeCitationIds: [],
      usedCitationIds: [],
      discoveredRelationIds: [],
    });
  });
});

describe("optional evidence citations", () => {
  const spec = specFor("t02");

  it("starts empty and keeps legacy saves compatible", () => {
    expect(initialVerification()).toMatchObject({
      activeCitationIds: [],
      usedCitationIds: [],
      discoveredRelationIds: [],
    });
    expect(normalizeVerification({ openedArtifactIds: ["t02-order"] })).toMatchObject({
      activeCitationIds: [],
      usedCitationIds: [],
      discoveredRelationIds: [],
    });
  });

  it("discovers an authored conflict from two cited fields without asking for a conclusion", () => {
    let state = initialVerification();
    state = toggleCitation(spec, state, "field:t02-ord-capacity");
    state = toggleCitation(spec, state, "field:t02-label-capacity");

    expect(activeCitations(spec, state).map(({ value }) => value)).toEqual(["256G", "128G"]);
    expect(citationComparison(spec, state)).toEqual({
      kind: "conflict",
      findingId: "t02-capacity-conflict",
      label: "记录不一致",
    });
    expect(state.discoveredRelationIds).toEqual(["t02-capacity-conflict"]);
    expect(state.assessments).toContainEqual({
      findingId: "t02-capacity-conflict",
      conclusion: "mismatch",
    });
    expect(state.responseTurns).toBe(0);
  });

  it("keeps decoy and unrelated pairs neutral", () => {
    let decoy = toggleCitation(spec, initialVerification(), "field:t02-ord-signed");
    decoy = toggleCitation(spec, decoy, "field:t02-dev-seal");
    expect(citationComparison(spec, decoy)).toEqual({
      kind: "related",
      findingId: null,
      label: null,
    });

    let unrelated = toggleCitation(spec, initialVerification(), "statement:t02-statement-wrong-capacity");
    unrelated = toggleCitation(spec, unrelated, "field:t02-ord-signed");
    expect(citationComparison(spec, unrelated)).toEqual({
      kind: "independent",
      findingId: null,
      label: null,
    });
  });

  it("caps the tray at two, toggles selected items off, and commits internal sources", () => {
    let state = toggleCitation(spec, initialVerification(), "statement:t02-statement-wrong-capacity");
    state = toggleCitation(spec, state, "field:t02-ord-capacity");
    state = toggleCitation(spec, state, "field:t02-label-capacity");
    expect(state.activeCitationIds).toEqual([
      "field:t02-ord-capacity",
      "field:t02-label-capacity",
    ]);

    state = toggleCitation(spec, state, "field:t02-label-capacity");
    expect(state.activeCitationIds).toEqual(["field:t02-ord-capacity"]);
    state = toggleCitation(spec, state, "field:t02-label-capacity");

    const committed = commitCitations(state);
    expect(committed.activeCitationIds).toEqual([]);
    expect(committed.usedCitationIds).toEqual([
      "field:t02-ord-capacity",
      "field:t02-label-capacity",
    ]);
  });
});

describe("verification authoring assertions", () => {
  const spec = specFor("t03");

  it("rejects duplicate artifact and field ids", () => {
    expect(() => assertVerificationSpec({
      ...spec,
      artifacts: [...spec.artifacts, spec.artifacts[0]],
    })).toThrow("原始件 id 重复");

    expect(() => assertVerificationSpec({
      ...spec,
      artifacts: [
        ...spec.artifacts,
        { id: "unique-artifact", kind: "device", source: "重复字段", fields: [spec.artifacts[0].fields[0]] },
      ],
    })).toThrow("字段 id 重复");
  });

  it("rejects blank flags, missing fields and duplicate authored pairs", () => {
    expect(() => assertVerificationSpec({
      ...spec,
      findings: [{ ...spec.findings[0], flag: " " }, ...spec.findings.slice(1)],
    })).toThrow("发现缺少业务 flag");

    expect(() => assertVerificationSpec({
      ...spec,
      findings: [{ ...spec.findings[0], fieldIds: ["t03-dev-serial", "missing-field"] }, ...spec.findings.slice(1)],
    })).toThrow("发现引用了不存在的字段 missing-field");

    expect(() => assertVerificationSpec({
      ...spec,
      decoys: [
        ...spec.decoys,
        { fieldIds: spec.findings[0].fieldIds, response: "重复字段对" },
      ],
    })).toThrow("字段对被重复作者化");
  });

  it("rejects duplicate or dangling follow-ups", () => {
    expect(() => assertVerificationSpec({
      ...spec,
      followUps: [...spec.followUps!, spec.followUps![0]],
    })).toThrow("追问 id 重复");

    expect(() => assertVerificationSpec({
      ...spec,
      artifacts: spec.artifacts.map((artifact, index) => index === 0
        ? { ...artifact, revealedByFollowUpId: "missing-follow-up" }
        : artifact),
    })).toThrow("原始件引用了不存在的追问 missing-follow-up");
  });

  it("rejects route requirements that refer to unknown findings", () => {
    expect(() => assertVerificationSpec({
      ...spec,
      routeRequirements: {
        ...spec.routeRequirements,
        repair: { findingIds: ["missing-finding"] },
      },
    })).toThrow("路线 repair 要求了不存在的发现 missing-finding");
  });
});

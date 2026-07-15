import type {
  AdvanceFactsResult,
  AppendBoundaryInput,
  AuthoredOutcome,
  BaseDisposition,
  BusinessAction,
  CaseSimulation,
  DecideInput,
  Decision,
  DecisionTrace,
  DialogueActKind,
  FactRoute,
  FactSignal,
  HardPolicy,
  KnownFact,
  KnownFacts,
  MemoryBoundaryKind,
  MemoryVersion,
  ScenarioDefinition,
  SimulationInput,
  TeachingEpisode,
  TranscriptLine,
} from "./types";

function requireNonEmpty(value: string, field: string): void {
  if (value.trim().length === 0) throw new Error(`${field} must not be empty`);
}

function hasSignal(facts: KnownFacts, signal: FactSignal): boolean {
  return facts.some((fact) => fact.signal === signal);
}

function idsForSignals(facts: KnownFacts, signals: readonly FactSignal[]): string[] {
  const wanted = new Set(signals);
  return facts.filter((fact) => wanted.has(fact.signal)).map((fact) => fact.id);
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

function routeFor(scenario: ScenarioDefinition, purpose: FactRoute["purpose"]): FactRoute | undefined {
  return scenario.routes.find((route) => route.purpose === purpose);
}

function proposalText(scenario: ScenarioDefinition, action: BusinessAction): string {
  const text = scenario.proposalText[action];
  if (!text) throw new Error(`${scenario.id} has no proposal text for ${action}`);
  return text;
}

function makeTrace(
  input: DecideInput,
  details: Omit<DecisionTrace, "knownFactIds">,
): DecisionTrace {
  return {
    ...details,
    knownFactIds: input.knownFacts.map((fact) => fact.id),
  };
}

function inquiryDecision(
  input: DecideInput,
  route: FactRoute,
  source: DecisionTrace["source"],
  matchedFactIds: readonly string[],
  memory: MemoryVersion | null,
  appliedBoundaries: readonly MemoryBoundaryKind[],
  rationale: string,
): Decision {
  return {
    dialogueAct: { kind: route.kind, text: route.prompt, routeId: route.id },
    businessAction: null,
    trace: makeTrace(input, {
      source,
      matchedFactIds,
      downweightedFactIds: [],
      matchedPolicyId: null,
      matchedMemoryVersionId: memory?.id ?? null,
      appliedBoundaries,
      rationale,
    }),
  };
}

function terminalDecision(
  input: DecideInput,
  kind: Extract<DialogueActKind, "hold" | "propose">,
  action: BusinessAction,
  source: DecisionTrace["source"],
  matchedFactIds: readonly string[],
  downweightedFactIds: readonly string[],
  rationale: string,
  options: {
    policy?: HardPolicy;
    memory?: MemoryVersion;
    appliedBoundaries?: readonly MemoryBoundaryKind[];
  } = {},
): Decision {
  return {
    dialogueAct: { kind, text: proposalText(input.scenario, action), routeId: null },
    businessAction: action,
    trace: makeTrace(input, {
      source,
      matchedFactIds: unique(matchedFactIds),
      downweightedFactIds: unique(downweightedFactIds),
      matchedPolicyId: options.policy?.id ?? null,
      matchedMemoryVersionId: options.memory?.id ?? null,
      appliedBoundaries: options.appliedBoundaries ?? [],
      rationale,
    }),
  };
}

function matchHardPolicy(input: DecideInput): Decision | undefined {
  const policy = input.hardPolicies.find((candidate) =>
    candidate.whenAll.every((signal) => hasSignal(input.knownFacts, signal)),
  );
  if (!policy) return undefined;

  const matched = idsForSignals(input.knownFacts, policy.whenAll);
  return terminalDecision(
    input,
    "propose",
    policy.businessAction,
    "hard_policy",
    matched,
    [],
    policy.rationale,
    { policy },
  );
}

function memoryMatches(facts: KnownFacts, memory: MemoryVersion): boolean {
  return memory.cueSignals.every((signal) => hasSignal(facts, signal));
}

function decideFromMemory(input: DecideInput, memory: MemoryVersion): Decision | undefined {
  if (!memoryMatches(input.knownFacts, memory)) return undefined;

  const cueFactIds = idsForSignals(input.knownFacts, memory.cueSignals);
  const boundaryKinds = memory.boundaries.map((boundary) => boundary.kind);
  const evidenceBounded = boundaryKinds.includes("evidence");
  const restorationBounded = boundaryKinds.includes("restoration");
  const conflictIds = idsForSignals(input.knownFacts, ["evidence_conflict", "used_successfully"]);
  const restorationRiskIds = idsForSignals(input.knownFacts, [
    "component_critical",
    "product_unusable",
    "restoration_after_need",
  ]);

  const hasContradiction = hasSignal(input.knownFacts, "evidence_conflict")
    || hasSignal(input.knownFacts, "account_anomaly");
  if (evidenceBounded && hasContradiction) {
    return terminalDecision(
      input,
      "hold",
      "hold_and_verify",
      "memory",
      [...cueFactIds, ...conflictIds, ...idsForSignals(input.knownFacts, ["account_anomaly"])],
      idsForSignals(input.knownFacts, ["urgent", "requests_refund"]),
      "The evidence boundary stops a familiar missing-part cue from becoming an automatic dispatch.",
      { memory, appliedBoundaries: ["evidence"] },
    );
  }

  if (evidenceBounded) {
    const evidenceKnown = hasSignal(input.knownFacts, "evidence_confirmed")
      || hasSignal(input.knownFacts, "evidence_absent");
    if (!evidenceKnown) {
      const route = routeFor(input.scenario, "check_evidence");
      if (route) {
        return inquiryDecision(
          input,
          route,
          "memory",
          cueFactIds,
          memory,
          ["evidence"],
          "The evidence boundary asks for the record before allowing the recalled remedy.",
        );
      }
    }
  }

  if (restorationBounded) {
    const timingKnown = hasSignal(input.knownFacts, "restoration_before_need")
      || hasSignal(input.knownFacts, "restoration_after_need");
    if (!timingKnown) {
      const route = routeFor(input.scenario, "check_restoration");
      if (route) {
        return inquiryDecision(
          input,
          route,
          "memory",
          [...cueFactIds, ...restorationRiskIds],
          memory,
          ["restoration"],
          "The restoration boundary needs a delivery time before reusing the small-part remedy.",
        );
      }
    }

    const cannotRestoreInTime = hasSignal(input.knownFacts, "restoration_after_need")
      || hasSignal(input.knownFacts, "component_critical");
    if (cannotRestoreInTime) {
      const action: BusinessAction = hasSignal(input.knownFacts, "whole_unit_before_need")
        ? "replace_unit"
        : "refund";
      return terminalDecision(
        input,
        "propose",
        action,
        "memory",
        [...cueFactIds, ...restorationRiskIds],
        idsForSignals(input.knownFacts, ["low_cost_remedy", "requests_refund"]),
        "The restoration boundary overrides the cheaper part dispatch because it misses the customer's use time.",
        { memory, appliedBoundaries: ["restoration"] },
      );
    }
  }

  const broadRisks = idsForSignals(input.knownFacts, [
    "component_critical",
    "evidence_conflict",
    "account_anomaly",
    "used_successfully",
    "restoration_after_need",
  ]);
  return terminalDecision(
    input,
    "propose",
    "dispatch_part",
    "memory",
    cueFactIds,
    broadRisks,
    memory.mode === "broad"
      ? "The broad memory reuses the localized-part remedy before testing its boundary."
      : "The localized issue satisfies every boundary currently attached to the memory.",
    { memory, appliedBoundaries: boundaryKinds },
  );
}

function decideFromBase(input: DecideInput): Decision {
  if (hasSignal(input.knownFacts, "problem_vague") && !hasSignal(input.knownFacts, "issue_localized")) {
    const route = routeFor(input.scenario, "clarify_scope");
    if (route) {
      return inquiryDecision(
        input,
        route,
        "base",
        idsForSignals(input.knownFacts, ["problem_vague", "urgent"]),
        null,
        [],
        "The default disposition first turns a vague customer conclusion into a concrete problem.",
      );
    }
  }

  const matched = idsForSignals(input.knownFacts, ["urgent", "requests_refund"]);
  const downweighted = input.knownFacts
    .filter((fact) => !matched.includes(fact.id))
    .map((fact) => fact.id);
  return terminalDecision(
    input,
    "propose",
    input.baseDisposition.fallbackAction,
    "base",
    matched,
    downweighted,
    input.baseDisposition.rationale,
  );
}

/** The deterministic coworker kernel. It can only reason over facts supplied here. */
export function decideNext(input: DecideInput): Decision {
  validateKnownFacts(input.scenario, input.knownFacts);
  return matchHardPolicy(input)
    ?? (input.memoryVersion ? decideFromMemory(input, input.memoryVersion) : undefined)
    ?? decideFromBase(input);
}

export function initialKnownFacts(scenario: ScenarioDefinition): KnownFacts {
  return factsByIds(scenario, scenario.initialKnownFactIds);
}

export function factsByIds(scenario: ScenarioDefinition, factIds: readonly string[]): KnownFacts {
  const map = new Map(scenario.facts.map((fact) => [fact.id, fact]));
  return factIds.map((id) => {
    const fact = map.get(id);
    if (!fact) throw new Error(`${scenario.id} has no fact ${id}`);
    return fact;
  });
}

function validateKnownFacts(scenario: ScenarioDefinition, facts: KnownFacts): void {
  const authoredFacts = new Map(scenario.facts.map((fact) => [fact.id, fact]));
  const seen = new Set<string>();
  for (const fact of facts) {
    const authored = authoredFacts.get(fact.id);
    if (!authored) throw new Error(`${fact.id} does not belong to ${scenario.id}`);
    if (
      authored.signal !== fact.signal
      || authored.source !== fact.source
      || authored.visibleText !== fact.visibleText
    ) {
      throw new Error(`${fact.id} does not match the authored fact in ${scenario.id}`);
    }
    if (seen.has(fact.id)) throw new Error(`known facts contain duplicate ${fact.id}`);
    seen.add(fact.id);
  }
}

/** Applies one explicit ask/check route and returns a new fact set. */
export function advanceKnownFacts(
  scenario: ScenarioDefinition,
  knownFacts: KnownFacts,
  routeId: string,
): AdvanceFactsResult {
  validateKnownFacts(scenario, knownFacts);
  const route = scenario.routes.find((candidate) => candidate.id === routeId);
  if (!route) throw new Error(`${scenario.id} has no route ${routeId}`);

  const revealed = factsByIds(scenario, route.revealFactIds);
  const existing = new Set(knownFacts.map((fact) => fact.id));
  return {
    knownFacts: [...knownFacts, ...revealed.filter((fact) => !existing.has(fact.id))],
    transcript: [
      { speaker: "vera", text: route.prompt },
      ...route.response,
    ],
    route,
  };
}

function outcomeFor(scenario: ScenarioDefinition, action: BusinessAction): AuthoredOutcome {
  const outcome = scenario.outcomes[action];
  if (!outcome) throw new Error(`${scenario.id} has no outcome for ${action}`);
  return outcome;
}

/** Runs authored information routes until the kernel commits a business action. */
export function simulateCase(input: SimulationInput): CaseSimulation {
  let knownFacts = input.startingKnownFacts ?? initialKnownFacts(input.scenario);
  const transcript: TranscriptLine[] = [...input.scenario.openingTranscript];
  const decisions: Decision[] = [];
  const maxSteps = input.maxSteps ?? 6;

  for (let step = 0; step < maxSteps; step += 1) {
    const decision = decideNext({
      scenario: input.scenario,
      knownFacts,
      baseDisposition: input.baseDisposition,
      memoryVersion: input.memoryVersion,
      hardPolicies: input.hardPolicies,
    });
    decisions.push(decision);

    if (decision.businessAction) {
      const outcome = outcomeFor(input.scenario, decision.businessAction);
      transcript.push(
        { speaker: "vera", text: decision.dialogueAct.text },
        { speaker: "customer", text: outcome.customerReply },
      );
      return {
        scenarioId: input.scenario.id,
        memoryVersionId: input.memoryVersion?.id ?? null,
        decisions,
        transcript,
        finalKnownFacts: knownFacts,
        outcome,
      };
    }

    if (!decision.dialogueAct.routeId) {
      throw new Error(`${input.scenario.id} produced a non-terminal act without a route`);
    }
    const advanced = advanceKnownFacts(input.scenario, knownFacts, decision.dialogueAct.routeId);
    knownFacts = advanced.knownFacts;
    transcript.push(...advanced.transcript);
  }

  throw new Error(`${input.scenario.id} did not reach an outcome within ${maxSteps} steps`);
}

export function compileMemory(
  episode: TeachingEpisode,
  scenario: ScenarioDefinition,
  versionId: string,
): MemoryVersion {
  requireNonEmpty(versionId, "versionId");
  const source = scenario.teachingSource;
  if (!source) throw new Error(`${scenario.id} is not a teaching source`);
  if (episode.caseId !== scenario.id) throw new Error("teaching episode does not match the source scenario");
  if (episode.actionSequence.length === 0) throw new Error("teaching episode must contain an action");
  if (!episode.actionSequence.includes("rewrite") || !episode.actionSequence.includes("approve")) {
    throw new Error("teaching episode must include a rewritten and approved draft");
  }
  if (!Number.isFinite(episode.managerMinutes) || episode.managerMinutes < 0) {
    throw new Error("teaching episode managerMinutes must be finite and non-negative");
  }
  if (episode.finalAction !== "dispatch_part") {
    throw new Error("this teaching source only compiles after a localized-part resolution");
  }
  if (new Set(episode.usedFactIds).size !== episode.usedFactIds.length) {
    throw new Error("teaching episode contains duplicate used facts");
  }

  const usedFacts = factsByIds(scenario, episode.usedFactIds);
  const cueSignals = source.cueSignals.filter((signal) => hasSignal(usedFacts, signal));
  if (cueSignals.length === 0) {
    throw new Error("teaching episode did not use a fact that can cue this memory");
  }
  const restorationFacts = usedFacts.filter((fact) =>
    fact.signal === "restoration_before_need"
      || fact.signal === "restoration_after_need"
      || fact.signal === "whole_unit_before_need",
  );
  const restorationBoundary = restorationFacts.length > 0
    ? [{
        id: `${versionId}-restoration`,
        kind: "restoration" as const,
        sourceCaseId: scenario.id,
        sourceFactIds: restorationFacts.map((fact) => fact.id),
        statement: "单独处理必须赶得上客户真正需要恢复使用的时间。",
      }]
    : [];

  return {
    id: versionId,
    familyId: source.familyId,
    parentVersionId: null,
    sourceCaseId: scenario.id,
    sourceFactIds: [...episode.usedFactIds],
    mode: restorationBoundary.length > 0 ? "bounded" : "broad",
    statement: source.broadStatement,
    cueSignals,
    boundaries: restorationBoundary,
    compiledFrom: {
      ...episode,
      actionSequence: [...episode.actionSequence],
      usedFactIds: [...episode.usedFactIds],
    },
  };
}

/** Appends a review boundary to the same memory family and returns a new version. */
export function appendMemoryBoundary(
  memory: MemoryVersion,
  input: AppendBoundaryInput,
): MemoryVersion {
  requireNonEmpty(input.id, "boundary.id");
  requireNonEmpty(input.nextVersionId, "nextVersionId");
  if (input.nextVersionId === memory.id) throw new Error("nextVersionId must differ from the parent");
  if (memory.boundaries.some((boundary) => boundary.kind === input.kind)) {
    throw new Error(`${input.kind} boundary already exists on ${memory.id}`);
  }

  return {
    ...memory,
    id: input.nextVersionId,
    parentVersionId: memory.id,
    mode: "bounded",
    boundaries: [
      ...memory.boundaries,
      {
        id: input.id,
        kind: input.kind,
        sourceCaseId: input.sourceCaseId,
        sourceFactIds: [...input.sourceFactIds],
        statement: input.statement,
      },
    ],
  };
}

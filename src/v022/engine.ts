import type {
  AdvanceFactsResult,
  AppendPageNoteInput,
  AuthoredOutcome,
  BusinessAction,
  CaseSimulation,
  DecideInput,
  Decision,
  DialogueActKind,
  FactRoute,
  FactSignal,
  HardPolicy,
  KnownFact,
  KnownFacts,
  MemoryDraft,
  MemoryScopeOption,
  NotebookPageVersion,
  NotebookTrace,
  PageNote,
  PageNoteKind,
  PageUsageSummary,
  ScenarioDefinition,
  SimulationInput,
  TeachingEpisode,
  TranscriptLine,
} from "./types";

function requireNonEmpty(value: string, field: string): void {
  if (value.trim().length === 0) throw new Error(`${field} must not be empty`);
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

function hasSignal(facts: KnownFacts, signal: FactSignal): boolean {
  return facts.some((fact) => fact.signal === signal);
}

function hasTag(facts: KnownFacts, tag: string): boolean {
  return facts.some((fact) => fact.generalizationTags?.includes(tag));
}

function idsForSignals(facts: KnownFacts, signals: readonly FactSignal[]): string[] {
  const wanted = new Set(signals);
  return facts.filter((fact) => wanted.has(fact.signal)).map((fact) => fact.id);
}

function idsForTags(facts: KnownFacts, tags: readonly string[]): string[] {
  const wanted = new Set(tags);
  return facts
    .filter((fact) => fact.generalizationTags?.some((tag) => wanted.has(tag)))
    .map((fact) => fact.id);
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
  details: Omit<NotebookTrace, "knownFactIds">,
): NotebookTrace {
  return {
    ...details,
    knownFactIds: input.knownFacts.map((fact) => fact.id),
  };
}

function inquiryDecision(
  input: DecideInput,
  route: FactRoute,
  source: NotebookTrace["source"],
  matchedFactIds: readonly string[],
  page: NotebookPageVersion | null,
  appliedNoteIds: readonly string[],
  rationale: string,
): Decision {
  return {
    dialogueAct: { kind: route.kind, text: route.prompt, routeId: route.id },
    businessAction: null,
    trace: makeTrace(input, {
      source,
      matchedFactIds: unique(matchedFactIds),
      downweightedFactIds: [],
      matchedPolicyId: null,
      recalledPageId: page?.id ?? null,
      recalledScope: page?.scope ?? null,
      appliedNoteIds: unique(appliedNoteIds),
      rationale,
    }),
  };
}

function terminalDecision(
  input: DecideInput,
  kind: Extract<DialogueActKind, "hold" | "propose">,
  action: BusinessAction,
  source: NotebookTrace["source"],
  matchedFactIds: readonly string[],
  downweightedFactIds: readonly string[],
  rationale: string,
  options: {
    policy?: HardPolicy;
    page?: NotebookPageVersion;
    appliedNoteIds?: readonly string[];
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
      recalledPageId: options.page?.id ?? null,
      recalledScope: options.page?.scope ?? null,
      appliedNoteIds: unique(options.appliedNoteIds ?? []),
      rationale,
    }),
  };
}

function matchHardPolicy(input: DecideInput): Decision | undefined {
  const policy = input.hardPolicies.find((candidate) =>
    candidate.whenAll.every((signal) => hasSignal(input.knownFacts, signal)),
  );
  if (!policy) return undefined;

  return terminalDecision(
    input,
    "propose",
    policy.businessAction,
    "hard_policy",
    idsForSignals(input.knownFacts, policy.whenAll),
    [],
    policy.rationale,
    { policy },
  );
}

function pageMatches(facts: KnownFacts, page: NotebookPageVersion): boolean {
  return page.requiredSignals.every((signal) => hasSignal(facts, signal))
    && page.requiredTags.every((tag) => hasTag(facts, tag));
}

function notesOfKind(page: NotebookPageVersion, kind: PageNoteKind): PageNote[] {
  return page.notes.filter((note) => note.kind === kind);
}

function decideFromNotebook(input: DecideInput, page: NotebookPageVersion): Decision | undefined {
  if (!pageMatches(input.knownFacts, page)) return undefined;

  const cueFactIds = unique([
    ...idsForSignals(input.knownFacts, page.requiredSignals),
    ...idsForTags(input.knownFacts, page.requiredTags),
  ]);
  const evidenceNotes = notesOfKind(page, "evidence");
  const restorationNotes = notesOfKind(page, "restoration");
  const evidenceNoteIds = evidenceNotes.map((note) => note.id);
  const restorationNoteIds = restorationNotes.map((note) => note.id);
  const contradictionIds = idsForSignals(input.knownFacts, [
    "evidence_conflict",
    "used_successfully",
    "account_anomaly",
  ]);
  const restorationRiskIds = idsForSignals(input.knownFacts, [
    "component_critical",
    "product_unusable",
    "restoration_after_need",
  ]);

  const hasContradiction = hasSignal(input.knownFacts, "evidence_conflict")
    || hasSignal(input.knownFacts, "account_anomaly")
    || hasSignal(input.knownFacts, "used_successfully");
  if (evidenceNotes.length > 0 && hasContradiction) {
    return terminalDecision(
      input,
      "hold",
      "hold_and_verify",
      "notebook",
      [...cueFactIds, ...contradictionIds],
      idsForSignals(input.knownFacts, ["urgent", "requests_refund"]),
      "A note under the recalled page stops the familiar remedy when the records conflict.",
      { page, appliedNoteIds: evidenceNoteIds },
    );
  }

  const appliedNoteIds: string[] = [];
  if (evidenceNotes.length > 0) {
    const evidenceKnown = hasSignal(input.knownFacts, "evidence_confirmed")
      || hasSignal(input.knownFacts, "evidence_absent");
    if (!evidenceKnown) {
      const route = routeFor(input.scenario, "check_evidence");
      if (route) {
        return inquiryDecision(
          input,
          route,
          "notebook",
          cueFactIds,
          page,
          evidenceNoteIds,
          "The note asks for a record before the recalled remedy is sent.",
        );
      }
    } else {
      appliedNoteIds.push(...evidenceNoteIds);
    }
  }

  if (restorationNotes.length > 0) {
    const timingKnown = hasSignal(input.knownFacts, "restoration_before_need")
      || hasSignal(input.knownFacts, "restoration_after_need");
    if (!timingKnown) {
      const route = routeFor(input.scenario, "check_restoration");
      if (route) {
        return inquiryDecision(
          input,
          route,
          "notebook",
          [...cueFactIds, ...restorationRiskIds],
          page,
          restorationNoteIds,
          "The note asks when the part will restore use before reusing the old remedy.",
        );
      }
    }

    const cannotRestoreInTime = hasSignal(input.knownFacts, "restoration_after_need")
      || (
        hasSignal(input.knownFacts, "component_critical")
        && !hasSignal(input.knownFacts, "restoration_before_need")
      );
    if (cannotRestoreInTime) {
      const action: BusinessAction = hasSignal(input.knownFacts, "whole_unit_before_need")
        ? "replace_unit"
        : "refund";
      return terminalDecision(
        input,
        "propose",
        action,
        "notebook",
        [...cueFactIds, ...restorationRiskIds],
        idsForSignals(input.knownFacts, ["low_cost_remedy", "requests_refund"]),
        "The timing note rejects a cheap remedy that arrives after the customer's real need.",
        { page, appliedNoteIds: restorationNoteIds },
      );
    }
    if (timingKnown) appliedNoteIds.push(...restorationNoteIds);
  }

  const downweighted = idsForSignals(input.knownFacts, [
    "component_critical",
    "evidence_conflict",
    "account_anomaly",
    "used_successfully",
    "restoration_after_need",
  ]);
  return terminalDecision(
    input,
    "propose",
    page.preferredAction,
    "notebook",
    cueFactIds,
    downweighted,
    "The visible facts match the wording and scope on the recalled notebook page.",
    { page, appliedNoteIds },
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
        "The default disposition first turns a vague conclusion into a concrete problem.",
      );
    }
  }

  const matched = idsForSignals(input.knownFacts, ["urgent", "requests_refund"]);
  const downweighted = input.knownFacts
    .filter((fact) => !matched.includes(fact.id))
    .map((fact) => fact.id);
  const kind: Extract<DialogueActKind, "hold" | "propose"> = input.baseDisposition.fallbackAction === "hold_and_verify"
    ? "hold"
    : "propose";
  return terminalDecision(
    input,
    kind,
    input.baseDisposition.fallbackAction,
    "base",
    matched,
    downweighted,
    input.baseDisposition.rationale,
  );
}

/** The deterministic coworker kernel. It only reads known facts, the page and hard policy. */
export function decideNext(input: DecideInput): Decision {
  validateKnownFacts(input.scenario, input.knownFacts);
  return matchHardPolicy(input)
    ?? (input.notebookPage ? decideFromNotebook(input, input.notebookPage) : undefined)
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

function sameStrings(left: readonly string[] | undefined, right: readonly string[] | undefined): boolean {
  if (left === undefined || right === undefined) return left === right;
  return left.length === right.length && left.every((value, index) => value === right[index]);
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
      || !sameStrings(authored.generalizationTags, fact.generalizationTags)
    ) {
      throw new Error(`${fact.id} does not match the authored fact in ${scenario.id}`);
    }
    if (seen.has(fact.id)) throw new Error(`known facts contain duplicate ${fact.id}`);
    seen.add(fact.id);
  }
}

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
      notebookPage: input.notebookPage,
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
        notebookPageId: input.notebookPage?.id ?? null,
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

const FALLBACK_SENTENCE = {
  before: "问题只在",
  editablePhrase: "一件可单独处理的东西",
  after: "上时，先把那一件补回去。",
  scopeOptions: [
    {
      scope: "exact_item",
      phrase: "确认缺失的同一种小件",
      requiredSignals: ["issue_localized", "component_minor", "evidence_confirmed"],
      requiredTags: [],
    },
    {
      scope: "small_part",
      phrase: "确认缺失、可以单独补发的小件",
      requiredSignals: ["issue_localized", "component_minor"],
      requiredTags: [],
    },
    {
      scope: "any_localized_item",
      phrase: "一件可单独处理的东西",
      requiredSignals: ["issue_localized"],
      requiredTags: [],
    },
  ] satisfies readonly MemoryScopeOption[],
};

function validateTeachingEpisode(episode: TeachingEpisode, scenario: ScenarioDefinition): KnownFacts {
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
  return factsByIds(scenario, episode.usedFactIds);
}

function validateScopeOptions(options: readonly MemoryScopeOption[]): void {
  if (options.length === 0) throw new Error("memory draft must offer at least one scope");
  const scopes = new Set<string>();
  for (const option of options) {
    requireNonEmpty(option.phrase, "scope phrase");
    if (scopes.has(option.scope)) throw new Error(`memory draft contains duplicate scope ${option.scope}`);
    scopes.add(option.scope);
  }
}

/** Compiles Vera's sentence from the player's real teaching episode; it does not choose its width. */
export function compileMemoryDraft(
  episode: TeachingEpisode,
  scenario: ScenarioDefinition,
): MemoryDraft {
  const source = scenario.teachingSource;
  if (!source) throw new Error(`${scenario.id} is not a teaching source`);
  const usedFacts = validateTeachingEpisode(episode, scenario);
  if (!source.cueSignals.some((signal) => hasSignal(usedFacts, signal))) {
    throw new Error("teaching episode did not use a fact that can cue this memory");
  }

  const sentence = source.notebookDraft ?? FALLBACK_SENTENCE;
  validateScopeOptions(sentence.scopeOptions);
  const restorationFacts = usedFacts.filter((fact) =>
    fact.signal === "restoration_before_need"
      || fact.signal === "restoration_after_need"
      || fact.signal === "whole_unit_before_need",
  );
  const initialNotes: PageNote[] = restorationFacts.length > 0
    ? [{
        id: `${source.familyId}-source-restoration`,
        kind: "restoration",
        sourceCaseId: scenario.id,
        sourceFactIds: restorationFacts.map((fact) => fact.id),
        sentence: "补这件东西，也得赶上客户真正需要恢复使用的时间。",
      }]
    : [];

  return {
    familyId: source.familyId,
    sourceCaseId: scenario.id,
    sourceFactIds: [...episode.usedFactIds],
    before: sentence.before,
    editablePhrase: sentence.editablePhrase,
    after: sentence.after,
    scopeOptions: sentence.scopeOptions.map((option) => ({
      ...option,
      requiredSignals: [...option.requiredSignals],
      requiredTags: [...option.requiredTags],
    })),
    initialNotes,
    compiledFrom: {
      ...episode,
      actionSequence: [...episode.actionSequence],
      usedFactIds: [...episode.usedFactIds],
    },
  };
}

/** Saves the selected phrase width as an immutable first notebook page. */
export function saveMemoryDraft(
  draft: MemoryDraft,
  scope: NotebookPageVersion["scope"],
  id: string,
): NotebookPageVersion {
  requireNonEmpty(id, "page id");
  const option = draft.scopeOptions.find((candidate) => candidate.scope === scope);
  if (!option) throw new Error(`memory draft does not offer scope ${scope}`);

  return {
    id,
    familyId: draft.familyId,
    parentPageId: null,
    sourceCaseId: draft.sourceCaseId,
    sourceFactIds: [...draft.sourceFactIds],
    sentence: `${draft.before}${option.phrase}${draft.after}`,
    scope,
    selectedPhrase: option.phrase,
    requiredSignals: [...option.requiredSignals],
    requiredTags: [...option.requiredTags],
    preferredAction: draft.compiledFrom.finalAction,
    notes: draft.initialNotes.map((note) => ({ ...note, sourceFactIds: [...note.sourceFactIds] })),
    compiledFrom: {
      ...draft.compiledFrom,
      actionSequence: [...draft.compiledFrom.actionSequence],
      usedFactIds: [...draft.compiledFrom.usedFactIds],
    },
  };
}

/** Adds one sourced sentence below the page without mutating the parent page. */
export function appendPageNote(
  page: NotebookPageVersion,
  input: AppendPageNoteInput,
): NotebookPageVersion {
  requireNonEmpty(input.id, "note id");
  requireNonEmpty(input.sourceCaseId, "note sourceCaseId");
  requireNonEmpty(input.sentence, "note sentence");
  if (page.notes.some((note) => note.id === input.id)) throw new Error(`page already contains note ${input.id}`);
  if (input.sourceFactIds.length === 0) throw new Error("page note must cite at least one fact");
  if (new Set(input.sourceFactIds).size !== input.sourceFactIds.length) {
    throw new Error("page note contains duplicate source facts");
  }
  const nextVersionId = input.nextVersionId ?? `${page.id}+${input.id}`;
  requireNonEmpty(nextVersionId, "nextVersionId");
  if (nextVersionId === page.id) throw new Error("nextVersionId must differ from the parent page");

  return {
    ...page,
    id: nextVersionId,
    parentPageId: page.id,
    sourceFactIds: [...page.sourceFactIds],
    requiredSignals: [...page.requiredSignals],
    requiredTags: [...page.requiredTags],
    notes: [
      ...page.notes,
      {
        id: input.id,
        kind: input.kind,
        sourceCaseId: input.sourceCaseId,
        sourceFactIds: [...input.sourceFactIds],
        sentence: input.sentence,
      },
    ],
  };
}

/** Crosses out only the newest note and records that act as another immutable page version. */
export function strikeLastNote(
  page: NotebookPageVersion,
  nextVersionId?: string,
): NotebookPageVersion {
  const removed = page.notes.at(-1);
  if (!removed) throw new Error("cannot strike a note from an empty page");
  const id = nextVersionId ?? `${page.id}-without-${removed.id}`;
  requireNonEmpty(id, "nextVersionId");
  if (id === page.id) throw new Error("nextVersionId must differ from the parent page");

  return {
    ...page,
    id,
    parentPageId: page.id,
    sourceFactIds: [...page.sourceFactIds],
    requiredSignals: [...page.requiredSignals],
    requiredTags: [...page.requiredTags],
    notes: page.notes.slice(0, -1),
  };
}

/** Derives the honest ledger shown on a page; bad uses keep their follow-up cost visible. */
export function deriveUsageSummary(
  page: NotebookPageVersion,
  simulations: readonly CaseSimulation[],
  noPageSimulations: readonly CaseSimulation[] = [],
): PageUsageSummary {
  const baselines = new Map(noPageSimulations.map((simulation) => [simulation.scenarioId, simulation]));
  const hasBaselineSet = noPageSimulations.length > 0;
  const uses = simulations.flatMap((simulation) => {
    const recalled = simulation.decisions.some((decision) => decision.trace.recalledPageId === page.id);
    if (!recalled) return [];
    const appliedNoteIds = unique(simulation.decisions.flatMap((decision) => decision.trace.appliedNoteIds));
    const baseline = baselines.get(simulation.scenarioId);
    return [{
      caseId: simulation.scenarioId,
      pageId: page.id,
      appliedNoteIds,
      action: simulation.outcome.action,
      cashSpent: simulation.outcome.consequences.tradeoffs.cashSpent,
      followupWork: simulation.outcome.consequences.tradeoffs.followupWork,
      factsResolved: simulation.outcome.consequences.hardConstraints.factsResolved,
      cashSavedVsNoPage: baseline
        ? baseline.outcome.consequences.tradeoffs.cashSpent
          - simulation.outcome.consequences.tradeoffs.cashSpent
        : null,
    }];
  });
  const completeBaseline = hasBaselineSet && uses.every((use) => use.cashSavedVsNoPage !== null);

  return {
    pageId: page.id,
    useCount: uses.length,
    caseIds: uses.map((use) => use.caseId),
    totalCashSpent: uses.reduce((total, use) => total + use.cashSpent, 0),
    totalFollowupWork: uses.reduce((total, use) => total + use.followupWork, 0),
    unresolvedCount: uses.filter((use) => !use.factsResolved).length,
    cashSavedVsNoPage: completeBaseline
      ? uses.reduce((total, use) => total + (use.cashSavedVsNoPage ?? 0), 0)
      : null,
    uses,
  };
}

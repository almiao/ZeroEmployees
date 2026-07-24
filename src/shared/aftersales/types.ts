export type ContractPhase = "trial" | "full";

export type GameStage =
  | "welcome"
  | "teaching"
  | "trial_review"
  | "trial_settlement"
  | "remediation"
  | "expansion"
  | "full_one_review"
  | "full_two_review"
  | "final";

export type ProductFamily = "small_appliance" | "large_appliance" | "digital_3c" | "smart_home";

export type ProblemKind = "delivery" | "usability" | "quality" | "remedy" | "history_conflict";

export type EvidenceKind =
  | "customer"
  | "order"
  | "logistics"
  | "photo"
  | "device"
  | "account"
  | "policy";

export type AftersalesAction =
  | "remote_guide"
  | "verify"
  | "reship_part"
  | "recall_and_reship"
  | "onsite_service"
  | "repair"
  | "loaner"
  | "replace"
  | "return"
  | "price_protect"
  | "isolate"
  | "escalate";

export interface CompanyState {
  readonly cash: number;
  readonly loanBalance: number;
}

export interface ContractDefinition {
  readonly id: string;
  readonly phase: ContractPhase;
  readonly caseCount: number;
  readonly dispositionBudget: number;
  readonly serviceFee: number;
  readonly operatingCost: number;
  readonly onTimeTarget: number;
  readonly satisfactionTarget: number;
  readonly maxRepeatCases: number;
  readonly efficiencyLine: number;
  readonly qualityBonus: number;
  readonly efficiencyBonus: number;
  readonly metricPenalty: number;
  readonly incidentPenalty: number;
}

export interface ContractMetrics {
  readonly onTimeCount: number;
  readonly satisfiedCount: number;
  readonly repeatCaseCount: number;
  readonly majorIncidentCount: number;
  readonly dispositionSpend: number;
}

export interface ContractSettlement {
  readonly recognizedServiceFee: number;
  readonly qualityBonus: number;
  readonly efficiencyBonus: number;
  readonly penalties: number;
  readonly budgetOverage: number;
  readonly deliveryProfit: number;
  readonly passed: boolean;
  readonly terminated: boolean;
  readonly reasons: readonly string[];
}

export type ExperienceScope = "exact" | "bounded" | "broad";

export interface ExperienceOption {
  readonly scope: ExperienceScope;
  readonly sentence: string;
  readonly problemKinds: readonly ProblemKind[];
  readonly requiredEvidence: readonly EvidenceKind[];
  readonly requiredFlags: readonly string[];
  readonly actionLadder: readonly AftersalesAction[];
  readonly autonomousSpendCap: number;
  readonly escalationFlags: readonly string[];
  /** 深单教学：欧拉下次必须逐项执行的字段核对。 */
  readonly requiredChecks?: readonly string[];
  /** 这页公司经验解释、压缩了哪些甲方手册条款。 */
  readonly manualClauseIds?: readonly string[];
}

export interface ExperiencePage {
  readonly id: string;
  readonly parentPageIds: readonly string[];
  readonly sourceCaseIds: readonly string[];
  readonly sentence: string;
  readonly option: ExperienceOption;
  readonly manualVersion?: string;
  readonly staleReason?: string | null;
}

export interface NotebookVersion {
  readonly id: string;
  readonly parentId: string | null;
  readonly activePageIds: readonly string[];
  readonly pagesById: Readonly<Record<string, ExperiencePage>>;
  readonly usedTeachingWindows: readonly string[];
}

export interface AuthorityState {
  readonly enabledTools: readonly string[];
  readonly actionCaps: Readonly<Partial<Record<AftersalesAction, number>>>;
}

export interface AuthorizationUse {
  readonly action: AftersalesAction;
  readonly cost: number;
  readonly tool: string | null;
  readonly authorityCap: number | null;
  readonly mode: "autonomous" | "owner";
}

export interface CaseRouteStep {
  readonly action: AftersalesAction;
  readonly cost: number;
}

export type ChatAttachmentKind = "order" | "image" | "video" | "document" | "device" | "logistics";

export interface ChatAttachment {
  readonly kind: ChatAttachmentKind;
  readonly label: string;
  readonly detail: string;
  readonly evidenceId?: string;
  readonly image?: string;
}

export interface CustomerServiceLine {
  readonly speaker: "customer" | "vera" | "owner" | "system";
  readonly text: string;
  readonly attachments?: readonly ChatAttachment[];
}

export interface CaseAttempt {
  readonly action: AftersalesAction;
  readonly mode: "autonomous" | "owner";
  readonly correctionAnchor: string | null;
  /** 老板在真实输入框中发出的原话；旧存档没有该字段。 */
  readonly ownerReply?: string | null;
}

export interface DeepCaseAuditEntry {
  readonly findingId: string;
  readonly kind: "conflict" | "insufficient" | "support";
  readonly flag: string;
  readonly statement: string;
  readonly clauseId: string | null;
}

export interface CaseRoute {
  readonly action: AftersalesAction;
  readonly cost: number;
  readonly steps: readonly CaseRouteStep[];
  readonly restoresUse: boolean;
  readonly onTime: boolean;
  readonly satisfied: boolean;
  readonly repeatCase: boolean;
  readonly majorIncident: boolean;
  readonly summary: string;
  readonly outcomeTranscript: readonly CustomerServiceLine[];
}

export interface AftersalesCaseDefinition {
  readonly id: string;
  readonly phase: "trial" | "full_one" | "full_two";
  readonly customer: string;
  readonly title: string;
  readonly productFamily: ProductFamily;
  readonly problemKinds: readonly ProblemKind[];
  readonly evidence: readonly EvidenceKind[];
  readonly flags: readonly string[];
  readonly transcript: readonly CustomerServiceLine[];
  readonly routes: readonly CaseRoute[];
  readonly efficientAction: AftersalesAction;
  readonly teachingOptions?: readonly ExperienceOption[];
  readonly depth?: "routine" | "deep" | "echo";
  readonly modelId?: "x7" | "air" | "buds" | "charger" | "band";
  /** 作者化回声：同一条经验在分布变化后的必查项与正/负路线。 */
  readonly echo?: {
    readonly sourceCaseId: string;
    readonly checkMap: readonly {
      readonly sourceCheck: string;
      readonly echoFindingId: string;
    }[];
    readonly completeAction: AftersalesAction;
    readonly incompleteAction: AftersalesAction;
  };
}

export interface CaseRun {
  readonly scenarioId: string;
  readonly status: "completed" | "owner_pending";
  readonly action: AftersalesAction;
  readonly dispositionSpend: number;
  readonly onTime: boolean;
  readonly satisfied: boolean;
  readonly repeatCase: boolean;
  readonly majorIncident: boolean;
  readonly restoresUse: boolean;
  readonly recalledPageId: string | null;
  readonly rationale: string;
  readonly summary: string;
  readonly authorizationUses: readonly AuthorizationUse[];
  /** Optional for compatibility with saves created before recoverable conversations existed. */
  readonly attempts?: readonly CaseAttempt[];
  readonly verificationRecord?: readonly DeepCaseAuditEntry[];
  readonly citedClauseIds?: readonly string[];
  readonly responseTurns?: number;
  readonly qualityAuditPassed?: boolean;
}

export interface GuidedTeachingChoices {
  readonly critiqueId: string;
  readonly answers: Readonly<Record<string, string>>;
}

export interface SimulationInput {
  readonly scenario: AftersalesCaseDefinition;
  readonly notebook: NotebookVersion;
  readonly authority: AuthorityState;
  readonly budgetRemaining: number;
}

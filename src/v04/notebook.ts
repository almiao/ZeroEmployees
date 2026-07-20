import type {
  AftersalesAction,
  AuthorityState,
  ExperienceOption,
  ExperiencePage,
  NotebookVersion,
} from "./types";
import { SERVICE_MANUAL } from "./manual";

export const REQUIRED_TOOL_BY_ACTION: Readonly<Partial<Record<AftersalesAction, string>>> = {
  verify: "evidence_lookup",
  remote_guide: "remote_guidance",
  reship_part: "part_dispatch",
  recall_and_reship: "logistics_recall",
  onsite_service: "onsite_network",
  repair: "repair_network",
  loaner: "loaner_network",
  replace: "replacement_channel",
  return: "return_channel",
  price_protect: "compensation_channel",
};

export function createNotebook(id: string): NotebookVersion {
  return {
    id,
    parentId: null,
    activePageIds: [],
    pagesById: {},
    usedTeachingWindows: [],
  };
}

export function saveExperience(
  book: NotebookVersion,
  input: {
    readonly pageId: string;
    readonly bookId: string;
    readonly teachingWindowId: string;
    readonly sourceCaseId: string;
    readonly option: ExperienceOption;
  },
): NotebookVersion {
  if (book.pagesById[input.pageId]) {
    throw new Error(`经验页 ${input.pageId} 已经存在`);
  }
  if (book.usedTeachingWindows.includes(input.teachingWindowId)) {
    throw new Error(`教学窗口 ${input.teachingWindowId} 已经使用`);
  }

  const option: ExperienceOption = {
    scope: input.option.scope,
    sentence: input.option.sentence,
    problemKinds: [...input.option.problemKinds],
    requiredEvidence: [...input.option.requiredEvidence],
    requiredFlags: [...input.option.requiredFlags],
    actionLadder: [...input.option.actionLadder],
    autonomousSpendCap: input.option.autonomousSpendCap,
    escalationFlags: [...input.option.escalationFlags],
    requiredChecks: input.option.requiredChecks ? [...input.option.requiredChecks] : undefined,
    manualClauseIds: input.option.manualClauseIds ? [...input.option.manualClauseIds] : undefined,
  };
  const page: ExperiencePage = {
    id: input.pageId,
    parentPageIds: [],
    sourceCaseIds: [input.sourceCaseId],
    sentence: option.sentence,
    option,
    manualVersion: SERVICE_MANUAL.version,
    staleReason: null,
  };

  return {
    id: input.bookId,
    parentId: book.id,
    activePageIds: [...book.activePageIds, page.id],
    pagesById: { ...book.pagesById, [page.id]: page },
    usedTeachingWindows: [...book.usedTeachingWindows, input.teachingWindowId],
  };
}

export function applySupplementNotice(
  book: NotebookVersion,
  noticeId: string,
): NotebookVersion {
  const notice = SERVICE_MANUAL.supplements.find(({ id }) => id === noticeId);
  if (!notice) throw new Error(`补充通知不存在：${noticeId}`);
  let changed = false;
  const pagesById = { ...book.pagesById };
  for (const pageId of book.activePageIds) {
    const page = book.pagesById[pageId];
    if (!page || page.staleReason) continue;
    if (!page.option.manualClauseIds?.some((id) => notice.affectedClauseIds.includes(id))) {
      continue;
    }
    changed = true;
    pagesById[pageId] = {
      ...page,
      staleReason: `${notice.title}已生效：${notice.text}`,
    };
  }
  return changed ? { ...book, pagesById } : book;
}

export function acknowledgeSupplement(
  book: NotebookVersion,
  pageId: string,
): NotebookVersion {
  const page = book.pagesById[pageId];
  if (!page || !book.activePageIds.includes(pageId)) {
    throw new Error(`在用经验页不存在：${pageId}`);
  }
  if (!page.staleReason) throw new Error("这页经验没有待复核的补充通知");
  return {
    ...book,
    pagesById: {
      ...book.pagesById,
      [pageId]: { ...page, staleReason: null, manualVersion: SERVICE_MANUAL.version },
    },
  };
}

export function canExecute(
  action: AftersalesAction,
  cost: number,
  option: ExperienceOption,
  authority: AuthorityState,
): boolean {
  const authorityCap = authority.actionCaps[action];
  const requiredTool = REQUIRED_TOOL_BY_ACTION[action];

  return (
    Number.isFinite(cost) &&
    cost >= 0 &&
    authorityCap !== undefined &&
    (!requiredTool || authority.enabledTools.includes(requiredTool)) &&
    cost <= authorityCap &&
    cost <= option.autonomousSpendCap
  );
}

export const INITIAL_TRIAL_AUTHORITY: AuthorityState = {
  enabledTools: [
    "evidence_lookup",
    "remote_guidance",
    "part_dispatch",
    "logistics_recall",
    "compensation_channel",
  ],
  actionCaps: {
    verify: 100,
    remote_guide: 20,
    reship_part: 100,
    recall_and_reship: 160,
    price_protect: 100,
    isolate: 0,
  },
};

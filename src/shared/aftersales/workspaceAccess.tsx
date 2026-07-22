import { createContext, useContext, type ReactNode, type RefObject } from "react";

interface WorkspaceAccessValue {
  readonly notebookOpen: boolean;
  readonly onToggleNotebook: () => void;
  readonly notebookTriggerRef: RefObject<HTMLButtonElement | null>;
  readonly stalePageCount: number;
}

const WorkspaceAccessContext = createContext<WorkspaceAccessValue | null>(null);

export function WorkspaceAccessProvider({ value, children }: {
  readonly value: WorkspaceAccessValue;
  readonly children: ReactNode;
}) {
  return <WorkspaceAccessContext.Provider value={value}>{children}</WorkspaceAccessContext.Provider>;
}

export function useWorkspaceAccess(): WorkspaceAccessValue | null {
  return useContext(WorkspaceAccessContext);
}

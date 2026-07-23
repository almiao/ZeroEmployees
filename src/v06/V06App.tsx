import { CaseRenderer } from "../shared/caseSpec/CaseRenderer";
import { CASE_SPECS, caseSpecById } from "../shared/caseSpec/cases";
import { caseSpecForRuntimeId, runtimeIdForCaseSpecId } from "../shared/caseSpec/runtimeAdapter";
import { V05App } from "../v05/V05App";
import { V04_CASES } from "../shared/aftersales/scenarios";
import { createShift } from "../v05/engine";
import type { ShiftTicketProfile } from "../v05/types";

function MissingCase({ id }: { readonly id: string }) {
  return (
    <main className="case-runtime-shell">
      <section className="case-brief" role="alert">
        <div className="case-id-chip">404</div>
        <div>
          <p>CASE NOT FOUND</p>
          <h1>没有找到 {id}</h1>
          <strong>当前已迁入：{CASE_SPECS.map((caseSpec) => caseSpec.id).join("、")}</strong>
        </div>
      </section>
    </main>
  );
}

/** V0.6：case 数据注册表 + 单一通用渲染器。 */
export function V06App() {
  const params = new URLSearchParams(window.location.search);
  const previewId = params.get("preview");
  if (previewId) {
    const previewSpec = caseSpecById(previewId);
    return previewSpec ? <CaseRenderer caseSpec={previewSpec} /> : <MissingCase id={previewId} />;
  }

  const requestedId = params.get("case");
  const initialCaseId = requestedId ? runtimeIdForCaseSpecId(requestedId) : "t01";
  if (requestedId && !initialCaseId) return <MissingCase id={requestedId} />;
  const requestedSpec = requestedId ? caseSpecById(requestedId) : undefined;
  const legacyScenario = initialCaseId ? V04_CASES.find(({ id }) => id === initialCaseId) : undefined;
  const requestedScenario = requestedSpec && legacyScenario ? {
    ...legacyScenario,
    customer: requestedSpec.card.customer.split(/[，,]/)[0].trim(),
    title: requestedSpec.card.title,
    transcript: [
      { speaker: "customer" as const, text: requestedSpec.opening.customerSays },
      { speaker: "vera" as const, text: "订单与当前已揭示材料已经整理到后台，请结合来源完成核验。" },
    ],
  } : legacyScenario;
  const requestedProfile: ShiftTicketProfile | undefined = requestedSpec && requestedScenario ? {
    caseId: requestedScenario.id,
    arrivesAt: 0,
    dueAt: 30,
    ownerMinutes: 8,
    eulerMinutes: 3,
    manualClauseId: "1.1",
    recommendedCheck: requestedSpec.evidence[0]?.content ?? requestedSpec.card.publicSummary,
    customerRole: `你是${requestedScenario.customer}。${requestedSpec.opening.customerSays}`,
    customerGoal: requestedSpec.card.publicSummary,
  } : undefined;
  return <V05App
    caseSpecForRuntimeId={caseSpecForRuntimeId}
    initialCaseId={initialCaseId}
    versionLabel="V0.6"
    createShiftState={requestedScenario && requestedProfile
      ? () => createShift([requestedScenario], [requestedProfile])
      : undefined}
  />;
}

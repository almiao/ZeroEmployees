import { CaseRenderer } from "../shared/caseSpec/CaseRenderer";
import { CASE_SPECS, caseSpecById } from "../shared/caseSpec/cases";
import { V05App } from "../v05/V05App";
import { createShift } from "../v05/engine";
import { profileForCaseSpec } from "../v05/content";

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
  const requestedSpec = requestedId ? caseSpecById(requestedId) : undefined;
  if (requestedId && !requestedSpec) return <MissingCase id={requestedId} />;
  const initialCaseId = requestedSpec?.id ?? "C01";
  const requestedProfile = requestedSpec
    ? { ...profileForCaseSpec(requestedSpec), arrivesAt: 0, dueAt: 30 }
    : undefined;
  return <V05App
    initialCaseId={initialCaseId}
    versionLabel="V0.6"
    createShiftState={requestedSpec && requestedProfile
      ? () => createShift([requestedSpec], [requestedProfile])
      : undefined}
  />;
}

import { V05App } from "./v05/V05App";
import { V06App } from "./v06/V06App";
import "./shared/aftersales/styles.css";
import "./shared/caseSpec/styles.css";
import "./v05/styles.css";

export default function App() {
  const requestedVersion = new URLSearchParams(window.location.search).get("version");
  return requestedVersion === "v05" ? <V05App /> : <V06App />;
}

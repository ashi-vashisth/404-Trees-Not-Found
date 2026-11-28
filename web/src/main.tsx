import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

// Default: the real-map site analysis (web/src/site).
// ?survey = B's survey demo, ?fleet = drone fleet overview, ?overview = earlier scan view.
const params = new URLSearchParams(location.search);
const View = params.has("overview")
  ? lazy(() => import("./Overview").then(module => ({ default: module.App })))
  : params.has("fleet")
    ? lazy(() => import("./fleet/Fleet").then(module => ({ default: module.Fleet })))
    : params.has("survey")
      ? lazy(() => import("./flight/Flight").then(module => ({ default: module.SurveyDemo })))
      : lazy(() => import("./site/SiteApp").then(module => ({ default: module.SiteApp })));

createRoot(document.getElementById("root")!).render(
  <Suspense fallback={<p role="status">Loading the street scene…</p>}><View /></Suspense>
);

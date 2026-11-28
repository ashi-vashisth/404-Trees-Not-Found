import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

// Default (and ?site=R01..R04): whole-site drone survey with the planting report.
// ?street = Sukhumvit street scan, ?fleet = drone fleet overview, ?overview = earlier scan view.
const params = new URLSearchParams(location.search);
const View = params.has("overview")
  ? lazy(() => import("./Overview").then(module => ({ default: module.App })))
  : params.has("fleet")
    ? lazy(() => import("./fleet/Fleet").then(module => ({ default: module.Fleet })))
    : params.has("street")
      ? lazy(() => import("./site/SiteApp").then(module => ({ default: module.SiteApp })))
      : lazy(() => import("./site/SurveyApp").then(module => ({ default: module.SurveyApp })));

createRoot(document.getElementById("root")!).render(
  <Suspense fallback={<p role="status">Loading the street scene…</p>}><View /></Suspense>
);

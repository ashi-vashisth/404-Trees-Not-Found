import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

// Default: Thailand map of candidate sites ranked by impact. ?site=R01..R04: drone survey with the report.
// ?street = street scan, ?sponsor = sponsor dashboard, ?fleet = drone fleet overview, ?overview = earlier scan view.
const params = new URLSearchParams(location.search);
const View = params.has("doctor")
  ? lazy(() => import("./site/TreeDoctor").then(module => ({ default: module.TreeDoctor })))
  : params.has("field")
  ? lazy(() => import("./site/FieldCode").then(module => ({ default: module.FieldCode })))
  : params.has("overview")
  ? lazy(() => import("./Overview").then(module => ({ default: module.App })))
  : params.has("fleet")
    ? lazy(() => import("./fleet/Fleet").then(module => ({ default: module.Fleet })))
    : params.has("street")
      ? !params.has("replay") && (import.meta.env.VITE_FREE_DEMO === "1" || !params.has("photos"))
        ? lazy(() => import("./site/RoadScan").then(module => ({ default: module.RoadScan })))
        : lazy(() => import("./site/SiteApp").then(module => ({ default: module.SiteApp })))
      : params.has("sponsor")
        ? lazy(() => import("./site/SponsorApp").then(module => ({ default: module.SponsorApp })))
        : params.has("site") || params.has("survey")
          ? lazy(() => import("./site/SurveyApp").then(module => ({ default: module.SurveyApp })))
          : lazy(() => import("./site/ThailandApp").then(module => ({ default: module.ThailandApp })));

createRoot(document.getElementById("root")!).render(
  <Suspense fallback={<p role="status">Loading the street scene…</p>}><View /></Suspense>
);

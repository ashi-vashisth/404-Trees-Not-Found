import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const View = new URLSearchParams(location.search).has("overview")
  ? lazy(() => import("./Overview").then(module => ({ default: module.App })))
  : lazy(() => import("./fleet/Fleet").then(module => ({ default: module.Fleet })));

createRoot(document.getElementById("root")!).render(
  <Suspense fallback={<p role="status">Loading the street scene…</p>}><View /></Suspense>
);

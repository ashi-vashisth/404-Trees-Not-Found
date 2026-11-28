import { useEffect, useState } from "react";
import type { Cell } from "../flight/geography";
import type { SurveyTree } from "./surveyPlan";

interface Review {
  verdict: string;
  assessment: string;
  field_check: string;
  model: string;
  aerial: boolean;
  frame?: { greenPct: number } | null;
}

export function SurveyReview({ site, center, cells, trees, complete }: {
  site: string; center: number[]; cells: Cell[]; trees: SurveyTree[]; complete: boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setReview(null);
    setError("");
    if (!complete) return;
    const controller = new AbortController();
    const codes = { candidate: "C", blocked: "B", review: "?" };
    const rows = Array.from({ length: 25 }, () => Array<string>(40));
    for (const cell of cells) rows[cell.row][cell.col] = codes[cell.verdict];
    const planting = trees.map(tree => ({
      row: Math.round((tree.z + 48) / 4), col: Math.round((tree.x + 78) / 4),
    }));
    async function requestReview() {
      const response = await fetch("/api/survey/review", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ site, center: site === "C" ? center : undefined, rows: rows.map(row => row.join("")), planting }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const issue = await response.json().catch(() => null);
        throw new Error(typeof issue?.detail === "string" && response.status !== 404
          ? issue.detail : "Start the survey API and try again.");
      }
      const result: Review = await response.json();
      if (!controller.signal.aborted) setReview(result);
    }
    requestReview().catch(cause => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not reach the survey API.");
    });
    return () => controller.abort();
  }, [site, center, cells, trees, complete, attempt]);

  const title = import.meta.env.VITE_FREE_DEMO === "1" ? "Survey grid review" : "AI survey review";
  return <section className="survey-review" aria-label={title}>
    <h2>{title}</h2>
    <div aria-live="polite">
      {review ? <>
        <strong>{review.verdict}</strong>
        <p>{review.assessment}</p>
        <p><b>Field check</b> · {review.field_check}</p>
        {review.frame && <p className="meta">OpenCV measured {review.frame.greenPct}% green pixels in the aerial image.</p>}
        <p className="meta">{review.model} · {review.aerial ? "Survey grid and Esri aerial imagery" : "Survey grid only"}</p>
      </> : error ? <>
        <p>{error}</p>
        <button className="primary" onClick={() => setAttempt(n => n + 1)}>Retry AI review</button>
      </> : <p>{complete ? "Reviewing the mapped cells and proposed planting locations…" : "When the drones finish, the reviewer checks the planting plan against the mapped ground."}</p>}
    </div>
  </section>;
}

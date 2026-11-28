import { useEffect, useState } from "react";
import { FramePreview } from "./FramePreview";
import type { SurvivalCheck } from "../../../shared/types";

type PhotoResult = Omit<SurvivalCheck, "spotId"> & { observation: string };
const labels = { alive: "Looks healthy", stressed: "Shows signs of stress", dead: "Possibly dead", unclear: "Can’t tell from this photo" };

export function PhotoHealthCheck({onResult, onSelect, aerial}: {
  aerial?: string;
  onResult?: (result: PhotoResult, file: File) => void;
  onSelect?: (file: File | null) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [result, setResult] = useState<PhotoResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function assess() {
    if (!file || busy) return;
    setBusy(true); setError(""); setResult(null);
    try {
      const body = new FormData(); body.append("photo", file);
      const response = await fetch("/api/tree/health", {method: "POST", body});
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) throw new Error(typeof data?.detail === "string" ? data.detail : "Photo check unavailable. Please retry.");
      setResult(data); onResult?.(data, file);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Photo check failed.");
    } finally { setBusy(false); }
  }

  if (import.meta.env.VITE_FREE_DEMO === "1") return <section className="photo-health" aria-label="Public photo inspection">
    <h2>Inspect a tree photo</h2>
    <p>This free demo uses OpenCV to measure colour, brightness and edge detail. AI health verdicts are available in the local app.</p>
    <label>Tree photo <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={e=>setFile(e.target.files?.[0] ?? null)}/></label>
    <FramePreview file={file} aerial={aerial}/>
  </section>;

  return <section className="photo-health" aria-label="Tree photo health check">
    <h2>Check a tree’s health</h2>
    <p>Choose a clear photo of the leaves, canopy or trunk. Send it for an AI assessment and a suggested next step.</p>
    <label>Tree photo <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={busy}
      onChange={e=>{
        const next = e.target.files?.[0] ?? null;
        const tooLarge = !!next && next.size > 10 * 1024 * 1024;
        setError(tooLarge ? "Choose a photo of 10 MiB or less." : ""); setResult(null);
        setFile(tooLarge ? null : next); onSelect?.(tooLarge ? null : next);
      }}/></label>
    {preview && <img className="photo-thumb" src={preview} alt="Selected tree photo"/>}
    <button type="button" className="primary" disabled={!file || busy} onClick={assess}>{busy ? "Assessing photo…" : "Assess tree health"}</button>
    {error && <p role="alert">{error}</p>}
    <div aria-live="polite">{result && <div className="photo-result"><strong>{labels[result.verdict]}</strong>
      <p>{result.observation}</p><p><b>Next step</b> · {result.advice}</p></div>}</div>
  </section>;
}

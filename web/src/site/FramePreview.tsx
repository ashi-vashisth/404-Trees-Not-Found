import { useEffect, useState } from "react";
import streetPhoto from "../map/previews/on-nut.jpg";

interface Measurement {
  greenPct: number;
  brightness: number;
  edgeVariance: number;
  preview: string;
}

export function FramePreview({ file, aerial }: { file: File | null; aerial?: string }) {
  const [sample, setSample] = useState(false);
  const [frame, setFrame] = useState<Measurement | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    setFrame(null); setError("");
    if (!file && !sample) return;
    const controller = new AbortController();
    async function measure() {
      const blob = file ?? await (await fetch(aerial ?? streetPhoto, {signal: controller.signal})).blob();
      const body = new FormData();
      body.append("photo", blob, file?.name ?? (aerial ? "site-overhead.jpg" : "on-nut.jpg"));
      const response = await fetch("/api/vision/frame", {method: "POST", body, signal: controller.signal});
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Could not read the photo.");
      if (!controller.signal.aborted) setFrame(data);
    }
    measure().catch(e => {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Photo analysis failed.");
    });
    return () => controller.abort();
  }, [file, sample, aerial]);

  return <div className="frame-preview"><h3>OpenCV frame inspection</h3>
    {!file && !sample && <button type="button" onClick={()=>setSample(true)}>{aerial ? "Inspect the overhead site view" : "Try the On Nut sample photo"}</button>}
    <div aria-live="polite">{error ? <p>{error}</p> : frame ? <figure>
      <img src={frame.preview} alt="Processed frame with green pixels in colour and the remaining pixels in grayscale"/>
      <figcaption>{file ? "Uploaded photo" : aerial ? "Overhead site view" : "On Nut street sample"} · {frame.greenPct}% green pixels</figcaption>
      <p className="meta">Mean brightness {frame.brightness}/255 · Edge variance {frame.edgeVariance}</p>
      <p className="meta">Green includes grass and other green objects. Edge variance measures local detail and can fall with blur.</p>
    </figure> : (file || sample) && <p>Measuring frame…</p>}</div>
  </div>;
}

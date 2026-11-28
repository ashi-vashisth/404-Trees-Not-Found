import { useCallback, useMemo, useState } from "react";
import SunCalc from "suncalc";
import { missions } from "../fleet/missions";
import { Flight } from "../flight/Flight";
import { assessSite, sites, type Verdict } from "../flight/geography";
import { sizeColors, sizeNames, species as catalog } from "../map/demo";
import { CO2_KG_PER_MATURE_TREE_YEAR, SHADE_DATE } from "./analysis";
import { planSurvey, summarise } from "./surveyPlan";
import "./site.css";

const fmt = (n: number, d = 0) => n.toLocaleString("en-GB", { maximumFractionDigits: d, minimumFractionDigits: d });
const clock = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;
const compass = (deg: number) => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(deg / 45) % 8];
const ground: Record<Verdict, string> = { candidate: "Open planting ground", blocked: "Mapped obstruction", review: "Needs a site visit" };
const groundColor: Record<Verdict, string> = { candidate: "#2f6b3a", blocked: "#b0503c", review: "#c99a2e" };

/** Janav's whole-site drone survey, with the planting report and shade simulation beside it. */
export function SurveyApp() {
  const query = new URLSearchParams(location.search);
  const mission = missions.find((m) => m.id === query.get("site")) ?? missions[0];
  const site = sites[mission.id];
  const [columns, setColumns] = useState(0);
  const [done, setDone] = useState(false);
  const [hour, setHour] = useState(15);
  const [years, setYears] = useState(10);

  const cells = useMemo(() => assessSite(site), [site]);
  const plan = useMemo(() => planSurvey(cells, site.center, catalog), [cells, site]);
  const seen = useMemo(() => cells.filter((c) => c.col < columns), [cells, columns]);
  const trees = useMemo(() => plan.filter((t) => Math.round((t.x + 78) / 4) < columns), [plan, columns]);
  const summary = useMemo(() => summarise(trees, years), [trees, years]);
  const date = useMemo(() => new Date(Date.UTC(2026, SHADE_DATE.month - 1, SHADE_DATE.day, Math.floor(hour) - 7, Math.round((hour % 1) * 60))), [hour]);
  const onProgress = useCallback((cols: number, finished: boolean) => { setColumns(cols); setDone(finished); }, []);
  const hooks = useMemo(() => ({ trees, years, date, onProgress }), [trees, years, date, onProgress]);

  const area = (v: Verdict) => seen.filter((c) => c.verdict === v).length * 16;
  const reasons = new Map<string, number>();
  seen.filter((c) => c.verdict !== "candidate").forEach((c) => reasons.set(c.reason, (reasons.get(c.reason) ?? 0) + 16));
  const sun = SunCalc.getPosition(date, site.center[1], site.center[0]);
  const sunAlt = (sun.altitude * 180) / Math.PI, sunDir = ((sun.azimuth * 180) / Math.PI + 180 + 360) % 360;

  return <div className="site survey-layout">
    <header className="site-head">
      <p className="wordmark"><span lang="th">ร่ม</span> Rom</p>
      <nav className="site-tabs" aria-label="Survey sites">{missions.map((m) =>
        <a key={m.id} href={`?site=${m.id}`} aria-current={m.id === mission.id ? "page" : undefined}>{m.title}</a>)}</nav>
      <a href="?street">Street scan</a>
      <a href="?fleet">Fleet view</a>
    </header>

    <aside className="report" aria-label="Site report">
      <header>
        <h1>{mission.title}, {mission.district}</h1>
        <p className="lede">{done || columns
          ? <><b>{summary.trees} trees</b> fit on the {fmt(area("candidate"))} m² of open ground{done ? " on this site" : " surveyed so far"}.</>
          : <>Press Start survey. Five drones map the 160 × 100 m site in 4 m cells.</>}</p>
        <p className="meta">{fmt(seen.length * 16)} of 16,000 m² surveyed · {seen.length} of 1,000 cells</p>
        <progress max={40} value={columns} aria-label="Survey progress" />
      </header>

      <section>
        <h2>Ground found</h2>
        <table className="sizes"><tbody>{(Object.keys(ground) as Verdict[]).map((v) =>
          <tr key={v}><th><i style={{ background: groundColor[v] }} />{ground[v]}</th><td>{fmt(area(v))} m²</td></tr>)}</tbody></table>
      </section>

      <section>
        <h2>Shade simulation</h2>
        <div className="sim inline">
          <label htmlFor="hour">Time <output>{clock(hour)}</output></label>
          <input id="hour" type="range" min={6} max={18.5} step={0.25} value={hour} onChange={(e) => setHour(Number(e.target.value))} />
          <label htmlFor="years">Tree age <output>{years} years</output></label>
          <input id="years" type="range" min={0} max={15} step={1} value={years} onChange={(e) => setYears(Number(e.target.value))} />
          <p>15 April. {sunAlt > 0 ? `Sun ${fmt(sunAlt)}° up in the ${compass(sunDir)}; shadows fall ${compass((sunDir + 180) % 360)}.` : "Sun below the horizon."}</p>
        </div>
      </section>

      <section>
        <h2>At year {years}</h2>
        <dl className="figures">
          <dt>Shade on the ground beside each tree, 09:00–17:00</dt><dd>{fmt(summary.shadeHours)} tree-hours a day</dd>
          <dt>Canopy</dt><dd>{fmt(summary.canopyM2)} m²</dd>
          <dt>CO₂ taken up (estimate)</dt><dd>{summary.co2KgYear < 1000 ? `${fmt(summary.co2KgYear)} kg` : `${fmt(summary.co2KgYear / 1000, 1)} t`} a year</dd>
          <dt>Native species</dt><dd>{Math.round(summary.nativeShare * 100)}% of trees</dd>
        </dl>
      </section>

      <section>
        <h2>Tree size</h2>
        <table className="sizes"><tbody>{(["large", "medium", "small"] as const).map((s) =>
          <tr key={s}><th><i style={{ background: sizeColors[s] }} />{sizeNames[s]}</th><td>{summary.bySize[s]}</td></tr>)}</tbody></table>
      </section>

      <section>
        <h2>What stops planting</h2>
        <table className="sizes"><tbody>{[...reasons].sort((a, b) => b[1] - a[1]).map(([r, m2]) =>
          <tr key={r}><th>{r}</th><td>{fmt(m2)} m²</td></tr>)}</tbody></table>
      </section>

      <section>
        <h2>Species</h2>
        <table className="sizes"><tbody>{summary.speciesMix.map(({ species: s, trees: n }) =>
          <tr key={s.id}><th><span lang="th">{s.thaiName}</span> <em>{s.latin}</em>{!s.native && " (non-native)"}</th><td>{n}</td></tr>)}</tbody></table>
      </section>

      <section className="method">
        <h2>Method</h2>
        <p>Ground comes from OpenStreetMap: buildings, roads, rail and water block a cell; farmland, woodland and unmapped land need a visit. Trees go on open ground only, largest first, one crown apart (at least 6 m), with the root zone fully on open ground. Shadows use the sun over Bangkok on 15 April. CO₂ uses {CO2_KG_PER_MATURE_TREE_YEAR} kg a year per mature tree, scaled by crown size. Species sizes are approximate.</p>
      </section>
    </aside>

    <main className="site-stage"><Flight mission={mission} hooks={hooks} /></main>
  </div>;
}

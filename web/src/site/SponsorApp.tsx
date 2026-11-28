import { useMemo, useState } from "react";
import { MONTHS, SITES, sampleTrees, type Status, type Tree } from "./plantedTrees";
import { canopyAt } from "../sim/growth";
import { CO2_KG_PER_MATURE_TREE_YEAR } from "./analysis";
import "./site.css";

/*
 * Sponsor dashboard. Everything here is SAMPLE data generated for the demo: it shows what a
 * sponsor sees after a year of monthly LINE/web photo check-ins, not real results.
 */

const fmt = (n: number, d = 0) => n.toLocaleString("en-GB", { maximumFractionDigits: d, minimumFractionDigits: d });
const STATUS: Record<Status, { label: string; icon: string; color: string }> = {
  alive: { label: "Alive", icon: "●", color: "var(--green)" },
  stressed: { label: "Needs water", icon: "▲", color: "var(--amber)" },
  dead: { label: "Replace", icon: "✕", color: "var(--red)" },
};

export function SponsorApp() {
  const trees = useMemo(sampleTrees, []);
  const [costPerTree, setCost] = useState(3000);
  const [hover, setHover] = useState<number | null>(null);
  const [treeId, setTreeId] = useState<string | null>(null);

  const last = 11;
  const now = (t: Tree) => t.checks[last].status;
  const alive = trees.filter((t) => now(t) !== "dead").length;
  const stressed = trees.filter((t) => now(t) === "stressed").length;
  const replaced = trees.filter((t) => t.replacedAt !== undefined).length;
  const originalSurvivors = trees.filter((t) => t.replacedAt === undefined && now(t) !== "dead").length;
  const monthly = MONTHS.map((_, m) => {
    const lost = trees.filter((t) => t.checks.slice(0, m + 1).some((c) => c.status === "dead")).length;
    return { m, survival: 100 * (1 - lost / trees.length), stressed: trees.filter((t) => t.checks[m].status === "stressed").length };
  });
  // Shade and carbon to date: young trees, so crown size from the growth curve at their age.
  const ageYears = 1;
  const shadeM2 = trees.reduce((s, t) => s + (now(t) === "dead" ? 0 : Math.PI * canopyAt(t.species, ageYears) ** 2), 0);
  const co2Kg = trees.reduce((s, t) => { const g = canopyAt(t.species, ageYears) / t.species.canopyRadiusM; return s + (now(t) === "dead" ? 0 : CO2_KG_PER_MATURE_TREE_YEAR * g * g); }, 0);
  const co2At10 = trees.reduce((s, t) => { const g = canopyAt(t.species, 10) / t.species.canopyRadiusM; return s + CO2_KG_PER_MATURE_TREE_YEAR * g * g; }, 0);
  const checksDone = trees.length * 12;
  const spent = (trees.length + replaced) * costPerTree;

  const bySpecies = [...new Set(trees.map((t) => t.species.id))].map((id) => {
    const list = trees.filter((t) => t.species.id === id);
    return { sp: list[0].species, n: list.length, survived: list.filter((t) => t.replacedAt === undefined && now(t) !== "dead").length };
  }).sort((a, b) => b.n - a.n);
  const bySite = SITES.map(([site]) => {
    const list = trees.filter((t) => t.site === site);
    return { site, n: list.length, alive: list.filter((t) => now(t) !== "dead").length, stressed: list.filter((t) => now(t) === "stressed").length };
  });
  const story = trees.find((t) => t.checks.some((c) => c.status === "stressed") && now(t) === "alive" && t.replacedAt === undefined)!;
  const shown = trees.find((t) => t.id === treeId) ?? story;

  // Survival line chart: one series, 0–100% axis zoomed to the data band.
  const W = 560, H = 200, P = { l: 40, r: 16, t: 12, b: 28 };
  const lo = Math.floor((Math.min(...monthly.map((d) => d.survival)) - 5) / 10) * 10;
  const x = (m: number) => P.l + (m / 11) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - lo) / (100 - lo)) * (H - P.t - P.b);
  const path = monthly.map((d, i) => `${i ? "L" : "M"}${x(d.m)},${y(d.survival)}`).join("");

  return <div className="site sponsor">
    <header className="site-head">
      <p className="wordmark">RootMap</p>
      <nav className="site-tabs" aria-label="Views">
        <a href="/">Thailand</a><a href="?site=R01">Drone surveys</a><a href="?street">Street scan</a>
        <a href="?sponsor" aria-current="page">Sponsor dashboard</a>
        <a href="?doctor">Tree Doctor</a><a href="?field">Drone code</a>
      </nav>
      <button type="button" className="primary" onClick={() => window.print()}>Export ESG report</button>
    </header>

    <main className="sponsor-body">
      <header className="sponsor-title">
        <p className="meta">Sample sponsor · 12 months of tracking · sample data for the demo</p>
        <h1><b>{fmt(alive)} of {fmt(trees.length)}</b> sponsored trees are alive today, after {replaced} replacements.</h1>
        <p className="lede">{fmt(100 * originalSurvivors / trees.length)}% of the original saplings survived their first year. Every tree has a photo check-in each month on LINE or the web, judged by the AI.</p>
      </header>

      <section className="sponsor-figures" aria-label="Key numbers">
        <dl className="figures">
          <dt>Trees sponsored</dt><dd>{fmt(trees.length)}</dd>
          <dt>Alive now</dt><dd>{fmt(alive)}</dd>
          <dt>Needing water now</dt><dd>{fmt(stressed)}</dd>
          <dt>Replaced under guarantee</dt><dd>{fmt(replaced)}</dd>
          <dt>First-year survival, original saplings</dt><dd>{fmt(100 * originalSurvivors / trees.length, 1)}%</dd>
          <dt>Photo check-ins received</dt><dd>{fmt(checksDone)}</dd>
          <dt>Canopy today (year 1)</dt><dd>{fmt(shadeM2)} m²</dd>
          <dt>CO₂ taken up this year (estimate)</dt><dd>{fmt(co2Kg)} kg</dd>
          <dt>CO₂ a year by year 10 (estimate)</dt><dd>{fmt(co2At10 / 1000, 1)} t</dd>
          <dt><label htmlFor="cost">Cost per tree incl. 2 years' care (THB, your assumption)</label></dt>
          <dd><input id="cost" type="number" min={0} step={100} value={costPerTree} onChange={(e) => setCost(Number(e.target.value) || 0)} /></dd>
          <dt>Spent so far, incl. replacements</dt><dd>฿{fmt(spent)}</dd>
          <dt>Cost per tree alive today</dt><dd>฿{fmt(spent / Math.max(1, alive))}</dd>
        </dl>
      </section>

      <section className="sponsor-chart">
        <h2>Survival of the original saplings, by month</h2>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Survival fell from 100% to ${fmt(monthly[11].survival, 1)}% over 12 months, mostly in the hot months March to May`}
          onMouseLeave={() => setHover(null)}>
          {[lo, (lo + 100) / 2, 100].map((v) => <g key={v}>
            <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} />
            <text x={P.l - 6} y={y(v) + 4} textAnchor="end" fontSize={11} fill="var(--muted)">{fmt(v)}%</text></g>)}
          <rect x={x(3)} width={x(5) - x(3)} y={P.t} height={H - P.t - P.b} fill="var(--amber)" opacity={0.08} />
          <text x={(x(3) + x(5)) / 2} y={P.t + 12} textAnchor="middle" fontSize={11} fill="var(--muted)">hot season</text>
          {monthly.map((d) => <text key={d.m} x={x(d.m)} y={H - 8} textAnchor="middle" fontSize={10} fill="var(--muted)">{d.m % 2 ? "" : MONTHS[d.m]}</text>)}
          <path d={path} fill="none" stroke="var(--green)" strokeWidth={2} />
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="var(--text)" strokeWidth={1} opacity={0.4} />}
          {monthly.map((d) => <circle key={d.m} cx={x(d.m)} cy={y(d.survival)} r={hover === d.m ? 5 : 4} fill="var(--green)" stroke="var(--panel)" strokeWidth={2} />)}
          {monthly.map((d) => <rect key={d.m} x={x(d.m) - 22} width={44} y={P.t} height={H - P.t - P.b} fill="transparent" onMouseEnter={() => setHover(d.m)} />)}
          <text x={x(11) - 4} y={y(monthly[11].survival) - 10} textAnchor="end" fontSize={12} fill="var(--text)">{fmt(monthly[11].survival, 1)}%</text>
        </svg>
        <p className="meta" aria-live="polite">{hover === null ? "Hover a month for details." :
          `${MONTHS[hover]}: ${fmt(monthly[hover].survival, 1)}% of original saplings alive · ${monthly[hover].stressed} trees flagged as needing water`}</p>
      </section>

      <section>
        <h2>By site</h2>
        <table className="sizes"><thead><tr><th></th><th>Trees</th><th>Alive</th><th>Need water</th></tr></thead>
          <tbody>{bySite.map((s) => <tr key={s.site}><th>{s.site}</th><td>{s.n}</td><td>{s.alive}</td><td>{s.stressed}</td></tr>)}</tbody></table>
      </section>

      <section>
        <h2>By species: which ones survive</h2>
        <table className="sizes"><thead><tr><th></th><th>Planted</th><th>First-year survival</th></tr></thead>
          <tbody>{bySpecies.map((s) => <tr key={s.sp.id}><th><span lang="th">{s.sp.thaiName}</span> <em>{s.sp.latin}</em>{s.sp.floodTolerant && " · flood-tolerant"}</th>
            <td>{s.n}</td><td>{fmt(100 * s.survived / s.n)}%</td></tr>)}</tbody></table>
      </section>

      <section className="history">
        <h2>Tree history: <select value={shown.id} onChange={(e) => setTreeId(e.target.value)} aria-label="Pick a tree">
          {trees.map((t) => <option key={t.id} value={t.id}>{t.id} · {t.species.thaiName} · {t.site}</option>)}</select></h2>
        <ol className="timeline">{shown.checks.map((c) => <li key={c.month}>
          <span className="when">{MONTHS[c.month]}</span>
          <span className="status" style={{ color: STATUS[c.status].color }}>{STATUS[c.status].icon} {STATUS[c.status].label}</span>
          <span>{shown.replacedAt === c.month ? "Replaced with a new sapling. " : ""}{c.note}</span></li>)}</ol>
      </section>

      <section className="method">
        <h2>About these numbers</h2>
        <p>Sample data generated for the demo: {trees.length} trees across 4 sites, planted December 2025, with a monthly photo check-in judged by the AI (alive, needs water, replace). Losses are higher in the March–May hot season and lower for flood-tolerant species, as in published urban-tree studies. Canopy and CO₂ use the growth curve and {CO2_KG_PER_MATURE_TREE_YEAR} kg a year per mature tree; both are estimates. Cost per tree is your input.</p>
      </section>
    </main>
  </div>;
}

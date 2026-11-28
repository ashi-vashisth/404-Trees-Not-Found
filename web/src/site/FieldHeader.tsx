export function FieldHeader({current}: {current: "doctor" | "field"}) {
  return <header className="site-head">
    <p className="wordmark">RootMap</p>
    <nav className="site-tabs" aria-label="Views"><a href="/">Thailand</a><a href="?site=R03">Drone surveys</a>
      <a href="?sponsor">Sponsor dashboard</a><a href="?doctor" aria-current={current==="doctor"?"page":undefined}>Tree Doctor</a>
      <a href="?field" aria-current={current==="field"?"page":undefined}>Drone code</a></nav>
  </header>;
}

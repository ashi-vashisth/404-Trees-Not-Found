import example from "../../examples/inspect_tree.py?raw";
import sourceUrl from "../../examples/inspect_tree.py?url";
import flight from "../flight/world.ts?raw";
import "./site.css";
import "./field.css";

import { FieldHeader } from "./FieldHeader";

export function FieldCode() {
  return <div className="site field-page"><FieldHeader current="field" />
    <main className="field-body">
      <header className="field-intro"><p className="district">Flight systems</p><h1>From simulation to field inspection</h1>
        <p>The demo flies five virtual drones over mapped ground. In the proposed field workflow, a pilot frames a registered tree, a companion camera captures its canopy, and RootMap returns a care recommendation.</p>
        <button className="primary" onClick={()=>window.print()}>Print pitch page</button></header>
      <div className="field-columns">
        <section><h2>Today · browser simulation</h2><p>Five simulated drones fly parallel lanes at a fixed altitude above the tallest mapped building. Each pass reveals 4 m cells. Mapped roads, buildings and open ground determine the initial planting plan.</p>
          <details><summary>View simulation source · TypeScript</summary><pre><code>{flight}</code></pre></details>
          <a href="?site=R03">Run the site survey →</a></section>
        <section><h2>Field prototype · camera check</h2><p>The pilot controls the aircraft. The operator supplies the tree ID. OpenCV measures colour, brightness and edge detail on each captured frame. The companion sends the photo to the tree-health API for care advice.</p>
          <a download="inspect_tree.py" href={sourceUrl}>Download Python source ↓</a></section>
      </div>
      <section className="field-snippet"><h2>OpenCV on the camera frame</h2>
        <p>Green pixels stay in colour in Tree Doctor’s preview. Roads, shadows and anything else outside the green range appear in grayscale. Green objects other than leaves can also match.</p>
        <pre><code>{example.slice(example.indexOf("    gray = cv2."), example.indexOf("    if preview:")).trimEnd()}</code></pre>
        <h2>Companion computer · Python</h2>
        <pre><code>{example.slice(example.indexOf("def check_tree"), example.indexOf('if __name__')).trim()}</code></pre>
        <p>Hardware integration is proposed. The example covers capture and reporting. A pilot handles flight and confirms which tree is in frame.</p>
        <details><summary>Run with an existing JPEG</summary><pre><code>python -m pip install httpx opencv-python-headless numpy pillow{"\n"}python inspect_tree.py --api http://127.0.0.1:8000 --tree T-001 --photo canopy.jpg</code></pre>
          <p>On a camera-equipped companion computer, use the reachable backend URL and omit <code>--photo</code> to trigger <code>rpicam-still</code>.</p></details>
      </section>
    </main></div>;
}

import { useEffect, useState } from "react";
import type { Symptom } from "./plantedTrees";
import scorch from "./symptoms/scorch.jpg";
import wilt from "./symptoms/wilt.jpg";
import yellow from "./symptoms/yellow.jpg";
import bare from "./symptoms/bare.jpg";
import trunk from "./symptoms/trunk.jpg";

const licenses = {
  "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
  "CC BY-SA 2.0": "https://creativecommons.org/licenses/by-sa/2.0/",
  "CC0": "https://creativecommons.org/publicdomain/zero/1.0/",
  "Public domain": "https://www.loc.gov/pictures/collection/matpc/rights.html",
};

const examples: Record<Symptom, { src: string; description: string; title: string; author: string; license: keyof typeof licenses }> = {
  scorch: {src: scorch, description: "Sun damage on a citrus leaf", title: "Citrus microcarpa - sunburnt leaf.jpg", author: "Eiku en exil", license: "CC BY-SA 4.0"},
  wilt: {src: wilt, description: "Wilted leaves hanging from an orange tree", title: "Agriculture, etc. Orange tree affected by the citrus disease. A close-up showing wilted leaves (Jaffa) LOC matpc.15612.jpg", author: "Matson Collection", license: "Public domain"},
  yellow: {src: yellow, description: "Yellow leaf tissue between green veins", title: "Chlorose sur robinier.jpg", author: "Moinats", license: "CC BY-SA 4.0"},
  bare: {src: bare, description: "A tree with a leafless crown", title: "A Lone Tree.jpg", author: "Cpraise", license: "CC0"},
  trunk: {src: trunk, description: "Splintered wood at a trunk break", title: "The broken end of the trunk of the fallen beech tree - geograph.org.uk - 1480214.jpg", author: "Chris Reynolds", license: "CC BY-SA 2.0"},
};

export function WarningPhoto({symptom, file, treeId}: {symptom?: Symptom; file?: File; treeId: string}) {
  const [upload, setUpload] = useState<{file: File; url: string}>();
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setUpload({file, url});
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const reference = symptom && examples[symptom];
  if (file && upload?.file === file) return <figure className="warning-photo">
    <img src={upload.url} alt={`Tree photo assessed for ${treeId}`}/>
    <figcaption>Inspection photo · {treeId}</figcaption>
  </figure>;
  if (!reference || file) return null;
  const source = "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(reference.title.replaceAll(" ", "_"));
  return <figure className="warning-photo">
    <img src={reference.src} alt={reference.description}/>
    <figcaption><strong>Reference photo</strong> · {reference.description}
      <small><a href={source}>{reference.author}</a> · <a href={licenses[reference.license]}>{reference.license}</a> · Resized</small>
    </figcaption>
  </figure>;
}

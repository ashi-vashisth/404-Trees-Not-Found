import type { Position, ScanEvent, ScanStarted, Species, SpotsFile, SpotSize } from "../../../shared/types";
import mockEvents from "../../../data/mock/events.jsonl?raw";
import mockFile from "../../../data/mock/spots.json";
import speciesFile from "../../../data/species.json";

export const sizes = ["large", "medium", "small", "none"] as const satisfies readonly SpotSize[];
export const sizeNames: Record<SpotSize, string> = {
  large: "Large", medium: "Medium", small: "Small", none: "No tree",
};
export const sizeColors: Record<SpotSize, string> = {
  large: "#168451", medium: "#f7d44b", small: "#ed8439", none: "#78838c",
};

const events: ScanEvent[] = mockEvents.trim().split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
const fixture = mockFile as SpotsFile;
export const mockStreet = fixture.streetName;
export const species = new Map((speciesFile as Species[]).map((entry) => [entry.id, entry]));

const cachedFiles = import.meta.glob<SpotsFile>("../../../data/cache/*.json", {
  eager: true, import: "default",
});
export const cachedStreets = Object.values(cachedFiles).sort((a, b) => a.streetName.localeCompare(b.streetName));

export function previewScan(file: SpotsFile, cached: boolean): ScanStarted {
  // The mock and cache files carry ordered sample points. Use them as the
  // approximate corridor until the scan endpoint supplies actual road geometry.
  const coordinates: Position[] = (cached ? file.spots.map((spot) => [spot.lng, spot.lat] as Position) :
    events.flatMap((event): Position[] => {
      if (event.type === "spot") return [[event.spot.lng, event.spot.lat]];
      if (event.type === "no_photo") return [[event.lng, event.lat]];
      return [];
    }));
  const progress = events.find((event) => event.type === "progress");
  return {
    scanId: cached ? file.streetId : "mock",
    streetId: file.streetId,
    streetName: file.streetName,
    line: { type: "LineString", coordinates },
    totalPoints: cached ? coordinates.length : progress?.total ?? coordinates.length,
    cached,
  };
}

export const mockScan = previewScan(fixture, false);

export function replayMock(onEvent: (event: ScanEvent) => void) {
  let index = 0;
  let timer: number;
  let cancelled = false;
  function next() {
    const event = events[index++];
    if (event) onEvent(event);
    if (!cancelled && index < events.length) timer = window.setTimeout(next, 1000);
  }
  next();
  return () => {
    cancelled = true;
    window.clearTimeout(timer);
  };
}

const photos = import.meta.glob<string>("../../../data/{mock,cache,raw}/**/*.{jpg,jpeg,png,webp,avif}", {
  eager: true, query: "?url", import: "default",
});

export function photoUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  return photos[`../../../${path.replace(/^\.\//, "")}`];
}

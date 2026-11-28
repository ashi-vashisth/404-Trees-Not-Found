// THE CONTRACT between pipeline/ (Python), web/src/map (B) and web/src/sim + web/src/features (C).
// Change only after all 3 agree, in its own "contract:" commit (see AGENTS.md §0).
// The Python side mirrors this in shared/schema.md.

// Minimal GeoJSON types so nothing here needs an npm dependency.
export type Position = [lng: number, lat: number];

export interface LineString {
  type: "LineString";
  coordinates: Position[];
}

export interface Polygon {
  type: "Polygon";
  coordinates: Position[][];
}

// ---- Spots & species ----

export type SpotSize = "large" | "medium" | "small" | "none";

export interface SpotConditions {
  pavementWidthM: number | null;   // estimated from street photo
  overheadWires: boolean;
  driveway: boolean;
  floodRisk: "low" | "medium" | "high";
  nearBusStopM: number | null;     // distance to nearest bus stop
  nearStationM: number | null;     // distance to nearest BTS/MRT entrance
}

export interface Species {
  id: string;                      // "inthanin"
  thaiName: string;                // "อินทนิล"
  latin: string;                   // "Lagerstroemia speciosa"
  native: boolean;
  matureHeightM: number;           // approximate
  canopyRadiusM: number;           // approximate, at maturity
  floodTolerant: boolean;
  underWiresOk: boolean;
}

export interface Spot {
  id: string;                      // "spot-014"
  lng: number;
  lat: number;
  size: SpotSize;
  conditions: SpotConditions;
  speciesId: string | null;        // null when size === "none"
  reason: string;                  // AI-written, 1–2 sentences, English (+ optional Thai)
  priority: number;                // 0–100, higher = plant first
  streetPhoto: string;             // path relative to repo root, or URL
  futureImage?: string;            // "10 years later" illustration
}

export interface SpotsFile {
  streetId: string;                // OSM way id
  streetName: string;
  generatedAt: string;             // ISO time
  spots: Spot[];
  species: Species[];
}

// ---- Live scan ----

export interface ScanRequest {
  lng: number;                     // where the user clicked
  lat: number;
  maxLengthM?: number;             // default 800
}

export interface ScanStarted {
  scanId: string;
  streetId: string;                // OSM way id, used as the cache key
  streetName: string;              // "Soi Sukhumvit 71"
  line: LineString;                // the clipped stretch, so B can fly the drone along it
  totalPoints: number;             // for the progress bar
  cached: boolean;                 // true = events will arrive instantly from cache
}

// Events streamed on GET /scan/{scanId}/events (SSE, `event:` name = `type`, `data:` = JSON)
export type ScanEvent =
  | { type: "progress"; done: number; total: number; stage: "fetching" | "scanning" }
  | { type: "spot"; spot: Spot }
  | { type: "no_photo"; lng: number; lat: number }   // point skipped, no Mapillary image nearby
  | { type: "done"; file: SpotsFile }
  | { type: "error"; message: string };

// ---- Survival check ----

export interface SurvivalCheck {
  spotId: string;
  verdict: "alive" | "stressed" | "dead" | "unclear";
  advice: string;                  // "Water twice a week until the rains"
  confidence: number;              // 0–1
}

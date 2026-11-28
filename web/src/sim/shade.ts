import { booleanIntersects, circle, destination } from "@turf/turf";
import SunCalc from "suncalc";
import type { Polygon, Spot, Species } from "../../../shared/types";
import { canopyAt, heightAt } from "./growth";

const RAD_TO_DEG = 180 / Math.PI;
const BANGKOK_UTC_OFFSET_HOURS = 7;
const FOOTPATH_CHECK_RADIUS_M = 15;

/** Build a canopy-shaped shadow, or null when the sun is below the horizon. */
export function shadowPolygon(
  spot: Spot,
  species: Species,
  date: Date,
  ageYears: number,
): Polygon | null {
  const sun = SunCalc.getPosition(date, spot.lat, spot.lng);
  if (sun.altitude <= 0) return null;

  const height = heightAt(species, ageYears);
  const canopyRadius = canopyAt(species, ageYears);
  if (canopyRadius <= 0) return null;

  const shadowLengthM = height / Math.tan(sun.altitude);

  // SunCalc azimuth is measured from south toward west. Adding 180° gives
  // the compass bearing of the sun; the shadow points in the opposite direction.
  const sunBearing = (sun.azimuth * RAD_TO_DEG + 180 + 360) % 360;
  const shadowBearing = (sunBearing + 180) % 360;
  const shadowCenter = destination(
    [spot.lng, spot.lat],
    shadowLengthM / 1000,
    shadowBearing,
    { units: "kilometers" },
  );

  return circle(shadowCenter, canopyRadius / 1000, {
    steps: 32,
    units: "kilometers",
  }).geometry as Polygon;
}

/** Count shaded hourly samples during the 09:00–17:00 Bangkok workday. */
export function shadeHours(
  spot: Spot,
  species: Species,
  ageYears: number,
  date: Date,
): number {
  const localParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => localParts.find((value) => value.type === type)?.value;
  const year = Number(part("year"));
  const month = Number(part("month"));
  const day = Number(part("day"));
  const footpath = circle([spot.lng, spot.lat], FOOTPATH_CHECK_RADIUS_M / 1000, {
    steps: 24,
    units: "kilometers",
  });

  let shadedHours = 0;
  // Each sample represents one hour beginning at 09:00 through 16:00.
  for (let hour = 9; hour < 17; hour += 1) {
    const bangkokTime = new Date(
      Date.UTC(year, month - 1, day, hour - BANGKOK_UTC_OFFSET_HOURS),
    );
    const shadow = shadowPolygon(spot, species, bangkokTime, ageYears);
    if (shadow && booleanIntersects(shadow, footpath)) shadedHours += 1;
  }
  return shadedHours;
}


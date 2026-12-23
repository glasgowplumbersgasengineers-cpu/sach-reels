// Pre-computes map frames for map scenes: real coordinates from OpenStreetMap's geocoder,
// country shapes from Natural Earth (world-atlas), projected to SVG paths for a 1080x1920 frame.
import fs from "fs";
import path from "path";
import { createRequire } from "module";
import { geoMercator, geoPath, geoCentroid, geoArea, geoDistance } from "d3-geo";
import { feature } from "topojson-client";
import { satellite } from "./sat-map.mjs";

const require = createRequire(import.meta.url);
const W = 1080, H = 1920;
const PIN_Y = 1080; // where the pin sits on screen; captions live above it
const RADIUS_KM = { country: 800, region: 1500, world: 6000 };

// d3 treats a ring wound the "wrong" way as covering the rest of the globe, which floods the
// frame. Reverse any polygon whose area exceeds a hemisphere.
function rewind(f) {
  const fix = (coordinates) => (geoArea({ type: "Polygon", coordinates }) > 2 * Math.PI ? coordinates.map((r) => r.slice().reverse()) : coordinates);
  const g = f.geometry;
  if (!g) return f;
  if (g.type === "Polygon") g.coordinates = fix(g.coordinates);
  if (g.type === "MultiPolygon") g.coordinates = g.coordinates.map(fix);
  return f;
}

let countries50, countries10;
const load = (res) => {
  if (res === "10m") return (countries10 ??= feature(require("world-atlas/countries-10m.json"), "countries").features.map(rewind));
  return (countries50 ??= feature(require("world-atlas/countries-50m.json"), "countries").features.map(rewind));
};

const km = (a, b) => geoDistance([a.lon, a.lat], [b.lon, b.lat]) * 6371;

// near = where the script writer thinks it is. Many places share a name (Malé is also a village
// in Italy), so the answer must be within 400 km of it.
async function geocode(place, country, cacheFile, near) {
  let cache = {};
  try { cache = JSON.parse(fs.readFileSync(cacheFile, "utf8")); } catch { /* new */ }
  const key = `${place}|${country || ""}`.toLowerCase();
  if (cache[key] && (!near || km(cache[key], near) < 400)) return cache[key];
  const q = [place, country].filter(Boolean).join(", ");
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=${near ? 20 : 1}`, {
      headers: { "User-Agent": "sach-reels/1.0 (news explainer maps)" }, signal: AbortSignal.timeout(10000),
    });
    const found = await res.json();
    const hit = near ? found.find((h) => km({ lat: Number(h.lat), lon: Number(h.lon) }, near) < 400) : found[0];
    await new Promise((r) => setTimeout(r, 1100)); // Nominatim allows 1 request per second
    if (!hit) return null;
    const out = { lat: Number(hit.lat), lon: Number(hit.lon) };
    cache[key] = out;
    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    fs.writeFileSync(cacheFile, JSON.stringify(cache, null, 1));
    return out;
  } catch { return null; }
}

// Pick the geocoder's answer; keep the model's coordinates only if the geocoder finds nothing
// and they are within 300 km of the named country's shape.
async function locate(place, country, lat, lon, cacheFile) {
  const near = Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
  if (!near && !country) return null; // a bare name can be anywhere in the world
  const g = await geocode(place, country, cacheFile, near);
  if (g) return g;
  if (!near || !country) return null;
  const c = country && load("50m").find((f) => f.properties.name.toLowerCase() === String(country).toLowerCase());
  if (c && geoDistance([lon, lat], geoCentroid(c)) * 6371 > 2000) return null;
  return { lat, lon };
}

function frame(center, radiusKm, to) {
  const midLon = to ? (center.lon + to.lon) / 2 : center.lon;
  const midLat = to ? Math.max(-60, Math.min(60, (center.lat + to.lat) / 2)) : Math.max(-60, Math.min(60, center.lat));
  const projection = geoMercator().rotate([-midLon, 0]).center([0, midLat]).translate([W / 2, PIN_Y]);
  // Scale using a safe 2-degree step so it never crosses ±90° (which produces NaN in Mercator).
  const kmPerDegLat = 111.32;
  const dDeg = 2;
  projection.scale(1);
  const [x0, y0] = projection([midLon, midLat]);
  const [x1, y1] = projection([midLon, midLat + (midLat > 70 ? -dDeg : dDeg)]);
  const pxPerKm = Math.hypot(x1 - x0, y1 - y0) / (dDeg * kmPerDegLat);
  projection.scale((W * 0.48) / (radiusKm * pxPerKm));
  if (to) {
    // Zoom out until BOTH center and to fit cleanly inside the frame with margin.
    for (let i = 0; i < 16; i++) {
      const [ax, ay] = projection([center.lon, center.lat]);
      const [bx, by] = projection([to.lon, to.lat]);
      const ok = (x, y) => Number.isFinite(x) && Number.isFinite(y) && x > 110 && x < W - 110 && y > 620 && y < H - 300;
      if (ok(ax, ay) && ok(bx, by)) break;
      projection.scale(projection.scale() * 0.78);
    }
  }
  return projection;
}

function project(projection, res, highlightNames) {
  // Draw beyond the frame so the zoom-in animation never shows empty edges.
  const pad = 700;
  const pathGen = geoPath(projection).digits(0);
  projection.clipExtent([[-pad, -pad], [W + pad, H + pad]]);
  const hiSet = new Set((highlightNames || []).filter(Boolean).map((n) => String(n).toLowerCase()));
  const shapes = [];
  const labels = [];
  for (const f of load(res)) {
    const d = pathGen(f);
    if (!d || d.includes("NaN")) continue;
    const name = f.properties.name;
    const hi = hiSet.has(name.toLowerCase());
    shapes.push({ d, hi });
    // Label at the biggest landmass, so France sits in France, not between its territories.
    const main = f.geometry.type === "MultiPolygon"
      ? f.geometry.coordinates.map((coordinates) => ({ type: "Polygon", coordinates })).sort((a, b) => geoArea(b) - geoArea(a))[0]
      : f.geometry;
    const c = projection(geoCentroid(main));
    const b = pathGen.bounds(main);
    const wpx = b[1][0] - b[0][0];
    if (c && Number.isFinite(c[0]) && Number.isFinite(c[1]) && c[0] > 80 && c[0] < W - 80 && c[1] > 560 && c[1] < H - 220 && (hi || wpx > 240)) {
      labels.push({ name: name.toUpperCase(), x: c[0], y: c[1], w: hi ? 1e9 : wpx });
    }
  }
  labels.sort((a, b) => b.w - a.w);
  return { shapes, labels: labels.slice(0, 5).map(({ name, x, y }) => ({ name, x: Math.round(x), y: Math.round(y) })) };
}

export async function buildMaps(scenes, cacheFile, publicDir) {
  for (const [i, sc] of scenes.entries()) {
    const v = sc.visual;
    if (v.type !== "map") continue;
    const at = await locate(v.place, v.country, Number(v.lat), Number(v.lon), cacheFile);
    if (!at) { sc.visual = { type: "stamp", text: String(v.place || "").toUpperCase(), sub: v.label || "" }; continue; }
    let to = null;
    if (v.to?.place) to = await locate(v.to.place, v.to.country, Number(v.to.lat), Number(v.to.lon), cacheFile);
    const zoom = RADIUS_KM[v.zoom] ? v.zoom : "region";
    const projection = frame(at, RADIUS_KM[zoom], to);
    const res = zoom === "country" && !to ? "10m" : "50m";
    const { shapes, labels } = project(projection, res, [v.country, v.to?.country]);
    const [px, py] = projection([at.lon, at.lat]);
    const toXY = to ? projection([to.lon, to.lat]).map(Math.round) : null;
    // Real NASA ground under the borders (REEL_MAP=plain turns it off). Any problem falls back to the plain map.
    let sat;
    if (process.env.REEL_MAP !== "plain" && publicDir) {
      try { satellite(projection, W, H, path.join(publicDir, `sat_${i}.jpg`)); sat = `sat_${i}.jpg`; } catch (e) { console.log(`  satellite map skipped: ${e.message}`); }
    }
    sc.visual = {
      type: "map", sat, label: String(v.label || v.place || "").toUpperCase(), place: String(v.place || "").toUpperCase(),
      toPlace: to ? String(v.to.place).toUpperCase() : null,
      shapes, labels, pin: [Math.round(px), Math.round(py)], to: toXY,
    };
  }
  return scenes;
}

// Real satellite background for map scenes. Images: NASA Blue Marble (public domain), stored
// as plain latitude/longitude pictures and bent here to match the map projection, so borders
// and pins drawn on top land on the right ground.
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "assets", "maps");
const SOURCES = {
  asia: { file: "asia.jpg", w: 4800, h: 3600, west: 40, east: 100, south: 0, north: 45 }, // sharper, Pakistan's neighbourhood
  world: { file: "world.jpg", w: 5400, h: 2700, west: -180, east: 180, south: -90, north: 90 },
};
const loaded = {};
function pixels(key) {
  if (loaded[key]) return loaded[key];
  const s = SOURCES[key];
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", path.join(DIR, s.file), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 28 });
  if (r.status !== 0 || r.stdout.length !== s.w * s.h * 3) throw new Error(`map image ${s.file} unreadable`);
  return (loaded[key] = r.stdout);
}

export function satellite(projection, W, H, outFile) {
  const at = (x, y) => projection.invert([x, y]);
  const corners = [at(0, 0), at(W, 0), at(0, H), at(W, H)];
  const A = SOURCES.asia;
  const inAsia = corners.every(([lon, lat]) => lon > A.west && lon < A.east && lat > A.south && lat < A.north);
  const key = inAsia ? "asia" : "world";
  const s = SOURCES[key], src = pixels(key), out = Buffer.alloc(W * H * 3);
  // Mercator: longitude depends only on x and latitude only on y.
  const lons = Array.from({ length: W }, (_, x) => at(x, H / 2)[0]);
  const lats = Array.from({ length: H }, (_, y) => at(W / 2, y)[1]);
  for (let y = 0; y < H; y++) {
    const v = Math.max(0, Math.min(s.h - 1.001, ((s.north - lats[y]) / (s.north - s.south)) * s.h - 0.5));
    const y0 = Math.floor(v), fy = v - y0, y1 = Math.min(s.h - 1, y0 + 1);
    for (let x = 0; x < W; x++) {
      const u = Math.max(0, Math.min(s.w - 1.001, ((lons[x] - s.west) / (s.east - s.west)) * s.w - 0.5));
      const x0 = Math.floor(u), fx = u - x0, x1 = Math.min(s.w - 1, x0 + 1);
      for (let c = 0; c < 3; c++) {
        const a = src[(y0 * s.w + x0) * 3 + c], b = src[(y0 * s.w + x1) * 3 + c];
        const d = src[(y1 * s.w + x0) * 3 + c], e = src[(y1 * s.w + x1) * 3 + c];
        out[(y * W + x) * 3 + c] = (a * (1 - fx) + b * fx) * (1 - fy) + (d * (1 - fx) + e * fx) * fy;
      }
    }
  }
  const enc = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W}x${H}`, "-i", "-", "-vf", "unsharp=5:5:0.6", "-q:v", "2", outFile], { input: out });
  if (enc.status !== 0) throw new Error(`map encode failed: ${String(enc.stderr).slice(-150)}`);
}

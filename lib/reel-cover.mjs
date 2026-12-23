// Reel cover: the reel's own satellite frame with an Anton headline, in the style of the swipe posts.
// Everything sits between y=285 and y=1635, so Instagram's 4:5 and 3:4 grid crops cut nothing off.
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath, pathToFileURL } from "url";
import { CHROME as WIN_CHROME } from "../config.mjs";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const asset = (p) => pathToFileURL(path.join(ROOT, "assets", p)).href;

// Chrome on the PC, or the one that comes with the cloud runner.
const CHROME = [WIN_CHROME, "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && fs.existsSync(p));

// One sentence cut into n lines of nearly equal length; the middle one is gold.
export function splitLines(text, n) {
  const w = String(text).replace(/[.!]+$/, "").split(/\s+/);
  n = Math.min(n, w.length);
  let best = null;
  const go = (i, left, acc) => {
    if (left === 1) {
      const all = [...acc, w.slice(i).join(" ")], widest = Math.max(...all.map((l) => l.length)) - Math.min(...all.map((l) => l.length));
      if (!best || widest < best.widest) best = { all, widest };
      return;
    }
    for (let j = i + 1; j <= w.length - left + 1; j++) go(j, left - 1, [...acc, w.slice(i, j).join(" ")]);
  };
  go(0, n, []);
  return best.all.map((l, i) => (i === 1 ? `*${l}` : l));
}

// at = the second of the video to use as background; null = use the satellite picture itself.
export async function mapCover({ video, image, at = 2.4, lines, handle, out }) {
  const frame = out.replace(/\.jpg$/, ".frame.jpg"), html = out.replace(/\.jpg$/, ".html");
  if (!CHROME) throw new Error("no Chrome found for the cover");
  if (at === null) { if (image) fs.copyFileSync(image, frame); }
  else spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", String(at), "-i", video, "-frames:v", "1", "-q:v", "2", frame]);
  const L = lines.map((l) => ({ t: l.replace(/^\*/, "").toUpperCase(), gold: l.startsWith("*") }));
  fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Anton;src:url(${asset("fonts/Anton.woff2")})}@font-face{font-family:Barlow;font-weight:800;src:url(${asset("fonts/Barlow800.woff2")})}
*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;overflow:hidden;background:#0b1b38;color:#fff;font:800 32px Barlow;letter-spacing:3px}
.f{position:absolute;inset:0;background:url(${pathToFileURL(path.resolve(frame)).href}) 0 170px/1080px 1920px no-repeat}
.g{position:absolute;inset:0;background:linear-gradient(180deg,#0b1b38 0 42%,rgba(11,27,56,.72) 50%,rgba(11,27,56,0) 58%,rgba(11,27,56,0) 76%,rgba(11,27,56,.95) 86%,#0b1b38)}
.t{position:absolute;left:80px;right:80px;top:330px;display:flex;align-items:center;gap:18px}.t img{width:60px;border-radius:14px}.t i{flex:1;height:3px;background:linear-gradient(90deg,#ffc04a,rgba(255,192,74,0))}
svg{position:absolute;inset:0;font-weight:400;letter-spacing:0}.h{position:absolute;right:77px;bottom:310px;color:#ffc04a;font-size:36px}</style>
<div class="f"></div><div class="g"></div><div class="t"><img src="${asset("logo.png")}">SACHHH<i></i></div><svg width="1080" height="1920"></svg><div class="h">@${handle}</div>
<script>Promise.all(["400 100px Anton","800 40px Barlow"].map(f=>document.fonts.load(f))).then(()=>{const c=document.createElement("canvas").getContext("2d"),s=document.querySelector("svg");c.font="400 1000px Anton";let y=430;
for(const l of ${JSON.stringify(L)}){const m=c.measureText(l.t),k=920/(m.actualBoundingBoxLeft+m.actualBoundingBoxRight);y+=c.measureText("H").actualBoundingBoxAscent*k;const e=document.createElementNS("http://www.w3.org/2000/svg","text");e.setAttribute("x",80+m.actualBoundingBoxLeft*k);e.setAttribute("y",y);e.setAttribute("font-family","Anton");e.setAttribute("font-size",1000*k);e.setAttribute("fill",l.gold?"#ffc04a":"#fff");e.textContent=l.t;s.append(e);y+=26}
const wide=[...s.children].some(e=>e.getComputedTextLength()+Number(e.getAttribute("x"))>1012);document.title=y>1000?"BAD headline too tall":wide?"BAD headline too wide":"OK"})</script>`);
  const png = out.replace(/\.jpg$/, ".png"), base = ["--headless=new", ...(process.platform === "linux" ? ["--no-sandbox"] : []), "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", "--force-device-scale-factor=1", "--window-size=1080,1920", "--virtual-time-budget=4000"], url = pathToFileURL(path.resolve(html)).href;
  const dom = spawnSync(CHROME, [...base, "--dump-dom", url], { encoding: "utf8", maxBuffer: 1e8 }).stdout || "";
  const title = dom.match(/<title>([^<]*)<\/title>/)?.[1];
  if (title !== "OK") throw new Error(`cover refused: ${title || "did not render"}`);
  spawnSync(CHROME, [...base, `--screenshot=${path.resolve(png)}`, url]);
  spawnSync("ffmpeg", ["-v", "error", "-y", "-i", png, "-q:v", "2", out]);
  for (const f of [png, html, frame]) fs.rmSync(f, { force: true });
}

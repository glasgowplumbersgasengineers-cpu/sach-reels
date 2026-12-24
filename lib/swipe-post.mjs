// Swipe post: one strong story as 4-6 slides (1080x1350). Every object picture comes from
// assets/objects, a library checked by eye, so no photo is ever picked automatically.
import fs from "fs";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import { fileURLToPath, pathToFileURL } from "url";

const run = promisify(execFile);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const asset = (p) => pathToFileURL(path.join(ROOT, "assets", p)).href;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
// *word* is gold in headlines and bold white in body text
const mark = (s) => esc(s).replace(/\*([^*]+)\*/g, "<b>$1</b>").replace(/\n/g, "<br>");

const CSS = `
@font-face{font-family:Anton;src:url(${asset("fonts/Anton.woff2")})}
@font-face{font-family:Barlow;font-weight:600;src:url(${asset("fonts/Barlow600.woff2")})}
@font-face{font-family:Barlow;font-weight:800;src:url(${asset("fonts/Barlow800.woff2")})}
*{margin:0;box-sizing:border-box}
body{width:1080px;height:1350px;overflow:hidden;background:#03140e;position:relative;color:#fff;font-family:Barlow}
.map{position:absolute;inset:0;background:url(${asset("maps/asia.jpg")}) 47% 34%/330%;filter:grayscale(1) contrast(1.35) brightness(.75)}
.tint{position:absolute;inset:0;background:#0b8a5c;mix-blend-mode:multiply}
.shade{position:absolute;inset:0;background:radial-gradient(70% 48% at 50% 34%,rgba(20,160,105,.42),rgba(3,20,14,0) 70%),linear-gradient(180deg,rgba(3,20,14,.55),rgba(3,20,14,.15) 30%,rgba(3,20,14,.93) 64%,#03140e)}
.in .shade{background:radial-gradient(75% 45% at 50% 78%,rgba(20,160,105,.38),rgba(3,20,14,0) 70%),linear-gradient(180deg,rgba(3,20,14,.95),rgba(3,20,14,.88) 48%,rgba(3,20,14,.45))}
.top{position:absolute;left:80px;right:80px;top:72px;display:flex;align-items:center;gap:18px;font-size:32px;font-weight:800;letter-spacing:3px}
.top span{margin-right:-3px}
.top img{width:60px;height:60px;border-radius:14px}.top i{flex:1;height:3px;background:linear-gradient(90deg,#ffc04a,rgba(255,192,74,0))}
.top span{font-style:normal;color:#ffc04a}
.obj{position:absolute;left:80px;right:80px;display:flex;justify-content:center;align-items:center;filter:drop-shadow(0 34px 40px rgba(0,0,0,.75))}
.obj img{max-width:100%;max-height:100%;object-fit:contain}
.head{position:absolute;left:0;top:0;overflow:visible}
.body{position:absolute;left:80px;width:920px;display:grid;grid-template-columns:minmax(0,1fr);gap:20px}
.pan{background:rgba(9,58,41,.86);border-top:6px solid #ffc04a;padding:26px 34px 30px}
.pan em{display:block;font:400 104px/1.18 Anton;color:#ffc04a;text-transform:uppercase;white-space:nowrap}
.pan div{font-size:42px;line-height:1.2;color:#e4f1eb}.pan b{font-weight:800;color:#fff}.pan div{text-wrap:balance}
.pan.para div{font-size:47px;text-wrap:pretty}
.fill .pan{display:flex;flex-direction:column;justify-content:center;height:100%}.fill .pan em{font-size:132px}.fill .pan div{font-size:46px}
.tiles{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:20px}.fill .tiles .pan em{font-size:108px}.fill.dense .pan{padding:14px 34px 16px}.fill.dense .pan em{font-size:84px}.fill.dense .pan div{font-size:42px}
.rows{display:grid;gap:12px;grid-auto-rows:1fr;height:100%}.row{display:flex;align-items:center;justify-content:space-between;background:rgba(9,58,41,.86);padding:0 0 0 30px;font-size:42px;font-weight:800;min-height:62px}
.row i{font-style:normal;align-self:stretch;display:flex;align-items:center;justify-content:center;width:390px;font-size:32px}
.foot{position:absolute;left:80px;right:80px;bottom:74px;display:flex;justify-content:space-between;align-items:center;font-size:30px;color:#a9c9bb}
.foot strong{color:#ffc04a;font-weight:800;letter-spacing:2px;font-size:34px;margin-right:-2px}`;

// Colours and wording follow the leaning badges on sachhh.com.
const LEAN = { government: ["Pro-government", "#3f74e0"], opposition: ["Pro-opposition", "#ea6030"], independent: ["Independent", "#2aa58c"], establishment: ["Pro-establishment", "#7a5bd0"], "anti-establishment": ["Critical of establishment", "#b45309"], partisan: ["Partisan", "#64748b"] };
const outletRows = (o) => `<div class="rows">${o.map(([n, l]) => { const [t, c] = LEAN[l] || ["Not rated yet", "#33584a"]; return `<div class="row">${esc(n)}<i style="background:${c}">${t}</i></div>`; }).join("")}</div>`;
// Grid: 80px margins, 920px column. Every headline line is scaled until its ink touches both edges.
const panel = ([big, small]) => `<div class="pan${big ? "" : " para"}">${big ? `<em>${esc(big)}</em>` : ""}<div>${mark(small)}</div></div>`;
function slideHtml(s, i, n, handle, tall = false) {
  const cover = i === 0;
  const lines = s.lines.map((l) => ({ t: l.replace(/\*/g, "").toUpperCase(), gold: l.startsWith("*") }));
  return `<!doctype html><meta charset="utf-8"><style>${CSS}</style><body class="${cover ? "cover" : "in"}">
<div class="map"></div><div class="tint"></div><div class="shade"></div>
${tall ? `<style>body{height:1920px}main{position:absolute;left:0;top:285px;width:1080px;height:1350px}</style>` : ""}<main>
<div class="obj">${s.object ? `<img src="${asset(`objects/${s.object}.png`)}" style="transform:rotate(${s.tilt || 0}deg)">` : s.stat ? `<em style="font:400 ${Math.min(430, Math.round(1800 / s.stat.length))}px/1 Anton;color:#ffc04a;white-space:nowrap">${esc(s.stat.toUpperCase().replace(/^RS(?=[\d ])/, "Rs"))}</em>` : ""}</div>
<div class="top"><img src="${asset("logo.png")}">SACHHH<i></i><span>${tall ? "" : `${i + 1}/${n}`}</span></div>
<svg class="head" width="1080" height="1350"></svg>
<div class="body">${s.outlets ? outletRows(s.outlets) : ""}${(s.panels || []).map((r) => (Array.isArray(r[0]) ? `<div class="tiles">${r.map(panel).join("")}</div>` : panel(r))).join("")}</div>
<div class="foot"><div>${esc(s.source || "")}</div><strong>${tall ? "NEW POST: @" + esc(handle) : i < n - 1 ? "SWIPE ›››" : "@" + esc(handle)}</strong></div></main>
<script>
const L=${JSON.stringify(lines)},COVER=${cover},HAS=${!!s.object};
Promise.all(["400 100px Anton","600 40px Barlow","800 40px Barlow"].map(f=>document.fonts.load(f))).then(()=>{
 const c=document.createElement("canvas").getContext("2d"),svg=document.querySelector(".head"),bad=[];
 c.font="400 1000px Anton";
 const m=L.map(l=>{const q=c.measureText(l.t),w=q.actualBoundingBoxLeft+q.actualBoundingBoxRight,k=920/w;return{...l,k,h:c.measureText("H").actualBoundingBoxAscent*k,x:80+q.actualBoundingBoxLeft*k}});
 const gap=26,tot=m.reduce((a,l)=>a+l.h,0)+gap*(m.length-1);
 let y=COVER?1196-tot:196;const top=y;
 for(const l of m){y+=l.h;const t=document.createElementNS("http://www.w3.org/2000/svg","text");t.setAttribute("x",l.x);t.setAttribute("y",y);t.setAttribute("font-family","Anton");t.setAttribute("font-size",1000*l.k);t.setAttribute("fill",l.gold?"#ffc04a":"#fff");t.textContent=l.t;svg.append(t);y+=gap;if(l.h>330)bad.push("line too short: "+l.t)}
 const body=document.querySelector(".body"),obj=document.querySelector(".obj");
 body.style.top=(y+14)+"px";
 if(!COVER&&!HAS){body.classList.add("fill");if(body.children.length>2&&!document.querySelector(".rows"))body.classList.add("dense");body.style.gridAutoRows="1fr";body.style.height=(1206-y-14)+"px"}
 // Long text gets slightly smaller, never below 38px (46 is normal), before the slide is refused.
 const over=()=>body.scrollHeight>body.clientHeight+2||[...document.querySelectorAll(".pan")].some(e=>e.scrollHeight>e.clientHeight+2);
 if(!COVER&&!HAS)for(let px=44;px>=38&&over();px-=2){for(const e of document.querySelectorAll(".pan div"))e.style.fontSize=px+"px";for(const e of document.querySelectorAll(".pan em"))e.style.fontSize=Math.min(parseFloat(getComputedStyle(e).fontSize),px*2.6)+"px"}
 const end=COVER?top:(body.children.length?y+14+body.offsetHeight:y);
 const from=COVER?150:end+36,to=COVER?top-34:1206;
 obj.style.top=from+"px";obj.style.height=(to-from)+"px";
 if(!COVER&&(end>1208||body.scrollHeight>body.clientHeight+2||[...document.querySelectorAll(".pan")].some(e=>e.scrollHeight>e.clientHeight+2)))bad.push("text too long");
 if(HAS&&to-from<230)bad.push("no room for the picture");
 for(const e of document.querySelectorAll(".pan em,.pan"))if(e.scrollWidth>e.clientWidth+1)bad.push("panel text too wide: "+e.textContent.slice(0,30));
 for(const e of document.querySelectorAll(".pan,.row,.tiles")){const q=e.getBoundingClientRect();if(q.right>1001||q.left<79)bad.push("outside the edges: "+e.textContent.slice(0,30))}
 document.title=bad.length?"BAD "+bad.join("; "):"OK";
});
</script>`;
}

const CHROME = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find((p) => p && fs.existsSync(p));

export async function renderSwipe(post, outDir) {
  if (!CHROME) throw new Error("no Chrome found");
  fs.mkdirSync(outDir, { recursive: true });
  const n = post.slides.length;
  for (const s of post.slides) if (s.object && !fs.existsSync(path.join(ROOT, "assets/objects", `${s.object}.png`))) throw new Error(`object not in library: ${s.object}`);
  const jobs = post.slides.map((s, i) => ({ s, i, name: `s${i + 1}`, tall: false }));
  jobs.push({ s: post.slides[0], i: 0, name: "story", tall: true }); // same cover, sized for Instagram Stories
  return Promise.all(jobs.map(async ({ s, i, name, tall }) => {
    const html = path.join(outDir, `${name}.html`), png = path.join(outDir, `${name}.png`);
    fs.writeFileSync(html, slideHtml(s, i, n, post.handle || "sachhh.pk", tall));
    const base = [...(process.env.CI ? ["--no-sandbox"] : []), "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", "--force-device-scale-factor=1", `--window-size=1080,${tall ? 1920 : 1350}`, "--virtual-time-budget=4000", `--user-data-dir=${path.resolve(outDir, `.chrome-${name}`)}`];
    await run(CHROME, [...base, `--screenshot=${path.resolve(png)}`, pathToFileURL(path.resolve(html)).href], { timeout: 50000 });
    const { stdout } = await run(CHROME, [...base, "--dump-dom", pathToFileURL(path.resolve(html)).href], { timeout: 50000, maxBuffer: 9e6 });
    const verdict = (stdout.match(/<title>([^<]*)/) || [])[1] || "layout did not finish";
    if (verdict !== "OK") throw new Error(`slide ${i + 1}: ${verdict}`);
    fs.rmSync(html); fs.rmSync(path.resolve(outDir, `.chrome-${name}`), { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    return png;
  }));
}

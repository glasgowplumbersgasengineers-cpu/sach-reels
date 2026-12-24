// node publish-swipe.mjs <folder with s1.png.. and caption.txt> [--story-id ID] [--go]
// Without --go it only prepares the post on Instagram to prove it works; nothing is published.
import fs from "fs";
import path from "path";
import os from "os";
import { execFileSync } from "child_process";
const dir = path.resolve(process.argv[2]), go = process.argv.includes("--go"), k = process.argv.indexOf("--story-id");
const key = process.env.SACH_ADMIN_SECRET || JSON.parse(fs.readFileSync("D:/master-credentials.json", "utf8")).sach.admin_secret;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "swipe-"));
const jpg = (f) => { const o = path.join(tmp, path.basename(f) + ".jpg"); execFileSync("ffmpeg", ["-nostdin", "-y", "-v", "error", "-i", f, "-q:v", "2", "-pix_fmt", "yuvj444p", o]); return fs.readFileSync(o).toString("base64"); };
const slides = fs.readdirSync(dir).filter((f) => /^s\d+\.png$/.test(f)).sort((a, b) => parseInt(a.slice(1)) - parseInt(b.slice(1)));
const caption = fs.readFileSync(path.join(dir, "caption.txt"), "utf8").trim();
const send = async (b) => { const r = await fetch("https://ravxdhdlvsnmcywhoczb.supabase.co/functions/v1/publish-post", { method: "POST", headers: { "Content-Type": "application/json", "x-sach-admin": key }, body: JSON.stringify({ ...b, check_only: !go }) }); const j = await r.json(); console.log(b.kind, r.status, JSON.stringify(j)); return j; };
const a = await send({ kind: "carousel", files: slides.map((f) => jpg(path.join(dir, f))), caption, story_id: k > 0 ? process.argv[k + 1] : undefined });
const hasStory = fs.existsSync(path.join(dir, "story.png"));
let st = { success: !hasStory };
if (a.success && hasStory) st = await send({ kind: "story", files: [jpg(path.join(dir, "story.png"))] });
fs.rmSync(tmp, { recursive: true, force: true });
if (go && !a.success) process.exitCode = 1;
// Instagram holds the post now, so the pictures are deleted here. The text files and the publish marker stay.
if (go && a.success) for (const f of [...slides, ...(st.success && hasStory ? ["story.png"] : [])]) fs.rmSync(path.join(dir, f), { force: true });

// node scene-test.mjs   Draws one still of every scene type, with short and long text, into one picture.
import fs from "fs"; import path from "path"; import { bundle } from "@remotion/bundler"; import { renderStill, selectComposition } from "@remotion/renderer";
import { spawnSync } from "child_process"; import { buildMaps } from "./lib/reel-maps.mjs"; import { ROOT, CHROME } from "./config.mjs";
const pub = path.join(ROOT, "out", "scene-test"); fs.rmSync(pub, { recursive: true, force: true }); fs.mkdirSync(pub, { recursive: true });
const s = (say, visual, highlight = [], source = "PER DAWN · DAILY TIMES") => ({ say, visual, highlight, source, frames: 150 });
const scenes = await buildMaps([
  s("No daytime gas cuts in Balochistan's cold areas.", { type: "map", place: "Quetta", lat: 30.18, lon: 66.99, country: "Pakistan", zoom: "country", label: "BALOCHISTAN" }, ["gas cuts"]),
  s("Karachi and Malé could soon connect through a new direct shipping service.", { type: "map", place: "Karachi", lat: 24.86, lon: 67, country: "Pakistan", zoom: "region", label: "KARACHI", to: { place: "Malé", country: "Maldives", lat: 4.17, lon: 73.5 } }, ["Malé"]),
  s("On Sunday, the prime minister banned cuts from 6am to 11pm.", { type: "stat", value: "6am-11pm", label: "No gas load-shedding" }, ["6am to 11pm"]),
  s("Trade could reach $200 million.", { type: "stat", value: "$200 million", label: "TARGET FOR YEARLY TRADE BETWEEN THE TWO COUNTRIES" }, ["$200"]),
  s("Nine people died.", { type: "stat", value: "9", label: "" }, ["Nine"]),
  s("He says he will raise the gas shortage with the prime minister again.", { type: "claim", who: "Chief Minister Sarfraz Bugti", text: "Will ask for special orders to improve gas supply", status: "CLAIMED" }, ["again"]),
  s("India denied the claim.", { type: "claim", who: "Ministry of External Affairs", text: "No such talks took place", status: "DENIED" }, ["denied"]),
  s("The minister said the country would not accept any pressure on this question from anyone.", { type: "quote", who: "Khawaja Asif", role: "Defence Minister", text: "We will not accept any pressure from any side on a matter that concerns the safety and the future of our own people and our own land" }, ["pressure"]),
  s("Three papers are needed for the card.", { type: "list", title: "What you need", items: ["School record", "A parent's identity card", "Fee slip from the bank"] }, ["Three"]),
  s("Pakistan rejects India's new changes.", { type: "stamp", text: "Rejects", sub: "" }, ["rejects"]),
  s("4 outlets we follow reported the ban. All 4 are rated independent.", { type: "outlets" }, ["4 outlets"], "SACHHH COVERAGE TRACKER"),
  s("Now watch how 3 different outlets framed this exact same story.", { type: "headlines", items: [{ outlet: "Dawn", leaning: "anti-establishment", headline: "PM directs end to daytime gas loadshedding in cold areas of Balochistan" }, { outlet: "Business Recorder", leaning: "independent", headline: "PM bans gas cuts" }, { outlet: "Associated Press of Pakistan", leaning: "government", headline: "PM takes notice, orders uninterrupted gas supply to the people of Balochistan in severe winter weather" }] }, ["different"], "OUTLETS' OWN HEADLINES"),
  s("Is your gas on during the day? Tell us your city.", { type: "end" }, ["your city"], ""),
  s("Follow for every side of Pakistan's news.", { type: "end" }, ["every side"], ""),
], path.join(pub, "geo.json"), pub);
const maps = {}; scenes.forEach((x, i) => { if (x.visual.type === "map") { maps[i] = x.visual.shapes; delete x.visual.shapes; } }); fs.writeFileSync(path.join(pub, "maps.json"), JSON.stringify(maps));
fs.writeFileSync(path.join(pub, "sfx_whoosh.wav"), ""); fs.writeFileSync(path.join(pub, "sfx_hit.wav"), "");
const outlets = [["Business Recorder", "independent", "First"], ["Daily Times", "independent", "+9h"], ["Associated Press of Pakistan", "government", "+12h"], ["Dawn", "anti-establishment", "+17h"], ["Dunya News", "unknown", "+20h"]].map(([name, leaning, delayLabel]) => ({ name, leaning, delayLabel }));
const props = { scenes, outlets, totalOutlets: 5, dateLabel: "Wed 23 Dec", music: null, photo: null, mapsFile: "maps.json", handle: "sachhh.pk" };
const serveUrl = await bundle({ entryPoint: path.join(ROOT, "remotion/explainer/index.ts"), publicDir: pub });
const browserExecutable = fs.existsSync(CHROME) ? CHROME : undefined;
const composition = await selectComposition({ serveUrl, id: "Explainer", inputProps: props, browserExecutable });
const todo = scenes.map((_, i) => i);
await Promise.all([0, 1, 2].map(async () => { for (let i; (i = todo.shift()) !== undefined;) await renderStill({ composition, serveUrl, inputProps: props, browserExecutable, frame: i * 150 + 130, output: path.join(pub, `s${String(i).padStart(2, "0")}.png`) }); }));
spawnSync("ffmpeg", ["-v", "error", "-y", "-i", path.join(pub, "s%02d.png"), "-vf", "scale=400:-1,tile=7x2:padding=8:color=gray", "-frames:v", "1", path.join(ROOT, "out", "scene-test.jpg")]);
console.log("out/scene-test.jpg");

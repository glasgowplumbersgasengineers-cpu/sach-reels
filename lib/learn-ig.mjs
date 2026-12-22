// Self-learning loop + live Pakistan trend detector for SACH Reels.
// Pulls @sachhh.news Instagram Insights (views, reach, shares, saves) from the
// ig-insights Edge Function AND live Google Trends Pakistan (geo=PK) keywords.
import fs from "fs";
import { SUPABASE } from "./story-data.mjs";

export async function fetchPakistanTrends() {
  try {
    const res = await fetch("https://trends.google.com/trending/rss?geo=PK", {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    return [...xml.matchAll(/<item>[\s\S]*?<title>(?:<!\[CDATA\[)?([^<\]]+?)(?:\]\]>)?<\/title>/gi)]
      .map((m) => m[1].trim())
      .filter((t) => t.length > 2)
      .slice(0, 20);
  } catch {
    return [];
  }
}

export async function fetchInstagramLearnings() {
  try {
    const admin = process.env.SACH_ADMIN_SECRET || JSON.parse(fs.readFileSync("D:/master-credentials.json", "utf8")).sach.admin_secret;
    const res = await fetch(`${SUPABASE}/functions/v1/ig-insights?limit=60`, {
      headers: { "x-sach-admin": admin },
      signal: AbortSignal.timeout(45000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export function formatLearningsForPrompt(insights, trends) {
  const parts = [];
  if (trends?.length) {
    parts.push(`LIVE GOOGLE TRENDS PAKISTAN TODAY: ${trends.slice(0, 10).join(", ")}`);
  }
  const topics = (insights?.topTopics || []).filter((t) => t.posts >= 8 && t.avgViews > 0);
  if (topics.length) {
    const best = topics.slice(0, 3).map((t) => `${t.topic} (avg ${t.avgViews} views, ${t.avgShares} shares)`).join("; ");
    parts.push(`TOP PERFORMING TOPICS ON @sachhh.news: ${best}`);
  }
  if (insights?.topHooks?.length) {
    const hooks = insights.topHooks
      .filter((h) => h.hook && h.views > 0)
      .slice(0, 3)
      .map((h) => `"${h.hook}" (${h.views} views, ${h.shares} shares)`)
      .join(" | ");
    if (hooks) parts.push(`HOOKS THAT PERFORMED BEST ON @sachhh.news: ${hooks}`);
  }
  return parts.join("\n");
}

import { InternationalSource } from "./types";

export const internationalSources: InternationalSource[] = [
  {
    id: "bbc",
    name: "BBC News",
    country: "United Kingdom",
    bias: "independent",
    credibility: 90,
    language: ["English"],
    type: "tv",
    logo: "globe",
    color: "#bb1919",
  },
  {
    id: "aljazeera",
    name: "Al Jazeera",
    country: "Qatar",
    bias: "independent",
    credibility: 82,
    language: ["English"],
    type: "tv",
    logo: "globe",
    color: "#d4a843",
  },
  {
    id: "reuters",
    name: "Reuters",
    country: "United Kingdom",
    bias: "independent",
    credibility: 94,
    language: ["English"],
    type: "online",
    logo: "globe",
    color: "#ff6600",
  },
  {
    id: "ap",
    name: "Associated Press",
    country: "United States",
    bias: "independent",
    credibility: 93,
    language: ["English"],
    type: "online",
    logo: "globe",
    color: "#e60000",
  },
  {
    id: "cnn",
    name: "CNN",
    country: "United States",
    bias: "independent",
    credibility: 75,
    language: ["English"],
    type: "tv",
    logo: "globe",
    color: "#cc0000",
  },
  {
    id: "guardian",
    name: "The Guardian",
    country: "United Kingdom",
    bias: "independent",
    credibility: 85,
    language: ["English"],
    type: "online",
    logo: "globe",
    color: "#052962",
  },
  { id: "nyt", name: "New York Times", country: "United States", bias: "independent", credibility: 85, language: ["English"], type: "newspaper", logo: "globe", color: "#000000" },
  { id: "dw", name: "Deutsche Welle", country: "Germany", bias: "independent", credibility: 85, language: ["English"], type: "online", logo: "globe", color: "#005aa0" },
  { id: "france24", name: "France 24", country: "France", bias: "independent", credibility: 82, language: ["English"], type: "tv", logo: "globe", color: "#f0060b" },
  { id: "middleeasteye", name: "Middle East Eye", country: "UK", bias: "independent", credibility: 75, language: ["English"], type: "online", logo: "globe", color: "#1a3c6e" },
  { id: "arabnews", name: "Arab News", country: "Saudi Arabia", bias: "independent", credibility: 72, language: ["English"], type: "newspaper", logo: "globe", color: "#8b1b1b" },
  { id: "theprint", name: "The Print", country: "India", bias: "independent", credibility: 72, language: ["English"], type: "online", logo: "globe", color: "#1a1a1a" },
  { id: "ndtv", name: "NDTV", country: "India", bias: "independent", credibility: 68, language: ["English"], type: "tv", logo: "globe", color: "#e60000" },
  { id: "hindustantimes", name: "Hindustan Times", country: "India", bias: "independent", credibility: 68, language: ["English"], type: "newspaper", logo: "globe", color: "#1a3c6e" },
  { id: "thehindu", name: "The Hindu", country: "India", bias: "independent", credibility: 78, language: ["English"], type: "newspaper", logo: "globe", color: "#7b0000" },
  { id: "toi", name: "Times of India", country: "India", bias: "independent", credibility: 65, language: ["English"], type: "newspaper", logo: "globe", color: "#e60000" },
  { id: "wapo", name: "Washington Post", country: "United States", bias: "independent", credibility: 82, language: ["English"], type: "newspaper", logo: "globe", color: "#212121" },
  { id: "ft", name: "Financial Times", country: "United Kingdom", bias: "independent", credibility: 88, language: ["English"], type: "newspaper", logo: "globe", color: "#f0a500" },
  { id: "bloomberg", name: "Bloomberg", country: "United States", bias: "independent", credibility: 88, language: ["English"], type: "online", logo: "globe", color: "#1f1f1f" },
  { id: "cnbc", name: "CNBC", country: "United States", bias: "independent", credibility: 78, language: ["English"], type: "tv", logo: "globe", color: "#000000" },
  { id: "scmp", name: "South China Morning Post", country: "Hong Kong", bias: "independent", credibility: 75, language: ["English"], type: "newspaper", logo: "globe", color: "#b41e1e" },
  { id: "straitstimes", name: "Straits Times", country: "Singapore", bias: "independent", credibility: 78, language: ["English"], type: "newspaper", logo: "globe", color: "#e2001a" },
  { id: "cna", name: "Channel NewsAsia", country: "Singapore", bias: "independent", credibility: 80, language: ["English"], type: "tv", logo: "globe", color: "#e00000" },
  { id: "khaleejtimes", name: "Khaleej Times", country: "UAE", bias: "independent", credibility: 68, language: ["English"], type: "newspaper", logo: "globe", color: "#006633" },
  { id: "gulfnews", name: "Gulf News", country: "UAE", bias: "independent", credibility: 68, language: ["English"], type: "newspaper", logo: "globe", color: "#1e3a5f" },
  { id: "thenational", name: "The National", country: "UAE", bias: "independent", credibility: 72, language: ["English"], type: "newspaper", logo: "globe", color: "#1a1a1a" },
  { id: "alarabiya", name: "Al Arabiya", country: "Saudi Arabia", bias: "independent", credibility: 68, language: ["English"], type: "tv", logo: "globe", color: "#c00000" },
  { id: "axios", name: "Axios", country: "United States", bias: "independent", credibility: 82, language: ["English"], type: "online", logo: "globe", color: "#ff643d" },
];

export const getInternationalSource = (id: string) =>
  internationalSources.find((s) => s.id === id);

// Derive a display name from an unrecognized source_id slug.
// e.g. "georgebbc" → "Georgebbc", "bbc-urdu" → "BBC Urdu"
export function deriveSourceName(sourceId: string): string {
  return sourceId
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// Same rules as buildHashtags in SACH post-to-instagram (keep in step).
const TOPIC_TAG = {
  Politics: "#PakistanPolitics", Economy: "#PakistanEconomy", World: "#WorldNews",
  Security: "#PakistanSecurity", Tech: "#PakistanTech", Regional: "#PakistanNews",
};
const ENTITY_TAGS = [
  [/imran khan/i, "#ImranKhan"], [/\bpti\b/i, "#PTI"], [/pml-?n/i, "#PMLN"], [/\bppp\b/i, "#PPP"],
  [/shehbaz/i, "#ShehbazSharif"], [/maryam/i, "#MaryamNawaz"], [/zardari/i, "#Zardari"], [/bilawal/i, "#Bilawal"],
  [/reko diq/i, "#RekoDiq"], [/\bimf\b/i, "#IMF"], [/cpec/i, "#CPEC"], [/\bpsx\b|stock exchange/i, "#PSX"],
  [/\bfbr\b|tax/i, "#Tax"], [/supreme court/i, "#SupremeCourt"], [/parliament|national assembly|senate/i, "#Parliament"],
  [/karachi/i, "#Karachi"], [/lahore/i, "#Lahore"], [/islamabad/i, "#Islamabad"], [/peshawar/i, "#Peshawar"],
  [/quetta|balochistan|baloch/i, "#Balochistan"], [/khyber|\bkp\b|kpk/i, "#KPK"], [/punjab/i, "#Punjab"], [/sindh/i, "#Sindh"],
  [/afghan|taliban/i, "#Afghanistan"], [/\bindia/i, "#India"], [/\biran/i, "#Iran"], [/china|chinese/i, "#China"],
  [/saudi/i, "#SaudiArabia"], [/\bispr\b|army/i, "#PakArmy"], [/rupee|dollar/i, "#Rupee"], [/petrol|fuel/i, "#Petrol"],
];
export function buildHashtags(title, topic) {
  const tags = ["#Pakistan", "#PakistanNews", TOPIC_TAG[topic] || ""];
  for (const [re, tag] of ENTITY_TAGS) {
    if (tags.length >= 5) break;
    if (re.test(title) && !tags.includes(tag)) tags.push(tag);
  }
  tags.push("#Sachhh");
  return [...new Set(tags.filter(Boolean))].join(" ");
}


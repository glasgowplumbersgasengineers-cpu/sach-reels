// Instagram allows 5 hashtags per post (since December 2025) and advises few, specific ones.
const MAX_TAGS = 5;
const TOPIC_TAG = {
  Politics: "#PakistanPolitics", Economy: "#PakistanEconomy", World: "#WorldNews",
  Security: "#PakistanSecurity", Tech: "#PakistanTech", Regional: "#PakistanNews",
};
const ENTITY_TAGS = [
  // what people search when it touches their own life, so these come first
  [/\bgas\b.*(cut|shedding|supply|shortage|ban)|(cut|shedding|supply|shortage).*\bgas\b/i, "#GasLoadShedding"], [/electricity|power tariff|\bnepra\b/i, "#Electricity"],
  [/\bbisp\b|benazir income/i, "#BISP"], [/\bnadra\b/i, "#NADRA"], [/\bcnic\b/i, "#CNIC"], [/passport/i, "#Passport"],
  [/inflation/i, "#Inflation"], [/school|exam|universit/i, "#Education"], [/\bsolar\b/i, "#Solar"], [/earthquake/i, "#Earthquake"], [/flood/i, "#Flood"],
  [/imran khan/i, "#ImranKhan"], [/\bpti\b/i, "#PTI"], [/pml-?n/i, "#PMLN"], [/\bppp\b/i, "#PPP"],
  [/shehbaz/i, "#ShehbazSharif"], [/maryam/i, "#MaryamNawaz"], [/zardari/i, "#Zardari"], [/bilawal/i, "#Bilawal"],
  [/reko diq/i, "#RekoDiq"], [/\bimf\b/i, "#IMF"], [/cpec/i, "#CPEC"], [/\bpsx\b|stock exchange/i, "#PSX"],
  [/\bfbr\b|tax/i, "#Tax"], [/supreme court/i, "#SupremeCourt"], [/parliament|national assembly|senate/i, "#Parliament"],
  [/karachi/i, "#Karachi"], [/lahore/i, "#Lahore"], [/islamabad/i, "#Islamabad"], [/peshawar/i, "#Peshawar"],
  [/quetta|balochistan|baloch/i, "#Balochistan"], [/khyber|\bkp\b|kpk/i, "#KPK"], [/punjab/i, "#Punjab"], [/sindh/i, "#Sindh"],
  [/afghan|taliban/i, "#Afghanistan"], [/\bindia/i, "#India"], [/\biran/i, "#Iran"], [/china|chinese/i, "#China"],
  [/saudi/i, "#SaudiArabia"], [/\bispr\b|army/i, "#PakArmy"], [/rupee|dollar/i, "#Rupee"], [/petrol|fuel/i, "#Petrol"],
];
export function buildHashtags(text, topic) {
  const story = [...new Set(ENTITY_TAGS.filter(([re]) => re.test(text)).map(([, tag]) => tag))].slice(0, 3);
  return [...new Set([...story, "#Pakistan", "#PakistanNews", TOPIC_TAG[topic], "#Sachhh"].filter(Boolean))].slice(0, MAX_TAGS).join(" ");
}

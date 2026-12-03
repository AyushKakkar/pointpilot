// Canned day-plan ideas used by demo mode (live mode lets Claude write the itinerary).
const IDEAS: Record<string, string[]> = {
  Hanoi: [
    "Land, check in, evening walk around Hoan Kiem Lake and the Old Quarter street-food crawl (bún chả, egg coffee)",
    "Temple of Literature, Ho Chi Minh Mausoleum, Train Street at sunset",
    "Overnight Ha Long Bay cruise — kayaking through limestone karsts",
    "Back from Ha Long; water-puppet show in the evening",
    "Day trip to Ninh Binh — Trang An boat ride and Mua Cave viewpoint",
    "Short hop to Da Nang/Hoi An — lantern-lit Ancient Town at night",
    "Ba Na Hills & Golden Bridge, beach evening at My Khe",
    "Cooking class + tailor shops in Hoi An",
    "Slow morning, spa, last-minute shopping, fly home",
  ],
  Bangkok: [
    "Arrive, check in, rooftop dinner with skyline views",
    "Grand Palace, Wat Pho, Wat Arun by river ferry",
    "Chatuchak market (weekend) or Jim Thompson House + Siam malls",
    "Day trip to Ayutthaya ruins",
    "Floating market + Chinatown street food at night",
    "Thai cooking class and massage",
    "Free morning, fly home",
  ],
  Bali: [
    "Arrive, check in, sunset at Uluwatu temple + Kecak dance",
    "Ubud: rice terraces of Tegallalang and Monkey Forest",
    "Sunrise trek on Mount Batur",
    "Nusa Penida day trip — Kelingking Beach",
    "Beach club day in Seminyak",
    "Spa day and Jimbaran seafood dinner",
    "Free morning, fly home",
  ],
  Tokyo: [
    "Arrive, Shinjuku and Omoide Yokocho for yakitori",
    "Asakusa Senso-ji, Skytree, teamLab Planets",
    "Day trip to Hakone — Mt Fuji views and onsen",
    "Harajuku, Meiji Shrine, Shibuya Crossing",
    "Tsukiji outer market, Ginza, Akihabara",
    "Day trip to Nikko or Kamakura",
    "Free morning, fly home",
  ],
  Dubai: [
    "Arrive, Dubai Marina walk and dhow dinner",
    "Burj Khalifa At The Top, Dubai Mall fountains",
    "Desert safari with dune bashing and BBQ",
    "Old Dubai — Al Fahidi, abra ride, gold & spice souks",
    "Abu Dhabi day trip — Sheikh Zayed Grand Mosque",
    "Beach day at JBR",
    "Free morning, fly home",
  ],
  Singapore: [
    "Arrive, Marina Bay Sands light show",
    "Gardens by the Bay, Cloud Forest",
    "Sentosa — Universal Studios",
    "Chinatown, Little India, hawker centres",
    "Night Safari",
    "Free morning, fly home",
  ],
};

const GENERIC = [
  "Arrive, check in and explore the neighbourhood",
  "Guided city highlights tour",
  "Museums and local markets",
  "Day trip to a nearby scenic spot",
  "Food tour and evening entertainment",
  "Leisure day — spa or beach",
  "Free morning, fly home",
];

export function dayPlan(city: string, nights: number): string[] {
  const ideas = IDEAS[city] ?? GENERIC;
  const days = nights + 1;
  const out: string[] = [];
  for (let i = 0; i < days; i++) {
    if (i === days - 1) out.push("Check out, last bites, fly home");
    else out.push(ideas[Math.min(i, ideas.length - 2)] ?? "Free day to explore at your own pace");
  }
  // avoid repeating the same filler line
  return out.map((d, i) => (i > 0 && d === out[i - 1] ? "Free day to explore at your own pace" : d));
}

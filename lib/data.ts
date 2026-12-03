// Mock reference data for the prototype.
// Transfer ratios, award charts and prices are ILLUSTRATIVE, not live.
// Swap these for real partner APIs (airline/hotel/card issuer) post-hackathon.

export type ProgramKind = "airline" | "hotel";

export interface LoyaltyProgram {
  id: string;
  name: string;
  kind: ProgramKind;
  alliance?: "Star Alliance" | "SkyTeam" | "oneworld" | "None";
  // airlines this program can book awards on (airline programs only)
  books?: string[];
}

export interface CardTransfer {
  program: string; // LoyaltyProgram id
  ratio: number; // partner points received per 1 card point
}

export interface CreditCard {
  id: string;
  name: string;
  issuer: string;
  region: "IN" | "US";
  currency: "INR" | "USD";
  rewardCurrency: string;
  aliases: string[];
  // value of 1 card point when redeemed directly in the issuer's travel portal (USD)
  portalValueUsd: number;
  transfers: CardTransfer[];
}

export const PROGRAMS: Record<string, LoyaltyProgram> = {
  "air-india": { id: "air-india", name: "Air India Maharaja Club", kind: "airline", alliance: "Star Alliance", books: ["AI", "SQ", "TG", "UA"] },
  krisflyer: { id: "krisflyer", name: "Singapore KrisFlyer", kind: "airline", alliance: "Star Alliance", books: ["SQ", "AI", "TG", "UA"] },
  "flying-blue": { id: "flying-blue", name: "Air France-KLM Flying Blue", kind: "airline", alliance: "SkyTeam", books: ["AF", "KL", "VN", "DL"] },
  etihad: { id: "etihad", name: "Etihad Guest", kind: "airline", alliance: "None", books: ["EY", "AI"] },
  emirates: { id: "emirates", name: "Emirates Skywards", kind: "airline", alliance: "None", books: ["EK"] },
  united: { id: "united", name: "United MileagePlus", kind: "airline", alliance: "Star Alliance", books: ["UA", "SQ", "AI", "TG"] },
  delta: { id: "delta", name: "Delta SkyMiles", kind: "airline", alliance: "SkyTeam", books: ["DL", "AF", "KL", "VN"] },
  marriott: { id: "marriott", name: "Marriott Bonvoy", kind: "hotel" },
  ihg: { id: "ihg", name: "IHG One Rewards", kind: "hotel" },
  accor: { id: "accor", name: "Accor Live Limitless", kind: "hotel" },
  hyatt: { id: "hyatt", name: "World of Hyatt", kind: "hotel" },
  hilton: { id: "hilton", name: "Hilton Honors", kind: "hotel" },
};

export const CARDS: CreditCard[] = [
  {
    id: "hdfc-infinia",
    name: "HDFC Infinia Metal",
    issuer: "HDFC Bank",
    region: "IN",
    currency: "INR",
    rewardCurrency: "HDFC Reward Points",
    aliases: ["infinia", "hdfc infinia", "hdfc"],
    portalValueUsd: 0.0118, // ~₹1 per point on SmartBuy
    transfers: [
      { program: "air-india", ratio: 1 },
      { program: "krisflyer", ratio: 1 },
      { program: "flying-blue", ratio: 1 },
      { program: "etihad", ratio: 1 },
      { program: "marriott", ratio: 1 },
      { program: "accor", ratio: 0.5 },
      { program: "ihg", ratio: 1 },
    ],
  },
  {
    id: "hdfc-diners-black",
    name: "HDFC Diners Club Black",
    issuer: "HDFC Bank",
    region: "IN",
    currency: "INR",
    rewardCurrency: "HDFC Reward Points",
    aliases: ["diners black", "diners club black", "dcb", "diners"],
    portalValueUsd: 0.0118,
    transfers: [
      { program: "air-india", ratio: 1 },
      { program: "krisflyer", ratio: 1 },
      { program: "flying-blue", ratio: 1 },
      { program: "marriott", ratio: 1 },
      { program: "ihg", ratio: 1 },
    ],
  },
  {
    id: "axis-atlas",
    name: "Axis Bank Atlas",
    issuer: "Axis Bank",
    region: "IN",
    currency: "INR",
    rewardCurrency: "EDGE Miles",
    aliases: ["atlas", "axis atlas", "axis", "edge miles"],
    portalValueUsd: 0.0118,
    transfers: [
      { program: "air-india", ratio: 2 },
      { program: "krisflyer", ratio: 2 },
      { program: "flying-blue", ratio: 2 },
      { program: "etihad", ratio: 2 },
      { program: "marriott", ratio: 2 },
      { program: "accor", ratio: 2 },
      { program: "ihg", ratio: 2 },
    ],
  },
  {
    id: "amex-plat-travel-in",
    name: "Amex Platinum Travel (India)",
    issuer: "American Express India",
    region: "IN",
    currency: "INR",
    rewardCurrency: "Membership Rewards",
    aliases: ["amex platinum travel", "amex india", "platinum travel", "amex plat travel"],
    portalValueUsd: 0.006,
    transfers: [
      { program: "marriott", ratio: 1 },
      { program: "krisflyer", ratio: 0.5 },
      { program: "emirates", ratio: 0.5 },
      { program: "etihad", ratio: 0.5 },
    ],
  },
  {
    id: "chase-sapphire-reserve",
    name: "Chase Sapphire Reserve",
    issuer: "Chase",
    region: "US",
    currency: "USD",
    rewardCurrency: "Ultimate Rewards",
    aliases: ["sapphire reserve", "csr", "chase reserve", "chase sapphire", "sapphire"],
    portalValueUsd: 0.015,
    transfers: [
      { program: "united", ratio: 1 },
      { program: "krisflyer", ratio: 1 },
      { program: "flying-blue", ratio: 1 },
      { program: "emirates", ratio: 1 },
      { program: "hyatt", ratio: 1 },
      { program: "ihg", ratio: 1 },
      { program: "marriott", ratio: 1 },
    ],
  },
  {
    id: "amex-gold-us",
    name: "Amex Gold (US)",
    issuer: "American Express",
    region: "US",
    currency: "USD",
    rewardCurrency: "Membership Rewards",
    aliases: ["amex gold", "gold card", "amex"],
    portalValueUsd: 0.01,
    transfers: [
      { program: "delta", ratio: 1 },
      { program: "krisflyer", ratio: 1 },
      { program: "flying-blue", ratio: 1 },
      { program: "emirates", ratio: 1 },
      { program: "etihad", ratio: 1 },
      { program: "hilton", ratio: 2 },
      { program: "marriott", ratio: 1 },
    ],
  },
  {
    id: "capital-one-venture-x",
    name: "Capital One Venture X",
    issuer: "Capital One",
    region: "US",
    currency: "USD",
    rewardCurrency: "Capital One Miles",
    aliases: ["venture x", "capital one", "venture"],
    portalValueUsd: 0.01,
    transfers: [
      { program: "flying-blue", ratio: 1 },
      { program: "krisflyer", ratio: 1 },
      { program: "emirates", ratio: 1 },
      { program: "etihad", ratio: 1 },
      { program: "accor", ratio: 0.5 },
    ],
  },
];

export interface Airport {
  code: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
  costIndex: number; // hotel price multiplier
  aliases: string[];
}

export const AIRPORTS: Airport[] = [
  { code: "DEL", city: "New Delhi", country: "India", lat: 28.56, lon: 77.1, costIndex: 0.9, aliases: ["delhi", "new delhi", "ncr", "gurgaon", "noida"] },
  { code: "BOM", city: "Mumbai", country: "India", lat: 19.09, lon: 72.87, costIndex: 1, aliases: ["mumbai", "bombay"] },
  { code: "BLR", city: "Bengaluru", country: "India", lat: 13.2, lon: 77.7, costIndex: 0.9, aliases: ["bangalore", "bengaluru"] },
  { code: "MAA", city: "Chennai", country: "India", lat: 12.99, lon: 80.17, costIndex: 0.85, aliases: ["chennai", "madras"] },
  { code: "HYD", city: "Hyderabad", country: "India", lat: 17.24, lon: 78.43, costIndex: 0.85, aliases: ["hyderabad"] },
  { code: "CCU", city: "Kolkata", country: "India", lat: 22.65, lon: 88.45, costIndex: 0.8, aliases: ["kolkata", "calcutta"] },
  { code: "HAN", city: "Hanoi", country: "Vietnam", lat: 21.22, lon: 105.8, costIndex: 0.7, aliases: ["hanoi", "vietnam", "ha long", "halong"] },
  { code: "SGN", city: "Ho Chi Minh City", country: "Vietnam", lat: 10.82, lon: 106.65, costIndex: 0.7, aliases: ["ho chi minh", "saigon", "hcmc"] },
  { code: "DAD", city: "Da Nang", country: "Vietnam", lat: 16.04, lon: 108.2, costIndex: 0.65, aliases: ["da nang", "danang", "hoi an"] },
  { code: "BKK", city: "Bangkok", country: "Thailand", lat: 13.69, lon: 100.75, costIndex: 0.8, aliases: ["bangkok", "thailand"] },
  { code: "HKT", city: "Phuket", country: "Thailand", lat: 8.11, lon: 98.31, costIndex: 0.85, aliases: ["phuket"] },
  { code: "SIN", city: "Singapore", country: "Singapore", lat: 1.36, lon: 103.99, costIndex: 1.5, aliases: ["singapore"] },
  { code: "DPS", city: "Bali", country: "Indonesia", lat: -8.75, lon: 115.17, costIndex: 0.85, aliases: ["bali", "indonesia", "denpasar", "ubud"] },
  { code: "DXB", city: "Dubai", country: "UAE", lat: 25.25, lon: 55.36, costIndex: 1.3, aliases: ["dubai", "uae"] },
  { code: "NRT", city: "Tokyo", country: "Japan", lat: 35.77, lon: 140.39, costIndex: 1.3, aliases: ["tokyo", "japan"] },
  { code: "CDG", city: "Paris", country: "France", lat: 49.01, lon: 2.55, costIndex: 1.6, aliases: ["paris", "france"] },
  { code: "LHR", city: "London", country: "United Kingdom", lat: 51.47, lon: -0.45, costIndex: 1.7, aliases: ["london", "uk", "england"] },
  { code: "MLE", city: "Maldives", country: "Maldives", lat: 4.19, lon: 73.53, costIndex: 2.2, aliases: ["maldives", "male"] },
  { code: "JFK", city: "New York", country: "USA", lat: 40.64, lon: -73.78, costIndex: 1.8, aliases: ["new york", "nyc", "jfk"] },
  { code: "SFO", city: "San Francisco", country: "USA", lat: 37.62, lon: -122.38, costIndex: 1.7, aliases: ["san francisco", "sf", "bay area"] },
];

export interface Carrier {
  code: string;
  name: string;
  hubs: string[];
  serves: string[]; // countries this carrier connects to (prototype simplification)
}

export const CARRIERS: Carrier[] = [
  { code: "AI", name: "Air India", hubs: ["DEL", "BOM"], serves: ["India", "Vietnam", "Thailand", "Singapore", "Indonesia", "UAE", "Japan", "France", "United Kingdom", "USA", "Maldives"] },
  { code: "SQ", name: "Singapore Airlines", hubs: ["SIN"], serves: ["India", "Vietnam", "Thailand", "Singapore", "Indonesia", "Japan", "France", "United Kingdom", "USA", "Maldives", "UAE"] },
  { code: "VN", name: "Vietnam Airlines", hubs: ["HAN", "SGN"], serves: ["India", "Vietnam", "Thailand", "Singapore", "Japan", "France", "United Kingdom"] },
  { code: "TG", name: "Thai Airways", hubs: ["BKK"], serves: ["India", "Vietnam", "Thailand", "Singapore", "Indonesia", "Japan", "United Kingdom", "France"] },
  { code: "EK", name: "Emirates", hubs: ["DXB"], serves: ["India", "Vietnam", "Thailand", "Singapore", "Indonesia", "UAE", "Japan", "France", "United Kingdom", "USA", "Maldives"] },
  { code: "EY", name: "Etihad", hubs: ["AUH"], serves: ["India", "Thailand", "Indonesia", "UAE", "Japan", "France", "United Kingdom", "USA", "Maldives", "Vietnam"] },
  { code: "AF", name: "Air France", hubs: ["CDG"], serves: ["India", "Vietnam", "Thailand", "Singapore", "Japan", "France", "United Kingdom", "USA"] },
  { code: "UA", name: "United", hubs: ["SFO", "EWR"], serves: ["India", "Japan", "Singapore", "France", "United Kingdom", "USA", "Thailand", "Vietnam"] },
  { code: "DL", name: "Delta", hubs: ["JFK", "ATL"], serves: ["India", "Japan", "France", "United Kingdom", "USA", "Vietnam", "Thailand", "Singapore"] },
];

export interface HotelTemplate {
  brand: string; // name pattern, {city} replaced
  program: string;
  stars: 3 | 4 | 5;
  baseUsd: number; // nightly price at costIndex 1
  highlights: string[];
}

export const HOTEL_TEMPLATES: HotelTemplate[] = [
  { brand: "JW Marriott {city}", program: "marriott", stars: 5, baseUsd: 260, highlights: ["Club lounge", "Spa", "Rooftop pool"] },
  { brand: "Park Hyatt {city}", program: "hyatt", stars: 5, baseUsd: 340, highlights: ["Design suites", "Fine dining", "Butler service"] },
  { brand: "InterContinental {city}", program: "ihg", stars: 5, baseUsd: 230, highlights: ["Club InterContinental", "Infinity pool", "City views"] },
  { brand: "Sofitel Legend {city}", program: "accor", stars: 5, baseUsd: 280, highlights: ["Heritage property", "French bistro", "Spa"] },
  { brand: "Conrad {city}", program: "hilton", stars: 5, baseUsd: 250, highlights: ["Sky bar", "Spa", "Executive lounge"] },
  { brand: "Sheraton {city}", program: "marriott", stars: 4, baseUsd: 150, highlights: ["Central location", "Pool", "Gym"] },
  { brand: "Hyatt Regency {city}", program: "hyatt", stars: 4, baseUsd: 160, highlights: ["Breakfast buffet", "Pool", "Walkable"] },
  { brand: "Crowne Plaza {city}", program: "ihg", stars: 4, baseUsd: 120, highlights: ["Business center", "Pool", "Airport shuttle"] },
  { brand: "Pullman {city}", program: "accor", stars: 4, baseUsd: 130, highlights: ["Rooftop bar", "Pool", "Modern rooms"] },
  { brand: "Hilton Garden Inn {city}", program: "hilton", stars: 3, baseUsd: 95, highlights: ["Free Wi-Fi", "Breakfast", "Gym"] },
  { brand: "Holiday Inn Express {city}", program: "ihg", stars: 3, baseUsd: 75, highlights: ["Free breakfast", "Central", "Value"] },
  { brand: "Novotel {city} Centre", program: "accor", stars: 3, baseUsd: 85, highlights: ["Family rooms", "Pool", "Breakfast"] },
  { brand: "Four Points by Sheraton {city}", program: "marriott", stars: 3, baseUsd: 90, highlights: ["Free Wi-Fi", "Bar", "Central"] },
];

// Approximate value of 1 hotel point (USD) used to derive award prices from cash.
export const HOTEL_POINT_VALUE: Record<string, number> = {
  marriott: 0.0075,
  ihg: 0.005,
  accor: 0.022,
  hyatt: 0.018,
  hilton: 0.0045,
};

export const USD_TO_INR = 85;

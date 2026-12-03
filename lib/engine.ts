// Points-optimization engine: mock award search + transfer-path optimizer.
// Deterministic (hash-seeded) so the same query always returns the same results.
import {
  AIRPORTS,
  Airport,
  CARDS,
  CARRIERS,
  CreditCard,
  HOTEL_POINT_VALUE,
  HOTEL_TEMPLATES,
  PROGRAMS,
  USD_TO_INR,
} from "./data";

// ---------- helpers ----------
function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

export function addDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
}

function haversineKm(a: Airport, b: Airport): number {
  const R = 6371;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatMoney(usd: number, currency: "INR" | "USD"): string {
  if (currency === "INR") return "₹" + Math.round(usd * USD_TO_INR).toLocaleString("en-IN");
  return "$" + Math.round(usd).toLocaleString("en-US");
}

// ---------- lookups ----------
export function resolveAirport(query: string): Airport | null {
  const q = norm(query);
  if (!q) return null;
  const byCode = AIRPORTS.find((a) => a.code.toLowerCase() === q);
  if (byCode) return byCode;
  return (
    AIRPORTS.find((a) => norm(a.city) === q || a.aliases.includes(q)) ??
    AIRPORTS.find((a) => a.aliases.some((al) => q.includes(al)) || q.includes(norm(a.city))) ??
    AIRPORTS.find((a) => norm(a.country) === q) ??
    null
  );
}

export function resolveCard(query: string): CreditCard | null {
  const q = norm(query);
  const byId = CARDS.find((c) => c.id === q.replace(/ /g, "-"));
  if (byId) return byId;
  // prefer the longest alias match so "hdfc diners" beats "hdfc"
  let best: { card: CreditCard; len: number } | null = null;
  for (const card of CARDS) {
    for (const alias of [norm(card.name), ...card.aliases]) {
      if (q.includes(alias) && (!best || alias.length > best.len)) best = { card, len: alias.length };
    }
  }
  return best?.card ?? null;
}

export function lookupCard(query: string) {
  const card = resolveCard(query);
  if (!card) {
    return {
      found: false,
      message: `Card "${query}" isn't in the prototype catalog yet.`,
      supported_cards: CARDS.map((c) => ({ id: c.id, name: c.name })),
    };
  }
  return {
    found: true,
    card_id: card.id,
    name: card.name,
    issuer: card.issuer,
    reward_currency: card.rewardCurrency,
    display_currency: card.currency,
    portal_value_per_point: formatMoney(card.portalValueUsd * (card.currency === "INR" ? 1 : 100), card.currency) +
      (card.currency === "INR" ? " per point (approx.)" : " cents per point"),
    transfer_partners: card.transfers.map((t) => ({
      program_id: t.program,
      program: PROGRAMS[t.program].name,
      type: PROGRAMS[t.program].kind,
      ratio: `1 ${card.rewardCurrency.split(" ").slice(-1)[0]} : ${t.ratio} partner point${t.ratio === 1 ? "" : "s"}`,
    })),
  };
}

// ---------- flights ----------
export type Cabin = "economy" | "premium_economy" | "business" | "first";

export interface AwardPrice {
  program_id: string;
  program: string;
  miles_total: number;
  taxes_usd: number;
  saver_space: boolean;
}

export interface FlightOption {
  option_id: string;
  carrier: string;
  carrier_code: string;
  route: string;
  depart_date: string;
  return_date: string;
  outbound: string;
  inbound: string;
  stops: string;
  duration_hours: number;
  cabin: Cabin;
  travelers: number;
  cash_price_usd: number;
  award_prices: AwardPrice[];
  seats_left: number;
}

const CABIN_CASH_MULT: Record<Cabin, number> = { economy: 1, premium_economy: 1.7, business: 3.4, first: 5.5 };
const CABIN_MILES_MULT: Record<Cabin, number> = { economy: 1, premium_economy: 1.5, business: 2.0, first: 3.0 };

function zoneMiles(km: number): number {
  if (km < 1500) return 10000;
  if (km < 3000) return 15000;
  if (km < 5000) return 22500;
  if (km < 8000) return 30000;
  if (km < 11000) return 40000;
  return 50000;
}

const PROGRAM_PRICING: Record<string, { own?: string[]; ownMult: number; partnerMult: number; dynamic?: boolean; surchargeUsd: number }> = {
  "air-india": { own: ["AI"], ownMult: 0.9, partnerMult: 1.25, surchargeUsd: 20 },
  krisflyer: { own: ["SQ"], ownMult: 1.0, partnerMult: 1.2, surchargeUsd: 30 },
  "flying-blue": { own: ["AF", "KL"], ownMult: 1.0, partnerMult: 1.1, dynamic: true, surchargeUsd: 90 },
  etihad: { own: ["EY"], ownMult: 1.0, partnerMult: 1.15, surchargeUsd: 60 },
  emirates: { own: ["EK"], ownMult: 1.3, partnerMult: 1.4, surchargeUsd: 140 },
  united: { own: ["UA"], ownMult: 1.1, partnerMult: 1.2, surchargeUsd: 15 },
  delta: { own: ["DL"], ownMult: 1.3, partnerMult: 1.5, dynamic: true, surchargeUsd: 40 },
};

function demandFactor(key: string, date: string): number {
  const dow = new Date(date + "T00:00:00Z").getUTCDay();
  const weekend = dow === 5 || dow === 6 || dow === 0 ? 0.12 : 0;
  return 0.82 + hash(key + date) * 0.5 + weekend;
}

function flightTimes(seed: string, durationH: number) {
  const depH = 1 + Math.floor(hash(seed) * 22);
  const depM = [0, 15, 30, 45][Math.floor(hash(seed + "m") * 4)];
  const arrMin = depH * 60 + depM + Math.round(durationH * 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  const arrDay = Math.floor(arrMin / 1440);
  return `${pad(depH)}:${pad(depM)} → ${pad(Math.floor((arrMin % 1440) / 60))}:${pad(arrMin % 60)}${arrDay ? ` (+${arrDay})` : ""}`;
}

function buildFlight(carrierCode: string, o: Airport, d: Airport, depart: string, ret: string, cabin: Cabin, travelers: number): FlightOption | null {
  const carrier = CARRIERS.find((c) => c.code === carrierCode);
  if (!carrier) return null;
  const km = haversineKm(o, d);
  const direct = carrier.hubs.includes(o.code) || carrier.hubs.includes(d.code) ||
    (carrierCode === "AI" && o.country === "India") || (carrierCode === "VN" && d.country === "Vietnam");
  const via = direct ? null : carrier.hubs[0];
  // drop absurd connections (e.g. Delhi → San Francisco → Hanoi)
  const hub = via ? AIRPORTS.find((x) => x.code === via) : null;
  if (hub && haversineKm(o, hub) + haversineKm(hub, d) > km * 1.45) return null;
  const duration = Math.round((km / 760 + 0.8 + (via ? 2.6 : 0)) * 10) / 10;
  const key = `${carrierCode}${o.code}${d.code}`;
  const df = (demandFactor(key, depart) + demandFactor(key + "r", ret)) / 2;
  const carrierPremium = 0.9 + hash(carrierCode) * 0.35;
  const cashPerPax = (km * 0.072 + 130) * 2 * df * carrierPremium * CABIN_CASH_MULT[cabin];

  const award_prices: AwardPrice[] = [];
  for (const [pid, pr] of Object.entries(PROGRAM_PRICING)) {
    const prog = PROGRAMS[pid];
    if (!prog.books?.includes(carrierCode)) continue;
    const own = pr.own?.includes(carrierCode);
    let miles = zoneMiles(km) * 2 * CABIN_MILES_MULT[cabin] * (own ? pr.ownMult : pr.partnerMult);
    if (pr.dynamic) miles *= 0.75 + df * 0.45;
    miles = Math.round(miles / 500) * 500 * travelers;
    const taxes = Math.round((35 + km * 0.006 + pr.surchargeUsd * (cabin === "economy" ? 1 : 1.8)) * travelers);
    const saver = hash(pid + key + depart + cabin) < (cabin === "economy" ? 0.82 : 0.6);
    award_prices.push({ program_id: pid, program: prog.name, miles_total: miles, taxes_usd: taxes, saver_space: saver });
  }
  if (!award_prices.length) return null;

  return {
    option_id: ["F", carrierCode, o.code, d.code, depart, ret, cabin, travelers].join("~"),
    carrier: carrier.name,
    carrier_code: carrierCode,
    route: via ? `${o.code} → ${via} → ${d.code}` : `${o.code} → ${d.code}`,
    depart_date: depart,
    return_date: ret,
    outbound: flightTimes(key + depart, duration),
    inbound: flightTimes(key + ret + "in", duration),
    stops: via ? `1 stop (${via})` : "Nonstop",
    duration_hours: duration,
    cabin,
    travelers,
    cash_price_usd: Math.round(cashPerPax * travelers),
    award_prices,
    seats_left: 1 + Math.floor(hash(key + depart + "s") * 8),
  };
}

export function getFlightById(id: string): FlightOption | null {
  const [tag, carrier, oc, dc, dep, ret, cabin, trav] = id.split("~");
  if (tag !== "F") return null;
  const o = AIRPORTS.find((a) => a.code === oc);
  const d = AIRPORTS.find((a) => a.code === dc);
  if (!o || !d) return null;
  return buildFlight(carrier, o, d, dep, ret, cabin as Cabin, Number(trav) || 1);
}

export function searchFlights(args: {
  origin: string;
  destination: string;
  depart_date: string;
  return_date: string;
  flexible_days?: number;
  cabin?: Cabin;
  travelers?: number;
}) {
  const o = resolveAirport(args.origin);
  const d = resolveAirport(args.destination);
  if (!o || !d) {
    return { error: `Unknown ${!o ? "origin" : "destination"}. Supported: ${AIRPORTS.map((a) => `${a.city} (${a.code})`).join(", ")}` };
  }
  const cabin: Cabin = args.cabin ?? "economy";
  const travelers = Math.max(1, Math.min(9, args.travelers ?? 1));
  const flex = Math.max(0, Math.min(3, args.flexible_days ?? 0));
  const tripLen = Math.max(1, daysBetween(args.depart_date, args.return_date));
  const carriers = CARRIERS.filter((c) => c.serves.includes(o.country) && c.serves.includes(d.country)).map((c) => c.code);

  const all: FlightOption[] = [];
  const dateGrid: { depart_date: string; cheapest_cash_usd: number }[] = [];
  for (let shift = -flex; shift <= flex; shift++) {
    const dep = addDays(args.depart_date, shift);
    const ret = addDays(dep, tripLen);
    const opts = carriers.map((c) => buildFlight(c, o, d, dep, ret, cabin, travelers)).filter(Boolean) as FlightOption[];
    all.push(...opts);
    if (opts.length) dateGrid.push({ depart_date: dep, cheapest_cash_usd: Math.min(...opts.map((f) => f.cash_price_usd)) });
  }
  // best option per carrier across the flexible window, ranked by lowest saver-award miles
  const bestByCarrier = new Map<string, FlightOption>();
  const minMiles = (f: FlightOption) => Math.min(...f.award_prices.filter((a) => a.saver_space).map((a) => a.miles_total), Infinity);
  for (const f of all) {
    const cur = bestByCarrier.get(f.carrier_code);
    if (!cur || minMiles(f) < minMiles(cur) || (minMiles(f) === minMiles(cur) && f.cash_price_usd < cur.cash_price_usd)) {
      bestByCarrier.set(f.carrier_code, f);
    }
  }
  const options = [...bestByCarrier.values()].sort((a, b) => minMiles(a) - minMiles(b)).slice(0, 5);
  return {
    origin: `${o.city} (${o.code})`,
    destination: `${d.city} (${d.code})`,
    cabin,
    travelers,
    trip_nights: tripLen,
    searched_window: flex ? `±${flex} days around ${args.depart_date}` : args.depart_date,
    cheapest_dates: dateGrid.sort((a, b) => a.cheapest_cash_usd - b.cheapest_cash_usd).slice(0, 3),
    options,
    note: "Prototype: simulated award inventory. Production connects to airline award APIs (Air India, KrisFlyer, Flying Blue…).",
  };
}

// ---------- hotels ----------
export interface HotelOption {
  option_id: string;
  name: string;
  stars: number;
  program_id: string;
  program: string;
  city: string;
  check_in: string;
  check_out: string;
  nights: number;
  rooms: number;
  rating: number;
  highlights: string[];
  cash_per_night_usd: number;
  cash_total_usd: number;
  points_per_night: number;
  points_total: number;
  award_available: boolean;
  perk?: string;
}

function buildHotel(tplIndex: number, a: Airport, checkIn: string, nights: number, rooms: number): HotelOption {
  const tpl = HOTEL_TEMPLATES[tplIndex];
  const name = tpl.brand.replace("{city}", a.city);
  const seed = name + checkIn;
  const nightly = Math.round(tpl.baseUsd * a.costIndex * (0.88 + hash(seed) * 0.35));
  const pv = HOTEL_POINT_VALUE[tpl.program];
  const ppn = Math.max(2500, Math.round(nightly / pv / 500) * 500);
  // 5th night free on Marriott / Hilton / IHG (member perk)
  const freeNights = ["marriott", "hilton"].includes(tpl.program) ? Math.floor(nights / 5) : tpl.program === "ihg" ? Math.floor(nights / 4) : 0;
  return {
    option_id: ["H", tplIndex, a.code, checkIn, nights, rooms].join("~"),
    name,
    stars: tpl.stars,
    program_id: tpl.program,
    program: PROGRAMS[tpl.program].name,
    city: a.city,
    check_in: checkIn,
    check_out: addDays(checkIn, nights),
    nights,
    rooms,
    rating: Math.round((4.1 + hash(seed + "r") * 0.8) * 10) / 10,
    highlights: tpl.highlights,
    cash_per_night_usd: nightly,
    cash_total_usd: nightly * nights * rooms,
    points_per_night: ppn,
    points_total: ppn * (nights - freeNights) * rooms,
    award_available: hash(seed + "a") < 0.85,
    perk: freeNights ? `${freeNights} free night${freeNights > 1 ? "s" : ""} on award stays` : undefined,
  };
}

export function getHotelById(id: string): HotelOption | null {
  const [tag, idx, code, checkIn, nights, rooms] = id.split("~");
  if (tag !== "H") return null;
  const a = AIRPORTS.find((x) => x.code === code);
  if (!a || !HOTEL_TEMPLATES[Number(idx)]) return null;
  return buildHotel(Number(idx), a, checkIn, Number(nights), Number(rooms) || 1);
}

export function searchHotels(args: { destination: string; check_in: string; nights: number; stars?: number; rooms?: number; card_id?: string }) {
  const card = args.card_id ? resolveCard(args.card_id) ?? CARDS.find((c) => c.id === args.card_id) ?? null : null;
  const a = resolveAirport(args.destination);
  if (!a) return { error: `Unknown destination "${args.destination}".` };
  const nights = Math.max(1, Math.min(30, args.nights));
  const rooms = Math.max(1, Math.min(5, args.rooms ?? 1));
  const hotels = HOTEL_TEMPLATES.map((t, i) => ({ t, i }))
    .filter(({ t }) => !args.stars || t.stars === args.stars)
    .map(({ i }) => {
      const h = buildHotel(i, a, args.check_in, nights, rooms);
      const t = card?.transfers.find((x) => x.program === h.program_id);
      return card ? { ...h, transfer_from_card: t ? `1:${t.ratio}` : null } : h;
    })
    .sort((x, y) => Number(y.award_available) - Number(x.award_available) || x.cash_total_usd - y.cash_total_usd);
  return {
    city: a.city,
    check_in: args.check_in,
    check_out: addDays(args.check_in, nights),
    nights,
    rooms,
    options: hotels,
    note: "Prototype: simulated hotel award pricing.",
  };
}

// ---------- optimizer ----------
interface Redemption {
  kind: "flight" | "hotel";
  method: "transfer" | "portal" | "cash";
  label: string;
  program?: string;
  card_points: number;
  partner_points?: number;
  ratio?: number;
  cash_usd: number; // out of pocket for this component
  retail_usd: number; // what it would cost in cash
  value_per_point_usd: number;
}

function bestRedemption(card: CreditCard, kind: "flight" | "hotel", retail: number, awards: { program_id: string; points: number; taxes: number; available: boolean }[]): Redemption[] {
  const out: Redemption[] = [];
  for (const a of awards) {
    if (!a.available) continue;
    const t = card.transfers.find((x) => x.program === a.program_id);
    if (!t) continue;
    const cardPts = Math.ceil(a.points / t.ratio / 1000) * 1000; // transfers in 1k blocks
    out.push({
      kind,
      method: "transfer",
      label: `Transfer to ${PROGRAMS[a.program_id].name}`,
      program: PROGRAMS[a.program_id].name,
      card_points: cardPts,
      partner_points: a.points,
      ratio: t.ratio,
      cash_usd: a.taxes,
      retail_usd: retail,
      value_per_point_usd: (retail - a.taxes) / cardPts,
    });
  }
  const portalPts = Math.ceil(retail / card.portalValueUsd);
  out.push({ kind, method: "portal", label: `Book via ${card.issuer} travel portal`, card_points: portalPts, cash_usd: 0, retail_usd: retail, value_per_point_usd: card.portalValueUsd });
  return out.sort((x, y) => y.value_per_point_usd - x.value_per_point_usd);
}

export function buildPointsPlan(args: { card_id: string; points_balance: number; flight_option_id?: string; hotel_option_id?: string }) {
  const card = resolveCard(args.card_id) ?? CARDS.find((c) => c.id === args.card_id);
  if (!card) return { error: `Unknown card ${args.card_id}` };
  const flight = args.flight_option_id ? getFlightById(args.flight_option_id) : null;
  const hotel = args.hotel_option_id ? getHotelById(args.hotel_option_id) : null;
  if (!flight && !hotel) return { error: "Provide a valid flight_option_id and/or hotel_option_id from search results." };

  const candidates: Redemption[][] = [];
  if (flight) {
    candidates.push(
      bestRedemption(card, "flight", flight.cash_price_usd, flight.award_prices.map((a) => ({ program_id: a.program_id, points: a.miles_total, taxes: a.taxes_usd, available: a.saver_space }))),
    );
  }
  if (hotel) {
    candidates.push(
      bestRedemption(card, "hotel", hotel.cash_total_usd, [{ program_id: hotel.program_id, points: hotel.points_total, taxes: 0, available: hotel.award_available }]),
    );
  }

  // Exhaustive search over redemption choices (tiny space: ≤2 components × ≤8 options).
  // Fixed-cost transfers must fit the balance; leftover points flow into any
  // "portal" components (partial pay-with-points), the rest is paid in cash.
  // Objective: maximize net value = cash saved − (points burned × portal value),
  // i.e. leftover points are still worth their portal value, so we only transfer
  // when a partner beats the portal.
  const choiceSets = candidates.map((opts) => [...opts.filter((o) => o.method === "transfer"), "portal" as const]);
  let bestCombo: { chosen: Redemption[]; net: number; used: number } | null = null;
  const combos: (Redemption | "portal")[][] = choiceSets.reduce<(Redemption | "portal")[][]>(
    (acc, set) => acc.flatMap((c) => set.map((o) => [...c, o])),
    [[]],
  );
  for (const combo of combos) {
    let bal = args.points_balance;
    const fixed = combo.filter((c): c is Redemption => c !== "portal");
    const fixedCost = fixed.reduce((t, r) => t + r.card_points, 0);
    if (fixedCost > bal) continue;
    bal -= fixedCost;
    const chosen: Redemption[] = combo.map((c, i) => {
      if (c !== "portal") return c;
      const retail = candidates[i][0].retail_usd;
      const usable = Math.min(bal, Math.ceil(retail / card.portalValueUsd));
      bal -= usable;
      const covered = Math.min(retail, usable * card.portalValueUsd);
      const full = covered >= retail;
      return {
        kind: candidates[i][0].kind,
        method: usable > 0 ? "portal" : "cash",
        label: usable === 0 ? "Pay with card (points used elsewhere)" : full ? `Book via ${card.issuer} travel portal` : `Part-pay via ${card.issuer} portal + card`,
        card_points: usable,
        cash_usd: Math.round(retail - covered),
        retail_usd: retail,
        value_per_point_usd: card.portalValueUsd,
      };
    });
    const saved = chosen.reduce((t, r) => t + r.retail_usd - r.cash_usd, 0);
    const used = chosen.reduce((t, r) => t + r.card_points, 0);
    const net = saved - used * card.portalValueUsd;
    if (!bestCombo || net > bestCombo.net + 1 || (Math.abs(net - bestCombo.net) <= 1 && used < bestCombo.used)) {
      bestCombo = { chosen, net, used };
    }
  }
  const chosen = bestCombo!.chosen;
  const balance = args.points_balance - bestCombo!.used;

  const pointsUsed = args.points_balance - balance;
  const retailTotal = chosen.reduce((s, r) => s + r.retail_usd, 0);
  const cashTotal = chosen.reduce((s, r) => s + r.cash_usd, 0);
  const savings = retailTotal - cashTotal;
  const cur = card.currency;
  const perPoint = pointsUsed ? savings / pointsUsed : 0;

  // naive baseline: everything through the bank's travel portal
  const naivePoints = Math.ceil(retailTotal / card.portalValueUsd);

  const fmt = (usd: number) => formatMoney(usd, cur);
  const loc = cur === "USD" ? "en-US" : "en-IN";
  const fmtPP = (usd: number) => (cur === "INR" ? `₹${(usd * USD_TO_INR).toFixed(2)}/pt` : `${(usd * 100).toFixed(2)}¢/pt`);

  return {
    plan_id: "PP-" + Buffer.from(JSON.stringify(args)).toString("base64url"),
    card: card.name,
    card_id: card.id,
    display_currency: cur,
    points_balance: args.points_balance,
    points_used: pointsUsed,
    points_remaining: balance,
    trip_retail_price: fmt(retailTotal),
    out_of_pocket: fmt(cashTotal),
    you_save: fmt(savings),
    value_per_point: fmtPP(perPoint),
    vs_portal_only:
      naivePoints <= args.points_balance
        ? `Booking everything via the ${card.issuer} portal would burn ${naivePoints.toLocaleString(loc)} points; this plan uses ${pointsUsed.toLocaleString(loc)} for a similar out-of-pocket — ${(naivePoints - pointsUsed).toLocaleString(loc)} points saved.`
        : `Portal-only would need ${naivePoints.toLocaleString(loc)} points (more than your balance); this plan stretches your points to ${fmtPP(perPoint)}.`,
    steps: chosen.map((r, i) => ({
      step: i + 1,
      for: r.kind === "flight" ? `Flights: ${flight?.carrier} ${flight?.route}` : `Hotel: ${hotel?.name} (${hotel?.nights} nights)`,
      method: r.method,
      action: r.label,
      card_points: r.card_points,
      partner_points: r.partner_points,
      ratio: r.ratio ? `1:${r.ratio}` : undefined,
      cash_component: fmt(r.cash_usd),
      retail_value: fmt(r.retail_usd),
      value_per_point: fmtPP(r.value_per_point_usd),
    })),
    alternatives: candidates.flat().filter((r) => !chosen.includes(r)).slice(0, 4).map((r) => ({
      for: r.kind,
      action: r.label,
      card_points: r.card_points,
      value_per_point: fmtPP(r.value_per_point_usd),
    })),
    flight_option_id: flight?.option_id,
    hotel_option_id: hotel?.option_id,
  };
}

// ---------- booking (mock) ----------
export function bookTrip(args: { card_id: string; points_balance: number; flight_option_id?: string; hotel_option_id?: string; traveler_names?: string[] }) {
  const plan = buildPointsPlan(args);
  if ("error" in plan) return plan;
  const code = (s: string) => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let out = "";
    for (let i = 0; i < 6; i++) out += chars[Math.floor(hash(`${i}:${s}:${i * 7919}`) * chars.length) % chars.length];
    return out;
  };
  const flight = args.flight_option_id ? getFlightById(args.flight_option_id) : null;
  const hotel = args.hotel_option_id ? getHotelById(args.hotel_option_id) : null;
  return {
    status: "CONFIRMED (sandbox)",
    sandbox: true,
    message: "Prototype booking — no real tickets issued. Production uses airline/hotel booking APIs (e.g. NDC) after explicit user consent.",
    flight_pnr: flight ? code(flight.option_id) : undefined,
    flight: flight ? `${flight.carrier} ${flight.route}, ${flight.depart_date} → ${flight.return_date}` : undefined,
    hotel_confirmation: hotel ? "H-" + code(hotel.option_id) : undefined,
    hotel: hotel ? `${hotel.name}, ${hotel.check_in} → ${hotel.check_out}` : undefined,
    travelers: args.traveler_names?.length ? args.traveler_names : undefined,
    points_debited: plan.points_used,
    points_remaining: plan.points_remaining,
    charged_to_card: plan.out_of_pocket,
  };
}

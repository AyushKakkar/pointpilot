// Demo mode: a deterministic slot-filling agent that drives the same tools as the
// Claude agent. Used when no ANTHROPIC_API_KEY is configured, so the prototype
// always demos end-to-end.
import { AIRPORTS, CARDS, PROGRAMS } from "./data";
import { addDays, getFlightById, resolveCard } from "./engine";
import { dayPlan } from "./itinerary";
import { executeTool } from "./tools";
import type { AgentEvent } from "./agent";

type Slot = "card" | "points" | "destination" | "date" | "origin" | "nights" | "flexible" | "travelers" | "stars";

export interface DemoState {
  card_id?: string;
  points?: number;
  destination?: string; // IATA
  origin?: string; // IATA
  depart_date?: string;
  nights?: number;
  flexible?: boolean;
  travelers?: number;
  stars?: number;
  cabin?: "economy" | "premium_economy" | "business" | "first";
  asked?: Slot;
  plan?: { flight_option_id?: string; hotel_option_id?: string };
  booked?: boolean;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function parseAmount(num: string, unit?: string): number {
  let n = parseFloat(num.replace(/,/g, ""));
  const u = (unit ?? "").toLowerCase();
  if (u.startsWith("lakh") || u === "lac" || u === "l") n *= 100000;
  else if (u === "k") n *= 1000;
  else if (u === "m" || u.startsWith("million")) n *= 1000000;
  return Math.round(n);
}

function nextDate(monthIdx: number, day: number): string {
  const now = new Date();
  let year = now.getUTCFullYear();
  const candidate = Date.UTC(year, monthIdx, day);
  if (candidate < Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) year += 1;
  return new Date(Date.UTC(year, monthIdx, day)).toISOString().slice(0, 10);
}

function findAirports(text: string) {
  const t = " " + text.toLowerCase().replace(/[^a-z0-9 ]/g, " ") + " ";
  const hits: { code: string; index: number }[] = [];
  for (const a of AIRPORTS) {
    for (const alias of [a.city.toLowerCase(), ...a.aliases, a.code.toLowerCase()]) {
      const idx = t.indexOf(" " + alias + " ");
      if (idx >= 0) {
        hits.push({ code: a.code, index: idx });
        break;
      }
    }
  }
  return hits.sort((x, y) => x.index - y.index);
}

function extract(text: string, s: DemoState) {
  const t = text.toLowerCase();
  const asked = s.asked;

  const card = resolveCard(text);
  if (card) s.card_id = card.id;

  // points
  const pm = t.match(/(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lac|l|k|m|million)?\s*(?:reward\s*|edge\s*|membership\s*)?(points|pts|miles|rp)\b/);
  if (pm) s.points = parseAmount(pm[1], pm[2]);
  else if (asked === "points") {
    const n = t.match(/(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lac|l|k|m|million)?/);
    if (n) s.points = parseAmount(n[1], n[2]);
  }

  // places
  const hits = findAirports(text);
  const fromMatch = t.match(/\bfrom\s+([a-z ]+?)(?:\s+(?:to|in|on|for|with|and)\b|[,.]|$)/);
  if (fromMatch) {
    const o = findAirports(fromMatch[1])[0];
    if (o) s.origin = o.code;
  }
  const others = hits.filter((h) => h.code !== s.origin);
  if (asked === "origin" && hits[0] && !fromMatch) s.origin = hits[0].code;
  else if (others[0] && (!s.destination || asked === "destination")) s.destination = others[0].code;

  // dates
  const dm = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:of\s*)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/) ??
    t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})\b/);
  if (dm) {
    const [a, b] = [dm[1], dm[2]];
    const month = MONTHS.indexOf(isNaN(Number(a)) ? a : b);
    const day = Number(isNaN(Number(a)) ? b : a);
    if (month >= 0 && day >= 1 && day <= 31) s.depart_date = nextDate(month, day);
  } else {
    const mm = t.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\b/);
    if (mm && (asked === "date" || !s.depart_date)) {
      s.depart_date = nextDate(MONTHS.indexOf(mm[1].slice(0, 3)), 10);
      if (s.flexible === undefined && /\b(sometime|anytime|whenever|around)\b/.test(t)) s.flexible = true;
    }
  }

  // nights
  const nm = t.match(/(\d+)\s*(nights?|days?)/);
  if (nm) s.nights = Math.max(1, Number(nm[1]));
  else if (/\btwo weeks\b|\bfortnight\b/.test(t)) s.nights = 14;
  else if (/\ba week\b|\bone week\b/.test(t)) s.nights = 7;
  else if (/\bweekend\b/.test(t)) s.nights = 2;
  else if (asked === "nights") {
    const n = t.match(/\b(\d{1,2})\b/);
    if (n) s.nights = Number(n[1]);
  }

  // flexibility
  if (/\b(not flexible|fixed|exact dates?|strict|no flexibility)\b/.test(t)) s.flexible = false;
  else if (/\bflexible\b|\bflex\b/.test(t)) s.flexible = true;
  else if (asked === "flexible") {
    if (/\b(yes|yeah|yep|sure|ok|okay|any|a bit|somewhat)\b/.test(t)) s.flexible = true;
    else if (/\b(no|nope|nah)\b/.test(t)) s.flexible = false;
  }

  // travelers
  const tm = t.match(/(\d+)\s*(people|persons|pax|adults|travell?ers|of us|guests)/) ?? t.match(/family of (\d+)/);
  if (tm) s.travelers = Number(tm[1]);
  else if (/\b(solo|alone|just me|myself|only me)\b/.test(t)) s.travelers = 1;
  else if (/\b(couple|wife|husband|partner|girlfriend|boyfriend|honeymoon|two of us)\b/.test(t)) s.travelers = 2;
  else if (asked === "travelers") {
    const n = t.match(/\b(\d)\b/);
    if (n) s.travelers = Number(n[1]);
  }

  // hotel class
  const sm = t.match(/\b([345])\s*-?\s*star/);
  if (sm) s.stars = Number(sm[1]);
  else if (/\b(luxury|luxurious|premium hotel)\b/.test(t)) s.stars = 5;
  else if (/\b(budget|cheap)\b/.test(t)) s.stars = 3;
  else if (asked === "stars") {
    const n = t.match(/\b([345])\b/);
    if (n) s.stars = Number(n[1]);
    else if (/\bmid\b|\bmidrange\b|\bmid-range\b/.test(t)) s.stars = 4;
  }

  if (/\bbusiness\b/.test(t)) s.cabin = "business";
  else if (/\bfirst class\b/.test(t)) s.cabin = "first";
  else if (/\bpremium economy\b/.test(t)) s.cabin = "premium_economy";
}

const QUESTIONS: Record<Slot, (s: DemoState) => string> = {
  card: () => "Hey! I'm PointPilot. I turn credit-card points into full trips. **Which credit card do you collect points on?** (e.g. HDFC Infinia, Axis Atlas, Amex, Chase Sapphire Reserve)",
  points: (s) => `Nice — **${CARDS.find((c) => c.id === s.card_id)?.name}**. **How many points do you have right now?**`,
  destination: () => "Great balance. **How would you like to spend them — where do you want to go?** (e.g. Vietnam, Bali, Dubai, Tokyo)",
  date: (s) => `${cityOf(s.destination)} — love it. **When do you want to go?** (a month is fine, e.g. “June”, or exact dates)`,
  origin: () => "**Which city will you fly from?**",
  nights: () => "**How many nights do you want to stay?**",
  flexible: () => "**Are your dates flexible by a few days?** If yes, I'll scan ±3 days for the cheapest award seats.",
  travelers: () => "**How many people are travelling?**",
  stars: () => "Last one: **what kind of hotel — 3★, 4★ or 5★?**",
};

const ORDER: Slot[] = ["card", "points", "destination", "date", "origin", "nights", "flexible", "travelers", "stars"];
const KEY: Record<Slot, keyof DemoState> = {
  card: "card_id", points: "points", destination: "destination", date: "depart_date", origin: "origin",
  nights: "nights", flexible: "flexible", travelers: "travelers", stars: "stars",
};

function cityOf(code?: string) {
  return AIRPORTS.find((a) => a.code === code)?.city ?? code ?? "";
}

function prettyDate(iso: string) {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

function callTool(name: string, input: Record<string, unknown>, emit: (e: AgentEvent) => void, n: number) {
  const id = `demo_${name}_${n}`;
  emit({ type: "tool_call", id, name, input });
  const result = executeTool(name, input);
  emit({ type: "tool_result", id, name, result });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return result as any;
}

export async function runDemoAgent(userText: string, prev: DemoState, emit: (e: AgentEvent) => void) {
  const s: DemoState = { ...prev };
  const hadCard = s.card_id;
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

  // Booking confirmation step
  if (s.plan && !s.booked) {
    if (/\b(yes|yeah|yep|book|go ahead|confirm|do it|sure|ok|okay)\b/i.test(userText)) {
      emit({ type: "text", text: "Booking it now — transferring points and reserving seats + room…" });
      await pause(500);
      const r = callTool("book_trip", { card_id: s.card_id, points_balance: s.points, ...s.plan }, emit, 99);
      s.booked = true;
      const bl = CARDS.find((c) => c.id === s.card_id)?.currency === "USD" ? "en-US" : "en-IN";
      emit({
        type: "text",
        text: `**You're all set!** Flight PNR **${r.flight_pnr}** · Hotel confirmation **${r.hotel_confirmation}**.\n\n${r.points_debited.toLocaleString(bl)} points used, ${r.points_remaining.toLocaleString(bl)} left, ${r.charged_to_card} charged to your card for taxes/fees.\n\n_Sandbox booking — this prototype doesn't issue real tickets._`,
      });
      emit({ type: "state", state: s });
      return;
    }
    // otherwise treat as a change request: re-extract and re-plan below
    s.plan = undefined;
  }

  extract(userText, s);
  if (s.card_id && !hadCard) callTool("lookup_card", { card_name: CARDS.find((c) => c.id === s.card_id)!.name }, emit, 1);
  if (!s.card_id && /\b(card|credit)\b/i.test(userText)) {
    emit({ type: "text", text: `I don't have that card in the prototype yet. Try one of: ${CARDS.map((c) => c.name).join(", ")}.` });
    s.asked = "card";
    emit({ type: "state", state: s });
    return;
  }

  const missing = ORDER.find((slot) => s[KEY[slot]] === undefined);
  if (missing) {
    s.asked = missing;
    emit({ type: "text", text: QUESTIONS[missing](s) });
    emit({ type: "state", state: s });
    return;
  }
  s.asked = undefined;

  // ---- all slots filled: plan the trip ----
  const loc = CARDS.find((c) => c.id === s.card_id)?.currency === "USD" ? "en-US" : "en-IN";
  const nights = s.nights!;
  const cabin = s.cabin ?? "economy";
  emit({ type: "text", text: `Got everything. Searching award space ${cityOf(s.origin)} → ${cityOf(s.destination)}${s.flexible ? " across ±3 days" : ""}, then hotels and the best transfer path…` });
  await pause(400);

  const flights = callTool("search_award_flights", {
    origin: s.origin, destination: s.destination, depart_date: s.depart_date, return_date: addDays(s.depart_date!, nights),
    flexible_days: s.flexible ? 3 : 0, cabin, travelers: s.travelers,
  }, emit, 2);
  if (flights.error) {
    emit({ type: "text", text: flights.error });
    emit({ type: "state", state: s });
    return;
  }

  // choose the flight that costs the fewest card points via a transfer partner with saver space
  const card = CARDS.find((c) => c.id === s.card_id)!;
  let best: { id: string; pts: number; cash: number } | null = null;
  for (const f of flights.options) {
    for (const a of f.award_prices) {
      const tr = card.transfers.find((t) => t.program === a.program_id);
      if (!tr || !a.saver_space) continue;
      const pts = a.miles_total / tr.ratio;
      if (!best || pts < best.pts || (pts === best.pts && f.cash_price_usd < best.cash)) best = { id: f.option_id, pts, cash: f.cash_price_usd };
    }
  }
  const flightId = best?.id ?? flights.options[0]?.option_id;
  const flight = flightId ? getFlightById(flightId) : null;
  await pause(400);

  const hotels = callTool("search_hotels", {
    destination: s.destination, check_in: flight?.depart_date ?? s.depart_date, nights, stars: s.stars, rooms: Math.ceil((s.travelers ?? 1) / 2), card_id: s.card_id,
  }, emit, 3);
  const hotel = hotels.options?.find((h: { award_available: boolean; transfer_from_card?: string | null }) => h.award_available && h.transfer_from_card) ?? hotels.options?.[0];
  await pause(400);

  const plan = callTool("build_points_plan", {
    card_id: s.card_id, points_balance: s.points, flight_option_id: flightId, hotel_option_id: hotel?.option_id,
  }, emit, 4);
  s.plan = { flight_option_id: flightId, hotel_option_id: hotel?.option_id };

  const steps = (plan.steps ?? [])
    .map((st: { step: number; action: string; card_points: number; partner_points?: number; ratio?: string; for: string; value_per_point: string }) =>
      `${st.step}. **${st.action}** — ${st.card_points.toLocaleString(loc)} ${card.rewardCurrency}${st.partner_points ? ` → ${st.partner_points.toLocaleString(loc)} partner points (${st.ratio})` : ""} for ${st.for.split(":")[0].toLowerCase()} · ${st.value_per_point}`)
    .join("\n");
  const days = dayPlan(cityOf(s.destination), nights)
    .map((d, i) => `- **Day ${i + 1}** (${prettyDate(addDays(flight?.depart_date ?? s.depart_date!, i))}): ${d}`)
    .join("\n");
  const hotelProgram = hotel ? PROGRAMS[hotel.program_id]?.name : "";

  emit({
    type: "text",
    text: `### ${cityOf(s.origin)} → ${cityOf(s.destination)} · ${nights} nights · ${s.travelers} traveler${s.travelers === 1 ? "" : "s"}

**Flight:** ${flight?.carrier} ${flight?.route} (${flight?.stops}), ${prettyDate(flight!.depart_date)} → ${prettyDate(flight!.return_date)}, ${cabin.replace("_", " ")}${s.flexible && flight?.depart_date !== s.depart_date ? ` — moved to ${prettyDate(flight!.depart_date)}, the best award + fare combo in your ±3-day window` : ""}

**Hotel:** ${hotel?.name} ${"★".repeat(hotel?.stars ?? 0)} (${hotelProgram}), ${nights} nights

**How we pay with points**
${steps}

**${plan.points_used.toLocaleString(loc)}** of ${s.points!.toLocaleString(loc)} points used · **${plan.out_of_pocket}** cash for taxes/fees · trip worth **${plan.trip_retail_price}** · **${plan.value_per_point}**
${plan.vs_portal_only}

**Day by day**
${days}

Want me to **book this**? Reply “yes” and I'll transfer the points and lock the seats + room. (Or tell me what to change — dates, hotel class, cabin.)`,
  });
  emit({ type: "state", state: s });
}

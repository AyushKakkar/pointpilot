import type Anthropic from "@anthropic-ai/sdk";
import { bookTrip, buildPointsPlan, lookupCard, searchFlights, searchHotels } from "./engine";

export const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "lookup_card",
    description:
      "Look up a credit card's rewards program: its reward currency, the value of a point in the bank's travel portal, and its airline/hotel transfer partners with ratios. Call this as soon as the user names their card.",
    input_schema: {
      type: "object",
      properties: { card_name: { type: "string", description: "Card name as the user said it, e.g. 'HDFC Infinia', 'Axis Atlas', 'Chase Sapphire Reserve'" } },
      required: ["card_name"],
      additionalProperties: false,
    },
  },
  {
    name: "search_award_flights",
    description:
      "Search round-trip flights with both cash fares and award (miles) prices per loyalty program. If the user is flexible, set flexible_days (1-3) to scan nearby dates and surface the cheapest. Returns option_ids to pass to build_points_plan.",
    input_schema: {
      type: "object",
      properties: {
        origin: { type: "string", description: "City or IATA code, e.g. 'Delhi' or 'DEL'" },
        destination: { type: "string", description: "City, country or IATA code, e.g. 'Hanoi', 'Vietnam'" },
        depart_date: { type: "string", description: "YYYY-MM-DD" },
        return_date: { type: "string", description: "YYYY-MM-DD" },
        flexible_days: { type: "integer", description: "0 if fixed dates; 1-3 to search ± that many days" },
        cabin: { type: "string", enum: ["economy", "premium_economy", "business", "first"] },
        travelers: { type: "integer", description: "Number of travelers" },
      },
      required: ["origin", "destination", "depart_date", "return_date", "flexible_days", "cabin", "travelers"],
      additionalProperties: false,
    },
  },
  {
    name: "search_hotels",
    description:
      "Search hotels at the destination with nightly cash prices and points prices (Marriott, IHG, Accor, Hyatt, Hilton). Filter by star rating. Returns option_ids to pass to build_points_plan.",
    input_schema: {
      type: "object",
      properties: {
        destination: { type: "string", description: "City name or IATA code" },
        check_in: { type: "string", description: "YYYY-MM-DD" },
        nights: { type: "integer" },
        stars: { type: "integer", enum: [3, 4, 5], description: "Hotel class the user wants" },
        rooms: { type: "integer" },
        card_id: { type: "string", description: "card_id from lookup_card, to flag which hotel programs the card transfers to" },
      },
      required: ["destination", "check_in", "nights", "stars", "rooms"],
      additionalProperties: false,
    },
  },
  {
    name: "build_points_plan",
    description:
      "Optimize how to pay for a chosen flight option and/or hotel option with the user's card points: picks the best transfer partner, computes card points needed, cash out of pocket, savings and value per point, and compares against the bank portal. Call it for your recommended combination (you may call it for alternatives too).",
    input_schema: {
      type: "object",
      properties: {
        card_id: { type: "string", description: "card_id from lookup_card" },
        points_balance: { type: "integer", description: "User's current card points balance" },
        flight_option_id: { type: "string" },
        hotel_option_id: { type: "string" },
      },
      required: ["card_id", "points_balance"],
      additionalProperties: false,
    },
  },
  {
    name: "book_trip",
    description:
      "Book the flights and hotel in the plan (sandbox booking in this prototype: transfers points and issues PNR/confirmation). ONLY call after the user has explicitly said yes to booking this exact plan in their latest message.",
    input_schema: {
      type: "object",
      properties: {
        card_id: { type: "string" },
        points_balance: { type: "integer" },
        flight_option_id: { type: "string" },
        hotel_option_id: { type: "string" },
        traveler_names: { type: "array", items: { type: "string" } },
      },
      required: ["card_id", "points_balance"],
      additionalProperties: false,
    },
  },
];

export function executeTool(name: string, input: Record<string, unknown>): unknown {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const a = input as any;
  switch (name) {
    case "lookup_card":
      return lookupCard(String(a.card_name ?? ""));
    case "search_award_flights":
      return searchFlights(a);
    case "search_hotels":
      return searchHotels(a);
    case "build_points_plan":
      return buildPointsPlan(a);
    case "book_trip":
      return bookTrip(a);
    default:
      return { error: `Unknown tool ${name}` };
  }
}

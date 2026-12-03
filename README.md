# PointPilot ✈️

**Tell it your credit card and your points. It plans the trip, and books it.**

**Live demo:** https://pointpilot-alpha.vercel.app

Millions of people sit on credit-card reward points (HDFC Infinia, Axis Atlas, Amex, Chase…) and either let them expire or burn them at ₹1 per point in the bank's portal. Getting real value means knowing transfer partners and ratios, hunting for award seats, and matching hotels. That's hours of work most people never do.

PointPilot is an AI agent that does all of it in one conversation:

1. **Asks** which card you hold, how many points you have, and how you want to spend them (for example, "Vietnam in June")
2. **Asks** about the trip: departure city, number of nights, flexible dates or not, number of travelers, and hotel class (3★, 4★ or 5★)
3. **Searches** award flights across loyalty programs (Air India Maharaja Club, KrisFlyer, Flying Blue…), scanning ±3 days if your dates are flexible
4. **Searches** hotels at your star level, with both cash and points prices
5. **Optimizes** the transfer path. It picks the partner and redemption mix that gets the most value per point, and it only transfers when that beats the bank portal
6. **Builds** the full trip: flights, hotel, transfer steps, cash out of pocket, value per point, and a day-by-day itinerary
7. **Books** it once you say yes. In this prototype, bookings are sandbox only

> Example: 3 lakh HDFC Infinia points, Delhi → Hanoi, 2 people, 7 nights, 5★.
> PointPilot transfers 54k points to Air India for the flights (₹2.13/pt instead of ₹1 in the portal) and books the hotel through SmartBuy. That covers a ₹2.37 lakh trip for ₹12k in taxes, uses 73k fewer points than the portal, and leaves 1.37 lakh points.

## Submission docs

- **Submission-3, Design the Conversation Flow:** [docs/Submission-3_Conversation-Flow_PointPilot.pdf](docs/Submission-3_Conversation-Flow_PointPilot.pdf) (source: `docs/submission-3.html`)

## Run it

```bash
npm install
npm run dev          # http://localhost:3000
```

- **Demo mode** (no key needed) is a deterministic agent that runs the same tools. It works offline, which helps for a live demo.
- **Live mode** sets `ANTHROPIC_API_KEY` (see `.env.example`). The agent becomes Claude (`claude-opus-5-5`) using tool calls. It understands free-form requests, handles changes ("make it 4 star", "what about Bali instead?"), and writes the itinerary itself.

## Architecture

```
app/page.tsx            Chat UI + live "Trip board" (card, flights, hotels, points plan, booking)
app/api/chat/route.ts   Streams agent events (NDJSON): text, tool_call, tool_result
lib/agent.ts            Claude tool-use loop (Messages API, adaptive thinking, refusal fallbacks)
lib/demo.ts             Scripted slot-filling agent (same tools) for keyless demos
lib/tools.ts            Tool schemas: lookup_card, search_award_flights, search_hotels,
                        build_points_plan, book_trip
lib/engine.ts           Award search + hotel search + transfer optimizer + sandbox booking
lib/data.ts             Cards, transfer ratios, loyalty programs, airports, carriers, hotels
```

The optimizer considers every combination of redemptions: a transfer partner for the flight, a partner for the hotel, or portal/cash. It maximizes **net value**, which is cash saved minus points burned × portal value. So it transfers only when a partner actually beats the portal, and it part-pays when the balance runs short.

## Prototype limits → roadmap

| Now (hackathon) | Next |
|---|---|
| Simulated award inventory and prices (deterministic) | Live award availability (airline APIs: Air India, KrisFlyer, Flying Blue; aggregators) |
| Illustrative transfer ratios | Ratios + live transfer bonuses kept up to date |
| Sandbox booking | Real ticketing through airline NDC / GDS (Amadeus, Duffel) and hotel APIs, after explicit user consent |
| Points balance entered by the user | Balance pulled from card accounts via Account Aggregator / bank partnerships |
| Single-city stays | Multi-city routing, points + cash optimization across a whole family's wallets |

---

Built in one night. Ratios, prices and availability in this prototype are illustrative.

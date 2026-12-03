import Anthropic from "@anthropic-ai/sdk";
import { executeTool, TOOLS } from "./tools";

export type AgentEvent =
  | { type: "text"; text: string }
  | { type: "tool_call"; id: string; name: string; input: unknown }
  | { type: "tool_result"; id: string; name: string; result: unknown }
  | { type: "history"; messages: Anthropic.Beta.BetaMessageParam[] }
  | { type: "state"; state: unknown }
  | { type: "error"; message: string }
  | { type: "done" };

const MODEL = process.env.CLAUDE_MODEL ?? "claude-opus-5-5";
const EFFORT = (process.env.CLAUDE_EFFORT ?? "medium") as "low" | "medium" | "high";

function systemPrompt() {
  const today = new Date().toISOString().slice(0, 10);
  return `You are PointPilot, an AI travel agent that turns credit-card reward points into complete trips.
Today is ${today}. Resolve relative dates ("June", "next month") to the NEXT future occurrence.

Your job, in order:
1. Find out (conversationally, 1-2 short questions per message, never a long form):
   - which credit card they hold and their points balance
   - how they want to spend the points (if a trip: where, and roughly when)
   - where they fly from, how many days/nights, whether dates are flexible, number of travelers
   - hotel class: 3, 4 or 5 star (and cabin if they hint at business class)
   Extract everything the user already gave you; don't re-ask. Call lookup_card as soon as the card is known.
2. When you have enough, search: search_award_flights (flexible_days=3 if flexible, else 0), then search_hotels
   (check_in = chosen flight's depart_date, pass card_id), then build_points_plan for your best combination.
   Prefer options whose award program is a transfer partner of the user's card and has saver space.
   If points are short, the plan tool falls back to portal/cash — explain the trade-off.
3. Present the trip: a short headline (e.g. "Delhi → Hanoi, 7 nights, 2 travelers"), the chosen flight and hotel,
   the exact point-transfer steps, points used vs. remaining, out-of-pocket cash, value per point, and a compact
   day-by-day itinerary (one line per day). Mention 1 alternative if meaningful. Keep it scannable markdown.
4. Ask if they want you to book it. Only call book_trip after an explicit "yes" to that exact plan.
   Bookings in this prototype are sandbox bookings — say so.

Style: warm, crisp, confident. Use the card's currency (₹ for Indian cards, $ for US cards). No walls of text.
The UI already renders tool results as rich cards, so summarize rather than repeating every number.`;
}

export async function runClaudeAgent(
  messages: Anthropic.Beta.BetaMessageParam[],
  emit: (e: AgentEvent) => void,
) {
  const client = new Anthropic();
  const history = [...messages];

  for (let turn = 0; turn < 12; turn++) {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: EFFORT },
      system: [{ type: "text", text: systemPrompt(), cache_control: { type: "ephemeral" } }],
      tools: TOOLS,
      messages: history,
    });

    if (response.stop_reason === "refusal") {
      emit({ type: "error", message: "The model declined this request. Try rephrasing." });
      break;
    }

    for (const block of response.content) {
      if (block.type === "text" && block.text.trim()) emit({ type: "text", text: block.text });
    }
    history.push({ role: "assistant", content: response.content as Anthropic.Beta.BetaContentBlockParam[] });

    if (response.stop_reason === "pause_turn") continue;
    if (response.stop_reason !== "tool_use") break;

    const toolResults: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const block of response.content) {
      if (block.type !== "tool_use") continue;
      emit({ type: "tool_call", id: block.id, name: block.name, input: block.input });
      let result: unknown;
      let isError = false;
      try {
        result = executeTool(block.name, block.input as Record<string, unknown>);
      } catch (err) {
        result = { error: String(err) };
        isError = true;
      }
      emit({ type: "tool_result", id: block.id, name: block.name, result });
      toolResults.push({ type: "tool_result", tool_use_id: block.id, content: JSON.stringify(result), is_error: isError });
    }
    history.push({ role: "user", content: toolResults });
  }

  emit({ type: "history", messages: history });
}

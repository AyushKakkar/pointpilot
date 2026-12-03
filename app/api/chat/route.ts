import type Anthropic from "@anthropic-ai/sdk";
import { runClaudeAgent, type AgentEvent } from "@/lib/agent";
import { runDemoAgent, type DemoState } from "@/lib/demo";

export const runtime = "nodejs";
export const maxDuration = 300;

const liveAvailable = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

interface Body {
  mode?: "live" | "demo";
  userText: string;
  history?: Anthropic.Beta.BetaMessageParam[];
  demoState?: DemoState;
}

export async function POST(req: Request) {
  const body = (await req.json()) as Body;
  const useLive = body.mode !== "demo" && liveAvailable();

  const stream = new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder();
      const emit = (e: AgentEvent) => controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      try {
        if (useLive) {
          const history: Anthropic.Beta.BetaMessageParam[] = [...(body.history ?? []), { role: "user", content: body.userText }];
          await runClaudeAgent(history, emit);
        } else {
          await runDemoAgent(body.userText, body.demoState ?? {}, emit);
        }
      } catch (err) {
        emit({ type: "error", message: err instanceof Error ? err.message : String(err) });
      }
      emit({ type: "done" });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

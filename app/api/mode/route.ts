export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({
    live: Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),
    model: process.env.CLAUDE_MODEL ?? "claude-opus-5-5",
  });
}

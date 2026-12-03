"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";

/* eslint-disable @typescript-eslint/no-explicit-any */
type ChatItem =
  | { kind: "user"; text: string }
  | { kind: "assistant"; text: string }
  | { kind: "tool"; id: string; name: string; input: any; done: boolean }
  | { kind: "error"; text: string };

interface Board {
  card?: any;
  flights?: any;
  hotels?: any;
  plan?: any;
  booking?: any;
}

const TOOL_LABEL: Record<string, (i: any) => string> = {
  lookup_card: (i) => `Looked up ${i.card_name} rewards & transfer partners`,
  search_award_flights: (i) => `Searched award flights ${i.origin} → ${i.destination}${i.flexible_days ? ` (±${i.flexible_days} days)` : ""}`,
  search_hotels: (i) => `Searched ${i.stars ?? ""}${i.stars ? "★ " : ""}hotels in ${i.destination}`,
  build_points_plan: () => "Optimized points transfer plan",
  book_trip: () => "Booked flights + hotel (sandbox)",
};

const STARTERS = [
  "I have an HDFC Infinia with 3 lakh points and want a trip to Vietnam in June",
  "Axis Atlas, 1.5 lakh EDGE miles — Bali with my wife, 5 nights, 4 star",
  "Chase Sapphire Reserve, 180k points, Tokyo in April from San Francisco, business class",
];

// number grouping follows the card's currency (1,80,000 for INR; 180,000 for USD)
let NUM_LOCALE = "en-IN";
const fmtNum = (n: number) => (typeof n === "number" ? n.toLocaleString(NUM_LOCALE) : n);
const money = (usd: number, cur?: string) =>
  cur === "USD" ? "$" + Math.round(usd).toLocaleString("en-US") : "₹" + Math.round(usd * 85).toLocaleString("en-IN");

export default function Home() {
  const [items, setItems] = useState<ChatItem[]>([]);
  const [board, setBoard] = useState<Board>({});
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<boolean | null>(null);
  const [mode, setMode] = useState<"live" | "demo">("demo");
  const history = useRef<any[]>([]);
  const demoState = useRef<any>({});
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/mode")
      .then((r) => r.json())
      .then((d) => {
        setLive(d.live);
        setMode(d.live ? "live" : "demo");
      })
      .catch(() => setLive(false));
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [items, busy]);

  const cur = board.card?.display_currency ?? "INR";
  NUM_LOCALE = cur === "USD" ? "en-US" : "en-IN";

  function reset() {
    setItems([]);
    setBoard({});
    history.current = [];
    demoState.current = {};
  }

  async function send(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    setInput("");
    setItems((x) => [...x, { kind: "user", text: t }]);
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, userText: t, history: history.current, demoState: demoState.current }),
      });
      if (!res.body) throw new Error("No response stream");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) if (line.trim()) handle(JSON.parse(line));
      }
    } catch (e) {
      setItems((x) => [...x, { kind: "error", text: String(e) }]);
    } finally {
      setBusy(false);
    }
  }

  function handle(e: any) {
    switch (e.type) {
      case "text":
        setItems((x) => [...x, { kind: "assistant", text: e.text }]);
        break;
      case "tool_call":
        setItems((x) => [...x, { kind: "tool", id: e.id, name: e.name, input: e.input, done: false }]);
        break;
      case "tool_result":
        setItems((x) => x.map((it) => (it.kind === "tool" && it.id === e.id ? { ...it, done: true } : it)));
        if (e.result?.error) break;
        setBoard((b) => {
          if (e.name === "lookup_card" && e.result.found) return { ...b, card: e.result };
          if (e.name === "search_award_flights") return { ...b, flights: e.result, plan: undefined, booking: undefined };
          if (e.name === "search_hotels") return { ...b, hotels: e.result, plan: undefined, booking: undefined };
          if (e.name === "build_points_plan") return { ...b, plan: e.result };
          if (e.name === "book_trip") return { ...b, booking: e.result };
          return b;
        });
        break;
      case "history":
        history.current = e.messages;
        break;
      case "state":
        demoState.current = e.state;
        break;
      case "error":
        setItems((x) => [...x, { kind: "error", text: e.message }]);
        break;
    }
  }

  const empty = items.length === 0;

  return (
    <div className="min-h-dvh flex flex-col">
      {/* header */}
      <header className="flex items-center justify-between px-5 md:px-8 py-4 border-b border-line/70 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-gold to-teal grid place-items-center text-bg font-black">P</div>
          <div>
            <div className="font-semibold tracking-tight text-lg leading-none">PointPilot</div>
            <div className="text-xs text-muted mt-1">Your card points → a fully planned trip</div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <div className="flex rounded-full border border-line overflow-hidden">
            <button
              onClick={() => live && setMode("live")}
              disabled={!live}
              title={live ? "Claude agent with tool use" : "Set ANTHROPIC_API_KEY to enable"}
              className={`px-3 py-1.5 ${mode === "live" ? "bg-teal text-bg font-semibold" : "text-muted"} ${!live ? "opacity-40 cursor-not-allowed" : ""}`}
            >
              Live · Claude
            </button>
            <button onClick={() => setMode("demo")} className={`px-3 py-1.5 ${mode === "demo" ? "bg-gold text-bg font-semibold" : "text-muted"}`}>
              Demo
            </button>
          </div>
          {!empty && (
            <button onClick={reset} className="px-3 py-1.5 rounded-full border border-line text-muted hover:text-ink">
              New trip
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] gap-0 min-h-0">
        {/* chat */}
        <section className="flex flex-col min-h-0 lg:h-[calc(100dvh-69px)] border-r border-line/60">
          <div className="flex-1 overflow-y-auto scroll-thin px-4 md:px-8 py-6 space-y-3">
            {empty && (
              <div className="max-w-xl mx-auto pt-6 md:pt-12">
                <h1 className="text-3xl md:text-4xl font-semibold tracking-tight leading-tight">
                  Tell me your card and points.
                  <br />
                  <span className="text-gold">I&apos;ll plan — and book — the trip.</span>
                </h1>
                <p className="text-muted mt-4">
                  PointPilot finds award seats, picks the best transfer partner for your card, matches a hotel at your star level, and builds a
                  day-by-day itinerary.
                </p>
                <div className="mt-6 space-y-2">
                  {STARTERS.map((s) => (
                    <button
                      key={s}
                      onClick={() => send(s)}
                      className="w-full text-left rounded-xl border border-line bg-panel/70 hover:bg-panel2 px-4 py-3 text-sm transition"
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted mt-4">
                  {live === false ? "Demo mode: scripted agent on simulated inventory. Add ANTHROPIC_API_KEY for the live Claude agent." : live ? "Live mode: Claude Opus 5.5 agent with tool use." : ""}
                </p>
              </div>
            )}

            {items.map((it, i) => {
              if (it.kind === "user")
                return (
                  <div key={i} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-md bg-teal/15 border border-teal/30 px-4 py-2.5 text-sm">{it.text}</div>
                  </div>
                );
              if (it.kind === "assistant")
                return (
                  <div key={i} className="max-w-[92%] rounded-2xl rounded-bl-md bg-panel border border-line px-4 py-3 text-sm md leading-relaxed">
                    <ReactMarkdown>{it.text}</ReactMarkdown>
                  </div>
                );
              if (it.kind === "tool")
                return (
                  <div key={i} className="flex items-center gap-2 text-xs text-muted pl-1">
                    <span className={`h-2 w-2 rounded-full ${it.done ? "bg-teal" : "bg-gold dot"}`} />
                    <span className="font-mono">{(TOOL_LABEL[it.name] ?? ((x: any) => x))(it.input)}</span>
                  </div>
                );
              return (
                <div key={i} className="text-sm rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2 text-red-200">
                  {it.text}
                </div>
              );
            })}
            {busy && (
              <div className="flex gap-1 pl-2 py-2">
                <span className="dot h-2 w-2 rounded-full bg-muted" />
                <span className="dot h-2 w-2 rounded-full bg-muted" />
                <span className="dot h-2 w-2 rounded-full bg-muted" />
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="p-3 md:p-4 border-t border-line/60"
          >
            <div className="flex gap-2 rounded-2xl border border-line bg-panel px-3 py-2 focus-within:border-teal/60">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={empty ? "e.g. HDFC Infinia, 3 lakh points, Vietnam in June…" : "Reply…"}
                className="flex-1 bg-transparent outline-none text-sm py-1.5 placeholder:text-muted/70"
                autoFocus
              />
              <button disabled={busy || !input.trim()} className="rounded-xl bg-gold text-bg text-sm font-semibold px-4 disabled:opacity-40">
                Send
              </button>
            </div>
          </form>
        </section>

        {/* trip board */}
        <aside className="min-h-0 lg:h-[calc(100dvh-69px)] overflow-y-auto scroll-thin px-4 md:px-8 py-6 space-y-5 bg-black/10">
          <div className="text-xs uppercase tracking-[0.18em] text-muted">Trip board</div>
          {!board.card && !board.flights && (
            <div className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">
              Your card, flights, hotel and points plan will appear here as the agent works.
            </div>
          )}

          {board.card && <CardPanel card={board.card} plan={board.plan} />}
          {board.booking && <BookingPanel b={board.booking} />}
          {board.plan && <PlanPanel plan={board.plan} />}
          {board.flights && <FlightsPanel f={board.flights} selected={board.plan?.flight_option_id} cur={cur} />}
          {board.hotels && <HotelsPanel h={board.hotels} selected={board.plan?.hotel_option_id} cur={cur} />}
        </aside>
      </main>
    </div>
  );
}

function Panel({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-panel/80 p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {right && <div className="text-xs text-muted">{right}</div>}
      </div>
      {children}
    </section>
  );
}

function CardPanel({ card, plan }: { card: any; plan?: any }) {
  return (
    <div className="rounded-2xl p-5 bg-gradient-to-br from-[#2a3355] via-[#1b2440] to-[#121a30] border border-line relative overflow-hidden">
      <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-gold/10 blur-2xl" />
      <div className="text-xs text-muted">{card.issuer}</div>
      <div className="text-lg font-semibold mt-0.5">{card.name}</div>
      <div className="text-xs text-muted">{card.reward_currency}</div>
      {plan && (
        <div className="mt-4 flex gap-6 text-sm">
          <div>
            <div className="text-muted text-xs">Balance</div>
            <div className="font-mono">{fmtNum(plan.points_balance)}</div>
          </div>
          <div>
            <div className="text-muted text-xs">Using</div>
            <div className="font-mono text-gold">{fmtNum(plan.points_used)}</div>
          </div>
          <div>
            <div className="text-muted text-xs">Left</div>
            <div className="font-mono">{fmtNum(plan.points_remaining)}</div>
          </div>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {card.transfer_partners?.map((p: any) => (
          <span key={p.program_id} className={`text-[11px] rounded-full px-2 py-0.5 border ${p.type === "airline" ? "border-teal/40 text-teal" : "border-gold/40 text-gold"}`}>
            {p.program.replace(/ (Maharaja Club|One Rewards|Live Limitless|Guest|Skywards|MileagePlus|SkyMiles|Honors)$/, "")}
          </span>
        ))}
      </div>
    </div>
  );
}

function PlanPanel({ plan }: { plan: any }) {
  return (
    <Panel title="Points plan" right={plan.value_per_point}>
      <div className="grid grid-cols-3 gap-2 mb-4">
        <Stat label="Trip worth" value={plan.trip_retail_price} />
        <Stat label="You pay" value={plan.out_of_pocket} accent />
        <Stat label="You save" value={plan.you_save} />
      </div>
      <ol className="space-y-2">
        {plan.steps?.map((s: any) => (
          <li key={s.step} className="flex gap-3 rounded-xl bg-panel2 border border-line px-3 py-2.5">
            <div className="h-6 w-6 shrink-0 rounded-full bg-gold/20 text-gold text-xs grid place-items-center font-semibold">{s.step}</div>
            <div className="text-sm">
              <div className="font-medium">{s.action}</div>
              <div className="text-xs text-muted mt-0.5">
                {s.for} · {fmtNum(s.card_points)} pts{s.partner_points ? ` → ${fmtNum(s.partner_points)} (${s.ratio})` : ""} · cash {s.cash_component} ·{" "}
                <span className="text-teal">{s.value_per_point}</span>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted mt-3">{plan.vs_portal_only}</p>
    </Panel>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-xl bg-panel2 border border-line px-3 py-2">
      <div className="text-[11px] text-muted">{label}</div>
      <div className={`font-semibold font-mono text-sm ${accent ? "text-gold" : ""}`}>{value}</div>
    </div>
  );
}

function FlightsPanel({ f, selected, cur }: { f: any; selected?: string; cur: string }) {
  return (
    <Panel title={`Flights · ${f.origin} → ${f.destination}`} right={`${f.cabin.replace("_", " ")} · ${f.travelers} pax · ${f.searched_window}`}>
      <div className="space-y-2">
        {f.options?.map((o: any) => {
          const sel = o.option_id === selected;
          return (
            <div key={o.option_id} className={`rounded-xl border px-3 py-2.5 ${sel ? "border-gold bg-gold/5" : "border-line bg-panel2"}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-medium">
                  {o.carrier} <span className="text-muted font-normal">· {o.route}</span>
                </div>
                {sel && <span className="text-[10px] uppercase tracking-wider text-gold font-semibold">Picked</span>}
              </div>
              <div className="text-xs text-muted mt-0.5">
                {o.depart_date} → {o.return_date} · {o.stops} · {o.duration_hours}h · cash {money(o.cash_price_usd, cur)}
              </div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {o.award_prices.map((a: any) => (
                  <span key={a.program_id} className={`text-[11px] font-mono rounded-md px-1.5 py-0.5 border ${a.saver_space ? "border-teal/30 text-ink" : "border-line text-muted line-through"}`}>
                    {a.program.split(" ").slice(0, 2).join(" ")} {fmtNum(a.miles_total)}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function HotelsPanel({ h, selected, cur }: { h: any; selected?: string; cur: string }) {
  return (
    <Panel title={`Hotels · ${h.city}`} right={`${h.check_in} → ${h.check_out} · ${h.nights} nights`}>
      <div className="grid sm:grid-cols-2 gap-2">
        {h.options?.map((o: any) => {
          const sel = o.option_id === selected;
          return (
            <div key={o.option_id} className={`rounded-xl border px-3 py-2.5 ${sel ? "border-gold bg-gold/5" : "border-line bg-panel2"}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="text-sm font-medium leading-tight">{o.name}</div>
                <div className="text-gold text-xs whitespace-nowrap">{"★".repeat(o.stars)}</div>
              </div>
              <div className="text-xs text-muted mt-1">
                {o.program} · {o.rating}/5
              </div>
              <div className="text-xs mt-1.5 font-mono">
                {money(o.cash_per_night_usd, cur)}/night · {o.award_available ? `${fmtNum(o.points_total)} pts total` : <span className="text-muted">no award space</span>}
              </div>
              {o.perk && <div className="text-[11px] text-teal mt-1">{o.perk}</div>}
              {sel && <div className="text-[10px] uppercase tracking-wider text-gold font-semibold mt-1">Picked</div>}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function BookingPanel({ b }: { b: any }) {
  return (
    <section className="rounded-2xl border border-teal/50 bg-teal/10 p-4">
      <div className="text-xs uppercase tracking-[0.18em] text-teal">Booked · sandbox</div>
      <div className="grid sm:grid-cols-2 gap-3 mt-3 text-sm">
        {b.flight_pnr && (
          <div>
            <div className="text-xs text-muted">Flight PNR</div>
            <div className="font-mono text-xl font-semibold">{b.flight_pnr}</div>
            <div className="text-xs text-muted mt-1">{b.flight}</div>
          </div>
        )}
        {b.hotel_confirmation && (
          <div>
            <div className="text-xs text-muted">Hotel confirmation</div>
            <div className="font-mono text-xl font-semibold">{b.hotel_confirmation}</div>
            <div className="text-xs text-muted mt-1">{b.hotel}</div>
          </div>
        )}
      </div>
      <div className="text-xs text-muted mt-3">
        {fmtNum(b.points_debited)} points debited · {fmtNum(b.points_remaining)} left · {b.charged_to_card} charged to card
      </div>
    </section>
  );
}

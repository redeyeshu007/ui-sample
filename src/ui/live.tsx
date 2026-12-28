import { FastForward, Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";
import type { AgentKey, DemoEvent, StageKey } from "../data/types";
import { clockText } from "../lib/format";
import { getState, pauseClock, skipClock, speedClock, useStore } from "../store/data";
import { positionAt } from "../store/player";
import { Button } from "./base";
import { cn } from "@/lib/utils";

export const STAGES: { key: StageKey; label: string; short: string }[] = [
  { key: "read", label: "Reading the document", short: "Reading" },
  { key: "readers", label: "Two independent readers", short: "Readers" },
  { key: "checks", label: "Checking the readers' answers", short: "Checks" },
  { key: "argument", label: "The argument", short: "Argument" },
  { key: "compare", label: "Comparing circular, policy and live rule", short: "Comparison" },
  { key: "changes", label: "Gaps and suggested changes", short: "Changes" },
];
export const AGENTS: Record<AgentKey, string> = {
  reader: "Reader", A1: "Extractor", A2: "Verifier", C: "Checks", A3: "Advocate", A4: "Challenger", A5: "Adjudicator", C5: "Comparison", A6: "Gap Analyst", C6: "Record",
};

/** The time now, refreshed while something is playing. */
export function useNow(active: boolean, every = 100) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [active, every]);
  return now;
}
/** Position of a playing item in milliseconds, or null when nothing is playing under this key. */
export function useClock(key: string) {
  const clock = useStore().clocks[key];
  const now = useNow(!!clock && !clock.paused);
  // Read the clock afresh so a change of speed never shows an older position.
  const current = getState().clocks[key];
  return { clock, pos: current ? positionAt(current, Math.max(now, current.anchor)) : null };
}

export function ClockControls({ clockKey }: { clockKey: string }) {
  const clock = useStore().clocks[clockKey];
  if (!clock) return null;
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Playback">
      <Button kind="quiet" small onClick={() => pauseClock(clockKey, !clock.paused)}>{clock.paused ? <Play size={14} /> : <Pause size={14} />}{clock.paused ? "Resume" : "Pause"}</Button>
      {[1, 2, 4].map((x) => (
        <button key={x} type="button" aria-pressed={clock.speed === x} onClick={() => speedClock(clockKey, x)} className={cn("h-8 min-w-9 rounded-full border-0 bg-transparent text-[12.5px] font-semibold text-soft hover:bg-[var(--well)]", clock.speed === x && "!bg-[var(--well)] text-ink")}>{x}x</button>
      ))}
      <Button kind="quiet" small onClick={() => skipClock(clockKey)}><FastForward size={14} />Skip to result</Button>
    </div>
  );
}

type Filter = "all" | "agent" | "problems";
const ROW = 28;
/** Plain log lines with a time. Only the rows in view are drawn. */
export function Logs({ events, agent, open: startOpen = false }: { events: DemoEvent[]; agent?: AgentKey | null; open?: boolean }) {
  const [big, setBig] = useState(startOpen);
  const [filter, setFilter] = useState<Filter>("all");
  const [raw, setRaw] = useState<number | null>(null);
  const [follow, setFollow] = useState(true);
  const [top, setTop] = useState(0);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const list = events.filter((e) => filter === "all" || (filter === "agent" ? e.agent === agent : e.status === "warning"));
  const height = big ? 336 : 112;
  useEffect(() => {
    if (box && follow) box.scrollTop = box.scrollHeight;
  }, [box, follow, list.length, height]);
  const first = Math.max(0, Math.floor(top / ROW) - 4);
  const rows = list.slice(first, first + Math.ceil(height / ROW) + 8);
  const chosen = events.find((e) => e.seq === raw);
  return (
    <section className="pane overflow-hidden" aria-label="Logs">
      <header className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] px-4 py-2">
        <button type="button" aria-expanded={big} onClick={() => setBig(!big)} className="chip f-white border-0">Logs · {big ? "smaller" : "larger"}</button>
        <div className="flex gap-1" role="group" aria-label="Filter logs">
          {([["all", "All"], ...(agent ? [["agent", AGENTS[agent]]] : []), ["problems", "Warnings and errors"]] as [Filter, string][]).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={cn("rounded-full border-0 bg-transparent px-2.5 py-1 text-[12px] font-semibold text-soft", filter === id && "!bg-[var(--well)] text-ink")}>{label}</button>
          ))}
        </div>
        <span className="ml-auto text-[12px] text-quiet">{list.length} lines</span>
      </header>
      <div className="relative">
        <div ref={setBox} className="scroll overflow-y-auto px-2" style={{ height }} tabIndex={0} role="log" aria-live="off"
          onScroll={(e) => { const el = e.currentTarget; setTop(el.scrollTop); setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < ROW); }}>
          <div style={{ height: list.length * ROW, position: "relative" }}>
            {rows.map((e, i) => (
              <button key={e.seq} type="button" title="Show the raw event" onClick={() => setRaw(raw === e.seq ? null : e.seq)} style={{ top: (first + i) * ROW, height: ROW }}
                className="absolute inset-x-0 flex items-center gap-3 rounded-lg border-0 bg-transparent px-2 text-left text-[12.5px] hover:bg-[var(--well)]">
                <span className="w-10 flex-none text-quiet">{clockText(e.at_ms)}</span>
                <span className="w-24 flex-none truncate font-semibold max-sm:hidden">{e.agent ? AGENTS[e.agent] : "System"}</span>
                <span className={cn("truncate", e.status === "warning" && "font-semibold")}>{e.status === "warning" && <span className="mark-bad">Warning: </span>}{e.message}</span>
              </button>
            ))}
          </div>
          {!list.length && <p className="py-3 text-center text-[12.5px] text-quiet">No lines for this filter yet.</p>}
        </div>
        {!follow && <Button small kind="main" className="absolute bottom-2 right-4" onClick={() => setFollow(true)}>Jump to latest</Button>}
      </div>
      {chosen && <pre className="m-0 max-h-40 overflow-auto border-t border-[var(--line)] bg-[var(--well)] px-4 py-3 text-[11.5px]">{JSON.stringify(chosen, null, 2)}</pre>}
      <p className="sr-only" aria-live="polite">{events.filter((e) => e.status === "done" && e.kind.endsWith("_done")).at(-1)?.message}</p>
    </section>
  );
}

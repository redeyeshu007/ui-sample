/** The graph of one run, adapted from kk's supplied agent-flow.tsx: dotted canvas, rounded cards, elbow wires with moving dashes. */
import { Check, type LucideIcon } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { useWidth } from "./base";
import { cn } from "@/lib/utils";

export interface FlowNode {
  id: string; icon: LucideIcon; title: string; detail: string;
  state: "done" | "failed" | "skipped" | "stopped";
  /** Column, and row 0 (top) to 2 (bottom); 1 is the middle line. */
  col: number; row: number;
}
const HEIGHT = 440, NODE_H = 100, GAP = 22;

function wire(x1: number, y1: number, x2: number, y2: number) {
  if (Math.abs(x1 - x2) < 2 || Math.abs(y1 - y2) < 2) return `M${x1} ${y1}L${x2} ${y2}`;
  const mid = (x1 + x2) / 2, r = Math.min(14, Math.abs(mid - x1), Math.abs(y2 - y1) / 2);
  const sx = Math.sign(x2 - x1), sy = Math.sign(y2 - y1);
  return `M${x1} ${y1}H${mid - r * sx}Q${mid} ${y1} ${mid} ${y1 + r * sy}V${y2 - r * sy}Q${mid} ${y2} ${mid + r * sx} ${y2}H${x2}`;
}

export function AgentFlow({ nodes, links, onOpen, stepMs = 420 }: { nodes: FlowNode[]; links: [string, string][]; onOpen: (id: string) => void; stepMs?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [hovered, setHovered] = useState<string | null>(null);
  useEffect(() => {
    if (reduce) { setStep(links.length); return; }
    if (step >= links.length) return;
    const id = setTimeout(() => setStep(step + 1), stepMs);
    return () => clearTimeout(id);
  }, [step, links.length, reduce, stepMs]);

  const cols = Math.max(...nodes.map((n) => n.col)) + 1;
  const list = width < cols * 132 + (cols - 1) * GAP;
  const w = (width - 32 - GAP * (cols - 1)) / cols;
  const left = (n: FlowNode) => 16 + n.col * (w + GAP);
  const cy = (n: FlowNode) => 66 + n.row * ((HEIGHT - 132) / 2);
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const linked = (id: string) => !hovered || id === hovered || links.some((l) => l.includes(hovered) && l.includes(id));
  const lit = (id: string) => links[0]?.[0] === id || links.some((l, i) => l[1] === id && i < step);

  return (
    <div ref={ref} className="pane overflow-hidden">
      <div className={cn(list ? "p-3" : "relative")} style={list ? undefined : { height: HEIGHT }}>
        {!list && <div aria-hidden="true" className="absolute inset-0 opacity-20" style={{ backgroundImage: "radial-gradient(var(--ink) 1px, transparent 1px)", backgroundSize: "20px 20px", backgroundPosition: "10px 10px" }} />}
        {!list && width > 0 && (
          <svg className="absolute inset-0 size-full" aria-hidden="true">
            {links.map(([from, to], i) => {
              const a = byId[from]!, b = byId[to]!;
              const vertical = a.col === b.col;
              const d = vertical ? wire(left(a) + w / 2, cy(a) + NODE_H / 2, left(b) + w / 2, cy(b) - NODE_H / 2) : wire(left(a) + w, cy(a), left(b), cy(b));
              const on = hovered ? from === hovered || to === hovered : i < step;
              const dead = a.state === "skipped" || b.state === "skipped";
              return (
                <g key={`${from}-${to}`} fill="none">
                  <path d={d} stroke="var(--line-2)" strokeWidth={2} strokeDasharray={dead ? "3 6" : undefined} />
                  {!dead && <path d={d} stroke="var(--ink)" strokeWidth={3} strokeDasharray="7 5" className="wire-dash transition-opacity duration-500" style={{ opacity: on ? 1 : 0 }} />}
                </g>
              );
            })}
          </svg>
        )}
        <ol className={cn("m-0 list-none p-0", list ? "grid gap-2" : "absolute inset-0")}>
          {nodes.map((n) => {
            const done = n.state === "done" && lit(n.id);
            return (
              <li key={n.id} className={cn(!list && "absolute")} style={list ? undefined : { left: left(n), top: cy(n) - NODE_H / 2, width: w, height: NODE_H }}>
                <button type="button" onClick={() => onOpen(n.id)} onMouseEnter={() => setHovered(n.id)} onMouseLeave={() => setHovered(null)} onFocus={() => setHovered(n.id)} onBlur={() => setHovered(null)} data-node={n.id}
                  className={cn("relative flex size-full items-center gap-2.5 rounded-2xl border-0 bg-[var(--surface)] p-2.5 text-left shadow-[inset_0_0_0_1px_var(--line-2),var(--shadow-lift)] transition-[opacity,transform] duration-300 hover:-translate-y-0.5",
                    n.state === "skipped" && "f-hatch", !linked(n.id) && "opacity-40", !list && w < 190 && "flex-col justify-center gap-1 text-center")}>
                  <span className={cn("grid size-8 flex-none place-items-center rounded-xl", "f-grey", (n.state === "failed" || n.state === "stopped") && "mark-bad")}><n.icon className="size-4" aria-hidden="true" /></span>
                  <span className="min-w-0 max-w-full">
                    <b className="block truncate text-[13px]">{n.title}</b>
                    <span className="block truncate text-[11.5px] text-soft" title={n.detail}>{n.detail}</span>
                  </span>
                  {done && <span className="f-white absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full"><Check className="mark-good size-3" strokeWidth={3.2} aria-hidden="true" /></span>}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

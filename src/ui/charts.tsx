/**
 * Gauge, bar chart, heatmap and donut, adapted from kk's supplied dashboard design. Original credit:
 * Corbel — Sales Analytics Dashboard, a free piece by Code and Chill.
 * Full Corbel app, every page: https://codeandchill.store/templates/corbel?utm_source=21st&utm_medium=code
 */
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useId, useState } from "react";
import { DAYPART_HOURS, DAYPARTS, WEEKDAYS, plural } from "../lib/format";
import type { Dashboard } from "../store/figures";
import { Count, EXPO, IN_OUT } from "./base";
import { cn } from "@/lib/utils";

const ARC = "M30 125 A90 90 0 0 1 210 125";
const TICKS = 31;
export function Gauge({ value, total, note }: { value: number; total: number; note: string }) {
  const share = total ? value / total : 0;
  const reduce = useReducedMotion();
  const v = useMotionValue(0);
  useEffect(() => {
    if (reduce) { v.set(share); return; }
    const c = animate(v, share, { duration: 1.4, ease: IN_OUT });
    return () => c.stop();
  }, [share, reduce, v]);
  const kx = useTransform(v, (x) => 120 + 90 * Math.cos(Math.PI * (1 - x)));
  const ky = useTransform(v, (x) => 125 - 90 * Math.sin(Math.PI * (1 - x)));
  return (
    <div className="relative mx-auto w-full max-w-[290px]">
      <svg viewBox="0 0 240 136" className="block h-auto w-full overflow-visible" role="img" aria-label={total ? `${value} of ${total} ${note}` : note}>
        {Array.from({ length: TICKS }, (_, i) => {
          const a = Math.PI * (1 - i / (TICKS - 1)), r2 = i % 5 === 0 ? 113 : 109;
          return <line key={i} x1={120 + 104 * Math.cos(a)} y1={125 - 104 * Math.sin(a)} x2={120 + r2 * Math.cos(a)} y2={125 - r2 * Math.sin(a)} stroke="var(--on-ink)" strokeWidth={2} strokeLinecap="round" opacity={total && i <= share * (TICKS - 1) ? 0.9 : 0.16} />;
        })}
        <path d={ARC} fill="none" stroke="var(--on-dark-fill)" strokeWidth={16} strokeLinecap="round" />
        {share > 0 && <motion.path d={ARC} fill="none" stroke="var(--on-ink)" strokeWidth={16} strokeLinecap="round" style={{ pathLength: v }} />}
        <motion.circle r={10} cx={kx} cy={ky} fill="var(--on-ink)" />
        <motion.circle r={4} cx={kx} cy={ky} fill="var(--ink)" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 grid justify-items-center">
        <b className="text-[34px] font-semibold leading-none tracking-[-0.035em]">{total ? <><Count value={value} /> <span className="text-[18px] text-[var(--on-dark-soft)]">of {total}</span></> : "—"}</b>
        <small className="mt-1 text-xs text-[var(--on-dark-soft)]">{note}</small>
      </div>
    </div>
  );
}

export function BarChart({ data }: { data: Dashboard["bars"] }) {
  const { months, unit, title } = data;
  const peak = months.reduce((b, m, i) => (m.value >= (months[b]?.value ?? 0) ? i : b), 0);
  const [pinned, setPinned] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const shown = Math.min(hover ?? pinned ?? peak, Math.max(0, months.length - 1));
  const top = Math.max(4, Math.ceil(Math.max(0, ...months.map((m) => m.value)) / 4) * 4);
  const total = months.reduce((a, m) => a + m.value, 0);
  const picked = hover ?? pinned;
  const onKey = (i: number) => (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const n = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? months.length - 1 : -1;
    if (n < 0 || n >= months.length) return;
    e.preventDefault();
    setPinned(n); setHover(null);
    (e.currentTarget.parentElement?.children[n] as HTMLElement).focus();
  };
  return (
    <>
      <header className="mb-4 flex min-h-8 flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        <p className="text-[12.5px] text-soft" aria-live="polite">{months[shown] ? <><b className="chip f-black mr-2">{months[shown]!.label}: {months[shown]!.value}</b></> : null}{total} {unit} in all</p>
      </header>
      {!months.length ? <p className="grid h-[238px] place-items-center text-quiet">Nothing to show yet.</p> : (
        <div className="relative pb-7 pl-9">
          <div className="relative h-[238px] max-sm:h-[200px]">
            <div className="absolute inset-0 flex flex-col justify-between" aria-hidden="true">
              {[4, 3, 2, 1, 0].map((i) => (
                <div key={i} className="relative h-0 border-t border-dashed border-[var(--line-2)]"><span className="absolute -left-9 -top-2 w-7 text-right text-[11px] text-quiet">{(top * i) / 4}</span></div>
              ))}
            </div>
            <div role="group" aria-label={`${title}. Use the arrow keys to read each month.`} className="absolute inset-0 grid auto-cols-fr grid-flow-col" onPointerLeave={() => setHover(null)}>
              {months.map((m, i) => (
                <button key={m.key} type="button" tabIndex={i === shown ? 0 : -1} aria-label={`${m.label} ${m.key.slice(0, 4)}: ${m.value} ${unit}`} onPointerEnter={() => setHover(i)} onFocus={() => setPinned(i)} onClick={() => setPinned(i)} onKeyDown={onKey(i)}
                  className="relative flex h-full justify-center rounded-[10px] border-0 bg-transparent p-0">
                  <span className="relative h-full w-[min(34px,70%)] overflow-hidden rounded-full">
                    <motion.span className={cn("absolute inset-0 rounded-full transition-colors", picked !== null && i !== shown ? "bg-[var(--step-1)]" : "bg-[var(--fill-strong)]")}
                      initial={{ y: "100%" }} animate={{ y: `${100 - (m.value / top) * 100}%` }} transition={{ duration: 0.9, ease: EXPO, delay: i * 0.03 }} />
                  </span>
                  <span className={cn("absolute -bottom-6 text-[11px]", i === shown ? "font-bold" : "text-quiet")}>{m.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function Heatmap({ title, grid }: Dashboard["heat"]) {
  const max = Math.max(1, ...grid.flat());
  const level = (v: number) => (v <= 0 ? 0 : Math.max(1, Math.ceil((v / max) * 4)));
  const [hot, setHot] = useState<[number, number] | null>(null);
  const busiest = grid.flatMap((row, r) => row.map((v, c) => ({ v, r, c }))).sort((a, b) => b.v - a.v)[0]!;
  const at = hot ? { v: grid[hot[0]]![hot[1]]!, r: hot[0], c: hot[1] } : busiest;
  return (
    <>
      <header className="mb-3 flex min-h-8 flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        <div className="flex items-center gap-1 text-[11px] text-quiet" aria-hidden="true">
          <span className="mx-1">0</span>
          {[0, 1, 2, 3, 4].map((l) => <i key={l} className="size-3.5 rounded" style={{ background: `var(--step-${l})` }} />)}
          <span className="mx-1">{max}</span>
        </div>
      </header>
      <div className="grid grid-cols-[92px_repeat(7,minmax(0,1fr))] items-center gap-[7px] max-md:grid-cols-[62px_repeat(7,minmax(0,1fr))] max-md:gap-[4px]" role="img" aria-label={`Busiest: ${WEEKDAYS[busiest.c]}, ${DAYPART_HOURS[busiest.r]}, ${plural(busiest.v, "action")}`} onPointerLeave={() => setHot(null)}>
        <span />
        {WEEKDAYS.map((d) => <span key={d} className="text-center text-[11px] text-quiet">{d}</span>)}
        {grid.map((row, r) => (
          <div key={r} className="contents">
            <span className="truncate text-[11px] text-quiet" title={DAYPART_HOURS[r]}>{DAYPARTS[r]}</span>
            {row.map((v, c) => (
              <motion.i key={c} onPointerEnter={() => setHot([r, c])} className="block h-8 rounded-[10px] max-md:h-[26px] max-md:rounded-[7px]"
                style={{ background: `var(--step-${level(v)})`, boxShadow: hot?.[0] === r && hot[1] === c ? "0 0 0 2px var(--surface), 0 0 0 3.5px var(--ink)" : undefined }}
                initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.5, ease: EXPO, delay: 0.1 + (r * 7 + c) * 0.012 }} />
            ))}
          </div>
        ))}
      </div>
      <p className="mt-3 text-[12.5px] text-soft">{hot ? "" : "Busiest: "}<b>{plural(at.v, "action")}</b> · {WEEKDAYS[at.c]}, {DAYPART_HOURS[at.r]}</p>
    </>
  );
}

/** Donut shades in part order: black, dark grey, light grey, hatch, then further greys. */
const shades = (id: string) => ["var(--step-4)", "var(--step-3)", "var(--step-1)", `url(#${id}-hatch)`, "var(--step-2)", `url(#${id}-dense)`, "var(--step-0)", "var(--ink-soft)"];
const Hatch = ({ id, gap }: { id: string; gap: number }) => (
  <pattern id={id} width={gap} height={gap} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width={gap} height={gap} fill="var(--step-0)" /><rect width="2" height={gap} fill="var(--ink)" /></pattern>
);

export function Donut({ data }: { data: Dashboard["donut"] }) {
  const id = useId().replace(/:/g, "");
  const total = data.parts.reduce((a, p) => a + p.value, 0);
  const [focus, setFocus] = useState<number | null>(null);
  const big = data.parts.reduce((b, p, j) => (p.value > (data.parts[b]?.value ?? 0) ? j : b), 0);
  const p = data.parts[focus ?? big];
  let acc = 0;
  const fills = shades(id);
  const gap = data.parts.filter((x) => x.value).length > 1 ? 1.4 : 0;
  return (
    <>
      <header className="mb-3 flex min-h-8 items-center justify-between gap-2"><h2 className="text-[15px] font-semibold">{data.title}</h2><p className="text-[12.5px] text-soft">{total} {data.unit}</p></header>
      <div className="grid grid-cols-[minmax(0,1fr)_168px] items-center gap-[18px] max-sm:grid-cols-1">
        <ul className="m-0 grid list-none gap-0.5 p-0">
          {data.parts.map((part, i) => (
            <li key={part.label}>
              <button type="button" aria-label={`${part.label}: ${part.value} of ${total}`} onPointerEnter={() => setFocus(i)} onPointerLeave={() => setFocus(null)} onFocus={() => setFocus(i)} onBlur={() => setFocus(null)}
                className={cn("-ml-2 flex w-full items-center gap-2 rounded-[9px] border-0 bg-transparent px-2 py-1.5 transition-opacity hover:bg-[var(--well)]", focus !== null && focus !== i && "opacity-40")}>
                <svg className="size-3 flex-none" viewBox="0 0 12 12" aria-hidden="true"><rect width="12" height="12" rx="4" fill={fills[i % fills.length]} /></svg>
                <span className="flex-1 text-left text-[12.5px] text-soft">{part.label}</span>
                <b className="text-[12.5px]">{part.value}</b>
              </button>
            </li>
          ))}
        </ul>
        <div className="relative mx-auto aspect-square w-[168px] max-sm:row-start-1">
          <svg viewBox="0 0 160 160" className="block size-full -rotate-90 overflow-visible" role="img" aria-label={data.title}>
            <defs><Hatch id={`${id}-hatch`} gap={5} /><Hatch id={`${id}-dense`} gap={3.5} /></defs>
            <circle cx="80" cy="80" r="62" fill="none" stroke="var(--well)" strokeWidth={20} />
            {data.parts.map((part, i) => {
              const len = total ? (part.value / total) * 100 : 0, start = acc;
              acc += len;
              if (!len) return null;
              return <motion.circle key={part.label} cx="80" cy="80" r="62" fill="none" strokeWidth={focus === i ? 24 : 20} stroke={fills[i % fills.length]} pathLength={100}
                strokeDashoffset={-start - gap / 2} initial={{ strokeDasharray: "0 100" }} animate={{ strokeDasharray: `${Math.max(0, len - gap)} ${100 - Math.max(0, len - gap)}`, opacity: focus === null || focus === i ? 1 : 0.35 }} transition={{ duration: 0.8, ease: IN_OUT, delay: 0.2 + i * 0.08 }} />;
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-content-center px-7 text-center">
            <b className="text-[26px] font-semibold leading-none tracking-[-0.03em]">{total && p ? `${Math.round((p.value / total) * 100)}%` : "—"}</b>
            <small className="mt-1 text-[11px] leading-tight text-quiet">{total ? p?.label : "Nothing yet"}</small>
          </div>
        </div>
      </div>
    </>
  );
}

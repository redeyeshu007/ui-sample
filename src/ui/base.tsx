/**
 * Motion and tab pieces adapted from kk's supplied dashboard design. Original credit:
 * Corbel — Sales Analytics Dashboard, a free piece by Code and Chill.
 * Full Corbel app, every page: https://codeandchill.store/templates/corbel?utm_source=21st&utm_medium=code
 */
import { Check, X } from "lucide-react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const IN_OUT: [number, number, number, number] = [0.65, 0, 0.35, 1];
export const CALM: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function Logo({ className, fill = "currentColor" }: { className?: string; fill?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M2.5 4h5.2L12 14.6 16.3 4h5.2L14.6 20H9.4z" fill={fill} />
      <circle cx="12" cy="5.5" r="2.2" fill={fill} />
    </svg>
  );
}

type Kind = "main" | "second" | "quiet" | "danger";
export function Button({ kind = "second", small, busy, why, className, children, disabled, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: Kind; small?: boolean; busy?: boolean; why?: string }) {
  const button = (
    <button type="button" {...props} disabled={disabled || busy} aria-busy={busy || undefined} title={why ?? props.title} className={cn("btn", `btn-${kind}`, small && "btn-sm", className)}>
      {busy && <span className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
      {children}
    </button>
  );
  // A disabled button says why, in words on screen.
  if (!disabled || !why) return button;
  return <span className="inline-flex flex-col items-end gap-1">{button}<span className="max-w-[240px] text-right text-xs text-quiet">{why}</span></span>;
}

export function Count({ value, delay = 0 }: { value: number; delay?: number }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => Math.round(v).toLocaleString("en-IN"));
  useEffect(() => {
    if (reduce) { mv.set(value); return; }
    const c = animate(mv, value, { duration: 1.1, delay, ease: [0.33, 1, 0.68, 1] });
    return () => c.stop();
  }, [value, delay, reduce, mv]);
  return <motion.span>{text}</motion.span>;
}

export function Land({ i = 0, className, children, label }: { i?: number; className?: string; children: ReactNode; label?: string }) {
  return (
    <motion.section aria-label={label} className={className} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EXPO, delay: 0.03 + i * 0.05 }}>
      {children}
    </motion.section>
  );
}

export interface TabItem<T extends string> { id: T; label: string; count?: number; trail?: ReactNode; attrs?: ButtonHTMLAttributes<HTMLButtonElement> }

/** Tabs with a pill whose two edges travel on their own: it stretches toward the new tab. */
export function PillTabs<T extends string>({ items, value, onSelect, label, tabs = false }: { items: TabItem<T>[]; value: T | null; onSelect: (v: T) => void; label: string; tabs?: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const l = useMotionValue(0), r = useMotionValue(0), t = useMotionValue(0), b = useMotionValue(0), op = useMotionValue(0);
  const clip = useTransform([l, r, t, b], ([a, c, d, e]) => `inset(${d}px ${c}px ${e}px ${a}px round 999px)`);
  const prev = useRef<[number, number] | null>(null);
  const reduce = useReducedMotion();
  const place = useCallback((animated: boolean) => {
    const box = track.current;
    if (!box) return;
    const el = value ? box.querySelector<HTMLElement>(`[data-tab="${value}"]`) : null;
    if (!el || !el.offsetWidth) { animate(op, 0, { duration: 0.2 }); prev.current = null; return; }
    const L0 = el.offsetLeft, R0 = box.scrollWidth - (el.offsetLeft + el.offsetWidth);
    t.set(el.offsetTop); b.set(box.offsetHeight - (el.offsetTop + el.offsetHeight));
    const p = prev.current;
    prev.current = [L0, R0];
    if (!animated || reduce || !p) { l.set(L0); r.set(R0); op.set(1); return; }
    animate(op, 1, { duration: 0.2 });
    const right = L0 > p[0];
    animate(l, L0, { duration: right ? 0.55 : 0.36, ease: right ? IN_OUT : CALM });
    animate(r, R0, { duration: right ? 0.36 : 0.55, ease: right ? CALM : IN_OUT });
  }, [value, reduce, l, r, t, b, op]);
  useLayoutEffect(() => { place(true); });
  useEffect(() => {
    const box = track.current;
    if (!box) return;
    const ro = new ResizeObserver(() => place(false));
    ro.observe(box);
    return () => ro.disconnect();
  }, [place]);
  const row = (isCopy: boolean) => items.map((it) => {
    const on = it.id === value;
    const inner = (
      <>
        {it.label}
        {it.count !== undefined && <span className={cn("min-w-5 rounded-full px-1.5 text-center text-[11px] font-bold leading-4", isCopy ? "bg-[var(--on-dark-fill)]" : "well")}>{it.count}</span>}
        {it.trail}
      </>
    );
    const cls = "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-[13.5px] font-semibold";
    return isCopy ? <span key={it.id} className={cls}>{inner}</span> : (
      <button key={it.id} type="button" data-tab={it.id} role={tabs ? "tab" : undefined} aria-selected={tabs ? on : undefined} aria-current={!tabs && on ? "page" : undefined} {...it.attrs} onClick={() => onSelect(it.id)}
        className={cn(cls, "relative z-[1] border-0 bg-transparent", !on && "text-soft hover:bg-[var(--well)] hover:text-ink")}>
        {inner}
      </button>
    );
  });
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const i = items.findIndex((x) => x.id === value);
    const n = (i + (e.key === "ArrowRight" ? 1 : items.length - 1)) % items.length;
    e.preventDefault();
    onSelect(items[n]!.id);
    track.current?.querySelectorAll("button")[n]?.focus();
  };
  return (
    <nav aria-label={label} className="noscroll min-w-0 max-w-full overflow-x-auto rounded-full bg-[var(--glass)] shadow-[inset_0_0_0_1px_var(--rim),var(--shadow)]">
      <div ref={track} role={tabs ? "tablist" : undefined} onKeyDown={onKey} className="relative flex w-max gap-0.5 p-1">
        {row(false)}
        <motion.span aria-hidden="true" className={"pointer-events-none absolute inset-0 z-[2] flex gap-0.5 bg-[var(--fill-strong)] p-1 text-[var(--on-ink)]"} style={{ clipPath: clip, opacity: op }}>
          {row(true)}
        </motion.span>
      </div>
    </nav>
  );
}

export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-5 flex min-h-12 flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-[28px] font-semibold leading-[1.1] tracking-[-0.025em] lg:text-[34px]">{title}</h1>
        {sub && <p className="mt-1 text-[13px] text-soft">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center justify-end gap-2">{children}</div>}
    </header>
  );
}

/** Green and red appear only here and on other small marks, always beside a word. */
export const StatusMark = ({ good, size = 13 }: { good: boolean; size?: number }) =>
  good ? <Check className="mark-good flex-none" size={size} strokeWidth={3.2} aria-hidden="true" /> : <X className="mark-bad flex-none" size={size} strokeWidth={3.2} aria-hidden="true" />;

export type ChipTone = "good" | "bad" | "strong" | "plain";
export const Chip = ({ tone = "plain", className, children }: { tone?: ChipTone; className?: string; children: ReactNode }) => (
  <span className={cn("chip", tone === "strong" ? "f-black" : "f-grey", className)}>{(tone === "good" || tone === "bad") && <StatusMark good={tone === "good"} />}{children}</span>
);

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="grid justify-items-center gap-2 px-6 py-10 text-center">
    <span className="f-black grid size-11 place-items-center rounded-full"><Logo className="size-5" /></span>
    <p className="text-[15px] font-semibold">{title}</p>
    {children && <div className="max-w-[46ch] text-[13px] text-soft">{children}</div>}
  </div>
);

export const Card = ({ title, aside, children, className }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={cn("pane p-5 max-sm:p-4", className)}>
    {title && <header className="mb-3 flex min-h-8 flex-wrap items-center justify-between gap-2"><h2 className="text-[15px] font-semibold">{title}</h2>{aside}</header>}
    {children}
  </section>
);

/** Label in one column, value in the next. */
export const Facts = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="grid grid-cols-[minmax(96px,max-content)_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13.5px]">
    {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-quiet">{k}</dt><dd className="m-0 break-words">{v}</dd></div>)}
  </dl>
);

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

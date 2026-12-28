/** The side-by-side frame shared by every approval and viewing screen. */
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import type { Leg } from "../data/types";
import { dateTime, plural } from "../lib/format";
import { account, backtestKey, currentSignature, LEGS, liveVersion, rule, useStore, type DraftState } from "../store/data";
import { EXPO, Empty, StatusMark } from "./base";
import { useClock } from "./live";
import { cn } from "@/lib/utils";

export function Split<T extends { id: string }>({ items, selected, onSelect, row, detail, empty, head }: {
  items: T[]; selected: string | null; onSelect: (id: string) => void; row: (item: T) => ReactNode; detail: (item: T) => ReactNode; empty: string; head?: ReactNode;
}) {
  const item = items.find((i) => i.id === selected) ?? items[0];
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)] lg:items-start">
      <div className="grid gap-3">
        {head}
        <ul className="scroll m-0 grid max-h-[70vh] list-none content-start gap-2 overflow-y-auto p-0.5 max-lg:max-h-[280px]">
          {items.map((i) => (
            <li key={i.id}><button type="button" aria-current={i.id === item?.id || undefined} onClick={() => onSelect(i.id)} className={cn("grid w-full gap-1 rounded-[18px] border-0 px-4 py-3 text-left shadow-[inset_0_0_0_1px_var(--line-2)]", i.id === item?.id ? "f-black" : "bg-[var(--surface)] hover:bg-[var(--well)]")}>{row(i)}</button></li>
          ))}
        </ul>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={item?.id ?? "none"} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2, ease: EXPO }} className="pane min-w-0 overflow-hidden">
          {item ? detail(item) : <Empty title={empty} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
/** Detail body with its actions always at the bottom right. */
export const Detail = ({ banner, children, actions }: { banner: ReactNode; children: ReactNode; actions?: ReactNode }) => (
  <>
    <div className="f-grey px-5 py-4">{banner}</div>
    <div className="grid gap-5 p-5 max-sm:p-4">{children}</div>
    {actions && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--line)] px-5 py-3.5">{actions}</div>}
  </>
);

/** Words of `text` that are not part of the words shared with `other`, by longest common subsequence. */
export function diffWords(text: string, other: string) {
  const a = text.split(" "), b = other.split(" ");
  const t = Array.from({ length: a.length + 1 }, () => Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i]![j] = a[i] === b[j] ? t[i + 1]![j + 1]! + 1 : Math.max(t[i + 1]![j]!, t[i]![j + 1]!);
  const out: { word: string; changed: boolean }[] = [];
  let i = 0, j = 0;
  while (i < a.length) {
    if (j < b.length && a[i] === b[j]) { out.push({ word: a[i]!, changed: false }); i++; j++; }
    else if (j < b.length && t[i]![j + 1]! > t[i + 1]![j]!) j++;
    else { out.push({ word: a[i]!, changed: true }); i++; }
  }
  return out;
}
const Words = ({ text, other, struck }: { text: string; other: string; struck?: boolean }) => (
  <>{diffWords(text, other).map((w, i) => <span key={i}>{w.changed ? <mark className={cn("marked px-0.5", struck && "line-through")}>{w.word}</mark> : w.word} </span>)}</>
);

export function Versions({ draft }: { draft: DraftState }) {
  const s = useStore();
  const r = rule(s, draft.rule_id);
  // Once the draft itself is live, it is compared with the version it replaced.
  const base = r.live_version === draft.version ? (r.versions.filter((v) => v.version < draft.version).at(-1) ?? liveVersion(r)) : liveVersion(r);
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="rounded-[18px] bg-[var(--well)] p-4">
        <h3 className="mb-1.5 text-[12.5px] font-semibold text-quiet">{base.version === r.live_version ? "Live now" : "Replaced"} · version {base.version}</h3>
        <p className="text-[15px] leading-relaxed"><Words text={base.condition} other={draft.condition} struck /></p>
      </div>
      <div className="rounded-[18px] p-4 shadow-[inset_0_0_0_1px_var(--line-2)]">
        <h3 className="mb-1.5 text-[12.5px] font-semibold text-quiet">This version · version {draft.version}</h3>
        <p className="text-[15px] leading-relaxed"><Words text={draft.condition} other={base.condition} /></p>
      </div>
    </div>
  );
}

export function Backtest({ draft }: { draft: DraftState }) {
  const { clock, pos } = useClock(backtestKey(draft.id));
  if (clock) return <div className="f-grey rounded-[18px] p-4" role="status"><b>Testing on past decisions</b><div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--fill-light)]"><div className="h-full bg-[var(--fill-strong)]" style={{ width: `${((pos ?? 0) / clock.duration) * 100}%` }} /></div></div>;
  const b = draft.backtest;
  if (!b) return <div className="f-hatch rounded-[18px] p-4"><b>No backtest yet</b><p>This version has not been tried on past decisions.</p></div>;
  return (
    <div className="grid grid-cols-3 gap-2">
      {([["Past decisions", b.past_decisions, "f-white", null], ["Would change", b.would_change, "f-black", null], ["Errors", b.errors, "f-white", b.errors === 0]] as const).map(([label, n, tone, good]) => <div key={label} className={cn("rounded-[18px] p-3.5", tone)}><p className="flex items-center gap-1.5 text-[12.5px] font-semibold">{good !== null && <StatusMark good={good} />}{label}</p><b className="text-[26px]">{n.toLocaleString("en-IN")}</b></div>)}
    </div>
  );
}

export function Legs({ draft, except }: { draft: DraftState; except?: Leg }) {
  const s = useStore();
  return (
    <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-[repeat(auto-fit,minmax(160px,1fr))]">
      {LEGS.filter((leg) => leg !== except).map((leg) => {
        const sig = currentSignature(s, draft.id, leg);
        return (
          <li key={leg} className={cn("rounded-[18px] p-3.5", "f-white")}>
            <b className="flex items-center gap-1.5">{sig && <StatusMark good={sig.decision === "approved"} />}{account(leg).role_label}: {sig?.decision === "approved" ? "Signed" : sig ? "Sent back" : "Waiting"}</b>
            <p className="text-[12.5px]">{sig ? `${sig.reason} (${dateTime(sig.at)})` : "Not yet signed"}</p>
          </li>
        );
      })}
    </ul>
  );
}
export const changesText = (d: DraftState) => `${plural(d.changes.length, "change")}: ${d.changes.join(", ")}`;

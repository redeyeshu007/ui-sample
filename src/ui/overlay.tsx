/** Sheets, confirmations and popups. The sheet and toast follow kk's supplied dashboard design. */
import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { dismissToast, useToasts, type Toast } from "../store/data";
import { Button, StatusMark, EXPO } from "./base";
import { cn } from "@/lib/utils";

/* Where the last press happened, so a sheet can grow from it. */
export let press = { x: 0, y: 0 };
if (typeof window !== "undefined") window.addEventListener("pointerdown", (e) => { press = { x: e.clientX, y: e.clientY }; }, true);

/** Keeps focus inside, closes on Escape and returns focus afterwards. */
function useModal(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    const focusable = () => [...(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input,textarea,select,[tabindex]:not([tabindex="-1"])') ?? [])];
    const t = setTimeout(() => (ref.current?.querySelector<HTMLElement>("[data-autofocus]") ?? focusable()[0])?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
      if (e.key !== "Tab") return;
      const list = focusable(), first = list[0], last = list.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => { clearTimeout(t); window.removeEventListener("keydown", onKey); back?.focus(); };
  }, [open]);
  return ref;
}

export function Sheet({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useModal(open, onClose);
  const id = useId();
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70]">
          <motion.div className="absolute inset-0 bg-[var(--scrim)] backdrop-blur-[6px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={onClose} />
          <motion.div
            ref={ref} role="dialog" aria-modal="true" aria-labelledby={id}
            className={cn("pop absolute bottom-3 right-3 top-3 flex flex-col overflow-hidden rounded-[28px] max-sm:inset-0 max-sm:rounded-none", wide ? "w-[min(980px,calc(100vw-24px))] max-sm:w-full" : "w-[min(480px,calc(100vw-24px))] max-sm:w-full")}
            style={{ transformOrigin: `${press.x}px ${press.y}px` }}
            initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.15 } }} transition={{ duration: 0.38, ease: EXPO }}
          >
            <div className="flex items-center gap-3 border-b border-[var(--line)] px-6 py-4">
              <h2 id={id} className="min-w-0 text-[20px] font-bold tracking-[-0.02em]">{title}</h2>
              <button type="button" onClick={onClose} aria-label="Close" className="ml-auto grid size-9 flex-none place-items-center rounded-full border-0 bg-transparent text-soft hover:bg-[var(--well)] hover:text-ink"><X size={18} /></button>
            </div>
            <div className="scroll min-h-0 flex-1 overflow-y-auto p-6 max-sm:p-4">{children}</div>
            {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--line)] px-6 py-3.5">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export interface Ask { title: string; body: ReactNode; action: string; kind?: "main" | "danger"; reason?: { label: string; required: boolean }; run: (reason: string) => void }

export function Confirm({ ask, onClose }: { ask: Ask | null; onClose: () => void }) {
  return createPortal(<AnimatePresence>{ask && <ConfirmBox key={ask.title} ask={ask} onClose={onClose} />}</AnimatePresence>, document.body);
}
function ConfirmBox({ ask, onClose }: { ask: Ask; onClose: () => void }) {
  const ref = useModal(true, onClose);
  const [reason, setReason] = useState("");
  const [error, setError] = useState(false);
  const id = useId();
  const submit = () => {
    if (ask.reason?.required && !reason.trim()) return setError(true);
    onClose();
    ask.run(reason.trim());
  };
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center p-4">
      <motion.div className="absolute inset-0 bg-[var(--scrim)] backdrop-blur-[6px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.div ref={ref} role="alertdialog" aria-modal="true" aria-labelledby={id} className="pop relative grid w-[min(440px,100%)] gap-4 rounded-[24px] p-6" initial={{ opacity: 0, scale: 0.94, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.3, ease: EXPO }}>
        <h2 id={id} className="text-[19px] font-bold tracking-[-0.02em]">{ask.title}</h2>
        <div className="text-[13.5px] text-soft">{ask.body}</div>
        {ask.reason && (
          <label className="grid gap-1.5 text-[13px] font-semibold">
            {ask.reason.label}
            <textarea data-autofocus className="input font-medium" value={reason} aria-invalid={error} onChange={(e) => { setReason(e.target.value); setError(false); }} />
            {error && <span role="alert" className="text-bad">Write a reason before you continue.</span>}
          </label>
        )}
        <div className="flex justify-end gap-2">
          <Button kind="quiet" onClick={onClose}>Cancel</Button>
          <Button kind={ask.kind ?? "main"} onClick={submit}>{ask.action}</Button>
        </div>
      </motion.div>
    </div>
  );
}

/** Press and hold, for actions that must not happen by a slip. Works with a held Enter or Space. */
export function HoldButton({ onHeld, children, ms = 900 }: { onHeld: () => void; children: ReactNode; ms?: number }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const start = () => {
    if (holding) return;
    setHolding(true);
    timer.current = setTimeout(() => { setHolding(false); onHeld(); }, ms);
  };
  const stop = () => { setHolding(false); clearTimeout(timer.current); };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button type="button" className="btn btn-danger relative overflow-hidden" aria-description="Press and hold"
      onPointerDown={start} onPointerUp={stop} onPointerLeave={stop}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); start(); } }} onKeyUp={stop} onBlur={stop}>
      <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-[var(--step-1)]" style={{ width: holding ? "100%" : "0%", transition: holding ? `width ${ms}ms linear` : "width .2s" }} />
      <span className="relative inline-flex items-center gap-2">{children}</span>
    </button>
  );
}

function ToastItem({ t }: { t: Toast }) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (t.kind === "fail" || held) return;
    const id = setTimeout(() => dismissToast(t.id), 3000);
    return () => clearTimeout(id);
  }, [t, held]);
  return (
    <motion.li layout initial={{ opacity: 0, y: 24, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.96, transition: { duration: 0.18 } }} transition={{ duration: 0.45, ease: EXPO }}
      role={t.kind === "fail" ? "alert" : "status"} tabIndex={0} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}
      className="pointer-events-auto flex max-w-full items-center gap-3 rounded-full f-black py-2 pl-2 pr-5 shadow-[var(--shadow-pop)]">
      <span className="grid size-8 flex-none place-items-center rounded-full bg-[var(--on-dark-fill)]"><StatusMark good={t.kind === "ok"} size={16} /></span>
      <span className="min-w-0 text-[13px] leading-tight"><b className="font-semibold">{t.title}</b><span className="block truncate text-[var(--on-dark-soft)]">{t.item}</span></span>
      {t.retry && <button type="button" className="btn btn-sm btn-main" onClick={() => { dismissToast(t.id); t.retry!(); }}>Retry</button>}
      {t.kind === "fail" && <button type="button" aria-label="Close" className="dock-btn !size-8" onClick={() => dismissToast(t.id)}><X size={15} /></button>}
    </motion.li>
  );
}
/** Bottom centre, above the phone bar and clear of the bottom-right main buttons. */
export function Toasts() {
  const list = useToasts();
  return createPortal(
    <ul className="pointer-events-none fixed inset-x-3 bottom-[84px] z-[90] m-0 flex list-none flex-col items-center gap-2 p-0 lg:bottom-4">
      <AnimatePresence>{list.map((t) => <ToastItem key={t.id} t={t} />)}</AnimatePresence>
    </ul>,
    document.body,
  );
}

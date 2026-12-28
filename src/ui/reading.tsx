/** Dropping a sample, and watching a page being read. Shared by policy upload, new analysis and the live run. */
import { Check, FileUp } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Box, DemoEvent, PageData, Policy } from "../data/types";
import { asset, cn } from "@/lib/utils";
import { Button, StatusMark } from "./base";

/** A page picture, with quote boxes drawn as parts of its width and height. */
export function PageImage({ page, boxes = [], scanning, className }: { page: PageData; boxes?: { box: Box; strong: boolean }[]; scanning?: boolean; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded-[14px] bg-[var(--surface)] shadow-[inset_0_0_0_1px_var(--line),var(--shadow-lift)]", className)}>
      <img src={asset(page.image)} alt={`Page ${page.page}`} className="block h-auto w-full" />
      {boxes.map(({ box, strong }, i) => (
        <span key={i} aria-hidden="true" className={cn("absolute rounded-[3px] border-0 border-solid border-[var(--ink)] mix-blend-multiply", strong ? "border-b-[3px] bg-[var(--step-1)]" : "border-b bg-[var(--step-0)]")} style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />
      ))}
      {scanning && <span className="scan" aria-hidden="true" />}
    </div>
  );
}

/** Where reading has got to, taken only from the events shown so far. */
export function readingState(events: DemoEvent[], pages: PageData[]) {
  let current: number | null = null;
  const done = new Set<number>();
  const lines = new Map<number, number[]>();
  for (const e of events) {
    const p = e.detail.page;
    if (e.kind === "page_started") current = p!;
    if (e.kind === "page_done") done.add(p!);
    if (e.kind === "text_read") lines.set(p!, [...(lines.get(p!) ?? []), e.detail.paragraph!]);
  }
  const page = pages.find((x) => x.page === current) ?? null;
  const text = page ? (lines.get(page.page) ?? []).map((i) => page.text.split("\n")[i] ?? "") : [];
  return { page, done, text, scanning: !!page && !done.has(page.page) };
}

export function Thumbs({ pages, done, current }: { pages: PageData[]; done: Set<number>; current?: number }) {
  return (
    <ol className="noscroll m-0 flex list-none gap-2 overflow-x-auto p-1" aria-label="Pages">
      {pages.map((p) => (
        <li key={p.page} className={cn("relative w-12 flex-none overflow-hidden rounded-lg p-[2px]", current === p.page && !done.has(p.page) ? "bg-[var(--fill-strong)]" : done.has(p.page) ? "bg-[var(--fill-mid)]" : "bg-[var(--line)]")}>
          <img src={asset(p.image)} alt={`Page ${p.page}${done.has(p.page) ? ", read" : ""}`} className={cn("block w-full rounded-[6px]", !done.has(p.page) && current !== p.page && "opacity-45")} />
          {done.has(p.page) && <span className="f-white absolute bottom-1 right-1 grid size-4 place-items-center rounded-full"><Check className="mark-good" size={10} strokeWidth={3.4} /></span>}
        </li>
      ))}
    </ol>
  );
}

export const methodLabel = (p: PageData, done: boolean) => (p.method === "ocr" ? "OCR" : done ? "Read directly" : "Reading directly");

const DRAG = "application/x-vincara-sample";
export interface Sample { name: string; path: string; bytes: number; image: string }
export const fileName = (path: string) => path.split("/").at(-1)!;

/** The sample as a small document card that can be dragged, and a drop area that accepts it or the real file. */
export function DropSample({ sample, onSample, onFile, action }: { sample: Sample; onSample: () => void; onFile: (name: string, size: number) => boolean; action: string }) {
  const [over, setOver] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const take = (file: File | undefined) => {
    if (!file) return;
    setWrong(onFile(file.name, file.size) ? null : file.name);
  };
  return (
    <div className="grid gap-3">
      <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.types.includes(DRAG)) { setWrong(null); onSample(); } else take(e.dataTransfer.files[0]); }}
        data-testid="drop-area"
        className={cn("grid min-h-44 place-items-center rounded-[20px] border-2 border-dashed p-5 text-center transition-colors", over ? "border-[var(--ink)] bg-[var(--fill-soft)]" : "border-[var(--line-2)] bg-[var(--surface)]")}>
        <div className="grid justify-items-center gap-2">
          <span className="f-black grid size-12 place-items-center rounded-full"><FileUp size={20} /></span>
          <b className="text-[15px]">Drop the PDF here</b>
          <Button small kind="quiet" onClick={() => input.current?.click()}>or choose a file</Button>
          <input ref={input} type="file" accept="application/pdf" className="sr-only" tabIndex={-1} aria-label="Choose a PDF file" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
      </div>
      <AnimatePresence>
        {wrong && (
          <motion.div role="alert" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="f-white edge-ink flex flex-wrap items-center justify-between gap-2 rounded-[16px] px-4 py-3">
            <span className="flex min-w-0 items-center gap-2 break-words"><StatusMark good={false} size={18} /><span><b>This demo reads only the supplied sample files.</b> “{wrong}” was not read.</span></span>
            <Button small kind="second" onClick={() => { setWrong(null); onSample(); }}>Use the sample</Button>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="pane flex flex-wrap items-center gap-3 p-3">
        <div draggable onDragStart={(e) => { e.dataTransfer.setData(DRAG, "1"); e.dataTransfer.effectAllowed = "copy"; }} data-testid="sample-card" className="flex min-w-0 flex-1 cursor-grab items-center gap-3 active:cursor-grabbing">
          <img src={asset(sample.image)} alt="" draggable={false} className="w-14 flex-none rounded-md shadow-[inset_0_0_0_1px_var(--line),var(--shadow-lift)]" />
          <span className="min-w-0"><b className="block truncate">{sample.name}</b><small className="text-quiet">Sample PDF · {Math.round(sample.bytes / 1024)} KB · drag it up</small></span>
        </div>
        <Button small kind="second" onClick={onSample}>{action}</Button>
      </div>
    </div>
  );
}

/** The clause list that grows while a policy is read. It follows the newest clause unless scrolled up. */
export function Clauses({ policy, events, fallback }: { policy: Policy; events: DemoEvent[]; fallback?: ReactNode }) {
  const found = events.filter((e) => e.kind === "clause_found").map((e) => policy.clauses.find((c) => c.id === e.detail.clause)!);
  const box = useRef<HTMLOListElement>(null);
  const [follow, setFollow] = useState(true);
  useEffect(() => { if (follow && box.current) box.current.scrollTo({ top: box.current.scrollHeight, behavior: "smooth" }); }, [found.length, follow]);
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <p className="mb-2 flex items-center justify-between"><b className="text-[15px]">Clauses</b><span className="chip f-black" aria-live="polite">{found.length}</span></p>
      {!found.length ? fallback : (
        <ol ref={box} className="scroll m-0 max-h-[430px] min-h-0 list-none overflow-y-auto p-0" onWheel={(e) => e.deltaY < 0 && setFollow(false)} onTouchMove={() => setFollow(false)}
          onScroll={(e) => { const el = e.currentTarget; if (el.scrollHeight - el.scrollTop - el.clientHeight < 30) setFollow(true); }}>
          {found.map((c) => (
            <motion.li key={c.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} className="fresh grid grid-cols-[34px_minmax(0,1fr)_auto] gap-2 rounded-xl border-b border-[var(--line)] px-2 py-2.5">
              <b>{c.number}</b><span className="min-w-0"><b className="block">{c.heading}</b><span className="text-[13px] text-soft">{c.text}</span></span><span className="text-[12px] text-quiet">p. {c.page}</span>
            </motion.li>
          ))}
        </ol>
      )}
      {!follow && found.length > 0 && <Button small kind="main" className="absolute bottom-2 right-2" onClick={() => setFollow(true)}>Latest</Button>}
    </div>
  );
}

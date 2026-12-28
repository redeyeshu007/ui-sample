import { ArrowRight, Check, Radio } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { AgentKey, DemoEvent, PairKey, Run, StageKey } from "../data/types";
import { clockText, plural } from "../lib/format";
import { getRun, isFinished, useStore } from "../store/data";
import { endOf, eventsUpTo } from "../store/player";
import { Button, Card, Chip, Empty, EXPO, PageHead, PillTabs, StatusMark } from "../ui/base";
import { AGENTS, ClockControls, Logs, STAGES, useClock } from "../ui/live";
import { methodLabel, PageImage, readingState, Thumbs } from "../ui/reading";
import { cn } from "@/lib/utils";

export const PAIRS: [PairKey, string][] = [["circular_policy", "Circular and policy"], ["circular_rule", "Circular and live rule"], ["policy_rule", "Policy and live rule"]];

export function agentStatus(events: DemoEvent[], agent: AgentKey, skipped: boolean) {
  if (skipped) return "Not needed";
  const mine = events.filter((e) => e.agent === agent);
  if (mine.some((e) => e.kind === "agent_failed")) return "Failed";
  if (mine.some((e) => e.kind === "agent_stopped")) return "Stopped";
  if (mine.some((e) => e.kind === "agent_done")) return "Done";
  return mine.length ? "Running" : "Waiting";
}
/** Black and white only: a moving chip is working, a small tick or cross says how it ended. */
const StatusWord = ({ status }: { status: string }) =>
  status === "Running" ? <span className="chip working-light">{status}</span>
    : <Chip tone={status === "Done" ? "good" : status === "Failed" || status === "Stopped" ? "bad" : "plain"}>{status}</Chip>;
const Dot = () => <i className="size-2 rounded-full bg-current" aria-hidden="true" />;

const Item = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <motion.li layout="position" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EXPO }} className={cn("pane p-4", className)}>{children}</motion.li>
);
const oblig = (run: Run, id?: string) => run.obligations.find((o) => o.id === id)!;

function AgentTabs({ agents, value, onSelect, events, extra }: { agents: AgentKey[]; value: AgentKey; onSelect: (a: AgentKey) => void; events: DemoEvent[]; extra?: React.ReactNode }) {
  return (
    <div className="noscroll mb-4 flex items-center gap-3 overflow-x-auto">
      <PillTabs tabs label="Agents at work" value={value} onSelect={onSelect} items={agents.map((a) => {
        const st = agentStatus(events, a, false);
        return { id: a, label: AGENTS[a], trail: <span className="inline-flex items-center gap-1.5"><Dot /><StatusWord status={st} /></span> };
      })} />
      {extra}
    </div>
  );
}

function ReadStage({ run, events, live }: { run: Run; events: DemoEvent[]; live: boolean }) {
  const [look, setLook] = useState<number | null>(null);
  const s = readingState(events, run.pages);
  const complete = events.find((e) => e.kind === "read_done");
  const page = !live && look ? run.pages.find((p) => p.page === look)! : s.page;
  const done = !!page && s.done.has(page.page);
  const text = !live && page ? page.text.split("\n") : s.text;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title={page ? `Page ${page.page} of ${run.page_count}` : "Waiting for the first page"} aside={page && (done ? <Chip tone="good">{methodLabel(page, done)}</Chip> : <span className="chip working-light">{methodLabel(page, done)}</span>)}>
        {page && <div className="mx-auto" style={{ maxWidth: "clamp(250px, calc((100dvh - 540px) * 0.7), 440px)" }}><PageImage page={page} scanning={live && s.scanning} /></div>}
        <div className="mt-3"><Thumbs pages={run.pages} done={s.done} current={page?.page} /></div>
        {!live && <div className="mt-2 flex flex-wrap gap-1">{run.pages.map((p) => <Button key={p.page} small kind={page?.page === p.page ? "second" : "quiet"} onClick={() => setLook(p.page)}>Page {p.page}</Button>)}</div>}
      </Card>
      <Card title="What was just read" aside={page && <span className="text-[12.5px] text-soft">{page.method === "ocr" ? `OCR · confidence ${done && page.confidence ? page.confidence.toFixed(2) : "being measured"}` : "Real text, no OCR needed"}</span>}>
        {complete && live ? (
          <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} className="f-black grid justify-items-center gap-2 rounded-[20px] px-6 py-12 text-center">
            <Check className="mark-good" size={30} strokeWidth={3} />
            <b className="text-[24px] tracking-[-0.02em]">{run.ocr_pages ? "OCR complete" : "Reading complete"}</b>
            <span>{plural(run.page_count, "page")} · {plural(complete.detail.clauses ?? run.clauses.length, "clause")} found</span>
          </motion.div>
        ) : (
          <div className="max-w-[68ch] text-[14.5px] leading-relaxed">{text.length ? text.map((l, i) => <p key={`${page?.page}-${i}`} className={cn("rounded px-1", live && "fresh")}>{l}</p>) : <p className="text-quiet">Text appears here as it is read.</p>}</div>
        )}
      </Card>
    </div>
  );
}

function ReadersStage({ run, events, agent, setAgent }: { run: Run; events: DemoEvent[]; agent: AgentKey; setAgent: (a: AgentKey) => void }) {
  const found = events.filter((e) => e.agent === agent && e.kind === "obligation_found");
  return (
    <>
      <AgentTabs agents={["A1", "A2"]} value={agent} onSelect={setAgent} events={events} />
      <p className="mb-3 flex flex-wrap items-center gap-2 text-[13.5px]"><span className="chip f-black">{plural(found.length, "obligation")}</span>
        {agent === "A2" ? "The Verifier reads on its own. It never saw the Extractor’s answer." : "The Extractor reads the circular and quotes each duty."}</p>
      {!found.length && <div className="pane"><Empty title="Reading the circular" /></div>}
      <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
        {found.map((e) => {
          const o = oblig(run, e.detail.obligation);
          return <Item key={e.seq}><p className="flex justify-between gap-3"><b>{o.title}</b><span className="whitespace-nowrap text-[12px] text-quiet">clause {o.clause} · page {o.page}</span></p><p className="text-soft">{o.requirement}</p><blockquote className="mt-2 rounded-xl bg-[var(--well)] px-3 py-2 text-[13px]">“{o.quote}”</blockquote></Item>;
        })}
      </ul>
    </>
  );
}

function ChecksStage({ run, events }: { run: Run; events: DemoEvent[] }) {
  const checked = events.filter((e) => e.kind === "quote_checked");
  const compared = events.find((e) => e.kind === "readers_compared");
  const found = checked.filter((e) => e.status === "done").length, missing = checked.length - found;
  const stats: [string, boolean | null, string | number][] = [["Quotes found on the page", found ? true : null, found], ["Quotes not found", missing ? false : null, missing], ["Readers agreed", compared ? true : null, compared?.detail.agreed ?? "…"], ["Disputed", null, compared?.detail.disputed ?? "…"]];
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">{stats.map(([label, good, v]) => <div key={label} className={cn("rounded-[20px] p-4", label === "Disputed" ? "f-black" : "f-white")}><p className="flex items-center gap-1.5 text-[13px] font-semibold">{good !== null && <StatusMark good={good} />}{label}</p><b className="text-[32px] leading-tight">{v}</b></div>)}</div>
      <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
        {checked.map((e) => {
          const o = oblig(run, e.detail.obligation);
          return (
            <Item key={e.seq} className="flex items-center justify-between gap-3">
              <span className="min-w-0"><b className="block">{o.title}</b><small className="text-soft">page {o.page}</small></span>
              <span className="flex flex-none gap-2"><Chip tone={e.status === "warning" ? "bad" : "good"}>{e.status === "warning" ? "Quote not found" : "Quote found"}</Chip>{compared && <Chip tone={o.status === "disputed" ? "strong" : "good"}>{o.status === "disputed" ? "Disputed" : "Agreed"}</Chip>}</span>
            </Item>
          );
        })}
      </ul>
    </>
  );
}

function ArgumentStage({ run, events, agent, setAgent }: { run: Run; events: DemoEvent[]; agent: AgentKey; setAgent: (a: AgentKey) => void }) {
  const mine = events.filter((e) => e.agent === agent && e.kind === "argument_started");
  const has = (a: AgentKey, id: string) => events.some((e) => e.agent === a && e.kind === "argument_done" && e.detail.obligation === id);
  const rulings = events.filter((e) => e.kind === "ruling");
  const judge = agentStatus(events, "A5", false);
  return (
    <>
      <AgentTabs agents={["A3", "A4"]} value={agent} onSelect={setAgent} events={events} extra={judge !== "Waiting" && <span className="flex flex-none items-center gap-2 text-[13.5px] font-semibold"><Dot />Adjudicator<StatusWord status={judge} /></span>} />
      {!mine.length && <div className="pane"><Empty title={agent === "A4" ? "The Challenger waits for the Advocate’s first argument" : "Preparing the argument"} /></div>}
      <ul className="m-0 grid list-none gap-3 p-0">
        {mine.map((e) => {
          const o = oblig(run, e.detail.obligation);
          const ready = has(agent, o.id);
          return (
            <Item key={e.seq}>
              <p className="mb-2 flex flex-wrap items-center justify-between gap-2"><b className="text-[15px]">{o.title}</b>{ready ? <Chip>Ready</Chip> : <span className="chip working-light">Writing</span>}</p>
              {agent === "A4" && has("A3", o.id) && <p className="mb-2 max-w-[75ch] rounded-xl bg-[var(--well)] px-3 py-2 text-[13px]"><b>Answering the Advocate: </b>{o.debate!.advocate}</p>}
              {ready ? <p className="max-w-[75ch] text-[14.5px] leading-relaxed">{agent === "A3" ? o.debate!.advocate : o.debate!.challenger}</p> : <div className="shimmer h-5 max-w-[60ch]" />}
            </Item>
          );
        })}
      </ul>
      {rulings.length > 0 && (
        <section className="mt-5" aria-label="Rulings of the Adjudicator">
          <h2 className="mb-2 text-[15px] font-semibold">Adjudicator’s ruling</h2>
          <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
            {rulings.map((e) => {
              const o = oblig(run, e.detail.obligation), d = o.debate!;
              return <Item key={e.seq}><p className="flex flex-wrap items-center justify-between gap-2"><b>{o.title}</b><Chip tone={d.ruling === "applies" ? "strong" : "plain"}>{d.ruling === "applies" ? "Applies" : "Does not apply"} · confidence {d.confidence.toFixed(2)}</Chip></p><p className="mt-1">{d.reason}</p></Item>;
            })}
          </ul>
        </section>
      )}
    </>
  );
}

function CompareStage({ run, events }: { run: Run; events: DemoEvent[] }) {
  const all = events.filter((e) => e.kind === "compared" || e.kind === "not_compared");
  const rows = run.obligations.filter((o) => all.some((e) => e.detail.obligation === o.id));
  return (
    <>
      <div className="mb-4 grid gap-3 md:grid-cols-3">
        {PAIRS.map(([key, label]) => {
          const mine = all.filter((e) => e.detail.pair === key);
          const n = (r: string) => mine.filter((e) => e.detail.result === r).length;
          return (
            <div key={key} className={cn("rounded-[22px] p-5", key === "circular_rule" ? "f-black" : "f-white")}>
              <p className="flex items-center gap-1.5 text-[13.5px] font-semibold">{mine.length > 0 && <StatusMark good={!n("different")} />}{label}</p>
              <p className="text-[34px] font-semibold leading-tight">{n("different")} <span className="text-[14px]">differ</span></p>
              <p className="text-[12.5px] font-semibold">{n("same") + n("different")} compared · {n("not_compared")} could not be compared</p>
            </div>
          );
        })}
      </div>
      <div className="pane overflow-hidden">
        <table className="table">
          <thead><tr><th>Obligation</th>{PAIRS.map(([k, l]) => <th key={k}>{l}</th>)}</tr></thead>
          <tbody>{rows.map((o) => (
            <tr key={o.id}><td data-label="" className="font-semibold">{o.title}</td>
              {PAIRS.map(([k, l]) => {
                const e = all.find((x) => x.detail.obligation === o.id && x.detail.pair === k);
                const r = e?.detail.result;
                return <td key={k} data-label={l}>{!r ? <span className="text-quiet">…</span> : <Chip tone={r === "same" ? "good" : r === "different" ? "bad" : "plain"}>{r === "same" ? "Same" : r === "different" ? "Different" : "Not compared"}</Chip>}</td>;
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

function ChangesStage({ run, events }: { run: Run; events: DemoEvent[] }) {
  const gaps = events.filter((e) => e.kind === "gap_found");
  const changes = events.filter((e) => e.kind === "change_suggested").map((e) => run.changes.find((c) => c.id === e.detail.change)!);
  return (
    <>
      <p className="mb-3 flex flex-wrap items-center gap-2"><Dot /><b>{AGENTS.A6}</b><StatusWord status={agentStatus(events, "A6", false)} /><span className="text-soft">Suggestions are advice. A person decides.</span></p>
      <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
        {gaps.map((e) => { const g = run.gaps.find((x) => x.obligation_id === e.detail.obligation)!; return <Item key={e.seq} className="edge-ink"><b>Gap: {g.title}</b><p>{g.requirement}</p><p className="text-[13px]">{g.reason}</p></Item>; })}
        {changes.map((c) => (
          <Item key={c.id}>
            <p className="flex justify-between gap-3"><b>{c.title}</b><Chip>Advice</Chip></p>
            <p className="mt-2 flex flex-wrap items-center gap-2"><Chip>{c.before ?? "Nothing"}</Chip><ArrowRight size={14} /><Chip tone="strong">{c.after ?? "Nothing"}</Chip></p>
            <p className="mt-2 text-[13px] text-soft">{c.reason}</p>
          </Item>
        ))}
      </ul>
      {!gaps.length && !changes.length && <div className="pane"><Empty title="Nothing to change">Everything compared so far matches.</Empty></div>}
    </>
  );
}

export function LiveRun() {
  const { id = "" } = useParams();
  const s = useStore();
  const navigate = useNavigate();
  const run = getRun(s, id);
  const { pos, clock } = useClock(id);
  const [picked, setPicked] = useState<StageKey | null>(null);
  const [agent, setAgent] = useState<AgentKey | null>(null);
  const wasPlaying = useRef(false);
  const started = !!run && (isFinished(s, run) || !!clock);
  const duration = run ? endOf(run.events) : 0;
  const events = run ? eventsUpTo(run.events, pos ?? duration) : [];
  const finished = events.some((e) => e.kind === "run_done");
  const following = picked === null && agent === null;

  useEffect(() => {
    if (clock) wasPlaying.current = true;
    else if (wasPlaying.current && finished && following) { wasPlaying.current = false; void navigate(`/runs/${id}/graph`); }
  }, [clock, finished, following, id, navigate]);

  const stageNow = (events.filter((e) => e.stage !== "done").at(-1)?.stage ?? "read") as StageKey;
  // A skipped argument is announced in its own stage; the screen stays on the checks until the comparison starts.
  const skippedEvent = events.find((e) => e.kind === "stage_skipped");
  const current: StageKey = skippedEvent && stageNow === "argument" ? "checks" : stageNow;
  const stage = picked ?? current;
  useEffect(() => { setAgent(null); }, [current]);

  if (!run) return <div className="pane"><Empty title="No check with this number"><Link to="/runs" className="btn btn-main no-underline">Back to runs</Link></Empty></div>;
  if (!started) return <div className="pane"><Empty title="This check has not been run yet">{s.role === "analyst" ? <Link to="/analysis" className="btn btn-main no-underline">Go to New analysis</Link> : <Link to="/runs" className="btn btn-main no-underline">Back to runs</Link>}</Empty></div>;

  const order = STAGES.map((x) => x.key);
  const nowIndex = order.indexOf(current);
  const skipped = (k: StageKey) => skippedEvent?.stage === k;
  const tabAgent: AgentKey = agent ?? (stage === "readers" ? "A1" : agentStatus(events, "A3", false) === "Done" ? "A4" : "A3");

  return (
    <>
      <PageHead title={run.title} sub={<>{run.circular_id} · {finished && !clock ? "finished" : <><span className="chip working-light">Running</span> time so far <b>{clockText(pos ?? 0)}</b></>}</>}>
        {s.role !== "viewer" && <ClockControls clockKey={id} />}
        {!clock && <Link to={`/runs/${id}/graph`} className="btn btn-main no-underline">See the graph</Link>}
      </PageHead>

      <ol className="noscroll m-0 mb-4 flex list-none gap-1.5 overflow-x-auto p-1" aria-label="Stages">
        {STAGES.map((x, i) => {
          const isSkipped = skipped(x.key);
          const doneStage = !isSkipped && (finished || i < nowIndex);
          const isNow = !finished && x.key === current;
          const reached = finished || i <= nowIndex || isSkipped;
          return (
            <li key={x.key} className="min-w-[118px] flex-1">
              <button type="button" disabled={!reached || isSkipped} aria-current={stage === x.key ? "step" : undefined} title={isSkipped ? skippedEvent!.message : x.label} onClick={() => setPicked(x.key === current && !finished ? null : x.key)}
                className={cn("grid h-12 w-full content-center rounded-[14px] border-0 px-3 text-left", isSkipped ? "f-hatch" : isNow ? "working-light" : doneStage ? "f-black" : "bg-[var(--fill-soft)] text-quiet", stage === x.key && "outline-2 outline-offset-2 outline-solid outline-[var(--ink)]")}>
                <b className="flex items-center justify-between gap-2 text-[13px]">{x.short}{doneStage && <Check className="mark-good" size={13} strokeWidth={3.4} />}</b>
                <small className="text-[11px]">{isSkipped ? "Not needed" : isNow ? "Working now" : doneStage ? "Done" : "Next"}</small>
              </button>
            </li>
          );
        })}
      </ol>
      {skippedEvent && <p className="mb-3 text-[13px] text-soft">The argument: {skippedEvent.message}.</p>}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[20px] font-semibold tracking-[-0.02em]">{STAGES.find((x) => x.key === stage)!.label}</h2>
        {!following && <Button small kind="second" onClick={() => { setPicked(null); setAgent(null); }}><Radio size={14} />{finished ? "Back to the last stage" : "Back to live"}</Button>}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={stage} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.985 }} transition={{ duration: 0.25, ease: EXPO }}>
          {stage === "read" && <ReadStage run={run} events={events} live={!finished && current === "read"} />}
          {stage === "readers" && <ReadersStage run={run} events={events} agent={tabAgent} setAgent={setAgent} />}
          {stage === "checks" && <ChecksStage run={run} events={events} />}
          {stage === "argument" && <ArgumentStage run={run} events={events} agent={tabAgent} setAgent={setAgent} />}
          {stage === "compare" && <CompareStage run={run} events={events} />}
          {stage === "changes" && <ChangesStage run={run} events={events} />}
        </motion.div>
      </AnimatePresence>

      <div className="mt-4"><Logs events={events} agent={stage === "readers" || stage === "argument" ? tabAgent : (events.at(-1)?.agent ?? null)} /></div>
    </>
  );
}

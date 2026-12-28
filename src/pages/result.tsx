import { ArrowRight, BookOpen, FileSearch, GitCompare, Lightbulb, ListChecks, Megaphone, ScanText, Scale, ShieldCheck, Swords, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import type { AgentKey, Obligation, Run } from "../data/types";
import { clockText, dateTime, day, plural } from "../lib/format";
import {
  account, draftOfChange, getActivity, getChange, getRun, isFinished, POLICIES, replayRun, rule, useStore, type State,
} from "../store/data";
import { Button, Card, Chip, Empty, Facts, PageHead, PillTabs, StatusMark, type ChipTone } from "../ui/base";
import { AgentFlow, type FlowNode } from "../ui/flow";
import { AGENTS, Logs } from "../ui/live";
import { Sheet } from "../ui/overlay";
import { PageImage } from "../ui/reading";
import { PAIRS } from "./live-run";
import { NotFound } from "./misc";

import { cn } from "@/lib/utils";

/* ── the graph ─────────────────────────────────────────────────────────── */
interface Node extends FlowNode { agent: AgentKey; received: string; produced: string }
function graphOf(run: Run): { nodes: Node[]; links: [string, string][] } {
  const skipped = run.events.find((e) => e.kind === "stage_skipped");
  const failed = (a: AgentKey) => run.events.some((e) => e.agent === a && e.kind === "agent_failed");
  const node = (id: string, agent: AgentKey, icon: LucideIcon, title: string, detail: string, col: number, row: number, received: string, produced: string): Node =>
    ({ id, agent, icon, title, detail, col, row, received, produced, state: failed(agent) ? "failed" : "done" });
  const n = run.counts.obligations, c = run.counts;
  const perReader = (a: AgentKey) => run.events.filter((e) => e.agent === a && e.kind === "obligation_found").length;
  const applies = run.obligations.filter((o) => o.debate?.ruling === "applies").length;
  const nodes: Node[] = [
    node("read", "reader", ScanText, "Reading", `${plural(run.page_count, "page")}, ${run.ocr_pages} OCR`, 0, 1, run.circular_id, `${plural(run.clauses.length, "clause")} from ${plural(run.page_count, "page")}`),
    node("A1", "A1", BookOpen, AGENTS.A1, `${perReader("A1")} found`, 1, 0, "The text of the circular", plural(perReader("A1"), "obligation")),
    node("A2", "A2", FileSearch, AGENTS.A2, `${perReader("A2")} found`, 1, 2, "The text of the circular, without the Extractor’s answer", plural(perReader("A2"), "obligation")),
    node("C", "C", ListChecks, "Checks", `${c.agreed} agreed, ${c.disputed} disputed`, 2, 1, "Both readers’ answers and the page text", `${c.agreed} agreed, ${c.disputed} disputed`),
  ];
  const links: [string, string][] = [["read", "A1"], ["read", "A2"], ["A1", "C"], ["A2", "C"]];
  if (skipped) {
    nodes.push({ ...node("A3", "A3", Swords, "Argument", "Not needed: readers agreed", 3, 1, "No disputes", skipped.message), state: "skipped" });
    links.push(["C", "A3"], ["A3", "C5"]);
  } else {
    nodes.push(
      node("A3", "A3", Megaphone, AGENTS.A3, plural(c.disputed, "argument"), 3, 0, plural(c.disputed, "disputed obligation"), plural(c.disputed, "argument")),
      node("A4", "A4", Swords, AGENTS.A4, plural(c.disputed, "reply", "replies"), 3, 1, "The Advocate’s arguments", plural(c.disputed, "reply", "replies")),
      node("A5", "A5", Scale, AGENTS.A5, `${applies} apply, ${c.disputed - applies} not`, 3, 2, "Both sides of each dispute", `${plural(c.disputed, "ruling")}: ${applies} apply`),
    );
    links.push(["C", "A3"], ["A3", "A4"], ["A4", "A5"], ["A5", "C5"]);
  }
  nodes.push(
    node("C5", "C5", GitCompare, AGENTS.C5, plural(c.differences, "difference"), 4, 1, "Circular, policy and live rule", `${plural(c.differences, "difference")} in ${plural(n, "obligation")}`),
    node("A6", "A6", Lightbulb, AGENTS.A6, `${plural(c.changes, "change")}, ${plural(c.gaps, "gap")}`, 5, 1, "The differences", `${plural(c.changes, "suggested change")} and ${plural(c.gaps, "gap")}`),
    node("C6", "C6", ShieldCheck, AGENTS.C6, "Sealed", 6, 1, "The whole check", "A sealed record"),
  );
  links.push(["C5", "A6"], ["A6", "C6"]);
  return { nodes, links };
}

export function Graph() {
  const { id = "" } = useParams();
  const s = useStore();
  const navigate = useNavigate();
  const [open, setOpen] = useState<string | null>(null);
  const run = getRun(s, id);
  if (!run) return <NotFound />;
  if (!isFinished(s, run) || s.clocks[id]) return <Navigate to={`/runs/${id}/live`} replace />;
  const { nodes, links } = graphOf(run);
  const node = nodes.find((n) => n.id === open);
  const times = node ? run.events.filter((e) => e.agent === node.agent).map((e) => e.at_ms) : [];
  return (
    <>
      <PageHead title="How the check ran" sub={<>{run.title} · {run.circular_id} · finished in {clockText(run.events.at(-1)!.at_ms)}</>}>
        {s.role !== "viewer" && <Button onClick={() => { replayRun(id); void navigate(`/runs/${id}/live`); }}>Replay</Button>}
        <Link to={`/runs/${id}/live`} className="btn btn-second no-underline">Stage by stage</Link>
        <Link to={`/runs/${id}`} className="btn btn-main no-underline">Open result<ArrowRight size={16} /></Link>
      </PageHead>
      <AgentFlow nodes={nodes} links={links} onOpen={setOpen} />
      <p className="mt-3 text-[13px] text-soft">The Extractor and the Verifier are two separate paths. They meet only at the check that follows them.</p>
      <Sheet open={!!node} onClose={() => setOpen(null)} title={node?.title ?? ""}>
        {node && <Facts rows={[["Received", node.received], ["Produced", node.produced], ["Took", times.length ? `${((times.at(-1)! - times[0]!) / 1000).toFixed(1)} seconds` : "Not run"], ["Status", node.state === "skipped" ? "Not needed" : node.state === "failed" ? "Failed" : "Done"]]} />}
      </Sheet>
    </>
  );
}

/* ── the result ────────────────────────────────────────────────────────── */
const RESULT: Record<Obligation["result"], [string, ChipTone]> = { different: ["Different", "bad"], gap: ["Gap", "plain"], same: ["Same", "good"], no_duty: ["Not a duty", "plain"] };
const CHANGE_TONE: Record<string, ChipTone> = { approved: "good", rejected: "bad" };
const DRAFT_STEP: Record<string, string> = { draft: "Submit the draft", awaiting_signatures: "Waiting for signatures", ready: "Ready for rollout", rollout: "Rolling out", live: "Live", replaced: "Replaced", sent_back: "Sent back to the analyst", rolled_back: "Rolled back" };

export function nextStep(s: State, o: Obligation): { text: string; act: boolean } {
  if (o.result === "gap") return { text: "Write a policy clause and a rule", act: true };
  if (!o.change_ids.length) return { text: "Nothing to do", act: false };
  const steps = o.change_ids.map((id) => {
    const c = getChange(s, id);
    if (c.state === "pending") return { text: "Approver decides", act: true };
    if (c.state === "rejected") return { text: "Change rejected", act: false };
    if (c.target === "policy") return { text: "Approved, policy text to be updated", act: true };
    const d = draftOfChange(s, id);
    return d ? { text: DRAFT_STEP[d.status]!, act: d.status !== "live" } : { text: "Create a draft", act: true };
  });
  return steps.find((x) => x.text === "Approver decides") ?? steps.find((x) => x.act) ?? steps[0]!;
}

/** Marks the value inside a longer text when the words appear there. */
function Marked({ text, value }: { text: string; value: string | null }) {
  const at = value ? text.toLowerCase().indexOf(value.toLowerCase()) : -1;
  if (at < 0) return <>{text}</>;
  return <>{text.slice(0, at)}<mark className="marked px-0.5">{text.slice(at, at + value!.length)}</mark>{text.slice(at + value!.length)}</>;
}
export const conditionLines = (condition: string) => condition.split(/\s+(?=AND |THEN )/);

function ObligationSheet({ run, o, onClose }: { run: Run; o: Obligation | null; onClose: () => void }) {
  const s = useStore();
  if (!o) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const policy = POLICIES.find((p) => p.id === run.policy_id)!;
  const clause = policy.clauses.find((c) => c.id === o.policy_clause_id);
  const r = o.rule_id ? rule(s, o.rule_id) : null;
  const version = r?.versions.find((v) => v.version === o.rule_version);
  const cp = o.comparisons.circular_policy.result, cr = o.comparisons.circular_rule.result;
  const column = (title: string, value: string | null, res: string, body: React.ReactNode) => (
    <div className="pane flex flex-col gap-2 !rounded-[18px] p-4">
      <h4 className="text-[12.5px] font-semibold text-quiet">{title}</h4>
      <p className={cn("flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[17px] font-bold", res === "different" ? "marked" : "bg-[var(--well)]")}>{value ?? "Nothing on this"}{(res === "same" || res === "different") && <StatusMark good={res === "same"} size={16} />}</p>
      <div className="text-[13px] text-soft">{body}</div>
    </div>
  );
  const changes = o.change_ids.map((id) => getChange(s, id));
  const step = nextStep(s, o);
  const h = "mb-2 mt-6 text-[14px] font-bold";
  return (
    <Sheet open wide onClose={onClose} title={o.title}>
      <p className="max-w-[72ch] text-[17px] leading-snug">{o.requirement}</p>
      <h3 className={h}>Circular, policy and live rule</h3>
      <div className="grid gap-3 md:grid-cols-3">
        {column("Circular", o.values.circular, cp === "different" || cr === "different" ? "same" : cp, <><Marked text={o.quote} value={o.values.circular} /><br /><span className="text-quiet">Clause {o.clause}, page {o.page}</span></>)}
        {column("Policy", o.values.policy, cp, clause ? <><Marked text={clause.text} value={o.values.policy} /><br /><span className="text-quiet">{policy.name}, clause {clause.number}</span></> : (o.comparisons.circular_policy.reason ?? "No policy clause covers this"))}
        {column("Live rule when checked", o.values.rule, cr, version ? <><Marked text={version.condition} value={o.values.rule} /><br /><span className="text-quiet">{r!.name}, version {version.version}</span></> : (o.comparisons.circular_rule.reason ?? "No live rule covers this"))}
      </div>
      <h3 className={h}>The exact quote</h3>
      <blockquote className="m-0 rounded-2xl bg-[var(--well)] px-4 py-3 text-[14.5px]">“{o.quote}”</blockquote>
      <Link to={`/runs/${run.id}/page/${o.page}?o=${o.id}`} className="btn btn-second btn-sm mt-2 no-underline">Open page {o.page} with the quote marked</Link>
      <h3 className={h}>Rules used</h3>
      {version ? (
        <table className="table"><thead><tr><th>Rule</th><th className="num">Version</th><th>Condition</th></tr></thead>
          <tbody><tr><td data-label="Rule">{r!.name}</td><td data-label="Version" className="num">{version.version}</td><td data-label="Condition"><span>{conditionLines(version.condition).map((l) => <span key={l} className="block">{l}</span>)}</span></td></tr></tbody></table>
      ) : <p className="text-soft">No rule was used.</p>}
      <h3 className={h}>Why the system decided this</h3>
      <Facts rows={[["Quote check", "The quote was found on the page"], ["Readers", o.status === "agreed" ? "Both found it" : `Disputed. Extractor: ${o.readers.extractor.replaceAll("_", " ")}. Verifier: ${o.readers.verifier.replaceAll("_", " ")}.`]]} />
      {o.debate && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="pane p-3"><b>{AGENTS.A3}</b><p className="text-[13px]">{o.debate.advocate}</p></div>
          <div className="pane p-3"><b>{AGENTS.A4}</b><p className="text-[13px]">{o.debate.challenger}</p></div>
          <div className={cn("rounded-[18px] p-3 md:col-span-2", o.debate.ruling === "applies" ? "f-black" : "f-grey")}><b>{AGENTS.A5}: {o.debate.ruling === "applies" ? "applies" : "does not apply"}, confidence {o.debate.confidence.toFixed(2)}</b><p className="text-[13px]">{o.debate.reason}</p></div>
        </div>
      )}
      <h3 className={h}>Suggested change and next step</h3>
      {changes.map((c) => (
        <div key={c.id} className="pane mb-2 flex flex-wrap items-center justify-between gap-2 p-3">
          <span><b className="block">{c.title}</b><span className="text-[13px] text-soft">{c.before ?? "Nothing"} → {c.after ?? "Nothing"}</span></span>
          <Chip tone={CHANGE_TONE[c.state]}>{c.state === "pending" ? "Waiting" : c.state === "approved" ? "Approved" : "Rejected"}</Chip>
        </div>
      ))}
      <p className={cn("flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3", step.act ? "f-black" : "f-grey")}><b>Next step: {step.text}</b>
        {s.role === "approver" && changes.some((c) => c.state === "pending") && <Link className="btn btn-second btn-sm no-underline" to={`/decisions?id=${changes.find((c) => c.state === "pending")!.id}`}>Decide</Link>}
      </p>
      <details className="mt-6"><summary className="cursor-pointer font-semibold text-soft">Technical details</summary><pre className="mt-2 max-h-64 overflow-auto rounded-xl bg-[var(--well)] p-3 text-[11.5px]">{JSON.stringify(o, null, 2)}</pre></details>
    </Sheet>
  );
}

type Filter = "all" | "different" | "person" | "same" | "none";
type Tab = "list" | "changes" | "gaps" | "pages" | "logs" | "audit";

export function Result() {
  const { id = "" } = useParams();
  const s = useStore();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>("all");
  const [tab, setTab] = useState<Tab>("list");
  const [q, setQ] = useState("");
  const run = getRun(s, id);
  if (!run) return <NotFound />;
  if (!isFinished(s, run)) return <Navigate to={`/runs/${id}/live`} replace />;
  const changes = run.changes.map((c) => getChange(s, c.id));
  const pending = changes.filter((c) => c.state === "pending").length;
  const tests: Record<Filter, (o: Obligation) => boolean> = {
    all: () => true, different: (o) => o.result === "different", person: (o) => nextStep(s, o).act, same: (o) => o.result === "same",
    none: (o) => PAIRS.some(([k]) => o.comparisons[k].result === "not_compared"),
  };
  const rows = run.obligations.filter(tests[filter]).filter((o) => `${o.title} ${o.requirement} ${o.clause}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(nextStep(s, b).act) - Number(nextStep(s, a).act));
  const chosen = run.obligations.find((o) => o.id === params.get("o")) ?? null;
  const choose = (o: string | null) => setParams(o ? { o } : {}, { replace: true });
  const draftIds = changes.map((c) => draftOfChange(s, c.id)?.id);
  const audit = getActivity(s).filter((a) => a.ref === run.id || changes.some((c) => c.id === a.ref) || draftIds.includes(a.ref)).sort((a, b) => b.at.localeCompare(a.at));
  const resultChip = (o: Obligation) => <Chip tone={RESULT[o.result][1]}>{RESULT[o.result][0]}</Chip>;

  return (
    <>
      <PageHead title={run.title} sub={`${run.circular_id} · issued ${day(run.issued_on)} · checked ${dateTime(run.finished_at!)} by ${account(run.started_by).name}`}>
        <Link to={`/runs/${id}/graph`} className="btn btn-second no-underline">See how it ran</Link>
      </PageHead>
      <p className={cn("mb-4 rounded-[22px] px-6 py-5 text-[24px] font-semibold leading-tight tracking-[-0.02em] sm:text-[30px]", pending ? "f-black" : "f-white")}>
        {run.counts.differences ? plural(run.counts.differences, "difference") : "No differences"} found. {pending ? `${pending} need${pending === 1 ? "s" : ""} a decision.` : "Nothing is waiting for a decision."}
      </p>
      <div className="mb-5 grid gap-3 md:grid-cols-3">
        {PAIRS.map(([key, label]) => {
          const c = run.counts.pairs[key];
          const reasons = [...new Set(run.obligations.map((o) => o.comparisons[key]).filter((x) => x.result === "not_compared").map((x) => x.reason ?? "No reason recorded"))];
          return (
            <section key={key} className="pane p-4" aria-label={label}>
              <h2 className="mb-3 text-[14px] font-bold">{label}</h2>
              <div className="grid grid-cols-3 gap-2 text-center">
                {([["Same", c.same, "f-white", c.same ? true : null], ["Different", c.different, c.different ? "f-black" : "f-white", c.different ? false : null], ["Not compared", c.not_compared, "f-hatch", null]] as const).map(([name, n, tone, good]) => (
                  <div key={name} className={cn("rounded-2xl px-1 py-2", tone)}><b className="block text-[26px] leading-tight">{n}</b><span className="flex items-center justify-center gap-1 text-[11.5px] font-semibold">{good !== null && <StatusMark good={good} size={11} />}{name}</span></div>
                ))}
              </div>
              {reasons.length > 0 && <p className="mt-2 text-[12px] text-soft">Not compared because: {reasons.join("; ")}.</p>}
            </section>
          );
        })}
      </div>

      <div className="mb-3">
        <PillTabs tabs label="Result sections" value={tab} onSelect={setTab} items={[{ id: "list", label: "Obligations", count: run.obligations.length }, { id: "changes", label: "Suggested changes", count: changes.length }, { id: "gaps", label: "Gaps", count: run.gaps.length }, { id: "pages", label: "Pages", count: run.pages.length }, { id: "logs", label: "Logs" }, { id: "audit", label: "Audit" }]} />
      </div>

      {tab === "list" && (
        <div className="pane overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] p-3">
            <div className="flex flex-wrap gap-1" role="group" aria-label="Filter obligations">
              {([["all", "All"], ["different", "Different"], ["person", "Needs a person"], ["same", "Same"], ["none", "Not compared"]] as [Filter, string][]).map(([k, label]) => (
                <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={cn("rounded-full border-0 px-3 py-1.5 text-[12.5px] font-semibold", filter === k ? "f-black" : "bg-transparent text-soft hover:bg-[var(--well)]")}>{label} {run.obligations.filter(tests[k]).length}</button>
              ))}
            </div>
            <input className="input !w-64 max-sm:!w-full" type="search" aria-label="Search by text or clause" placeholder="Search by text or clause" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {!rows.length ? <Empty title="No obligation matches this filter" /> : (
            <table className="table table-fixed">
              <thead><tr><th style={{ width: "28%" }}>What it requires</th><th style={{ width: "8%" }}>Clause</th><th style={{ width: "17%" }}>Policy</th><th style={{ width: "17%" }}>Live rule</th><th style={{ width: "11%" }}>Result</th><th style={{ width: "19%" }}>Next step</th></tr></thead>
              <tbody>{rows.map((o) => (
                <tr key={o.id} onClick={() => choose(o.id)} className="cursor-pointer">
                  <td data-label=""><button type="button" className="border-0 bg-transparent p-0 text-left font-bold hover:underline" onClick={(e) => { e.stopPropagation(); choose(o.id); }}>{o.requirement}</button></td>
                  <td data-label="Clause">{o.clause}</td>
                  <td data-label="Policy">{o.values.policy ?? <span className="text-quiet">Nothing</span>}</td>
                  <td data-label="Live rule">{o.values.rule ?? <span className="text-quiet">Nothing</span>}</td>
                  <td data-label="Result">{resultChip(o)}</td>
                  <td data-label="Next step">{nextStep(s, o).text}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      )}
      {tab === "changes" && (changes.length ? (
        <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">{changes.map((c) => (
          <li key={c.id} className="pane p-4">
            <p className="flex justify-between gap-3"><b>{c.title}</b><Chip tone={CHANGE_TONE[c.state]}>{c.state === "pending" ? "Waiting" : c.state === "approved" ? "Approved" : "Rejected"}</Chip></p>
            <p className="my-2 flex flex-wrap items-center gap-2"><Chip>{c.before ?? "Nothing"}</Chip><ArrowRight size={14} /><Chip tone="strong">{c.after ?? "Nothing"}</Chip></p>
            <p className="text-[13px] text-soft">{c.reason}</p>
            {c.state === "approved" && c.target === "policy" && <p className="mt-2 flex items-center gap-1.5 text-[13px] font-semibold"><StatusMark good />Approved, policy text to be updated</p>}
            {c.decision && <p className="mt-2 text-[12.5px] text-quiet">{account(c.decision.by).name}, {dateTime(c.decision.at)}: {c.decision.note || "no note"}</p>}
            {s.role === "approver" && c.state === "pending" && <Link to={`/decisions?id=${c.id}`} className="btn btn-second btn-sm mt-3 no-underline">Decide</Link>}
          </li>
        ))}</ul>
      ) : <div className="pane"><Empty title="No change is suggested">Everything compared matches.</Empty></div>)}
      {tab === "gaps" && (run.gaps.length ? (
        <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">{run.gaps.map((g) => <li key={g.obligation_id} className="pane edge-ink p-5"><b className="text-[16px]">{g.title}</b><p>{g.requirement}</p><p className="text-[13px] font-semibold">{g.reason}</p><Button small className="mt-3" onClick={() => choose(g.obligation_id)}>Open obligation</Button></li>)}</ul>
      ) : <div className="pane"><Empty title="No gaps">Every duty has a policy clause or a live rule.</Empty></div>)}
      {tab === "pages" && (
        <ul className="m-0 grid list-none grid-cols-2 gap-4 p-0 md:grid-cols-4 xl:grid-cols-5">{run.pages.map((p) => (
          <li key={p.page}><Link to={`/runs/${id}/page/${p.page}`} className="block text-ink no-underline"><PageImage page={p} /><p className="mt-2 flex justify-between"><b>Page {p.page}</b><Chip tone={p.method === "ocr" ? "strong" : "plain"}>{p.method === "ocr" ? "OCR" : "Direct"}</Chip></p></Link></li>
        ))}</ul>
      )}
      {tab === "logs" && <Logs events={run.events} open />}
      {tab === "audit" && (
        <Card title="What people did with this check">
          {!audit.length && <Empty title="No action recorded yet" />}
          <ul className="scroll m-0 max-h-[480px] list-none overflow-y-auto p-0">{audit.map((a, i) => <li key={i} className="flex flex-wrap justify-between gap-2 border-b border-[var(--line)] py-2 last:border-0"><span><b>{account(a.by).name}</b> {a.action} <span className="text-quiet">{a.ref}</span></span><span className="text-quiet">{dateTime(a.at)}</span></li>)}</ul>
        </Card>
      )}
      <ObligationSheet run={run} o={chosen} onClose={() => choose(null)} />
    </>
  );
}

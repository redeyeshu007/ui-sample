import { ArrowRight, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { Leg } from "../data/types";
import { dateTime, day } from "../lib/format";
import {
  account, backtestKey, changesWithoutDraft, createDraft, currentSignature, decideChange, getChange, getChanges, getRun,
  rule, runBacktest, runOfChange, signDraft, submitDraft, useStore, waitingFor, type ChangeState, type DraftState,
} from "../store/data";
import { Button, Card, Chip, Empty, Facts, PageHead, PillTabs, StatusMark, type ChipTone } from "../ui/base";
import { Backtest, changesText, Detail, Legs, Split, Versions } from "../ui/compare";
import { Confirm, type Ask } from "../ui/overlay";

const STATUS: Record<DraftState["status"], [string, ChipTone]> = {
  draft: ["Not submitted", "plain"], awaiting_signatures: ["Awaiting signatures", "plain"], ready: ["Signed, ready", "good"], rollout: ["In rollout", "plain"],
  live: ["Live", "good"], replaced: ["Replaced", "plain"], sent_back: ["Sent back", "bad"], rolled_back: ["Rolled back", "bad"],
};
export const StatusChip = ({ status }: { status: DraftState["status"] }) => <Chip tone={STATUS[status][1]}>{STATUS[status][0]}</Chip>;
const useSelected = () => {
  const [params, setParams] = useSearchParams();
  return [params.get("id"), (id: string) => setParams({ id }, { replace: true })] as const;
};

export function Decisions() {
  const s = useStore();
  const [selected, select] = useSelected();
  const [ask, setAsk] = useState<Ask | null>(null);
  const all = getChanges(s);
  const [tab, setTab] = useState<"waiting" | "decided">(() => (selected && all.find((c) => c.id === selected)?.state !== "pending" ? "decided" : "waiting"));
  const items = all.filter((c) => (tab === "waiting" ? c.state === "pending" : c.state !== "pending"));
  if (tab === "decided") items.sort((a, b) => b.decision!.at.localeCompare(a.decision!.at));
  const noDraft = changesWithoutDraft(s);

  const decide = (c: ChangeState, decision: "approved" | "rejected") => setAsk({
    title: decision === "approved" ? "Approve this change?" : "Reject this change?", body: c.title, action: decision === "approved" ? "Approve" : "Reject",
    kind: decision === "approved" ? "main" : "danger", reason: { label: decision === "approved" ? "Note (optional)" : "Reason", required: decision === "rejected" },
    run: (note) => decideChange(c.id, decision, note),
  });

  return (
    <>
      <PageHead title="Decisions" sub="Suggested changes. A person who started a check cannot decide its changes.">
        <PillTabs tabs label="Decision lists" value={tab} onSelect={setTab} items={[{ id: "waiting", label: "Waiting", count: all.filter((c) => c.state === "pending").length }, { id: "decided", label: "Decided", count: all.filter((c) => c.state !== "pending").length }]} />
      </PageHead>
      {noDraft.length > 0 && (
        <div className="f-white mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-5 py-3.5">
          <b>Approved rule changes without a draft: {noDraft.length}</b>
          <span className="flex flex-wrap gap-2">{noDraft.map((c) => <Button key={c.id} small title={c.title} onClick={() => createDraft(c.id)}>Create draft for {c.id}</Button>)}</span>
        </div>
      )}
      <Split items={items} selected={selected} onSelect={select} empty={tab === "waiting" ? "Nothing is waiting for your decision" : "No change has been decided"}
        row={(c) => <><b className="text-[13.5px]">{c.title}</b><small>{c.id} · {c.target === "rule" ? "Rule" : "Policy"} change{c.state !== "pending" && ` · ${c.state}`}</small></>}
        detail={(c) => {
          const run = getRun(s, runOfChange(c.id).id)!;
          const o = run.obligations.find((x) => x.id === c.obligation_id)!;
          const own = run.started_by === s.role;
          return (
            <Detail banner={<><h2 className="text-[19px] font-bold tracking-[-0.02em]">{c.title}</h2><p>{run.circular_id} · {c.target === "rule" ? "Rule" : "Policy"} change</p></>}
              actions={c.state !== "pending" ? undefined : own ? <p className="font-semibold">You started this check, so another person must decide its changes.</p> : <><Button kind="danger" onClick={() => decide(c, "rejected")}>Reject</Button><Button kind="main" onClick={() => decide(c, "approved")}>Approve</Button></>}>
              <div className="grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
                <div className="rounded-[18px] bg-[var(--well)] p-4"><p className="text-[12.5px] text-quiet">Before</p><b className="text-[20px]">{c.before ?? "Nothing"}</b></div>
                <ArrowRight className="justify-self-center max-sm:rotate-90" />
                <div className="f-black rounded-[18px] p-4"><p className="text-[12.5px]">After</p><b className="text-[20px]">{c.after ?? "Nothing"}</b></div>
              </div>
              {c.proposed_condition && <div><h3 className="mb-1 text-[13px] font-bold">Proposed rule condition</h3><p>{c.proposed_condition}</p></div>}
              <Facts rows={[["Reason", c.reason], ["Quote", <>“{o.quote}” <Link to={`/runs/${run.id}/page/${o.page}?o=${o.id}`} className="text-ink">page {o.page}</Link></>], ["Checked by", `${account(run.started_by).name}, ${dateTime(run.finished_at!)}`], ["Result", <Link to={`/runs/${run.id}?o=${o.id}`} className="text-ink">Open the obligation</Link>]]} />
              {c.decision && <p className="f-grey rounded-2xl px-4 py-3"><b className="mr-1 inline-flex items-center gap-1.5"><StatusMark good={c.state === "approved"} />{c.state === "approved" ? "Approved" : "Rejected"}</b> by {account(c.decision.by).name}, {dateTime(c.decision.at)}. {c.decision.note}{c.state === "approved" && c.target === "policy" && " Approved, policy text to be updated."}</p>}
            </Detail>
          );
        }} />
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}

function sentBackBy(s: ReturnType<typeof useStore>, d: DraftState) {
  return [...s.signatures].reverse().find((x) => x.draft_id === d.id && x.decision === "rejected");
}

export function Drafts() {
  const s = useStore();
  const [selected, select] = useSelected();
  const [answer, setAnswer] = useState<Record<string, string>>({});
  const analyst = s.role === "analyst";
  const order = ["sent_back", "draft", "awaiting_signatures", "ready", "rollout", "live", "rolled_back", "replaced"];
  const drafts = s.drafts.filter((d) => !analyst || d.status === "sent_back" || d.answer).sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.created_at.localeCompare(a.created_at));
  const noDraft = analyst ? [] : changesWithoutDraft(s);
  return (
    <>
      <PageHead title="Drafts" sub={analyst ? "Drafts a signer sent back, with the reason." : "New rule versions, from approved changes."} />
      {noDraft.length > 0 && (
        <Card title="Approved changes waiting for a draft" className="mb-4">
          <ul className="m-0 list-none p-0">{noDraft.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] py-2.5 last:border-0"><span><b className="block">{c.title}</b><small className="text-soft">{c.id}: {c.before} → {c.after}</small></span><Button small onClick={() => { const id = createDraft(c.id); if (id) select(id); }}>Create draft</Button></li>)}</ul>
        </Card>
      )}
      <Split items={drafts} selected={selected} onSelect={select} empty={analyst ? "No draft has been sent back to you" : "No draft yet"}
        row={(d) => <><b className="text-[13.5px]">{rule(s, d.rule_id).name}</b><span className="flex items-center justify-between gap-2"><small>{d.id}</small><StatusChip status={d.status} /></span></>}
        detail={(d) => {
          const change = getChange(s, d.from_change);
          const run = runOfChange(d.from_change);
          const back = sentBackBy(s, d);
          const testing = !!s.clocks[backtestKey(d.id)];
          return (
            <Detail banner={<><h2 className="text-[19px] font-bold tracking-[-0.02em]">{rule(s, d.rule_id).name}</h2><p>{d.id} · {STATUS[d.status][0]}</p></>}
              actions={
                analyst ? (d.status === "sent_back" ? <Button kind="main" disabled={!answer[d.id]?.trim()} why="Write an answer first" onClick={() => submitDraft(d.id, answer[d.id]!.trim())}>Send again</Button> : <p className="text-soft">Sent again. {STATUS[d.status][0]}.</p>)
                  : d.status === "draft" ? <>{!d.backtest && <Button busy={testing} onClick={() => runBacktest(d.id)}>Run backtest</Button>}<Button kind="main" onClick={() => submitDraft(d.id)}>Submit for signatures</Button></>
                  : <>{!d.backtest && ["awaiting_signatures", "ready"].includes(d.status) && <Button busy={testing} onClick={() => runBacktest(d.id)}>Run backtest</Button>}<p className="text-soft">{d.status === "awaiting_signatures" ? "Next: compliance, risk and IT sign." : d.status === "ready" ? "Next: the admin starts the rollout." : d.status === "sent_back" ? "Next: the analyst answers and sends it again." : d.status === "rollout" ? `Rolling out: ${d.rollout_percent}%.` : "Nothing more to do here."}</p></>
              }>
              <Versions draft={d} />
              <Facts rows={[["Source", <>{change.title} <Link to={`/runs/${run.id}?o=${change.obligation_id}`} className="text-ink">({run.circular_id})</Link></>], ["Covers", changesText(d)], ["Created", `${dateTime(d.created_at)} by ${account(d.created_by).name}`]]} />
              <Backtest draft={d} />
              {back && d.status === "sent_back" && <p className="f-white edge-ink rounded-2xl px-4 py-3"><b className="mr-1 inline-flex items-center gap-1.5"><StatusMark good={false} />Sent back by {account(back.by).name}:</b> {back.reason}</p>}
              {analyst && d.status === "sent_back" && <label className="grid gap-1.5 text-[13px] font-semibold">Your answer<textarea className="input font-medium" value={answer[d.id] ?? ""} onChange={(e) => setAnswer({ ...answer, [d.id]: e.target.value })} /></label>}
              {d.answer && <p className="rounded-2xl bg-[var(--well)] px-4 py-3"><b>Analyst’s answer:</b> {d.answer}</p>}
              {d.status !== "draft" && <Legs draft={d} />}
            </Detail>
          );
        }} />
    </>
  );
}

export function SignOff() {
  const s = useStore();
  const leg = s.role as Leg;
  const [selected, select] = useSelected();
  const [ask, setAsk] = useState<Ask | null>(null);
  const items = waitingFor(s, leg);
  const act = (d: DraftState, decision: "approved" | "rejected") => setAsk({
    title: decision === "approved" ? `Sign ${d.id}?` : `Send ${d.id} back?`,
    body: <>{!d.backtest && decision === "approved" && <p className="f-white edge-ink mb-2 rounded-xl px-3 py-2 font-semibold">This version has no backtest.</p>}{decision === "approved" ? `Your signature is recorded as the ${account(leg).role_label} leg.` : "The analyst will see your reason. All three legs then sign afresh."}</>,
    action: decision === "approved" ? "Sign" : "Send back", kind: decision === "approved" ? "main" : "danger", reason: { label: "Reason", required: true },
    run: (reason) => signDraft(d.id, decision, reason),
  });
  const signedOne = selected && !items.some((d) => d.id === selected) && currentSignature(s, selected, leg);
  return (
    <>
      <PageHead title="Sign-off" sub={`Versions waiting for the ${account(leg).role_label} leg, oldest first.`} />
      {signedOne && <p className="f-white mb-4 rounded-[20px] px-5 py-3"><b className="mr-1 inline-flex items-center gap-1.5"><StatusMark good={signedOne.decision === "approved"} />{selected}</b>: you have {signedOne.decision === "approved" ? "signed it" : "sent it back"}. <Link to="/signed" className="text-ink">See signed history</Link></p>}
      <Split items={items} selected={selected} onSelect={select} empty="Nothing is waiting for your signature"
        row={(d) => <><b className="text-[13.5px]">{rule(s, d.rule_id).name}</b><small>{d.id} · since {day(d.created_at)}{!d.backtest && " · no backtest"}</small></>}
        detail={(d) => (
          <Detail banner={<><h2 className="text-[19px] font-bold tracking-[-0.02em]">{rule(s, d.rule_id).name}</h2><p>{d.id} · waiting since {day(d.created_at)}</p></>}
            actions={<><Button kind="danger" onClick={() => act(d, "rejected")}>Send back</Button><Button kind="main" onClick={() => act(d, "approved")}>Sign</Button></>}>
            {!d.backtest && <p role="alert" className="f-white edge-ink flex items-center gap-3 rounded-2xl px-4 py-3 font-semibold"><TriangleAlert size={20} />No backtest. Nobody has tried this version on past decisions.</p>}
            <Versions draft={d} />
            <Backtest draft={d} />
            {d.answer && <p className="rounded-2xl bg-[var(--well)] px-4 py-3"><b>Analyst’s answer:</b> {d.answer}</p>}
            <div><h3 className="mb-2 text-[13px] font-bold">The other signatures</h3><Legs draft={d} except={leg} /></div>
            <Facts rows={[["Source", <Link to={`/runs/${runOfChange(d.from_change).id}?o=${getChange(s, d.from_change).obligation_id}`} className="text-ink">{getChange(s, d.from_change).title}</Link>]]} />
          </Detail>
        )} />
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}

export function Signed() {
  const s = useStore();
  const leg = s.role as Leg;
  const mine = s.signatures.filter((x) => x.leg === leg).sort((a, b) => b.at.localeCompare(a.at));
  return (
    <>
      <PageHead title="Signed history" sub={`What the ${account(leg).role_label} leg signed or sent back.`} />
      <div className="f-black mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[22px] px-6 py-4"><b className="flex items-center gap-2 text-[18px]"><StatusMark good size={16} />{mine.filter((x) => x.decision === "approved").length} signed</b><b className="flex items-center gap-2"><StatusMark good={false} />{mine.filter((x) => x.decision === "rejected").length} sent back</b></div>
      <div className="pane overflow-hidden">
        {!mine.length ? <Empty title="Nothing signed yet" /> : (
          <table className="table">
            <thead><tr><th>Version</th><th>Decision</th><th>When</th><th>Reason given</th><th>Where it is now</th></tr></thead>
            <tbody>{mine.map((x, i) => {
              const d = s.drafts.find((y) => y.id === x.draft_id)!;
              return (
                <tr key={i}>
                  <td data-label=""><b className="block">{rule(s, d.rule_id).name}</b><small className="text-quiet">{d.id}</small></td>
                  <td data-label="Decision"><Chip tone={x.decision === "approved" ? "good" : "bad"}>{x.decision === "approved" ? "Signed" : "Sent back"}</Chip></td>
                  <td data-label="When" className="whitespace-nowrap">{dateTime(x.at)}</td>
                  <td data-label="Reason">{x.reason}</td>
                  <td data-label="Now"><StatusChip status={d.status} />{d.status === "rollout" && ` ${d.rollout_percent}%`}</td>
                </tr>
              );
            })}</tbody>
          </table>
        )}
      </div>
    </>
  );
}

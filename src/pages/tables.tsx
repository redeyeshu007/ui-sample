import { ArrowRight, Check, CircleHelp, TriangleAlert, Undo2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import type { Issue } from "../data/types";
import { dateTime, day } from "../lib/format";
import {
  account, actOnIssue, advanceRollout, canAdvance, canRollBack, decideUpdate, getActivity, getRuns, liveVersion, reportIssue,
  rollBack, rolloutOf, rule, runningRun, USERS, useStore, type DraftState,
} from "../store/data";
import { eventsUpTo } from "../store/player";
import { Button, Card, Chip, Empty, Facts, PageHead, type ChipTone } from "../ui/base";
import { Backtest, Detail, Legs, Split, Versions } from "../ui/compare";
import { useClock } from "../ui/live";
import { Confirm, HoldButton, Sheet, type Ask } from "../ui/overlay";
import { conditionLines } from "./result";
import { StatusChip } from "./review";
import { cn } from "@/lib/utils";

export function Runs() {
  const s = useStore();
  const running = runningRun(s);
  const { pos } = useClock(running?.id ?? "none");
  const live = running ? eventsUpTo(running.events, pos ?? 0) : [];
  const differing = live.filter((e) => e.kind === "compared" && e.detail.result === "different").length;
  const list = getRuns(s).sort((a, b) => b.started_at!.localeCompare(a.started_at!));
  const comparing = live.some((e) => e.stage === "compare");
  return (
    <>
      <PageHead title="Runs" sub="Every check of a circular against the policy and the live rules.">{s.role === "analyst" && <Link to="/analysis" className="btn btn-main no-underline">New analysis</Link>}</PageHead>
      <div className="f-black mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[22px] px-6 py-4"><b className="text-[18px]">{list.length} finished</b><b>{running ? "1 running now" : "Nothing running now"}</b></div>
      <div className="pane overflow-hidden">
        <table className="table">
          <thead><tr><th>Circular</th><th>Status</th><th>Started by</th><th>Time</th><th className="num">Differences</th><th className="num">Gaps</th></tr></thead>
          <tbody>
            {running && (
              <tr>
                <td data-label=""><Link to={`/runs/${running.id}/live`} className="font-bold text-ink">{running.title}</Link><small className="block text-quiet">{running.circular_id}</small></td>
                <td data-label="Status"><span className="chip working-light">Running {Math.round(((pos ?? 0) / running.events.at(-1)!.at_ms) * 100)}%</span></td>
                <td data-label="Started by">{account(running.started_by).name}</td>
                <td data-label="Time">{dateTime(running.started_at!)}</td>
                <td data-label="Differences" className="num">{comparing ? differing : "—"}</td>
                <td data-label="Gaps" className="num">{live.some((e) => e.stage === "changes") ? live.filter((e) => e.kind === "gap_found").length : "—"}</td>
              </tr>
            )}
            {list.map((r) => (
              <tr key={r.id}>
                <td data-label=""><Link to={`/runs/${r.id}`} className="font-bold text-ink">{r.title}</Link><small className="block text-quiet">{r.circular_id}</small></td>
                <td data-label="Status"><Chip tone={s.clocks[r.id] ? "plain" : "good"}>{s.clocks[r.id] ? "Replaying" : "Finished"}</Chip></td>
                <td data-label="Started by">{account(r.started_by).name}</td>
                <td data-label="Time">{dateTime(r.started_at!)}</td>
                <td data-label="Differences" className="num">{r.counts.differences}</td>
                <td data-label="Gaps" className="num">{r.counts.gaps}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function RuleBook() {
  const s = useStore();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const draft = s.drafts.find((d) => d.id === open);
  const pending = s.updates.filter((u) => u.state === "pending");
  return (
    <>
      <PageHead title="Rule book" sub="Every rule with its versions, and updates that wait for you." />
      <section aria-label="Pending updates" className="mb-4 grid gap-3">
        {!pending.length && <p className="f-white rounded-[22px] px-6 py-4 font-semibold">No rule book update is waiting.</p>}
        {pending.map((u) => (
          <article key={u.id} className="pane overflow-hidden">
            <header className="f-grey px-5 py-3"><b className="text-[16px]">{u.title}</b><p className="text-[12.5px]">{u.id} · {rule(s, u.rule_id).name} · from {u.from_change} · {day(u.created_at)}</p></header>
            <div className="grid gap-3 p-4 md:grid-cols-2">
              <div className="rounded-[16px] bg-[var(--well)] p-3"><p className="text-[12.5px] text-quiet">Before</p><p>{u.before}</p></div>
              <div className="rounded-[16px] p-3 shadow-[inset_0_0_0_1px_var(--line-2)]"><p className="text-[12.5px] text-quiet">After</p><p>{u.after}</p></div>
            </div>
            <div className="flex justify-end gap-2 border-t border-[var(--line)] px-4 py-3">
              <Button kind="danger" onClick={() => setAsk({ title: "Reject this update?", body: u.title, action: "Reject", kind: "danger", reason: { label: "Reason", required: true }, run: () => decideUpdate(u.id, false) })}>Reject</Button>
              <Button kind="main" onClick={() => { const r = decideUpdate(u.id, true); if (r) setOpen(r.draftId); }}>Accept</Button>
            </div>
          </article>
        ))}
      </section>
      <div className="pane overflow-hidden">
        <table className="table table-fixed">
          <thead><tr><th style={{ width: "26%" }}>Rule</th><th style={{ width: "46%" }}>Live condition</th><th style={{ width: "28%" }}>Versions</th></tr></thead>
          <tbody>{s.rules.map((r) => (
            <tr key={r.id}>
              <td data-label=""><b className="block">{r.name}</b><small className="text-quiet">{r.id}</small></td>
              <td data-label="Condition"><span>{conditionLines(liveVersion(r).condition).map((l) => <span key={l} className="block">{l}</span>)}</span></td>
              <td data-label="Versions"><span className="grid gap-1">{r.versions.map((v) => {
                const d = s.drafts.find((x) => x.rule_id === r.id && x.version === v.version);
                const inner = <><b>v{v.version}</b><StatusChip status={v.status} /></>;
                return d ? <button key={v.version} type="button" onClick={() => setOpen(d.id)} className="flex items-center gap-2 border-0 bg-transparent p-0 text-left hover:underline">{inner}</button> : <span key={v.version} className="flex items-center gap-2">{inner}</span>;
              })}</span></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <Sheet wide open={!!draft} onClose={() => setOpen(null)} title={draft ? rule(s, draft.rule_id).name : ""}>
        {draft && <div className="grid gap-4"><p><StatusChip status={draft.status} /> <span className="text-soft">{draft.id}</span></p><Versions draft={draft} /><Backtest draft={draft} /><Legs draft={draft} /></div>}
      </Sheet>
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}

const MONITOR: Record<string, [string, string, React.ReactNode]> = {
  good: ["f-white", "Good", <Check key="g" className="mark-good" size={14} strokeWidth={3} />], bad: ["f-white edge-ink", "Bad", <TriangleAlert key="b" className="mark-bad" size={14} />], unknown: ["f-white", "Unknown", <CircleHelp key="u" size={14} />],
};

export function Rollout() {
  const s = useStore();
  const [params, setParams] = useSearchParams();
  const movable = s.drafts.filter((d) => canAdvance(d) || canRollBack(s, d) || d.status === "rolled_back")
    .sort((a, b) => ["rollout", "ready", "live", "rolled_back"].indexOf(a.status) - ["rollout", "ready", "live", "rolled_back"].indexOf(b.status));
  const steps = s.rollouts[0]?.steps ?? [];
  const borrowers = USERS.borrowers.filter((b) => b.in_rollout);
  const percent = (d: DraftState) => (d.status === "live" ? 100 : (d.rollout_percent ?? 0));
  return (
    <>
      <PageHead title="Rollout" sub="Move a signed version out in steps. Rolling back is always possible." />
      <Split items={movable} selected={params.get("id")} onSelect={(id) => setParams({ id }, { replace: true })} empty="No version is ready for rollout"
        row={(d) => <><b className="text-[13.5px]">{rule(s, d.rule_id).name}</b><span className="flex items-center justify-between gap-2"><small>{d.id}{d.status === "rollout" && ` · ${d.rollout_percent}%`}</small><StatusChip status={d.status} /></span></>}
        detail={(d) => {
          const ro = rolloutOf(s, d.id);
          const at = percent(d);
          const next = steps.find((p) => p > at);
          return (
            <Detail banner={<><h2 className="text-[19px] font-bold tracking-[-0.02em]">{rule(s, d.rule_id).name}</h2><p>{d.id} · {d.status === "rollout" ? `${at}% of cases` : d.status === "ready" ? "signed by all three, not started" : d.status === "live" ? "live for every case" : "rolled back"}</p></>}
              actions={<>
                {canRollBack(s, d) && <HoldButton onHeld={() => rollBack(d.id)}><Undo2 size={15} />Hold to roll back</HoldButton>}
                {canAdvance(d) && <Button kind="main" onClick={() => advanceRollout(d.id)}>{d.status === "ready" ? `Start at ${next}%` : `Advance to ${next}%`}<ArrowRight size={15} /></Button>}
              </>}>
              <ol className="m-0 grid list-none grid-cols-4 gap-2 p-0" aria-label="Rollout path">
                {steps.map((p) => <li key={p} aria-current={p === at ? "step" : undefined} className={cn("rounded-[16px] px-3 py-3 text-center", at >= p ? (p === at && p < 100 ? "working-light" : "f-black") : "bg-[var(--fill-soft)] text-quiet")}><b className="text-[18px]">{p}%</b></li>)}
              </ol>
              <Versions draft={d} />
              {ro && d.status !== "live" && (
                <div>
                  <h3 className="mb-2 text-[13px] font-bold">Monitors</h3>
                  <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">{ro.monitors.map((m) => <li key={m.name} className={cn("rounded-[16px] p-3", MONITOR[m.state]![0])}><b className="flex items-center gap-2">{MONITOR[m.state]![2]}{m.name}: {MONITOR[m.state]![1]}</b><p className="text-[12.5px]">{m.note}</p></li>)}</ul>
                </div>
              )}
              {d.status === "rollout" && (
                <div><h3 className="mb-2 text-[13px] font-bold">Demo borrowers in this group</h3><ul className="m-0 flex list-none flex-wrap gap-2 p-0">{borrowers.map((b) => <li key={b.id} className="chip f-grey">{b.name} · {b.segment}</li>)}</ul></div>
              )}
              <Backtest draft={d} />
            </Detail>
          );
        }} />
    </>
  );
}

const SEVERITY: Record<Issue["severity"], ChipTone> = { high: "strong", medium: "plain", low: "plain" };
const ISSUE_STATUS: Record<Issue["status"], string> = { open: "Open", acknowledged: "Acknowledged", resolved: "Resolved" };

export function Issues() {
  const s = useStore();
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState(false);
  const blank = { severity: "medium" as Issue["severity"], rule_id: s.rules[0]!.id, title: "", detail: "" };
  const [input, setInput] = useState(blank);
  const [error, setError] = useState(false);
  const rank = { high: 0, medium: 1, low: 2 };
  const list = [...s.issues].sort((a, b) => Number(a.status === "resolved") - Number(b.status === "resolved") || rank[a.severity] - rank[b.severity]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!input.title.trim() || !input.detail.trim()) return setError(true);
    const id = reportIssue({ ...input, title: input.title.trim(), detail: input.detail.trim() });
    setForm(false); setInput(blank); setError(false);
    if (id) setParams({ id }, { replace: true });
  };
  return (
    <>
      <PageHead title="Issues" sub="Problems seen with a rule, highest severity first."><Button kind="main" onClick={() => setForm(true)}>Report an issue</Button></PageHead>
      <Split items={list} selected={params.get("id")} onSelect={(id) => setParams({ id }, { replace: true })} empty="No issue has been reported"
        row={(i) => <><b className="text-[13.5px]">{i.title}</b><span className="flex items-center justify-between gap-2"><small>{i.id} · {ISSUE_STATUS[i.status]}</small><Chip tone={SEVERITY[i.severity]}>{i.severity}</Chip></span></>}
        detail={(i) => (
          <Detail banner={<><h2 className="text-[19px] font-bold tracking-[-0.02em]">{i.title}</h2><p>{i.id} · {i.severity} severity · {ISSUE_STATUS[i.status]}</p></>}
            actions={<>
              {i.status === "resolved" && <Button onClick={() => actOnIssue(i.id, "open")}>Reopen</Button>}
              {i.status === "open" && <Button onClick={() => actOnIssue(i.id, "acknowledged")}>Acknowledge</Button>}
              {i.status !== "resolved" && <Button onClick={() => actOnIssue(i.id, "resolved")}>Mark resolved</Button>}
            </>}>
            <p className="max-w-[70ch] text-[15px]">{i.detail}</p>
            <Facts rows={[["Rule", rule(s, i.rule_id).name], ["Reported by", account(i.reported_by).name], ["When", dateTime(i.reported_at)]]} />
          </Detail>
        )} />
      <Sheet open={form} onClose={() => setForm(false)} title="Report an issue">
        <form onSubmit={submit} noValidate className="grid gap-4 text-[13px] font-semibold">
          <label className="grid gap-1.5">Rule<select className="input" value={input.rule_id} onChange={(e) => setInput({ ...input, rule_id: e.target.value })}>{s.rules.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <label className="grid gap-1.5">Severity<select className="input" value={input.severity} onChange={(e) => setInput({ ...input, severity: e.target.value as Issue["severity"] })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
          <label className="grid gap-1.5">Title<input className="input" value={input.title} onChange={(e) => setInput({ ...input, title: e.target.value })} /></label>
          <label className="grid gap-1.5">What happened<textarea className="input font-medium" value={input.detail} onChange={(e) => setInput({ ...input, detail: e.target.value })} /></label>
          {error && <p role="alert" className="text-bad">Give a title and say what happened.</p>}
          <div className="flex justify-end gap-2"><Button kind="quiet" onClick={() => setForm(false)}>Cancel</Button><Button kind="main" type="submit">Report issue</Button></div>
        </form>
      </Sheet>
    </>
  );
}

export function UsersPage() {
  return (
    <>
      <PageHead title="Users" sub="Demo accounts, one for each role. All of them are made up." />
      <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-4">
        {USERS.accounts.map((a, i) => (
          <li key={a.role} className={cn("rounded-[22px] p-5", i === 0 ? "f-black" : "pane")}>
            <span className="f-black grid size-11 place-items-center rounded-full text-[13px] font-bold">{a.initials}</span>
            <b className="mt-3 block text-[17px]">{a.name}</b><p className="font-semibold">{a.role_label}</p><p className="break-all text-[12.5px]">{a.email}</p>
          </li>
        ))}
      </ul>
      <Card title="Demo borrowers" className="mt-6" aside={<span className="text-[12.5px] text-soft">Not accounts. They test rollouts.</span>}>
        <table className="table"><thead><tr><th>Name</th><th>Id</th><th>Segment</th><th>Rollout group</th></tr></thead>
          <tbody>{USERS.borrowers.map((b) => <tr key={b.id}><td data-label=""><b>{b.name}</b></td><td data-label="Id">{b.id}</td><td data-label="Segment">{b.segment}</td><td data-label="Group"><Chip tone={b.in_rollout ? "strong" : "plain"}>{b.in_rollout ? "In the group" : "Not in the group"}</Chip></td></tr>)}</tbody></table>
      </Card>
    </>
  );
}

export function LiveRules() {
  const s = useStore();
  return (
    <>
      <PageHead title="Live rules" sub="The rule versions deciding cases today." />
      <div className="f-black mb-4 rounded-[22px] px-6 py-4"><b className="text-[18px]">{s.rules.length} rules live</b></div>
      <div className="pane overflow-hidden">
        <table className="table"><thead><tr><th>Name</th><th className="num">Version</th><th>Condition</th></tr></thead>
          <tbody>{s.rules.map((r) => <tr key={r.id}><td data-label=""><b>{r.name}</b></td><td data-label="Version" className="num">{r.live_version}</td><td data-label="Condition"><span>{conditionLines(liveVersion(r).condition).map((l) => <span key={l} className="block">{l}</span>)}</span></td></tr>)}</tbody></table>
      </div>
    </>
  );
}

const PAGE = 40;
export function Audit() {
  const s = useStore();
  const [person, setPerson] = useState("");
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const all = getActivity(s);
  const list = all.filter((a) => (!person || a.by === person) && (!action || a.action === action) && (!from || a.at.slice(0, 10) >= from) && (!to || a.at.slice(0, 10) <= to)).sort((a, b) => b.at.localeCompare(a.at));
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const at = Math.min(page, pages - 1);
  const filter = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { set(e.target.value); setPage(0); };
  return (
    <>
      <PageHead title="Audit record" sub="Every recorded action." />
      <div className="f-grey mb-4 grid gap-3 rounded-[22px] p-4 sm:grid-cols-4">
        <label className="grid gap-1 text-[12.5px] font-semibold">Person<select className="input" value={person} onChange={filter(setPerson)}><option value="">Everyone</option>{USERS.accounts.map((a) => <option key={a.role} value={a.role}>{a.name}</option>)}</select></label>
        <label className="grid gap-1 text-[12.5px] font-semibold">Action<select className="input" value={action} onChange={filter(setAction)}><option value="">Every action</option>{[...new Set(all.map((a) => a.action))].sort().map((a) => <option key={a}>{a}</option>)}</select></label>
        <label className="grid gap-1 text-[12.5px] font-semibold">From<input className="input" type="date" value={from} onChange={filter(setFrom)} /></label>
        <label className="grid gap-1 text-[12.5px] font-semibold">To<input className="input" type="date" value={to} onChange={filter(setTo)} /></label>
      </div>
      <div className="pane overflow-hidden">
        {!list.length ? <Empty title="No record matches these filters" /> : (
          <table className="table"><thead><tr><th>When</th><th>Person</th><th>Action</th><th>Item</th></tr></thead>
            <tbody>{list.slice(at * PAGE, at * PAGE + PAGE).map((a, i) => <tr key={i}><td data-label="When" className="whitespace-nowrap">{dateTime(a.at)}</td><td data-label="Person">{account(a.by).name}</td><td data-label="Action">{a.action}</td><td data-label="Item">{a.ref}</td></tr>)}</tbody></table>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] px-4 py-3">
          <span className="text-soft" aria-live="polite">{list.length} records · page {at + 1} of {pages}</span>
          <span className="flex gap-2"><Button small disabled={at === 0} title={at === 0 ? "These are the newest" : undefined} onClick={() => setPage(at - 1)}>Newer</Button><Button small disabled={at >= pages - 1} title={at >= pages - 1 ? "These are the oldest" : undefined} onClick={() => setPage(at + 1)}>Older</Button></span>
        </div>
      </div>
    </>
  );
}

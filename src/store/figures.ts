/** Every dashboard figure, counted from the current state. Nothing here is a written-down number. */
import type { Leg, Role } from "../data/types";
import { DAYPARTS, day, daypart, monthKey, monthLabel, plural, shortDay, toIso, weekday } from "../lib/format";
import {
  account, changesWithoutDraft, currentSignature, getActivity, getChanges, getPolicies, getRuns, waitingFor,
  type State,
} from "./data";

/** A small red cross beside a figure that means something is wrong or different. */
export type Mark = "bad";
/** The small picture in a tile: a share as a ring, counts as bars, or one dot for each item. */
export type Viz = { kind: "ring"; share: number } | { kind: "bars"; values: number[] } | { kind: "dots"; count: number };
export interface Tile { label: string; value: number | null; text: string; hint: string; to: string; more: string; viz?: Viz; lead?: boolean }
export interface Slice { label: string; value: number; mark?: Mark }
export interface Need { title: string; detail: string; to: string; action: string }
export interface Dashboard {
  tiles: Tile[];
  gauge: { title: string; value: number; total: number; note: string; extra: Slice[] };
  bars: { title: string; unit: string; months: { key: string; label: string; value: number }[] };
  donut: { title: string; unit: string; parts: Slice[] };
  heat: { title: string; grid: number[][] };
  needs: { title: string; empty: string; items: Need[] };
}

export function monthly(entries: { at: string; value: number }[], now = Date.now()) {
  if (!entries.length) return [];
  const by = new Map<string, number>();
  for (const e of entries) by.set(monthKey(e.at), (by.get(monthKey(e.at)) ?? 0) + e.value);
  const keys = [...by.keys()].sort();
  const last = [keys.at(-1)!, monthKey(toIso(now))].sort().at(-1)!;
  const out: { key: string; label: string; value: number }[] = [];
  let [y, m] = keys[0]!.split("-").map(Number) as [number, number];
  for (;;) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    out.push({ key, label: monthLabel(key), value: by.get(key) ?? 0 });
    if (key >= last) return out;
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
}

export function heatGrid(s: State, role: Role) {
  const all = role === "admin" || role === "viewer";
  const grid = DAYPARTS.map(() => Array<number>(7).fill(0));
  for (const a of getActivity(s)) if (all || a.by === role) grid[daypart(a.at)]![weekday(a.at)]! += 1;
  return grid;
}

const count = <T,>(list: T[], test: (x: T) => boolean) => list.filter(test).length;
const tile = (label: string, value: number, to: string, more: string, hint: string, text = String(value)): Tile => ({ label, value, text, hint, to, more });
const ring = (part: number, whole: number): Viz => ({ kind: "ring", share: whole ? part / whole : 0 });
const lead = (t: Tile): Tile => ({ ...t, lead: true });
const bars = (values: number[]): Viz => ({ kind: "bars", values: values.slice(-6) });
const dots = (n: number): Viz => ({ kind: "dots", count: n });
const pictured = (tiles: Tile[], ...viz: Viz[]) => tiles.map((t, i) => ({ ...t, viz: viz[i] }));

function admin(s: State): Omit<Dashboard, "heat"> {
  const policies = getPolicies(s);
  const active = count(policies, (p) => p.state === "active");
  const pending = s.updates.filter((u) => u.state === "pending");
  const open = s.issues.filter((i) => i.status !== "resolved");
  const rolling = s.drafts.filter((d) => d.status === "rollout");
  const ready = s.drafts.filter((d) => d.status === "ready");
  const monitors = s.rollouts.filter((r) => r.percent < 100).flatMap((r) => r.monitors);
  const stage = rolling[0]?.rollout_percent ?? null;
  const versions = s.rules.flatMap((r) => r.versions);
  const statuses: [string, string][] = [["live", "Live"], ["awaiting_signatures", "Awaiting signatures"], ["rollout", "In rollout"], ["replaced", "Replaced"], ["ready", "Signed, ready"], ["draft", "Draft"], ["sent_back", "Sent back"], ["rolled_back", "Rolled back"]];
  return {
    tiles: pictured([
      tile("Active policies", active, "/policies", "Open policies", "Policies that checks can be compared with."),
      lead(tile("Pending rule book updates", pending.length, "/rulebook", "Open rule book", "Updates waiting for Accept or Reject.")),
      tile("Issues not resolved", open.length, "/issues", "Open issues", "Open or acknowledged issues."),
      { ...tile("Rollout stage", stage ?? 0, "/rollout", "Open rollout", "How far the current rollout has gone.", stage === null ? "None" : `${stage}%`), value: stage },
    ],
      bars(policies.map((p) => p.clauses.length)), dots(pending.length), bars((["high", "medium", "low"] as const).map((l) => count(open, (i) => i.severity === l))), ring(stage ?? 0, 100)),
    gauge: {
      title: "Rollout monitors that are green", value: count(monitors, (m) => m.state === "good"), total: monitors.length, note: monitors.length ? "monitors are green" : "No rollout is running",
      extra: [{ label: "Unknown", value: count(monitors, (m) => m.state === "unknown") }, { label: "Bad", value: count(monitors, (m) => m.state === "bad"), mark: "bad" }],
    },
    bars: { title: "Actions per month", unit: "actions", months: monthly(getActivity(s).map((a) => ({ at: a.at, value: 1 }))) },
    donut: { title: "Rule versions by status", unit: "versions", parts: statuses.map(([key, label]) => ({ label, value: count(versions, (v) => v.status === key) })).filter((p) => p.value) },
    needs: {
      title: "Needs you now", empty: "Nothing is waiting for you.",
      items: [
        ...pending.map((u) => ({ title: u.title, detail: "Rule book update", to: "/rulebook", action: "Decide" })),
        ...ready.map((d) => ({ title: d.id, detail: "Signed by all three, ready for rollout", to: "/rollout", action: "Start rollout" })),
        ...rolling.map((d) => ({ title: d.id, detail: `Rollout at ${d.rollout_percent}%`, to: "/rollout", action: "Review" })),
        ...open.filter((i) => i.status === "open").map((i) => ({ title: i.title, detail: `${i.id}, ${i.severity} severity`, to: `/issues?id=${i.id}`, action: "Open" })),
      ],
    },
  };
}

function analyst(s: State, role: Role): Omit<Dashboard, "heat"> {
  const runs = getRuns(s).filter((r) => r.started_by === role);
  const obligations = runs.flatMap((r) => r.obligations);
  const disputed = count(obligations, (o) => o.status === "disputed");
  const sentBack = s.drafts.filter((d) => d.status === "sent_back");
  const agreed = obligations.length - disputed;
  return {
    tiles: pictured([
      tile("My checks", runs.length, "/runs", "Open runs", "Finished checks you started."),
      tile("Obligations found", obligations.length, "/runs", "Open runs", "Across your finished checks."),
      lead(tile("Disputed", disputed, "/runs", "Open runs", "The two readers did not agree.")),
      tile("Drafts sent back to me", sentBack.length, "/drafts", "Open drafts", "Drafts a signer returned with a reason."),
    ],
      bars(runs.map((r) => r.obligations.length)), bars(runs.map((r) => r.counts.differences)), ring(disputed, obligations.length), dots(sentBack.length)),
    gauge: { title: "Both readers agreed", value: agreed, total: obligations.length, note: "obligations agreed", extra: [{ label: "Disputed", value: disputed }] },
    bars: { title: "Obligations found per month", unit: "obligations", months: monthly(runs.map((r) => ({ at: r.started_at!, value: r.obligations.length }))) },
    donut: {
      title: "Results", unit: "obligations",
      parts: ([["different", "Different"], ["same", "Same"], ["gap", "Gaps"], ["no_duty", "Not a duty"]] as const).map(([key, label]) => ({ label, value: count(obligations, (o) => o.result === key) })),
    },
    needs: {
      title: "Needs you now", empty: "Nothing is waiting for you.",
      items: [
        ...sentBack.map((d) => ({ title: d.id, detail: "Sent back to you", to: `/drafts?id=${d.id}`, action: "Answer" })),
        ...(s.liveRun ? [] : [{ title: "Check a new circular", detail: "Run analysis on the sample circular", to: "/analysis", action: "Start" }]),
        ...runs.slice(-2).reverse().map((r) => ({ title: r.title, detail: `${plural(r.counts.differences, "difference")}, ${day(r.finished_at!)}`, to: `/runs/${r.id}`, action: "Open result" })),
      ],
    },
  };
}

function approver(s: State): Omit<Dashboard, "heat"> {
  const changes = getChanges(s);
  const waiting = changes.filter((c) => c.state === "pending");
  const decided = changes.length - waiting.length;
  const noDraft = changesWithoutDraft(s);
  const awaiting = count(s.drafts, (d) => d.status === "awaiting_signatures");
  return {
    tiles: pictured([
      lead(tile("Waiting for my decision", waiting.length, "/decisions", "Open decisions", "Suggested changes not yet decided.")),
      tile("Decided", decided, "/decisions", "Open decisions", "Changes approved or rejected."),
      tile("Approved rule changes without a draft", noDraft.length, "/drafts", "Open drafts", "Approved, but no rule version yet."),
      tile("Drafts awaiting signatures", awaiting, "/drafts", "Open drafts", "Waiting for compliance, risk or IT."),
    ],
      ring(waiting.length, changes.length), ring(decided, changes.length), dots(noDraft.length), ring(awaiting, s.drafts.length)),
    gauge: { title: "Decided out of all changes", value: decided, total: changes.length, note: "changes decided", extra: [{ label: "Waiting", value: waiting.length }] },
    bars: { title: "Decisions per month", unit: "decisions", months: monthly(s.decisions.map((d) => ({ at: d.at, value: 1 }))) },
    donut: { title: "Changes by type", unit: "changes", parts: [{ label: "Rule", value: count(changes, (c) => c.target === "rule") }, { label: "Policy", value: count(changes, (c) => c.target === "policy") }] },
    needs: {
      title: "Needs you now", empty: "Nothing is waiting for you.",
      items: [
        ...waiting.map((c) => ({ title: c.title, detail: c.run_id, to: `/decisions?id=${c.id}`, action: "Decide" })),
        ...noDraft.map((c) => ({ title: c.title, detail: "Approved, needs a draft", to: "/drafts", action: "Create draft" })),
        ...s.drafts.filter((d) => d.status === "draft").map((d) => ({ title: d.id, detail: "Draft not yet submitted", to: `/drafts?id=${d.id}`, action: "Open" })),
      ],
    },
  };
}

function signer(s: State, leg: Leg): Omit<Dashboard, "heat"> {
  const waiting = waitingFor(s, leg);
  const mine = s.signatures.filter((x) => x.leg === leg && x.decision === "approved");
  const noTest = count(waiting, (d) => !d.backtest);
  const signed = count(s.drafts, (d) => currentSignature(s, d.id, leg)?.decision === "approved");
  const oldest = waiting[0]?.created_at;
  return {
    tiles: pictured([
      lead(tile("Waiting for my signature", waiting.length, "/signoff", "Open sign-off", "Versions waiting for your leg.")),
      { ...tile("Oldest waiting since", 0, "/signoff", "Open sign-off", "When the oldest one was created.", oldest ? shortDay(oldest) : "None"), value: null },
      tile("Waiting without a backtest", noTest, "/signoff", "Open sign-off", "No test on past decisions yet."),
      tile("Signed by me", mine.length, "/signed", "Open signed history", "Signatures your role has given."),
    ],
      dots(waiting.length), bars(waiting.map((d) => Math.max(1, Math.round((Date.now() - Date.parse(d.created_at)) / 86_400_000)))), ring(noTest, waiting.length), bars(monthly(mine.map((x) => ({ at: x.at, value: 1 }))).map((m) => m.value))),
    gauge: { title: "Signed out of all versions", value: signed, total: s.drafts.length, note: "versions signed", extra: [{ label: "Waiting", value: waiting.length }] },
    bars: { title: "My signatures per month", unit: "signatures", months: monthly(mine.map((x) => ({ at: x.at, value: 1 }))) },
    donut: { title: "Waiting versions", unit: "waiting", parts: [{ label: "With a backtest", value: waiting.length - noTest }, { label: "Without a backtest", value: noTest }] },
    needs: {
      title: "Needs you now", empty: "Nothing is waiting for your signature.",
      items: waiting.map((d) => ({ title: s.rules.find((r) => r.id === d.rule_id)!.name, detail: `${d.id}, since ${day(d.created_at)}`, to: `/signoff?id=${d.id}`, action: "Review" })),
    },
  };
}

function viewer(s: State): Omit<Dashboard, "heat"> {
  const runs = getRuns(s);
  const versions = s.rules.flatMap((r) => r.versions);
  const obligations = runs.flatMap((r) => r.obligations);
  const same = count(obligations, (o) => o.result === "same");
  const compared = same + count(obligations, (o) => o.result === "different");
  const pages = runs.flatMap((r) => r.pages);
  return {
    tiles: pictured([
      lead(tile("Finished checks", runs.length, "/runs", "Open runs", "Checks that ran to the end.")),
      tile("Live rules", count(versions, (v) => v.status === "live"), "/rules", "Open live rules", "Versions deciding cases today."),
      tile("Rule versions", versions.length, "/rules", "Open live rules", "Every version ever created."),
      tile("Audit records", getActivity(s).length, "/audit", "Open audit record", "Every recorded action."),
    ],
      bars(runs.map((r) => r.counts.differences)), ring(count(versions, (v) => v.status === "live"), versions.length), bars(s.rules.map((r) => r.versions.length)), bars(monthly(getActivity(s).map((a) => ({ at: a.at, value: 1 }))).map((m) => m.value))),
    gauge: { title: "Obligations that match", value: same, total: compared, note: "of those compared", extra: [{ label: "Different", value: compared - same, mark: "bad" }] },
    bars: { title: "Differences found per month", unit: "differences", months: monthly(runs.map((r) => ({ at: r.started_at!, value: r.counts.differences }))) },
    donut: { title: "Pages read", unit: "pages", parts: [{ label: "Read directly", value: count(pages, (p) => p.method === "direct") }, { label: "Read with OCR", value: count(pages, (p) => p.method === "ocr") }] },
    needs: {
      title: "Latest finished checks", empty: "No check has finished yet.",
      items: [...runs].sort((a, b) => b.finished_at!.localeCompare(a.finished_at!)).slice(0, 5).map((r) => ({ title: r.title, detail: `${day(r.finished_at!)}, started by ${account(r.started_by).name}`, to: `/runs/${r.id}`, action: "Open" })),
    },
  };
}

export function dashboard(s: State, role: Role): Dashboard {
  const body = role === "admin" ? admin(s) : role === "analyst" ? analyst(s, role) : role === "approver" ? approver(s) : role === "viewer" ? viewer(s) : signer(s, role);
  return { ...body, heat: { title: role === "admin" || role === "viewer" ? "Everyone's actions by time" : "My actions by time", grid: heatGrid(s, role) } };
}

/**
 * The one data layer. Only this file reads the JSON. Screens call these functions,
 * so the real API can later replace them without changing a screen.
 * Changes live in memory and sessionStorage; the JSON files are never written.
 */
import { useSyncExternalStore } from "react";
import activityJson from "../data/activity.json";
import backtestsJson from "../data/backtests.json";
import decisionsJson from "../data/decisions.json";
import draftsJson from "../data/drafts.json";
import issuesJson from "../data/issues.json";
import policiesJson from "../data/policies.json";
import rolloutsJson from "../data/rollouts.json";
import updatesJson from "../data/rulebook_updates.json";
import rulesJson from "../data/rules.json";
import r1 from "../data/runs/RUN-001.json";
import r2 from "../data/runs/RUN-002.json";
import r3 from "../data/runs/RUN-003.json";
import r4 from "../data/runs/RUN-004.json";
import r5 from "../data/runs/RUN-005.json";
import r6 from "../data/runs/RUN-006.json";
import signaturesJson from "../data/signatures.json";
import usersJson from "../data/users.json";
import type { Activity, Backtest, Change, Decision, Draft, Issue, Leg, Policy, Role, Rollout, Rule, RulebookUpdate, RuleVersion, Run, Signature, Users } from "../data/types";
import { toIso } from "../lib/format";
import { endOf, isDone, positionAt, setPaused, setSpeed, skipToEnd, startClock, type Clock } from "./player";

export const RUNS = [r1, r2, r3, r4, r5, r6] as unknown as Run[];
export const POLICIES = policiesJson as unknown as Policy[];
export const USERS = usersJson as unknown as Users;
const BACKTESTS = backtestsJson as unknown as (Backtest & { rule_id: string })[];
export const LIVE_RUN = RUNS.find((r) => r.playable_live) as Run;
export const SAMPLE_POLICY = POLICIES.find((p) => p.is_upload_sample) as Policy;
export const LEGS: Leg[] = ["compliance", "risk", "it"];
const OPEN_STATUSES: RuleVersion["status"][] = ["draft", "sent_back", "awaiting_signatures", "ready", "rollout"];
const BACKTEST_MS = 2000;

export interface DraftState extends Draft { changes: string[]; answer?: string }
export interface SignatureState extends Signature { stale?: boolean }
export type UpdateState = Omit<RulebookUpdate, "state"> & { state: "pending" | "accepted" | "rejected" };
export type PolicyStatus = "active" | "withdrawn" | "deleted";

export interface State {
  role: Role | null;
  upload: { at: string | null; by: Role } | null;
  policyStatus: Record<string, PolicyStatus>;
  liveRun: { startedBy: Role; startedAt: string; finishedAt: string | null } | null;
  clocks: Record<string, Clock>;
  decisions: Decision[];
  drafts: DraftState[];
  signatures: SignatureState[];
  rules: Rule[];
  rollouts: Rollout[];
  issues: Issue[];
  updates: UpdateState[];
  added: Activity[];
  readCount: number;
}
export interface Toast { id: number; kind: "ok" | "fail"; title: string; item: string; retry?: () => void }

const copy = <T,>(v: unknown) => JSON.parse(JSON.stringify(v)) as T;

export function initialState(role: Role | null = null): State {
  return {
    role, upload: null, policyStatus: {}, liveRun: null, clocks: {},
    decisions: copy<Decision[]>(decisionsJson),
    drafts: copy<Draft[]>(draftsJson).map((d) => ({ ...d, changes: [d.from_change] })),
    signatures: copy<Signature[]>(signaturesJson),
    rules: copy<Rule[]>(rulesJson),
    rollouts: copy<Rollout[]>(rolloutsJson),
    issues: copy<Issue[]>(issuesJson),
    updates: copy<UpdateState[]>(updatesJson),
    added: [], readCount: 0,
  };
}

/* ── store ─────────────────────────────────────────────────────────────── */
const KEY = "vincara-demo-v1";
const storage = typeof sessionStorage === "undefined" ? null : sessionStorage;
function load(): State {
  try {
    const raw = storage?.getItem(KEY);
    if (raw) return JSON.parse(raw) as State;
  } catch { /* a damaged entry starts the demo afresh */ }
  return initialState();
}
let state: State = load();
let toasts: Toast[] = [];
let toastSeq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };

function set(change: (s: State) => void) {
  const next = copy<State>(state);
  change(next);
  state = next;
  try { storage?.setItem(KEY, JSON.stringify(state)); } catch { /* memory still holds the state */ }
  emit();
}
export const getState = () => state;
export const useStore = () => useSyncExternalStore(subscribe, getState, getState);
export const useToasts = () => useSyncExternalStore(subscribe, () => toasts, () => toasts);

export function toast(title: string, item: string, kind: Toast["kind"] = "ok", retry?: () => void) {
  toasts = [...toasts, { id: ++toastSeq, kind, title, item, retry }].slice(-3);
  emit();
}
export function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

const log = (s: State, action: string, ref: string, now = Date.now()) => {
  if (s.role) s.added.push({ at: toIso(now), by: s.role, action, ref });
};
/** Refuses an action the signed-in role may not take, and says so. */
function allowed(roles: Role[], what: string): boolean {
  if (state.role && roles.includes(state.role)) return true;
  toast("Not allowed for this role", what, "fail");
  return false;
}

/* ── reading ───────────────────────────────────────────────────────────── */
export const account = (role: Role) => USERS.accounts.find((a) => a.role === role)!;
export const getActivity = (s: State): Activity[] => [...(activityJson as unknown as Activity[]), ...s.added];

/** A run as it stands now: the live one gets its dates and starter only once played. */
export function getRun(s: State, id: string): Run | undefined {
  const run = RUNS.find((r) => r.id === id);
  if (!run?.playable_live) return run;
  return s.liveRun ? { ...run, started_by: s.liveRun.startedBy, started_at: s.liveRun.startedAt, finished_at: s.liveRun.finishedAt } : run;
}
export const isFinished = (s: State, run: Run) => !run.playable_live || !!s.liveRun?.finishedAt;
/** Finished checks. The live sample is counted only after it has played. */
export const getRuns = (s: State): Run[] => RUNS.filter((r) => isFinished(s, r)).map((r) => getRun(s, r.id)!);
export const runningRun = (s: State): Run | null => (s.liveRun && !s.liveRun.finishedAt ? getRun(s, LIVE_RUN.id)! : null);
export const runOfChange = (id: string) => RUNS.find((r) => r.changes.some((c) => c.id === id))!;

export interface ChangeState extends Change { decision: Decision | null }
export const getChange = (s: State, id: string): ChangeState => {
  const change = runOfChange(id).changes.find((c) => c.id === id)!;
  const decision = s.decisions.find((d) => d.change_id === id) ?? null;
  return { ...change, state: decision?.decision ?? "pending", decision };
};
export const getChanges = (s: State) => getRuns(s).flatMap((r) => r.changes.map((c) => getChange(s, c.id)));
export const draftOfChange = (s: State, id: string) => s.drafts.find((d) => d.changes.includes(id));
export const openDraftOf = (s: State, ruleId: string) => s.drafts.find((d) => d.rule_id === ruleId && OPEN_STATUSES.includes(d.status));
export const changesWithoutDraft = (s: State) => getChanges(s).filter((c) => c.state === "approved" && c.target === "rule" && !draftOfChange(s, c.id));
export const rule = (s: State, id: string) => s.rules.find((r) => r.id === id)!;
export const liveVersion = (r: Rule) => r.versions.find((v) => v.version === r.live_version)!;
export const currentSignature = (s: State, draftId: string, leg: Leg) => s.signatures.find((x) => x.draft_id === draftId && x.leg === leg && !x.stale);
export const waitingFor = (s: State, leg: Leg) =>
  s.drafts.filter((d) => d.status === "awaiting_signatures" && !currentSignature(s, d.id, leg)).sort((a, b) => a.created_at.localeCompare(b.created_at));

export function policyState(s: State, p: Policy): PolicyStatus | "not_uploaded" {
  const override = s.policyStatus[p.id];
  if (override) return override;
  return p.is_upload_sample && !s.upload?.at ? "not_uploaded" : "active";
}
export interface PolicyView extends Policy { state: PolicyStatus }
export const getPolicies = (s: State): PolicyView[] =>
  POLICIES.flatMap((p) => {
    const st = policyState(s, p);
    if (st === "not_uploaded" || st === "deleted") return [];
    return [{ ...p, state: st, uploaded_at: p.is_upload_sample ? s.upload!.at : p.uploaded_at, uploaded_by: p.is_upload_sample ? s.upload!.by : p.uploaded_by }];
  });
export const runsUsing = (s: State, policyId: string) => getRuns(s).filter((r) => r.policy_id === policyId);
export const rolloutOf = (s: State, draftId: string) => s.rollouts.find((r) => r.draft_id === draftId);

/* ── session ───────────────────────────────────────────────────────────── */
export const signIn = (role: Role) => set((s) => { s.role = role; });
export const signOut = () => set((s) => { s.role = null; });
export const accountByEmail = (email: string) => USERS.accounts.find((a) => a.email.toLowerCase() === email.trim().toLowerCase());
export function resetDemo() {
  const role = state.role;
  toasts = [];
  set((s) => Object.assign(s, initialState(role)));
  toast("Demo reset", "Everything is back to the start");
}
export const markNotificationsRead = () => set((s) => { s.readCount = s.added.length; });

/* ── playing ───────────────────────────────────────────────────────────── */
export const POLICY_KEY = `policy:${SAMPLE_POLICY.id}`;
export const backtestKey = (draftId: string) => `backtest:${draftId}`;

export function uploadPolicy() {
  if (!allowed(["admin", "analyst"], "Upload a policy")) return;
  set((s) => {
    if (s.upload?.at || s.clocks[POLICY_KEY]) return;
    delete s.policyStatus[SAMPLE_POLICY.id];
    s.upload = { at: null, by: s.role! };
    s.clocks[POLICY_KEY] = startClock(endOf(SAMPLE_POLICY.upload_events!), Date.now());
  });
}
/** Starts the live run. Returns false if it has already been started. */
export function playRun() {
  if (!allowed(["analyst"], "Run analysis") || state.liveRun) return false;
  set((s) => {
    s.liveRun = { startedBy: s.role!, startedAt: toIso(Date.now()), finishedAt: null };
    s.clocks[LIVE_RUN.id] = startClock(endOf(LIVE_RUN.events), Date.now());
    log(s, "started a check", LIVE_RUN.id);
  });
  toast("Analysis started", LIVE_RUN.circular_id);
  return true;
}
/** A replay plays a finished run's events again and changes no data. */
export const replayRun = (id: string) => set((s) => { s.clocks[id] = startClock(endOf(getRun(s, id)!.events), Date.now()); });
export const pauseClock = (key: string, paused: boolean) => set((s) => { const c = s.clocks[key]; if (c) s.clocks[key] = setPaused(c, paused, Date.now()); });
export const speedClock = (key: string, speed: number) => set((s) => { const c = s.clocks[key]; if (c) s.clocks[key] = setSpeed(c, speed, Date.now()); });
export const skipClock = (key: string) => { set((s) => { const c = s.clocks[key]; if (c) s.clocks[key] = skipToEnd(c, Date.now()); }); tick(); };

/** Applies what a finished clock stands for. Called a few times a second while something plays. */
export function tick(now = Date.now()) {
  for (const [key, clock] of Object.entries(state.clocks)) {
    if (!isDone(clock, now)) continue;
    if (key === POLICY_KEY && state.upload && !state.upload.at) {
      set((s) => {
        s.upload!.at = toIso(now);
        delete s.clocks[key];
        s.added.push({ at: toIso(now), by: s.upload!.by, action: "uploaded a policy", ref: SAMPLE_POLICY.id });
      });
      toast("Policy uploaded", SAMPLE_POLICY.name);
    } else if (key === LIVE_RUN.id && state.liveRun && !state.liveRun.finishedAt) {
      set((s) => { s.liveRun!.finishedAt = toIso(now); delete s.clocks[key]; });
      toast("Analysis complete", `${LIVE_RUN.circular_id}: ${LIVE_RUN.counts.changes} changes sent to the approver`);
    } else if (key.startsWith("backtest:")) {
      const id = key.slice("backtest:".length);
      set((s) => {
        delete s.clocks[key];
        const draft = s.drafts.find((d) => d.id === id);
        const found = draft && BACKTESTS.find((b) => b.rule_id === draft.rule_id);
        if (draft && found) draft.backtest = { past_decisions: found.past_decisions, would_change: found.would_change, errors: found.errors };
        log(s, "ran a backtest", id);
      });
      toast("Backtest finished", id);
    } else {
      set((s) => { delete s.clocks[key]; });
    }
  }
}
export const clockPosition = (key: string, now: number) => { const c = state.clocks[key]; return c ? positionAt(c, now) : null; };

/* ── actions ───────────────────────────────────────────────────────────── */
export function decideChange(id: string, decision: "approved" | "rejected", note: string) {
  if (!allowed(["approver"], "Decide a change")) return;
  if (runOfChange(id) && getRun(state, runOfChange(id).id)!.started_by === state.role) return toast("You started this check", "Another person must decide its changes", "fail");
  if (state.decisions.some((d) => d.change_id === id)) return;
  set((s) => {
    s.decisions.push({ change_id: id, decision, by: s.role!, at: toIso(Date.now()), note });
    log(s, `${decision} a change`, id);
  });
  toast(decision === "approved" ? "Change approved" : "Change rejected", getChange(state, id).title);
}

const version = (s: State, d: DraftState) => rule(s, d.rule_id).versions.find((v) => v.version === d.version)!;
function setStatus(s: State, d: DraftState, status: RuleVersion["status"]) {
  d.status = status;
  version(s, d).status = status;
}
function newDraft(s: State, ruleId: string, condition: string, changeId: string): DraftState {
  const r = rule(s, ruleId);
  const v = Math.max(...r.versions.map((x) => x.version)) + 1;
  const at = toIso(Date.now());
  r.versions.push({ version: v, status: "draft", condition, from_change: changeId, created_at: at });
  const draft: DraftState = { id: `${ruleId}:v${v}`, rule_id: ruleId, version: v, status: "draft", condition, from_change: changeId, created_at: at, created_by: s.role!, backtest: null, rollout_percent: null, changes: [changeId] };
  s.drafts.push(draft);
  return draft;
}
export function createDraft(changeId: string): string | undefined {
  if (!allowed(["approver"], "Create a draft")) return;
  const change = getChange(state, changeId);
  if (change.state !== "approved" || change.target !== "rule" || draftOfChange(state, changeId)) return draftOfChange(state, changeId)?.id;
  const open = openDraftOf(state, change.target_id);
  let id = open?.id;
  set((s) => {
    if (open) {
      const d = s.drafts.find((x) => x.id === open.id)!;
      d.changes.push(changeId);
      if (change.proposed_condition && change.proposed_condition !== d.condition) {
        d.condition = version(s, d).condition = change.proposed_condition;
        d.backtest = null;
        s.signatures.forEach((x) => { if (x.draft_id === d.id) x.stale = true; });
        setStatus(s, d, "draft");
      }
    } else id = newDraft(s, change.target_id, change.proposed_condition!, changeId).id;
    log(s, "created a rule draft", id!);
  });
  toast(open ? "Change added to the open draft" : "Draft created", id!);
  return id;
}
export function runBacktest(draftId: string) {
  if (!allowed(["approver"], "Run a backtest") || state.clocks[backtestKey(draftId)]) return;
  const draft = state.drafts.find((d) => d.id === draftId)!;
  if (!BACKTESTS.some((b) => b.rule_id === draft.rule_id)) return toast("No backtest figures for this rule", draftId, "fail");
  set((s) => { s.clocks[backtestKey(draftId)] = startClock(BACKTEST_MS, Date.now()); });
}
export function submitDraft(draftId: string, answer?: string) {
  if (!allowed(["approver", "analyst"], "Submit a draft")) return;
  set((s) => {
    const d = s.drafts.find((x) => x.id === draftId)!;
    s.signatures.forEach((x) => { if (x.draft_id === draftId) x.stale = true; });
    d.answer = answer;
    setStatus(s, d, "awaiting_signatures");
    log(s, "submitted a rule draft", draftId);
  });
  toast(answer ? "Draft sent again" : "Draft submitted", `${draftId} now waits for compliance, risk and IT`);
}
export function signDraft(draftId: string, decision: "approved" | "rejected", reason: string) {
  if (!allowed(LEGS, "Sign a draft")) return;
  const leg = state.role as Leg;
  if (currentSignature(state, draftId, leg)) return;
  set((s) => {
    const d = s.drafts.find((x) => x.id === draftId)!;
    s.signatures.push({ draft_id: draftId, leg, decision, by: leg, at: toIso(Date.now()), reason });
    if (decision === "rejected") setStatus(s, d, "sent_back");
    else if (LEGS.every((l) => currentSignature(s, draftId, l)?.decision === "approved")) setStatus(s, d, "ready");
    log(s, decision === "approved" ? "signed a rule draft" : "sent back a rule draft", draftId);
  });
  toast(decision === "approved" ? "Draft signed" : "Draft sent back", draftId);
}
export const canAdvance = (d: DraftState) => d.status === "ready" || d.status === "rollout";
export const canRollBack = (s: State, d: DraftState) => d.status === "rollout" || (d.status === "live" && rule(s, d.rule_id).live_version === d.version && rule(s, d.rule_id).versions.some((v) => v.version < d.version && v.status === "replaced"));

export function advanceRollout(draftId: string) {
  if (!allowed(["admin"], "Move a rollout")) return;
  let percent = 0;
  set((s) => {
    const d = s.drafts.find((x) => x.id === draftId)!;
    if (!canAdvance(d)) return;
    let ro = rolloutOf(s, draftId);
    if (!ro) {
      const names = s.rollouts[0]?.monitors.map((m) => m.name) ?? [];
      ro = { draft_id: draftId, percent: 0, steps: [...(s.rollouts[0]?.steps ?? [])], started_at: toIso(Date.now()), monitors: names.map((name) => ({ name, state: "unknown", note: "No data has arrived yet" })) };
      s.rollouts.push(ro);
    }
    percent = ro.steps.find((p) => p > (d.status === "ready" ? 0 : ro!.percent)) ?? 100;
    ro.percent = d.rollout_percent = percent;
    if (percent < 100) setStatus(s, d, "rollout");
    else {
      const r = rule(s, d.rule_id);
      liveVersion(r).status = "replaced";
      r.live_version = d.version;
      setStatus(s, d, "live");
    }
    log(s, "advanced a rollout", draftId);
  });
  if (percent) toast(percent === 100 ? "Version is live" : `Rollout at ${percent}%`, draftId);
}
export function rollBack(draftId: string) {
  if (!allowed(["admin"], "Roll back")) return;
  set((s) => {
    const d = s.drafts.find((x) => x.id === draftId)!;
    const r = rule(s, d.rule_id);
    if (r.live_version === d.version) {
      const earlier = [...r.versions].reverse().find((v) => v.version < d.version && v.status === "replaced")!;
      earlier.status = "live";
      r.live_version = earlier.version;
    }
    setStatus(s, d, "rolled_back");
    d.rollout_percent = null;
    s.rollouts = s.rollouts.filter((x) => x.draft_id !== draftId);
    log(s, "rolled back a rule", draftId);
  });
  const r = rule(state, state.drafts.find((d) => d.id === draftId)!.rule_id);
  toast("Rolled back", `${r.name}: version ${r.live_version} is live`);
}
/** Accepting creates the next draft. With one already open it returns that draft instead. */
export function decideUpdate(id: string, accept: boolean): { draftId: string; already: boolean } | undefined {
  if (!allowed(["admin"], "Decide a rule book update")) return;
  const u = state.updates.find((x) => x.id === id)!;
  const open = accept ? openDraftOf(state, u.rule_id) : undefined;
  if (open) { toast("A draft is already open for this rule", open.id); return { draftId: open.id, already: true }; }
  let draftId = "";
  set((s) => {
    s.updates.find((x) => x.id === id)!.state = accept ? "accepted" : "rejected";
    if (accept) draftId = newDraft(s, u.rule_id, u.after, u.from_change).id;
    log(s, `${accept ? "accepted" : "rejected"} a rule book update`, accept ? draftId : u.rule_id);
  });
  toast(accept ? "Update accepted, draft created" : "Update rejected", accept ? draftId : u.title);
  return { draftId, already: false };
}
export function reportIssue(input: Pick<Issue, "severity" | "rule_id" | "title" | "detail">) {
  if (!allowed(["admin"], "Report an issue")) return;
  let id = "";
  set((s) => {
    id = `ISS-${Math.max(100, ...s.issues.map((i) => Number(i.id.split("-")[1]))) + 1}`;
    s.issues.push({ ...input, id, status: "open", reported_by: s.role!, reported_at: toIso(Date.now()) });
    log(s, "reported an issue", id);
  });
  toast("Issue reported", `${id}: ${input.title}`);
  return id;
}
export function actOnIssue(id: string, status: Issue["status"]) {
  if (!allowed(["admin"], "Act on an issue")) return;
  const verb = status === "open" ? "reopened" : status;
  set((s) => { s.issues.find((i) => i.id === id)!.status = status; log(s, `${verb} an issue`, id); });
  toast(`Issue ${verb}`, id);
}
export function setPolicy(id: string, next: "withdrawn" | "deleted") {
  if (!allowed(["admin"], "Change a policy")) return;
  const p = POLICIES.find((x) => x.id === id)!;
  if (next === "deleted" && runsUsing(state, id).length) return toast("This policy was used by a check", p.name, "fail");
  set((s) => {
    s.policyStatus[id] = next;
    if (next === "deleted" && p.is_upload_sample) { s.upload = null; delete s.policyStatus[id]; }
    log(s, next === "withdrawn" ? "withdrew a policy" : "deleted a policy", id);
  });
  toast(next === "withdrawn" ? "Policy withdrawn" : "Policy deleted", p.name);
}

import { beforeEach, describe, expect, it } from "vitest";
import type { Role } from "../../src/data/types";
import {
  advanceRollout, createDraft, decideChange, getChanges, getPolicies, getRuns, getState, LIVE_RUN, playRun, resetDemo, rollBack, rule,
  runBacktest, signDraft, signIn, submitDraft, tick, uploadPolicy,
} from "../../src/store/data";
import { dashboard } from "../../src/store/figures";

const view = (role: Role) => dashboard(getState(), role);
const tiles = (role: Role) => view(role).tiles.map((t) => t.text);
const months = (role: Role) => view(role).bars.months.map((m) => `${m.label} ${m.value}`);
const parts = (role: Role) => view(role).donut.parts.map((p) => p.value);
const gauge = (role: Role) => [view(role).gauge.value, view(role).gauge.total];
const later = () => Date.now() + 10 * 60_000;
const as = (role: Role) => signIn(role);

beforeEach(() => { as("admin"); resetDemo(); });

describe("figures before anyone does anything", () => {
  it("admin", () => {
    expect(tiles("admin")).toEqual(["5", "1", "2", "25%"]);
    expect(gauge("admin")).toEqual([3, 4]);
    expect(months("admin")).toEqual(["Jun 3", "Jul 33", "Aug 26", "Sep 42", "Oct 24", "Nov 20", "Dec 43"]);
    expect(view("admin").donut.parts.map((p) => `${p.label} ${p.value}`)).toEqual(["Live 22", "Awaiting signatures 4", "In rollout 1", "Replaced 1"]);
  });
  it("analyst", () => {
    expect(tiles("analyst")).toEqual(["5", "30", "5", "0"]);
    expect(gauge("analyst")).toEqual([25, 30]);
    expect(months("analyst")).toEqual(["Jul 6", "Aug 5", "Sep 7", "Oct 8", "Nov 0", "Dec 4"]);
    expect(parts("analyst")).toEqual([12, 12, 4, 2]);
  });
  it("approver", () => {
    expect(tiles("approver")).toEqual(["3", "13", "2", "4"]);
    expect(gauge("approver")).toEqual([13, 16]);
    expect(months("approver").slice(0, 5)).toEqual(["Jul 4", "Aug 3", "Sep 5", "Oct 0", "Nov 1"]);
    expect(parts("approver")).toEqual([10, 6]);
  });
  it.each([
    ["compliance", ["2", "24 Sep", "1", "4"], [4, 6], [1, 1]],
    ["risk", ["3", "26 Aug", "1", "3"], [3, 6], [2, 1]],
    ["it", ["4", "26 Aug", "1", "2"], [2, 6], [3, 1]],
  ] as const)("%s", (role, t, g, d) => {
    expect(tiles(role)).toEqual(t);
    expect(gauge(role)).toEqual(g);
    expect(parts(role)).toEqual(d);
  });
  it("viewer", () => {
    expect(tiles("viewer")).toEqual(["5", "22", "28", "191"]);
    expect(gauge("viewer")).toEqual([12, 24]);
    expect(months("viewer")).toEqual(["Jul 6", "Aug 5", "Sep 6", "Oct 6", "Nov 0", "Dec 0"]);
    expect(parts("viewer")).toEqual([16, 9]);
  });
});

describe("figures change with what is done", () => {
  it("counts the live run only after it has played", () => {
    as("analyst"); playRun();
    expect(getRuns(getState())).toHaveLength(5);
    tick(later());
    expect(tiles("analyst")).toEqual(["6", "37", "7", "0"]);
    expect(tiles("approver")[0]).toBe("9");
  });
  it("counts the uploaded policy only after it has played", () => {
    as("admin"); uploadPolicy();
    expect(getPolicies(getState())).toHaveLength(5);
    tick(later());
    expect(tiles("admin")[0]).toBe("6");
  });
  it("carries a change to live and back", () => {
    as("analyst"); playRun(); tick(later());
    as("approver"); decideChange("RUN-006-C1", "approved", "ok");
    const id = createDraft("RUN-006-C1")!;
    runBacktest(id); tick(later());
    expect(getState().drafts.find((d) => d.id === id)!.backtest).toEqual({ past_decisions: 3100, would_change: 274, errors: 0 });
    submitDraft(id);
    for (const leg of ["compliance", "risk", "it"] as const) { as(leg); signDraft(id, "approved", "fine"); }
    expect(getState().drafts.find((d) => d.id === id)!.status).toBe("ready");
    as("admin");
    for (let i = 0; i < 4; i++) advanceRollout(id);
    expect(rule(getState(), "RULE-PAY-ATM").live_version).toBe(2);
    rollBack(id);
    expect(rule(getState(), "RULE-PAY-ATM").live_version).toBe(1);
  });
  it("puts a second change to the same rule in the same draft", () => {
    as("analyst"); playRun(); tick(later());
    as("approver");
    decideChange("RUN-006-C3", "approved", ""); decideChange("RUN-006-C5", "approved", "");
    const a = createDraft("RUN-006-C3"), b = createDraft("RUN-006-C5");
    expect(a).toBe(b);
    expect(getState().drafts.find((d) => d.id === a)!.changes).toEqual(["RUN-006-C3", "RUN-006-C5"]);
  });
  it("sends a draft back and needs all three to sign afresh", () => {
    as("compliance"); signDraft("RULE-KYC-MEDIUM:v2", "approved", "yes");
    as("risk"); signDraft("RULE-KYC-MEDIUM:v2", "rejected", "too wide");
    expect(tiles("analyst")[3]).toBe("1");
    as("analyst"); submitDraft("RULE-KYC-MEDIUM:v2", "explained");
    expect(tiles("compliance")[0]).toBe("2");
  });
  it("refuses what a role may not do", () => {
    as("viewer");
    decideChange("RUN-004-C1", "approved", "");
    signDraft("RULE-KYC-MEDIUM:v2", "approved", "x");
    rollBack("RULE-MSE-PREPAY:v2");
    expect(getChanges(getState()).filter((c) => c.state === "pending")).toHaveLength(3);
    expect(getState().signatures).toHaveLength(9);
    expect(getState().rollouts).toHaveLength(1);
    expect(getState().liveRun).toBeNull();
    expect(LIVE_RUN.id).toBe("RUN-006");
  });
});

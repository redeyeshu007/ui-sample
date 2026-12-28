/** The agreed page plan. Tabs, the phone sheet and the access check all read this one list. */
import type { Role } from "../data/types";

export const PAGES = {
  dashboard: { path: "/dashboard", label: "Dashboard" },
  policies: { path: "/policies", label: "Policies" },
  rulebook: { path: "/rulebook", label: "Rule book" },
  rollout: { path: "/rollout", label: "Rollout" },
  issues: { path: "/issues", label: "Issues" },
  users: { path: "/users", label: "Users" },
  analysis: { path: "/analysis", label: "New analysis" },
  runs: { path: "/runs", label: "Runs" },
  drafts: { path: "/drafts", label: "Drafts" },
  decisions: { path: "/decisions", label: "Decisions" },
  signoff: { path: "/signoff", label: "Sign-off" },
  signed: { path: "/signed", label: "Signed history" },
  rules: { path: "/rules", label: "Live rules" },
  audit: { path: "/audit", label: "Audit record" },
} as const;
export type PageKey = keyof typeof PAGES;

const SIGNER: PageKey[] = ["dashboard", "signoff", "signed", "runs"];
export const ROLE_PAGES: Record<Role, PageKey[]> = {
  admin: ["dashboard", "policies", "rulebook", "rollout", "issues", "users", "runs"],
  analyst: ["dashboard", "analysis", "runs", "drafts"],
  approver: ["dashboard", "decisions", "drafts", "runs"],
  compliance: SIGNER,
  risk: SIGNER,
  it: SIGNER,
  viewer: ["dashboard", "runs", "rules", "audit"],
};
export function canOpen(role: Role, path: string) {
  const first = path.split("/")[1] ?? "";
  // A policy's own page also opens for the analyst, who can load the sample from New analysis.
  if (first === "policies" && path.split("/").length > 2) return role === "admin" || role === "analyst";
  const key = (Object.keys(PAGES) as PageKey[]).find((k) => PAGES[k].path === `/${first}`);
  return !key || ROLE_PAGES[role].includes(key);
}

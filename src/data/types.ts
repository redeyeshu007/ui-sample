// Shape of the demo data. All of it is made up for demonstration.
export type Role = 'admin' | 'analyst' | 'approver' | 'compliance' | 'risk' | 'it' | 'viewer';
export type Leg = 'compliance' | 'risk' | 'it';
export type PairKey = 'circular_policy' | 'circular_rule' | 'policy_rule';
export type PairResult = 'same' | 'different' | 'not_compared';
/** no_duty: the circular gives a choice, so nothing is compared. gap: no policy clause and no live rule. */
export type ObligationResult = 'same' | 'different' | 'gap' | 'no_duty';
export type StageKey = 'read' | 'readers' | 'checks' | 'argument' | 'compare' | 'changes' | 'done' | 'policy';
export type AgentKey = 'reader' | 'A1' | 'A2' | 'C' | 'A3' | 'A4' | 'A5' | 'C5' | 'A6' | 'C6';

export interface DemoEvent {
  seq: number;
  /** Milliseconds from the start of the run. */
  at_ms: number;
  stage: StageKey;
  agent: AgentKey | null;
  kind: string;
  status: 'started' | 'progress' | 'done' | 'info' | 'warning' | 'skipped';
  message: string;
  detail: {
    page?: number; paragraph?: number; method?: 'direct' | 'ocr'; confidence?: number | null; total?: number;
    clauses?: number; pages?: number; clause?: string; obligation?: string; change?: string; count?: number;
    pair?: PairKey; result?: PairResult; agreed?: number; disputed?: number; changes?: number; gaps?: number;
  };
}
export interface PageData { page: number; method: 'direct' | 'ocr'; confidence: number | null; image: string; text: string }
/** Fractions of the page width and height, measured from the top left. */
export interface Box { x: number; y: number; w: number; h: number }
export interface Debate { advocate: string; challenger: string; ruling: 'applies' | 'does_not_apply'; confidence: number; reason: string }
export interface Obligation {
  id: string; title: string; requirement: string; clause: string; page: number; quote: string;
  /** Position of the quote in the text of its page. */
  char_start: number; char_end: number; quote_boxes: Box[];
  status: 'agreed' | 'disputed'; result: ObligationResult;
  values: { circular: string | null; policy: string | null; rule: string | null };
  policy_clause_id: string | null; rule_id: string | null; rule_version: number | null;
  comparisons: Record<PairKey, { result: PairResult; reason: string | null }>;
  readers: { extractor: 'duty' | 'not_a_duty'; verifier: 'duty' | 'not_a_duty' };
  debate: Debate | null; change_ids: string[];
}
export interface Change {
  id: string; run_id: string; obligation_id: string; target: 'policy' | 'rule'; target_id: string; title: string;
  before: string | null; after: string | null; reason: string; proposed_condition: string | null;
  state: 'pending' | 'approved' | 'rejected';
}
export interface Run {
  id: string; circular_id: string; title: string; issued_on: string; about: string;
  /** true for the one run that is played live. It has no dates until it is played. */
  playable_live: boolean; status: 'succeeded'; started_by: Role; started_at: string | null; finished_at: string | null;
  duration_s: number; page_count: number; ocr_pages: number; pdf: string; pdf_bytes: number; policy_id: string; policy_version: number;
  pages: PageData[]; clauses: { number: string; heading: string; text: string; page: number }[];
  obligations: Obligation[]; gaps: { obligation_id: string; title: string; requirement: string; reason: string }[]; changes: Change[];
  counts: {
    obligations: number; agreed: number; disputed: number; same: number; different: number; gaps: number; no_duty: number;
    differences: number; changes: number; pairs: Record<PairKey, { same: number; different: number; not_compared: number }>;
  };
  events: DemoEvent[];
}
export interface PolicyClause { id: string; number: string; heading: string; text: string; page: number }
export interface Policy {
  id: string; name: string; version: number; status: 'active'; pages: number; ocr_pages: number;
  uploaded_at: string | null; uploaded_by: Role | null; is_upload_sample: boolean; clauses: PolicyClause[];
  /** Only on the sample policy that is uploaded live. */
  pdf?: string; pdf_bytes?: number; page_details?: PageData[]; upload_events?: DemoEvent[];
}
export interface RuleVersion { version: number; status: 'live' | 'replaced' | 'rollout' | 'awaiting_signatures' | 'draft' | 'ready' | 'sent_back' | 'rolled_back'; condition: string; from_change: string | null; created_at: string }
export interface Rule { id: string; name: string; live_version: number; versions: RuleVersion[] }
export interface Backtest { past_decisions: number; would_change: number; errors: number }
export interface Draft { id: string; rule_id: string; version: number; status: RuleVersion['status']; condition: string; from_change: string; created_at: string; created_by: Role; backtest: Backtest | null; rollout_percent: number | null }
export interface Decision { change_id: string; decision: 'approved' | 'rejected'; by: Role; at: string; note: string }
export interface Signature { draft_id: string; leg: Leg; decision: 'approved' | 'rejected'; by: Role; at: string; reason: string }
export interface Rollout { draft_id: string; percent: number; steps: number[]; started_at: string; monitors: { name: string; state: 'good' | 'bad' | 'unknown'; note: string }[] }
export interface Issue { id: string; severity: 'low' | 'medium' | 'high'; status: 'open' | 'acknowledged' | 'resolved'; rule_id: string; title: string; detail: string; reported_by: Role; reported_at: string }
export interface RulebookUpdate { id: string; rule_id: string; title: string; before: string; after: string; state: 'pending'; from_change: string; created_at: string }
export interface Users { accounts: { role: Role; name: string; role_label: string; email: string; initials: string }[]; borrowers: { id: string; name: string; segment: string; in_rollout: boolean }[] }
export interface Activity { at: string; by: Role; action: string; ref: string }

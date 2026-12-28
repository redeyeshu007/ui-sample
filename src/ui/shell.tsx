/**
 * The frame every role shares. Dock, top bar and panels are adapted from kk's supplied dashboard design. Original credit:
 * Corbel — Sales Analytics Dashboard, a free piece by Code and Chill.
 * Full Corbel app, every page: https://codeandchill.store/templates/corbel?utm_source=21st&utm_medium=code
 */
import { Activity as Pulse, Bell, ChevronDown, LayoutGrid, LogOut, PanelsTopLeft, RotateCcw, Search, UserRound } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate, useNavigationType } from "react-router";
import type { Role } from "../data/types";
import { clockText, dateTime } from "../lib/format";
import {
  account, getActivity, getPolicies, getRun, getRuns, isFinished, liveVersion, markNotificationsRead, resetDemo, runningRun,
  signIn, signOut, SAMPLE_POLICY, USERS, useStore, type State,
} from "../store/data";
import { PAGES, ROLE_PAGES, type PageKey } from "../store/nav";
import { eventsUpTo, positionAt } from "../store/player";
import { Button, EXPO, Logo, PillTabs, type TabItem } from "./base";
import { STAGES, useNow } from "./live";
import { Confirm, press, type Ask } from "./overlay";
import { EmptyState, FailedState, Skeleton } from "./states";
import { cn } from "@/lib/utils";

export const Mark = ({ small }: { small?: boolean }) => (
  <span className="inline-flex items-center gap-2.5">
    <span className={cn("grid flex-none place-items-center rounded-[13px] bg-[var(--ink)]", small ? "size-9" : "size-10")}>
      <Logo className="size-5" fill="var(--on-ink)" />
    </span>
    <b className="whitespace-nowrap text-[17px] font-bold tracking-[-0.02em] max-sm:text-[15px]">VINCARA OS</b>
  </span>
);
export const DemoLabel = () => <span className="whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] font-semibold text-quiet shadow-[inset_0_0_0_1px_var(--line-2)]">Demo data</span>;

/** Everything playing now, for the Activity panel. */
function playing(s: State, now: number) {
  return Object.entries(s.clocks).map(([key, c]) => {
    const pos = positionAt(c, Math.max(now, c.anchor));
    const base = { key, pos, share: c.duration ? pos / c.duration : 0, paused: c.paused };
    if (key.startsWith("policy:")) {
      const last = eventsUpTo(SAMPLE_POLICY.upload_events!, pos).at(-1);
      return { ...base, name: SAMPLE_POLICY.name, step: last?.message ?? "Starting", to: `/policies/${SAMPLE_POLICY.id}` };
    }
    if (key.startsWith("backtest:")) return { ...base, name: `Backtest ${key.slice(9)}`, step: "Testing on past decisions", to: "/drafts" };
    const run = getRun(s, key)!;
    const stage = eventsUpTo(run.events, pos).at(-1)?.stage;
    return { ...base, name: `${isFinished(s, run) ? "Replay: " : ""}${run.title}`, step: STAGES.find((x) => x.key === stage)?.label ?? "Starting", to: `/runs/${run.id}/live` };
  });
}

type Panel = "activity" | "notes" | "search" | "account" | "pages" | null;

function ActivityPanel({ go }: { go: (to: string) => void }) {
  const s = useStore();
  const now = useNow(true, 250);
  const items = playing(s, now);
  return (
    <>
      <PanelHead title="Activity" />
      {!items.length && <p className="px-4 py-5 text-[13px] text-soft">Nothing is running now.</p>}
      <ul className="m-0 list-none p-0">
        {items.map((it) => (
          <li key={it.key} className="border-b border-[var(--line)] last:border-0">
            <button type="button" onClick={() => go(it.to)} className="grid w-full gap-1.5 border-0 bg-transparent px-4 py-3 text-left hover:bg-[var(--well)]">
              <span className="flex items-baseline justify-between gap-3"><b className="truncate text-[13.5px]">{it.name}</b><span className="text-[12px] text-quiet">{it.paused ? "Paused · " : ""}{clockText(it.pos)}</span></span>
              <span className="truncate text-[12.5px] text-soft">{it.step}</span>
              <span className="h-1.5 overflow-hidden rounded-full bg-[var(--well)]"><span className="block h-full bg-[var(--fill-strong)]" style={{ width: `${it.share * 100}%` }} /></span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

const PanelHead = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3"><b className="text-sm font-bold">{title}</b>{children}</div>
);

function NotesPanel() {
  const s = useStore();
  const notes = getActivity(s).filter((a) => a.action !== "opened a result").sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);
  useEffect(() => { markNotificationsRead(); }, []);
  return (
    <>
      <PanelHead title="Notifications" />
      <ul className="scroll m-0 max-h-[min(420px,60vh)] list-none overflow-y-auto p-0">
        {notes.map((n, i) => (
          <li key={i} className="flex gap-3 border-b border-[var(--line)] px-4 py-2.5 last:border-0">
            <span className="f-grey grid size-8 flex-none place-items-center rounded-full text-[11px] font-bold">{account(n.by).initials}</span>
            <span className="min-w-0"><p className="text-[13px]"><b>{account(n.by).name}</b> {n.action}</p><small className="text-quiet">{n.ref} · {dateTime(n.at)}</small></span>
          </li>
        ))}
      </ul>
    </>
  );
}

function SearchPanel({ go, role }: { go: (to: string) => void; role: Role }) {
  const s = useStore();
  const [q, setQ] = useState("");
  const [shown, setShown] = useState<string | null>(null);
  const term = q.trim().toLowerCase();
  const hit = (...t: string[]) => t.join(" ").toLowerCase().includes(term);
  const policyPage = role === "admin" || role === "analyst";
  const rulePage = role === "admin" ? "/rulebook" : role === "viewer" ? "/rules" : null;
  const results = !term ? [] : [
    ...getRuns(s).filter((r) => hit(r.title, r.circular_id, r.id)).map((r) => ({ kind: "Run", id: r.id, title: r.title, text: r.circular_id, to: `/runs/${r.id}` as string | null })),
    ...getPolicies(s).filter((p) => hit(p.name, p.id)).map((p) => ({ kind: "Policy", id: p.id, title: p.name, text: `Version ${p.version}`, to: policyPage ? `/policies/${p.id}` : null })),
    ...getPolicies(s).flatMap((p) => p.clauses.filter((c) => hit(c.heading, c.text)).map((c) => ({ kind: "Clause", id: c.id, title: `${c.number} ${c.heading}`, text: `${p.name}: ${c.text}`, to: policyPage ? `/policies/${p.id}?q=${encodeURIComponent(c.heading)}` : null }))),
    ...getRuns(s).flatMap((r) => r.clauses.filter((c) => hit(c.heading, c.text)).map((c) => ({ kind: "Clause", id: `${r.id}-${c.number}`, title: `${c.number} ${c.heading}`, text: `${r.circular_id}: ${c.text}`, to: `/runs/${r.id}/page/${c.page}` as string | null }))),
    ...s.rules.filter((r) => hit(r.name, r.id, liveVersion(r).condition)).map((r) => ({ kind: "Rule", id: r.id, title: r.name, text: liveVersion(r).condition, to: rulePage })),
  ].slice(0, 20);
  return (
    <>
      <div className="border-b border-[var(--line)] p-3"><input data-autofocus autoFocus className="input" type="search" placeholder="Search runs, policies, clauses and rules" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <ul className="scroll m-0 max-h-[min(400px,55vh)] list-none overflow-y-auto p-0">
        {results.map((r) => (
          <li key={r.kind + r.id} className="border-b border-[var(--line)] last:border-0">
            <button type="button" aria-expanded={r.to ? undefined : shown === r.id} onClick={() => (r.to ? go(r.to) : setShown(shown === r.id ? null : r.id))} className="grid w-full gap-0.5 border-0 bg-transparent px-4 py-2.5 text-left hover:bg-[var(--well)]">
              <span className="flex items-center gap-2"><span className="chip f-grey">{r.kind}</span><b className="truncate text-[13px]">{r.title}</b></span>
              <span className={cn("text-[12px] text-soft", shown !== r.id && "truncate")}>{r.text}</span>
            </button>
          </li>
        ))}
      </ul>
      {term && !results.length && <p className="px-4 py-4 text-[13px] text-soft">Nothing matches “{q}”.</p>}
    </>
  );
}

function AccountPanel({ go, role, onReset }: { go: (to: string) => void; role: Role; onReset: () => void }) {
  const me = account(role);
  return (
    <>
      <PanelHead title={me.name}><span className="chip f-black">{me.role_label}</span></PanelHead>
      <div className="px-2 py-2">
        <p className="px-2 pb-1 text-[12px] text-quiet">Switch role</p>
        <div className="grid grid-cols-2 gap-1">
          {USERS.accounts.map((a) => (
            <button key={a.role} type="button" aria-current={a.role === role || undefined} onClick={() => { signIn(a.role); go("/dashboard"); }} className={cn("rounded-xl border-0 bg-transparent px-2.5 py-1.5 text-left text-[13px] hover:bg-[var(--well)]", a.role === role && "!bg-[var(--fill-strong)] text-[var(--on-ink)] [&_span]:text-[var(--on-dark-soft)]")}>
              <b>{a.role_label}</b><span className="block truncate text-[11.5px] text-soft">{a.name}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="flex justify-between gap-2 border-t border-[var(--line)] p-3">
        <Button small kind="second" onClick={onReset}><RotateCcw size={14} />Reset demo</Button>
        <Button small kind="quiet" onClick={() => { signOut(); go("/signin"); }}><LogOut size={14} />Sign out</Button>
      </div>
    </>
  );
}

const skeletonFor = (path: string) => (path === "/dashboard" ? "dashboard" : /^\/(runs|policies|users|audit|rules|issues|signed|rulebook)$/.test(path) ? "table" : "split");

export function Shell({ role, children }: { role: Role; children: ReactNode }) {
  const s = useStore();
  const location = useLocation();
  const navigate = useNavigate();
  const navType = useNavigationType();
  const [panel, setPanel] = useState<Panel>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [width, setWidth] = useState(() => window.innerWidth);
  const main = useRef<HTMLElement>(null);
  const scrolls = useRef(new Map<string, number>());
  const shownKey = useRef(location.key);

  useEffect(() => { const on = () => setWidth(window.innerWidth); window.addEventListener("resize", on); return () => window.removeEventListener("resize", on); }, []);
  useEffect(() => { setPanel(null); }, [location.pathname]);
  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPanel(null); };
    const onDown = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest("[data-dock]")) setPanel(null); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  }, [panel]);

  const go = (to: string) => { setPanel(null); void navigate(to); };
  const pages = ROLE_PAGES[role];
  const current = pages.find((k) => location.pathname === PAGES[k].path || location.pathname.startsWith(PAGES[k].path + "/")) ?? null;
  // Tabs that do not fit move under More.
  const room = width - 104 - 190 - (width >= 1280 ? 330 : 150);
  let used = 8, fit = 0;
  for (const k of pages) { const w = PAGES[k].label.length * 7.4 + 36; if (used + w > room) break; used += w; fit++; }
  if (fit < pages.length) fit = Math.max(1, fit - 1);
  const over = pages.slice(fit);
  const [more, setMore] = useState(false);
  useEffect(() => { setMore(false); }, [location.pathname]);
  const inMore = current !== null && over.includes(current);
  const tabs: TabItem<PageKey | "more">[] = [
    ...pages.slice(0, fit).map((k) => ({ id: k, label: PAGES[k].label })),
    ...(over.length ? [{ id: "more" as const, label: inMore ? PAGES[current].label : "More", trail: <ChevronDown size={14} />, attrs: { "aria-expanded": more } }] : []),
  ];
  const running = Object.keys(s.clocks).length;
  const unread = s.added.length > s.readCount;
  const me = account(role);
  const demoState = new URLSearchParams(location.search).get("state");
  const dashboard = location.pathname === "/dashboard";
  const dockBtn = (id: Exclude<Panel, null>, label: string, icon: ReactNode, badge?: ReactNode) => (
    <button type="button" className="dock-btn" aria-label={label} aria-haspopup="dialog" aria-expanded={panel === id} onClick={() => setPanel(panel === id ? null : id)}>
      {icon}{badge}<span className="dock-tip">{label.split(",")[0]}</span>
    </button>
  );

  return (
    <div className="relative isolate flex h-dvh flex-col overflow-hidden transition-colors" style={{ background: dashboard ? "var(--canvas-dashboard)" : "var(--canvas)" }}>
      {dashboard && <div className="mesh pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true"><i /><i /><i /></div>}
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-[var(--surface)] focus:px-4 focus:py-2">Skip to content</a>

      <header className="relative z-30 mx-auto grid w-full max-w-[100rem] grid-cols-[auto_1fr_auto] items-center gap-4 px-4 pb-3 pt-4 sm:px-6 lg:pl-[104px] lg:pr-7 lg:pt-[20px]">
        <button type="button" onClick={() => go("/dashboard")} aria-label="VINCARA OS: dashboard" className="border-0 bg-transparent p-0"><Mark /></button>
        <div className="relative hidden min-w-0 justify-self-center lg:block">
          <PillTabs label="Pages" items={tabs} value={inMore ? "more" : current} onSelect={(v) => (v === "more" ? setMore(!more) : go(PAGES[v].path))} />
          <AnimatePresence>
            {more && (
              <motion.div className="pop absolute right-0 top-[calc(100%+8px)] z-40 grid min-w-48 rounded-[18px] p-1.5" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}>
                {over.map((k) => <button key={k} type="button" aria-current={current === k ? "page" : undefined} onClick={() => go(PAGES[k].path)} className={cn("rounded-xl border-0 bg-transparent px-3 py-2 text-left font-semibold hover:bg-[var(--well)]", current === k && "!bg-[var(--fill-strong)] text-[var(--on-ink)]")}>{PAGES[k].label}</button>)}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="col-start-3 flex items-center gap-3 justify-self-end">
          <DemoLabel />
          <span className="flex items-center gap-2.5" title={`Signed in as ${me.name}, ${me.role_label}`}>
            <span className="f-black grid size-10 place-items-center rounded-full text-[12px] font-bold">{me.initials}</span>
            <span className="grid leading-tight max-xl:sr-only"><b className="text-[13px]">{me.name}</b><small className="text-quiet">{me.role_label}</small></span>
          </span>
        </div>
      </header>

      <div data-dock className="fixed inset-x-0 bottom-[max(10px,env(safe-area-inset-bottom))] z-50 flex justify-center lg:inset-x-auto lg:bottom-0 lg:left-5 lg:top-0 lg:items-center">
        <nav aria-label="Tools" className="relative flex gap-1 rounded-full bg-[var(--ink)] p-1.5 shadow-[var(--shadow-pop)] lg:flex-col lg:p-2">
          <button type="button" className="dock-btn" aria-label="Dashboard" aria-current={location.pathname === "/dashboard" ? "page" : undefined} onClick={() => go("/dashboard")}><LayoutGrid size={18} /><span className="dock-tip">Dashboard</span></button>
          <span className="contents lg:hidden">{dockBtn("pages", "Pages", <PanelsTopLeft size={18} />)}</span>
          {dockBtn("activity", `Activity, ${running} running`, <Pulse size={18} />, running > 0 && <span className="pulse bg-[var(--fill-light)] text-ink shadow-[0_0_0_2px_var(--ink)] absolute right-0.5 top-0.5 grid h-[17px] min-w-[17px] place-items-center rounded-full px-1 text-[11px] font-bold">{running}</span>)}
          {dockBtn("notes", unread ? "Notifications, new" : "Notifications", <Bell size={18} />, unread && <span className="absolute right-[10px] top-[10px] size-2.5 rounded-full bg-[var(--fill-light)] shadow-[0_0_0_2px_var(--ink)]" />)}
          {dockBtn("search", "Search", <Search size={18} />)}
          {dockBtn("account", "Account", <UserRound size={18} />)}
          <AnimatePresence>
            {panel && (
              <div className="absolute bottom-[calc(100%+10px)] left-1/2 w-[min(370px,calc(100vw-24px))] -translate-x-1/2 lg:bottom-auto lg:left-[calc(100%+14px)] lg:top-1/2 lg:translate-x-0 lg:-translate-y-1/2">
                <motion.div key={panel} role="dialog" aria-label={panel} className="pop overflow-hidden rounded-[22px] text-ink" initial={{ opacity: 0, scale: 0.95, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.12 } }} transition={{ duration: 0.3, ease: EXPO }}>
                  {panel === "activity" && <ActivityPanel go={go} />}
                  {panel === "notes" && <NotesPanel />}
                  {panel === "search" && <SearchPanel go={go} role={role} />}
                  {panel === "account" && <AccountPanel go={go} role={role} onReset={() => { setPanel(null); setAsk({ title: "Reset the demo?", body: "Every decision, signature, rollout and upload made here is removed, and the demo returns to its start.", action: "Reset demo", kind: "danger", run: () => { resetDemo(); void navigate("/dashboard"); } }); }} />}
                  {panel === "pages" && (
                    <div className="grid p-2">{pages.map((k) => <button key={k} type="button" aria-current={current === k ? "page" : undefined} onClick={() => go(PAGES[k].path)} className={cn("rounded-xl border-0 bg-transparent px-4 py-2.5 text-left font-semibold", current === k && "!bg-[var(--fill-strong)] text-[var(--on-ink)]")}>{PAGES[k].label}</button>)}</div>
                  )}
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </nav>
      </div>

      <main id="main" ref={main} className="scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden" onScroll={(e) => scrolls.current.set(shownKey.current, e.currentTarget.scrollTop)}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={location.pathname} style={{ transformOrigin: `${press.x}px ${press.y}px` }} initial={{ opacity: 0, y: 12, scale: location.pathname.split("/").length > 2 ? 0.96 : 1 }} animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.24, ease: EXPO } }} exit={{ opacity: 0, y: -8, transition: { duration: 0.13 } }}
            ref={(el) => {
              if (!el || el.dataset.placed) return;
              el.dataset.placed = "1";
              shownKey.current = location.key;
              const top = navType === "POP" ? (scrolls.current.get(location.key) ?? 0) : 0;
              requestAnimationFrame(() => { if (main.current) main.current.scrollTop = top; });
            }}
            className="mx-auto w-full max-w-[100rem] px-4 pb-[110px] pt-1 sm:px-6 lg:pb-10 lg:pl-[104px] lg:pr-7">
            {demoState === "loading" ? <Skeleton kind={skeletonFor(location.pathname)} />
              : demoState === "empty" ? <EmptyState />
              : demoState === "failed" ? <FailedState onRetry={() => void navigate(location.pathname, { replace: true })} />
              : children}
          </motion.div>
        </AnimatePresence>
      </main>
      <Confirm ask={ask} onClose={() => setAsk(null)} />
      <span className="sr-only" aria-live="polite">{running ? `${running} running` : runningRun(s) ? "Analysis running" : ""}</span>
    </div>
  );
}

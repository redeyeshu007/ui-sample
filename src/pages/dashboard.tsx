/**
 * The dashboard layout follows kk's supplied design: four tiles, gauge beside bar chart, heatmap beside donut. Original credit:
 * Corbel — Sales Analytics Dashboard, a free piece by Code and Chill.
 * Full Corbel app, every page: https://codeandchill.store/templates/corbel?utm_source=21st&utm_medium=code
 */
import { ArrowRight, Check, Download } from "lucide-react";
import { motion } from "motion/react";
import { Link } from "react-router";
import type { Role } from "../data/types";
import { DAYPARTS, WEEKDAYS, downloadCsv, toIso } from "../lib/format";
import { account, toast, useStore } from "../store/data";
import { dashboard, type Dashboard as Model, type Viz } from "../store/figures";
import { Button, Count, Empty, Land, PageHead, StatusMark } from "../ui/base";
import { BarChart, Donut, Gauge, Heatmap } from "../ui/charts";
import { cn } from "@/lib/utils";

/** A small picture in each tile, drawn from that tile's own figures. */
function Picture({ viz }: { viz: Viz }) {
  if (viz.kind === "ring") return (
    <svg viewBox="0 0 40 40" className="size-11 -rotate-90" aria-hidden="true">
      <circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="6" />
      {viz.share > 0 && <motion.circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: viz.share }} transition={{ duration: 0.9 }} />}
    </svg>
  );
  if (viz.kind === "dots") return (
    <span className="flex max-w-20 flex-wrap justify-end gap-1.5" aria-hidden="true">
      {viz.count === 0 ? <Check size={28} strokeWidth={2.6} /> : Array.from({ length: Math.min(viz.count, 12) }, (_, i) => <motion.i key={i} className="size-3.5 rounded-full bg-current" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.2 + i * 0.06 }} />)}
    </span>
  );
  const max = Math.max(1, ...viz.values);
  return <span className="flex h-10 items-end gap-1" aria-hidden="true">{viz.values.map((v, i) => <motion.i key={i} className="w-2 rounded-full bg-current" initial={{ height: 4 }} animate={{ height: 4 + (v / max) * 34 }} style={{ opacity: i === viz.values.length - 1 ? 1 : 0.4 }} />)}</span>;
}

export const exportRows = (role: Role, d: Model): (string | number)[][] => [
  ["VINCARA OS demo data", `${account(role).role_label} dashboard`], [],
  ["Figure", "Value"], ...d.tiles.map((t) => [t.label, t.text]), [d.gauge.title, `${d.gauge.value} of ${d.gauge.total}`], [],
  [d.bars.title], ...d.bars.months.map((m) => [`${m.label} ${m.key.slice(0, 4)}`, m.value]), [],
  [d.donut.title], ...d.donut.parts.map((p) => [p.label, p.value]), [],
  [d.heat.title, ...WEEKDAYS], ...d.heat.grid.map((row, i) => [DAYPARTS[i]!, ...row]), [],
  [d.needs.title], ...d.needs.items.map((n) => [n.title, n.detail]),
];

export function Dashboard() {
  const s = useStore();
  const role = s.role!;
  const d = dashboard(s, role);
  const me = account(role);
  const doExport = () => {
    const name = `vincara-${role}-dashboard-${toIso(Date.now()).slice(0, 10)}.csv`;
    try { downloadCsv(name, exportRows(role, d)); toast("Dashboard exported", name); } catch { toast("Export failed", name, "fail", doExport); }
  };
  return (
    <>
      <PageHead title="Dashboard" sub={`${me.name}, ${me.role_label}`}>
        {role !== "viewer" && <Button onClick={doExport}><Download size={16} />Export</Button>}
      </PageHead>
      <div className="@container">
        <div className="grid grid-cols-12 gap-4">
          <section aria-label="Key figures" className="col-span-12 grid grid-cols-2 gap-4 max-sm:gap-2.5 @[760px]:grid-cols-4">
            {d.tiles.map((t, i) => (
              <motion.article key={t.label} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 * i }} whileHover={{ y: -3 }}>
                <Link to={t.to} className={cn("grid h-full content-between gap-3 rounded-[22px] px-5 pb-4 pt-[18px] no-underline max-sm:p-3.5", t.lead ? "f-black" : "f-white")} title={t.hint}>
                  <h2 className="min-h-9 text-[13px] font-semibold leading-tight">{t.label}</h2>
                  <div className="flex items-end justify-between gap-2">
                    <p className="whitespace-nowrap text-[32px] font-semibold leading-none tracking-[-0.03em]" data-testid="tile-value">{t.value === null || t.text.endsWith("%") ? t.text : <Count value={t.value} delay={0.15} />}</p>
                    <span className="max-sm:hidden">{t.viz && <Picture viz={t.viz} />}</span>
                  </div>
                  <span className="flex items-center justify-between border-t border-dashed border-current/25 pt-2.5 text-[12.5px] font-semibold">{t.more}<ArrowRight size={14} /></span>
                </Link>
              </motion.article>
            ))}
          </section>

          <Land i={1} label={d.gauge.title} className="ink-card col-span-12 flex flex-col justify-between gap-4 p-5 @[1100px]:col-span-4">
            <h2 className="text-[15px] font-semibold">{d.gauge.title}</h2>
            <Gauge value={d.gauge.value} total={d.gauge.total} note={d.gauge.note} />
            <ul className="m-0 flex list-none flex-wrap justify-center gap-2 p-0">
              {d.gauge.extra.map((x) => <li key={x.label} className="chip f-white">{x.mark === "bad" && x.value > 0 && <StatusMark good={false} />}{x.label}: {x.value}</li>)}
            </ul>
          </Land>
          <Land i={2} label={d.bars.title} className="glass col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-8"><BarChart data={d.bars} /></Land>
          <Land i={3} label={d.heat.title} className="glass col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-7"><Heatmap {...d.heat} /></Land>
          <Land i={4} label={d.donut.title} className="glass col-span-12 p-5 max-sm:p-4 @[1100px]:col-span-5"><Donut data={d.donut} /></Land>

          <Land i={5} label={d.needs.title} className="pane col-span-12 p-5 max-sm:p-4">
            <h2 className="mb-2 text-[15px] font-semibold">{d.needs.title}</h2>
            {!d.needs.items.length ? <Empty title={d.needs.empty} /> : (
              <ul className="scroll m-0 max-h-[360px] list-none overflow-y-auto p-0">
                {d.needs.items.map((n, i) => (
                  <li key={i} className="flex items-center justify-between gap-4 border-b border-[var(--line)] py-2.5 last:border-0">
                    <span className="min-w-0"><b className="block">{n.title}</b><small className="text-soft">{n.detail}</small></span>
                    <Link to={n.to} className="btn btn-second btn-sm flex-none no-underline">{role === "viewer" ? "View" : n.action}</Link>
                  </li>
                ))}
              </ul>
            )}
          </Land>
        </div>
      </div>
    </>
  );
}

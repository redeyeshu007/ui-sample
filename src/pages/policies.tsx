import { Upload } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { clockText, day } from "../lib/format";
import {
  account, getPolicies, POLICY_KEY, runsUsing, SAMPLE_POLICY, setPolicy, toast, uploadPolicy, useStore, type PolicyView,
} from "../store/data";
import { eventsUpTo } from "../store/player";
import { Button, Card, Chip, Empty, PageHead, StatusMark } from "../ui/base";
import { ClockControls, Logs, useClock } from "../ui/live";
import { Confirm, Sheet, type Ask } from "../ui/overlay";
import { Clauses, DropSample, fileName, methodLabel, PageImage, readingState, Thumbs } from "../ui/reading";
import { NotFound } from "./misc";

export const policySample = { name: fileName(SAMPLE_POLICY.pdf!), path: SAMPLE_POLICY.pdf!, bytes: SAMPLE_POLICY.pdf_bytes!, image: SAMPLE_POLICY.page_details![0]!.image };
export const isSamplePolicy = (name: string, size: number) => name === policySample.name && size === policySample.bytes;

export function Policies() {
  const s = useStore();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [upload, setUpload] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const list = getPolicies(s).filter((p) => `${p.name} ${p.id}`.toLowerCase().includes(q.toLowerCase()));
  const start = () => {
    setUpload(false);
    if (s.upload?.at) toast("This policy is already stored", SAMPLE_POLICY.name);
    else uploadPolicy();
    void navigate(`/policies/${SAMPLE_POLICY.id}`);
  };
  const confirm = (p: PolicyView, action: "withdrawn" | "deleted") => setAsk({
    title: action === "withdrawn" ? "Withdraw this policy?" : "Delete this policy?", kind: "danger", action: action === "withdrawn" ? "Withdraw" : "Delete",
    body: action === "withdrawn" ? `“${p.name}” will no longer be offered for new checks.` : `“${p.name}” will be removed from the library.`,
    run: () => setPolicy(p.id, action),
  });
  return (
    <>
      <PageHead title="Policies" sub="The bank’s policies that circulars are compared with."><Button kind="main" onClick={() => setUpload(true)}><Upload size={16} />Upload policy</Button></PageHead>
      <Card title={<span className="chip f-black">{list.length} stored</span>} aside={<input className="input !w-64 max-sm:!w-full" type="search" placeholder="Search policies" aria-label="Search policies" value={q} onChange={(e) => setQ(e.target.value)} />}>
        {!list.length ? <Empty title="No policy matches" /> : (
          <table className="table">
            <thead><tr><th>Name</th><th className="num">Version</th><th>Status</th><th className="num">Pages</th><th className="num">Clauses</th><th>Uploaded by</th><th>Date</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {list.map((p) => {
                const used = runsUsing(s, p.id).length;
                return (
                  <tr key={p.id}>
                    <td data-label=""><Link to={`/policies/${p.id}`} className="font-bold text-ink">{p.name}</Link></td>
                    <td data-label="Version" className="num">{p.version}</td>
                    <td data-label="Status"><Chip tone={p.state === "active" ? "strong" : "plain"}>{p.state === "active" ? "Active" : "Withdrawn"}</Chip></td>
                    <td data-label="Pages" className="num">{p.pages}</td>
                    <td data-label="Clauses" className="num">{p.clauses.length}</td>
                    <td data-label="Uploaded by">{p.uploaded_by ? account(p.uploaded_by).name : "—"}</td>
                    <td data-label="Date" className="whitespace-nowrap">{p.uploaded_at ? day(p.uploaded_at) : "—"}</td>
                    <td data-label="">
                      <span className="flex justify-end gap-1">
                        <Button small kind="quiet" disabled={p.state === "withdrawn"} title={p.state === "withdrawn" ? "Already withdrawn" : undefined} onClick={() => confirm(p, "withdrawn")}>Withdraw</Button>
                        <Button small kind="quiet" disabled={used > 0} title={used ? `Used by ${used} finished check(s), so it can be withdrawn but not deleted` : undefined} onClick={() => confirm(p, "deleted")}>Delete</Button>
                      </span>
                      {used > 0 && <small className="block text-right text-quiet">Used by a check: withdraw only</small>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
      <Sheet open={upload} onClose={() => setUpload(false)} title="Upload policy">
        <DropSample sample={policySample} action="Use sample policy" onSample={start} onFile={(n, z) => { if (!isSamplePolicy(n, z)) return false; start(); return true; }} />
      </Sheet>
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}

function Reading() {
  const { pos } = useClock(POLICY_KEY);
  const events = eventsUpTo(SAMPLE_POLICY.upload_events!, pos ?? 0);
  const pages = SAMPLE_POLICY.page_details!;
  const { page, done, text, scanning } = readingState(events, pages);
  const share = (pos ?? 0) / SAMPLE_POLICY.upload_events!.at(-1)!.at_ms;
  return (
    <>
      <PageHead title={SAMPLE_POLICY.name} sub={<>Version {SAMPLE_POLICY.version} · <span className="chip working-light">Reading</span> · time so far {clockText(pos ?? 0)}</>}><ClockControls clockKey={POLICY_KEY} /></PageHead>
      <div className="mb-4 h-2 overflow-hidden rounded-full bg-[var(--well)]" role="progressbar" aria-label="Reading progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}><div className="h-full bg-[var(--fill-strong)]" style={{ width: `${share * 100}%` }} /></div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Card title={page ? `Page ${page.page} of ${pages.length}` : "Waiting for the first page"} aside={page && <span className={`chip ${done.has(page.page) ? "f-grey" : "working-light"}`}>{done.has(page.page) && <StatusMark good />}{methodLabel(page, done.has(page.page))}{done.has(page.page) ? " · done" : ""}</span>}>
          {page && <PageImage page={page} scanning={scanning} className="mx-auto max-w-[380px]" />}
          <div className="mt-3"><Thumbs pages={pages} done={done} current={page?.page} /></div>
        </Card>
        <section className="pane flex min-h-[300px] flex-col p-5">
          <Clauses policy={SAMPLE_POLICY} events={events} fallback={<div className="text-[13.5px] text-soft"><p className="mb-2 text-quiet">The page text being read</p>{text.map((l, i) => <p key={i} className="fresh rounded px-1">{l}</p>)}</div>} />
        </section>
      </div>
      <div className="mt-4"><Logs events={events} /></div>
    </>
  );
}

export function PolicyDetail() {
  const { id } = useParams();
  const s = useStore();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  if (id === SAMPLE_POLICY.id && s.clocks[POLICY_KEY]) return <Reading />;
  const p = getPolicies(s).find((x) => x.id === id);
  if (!p) return <NotFound />;
  const used = runsUsing(s, p.id);
  const clauses = p.clauses.filter((c) => `${c.number} ${c.heading} ${c.text}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageHead title={p.name} sub={<>Version {p.version} · <Chip tone={p.state === "active" ? "strong" : "plain"}>{p.state === "active" ? "Active" : "Withdrawn"}</Chip> · {p.pages} pages, {p.ocr_pages} with OCR{p.uploaded_at && ` · uploaded ${day(p.uploaded_at)}`}</>}>
        {p.page_details && <Link to={`/policies/${p.id}/page/1`} className="btn btn-main no-underline">Open pages</Link>}
      </PageHead>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
        <Card title={<span className="inline-flex items-center gap-2">Clauses <span className="chip f-grey">{p.clauses.length}</span></span>} aside={<input className="input !w-60 max-sm:!w-full" type="search" aria-label="Search clauses" placeholder="Search clauses" value={q} onChange={(e) => setQ(e.target.value)} />}>
          {!clauses.length && <Empty title="No clause matches" />}
          <ol className="m-0 list-none p-0">
            {clauses.map((c) => (
              <li key={c.id} className="grid grid-cols-[40px_minmax(0,1fr)_auto] gap-3 border-b border-[var(--line)] py-3 last:border-0">
                <b>{c.number}</b><span><b className="block">{c.heading}</b><span className="block max-w-[70ch] text-soft">{c.text}</span></span>
                {p.page_details ? <Link to={`/policies/${p.id}/page/${c.page}`} className="text-[12.5px] text-ink">page {c.page}</Link> : <span className="text-[12.5px] text-quiet">page {c.page}</span>}
              </li>
            ))}
          </ol>
        </Card>
        <div className="ink-card p-5">
          <h2 className="mb-3 text-[15px] font-semibold">Checks that used this policy</h2>
          {!used.length && <p className="text-soft">No check has used it yet.</p>}
          <ul className="m-0 grid list-none gap-2 p-0">
            {used.map((r) => <li key={r.id}><Link to={`/runs/${r.id}`} className="block rounded-2xl bg-[var(--on-dark-fill)] px-3.5 py-2.5 text-[var(--on-ink)] no-underline"><b className="block">{r.title}</b><small className="text-soft">{r.circular_id} · {day(r.finished_at!)}</small></Link></li>)}
          </ul>
        </div>
      </div>
    </>
  );
}

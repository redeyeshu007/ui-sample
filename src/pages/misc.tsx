import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { getPolicies, getRun, isFinished, POLICIES, useStore } from "../store/data";
import { Card, Empty, PageHead } from "../ui/base";
import { PageImage } from "../ui/reading";
import { cn } from "@/lib/utils";

const Back = () => <Link to="/dashboard" className="btn btn-main no-underline">Back to my dashboard</Link>;
export const NotFound = () => <div className="pane"><Empty title="This page does not exist"><p className="mb-3">The address points to nothing in the demo.</p><Back /></Empty></div>;
export const NoAccess = () => <div className="pane"><Empty title="Your role cannot open this page"><p className="mb-3">Switch role from the account menu, or go back.</p><Back /></Empty></div>;

/** A page large, with its text and clauses beside it, and its quotes marked. */
export function Inspector() {
  const { id = "", n = "1" } = useParams();
  const s = useStore();
  const [params] = useSearchParams();
  const [zoom, setZoom] = useState(false);
  const isPolicy = id.startsWith("POL-");
  const policy = isPolicy ? getPolicies(s).find((p) => p.id === id) : undefined;
  const run = isPolicy ? undefined : getRun(s, id);
  const pages = isPolicy ? POLICIES.find((p) => p.id === id)?.page_details : run?.pages;
  const page = pages?.find((p) => p.page === Number(n));
  if (!page || (isPolicy ? !policy : !isFinished(s, run!))) return <NotFound />;
  const base = isPolicy ? `/policies/${id}` : `/runs/${id}`;
  const clauses = (isPolicy ? policy!.clauses : run!.clauses).filter((c) => c.page === page.page);
  const quotes = run?.obligations.filter((o) => o.page === page.page) ?? [];
  const chosen = params.get("o");
  const title = isPolicy ? policy!.name : run!.title;
  return (
    <>
      <PageHead title={`Page ${page.page} of ${pages!.length}`} sub={`${title} · ${page.method === "ocr" ? `read with OCR, confidence ${page.confidence?.toFixed(2)}` : "read directly"}`}>
        <Link to={base} className="btn btn-quiet no-underline">Back</Link>
        {pages!.map((p) => <Link key={p.page} to={`${base}/page/${p.page}`} replace aria-current={p.page === page.page ? "page" : undefined} className={cn("btn btn-sm no-underline", p.page === page.page ? "btn-main" : "btn-second")}>{p.page}</Link>)}
      </PageHead>
      <div className={cn("grid gap-4 lg:items-start", zoom ? "" : "lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]")}>
        <button type="button" aria-pressed={zoom} aria-label={zoom ? "Show the page smaller" : "Show the page larger"} onClick={() => setZoom(!zoom)} className="border-0 bg-transparent p-0">
          <PageImage page={page} boxes={quotes.flatMap((o) => o.quote_boxes.map((box) => ({ box, strong: o.id === chosen })))} className={cn("mx-auto", !zoom && "max-w-[680px]")} />
        </button>
        <div className="grid gap-4">
          {quotes.length > 0 && (
            <Card title="Quotes marked on this page">
              <ul className="m-0 grid list-none gap-2 p-0">{quotes.map((o) => <li key={o.id}><Link to={`?o=${o.id}`} replace className={cn("block rounded-2xl px-3.5 py-2.5 no-underline", o.id === chosen ? "f-black" : "bg-[var(--well)] text-ink")}><b className="block">{o.title}</b><span className="text-[13px]">“{o.quote}”</span></Link></li>)}</ul>
            </Card>
          )}
          <Card title="Clauses on this page">
            {!clauses.length && <p className="text-soft">No clause starts on this page.</p>}
            <ul className="m-0 list-none p-0">{clauses.map((c) => <li key={c.number} className="border-b border-[var(--line)] py-2 last:border-0"><b>{c.number}. {c.heading}</b><p className="text-soft">{c.text}</p></li>)}</ul>
          </Card>
          <Card title="Page text"><p className="whitespace-pre-line text-[13.5px] leading-relaxed">{page.text}</p></Card>
        </div>
      </div>
    </>
  );
}

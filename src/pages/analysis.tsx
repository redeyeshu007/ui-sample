import { Check, Play } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { asset, cn } from "@/lib/utils";
import {
  getPolicies, LIVE_RUN, playRun, POLICIES, POLICY_KEY, replayRun, RUNS, SAMPLE_POLICY, toast, uploadPolicy, useStore,
} from "../store/data";
import { eventsUpTo } from "../store/player";
import { Button, Card, PageHead } from "../ui/base";
import { ClockControls, useClock } from "../ui/live";
import { Clauses, DropSample, fileName, PageImage, readingState } from "../ui/reading";

const sample = { name: fileName(LIVE_RUN.pdf), path: LIVE_RUN.pdf, bytes: LIVE_RUN.pdf_bytes, image: LIVE_RUN.pages[0]!.image };

export function Analysis() {
  const s = useStore();
  const navigate = useNavigate();
  const [circular, setCircular] = useState<string | null>(s.liveRun ? LIVE_RUN.id : null);
  const run = RUNS.find((r) => r.id === circular);
  const policies = getPolicies(s).filter((p) => p.state === "active");
  const [picked, setPicked] = useState<string | null>(null);
  const policyId = picked ?? run?.policy_id ?? null;
  const needed = POLICIES.find((p) => p.id === run?.policy_id);
  const loaded = !!needed && policies.some((p) => p.id === needed.id);
  const { pos } = useClock(POLICY_KEY);
  const reading = !!s.clocks[POLICY_KEY];
  const events = eventsUpTo(SAMPLE_POLICY.upload_events!, pos ?? 0);
  const state = readingState(events, SAMPLE_POLICY.page_details!);

  const onFile = (name: string, size: number) => {
    const found = RUNS.find((r) => fileName(r.pdf) === name && r.pdf_bytes === size);
    if (found) { setCircular(found.id); setPicked(null); }
    return !!found;
  };
  const why = !run ? "Add the circular first" : !run.playable_live ? "This circular has already been checked" : s.liveRun ? "This check has already been run" : !loaded ? "Load the policy first" : policyId !== run.policy_id ? "The sample circular is compared with its own policy only" : undefined;
  const start = () => { if (playRun()) void navigate(`/runs/${LIVE_RUN.id}/live`); else toast("The analysis could not start", LIVE_RUN.circular_id, "fail"); };
  const ocr = run?.pages.filter((p) => p.method === "ocr").length ?? 0;
  const done = run && (!run.playable_live || !!s.liveRun);

  return (
    <>
      <PageHead title="New analysis" sub="A circular on the left, the bank’s policy on the right." />
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card title="Circular">
          {!run ? <DropSample sample={sample} action="Use sample circular" onSample={() => setCircular(LIVE_RUN.id)} onFile={onFile} /> : (
            <div className="grid gap-4">
              <div className="flex items-start gap-4">
                <img src={asset(run.pages[0]!.image)} alt={`First page of ${run.circular_id}`} className="w-28 flex-none rounded-lg shadow-[inset_0_0_0_1px_var(--line),var(--shadow-lift)]" />
                <div className="min-w-0">
                  <b className="block text-[16px]">{fileName(run.pdf)}</b>
                  <p className="text-soft">{run.title}</p>
                  <p className="mt-2 flex flex-wrap gap-2"><span className="chip f-grey">{run.page_count} pages</span><span className="chip f-black">{ocr} need OCR</span></p>
                  <Button small kind="quiet" className="mt-2 !px-0" onClick={() => { setCircular(null); setPicked(null); }}>Choose another file</Button>
                </div>
              </div>
              {done && (
                <div className="f-grey flex flex-wrap items-center justify-between gap-3 rounded-[18px] p-4">
                  <span><b>{run.playable_live && s.liveRun && !s.liveRun.finishedAt ? "This check is running now." : "This circular has already been checked."}</b></span>
                  <span className="flex gap-2">
                    {run.playable_live && s.liveRun && !s.liveRun.finishedAt ? <Link className="btn btn-second btn-sm no-underline" to={`/runs/${run.id}/live`}>Open live run</Link> : (
                      <>
                        <Link className="btn btn-second btn-sm no-underline" to={`/runs/${run.id}`}>Open result</Link>
                        <Button small kind="second" onClick={() => { replayRun(run.id); void navigate(`/runs/${run.id}/live`); }}>Replay</Button>
                      </>
                    )}
                  </span>
                </div>
              )}
            </div>
          )}
        </Card>

        <Card title="Bank policy" aside={reading && <ClockControls clockKey={POLICY_KEY} />}>
          {run && needed?.id === SAMPLE_POLICY.id && !loaded && !reading && (
            <div className="f-grey mb-3 flex flex-wrap items-center justify-between gap-3 rounded-[18px] p-4">
              <span><b>{needed.name}</b> is not stored yet.</span>
              <Button small kind="second" onClick={uploadPolicy}>Load sample policy</Button>
            </div>
          )}
          {reading ? (
            <div className="grid gap-4 sm:grid-cols-[150px_minmax(0,1fr)]">
              {state.page && <PageImage page={state.page} scanning={state.scanning} className="self-start max-sm:max-w-[180px]" />}
              <Clauses policy={SAMPLE_POLICY} events={events} fallback={<p className="text-soft">{events.at(-1)?.message}</p>} />
            </div>
          ) : (
            <ul className="m-0 grid list-none gap-2 p-0" role="radiogroup" aria-label="Stored policies">
              {policies.map((p) => {
                const on = p.id === policyId;
                return (
                  <li key={p.id}>
                    <button type="button" role="radio" aria-checked={on} onClick={() => setPicked(p.id)} className={cn("flex w-full items-center justify-between gap-3 rounded-[16px] border-0 px-4 py-3 text-left shadow-[inset_0_0_0_1px_var(--line-2)]", on ? "f-black" : "bg-[var(--surface)]")}>
                      <span className="min-w-0"><b className="block truncate">{p.name}</b><small className={on ? "" : "text-soft"}>{p.clauses.length} clauses · version {p.version}</small></span>
                      {on && <Check size={18} strokeWidth={2.8} />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
      <div className="ink-card mt-4 flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <b className="text-[15px]">All three comparisons will run</b>
          <p className="mt-2 flex flex-wrap gap-2">{["Circular with policy", "Circular with live rule", "Policy with live rule"].map((x) => <span key={x} className="chip f-white">{x}</span>)}</p>
        </div>
        <Button kind="main" className="!h-12 !px-7" disabled={!!why} why={why} onClick={start}><Play size={16} />Run analysis</Button>
      </div>
    </>
  );
}

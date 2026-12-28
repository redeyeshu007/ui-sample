import { TriangleAlert } from "lucide-react";
import { Button, Empty } from "./base";

/** Loading shapes match the layout that is coming. */
export function Skeleton({ kind }: { kind: "dashboard" | "table" | "split" }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="shimmer mb-5 h-12 w-64 max-w-full" />
      {kind === "dashboard" ? (
        <div className="grid grid-cols-12 gap-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="shimmer col-span-6 h-36 lg:col-span-3" />)}
          <div className="shimmer col-span-12 h-80 lg:col-span-4" /><div className="shimmer col-span-12 h-80 lg:col-span-8" />
          <div className="shimmer col-span-12 h-60 lg:col-span-7" /><div className="shimmer col-span-12 h-60 lg:col-span-5" />
        </div>
      ) : kind === "table" ? (
        <div className="grid gap-2">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="shimmer h-14" />)}</div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]"><div className="shimmer h-96" /><div className="shimmer h-96" /></div>
      )}
    </div>
  );
}
export const EmptyState = () => <div className="pane"><Empty title="Nothing here yet">Items appear on this page as soon as there is something to show.</Empty></div>;
export const FailedState = ({ onRetry }: { onRetry: () => void }) => (
  <div className="pane grid justify-items-center gap-3 px-6 py-12 text-center" role="alert">
    <span className="f-grey mark-bad grid size-12 place-items-center rounded-full"><TriangleAlert size={20} /></span>
    <p className="text-[16px] font-semibold">This page could not be loaded</p>
    <p className="max-w-[46ch] text-[13px] text-soft">Nothing was changed. Try again, and if it fails a second time, reload the browser.</p>
    <Button kind="main" onClick={onRetry}>Retry</Button>
  </div>
);

import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { tick, useStore } from "./store/data";
import { canOpen } from "./store/nav";
import { Logo } from "./ui/base";
import { Toasts } from "./ui/overlay";
import { Shell } from "./ui/shell";
import { Analysis } from "./pages/analysis";
import { Dashboard } from "./pages/dashboard";
import { LiveRun } from "./pages/live-run";
import { NoAccess, NotFound, Inspector } from "./pages/misc";
import { Policies, PolicyDetail } from "./pages/policies";
import { Decisions, Drafts, Signed, SignOff } from "./pages/review";
import { Graph, Result } from "./pages/result";
import { Audit, Issues, LiveRules, Rollout, RuleBook, Runs, UsersPage } from "./pages/tables";
import { SignIn } from "./pages/signin";

/** The mark filling with colour, once per visit, gone as soon as the fonts are ready. */
function Preloader() {
  const [show, setShow] = useState(() => !sessionStorage.getItem("vincara-intro"));
  useEffect(() => {
    if (!show) return;
    void document.fonts.ready.then(() => { sessionStorage.setItem("vincara-intro", "1"); setShow(false); });
  }, [show]);
  return (
    <AnimatePresence>
      {show && (
        <motion.div className="fixed inset-0 z-[100] grid place-items-center bg-[var(--canvas)]" exit={{ opacity: 0 }} transition={{ duration: 0.25 }} role="status" aria-label="Loading VINCARA OS">
          <svg viewBox="0 0 24 24" className="size-24" aria-hidden="true">
            <defs>
              <linearGradient id="pre" x1="0" x2="1"><stop offset="0" stopColor="var(--ink)" /><stop offset="1" stopColor="var(--fill-mid)" /></linearGradient>
              <clipPath id="pre-clip"><motion.rect x="0" width="24" height="24" initial={{ y: 24 }} animate={{ y: 0 }} transition={{ duration: 0.5 }} /></clipPath>
            </defs>
            <g opacity=".12"><Logo /></g>
            <g clipPath="url(#pre-clip)"><Logo fill="url(#pre)" /></g>
          </svg>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Applies finished clocks wherever the person is. */
function Engine() {
  const playing = Object.keys(useStore().clocks).length > 0;
  useEffect(() => {
    if (!playing) return;
    tick();
    const id = setInterval(() => tick(), 200);
    return () => clearInterval(id);
  }, [playing]);
  return null;
}

function Screens() {
  const role = useStore().role;
  const location = useLocation();
  if (location.pathname === "/signin") return <SignIn />;
  if (!role) return <Navigate to="/signin" replace />;
  if (location.pathname === "/") return <Navigate to="/dashboard" replace />;
  return (
    <Shell role={role}>
      {!canOpen(role, location.pathname) ? <NoAccess /> : (
        <Routes location={location}>
          <Route path="/dashboard" element={<Dashboard key={role} />} />
          <Route path="/policies" element={<Policies />} />
          <Route path="/policies/:id" element={<PolicyDetail />} />
          <Route path="/policies/:id/page/:n" element={<Inspector />} />
          <Route path="/analysis" element={<Analysis />} />
          <Route path="/runs" element={<Runs />} />
          <Route path="/runs/:id" element={<Result />} />
          <Route path="/runs/:id/live" element={<LiveRun />} />
          <Route path="/runs/:id/graph" element={<Graph />} />
          <Route path="/runs/:id/page/:n" element={<Inspector />} />
          <Route path="/decisions" element={<Decisions />} />
          <Route path="/drafts" element={<Drafts />} />
          <Route path="/signoff" element={<SignOff key={role} />} />
          <Route path="/signed" element={<Signed key={role} />} />
          <Route path="/rulebook" element={<RuleBook />} />
          <Route path="/rollout" element={<Rollout />} />
          <Route path="/issues" element={<Issues />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/rules" element={<LiveRules />} />
          <Route path="/audit" element={<Audit />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      )}
    </Shell>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Engine />
        <Screens />
        <Toasts />
        <Preloader />
      </BrowserRouter>
    </MotionConfig>
  );
}

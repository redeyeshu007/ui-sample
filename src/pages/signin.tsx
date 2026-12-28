/** Sign-in, following kk's supplied auth section, mirrored: moving panel at the left, form at the right. */
import { GrainGradient } from "@paper-design/shaders-react";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import type { Role } from "../data/types";
import { accountByEmail, signIn, USERS } from "../store/data";
import { Button } from "../ui/base";
import { DemoLabel, Mark } from "../ui/shell";

const hasWebGl = () => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } };
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function SignIn() {
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const colours = useMemo(() => ({ list: [token("--grain-a"), token("--grain-b"), token("--grain-c")], back: token("--fill-strong"), webgl: hasWebGl() }), []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enter = (role: Role) => { signIn(role); void navigate("/dashboard"); };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = accountByEmail(email);
    setPassword("");
    if (!found) return setError("No demo account uses this address.");
    enter(found.role);
  };
  return (
    <main className="h-dvh overflow-y-auto p-3">
      <div className="flex min-h-full flex-col gap-3 lg:grid lg:grid-cols-[1.06fr_0.94fr]">
        {/* quick sign-in: left on wide screens, below the form on phones */}
        <section className="relative order-2 flex min-h-[520px] flex-col justify-between gap-8 overflow-hidden rounded-[22px] bg-[var(--fill-strong)] p-6 text-[var(--on-ink)] sm:p-10 lg:order-1" aria-label="Quick sign-in">
          <div className="absolute inset-0" style={{ background: "radial-gradient(90% 70% at 0% 0%, var(--grain-c), transparent 60%), radial-gradient(90% 80% at 100% 100%, var(--grain-b), transparent 62%), radial-gradient(70% 60% at 100% 0%, var(--grain-c), transparent 60%), var(--fill-strong)" }} aria-hidden="true" />
          {colours.webgl && <GrainGradient speed={reduce ? 0 : 1} scale={1} rotation={0} offsetX={0} offsetY={0} softness={0.5} intensity={0.5} noise={0.25} shape="corners" frame={2854.5} colors={colours.list} colorBack={colours.back} style={{ position: "absolute", inset: 0 }} />}
          <h2 className="relative w-fit max-w-[16ch] rounded-[22px] bg-[var(--fill-strong)] px-6 py-5 text-[34px] font-semibold leading-[1.02] tracking-[-0.04em] sm:text-[46px] xl:text-[58px]">Every duty, traced to its exact words.</h2>
          <div className="relative rounded-[22px] bg-[var(--frost)] p-4 text-ink shadow-[var(--shadow-pop)]">
            <p className="mb-3 text-[13px] font-semibold">Open a role’s dashboard with one press</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {USERS.accounts.map((a) => (
                <button key={a.role} type="button" onClick={() => enter(a.role)} className="group grid h-[62px] content-center rounded-[16px] border-0 bg-[var(--surface)] px-3.5 text-left shadow-[inset_0_0_0_1px_var(--line-2)] transition-transform hover:-translate-y-0.5 hover:bg-[var(--fill-strong)] hover:text-[var(--on-ink)]">
                  <b className="flex items-center justify-between text-[15px]">{a.role_label}<ArrowRight size={14} /></b>
                  <small className="truncate text-soft group-hover:text-[var(--on-dark-soft)]">{a.name}</small>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="order-1 flex flex-col rounded-[22px] bg-[var(--surface)] p-6 shadow-[inset_0_0_0_1px_var(--line)] sm:p-10 lg:order-2" aria-label="Sign in">
          <div className="flex items-center justify-between gap-3"><Mark /><DemoLabel /></div>
          <form onSubmit={submit} noValidate className="m-auto grid w-full max-w-[420px] gap-4 py-10">
            <div>
              <h1 className="text-[40px] font-semibold leading-[1.05] tracking-[-0.04em]">Sign in</h1>
              <p className="mt-2 text-[15px] text-soft">Circulars, policy and live rules, checked against each other.</p>
            </div>
            <label className="grid gap-1.5 text-[13px] font-semibold">E-mail
              <input className="input !h-12" type="email" autoComplete="off" value={email} placeholder={USERS.accounts[1]?.email} aria-invalid={!!error} aria-describedby={error ? "email-error" : undefined} onChange={(e) => { setEmail(e.target.value); setError(null); }} />
              {error && <span id="email-error" role="alert" className="text-bad">{error}</span>}
            </label>
            <label className="grid gap-1.5 text-[13px] font-semibold">Password
              <span className="relative block">
                <input className="input !h-12 !pr-12" type={show ? "text" : "password"} autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} onClick={() => setShow(!show)} className="absolute right-1.5 top-1.5 grid size-9 place-items-center rounded-full border-0 bg-transparent text-soft">{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
              </span>
            </label>
            <Button kind="main" type="submit" className="!h-12">Sign in</Button>
            <p className="text-center text-[12.5px] text-quiet">This is a demo. Do not type a real password.</p>
          </form>
        </section>
      </div>
    </main>
  );
}

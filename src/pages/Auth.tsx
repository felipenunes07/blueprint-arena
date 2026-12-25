import { Eye, EyeOff } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, Redirect, useSearch } from "wouter";
import { api, messageOf, useAuth, type User } from "../api.ts";
import { BRAND, Brand } from "../ui.tsx";

/** Only same-site paths, so a crafted link can't send people elsewhere after sign-in. */
const safeNext = (value: string | null) => (value && /^\/(?![/\\])/.test(value) ? value : "/dashboard");

export function AuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
  const { user, setUser } = useAuth();
  const search = useSearch();
  const next = safeNext(new URLSearchParams(search).get("next"));
  const signingIn = mode === "sign-in";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [askPassword, setAskPassword] = useState(!signingIn);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const other = `${signingIn ? "/sign-up" : "/sign-in"}${search ? `?${search}` : ""}`;

  if (user) return <Redirect to={next} replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!askPassword) return setAskPassword(true);
    setBusy(true);
    try {
      setUser((await api<{ user: User }>("POST", `/${mode}`, { email, password })).user);
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <div className="glass auth-head"><Brand /><Link href={other} className="btn ghost">{signingIn ? "Create account" : "Sign in"}</Link></div>
      <div className="auth-card">
        <form onSubmit={submit}>
          <h1>{signingIn ? `Sign in to ${BRAND.first} ${BRAND.second}` : "Create your account"}</h1>
          <p>{signingIn ? "Welcome back. Sign in to continue." : "Enter an email and password to get started."}</p>
          <button type="button" className="google" disabled><b>G</b> Google sign-in isn't set up yet</button>
          <div className="or">or</div>
          <label htmlFor="email">Email address</label>
          <input id="email" type="email" autoComplete="email" required autoFocus placeholder="Enter your email address" value={email} onChange={(e) => setEmail(e.target.value)} />
          {askPassword && (
            <>
              <label htmlFor="password">Password</label>
              <div className="password">
                <input id="password" type={visible ? "text" : "password"} required autoFocus={signingIn} minLength={signingIn ? undefined : 8} maxLength={200}
                  autoComplete={signingIn ? "current-password" : "new-password"} placeholder={signingIn ? "Enter your password" : "At least 8 characters"}
                  value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "Hide password" : "Show password"}>{visible ? <EyeOff size={16} /> : <Eye size={16} />}</button>
              </div>
            </>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="submit" disabled={busy}>{busy ? "One moment…" : "Continue"}</button>
        </form>
        <div className="auth-foot">{signingIn ? "Don't have an account?" : "Already have an account?"} <Link href={other}>{signingIn ? "Sign up" : "Sign in"}</Link></div>
      </div>
    </main>
  );
}

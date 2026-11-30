"use client";

import { ArrowRight, Eye, EyeOff } from "lucide-react";
import Image from "next/image";
import { SiteMenu } from "@/app/components/site-menu";
import { type FormEvent, useEffect, useState } from "react";
import { Noise } from "@/app/components/noise";

type Mode = "login" | "register";
type Props = { mode: Mode };

type AuthResult = { user?: { username?: string }; detail?: string; title?: string };

async function submitCredentials(mode: Mode, data: FormData): Promise<AuthResult> {
  const csrfResponse = await fetch("/api/auth/csrf", { credentials: "same-origin", cache: "no-store" });
  if (!csrfResponse.ok) throw new Error("Could not connect to the authentication service. Please try again.");
  const csrf: { token: string; headerName: string } = await csrfResponse.json();
  const values = Object.fromEntries(data.entries());
  const response = await fetch(`/api/auth/${mode}`, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token }, body: JSON.stringify(values) });
  const result: AuthResult = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.detail || result.title || "Something went wrong. Please try again.");
  return result;
}

export function AccountForm({ mode }: Props) {
  const register = mode === "register";
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [providers, setProviders] = useState<{ csrfToken: string; providers: string[] } | null>(null);
  useEffect(() => {
    const oauthError = new URLSearchParams(window.location.search).get("oauth_error");
    if (oauthError === "cancelled" || oauthError === "sign_in_failed") {
      setError(oauthError === "cancelled" ? "Provider sign-in was cancelled." : "Provider sign-in failed. Please try again.");
      window.history.replaceState(null, "", window.location.pathname);
    }
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined;
    const loadProviders = async () => {
      try {
        const response = await fetch("/oauth/providers", { credentials: "same-origin", signal: controller.signal });
        if (!response.ok) throw new Error("Provider service unavailable");
        const value = await response.json();
        if (!value || !Array.isArray(value.providers) || typeof value.csrfToken !== "string") throw new Error("Invalid provider response");
        setProviders(value);
      } catch {
        if (!controller.signal.aborted) retry = setTimeout(loadProviders, 5000);
      }
    };
    void loadProviders();
    return () => { controller.abort(); if (retry) clearTimeout(retry); };
  }, []);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const passwordLength = Array.from(String(data.get("password") || "")).length;
    if (register && (passwordLength < 12 || passwordLength > 128)) {
      setError("Your password must contain 12–128 characters.");
      return;
    }
    setBusy(true); setError("");
    try { await submitCredentials(mode, data); setSignedIn(true); }
    catch (problem) { setError(problem instanceof Error ? problem.message : "Something went wrong. Please try again."); }
    finally { setBusy(false); }
  };
  return (
    <main className="auth-page">
      <Noise animated={false} />
      <header className="auth-header">
        <a href="/" aria-label="Hypertube home" className="font-display text-3xl leading-none font-black tracking-wide uppercase md:text-4xl">Hypertube</a>
        <SiteMenu />
      </header>
      <section className={`auth-form-section${register ? "" : " auth-form-section-centered"}`} aria-labelledby="auth-title">
        <h1 id="auth-title">{register ? "Register" : "Login"}</h1>
        <div className="auth-form-wrap">
          {signedIn ? <div className="auth-success" role="status"><p>You're signed in.</p><a href="/">Return to the home page <ArrowRight size={16} /></a></div> : (
            <form onSubmit={submit} className="auth-form">
              {register && <div className="auth-name-row"><label>First name<input name="firstName" autoComplete="given-name" required /></label><label>Last name<input name="lastName" autoComplete="family-name" required /></label></div>}
              {register && <label>Email<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>}
              <label>Username<input name="username" autoComplete="username" required /></label>
              <div><label htmlFor="password">Password</label><div className="auth-password"><input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete={register ? "new-password" : "current-password"} required /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></div>
              {!register && <a className="auth-forgot" href="/reset-password">Forgot password?</a>}
              {register && <p className="auth-hint">Use 12–128 characters for your password.</p>}
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button className="auth-submit" disabled={busy} type="submit">{busy ? "Please wait…" : <>{register ? "Create account" : "Sign in"}<ArrowRight size={17} /></>}</button>
            </form>
          )}
          {!signedIn && <p className="auth-switch">{register ? "Already have an account?" : "New here?"} <a href={register ? "/login" : "/register"}>{register ? "Sign in" : "Create an account"}</a></p>}
          {!signedIn && <div className="auth-providers">
            <div className="auth-divider">Or continue with</div>
            <div className="auth-provider-row">
              {([{ label: "Google", id: "google_oauth2" }, { label: "42", id: "marvin" }] as const).map(({ label, id }) => (
                <form key={id} method="post" action={`${process.env.NEXT_PUBLIC_AUTH_URL || "http://localhost:4567"}/auth/${id}`}>
                  <input type="hidden" name="authenticity_token" value={providers?.csrfToken || ""} />
                  <input type="hidden" name="web_login" value="true" />
                  <button type="submit" disabled={!providers?.providers.includes(id)}><Image src={id === "marvin" ? "/icons/42.svg" : "/icons/google.svg"} alt="" width={20} height={20} />{label}</button>
                </form>
              ))}
            </div>
            {!providers && <p className="auth-hint">Provider sign-in is unavailable until the authentication service is running.</p>}
            {providers && providers.providers.length === 0 && <p className="auth-hint">Provider sign-in is not configured.</p>}
          </div>}
        </div>
      </section>
    </main>
  );
}

"use client";

import { ArrowRight, Eye, EyeOff } from "lucide-react";
import Image from "next/image";
import { SiteMenu } from "@/app/components/site-menu";
import { type FormEvent, useEffect, useState } from "react";
import { Noise } from "@/app/components/noise";

type Mode = "login" | "register";
type Props = { mode: Mode };

const providerOptions = [
  { label: "Google", id: "google_oauth2" },
  { label: "42", id: "marvin" },
] as const;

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

function registrationFieldError(name: string, input: string): string | undefined {
  if (name === "firstName" || name === "lastName") {
    if (!input.trim() || input.includes("\0") || Array.from(input).length > 128) {
      return "Enter a name of up to 128 characters.";
    }
  }
  if (name === "username") {
    const username = input.normalize("NFC");
    if (Array.from(username).length < 3 || Array.from(username).length > 30 || !/^[\p{L}\p{Nd}_]+$/u.test(username)) {
      return "Use 3–30 letters, digits, or underscores.";
    }
  }
  if (name === "password" && (Array.from(input).length < 12 || Array.from(input).length > 128)) {
    return "Use 12–128 characters for your password.";
  }
  return undefined;
}

export function AccountForm({ mode }: Props) {
  const register = mode === "register";
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [providerStatus, setProviderStatus] = useState<"loading" | "ready" | "error">("loading");
  const [providerAttempt, setProviderAttempt] = useState(0);
  const [providers, setProviders] = useState<{ csrfToken: string; providers: string[] } | null>(null);
  const unavailableProviders = providerStatus === "ready"
    ? providerOptions.filter(provider => !providers?.providers.includes(provider.id))
    : [];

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
        const response = await fetch(`/oauth/providers?attempt=${providerAttempt}`, { credentials: "same-origin", signal: controller.signal });
        if (!response.ok) throw new Error("Provider service unavailable");
        const value = await response.json();
        if (!value || !Array.isArray(value.providers) || typeof value.csrfToken !== "string") throw new Error("Invalid provider response");
        setProviders(value);
        setProviderStatus("ready");
      } catch {
        if (!controller.signal.aborted) {
          setProviderStatus("error");
          retry = setTimeout(loadProviders, 5000);
        }
      }
    };
    void loadProviders();
    return () => { controller.abort(); if (retry) clearTimeout(retry); };
  }, [providerAttempt]);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const errors: Record<string, string> = {};
    if (register) {
      for (const field of ["firstName", "lastName", "username", "password"]) {
        const fieldError = registrationFieldError(field, String(data.get(field) || ""));
        if (fieldError) errors[field] = fieldError;
      }
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      const firstField = event.currentTarget.elements.namedItem(Object.keys(errors)[0]);
      if (firstField instanceof HTMLElement) firstField.focus();
      return;
    }
    setBusy(true); setError("");
    try { await submitCredentials(mode, data); window.location.assign("/library"); }
    catch (problem) {
      setError(problem instanceof TypeError
        ? "Could not connect to the authentication service. Please try again."
        : problem instanceof Error ? problem.message : "Something went wrong. Please try again.");
    }
    finally { setBusy(false); }
  };
  return (
    <main className="auth-page">
      <Noise animated={false} />
      <header className="auth-header">
        <a href="/" aria-label="Hypertube home" className="font-display text-3xl leading-none font-black tracking-wide uppercase md:text-4xl">Hypertube</a>
        <SiteMenu />
      </header>
      <section className="auth-form-section auth-form-section-centered" aria-labelledby="auth-title">
        <h1 id="auth-title">{register ? "Register" : "Login"}</h1>
        <div className="auth-form-wrap">
          <div className="auth-providers">
            <div className="auth-divider">Continue with</div>
            <div className="auth-provider-row">
              {providerOptions.map(({ label, id }) => (
                <form key={id} method="post" action={`${process.env.NEXT_PUBLIC_AUTH_URL || "http://localhost:4567"}/auth/${id}`}>
                  <input type="hidden" name="authenticity_token" value={providers?.csrfToken || ""} />
                  <input type="hidden" name="web_login" value="true" />
                  <button type="submit" disabled={providerStatus !== "ready" || !providers?.providers.includes(id)}
                    aria-describedby={providerStatus === "ready" && !providers?.providers.includes(id) ? "provider-availability" : undefined}><Image src={id === "marvin" ? "/icons/42.svg" : "/icons/google.svg"} alt="" width={20} height={20} />{label}</button>
                </form>
              ))}
            </div>
            {providerStatus === "loading" && <p className="auth-provider-status" role="status">Loading sign-in options…</p>}
            {providerStatus === "error" && <p className="auth-provider-status" role="status">Sign-in options are unavailable. <button type="button" onClick={() => { setProviderStatus("loading"); setProviderAttempt((attempt) => attempt + 1); }}>Try again</button></p>}
            {unavailableProviders.length > 0 && <p id="provider-availability" className="auth-provider-status" role="status">
              {unavailableProviders.map(provider => provider.label).join(" and ")} sign-in is unavailable.
            </p>}
          </div>
          <p className="auth-method-divider">Or continue with your username</p>
          {register && <p className="auth-required">All fields are required.</p>}
            <form onSubmit={submit} onInput={event => {
              if (!(event.target instanceof HTMLInputElement)) return;
              const { name, value } = event.target;
              setFieldErrors(previous => {
                if (!previous[name] || registrationFieldError(name, value)) return previous;
                const next = { ...previous };
                delete next[name];
                return next;
              });
              setError("");
            }} className="auth-form">
              {register && <div className="auth-name-row">{([ ["firstName", "First name", "given-name"], ["lastName", "Last name", "family-name"] ] as const).map(([name, label, autocomplete]) => <label key={name}>{label}<input name={name} autoComplete={autocomplete} required aria-invalid={!!fieldErrors[name]} aria-describedby={fieldErrors[name] ? `${name}-error` : undefined} />{fieldErrors[name] && <span id={`${name}-error`} className="auth-field-error">{fieldErrors[name]}</span>}</label>)}</div>}
              {register && <label>Email<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>}
              <label>Username<input name="username" autoComplete="username" required aria-invalid={!!fieldErrors.username} aria-describedby={register ? "username-hint" : undefined} />{register && <span id="username-hint" className={fieldErrors.username ? "auth-field-error" : "auth-field-hint"}>{fieldErrors.username || "3–30 letters, digits, or underscores."}</span>}</label>
              <div><label htmlFor="password">Password</label><div className="auth-password"><input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete={register ? "new-password" : "current-password"} aria-invalid={!!fieldErrors.password} aria-describedby={register ? "password-hint" : undefined} required /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></div>
              {!register && <a className="auth-forgot" href="/reset-password">Forgot password?</a>}
              {register && <p id="password-hint" className={fieldErrors.password ? "auth-field-error" : "auth-hint"}>{fieldErrors.password || "Use 12–128 characters for your password."}</p>}
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button className="auth-submit" disabled={busy} type="submit">{busy ? "Please wait…" : <>{register ? "Create account" : "Sign in"}<ArrowRight size={17} /></>}</button>
            </form>
          <p className="auth-switch">{register ? "Already have an account?" : "New here?"} <a href={register ? "/login" : "/register"}>{register ? "Sign in" : "Create an account"}</a></p>

        </div>
      </section>
    </main>
  );
}

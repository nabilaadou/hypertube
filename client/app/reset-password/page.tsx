"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Noise } from "../components/noise";

export default function ResetPasswordPage() {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token") || "");
    if (window.location.search) window.history.replaceState(null, "", "/reset-password");
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const passwordLength = Array.from(String(values.password || "")).length;
    if (token && (passwordLength < 12 || passwordLength > 128)) { setError("Your password must contain 12–128 characters."); return; }
    setBusy(true); setError("");
    try {
      const csrfResponse = await fetch("/api/auth/csrf", { credentials: "same-origin", cache: "no-store" });
      if (!csrfResponse.ok) throw new Error("Could not connect to the authentication service.");
      const csrf: { headerName: string; token: string } = await csrfResponse.json();
      const response = await fetch(`/api/auth/password-reset/${token ? "confirm" : "request"}`, {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: JSON.stringify(token ? { token, password: values.password } : { email: values.email }),
      });
      if (!response.ok) {
        const result: { detail?: string } = await response.json().catch(() => ({}));
        throw new Error(result.detail || "Unable to process your request. Please try again.");
      }
      setDone(true);
    } catch (problem) { setError(problem instanceof Error ? problem.message : "Please try again."); }
    finally { setBusy(false); }
  }
  return <main className="placeholder-page">
    <Noise animated={false} /><a href="/login" className="placeholder-home">← Login</a>
    <div className="placeholder-content auth-callback">
      <h1>{token ? "Choose a new password" : "Reset your password"}</h1>
      {done ? <p role="status">{token ? "Your password has been updated and you're signed in." : "If an account exists for that email, a reset link has been sent."}</p> : <form className="auth-form" onSubmit={submit}>
        {token ? <label>New password<input name="password" type="password" autoComplete="new-password" required /></label> : <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : token ? "Update password" : "Send reset link"}</button>
      </form>}
    </div>
  </main>;
}

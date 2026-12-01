"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Noise } from "../../components/noise";

type Stage = "loading" | "profile_required" | "link_required" | "complete" | "error";
type Result = { status?: string; detail?: string; title?: string };

function outcome(result: Result): Stage {
  return result.status === "profile_required" || result.status === "link_required" ? result.status : "complete";
}

async function request(path: string, code: string, values?: Record<string, FormDataEntryValue>) {
  const headers: Record<string, string> = {};
  if (values) {
    const csrfResponse = await fetch("/api/auth/csrf", { credentials: "same-origin", cache: "no-store" });
    if (!csrfResponse.ok) throw new Error("Could not connect to the authentication service.");
    const csrf: { token: string; headerName: string } = await csrfResponse.json();
    headers[csrf.headerName] = csrf.token;
    headers["Content-Type"] = "application/json";
  }
  const response = await fetch(`/api/auth/login-handoffs/${path}?code=${encodeURIComponent(code)}`, {
    method: "POST", credentials: "same-origin", headers, body: values ? JSON.stringify(values) : undefined,
  });
  const result: Result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.detail || result.title || "Sign-in could not be completed. Please try again.");
  return result;
}

export default function OAuthCallbackPage() {
  const started = useRef(false);
  const code = useRef("");
  const [stage, setStage] = useState<Stage>("loading");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    code.current = new URLSearchParams(window.location.search).get("code") || "";
    window.history.replaceState(null, "", "/auth/callback");
    if (!code.current) { setMessage("The sign-in link is missing or expired. Please try again."); setStage("error"); return; }
    request("complete", code.current).then((result) => setStage(outcome(result))).catch((error: unknown) => { setMessage(error instanceof Error ? error.message : "Sign-in could not be completed."); setStage("error"); });
  }, []);
  useEffect(() => {
    if (stage === "complete") window.location.replace("/library");
  }, [stage]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true); setMessage("");
    try { setStage(outcome(await request(stage === "link_required" ? "link" : "profile", code.current, values))); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Please try again."); }
    finally { setBusy(false); }
  }
  return (
    <main className="placeholder-page">
      <Noise animated={false} />
      <a href="/" className="placeholder-home">← Home</a>
      <div className="placeholder-content auth-callback">
        <h1>{stage === "profile_required" ? "Complete your profile" : stage === "link_required" ? "Link your account" : stage === "complete" ? "You're signed in" : stage === "error" ? "Sign-in unavailable" : "Signing you in"}</h1>
        {stage === "loading" && <p role="status">Please wait…</p>}
        {stage === "complete" && <p role="status">Opening your library…</p>}
        {stage === "error" && <p><a href="/login">Return to login</a></p>}
        {(stage === "profile_required" || stage === "link_required") && <form className="auth-form" onSubmit={submit}>
          {stage === "profile_required" && <><p>Choose your account details to continue.</p><div className="auth-name-row"><label>First name<input name="firstName" autoComplete="given-name" required maxLength={128} /></label><label>Last name<input name="lastName" autoComplete="family-name" required maxLength={128} /></label></div><label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} /></label></>}
          {stage === "link_required" && <p>Enter your existing account details to link this provider.</p>}
          <label>Username<input name="username" autoComplete="username" required maxLength={120} /></label>
          {stage === "link_required" && <label>Password<input name="password" type="password" autoComplete="current-password" required maxLength={128} /></label>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : "Continue"}</button>
        </form>}
        {message && <p className="auth-error" role="alert">{message}</p>}
      </div>
    </main>
  );
}

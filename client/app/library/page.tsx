"use client";

import { useEffect, useState } from "react";
import Hero13 from "@/components/originkit/hero-13";
import { Noise } from "../components/noise";
import { SiteMenu } from "../components/site-menu";

type Status = "loading" | "signed-in" | "error";

export default function LibraryPage() {
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    const controller = new AbortController();
    async function checkSession() {
      try {
        let response = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store", signal: controller.signal });
        if (response.status === 401) {
          const csrfResponse = await fetch("/api/auth/csrf", { credentials: "same-origin", cache: "no-store", signal: controller.signal });
          if (!csrfResponse.ok) throw new Error("Authentication unavailable");
          const csrf: { token: string; headerName: string } = await csrfResponse.json();
          response = await fetch("/api/auth/refresh", { method: "POST", credentials: "same-origin", headers: { [csrf.headerName]: csrf.token }, signal: controller.signal });
        }
        if (response.status === 401 || response.status === 403) {
          window.location.replace("/login");
          return;
        }
        if (!response.ok) throw new Error("Authentication unavailable");
        setStatus("signed-in");
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }
    void checkSession();
    return () => controller.abort();
  }, []);

  return <main className="library-page">
    <Noise animated={false} />
    <header className="library-header">
      <a href="/" className="font-display text-3xl leading-none font-black tracking-wide uppercase md:text-4xl">Hypertube</a>
      <nav className="library-navigation" aria-label="Library navigation">
        <a href="/">Home</a>
        <SiteMenu />
      </nav>
    </header>
    {status === "signed-in" ? <Hero13 /> : <div className="library-message" role="status">{status === "loading" ? "Opening your library…" : <>Unable to connect. <button type="button" onClick={() => window.location.reload()}>Try again</button></>}</div>}
    <footer className="library-footer">Hypertube</footer>
  </main>;
}

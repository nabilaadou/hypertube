"use client";

// Smoke shader and split layout adapted from Smoke Login by Aakash Mehra.
import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Noise } from "@/app/components/noise";

type Mode = "login" | "register";
type Props = { mode: Mode };

const vertex = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
const fragment = `
precision highp float;
uniform vec2 uRes; uniform float uTime; uniform vec2 uMouse;
float hash(vec2 p){p=fract(p*vec2(234.34,435.345));p+=dot(p,p+34.23);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 r=mat2(.8,.6,-.6,.8);for(int i=0;i<5;i++){v+=a*noise(p);p=r*p*2.02+vec2(1.7,9.2);a*=.5;}return v;}
void main(){vec2 uv=gl_FragCoord.xy/uRes;float ar=uRes.x/uRes.y;vec2 p=vec2(uv.x*ar,uv.y)*1.25;float t=uTime*.07;
vec2 d=p-vec2(uMouse.x*ar,uMouse.y)*1.25;float k=exp(-dot(d,d)*1.6);p+=vec2(-d.y,d.x)*k*.55;
vec2 q=vec2(fbm(p+vec2(0.,t)),fbm(p+vec2(5.2,1.3)-t*.8));vec2 r=vec2(fbm(p+3.*q+vec2(1.7,9.2)+t*1.2),fbm(p+3.*q+vec2(8.3,2.8)-t));
float f=fbm(p+2.6*r+vec2(t*.4,-t*.3));float smoke=smoothstep(.3,.85,f);smoke*=smoke;
float vein=(1.-smoothstep(.0,.04,abs(f-.58)))*smoothstep(.42,.62,r.y);
vec3 col=vec3(.055,.036,.075)+vec3(.55,.44,.66)*smoke*.65+vec3(.46,.26,.68)*vein*.6;
col+=(hash(gl_FragCoord.xy+fract(t))-.5)/255.;gl_FragColor=vec4(col,1.);}`;

function SmokeCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext("webgl", { antialias: false, alpha: false, depth: false });
    if (!canvas || !gl) return;
    const compile = (kind: number, source: string) => {
      const shader = gl.createShader(kind);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { gl.deleteShader(shader); return null; }
      return shader;
    };
    const vs = compile(gl.VERTEX_SHADER, vertex);
    const fs = compile(gl.FRAGMENT_SHADER, fragment);
    const program = gl.createProgram();
    if (!vs || !fs || !program) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      if (program) gl.deleteProgram(program);
      return;
    }
    gl.attachShader(program, vs); gl.attachShader(program, fs); gl.bindAttribLocation(program, 0, "a"); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteShader(vs); gl.deleteShader(fs); gl.deleteProgram(program); return; }
    const activateProgram = gl.useProgram.bind(gl);
    activateProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const res = gl.getUniformLocation(program, "uRes");
    const time = gl.getUniformLocation(program, "uTime");
    const pointer = gl.getUniformLocation(program, "uMouse");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mouse = { x: 0.7, y: 0.4, tx: 0.7, ty: 0.4 };
    const started = performance.now();
    let raf = 0;
    let previous = 0;
    let elapsed = 40;
    const draw = () => { gl.uniform2f(res, canvas.width, canvas.height); gl.uniform1f(time, elapsed); gl.uniform2f(pointer, mouse.x, mouse.y); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - previous < 32) return;
      const dt = Math.min((now - previous) / 1000, 0.1); previous = now; elapsed = 40 + (now - started) / 1000;
      mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 2.2); mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 2.2); draw();
    };
    const play = () => { cancelAnimationFrame(raf); if (reduce.matches) draw(); else raf = requestAnimationFrame(loop); };
    const move = (event: PointerEvent) => { const bounds = canvas.getBoundingClientRect(); mouse.tx = (event.clientX - bounds.left) / bounds.width; mouse.ty = 1 - (event.clientY - bounds.top) / bounds.height; };
    const observer = new ResizeObserver(() => { const scale = Math.min(window.devicePixelRatio || 1, 2) * 0.4; canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale)); canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale)); gl.viewport(0, 0, canvas.width, canvas.height); draw(); });
    observer.observe(canvas); canvas.addEventListener("pointermove", move); reduce.addEventListener("change", play); play();
    return () => { cancelAnimationFrame(raf); observer.disconnect(); canvas.removeEventListener("pointermove", move); reduce.removeEventListener("change", play); gl.deleteBuffer(buffer); gl.deleteProgram(program); gl.deleteShader(vs); gl.deleteShader(fs); };
  }, []);
  return <canvas ref={ref} inert className="absolute inset-0 size-full" />;
}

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

export function SmokeLogin({ mode }: Props) {
  const register = mode === "register";
  const reduce = useReducedMotion();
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
  const rise = (index: number) => ({ initial: { opacity: 0, y: reduce ? 0 : 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: reduce ? 0 : 0.6, delay: reduce ? 0 : index * 0.07 } });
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
      <section className="auth-art" aria-label="Hypertube cinema">
        <div className="auth-art-sheet auth-art-sheet-one" aria-hidden="true" />
        <div className="auth-art-sheet auth-art-sheet-two" aria-hidden="true" />
        <div className="auth-art-surface">
          <SmokeCanvas />
          <a href="/" className="auth-brand">HYPERTUBE</a>
          <div className="auth-art-caption"><p>Every story starts somewhere.</p><span className="auth-art-note">Make yourself at home.</span></div>
        </div>
      </section>
      <section className="auth-form-section">
        <a href="/" className="auth-home">← Home</a>
        <div className="auth-form-wrap">
          <motion.h1 {...rise(0)}>{register ? "Create your account" : "Welcome back"}</motion.h1>
          <motion.p {...rise(1)} className="auth-subtitle">{register ? "Your next favorite story is waiting." : "Sign in to continue your story."}</motion.p>
          {signedIn ? <div className="auth-success" role="status"><p>You're signed in.</p><a href="/">Return to the home page <ArrowRight size={16} /></a></div> : (
            <motion.form {...rise(2)} onSubmit={submit} className="auth-form">
              {register && <div className="auth-name-row"><label>First name<input name="firstName" autoComplete="given-name" required /></label><label>Last name<input name="lastName" autoComplete="family-name" required /></label></div>}
              {register && <label>Email<input name="email" type="email" autoComplete="email" maxLength={254} placeholder="you@example.com" required /></label>}
              <label>Username<input name="username" autoComplete="username" placeholder="Your username" required /></label>
              <label>Password<div className="auth-password"><input name="password" type={showPassword ? "text" : "password"} autoComplete={register ? "new-password" : "current-password"} placeholder="••••••••" required /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
              {!register && <a className="auth-forgot" href="/reset-password">Forgot password?</a>}
              {register && <p className="auth-hint">Use 12–128 characters for your password.</p>}
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button className="auth-submit" disabled={busy} type="submit">{busy ? <LoaderCircle className="auth-spinner" size={18} /> : <>{register ? "Create account" : "Sign in"}<ArrowRight size={17} /></>}</button>
            </motion.form>
          )}
          {!signedIn && <p className="auth-switch">{register ? "Already have an account?" : "New here?"} <a href={register ? "/login" : "/register"}>{register ? "Sign in" : "Create an account"}</a></p>}
          {!signedIn && <div className="auth-providers">
            <div className="auth-divider"><span className="auth-divider-line" />Or continue with<span className="auth-divider-line" /></div>
            <div className="auth-provider-row">
              {([{ label: "Google", id: "google_oauth2" }, { label: "42", id: "marvin" }] as const).map(({ label, id }) => (
                <form key={id} method="post" action={`${process.env.NEXT_PUBLIC_AUTH_URL || "http://localhost:4567"}/auth/${id}`}>
                  <input type="hidden" name="authenticity_token" value={providers?.csrfToken || ""} />
                  <input type="hidden" name="web_login" value="true" />
                  <button type="submit" disabled={!providers?.providers.includes(id)}>{label}</button>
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

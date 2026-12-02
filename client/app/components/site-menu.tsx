"use client";

import gsap from "gsap";
import { useLenis } from "lenis/react";
import { useLayoutEffect, useRef, useState } from "react";
import { Noise } from "./noise";

const links = [
  { label: "Home", href: "/" },
  { label: "Library", href: "/library" },
  { label: "Login", href: "/login" },
  { label: "Register", href: "/register" },
  { label: "Meet the team", href: "/team" },
];

function MenuOverlay({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const animationRef = useRef<gsap.core.Timeline | null>(null);
  const lenis = useLenis();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const resumeScroll = Boolean(lenis && !lenis.isStopped);
    if (resumeScroll) lenis?.stop();
    if (!dialog.open) dialog.showModal();
    closeRef.current?.focus();
    let animation: gsap.core.Timeline | undefined;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      animation = gsap.timeline({ onReverseComplete: () => dialog.close() })
        .from(dialog, { opacity: 0, duration: 0.45, ease: "power2.out" })
        .from(dialog.querySelectorAll(".site-menu-link"), { opacity: 0, y: 22, duration: 0.45, stagger: 0.08, ease: "power2.out" }, 0.18);
      animationRef.current = animation;
    }
    return () => {
      animationRef.current = null;
      animation?.revert();
      if (resumeScroll) lenis?.start();
    };
  }, [lenis]);

  function dismiss() {
    if (animationRef.current) animationRef.current.reverse();
    else dialogRef.current?.close();
  }

  return (
    <dialog ref={dialogRef} className="site-menu" aria-label="Site navigation" data-lenis-prevent
      onCancel={(event) => { event.preventDefault(); dismiss(); }} onClose={onClose}>
      <Noise animated={false} />
      <a className="site-menu-brand" href="/" aria-label="Hypertube home">
        <span className="sr-only">Hypertube home</span>
        <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" width="32" height="32">
          <path d="M6 6v28m28-28v28M6 12l14 9 14-9M6 22l14 9 14-9" stroke="currentColor" strokeWidth="3.5" strokeLinecap="square" />
        </svg>
      </a>
      <button ref={closeRef} className="site-menu-close" type="button" aria-label="Close menu" onClick={dismiss}>×</button>
      <nav className="site-menu-nav" aria-label="Main navigation">
        {links.map(({ label, href }) => <a className="site-menu-link" href={href} key={href}>{label}</a>)}
      </nav>
    </dialog>
  );
}

export function SiteMenu() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button ref={buttonRef} className="site-menu-trigger" type="button" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
        <span aria-hidden="true" /><span className="site-menu-trigger-offset" aria-hidden="true" />
      </button>
      {open && <MenuOverlay onClose={() => { setOpen(false); buttonRef.current?.focus({ preventScroll: true }); }} />}
    </>
  );
}

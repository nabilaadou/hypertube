"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLenis } from "lenis/react";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import GalleryTunnel from "./gallery-tunnel";
import { shuffleLibrary, type LibraryPoster } from "./library-posters";
import { unfoldStart, type PosterTransition } from "./poster-handoff";

gsap.registerPlugin(useGSAP, ScrollTrigger);
const tunnelColors = ["#201729", "#2b2033", "#18121e"];

function PosterPreview({ poster, dismiss }: { poster: LibraryPoster; dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const lenis = useLenis();
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    lenis?.stop();
    return () => {
      element?.close();
      lenis?.start();
    };
  }, [lenis]);
  return (
    <dialog ref={dialog} className="library-preview" aria-labelledby="preview-title" onClose={e => {
      if (!e.currentTarget.open) dismiss();
    }} data-lenis-prevent>
      <Image unoptimized src={poster.src} alt="" width={480} height={720} />
      <div><h2 id="preview-title">{poster.title}</h2>
        <button type="button" onClick={() => dialog.current?.close()}>Close</button>
      </div>
    </dialog>
  );
}

export function Section20Hero() {
  const [posters, setPosters] = useState<LibraryPoster[]>([]);
  const [motion, setMotion] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [selected, setSelected] = useState<LibraryPoster | null>(null);
  const stage = useRef<HTMLElement>(null);
  const catalog = useRef<HTMLDivElement>(null);
  const transition = useRef<PosterTransition>({ progress: 0, targets: [] });
  const skipFlight = useRef<(() => void) | null>(null);
  const lenis = useLenis();
  const images = useMemo(() => posters.map(poster => poster.src), [posters]);
  const onUnavailable = useCallback(() => setUnavailable(true), []);
  const animated = motion && !unavailable && posters.length > 0;

  const CatalogHeading = animated ? "h2" : "h1";

  useEffect(() => {
    setPosters(shuffleLibrary());
    const media = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const update = () => setMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useGSAP(() => {
    const section = stage.current;
    const grid = catalog.current;
    if (!animated || !section || !grid || !lenis) return;
    const covers = Array.from(grid.querySelectorAll<HTMLElement>(".library-cover"));
    const title = grid.querySelector("h2");
    const captions = grid.querySelectorAll(".library-caption");
    function measure() {
      if (!section) return;
      const origin = section.getBoundingClientRect();
      const height = section.querySelector(".library-tunnel")?.clientHeight || window.innerHeight;
      const rects = covers.map(cover => cover.getBoundingClientRect());
      transition.current.targets = rects.filter(rect => Math.abs(rect.top - rects[0].top) < 1).map(rect => ({
        x: (rect.left - origin.left + rect.width / 2) / origin.width,
        y: (rect.top - origin.top + rect.height / 2) / height,
        width: rect.width / origin.width, height: rect.height / height,
      }));
    }
    measure();
    grid.inert = true;
    const timeline = gsap.timeline({
      paused: true, defaults: { ease: "none" },
      onUpdate() {
        const p = this.progress();
        transition.current.progress = p;
        grid.inert = p < 1;
      },
    });
    timeline.to(".library-hero-content", { autoAlpha: 0, y: -24, duration: 0.34 }, 0)
      .fromTo([title, ...captions], { opacity: 0 }, { opacity: 1, duration: 0.20 }, 0.8)
      .fromTo(covers, { opacity: 0 }, {
        opacity: 1, duration: 0.08,
        stagger: i => i < transition.current.targets.length ? 0.2 : 0,
      }, 0.72)
      .to(".library-tunnel", { autoAlpha: 0, duration: 0.08 }, 0.92);
    let inFlight = false;
    const flight = gsap.timeline({ paused: true })
      .to(timeline, { progress: unfoldStart, duration: 2, ease: "power1.inOut" })
      .to(timeline, { progress: 1, duration: 1.35, ease: "none" });

    function land(atGrid: boolean) {
      if (!lenis) return;
      lenis.scrollTo(atGrid ? pin.end : pin.start, { immediate: true, force: true });
      lenis.start();
      inFlight = false;
    }

    function launch(forward: boolean) {
      if (inFlight || !lenis || lenis.isStopped) return;
      inFlight = true;
      lenis.stop();
      lenis.scrollTo(forward ? pin.start : pin.end, { immediate: true, force: true });
      if (forward) flight.play();
      else flight.reverse();
    }

    // Reserve a short stretch of native scroll to detect entry from either side.
    // Once crossed, the clock drives the flight even after input stops.
    const pin = ScrollTrigger.create({
      trigger: section, start: "top top", end: "+=80", pin: true, onRefresh: measure,
    });
    if (window.scrollY >= pin.end) flight.progress(1);
    flight.eventCallback("onComplete", () => land(true));
    flight.eventCallback("onReverseComplete", () => land(false));
    const unsubscribe = lenis.on("scroll", ({ scroll }) => {
      if (flight.progress() === 0 && scroll > pin.start) launch(true);
      else if (flight.progress() === 1 && scroll < pin.end) launch(false);
    });
    skipFlight.current = () => {
      inFlight = true;
      flight.pause().progress(1, true);
      transition.current.progress = 1;
      grid.inert = false;
      land(true);
      grid.querySelector("button")?.focus({ preventScroll: true });
    };
    ScrollTrigger.refresh();
    return () => {
      unsubscribe();
      if (inFlight) lenis.start();
      grid.inert = false;
      skipFlight.current = null;
      transition.current = { progress: 0, targets: [] };
    };
  }, { scope: stage, dependencies: [animated, lenis], revertOnUpdate: true });

  return (
    <section ref={stage} className="library-stage">
      {animated && <>
        <div className="library-tunnel" aria-hidden="true">
          <GalleryTunnel images={images} background="#201729" colors={tunnelColors} lineOpacity={0}
            grid={5} speed={30} boost={30} fade={75} label={false} transition={transition} onUnavailable={onUnavailable} />
        </div>
        <div className="library-hero-content">
          <h1>Your next story awaits.</h1><p>Movies and series, all in one place.</p>
          <button type="button" onClick={() => skipFlight.current?.()}>Browse titles <span aria-hidden="true">↓</span></button>
        </div>
      </>}
      <div ref={catalog} className="library-catalog">
        <CatalogHeading>Movies &amp; series</CatalogHeading>
        <div className="library-grid">
          {posters.map(poster => (
            <button key={poster.src} type="button" className="library-card" aria-haspopup="dialog" onClick={() => setSelected(poster)}>
              <span className="library-cover"><Image unoptimized src={poster.src} alt="" width={320} height={480} /></span>
              <span className="library-caption">{poster.title}</span>
            </button>
          ))}
        </div>
      </div>
      {selected && <PosterPreview poster={selected} dismiss={() => setSelected(null)} />}
    </section>
  );
}

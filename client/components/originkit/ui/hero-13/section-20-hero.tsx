"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLenis } from "lenis/react";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import GalleryTunnel from "./gallery-tunnel";
import { shuffleLibrary, type LibraryPoster } from "./library-posters";
import type { PosterTransition } from "./poster-handoff";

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
  const trigger = useRef<ScrollTrigger | null>(null);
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
    if (!animated || !section || !grid) return;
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
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: section, start: "top top", end: () => `+=${window.innerHeight * 1.4}`,
        pin: true, scrub: true, invalidateOnRefresh: true, onRefresh: measure,
      },
      onUpdate() {
        const p = this.progress();
        transition.current.progress = p;
        grid.inert = p < 0.99;
      },
    });
    trigger.current = timeline.scrollTrigger ?? null;
    timeline.to(".library-hero-content", { autoAlpha: 0, y: -24, duration: 0.34 }, 0)
      .fromTo([title, ...captions], { opacity: 0 }, { opacity: 1, duration: 0.20 }, 0.8)
      .fromTo(covers, { opacity: 0 }, {
        opacity: 1, duration: 0.08,
        stagger: i => i < transition.current.targets.length ? 0.2 : 0,
      }, 0.72)
      .to(".library-tunnel", { autoAlpha: 0, duration: 0.08 }, 0.92);
    ScrollTrigger.refresh();
    return () => {
      grid.inert = false;
      trigger.current = null;
      transition.current = { progress: 0, targets: [] };
    };
  }, { scope: stage, dependencies: [animated], revertOnUpdate: true });

  function browse() {
    const end = trigger.current?.end;
    if (end === undefined) return;
    if (lenis) lenis.scrollTo(end + 1, { immediate: true });
    else window.scrollTo(0, end + 1);
    ScrollTrigger.update();
    catalog.current?.querySelector("button")?.focus({ preventScroll: true });
  }

  return (
    <section ref={stage} className="library-stage">
      {animated && <>
        <div className="library-tunnel" aria-hidden="true">
          <GalleryTunnel images={images} background="#201729" colors={tunnelColors} lineOpacity={0}
            grid={5} speed={30} boost={30} fade={75} label={false} transition={transition} onUnavailable={onUnavailable} />
        </div>
        <div className="library-hero-content">
          <h1>Your next story awaits.</h1><p>Movies and series, all in one place.</p>
          <button type="button" onClick={browse}>Browse titles <span aria-hidden="true">↓</span></button>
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

"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLenis } from "lenis/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import GalleryTunnel from "./gallery-tunnel";
import type { LibraryPoster } from "./library-posters";
import { catalogFetch, type CatalogPage, type CatalogType } from "./catalog-api";
import { TitleDetailsDialog } from "./title-details-dialog";
import { PosterImage } from "./poster-image";
import { unfoldStart, type PosterTransition } from "./poster-handoff";

gsap.registerPlugin(useGSAP, ScrollTrigger);
const tunnelColors = ["#201729", "#2b2033", "#18121e"];

export function Section20Hero() {
  const [posters, setPosters] = useState<LibraryPoster[]>([]);
  const [type, setType] = useState<CatalogType>("movie");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadedKey, setLoadedKey] = useState("");
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [tunnelImages, setTunnelImages] = useState<string[]>([]);
  const sentinel = useRef<HTMLDivElement>(null);
  const [motion, setMotion] = useState(false);
  const [heroFinished, setHeroFinished] = useState(false);
  const [returnHint, setReturnHint] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [selected, setSelected] = useState<LibraryPoster | null>(null);
  const stage = useRef<HTMLElement>(null);
  const catalog = useRef<HTMLDivElement>(null);
  const transition = useRef<PosterTransition>({ progress: 0, targets: [] });
  const skipFlight = useRef<(() => void) | null>(null);
  const layoutRefreshing = useRef(false);
  const layoutTimer = useRef(0);

  const pauseScrollTriggers = useCallback(() => {
    layoutRefreshing.current = true;
    window.clearTimeout(layoutTimer.current);
    layoutTimer.current = window.setTimeout(() => { layoutRefreshing.current = false; }, 250);
  }, []);
  const lenis = useLenis();
  const images = useMemo(() => tunnelImages, [tunnelImages]);
  const onUnavailable = useCallback(() => setUnavailable(true), []);
  const animated = motion && !unavailable && tunnelImages.length > 0;

  const CatalogHeading = animated ? "h2" : "h1";

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const update = () => setMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => { setPage(1); setSearch(query.trim()); }, 350);
    return () => window.clearTimeout(timeout);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    const params = new URLSearchParams({ q: search, page: String(page), retry: String(retry) });
    catalogFetch<CatalogPage>(`/api/catalog/${type}?${params}`, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setPosters(previous => page === 1 ? result.results : [
        ...previous,
        ...result.results.filter(item => !previous.some(existing => existing.id === item.id && existing.type === item.type)),
      ]);
      setTotalPages(result.totalPages);
      setLoadedKey(`${type}:${search}`);
      if (page === 1) setTunnelImages(previous => previous.length ? previous : result.results.flatMap(item => {
        const prefix = "https://image.tmdb.org/t/p/w500/";
        if (!item.posterUrl) return [];
        return [item.posterUrl.startsWith(prefix) ? `/tmdb-posters/${item.posterUrl.slice(prefix.length)}` : item.posterUrl];
      }));
      setLoading(false);
    }).catch(() => {
      if (!controller.signal.aborted) { setError(true); setLoading(false); }
    });
    return () => controller.abort();
  }, [type, search, page, retry]);

  useEffect(() => {
    const element = sentinel.current;
    if (!element || (animated && !heroFinished) || loading || error || posters.length === 0 || loadedKey !== `${type}:${search}` || query.trim() !== search || page >= totalPages) return;
    const observer = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) {
        observer.disconnect();
        setPage(current => current + 1);
      }
    }, { rootMargin: "1200px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [loading, error, page, totalPages, posters.length, loadedKey, type, search, query, animated, heroFinished]);

  useEffect(() => {
    const element = catalog.current;
    if (!lenis || !element) return;
    let frame = 0;
    const refreshDimensions = () => lenis.dimensions.resize();
    ScrollTrigger.addEventListener("refreshInit", pauseScrollTriggers);
    ScrollTrigger.addEventListener("refresh", refreshDimensions);
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        lenis.dimensions.resize();
        ScrollTrigger.refresh(true);
      });
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      ScrollTrigger.removeEventListener("refreshInit", pauseScrollTriggers);
      ScrollTrigger.removeEventListener("refresh", refreshDimensions);
      window.clearTimeout(layoutTimer.current);
    };
  }, [lenis, pauseScrollTriggers]);

  useGSAP(() => {
    const section = stage.current;
    const grid = catalog.current;
    if (!animated || !section || !grid || !lenis) return;
    const covers = Array.from(grid.querySelectorAll<HTMLElement>(".library-cover"));
    const title = grid.querySelector("h2");
    const captions = grid.querySelectorAll(".library-caption");
    const controls = grid.querySelector(".library-controls");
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
      .fromTo([title, controls, ...captions], { opacity: 0 }, { opacity: 1, duration: 0.20 }, 0.8)
      .fromTo(covers, { opacity: 0 }, {
        opacity: 1, duration: 0.08,
        stagger: i => i < transition.current.targets.length ? 0.2 : 0,
      }, 0.72)
      .to(".library-tunnel", { autoAlpha: 0, duration: 0.08 }, 0.92);
    let inFlight = false;
    let waitingDialog: HTMLDialogElement | null = null;
    const flight = gsap.timeline({ paused: true })
      .to(timeline, { progress: unfoldStart, duration: 2, ease: "power1.in" })
      .to(timeline, { progress: 1, duration: 1.05, ease: "none" });

    function land(atGrid: boolean) {
      if (!lenis) return;
      lenis.scrollTo(atGrid ? pin.end : pin.start, { immediate: true, force: true });
      setHeroFinished(atGrid);
      inFlight = false;
      const dialog = document.querySelector<HTMLDialogElement>("dialog[open]");
      if (dialog) {
        waitingDialog = dialog;
        dialog.addEventListener("close", resumeAfterDialog, { once: true });
      } else {
        lenis.start();
      }
    }

    function resumeAfterDialog() {
      waitingDialog = null;
      if (!inFlight && !document.querySelector("dialog[open]")) lenis?.start();
    }

    function launch(forward: boolean) {
      if (inFlight || !lenis || lenis.isStopped) return;
      inFlight = true;
      setHeroFinished(false);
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
    let upwardGestures = 0;
    let lastWheel = 0;
    let touchStartY: number | null = null;
    let touchAtTop = false;
    let touchCounted = false;

    function atLibraryTop() {
      return !inFlight && !lenis?.isStopped && flight.progress() === 1 &&
        (lenis?.scroll ?? window.scrollY) <= pin.end + 2;
    }

    function countUpwardGesture() {
      upwardGestures += 1;
      if (upwardGestures >= 2) {
        upwardGestures = 0;
        setReturnHint(false);
        launch(false);
      } else {
        setReturnHint(true);
      }
    }

    function wheel(event: WheelEvent) {
      if (event.ctrlKey || event.deltaY === 0) return;
      const now = performance.now();
      const newGesture = now - lastWheel > 220;
      lastWheel = now;
      if (event.deltaY > 0) {
        upwardGestures = 0;
        setReturnHint(false);
        return;
      }
      if (!atLibraryTop()) return;
      event.preventDefault();
      if (newGesture) countUpwardGesture();
    }

    function touchStart(event: TouchEvent) {
      if (event.touches.length !== 1) return;
      touchStartY = event.touches[0].clientY;
      touchAtTop = atLibraryTop();
      touchCounted = false;
    }

    function touchMove(event: TouchEvent) {
      if (touchStartY === null || event.touches.length !== 1) return;
      const delta = event.touches[0].clientY - touchStartY;
      if (delta < -8) {
        upwardGestures = 0;
        setReturnHint(false);
      }
      if (!touchAtTop || delta <= 8) return;
      event.preventDefault();
      if (!touchCounted) {
        touchCounted = true;
        countUpwardGesture();
      }
    }

    function touchEnd() {
      touchStartY = null;
      touchAtTop = false;
    }

    function keyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement ||
          event.target instanceof HTMLSelectElement || event.target instanceof HTMLElement && event.target.isContentEditable) return;
      if (event.key === "ArrowDown" || event.key === "PageDown" || event.key === "End") {
        upwardGestures = 0;
        setReturnHint(false);
      }
      if (!["ArrowUp", "PageUp", "Home"].includes(event.key) || !atLibraryTop()) return;
      event.preventDefault();
      if (!event.repeat) countUpwardGesture();
    }

    window.addEventListener("wheel", wheel, { capture: true, passive: false });
    window.addEventListener("touchstart", touchStart, { capture: true, passive: true });
    window.addEventListener("touchmove", touchMove, { capture: true, passive: false });
    window.addEventListener("touchend", touchEnd, { capture: true, passive: true });
    window.addEventListener("touchcancel", touchEnd, { capture: true, passive: true });
    window.addEventListener("keydown", keyDown, true);

    const unsubscribe = lenis.on("scroll", ({ scroll }) => {
      if (layoutRefreshing.current) return;
      if (flight.progress() === 0 && scroll > pin.start + 1) launch(true);
      else if (!inFlight && flight.progress() === 1 && scroll < pin.end) {
        lenis.scrollTo(pin.end, { immediate: true });
      }
    });
    skipFlight.current = () => {
      inFlight = true;
      flight.pause().progress(1, true);
      transition.current.progress = 1;
      grid.inert = false;
      land(true);
      grid.querySelector("button")?.focus({ preventScroll: true });
    };
    pauseScrollTriggers();
    ScrollTrigger.refresh();
    return () => {
      unsubscribe();
      waitingDialog?.removeEventListener("close", resumeAfterDialog);
      window.removeEventListener("wheel", wheel, true);
      window.removeEventListener("touchstart", touchStart, true);
      window.removeEventListener("touchmove", touchMove, true);
      window.removeEventListener("touchend", touchEnd, true);
      window.removeEventListener("touchcancel", touchEnd, true);
      window.removeEventListener("keydown", keyDown, true);
      if (inFlight) lenis.start();
      grid.inert = false;
      skipFlight.current = null;
      transition.current = { progress: 0, targets: [] };
    };
  }, { scope: stage, dependencies: [animated, lenis, pauseScrollTriggers], revertOnUpdate: true });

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
        <div className="library-controls">
          <fieldset className="library-filters" aria-label="Catalog type">
            <button type="button" aria-pressed={type === "movie"} onClick={() => { if (type !== "movie") { setLoadedKey(""); setPage(1); setPosters([]); setType("movie"); } }}>Movies</button>
            <button type="button" aria-pressed={type === "tv"} onClick={() => { if (type !== "tv") { setLoadedKey(""); setPage(1); setPosters([]); setType("tv"); } }}>TV shows</button>
          </fieldset>
          <label className="library-search"><span>Search titles</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={type === "movie" ? "Search movies" : "Search TV shows"} /></label>
        </div>
        <div className="library-grid">
          {posters.map((poster, index) => (
            <button key={`${poster.type}-${poster.id}`} type="button" className="library-card" aria-haspopup="dialog" onClick={() => setSelected(poster)}>
              <span className="library-cover"><PosterImage key={poster.posterUrl ?? "missing"} src={poster.posterUrl} title={poster.title} eager={index < 6} /></span>
              <span className="library-caption">{poster.title}</span>
            </button>
          ))}
        </div>
        <p className="sr-only" aria-live="polite">{!loading && !error && posters.length > 0 ? `${posters.length} titles loaded` : ""}</p>
        <div ref={sentinel} className="library-status" role="status">
          {loading ? "Loading titles…" : error ? <>Unable to load titles. <button type="button" onClick={() => setRetry(value => value + 1)}>Try again</button></> : posters.length === 0 ? "No titles found." : null}
        </div>
      </div>
      {returnHint && createPortal(
        <div className="library-return-hint" role="status">
          <span className="library-return-hint-text">Scroll up again to return to the intro.</span>
        </div>,
        document.body,
      )}
      {selected && <TitleDetailsDialog poster={selected} onSelect={setSelected} dismiss={() => setSelected(null)} />}
    </section>
  );
}

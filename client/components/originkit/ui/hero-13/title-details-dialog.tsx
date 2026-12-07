"use client";

import { ArrowUpRight, Play, X } from "lucide-react";
import { useLenis } from "lenis/react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { detailsFor, similarTo } from "./library-details";
import type { LibraryPoster } from "./library-posters";

function TitleContent({ poster, library, onSelect }: {
  poster: LibraryPoster;
  library: LibraryPoster[];
  onSelect: (poster: LibraryPoster) => void;
}) {
  const details = detailsFor(poster);
  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const similar = similarTo(poster, library);

  return (
    <>
      <div className="title-detail-art" aria-hidden="true">
        <Image unoptimized src={poster.src} alt="" fill sizes="(max-width: 48rem) 100vw, 850px" />
        <span />
      </div>
      <div className="title-detail-content">
        <p className="title-detail-type">{details.kind === "series" ? "Series" : "Film"}{details.year && <> <span>·</span> {details.year}</>}</p>
        <h2 id="title-detail-heading">{poster.title}</h2>
        <p className="title-detail-description">{details.description}</p>
        <div className="title-detail-actions">
          <button type="button" className="title-detail-watch" disabled><Play size={16} fill="currentColor" /> Watch</button>
          {details.trailerId ? (
            <a href={`https://www.youtube.com/watch?v=${details.trailerId}`} target="_blank" rel="noopener noreferrer">
              Watch trailer <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          ) : <button type="button" disabled>Watch trailer</button>}
        </div>
        <p className="title-detail-note">Playback is coming soon.{!details.trailerId && " Trailer unavailable."}</p>
        {details.kind === "series" && (
          <section className="title-detail-episodes" aria-labelledby="episodes-heading">
            <div className="title-detail-section-heading"><h3 id="episodes-heading">Episodes</h3><span>Sample selection</span></div>
            <div className="title-detail-selectors">
              <label htmlFor="title-season">Season
                <select id="title-season" value={season} onChange={event => { setSeason(Number(event.target.value)); setEpisode(1); }}>
                  {Array.from({ length: details.seasons }, (_, index) => index + 1).map(number => <option key={number} value={number}>Season {number}</option>)}
                </select>
              </label>
              <label htmlFor="title-episode">Episode
                <select id="title-episode" value={episode} onChange={event => setEpisode(Number(event.target.value))}>
                  {[1, 2, 3].map(number => <option key={number} value={number}>Episode {number}</option>)}
                </select>
              </label>
            </div>
            <p className="title-detail-note">Episode choices are placeholders until the catalog is connected.</p>
          </section>
        )}
        {similar.length > 0 && (
          <section className="title-detail-similar" aria-labelledby="similar-heading">
            <div className="title-detail-section-heading"><h3 id="similar-heading">More like this</h3></div>
            <div className="title-detail-grid">
              {similar.map(item => <button type="button" key={item.src} onClick={() => onSelect(item)} aria-label={`View ${item.title}`}>
                <Image unoptimized src={item.src} alt="" width={200} height={300} />
                <span>{item.title}</span>
              </button>)}
            </div>
          </section>
        )}
      </div>
    </>
  );
}

export function TitleDetailsDialog({ poster, library, onSelect, dismiss }: {
  poster: LibraryPoster;
  library: LibraryPoster[];
  onSelect: (poster: LibraryPoster) => void;
  dismiss: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const startedOnBackdrop = useRef(false);
  const lenis = useLenis();

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    closeButton.current?.focus();
    lenis?.stop();
    return () => {
      element?.close();
      lenis?.start();
    };
  }, [lenis]);

  function select(item: LibraryPoster) {
    onSelect(item);
    dialog.current?.scrollTo({ top: 0, behavior: "instant" });
    closeButton.current?.focus({ preventScroll: true });
  }

  function isOutside(element: HTMLDialogElement, x: number, y: number) {
    const bounds = element.getBoundingClientRect();
    return x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom;
  }

  return (
    <dialog ref={dialog} className="title-detail" aria-labelledby="title-detail-heading"
      onPointerDown={event => {
        startedOnBackdrop.current = event.target === event.currentTarget &&
          isOutside(event.currentTarget, event.clientX, event.clientY);
      }}
      onPointerUp={event => {
        if (startedOnBackdrop.current && event.target === event.currentTarget &&
            isOutside(event.currentTarget, event.clientX, event.clientY)) {
          event.currentTarget.close();
        }
        startedOnBackdrop.current = false;
      }}
      onClose={event => {
      if (!event.currentTarget.open) dismiss();
    }} data-lenis-prevent>
      <button ref={closeButton} type="button" className="title-detail-close" aria-label="Close details" onClick={() => dialog.current?.close()}>
        <X size={21} aria-hidden="true" />
      </button>
      <TitleContent key={poster.src} poster={poster} library={library} onSelect={select} />
    </dialog>
  );
}

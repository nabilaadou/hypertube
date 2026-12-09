"use client";

import { ArrowUpRight, Play, X } from "lucide-react";
import { useLenis } from "lenis/react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { catalogFetch, type CatalogDetails, type Episode } from "./catalog-api";
import type { LibraryPoster } from "./library-posters";
import { PosterImage } from "./poster-image";

function TitleContent({ poster, onSelect }: {
  poster: LibraryPoster;
  onSelect: (poster: LibraryPoster) => void;
}) {
  const [details, setDetails] = useState<CatalogDetails | null>(null);
  const [failedArt, setFailedArt] = useState<string | null>(null);
  const [season, setSeason] = useState<number | null>(null);
  const [episode, setEpisode] = useState<number | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [error, setError] = useState(false);
  const [episodesError, setEpisodesError] = useState(false);
  const [episodesLoading, setEpisodesLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const [episodeRetry, setEpisodeRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    catalogFetch<CatalogDetails>(`/api/catalog/${poster.type}/${poster.id}?retry=${retry}`, controller.signal).then(data => {
      setDetails(data);
      setSeason(data.seasons[0]?.number ?? null);
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [poster.id, poster.type, retry]);

  useEffect(() => {
    if (poster.type !== "tv" || season === null) return;
    const controller = new AbortController();
    setEpisodes([]);
    setEpisode(null);
    setEpisodesError(false);
    setEpisodesLoading(true);
    catalogFetch<Episode[]>(`/api/catalog/tv/${poster.id}/seasons/${season}?retry=${episodeRetry}`, controller.signal).then(data => {
      setEpisodes(data);
      setEpisode(data[0]?.number ?? null);
      setEpisodesLoading(false);
    }).catch(() => {
      if (!controller.signal.aborted) { setEpisodesError(true); setEpisodesLoading(false); }
    });
    return () => controller.abort();
  }, [poster.id, poster.type, season, episodeRetry]);

  const backdrop = details?.backdropUrl ?? poster.posterUrl;
  return (
    <>
      <div className="title-detail-art" data-empty={!backdrop || failedArt === backdrop} aria-hidden="true">
        {backdrop && failedArt !== backdrop && <Image unoptimized src={backdrop} alt="" fill sizes="(max-width: 48rem) 100vw, 850px" onError={() => setFailedArt(backdrop)} />}
        <span />
      </div>
      <div className="title-detail-content">
        <p className="title-detail-type">{poster.type === "tv" ? "Series" : "Film"}{poster.releaseDate && <> <span>·</span> {poster.releaseDate.slice(0, 4)}</>}</p>
        <h2 id="title-detail-heading">{poster.title}</h2>
        {error ? <p className="title-detail-note" role="alert">Unable to load details. <button type="button" onClick={() => setRetry(value => value + 1)}>Try again</button></p>
          : !details ? <p className="title-detail-note" role="status">Loading details…</p> : <>
            <p className="title-detail-description">{details.synopsis || "Description unavailable."}</p>
            {details.genres.length > 0 && <p className="title-detail-note">{details.genres.join(" · ")}</p>}
            <div className="title-detail-actions">
              <button type="button" className="title-detail-watch" disabled><Play size={16} fill="currentColor" /> Watch</button>
              {details.trailerId ? <a href={`https://www.youtube.com/watch?v=${details.trailerId}`} target="_blank" rel="noopener noreferrer">
                Watch trailer <ArrowUpRight size={16} aria-hidden="true" />
              </a> : <button type="button" disabled>Watch trailer</button>}
            </div>
            <p className="title-detail-note">Playback is coming soon.{!details.trailerId && " Trailer unavailable."}</p>
            {poster.type === "tv" && details.seasons.length > 0 && (
              <section className="title-detail-episodes" aria-labelledby="episodes-heading">
                <div className="title-detail-section-heading"><h3 id="episodes-heading">Episodes</h3></div>
                <div className="title-detail-selectors">
                  <label htmlFor="title-season">Season
                    <select id="title-season" value={season ?? ""} onChange={event => setSeason(Number(event.target.value))}>
                      {details.seasons.map(item => <option key={item.number} value={item.number}>{item.name}</option>)}
                    </select>
                  </label>
                  <label htmlFor="title-episode">Episode
                    <select id="title-episode" value={episode ?? ""} disabled={episodes.length === 0} onChange={event => setEpisode(Number(event.target.value))}>
                      {episodes.length === 0 && <option value="">{episodesLoading ? "Loading…" : "No episodes"}</option>}
                      {episodes.map(item => <option key={item.number} value={item.number}>{item.number}. {item.name}</option>)}
                    </select>
                  </label>
                </div>
                {episodesError && <p className="title-detail-note" role="alert">Unable to load episodes. <button type="button" onClick={() => setEpisodeRetry(value => value + 1)}>Try again</button></p>}
              </section>
            )}
            {details.similar.length > 0 && (
              <section className="title-detail-similar" aria-labelledby="similar-heading">
                <div className="title-detail-section-heading"><h3 id="similar-heading">More like this</h3></div>
                <div className="title-detail-grid">
                  {details.similar.slice(0, 4).map(item => <button type="button" key={`${item.type}-${item.id}`} onClick={() => onSelect(item)} aria-label={`View ${item.title}`}>
                    <PosterImage key={item.posterUrl ?? "missing"} src={item.posterUrl} title={item.title} />
                    <span>{item.title}</span>
                  </button>)}
                </div>
              </section>
            )}
          </>}
      </div>
    </>
  );
}

export function TitleDetailsDialog({ poster, onSelect, dismiss }: {
  poster: LibraryPoster;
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
      <TitleContent key={`${poster.type}-${poster.id}`} poster={poster} onSelect={select} />
    </dialog>
  );
}

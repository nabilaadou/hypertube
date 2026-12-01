"use client";

import { useEffect, useState } from "react";
import GalleryTunnel from "./gallery-tunnel";

const tunnelColors = ["#201729", "#2b2033", "#18121e"];
const posters = ["0.png", "1.jpg", "2.jpg", "3.jpg", "4.png", "5.jpg", "6.jpg", "7.jpg", "8.png", "9.jpg", "inception.jpg", "interstellar.jpg", "the-matrix.jpg", "spirited-away.jpg", "parasite.jpg", "the-grand-budapest-hotel.jpg", "dune.jpg", "the-shawshank-redemption.jpg", "pulp-fiction.jpg", "the-dark-knight.jpg", "breaking-bad.jpg", "dark.jpg", "fight-club.jpg", "the-godfather.jpg", "forrest-gump.jpg", "blade-runner-2049.jpg", "the-truman-show.jpg", "whiplash.jpg", "oppenheimer.jpg", "arrival.jpg", "game-of-thrones.jpg", "stranger-things.jpg", "chernobyl.jpg", "the-last-of-us.jpg"].map((file) => `/movie-posters/${file}`);

export function Section20Hero() {
  const [images, setImages] = useState<string[]>([]);
  const [reducedMotion, setReducedMotion] = useState(true);

  useEffect(() => {
    const shuffled = [...posters];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    setImages(shuffled);
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return (
    <section className="library-hero" aria-labelledby="library-title">
      {!reducedMotion && images.length > 0 && <div className="library-tunnel" aria-hidden="true">
        <GalleryTunnel images={images} background="#201729" colors={tunnelColors} lineOpacity={0} grid={5} speed={30} boost={30} fade={75} label={false} cellMode="stretched" />
      </div>}
      {reducedMotion && images.length > 0 && <div className="library-still" aria-hidden="true" style={{ backgroundImage: `linear-gradient(#201729b8, #201729e8), url(${images[0]})` }} />}
      <div className="library-hero-content">
        <h1 id="library-title">Your next story awaits.</h1>
        <p>Movies and series, all in one place.</p>
      </div>
    </section>
  );
}

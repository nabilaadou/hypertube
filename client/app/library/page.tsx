import Hero13 from "@/components/originkit/hero-13";
import { Noise } from "../components/noise";

export default function LibraryPage() {
  return <main className="library-page">
    <Noise animated={false} />
    <header className="library-header">
      <a href="/" className="font-display text-3xl leading-none font-black tracking-wide uppercase md:text-4xl">Hypertube</a>
    </header>
    <Hero13 />
    <footer className="library-footer">Hypertube</footer>
  </main>;
}

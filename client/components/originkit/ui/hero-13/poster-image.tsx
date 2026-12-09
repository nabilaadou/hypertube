"use client";

import Image from "next/image";
import { useState } from "react";

export function PosterImage({ src, title, eager = false }: { src: string | null; title: string; eager?: boolean }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return <span className="library-no-poster" aria-hidden="true">{title}</span>;
  }

  return <Image unoptimized src={src} alt="" width={320} height={480} loading={eager ? "eager" : "lazy"} onError={() => setFailed(true)} />;
}

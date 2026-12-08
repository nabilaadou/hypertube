export type CatalogType = "movie" | "tv";
export type CatalogTitle = {
  id: number;
  type: CatalogType;
  title: string;
  posterUrl: string | null;
  releaseDate: string;
};
export type CatalogPage = { page: number; totalPages: number; results: CatalogTitle[] };
export type Season = { number: number; name: string };
export type Episode = { number: number; name: string };
export type CatalogDetails = {
  title: CatalogTitle;
  synopsis: string;
  genres: string[];
  backdropUrl: string | null;
  trailerId: string | null;
  seasons: Season[];
  similar: CatalogTitle[];
};

let refresh: Promise<boolean> | null = null;

async function refreshSession() {
  const csrfResponse = await fetch("/api/auth/csrf", { credentials: "same-origin", cache: "no-store" });
  if (!csrfResponse.ok) return false;
  const csrf: { token: string; headerName: string } = await csrfResponse.json();
  const response = await fetch("/api/auth/refresh", {
    method: "POST", credentials: "same-origin", headers: { [csrf.headerName]: csrf.token },
  });
  return response.ok;
}

export async function catalogFetch<T>(path: string, signal: AbortSignal): Promise<T> {
  let response = await fetch(path, { signal, credentials: "same-origin" });
  if (response.status === 401) {
    refresh ??= refreshSession().finally(() => { refresh = null; });
    if (await refresh) response = await fetch(path, { signal, credentials: "same-origin" });
    else if (!signal.aborted) window.location.replace("/login");
  }
  if (!response.ok) throw new Error("Unable to load titles.");
  return response.json();
}

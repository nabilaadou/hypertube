import { movies } from "@/app/data/movies";
import type { LibraryPoster } from "./library-posters";

const series: Record<string, { description: string; seasons: number; group: string }> = {
  "Breaking Bad": { description: "A chemistry teacher turns to making illegal drugs after a life-changing diagnosis.", seasons: 5, group: "crime" },
  "Dark": { description: "A missing child draws four families into a mystery that reaches across generations.", seasons: 3, group: "mystery" },
  "Game of Thrones": { description: "Rival families contend for power across the kingdoms of Westeros.", seasons: 8, group: "fantasy" },
  "Stranger Things": { description: "A group of friends uncovers a strange mystery in their small town.", seasons: 5, group: "fantasy" },
  "Chernobyl": { description: "The people caught in the aftermath of the 1986 nuclear disaster confront its devastating consequences.", seasons: 1, group: "drama" },
  "The Last of Us": { description: "A hardened survivor escorts a teenager across a dangerous, transformed America.", seasons: 2, group: "drama" },
};

const descriptions: Record<string, string> = {
  "Dead Poets Society": "An English teacher inspires his students to see poetry and their lives in a new light.",
  "The Silence of the Lambs": "A young FBI trainee seeks help from an imprisoned psychiatrist to catch a killer.",
  "Before Sunrise": "Two strangers meet on a train and spend a night walking through Vienna together.",
  "Taste of Cherry": "A man drives through the hills outside Tehran in search of someone to help him.",
  "Eternal Sunshine of the Spotless Mind": "A couple confronts their memories after a procedure designed to erase their relationship.",
  "(500) Days of Summer": "A greeting card writer looks back on the ups and downs of a relationship.",
  "Black Swan": "A ballet dancer's pursuit of a demanding role begins to unsettle her sense of reality.",
  "About Time": "A young man discovers he can travel through time and uses the gift to navigate love and family.",
  "La La Land": "An aspiring actor and a jazz musician pursue their dreams in Los Angeles.",
  "The Drama": "A couple faces an unexpected turn in the days before their wedding.",
  "Inception": "A skilled thief enters dreams to plant an idea in a target's mind.",
  "Interstellar": "A team of explorers travels beyond our solar system in search of a future for humanity.",
  "The Matrix": "A computer programmer discovers that the world he knows hides an extraordinary truth.",
  "Spirited Away": "A young girl enters a world of spirits and must find a way to save her family.",
  "Parasite": "Two families from different worlds become entangled in an unexpected arrangement.",
  "The Grand Budapest Hotel": "A hotel concierge and his young protégé become caught up in a remarkable adventure.",
  "Dune": "A young heir faces destiny and conflict on the desert planet Arrakis.",
  "The Shawshank Redemption": "Two imprisoned men form a lasting friendship over many years.",
  "Pulp Fiction": "The lives of criminals, a boxer, and a gangster's wife intersect in Los Angeles.",
  "The Dark Knight": "Batman faces a criminal whose escalating schemes threaten Gotham City.",
  "Fight Club": "An insomniac and a soap salesman form an underground fight club.",
  "The Godfather": "The aging head of a powerful crime family prepares to pass his empire to his son.",
  "Forrest Gump": "A kindhearted man finds himself present at defining moments in American history.",
  "Blade Runner 2049": "A blade runner's discovery leads him in search of a former officer who vanished years ago.",
  "The Truman Show": "A man begins to question the world around him as strange events disrupt his life.",
  "Whiplash": "A young drummer faces the demands of an uncompromising music instructor.",
  "Oppenheimer": "Physicist J. Robert Oppenheimer leads a secret project to develop the atomic bomb.",
  "Arrival": "A linguist is recruited to communicate with mysterious visitors from beyond Earth.",
};

const groups: Record<string, string[]> = {
  "science fiction": ["Inception", "Interstellar", "The Matrix", "Dune", "Blade Runner 2049", "Arrival", "The Truman Show"],
  crime: ["The Godfather", "Pulp Fiction", "The Dark Knight", "The Silence of the Lambs", "Parasite", "Breaking Bad"],
  drama: ["The Shawshank Redemption", "Forrest Gump", "Whiplash", "Oppenheimer", "Chernobyl", "The Last of Us", "Dead Poets Society"],
  romance: ["Before Sunrise", "About Time", "La La Land", "(500) Days of Summer", "Eternal Sunshine of the Spotless Mind"],
  fantasy: ["Spirited Away", "Game of Thrones", "Stranger Things"],
  mystery: ["Dark", "Fight Club", "Black Swan", "Taste of Cherry", "The Grand Budapest Hotel", "The Drama"],
};

export function detailsFor(poster: LibraryPoster) {
  const show = series[poster.title];
  const group = show?.group ?? Object.keys(groups).find(key => groups[key].includes(poster.title));
  const movie = movies.find(item => item.title === poster.title);
  return {
    kind: show ? "series" as const : "movie" as const,
    description: show?.description ?? descriptions[poster.title] ?? "Description coming soon.",
    seasons: show?.seasons ?? 0,
    year: movie?.releaseYear,
    trailerId: movie?.trailerId,
    group,
  };
}

export function similarTo(poster: LibraryPoster, library: LibraryPoster[]) {
  const group = detailsFor(poster).group;
  return library.filter(item => item.src !== poster.src && detailsFor(item).group === group).slice(0, 4);
}

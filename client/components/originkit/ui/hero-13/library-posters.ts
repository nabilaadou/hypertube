import { movies } from "@/app/data/movies";

export type LibraryPoster = { title: string; src: string };

const files = ["0.png", "1.jpg", "2.jpg", "3.jpg", "4.png", "5.jpg", "6.jpg", "7.jpg", "8.png", "9.jpg"];
const titles = [
  "Inception", "Interstellar", "The Matrix", "Spirited Away", "Parasite",
  "The Grand Budapest Hotel", "Dune", "The Shawshank Redemption", "Pulp Fiction",
  "The Dark Knight", "Breaking Bad", "Dark", "Fight Club", "The Godfather",
  "Forrest Gump", "Blade Runner 2049", "The Truman Show", "Whiplash",
  "Oppenheimer", "Arrival", "Game of Thrones", "Stranger Things", "Chernobyl", "The Last of Us",
];

export function shuffleLibrary(): LibraryPoster[] {
  const posters = [
    ...movies.map(({ title }, index) => ({ title, src: `/movie-posters/${files[index]}` })),
    ...titles.map(title => ({ title, src: `/movie-posters/${title.toLowerCase().replaceAll(" ", "-")}.jpg` })),
  ];
  for (let i = posters.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [posters[i], posters[j]] = [posters[j], posters[i]];
  }
  return posters;
}

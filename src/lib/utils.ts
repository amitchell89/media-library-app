import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * The library uses its own short genre vocabulary, not TMDB's. Anything TMDB
 * reports that has no equivalent here (Family, Romance, Mystery, Music,
 * History, TV Movie) is skipped so the next-best genre wins instead of a raw
 * TMDB value leaking into the library.
 */
const TMDB_GENRE_MAP: Record<string, string> = {
  "Science Fiction": "Sci-Fi",
  Action: "Action",
  Adventure: "Adventure",
  Animation: "Animation",
  Comedy: "Comedy",
  Crime: "Crime",
  Documentary: "Documentary",
  Drama: "Drama",
  Fantasy: "Fantasy",
  Horror: "Horror",
  Thriller: "Thriller",
  War: "War",
  Western: "Western",
};

export function libraryGenre(tmdbGenres: string[] | undefined): string | null {
  for (const g of tmdbGenres || []) {
    if (TMDB_GENRE_MAP[g]) return TMDB_GENRE_MAP[g];
  }
  return null;
}

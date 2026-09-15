"use client";

import { useEffect, useState } from "react";
import { ListVideo, Film, X, Clock } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import type { Movie, WatchlistEntry } from "@/db/schema";

type Entry = WatchlistEntry & { movie: Movie | null };

const watcherColors: Record<string, string> = {
  Aaron: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  Georgia: "bg-pink-500/15 text-pink-700 dark:text-pink-400",
};

export default function WatchlistPage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/watchlist")
      .then((r) => r.json() as Promise<Entry[]>)
      .then((data) => {
        setEntries(data);
        setLoading(false);
      });
  }, []);

  const remove = async (id: number) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
    await fetch(`/api/watchlist/${id}`, { method: "DELETE" });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <ListVideo className="w-6 h-6 text-blue-500" />
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">Watchlist</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
            {entries.length === 0
              ? "Nothing shortlisted yet — tap the bookmark on any movie"
              : `${entries.length} movie${entries.length !== 1 ? "s" : ""} shortlisted for movie night`}
          </p>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="text-center py-16 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
          <Film className="w-12 h-12 text-zinc-300 dark:text-zinc-700 mx-auto mb-3" />
          <p className="text-zinc-500 dark:text-zinc-400">
            Bookmark movies from the library, search, or a movie page and
            they&apos;ll collect here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {entries.map((entry) => (
            <WatchlistCard key={entry.id} entry={entry} onRemove={remove} />
          ))}
        </div>
      )}
    </div>
  );
}

function WatchlistCard({
  entry,
  onRemove,
}: {
  entry: Entry;
  onRemove: (id: number) => void;
}) {
  const href = entry.movieId
    ? `/movie/${entry.movieId}`
    : `/movie/tmdb/${entry.tmdbId}`;
  const poster = entry.movie?.posterUrl || entry.posterUrl;
  const runtime = entry.movie?.runtime;

  return (
    <div className="group relative rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-blue-300 dark:hover:border-blue-700 transition-all">
      <Link href={href} className="block">
        <div className="aspect-[2/3] bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center">
          {poster ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={poster} alt={entry.title} className="w-full h-full object-cover" loading="lazy" />
          ) : (
            <Film className="w-8 h-8 text-zinc-400" />
          )}
        </div>
        <div className="p-2.5">
          <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
            {entry.title}
          </div>
          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
            <span
              className={cn(
                "px-1.5 py-0.5 rounded-full text-[10px] font-medium",
                watcherColors[entry.addedBy] || "bg-zinc-500/15 text-zinc-600"
              )}
            >
              {entry.addedBy}
            </span>
            {runtime != null && (
              <span className="inline-flex items-center gap-0.5 text-[10px] text-zinc-400">
                <Clock className="w-2.5 h-2.5" />
                {runtime}m
              </span>
            )}
            {entry.year && (
              <span className="text-[10px] text-zinc-400">{entry.year}</span>
            )}
          </div>
        </div>
      </Link>

      <button
        onClick={() => onRemove(entry.id)}
        title="Remove from watchlist"
        className="absolute top-1.5 right-1.5 p-1.5 rounded-full bg-black/60 text-white/90 opacity-0 group-hover:opacity-100 hover:bg-black/80 transition-opacity"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

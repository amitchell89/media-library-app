"use client";

import { useEffect, useRef, useState } from "react";
import { Search, Film, X } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { libraryStatusConfig, priorityConfig } from "@/components/MovieCard";
import type { Movie } from "@/db/schema";

interface TmdbResult {
  tmdbId: number;
  title: string;
  year: number | null;
  posterUrl: string | null;
  overview: string | null;
  voteAverage: number | null;
  inLibrary: { id: number; status: string } | null;
}

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [local, setLocal] = useState<Movie[]>([]);
  const [tmdb, setTmdb] = useState<TmdbResult[]>([]);
  const [localLoading, setLocalLoading] = useState(false);
  const [tmdbLoading, setTmdbLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const requestId = useRef(0);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    if (value.trim().length < 2) {
      requestId.current++; // discard any in-flight results
      setLocal([]);
      setTmdb([]);
      setLocalLoading(false);
      setTmdbLoading(false);
    } else {
      setLocalLoading(true);
      setTmdbLoading(true);
    }
  };

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;

    const id = ++requestId.current;

    const timer = setTimeout(() => {
      fetch(`/api/movies?search=${encodeURIComponent(q)}&sort=title`)
        .then((r) => r.json() as Promise<Movie[]>)
        .then((data) => {
          if (requestId.current !== id) return;
          setLocal(data);
          setLocalLoading(false);
        });

      fetch(`/api/tmdb/search?q=${encodeURIComponent(q)}`)
        .then((r) => r.json() as Promise<TmdbResult[]>)
        .then((data) => {
          if (requestId.current !== id) return;
          // Titles already in the library surface through the local search
          // above, so the discover section only shows what's genuinely new.
          setTmdb(Array.isArray(data) ? data.filter((m) => !m.inLibrary) : []);
          setTmdbLoading(false);
        });
    }, 350);

    return () => clearTimeout(timer);
  }, [query]);

  const owned = local.filter((m) => m.status === "owned");
  const wishlist = local.filter((m) => m.status === "wishlist");
  const searched = query.trim().length >= 2;
  const loading = localLoading || tmdbLoading;
  const empty =
    searched && !loading && owned.length + wishlist.length + tmdb.length === 0;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-400" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          placeholder="Search your library, buy list, and everything else..."
          className="w-full pl-12 pr-12 py-4 rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-lg text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-all"
        />
        {query && (
          <button
            onClick={() => {
              handleQueryChange("");
              inputRef.current?.focus();
            }}
            className="absolute right-4 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        )}
      </div>

      {!searched && (
        <p className="text-center text-sm text-zinc-400 dark:text-zinc-500 py-12">
          Type at least two characters to search
        </p>
      )}

      {searched && (
        <>
          <ResultSection
            title="Owned"
            count={owned.length}
            loading={localLoading}
            color="text-emerald-600 dark:text-emerald-400"
          >
            {owned.map((m) => (
              <LocalRow key={m.id} movie={m} />
            ))}
          </ResultSection>

          <ResultSection
            title="Buy List"
            count={wishlist.length}
            loading={localLoading}
            color="text-blue-600 dark:text-blue-400"
          >
            {wishlist.map((m) => (
              <LocalRow key={m.id} movie={m} />
            ))}
          </ResultSection>

          <ResultSection
            title="Discover"
            count={tmdb.length}
            loading={tmdbLoading}
            color="text-zinc-500 dark:text-zinc-400"
          >
            {tmdb.map((m) => (
              <TmdbRow key={m.tmdbId} movie={m} />
            ))}
          </ResultSection>

          {empty && (
            <div className="text-center py-12">
              <Film className="w-12 h-12 text-zinc-300 dark:text-zinc-700 mx-auto mb-3" />
              <p className="text-zinc-500 dark:text-zinc-400">
                No results for &quot;{query.trim()}&quot;
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ResultSection({
  title,
  count,
  loading,
  color,
  children,
}: {
  title: string;
  count: number;
  loading: boolean;
  color: string;
  children: React.ReactNode;
}) {
  if (!loading && count === 0) return null;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline gap-2">
        <h2 className={cn("text-xs font-bold uppercase tracking-widest", color)}>
          {title}
        </h2>
        {loading ? (
          <span className="w-3 h-3 rounded-full border-b-2 border-zinc-400 animate-spin" />
        ) : (
          <span className="text-xs text-zinc-400 tabular-nums">{count}</span>
        )}
      </div>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

function ResultRow({
  href,
  posterUrl,
  title,
  subtitle,
  badge,
}: {
  href: string;
  posterUrl: string | null;
  title: string;
  subtitle: string;
  badge?: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-3 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-blue-300 dark:hover:border-blue-700 transition-all"
    >
      <div className="flex-shrink-0 w-9 h-[54px] rounded overflow-hidden bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center">
        {posterUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={posterUrl} alt="" className="w-full h-full object-cover" loading="lazy" />
        ) : (
          <Film className="w-4 h-4 text-zinc-400" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-medium text-sm text-zinc-900 dark:text-zinc-100 truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
          {title}
        </div>
        <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
          {subtitle}
        </div>
      </div>
      {badge}
    </Link>
  );
}

function LocalRow({ movie }: { movie: Movie }) {
  const config = libraryStatusConfig[movie.status];
  const subtitle = [movie.year, movie.director, movie.genre]
    .filter(Boolean)
    .join(" · ");

  return (
    <ResultRow
      href={`/movie/${movie.id}`}
      posterUrl={movie.posterUrl}
      title={movie.title}
      subtitle={subtitle || "—"}
      badge={
        movie.status === "owned" && movie.medium ? (
          <span className="flex-shrink-0 px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
            {movie.medium}
          </span>
        ) : movie.status === "wishlist" && movie.wishlistPriority ? (
          <span
            className={cn(
              "flex-shrink-0 px-2 py-0.5 rounded-full text-[11px] font-medium",
              priorityConfig[movie.wishlistPriority]?.color
            )}
          >
            {priorityConfig[movie.wishlistPriority]?.label || movie.wishlistPriority}
          </span>
        ) : config ? null : null
      }
    />
  );
}

function TmdbRow({ movie }: { movie: TmdbResult }) {
  const subtitle = [movie.year || "Unknown year", movie.overview]
    .filter(Boolean)
    .join(" · ");

  return (
    <ResultRow
      href={`/movie/tmdb/${movie.tmdbId}`}
      posterUrl={movie.posterUrl}
      title={movie.title}
      subtitle={subtitle}
      badge={
        movie.voteAverage && movie.voteAverage > 0 ? (
          <span className="flex-shrink-0 text-xs text-zinc-400 tabular-nums">
            ★ {movie.voteAverage.toFixed(1)}
          </span>
        ) : undefined
      }
    />
  );
}

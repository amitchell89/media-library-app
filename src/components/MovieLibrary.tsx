"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { MovieCard } from "./MovieCard";
import { MovieRow } from "./MovieRow";
import type { Movie, WatchlistEntry } from "@/db/schema";
import { currentWatcher } from "@/lib/watcher";
import { Film, LayoutGrid, List, Filter, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface Stats {
  total: number;
  byGenre: Array<{ genre: string; count: number }>;
  byMedium: Array<{ medium: string; count: number }>;
  byStatus: Array<{ status: string; count: number }>;
  byDecade: Array<{ decade: number; count: number }>;
}

export function MovieLibrary() {
  const [movies, setMovies] = useState<Movie[]>([]);
  const [selGenres, setSelGenres] = useState<string[]>([]);
  const [selDecades, setSelDecades] = useState<string[]>([]);
  const [under100, setUnder100] = useState(false);
  const [unwatchedYear, setUnwatchedYear] = useState(false);
  const [onWatchlist, setOnWatchlist] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortBy, setSortBy] = useState("title");
  const [viewMode, setViewMode] = useState<"grid" | "rows">("grid");
  const [stats, setStats] = useState<Stats | null>(null);
  const [watchlist, setWatchlist] = useState<Map<number, WatchlistEntry>>(new Map());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/movies/stats")
      .then((r) => r.json() as Promise<Stats>)
      .then(setStats);
    fetch("/api/watchlist")
      .then((r) => r.json() as Promise<WatchlistEntry[]>)
      .then((entries) =>
        setWatchlist(
          new Map(entries.filter((e) => e.movieId).map((e) => [e.movieId!, e]))
        )
      );
  }, []);

  const fetchMovies = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (selGenres.length) params.set("genre", selGenres.join(","));
    if (selDecades.length) params.set("decade", selDecades.join(","));
    if (under100) params.set("maxRuntime", "100");
    if (unwatchedYear) params.set("unwatchedDays", "365");
    if (onWatchlist) params.set("onWatchlist", "1");
    params.set("status", "owned");

    if (sortBy === "year-desc") {
      params.set("sort", "year");
      params.set("order", "desc");
    } else if (sortBy === "year-asc") {
      params.set("sort", "year");
      params.set("order", "asc");
    } else if (sortBy === "tomatometer") {
      params.set("sort", "tomatometer");
      params.set("order", "desc");
    } else {
      params.set("sort", "title");
    }

    fetch(`/api/movies?${params}`)
      .then((r) => r.json() as Promise<Movie[]>)
      .then((data) => {
        setMovies(data);
        setLoading(false);
      });
  }, [selGenres, selDecades, under100, unwatchedYear, onWatchlist, sortBy]);

  useEffect(() => {
    fetchMovies();
  }, [fetchMovies]);

  const genres = useMemo(
    () => stats?.byGenre.map((g) => g.genre).filter(Boolean) || [],
    [stats]
  );

  const activeFilterCount =
    selGenres.length +
    selDecades.length +
    [under100, unwatchedYear, onWatchlist].filter(Boolean).length;

  const toggleWatchlist = useCallback(async (movie: Movie) => {
    const existing = watchlist.get(movie.id);
    if (existing) {
      setWatchlist((prev) => {
        const next = new Map(prev);
        next.delete(movie.id);
        return next;
      });
      await fetch(`/api/watchlist/${existing.id}`, { method: "DELETE" });
    } else {
      const res = await fetch("/api/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          movieId: movie.id,
          tmdbId: movie.tmdbId,
          title: movie.title,
          year: movie.year,
          posterUrl: movie.posterUrl,
          addedBy: currentWatcher(),
        }),
      });
      const entry = (await res.json()) as WatchlistEntry;
      setWatchlist((prev) => new Map(prev).set(movie.id, entry));
    }
  }, [watchlist]);

  const handleStatusChange = useCallback(async (movieId: number, newStatus: string) => {
    await fetch(`/api/movies/${movieId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    setMovies((prev) =>
      prev.map((m) => (m.id === movieId ? { ...m, status: newStatus } : m))
    );
  }, []);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Filters + sort + view toggle */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setFiltersOpen(true)}
          className={cn(
            "inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-medium transition-all",
            activeFilterCount > 0
              ? "border-blue-500 bg-blue-500/10 text-blue-700 dark:text-blue-400"
              : "border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-600"
          )}
        >
          <Filter className="w-4 h-4" />
          Filters
          {activeFilterCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-blue-500 text-white text-xs leading-none">
              {activeFilterCount}
            </span>
          )}
        </button>

        <div className="ml-auto flex items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-600 dark:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          >
            <option value="title">Sort: Title</option>
            <option value="year-desc">Sort: Newest</option>
            <option value="year-asc">Sort: Oldest</option>
            <option value="tomatometer">Sort: Rating</option>
          </select>

          <div className="flex items-center border border-zinc-200 dark:border-zinc-700 rounded-lg overflow-hidden">
            <button
              onClick={() => setViewMode("grid")}
              className={cn(
                "p-2 transition-colors",
                viewMode === "grid"
                  ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                  : "text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
              )}
              title="Grid view"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode("rows")}
              className={cn(
                "p-2 transition-colors",
                viewMode === "rows"
                  ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                  : "text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
              )}
              title="List view"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {selGenres.map((g) => (
            <ActiveFilterChip
              key={g}
              label={g}
              onClear={() => setSelGenres((prev) => prev.filter((x) => x !== g))}
            />
          ))}
          {selDecades.map((d) => (
            <ActiveFilterChip
              key={d}
              label={d === "pre1960" ? "Pre-1960" : `${d}s`}
              onClear={() => setSelDecades((prev) => prev.filter((x) => x !== d))}
            />
          ))}
          {under100 && (
            <ActiveFilterChip label="Under 100 min" onClear={() => setUnder100(false)} />
          )}
          {unwatchedYear && (
            <ActiveFilterChip
              label="Unwatched in last year"
              onClear={() => setUnwatchedYear(false)}
            />
          )}
          {onWatchlist && (
            <ActiveFilterChip label="On watchlist" onClear={() => setOnWatchlist(false)} />
          )}
        </div>
      )}

      <div className="text-sm text-zinc-500 dark:text-zinc-400">
        {loading ? (
          "Loading..."
        ) : (
          <>
            {movies.length} movie{movies.length !== 1 ? "s" : ""}
            {activeFilterCount > 0 && " found"}
          </>
        )}
      </div>

      {!loading && viewMode === "rows" ? (
        <div className="space-y-1">
          {movies.map((movie) => (
            <MovieRow key={movie.id} movie={movie} onStatusChange={handleStatusChange} onWatchlist={watchlist.has(movie.id)} onWatchlistToggle={toggleWatchlist} />
          ))}
        </div>
      ) : !loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {movies.map((movie) => (
            <MovieCard key={movie.id} movie={movie} onWatchlist={watchlist.has(movie.id)} onWatchlistToggle={toggleWatchlist} />
          ))}
        </div>
      ) : null}

      {!loading && movies.length === 0 && (
        <div className="text-center py-12">
          <Film className="w-12 h-12 text-zinc-300 dark:text-zinc-700 mx-auto mb-3" />
          <p className="text-zinc-500 dark:text-zinc-400">No movies found</p>
        </div>
      )}

      {filtersOpen && (
        <FilterTakeover
          genres={genres}
          decades={stats?.byDecade || []}
          selGenres={selGenres}
          selDecades={selDecades}
          under100={under100}
          unwatchedYear={unwatchedYear}
          onWatchlistFilter={onWatchlist}
          resultCount={loading ? null : movies.length}
          onGenres={setSelGenres}
          onDecades={setSelDecades}
          onUnder100={setUnder100}
          onUnwatchedYear={setUnwatchedYear}
          onOnWatchlist={setOnWatchlist}
          onClose={() => setFiltersOpen(false)}
        />
      )}
    </div>
  );
}

function FilterTakeover({
  genres,
  decades,
  selGenres,
  selDecades,
  under100,
  unwatchedYear,
  onWatchlistFilter,
  resultCount,
  onGenres,
  onDecades,
  onUnder100,
  onUnwatchedYear,
  onOnWatchlist,
  onClose,
}: {
  genres: string[];
  decades: Array<{ decade: number; count: number }>;
  selGenres: string[];
  selDecades: string[];
  under100: boolean;
  unwatchedYear: boolean;
  onWatchlistFilter: boolean;
  resultCount: number | null;
  onGenres: (update: (prev: string[]) => string[]) => void;
  onDecades: (update: (prev: string[]) => string[]) => void;
  onUnder100: (v: boolean) => void;
  onUnwatchedYear: (v: boolean) => void;
  onOnWatchlist: (v: boolean) => void;
  onClose: () => void;
}) {
  const hasFilters = !!(
    selGenres.length ||
    selDecades.length ||
    under100 ||
    unwatchedYear ||
    onWatchlistFilter
  );

  const toggleIn = (list: "genre" | "decade", value: string) => {
    const setter = list === "genre" ? onGenres : onDecades;
    setter((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]
    );
  };

  // Newest decades read first; everything before 1960 rolls up into one bucket.
  const decadeOptions = Array.from(
    new Set(decades.map((d) => (d.decade < 1960 ? "pre1960" : String(d.decade))))
  ).sort((a, b) => {
    if (a === "pre1960") return 1;
    if (b === "pre1960") return -1;
    return parseInt(b) - parseInt(a);
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    // The page behind the takeover should not scroll underneath it.
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-zinc-950 overflow-y-auto">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-8">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            Filters
          </h2>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            title="Close"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <FilterSection title="Genre">
          <FilterPill
            label="All"
            active={selGenres.length === 0}
            onClick={() => onGenres(() => [])}
          />
          {genres.map((g) => (
            <FilterPill
              key={g}
              label={g}
              active={selGenres.includes(g)}
              onClick={() => toggleIn("genre", g)}
            />
          ))}
        </FilterSection>

        <FilterSection title="Decade">
          <FilterPill
            label="All"
            active={selDecades.length === 0}
            onClick={() => onDecades(() => [])}
          />
          {decadeOptions.map((d) => (
            <FilterPill
              key={d}
              label={d === "pre1960" ? "Pre-1960" : `${d}s`}
              active={selDecades.includes(d)}
              onClick={() => toggleIn("decade", d)}
            />
          ))}
        </FilterSection>

        <FilterSection title="Quick picks">
          <FilterPill
            label="Under 100 minutes"
            active={under100}
            onClick={() => onUnder100(!under100)}
          />
          <FilterPill
            label="Unwatched in last year"
            active={unwatchedYear}
            onClick={() => onUnwatchedYear(!unwatchedYear)}
          />
          <FilterPill
            label="On watchlist"
            active={onWatchlistFilter}
            onClick={() => onOnWatchlist(!onWatchlistFilter)}
          />
        </FilterSection>

        <div className="sticky bottom-0 -mx-4 sm:-mx-6 px-4 sm:px-6 py-4 bg-white/90 dark:bg-zinc-950/90 backdrop-blur border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-3">
          <button
            onClick={() => {
              onGenres(() => []);
              onDecades(() => []);
              onUnder100(false);
              onUnwatchedYear(false);
              onOnWatchlist(false);
            }}
            disabled={!hasFilters}
            className="px-4 py-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
          >
            Clear all
          </button>
          <button
            onClick={onClose}
            disabled={resultCount === 0}
            className="flex-1 px-4 py-2.5 rounded-lg bg-blue-500 text-white text-sm font-medium hover:bg-blue-600 disabled:bg-zinc-300 dark:disabled:bg-zinc-700 disabled:text-zinc-500 dark:disabled:text-zinc-400 disabled:cursor-not-allowed transition-colors"
          >
            {resultCount == null
              ? "Loading..."
              : resultCount === 0
                ? "No movies match"
                : `Show ${resultCount} movie${resultCount === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
    </div>
  );
}

function FilterSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-600">
        {title}
      </h3>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function FilterPill({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "px-3 py-1.5 rounded-full text-sm font-medium transition-all",
        active
          ? "bg-blue-500 text-white"
          : "bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700 hover:border-blue-300 dark:hover:border-blue-600"
      )}
    >
      {label}
    </button>
  );
}

function ActiveFilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-full bg-blue-500/10 text-blue-700 dark:text-blue-400 text-sm font-medium">
      {label}
      <button
        onClick={onClear}
        className="p-1 rounded-full hover:bg-blue-500/20 transition-colors"
        title="Remove filter"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </span>
  );
}

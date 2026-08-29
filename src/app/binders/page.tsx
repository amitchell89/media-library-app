"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { cn } from "@/lib/utils";
import { Film } from "lucide-react";
import Link from "next/link";
import type { Movie, Binder } from "@/db/schema";
import { SECTION_LABELS } from "@/lib/binder-config";

/**
 * Physical binder geometry. Each binder holds 224 discs split into two
 * sections of 112. A page holds 4 discs, so a section is 28 pages.
 *
 * Pages are viewed the way the binder actually opens: the first page of a
 * section sits alone against the cover/divider, the middle pages face each
 * other in spreads, and the last page of the section is alone again.
 */
const SLOTS_PER_PAGE = 4;
const BINDER_CAPACITY = 224;
const SECTION_CAPACITY = 112;
const PAGES_PER_SECTION = SECTION_CAPACITY / SLOTS_PER_PAGE;
const SECTIONS_PER_BINDER = BINDER_CAPACITY / SECTION_CAPACITY;

type Spread = { left: number | null; right: number | null };

function buildSpreads(pagesPerSection: number): Spread[] {
  const spreads: Spread[] = [{ left: null, right: 0 }];
  for (let page = 1; page + 1 < pagesPerSection; page += 2) {
    spreads.push({ left: page, right: page + 1 });
  }
  spreads.push({ left: pagesPerSection - 1, right: null });
  return spreads;
}

const SPREADS = buildSpreads(PAGES_PER_SECTION);

const BINDER_COLORS: Record<number, { accent: string; accentBg: string; bg: string; divider: string; border: string; hoverBorder: string; tab: string; tabActive: string }> = {
  2: {
    accent: "text-amber-500",
    accentBg: "bg-amber-500",
    bg: "bg-amber-500/10",
    divider: "bg-amber-500/30",
    border: "border-amber-500/30",
    hoverBorder: "hover:border-amber-500/60",
    tab: "hover:bg-amber-500/10 text-zinc-500 dark:text-zinc-400",
    tabActive: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500",
  },
  1: {
    accent: "text-teal-500",
    accentBg: "bg-teal-500",
    bg: "bg-teal-500/10",
    divider: "bg-teal-500/30",
    border: "border-teal-500/30",
    hoverBorder: "hover:border-teal-500/60",
    tab: "hover:bg-teal-500/10 text-zinc-500 dark:text-zinc-400",
    tabActive: "bg-teal-500/15 text-teal-700 dark:text-teal-400 border-teal-500",
  },
  3: {
    accent: "text-rose-500",
    accentBg: "bg-rose-500",
    bg: "bg-rose-500/10",
    divider: "bg-rose-500/30",
    border: "border-rose-500/30",
    hoverBorder: "hover:border-rose-500/60",
    tab: "hover:bg-rose-500/10 text-zinc-500 dark:text-zinc-400",
    tabActive: "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500",
  },
};

const BINDER_ORDER = [2, 1, 3];

/** Fallback ordering used until a binder has been arranged by hand. */
const CATEGORY_ORDER: Record<number, string[]> = {
  1: [
    "Quentin Tarantino", "Martin Scorsese", "Stanley Kubrick", "Christopher Nolan", "Steven Spielberg", "Tim Burton",
    "Star Wars", "Alien Universe", "Jurassic Park", "Planet of the Apes", "Back to the Future", "Star Trek",
    "80s & 90s Sci-Fi", "Mindfuck", "Modern Sci-Fi",
    "Harry Potter", "Lord of the Rings", "Fantasy",
    "Modern Horror", "Premium Horror", "Classic Horror", "Zombies", "Creature Horror", "Cult Horror",
  ],
  2: [
    "Will Ferrell", "2000s Comedy", "90s Comedy", "80s Comedy", "Ghostbusters",
    "Kevin Smith", "Christopher Guest", "Wes Anderson",
    "Georgia", "Dark Comedy", "Mindfuck", "Classic Comedy",
    "Disney", "Other Animation",
  ],
  3: [
    "Batman", "Superhero", "Spider-Man", "Indiana Jones", "Rocky", "John Wick", "James Bond",
    "Mission: Impossible", "Pirates of the Caribbean", "Top Gun",
    "Kung Fu", "Western", "80s & 90s Action", "Modern Action", "Nicholas Cage",
    "Godfather", "Ocean's", "David Fincher", "Big Crime", "Financial Movie", "Cinema Classic",
    "TNT Drama", "Paul Thomas Anderson", "Modern Drama", "Mindfuck",
    "Patriots", "War",
    "Specialty",
  ],
};

const FRANCHISE_CLUSTERS = new Set([
  "Star Wars", "Alien Universe", "Jurassic Park", "Planet of the Apes",
  "Back to the Future", "Star Trek", "Harry Potter", "Lord of the Rings",
  "Batman", "Indiana Jones", "Rocky", "John Wick", "James Bond", "Ghostbusters",
  "Mission: Impossible", "Pirates of the Caribbean", "Spider-Man", "Top Gun",
  "Godfather", "Ocean's",
]);

function sortMoviesInCluster(movies: Movie[], isFranchise: boolean): Movie[] {
  return [...movies].sort((a, b) => {
    if (isFranchise) {
      return (a.year || 0) - (b.year || 0);
    }
    const a4k = a.medium === "4K" ? 0 : 1;
    const b4k = b.medium === "4K" ? 0 : 1;
    if (a4k !== b4k) return a4k - b4k;
    return (a.year || 0) - (b.year || 0);
  });
}

/** Shift franchise clusters so they start at a page boundary when possible. */
function alignFranchises(ordered: Movie[]): Movie[] {
  const result = [...ordered];
  let i = 0;

  while (i < result.length) {
    const cat = result[i].binderCategory || "Other";
    if (!FRANCHISE_CLUSTERS.has(cat)) { i++; continue; }

    let j = i;
    while (j < result.length && (result[j].binderCategory || "Other") === cat) j++;
    const size = j - i;

    if (size <= 1) { i = j; continue; }

    const posInPage = i % SLOTS_PER_PAGE;
    if (posInPage === 0) { i = j; continue; }

    const currentPages = Math.floor((j - 1) / SLOTS_PER_PAGE) - Math.floor(i / SLOTS_PER_PAGE) + 1;
    const alignedPages = Math.ceil(size / SLOTS_PER_PAGE);

    if (currentPages <= alignedPages || i < posInPage) { i = j; continue; }

    const candidates = result.slice(i - posInPage, i);
    if (candidates.every((m) => !FRANCHISE_CLUSTERS.has(m.binderCategory || "Other"))) {
      const pulled = result.splice(i - posInPage, posInPage);
      result.splice(i - posInPage + size, 0, ...pulled);
      i = i - posInPage + size + posInPage;
    } else {
      i = j;
    }
  }

  return result;
}

/** Groups by binder category and lays the clusters out in the curated order. */
function autoLayout(binderMovies: Movie[], binderId: number): Movie[] {
  const grouped: Record<string, Movie[]> = {};
  for (const movie of binderMovies) {
    const cat = movie.binderCategory || "Other";
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(movie);
  }

  const ordered: Movie[] = [];
  const seen = new Set<string>();

  for (const cat of CATEGORY_ORDER[binderId] || []) {
    if (grouped[cat]) {
      ordered.push(...sortMoviesInCluster(grouped[cat], FRANCHISE_CLUSTERS.has(cat)));
      seen.add(cat);
    }
  }

  for (const cat of Object.keys(grouped).sort()) {
    if (!seen.has(cat)) {
      ordered.push(...sortMoviesInCluster(grouped[cat], FRANCHISE_CLUSTERS.has(cat)));
    }
  }

  return alignFranchises(ordered);
}

/** Hand-placed discs come first, in slot order; the rest fall back to autoLayout. */
function orderBinder(binderMovies: Movie[], binderId: number): Movie[] {
  const placed = binderMovies
    .filter((m) => m.binderPosition != null)
    .sort((a, b) => a.binderPosition! - b.binderPosition!);
  const unplaced = binderMovies.filter((m) => m.binderPosition == null);
  return [...placed, ...autoLayout(unplaced, binderId)];
}

export default function BindersPage() {
  const [movies, setMovies] = useState<Movie[]>([]);
  const [binders, setBinders] = useState<Binder[]>([]);
  const [activeBinder, setActiveBinder] = useState<number>(2);
  const [loading, setLoading] = useState(true);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/movies?status=owned").then((r) => r.json() as Promise<Movie[]>),
      fetch("/api/movies?status=wishlist").then((r) => r.json() as Promise<Movie[]>),
      fetch("/api/movies/stats").then((r) => r.json() as Promise<{ binders: Binder[] }>),
    ]).then(([ownedData, wishlistData, statsData]) => {
      const wishlistSaves = wishlistData.filter((m) => m.binderSavePlace && m.binderId);
      setMovies([...ownedData, ...wishlistSaves]);
      setBinders(statsData.binders);
      setLoading(false);
    }).catch(() => {
      setLoading(false);
    });
  }, []);

  const orderedByBinder = useMemo(() => {
    const result: Record<number, Movie[]> = {};
    for (const binderId of BINDER_ORDER) {
      result[binderId] = orderBinder(
        movies.filter((m) => m.binderId === binderId),
        binderId
      );
    }
    return result;
  }, [movies]);

  const slots = useMemo(
    () => orderedByBinder[activeBinder] || [],
    [orderedByBinder, activeBinder]
  );
  const activeCount = slots.length;
  const colors = BINDER_COLORS[activeBinder] || BINDER_COLORS[2];

  /** Writes the new slot order for the active binder, optimistically. */
  const commitOrder = useCallback((next: Movie[]) => {
    const positions = next.map((m, i) => ({ id: m.id, position: i }));
    const byId = new Map(positions.map((p) => [p.id, p.position]));

    setMovies((prev) =>
      prev.map((m) => (byId.has(m.id) ? { ...m, binderPosition: byId.get(m.id)! } : m))
    );

    fetch("/api/movies/binder-position", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(positions),
    });
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent, targetIndex: number) => {
      e.preventDefault();
      const from = dragIndex;
      setDragIndex(null);
      setDropIndex(null);
      if (from == null) return;

      // Dropping past the last disc parks it at the end of the binder.
      const to = Math.min(targetIndex, slots.length - 1);
      if (to === from) return;

      const next = [...slots];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      commitOrder(next);
    },
    [dragIndex, slots, commitOrder]
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">Binder Layout</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
          {movies.length} discs across 3 binders &middot; {BINDER_ORDER.length * BINDER_CAPACITY} total slots
        </p>
      </div>

      {/* Binder tabs */}
      <div className="max-w-7xl mx-auto flex gap-2">
        {BINDER_ORDER.map((binderId, idx) => {
          const binder = binders.find((b) => b.id === binderId);
          const count = movies.filter((m) => m.binderId === binderId).length;
          const c = BINDER_COLORS[binderId];
          const isActive = activeBinder === binderId;

          return (
            <button
              key={binderId}
              onClick={() => setActiveBinder(binderId)}
              className={cn(
                "flex-1 px-3 py-3 rounded-xl border-2 transition-all text-left",
                isActive
                  ? `${c.tabActive} border-current`
                  : `${c.tab} border-transparent`
              )}
            >
              <div className="text-xs font-medium uppercase tracking-wider opacity-60">
                Binder {idx + 1}
              </div>
              <div className="text-sm font-semibold mt-0.5 truncate">
                {binder?.name || `Binder ${idx + 1}`}
              </div>
              <div className="text-xs mt-1 opacity-70">
                {count} / {BINDER_CAPACITY}
              </div>
            </button>
          );
        })}
      </div>

      {/* Capacity bar */}
      <div className="max-w-7xl mx-auto flex items-center gap-3">
        <div className="flex-1 h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
          <div
            className={cn("h-full rounded-full transition-all", colors.accentBg)}
            style={{ width: `${(activeCount / BINDER_CAPACITY) * 100}%` }}
          />
        </div>
        <span className="text-xs text-zinc-500 font-medium tabular-nums">
          {activeCount}/{BINDER_CAPACITY} ({Math.round((activeCount / BINDER_CAPACITY) * 100)}%)
        </span>
      </div>

      {activeCount > BINDER_CAPACITY && (
        <p className="max-w-7xl mx-auto text-xs text-amber-600 dark:text-amber-500">
          {activeCount - BINDER_CAPACITY} disc
          {activeCount - BINDER_CAPACITY === 1 ? "" : "s"} past slot {BINDER_CAPACITY} and not
          shown — this binder is over capacity.
        </p>
      )}

      <p className="max-w-7xl mx-auto text-xs text-zinc-500 dark:text-zinc-400">
        Drag a disc onto another slot to move it — everything in between shifts to make room.
      </p>

      {/* Sections, page by page */}
      {Array.from({ length: SECTIONS_PER_BINDER }, (_, section) => {
        const sectionStart = section * SECTION_CAPACITY;
        const sectionCount = Math.max(0, Math.min(slots.length - sectionStart, SECTION_CAPACITY));
        const firstPage = section * PAGES_PER_SECTION + 1;

        return (
          <div key={section} className="space-y-4">
            <div className="flex items-center gap-3 pt-2">
              <div className={cn("h-px flex-1", colors.divider)} />
              <span className={cn("text-xs font-bold uppercase tracking-widest whitespace-nowrap", colors.accent)}>
                {SECTION_LABELS[activeBinder]?.[section] || `Section ${section + 1}`} &middot; pages {firstPage}–{firstPage + PAGES_PER_SECTION - 1} &middot;{" "}
                {sectionCount}/{SECTION_CAPACITY}
              </span>
              <div className={cn("h-px flex-1", colors.divider)} />
            </div>

            <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {SPREADS.map((spread, i) => (
                <BinderSpread
                  key={i}
                  spread={spread}
                  section={section}
                  slots={slots}
                  dragIndex={dragIndex}
                  dropIndex={dropIndex}
                  colors={colors}
                  onDragStart={setDragIndex}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDropIndex(null);
                  }}
                  onDragOver={setDropIndex}
                  onDrop={handleDrop}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

type SlotHandlers = {
  dragIndex: number | null;
  dropIndex: number | null;
  colors: (typeof BINDER_COLORS)[number];
  onDragStart: (index: number) => void;
  onDragEnd: () => void;
  onDragOver: (index: number) => void;
  onDrop: (e: React.DragEvent, index: number) => void;
};

function BinderSpread({
  spread,
  section,
  slots,
  ...handlers
}: { spread: Spread; section: number; slots: Movie[] } & SlotHandlers) {
  return (
    <div className="flex flex-col md:flex-row items-stretch gap-1.5 md:gap-0 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 p-1.5">
      <BinderPageSide page={spread.left} section={section} slots={slots} {...handlers} />

      {/* Ring gutter */}
      <div className="hidden md:flex flex-col items-center justify-center gap-1.5 px-1">
        {Array.from({ length: 4 }, (_, i) => (
          <span key={i} className="w-1 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700" />
        ))}
      </div>

      <BinderPageSide page={spread.right} section={section} slots={slots} {...handlers} />
    </div>
  );
}

function BinderPageSide({
  page,
  section,
  slots,
  ...handlers
}: { page: number | null; section: number; slots: Movie[] } & SlotHandlers) {
  if (page == null) {
    return (
      <div className="hidden md:flex flex-1 items-center justify-center rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800">
        <span className="text-[9px] uppercase tracking-widest text-zinc-300 dark:text-zinc-700">
          Cover
        </span>
      </div>
    );
  }

  const pageNumber = section * PAGES_PER_SECTION + page + 1;
  const startIndex = section * SECTION_CAPACITY + page * SLOTS_PER_PAGE;
  const indices = Array.from({ length: SLOTS_PER_PAGE }, (_, i) => startIndex + i);

  // Category labels only where a new cluster actually begins on this page.
  const startingCategories = indices
    .filter((i) => slots[i] && slots[i].binderCategory !== slots[i - 1]?.binderCategory)
    .map((i) => slots[i].binderCategory || "Other");

  return (
    <div className="flex-1 min-w-0 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1.5">
      <div className="flex items-baseline gap-1.5 mb-1.5 min-h-4 overflow-hidden">
        <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-600 tabular-nums">
          Page {pageNumber}
        </span>
        <span className="flex flex-nowrap gap-1 min-w-0 overflow-hidden">
          {startingCategories.map((cat) => (
            <span
              key={cat}
              className="text-[9px] px-1.5 py-px rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 truncate"
            >
              {cat}
            </span>
          ))}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {indices.map((index) => (
          <MovieSlot key={index} index={index} movie={slots[index]} {...handlers} />
        ))}
      </div>
    </div>
  );
}

function MovieSlot({
  index,
  movie,
  dragIndex,
  dropIndex,
  colors,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
}: { index: number; movie: Movie | undefined } & SlotHandlers) {
  const isDragging = dragIndex === index;
  const isDropTarget = dropIndex === index && dragIndex !== index;
  const isWishlist = movie?.status === "wishlist";

  const dropProps = {
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      onDragOver(index);
    },
    onDrop: (e: React.DragEvent) => onDrop(e, index),
  };

  if (!movie) {
    return (
      <div
        {...dropProps}
        className={cn(
          "aspect-[2/3] rounded-lg border border-dashed flex items-center justify-center transition-colors",
          isDropTarget
            ? "border-blue-400 bg-blue-50 dark:bg-blue-900/20"
            : "border-zinc-200 dark:border-zinc-800"
        )}
        title={`Slot ${index + 1} — empty`}
      >
        <span className="text-[9px] text-zinc-300 dark:text-zinc-700 tabular-nums">
          {index + 1}
        </span>
      </div>
    );
  }

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        onDragStart(index);
      }}
      onDragEnd={onDragEnd}
      {...dropProps}
      className={cn(
        "group relative aspect-[2/3] rounded-lg overflow-hidden border transition-all cursor-grab active:cursor-grabbing",
        isDragging && "opacity-30",
        isWishlist
          ? "border-dashed border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/30"
          : "bg-zinc-100 dark:bg-zinc-800",
        isDropTarget
          ? "border-blue-400 ring-2 ring-blue-400/50"
          : !isWishlist && `border-zinc-200 dark:border-zinc-700 ${colors.hoverBorder}`
      )}
      title={`Slot ${index + 1} — ${movie.title} (${movie.year})${isWishlist ? " — Wishlist (saved spot)" : ""}${movie.medium ? ` — ${movie.medium}` : ""}${movie.binderCategory ? ` — ${movie.binderCategory}` : ""}`}
    >
      <Link href={`/movie/${movie.id}`} draggable={false} className="block w-full h-full">
        {movie.posterUrl ? (
          <img
            src={movie.posterUrl}
            alt={movie.title}
            draggable={false}
            className={cn("w-full h-full object-cover", isWishlist && "opacity-40 grayscale")}
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1 p-1">
            <Film className={cn("w-4 h-4", isWishlist ? "text-blue-300 dark:text-blue-700" : "text-zinc-400")} />
            <span className={cn("text-[8px] text-center leading-tight line-clamp-2", isWishlist ? "text-blue-400 dark:text-blue-600" : "text-zinc-400")}>
              {movie.title}
            </span>
          </div>
        )}
      </Link>

      <span className="absolute top-0.5 left-0.5 px-1 py-px rounded bg-black/60 text-[7px] font-bold text-white/80 leading-none tabular-nums">
        {index + 1}
      </span>

      {isWishlist && (
        <span className="absolute top-0.5 right-0.5 px-1 py-px rounded text-[7px] font-bold bg-blue-500 text-white leading-none">
          WISH
        </span>
      )}

      {!isWishlist && movie.medium === "4K" && (
        <span className="absolute top-0.5 right-0.5 px-1 py-px rounded text-[7px] font-bold bg-amber-400 text-amber-900 leading-none">
          4K
        </span>
      )}

      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity p-1.5 pt-4 pointer-events-none">
        <span className="text-[9px] text-white font-medium leading-tight line-clamp-2 block">
          {movie.title}
        </span>
        <span className="text-[8px] text-white/60">{movie.year}</span>
      </div>
    </div>
  );
}

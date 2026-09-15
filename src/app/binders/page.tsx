"use client";

import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { cn } from "@/lib/utils";
import { Film, GripVertical, Check } from "lucide-react";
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
    "Indiana Jones",
    "Steven Spielberg", "Christopher Nolan", "Tim Burton",
    "Star Wars", "Alien Universe", "Jurassic Park", "Planet of the Apes", "Back to the Future", "Star Trek",
    "80s & 90s Sci-Fi", "Mindfuck", "Modern Sci-Fi",
    "Batman", "Superhero", "Spider-Man",
    "Pirates of the Caribbean",
    "Harry Potter", "Lord of the Rings", "Fantasy",
    "Modern Horror", "Premium Horror", "Classic Horror", "Zombies", "Creature Horror", "Cult Horror",
  ],
  2: [
    "Will Ferrell", "2000s Comedy", "90s Comedy", "80s Comedy", "Ghostbusters",
    "Kevin Smith", "Christopher Guest", "Wes Anderson",
    "Georgia", "Dark Comedy", "Mindfuck", "Classic Comedy",
    "Disney", "Family", "Anime",
    "Music", "Patriots",
  ],
  3: [
    "Rocky", "Lethal Weapon", "John Wick", "Top Gun",
    "Kung Fu", "80s & 90s Action", "Modern Action", "Nicholas Cage", "Western",
    "War",
    "Godfather", "Ocean's", "Big Crime", "Financial Movie", "Cinema Classic",
    "Martin Scorsese", "Quentin Tarantino", "Stanley Kubrick", "David Fincher", "Paul Thomas Anderson",
    "TNT Drama", "Modern Drama", "Mindfuck",
    "Mission: Impossible", "James Bond",
  ],
};

const FRANCHISE_CLUSTERS = new Set([
  "Star Wars", "Alien Universe", "Jurassic Park", "Planet of the Apes",
  "Back to the Future", "Star Trek", "Harry Potter", "Lord of the Rings",
  "Batman", "Indiana Jones", "Rocky", "John Wick", "James Bond", "Ghostbusters",
  "Mission: Impossible", "Pirates of the Caribbean", "Spider-Man", "Top Gun",
  "Godfather", "Ocean's", "Lethal Weapon",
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

type BinderSlots = { slots: (Movie | undefined)[]; overflow: Movie[] };

/**
 * Lays the binder out as the physical thing it is: `binderPosition` is an
 * absolute pocket number, so a hand-placed disc sits in that exact pocket and
 * the gaps between discs are real empty pockets, not something to squeeze out.
 * Discs that have never been placed by hand fill the leftover pockets in
 * curated order, which is what a freshly arranged binder looks like.
 */
function orderBinder(binderMovies: Movie[], binderId: number): BinderSlots {
  const slots: (Movie | undefined)[] = new Array(BINDER_CAPACITY).fill(undefined);
  const overflow: Movie[] = [];

  const placed = binderMovies
    .filter((m) => m.binderPosition != null)
    .sort((a, b) => a.binderPosition! - b.binderPosition!);

  for (const movie of placed) {
    const pos = movie.binderPosition!;
    if (pos >= 0 && pos < BINDER_CAPACITY && !slots[pos]) {
      slots[pos] = movie;
    } else {
      overflow.push(movie);
    }
  }

  let cursor = 0;
  for (const movie of autoLayout(binderMovies.filter((m) => m.binderPosition == null), binderId)) {
    while (cursor < BINDER_CAPACITY && slots[cursor]) cursor++;
    if (cursor < BINDER_CAPACITY) slots[cursor] = movie;
    else overflow.push(movie);
  }

  return { slots, overflow };
}

/** First empty pocket at or after `from`, searching in `step` direction. */
function findGap(slots: (Movie | undefined)[], from: number, step: 1 | -1): number {
  for (let i = from; i >= 0 && i < slots.length; i += step) {
    if (!slots[i]) return i;
  }
  return -1;
}

export default function BindersPage() {
  const [movies, setMovies] = useState<Movie[]>([]);
  const [binders, setBinders] = useState<Binder[]>([]);
  const [activeBinder, setActiveBinder] = useState<number>(2);
  const [loading, setLoading] = useState(true);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [dragPage, setDragPage] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; movie: Movie } | null>(null);
  const [dropPage, setDropPage] = useState<number | null>(null);
  const pointerY = useRef<number | null>(null);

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
    const result: Record<number, BinderSlots> = {};
    for (const binderId of BINDER_ORDER) {
      result[binderId] = orderBinder(
        movies.filter((m) => m.binderId === binderId),
        binderId
      );
    }
    return result;
  }, [movies]);

  const { slots, overflow } = useMemo(
    () => orderedByBinder[activeBinder] || { slots: [], overflow: [] },
    [orderedByBinder, activeBinder]
  );
  const activeCount = slots.filter(Boolean).length + overflow.length;
  const colors = BINDER_COLORS[activeBinder] || BINDER_COLORS[2];

  /**
   * Writes new pocket numbers for the active binder, optimistically — but
   * only for discs whose pocket actually changed. D1 bills every UPDATE as a
   * row write, and committing all ~190 slots per drag is what blew through
   * the free tier's daily write limit. The first drag in a never-arranged
   * binder still freezes every auto-placed disc (they go from NULL to a real
   * pocket); after that a drag costs only the run that moved.
   */
  const commitOrder = useCallback((next: (Movie | undefined)[]) => {
    const positions = next.flatMap((m, i) =>
      m && m.binderPosition !== i ? [{ id: m.id, position: i }] : []
    );
    if (positions.length === 0) return;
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

  // Browsers do not reliably scroll the page during an HTML5 drag, and this
  // binder runs to 56 pages, so nudge the window whenever the pointer sits near
  // the top or bottom edge. Speed ramps up the closer to the edge it gets.
  useEffect(() => {
    if (dragIndex == null && dragPage == null) return;

    const EDGE = 130;
    const MAX_SPEED = 26;
    let frame = 0;

    const trackPointer = (e: DragEvent) => {
      pointerY.current = e.clientY;
    };

    const scrollStep = () => {
      const y = pointerY.current;
      if (y != null) {
        const height = window.innerHeight;
        let delta = 0;
        if (y < EDGE) delta = -MAX_SPEED * (1 - y / EDGE);
        else if (y > height - EDGE) delta = MAX_SPEED * (1 - (height - y) / EDGE);
        if (delta) window.scrollBy(0, delta);
      }
      frame = requestAnimationFrame(scrollStep);
    };

    window.addEventListener("dragover", trackPointer);
    frame = requestAnimationFrame(scrollStep);

    return () => {
      window.removeEventListener("dragover", trackPointer);
      cancelAnimationFrame(frame);
      pointerY.current = null;
    };
  }, [dragIndex, dragPage]);

  // The context menu closes on anything that is not a click inside it. The
  // click listener waits a tick because a ctrl-click on macOS fires both
  // contextmenu and click, which would close the menu as it opened.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };
    const timer = setTimeout(() => window.addEventListener("click", close), 0);
    window.addEventListener("scroll", close, true);
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  /** Sends a disc to another binder; it auto-places by category once there. */
  const moveToBinder = useCallback((movie: Movie, binderId: number) => {
    setMenu(null);
    if (movie.binderId === binderId) return;

    setMovies((prev) =>
      prev.map((m) =>
        m.id === movie.id ? { ...m, binderId, binderPosition: null } : m
      )
    );
    fetch(`/api/movies/${movie.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ binderId, binderPosition: null }),
    });
  }, []);

  const openMenu = useCallback((e: React.MouseEvent, movie: Movie) => {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY, movie });
  }, []);

  const endDrag = useCallback(() => {
    setDragIndex(null);
    setDropIndex(null);
    setDragPage(null);
    setDropPage(null);
  }, []);

  /**
   * Moving a whole page is pulling the sleeve out and pushing it back in
   * somewhere else: the pages in between slide along by one. Gaps inside a
   * page travel with it, so a half-full page stays half full.
   */
  const handlePageDrop = useCallback(
    (e: React.DragEvent, to: number) => {
      e.preventDefault();
      const from = dragPage;
      endDrag();
      if (from == null || to === from) return;

      const pages: (Movie | undefined)[][] = [];
      for (let i = 0; i < slots.length; i += SLOTS_PER_PAGE) {
        pages.push(slots.slice(i, i + SLOTS_PER_PAGE));
      }
      const [moved] = pages.splice(from, 1);
      pages.splice(to, 0, moved);
      commitOrder(pages.flat());
    },
    [dragPage, slots, commitOrder, endDrag]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent, to: number) => {
      e.preventDefault();
      const from = dragIndex;
      endDrag();
      if (from == null || to === from) return;

      const moved = slots[from];
      if (!moved) return;

      const next = [...slots];
      next[from] = undefined;

      if (next[to]) {
        // The pocket is taken, so shove that run of discs along into the
        // nearest gap — forwards if there is one, otherwise backwards. The
        // vacated pocket counts as a gap, which makes a packed run behave
        // exactly like the old insert-and-shift.
        const gap = findGap(next, to, 1);
        if (gap !== -1) {
          for (let i = gap; i > to; i--) next[i] = next[i - 1];
        } else {
          const back = findGap(next, to, -1);
          if (back === -1) return;
          for (let i = back; i < to; i++) next[i] = next[i + 1];
        }
      }

      next[to] = moved;
      commitOrder(next);
    },
    [dragIndex, slots, commitOrder, endDrag]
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

      {overflow.length > 0 && (
        <p className="max-w-7xl mx-auto text-xs text-amber-600 dark:text-amber-500">
          {overflow.length} disc{overflow.length === 1 ? "" : "s"} past slot{" "}
          {BINDER_CAPACITY} and not shown — this binder is over capacity.
        </p>
      )}

      <p className="max-w-7xl mx-auto text-xs text-zinc-500 dark:text-zinc-400">
        Drag a disc onto any slot to move it. Drop it on an empty slot and it stays
        there — gaps are kept. Drop it on a taken slot and that run shifts into the
        nearest gap to make room. Drag a page by its header to move all four discs
        at once; the pages in between slide along. Right-click a disc to send it to
        another binder.
      </p>

      {/* Sections, page by page */}
      {Array.from({ length: SECTIONS_PER_BINDER }, (_, section) => {
        const sectionStart = section * SECTION_CAPACITY;
        const sectionCount = slots
          .slice(sectionStart, sectionStart + SECTION_CAPACITY)
          .filter(Boolean).length;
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
                  dragPage={dragPage}
                  dropPage={dropPage}
                  colors={colors}
                  onDragStart={setDragIndex}
                  onDragEnd={endDrag}
                  onDragOver={setDropIndex}
                  onDrop={handleDrop}
                  onPageDragStart={setDragPage}
                  onPageDragOver={setDropPage}
                  onPageDrop={handlePageDrop}
                  onContextMenu={openMenu}
                />
              ))}
            </div>
          </div>
        );
      })}

      {menu && (
        <div
          className="fixed z-50 w-64 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-xl overflow-hidden"
          style={{
            left: Math.min(menu.x, (typeof window !== "undefined" ? window.innerWidth : 0) - 272),
            top: Math.min(menu.y, (typeof window !== "undefined" ? window.innerHeight : 0) - 200),
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-2 border-b border-zinc-100 dark:border-zinc-800">
            <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {menu.movie.title}
            </div>
            <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">
              {menu.movie.binderCategory || "No category"}
            </div>
          </div>
          <div className="py-1">
            <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-zinc-400 dark:text-zinc-600">
              Move to binder
            </div>
            {BINDER_ORDER.map((binderId, idx) => {
              const binder = binders.find((b) => b.id === binderId);
              const isCurrent = menu.movie.binderId === binderId;

              return (
                <button
                  key={binderId}
                  onClick={() => moveToBinder(menu.movie, binderId)}
                  disabled={isCurrent}
                  className={cn(
                    "w-full flex items-center gap-2 px-3 py-2 text-left text-xs transition-colors",
                    isCurrent
                      ? "text-zinc-400 dark:text-zinc-600 cursor-default"
                      : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  )}
                >
                  <span
                    className={cn(
                      "w-1.5 h-1.5 rounded-full flex-shrink-0",
                      BINDER_COLORS[binderId].accentBg
                    )}
                  />
                  <span className="flex-1 min-w-0 truncate">
                    Binder {idx + 1} — {binder?.name || binderId}
                  </span>
                  {isCurrent && <Check className="w-3 h-3 flex-shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

type SlotHandlers = {
  dragIndex: number | null;
  dropIndex: number | null;
  dragPage: number | null;
  dropPage: number | null;
  colors: (typeof BINDER_COLORS)[number];
  onDragStart: (index: number) => void;
  onDragEnd: () => void;
  onDragOver: (index: number) => void;
  onDrop: (e: React.DragEvent, index: number) => void;
  onPageDragStart: (page: number) => void;
  onPageDragOver: (page: number) => void;
  onPageDrop: (e: React.DragEvent, page: number) => void;
  onContextMenu: (e: React.MouseEvent, movie: Movie) => void;
};

function BinderSpread({
  spread,
  section,
  slots,
  ...handlers
}: { spread: Spread; section: number; slots: (Movie | undefined)[] } & SlotHandlers) {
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
}: { page: number | null; section: number; slots: (Movie | undefined)[] } & SlotHandlers) {
  if (page == null) {
    return (
      <div className="hidden md:flex flex-1 items-center justify-center rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800">
        <span className="text-[9px] uppercase tracking-widest text-zinc-300 dark:text-zinc-700">
          Cover
        </span>
      </div>
    );
  }

  const absolutePage = section * PAGES_PER_SECTION + page;
  const pageNumber = absolutePage + 1;
  const startIndex = section * SECTION_CAPACITY + page * SLOTS_PER_PAGE;
  const indices = Array.from({ length: SLOTS_PER_PAGE }, (_, i) => startIndex + i);

  // Category labels only where a new cluster actually begins on this page.
  // Aligning franchises can split a cluster into two runs on one page, so the
  // same label can start twice — dedupe it rather than render it twice.
  const startingCategories = Array.from(
    new Set(
      indices
        .filter((i) => slots[i] && slots[i]!.binderCategory !== slots[i - 1]?.binderCategory)
        .map((i) => slots[i]!.binderCategory || "Other")
    )
  );

  const isPageDragging = handlers.dragPage === absolutePage;
  const isPageDropTarget =
    handlers.dropPage === absolutePage && handlers.dragPage !== absolutePage;

  return (
    <div className="flex-1 min-w-0 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1.5">
      <div
        draggable
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = "move";
          handlers.onPageDragStart(absolutePage);
        }}
        onDragEnd={handlers.onDragEnd}
        onDragOver={(e) => {
          if (handlers.dragPage == null) return;
          e.preventDefault();
          handlers.onPageDragOver(absolutePage);
        }}
        onDrop={(e) => handlers.onPageDrop(e, absolutePage)}
        title={`Page ${pageNumber} — drag to move the whole page`}
        className={cn(
          "group/page flex items-baseline gap-1 mb-1.5 min-h-4 overflow-hidden rounded px-1 -mx-1 cursor-grab active:cursor-grabbing transition-colors",
          isPageDragging && "opacity-40",
          isPageDropTarget
            ? "bg-blue-500/20 ring-1 ring-blue-400"
            : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
        )}
      >
        <GripVertical className="w-2.5 h-2.5 self-center flex-shrink-0 text-zinc-300 dark:text-zinc-700 group-hover/page:text-zinc-500" />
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
  onContextMenu,
}: { index: number; movie: Movie | undefined } & SlotHandlers) {
  const isDragging = dragIndex === index;
  const isDropTarget = dropIndex === index && dragIndex !== index;
  const isWishlist = movie?.status === "wishlist";

  const dropProps = {
    onDragOver: (e: React.DragEvent) => {
      if (dragIndex == null) return; // a whole page is in flight, not a disc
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
      onContextMenu={(e) => onContextMenu(e, movie)}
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
      title={`Slot ${index + 1} — ${movie.title} (${movie.year})${isWishlist ? " — Buy List (saved spot)" : ""}${movie.medium ? ` — ${movie.medium}` : ""}${movie.binderCategory ? ` — ${movie.binderCategory}` : ""}`}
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

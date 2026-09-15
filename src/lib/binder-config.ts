export const SECTION_LABELS: Record<number, [string, string]> = {
  1: ["Sci-Fi & Superheroes", "Fantasy & Horror"],
  2: ["Comedy", "Family & Documentary"],
  3: ["Action & Adventure", "Crime, Drama & Directors"],
};

export const FRANCHISE_PATTERNS: Array<{ pattern: RegExp; binderId: number; category: string }> = [
  { pattern: /^Star Wars/i, binderId: 1, category: "Star Wars" },
  { pattern: /^Harry Potter|^Fantastic Beasts/i, binderId: 1, category: "Harry Potter" },
  { pattern: /^(The )?(Lord of the Rings|Hobbit)/i, binderId: 1, category: "Lord of the Rings" },
  { pattern: /^Alien[s ]|^Predator|^Prometheus/i, binderId: 1, category: "Alien Universe" },
  { pattern: /^Jurassic/i, binderId: 1, category: "Jurassic Park" },
  { pattern: /^Back to the Future/i, binderId: 1, category: "Back to the Future" },
  { pattern: /^Star Trek/i, binderId: 1, category: "Star Trek" },
  { pattern: /Planet of the Apes/i, binderId: 1, category: "Planet of the Apes" },
  { pattern: /^Batman|^The Dark Knight|^Joker/i, binderId: 1, category: "Batman" },
  { pattern: /^Indiana Jones/i, binderId: 1, category: "Indiana Jones" },
  { pattern: /^Rocky|^The Expendables/i, binderId: 3, category: "Rocky" },
  { pattern: /^John Wick/i, binderId: 3, category: "John Wick" },
  {
    pattern:
      /^(Dr\. No|From Russia with Love|Goldfinger|Thunderball|You Only Live Twice|On Her Majesty|Diamonds Are Forever|Live and Let Die|The Man with the Golden Gun|The Spy Who Loved Me|Moonraker|For Your Eyes Only|Octopussy|A View to a Kill|The Living Daylights|Licence to Kill|GoldenEye|Tomorrow Never Dies|The World Is Not Enough|Die Another Day|Casino Royale|Quantum of Solace|Skyfall|Spectre|No Time to Die)$/i,
    binderId: 3,
    category: "James Bond",
  },
  { pattern: /^Mission[:\s]+Impossible/i, binderId: 3, category: "Mission: Impossible" },
  { pattern: /^Lethal Weapon/i, binderId: 3, category: "Lethal Weapon" },
  { pattern: /^Pirates of the Caribbean/i, binderId: 1, category: "Pirates of the Caribbean" },
  { pattern: /^Spider-Man/i, binderId: 1, category: "Spider-Man" },
  { pattern: /^Top Gun/i, binderId: 3, category: "Top Gun" },
  { pattern: /^(The )?Godfather/i, binderId: 3, category: "Godfather" },
  { pattern: /^Ocean'?s/i, binderId: 3, category: "Ocean's" },
  { pattern: /^Ghostbusters/i, binderId: 2, category: "Ghostbusters" },
];

export const DIRECTOR_TO_BINDER: Record<string, { binderId: number; category: string }> = {
  "Quentin Tarantino": { binderId: 3, category: "Quentin Tarantino" },
  "Martin Scorsese": { binderId: 3, category: "Martin Scorsese" },
  "Stanley Kubrick": { binderId: 3, category: "Stanley Kubrick" },
  "Christopher Nolan": { binderId: 1, category: "Christopher Nolan" },
  "Steven Spielberg": { binderId: 1, category: "Steven Spielberg" },
  "Tim Burton": { binderId: 1, category: "Tim Burton" },
  "David Fincher": { binderId: 3, category: "David Fincher" },
  "Paul Thomas Anderson": { binderId: 3, category: "Paul Thomas Anderson" },
  "Wes Anderson": { binderId: 2, category: "Wes Anderson" },
  "Kevin Smith": { binderId: 2, category: "Kevin Smith" },
  "Christopher Guest": { binderId: 2, category: "Christopher Guest" },
};

export const GENRE_TO_BINDER: Record<string, { binderId: number; category: string }> = {
  "Science Fiction": { binderId: 1, category: "Modern Sci-Fi" },
  "Sci-Fi": { binderId: 1, category: "Modern Sci-Fi" },
  Fantasy: { binderId: 1, category: "Fantasy" },
  Horror: { binderId: 1, category: "Modern Horror" },
  Thriller: { binderId: 1, category: "Mindfuck" },
  Comedy: { binderId: 2, category: "2000s Comedy" },
  Animation: { binderId: 2, category: "Family" },
  Family: { binderId: 2, category: "Family" },
  Action: { binderId: 3, category: "Modern Action" },
  Adventure: { binderId: 3, category: "Modern Action" },
  Crime: { binderId: 3, category: "Big Crime" },
  Drama: { binderId: 3, category: "TNT Drama" },
  War: { binderId: 3, category: "War" },
  Western: { binderId: 3, category: "Western" },
  Documentary: { binderId: 2, category: "Music" },
};

export function autoAssignBinder(movie: { title: string; genre?: string | null; director?: string | null }) {
  for (const { pattern, binderId, category } of FRANCHISE_PATTERNS) {
    if (pattern.test(movie.title)) return { binderId, category };
  }
  if (movie.director) {
    const match = DIRECTOR_TO_BINDER[movie.director];
    if (match) return match;
  }
  if (movie.genre) {
    const match = GENRE_TO_BINDER[movie.genre];
    if (match) return match;
  }
  return null;
}

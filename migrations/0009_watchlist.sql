CREATE TABLE watchlist (
  id integer PRIMARY KEY AUTOINCREMENT,
  movie_id integer REFERENCES movies(id),
  tmdb_id integer,
  title text NOT NULL,
  year integer,
  poster_url text,
  added_by text NOT NULL,
  created_at text DEFAULT (datetime('now'))
);

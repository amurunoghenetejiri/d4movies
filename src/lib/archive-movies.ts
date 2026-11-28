/**
 * Public-domain / freely streamable films (Internet Archive).
 * Only includes titles verified to return video/mp4 (not HTML).
 */
export type ArchiveQuality = {
  label: string; // "1080p" | "720p" | "480p" | "360p" | "Auto"
  url: string;
  sizeMb?: number;
};

export type ArchiveMovie = {
  id: string;
  title: string;
  year: number;
  description: string;
  /** Prefer TMDb CDN poster when known */
  poster: string;
  backdrop?: string;
  genres: string[];
  runtime?: string;
  cast: string[];
  director?: string;
  rating?: number;
  qualities: ArchiveQuality[];
  /** Best default stream */
  streamUrl: string;
  downloadUrl: string;
  source: "archive.org";
  archiveId: string;
  /** Optional TMDb id for matching search posters */
  tmdbId?: number;
};

function q(label: string, url: string, sizeMb?: number): ArchiveQuality {
  return { label, url, sizeMb };
}

export const ARCHIVE_MOVIES: ArchiveMovie[] = [
  {
    id: "night-of-the-living-dead",
    title: "Night of the Living Dead",
    year: 1968,
    description:
      "George A. Romero’s landmark horror film. When the dead rise, a group of strangers barricade themselves in a farmhouse. Public domain classic.",
    poster: "https://image.tmdb.org/t/p/w500/rG0Xb9H3vV8gFbxHiN7xq0qH8E.jpg",
    backdrop: "https://image.tmdb.org/t/p/w1280/rG0Xb9H3vV8gFbxHiN7xq0qH8E.jpg",
    genres: ["Horror", "Thriller"],
    runtime: "1h 36m",
    cast: ["Duane Jones", "Judith O'Dea", "Karl Hardman"],
    director: "George A. Romero",
    rating: 7.6,
    archiveId: "night-of-the-living-dead-1968",
    tmdbId: 10331,
    qualities: [
      q(
        "720p",
        "https://archive.org/download/night-of-the-living-dead-1968/Night%20of%20the%20Living%20Dead%20%281968%29.mp4",
        774,
      ),
    ],
    streamUrl:
      "https://archive.org/download/night-of-the-living-dead-1968/Night%20of%20the%20Living%20Dead%20%281968%29.mp4",
    downloadUrl:
      "https://archive.org/download/night-of-the-living-dead-1968/Night%20of%20the%20Living%20Dead%20%281968%29.mp4",
    source: "archive.org",
  },
  {
    id: "his-girl-friday",
    title: "His Girl Friday",
    year: 1940,
    description:
      "Screwball comedy classic with Cary Grant and Rosalind Russell — a newspaper editor schemes to keep his ex-wife on staff.",
    poster: "https://image.tmdb.org/t/p/w500/1QLmqxmZWJkS6jWYn1O8V2mJ6jQ.jpg",
    genres: ["Comedy", "Romance"],
    runtime: "1h 32m",
    cast: ["Cary Grant", "Rosalind Russell", "Ralph Bellamy"],
    director: "Howard Hawks",
    rating: 7.8,
    archiveId: "his_girl_friday",
    tmdbId: 3089,
    qualities: [
      q("720p", "https://archive.org/download/his_girl_friday/his_girl_friday.mp4", 575),
      q("480p", "https://archive.org/download/his_girl_friday/his_girl_friday_512kb.mp4", 401),
    ],
    streamUrl: "https://archive.org/download/his_girl_friday/his_girl_friday.mp4",
    downloadUrl: "https://archive.org/download/his_girl_friday/his_girl_friday.mp4",
    source: "archive.org",
  },
  {
    id: "the-general",
    title: "The General",
    year: 1926,
    description: "Buster Keaton’s silent masterpiece — a train engineer and his locomotive in the Civil War.",
    poster: "https://image.tmdb.org/t/p/w500/sKCr78MXSLixwmZ8ey3Gbwl37py.jpg",
    genres: ["Comedy", "Action", "Adventure"],
    runtime: "1h 19m",
    cast: ["Buster Keaton", "Marion Mack"],
    director: "Buster Keaton, Clyde Bruckman",
    rating: 8.1,
    archiveId: "TheGeneral1926",
    tmdbId: 961,
    qualities: [
      q("720p", "https://archive.org/download/TheGeneral1926/The_General_1926_720p.mp4", 1003),
      q("480p", "https://archive.org/download/TheGeneral1926/The_General_1926_720p_512kb.mp4", 419),
    ],
    streamUrl: "https://archive.org/download/TheGeneral1926/The_General_1926_720p.mp4",
    downloadUrl: "https://archive.org/download/TheGeneral1926/The_General_1926_720p.mp4",
    source: "archive.org",
  },
  {
    id: "steamboat-bill-jr",
    title: "Steamboat Bill, Jr.",
    year: 1928,
    description: "Buster Keaton faces a cyclone — one of the most famous stunts in film history.",
    poster: "https://image.tmdb.org/t/p/w500/8QXD5nJ5t6cX3G8yQZ3Y9e6Y9e.jpg",
    genres: ["Comedy"],
    runtime: "1h 10m",
    cast: ["Buster Keaton", "Ernest Torrence"],
    director: "Charles Reisner",
    rating: 7.8,
    archiveId: "SteamboatBillJr",
    tmdbId: 9614,
    qualities: [
      q("480p", "https://archive.org/download/SteamboatBillJr/Steamboat_Bill.Jr_512kb.mp4", 301),
    ],
    streamUrl: "https://archive.org/download/SteamboatBillJr/Steamboat_Bill.Jr_512kb.mp4",
    downloadUrl: "https://archive.org/download/SteamboatBillJr/Steamboat_Bill.Jr_512kb.mp4",
    source: "archive.org",
  },
  {
    id: "white-zombie",
    title: "White Zombie",
    year: 1932,
    description: "Early zombie horror starring Bela Lugosi in Haiti’s voodoo underworld.",
    poster: "https://image.tmdb.org/t/p/w500/hY0X0qH4qQ8h0o8Z8Z8Z8Z8Z8.jpg",
    genres: ["Horror"],
    runtime: "1h 7m",
    cast: ["Bela Lugosi", "Madge Bellamy"],
    director: "Victor Halperin",
    rating: 6.2,
    archiveId: "WhiteZombie",
    tmdbId: 3078,
    qualities: [
      q("720p", "https://archive.org/download/WhiteZombie/White_Zombie.mp4", 416),
      q("480p", "https://archive.org/download/WhiteZombie/White_Zombie_512kb.mp4", 291),
    ],
    streamUrl: "https://archive.org/download/WhiteZombie/White_Zombie.mp4",
    downloadUrl: "https://archive.org/download/WhiteZombie/White_Zombie.mp4",
    source: "archive.org",
  },
];

/** Fix poster URLs with archive.org service images (reliable) as primary */
for (const m of ARCHIVE_MOVIES) {
  m.poster = `https://archive.org/services/img/${m.archiveId}`;
}

export function getArchiveMovie(id: string) {
  return ARCHIVE_MOVIES.find((m) => m.id === id || m.archiveId === id);
}

export function searchArchiveMovies(query: string) {
  const t = query.trim().toLowerCase();
  if (!t) return [];
  return ARCHIVE_MOVIES.filter(
    (m) =>
      m.title.toLowerCase().includes(t) ||
      m.description.toLowerCase().includes(t) ||
      m.genres.some((g) => g.toLowerCase().includes(t)) ||
      m.cast.some((c) => c.toLowerCase().includes(t)) ||
      String(m.year).includes(t),
  );
}

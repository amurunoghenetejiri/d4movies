/**
 * AniList GraphQL — primary metadata source for Japanese anime on D4MOVIES.
 * Public API: https://graphql.anilist.co (no key required).
 */

const ENDPOINT = "https://graphql.anilist.co";

export type AnilistMedia = {
  id: number;
  idMal?: number | null;
  title: { romaji?: string | null; english?: string | null; native?: string | null };
  coverImage?: { extraLarge?: string | null; large?: string | null; color?: string | null };
  bannerImage?: string | null;
  averageScore?: number | null;
  meanScore?: number | null;
  seasonYear?: number | null;
  startDate?: { year?: number | null; month?: number | null; day?: number | null };
  episodes?: number | null;
  duration?: number | null;
  status?: string | null;
  format?: string | null;
  genres?: string[] | null;
  description?: string | null;
  studios?: { nodes?: Array<{ name?: string | null }> } | null;
  synonyms?: string[] | null;
  popularity?: number | null;
  favourites?: number | null;
  siteUrl?: string | null;
  trailer?: { id?: string | null; site?: string | null } | null;
  characters?: {
    edges?: Array<{
      role?: string | null;
      node?: {
        id?: number;
        name?: { full?: string | null };
        image?: { large?: string | null };
      } | null;
    }>;
  } | null;
};

async function gql<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`AniList ${res.status}`);
  const json = (await res.json()) as { data?: T; errors?: Array<{ message: string }> };
  if (json.errors?.length) throw new Error(json.errors[0].message);
  if (!json.data) throw new Error("AniList empty response");
  return json.data;
}

const MEDIA_FIELDS = `
  id
  idMal
  title { romaji english native }
  coverImage { extraLarge large color }
  bannerImage
  averageScore
  meanScore
  seasonYear
  startDate { year month day }
  episodes
  duration
  status
  format
  genres
  description
  studios { nodes { name } }
  popularity
  favourites
  siteUrl
  trailer { id site }
`;

/** Trending + popular Japanese anime pages (metadata only). */
export async function fetchAnilistAnimePage(page = 1, perPage = 30): Promise<AnilistMedia[]> {
  const query = `
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        media(
          type: ANIME
          sort: [TRENDING_DESC, POPULARITY_DESC]
          isAdult: false
          countryOfOrigin: JP
        ) {
          ${MEDIA_FIELDS}
        }
      }
    }
  `;
  const data = await gql<{ Page: { media: AnilistMedia[] } }>(query, { page, perPage });
  return data.Page?.media ?? [];
}

export async function fetchAnilistPopularPage(page = 1, perPage = 30): Promise<AnilistMedia[]> {
  const query = `
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        media(
          type: ANIME
          sort: [POPULARITY_DESC, SCORE_DESC]
          isAdult: false
          countryOfOrigin: JP
        ) {
          ${MEDIA_FIELDS}
        }
      }
    }
  `;
  const data = await gql<{ Page: { media: AnilistMedia[] } }>(query, { page, perPage });
  return data.Page?.media ?? [];
}

export async function fetchAnilistMedia(id: number): Promise<AnilistMedia | null> {
  const query = `
    query ($id: Int) {
      Media(id: $id, type: ANIME) {
        ${MEDIA_FIELDS}
        characters(perPage: 12, sort: [ROLE, RELEVANCE]) {
          edges {
            role
            node {
              id
              name { full }
              image { large }
            }
          }
        }
      }
    }
  `;
  try {
    const data = await gql<{ Media: AnilistMedia }>(query, { id });
    return data.Media ?? null;
  } catch {
    return null;
  }
}

export async function searchAnilistAnime(term: string, page = 1): Promise<AnilistMedia[]> {
  const q = term.trim();
  if (q.length < 2) return [];
  const query = `
    query ($page: Int, $search: String) {
      Page(page: $page, perPage: 24) {
        media(type: ANIME, search: $search, isAdult: false, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
          ${MEDIA_FIELDS}
        }
      }
    }
  `;
  const data = await gql<{ Page: { media: AnilistMedia[] } }>(query, { page, search: q });
  return data.Page?.media ?? [];
}

export function anilistDisplayTitle(m: AnilistMedia): string {
  return (m.title?.english || m.title?.romaji || m.title?.native || "Anime").trim();
}

export function anilistPoster(m: AnilistMedia): string {
  return m.coverImage?.extraLarge || m.coverImage?.large || "";
}

export function anilistYear(m: AnilistMedia): number | null {
  return m.seasonYear || m.startDate?.year || null;
}

export function anilistScore10(m: AnilistMedia): number {
  if (m.averageScore) return Number(m.averageScore) / 10;
  if (m.meanScore) return Number(m.meanScore) / 10;
  return 0;
}

export function stripHtml(html: string | null | undefined): string {
  return String(html || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .trim();
}

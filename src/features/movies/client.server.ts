import "server-only";
import { unstable_cache } from "next/cache";
import { fail, type Result } from "@/lib/result";
import { normalizeList, normalizeDetail, normalizeCatalog } from "./normalize";
import {
  DEFAULT_MOVIE_SOURCE,
  getMovieSourceMeta,
  type MovieSourceId,
} from "./sources";
import { getActiveMovieSource } from "./source.server";
import type {
  BrowseQuery,
  Page,
  MovieSummary,
  MovieDetail,
  CatalogOption,
} from "./types";

const VSMOV_TYPE_MAP: Record<string, string> = {
  "phim-le": "single",
  "phim-bo": "series",
  "hoat-hinh": "hoathinh",
  "tv-shows": "tvshows",
};

export async function requestJson(
  path: string,
  fetcher: typeof fetch = fetch,
  baseUrl = getMovieSourceMeta(DEFAULT_MOVIE_SOURCE).apiBaseUrl,
): Promise<Result<unknown>> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetcher(baseUrl + path, {
        signal: AbortSignal.timeout(10000),
        headers: { accept: "application/json" },
        next: { revalidate: 300 },
      });
      if (response.status === 404)
        return fail("NOT_FOUND", "Không tìm thấy phim này.");
      if (!response.ok) {
        if (response.status < 500 && response.status !== 429) break;
        throw new Error("upstream");
      }
      const json = await response.json();
      if (json?.status === false || json?.status === "error")
        return fail("NOT_FOUND", "Nguồn phim chưa có nội dung này.");
      return { ok: true, data: json };
    } catch {
      if (attempt === 1) break;
    }
  }
  return fail(
    "UPSTREAM_UNAVAILABLE",
    "Nguồn phim đang phản hồi chậm. Vui lòng thử lại sau.",
  );
}

function buildKkphimListPath(query: BrowseQuery): Result<string> {
  if (query.keyword && query.type)
    return fail(
      "VALIDATION",
      "Nguồn phim chưa hỗ trợ tìm theo tên kết hợp loại phim. Hãy chọn “Tất cả loại phim” để tìm theo tên, hoặc bỏ từ khóa để lọc theo loại.",
    );
  const p = new URLSearchParams({
    page: String(query.page),
    sort_field: query.sort === "year" ? "year" : "modified.time",
    sort_type: "desc",
  });
  for (const key of ["category", "country", "year"] as const)
    if (query[key]) p.set(key, String(query[key]));
  let path = "/v1/api/danh-sach/" + (query.type || "phim-moi");
  if (query.keyword) {
    path = "/v1/api/tim-kiem";
    p.set("keyword", query.keyword);
    p.set("limit", "24");
  }
  if (
    !query.keyword &&
    !query.type &&
    !query.category &&
    !query.country &&
    !query.year &&
    query.sort !== "year"
  )
    path = "/danh-sach/phim-moi-cap-nhat";
  return { ok: true, data: path + "?" + p };
}

function buildVsmovListPath(query: BrowseQuery): Result<string> {
  const mappedType = query.type ? VSMOV_TYPE_MAP[query.type] : undefined;
  const p = new URLSearchParams({
    page: String(query.page),
    limit: "24",
  });

  if (query.keyword) {
    p.set("keyword", query.keyword);
    if (query.category) p.set("category", query.category);
    if (query.country) p.set("country", query.country);
    if (query.year) p.set("year", String(query.year));
    if (mappedType) p.set("type", mappedType);
    return { ok: true, data: "/tim-kiem?" + p };
  }

  if (query.category) {
    if (query.country) p.set("country", query.country);
    if (query.year) p.set("year", String(query.year));
    if (mappedType) p.set("type", mappedType);
    return {
      ok: true,
      data: "/the-loai/" + encodeURIComponent(query.category) + "?" + p,
    };
  }

  if (query.country) {
    if (query.year) p.set("year", String(query.year));
    if (mappedType) p.set("type", mappedType);
    return {
      ok: true,
      data: "/quoc-gia/" + encodeURIComponent(query.country) + "?" + p,
    };
  }

  if (query.year) {
    if (mappedType) p.set("type", mappedType);
    return { ok: true, data: "/nam/" + query.year + "?" + p };
  }

  if (query.type) {
    if (query.type === "phim-le" || query.type === "phim-bo") {
      return {
        ok: true,
        data: "/danh-sach/" + query.type + "?page=" + query.page,
      };
    }
    if (query.type === "hoat-hinh") {
      return { ok: true, data: "/the-loai/hoat-hinh?" + p };
    }
    if (query.type === "tv-shows") {
      return { ok: true, data: "/the-loai/truyen-hinh-thuc-te?" + p };
    }
  }

  return {
    ok: true,
    data: "/danh-sach/phim-moi-cap-nhat?page=" + query.page,
  };
}

export function buildMovieListPath(
  source: MovieSourceId,
  query: BrowseQuery,
): Result<string> {
  return source === "vsmov"
    ? buildVsmovListPath(query)
    : buildKkphimListPath(query);
}

const fetchCachedList = unstable_cache(
  async (source: MovieSourceId, fullPath: string): Promise<Result<unknown>> => {
    return requestJson(fullPath, fetch, getMovieSourceMeta(source).apiBaseUrl);
  },
  ["movie-list"],
  { revalidate: 120 },
);

const fetchCachedMovie = unstable_cache(
  async (source: MovieSourceId, slug: string): Promise<Result<MovieDetail>> => {
    const result = await requestJson(
      "/phim/" + encodeURIComponent(slug),
      fetch,
      getMovieSourceMeta(source).apiBaseUrl,
    );
    if (!result.ok) return result;
    try {
      const movie = normalizeDetail(result.data, source);
      return movie.slug
        ? { ok: true, data: movie }
        : fail("NOT_FOUND", "Không tìm thấy phim.");
    } catch {
      return fail("UPSTREAM_UNAVAILABLE", "Dữ liệu phim chưa hợp lệ.");
    }
  },
  ["movie-detail"],
  { revalidate: 300 },
);

const fetchCachedCatalogs = unstable_cache(
  async (
    source: MovieSourceId,
  ): Promise<Result<{ genres: CatalogOption[]; countries: CatalogOption[] }>> => {
    const baseUrl = getMovieSourceMeta(source).apiBaseUrl;
    const [genres, countries] = await Promise.all([
      requestJson("/the-loai", fetch, baseUrl),
      requestJson("/quoc-gia", fetch, baseUrl),
    ]);
    if (!genres.ok) return genres;
    if (!countries.ok) return countries;
    return {
      ok: true,
      data: {
        genres: normalizeCatalog(genres.data),
        countries: normalizeCatalog(countries.data),
      },
    };
  },
  ["movie-catalogs"],
  { revalidate: 86400 },
);

export async function listMovies(
  query: BrowseQuery,
  source?: MovieSourceId,
): Promise<Result<Page<MovieSummary>>> {
  const activeSource = source ?? (await getActiveMovieSource());
  const pathResult = buildMovieListPath(activeSource, query);
  if (!pathResult.ok) return pathResult;
  const result = await fetchCachedList(activeSource, pathResult.data);
  if (!result.ok) return result as Result<never>;
  try {
    return {
      ok: true,
      data: normalizeList(result.data, undefined, activeSource),
    };
  } catch {
    return fail("UPSTREAM_UNAVAILABLE", "Dữ liệu nguồn phim chưa hợp lệ.");
  }
}

export async function getMovie(
  slug: string,
  source?: MovieSourceId,
): Promise<Result<MovieDetail>> {
  if (!/^[a-z0-9-]{1,200}$/.test(slug))
    return fail("NOT_FOUND", "Không tìm thấy phim.");
  const activeSource = source ?? (await getActiveMovieSource());
  return fetchCachedMovie(activeSource, slug);
}

export async function getCatalogs(
  source?: MovieSourceId,
): Promise<Result<{ genres: CatalogOption[]; countries: CatalogOption[] }>> {
  const activeSource = source ?? (await getActiveMovieSource());
  return fetchCachedCatalogs(activeSource);
}

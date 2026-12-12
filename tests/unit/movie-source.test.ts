import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_MOVIE_SOURCE,
  MOVIE_SOURCE_COOKIE,
  parseMovieSource,
} from "@/features/movies/sources";
import { POST } from "@/app/api/movie-source/route";
import { GET as getSuggestions } from "@/app/api/search-suggestions/route";
import { listMovies } from "@/features/movies/client.server";

vi.mock("@/features/movies/client.server", () => ({ listMovies: vi.fn() }));
const mockListMovies = vi.mocked(listMovies);

beforeEach(() => {
  mockListMovies.mockReset();
});

describe("movie source registry & API", () => {
  it("parses valid sources and falls back to kkphim", () => {
    expect(parseMovieSource("vsmov")).toBe("vsmov");
    expect(parseMovieSource("kkphim")).toBe("kkphim");
    expect(parseMovieSource("unknown")).toBe(DEFAULT_MOVIE_SOURCE);
    expect(parseMovieSource(undefined)).toBe(DEFAULT_MOVIE_SOURCE);
  });

  it("sets vphim_source cookie for valid sources and rejects invalid sources", async () => {
    const validRes = await POST(
      new Request("http://localhost/api/movie-source", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ source: "vsmov" }),
      }),
    );
    expect(validRes.status).toBe(200);
    expect(await validRes.json()).toEqual({ ok: true, source: "vsmov" });
    expect(validRes.headers.get("set-cookie")).toContain(
      `${MOVIE_SOURCE_COOKIE}=vsmov`,
    );

    const kkRes = await POST(
      new Request("http://localhost/api/movie-source", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ source: "kkphim" }),
      }),
    );
    expect(kkRes.status).toBe(200);
    expect(kkRes.headers.get("set-cookie")).toContain(
      `${MOVIE_SOURCE_COOKIE}=kkphim`,
    );

    const invalidRes = await POST(
      new Request("http://localhost/api/movie-source", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ source: "invalid-source" }),
      }),
    );
    expect(invalidRes.status).toBe(400);
    expect(await invalidRes.json()).toMatchObject({ ok: false });
  });

  it("forwards explicit source query parameter in search suggestions", async () => {
    mockListMovies.mockResolvedValue({
      ok: true,
      data: { page: 1, totalPages: 1, items: [] },
    });

    const response = await getSuggestions(
      new Request(
        "http://localhost/api/search-suggestions?keyword=avengers&source=vsmov",
      ),
    );
    expect(response.status).toBe(200);
    expect(mockListMovies).toHaveBeenCalledWith(
      { page: 1, keyword: "avengers" },
      "vsmov",
    );
    expect(response.headers.get("cache-control")).toContain("s-maxage=120");
  });
});

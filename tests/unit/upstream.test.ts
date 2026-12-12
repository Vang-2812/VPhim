import { it, expect } from "vitest";
import {
  requestJson,
  listMovies,
  buildMovieListPath,
} from "@/features/movies/client.server";
it("explicitly rejects provider-unsupported keyword/type combinations", async () => {
  expect(
    await listMovies(
      { keyword: "batman", type: "phim-bo", page: 1 },
      "kkphim",
    ),
  ).toMatchObject({ ok: false, code: "VALIDATION" });
});
it("returns a recoverable error after at most one retry on a failed provider", async () => {
  let attempts = 0;
  const r = await requestJson("/test", async () => {
    attempts++;
    throw new Error("network");
  });
  expect(r).toMatchObject({ ok: false, code: "UPSTREAM_UNAVAILABLE" });
  expect(attempts).toBe(2);
});
it("does not retry an absent movie", async () => {
  let attempts = 0;
  const r = await requestJson("/test", async () => {
    attempts++;
    return new Response("{}", { status: 404 });
  });
  expect(r).toMatchObject({ ok: false, code: "NOT_FOUND" });
  expect(attempts).toBe(1);
});
it("uses custom baseUrl in requestJson", async () => {
  let requestedUrl = "";
  const r = await requestJson(
    "/danh-sach/phim-moi-cap-nhat?page=1",
    async (input) => {
      requestedUrl = String(input);
      return new Response(JSON.stringify({ status: true, items: [] }), {
        status: 200,
      });
    },
    "https://vsmov.com/api",
  );
  expect(r.ok).toBe(true);
  expect(requestedUrl).toBe(
    "https://vsmov.com/api/danh-sach/phim-moi-cap-nhat?page=1",
  );
});
it("builds VSMov endpoints across homepage, keyword, category, country, year, and type", () => {
  expect(buildMovieListPath("vsmov", { page: 2 })).toEqual({
    ok: true,
    data: "/danh-sach/phim-moi-cap-nhat?page=2",
  });
  expect(
    buildMovieListPath("vsmov", {
      page: 1,
      keyword: "avengers",
      type: "phim-bo",
      category: "hanh-dong",
      country: "au-my",
      year: 2019,
    }),
  ).toEqual({
    ok: true,
    data: "/tim-kiem?page=1&limit=24&keyword=avengers&category=hanh-dong&country=au-my&year=2019&type=series",
  });
  expect(
    buildMovieListPath("vsmov", {
      page: 1,
      category: "hanh-dong",
      country: "au-my",
      year: 2024,
      type: "phim-le",
    }),
  ).toEqual({
    ok: true,
    data: "/the-loai/hanh-dong?page=1&limit=24&country=au-my&year=2024&type=single",
  });
  expect(
    buildMovieListPath("vsmov", {
      page: 1,
      country: "nhat-ban",
      year: 2025,
      type: "hoat-hinh",
    }),
  ).toEqual({
    ok: true,
    data: "/quoc-gia/nhat-ban?page=1&limit=24&year=2025&type=hoathinh",
  });
  expect(buildMovieListPath("vsmov", { page: 1, year: 2025 })).toEqual({
    ok: true,
    data: "/nam/2025?page=1&limit=24",
  });
  expect(buildMovieListPath("vsmov", { page: 1, type: "phim-le" })).toEqual({
    ok: true,
    data: "/danh-sach/phim-le?page=1",
  });
  expect(buildMovieListPath("vsmov", { page: 1, type: "phim-bo" })).toEqual({
    ok: true,
    data: "/danh-sach/phim-bo?page=1",
  });
  expect(buildMovieListPath("vsmov", { page: 1, type: "hoat-hinh" })).toEqual({
    ok: true,
    data: "/the-loai/hoat-hinh?page=1&limit=24",
  });
  expect(buildMovieListPath("vsmov", { page: 1, type: "tv-shows" })).toEqual({
    ok: true,
    data: "/the-loai/truyen-hinh-thuc-te?page=1&limit=24",
  });
});

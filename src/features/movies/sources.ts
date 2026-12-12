export type MovieSourceId = "kkphim" | "vsmov";

export const DEFAULT_MOVIE_SOURCE: MovieSourceId = "kkphim";

export const MOVIE_SOURCE_COOKIE = "vphim_source";

export interface MovieSourceMeta {
  id: MovieSourceId;
  label: string;
  homepageUrl: string;
  apiBaseUrl: string;
  description: string;
}

export const MOVIE_SOURCES: readonly MovieSourceMeta[] = [
  {
    id: "kkphim",
    label: "KKPhim",
    homepageUrl: "https://kkphim.com",
    apiBaseUrl: "https://phimapi.com",
    description: "Nguồn KKPhim (ưu tiên phát trực tiếp HLS)",
  },
  {
    id: "vsmov",
    label: "VSMov",
    homepageUrl: "https://vsmov.com",
    apiBaseUrl: "https://vsmov.com/api",
    description: "Nguồn VSMov (cập nhật nhanh từ vsmov.com)",
  },
] as const;

export function isMovieSourceId(value: unknown): value is MovieSourceId {
  return value === "kkphim" || value === "vsmov";
}

export function parseMovieSource(
  value: string | null | undefined,
): MovieSourceId {
  return value === "vsmov" ? "vsmov" : DEFAULT_MOVIE_SOURCE;
}

export function getMovieSourceMeta(id: MovieSourceId): MovieSourceMeta {
  return (
    MOVIE_SOURCES.find((source) => source.id === id) ?? MOVIE_SOURCES[0]
  );
}

const HOME_GENRE_CHIPS: Record<
  MovieSourceId,
  readonly (readonly [string, string])[]
> = {
  kkphim: [
    ["hanh-dong", "Hành động"],
    ["tinh-cam", "Tình cảm"],
    ["hai-huoc", "Hài hước"],
    ["khoa-hoc", "Khoa học"],
    ["kinh-di", "Kinh dị"],
  ],
  vsmov: [
    ["hanh-dong", "Hành động"],
    ["lang-man", "Lãng mạn"],
    ["hai", "Hài hước"],
    ["khoa-hoc-vien-tuong", "Khoa học"],
    ["kinh-di", "Kinh dị"],
  ],
};

export function getHomeGenreChips(
  source: MovieSourceId,
): readonly (readonly [string, string])[] {
  return HOME_GENRE_CHIPS[source] ?? HOME_GENRE_CHIPS[DEFAULT_MOVIE_SOURCE];
}

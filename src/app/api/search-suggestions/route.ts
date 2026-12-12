import { listMovies } from "@/features/movies/client.server";
import { parseMovieSource } from "@/features/movies/sources";

export async function GET(request: Request): Promise<Response> {
  const searchParams = new URL(request.url).searchParams;
  const keyword = searchParams.get("keyword")?.trim().slice(0, 120) || "";
  if (keyword.length < 2) return Response.json({ items: [] });

  const rawSource = searchParams.get("source");
  const result = rawSource
    ? await listMovies({ page: 1, keyword }, parseMovieSource(rawSource))
    : await listMovies({ page: 1, keyword });

  if (!result.ok) {
    return Response.json(
      { items: [], error: result.message },
      { status: 503 },
    );
  }

  return Response.json(
    {
      items: result.data.items.slice(0, 5).map((movie) => ({
        slug: movie.slug,
        title: movie.title,
        posterUrl: movie.posterUrl,
        year: movie.year,
        quality: movie.quality,
      })),
    },
    {
      headers: {
        "Cache-Control": rawSource
          ? "public, s-maxage=120, stale-while-revalidate=300"
          : "private, no-cache",
      },
    },
  );
}

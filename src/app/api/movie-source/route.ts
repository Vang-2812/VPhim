import { NextResponse } from "next/server";
import {
  MOVIE_SOURCE_COOKIE,
  isMovieSourceId,
} from "@/features/movies/sources";

export async function POST(request: Request): Promise<Response> {
  let body: { source?: unknown } | null = null;
  try {
    body = (await request.json()) as { source?: unknown };
  } catch {
    body = null;
  }

  if (!isMovieSourceId(body?.source)) {
    return NextResponse.json(
      { ok: false, error: "Nguồn phim không hợp lệ." },
      { status: 400 },
    );
  }

  const response = NextResponse.json({ ok: true, source: body.source });
  response.cookies.set(MOVIE_SOURCE_COOKIE, body.source, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}

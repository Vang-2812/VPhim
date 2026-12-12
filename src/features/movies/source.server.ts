import "server-only";
import { cookies } from "next/headers";
import {
  DEFAULT_MOVIE_SOURCE,
  MOVIE_SOURCE_COOKIE,
  parseMovieSource,
  type MovieSourceId,
} from "./sources";

export async function getActiveMovieSource(): Promise<MovieSourceId> {
  try {
    const store = await cookies();
    return parseMovieSource(store.get(MOVIE_SOURCE_COOKIE)?.value);
  } catch {
    return DEFAULT_MOVIE_SOURCE;
  }
}

"use client";

import { useState } from "react";
import { Layers } from "lucide-react";
import {
  DEFAULT_MOVIE_SOURCE,
  MOVIE_SOURCES,
  isMovieSourceId,
  type MovieSourceId,
} from "@/features/movies/sources";

export type SourceSwitchTarget =
  | { kind: "assign"; url: string }
  | { kind: "reload" };

export function resolveSourceSwitchTarget(
  pathname: string,
  search: string,
): SourceSwitchTarget {
  if (pathname.startsWith("/phim/") || pathname.startsWith("/xem/")) {
    return { kind: "assign", url: "/" };
  }
  if (pathname === "/kham-pha") {
    const keyword = new URLSearchParams(search).get("keyword")?.trim();
    return {
      kind: "assign",
      url: keyword
        ? "/kham-pha?keyword=" + encodeURIComponent(keyword)
        : "/kham-pha",
    };
  }
  return { kind: "reload" };
}

export function SourceSwitcher({
  initialSource,
  onNavigate,
}: {
  initialSource: MovieSourceId;
  onNavigate?: (target: SourceSwitchTarget) => void;
}): React.JSX.Element {
  const [source, setSource] = useState<MovieSourceId>(initialSource);
  const [pending, setPending] = useState(false);

  async function handleChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value;
    if (!isMovieSourceId(next) || next === source || pending) return;
    const prev = source;
    setSource(next);
    setPending(true);
    try {
      const response = await fetch("/api/movie-source", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ source: next }),
      });
      if (!response.ok) {
        setSource(prev);
        setPending(false);
        return;
      }
      const target = resolveSourceSwitchTarget(
        window.location.pathname,
        window.location.search,
      );
      if (onNavigate) {
        onNavigate(target);
        setPending(false);
        return;
      }
      if (target.kind === "assign") {
        window.location.assign(target.url);
      } else {
        window.location.reload();
      }
    } catch {
      setSource(prev);
      setPending(false);
    }
  }

  return (
    <div className="header-source" data-pending={pending ? "true" : undefined}>
      <Layers size={15} aria-hidden="true" />
      <select
        aria-label="Chọn nguồn phim"
        title="Nguồn phim"
        value={source}
        disabled={pending}
        onChange={handleChange}
      >
        {MOVIE_SOURCES.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function SourceSwitcherFallback(): React.JSX.Element {
  return (
    <div className="header-source" aria-busy="true">
      <Layers size={15} aria-hidden="true" />
      <select
        aria-label="Chọn nguồn phim"
        value={DEFAULT_MOVIE_SOURCE}
        disabled
      >
        {MOVIE_SOURCES.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
    </div>
  );
}

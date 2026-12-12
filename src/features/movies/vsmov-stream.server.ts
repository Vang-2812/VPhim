import "server-only";
import { unstable_cache } from "next/cache";
import { safeMediaUrl } from "./media-policy";
import type { SubtitleTrack } from "./types";

export interface ResolvedVsmovStream {
  hlsUrl: string;
  subtitles: SubtitleTrack[];
}

const VSMOV_EMBED_HOST_RE = /^([a-z0-9-]+\.)?streamvsmov\.com$/i;
const VSMOV_EMBED_PATH_RE = /^\/video\/([a-zA-Z0-9_-]{6,128})$/;

const SUBTITLE_LABELS: Record<string, string> = {
  vi: "Tiếng Việt",
  vie: "Tiếng Việt",
  en: "English",
  eng: "English",
  zh: "Tiếng Trung",
  chi: "Tiếng Trung",
  zho: "Tiếng Trung",
  ko: "Tiếng Hàn",
  kor: "Tiếng Hàn",
  ja: "Tiếng Nhật",
  jpn: "Tiếng Nhật",
};

function parseVsmovEmbedParts(
  value: string | null | undefined,
): { origin: string; hash: string } | null {
  if (typeof value !== "string" || !value.startsWith("https://")) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.port) return null;
    if (!VSMOV_EMBED_HOST_RE.test(url.hostname)) return null;
    const match = VSMOV_EMBED_PATH_RE.exec(url.pathname);
    if (!match) return null;
    return { origin: url.origin, hash: match[1] };
  } catch {
    return null;
  }
}

export function isVsmovEmbedUrl(value: string | null | undefined): boolean {
  return parseVsmovEmbedParts(value) !== null;
}

function formatSubtitleLabel(lang: string, rawName: unknown): string {
  if (SUBTITLE_LABELS[lang]) return SUBTITLE_LABELS[lang];
  if (typeof rawName === "string") {
    const cleaned = rawName.replace(/\s+/g, " ").trim();
    if (cleaned) return cleaned;
  }
  return lang.toUpperCase();
}

export function parseVsmovEmbedHtml(
  embedUrl: string,
  html: string,
): ResolvedVsmovStream | null {
  const parts = parseVsmovEmbedParts(embedUrl);
  if (!parts) return null;

  const signedEnabledMatch = /enableSignedUrl:\s*(true|false)/.exec(html);
  const signedMasterMatch = /signedMasterUrl:\s*"([^"]*)"/.exec(html);
  const enableSignedUrl = signedEnabledMatch?.[1] === "true";
  const rawSignedMaster = signedMasterMatch?.[1]?.trim() || "";

  let candidateHls = `${parts.origin}/stream/${parts.hash}/master.m3u8`;
  if (enableSignedUrl && rawSignedMaster) {
    try {
      candidateHls = new URL(rawSignedMaster, parts.origin).href;
    } catch {
      return null;
    }
  }

  const hlsUrl = safeMediaUrl(candidateHls, "hls");
  if (!hlsUrl) return null;

  const subtitles: SubtitleTrack[] = [];
  const seenUrls = new Set<string>();
  const subMatch = /subtitles:\s*(\[[\s\S]*?\])/.exec(html);
  if (subMatch) {
    try {
      const parsed: unknown = JSON.parse(subMatch[1]);
      if (Array.isArray(parsed)) {
        parsed.forEach((entry, index) => {
          if (!entry || typeof entry !== "object") return;
          const item = entry as Record<string, unknown>;
          if (typeof item.url !== "string" || !item.url.trim()) return;
          let absUrl: string;
          try {
            absUrl = new URL(item.url.trim(), parts.origin).href;
          } catch {
            return;
          }
          const safeUrl = safeMediaUrl(absUrl, "subtitle");
          if (!safeUrl || seenUrls.has(safeUrl)) return;
          seenUrls.add(safeUrl);

          const rawLang =
            typeof item.code === "string"
              ? item.code.trim().toLowerCase()
              : "";
          const lang = rawLang || "und";
          subtitles.push({
            id: `${lang}-${index}`,
            lang,
            label: formatSubtitleLabel(lang, item.name),
            url: safeUrl,
          });
        });
      }
    } catch {
      // Ignore malformed subtitle metadata and still return HLS stream
    }
  }

  subtitles.sort((a, b) => {
    const aIsVi = a.lang === "vi" || a.lang === "vie";
    const bIsVi = b.lang === "vi" || b.lang === "vie";
    if (aIsVi === bIsVi) return 0;
    return aIsVi ? -1 : 1;
  });

  return { hlsUrl, subtitles };
}

const fetchCachedVsmovStream = unstable_cache(
  async (embedUrl: string): Promise<ResolvedVsmovStream | null> => {
    try {
      const response = await fetch(embedUrl, {
        signal: AbortSignal.timeout(8000),
        headers: { accept: "text/html" },
        next: { revalidate: 300 },
      });
      if (!response.ok) return null;
      const html = await response.text();
      return parseVsmovEmbedHtml(embedUrl, html);
    } catch {
      return null;
    }
  },
  ["vsmov-stream"],
  { revalidate: 300 },
);

export async function resolveVsmovStream(
  embedUrl: string | null | undefined,
): Promise<ResolvedVsmovStream | null> {
  if (!embedUrl || !isVsmovEmbedUrl(embedUrl)) return null;
  return fetchCachedVsmovStream(embedUrl);
}

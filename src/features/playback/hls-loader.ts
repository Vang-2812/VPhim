import type {
  FragmentLoaderConstructor,
  FragmentLoaderContext,
  HlsConfig,
  Loader,
  LoaderCallbacks,
  LoaderConfiguration,
  LoaderContext,
  LoaderStats,
} from "hls.js";

const VSMOV_STREAM_HOST_RE = /^([a-z0-9-]+\.)?streamvsmov\.com$/i;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_IEND = [0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
const TS_PACKET_SIZE = 188;

export function isVsmovStreamUrl(url: string | null | undefined): boolean {
  if (typeof url !== "string" || !url.startsWith("https://")) return false;
  try {
    const parsed = new URL(url);
    return VSMOV_STREAM_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
}

function matchesBytes(
  bytes: Uint8Array,
  offset: number,
  pattern: readonly number[],
): boolean {
  if (offset < 0 || offset + pattern.length > bytes.length) return false;
  for (let i = 0; i < pattern.length; i++) {
    if (bytes[offset + i] !== pattern[i]) return false;
  }
  return true;
}

export function stripPngPrefixFromTs(buffer: ArrayBuffer): ArrayBuffer {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < TS_PACKET_SIZE * 3) return buffer;
  if (!matchesBytes(bytes, 0, PNG_SIGNATURE)) return buffer;

  let searchStart = PNG_SIGNATURE.length;
  const maxHeaderScan = Math.min(bytes.length - PNG_IEND.length, 65536);
  for (let i = PNG_SIGNATURE.length; i <= maxHeaderScan; i++) {
    if (matchesBytes(bytes, i, PNG_IEND)) {
      searchStart = i + PNG_IEND.length;
      break;
    }
  }

  const maxTsScan = Math.min(
    bytes.length - TS_PACKET_SIZE * 2 - 1,
    searchStart + 4096,
  );
  for (let i = searchStart; i <= maxTsScan; i++) {
    if (
      bytes[i] === 0x47 &&
      bytes[i + TS_PACKET_SIZE] === 0x47 &&
      bytes[i + TS_PACKET_SIZE * 2] === 0x47
    ) {
      return buffer.slice(i);
    }
  }

  return buffer;
}

export function createTsSanitizingLoader(
  BaseLoader: HlsConfig["loader"],
): FragmentLoaderConstructor {
  return class TsSanitizingLoader implements Loader<FragmentLoaderContext> {
    private inner: Loader<LoaderContext>;

    constructor(config: HlsConfig) {
      this.inner = new BaseLoader(config);
    }

    get context(): FragmentLoaderContext | null {
      return this.inner.context as FragmentLoaderContext | null;
    }

    get stats(): LoaderStats {
      return this.inner.stats;
    }

    getCacheAge(): number | null {
      return this.inner.getCacheAge ? this.inner.getCacheAge() : null;
    }

    getResponseHeader(name: string): string | null {
      return this.inner.getResponseHeader
        ? this.inner.getResponseHeader(name)
        : null;
    }

    destroy(): void {
      this.inner.destroy();
    }

    abort(): void {
      this.inner.abort();
    }

    load(
      context: FragmentLoaderContext,
      config: LoaderConfiguration,
      callbacks: LoaderCallbacks<FragmentLoaderContext>,
    ): void {
      const wrappedCallbacks: LoaderCallbacks<LoaderContext> = {
        ...callbacks,
        onSuccess(response, stats, ctx, networkDetails) {
          const nextResponse =
            response.data instanceof ArrayBuffer
              ? { ...response, data: stripPngPrefixFromTs(response.data) }
              : response;
          callbacks.onSuccess(
            nextResponse,
            stats,
            ctx as FragmentLoaderContext,
            networkDetails,
          );
        },
        onError(error, ctx, networkDetails, stats) {
          callbacks.onError(
            error,
            ctx as FragmentLoaderContext,
            networkDetails,
            stats,
          );
        },
        onTimeout(stats, ctx, networkDetails) {
          callbacks.onTimeout(
            stats,
            ctx as FragmentLoaderContext,
            networkDetails,
          );
        },
        onAbort: callbacks.onAbort
          ? (stats, ctx, networkDetails) => {
              callbacks.onAbort!(
                stats,
                ctx as FragmentLoaderContext,
                networkDetails,
              );
            }
          : undefined,
        onProgress: callbacks.onProgress
          ? (stats, ctx, data, networkDetails) => {
              callbacks.onProgress!(
                stats,
                ctx as FragmentLoaderContext,
                data,
                networkDetails,
              );
            }
          : undefined,
      };
      this.inner.load(context, config, wrappedCallbacks);
    }
  };
}

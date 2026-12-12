import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  SourceSwitcher,
  resolveSourceSwitchTarget,
} from "@/components/layout/source-switcher";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("resolveSourceSwitchTarget", () => {
  it("redirects movie detail and watch pages to home so stale slugs do not 404", () => {
    expect(resolveSourceSwitchTarget("/phim/co-nhac", "")).toEqual({
      kind: "assign",
      url: "/",
    });
    expect(resolveSourceSwitchTarget("/xem/co-nhac", "?server=1")).toEqual({
      kind: "assign",
      url: "/",
    });
  });

  it("preserves only keyword when switching source on /kham-pha", () => {
    expect(
      resolveSourceSwitchTarget(
        "/kham-pha",
        "?keyword=avengers&category=hanh-dong&page=3",
      ),
    ).toEqual({
      kind: "assign",
      url: "/kham-pha?keyword=avengers",
    });
    expect(resolveSourceSwitchTarget("/kham-pha", "?category=hanh-dong")).toEqual({
      kind: "assign",
      url: "/kham-pha",
    });
  });

  it("reloads other routes in place", () => {
    expect(resolveSourceSwitchTarget("/", "")).toEqual({ kind: "reload" });
    expect(resolveSourceSwitchTarget("/tai-khoan", "")).toEqual({
      kind: "reload",
    });
  });
});

describe("SourceSwitcher", () => {
  it("renders KKPhim and VSMov options and switches source via API", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({ ok: true, source: "vsmov" }),
    );
    const onNavigate = vi.fn();
    vi.stubGlobal("fetch", fetcher);

    render(<SourceSwitcher initialSource="kkphim" onNavigate={onNavigate} />);

    const select = screen.getByRole("combobox", { name: "Chọn nguồn phim" });
    expect(select).toHaveValue("kkphim");
    expect(screen.getByRole("option", { name: "KKPhim" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "VSMov" })).toBeInTheDocument();

    fireEvent.change(select, { target: { value: "vsmov" } });

    await waitFor(() => {
      expect(fetcher).toHaveBeenCalledWith(
        "/api/movie-source",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ source: "vsmov" }),
        }),
      );
      expect(onNavigate).toHaveBeenCalledWith({ kind: "reload" });
    });
    expect(select).toHaveValue("vsmov");
  });

  it("reverts selected source when API request fails", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({ ok: false }, { status: 500 }),
    );
    const onNavigate = vi.fn();
    vi.stubGlobal("fetch", fetcher);

    render(<SourceSwitcher initialSource="kkphim" onNavigate={onNavigate} />);
    const select = screen.getByRole("combobox", { name: "Chọn nguồn phim" });
    fireEvent.change(select, { target: { value: "vsmov" } });

    await waitFor(() => {
      expect(select).toHaveValue("kkphim");
      expect(select).not.toBeDisabled();
    });
    expect(onNavigate).not.toHaveBeenCalled();
  });
});

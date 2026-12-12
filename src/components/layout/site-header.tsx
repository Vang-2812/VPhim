import Link from "next/link";
import { UserRound } from "lucide-react";
import { getOptionalMember } from "@/features/auth/context.server";
import { getActiveMovieSource } from "@/features/movies/source.server";
import { VPhimLogo } from "@/components/ui/logo";
import { HeaderSearch } from "./header-search";
import {
  SourceSwitcher,
  SourceSwitcherFallback,
} from "./source-switcher";
import { SiteNav, SiteNavFallback } from "./site-nav";
import { Suspense } from "react";

async function HeaderAccount() {
  const member = await getOptionalMember();
  return (
    <Link
      href={member ? "/tai-khoan" : "/dang-nhap"}
      className="header-account"
    >
      <UserRound size={17} />
      <span>{member ? "Tài khoản" : "Đăng nhập"}</span>
    </Link>
  );
}

async function HeaderSource() {
  const source = await getActiveMovieSource();
  return <SourceSwitcher initialSource={source} />;
}

async function HeaderSearchWithSource() {
  const source = await getActiveMovieSource();
  return <HeaderSearch source={source} />;
}

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link href="/" className="wordmark" aria-label="VPhim trang chủ">
          <VPhimLogo size={28} />
        </Link>
        <Suspense fallback={<SiteNavFallback />}>
          <SiteNav />
        </Suspense>
        <div className="header-actions">
          <Suspense fallback={<HeaderSearch />}>
            <HeaderSearchWithSource />
          </Suspense>
          <Suspense fallback={<SourceSwitcherFallback />}>
            <HeaderSource />
          </Suspense>
          <Suspense
            fallback={
              <span className="header-account" aria-busy="true">
                <UserRound size={17} />
                <span>Đang tải…</span>
              </span>
            }
          >
            <HeaderAccount />
          </Suspense>
        </div>
      </div>
      <Suspense fallback={<SiteNavFallback mobile />}>
        <SiteNav mobile />
      </Suspense>
    </header>
  );
}

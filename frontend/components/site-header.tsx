import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { LanguageSwitcher } from "@/components/language-switcher";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** home: куда ведёт название сайта. wide: ширина как у главной страницы. */
export async function SiteHeader({
  children,
  home = "/dashboard",
  wide = false,
}: {
  children?: ReactNode;
  home?: "/" | "/dashboard";
  wide?: boolean;
}) {
  const t = await getTranslations("App");
  return (
    <header className="border-b">
      <div
        className={cn(
          "mx-auto flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3",
          wide ? "max-w-6xl sm:px-6" : "max-w-5xl",
        )}
      >
        <Link href={home} className="text-xl font-semibold text-primary">
          {t("name")}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <LanguageSwitcher />
          {children}
        </div>
      </div>
    </header>
  );
}

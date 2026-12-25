"use client";

import { useLocale, useTranslations } from "next-intl";

import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const languages = [
  { locale: "tg", label: "Тоҷикӣ", short: "ТҶ" },
  { locale: "ru", label: "Русский", short: "РУ" },
] as const;

export function LanguageSwitcher() {
  const t = useTranslations("App");
  const pathname = usePathname();
  const current = useLocale();
  return (
    <nav aria-label={t("language")} className="flex gap-1">
      {languages.map(({ locale, label, short }) => (
        <Link
          key={locale}
          href={pathname}
          locale={locale}
          lang={locale}
          aria-label={label}
          aria-current={locale === current ? "true" : undefined}
          className={cn(
            "flex min-h-11 min-w-11 items-center justify-center rounded-md px-2.5 text-sm",
            locale === current ? "bg-secondary font-medium" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <span className="sm:hidden">{short}</span>
          <span className="max-sm:hidden">{label}</span>
        </Link>
      ))}
    </nav>
  );
}

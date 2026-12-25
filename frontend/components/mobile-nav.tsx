"use client";

import { BookOpen, CircleUserRound, FlaskConical, House, PenLine } from "lucide-react";
import { useTranslations } from "next-intl";

import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const tabs = [
  { key: "home", href: "/dashboard", icon: House },
  { key: "course", href: "/course", icon: BookOpen },
  { key: "lab", href: "/lab", icon: FlaskConical },
  { key: "writing", href: "/writing", icon: PenLine },
  { key: "profile", href: "/profile", icon: CircleUserRound },
] as const;

/** Нижняя панель на телефоне: главные разделы под большим пальцем. Остальные открываются из кабинета. */
export function MobileNav() {
  const t = useTranslations("Nav");
  const pathname = usePathname();
  return (
    <nav
      aria-label={t("label")}
      data-tabbar
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-5">
        {tabs.map(({ key, href, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-xs",
                  active ? "font-semibold text-primary" : "text-muted-foreground",
                )}
              >
                <Icon aria-hidden className="size-6" />
                {t(key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

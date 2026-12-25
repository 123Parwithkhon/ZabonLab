import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

import { LogoutButton } from "@/components/logout-button";
import { MobileNav } from "@/components/mobile-nav";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link, redirect } from "@/i18n/navigation";
import { apiGet } from "@/lib/api";
import type { User } from "@/lib/types";

/** Общая рамка страниц для вошедших: шапка, выход, проверка входа и сообщение, если сервер не отвечает. */
export async function AppPage({ children }: { children: (user: User) => ReactNode }) {
  const t = await getTranslations();
  const me = await apiGet<User>("/me");
  if (!me.ok && me.reason === "unauthorized") redirect({ href: "/login", locale: await getLocale() });
  return (
    <>
      <SiteHeader>
        {me.ok && (
          <>
            <Link href="/profile" className="text-primary underline underline-offset-4 max-md:hidden">
              {t("Profile.title")}
            </Link>
            <LogoutButton />
          </>
        )}
      </SiteHeader>
      <main className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-10 px-4 py-8 sm:py-12">
        {me.ok ? children(me.data) : <p role="alert">{t("Errors.unavailable")}</p>}
      </main>
      <SiteFooter />
      {me.ok && (
        <>
          {/* Место под нижнюю панель, чтобы она не закрывала конец страницы. */}
          <div aria-hidden className="h-[calc(4rem+env(safe-area-inset-bottom))] shrink-0 md:hidden" />
          <MobileNav />
        </>
      )}
    </>
  );
}

export function Section({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="grid min-w-0 grid-cols-1 gap-4">
      <h2 className="text-2xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

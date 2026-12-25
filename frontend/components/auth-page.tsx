import { getLocale, getTranslations } from "next-intl/server";

import { AuthForm } from "@/components/auth-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Link, redirect } from "@/i18n/navigation";
import { apiGet } from "@/lib/api";
import type { User } from "@/lib/types";

export async function AuthPage({ mode }: { mode: "login" | "register" }) {
  const locale = await getLocale();
  if ((await apiGet<User>("/me")).ok) redirect({ href: "/dashboard", locale });

  const t = await getTranslations();
  const isRegister = mode === "register";
  return (
    <>
      <SiteHeader home="/" />
      <main className="mx-auto w-full max-w-md px-4 py-10 sm:py-16">
        <p className="mb-6 text-muted-foreground">{t("App.description")}</p>
        <h1 className="mb-6 text-3xl font-semibold">{t(`Auth.${mode}Title`)}</h1>
        {isRegister && <p className="mb-6">{t("Auth.registerHint")}</p>}
        <AuthForm mode={mode} />
        {!isRegister && (
          <p className="mt-6">
            <Link href="/forgot" className="text-primary underline underline-offset-4">
              {t("Profile.forgotTitle")}
            </Link>
          </p>
        )}
        <p className="mt-6">
          {t(isRegister ? "Auth.hasAccount" : "Auth.noAccount")}{" "}
          <Link href={isRegister ? "/login" : "/register"} className="text-primary underline underline-offset-4">
            {t(isRegister ? "Auth.login" : "Auth.register")}
          </Link>
        </p>
      </main>
      <SiteFooter />
    </>
  );
}

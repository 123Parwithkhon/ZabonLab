import { getTranslations } from "next-intl/server";

import { ForgotForm } from "@/components/password-forms";
import { SiteHeader } from "@/components/site-header";
import { Link } from "@/i18n/navigation";

export default async function ForgotPage() {
  const t = await getTranslations();
  return (
    <>
      <SiteHeader home="/" />
      <main className="mx-auto w-full max-w-md px-4 py-10 sm:py-16">
        <h1 className="mb-4 text-3xl font-semibold">{t("Profile.forgotTitle")}</h1>
        <p className="mb-6 text-muted-foreground">{t("Profile.forgotHint")}</p>
        <ForgotForm />
        <p className="mt-6">
          <Link href="/login" className="text-primary underline underline-offset-4">
            {t("Profile.toLogin")}
          </Link>
        </p>
      </main>
    </>
  );
}

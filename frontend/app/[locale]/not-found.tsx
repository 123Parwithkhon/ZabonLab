import { getTranslations } from "next-intl/server";

import { Link } from "@/i18n/navigation";

export default async function NotFound() {
  const t = await getTranslations("App");
  return (
    <main className="mx-auto grid max-w-md gap-4 px-4 py-16">
      <h1 className="text-3xl font-semibold">{t("notFound")}</h1>
      <Link href="/dashboard" className="text-primary underline underline-offset-4">
        {t("toDashboard")}
      </Link>
    </main>
  );
}

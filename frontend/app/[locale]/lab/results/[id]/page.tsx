import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { AnalysisView } from "@/components/lab/analysis-view";
import { Link } from "@/i18n/navigation";
import { apiGet } from "@/lib/api";
import type { AnalysisDetails } from "@/lib/types";

export default async function ResultPage({ params }: PageProps<"/[locale]/lab/results/[id]">) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  return <AppPage>{() => <Result id={id} />}</AppPage>;
}

async function Result({ id }: { id: string }) {
  const t = await getTranslations();
  const result = await apiGet<AnalysisDetails>(`/analyses/${id}`);
  if (!result.ok) {
    if (result.reason === "not_found") notFound();
    return <p role="alert">{t("Errors.unavailable")}</p>;
  }
  const analysis = result.data;
  return (
    <>
      <div className="grid grid-cols-1 gap-2">
        <Link href="/lab" className="text-primary underline underline-offset-4">
          {t("Lab.back")}
        </Link>
        <h1 className="text-3xl font-semibold break-words">{t(`Lab.tabs.${analysis.type}`)}</h1>
        <p className="text-muted-foreground">{analysis.text_title}</p>
      </div>
      <AnalysisView analysis={analysis} />
    </>
  );
}

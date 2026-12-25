import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AppPage, Section } from "@/components/app-page";
import { AddTextForm } from "@/components/lab/add-text-form";
import { Link } from "@/i18n/navigation";
import { apiGet } from "@/lib/api";
import type { AnalysisBrief, GroupBrief, TextInfo } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Modules");
  return { title: t("lab.title") };
}

export default async function LabPage() {
  return <AppPage>{() => <Lab />}</AppPage>;
}

async function Lab() {
  const t = await getTranslations();
  const [texts, analyses, groups] = await Promise.all([
    apiGet<TextInfo[]>("/texts"),
    apiGet<AnalysisBrief[]>("/analyses"),
    apiGet<GroupBrief[]>("/groups/available"),
  ]);
  if (!texts.ok || !analyses.ok || !groups.ok) return <p role="alert">{t("Errors.unavailable")}</p>;
  return (
    <>
      <div className="grid gap-2">
        <h1 className="text-3xl font-semibold">{t("Modules.lab.title")}</h1>
        <p className="text-muted-foreground">{t("Lab.intro")}</p>
      </div>
      <Section title={t("Lab.texts")}>
        {texts.data.length === 0 ? (
          <p className="text-muted-foreground">{t("Lab.textsEmpty")}</p>
        ) : (
          <ul className="divide-y border-y">
            {texts.data.map((text) => (
              <li key={text.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
                <Link href={`/lab/${text.id}`} className="min-w-0 break-words text-primary underline underline-offset-4">
                  {text.title}
                </Link>
                <span className="text-base text-muted-foreground">
                  {t(`Lab.visibility.${text.visibility}`)}
                  {" · "}
                  {text.status === "ready" ? t("Lab.words", { count: text.word_count }) : t(`Lab.status.${text.status}`)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title={t("Lab.add")}>
        <AddTextForm groups={groups.data} />
      </Section>
      {analyses.data.length > 0 && (
        <Section title={t("Lab.results")}>
          <ul className="divide-y border-y">
            {analyses.data.map((analysis) => (
              <li key={analysis.id} className="py-3">
                <Link href={`/lab/results/${analysis.id}`} className="text-primary underline underline-offset-4">
                  {t(`Lab.tabs.${analysis.type}`)}
                  {analysis.params?.q && ` «${analysis.params.q}»`}
                </Link>{" "}
                <span className="text-muted-foreground">{analysis.text_title}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

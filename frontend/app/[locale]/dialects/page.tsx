import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { AppPage, Section } from "@/components/app-page";
import { RecordingForm } from "@/components/dialects/forms";
import { DialectMap } from "@/components/dialects/map";
import { Link } from "@/i18n/navigation";
import { apiGet } from "@/lib/api";
import type { RecordingBrief, Region, User } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Modules");
  return { title: t("dialects.title") };
}

export default async function DialectsPage() {
  return <AppPage>{(user) => <Dialects user={user} />}</AppPage>;
}

async function Dialects({ user }: { user: User }) {
  const t = await getTranslations();
  const isUploader = user.role === "student" || user.role === "teacher";
  const [regions, published, own] = await Promise.all([
    apiGet<Region[]>("/regions"),
    apiGet<RecordingBrief[]>("/recordings"),
    apiGet<RecordingBrief[]>(user.role === "expert" ? "/recordings/review" : "/recordings/mine"),
  ]);
  if (!regions.ok || !published.ok || !own.ok) return <p role="alert">{t("Errors.unavailable")}</p>;
  return (
    <>
      <div className="grid gap-2">
        <h1 className="text-3xl font-semibold">{t("Modules.dialects.title")}</h1>
        <p className="text-muted-foreground">{t("Dialects.intro")}</p>
      </div>
      {user.role === "expert" && (
        <Section title={t("Dialects.review")}>
          <Recordings items={own.data} regions={regions.data} empty={t("Dialects.reviewEmpty")} />
        </Section>
      )}
      <Section title={t("Dialects.published")}>
        <DialectMap regions={regions.data} />
        <Recordings items={published.data} regions={regions.data} empty={t("Dialects.empty")} />
      </Section>
      {isUploader && (
        <>
          {own.data.length > 0 && (
            <Section title={t("Dialects.mine")}>
              <Recordings items={own.data} regions={regions.data} empty="" withStatus />
            </Section>
          )}
          <Section title={t("Dialects.add")}>
            <p>{t("Dialects.privacy")}</p>
            <RecordingForm regions={regions.data} />
          </Section>
        </>
      )}
    </>
  );
}

async function Recordings({
  items,
  regions,
  empty,
  withStatus,
}: {
  items: RecordingBrief[];
  regions: Region[];
  empty: string;
  withStatus?: boolean;
}) {
  const t = await getTranslations("Dialects");
  const locale = await getLocale();
  if (items.length === 0) return <p className="text-muted-foreground">{empty}</p>;
  const names = new Map(regions.map((region) => [region.id, locale === "tg" ? region.name_tg : region.name_ru]));
  return (
    <ul className="divide-y border-y">
      {items.map((item) => (
        <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-3">
          <Link href={`/dialects/${item.id}`} className="text-primary underline underline-offset-4">
            {names.get(item.region_id)}, {t("number", { id: item.id })}
          </Link>
          <span className="text-base text-muted-foreground">
            {item.speaker_age_group && t("ageLine", { age: item.speaker_age_group })}
            {withStatus && `${item.speaker_age_group ? " · " : ""}${t(`status.${item.status}`)}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { DeleteText } from "@/components/lab/delete-text";
import { EditText } from "@/components/lab/text-details";
import { TextLab } from "@/components/lab/text-lab";
import { TextStatus } from "@/components/lab/text-status";
import { Link } from "@/i18n/navigation";
import { apiGet } from "@/lib/api";
import type { GroupBrief, TextInfo } from "@/lib/types";

export default async function TextPage({ params }: PageProps<"/[locale]/lab/[id]">) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  return <AppPage>{() => <TextDetails id={id} />}</AppPage>;
}

async function TextDetails({ id }: { id: string }) {
  const t = await getTranslations();
  const result = await apiGet<TextInfo>(`/texts/${id}`);
  if (!result.ok) {
    if (result.reason === "not_found") notFound();
    return <p role="alert">{t("Errors.unavailable")}</p>;
  }
  const text = result.data;
  const groups = text.is_owner ? await apiGet<GroupBrief[]>("/groups/available") : null;
  const about = [text.author, text.genre, text.year].filter(Boolean).join(", ");
  return (
    <>
      <div className="grid grid-cols-1 gap-2">
        <Link href="/lab" className="text-primary underline underline-offset-4">
          {t("Lab.back")}
        </Link>
        <h1 className="text-3xl font-semibold break-words">{text.title}</h1>
        {about && <p>{about}</p>}
        {text.source && <p className="break-words text-muted-foreground">{t("Lab.sourceLine", { source: text.source })}</p>}
        {text.license && <p className="text-muted-foreground">{t("Lab.licenseLine", { license: text.license })}</p>}
        <p className="text-muted-foreground">
          {t(`Lab.visibility.${text.visibility}`)}
          {text.status === "ready" &&
            ` · ${t("Lab.words", { count: text.word_count })} · ${t("Lab.sentences", { count: text.sentence_count })}`}
        </p>
      </div>
      {text.status === "ready" ? <TextLab textId={text.id} /> : <TextStatus key={text.status} text={text} />}
      {groups?.ok && <EditText text={text} groups={groups.data} />}
      {text.is_owner && <DeleteText textId={text.id} />}
    </>
  );
}

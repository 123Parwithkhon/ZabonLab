import { getLocale, getTranslations } from "next-intl/server";

import { ActionButton } from "@/components/action-button";
import { AppPage, Section } from "@/components/app-page";
import { RecordingForm, RecordingReview, WordForm } from "@/components/dialects/forms";
import { Link } from "@/i18n/navigation";
import { apiGet } from "@/lib/api";
import { loadOr404 } from "@/lib/load";
import type { RecordingDetails, Region, User } from "@/lib/types";

const cell = "border-b px-3 py-2 text-left align-top break-words";

export default async function RecordingPage({ params }: PageProps<"/[locale]/dialects/[id]">) {
  const { id } = await params;
  return <AppPage>{(user) => <Recording id={id} user={user} />}</AppPage>;
}

async function Recording({ id, user }: { id: string; user: User }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const recording = await loadOr404<RecordingDetails>("/recordings", id);
  const regions = await apiGet<Region[]>("/regions");
  if (!recording || !regions.ok) return <p role="alert">{t("Errors.unavailable")}</p>;
  const region = regions.data.find((item) => item.id === recording.region_id);
  const reviewing = user.role === "expert" && recording.status === "review";
  const editing = recording.is_owner && (recording.status === "draft" || recording.status === "rejected");
  return (
    <>
      <div className="grid grid-cols-1 gap-2">
        <Link href="/dialects" className="text-primary underline underline-offset-4">
          {t("Modules.dialects.title")}
        </Link>
        <h1 className="text-3xl font-semibold">
          {locale === "tg" ? region?.name_tg : region?.name_ru}, {t("Dialects.number", { id: recording.id })}
        </h1>
        <p className="text-muted-foreground">
          {t(`Dialects.status.${recording.status}`)}
          {recording.speaker_age_group && ` · ${t("Dialects.ageLine", { age: recording.speaker_age_group })}`}
        </p>
        <audio controls preload="metadata" src={`/api/recordings/${recording.id}/audio`} className="mt-2 w-full max-w-xl" />
      </div>
      {!reviewing && !editing && (
        <Section title={t("Dialects.transcript")}>
          {recording.transcript ? (
            <p lang="tg" className="max-w-3xl break-words whitespace-pre-wrap">
              {recording.transcript}
            </p>
          ) : (
            <p className="text-muted-foreground">{t("Dialects.noTranscript")}</p>
          )}
        </Section>
      )}
      <Section title={t("Dialects.words")}>
        {recording.words.length === 0 ? (
          <p className="text-muted-foreground">{t("Dialects.wordsEmpty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-base">
              <thead>
                <tr>
                  <th className={cell}>{t("Dialects.word")}</th>
                  <th className={cell}>{t("Dialects.literary")}</th>
                  <th className={cell}>{t("Dialects.meaning")}</th>
                  {recording.can_edit_words && <th className={cell} />}
                </tr>
              </thead>
              <tbody>
                {recording.words.map((word) => (
                  <tr key={word.id}>
                    <td lang="tg" className={cell}>
                      {word.word}
                    </td>
                    <td lang="tg" className={cell}>
                      {word.literary_form}
                    </td>
                    <td className={cell}>{word.meaning}</td>
                    {recording.can_edit_words && (
                      <td className={cell}>
                        <ActionButton path={`/recordings/${recording.id}/words/${word.id}`} method="DELETE">
                          {t("Dialects.removeWord")}
                        </ActionButton>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {recording.can_edit_words && <WordForm recordingId={recording.id} />}
      </Section>
      {reviewing && (
        <Section title={t("Dialects.decision")}>
          <RecordingReview recording={recording} />
        </Section>
      )}
      {editing && (
        <Section title={t("Dialects.edit")}>
          <RecordingForm regions={regions.data} recording={recording} />
        </Section>
      )}
      {recording.is_owner && (
        <div className="justify-self-start">
          <ActionButton
            path={`/recordings/${recording.id}`}
            method="DELETE"
            confirmText={t("Dialects.deleteConfirm")}
            goTo="/dialects"
            variant="destructive"
          >
            {t("Dialects.delete")}
          </ActionButton>
        </div>
      )}
    </>
  );
}

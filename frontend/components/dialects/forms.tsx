"use client";

import { useLocale, useTranslations } from "next-intl";

import { ApiForm, Field } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, Textarea } from "@/components/ui/native";
import { useRouter } from "@/i18n/navigation";
import { clientFetch, type ClientResult, postJson } from "@/lib/client-api";
import { ageGroups, type RecordingDetails, type Region } from "@/lib/types";

const MAX_AUDIO_BYTES = 20_000_000;

export function RecordingForm({ regions, recording }: { regions: Region[]; recording?: RecordingDetails }) {
  const t = useTranslations("Dialects");
  const locale = useLocale();
  const router = useRouter();

  async function send(data: FormData, button: string): Promise<ClientResult<{ id: number } | null>> {
    const submit = button !== "draft";
    const consent = data.get("consent") === "on";
    if (submit && !consent) return { ok: false, error: "consent_required" };
    if (recording) {
      const body = {
        region_id: Number(data.get("region_id")),
        transcript: data.get("transcript"),
        speaker_age_group: data.get("speaker_age_group") || null,
        consent,
        submit,
      };
      return postJson(`/recordings/${recording.id}`, body, "PUT");
    }
    const file = data.get("file");
    if (file instanceof File && file.size > MAX_AUDIO_BYTES) return { ok: false, error: "audio_too_large" };
    data.set("consent", String(consent));
    data.set("submit", String(submit));
    if (!data.get("speaker_age_group")) data.delete("speaker_age_group");
    return clientFetch("/recordings", { method: "POST", body: data });
  }

  return (
    <ApiForm<{ id: number } | null>
      submitLabel={t("submit")}
      send={send}
      onDone={(created) => {
        router.push(`/dialects/${recording?.id ?? created?.id}`);
        router.refresh();
      }}
      actions={
        <Button type="submit" size="lg" variant="outline" value="draft">
          {t("saveDraft")}
        </Button>
      }
    >
      {!recording && (
        <Field id="file" label={t("file")} hint={t("fileHint")}>
          <Input id="file" name="file" type="file" accept="audio/*,.mp3,.wav,.ogg,.webm,.m4a" required className="py-2" />
        </Field>
      )}
      <Field id="region_id" label={t("region")}>
        <Select id="region_id" name="region_id" required defaultValue={recording?.region_id}>
          {regions.map((region) => (
            <option key={region.id} value={region.id}>
              {locale === "tg" ? region.name_tg : region.name_ru}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="speaker_age_group" label={t("age")}>
        <Select id="speaker_age_group" name="speaker_age_group" defaultValue={recording?.speaker_age_group ?? ""}>
          <option value="">{t("ageUnknown")}</option>
          {ageGroups.map((group) => (
            <option key={group}>{group}</option>
          ))}
        </Select>
      </Field>
      <Field id="transcript" label={t("transcript")} hint={t("transcriptHint")}>
        <Textarea id="transcript" name="transcript" lang="tg" maxLength={20_000} defaultValue={recording?.transcript ?? ""} />
      </Field>
      <label className="flex items-start gap-3">
        <input type="checkbox" name="consent" defaultChecked={recording?.consent_confirmed} className="mt-1 size-5 shrink-0 accent-primary" />
        {t("consent")}
      </label>
    </ApiForm>
  );
}

export function WordForm({ recordingId }: { recordingId: number }) {
  const t = useTranslations("Dialects");
  const router = useRouter();
  return (
    <ApiForm<unknown>
      submitLabel={t("addWord")}
      send={(data) => postJson(`/recordings/${recordingId}/words`, Object.fromEntries(data))}
      onDone={(_, form) => {
        form.reset();
        router.refresh();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="word" label={t("word")}>
          <Input id="word" name="word" lang="tg" required maxLength={100} />
        </Field>
        <Field id="literary_form" label={t("literary")}>
          <Input id="literary_form" name="literary_form" lang="tg" maxLength={100} />
        </Field>
      </div>
      <Field id="meaning" label={t("meaning")}>
        <Input id="meaning" name="meaning" maxLength={500} />
      </Field>
    </ApiForm>
  );
}

export function RecordingReview({ recording }: { recording: RecordingDetails }) {
  const t = useTranslations("Dialects");
  const router = useRouter();
  return (
    <ApiForm<null>
      submitLabel={t("publish")}
      send={(data, button) =>
        postJson(`/recordings/${recording.id}/review`, { publish: button !== "reject", transcript: data.get("transcript") })
      }
      onDone={() => {
        router.push("/dialects");
        router.refresh();
      }}
      actions={
        <Button type="submit" size="lg" variant="outline" value="reject">
          {t("reject")}
        </Button>
      }
    >
      <Field id="transcript" label={t("transcript")} hint={t("reviewHint")}>
        <Textarea id="transcript" name="transcript" lang="tg" maxLength={20_000} defaultValue={recording.transcript ?? ""} />
      </Field>
    </ApiForm>
  );
}

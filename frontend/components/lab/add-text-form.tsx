"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";

import { TextFields } from "@/components/lab/text-details";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/native";
import { useRouter } from "@/i18n/navigation";
import { clientFetch, type ErrorCode } from "@/lib/client-api";
import type { GroupBrief } from "@/lib/types";

const MAX_CHARS = 400_000;
const MAX_FILE_BYTES = 2_000_000;

export function AddTextForm({ groups }: { groups: GroupBrief[] }) {
  const t = useTranslations();
  const router = useRouter();
  const [from, setFrom] = useState<"paste" | "file">("paste");
  const [error, setError] = useState<ErrorCode | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (!data.get("year")) data.delete("year");
    const file = data.get("file");
    if (file instanceof File && file.size > MAX_FILE_BYTES) {
      setError("file_too_large");
      return;
    }
    setError(null);
    setSending(true);
    const result = await clientFetch<{ id: number }>("/texts", { method: "POST", body: data });
    if (!result.ok) {
      setError(result.error);
      setSending(false);
      return;
    }
    router.push(`/lab/${result.data.id}`);
  }

  return (
    <form onSubmit={submit} className="grid max-w-2xl grid-cols-1 gap-5">
      <div className="grid gap-2">
        <Label htmlFor="title">{t("Lab.form.title")}</Label>
        <Input id="title" name="title" required maxLength={250} />
      </div>
      <fieldset className="flex flex-wrap gap-5">
        <legend className="mb-2 text-base font-medium">{t("Lab.form.from")}</legend>
        {(["paste", "file"] as const).map((item) => (
          <label key={item} className="flex items-center gap-2">
            <input type="radio" checked={from === item} onChange={() => setFrom(item)} className="size-5 accent-primary" />
            {t(`Lab.form.${item}`)}
          </label>
        ))}
      </fieldset>
      {from === "paste" ? (
        <div className="grid gap-2">
          <Label htmlFor="content">{t("Lab.form.content")}</Label>
          <Textarea id="content" name="content" lang="tg" required maxLength={MAX_CHARS} />
        </div>
      ) : (
        <div className="grid gap-2">
          <Label htmlFor="file">{t("Lab.form.chooseFile")}</Label>
          <Input id="file" name="file" type="file" accept=".txt,.docx" required className="py-2" />
          <p className="text-base text-muted-foreground">{t("Lab.form.fileHint")}</p>
        </div>
      )}
      <TextFields groups={groups} />
      {error && (
        <p role="alert" className="text-destructive">
          {t(`Errors.${error}`)}
        </p>
      )}
      <Button type="submit" size="lg" disabled={sending} className="justify-self-start">
        {sending ? t("Auth.sending") : t("Lab.form.submit")}
      </Button>
    </form>
  );
}

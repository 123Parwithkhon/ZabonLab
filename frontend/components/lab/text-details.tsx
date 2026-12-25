"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { ApiForm, Field } from "@/components/form";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/native";
import { useRouter } from "@/i18n/navigation";
import { postJson } from "@/lib/client-api";
import type { GroupBrief, TextInfo } from "@/lib/types";

/** Кто видит текст и сведения о нём: общие поля для добавления и изменения. */
export function TextFields({ groups, text }: { groups: GroupBrief[]; text?: TextInfo }) {
  const t = useTranslations("Lab");
  const [visibility, setVisibility] = useState<TextInfo["visibility"]>(text?.visibility ?? "private");
  const isPublic = visibility === "public";
  return (
    <>
      <Field id="visibility" label={t("form.visibility")}>
        <Select
          id="visibility"
          name="visibility"
          value={visibility}
          onChange={(event) => setVisibility(event.target.value as TextInfo["visibility"])}
        >
          <option value="private">{t("visibility.private")}</option>
          {(groups.length > 0 || visibility === "group") && <option value="group">{t("visibility.group")}</option>}
          <option value="public">{t("visibility.public")}</option>
        </Select>
      </Field>
      {visibility === "group" && (
        <Field id="group_id" label={t("form.group")}>
          <Select id="group_id" name="group_id" required defaultValue={text?.group_id ?? undefined}>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <details open={isPublic || text !== undefined || undefined} className="rounded-lg border p-4">
        <summary className="cursor-pointer font-medium">{t("form.about")}</summary>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="author" label={t("form.author")}>
            <Input id="author" name="author" maxLength={200} defaultValue={text?.author ?? ""} />
          </Field>
          <Field id="genre" label={t("form.genre")}>
            <Input id="genre" name="genre" maxLength={80} defaultValue={text?.genre ?? ""} />
          </Field>
          <Field id="year" label={t("form.year")}>
            <Input id="year" name="year" type="number" min={1} max={2100} defaultValue={text?.year ?? ""} />
          </Field>
          <Field id="license" label={t("form.license")}>
            <Input id="license" name="license" maxLength={200} required={isPublic} defaultValue={text?.license ?? ""} />
          </Field>
          <div className="sm:col-span-2">
            <Field id="source" label={t("form.source")}>
              <Input id="source" name="source" maxLength={500} required={isPublic} defaultValue={text?.source ?? ""} />
            </Field>
          </div>
          <p className="text-base text-muted-foreground sm:col-span-2">{t("form.publicHint")}</p>
        </div>
      </details>
    </>
  );
}

export function EditText({ text, groups }: { text: TextInfo; groups: GroupBrief[] }) {
  const t = useTranslations("Lab");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <details open={open} onToggle={(event) => event.target === event.currentTarget && setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer text-primary underline underline-offset-4">{t("edit")}</summary>
      {open && (
        <div className="mt-5">
          <ApiForm<null>
            submitLabel={t("saveEdit")}
            send={(data) =>
              postJson(
                `/texts/${text.id}`,
                {
                  ...Object.fromEntries(data),
                  year: Number(data.get("year")) || null,
                  group_id: Number(data.get("group_id")) || null,
                },
                "PUT",
              )
            }
            onDone={() => {
              setOpen(false);
              router.refresh();
            }}
          >
            <Field id="title" label={t("form.title")}>
              <Input id="title" name="title" required maxLength={250} defaultValue={text.title} />
            </Field>
            <TextFields groups={groups} text={text} />
            <p className="text-base text-muted-foreground">{t("editHint")}</p>
          </ApiForm>
        </div>
      )}
    </details>
  );
}

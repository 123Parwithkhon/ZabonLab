"use client";

import { useLocale, useTranslations } from "next-intl";

import { ApiForm, Field } from "@/components/form";
import { Input } from "@/components/ui/input";
import { Select, Textarea } from "@/components/ui/native";
import { useRouter } from "@/i18n/navigation";
import { postJson } from "@/lib/client-api";
import type { Lesson } from "@/lib/types";

export function LessonForm({ lesson }: { lesson?: Lesson }) {
  const t = useTranslations("Course");
  const locale = useLocale();
  const router = useRouter();
  return (
    <ApiForm<{ id: number } | null>
      submitLabel={t("saveLesson")}
      send={(data) => {
        const body = {
          title: data.get("title"),
          content: data.get("content"),
          language: data.get("language"),
          is_published: data.get("is_published") === "on",
        };
        return lesson ? postJson(`/lessons/${lesson.id}`, body, "PUT") : postJson("/lessons", body);
      }}
      onDone={(created) => {
        router.push(`/course/lessons/${lesson?.id ?? created?.id}`);
        router.refresh();
      }}
    >
      <Field id="title" label={t("lessonTitle")}>
        <Input id="title" name="title" required maxLength={250} defaultValue={lesson?.title} />
      </Field>
      <Field id="language" label={t("lessonLanguage")}>
        <Select id="language" name="language" defaultValue={lesson?.language ?? locale}>
          <option value="tg">Тоҷикӣ</option>
          <option value="ru">Русский</option>
        </Select>
      </Field>
      <Field id="content" label={t("lessonContent")} hint={t("lessonContentHint")}>
        <Textarea id="content" name="content" required maxLength={100_000} className="min-h-96" defaultValue={lesson?.content} />
      </Field>
      <label className="flex items-center gap-3">
        <input type="checkbox" name="is_published" defaultChecked={lesson?.is_published} className="size-5 accent-primary" />
        {t("publish")}
      </label>
    </ApiForm>
  );
}

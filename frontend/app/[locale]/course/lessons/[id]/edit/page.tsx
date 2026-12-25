import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { LessonForm } from "@/components/course/lesson-form";
import { loadOr404 } from "@/lib/load";
import type { Lesson } from "@/lib/types";

export default async function EditLessonPage({ params }: PageProps<"/[locale]/course/lessons/[id]/edit">) {
  const { id } = await params;
  return <AppPage>{() => <EditLesson id={id} />}</AppPage>;
}

async function EditLesson({ id }: { id: string }) {
  const t = await getTranslations();
  const lesson = await loadOr404<Lesson>("/lessons", id);
  if (!lesson) return <p role="alert">{t("Errors.unavailable")}</p>;
  if (!lesson.can_edit) notFound();
  return (
    <>
      <h1 className="text-3xl font-semibold">{t("Course.edit")}</h1>
      <LessonForm lesson={lesson} />
    </>
  );
}

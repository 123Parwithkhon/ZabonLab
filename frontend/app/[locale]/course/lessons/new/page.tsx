import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { LessonForm } from "@/components/course/lesson-form";

export default async function NewLessonPage() {
  const t = await getTranslations("Course");
  return (
    <AppPage>
      {(user) => {
        if (user.role !== "teacher" && user.role !== "admin") notFound();
        return (
          <>
            <h1 className="text-3xl font-semibold">{t("newLesson")}</h1>
            <LessonForm />
          </>
        );
      }}
    </AppPage>
  );
}

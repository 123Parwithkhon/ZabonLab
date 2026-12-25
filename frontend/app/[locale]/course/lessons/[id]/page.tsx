import { getTranslations } from "next-intl/server";

import { AppPage } from "@/components/app-page";
import { Markdown } from "@/components/markdown";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { loadOr404 } from "@/lib/load";
import type { Lesson } from "@/lib/types";

export default async function LessonPage({ params }: PageProps<"/[locale]/course/lessons/[id]">) {
  const { id } = await params;
  return <AppPage>{() => <LessonView id={id} />}</AppPage>;
}

async function LessonView({ id }: { id: string }) {
  const t = await getTranslations();
  const lesson = await loadOr404<Lesson>("/lessons", id);
  if (!lesson) return <p role="alert">{t("Errors.unavailable")}</p>;
  return (
    <>
      <div className="grid grid-cols-1 justify-items-start gap-2">
        <Link href="/course" className="text-primary underline underline-offset-4">
          {t("Course.back")}
        </Link>
        <h1 className="text-3xl font-semibold break-words" lang={lesson.language}>
          {lesson.order_index}. {lesson.title}
        </h1>
        {!lesson.is_published && <Badge variant="secondary">{t("Course.draftLesson")}</Badge>}
      </div>
      <article lang={lesson.language}>
        <Markdown>{lesson.content}</Markdown>
      </article>
      <div className="flex flex-wrap gap-3">
        <Link href="/lab" className={buttonVariants()}>
          {t("Course.toLab")}
        </Link>
        {lesson.can_edit && (
          <Link href={`/course/lessons/${lesson.id}/edit`} className={buttonVariants({ variant: "secondary" })}>
            {t("Course.edit")}
          </Link>
        )}
      </div>
    </>
  );
}

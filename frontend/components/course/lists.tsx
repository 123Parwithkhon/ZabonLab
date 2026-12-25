import { useLocale, useTranslations } from "next-intl";

import { LocalTime } from "@/components/local-time";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import type { AssignmentBrief, Lesson } from "@/lib/types";

const link = "min-w-0 break-words text-primary underline underline-offset-4";
const row = "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3";

/** Сначала уроки на языке интерфейса, потом на другом языке. */
export function LessonList({ lessons }: { lessons: Lesson[] }) {
  const t = useTranslations();
  const locale = useLocale();
  if (lessons.length === 0) return <p className="text-muted-foreground">{t("Dashboard.lessonsEmpty")}</p>;
  const ordered = [...lessons].sort((a, b) => Number(b.language === locale) - Number(a.language === locale));
  return (
    <ul className="divide-y border-y">
      {ordered.map((lesson) => (
        <li key={lesson.id} className={row}>
          <Link href={`/course/lessons/${lesson.id}`} lang={lesson.language} className={link}>
            {lesson.order_index}. {lesson.title}
          </Link>
          <span className="flex items-center gap-2 text-base text-muted-foreground">
            {!lesson.is_published && <Badge variant="secondary">{t("Course.draftLesson")}</Badge>}
            {t("Dashboard.lessonLanguage", { language: lesson.language })}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function AssignmentList({ assignments, forTeacher }: { assignments: AssignmentBrief[]; forTeacher: boolean }) {
  const t = useTranslations("Course");
  if (assignments.length === 0)
    return <p className="text-muted-foreground">{forTeacher ? t("assignmentsEmptyTeacher") : t("assignmentsEmptyStudent")}</p>;
  return (
    <ul className="divide-y border-y">
      {assignments.map((assignment) => (
        <li key={assignment.id} className={row}>
          <Link href={`/course/assignments/${assignment.id}`} className={link}>
            {assignment.title}
          </Link>
          <span className="text-base text-muted-foreground">
            {assignment.group_name}
            {assignment.due_at && (
              <>
                {` · ${t("due")} `}
                <LocalTime value={assignment.due_at} />
              </>
            )}
            {" · "}
            {forTeacher ? t("waiting", { count: assignment.waiting }) : t(`status.${assignment.my_status ?? "none"}`)}
          </span>
        </li>
      ))}
    </ul>
  );
}

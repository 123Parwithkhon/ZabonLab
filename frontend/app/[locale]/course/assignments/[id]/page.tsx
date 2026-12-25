import { getTranslations } from "next-intl/server";

import { AppPage, Section } from "@/components/app-page";
import { AttachedResult, DeleteAssignment, ReviewCard, WorkForm } from "@/components/course/work-forms";
import { LocalTime } from "@/components/local-time";
import { Link } from "@/i18n/navigation";
import { apiGet } from "@/lib/api";
import { loadOr404 } from "@/lib/load";
import type { AnalysisBrief, AssignmentDetails, StudentWork } from "@/lib/types";

const link = "text-primary underline underline-offset-4";

export default async function AssignmentPage({ params }: PageProps<"/[locale]/course/assignments/[id]">) {
  const { id } = await params;
  return <AppPage>{() => <AssignmentView id={id} />}</AppPage>;
}

async function AssignmentView({ id }: { id: string }) {
  const t = await getTranslations();
  const assignment = await loadOr404<AssignmentDetails>("/assignments", id);
  if (!assignment) return <p role="alert">{t("Errors.unavailable")}</p>;
  return (
    <>
      <div className="grid grid-cols-1 gap-2">
        <Link href="/course" className={link}>
          {t("Course.back")}
        </Link>
        <h1 className="text-3xl font-semibold break-words">{assignment.title}</h1>
        <p className="text-muted-foreground">
          {assignment.group_name}
          {assignment.due_at && (
            <>
              {` · ${t("Course.due")} `}
              <LocalTime value={assignment.due_at} />
            </>
          )}
        </p>
      </div>
      <div className="grid max-w-3xl grid-cols-1 gap-4">
        <p className="break-words whitespace-pre-wrap">{assignment.instructions}</p>
        {assignment.lesson_id !== null && (
          <p>
            {t("Course.lessonLine")}{" "}
            <Link href={`/course/lessons/${assignment.lesson_id}`} className={link}>
              {assignment.lesson_title}
            </Link>
          </p>
        )}
        {assignment.text_id !== null && (
          <p>
            {t("Course.textLine")}{" "}
            <Link href={`/lab/${assignment.text_id}`} className={link}>
              {assignment.text_title}
            </Link>
          </p>
        )}
      </div>
      {assignment.is_teacher ? <Works id={assignment.id} /> : <MyWork assignment={assignment} />}
    </>
  );
}

async function Works({ id }: { id: number }) {
  const t = await getTranslations();
  const works = await apiGet<StudentWork[]>(`/assignments/${id}/submissions`);
  if (!works.ok) return <p role="alert">{t("Errors.unavailable")}</p>;
  return (
    <>
      <Section title={t("Course.works")}>
        {works.data.length === 0 ? (
          <p className="text-muted-foreground">{t("Course.worksEmpty")}</p>
        ) : (
          works.data.map((work) => <ReviewCard key={work.id} work={work} />)
        )}
      </Section>
      {works.data.length === 0 && <DeleteAssignment id={id} />}
    </>
  );
}

async function MyWork({ assignment }: { assignment: AssignmentDetails }) {
  const t = await getTranslations();
  const work = assignment.submission;
  if (work?.status === "reviewed") {
    return (
      <Section title={t("Course.myWork")}>
        <p className="text-2xl font-semibold">{t("Course.score", { score: work.score ?? 0 })}</p>
        {work.teacher_comment && (
          <p className="max-w-3xl break-words whitespace-pre-wrap">
            <strong>{t("Course.comment")}:</strong> {work.teacher_comment}
          </p>
        )}
        {work.answer && <p className="max-w-3xl rounded-lg border p-4 break-words whitespace-pre-wrap">{work.answer}</p>}
        {work.analysis_id !== null && <AttachedResult analysisId={work.analysis_id} />}
      </Section>
    );
  }
  const analyses = await apiGet<AnalysisBrief[]>("/analyses");
  if (!analyses.ok) return <p role="alert">{t("Errors.unavailable")}</p>;
  return (
    <Section title={t("Course.myWork")}>
      <WorkForm assignmentId={assignment.id} submission={work} analyses={analyses.data} />
    </Section>
  );
}

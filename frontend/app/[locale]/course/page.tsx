import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AppPage, Section } from "@/components/app-page";
import { NewGroupForm } from "@/components/course/group-forms";
import { AssignmentList, LessonList } from "@/components/course/lists";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { apiGet } from "@/lib/api";
import type { AssignmentBrief, Group, Lesson, User } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Modules");
  return { title: t("course.title") };
}

export default async function CoursePage() {
  return <AppPage>{(user) => <Course user={user} />}</AppPage>;
}

async function Course({ user }: { user: User }) {
  const t = await getTranslations();
  const [lessons, assignments] = await Promise.all([
    apiGet<Lesson[]>("/lessons"),
    apiGet<AssignmentBrief[]>("/assignments"),
  ]);
  if (!lessons.ok || !assignments.ok) return <p role="alert">{t("Errors.unavailable")}</p>;
  const isTeacher = user.role === "teacher";
  return (
    <>
      <h1 className="text-3xl font-semibold">{t("Modules.course.title")}</h1>
      <Section title={t("Dashboard.lessons")}>
        <LessonList lessons={lessons.data} />
        {(isTeacher || user.role === "admin") && (
          <Link href="/course/lessons/new" className={`${buttonVariants({ variant: "secondary" })} justify-self-start`}>
            {t("Course.newLesson")}
          </Link>
        )}
      </Section>
      {(isTeacher || user.role === "student") && (
        <Section title={t("Course.assignments")}>
          <AssignmentList assignments={assignments.data} forTeacher={isTeacher} />
        </Section>
      )}
      {isTeacher && <Groups />}
    </>
  );
}

async function Groups() {
  const t = await getTranslations();
  const groups = await apiGet<Group[]>("/groups");
  if (!groups.ok) return <p role="alert">{t("Errors.unavailable")}</p>;
  return (
    <Section title={t("Dashboard.groups")}>
      {groups.data.length === 0 ? (
        <p className="text-muted-foreground">{t("Dashboard.groupsEmpty")}</p>
      ) : (
        <ul className="divide-y border-y">
          {groups.data.map((group) => (
            <li key={group.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
              <Link href={`/course/groups/${group.id}`} className="text-primary underline underline-offset-4">
                {group.name}
              </Link>
              <span className="text-base text-muted-foreground">{t("Dashboard.students", { count: group.student_count })}</span>
            </li>
          ))}
        </ul>
      )}
      <NewGroupForm />
    </Section>
  );
}

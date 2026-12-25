import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { ActionButton } from "@/components/action-button";
import { AppPage, Section } from "@/components/app-page";
import { Members, NewAssignmentForm, RenameGroup } from "@/components/course/group-forms";
import { AssignmentList } from "@/components/course/lists";
import { Link } from "@/i18n/navigation";
import { apiGet } from "@/lib/api";
import { loadOr404 } from "@/lib/load";
import type { AssignmentBrief, GroupDetails, Lesson, TextInfo } from "@/lib/types";

export default async function GroupPage({ params }: PageProps<"/[locale]/course/groups/[id]">) {
  const { id } = await params;
  return (
    <AppPage>
      {(user) => {
        if (user.role !== "teacher") notFound();
        return <GroupView id={id} />;
      }}
    </AppPage>
  );
}

async function GroupView({ id }: { id: string }) {
  const t = await getTranslations();
  const group = await loadOr404<GroupDetails>("/groups", id);
  const [assignments, lessons, texts] = await Promise.all([
    apiGet<AssignmentBrief[]>("/assignments"),
    apiGet<Lesson[]>("/lessons"),
    apiGet<TextInfo[]>("/texts"),
  ]);
  if (!group || !assignments.ok || !lessons.ok || !texts.ok) return <p role="alert">{t("Errors.unavailable")}</p>;
  return (
    <>
      <div className="grid gap-2">
        <Link href="/course" className="text-primary underline underline-offset-4">
          {t("Course.back")}
        </Link>
        <h1 className="text-3xl font-semibold break-words">{group.name}</h1>
      </div>
      <Section title={t("Course.members")}>
        <Members group={group} />
      </Section>
      <Section title={t("Course.assignments")}>
        <AssignmentList assignments={assignments.data.filter((item) => item.group_id === group.id)} forTeacher />
      </Section>
      <Section title={t("Course.newAssignment")}>
        <NewAssignmentForm
          groupId={group.id}
          lessons={lessons.data.filter((lesson) => lesson.is_published)}
          texts={texts.data.filter((text) => text.status === "ready" && text.visibility !== "private")}
        />
      </Section>
      <Section title={t("Course.groupSettings")}>
        <RenameGroup key={group.name} group={group} />
        <p className="text-muted-foreground">{t("Course.deleteGroupHint")}</p>
        <div>
          <ActionButton
            path={`/groups/${group.id}`}
            method="DELETE"
            confirmText={t("Course.deleteGroupConfirm", { name: group.name })}
            goTo="/course"
            variant="destructive"
          >
            {t("Course.deleteGroup")}
          </ActionButton>
        </div>
      </Section>
    </>
  );
}

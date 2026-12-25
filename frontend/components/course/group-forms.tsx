"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { ApiForm, Field } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, Textarea } from "@/components/ui/native";
import { useRouter } from "@/i18n/navigation";
import { clientFetch, type ErrorCode, postJson } from "@/lib/client-api";
import type { GroupDetails, Lesson, TextInfo } from "@/lib/types";

export function NewGroupForm() {
  const t = useTranslations("Course");
  const router = useRouter();
  return (
    <ApiForm<{ id: number }>
      submitLabel={t("createGroup")}
      send={(data) => postJson("/groups", { name: data.get("name") })}
      onDone={(group) => router.push(`/course/groups/${group.id}`)}
    >
      <Field id="name" label={t("groupName")}>
        <Input id="name" name="name" required maxLength={150} />
      </Field>
    </ApiForm>
  );
}

export function RenameGroup({ group }: { group: GroupDetails }) {
  const t = useTranslations("Course");
  const router = useRouter();
  return (
    <ApiForm<null>
      submitLabel={t("renameGroup")}
      send={(data) => postJson(`/groups/${group.id}`, { name: data.get("name") }, "PATCH")}
      onDone={() => router.refresh()}
    >
      <Field id="group-name" label={t("groupNameNow")}>
        <Input id="group-name" name="name" required maxLength={150} defaultValue={group.name} />
      </Field>
    </ApiForm>
  );
}

export function Members({ group }: { group: GroupDetails }) {
  const t = useTranslations();
  const router = useRouter();
  const [error, setError] = useState<ErrorCode | null>(null);

  async function remove(id: number, name: string) {
    if (!window.confirm(t("Course.removeConfirm", { name }))) return;
    const result = await clientFetch<null>(`/groups/${group.id}/members/${id}`, { method: "DELETE" });
    if (result.ok) router.refresh();
    else setError(result.error);
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      {group.members.length === 0 ? (
        <p className="text-muted-foreground">{t("Course.membersEmpty")}</p>
      ) : (
        <ul className="divide-y border-y">
          {group.members.map((member) => (
            <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
              <span className="min-w-0 break-words">
                {member.full_name} <span className="text-base text-muted-foreground">{member.email}</span>
              </span>
              <Button variant="outline" onClick={() => remove(member.id, member.full_name)}>
                {t("Course.remove")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {t(`Errors.${error}`)}
        </p>
      )}
      <ApiForm<null>
        submitLabel={t("Course.addStudent")}
        send={(data) => postJson(`/groups/${group.id}/members`, { email: data.get("email") })}
        onDone={(_, form) => {
          form.reset();
          router.refresh();
        }}
      >
        <Field id="email" label={t("Course.studentEmail")} hint={t("Course.studentEmailHint")}>
          <Input id="email" name="email" type="email" required maxLength={190} />
        </Field>
      </ApiForm>
    </div>
  );
}

export function NewAssignmentForm({ groupId, lessons, texts }: { groupId: number; lessons: Lesson[]; texts: TextInfo[] }) {
  const t = useTranslations("Course");
  const router = useRouter();
  return (
    <ApiForm<{ id: number }>
      submitLabel={t("createAssignment")}
      send={(data) => {
        const due = String(data.get("due_at"));
        return postJson(`/groups/${groupId}/assignments`, {
          title: data.get("title"),
          instructions: data.get("instructions"),
          lesson_id: Number(data.get("lesson_id")) || null,
          text_id: Number(data.get("text_id")) || null,
          due_at: due ? new Date(due).toISOString() : null,
        });
      }}
      onDone={(assignment) => router.push(`/course/assignments/${assignment.id}`)}
    >
      <Field id="title" label={t("assignmentTitle")}>
        <Input id="title" name="title" required maxLength={250} />
      </Field>
      <Field id="instructions" label={t("instructions")}>
        <Textarea id="instructions" name="instructions" required maxLength={20_000} />
      </Field>
      <Field id="lesson_id" label={t("lessonForAssignment")}>
        <Select id="lesson_id" name="lesson_id">
          <option value="">{t("none")}</option>
          {lessons.map((lesson) => (
            <option key={lesson.id} value={lesson.id}>
              {lesson.title}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="text_id" label={t("textForAssignment")} hint={t("textForAssignmentHint")}>
        <Select id="text_id" name="text_id">
          <option value="">{t("none")}</option>
          {texts.map((text) => (
            <option key={text.id} value={text.id}>
              {text.title}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="due_at" label={t("dueInput")}>
        <Input id="due_at" name="due_at" type="datetime-local" />
      </Field>
    </ApiForm>
  );
}

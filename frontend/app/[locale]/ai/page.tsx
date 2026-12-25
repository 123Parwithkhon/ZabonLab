import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { ActionButton } from "@/components/action-button";
import { ModelForm, Rating, Results, TaskForms } from "@/components/ai/ai";
import { AppPage, Section } from "@/components/app-page";
import { apiGet } from "@/lib/api";
import type { AiModelResult, AiTask, Role } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Modules");
  return { title: t("ai.title") };
}

export default async function AiPage() {
  const t = await getTranslations();
  return (
    <AppPage>
      {(user) => (
        <>
          <div className="grid gap-2">
            <h1 className="text-3xl font-semibold">{t("Modules.ai.title")}</h1>
            <p className="text-muted-foreground">{t("Ai.intro")}</p>
          </div>
          {user.role === "expert" && (
            <Section title={t("Ai.rating")}>
              <Rating />
            </Section>
          )}
          {user.role !== "expert" && <Comparison isAdmin={user.role === "admin"} />}
          {(user.role === "expert" || user.role === "admin") && <Tasks role={user.role} />}
        </>
      )}
    </AppPage>
  );
}

async function Comparison({ isAdmin }: { isAdmin: boolean }) {
  const t = await getTranslations();
  const models = await apiGet<AiModelResult[]>("/ai/results");
  if (!models.ok) return <p role="alert">{t("Errors.unavailable")}</p>;
  return (
    <>
      <Section title={t("Ai.results")}>
        {models.data.length === 0 ? (
          <p className="text-muted-foreground">{t("Ai.resultsEmpty")}</p>
        ) : (
          <Results models={models.data} />
        )}
      </Section>
      {isAdmin && (
        <Section title={t("Ai.upload")}>
          <p>{t("Ai.uploadSteps")}</p>
          <a href="/api/ai/tasks.csv" download className="justify-self-start text-primary underline underline-offset-4">
            {t("Ai.downloadTasks")}
          </a>
          <ModelForm />
          <ul className="divide-y border-y empty:hidden">
            {models.data
              .filter((model) => model.ratings === 0)
              .map((model) => (
                <li key={model.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                  {model.name} {model.version}
                  <ActionButton path={`/ai/models/${model.id}`} method="DELETE" confirmText={t("Ai.deleteModelConfirm")}>
                    {t("Ai.deleteModel")}
                  </ActionButton>
                </li>
              ))}
          </ul>
        </Section>
      )}
    </>
  );
}

async function Tasks({ role }: { role: Role }) {
  const t = await getTranslations();
  const tasks = await apiGet<AiTask[]>("/ai/tasks");
  if (!tasks.ok) return <p role="alert">{t("Errors.unavailable")}</p>;
  const waiting = tasks.data.filter((task) => !task.is_approved);
  return (
    <Section title={t("Ai.tasks")}>
      <p>{t("Ai.tasksSummary", { approved: tasks.data.length - waiting.length, waiting: waiting.length })}</p>
      <ul className="divide-y border-y empty:hidden">
        {waiting.map((task) => (
          <li key={task.id} className="grid grid-cols-1 gap-2 py-3">
            <span className="text-base text-muted-foreground">
              № {task.id} · {t(`Ai.categories.${task.category}`)}
            </span>
            <span className="break-words whitespace-pre-wrap">{task.prompt}</span>
            {task.reference_answer && (
              <span className="break-words whitespace-pre-wrap text-muted-foreground">
                {t("Ai.reference")}: {task.reference_answer}
              </span>
            )}
            <span className="flex flex-wrap gap-2">
              {role === "expert" && (
                <ActionButton path={`/ai/tasks/${task.id}/approve`} variant="default">
                  {t("Ai.approve")}
                </ActionButton>
              )}
              <ActionButton path={`/ai/tasks/${task.id}`} method="DELETE" confirmText={t("Ai.deleteTaskConfirm")}>
                {t("Ai.deleteTask")}
              </ActionButton>
            </span>
          </li>
        ))}
      </ul>
      <TaskForms />
    </Section>
  );
}

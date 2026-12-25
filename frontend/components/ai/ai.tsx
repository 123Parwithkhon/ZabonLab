"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { ApiForm, Field } from "@/components/form";
import { Bars } from "@/components/lab/bars";
import { Input } from "@/components/ui/input";
import { Select, Textarea } from "@/components/ui/native";
import { useRouter } from "@/i18n/navigation";
import { clientFetch, postJson, useApi } from "@/lib/client-api";
import { aiCategories, type AiModelResult, type AiNext, type AiScores } from "@/lib/types";

const cell = "border-b px-3 py-2 text-left align-top";
const numberCell = "border-b px-3 py-2 text-right tabular-nums";

function percentRight(scores: AiScores | undefined): number | null {
  if (!scores) return null;
  const total = scores.wrong + scores.partial + scores.right;
  return total === 0 ? null : Math.round((scores.right * 100) / total);
}

/** Эксперту сравнение приходит только после последней оценки. */
export function ExpertResults() {
  const t = useTranslations();
  const result = useApi<AiModelResult[]>("/ai/results");
  if (result === null) return <p>{t("Lab.loading")}</p>;
  if (!result.ok) return <p className="text-muted-foreground">{t(`Errors.${result.error}`)}</p>;
  if (result.data.length === 0) return <p className="text-muted-foreground">{t("Ai.resultsEmpty")}</p>;
  return <Results models={result.data} />;
}

export function Results({ models }: { models: AiModelResult[] }) {
  const t = useTranslations("Ai");
  const rated = models.filter((model) => model.ratings > 0);
  const show = (value: number | null) => (value === null ? "—" : `${value}%`);
  return (
    <div className="grid grid-cols-1 gap-6">
      <p className="text-muted-foreground">{t("resultsNotice")}</p>
      {rated.length > 0 && (
        <Bars
          title={t("rightPercent")}
          max={100}
          countLabel={t("rightPercent")}
          items={rated.map((model) => ({ label: `${model.name} ${model.version}`, count: percentRight(model) ?? 0 }))}
        />
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-base">
          <thead>
            <tr>
              <th className={cell}>{t("model")}</th>
              <th className={numberCell}>{t("answers")}</th>
              <th className={numberCell}>{t("ratings")}</th>
              <th className={numberCell}>{t("scores.2")}</th>
              <th className={numberCell}>{t("scores.1")}</th>
              <th className={numberCell}>{t("scores.0")}</th>
              {aiCategories.map((category) => (
                <th key={category} className={numberCell}>
                  {t("rightIn", { category: t(`categories.${category}`) })}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {models.map((model) => (
              <tr key={model.id}>
                <td className={cell}>
                  {model.name} {model.version}
                  <span className="block text-muted-foreground">{t("testedAt", { date: model.tested_at.split("-").reverse().join(".") })}</span>
                </td>
                <td className={numberCell}>{model.answers}</td>
                <td className={numberCell}>{model.ratings}</td>
                <td className={numberCell}>{model.right}</td>
                <td className={numberCell}>{model.partial}</td>
                <td className={numberCell}>{model.wrong}</td>
                {aiCategories.map((category) => (
                  <td key={category} className={numberCell}>
                    {show(percentRight(model.by_category[category]))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Rating() {
  const t = useTranslations();
  const router = useRouter();
  const [round, setRound] = useState(0);
  const result = useApi<AiNext>(`/ai/next?round=${round}`);
  if (result === null) return <p>{t("Lab.loading")}</p>;
  if (!result.ok) return <p role="alert">{t(`Errors.${result.error}`)}</p>;
  const { item, left } = result.data;
  if (!item)
    return (
      <div className="grid grid-cols-1 gap-6">
        <p className="text-muted-foreground">{t("Ai.nothingLeft")}</p>
        <h2 className="text-2xl font-semibold">{t("Ai.results")}</h2>
        <ExpertResults />
      </div>
    );
  return (
    <div className="grid grid-cols-1 gap-4 rounded-lg border p-4">
      <p>{t("Errors.rating_in_progress")}</p>
      <p className="text-base text-muted-foreground">
        {t("Ai.left", { count: left })} · {t(`Ai.categories.${item.category}`)}
      </p>
      <Block title={t("Ai.task")} text={item.prompt} />
      {item.reference_answer && <Block title={t("Ai.reference")} text={item.reference_answer} />}
      <Block title={t("Ai.answer")} text={item.answer} />
      <ApiForm<null>
        key={item.token}
        submitLabel={t("Ai.rate")}
        send={(data) =>
          postJson("/ai/ratings", {
            task_id: item.task_id,
            token: item.token,
            score: Number(data.get("score")),
            comment: data.get("comment"),
          })
        }
        onDone={() => {
          setRound(round + 1);
          router.refresh();
        }}
      >
        <fieldset className="flex flex-wrap gap-5">
          <legend className="mb-2 font-medium">{t("Ai.score")}</legend>
          {(["2", "1", "0"] as const).map((score) => (
            <label key={score} className="flex items-center gap-2">
              <input type="radio" name="score" value={score} required className="size-5 accent-primary" />
              {t(`Ai.scores.${score}`)}
            </label>
          ))}
        </fieldset>
        <Field id="comment" label={t("Ai.comment")}>
          <Textarea id="comment" name="comment" maxLength={20_000} className="min-h-20" />
        </Field>
      </ApiForm>
    </div>
  );
}

function Block({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h3 className="font-semibold">{title}</h3>
      <p className="break-words whitespace-pre-wrap">{text}</p>
    </div>
  );
}

export function TaskForms() {
  const t = useTranslations("Ai");
  const router = useRouter();
  const done = (_: unknown, form: HTMLFormElement) => {
    form.reset();
    router.refresh();
  };
  return (
    <div className="grid grid-cols-1 gap-8">
      <ApiForm<unknown> submitLabel={t("addTask")} send={(data) => postJson("/ai/tasks", Object.fromEntries(data))} onDone={done}>
        <Field id="category" label={t("category")}>
          <Select id="category" name="category">
            {aiCategories.map((category) => (
              <option key={category} value={category}>
                {t(`categories.${category}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="prompt" label={t("task")}>
          <Textarea id="prompt" name="prompt" required maxLength={20_000} className="min-h-24" />
        </Field>
        <Field id="reference_answer" label={t("reference")}>
          <Textarea id="reference_answer" name="reference_answer" maxLength={20_000} className="min-h-20" />
        </Field>
      </ApiForm>
      <ApiForm<unknown>
        submitLabel={t("importTasks")}
        send={(data) => clientFetch("/ai/tasks/import", { method: "POST", body: data })}
        onDone={done}
      >
        <Field id="tasks-file" label={t("tasksFile")} hint={t("tasksFileHint")}>
          <Input id="tasks-file" name="file" type="file" accept=".csv" required className="py-2" />
        </Field>
      </ApiForm>
    </div>
  );
}

export function ModelForm() {
  const t = useTranslations("Ai");
  const router = useRouter();
  return (
    <ApiForm<unknown>
      submitLabel={t("uploadAnswers")}
      send={(data) => clientFetch("/ai/models", { method: "POST", body: data })}
      onDone={(_, form) => {
        form.reset();
        router.refresh();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="name" label={t("modelName")}>
          <Input id="name" name="name" required maxLength={100} />
        </Field>
        <Field id="version" label={t("modelVersion")}>
          <Input id="version" name="version" required maxLength={100} />
        </Field>
        <Field id="tested_at" label={t("modelDate")}>
          <Input id="tested_at" name="tested_at" type="date" required />
        </Field>
      </div>
      <Field id="answers-file" label={t("answersFile")} hint={t("answersFileHint")}>
        <Input id="answers-file" name="file" type="file" accept=".csv" required className="py-2" />
      </Field>
    </ApiForm>
  );
}

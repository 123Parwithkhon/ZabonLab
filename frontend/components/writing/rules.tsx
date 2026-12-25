"use client";

import { useLocale, useTranslations } from "next-intl";

import { ActionButton } from "@/components/action-button";
import { ApiForm, Field } from "@/components/form";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/native";
import { useRouter } from "@/i18n/navigation";
import { postJson } from "@/lib/client-api";
import type { SpellingRule, SpellingRuleWithWords } from "@/lib/types";

export function RuleForm({ rule }: { rule?: SpellingRule }) {
  const t = useTranslations("Writing");
  const router = useRouter();
  const id = (name: string) => `${name}-${rule?.id ?? "new"}`;
  return (
    <ApiForm<unknown>
      submitLabel={rule ? t("saveRule") : t("addRule")}
      send={(data) => {
        const body = { ...Object.fromEntries(data), is_active: data.get("is_active") === "on" };
        return rule ? postJson(`/spelling/rules/${rule.id}`, body, "PUT") : postJson("/spelling/rules", body);
      }}
      onDone={(_, form) => {
        if (!rule) form.reset();
        router.refresh();
      }}
    >
      <Field id={id("title")} label={t("ruleTitle")}>
        <Input id={id("title")} name="title" required maxLength={200} defaultValue={rule?.title} />
      </Field>
      <Field id={id("tg")} label={t("explanationTg")}>
        <Textarea id={id("tg")} name="explanation_tg" lang="tg" required maxLength={20_000} className="min-h-24" defaultValue={rule?.explanation_tg} />
      </Field>
      <Field id={id("ru")} label={t("explanationRu")}>
        <Textarea id={id("ru")} name="explanation_ru" lang="ru" maxLength={20_000} className="min-h-24" defaultValue={rule?.explanation_ru ?? ""} />
      </Field>
      <Field id={id("examples")} label={t("examples")}>
        <Input id={id("examples")} name="examples" lang="tg" maxLength={2000} defaultValue={rule?.examples ?? ""} />
      </Field>
      <Field id={id("source")} label={t("ruleSource")} hint={t("ruleSourceHint")}>
        <Input id={id("source")} name="source" required maxLength={500} defaultValue={rule?.source} />
      </Field>
      <label className="flex items-center gap-3">
        <input type="checkbox" name="is_active" defaultChecked={rule?.is_active} className="size-5 accent-primary" />
        {t("activate")}
      </label>
    </ApiForm>
  );
}

export function RuleCard({ rule, canEdit }: { rule: SpellingRuleWithWords; canEdit: boolean }) {
  const t = useTranslations("Writing");
  const locale = useLocale();
  const router = useRouter();
  const useRussian = locale === "ru" && rule.explanation_ru;
  return (
    <article className="grid grid-cols-1 gap-3 rounded-lg border p-4">
      <h3 className="flex flex-wrap items-center gap-3 text-xl font-semibold break-words">
        {rule.title} {!rule.is_active && <Badge variant="secondary">{t("notActive")}</Badge>}
      </h3>
      <p lang={useRussian ? "ru" : "tg"} className="break-words whitespace-pre-wrap">
        {useRussian ? rule.explanation_ru : rule.explanation_tg}
      </p>
      {rule.examples && (
        <p lang="tg" className="break-words">
          {t("examplesLine", { examples: rule.examples })}
        </p>
      )}
      <p className="text-base break-words text-muted-foreground">{t("source", { source: rule.source })}</p>
      {rule.words.length > 0 && (
        <ul lang="tg" className="flex flex-wrap gap-2">
          {rule.words.map((word) => (
            <li key={word.id} className="flex items-center gap-2 rounded-lg border px-3 py-1">
              {word.wrong_form} → <strong>{word.correct_form}</strong>
              {canEdit && (
                <ActionButton path={`/spelling/words/${word.id}`} method="DELETE" variant="ghost">
                  {t("removeWord")}
                </ActionButton>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <>
          <ApiForm<unknown>
            submitLabel={t("addWord")}
            send={(data) => postJson(`/spelling/rules/${rule.id}/words`, Object.fromEntries(data))}
            onDone={(_, form) => {
              form.reset();
              router.refresh();
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id={`wrong-${rule.id}`} label={t("wrong")}>
                <Input id={`wrong-${rule.id}`} name="wrong_form" lang="tg" required maxLength={100} />
              </Field>
              <Field id={`right-${rule.id}`} label={t("right")}>
                <Input id={`right-${rule.id}`} name="correct_form" lang="tg" required maxLength={100} />
              </Field>
            </div>
          </ApiForm>
          <details>
            <summary className="cursor-pointer text-primary">{t("editRule")}</summary>
            <div className="mt-4">
              <RuleForm rule={rule} />
            </div>
          </details>
        </>
      )}
    </article>
  );
}

"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";

import { ApiForm, Field } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, Textarea } from "@/components/ui/native";
import { useRouter } from "@/i18n/navigation";
import { postJson, useApi } from "@/lib/client-api";
import type { Term, TermPage } from "@/lib/types";

const PAGE = 50;

export function TermCard({ term }: { term: Term }) {
  const t = useTranslations("Terms");
  return (
    <div className="grid grid-cols-1 gap-1">
      <h3 lang="tg" className="text-xl font-semibold break-words">
        {term.term_tg}
      </h3>
      <p className="break-words">
        <span lang="ru">{term.term_ru}</span>
        {term.term_en && (
          <>
            {" · "}
            <span lang="en">{term.term_en}</span>
          </>
        )}
      </p>
      {term.definition_tg && (
        <p lang="tg" className="max-w-3xl break-words whitespace-pre-wrap">
          {term.definition_tg}
        </p>
      )}
      <p className="text-base break-words text-muted-foreground">
        {t("fieldLine", { field: term.field })}
        {" · "}
        {term.source ? t("sourceLine", { source: term.source }) : t("noSource")}
      </p>
    </div>
  );
}

export function TermSearch() {
  const t = useTranslations();
  const [search, setSearch] = useState({ q: "", field: "", offset: 0 });
  const query = new URLSearchParams({ q: search.q, field: search.field, offset: String(search.offset) });
  const result = useApi<TermPage>(`/terms?${query}`);
  const [fields, setFields] = useState<string[]>([]);
  if (result?.ok && result.data.fields.join("\n") !== fields.join("\n")) setFields(result.data.fields);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSearch({ q: String(data.get("q")).trim(), field: String(data.get("field")), offset: 0 });
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <form onSubmit={submit} className="grid items-end gap-4 sm:grid-cols-[1fr_16rem_auto]">
        <Field id="q" label={t("Terms.query")}>
          <Input id="q" name="q" type="search" maxLength={200} />
        </Field>
        <Field id="field" label={t("Terms.field")}>
          <Select id="field" name="field">
            <option value="">{t("Terms.allFields")}</option>
            {fields.map((field) => (
              <option key={field}>{field}</option>
            ))}
          </Select>
        </Field>
        <Button type="submit">{t("Lab.search")}</Button>
      </form>
      {result === null && <p>{t("Lab.loading")}</p>}
      {result && !result.ok && <p role="alert">{t(`Errors.${result.error}`)}</p>}
      {result?.ok && (
        <>
          <p aria-live="polite" className="text-muted-foreground">
            {result.data.total === 0 && !search.q && !search.field
              ? t("Terms.empty")
              : t("Terms.found", { count: result.data.total })}
          </p>
          <ul className="divide-y border-y empty:hidden">
            {result.data.items.map((term) => (
              <li key={term.id} className="py-4">
                <TermCard term={term} />
              </li>
            ))}
          </ul>
          {result.data.total > PAGE && (
            <div className="flex gap-3">
              <Button
                variant="outline"
                disabled={search.offset === 0}
                onClick={() => setSearch({ ...search, offset: search.offset - PAGE })}
              >
                {t("Terms.previous")}
              </Button>
              <Button
                variant="outline"
                disabled={search.offset + PAGE >= result.data.total}
                onClick={() => setSearch({ ...search, offset: search.offset + PAGE })}
              >
                {t("Terms.next")}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function TermForm({ term }: { term?: Term }) {
  const t = useTranslations("Terms");
  const router = useRouter();
  const [sent, setSent] = useState(false);
  return (
    <div className="grid grid-cols-1 gap-3">
      <ApiForm<unknown>
        submitLabel={term ? t("sendAgain") : t("propose")}
        send={(data) => {
          setSent(false);
          const body = Object.fromEntries(data);
          return term ? postJson(`/terms/${term.id}`, body, "PUT") : postJson("/terms", body);
        }}
        onDone={(_, form) => {
          if (term) router.push("/terms");
          else {
            form.reset();
            setSent(true);
          }
          router.refresh();
        }}
      >
        <Field id="term_tg" label={t("termTg")}>
          <Input id="term_tg" name="term_tg" lang="tg" required maxLength={200} defaultValue={term?.term_tg} />
        </Field>
        <Field id="term_ru" label={t("termRu")}>
          <Input id="term_ru" name="term_ru" lang="ru" required maxLength={200} defaultValue={term?.term_ru} />
        </Field>
        <Field id="term_en" label={t("termEn")}>
          <Input id="term_en" name="term_en" lang="en" maxLength={200} defaultValue={term?.term_en ?? ""} />
        </Field>
        <Field id="definition_tg" label={t("definition")}>
          <Textarea id="definition_tg" name="definition_tg" lang="tg" maxLength={20_000} className="min-h-24" defaultValue={term?.definition_tg ?? ""} />
        </Field>
        <Field id="new_field" label={t("field")} hint={t("fieldHint")}>
          <Input id="new_field" name="field" required maxLength={120} defaultValue={term?.field} />
        </Field>
        <Field id="source" label={t("source")} hint={t("sourceHint")}>
          <Input id="source" name="source" maxLength={500} defaultValue={term?.source ?? ""} />
        </Field>
      </ApiForm>
      {sent && <p role="status">{t("sent")}</p>}
    </div>
  );
}

export function TermReview({ term }: { term: Term }) {
  const t = useTranslations("Terms");
  const router = useRouter();
  return (
    <article className="grid grid-cols-1 gap-4 rounded-lg border p-4">
      <TermCard term={term} />
      <ApiForm<null>
        submitLabel={t("approve")}
        send={(data, button) =>
          postJson(`/terms/${term.id}/review`, { approve: button !== "return", comment: data.get("comment") })
        }
        onDone={() => router.refresh()}
        actions={
          <Button type="submit" size="lg" variant="outline" value="return">
            {t("return")}
          </Button>
        }
      >
        <Field id={`comment-${term.id}`} label={t("reviewComment")} hint={t("reviewCommentHint")}>
          <Textarea id={`comment-${term.id}`} name="comment" maxLength={20_000} className="min-h-20" />
        </Field>
      </ApiForm>
    </article>
  );
}

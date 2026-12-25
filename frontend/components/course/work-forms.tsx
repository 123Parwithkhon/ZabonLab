"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { ApiForm, Field } from "@/components/form";
import { AnalysisView } from "@/components/lab/analysis-view";
import { LocalTime } from "@/components/local-time";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, Textarea } from "@/components/ui/native";
import { useRouter } from "@/i18n/navigation";
import { clientFetch, type ErrorCode, postJson, useApi } from "@/lib/client-api";
import type { AnalysisBrief, AnalysisDetails, StudentWork, Submission } from "@/lib/types";

export function AttachedResult({ analysisId }: { analysisId: number }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const result = useApi<AnalysisDetails>(open ? `/analyses/${analysisId}` : null);
  return (
    <div className="grid grid-cols-1 gap-4">
      <Button variant="outline" aria-expanded={open} onClick={() => setOpen(!open)} className="justify-self-start">
        {open ? t("Course.hideResult") : t("Course.showResult")}
      </Button>
      {open && result === null && <p>{t("Lab.loading")}</p>}
      {open && result && !result.ok && <p role="alert">{t(`Errors.${result.error}`)}</p>}
      {open && result?.ok && (
        <div className="grid grid-cols-1 gap-3 rounded-lg border p-4">
          <p className="font-medium">
            {t(`Lab.tabs.${result.data.type}`)}: {result.data.text_title}
          </p>
          <AnalysisView analysis={result.data} />
        </div>
      )}
    </div>
  );
}

export function WorkForm({
  assignmentId,
  submission,
  analyses,
}: {
  assignmentId: number;
  submission: Submission | null;
  analyses: AnalysisBrief[];
}) {
  const t = useTranslations();
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const isSent = submission?.status === "submitted";
  return (
    <div className="grid grid-cols-1 gap-4">
      {isSent && submission.submitted_at && (
        <p role="status">
          {t("Course.sentAt")} <LocalTime value={submission.submitted_at} />. {t("Course.canChange")}
        </p>
      )}
      <ApiForm<Submission>
        submitLabel={isSent ? t("Course.sendAgain") : t("Course.send")}
        send={(data, button) => {
          setSaved(false);
          return postJson(
            `/assignments/${assignmentId}/submission`,
            {
              answer: data.get("answer"),
              analysis_id: Number(data.get("analysis_id")) || null,
              submit: button !== "draft",
            },
            "PUT",
          );
        }}
        onDone={(work) => {
          setSaved(work.status === "draft");
          router.refresh();
        }}
        actions={
          !isSent && (
            <Button type="submit" size="lg" variant="outline" value="draft">
              {t("Course.saveDraft")}
            </Button>
          )
        }
      >
        <Field id="answer" label={t("Course.answer")}>
          <Textarea id="answer" name="answer" maxLength={20_000} defaultValue={submission?.answer ?? ""} />
        </Field>
        <Field id="analysis_id" label={t("Course.attach")} hint={t("Course.attachHint")}>
          <Select id="analysis_id" name="analysis_id" defaultValue={submission?.analysis_id ?? ""}>
            <option value="">{t("Course.none")}</option>
            {analyses.map((analysis) => (
              <option key={analysis.id} value={analysis.id}>
                {t(`Lab.tabs.${analysis.type}`)}
                {analysis.params?.q ? ` «${analysis.params.q}»` : ""}: {analysis.text_title}
              </option>
            ))}
          </Select>
        </Field>
      </ApiForm>
      {saved && <p role="status">{t("Course.draftSaved")}</p>}
    </div>
  );
}

export function ReviewCard({ work }: { work: StudentWork }) {
  const t = useTranslations("Course");
  const router = useRouter();
  return (
    <article className="grid grid-cols-1 gap-4 rounded-lg border p-4">
      <h3 className="text-xl font-semibold break-words">{work.student_name}</h3>
      <p className="text-base text-muted-foreground">
        {t(`status.${work.status}`)}
        {work.submitted_at && (
          <>
            {" · "}
            <LocalTime value={work.submitted_at} />
          </>
        )}
      </p>
      {work.answer && <p className="break-words whitespace-pre-wrap">{work.answer}</p>}
      {work.analysis_id !== null && <AttachedResult analysisId={work.analysis_id} />}
      <ApiForm<null>
        submitLabel={work.status === "reviewed" ? t("changeReview") : t("saveReview")}
        send={(data) =>
          postJson(`/submissions/${work.id}/review`, { score: Number(data.get("score")), comment: data.get("comment") })
        }
        onDone={() => router.refresh()}
      >
        <Field id={`score-${work.id}`} label={t("scoreInput")}>
          <Input id={`score-${work.id}`} name="score" type="number" min={0} max={100} required defaultValue={work.score ?? ""} className="max-w-32" />
        </Field>
        <Field id={`comment-${work.id}`} label={t("comment")}>
          <Textarea id={`comment-${work.id}`} name="comment" maxLength={20_000} className="min-h-24" defaultValue={work.teacher_comment ?? ""} />
        </Field>
      </ApiForm>
    </article>
  );
}

export function DeleteAssignment({ id }: { id: number }) {
  const t = useTranslations();
  const router = useRouter();
  const [error, setError] = useState<ErrorCode | null>(null);
  async function remove() {
    if (!window.confirm(t("Course.deleteConfirm"))) return;
    const result = await clientFetch<null>(`/assignments/${id}`, { method: "DELETE" });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.replace("/course");
    router.refresh();
  }
  return (
    <div>
      <Button variant="destructive" onClick={remove}>
        {t("Course.deleteAssignment")}
      </Button>
      {error && (
        <p role="alert" className="text-destructive">
          {t(`Errors.${error}`)}
        </p>
      )}
    </div>
  );
}

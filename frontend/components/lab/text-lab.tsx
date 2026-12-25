"use client";

import { Download, Save } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, type ReactNode, useState } from "react";

import { Hint } from "@/components/hint";
import { ConcordanceView, FrequencyView, PosView } from "@/components/lab/result-view";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import { type ClientResult, postJson, useApi } from "@/lib/client-api";
import { cn } from "@/lib/utils";
import type { AnalysisType, ConcordanceResult, FrequencyResult, PosResult, WordMode } from "@/lib/types";

const tabs = ["frequency", "concordance", "pos", "content"] as const;
type Tab = (typeof tabs)[number];

export function TextLab({ textId }: { textId: number }) {
  const t = useTranslations("Lab");
  const [tab, setTab] = useState<Tab>("frequency");
  const [by, setBy] = useState<WordMode>("form");
  const [query, setQuery] = useState("");

  function showContext(word: string) {
    setQuery(word);
    setTab("concordance");
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("tools")}>
        {tabs.map((item) => (
          <Button key={item} variant={item === tab ? "default" : "outline"} aria-pressed={item === tab} onClick={() => setTab(item)}>
            {t(`tabs.${item}`)}
          </Button>
        ))}
      </div>
      {(tab === "frequency" || tab === "concordance") && <ModeSwitch by={by} onChange={setBy} />}
      {tab === "frequency" && <Frequency textId={textId} by={by} onWord={showContext} />}
      {tab === "concordance" && <Concordance key={query} textId={textId} by={by} query={query} onQuery={setQuery} />}
      {tab === "pos" && <Pos textId={textId} />}
      {tab === "content" && <Content textId={textId} />}
    </div>
  );
}

function ModeSwitch({ by, onChange }: { by: WordMode; onChange: (by: WordMode) => void }) {
  const t = useTranslations("Lab");
  return (
    <fieldset className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <legend className="sr-only">{t("mode")}</legend>
      {(["form", "lemma"] as const).map((mode) => (
        <label key={mode} className="flex items-center gap-2 py-1">
          <input type="radio" name="by" checked={by === mode} onChange={() => onChange(mode)} className="size-5 accent-primary" />
          {t(`modes.${mode}`)}
        </label>
      ))}
      <Hint term="lemma" />
    </fieldset>
  );
}

function Loaded<T>({ result, children }: { result: ClientResult<T> | null; children: (data: T) => ReactNode }) {
  const t = useTranslations();
  if (result === null) return <p aria-live="polite">{t("Lab.loading")}</p>;
  if (!result.ok) return <p role="alert">{t(`Errors.${result.error}`)}</p>;
  return children(result.data);
}

function ResultActions({ textId, type, by, q }: { textId: number; type: AnalysisType; by?: WordMode; q?: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const [saved, setSaved] = useState<ClientResult<{ id: number }> | null>(null);
  const [saving, setSaving] = useState(false);
  const params = new URLSearchParams({ locale, ...(by && { by }), ...(q && { q }) });

  async function save() {
    setSaving(true);
    setSaved(await postJson<{ id: number }>(`/texts/${textId}/analyses`, { type, by, q }));
    setSaving(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <a href={`/api/texts/${textId}/${type}.csv?${params}`} download className={cn(buttonVariants({ variant: "outline" }), "border-border")}>
        <Download aria-hidden />
        {t("Lab.csv")}
      </a>
      {saved?.ok ? (
        <p role="status">
          {t("Lab.saved")}{" "}
          <Link href={`/lab/results/${saved.data.id}`} className="text-primary underline underline-offset-4">
            {t("Lab.openSaved")}
          </Link>
        </p>
      ) : (
        <Button variant="outline" onClick={save} disabled={saving}>
          <Save aria-hidden />
          {t("Lab.save")}
        </Button>
      )}
      {saved && !saved.ok && (
        <p role="alert" className="text-destructive">
          {t(`Errors.${saved.error}`)}
        </p>
      )}
    </div>
  );
}

function Frequency({ textId, by, onWord }: { textId: number; by: WordMode; onWord: (word: string) => void }) {
  const result = useApi<FrequencyResult>(`/texts/${textId}/frequency?by=${by}`);
  return (
    <Loaded result={result}>
      {(data) => (
        <>
          <ResultActions key={by} textId={textId} type="frequency" by={by} />
          <FrequencyView result={data} by={by} onWord={onWord} />
        </>
      )}
    </Loaded>
  );
}

function Concordance({
  textId,
  by,
  query,
  onQuery,
}: {
  textId: number;
  by: WordMode;
  query: string;
  onQuery: (query: string) => void;
}) {
  const t = useTranslations("Lab");
  const path = query ? `/texts/${textId}/concordance?${new URLSearchParams({ by, q: query, limit: "200" })}` : null;
  const result = useApi<ConcordanceResult>(path);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onQuery(String(new FormData(event.currentTarget).get("q")).trim());
  }

  return (
    <>
      <form onSubmit={search} className="grid gap-2">
        <Label htmlFor="q">{t("searchLabel")}</Label>
        <div className="flex gap-2">
          <Input id="q" name="q" lang="tg" defaultValue={query} required maxLength={100} autoComplete="off" autoCapitalize="none" className="max-w-sm" />
          <Button type="submit">{t("search")}</Button>
          <Hint term="concordance" />
        </div>
        <p className="text-base text-muted-foreground">{t("searchHint")}</p>
      </form>
      {path && (
        <Loaded result={result}>
          {(data) => (
            <>
              {data.total > 0 && <ResultActions key={`${by}${query}`} textId={textId} type="concordance" by={by} q={query} />}
              <ConcordanceView result={data} />
            </>
          )}
        </Loaded>
      )}
    </>
  );
}

function Pos({ textId }: { textId: number }) {
  const result = useApi<PosResult>(`/texts/${textId}/pos`);
  return (
    <Loaded result={result}>
      {(data) => (
        <>
          <ResultActions textId={textId} type="pos" />
          <PosView result={data} />
        </>
      )}
    </Loaded>
  );
}

function Content({ textId }: { textId: number }) {
  const result = useApi<{ content: string }>(`/texts/${textId}/content`);
  return (
    <Loaded result={result}>
      {(data) => (
        <div lang="tg" tabIndex={0} className="max-h-[70vh] overflow-y-auto rounded-lg border p-4 break-words whitespace-pre-wrap">
          {data.content}
        </div>
      )}
    </Loaded>
  );
}

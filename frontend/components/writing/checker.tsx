"use client";

import { Popover } from "@base-ui/react/popover";
import { Copy, TriangleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { ApiForm, Field } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/native";
import { postJson } from "@/lib/client-api";
import type { SpellingSegment } from "@/lib/types";

function copyOldWay(text: string): boolean {
  const area = document.createElement("textarea");
  area.value = text;
  area.style.position = "fixed";
  document.body.append(area);
  area.select();
  const done = document.execCommand("copy");
  area.remove();
  return done;
}

export function Checker() {
  const t = useTranslations("Writing");
  const [segments, setSegments] = useState<SpellingSegment[] | null>(null);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const issues = segments?.filter((segment) => segment.issue).length ?? 0;

  /** Меняет одно место и только по нажатию человека. */
  function resolve(index: number, text?: string) {
    setCopied(null);
    setSegments((old) => old?.map((item, i) => (i === index ? { text: text ?? item.text, issue: null } : item)) ?? null);
  }

  async function copy() {
    const text = (segments ?? []).map((segment) => segment.text).join("");
    try {
      // Без https браузер не даёт navigator.clipboard, например с телефона по адресу компьютера.
      if (navigator.clipboard) await navigator.clipboard.writeText(text);
      else if (!copyOldWay(text)) throw new Error("copy");
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <ApiForm<{ segments: SpellingSegment[] }>
        submitLabel={t("check")}
        send={(data) => postJson("/spelling/check", { text: String(data.get("text")).replaceAll("\r\n", "\n") })}
        onDone={(result) => {
          setCopied(null);
          setSegments(result.segments);
        }}
      >
        <Field id="text" label={t("text")} hint={t("textHint")}>
          <Textarea id="text" name="text" lang="tg" required maxLength={20_000} spellCheck={false} />
        </Field>
      </ApiForm>
      {segments && (
        <div className="grid grid-cols-1 gap-4">
          <p aria-live="polite" className="font-medium">
            {issues === 0 ? t("noIssues") : t("issues", { count: issues })}
          </p>
          <p className="flex gap-2 rounded-lg border p-3 text-base">
            <TriangleAlert aria-hidden className="mt-1 size-5 shrink-0 text-primary" />
            {t("notice")}
          </p>
          <div lang="tg" className="rounded-lg border p-4 break-words whitespace-pre-wrap">
            {segments.map((segment, index) =>
              segment.issue ? (
                <IssueMark key={index} segment={segment} onResolve={(text) => resolve(index, text)} />
              ) : (
                <span key={index}>{segment.text}</span>
              ),
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" onClick={copy}>
              <Copy aria-hidden />
              {t("copy")}
            </Button>
            {copied && <span role="status">{copied === "yes" ? t("copied") : t("notCopied")}</span>}
          </div>
        </div>
      )}
    </div>
  );
}

function IssueMark({ segment, onResolve }: { segment: SpellingSegment; onResolve: (text?: string) => void }) {
  const t = useTranslations("Writing");
  const locale = useLocale();
  if (!segment.issue) return null;
  const { suggestions, rule } = segment.issue;
  const useRussian = locale === "ru" && rule?.explanation_ru;
  return (
    <Popover.Root>
      <Popover.Trigger className="cursor-pointer rounded bg-secondary px-0.5 underline decoration-primary decoration-wavy underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {segment.text}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={6} className="z-50">
          <Popover.Popup className="grid max-w-sm gap-3 rounded-lg border bg-popover p-4 text-base shadow-md outline-none">
            <Popover.Title className="font-medium">{t("maybe")}</Popover.Title>
            <div className="flex flex-wrap gap-2" lang="tg">
              {suggestions.map((word) => (
                <Button key={word} onClick={() => onResolve(word)}>
                  {word}
                </Button>
              ))}
            </div>
            {rule ? (
              <div className="grid gap-1">
                <p className="font-medium">{rule.title}</p>
                <p lang={useRussian ? "ru" : "tg"}>{useRussian ? rule.explanation_ru : rule.explanation_tg}</p>
                <p className="text-muted-foreground">{t("source", { source: rule.source })}</p>
              </div>
            ) : (
              <p>{t("dictionaryHint", { word: segment.text })}</p>
            )}
            <Button variant="outline" onClick={() => onResolve()}>
              {t("keep")}
            </Button>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

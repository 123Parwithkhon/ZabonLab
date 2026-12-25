"use client";

import { TriangleAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import { Hint } from "@/components/hint";
import { Bars } from "@/components/lab/bars";
import { type ConcordanceResult, type FrequencyResult, type PosResult, posTags, type WordMode } from "@/lib/types";

const cell = "border-b px-3 py-2 text-left align-top";
const numberCell = "border-b px-3 py-2 text-right tabular-nums";

export function AutoNotice() {
  const t = useTranslations("Lab");
  return (
    <p className="flex gap-2 rounded-lg border p-3 text-base">
      <TriangleAlert aria-hidden className="mt-1 size-5 shrink-0 text-primary" />
      {t("autoNotice")}
    </p>
  );
}

export function FrequencyView({
  result,
  by,
  onWord,
}: {
  result: FrequencyResult;
  by: WordMode;
  onWord?: (word: string) => void;
}) {
  const t = useTranslations("Lab");
  const format = useFormatter();
  return (
    <div className="grid grid-cols-1 gap-6">
      {by === "lemma" && <AutoNotice />}
      <p>
        {t("frequencySummary", { total: result.total_words, unique: result.unique_words })}
      </p>
      <Bars
        title={t("topWords")}
        countLabel={t("count")}
        items={result.items.slice(0, 20).map((item) => ({ label: item.word, count: item.count }))}
      />
      <div className="overflow-x-auto">
        <table className="w-full text-base">
          <thead>
            <tr>
              <th className={numberCell}>{t("rank")}</th>
              <th className={cell}>{by === "form" ? t("word") : t("lemma")}</th>
              <th className={numberCell}>{t("count")}</th>
              <th className={numberCell}>{t("perThousand")}</th>
            </tr>
          </thead>
          <tbody>
            {result.items.map((item) => (
              <tr key={item.word}>
                <td className={numberCell}>{item.rank}</td>
                <td className={cell}>
                  {onWord ? (
                    <button
                      type="button"
                      lang="tg"
                      onClick={() => onWord(item.word)}
                      title={t("showContext")}
                      className="text-primary underline underline-offset-4"
                    >
                      {item.word}
                    </button>
                  ) : (
                    <span lang="tg">{item.word}</span>
                  )}
                  {!item.lemma_known && <span className="ml-2 text-sm text-muted-foreground">{t("lemmaUnknown")}</span>}
                </td>
                <td className={numberCell}>{format.number(item.count)}</td>
                <td className={numberCell}>{format.number(item.per_thousand)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ConcordanceView({ result }: { result: ConcordanceResult }) {
  const t = useTranslations("Lab");
  return (
    <div className="grid grid-cols-1 gap-4">
      <p aria-live="polite">{t("found", { count: result.total, query: result.query })}</p>
      {result.items.length < result.total && (
        <p className="text-muted-foreground">{t("shownFirst", { count: result.items.length })}</p>
      )}
      <ul className="divide-y border-y text-base" lang="tg">
        {result.items.map((item) => (
          <li key={item.position} className="py-2 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:gap-3">
            <span className="sm:text-right">{item.left}</span> <mark className="rounded bg-secondary px-1 font-semibold text-primary">{item.word}</mark>{" "}
            <span>{item.right}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PosView({ result }: { result: PosResult }) {
  const t = useTranslations();
  const format = useFormatter();
  const name = (pos: string | null) => {
    const tag = posTags.find((known) => known === pos);
    return tag ? t(`Pos.${tag}`) : t("Pos.unknown");
  };
  return (
    <div className="grid grid-cols-1 gap-6">
      <AutoNotice />
      <Bars
        title={t("Lab.posTitle")}
        countLabel={t("Lab.count")}
        items={result.items.map((item) => ({ label: name(item.pos), count: item.count, muted: item.pos === null }))}
      />
      <table className="w-full text-base">
        <thead>
          <tr>
            <th className={cell}>
              {t("Lab.pos")} <Hint term="pos" />
            </th>
            <th className={numberCell}>{t("Lab.count")}</th>
            <th className={numberCell}>%</th>
          </tr>
        </thead>
        <tbody>
          {result.items.map((item) => (
            <tr key={item.pos ?? "unknown"}>
              <td className={cell}>{name(item.pos)}</td>
              <td className={numberCell}>{format.number(item.count)}</td>
              <td className={numberCell}>{format.number(item.percent)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

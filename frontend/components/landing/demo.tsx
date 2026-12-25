"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { cn } from "@/lib/utils";

const TEXT = "Китоб дӯсти мост. Ман китобро дӯст медорам. Дар китобхона китоб бисёр аст. Ман ҳар рӯз китоб мехонам.";
const parts = TEXT.match(/\p{L}+|[^\p{L}]+/gu) ?? [];
const words = parts.filter((part) => /\p{L}/u.test(part));
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Маленькая лаборатория прямо на странице: считает по-настоящему, без сервера. */
export function Demo() {
  const t = useTranslations("Landing.demo");
  const [chosen, setChosen] = useState("китоб");
  const found = words.flatMap((word, index) => (same(word, chosen) ? [index] : []));
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-14">
      <div className="grid content-start gap-4">
        <h2 className="text-2xl font-semibold">{t("title")}</h2>
        <p lang="tg" className="text-2xl leading-loose sm:text-3xl sm:leading-loose">
          {parts.map((part, index) =>
            /\p{L}/u.test(part) ? (
              <button
                key={index}
                type="button"
                aria-pressed={same(part, chosen)}
                onClick={() => setChosen(part.toLowerCase())}
                className={cn(
                  "cursor-pointer rounded-md px-1 py-1 leading-tight underline decoration-white/40 decoration-1 underline-offset-8 outline-none hover:decoration-white focus-visible:ring-3 focus-visible:ring-white",
                  same(part, chosen) && "bg-white text-primary no-underline",
                )}
              >
                {part}
              </button>
            ) : (
              part
            ),
          )}
        </p>
        <p className="text-base text-white/85">{t("note")}</p>
      </div>
      <div className="grid min-w-0 content-start gap-5" aria-live="polite">
        <p className="flex flex-wrap items-baseline gap-x-4">
          <span lang="tg" className="text-5xl font-bold sm:text-6xl">
            {chosen}
          </span>
          <span className="text-xl">{t("found", { count: found.length })}</span>
        </p>
        <ul lang="tg" className="divide-y divide-white/25 border-y border-white/25 text-base sm:text-lg">
          {found.map((index) => (
            <li key={index} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 py-3 whitespace-nowrap">
              <span className="flex justify-end overflow-hidden text-white/85">
                {words.slice(Math.max(0, index - 3), index).join(" ")}
              </span>
              <strong>{words[index]}</strong>
              <span className="overflow-hidden text-white/85">{words.slice(index + 1, index + 4).join(" ")}</span>
            </li>
          ))}
        </ul>
        <p className="text-base text-white/85">{t("explain")}</p>
      </div>
    </div>
  );
}

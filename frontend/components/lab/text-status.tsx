"use client";

import { LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { clientFetch, type ErrorCode } from "@/lib/client-api";
import type { TextInfo } from "@/lib/types";

/** Пока текст разбирается, раз в секунду спрашивает сервер, сколько слов готово. */
export function TextStatus({ text }: { text: TextInfo }) {
  const t = useTranslations();
  const router = useRouter();
  const [words, setWords] = useState(text.word_count);
  const [error, setError] = useState<ErrorCode | null>(null);
  const failed = text.status === "error";

  useEffect(() => {
    if (failed) return;
    const timer = setInterval(async () => {
      const result = await clientFetch<TextInfo>(`/texts/${text.id}`);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setError(null);
      setWords(result.data.word_count);
      if (result.data.status === "ready" || result.data.status === "error") {
        clearInterval(timer);
        router.refresh();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [failed, router, text.id]);

  async function repeat() {
    const result = await clientFetch<null>(`/texts/${text.id}/reprocess`, { method: "POST" });
    if (result.ok) router.refresh();
    else setError(result.error);
  }

  return (
    <div className="grid justify-items-start gap-4" role="status">
      {failed ? (
        <>
          <p>{t("Lab.failed")}</p>
          {text.is_owner && <Button onClick={repeat}>{t("Lab.repeat")}</Button>}
        </>
      ) : (
        <p className="flex items-center gap-3">
          <LoaderCircle aria-hidden className="size-6 animate-spin text-primary" />
          {t("Lab.processing", { count: words })}
        </p>
      )}
      {error && <p className="text-destructive">{t(`Errors.${error}`)}</p>}
    </div>
  );
}

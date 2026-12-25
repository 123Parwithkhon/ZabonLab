"use client";

import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { clientFetch, type ErrorCode } from "@/lib/client-api";

export function DeleteText({ textId }: { textId: number }) {
  const t = useTranslations();
  const router = useRouter();
  const [error, setError] = useState<ErrorCode | null>(null);

  async function remove() {
    if (!window.confirm(t("Lab.deleteConfirm"))) return;
    const result = await clientFetch<null>(`/texts/${textId}`, { method: "DELETE" });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.replace("/lab");
    router.refresh();
  }

  return (
    <div>
      <Button variant="destructive" onClick={remove}>
        <Trash2 aria-hidden />
        {t("Lab.delete")}
      </Button>
      {error && (
        <p role="alert" className="text-destructive">
          {t(`Errors.${error}`)}
        </p>
      )}
    </div>
  );
}

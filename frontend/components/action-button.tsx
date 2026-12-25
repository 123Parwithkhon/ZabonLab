"use client";

import { useTranslations } from "next-intl";
import { type ComponentProps, useState } from "react";

import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { clientFetch, type ErrorCode } from "@/lib/client-api";

/** Кнопка с одним действием на сервере. confirmText спрашивает согласие, goTo уводит на другую страницу. */
export function ActionButton({
  path,
  method = "POST",
  confirmText,
  goTo,
  children,
  variant = "outline",
}: {
  path: string;
  method?: "POST" | "DELETE";
  confirmText?: string;
  goTo?: string;
  children: string;
  variant?: ComponentProps<typeof Button>["variant"];
}) {
  const t = useTranslations("Errors");
  const router = useRouter();
  const [error, setError] = useState<ErrorCode | null>(null);
  const [sending, setSending] = useState(false);

  async function run() {
    if (confirmText && !window.confirm(confirmText)) return;
    setSending(true);
    const result = await clientFetch<unknown>(path, { method });
    setSending(false);
    setError(result.ok ? null : result.error);
    if (!result.ok) return;
    if (goTo) router.replace(goTo);
    router.refresh();
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button type="button" variant={variant} disabled={sending} onClick={run}>
        {children}
      </Button>
      {error && (
        <span role="alert" className="text-destructive">
          {t(error)}
        </span>
      )}
    </span>
  );
}

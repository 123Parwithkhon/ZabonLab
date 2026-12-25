"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, type ReactNode, useState } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { ClientResult, ErrorCode } from "@/lib/client-api";

export function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-base text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Форма: не даёт отправить дважды и показывает ошибку сервера понятными словами. */
export function ApiForm<T>({
  send,
  onDone,
  submitLabel,
  children,
  actions,
}: {
  send: (data: FormData, button: string) => Promise<ClientResult<T>>;
  onDone: (result: T, form: HTMLFormElement) => void;
  submitLabel: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  const t = useTranslations();
  const [error, setError] = useState<ErrorCode | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    setSending(true);
    setError(null);
    const result = await send(new FormData(form), submitter instanceof HTMLButtonElement ? submitter.value : "");
    setSending(false);
    if (result.ok) onDone(result.data, form);
    else setError(result.error);
  }

  return (
    <form onSubmit={submit} className="grid max-w-3xl grid-cols-1 gap-5">
      <fieldset disabled={sending} className="contents">
        {children}
        {error && (
          <p role="alert" className="text-destructive">
            {t(`Errors.${error}`)}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg" value="submit">
            {sending ? t("Auth.sending") : submitLabel}
          </Button>
          {actions}
        </div>
      </fieldset>
    </form>
  );
}

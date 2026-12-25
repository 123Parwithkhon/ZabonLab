"use client";

import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { type ErrorCode, postJson } from "@/lib/client-api";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [error, setError] = useState<ErrorCode | null>(null);
  const [sending, setSending] = useState(false);
  const isRegister = mode === "register";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setSending(true);
    setError(null);
    const result = await postJson(`/auth/${mode}`, isRegister ? { ...fields, locale } : fields);
    if (!result.ok) {
      setError(result.error);
      setSending(false);
      return;
    }
    router.replace("/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid gap-5">
      {isRegister && (
        <div className="grid gap-2">
          <Label htmlFor="full_name">{t("Auth.fullName")}</Label>
          <Input id="full_name" name="full_name" autoComplete="name" required minLength={2} maxLength={150} />
        </div>
      )}
      <div className="grid gap-2">
        <Label htmlFor="email">{t("Auth.email")}</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required maxLength={190} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">{t("Auth.password")}</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete={isRegister ? "new-password" : "current-password"}
          aria-describedby={isRegister ? "password-hint" : undefined}
          required
          minLength={isRegister ? 8 : undefined}
          maxLength={128}
        />
        {isRegister && (
          <p id="password-hint" className="text-sm text-muted-foreground">
            {t("Auth.passwordHint")}
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {t(`Errors.${error}`)}
        </p>
      )}
      <Button type="submit" size="lg" disabled={sending}>
        {sending ? t("Auth.sending") : t(`Auth.${mode}`)}
      </Button>
    </form>
  );
}

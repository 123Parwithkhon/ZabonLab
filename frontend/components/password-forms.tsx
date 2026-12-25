"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { ApiForm, Field } from "@/components/form";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { postJson } from "@/lib/client-api";

export function NewPasswordField() {
  const t = useTranslations("Profile");
  const tAuth = useTranslations("Auth");
  return (
    <Field id="password" label={t("newPassword")} hint={tAuth("passwordHint")}>
      <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />
    </Field>
  );
}

export function ForgotForm() {
  const t = useTranslations();
  const [sent, setSent] = useState(false);
  if (sent) return <p role="status">{t("Profile.letterSent")}</p>;
  return (
    <ApiForm<null>
      submitLabel={t("Profile.sendLetter")}
      send={(data) => postJson("/auth/forgot", { email: data.get("email") })}
      onDone={() => setSent(true)}
    >
      <Field id="email" label={t("Auth.email")}>
        <Input id="email" name="email" type="email" autoComplete="email" required maxLength={190} />
      </Field>
    </ApiForm>
  );
}

export function ResetForm() {
  const t = useTranslations();
  const [done, setDone] = useState(false);
  if (done)
    return (
      <p role="status">
        {t("Profile.passwordChanged")}{" "}
        <Link href="/login" className="text-primary underline underline-offset-4">
          {t("Auth.login")}
        </Link>
      </p>
    );
  return (
    <ApiForm<null>
      submitLabel={t("Profile.savePassword")}
      send={(data) =>
        postJson("/auth/reset", {
          token: new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "",
          password: data.get("password"),
        })
      }
      onDone={() => {
        // Использованная ссылка в адресной строке больше не нужна.
        window.history.replaceState(null, "", window.location.pathname);
        setDone(true);
      }}
    >
      <NewPasswordField />
    </ApiForm>
  );
}

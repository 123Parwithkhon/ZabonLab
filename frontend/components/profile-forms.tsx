"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { ApiForm, Field } from "@/components/form";
import { NewPasswordField } from "@/components/password-forms";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/native";
import { useRouter } from "@/i18n/navigation";
import { postJson } from "@/lib/client-api";
import type { User } from "@/lib/types";

export function ProfileForm({ user }: { user: User }) {
  const t = useTranslations();
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  return (
    <div onChange={() => setSaved(false)} className="grid max-w-md gap-3">
      <ApiForm<User>
        submitLabel={t("Users.save")}
        send={(data) => postJson("/me", Object.fromEntries(data), "PATCH")}
        onDone={(changed) => {
          setSaved(true);
          router.replace("/profile", { locale: changed.locale });
          router.refresh();
        }}
      >
        <Field id="full_name" label={t("Auth.fullName")}>
          <Input id="full_name" name="full_name" autoComplete="name" required minLength={2} maxLength={150} defaultValue={user.full_name} />
        </Field>
        <Field id="locale" label={t("Profile.language")} hint={t("Profile.languageHint")}>
          <Select id="locale" name="locale" defaultValue={user.locale}>
            <option value="tg">Тоҷикӣ</option>
            <option value="ru">Русский</option>
          </Select>
        </Field>
      </ApiForm>
      {saved && <p role="status">{t("Users.saved")}</p>}
    </div>
  );
}

export function PasswordForm() {
  const t = useTranslations("Profile");
  const [saved, setSaved] = useState(false);
  return (
    <div onChange={() => setSaved(false)} className="grid max-w-md gap-3">
      <ApiForm<null>
        submitLabel={t("savePassword")}
        send={(data) => postJson("/me/password", Object.fromEntries(data))}
        onDone={(_, form) => {
          form.reset();
          setSaved(true);
        }}
      >
        <Field id="old_password" label={t("oldPassword")}>
          <Input id="old_password" name="old_password" type="password" autoComplete="current-password" required maxLength={128} />
        </Field>
        <NewPasswordField />
      </ApiForm>
      {saved && <p role="status">{t("passwordSaved")}</p>}
    </div>
  );
}

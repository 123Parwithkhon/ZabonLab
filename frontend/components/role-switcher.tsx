"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { type ErrorCode, postJson } from "@/lib/client-api";
import type { Role } from "@/lib/types";

const roles = ["admin", "teacher", "student", "expert"] as const;

/** Администратор может работать в любой роли. Права проверяет сервер, роль в базе не меняется. */
export function RoleSwitcher({ role }: { role: Role }) {
  const t = useTranslations();
  const router = useRouter();
  const [error, setError] = useState<ErrorCode | null>(null);

  async function choose(next: Role) {
    const result = await postJson<null>("/me/acting-role", { role: next });
    setError(result.ok ? null : result.error);
    if (result.ok) router.refresh();
  }

  return (
    <fieldset className="grid gap-3">
      <legend className="mb-3">{t("Dashboard.workAs")}</legend>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        {roles.map((item) => (
          <Button
            key={item}
            type="button"
            variant={item === role ? "default" : "outline"}
            aria-pressed={item === role}
            onClick={() => choose(item)}
          >
            {t(`Roles.${item}`)}
          </Button>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {t(`Errors.${error}`)}
        </p>
      )}
    </fieldset>
  );
}
